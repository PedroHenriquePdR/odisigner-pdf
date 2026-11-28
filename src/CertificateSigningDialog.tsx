import { t, locale } from "./i18n";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Modal } from "./Dialogs";
import { CertificateStampPlacement } from "./CertificateStampPlacement";
import { loadPdf, type PDFDocumentProxy } from "./pdf";

const messages: Record<string, string> = {
  no_store: "Couldn’t find the local certificate store. Import your A1 certificate and reopen this dialog.",
  certificate_unavailable: "This certificate is no longer available. Reopen this dialog to choose another.",
  unavailable: "The certificate signer could not start. Check your Odisigner PDF installation.",
  busy: "Another document is being signed. Try again when it finishes.",
  pdf_invalid: "Odisigner PDF couldn’t read this PDF. It may be damaged or password-protected.",
  pdf_encrypted: "This PDF is encrypted. Open an unencrypted copy to sign it.",
  pdf_signing_forbidden: "The document’s signing permissions prevent adding another signature.",
  pdf_signature_history: "Odisigner PDF couldn’t preserve the signature history. Ask the sender for the original signed PDF.",
  pdf_field_unavailable: "This signature field is unavailable. Reopen this dialog to check the available fields.",
  pdf_restricted_field: "This PDF has signature field requirements that Odisigner PDF cannot fulfill.",
  pdf_a1: "This PDF/A-1 file cannot use the required ICP-Brasil PDF extensions. Open a PDF 1.7 copy to sign it.",
  pdf_xfa: "Odisigner PDF cannot sign this XFA form.",
  stamp_glyph: "The stamp font can’t display this certificate holder’s name. Turn off the visible stamp to sign this copy.",
  invalid_placement: "The stamp does not fit on this page. Choose its position again.",
  pdf_unsupported: "Odisigner PDF cannot preserve this PDF’s structure when signing.",
  cms_size: "This certificate chain is too large to embed in the PDF.",
  invalid_request: "Choose a PDF of up to 300 MB.",
};
const fallbackError = "Odisigner PDF couldn’t sign this copy. Check your certificate and try again.";

interface Revision { bytes: Uint8Array; annotated: boolean }
interface SigningDocument { bytes: Uint8Array; policy: CertificateInspection; hasEdits: boolean }

interface Props {
  store: CertificateStore;
  pdf: PDFDocumentProxy;
  currentPage: number;
  name: string;
  blocked?: string;
  structuralEdits?: boolean;
  originalBytes(): Promise<Uint8Array>;
  pendingEdits(): Promise<boolean>;
  snapshot(original: Uint8Array): Promise<Revision | null>;
  onSigned(bytes: Uint8Array): void;
  onClose(): void;
}

export function CertificateSigningDialog({ store, pdf, currentPage, name, blocked, structuralEdits, originalBytes,
  pendingEdits, snapshot, onSigned, onClose }: Props) {
  const [document, setDocument] = useState<SigningDocument>();
  const [consent, setConsent] = useState(false);
  const [target, setTarget] = useState("");
  const [fittedField, setFittedField] = useState<string>();
  const policy = document?.policy;
  const field = policy?.fields.find(item => item.id === target);
  const [certs, setCerts] = useState<SigningCertificate[]>([]);
  const [selected, setSelected] = useState("");
  const [visibleStamp, setVisibleStamp] = useState(true);
  const [placement, setPlacement] = useState<CertificatePlacement>();
  const [pageInput, setPageInput] = useState(String(currentPage));
  const certificate = certs.find(c => c.id === selected);
  const [phase, setPhase] = useState<"inspecting" | "unavailable" | "loading" | "locked" | "choose" | "signing">("inspecting");
  const [error, setError] = useState("");
  const password = useRef("");
  const passwordField = useRef<HTMLInputElement>(null);
  const request = useRef("");
  const generation = useRef(0);
  const revision = useRef<Promise<Revision> | undefined>(undefined);
  const previewWork = useRef<AbortController | undefined>(undefined);
  const [preview, setPreview] = useState<PDFDocumentProxy | "failed">();

  // currentBytes also includes marks on pages the reader hasn't rendered. Sign the exact
  // revision used for placement, and share an in-flight snapshot if the stamp is toggled.
  function readRevision() {
    if (!revision.current) {
      if (!document) throw new Error("Document inspection missing");
      const source = document.policy.hasSignedRevision
        ? Promise.resolve({ bytes: document.bytes, annotated: document.hasEdits })
        : snapshot(document.bytes);
      const pending = source.then(copy => {
        if (!copy) throw new Error("No document snapshot");
        return copy;
      });
      revision.current = pending;
      void pending.catch(() => { if (revision.current === pending) revision.current = undefined; });
    }
    return revision.current;
  }
  const readPreviewRevision = useEffectEvent(readRevision);
  const wantsPreview = !!certificate && visibleStamp && !!target && !blocked && (phase === "choose" || phase === "signing");
  useEffect(() => {
    if (!wantsPreview) { setPreview(undefined); return; }
    const controller = new AbortController();
    previewWork.current = controller;
    let owned: PDFDocumentProxy | undefined;
    void (async () => {
      const copy = await readPreviewRevision();
      if (controller.signal.aborted) return;
      if (copy.annotated) {
        const loaded = await loadPdf(copy.bytes, controller.signal);
        if (controller.signal.aborted) { await loaded.loadingTask.destroy(); return; }
        owned = loaded;
        setPageInput(value => Number(value) > loaded.numPages ? String(loaded.numPages) : value);
      }
      setPreview(owned ?? pdf);
    })().catch(() => { if (!controller.signal.aborted) setPreview("failed"); });
    return () => {
      controller.abort();
      previewWork.current = undefined;
      if (owned) void owned.loadingTask.destroy().catch(() => {});
    };
  }, [pdf, wantsPreview]);

  async function list(secret?: string) {
    const ticket = ++generation.current;
    setPhase("loading"); setError(""); setSelected(""); setCerts([]);
    setPlacement(undefined); setPageInput(String(currentPage));
    try {
      const result = await store.list(secret);
      if (ticket !== generation.current) return;
      if ("certificates" in result) {
        password.current = secret ?? "";
        setCerts(result.certificates);
      } else if (result.error === "password_required") {
        setError(secret ? "The store is still locked. Check the password and try again." : "");
        setPhase("locked");
        return;
      } else setError(messages[result.error] ?? fallbackError);
    } catch {
      if (ticket !== generation.current) return;
      setError(messages.unavailable);
    }
    setPhase("choose");
  }
  const inspect = useEffectEvent(async () => {
    const ticket = ++generation.current;
    const requestId = crypto.randomUUID();
    setDocument(undefined); setConsent(false); setTarget(""); setError(""); setPhase("inspecting");
    try {
      const bytes = await originalBytes();
      if (ticket !== generation.current) return;
      request.current = requestId;
      const result = await store.inspect(bytes, requestId);
      if (ticket !== generation.current) return;
      request.current = "";
      if ("error" in result || "cancelled" in result) {
        setError("error" in result ? messages[result.error] ?? fallbackError : "Document inspection was cancelled.");
        setPhase("unavailable");
        return;
      }
      if (!result.hasSignedRevision && structuralEdits) {
        setError("Save your edits as a copy and reopen it before signing.");
        setPhase("unavailable");
        return;
      }
      if (!result.allowNewVisible && !result.allowNewInvisible && !result.fields.length) {
        setError(messages.pdf_signing_forbidden);
        setPhase("unavailable");
        return;
      }
      const hasEdits = result.hasSignedRevision && (!!structuralEdits || await pendingEdits());
      if (ticket !== generation.current) return;
      setDocument({ bytes, policy: result, hasEdits });
      setTarget(result.fields.length ? "" : "new");
      setVisibleStamp(result.fields.length > 0 || result.allowNewVisible);
      await list();
    } catch {
      if (ticket !== generation.current) return;
      setError(messages.pdf_invalid); setPhase("unavailable");
    } finally {
      if (request.current === requestId) request.current = "";
    }
  });
  function stop() {
    generation.current++;
    previewWork.current?.abort();
    revision.current = undefined;
    password.current = "";
    const requestId = request.current;
    request.current = "";
    if (requestId) void store.cancel(requestId).catch(() => {});
  }
  function close() { stop(); onClose(); }
  useLayoutEffect(() => {
    if (!blocked) void inspect();
    return stop;
  }, [store, blocked, structuralEdits, pdf]);

  function selectTarget(id: string) {
    setTarget(id); setFittedField(undefined); setPlacement(undefined);
    setVisibleStamp(id === "new" ? !!policy?.allowNewVisible : !!policy?.fields.find(item => item.id === id)?.allowVisibleStamp);
  }
  const allowVisibilityChoice = field ? field.allowVisibleStamp : !!policy?.allowNewVisible && !!policy.allowNewInvisible;
  const allowed = field ? (!visibleStamp || field.allowVisibleStamp)
    : target === "new" && (visibleStamp ? policy?.allowNewVisible : policy?.allowNewInvisible);
  const ready = !blocked && phase === "choose" && !!certificate && !!allowed && (!document?.hasEdits || consent) &&
    (!visibleStamp || (preview && preview !== "failed" && (field ? fittedField === field.id : placement?.pageNumber === Number(pageInput))));
  async function sign() {
    if (!ready || !certificate || request.current) return;
    const requestId = crypto.randomUUID();
    request.current = requestId;
    setPhase("signing"); setError("");
    try {
      const { bytes: data } = await readRevision();
      if (request.current !== requestId) return;
      const location = field ? { pageNumber: field.pageNumber, rect: field.rect } : placement;
      const result = await store.sign({ requestId, id: certificate.id, name, data, password: password.current || undefined,
        ...(field ? { fieldId: field.id } : {}), ...(visibleStamp && location ? { placement: location } : {}) });
      if (request.current !== requestId) return;
      if ("bytes" in result) { onSigned(result.bytes); return; }
      if ("error" in result) {
        if (result.error === "password_required") {
          password.current = "";
          setPhase("locked");
          return;
        }
        setError(messages[result.error] ?? fallbackError);
      }
    } catch {
      if (request.current !== requestId) return;
      setError(fallbackError);
    } finally { if (request.current === requestId) request.current = ""; }
    setPhase("choose");
  }

  const locked = phase === "locked";
  return <Modal title={t("Sign with a certificate")} onClose={close}>
    <form className="password-form certificate-form" onSubmit={event => {
      event.preventDefault();
      if (locked) void list(passwordField.current?.value);
      else void sign();
    }}>
      {blocked ? <p>{blocked}</p> : <>
        {phase === "inspecting" && <p role="status">{t("Checking the document’s signing permissions…")}</p>}
        {phase === "loading" && <p role="status">{t("Reading installed certificates…")}</p>}
        {locked && <label>{t("Certificate store password")}
          <input ref={passwordField} type="password" autoComplete="off" autoFocus required />
        </label>}
        {(phase === "choose" || phase === "signing") && (certs.length ? <>
          <p>{t("Choose the ICP-Brasil A1 certificate to sign a copy of")} <strong>{name}</strong>.</p>
          {!!policy?.signatureCount && <p>{policy.signatureCount === 1 ? t("1 existing digital signature.") : t("{count} existing digital signatures.", { count: policy.signatureCount })}</p>}
          {document?.hasEdits && <label className="certificate-visible">
            <input type="checkbox" name="signOriginal" checked={consent} disabled={phase === "signing"}
              onChange={event => setConsent(event.target.checked)} />
            {t("Sign the original PDF. My pending edits will stay in the editor and will be left out of the signed copy.")}
          </label>}
          <div className={wantsPreview ? "certificate-workspace" : undefined}>
            <div className="certificate-options">
              <fieldset disabled={phase === "signing"}>
                <legend>{t("Installed certificates")}</legend>
                {certs.map(c => <label className="certificate-choice" key={c.id}>
                  <input type="radio" name="certificate" value={c.id} checked={selected === c.id}
                    onChange={() => { setSelected(c.id); setPlacement(undefined); }} />
                  <span><strong>{c.holder}</strong><small>{t("Issued by {issuer}", { issuer: c.issuer })}</small>
                    <small>{t("Expires {date}", { date: new Date(c.validUntil).toLocaleDateString(locale()) })} · {c.id.slice(-12).toUpperCase()}</small></span>
                </label>)}
              </fieldset>
              {certificate && !!policy?.fields.length && <label className="signature-field">{t("Signature field")}
                <select aria-label={t("Signature field")} value={target} disabled={phase === "signing"}
                  onChange={event => selectTarget(event.target.value)}>
                  <option value="" disabled>{t("Choose a field")}</option>
                  {policy.fields.map(item => <option key={item.id} value={item.id}>{item.name} · {t("Page {page}", { page: item.pageNumber })}</option>)}
                  {(policy.allowNewVisible || policy.allowNewInvisible) && <option value="new">{t("Create a new signature field")}</option>}
                </select>
              </label>}
              {certificate && !!target && <label className="certificate-visible">
                <input type="checkbox" checked={visibleStamp} disabled={phase === "signing" || !allowVisibilityChoice} onChange={event => {
                  setVisibleStamp(event.target.checked); setFittedField(undefined); setPlacement(undefined);
                }} /> {t("Add a visible stamp")}
              </label>}
              {certificate && target === "new" && !allowVisibilityChoice && <p>{visibleStamp
                ? t("This document requires a visible signature field.") : t("This document allows a new signature without a visible stamp.")}</p>}
              {certificate && field && !field.allowVisibleStamp && <p>{t("This field can be signed without adding a visible stamp.")}</p>}
            </div>
            {wantsPreview && certificate && (preview && preview !== "failed" ?
              <CertificateStampPlacement key={target} pdf={preview} pageInput={field ? String(field.pageNumber) : pageInput} certificate={certificate}
                field={field} onFieldFit={setFittedField} placement={field ?? placement} disabled={phase === "signing"} onPlace={setPlacement}
                onPage={value => { setPlacement(undefined); setPageInput(value); }} /> :
              <p className="certificate-page" role={preview === "failed" ? "alert" : "status"}>{preview === "failed"
                ? t("Couldn’t prepare the document preview. Turn the visible stamp off and on to try again.")
                : t("Preparing document preview…")}</p>)}
          </div>
        </> : !error && <p>{t("No eligible A1 certificate was found. Import your .pfx or .p12 with its private key into the local certificate store, then reopen this dialog.")}</p>)}
        {phase === "signing" && <p role="status">{t("Preparing your signed copy…")}</p>}
        {error && <p role="alert" className="form-error">{t(error)}</p>}
      </>}
      <div className="form-actions">
        <button type="button" className="btn ghost" onClick={close}>{t("Cancel")}</button>
        {!blocked && <button type="submit" className="btn primary" disabled={!locked && !ready}>
          {locked ? t("Unlock") : t("Sign copy")}
        </button>}
      </div>
    </form>
  </Modal>;
}
