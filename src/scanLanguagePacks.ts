import { createStore, promisifyRequest, set } from "idb-keyval";
import { downloadOcrModel } from "../electron/ocr-download.mjs";
import catalog from "../electron/ocr-models.json";
import { SCAN_LANGUAGES, type ScanLanguage } from "./scanLanguage";

// Tesseract uses the default idb-keyval store. Scope its cached model keys to this app and catalog revision.
const workerCache = createStore("keyval-store", "keyval");
export const OCR_CACHE_PATH = `odisigner-pdf:${catalog.baseUrl.slice(0, -1)}`;
const cacheKey = (code: ScanLanguage) => `${OCR_CACHE_PATH}/${code}.traineddata`;

export async function installedScanLanguages(): Promise<Set<ScanLanguage>> {
  const range = IDBKeyRange.bound(OCR_CACHE_PATH + "/", OCR_CACHE_PATH + "/\uffff");
  const stored = new Set(await workerCache("readonly", store => promisifyRequest(store.getAllKeys(range))));
  return new Set(SCAN_LANGUAGES.filter(({ id }) => id === "eng" || stored.has(cacheKey(id))).map(({ id }) => id));
}

export async function installScanLanguage(code: ScanLanguage, signal: AbortSignal) {
  if (code === "eng") return;
  const install = async () => {
    if ((await installedScanLanguages()).has(code)) return;
    const name = catalog.languages[code].name;
    let data: Uint8Array;
    try {
      data = window.folioDesktop ? await window.folioDesktop.downloadOcrModel(code)
        : await downloadOcrModel(code, fetch, AbortSignal.any([signal, AbortSignal.timeout(90_000)]));
    } catch {
      throw new Error(`Couldn't download and verify the ${name} pack. Check your connection and try again.`);
    }
    signal.throwIfAborted();
    try { await set(cacheKey(code), data, workerCache); }
    catch { throw new Error(`Couldn't save the ${name} pack. Check available storage and try again.`); }
  };
  if (navigator.locks) await navigator.locks.request(cacheKey(code), { signal }, install);
  else await install();
}
