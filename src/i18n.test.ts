// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { LocalePreference, locale, message, setLocale, t } from "./i18n";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); });

it("retains the new language for this session when browser storage is blocked", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Blocked"); });
  await setLocale("en-US");
  expect(locale()).toBe("en-US");
  expect(t("Library")).toBe("Library");
  await setLocale("pt-BR");
  expect(t("Library")).toBe("Biblioteca");
});

it("loads only a supported browser preference, regardless of the system language", async () => {
  for (const [stored, expected] of [["en-US", "en-US"], ["pt-PT", "pt-BR"], ["", "pt-BR"]]) {
    localStorage.setItem("odisigner-pdf:locale", stored);
    const preference = new LocalePreference();
    await preference.initialize();
    expect(preference.snapshot()).toBe(expected);
  }
});

it("uses the active locale for numbers and leaves interpolated document names intact", async () => {
  await setLocale("pt-BR");
  expect(t("Back to page {page}", { page: 1234 })).toBe("Voltar à página 1.234");
  expect(t("Close “{name}” and discard its unsaved changes?", { name: "Library {page}.pdf" }))
    .toBe("Fechar “Library {page}.pdf” e descartar as alterações não salvas?");
});

it("renders a pending error in the new language and keeps its filename literal", async () => {
  const error = message("Couldn't open “{name}”. {reason}", { name: "Library", reason: message("The file is empty.") });
  await setLocale("pt-BR");
  expect(t(error)).toBe("Não foi possível abrir “Library”. O arquivo está vazio.");
  await setLocale("en-US");
  expect(t(error)).toBe("Couldn't open “Library”. The file is empty.");
  await setLocale("pt-BR");
});

it("preserves interpolation parameters in every translated catalog entry", () => {
  const catalogs = import.meta.glob<Record<string, string>>("../electron/locales/*.json", { eager: true, import: "default" });
  const params = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
  const seen = new Map<string, string>();
  for (const catalog of Object.values(catalogs)) {
    expect(Object.keys(catalog).length).toBeGreaterThan(0);
    for (const [source, translation] of Object.entries(catalog)) {
      expect(translation.trim(), source).not.toBe("");
      expect(params(translation), source).toEqual(params(source));
      if (seen.has(source)) expect(translation, source).toBe(seen.get(source));
      seen.set(source, translation);
    }
  }
});
