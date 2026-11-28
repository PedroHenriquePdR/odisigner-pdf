import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { getLocale, loadLocale, setLocale, t } = require("../electron/locale.cjs");
const { documentFailureKey, tooLarge } = require("../electron/document-files.cjs");
const { providerError } = require("../electron/chat-completions.cjs");

it("reads the desktop language before opening a dialog and keeps the last successful choice", () => {
  const profile = mkdtempSync(path.join(tmpdir(), "odisigner-language-"));
  const file = path.join(profile, "language.json");
  try {
    expect(loadLocale(profile)).toBe("pt-BR");
    const reason = documentFailureKey(tooLarge());
    expect(reason).toBe("It's larger than 300 MB.");
    expect(t(reason)).toBe("O arquivo tem mais de 300 MB.");
    expect(providerError("Library {name}", 401).message).toBe("Library {name} recusou a chave. Verifique sua chave de API nas configurações.");

    setLocale("en-US");
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ locale: "en-US" });
    expect(loadLocale(profile)).toBe("en-US");
    expect(t(reason)).toBe("It's larger than 300 MB.");
    expect(() => setLocale("pt-PT")).toThrow("Unsupported language.");
    mkdirSync(file + ".tmp");
    expect(() => setLocale("pt-BR")).toThrow("Couldn't save the language preference.");
    expect(getLocale()).toBe("en-US");
    expect(JSON.parse(readFileSync(file, "utf8")).locale).toBe("en-US");

    for (const invalid of ['{"locale":"es-AR"}', "invalid JSON"]) {
      writeFileSync(file, invalid);
      expect(loadLocale(profile)).toBe("pt-BR");
    }
  } finally { rmSync(profile, { recursive: true, force: true }); }
});
