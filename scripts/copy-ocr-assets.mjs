// Tesseract's worker loads its core and language data by name. Ship them locally for offline reading.
import { cpSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import catalog from "../electron/ocr-models.json" with { type: "json" };

const root = resolve(import.meta.dirname, "..");
const dest = resolve(root, "public/ocr");
mkdirSync(dest, { recursive: true });
function copy(source, name) {
  cpSync(resolve(root, "node_modules", source), resolve(dest, name));
}
for (const name of ["worker.min.js", "worker.min.js.LICENSE.txt"]) copy(`tesseract.js/dist/${name}`, name);
for (const cpu of ["", "-simd", "-relaxedsimd"]) {
  const name = `tesseract-core${cpu}-lstm.wasm.js`;
  copy(`tesseract.js-core/${name}`, name);
}
// Keep previously copied packs out of incremental builds. Other languages are installed on request.
const bundled = catalog.bundledLanguages.map(code => `${code}.traineddata.gz`);
for (const name of readdirSync(dest)) {
  if (name.endsWith(".traineddata.gz") && !bundled.includes(name)) unlinkSync(resolve(dest, name));
}
for (const code of catalog.bundledLanguages) {
  const name = `${code}.traineddata.gz`;
  copy(`@tesseract.js-data/${code}/4.0.0_best_int/${name}`, name);
}
copy("tesseract.js-core/LICENSE", "LICENSE.txt");
