import { PDFDocument, PDFHexString, PDFName, PDFString } from "pdf-lib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { protectedByOwner, protectedWithPassword } from "../../../testing/fixtures";
import { setLocale, t } from "../../../i18n";
import { openPdf } from "../../../testing/pdfjs";
import type { OcrSession } from "../session/OcrSession";
import type { TextItem } from "../types";
import { copyWithText, savedMessage } from "./copyWithText";

// The real embedder, except where a test makes it fail.
vi.mock("./embedText", async (importOriginal) => {
  const real = await importOriginal<typeof import("./embedText")>();
  return { embedRecognizedText: vi.fn(real.embedRecognizedText) };
});
import { embedRecognizedText } from "./embedText";

const word: TextItem = { str: "recognized", dir: "ltr", fontName: "ocr", hasEOL: false, transform: [12, 0, 0, 12, 72, 700], width: 70, height: 12, inkWidth: 70 };

async function blank() {
  const doc = await PDFDocument.create();
  doc.addPage([612, 792]);
  return doc.save();
}

interface FakeDocument { info?: object; fields?: Map<string, object[]> | null; reading?: Error }
/** A session over a document that answers the questions about encryption and signatures. */
function sessionFor({ info = {}, fields = null, reading }: FakeDocument = {}, pages: [number, unknown[]][] = [[1, [word]]], embedded: number[] = []) {
  const pdf = {
    getMetadata: vi.fn(async () => { if (reading) throw reading; return { info }; }),
    getFieldObjects: vi.fn(async () => fields),
  };
  return { pdf, pages: new Map(pages), embedded: new Set(embedded) } as unknown as OcrSession & { pdf: typeof pdf };
}

// (Braces: a function returned from beforeEach would be run afterwards as cleanup, and this one would be the mock itself.)
beforeEach(() => { vi.mocked(embedRecognizedText).mockClear(); });

describe("copyWithText", () => {
  it("hands back the bytes untouched when nothing was recognized", async () => {
    const bytes = await blank();
    expect(await copyWithText(null, bytes)).toEqual({ bytes, embedded: false });
    expect(await copyWithText(sessionFor({}, []), bytes)).toEqual({ bytes, embedded: false });
    // A page that was read and gave nothing new doesn't need anything added.
    expect(await copyWithText(sessionFor({}, [[1, []], [2, []]]), bytes)).toEqual({ bytes, embedded: false });
    expect(embedRecognizedText).not.toHaveBeenCalled();
  });

  it("puts the recognized text into the copy", async () => {
    const bytes = await blank();
    const session = sessionFor({}, [[1, [word]]], [4]);
    const copy = await copyWithText(session, bytes);
    expect(copy.embedded).toBe(true);
    expect(copy.problem).toBeUndefined();
    expect(embedRecognizedText).toHaveBeenCalledWith(bytes, session.pages, session.embedded);
    const page = await (await openPdf(copy.bytes)).getPage(1);
    expect(((await page.getTextContent()).items as { str: string }[]).map((i) => i.str)).toEqual(["recognized"]);
  });

  it("keeps recognized words and metadata on the corresponding reordered pages", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    doc.addPage([612, 792]);
    const session = sessionFor({}, [[1, [{ ...word, str: "first" }]], [2, [{ ...word, str: "second" }]]], [1]);
    const copy = await copyWithText(session, await doc.save(), [2, 1]);
    const pdf = await openPdf(copy.bytes);
    const page1 = await (await pdf.getPage(1)).getTextContent();
    const page2 = await (await pdf.getPage(2)).getTextContent();
    expect(page1.items.map(item => "str" in item ? item.str : "").join("")).toContain("second");
    expect(page2.items.map(item => "str" in item ? item.str : "").join("")).toContain("first");
    expect(embedRecognizedText).toHaveBeenCalledWith(expect.any(Uint8Array), expect.any(Map), new Set([2]));
  });

  it("remaps embedded page metadata even when no newly recognized text exists", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([612, 792]);
    doc.addPage([612, 792]);
    const copy = await copyWithText(sessionFor({}, [], [1]), await doc.save(), [2, 1]);
    expect(copy.embedded).toBe(true);
    expect(embedRecognizedText).toHaveBeenCalledWith(expect.any(Uint8Array), new Map(), new Set([2]));
  });

  it("goes ahead for a document with form fields that aren't signatures, or none", async () => {
    const bytes = await blank();
    expect((await copyWithText(sessionFor({ fields: new Map([["name", [{ type: "text" }]]]) }), bytes)).embedded).toBe(true);
    expect((await copyWithText(sessionFor({ fields: new Map() }), bytes)).embedded).toBe(true);
    expect((await copyWithText(sessionFor({ fields: null }), bytes)).embedded).toBe(true);
  });

  it("leaves the text out of an encrypted file, which can't be rewritten", async () => {
    const bytes = await blank();
    const copy = await copyWithText(sessionFor({ info: { EncryptFilterName: "Standard" } }), bytes);
    expect(copy).toEqual({ bytes, embedded: false, problem: "protected" });
    expect(embedRecognizedText).not.toHaveBeenCalled();
  });

  it("leaves the text out of a file with a signature field, because rewriting it could break a signature", async () => {
    const bytes = await blank();
    const fields = new Map([["name", [{ type: "text" }]], ["sig", [{ type: "button" }, { type: "signature" }]]]);
    const copy = await copyWithText(sessionFor({ fields }), bytes);
    expect(copy).toEqual({ bytes, embedded: false, problem: "signature" });
    expect(embedRecognizedText).not.toHaveBeenCalled();
  });

  it("keeps the original copy and explains when no page can take an accurate text layer", async () => {
    const bytes = await blank();
    const session = sessionFor({}, [[1, [{ ...word, str: "日本語" }]]]);
    const copy = await copyWithText(session, bytes);
    expect(copy).toEqual({ bytes, embedded: false, problem: "characters" });
    expect(t(savedMessage({ markup: false, ...copy }))).toMatch(/salvas sem uma camada de texto de OCR/);
  });

  it("still returns the copy, and says so, when the text can't be added", async () => {
    const bytes = await blank();
    vi.mocked(embedRecognizedText).mockRejectedValueOnce(new Error("could not parse"));
    expect(await copyWithText(sessionFor(), bytes)).toEqual({ bytes, embedded: false, problem: "failed" });
  });

  it("does the same when it can't tell whether the file is protected or has a signature", async () => {
    const bytes = await blank();
    expect(await copyWithText(sessionFor({ reading: new Error("no info") }), bytes)).toEqual({ bytes, embedded: false, problem: "failed" });
  });
});

describe("savedMessage", () => {
  it("is the plain message when there is nothing to report", () => {
    expect(t(savedMessage({ markup: false, embedded: false }))).toBe("Download iniciado");
  });

  it("says what the copy carries", () => {
    expect(t(savedMessage({ markup: true, embedded: false }))).toBe("Cópia salva com seus realces e notas");
    expect(t(savedMessage({ markup: false, embedded: true }))).toBe("Cópia salva com o texto reconhecido");
    expect(t(savedMessage({ markup: true, embedded: true }))).toBe("Cópia salva com seus realces, suas notas e o texto reconhecido");
  });

  it("reports saved copies in the selected interface language", async () => {
    await setLocale("en-US");
    try {
      expect(t(savedMessage({ markup: false, embedded: true }))).toBe("Saved a copy with the recognized text");
    } finally { await setLocale("pt-BR"); }
  });

  it("says why the recognized text was left out", () => {
    expect(t(savedMessage({ markup: false, embedded: false, problem: "protected" }))).toBe("Download iniciado. Não é possível adicionar o texto reconhecido a um arquivo protegido.");
    expect(t(savedMessage({ markup: true, embedded: false, problem: "signature" }))).toBe("Cópia salva com seus realces e notas. O texto reconhecido ficou de fora porque este arquivo tem um campo de assinatura. Regravar o PDF poderia invalidar a assinatura.");
    expect(t(savedMessage({ markup: false, embedded: false, problem: "failed" }))).toBe("Download iniciado. Não foi possível adicionar o texto reconhecido.");
  });
});

// The guards above are only as good as the shapes they expect, so these run them against what the real pdf.js
// reports for real files (a stand-in could only repeat what we assumed).
describe("copyWithText with real files", () => {
  const realSession = async (bytes: Uint8Array, password?: string) =>
    ({ pdf: await openPdf(bytes, password), pages: new Map([[1, [word]]]), embedded: new Set<number>() }) as unknown as OcrSession;

  /** A page with a signature field: blank, or holding a signature (a placeholder: nothing checks it). */
  async function withSignatureField(signed: boolean) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([612, 792]);
    const { context } = doc;
    const field: Record<string, unknown> = { Type: "Annot", Subtype: "Widget", FT: "Sig", T: PDFString.of("Signature1"), Rect: [50, 50, 200, 100], F: 132, P: page.ref };
    if (signed) {
      field.V = context.register(context.obj({
        Type: "Sig", Filter: "Adobe.PPKLite", SubFilter: "adbe.pkcs7.detached", ByteRange: [0, 10, 20, 30],
        Contents: PDFHexString.of("00".repeat(64)), M: PDFString.of("D:20260101000000Z"),
      }));
    }
    const ref = context.register(context.obj(field as never));
    page.node.set(PDFName.of("Annots"), context.obj([ref]));
    doc.catalog.set(PDFName.of("AcroForm"), context.obj({ Fields: [ref], SigFlags: signed ? 3 : 1 }));
    return doc.save();
  }

  it("adds the text to an ordinary file", async () => {
    const bytes = await blank();
    const session = await realSession(bytes);
    session.pages.set(1, [{ ...word, str: "informação" }]);
    try {
      const copy = await copyWithText(session, bytes);
      expect(copy.embedded).toBe(true);
      const reopened = await openPdf(copy.bytes);
      try {
        const text = await (await reopened.getPage(1)).getTextContent();
        expect(text.items).toEqual(expect.arrayContaining([expect.objectContaining({ str: "informação" })]));
      } finally { await reopened.loadingTask.destroy(); }
    } finally { await session.pdf.loadingTask.destroy(); }
  });

  it("adds it to a form that has fields but no signature", async () => {
    const doc = await PDFDocument.create();
    doc.getForm().createTextField("name").addToPage(doc.addPage([612, 792]), { x: 50, y: 50, width: 100, height: 20 });
    const bytes = await doc.save();
    const session = await realSession(bytes);
    expect([...(await session.pdf.getFieldObjects())!.keys()]).toEqual(["name"]); // there are fields, and they are not signatures
    expect((await copyWithText(session, bytes)).embedded).toBe(true);
  });

  it.each([{ kind: "a signed file", signed: true }, { kind: "a signature field that is still blank", signed: false }])(
    "leaves the text out of $kind", async ({ signed }) => {
      const bytes = await withSignatureField(signed);
      const copy = await copyWithText(await realSession(bytes), bytes);
      expect(copy).toEqual({ bytes, embedded: false, problem: "signature" });
      expect(embedRecognizedText).not.toHaveBeenCalled();
    });

  it("leaves the text out of a file that needs a password to open", async () => {
    const copy = await copyWithText(await realSession(protectedWithPassword, "folio"), protectedWithPassword);
    expect(copy).toEqual({ bytes: protectedWithPassword, embedded: false, problem: "protected" });
    expect(embedRecognizedText).not.toHaveBeenCalled();
  });

  it("leaves the text out of a file that opens without a password but is encrypted all the same", async () => {
    const copy = await copyWithText(await realSession(protectedByOwner), protectedByOwner);
    expect(copy).toEqual({ bytes: protectedByOwner, embedded: false, problem: "protected" });
    expect(embedRecognizedText).not.toHaveBeenCalled();
  });
});
