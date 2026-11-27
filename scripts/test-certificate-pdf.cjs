const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { test } = require("node:test");
const {
  PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRef, PDFString,
} = require("pdf-lib");
const { inspectCertificatePdf, prepareCertificatePdf } = require("../electron/certificate-pdf.cjs");

const name = PDFName.of;
const cms = Buffer.from("30050203010203", "hex");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function documentBytes(edit, useObjectStreams = false) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 400]);
  await edit?.(doc, page);
  return Buffer.from(await doc.save({ useObjectStreams, updateFieldAppearances: false }));
}

function fieldObjects(doc) {
  const form = doc.catalog.lookup(name("AcroForm"), PDFDict);
  const fields = form.lookup(name("Fields"), PDFArray).asArray();
  return fields.map((ref) => ({ ref, field: doc.context.lookup(ref, PDFDict) }));
}

for (const useObjectStreams of [false, true]) {
  test(`signing covers the exact PDF and preserves forms and annotations (object streams: ${useObjectStreams})`, async () => {
    const original = await documentBytes((doc, page) => {
      const text = doc.getForm().createTextField("Customer");
      text.setText("Fictional customer");
      text.addToPage(page, { x: 0, y: 0, width: 80, height: 20 });
      // Rewriting a later object must never redirect the exclusion into a string from the input.
      page.node.set(name("FolioTest"), PDFString.of("/ByteRange [0 0 0 0] /Contents <DECAFBAD>"));
      const form = doc.catalog.lookup(name("AcroForm"), PDFDict);
      form.set(name("Fields"), doc.context.register(form.lookup(name("Fields"), PDFArray)));
      page.node.set(name("Annots"), doc.context.register(page.node.lookup(name("Annots"), PDFArray)));
    }, useObjectStreams);
    const copy = Buffer.from(original);
    const staged = await prepareCertificatePdf(original);
    const output = staged.finish(cms);
    assert.ok(Buffer.isBuffer(staged.toSign));
    assert.ok(Buffer.isBuffer(output));
    assert.deepEqual(original, copy);
    assert.ok(output.length > original.length, "the signature is an incremental revision");
    assert.deepEqual(output.subarray(0, original.length), original);

    // pdf-lib independently resolves the actual field dictionary, including the object-stream case.
    const parsed = await PDFDocument.load(output, { updateMetadata: false });
    assert.equal(parsed.getForm().getTextField("Customer").getText(), "Fictional customer");
    const fields = fieldObjects(parsed);
    assert.equal(fields.length, 2);
    const { ref, field } = fields.find(({ field }) => field.get(name("FT")) === name("Sig"));
    const page = parsed.getPages()[0];
    assert.deepEqual(page.getSize(), { width: 200, height: 400 });
    assert.equal(page.node.lookup(name("FolioTest"), PDFString).decodeText(), "/ByteRange [0 0 0 0] /Contents <DECAFBAD>");
    assert.equal(page.node.lookup(name("Annots"), PDFArray).size(), 2);
    assert.ok(page.node.lookup(name("Annots"), PDFArray).asArray().includes(ref));
    assert.equal(field.get(name("P")), page.ref);
    assert.deepEqual(field.lookup(name("Rect")).asRectangle(), { x: 0, y: 0, width: 0, height: 0 });
    assert.equal(field.has(name("AP")), false);
    const sig = field.lookup(name("V"), PDFDict);
    assert.equal(sig.get(name("Type")), name("Sig"));
    assert.equal(sig.get(name("Filter")), name("PBAD_PAdES"));
    assert.equal(sig.get(name("SubFilter")), name("PBAD.PAdES"));
    const range = sig.lookup(name("ByteRange"), PDFArray).asArray().map((n) => n.asNumber());
    const [zero, start, end, remaining] = range;
    assert.equal(range.length, 4);
    assert.equal(zero, 0);
    assert.ok(start > original.length);
    assert.equal(end + remaining, output.length);
    const contents = sig.lookup(name("Contents"), PDFHexString);
    assert.equal(output.toString("ascii", start, end).toLowerCase(), `<${contents.asString().toLowerCase()}>`);
    assert.deepEqual(Buffer.from(contents.asBytes().subarray(0, cms.length)), cms);
    assert.ok(contents.asBytes().subarray(cms.length).every((n) => n === 0));
    const signedBytes = (pdf) => Buffer.concat([pdf.subarray(0, start), pdf.subarray(end)]);
    assert.deepEqual(signedBytes(output), staged.toSign);
    const tampered = Buffer.from(output);
    tampered[6] ^= 1;
    assert.notEqual(digest(signedBytes(tampered)), digest(staged.toSign));
    assert.deepEqual(signedBytes(staged.finish(Buffer.from([0x30, 0]))), staged.toSign);

    const refEntry = sig.lookup(name("Reference"), PDFArray).get(0);
    assert.ok(refEntry instanceof PDFRef);
    const mdp = parsed.context.lookup(refEntry, PDFDict);
    assert.equal(mdp.get(name("TransformMethod")), name("DocMDP"));
    assert.ok(mdp.get(name("TransformParams")) instanceof PDFRef);
    const params = mdp.lookup(name("TransformParams"), PDFDict);
    assert.equal(params.lookup(name("P"), PDFNumber).asNumber(), 2);
    assert.equal(params.get(name("V")), name("1.2"));
    assert.equal(parsed.catalog.has(name("Perms")), false);
    const esic = parsed.catalog.lookup(name("Extensions"), PDFDict).lookup(name("ESIC"), PDFDict);
    assert.equal(esic.get(name("BaseVersion")), name("1.7"));
    assert.equal(esic.lookup(name("ExtensionLevel"), PDFNumber).asNumber(), 2);
  });
}

test("the copy retains registered extensions and upgrades an older PDF through its catalog", async () => {
  const original = await documentBytes((doc) => {
    doc.catalog.set(name("Extensions"), doc.context.register(doc.context.obj({
      ADBE: { BaseVersion: "1.7", ExtensionLevel: 8 },
      ESIC: doc.context.register(doc.context.obj({ BaseVersion: "1.7", ExtensionLevel: 5 })),
    })));
  });
  original.write("1.4", 5, "ascii");
  const signed = (await prepareCertificatePdf(original)).finish(cms);
  assert.deepEqual(signed.subarray(0, original.length), original);
  const { catalog } = await PDFDocument.load(signed);
  assert.equal(catalog.get(name("Version")), name("1.7"));
  const extensions = catalog.lookup(name("Extensions"), PDFDict);
  assert.equal(extensions.lookup(name("ADBE"), PDFDict).lookup(name("ExtensionLevel")).asNumber(), 8);
  assert.equal(extensions.lookup(name("ESIC"), PDFDict).lookup(name("ExtensionLevel")).asNumber(), 5);
});

function existingField(doc, page, properties = {}) {
  const widget = doc.context.register(doc.context.obj({
    Type: "Annot", Subtype: "Widget", FT: "Sig", T: PDFString.of("ICP-Brasil"),
    Rect: [10, 20, 90, 40], P: page.ref, ...properties,
  }));
  page.node.set(name("Annots"), doc.context.obj([widget]));
  doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: [widget], SigFlags: 1 }));
}

test("a new field leaves a preallocated blank signature widget available for its intended signer", async () => {
  const original = await documentBytes((doc, page) => existingField(doc, page));
  const parsed = await PDFDocument.load((await prepareCertificatePdf(original)).finish(cms));
  const [blank, signed] = fieldObjects(parsed);
  assert.equal(blank.field.has(name("V")), false);
  assert.equal(blank.field.lookup(name("T")).decodeText(), "ICP-Brasil");
  assert.deepEqual(blank.field.lookup(name("Rect")).asArray().map((n) => n.asNumber()), [10, 20, 90, 40]);
  assert.notEqual(blank.field.lookup(name("T")).decodeText(), signed.field.lookup(name("T")).decodeText());
  assert.equal(signed.field.lookup(name("V")).get(name("Type")), name("Sig"));
});

test("a nested signature value is found even after an empty signature field", async () => {
  const original = await documentBytes((doc, page) => {
    existingField(doc, page);
    const value = doc.context.register(doc.context.obj({ ByteRange: [0, 1, 3, 4], Contents: PDFHexString.of("30") }));
    const child = doc.context.register(doc.context.obj({ T: PDFString.of("Child"), V: value }));
    const parent = doc.context.register(doc.context.obj({ FT: "Sig", T: PDFString.of("Group"), Kids: [child] }));
    doc.context.lookup(child).set(name("Parent"), parent);
    doc.catalog.lookup(name("AcroForm")).lookup(name("Fields")).push(parent);
  }, true);
  const copy = Buffer.from(original);
  await assert.rejects(prepareCertificatePdf(original), { code: "pdf_invalid" });
  assert.deepEqual(original, copy);
});

for (const key of ["SV", "Lock"]) {
  test(`a signature field with /${key} constraints cannot be bypassed by adding another field`, async () => {
    const input = await documentBytes((doc, page) => existingField(doc, page, { [key]: {} }));
    await assert.rejects(prepareCertificatePdf(input), /restri|constraint/i);
  });
}

test("an existing certification is detected without a signature field", async () => {
  const bytes = await documentBytes((doc) => {
    doc.catalog.set(name("Perms"), doc.context.obj({ DocMDP: doc.context.register(doc.context.obj({ Type: "Sig" })) }));
  });
  await assert.rejects(prepareCertificatePdf(bytes), { code: "pdf_invalid" });
});

test("encrypted and unparseable PDFs have actionable errors", async () => {
  const { PDF } = await import("@libpdf/core");
  const doc = await PDF.load(await documentBytes());
  doc.setProtection({ algorithm: "AES-256", ownerPassword: "invented", userPassword: "" });
  await assert.rejects(prepareCertificatePdf(await doc.save()), /encrypted|protected|criptografad|protegid/i);
  await assert.rejects(prepareCertificatePdf(Buffer.from("%PDF-1.7\nmalformed")), /invalid|damaged|unsupported|inválid|incompatível/i);
});

test("XFA forms and broken field references are refused instead of being replaced", async () => {
  const xfa = await documentBytes((doc) => doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: [], XFA: [] })));
  await assert.rejects(prepareCertificatePdf(xfa), /XFA/);
  const broken = await documentBytes((doc) => doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: PDFRef.of(900, 0) })));
  await assert.rejects(prepareCertificatePdf(broken), /malformed|invalid|unsupported|inválid|incompatível/i);
});

test("finish rejects empty and oversized CMS values without truncating them", async () => {
  const staged = await prepareCertificatePdf(await documentBytes());
  assert.throws(() => staged.finish(Buffer.alloc(0)), /CMS|signature|assinatura/i);
  assert.throws(() => staged.finish(Buffer.alloc(32769)), /CMS|signature|assinatura/i);
  const full = Buffer.alloc(32768, 0xab);
  const parsed = await PDFDocument.load(staged.finish(full));
  const stored = fieldObjects(parsed)[0].field.lookup(name("V")).lookup(name("Contents")).asBytes();
  assert.deepEqual(Buffer.from(stored), full);
});

test("archival metadata recognizes PDF/A-1 in both RDF forms and leaves PDF/A-2 metadata intact", async () => {
  for (const [part, rdf] of [
    [1, '<rdf:Description a:part="1"/>'],
    [1, '<rdf:Description><a:part>1</a:part></rdf:Description>'],
    [2, '<rdf:Description a:part="2"/>'],
  ]) {
    const xml = `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:a="http://www.aiim.org/pdfa/ns/id/">${rdf}</rdf:RDF>`;
    const original = await documentBytes((doc) => {
      doc.catalog.set(name("Metadata"), doc.context.register(doc.context.stream(xml, { Type: "Metadata", Subtype: "XML" })));
    });
    if (part === 1) await assert.rejects(prepareCertificatePdf(original), { code: "pdf_a1" });
    else {
      const parsed = await PDFDocument.load((await prepareCertificatePdf(original)).finish(cms));
      assert.equal(Buffer.from(parsed.catalog.lookup(name("Metadata")).getContents()).toString("utf8"), xml);
    }
  }
});

test("unsigned revisions can be signed but removing a signed field in a later revision cannot hide it", async () => {
  const { PDF, PdfArray, PdfName } = await import("@libpdf/core");
  const original = await documentBytes();
  const doc = await PDF.load(original);
  doc.getCatalog().set("PageLayout", PdfName.of("OneColumn"));
  const updated = await doc.save({ incremental: true });
  const signed = (await prepareCertificatePdf(updated)).finish(cms);
  assert.deepEqual(signed.subarray(0, updated.length), Buffer.from(updated));
  const edited = await PDF.load(signed);
  const resolve = (ref) => edited.getObject(ref);
  edited.getCatalog().getDict("AcroForm", resolve).set("Fields", new PdfArray());
  edited.getPage(0).dict.set("Annots", new PdfArray());
  const noVisibleFields = await edited.save({ incremental: true });
  const independent = await PDFDocument.load(noVisibleFields);
  assert.deepEqual(fieldObjects(independent), []);
  await assert.rejects(prepareCertificatePdf(noVisibleFields), { code: "pdf_signature_history" });
});

test("a second and a third approval preserve each previous revision and never repeat DocMDP", async () => {
  const original = await documentBytes(undefined, true);
  let source = original;
  for (let count = 1; count <= 3; count++) {
    const output = (await prepareCertificatePdf(source)).finish(cms);
    assert.deepEqual(output.subarray(0, source.length), source);
    const document = await PDFDocument.load(output);
    const fields = fieldObjects(document);
    assert.equal(fields.length, count);
    assert.equal(new Set(fields.map(({ field }) => field.lookup(name("T")).decodeText())).size, count);
    for (const [i, { field }] of fields.entries()) {
      assert.equal(field.lookup(name("V")).has(name("Reference")), i === 0);
    }
    source = output;
  }
  assert.equal((await inspectCertificatePdf(source)).signatureCount, 3);
});

test("the selected existing field is filled in place, even when it is too small for a stamp", async () => {
  const original = await documentBytes(existingField);
  const state = await inspectCertificatePdf(original);
  assert.equal(state.fields.length, 1);
  assert.equal(state.fields[0].allowVisibleStamp, false);
  assert.equal(state.hasSignedRevision, false);
  const [{ id, name: label, pageNumber, rect }] = state.fields;
  assert.equal(label, "ICP-Brasil");
  assert.equal(pageNumber, 1);
  assert.deepEqual(rect, [10, 20, 90, 40]);
  await assert.rejects(prepareCertificatePdf(original, appearance([10, 20, 90, 40], 1), id), { code: "invalid_placement" });
  await assert.rejects(prepareCertificatePdf(original, undefined, "missing"), { code: "pdf_field_unavailable" });
  const signed = (await prepareCertificatePdf(original, undefined, id)).finish(cms);
  const fields = fieldObjects(await PDFDocument.load(signed));
  assert.equal(fields.length, 1);
  assert.equal(fields[0].field.lookup(name("T")).decodeText(), label);
  assert.equal(fields[0].field.lookup(name("V")).get(name("Type")), name("Sig"));
  await assert.rejects(prepareCertificatePdf(signed, undefined, id), { code: "pdf_field_unavailable" });
});

function appearance(rect, pageNumber = 2) {
  return {
    placement: { pageNumber, rect },
    holder: "João da Conceição Ávila e Associação de Serviços de São José do Açúcar",
    taxId: { type: "CNPJ", value: "12.345.678/0001-95" },
    signedAt: "2026-02-03T01:07:09.000Z", utcOffsetMinutes: -180,
  };
}

function croppedDocument(rotation = 0, userUnit = 1) {
  return documentBytes(doc => {
    const page = doc.addPage();
    page.setMediaBox(40, 30, 500, 430);
    const parent = page.node.lookup(name("Parent"), PDFDict);
    parent.set(name("CropBox"), doc.context.register(doc.context.obj([20, 60, 460, 490])));
    parent.set(name("Rotate"), PDFNumber.of(rotation));
    page.node.set(name("UserUnit"), PDFNumber.of(userUnit));
    const link = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [40, 60, 45, 64], Border: [0, 0, 0] }));
    page.node.set(name("Annots"), doc.context.register(doc.context.obj([link])));
  }, true);
}

test("the printable appearance belongs to the signature on the chosen page and its bytes are signed", async () => {
  const original = await croppedDocument();
  const mark = appearance([67, 335, 297, 417]);
  const staged = await prepareCertificatePdf(original, mark);
  const output = staged.finish(cms);
  assert.deepEqual(output.subarray(0, original.length), original);
  const parsed = await PDFDocument.load(output);
  const fields = fieldObjects(parsed);
  assert.equal(fields.length, 1);
  const [{ ref, field }] = fields;
  const [first, second] = parsed.getPages();
  assert.equal(field.get(name("FT")), name("Sig"));
  assert.equal(field.get(name("P")), second.ref);
  assert.ok(!first.node.Annots()?.asArray().includes(ref));
  const annots = second.node.Annots().asArray();
  assert.equal(annots.length, 2);
  assert.equal(parsed.context.lookup(annots[0]).get(name("Subtype")), name("Link"));
  assert.equal(annots[1], ref);
  assert.deepEqual(field.lookup(name("Rect")).asArray().map(n => n.asNumber()), mark.placement.rect);
  assert.equal(field.lookup(name("F")).asNumber() & 7, 4, "printable, visible widget");
  const normal = field.lookup(name("AP")).lookup(name("N"));
  assert.equal(normal.dict.get(name("Subtype")), name("Form"));
  const font = normal.dict.lookup(name("Resources")).lookup(name("Font")).values()[0];
  const cid = parsed.context.lookup(font).lookup(name("DescendantFonts")).lookup(0);
  assert.ok(cid.lookup(name("FontDescriptor")).lookup(name("FontFile2")).getContents().length > 0);
  const sig = field.lookup(name("V"));
  assert.equal(sig.lookup(name("M")).decodeDate().toISOString(), mark.signedAt);
  const [, start, end, rest] = sig.lookup(name("ByteRange")).asArray().map(n => n.asNumber());
  assert.equal(end + rest, output.length);
  const covered = bytes => Buffer.concat([bytes.subarray(0, start), bytes.subarray(end)]);
  assert.deepEqual(covered(output), staged.toSign);
  const streamBytes = Buffer.from(normal.getContents());
  const offset = output.indexOf(streamBytes, original.length);
  assert.ok(offset >= original.length && streamBytes.length > 0);
  assert.ok(offset + streamBytes.length <= start || offset >= end);
  const altered = Buffer.from(output);
  altered[offset + Math.floor(streamBytes.length / 2)] ^= 1;
  assert.notEqual(digest(covered(altered)), digest(staged.toSign));
});

test("shared empty annotation and field arrays do not place the signature on other pages", async () => {
  const original = await documentBytes((doc, first) => {
    const second = doc.addPage([300, 400]);
    const shared = doc.context.register(doc.context.obj([]));
    doc.catalog.set(name("AcroForm"), doc.context.register(doc.context.obj({ Fields: shared })));
    first.node.set(name("Annots"), shared);
    second.node.set(name("Annots"), shared);
  });
  const parsed = await PDFDocument.load((await prepareCertificatePdf(original, appearance([20, 60, 250, 142]))).finish(cms));
  const fields = fieldObjects(parsed);
  assert.equal(fields.length, 1);
  assert.deepEqual(parsed.getPage(0).node.Annots().asArray(), []);
  assert.deepEqual(parsed.getPage(1).node.Annots().asArray(), [fields[0].ref]);
});

test("the printed stamp stays upright and in the same position on all four inherited page rotations", async () => {
  const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const { createCanvas } = require("@napi-rs/canvas");
  let upright;
  // Each rectangle represents screen (27,43) to (257,125) on the effective CropBox [40,60,460,460].
  for (const [rotation, rect] of [
    [0, [67, 335, 297, 417]], [90, [83, 87, 165, 317]],
    [180, [203, 103, 433, 185]], [270, [335, 203, 417, 433]],
  ]) {
    const mark = appearance(rect);
    const staged = await prepareCertificatePdf(await croppedDocument(rotation), mark);
    const task = getDocument({ data: Uint8Array.from(staged.finish(cms)), disableFontFace: true, useSystemFonts: false });
    try {
      const pdf = await task.promise;
      const page = await pdf.getPage(2);
      assert.deepEqual(page.view, [40, 60, 460, 460]);
      const operators = await page.getOperatorList({ intent: "print" });
      const text = operators.fnArray.flatMap((op, i) => op === OPS.showText
        ? operators.argsArray[i][0].map(glyph => glyph.unicode).join("") : []).join(" ");
      assert.ok(text.includes("Assinado digitalmente"), text);
      assert.ok(text.includes(mark.holder), text);
      assert.match(text, /CNPJ.*12\.345\.678\/0001-95/);
      assert.match(text, /02\/02\/2026.*22:07:09.*UTC-03:00/);
      assert.ok(text.includes("ICP-Brasil"));
      const sizes = operators.fnArray.flatMap((op, i) => op === OPS.setFont ? [operators.argsArray[i][1]] : []);
      assert.ok(sizes.length > 0 && Math.min(...sizes) >= 8, "reflow the long name before shrinking other lines");
      const viewport = page.getViewport({ scale: 1 });
      const canvas = createCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport, intent: "print" }).promise;
      const context = canvas.getContext("2d");
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let interiorInk = 0, outsideInk = 0;
      const inkMask = [];
      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          const dark = pixels[(y * canvas.width + x) * 4] < 160;
          if (x >= 27 && x < 257 && y >= 43 && y < 125) {
            inkMask.push(dark);
            if (dark && x >= 30 && x < 254 && y >= 46 && y < 122) interiorInk++;
          } else if (dark) outsideInk++;
        }
      }
      assert.ok(interiorInk > 500, "stamp text must be visible in the selected rectangle");
      assert.equal(outsideInk, 0);
      if (upright) {
        const changed = inkMask.filter((ink, i) => ink !== upright[i]).length;
        assert.ok(changed < inkMask.length / 100, "printed ink changed orientation at " + rotation + " degrees");
      } else upright = inkMask;
    } finally { await task.destroy(); }
  }
});

test("a visible placement must fit the selected page's displayed crop and a readable stamp", async () => {
  const original = await croppedDocument();
  for (const mark of [
    appearance([50, 80, 220, 150], 0), appearance([50, 80, 220, 150], 3),
    appearance([50, 80, 220, 150], 1.5), appearance([50, 80, 220]),
    appearance([NaN, 80, 220, 150]), appearance([50, 80, Infinity, 150]),
    appearance([220, 150, 50, 80]), appearance([50, 80, 50, 150]),
    appearance([39, 80, 220, 150]), appearance([50, 59, 220, 150]),
    appearance([270, 80, 461, 150]), appearance([50, 370, 220, 461]),
    appearance([50, 80, 179, 150]), appearance([50, 80, 220, 133]),
  ]) await assert.rejects(prepareCertificatePdf(original, mark), { code: "invalid_placement" });
  const scaled = await croppedDocument(90, 2);
  const mark = appearance([40, 60, 67, 125]);
  delete mark.taxId;
  const signed = (await prepareCertificatePdf(scaled, mark)).finish(cms);
  const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(signed) });
  try {
    const page = await (await task.promise).getPage(2);
    assert.equal(page.userUnit, 2);
    const ops = await page.getOperatorList({ intent: "print" });
    const text = ops.fnArray.flatMap((op, i) => op === OPS.showText ? ops.argsArray[i][0].map(g => g.unicode).join("") : []).join(" ");
    assert.ok(text.includes(mark.holder));
    assert.doesNotMatch(text, /CNPJ|CPF/);
  } finally { await task.destroy(); }
});

test("viewport rounding at a fractional CropBox edge snaps to the page, and an actual overrun is refused", async () => {
  const original = await documentBytes((doc, first) => {
    first.setMediaBox(0, 0, 600, 800);
    first.node.set(name("CropBox"), doc.context.obj([7.3, 8.7, 507.81, 733.23]));
    first.node.set(name("Rotate"), PDFNumber.of(90));
  });
  const rounded = appearance([7.300000000000011, 8.699999999999989, 89.30000000000001, 238.7], 1);
  const parsed = await PDFDocument.load((await prepareCertificatePdf(original, rounded)).finish(cms));
  const rect = fieldObjects(parsed)[0].field.lookup(name("Rect")).asArray().map(n => n.asNumber());
  assert.deepEqual(rect.slice(0, 2), [7.3, 8.7]);
  assert.ok(Math.abs(rect[2] - 89.3) < 1e-12 && rect[3] === 238.7);
  await assert.rejects(prepareCertificatePdf(original, appearance([7.3, 8.699999, 89.3, 238.7], 1)), { code: "invalid_placement" });
});

test("a holder with an unavailable glyph can sign the same document with the visible mark off", async () => {
  const original = await croppedDocument();
  const mark = appearance([67, 335, 297, 417]);
  mark.holder = "林 da Silva";
  await assert.rejects(prepareCertificatePdf(original, mark), { code: "stamp_glyph" });
  const invisible = await PDFDocument.load((await prepareCertificatePdf(original)).finish(cms));
  const [{ field }] = fieldObjects(invisible);
  assert.equal(field.get(name("FT")), name("Sig"));
  assert.equal(field.has(name("AP")), false);
});

// Construct the previous revision with an independent serializer. A fixed-width
// range allows inserting the fixture's real offsets without changing its xref.
async function externalSignature({ permission, lock, timestamp = false, restrictedBlank = false, signedSeed = false, lockPermission, sigFlags = 3 } = {}) {
  const payload = "30820101DECAFBAD000000";
  const rangeToken = "[ 0 7111111111 7222222222 7333333333 ]";
  const input = await documentBytes((doc, page) => {
    const obj = values => doc.context.obj(values);
    const register = values => doc.context.register(obj(values));
    const refs = [];
    if (permission) refs.push(register({ TransformMethod: "DocMDP", TransformParams: register({ P: permission }) }));
    if (lock) refs.push(register({ TransformMethod: "FieldMDP", TransformParams: register({
      Action: lock.action, ...(lock.names ? { Fields: lock.names.map(PDFString.of) } : {}),
    }) }));
    const value = register({
      Type: timestamp ? "DocTimeStamp" : "Sig", Filter: "Adobe.PPKLite",
      SubFilter: timestamp ? "ETSI.RFC3161" : "adbe.pkcs7.detached",
      ...(refs.length ? { Reference: refs } : {}),
      ByteRange: [0, 7111111111, 7222222222, 7333333333], Contents: PDFHexString.of(payload),
    });
    if (permission) doc.catalog.set(name("Perms"), obj({ DocMDP: value }));
    doc.catalog.set(name("DSS"), register({ VRI: {}, Certs: [], OCSPs: [], CRLs: [] }));
    const signed = register({
      FT: "Sig", T: PDFString.of("External"), V: value, Subtype: "Widget", Rect: [0, 0, 0, 0],
      ...(signedSeed ? { SV: { Filter: "Adobe.PPKLite" } } : {}),
      ...(lockPermission ? { Lock: { Action: "Include", Fields: [], P: lockPermission } } : {}),
    });
    const reserved = register({ FT: "Sig", T: PDFString.of("Consents") });
    const sequence = register({ T: PDFString.of("Second"), Parent: reserved, ...(restrictedBlank ? { Lock: {} } : {}) });
    const placement = register({ Subtype: "Widget", Parent: sequence, Rect: [5, 20, 195, 90] });
    doc.context.lookup(reserved).set(name("Kids"), obj([sequence]));
    doc.context.lookup(sequence).set(name("Kids"), obj([placement]));
    doc.catalog.set(name("AcroForm"), register({ Fields: [signed, reserved], ...(sigFlags === null ? {} : { SigFlags: sigFlags }) }));
    page.node.set(name("Annots"), obj([signed, placement]));
  });
  const start = input.indexOf("<" + payload + ">");
  const pos = input.indexOf(rangeToken);
  assert.ok(start > 0 && pos > 0);
  const end = start + payload.length + 2;
  const actual = "[0 " + start + " " + end + " " + (input.length - end) + "]";
  input.write(actual.padEnd(rangeToken.length, " "), pos, "ascii");
  return input;
}

test("an external approval permits a new visible signature, preserving its field, DSS and sealed bytes", async () => {
  const source = await externalSignature();
  const policy = await inspectCertificatePdf(source);
  assert.equal(policy.allowNewVisible, true);
  assert.equal(policy.fields[0].allowVisibleStamp, false, "a separate widget can still be filled without changing its appearance");
  const output = (await prepareCertificatePdf(source, appearance([5, 20, 195, 90], 1))).finish(cms);
  assert.deepEqual(output.subarray(0, source.length), source);
  const pdf = await PDFDocument.load(output);
  assert.ok(pdf.catalog.lookup(name("DSS")).has(name("VRI")));
  assert.ok(pdf.catalog.lookup(name("Extensions")).has(name("ESIC")));
  const fields = pdf.getForm().getFields();
  assert.deepEqual(fields.map(f => f.getName()), ["External", "Consents.Second", "ICP-Brasil"]);
  assert.ok(fields[2].acroField.dict.has(name("AP")));
  assert.equal(fields[2].acroField.dict.lookup(name("V")).has(name("Reference")), false);
});

test("a timestamp is retained without counting it as a signer or adding a certification", async () => {
  const file = await externalSignature({ timestamp: true });
  assert.equal((await inspectCertificatePdf(file)).signatureCount, 0);
  assert.equal((await inspectCertificatePdf(file)).hasSignedRevision, true);
  const output = (await prepareCertificatePdf(file)).finish(cms);
  assert.equal((await inspectCertificatePdf(output)).signatureCount, 1);
  assert.deepEqual(output.subarray(0, file.length), file);
  const pdf = await PDFDocument.load(output);
  const fields = pdf.getForm().getFields();
  assert.equal(fields[0].acroField.dict.lookup(name("V")).get(name("Type")), name("DocTimeStamp"));
  assert.equal(fields[2].acroField.dict.lookup(name("V")).has(name("Reference")), false);
});

test("DocMDP forbids signing at P=1 and permits an existing field or a new invisible approval at P=2/3", async () => {
  await assert.rejects(inspectCertificatePdf(await externalSignature({ permission: 1 })), { code: "pdf_signing_forbidden" });
  for (const permission of [2, 3]) {
    const input = await externalSignature({ permission });
    const state = await inspectCertificatePdf(input);
    assert.equal(state.signatureCount, 1);
    assert.equal(state.allowNewVisible, false);
    assert.equal(state.allowNewInvisible, true);
    const [choice] = state.fields;
    assert.equal(choice.name, "Consents.Second");
    const mark = appearance(choice.rect, choice.pageNumber);
    await assert.rejects(prepareCertificatePdf(input, mark), { code: "pdf_signing_forbidden" });
    await assert.rejects(prepareCertificatePdf(input, appearance([5, 22, 195, 92], 1), choice.id), { code: "invalid_placement" });
    assert.equal(choice.allowVisibleStamp, false, "separate widget in a certified document");
    await assert.rejects(prepareCertificatePdf(input, mark, choice.id), { code: "invalid_placement" });
    const output = (await prepareCertificatePdf(input, undefined, choice.id)).finish(cms);
    assert.deepEqual(output.subarray(0, input.length), input);
    const pdf = await PDFDocument.load(output);
    const fields = pdf.getForm().getFields();
    assert.deepEqual(fields.map(f => f.getName()), ["External", "Consents.Second"]);
    assert.equal(fields[1].acroField.dict.lookup(name("V")).has(name("Reference")), false);
    const widget = fields[1].acroField.dict.lookup(name("Kids")).lookup(0);
    assert.equal(widget.has(name("AP")), false);
    assert.deepEqual(widget.lookup(name("Rect")).asArray().map(n => n.asNumber()), choice.rect);
    assert.equal(pdf.catalog.lookup(name("Perms")).get(name("DocMDP")).toString(), fields[0].acroField.dict.get(name("V")).toString());
    assert.equal((await inspectCertificatePdf((await prepareCertificatePdf(input)).finish(cms))).signatureCount, 2);
  }
});

test("FieldMDP locks apply to qualified fields, descendants and new signature fields", async () => {
  const base = await externalSignature();
  const fieldId = (await inspectCertificatePdf(base)).fields[0].id;
  const include = await externalSignature({ lock: { action: "Include", names: ["Consents"] } });
  const filtered = await inspectCertificatePdf(include);
  assert.deepEqual(filtered.fields, []);
  assert.equal(filtered.allowNewInvisible, true);
  await assert.rejects(prepareCertificatePdf(include, undefined, fieldId), { code: "pdf_field_unavailable" });

  const exclude = await externalSignature({ lock: { action: "Exclude", names: ["Consents.Second"] } });
  const only = await inspectCertificatePdf(exclude);
  assert.deepEqual(only.fields.map(f => f.name), ["Consents.Second"]);
  assert.equal(only.allowNewVisible, false);
  assert.equal(only.allowNewInvisible, false);
  await assert.rejects(prepareCertificatePdf(exclude), { code: "pdf_signing_forbidden" });
  assert.deepEqual((await prepareCertificatePdf(exclude, undefined, only.fields[0].id)).finish(cms).subarray(0, exclude.length), exclude);
  await assert.rejects(inspectCertificatePdf(await externalSignature({ lock: { action: "All" } })), { code: "pdf_signing_forbidden" });
  await assert.rejects(inspectCertificatePdf(await externalSignature({ lock: { action: "Unknown" } })), { code: "pdf_restricted_field" });
});

test("a later xref cannot loosen signed DocMDP or change the signature dictionary", async () => {
  const { PDF, PdfNumber, PdfName } = await import("@libpdf/core");
  for (const mode of ["permission", "signature", "catalog"]) {
    const source = await externalSignature({ permission: 1 });
    const pdf = await PDF.load(source);
    const resolve = r => pdf.getObject(r);
    const perms = pdf.getCatalog().getDict("Perms", resolve);
    const sig = perms.getDict("DocMDP", resolve);
    if (mode === "permission") {
      sig.getArray("Reference", resolve).at(0, resolve).getDict("TransformParams", resolve).set("P", PdfNumber.of(3));
    } else if (mode === "signature") {
      sig.set("Filter", PdfName.of("PBAD_PAdES"));
    } else {
      pdf.getCatalog().delete("Perms");
    }
    const updated = await pdf.save({ incremental: true });
    await assert.rejects(inspectCertificatePdf(updated), { code: "pdf_signature_history" });
  }
});

test("existing merged fields retain their original position; invisible, hidden and NoView widgets cannot receive a stamp", async () => {
  for (const flag of [0, 4, 1, 2, 32]) {
    const source = await documentBytes((doc, page) => existingField(doc, page, { Rect: [10, 20, 195, 90], F: flag }));
    const [field] = (await inspectCertificatePdf(source)).fields;
    assert.equal(field.allowVisibleStamp, flag === 0 || flag === 4);
    assert.equal(field.printsStamp, flag === 4);
    const mark = appearance(field.rect, field.pageNumber);
    if (flag !== 0 && flag !== 4) {
      await assert.rejects(prepareCertificatePdf(source, mark, field.id), { code: "invalid_placement" });
      assert.ok((await prepareCertificatePdf(source, undefined, field.id)).finish(cms));
    } else {
      const pdf = await PDFDocument.load((await prepareCertificatePdf(source, mark, field.id)).finish(cms));
      assert.equal(fieldObjects(pdf).length, 1);
      assert.ok(fieldObjects(pdf)[0].field.has(name("AP")));
      assert.equal(fieldObjects(pdf)[0].field.lookup(name("F")).asNumber(), flag);
    }
  }
});

test("eight-byte xref stream offsets preserve previous revisions when countersigning", async () => {
  const source = await externalSignature();
  const previous = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(source.toString("latin1"))[1]);
  const document = await PDFDocument.load(source);
  const num = document.context.largestObjectNumber + 1;
  const offset = source.length + 1;
  const bytes = Buffer.alloc(11);
  bytes[0] = 1;
  bytes.writeBigUInt64BE(BigInt(offset), 1);
  const header = "\n" + num + " 0 obj\n<< /Type /XRef /Size " + (num + 1) + " /Root " + document.context.trailerInfo.Root
    + " /Index [" + num + " 1] /Prev " + previous + " /W [1 8 2] /Length 11 >>\nstream\n";
  const file = Buffer.concat([source, Buffer.from(header), bytes, Buffer.from("\nendstream\nendobj\nstartxref\n" + offset + "\n%%EOF\n")]);
  assert.equal((await PDFDocument.load(file)).getForm().getFields().length, 2);
  assert.equal((await inspectCertificatePdf(file)).signatureCount, 1);
  const signed = (await prepareCertificatePdf(file)).finish(cms);
  assert.deepEqual(signed.subarray(0, file.length), file);
  assert.equal((await inspectCertificatePdf(signed)).signatureCount, 2);

  // Same valid xref structure, with only its encoded offset changed. Exercise the
  // parser's width guard before any attempt to resolve the out-of-file object.
  const overflow = Buffer.from(file);
  overflow.writeBigUInt64BE(1n << 48n, source.length + Buffer.byteLength(header) + 1);
  const { PDF } = await import("@libpdf/core");
  await assert.rejects(PDF.load(overflow, { lenient: false }), {
    name: "XRefParseError", message: "XRef stream offset exceeds 48 bits",
  });
  await assert.rejects(inspectCertificatePdf(overflow), { code: "pdf_invalid" });
});

test("removing a reserved signature field's restrictions after signing cannot open a new destination", async () => {
  const source = await externalSignature({ restrictedBlank: true });
  await assert.rejects(inspectCertificatePdf(source), { code: "pdf_restricted_field" });
  const { PDF } = await import("@libpdf/core");
  const pdf = await PDF.load(source);
  const resolve = ref => pdf.getObject(ref);
  const fields = pdf.getCatalog().getDict("AcroForm", resolve).getArray("Fields", resolve);
  fields.at(1, resolve).getArray("Kids", resolve).at(0, resolve).delete("Lock");
  const reopened = await pdf.save({ incremental: true });
  await assert.rejects(inspectCertificatePdf(reopened), { code: "pdf_signature_history" });
});

test("updating an ESIC entry shared by another extension preserves that extension's declaration", async () => {
  const file = await documentBytes(doc => {
    const shared = doc.context.register(doc.context.obj({ BaseVersion: "1.7", ExtensionLevel: 1 }));
    doc.catalog.set(name("Extensions"), doc.context.register(doc.context.obj({ Example: shared, ESIC: shared })));
  });
  const result = await PDFDocument.load((await prepareCertificatePdf(file)).finish(cms));
  const extensions = result.catalog.lookup(name("Extensions"));
  assert.equal(extensions.lookup(name("Example")).lookup(name("ExtensionLevel")).asNumber(), 1);
  assert.equal(extensions.lookup(name("ESIC")).lookup(name("ExtensionLevel")).asNumber(), 2);
});

test("seed values on a filled field allow an independently chosen new approval", async () => {
  const input = await externalSignature({ signedSeed: true, permission: 2 });
  const options = await inspectCertificatePdf(input);
  assert.equal(options.allowNewInvisible, true);
  const output = (await prepareCertificatePdf(input)).finish(cms);
  const pdf = await PDFDocument.load(output);
  assert.equal(fieldObjects(pdf)[0].field.lookup(name("SV")).get(name("Filter")), name("Adobe.PPKLite"));
  assert.equal((await inspectCertificatePdf(output)).signatureCount, 2);
});

test("DocMDP without catalog permissions and a signed field lock with /P both limit new visible fields", async () => {
  const ours = (await prepareCertificatePdf(await documentBytes())).finish(cms);
  const withLock = await externalSignature({ lockPermission: 2 });
  for (const source of [ours, withLock]) {
    const policy = await inspectCertificatePdf(source);
    assert.equal(policy.allowNewVisible, false);
    assert.equal(policy.allowNewInvisible, true);
    await assert.rejects(prepareCertificatePdf(source, appearance([5, 20, 195, 90], 1)), { code: "pdf_signing_forbidden" });
    assert.ok((await prepareCertificatePdf(source)).finish(cms));
  }
});

test("repeated instances of an ordinary form field remain available after signing", async () => {
  const input = await documentBytes((doc, page) => {
    const instances = [0, 30].map(bottom => doc.context.register(doc.context.obj({
      Type: "Annot", Subtype: "Widget", FT: "Tx", T: PDFString.of("Repeated"),
      V: PDFString.of("Initial"), Rect: [0, bottom, 120, bottom + 25], P: page.ref,
    })));
    page.node.set(name("Annots"), doc.context.obj(instances));
    doc.catalog.set(name("AcroForm"), doc.context.obj({ Fields: instances }));
  });
  const output = (await prepareCertificatePdf(input)).finish(cms);
  const fields = fieldObjects(await PDFDocument.load(output));
  assert.equal(fields.length, 3);
  assert.deepEqual(fields.slice(0, 2).map(f => f.field.lookup(name("V")).decodeText()), ["Initial", "Initial"]);
});

test("approval preserves SigFlags of a previously signed form including its absence", async () => {
  for (const sigFlags of [null, 1, 3]) {
    const input = await externalSignature({ sigFlags });
    const output = (await prepareCertificatePdf(input)).finish(cms);
    const form = (await PDFDocument.load(output)).catalog.lookup(name("AcroForm"));
    assert.equal(form.lookup(name("SigFlags"))?.asNumber(), sigFlags ?? undefined);
  }
});
