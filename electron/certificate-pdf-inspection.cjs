const { createHash } = require("node:crypto");

const messages = {
  pdf_invalid: "This PDF is damaged or has an invalid document structure.",
  pdf_encrypted: "Encrypted PDFs cannot be signed in Odisigner PDF.",
  pdf_signing_forbidden: "The document permissions do not allow this signature.",
  pdf_signature_history: "A previous signature or signing permission changed between PDF revisions.",
  pdf_field_unavailable: "This signature field is unavailable. Select an available field.",
  pdf_restricted_field: "This form contains a signature field with signing restrictions.",
  pdf_xfa: "Odisigner PDF cannot sign XFA forms.",
  pdf_a1: "PDF/A-1 does not support this signature. Choose a PDF/A-2 or later copy.",
  pdf_unsupported: "Odisigner PDF cannot sign this PDF format.",
  pdf_signature_failed: "Odisigner PDF could not prepare the PDF signature.",
  invalid_placement: "Choose a position and size that fit the page.",
  stamp_glyph: "This font cannot display the holder's name. Turn off the visible stamp to sign.",
  cms_size: "The CMS signature is empty or exceeds 32 KiB.",
};

function fail(code) {
  throw Object.assign(new Error(messages[code]), { code });
}

function resolveValue(raw, resolve) {
  if (raw?.type !== "ref") return raw;
  return resolve(raw) ?? fail("pdf_invalid");
}

function entry(dict, key, type, resolve) {
  const value = resolveValue(dict.get(key), resolve);
  if (!value || value.type === "null") return undefined;
  if (type && value.type !== type) fail("pdf_invalid");
  return value;
}

function startXref(bytes) {
  let end = bytes.length;
  while (end && [0, 9, 10, 12, 13, 32].includes(bytes[end - 1])) end--;
  const tail = bytes.toString("latin1", Math.max(0, end - 1024), end);
  const marker = /[\r\n]startxref[\x00\t\n\f\r ]+(\d+)[\x00\t\n\f\r ]+%%EOF$/.exec(tail);
  const offset = marker && Number(marker[1]);
  if (!Number.isSafeInteger(offset) || offset < 1 || offset >= end) fail("pdf_invalid");
  return offset;
}

// In a linearized file, the first-page trailer points *forward* to another xref in
// the same revision (ISO 32000-1, Annex F). The first indirect object identifies it.
function isLinearizedRevision(pdf, bytes, currentOffset, PdfRef) {
  const first = /^%PDF-[^\r\n]*[\r\n]\s*(?:%[^\r\n]*[\r\n]\s*)*(\d+)\s+(\d+)\s+obj\b/
    .exec(bytes.toString("latin1", 0, 1024));
  if (!first) return false;
  const params = pdf.getObject(PdfRef.of(Number(first[1]), Number(first[2])));
  if (params?.type !== "dict" || params.getNumber("Linearized")?.value !== 1) return false;
  const length = params.getNumber("L")?.value;
  return Number.isSafeInteger(length) && length > currentOffset && length <= bytes.length
    && params.has("H") && params.has("T") && params.has("O") && params.has("N")
    && startXref(bytes.subarray(0, length)) === currentOffset;
}

function checkArchivalMetadata(catalog, resolve) {
  const metadata = entry(catalog, "Metadata", "stream", resolve);
  if (!metadata) return;
  const { DOMParser } = require("@xmldom/xmldom");
  const xml = new TextDecoder("utf-8", { fatal: true }).decode(metadata.getDecodedData());
  let invalid = false;
  const document = new DOMParser({ errorHandler() { invalid = true; } }).parseFromString(xml, "application/xml");
  if (invalid || !document?.documentElement) fail("pdf_invalid");
  const ns = "http://www.aiim.org/pdfa/ns/id/";
  const elements = document.getElementsByTagName("*");
  for (let i = 0; i < elements.length; i++) {
    const element = elements.item(i);
    if (Number(element.getAttributeNS(ns, "part")) === 1
      || (element.namespaceURI === ns && element.localName === "part" && Number(element.textContent) === 1)) {
      fail("pdf_a1");
    }
  }
}


function normalizeError(error) {
  if (Object.hasOwn(messages, error?.code)) throw error;
  // A valid xref encoding can require a field width beyond the parser's supported range.
  if (error?.name === "XRefParseError" && /Invalid XRef stream field width w[123]=\d+ \(max \d+\)/.test(error.message)) {
    fail("pdf_unsupported");
  }
  fail("pdf_invalid");
}

function readFieldLock(params, resolve) {
  const action = entry(params, "Action", "name", resolve)?.value;
  if (!["All", "Include", "Exclude"].includes(action)) fail("pdf_restricted_field");
  const fields = entry(params, "Fields", "array", resolve);
  if (action !== "All" && !fields) fail("pdf_restricted_field");
  const names = Array.from(fields ?? [], raw => {
    const item = resolveValue(raw, resolve);
    if (item?.type !== "string" || !item.asString()) fail("pdf_restricted_field");
    return item.asString();
  });
  return { action, names };
}

function isFieldLocked(locks, name) {
  return locks.some(lock => {
    if (lock.action === "All") return true;
    const matches = lock.names.some(parent => name === parent || name.startsWith(parent + "."));
    return lock.action === "Include" ? matches : !matches;
  });
}

function readPermission(params, resolve, defaultValue) {
  const permission = entry(params, "P", "number", resolve)?.value ?? defaultValue;
  if (permission !== undefined && ![1, 2, 3].includes(permission)) fail("pdf_restricted_field");
  return permission;
}

// Include both the signature dictionary and its separately resolved permission values.
// A later xref can point an unchanged reference to a different object.
function dictionaryDigest(dict) {
  const hash = createHash("sha256");
  dict.toBytes({
    writeAscii: value => hash.update(value, "latin1"),
    writeBytes: value => hash.update(value),
    writeByte: value => hash.update(Buffer.from([value])),
  });
  return hash.digest("hex");
}

function inspectSignature(field, signature, resolve, source) {
  const type = entry(signature, "Type", "name", resolve)?.value;
  if (type && !["Sig", "DocTimeStamp"].includes(type)) fail("pdf_invalid");
  const range = entry(signature, "ByteRange", "array", resolve);
  const contents = entry(signature, "Contents", "string", resolve);
  if (range?.length !== 4 || !contents?.bytes.length) fail("pdf_invalid");
  const [zero, start, end, rest] = Array.from(range, raw => resolveValue(raw, resolve)?.value);
  if (zero !== 0 || ![start, end, rest].every(Number.isSafeInteger) || start <= 0 || end <= start
    || rest < 1 || end + rest > source.length) fail("pdf_invalid");

  // ISO 32000 uses a hexadecimal Contents string for a byte-range signature.
  // Match the actual excluded token with the resolved dictionary, including PDF whitespace.
  if (source[start] !== 60 || source[end - 1] !== 62 || contents.format !== "hex") fail("pdf_invalid");
  const hex = source.toString("latin1", start + 1, end - 1).replace(/[\x00\t\n\f\r ]/g, "");
  if (!/^[\da-f]+$/i.test(hex) || !Buffer.from(hex.length % 2 ? hex + "0" : hex, "hex").equals(contents.bytes)
    || !contents.bytes.some(value => value !== 0)) fail("pdf_invalid");

  const revision = startXref(source.subarray(0, end + rest));
  const refs = entry(signature, "Reference", "array", resolve);
  const locks = [];
  const permissions = [];
  let docPermission;
  for (const raw of refs ?? []) {
    const ref = resolveValue(raw, resolve);
    if (ref?.type !== "dict") fail("pdf_invalid");
    const method = entry(ref, "TransformMethod", "name", resolve)?.value;
    const params = entry(ref, "TransformParams", "dict", resolve);
    if (!params) fail("pdf_restricted_field");
    if (method === "DocMDP") {
      if (docPermission !== undefined) fail("pdf_restricted_field");
      docPermission = readPermission(params, resolve, 2);
      permissions.push(docPermission);
    } else if (method === "FieldMDP") {
      locks.push(readFieldLock(params, resolve));
      permissions.push(readPermission(params, resolve));
    } else fail("pdf_restricted_field");
  }
  const lock = entry(field, "Lock", "dict", resolve);
  if (lock) {
    locks.push(readFieldLock(lock, resolve));
    permissions.push(readPermission(lock, resolve));
  }
  const timestamp = type === "DocTimeStamp" || entry(signature, "SubFilter", "name", resolve)?.value === "ETSI.RFC3161";
  const fingerprint = JSON.stringify([
    dictionaryDigest(signature), field.getRef("V")?.toString(), start, end, rest,
    createHash("sha256").update(contents.bytes).digest("hex"), type, timestamp, locks, permissions,
  ]);
  return { revision, signature, timestamp, locks, permissions, docPermission, fingerprint };
}

function pageWidgets(pages, resolve) {
  const locations = new Map();
  for (const [i, page] of pages.entries()) {
    for (const raw of entry(page.dict, "Annots", "array", resolve) ?? []) {
      const annot = resolveValue(raw, resolve);
      if (annot?.type !== "dict") fail("pdf_invalid");
      if (entry(annot, "Subtype", "name", resolve)?.value !== "Widget" && !annot.has("FT")) continue;
      if (locations.has(annot)) fail("pdf_invalid");
      const pageRef = annot.get("P");
      if (pageRef && (pageRef.type !== "ref" || pageRef.toString() !== page.ref.toString())) fail("pdf_invalid");
      locations.set(annot, i + 1);
    }
  }
  return locations;
}

function inspectForm(pdf, source, stampSize) {
  if (pdf.isEncrypted || pdf.context.info.trailer.has("Encrypt")) fail("pdf_encrypted");
  const resolve = ref => pdf.getObject(ref);
  const catalog = pdf.getCatalog();
  const perms = entry(catalog, "Perms", "dict", resolve);
  if (perms && [...perms.keys()].some(key => key.value !== "DocMDP")) fail("pdf_unsupported");
  const formal = perms && entry(perms, "DocMDP", "dict", resolve);
  if (perms?.has("DocMDP") && !formal) fail("pdf_invalid");
  entry(catalog, "DSS", "dict", resolve);
  const form = entry(catalog, "AcroForm", "dict", resolve);
  if (form?.has("XFA")) fail("pdf_xfa");
  const fields = form && entry(form, "Fields", "array", resolve);
  if (form && !fields) fail("pdf_invalid");
  const pages = pdf.getPages();
  if (!pages.length) fail("pdf_invalid");
  const locations = pageWidgets(pages, resolve);
  const candidates = new Map();
  const constraints = new Map();
  const signatures = new Map();
  const names = new Map();
  const visited = new Set();
  let restrictedFields = false;

  function visit(raw, path, inheritedType, inheritedFlags, constrained) {
    const field = resolveValue(raw, resolve);
    if (field?.type !== "dict" || visited.has(field)) fail("pdf_invalid");
    visited.add(field);
    const label = entry(field, "T", "string", resolve)?.asString();
    const name = label ? (path ? path + "." + label : label) : path;
    const type = entry(field, "FT", "name", resolve)?.value ?? inheritedType;
    if (label) {
      // Ordinary fields may share a fully qualified name and value (ISO 32000-1 §12.7.3.2).
      if (names.has(name) && (type === "Sig" || names.get(name) !== type)) fail("pdf_invalid");
      names.set(name, type);
    }
    const value = entry(field, "V", undefined, resolve);
    const flags = entry(field, "Ff", "number", resolve)?.value ?? inheritedFlags;
    if (!Number.isSafeInteger(flags) || flags < 0) fail("pdf_invalid");
    const seed = entry(field, "SV", "dict", resolve);
    const lock = entry(field, "Lock", "dict", resolve);
    if (seed || lock || (type === "Sig" && (flags & 1))) {
      const key = raw.type === "ref" ? raw.toString() : "direct:" + name;
      constraints.set(key, { name, seed: seed && dictionaryDigest(seed), lock: lock && dictionaryDigest(lock), readOnly: !!(flags & 1) });
    }
    const blocked = constrained || !!seed || (!value && !!lock);
    const widgets = [];
    if (locations.has(field)) widgets.push(field);
    let hasChildField = false;
    for (const kid of entry(field, "Kids", "array", resolve) ?? []) {
      const child = resolveValue(kid, resolve);
      if (child?.type !== "dict") fail("pdf_invalid");
      if (child.has("Parent") && child.get("Parent", resolve) !== field) fail("pdf_invalid");
      if (entry(child, "Subtype", "name", resolve)?.value === "Widget"
        && ["FT", "T", "Kids", "V", "Ff", "Lock", "SV"].every(key => !child.has(key))) {
        if (visited.has(child)) fail("pdf_invalid");
        visited.add(child);
        widgets.push(child);
      } else {
        hasChildField = true;
        visit(kid, name, type, flags, blocked);
      }
    }
    if (type !== "Sig") {
      if (value?.type === "dict" && (value.has("ByteRange") || ["Sig", "DocTimeStamp"].includes(value.getName("Type")?.value))) fail("pdf_invalid");
      return;
    }
    if (blocked && !value && !hasChildField) restrictedFields = true;
    const id = raw.type === "ref" ? raw.toString() : undefined;
    if (value) {
      if (!id || value.type !== "dict" || hasChildField) fail("pdf_invalid");
      const info = inspectSignature(field, value, resolve, source);
      signatures.set(id, { ...info, name });
    } else if (id && name && !hasChildField && !blocked && !(flags & 1) && widgets.length === 1) {
      const [widget] = widgets;
      const pageNumber = locations.get(widget);
      const coords = entry(widget, "Rect", "array", resolve);
      if (!pageNumber || coords?.length !== 4) return;
      const rect = Array.from(coords, n => resolveValue(n, resolve)?.value);
      if (!rect.every(Number.isFinite)) fail("pdf_invalid");
      const bounds = [Math.min(rect[0], rect[2]), Math.min(rect[1], rect[3]), Math.max(rect[0], rect[2]), Math.max(rect[1], rect[3])];
      const annotationFlags = entry(widget, "F", "number", resolve)?.value ?? 0;
      if (!Number.isSafeInteger(annotationFlags) || annotationFlags < 0) fail("pdf_invalid");
      const { widgetGeometry } = require("./certificate-appearance.cjs");
      const allowVisibleStamp = !(annotationFlags & (1 | 2 | 32))
        && !!widgetGeometry(pages[pageNumber - 1], bounds, resolve, stampSize.minWidth, stampSize.minHeight);
      const printsStamp = !!(annotationFlags & 4);
      candidates.set(id, { field, widget, info: { id, name, pageNumber, rect: bounds, allowVisibleStamp, printsStamp } });
    }
  }

  for (const field of fields ?? []) visit(field, "", undefined, 0, false);
  for (const widget of locations.keys()) if (!visited.has(widget)) fail("pdf_invalid");

  const signed = [...signatures.values()];
  if (new Set(signed.map(sig => sig.revision)).size !== signed.length) fail("pdf_invalid");
  const withDocMDP = signed.filter(s => s.docPermission !== undefined);
  if (withDocMDP.length > 1 || (formal && formal !== withDocMDP[0]?.signature)) fail("pdf_invalid");
  if (withDocMDP.length && signed.some(item => item.revision < withDocMDP[0].revision)) fail("pdf_invalid");
  let fieldName = "ICP-Brasil";
  for (let i = 2; names.has(fieldName); i++) fieldName = "ICP-Brasil " + i;
  const locks = signed.flatMap(s => s.locks);
  const canSign = signed.every(s => !s.permissions.includes(1));
  for (const [id, c] of candidates) if (!canSign || isFieldLocked(locks, c.info.name)) candidates.delete(id);
  // Difference validators may reject changing a separate widget's appearance after
  // a signature, even if filling its parent field is allowed. Its rectangle stays intact.
  if (signed.length) {
    for (const c of candidates.values()) if (c.widget !== c.field) c.info.allowVisibleStamp = false;
  }
  const canAdd = canSign && !restrictedFields && !isFieldLocked(locks, fieldName);
  const options = {
    hasSignedRevision: signed.length > 0,
    signatureCount: signed.filter(s => !s.timestamp).length,
    fields: [...candidates.values()].map(c => c.info),
    allowNewVisible: canAdd && !signed.some(s => s.permissions.some(Number.isInteger)),
    allowNewInvisible: canAdd,
  };
  return { resolve, catalog, pages, form, fields, fieldName, signatures, constraints, candidates, options, restrictedFields,
    formalId: formal ? perms.getRef("DocMDP")?.toString() ?? fail("pdf_invalid") : undefined };
}

// Traverse /Prev backwards. A signature must appear for the first time in the
// revision identified by the EOF covered by its own ByteRange, then persist.
function checkTransition(older, newer, newerOffset) {
  if (older.formalId && older.formalId !== newer.formalId) fail("pdf_signature_history");
  if (older.signatures.size) {
    for (const [id, original] of older.constraints) {
      const current = newer.constraints.get(id);
      if (!current || current.name !== original.name || (original.readOnly && !current.readOnly)
        || (original.lock && current.lock !== original.lock) || (original.seed && current.seed !== original.seed)) {
        fail("pdf_signature_history");
      }
    }
  }
  for (const [id, old] of older.signatures) {
    const next = newer.signatures.get(id);
    if (!next || old.name !== next.name || old.fingerprint !== next.fingerprint) fail("pdf_signature_history");
  }
  for (const [id, sig] of newer.signatures) {
    if (!older.signatures.has(id) && sig.revision !== newerOffset) fail("pdf_signature_history");
  }
}

async function loadCertificatePdf(bytes) {
  try {
    if (!(bytes instanceof Uint8Array) || bytes.length < 5) fail("pdf_invalid");
    const storage = Buffer.allocUnsafe(bytes.length + 64);
    const original = storage.subarray(0, bytes.length);
    original.set(bytes);
    if (!original.subarray(0, 5).equals(Buffer.from("%PDF-"))) fail("pdf_invalid");
    const { PDF, PdfRef } = await import("@libpdf/core");
    const pdf = await PDF.load(original, { lenient: false });
    const { stampSize } = await import("./certificate-layout.mjs");
    const state = inspectForm(pdf, original, stampSize);
    if (pdf.canSaveIncrementally()) fail("pdf_unsupported");
    checkArchivalMetadata(state.catalog, state.resolve);
    let newer = state, revision = pdf, offset = startXref(original);
    while (revision.context.info.trailer.has("Prev")) {
      const prev = revision.context.info.trailer.getNumber("Prev")?.value;
      if (!Number.isSafeInteger(prev) || prev < 1 || prev >= original.length) fail("pdf_invalid");
      if (prev > offset && isLinearizedRevision(revision, original, offset, PdfRef)) break;
      if (prev >= offset) fail("pdf_invalid");
      const written = storage.write("\nstartxref\n" + prev + "\n%%EOF\n", original.length, "ascii");
      revision = await PDF.load(storage.subarray(0, original.length + written), { lenient: false });
      const older = inspectForm(revision, original, stampSize);
      checkTransition(older, newer, offset);
      newer = older;
      offset = prev;
    }
    for (const sig of newer.signatures.values()) if (sig.revision !== offset) fail("pdf_signature_history");
    if (!state.options.allowNewInvisible && !state.options.fields.length) {
      fail(state.restrictedFields ? "pdf_restricted_field" : "pdf_signing_forbidden");
    }
    return { original, pdf, state };
  } catch (error) {
    normalizeError(error);
  }
}

async function inspectCertificatePdf(bytes) {
  return (await loadCertificatePdf(bytes)).state.options;
}

module.exports = { inspectCertificatePdf, loadCertificatePdf, entry, fail, normalizeError };
