// @vitest-environment jsdom
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { createStore, get, set } from "idb-keyval";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { clearRecent, listRecent, saveRecent } from "./recent";
import { activeDocument, setActiveDocument } from "./session";
import { readSignature } from "./signatures";
import { installedScanLanguages, OCR_CACHE_PATH } from "./scanLanguagePacks";
import { scanLanguagesFrom } from "./scanLanguage";
import catalog from "../electron/ocr-models.json";

vi.mock("pdfjs-dist", () => ({ AnnotationEditorType: {} }));
beforeEach(() => {
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("IDBKeyRange", IDBKeyRange);
});
afterEach(() => vi.unstubAllGlobals());

it("opens and clears its own recent files when Folio is hosted on the same origin", async () => {
  const oldLibrary = createStore("folio", "recent");
  await set("doc", { name: "Folio document.pdf" }, oldLibrary);
  const opened = vi.spyOn(indexedDB, "open");
  expect(await listRecent()).toEqual([]);
  await saveRecent({ id: "doc", name: "Odisigner document.pdf", size: 3, pages: 1, openedAt: 1,
    lastPage: 1, thumb: "", data: new Blob(["PDF"]) });
  expect((await listRecent()).map(f => f.name)).toEqual(["Odisigner document.pdf"]);
  await clearRecent();
  expect(await listRecent()).toEqual([]);
  expect(await get("doc", oldLibrary)).toEqual({ name: "Folio document.pdf" });
  expect(opened.mock.calls.map(([name]) => name)).toEqual(["odisigner-pdf"]);
});

it("uses only its own last document and remembered signature", () => {
  const image = { url: "data:image/png;base64,AA==", width: 12, height: 12 };
  localStorage.setItem("folio:active-content", "old");
  localStorage.setItem("folio:signature", JSON.stringify(image));
  expect(activeDocument()).toBeNull();
  expect(readSignature()).toBeNull();
  setActiveDocument("new");
  const ownImage = { ...image, width: 8 };
  localStorage.setItem("odisigner-pdf:signature", JSON.stringify(ownImage));
  expect(activeDocument()).toBe("new");
  expect(readSignature()).toEqual(ownImage);
  expect(localStorage.getItem("folio:active-content")).toBe("old");
});

it("recognizes only its own downloaded language packs in Tesseract's shared cache", async () => {
  const cache = createStore("keyval-store", "keyval");
  await set(catalog.baseUrl + "spa.traineddata", new Uint8Array([1]), cache);
  await set(OCR_CACHE_PATH + "/deu.traineddata", new Uint8Array([2]), cache);
  expect(await installedScanLanguages()).toEqual(new Set(["por", "eng", "deu"]));
});

it("defaults OCR to Portuguese and preserves previous choices and language order", () => {
  expect(scanLanguagesFrom(null)).toEqual(["por"]);
  expect(scanLanguagesFrom("unknown")).toEqual(["por"]);
  expect(scanLanguagesFrom("eng")).toEqual(["eng"]);
  expect(scanLanguagesFrom("spa+eng+unknown+spa")).toEqual(["spa", "eng"]);
});
