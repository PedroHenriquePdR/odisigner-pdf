// node-gyp 12 passes a writable stream to pipeline(). tar 8 takes the input
// as an option instead. Keep node-gyp's checksum transform and header filter.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const builderManifest = new URL("../node_modules/electron-builder/package.json", import.meta.url);
// Production-only installs do not include the packager.
if (existsSync(builderManifest)) {
  const builder = createRequire(builderManifest);
  const packager = createRequire(builder.resolve("app-builder-lib"));
  const rebuild = createRequire(packager.resolve("@electron/rebuild"));
  const file = rebuild.resolve("node-gyp/lib/install.js");
  const source = readFileSync(file, "utf8");
  const digest = text => createHash("sha256").update(text).digest("hex");
  const upstream = "f0a0017fec48692a8eb8922b6eaff8d12f4a4eb1af4e42f23efa3e8797dff2c3";
  const prepared = "3fda0a2b9f289a75c5f76790537b6970a3d81107e284da5b46cf52591a1fea9f";
  const current = digest(source);
  if (current !== prepared) {
    if (current !== upstream) throw new Error("Review the tar 8 header download change for this version of node-gyp.");
    const patched = source.replace("              tar.extract({\n                strip: 1,",
      "              input => tar.extract({\n                input,\n                strip: 1,");
    if (digest(patched) !== prepared) throw new Error("Unexpected node-gyp header downloader output.");
    writeFileSync(file, patched);
  }
}
