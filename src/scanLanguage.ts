import catalog from "../electron/ocr-models.json";

export type ScanLanguage = keyof typeof catalog.languages;
export const DEFAULT_SCAN_LANGUAGE: ScanLanguage = "por";
export const isBundledScanLanguage = (code: ScanLanguage) => catalog.bundledLanguages.includes(code);
export const SCAN_LANGUAGES = (Object.keys(catalog.languages) as ScanLanguage[]).map(id => ({
  id, ...catalog.languages[id],
}));

export function scanLanguagesFrom(value: string | null): ScanLanguage[] {
  const languages = (value ?? "").split("+").filter((id): id is ScanLanguage => Object.hasOwn(catalog.languages, id));
  return languages.length ? [...new Set(languages)] : [DEFAULT_SCAN_LANGUAGE];
}
