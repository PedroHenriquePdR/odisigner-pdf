// @libpdf/core 0.5.3 rejects zero-padded 64-bit xref offsets used by PDF
// producers such as pyHanko. Accept the encoding and keep its 48-bit value
// limit. This operates on the installed dependency, never on a signed PDF.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const moduleFile = new URL(import.meta.resolve("@libpdf/core"));
const source = readFileSync(moduleFile, "utf8");
const digest = text => createHash("sha256").update(text).digest("hex");
const upstream = "7b9b699034c81be2ab6af3337e0d2559df2b91b5016913b2c202cbaafc534400";
const prepared = "cbea1853e2f125db4339843e1958d5a2784edba03a4cf55637287785ddb41d29";
const current = digest(source);
if (current !== prepared) {
  if (current !== upstream) throw new Error("Review the PDF xref compatibility change for this version of @libpdf/core.");
  const patched = source
    .replace("if (w2 < 0 || w2 > MAX_FIELD_WIDTH)", "if (!Number.isInteger(w2) || w2 < 0 || w2 > 8)")
    .replace("w2=${w2} (max ${MAX_FIELD_WIDTH})", "w2=${w2} (max 8)")
    .replace("let field3 = 0;",
      'if (field2 > 0xffffffffffff) throw new XRefParseError("XRef stream offset exceeds 48 bits");\n\t\t\tlet field3 = 0;');
  if (digest(patched) !== prepared) throw new Error("Unexpected PDF parser output.");
  writeFileSync(moduleFile, patched);
}
