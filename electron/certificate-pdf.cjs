const CMS_BYTES = 32 * 1024;
const EMPTY_RANGE = "[0 0000000000 0000000000 0000000000]";
const EMPTY_CONTENTS = `<${"0".repeat(CMS_BYTES * 2)}>`;

const { loadCertificatePdf, inspectCertificatePdf, entry, fail, normalizeError } = require("./certificate-pdf-inspection.cjs");

// The PDF serializer supplies absolute positions as it writes our two values. Bytes
// supplied by the document are never searched for placeholder syntax.
function reserve(syntax) {
  return {
    type: "raw",
    offset: -1,
    toBytes(writer) {
      this.offset = writer.position;
      writer.writeAscii(syntax);
    },
  };
}

async function prepareCertificatePdf(bytes, appearance, fieldId) {
  const { PdfDict, PdfArray, PdfName, PdfNumber, PdfString } = await import("@libpdf/core");
  try {
    const { original, pdf, state } = await loadCertificatePdf(bytes);
    const { resolve, catalog, pages, fieldName, options } = state;
    const selected = fieldId === undefined ? undefined : state.candidates.get(fieldId);
    if (fieldId !== undefined && !selected) fail("pdf_field_unavailable");
    if (!selected && !(appearance ? options.allowNewVisible : options.allowNewInvisible)) {
      fail(state.restrictedFields ? "pdf_restricted_field" : "pdf_signing_forbidden");
    }
    if (selected && appearance) {
      const { pageNumber, rect } = selected.info;
      const placement = appearance.placement;
      if (!selected.info.allowVisibleStamp || placement?.pageNumber !== pageNumber || !Array.isArray(placement.rect) || placement.rect.length !== 4
        || rect.some((value, i) => value !== placement.rect[i])) fail("invalid_placement");
    }
    const mark = appearance === undefined ? undefined
      : await require("./certificate-appearance.cjs").prepareAppearance(pdf, pages, appearance, fail);
    const page = mark?.page ?? pages[0];
    const form = state.form ?? new PdfDict();
    if (!state.form) {
      catalog.set("AcroForm", pdf.register(form));
    }

    const priorExtensions = entry(catalog, "Extensions", "dict", resolve);
    const extensions = priorExtensions ?? new PdfDict();
    const priorEsic = entry(extensions, "ESIC", "dict", resolve);
    const esic = priorEsic ?? new PdfDict();
    const baseVersion = entry(esic, "BaseVersion", "name", resolve)?.value;
    const catalogVersion = entry(catalog, "Version", "name", resolve)?.value;
    const supportedVersion = /^(1\.[0-7]|2\.0)$/;
    if (![pdf.version, catalogVersion, baseVersion].filter(Boolean).every((v) => supportedVersion.test(v))) {
      fail("pdf_unsupported");
    }
    if (Math.max(Number(pdf.version), Number(catalogVersion ?? 0)) < 1.7) pdf.upgradeVersion("1.7");
    const level = entry(esic, "ExtensionLevel", "number", resolve)?.value ?? 0;
    if (!Number.isSafeInteger(level) || level < 0) fail("pdf_invalid");
    if (Number(baseVersion ?? 0) < 1.7 || level < 2) {
      // Other extension names or catalog entries may share either dictionary.
      const updatedEsic = esic.clone();
      if (Number(baseVersion ?? 0) < 1.7) updatedEsic.set("BaseVersion", PdfName.of("1.7"));
      if (level < 2) updatedEsic.set("ExtensionLevel", PdfNumber.of(2));
      const updatedExtensions = extensions.clone();
      updatedExtensions.set("ESIC", updatedEsic);
      catalog.set("Extensions", updatedExtensions);
    }

    // ITI VALIDAR developer guide, chapter VI. Subsequent form filling and signing
    // are allowed. The guide recommends omitting the catalog /Perms /DocMDP entry.
    let references;
    if (state.signatures.size === 0) {
      const params = pdf.register(PdfDict.of({
        Type: PdfName.of("TransformParams"), P: PdfNumber.of(2), V: PdfName.of("1.2"),
      }));
      const reference = pdf.register(PdfDict.of({
        Type: PdfName.of("SigRef"), TransformMethod: PdfName.of("DocMDP"), TransformParams: params,
      }));
      references = PdfArray.of(reference);
    }
    const range = reserve(EMPTY_RANGE);
    const contents = reserve(EMPTY_CONTENTS);
    const date = (appearance?.signedAt ?? new Date().toISOString()).slice(0, 19).replace(/[-:T]/g, "");
    const signature = pdf.register(PdfDict.of({
      Type: PdfName.of("Sig"), Filter: PdfName.of("PBAD_PAdES"), SubFilter: PdfName.of("PBAD.PAdES"),
      M: PdfString.fromString(`D:${date}Z`), ByteRange: range, Contents: contents,
      ...(references ? { Reference: references } : {}),
    }));
    if (selected) {
      selected.field.set("V", signature);
      if (mark) selected.widget.set("AP", PdfDict.of({ N: mark.normal }));
    } else {
      const widget = pdf.register(PdfDict.of({
        Type: PdfName.of("Annot"), Subtype: PdfName.of("Widget"), FT: PdfName.of("Sig"),
        T: PdfString.fromString(fieldName), V: signature, P: page.ref,
        Rect: new PdfArray((mark?.rect ?? [0, 0, 0, 0]).map(PdfNumber.of)), F: PdfNumber.of(132),
        ...(mark ? { AP: PdfDict.of({ N: mark.normal }) } : {}),
      }));
      // Independent lists preserve PDFs that share an indirect array between pages or with the field tree.
      form.set("Fields", new PdfArray([...(state.fields ?? []), widget]));
      const annots = entry(page.dict, "Annots", "array", resolve);
      page.dict.set("Annots", new PdfArray([...(annots ?? []), widget]));
    }
    const flags = entry(form, "SigFlags", "number", resolve)?.value ?? 0;
    if (!Number.isInteger(flags) || flags < 0 || flags > 0x7fffffff) fail("pdf_invalid");
    // Retrofitting an earlier signer's form flags can invalidate their modification policy.
    if (!options.hasSignedRevision && (flags & 3) !== 3) form.set("SigFlags", PdfNumber.of(flags | 3));
    const saved = await pdf.save({ incremental: true, subsetFonts: true });
    const prepared = Buffer.from(saved.buffer, saved.byteOffset, saved.byteLength);
    const start = contents.offset;
    const end = start + EMPTY_CONTENTS.length;
    const actualRange = `[0 ${start} ${end} ${prepared.length - end}]`;
    if (range.offset < original.length || range.offset + EMPTY_RANGE.length > start
      || end >= prepared.length || actualRange.length > EMPTY_RANGE.length
      || !prepared.subarray(0, original.length).equals(original)
      || prepared.toString("latin1", range.offset, range.offset + EMPTY_RANGE.length) !== EMPTY_RANGE
      || prepared.toString("latin1", start, end) !== EMPTY_CONTENTS) fail("pdf_signature_failed");
    prepared.write(actualRange.padEnd(EMPTY_RANGE.length, " "), range.offset, "ascii");
    return {
      toSign: Buffer.concat([prepared.subarray(0, start), prepared.subarray(end)]),
      finish(cms) {
        if (!(cms instanceof Uint8Array) || !cms.length || cms.length > CMS_BYTES) fail("cms_size");
        const output = Buffer.from(prepared);
        output.write(Buffer.from(cms).toString("hex"), start + 1, "ascii");
        return output;
      },
    };
  } catch (error) {
    normalizeError(error);
  }
}

module.exports = { prepareCertificatePdf, inspectCertificatePdf };
