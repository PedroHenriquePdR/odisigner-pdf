import { clearRecognizedText } from "./recent";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Modal } from "./Dialogs";
import { CLAUDE_CODE_URL, PROVIDERS, savedProvider, saveAiPreference, signInChatGPT, USAGE_URL, type AiProvider } from "./ai";
import { OpenRouterSettings } from "./OpenRouterSettings";
import { CustomEndpointSettings } from "./CustomEndpointSettings";
import { updateSummary } from "./updates";
import { ScanLanguagePicker } from "./ScanLanguagePicker";
import type { ScanLanguage } from "./scanLanguage";
import { Icon } from "./icons";
import { clearStoredData, countStoredData, onStoredDataCleared, type StoredCategory } from "./recent";
import { locale, setLocale, t } from "./i18n";

/** One place for every reader preference. */
interface Props {
  initialSection?: "General" | "Ask AI";
  theme: string;
  onTheme: (theme: "light" | "dark") => void;
  night: boolean;
  onNight: (on: boolean) => void;
  wheelPaging: boolean;
  onWheelPaging: (on: boolean) => void;
  scanLanguages: ScanLanguage[];
  onScanLanguages: (languages: ScanLanguage[]) => void;
  onOpenChangelog: () => void;
  onClose: () => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="settings-section">
      <h3>{t(title)}</h3>
      {children}
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="settings-row">
      <div className="settings-label">
        <span>{t(label)}</span>
        {hint && <small>{typeof hint === "string" ? t(hint) : hint}</small>}
      </div>
      <div className="settings-control">{children}</div>
    </div>
  );
}

function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={t(label)}
      disabled={disabled}
      className={`switch ${checked ? "on" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; name: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented small" role="radiogroup" aria-label={t(label)}>
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} className={value === o.id ? "on" : ""} onClick={() => onChange(o.id)}>
          {t(o.name)}
        </button>
      ))}
    </div>
  );
}

const storedCategories = {
  notes: { label: "Saved annotations", action: "Clear annotations", question: "Clear all saved annotations?",
    detail: "This permanently removes the highlights, drawings, text boxes, notes, and bookmarks Odisigner PDF saved on this device. Your PDF files are kept." },
  ai: { label: "Ask AI conversations", action: "Clear chats", question: "Clear all saved chats?",
    detail: "This permanently removes the Ask AI conversations Odisigner PDF saved on this device." },
} as const;

function StoredData() {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<Awaited<ReturnType<typeof countStoredData>> | null>(null);
  const [confirm, setConfirm] = useState<StoredCategory | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const refresh = async () => {
      try {
        const next = await countStoredData();
        if (active) setCounts(next);
      } catch {
        if (active) setError("Couldn't count stored documents. Close and reopen this section to try again.");
      }
    };
    void refresh();
    const stop = onStoredDataCleared(() => void refresh());
    return () => { active = false; stop(); };
  }, [open]);

  const cancel = () => { setConfirm(null); trigger.current?.focus(); };
  const clear = async (kind: StoredCategory) => {
    setBusy(true);
    setError("");
    try {
      await clearStoredData(kind);
      setCounts(current => current && { ...current, [kind]: 0 });
      setConfirm(null);
      summary.current?.focus();
    } catch { setError("Couldn't clear the saved data. Try again."); }
    finally { setBusy(false); }
  };

  return <details className="settings-section stored-data" onToggle={event => {
    setOpen(event.currentTarget.open);
    if (!event.currentTarget.open) { setConfirm(null); setError(""); setCounts(null); }
  }}>
    <summary ref={summary}><Icon name="chevronRight" size={15} />{t("Stored data")}</summary>
    {open && <div className="stored-body">
      <p className="stored-hint">{t("Includes documents no longer in Recent.")}</p>
      {(["notes", "ai"] as const).map(kind => {
        const { label, action } = storedCategories[kind];
        const count = counts?.[kind];
        return <Row key={kind} label={label} hint={count === undefined ? "…" : t(count === 1 ? "{count} document" : "{count} documents", { count })}>
          <button className="btn ghost" disabled={!count || busy} onClick={event => {
            trigger.current = event.currentTarget;
            setError("");
            setConfirm(kind);
          }}>{t(action)}…</button>
        </Row>;
      })}
      {confirm && <div key={confirm} className="stored-confirm" role="alertdialog" aria-labelledby="stored-question" aria-describedby="stored-detail"
        onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); if (!busy) cancel(); } }}>
        <strong id="stored-question">{t(storedCategories[confirm].question)}</strong>
        <p id="stored-detail">{t(storedCategories[confirm].detail)}</p>
        <button className="btn ghost" autoFocus disabled={busy} onClick={cancel}>{t("Cancel")}</button>
        <button className="btn primary" disabled={busy} onClick={() => void clear(confirm)}>{t(storedCategories[confirm].action)}</button>
      </div>}
      {error && <p className="form-error" role="alert">{t(error)}</p>}
    </div>}
  </details>;
}

export function SettingsDialog({ initialSection = "General", theme, onTheme, night, onNight, wheelPaging, onWheelPaging, scanLanguages, onScanLanguages, onOpenChangelog, onClose }: Props) {
  const desktop = window.folioDesktop;
  const ai = desktop?.ai;
  const [error, setError] = useState<string | null>(null);
  const [ocrCleared, setOcrCleared] = useState(false);
  const [section, setSection] = useState<"General" | "Ask AI" | "Storage">(initialSection);

  // Updates
  const [info, setInfo] = useState<Awaited<ReturnType<FolioDesktop["getAppInfo"]>> | null>(null);
  const [status, setStatus] = useState<UpdateStatus>({ state: "idle" });
  const [autoUpdate, setAutoUpdate] = useState<boolean | null>(null);
  const [savingUpdate, setSavingUpdate] = useState(false);
  useEffect(() => {
    if (!desktop) return;
    let cancelled = false;
    desktop.getAppInfo().then((i) => { if (!cancelled) setInfo(i); }).catch(() => {});
    desktop.getAutoUpdateEnabled().then((on) => { if (!cancelled) setAutoUpdate(on); }).catch(() => {});
    const unsubscribe = desktop.onUpdateStatus(setStatus);
    return () => { cancelled = true; unsubscribe?.(); };
  }, [desktop]);
  // Installed Windows copies and Linux AppImages update themselves; Macs check and offer the download.
  const updatable = info?.mode === "installed" || info?.mode === "appimage";
  // Unsigned Mac builds only announce updates (with a download link); signed ones install them.
  const notifyOnly = !!info?.notifyOnly;

  // Ask AI
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [provider, setProvider] = useState(savedProvider);
  const [signingIn, setSigningIn] = useState(false);
  useEffect(() => {
    if (section !== "Ask AI") return;
    let current = true;
    void ai?.status().then(value => { if (current) setAiStatus(value); })
      .catch(() => { if (current) setError("Couldn't check the provider connections."); });
    return () => { current = false; };
  }, [ai, section]);

  // Signature
  const [savedSignature, setSavedSignature] = useState(() => {
    try { return !!localStorage.getItem("odisigner-pdf:signature"); } catch { return false; }
  });

  return (
    <Modal title={t("Settings")} onClose={onClose}>
      <div className="settings">
        <nav className="settings-nav" aria-label={t("Settings sections")}>
          {(["General", "Ask AI", "Storage"] as const).filter(name => name !== "Ask AI" || ai).map(name =>
            <button key={name} type="button" aria-current={section === name ? "page" : undefined}
              onClick={() => { setSection(name); setError(null); }}>{t(name)}</button>)}
        </nav>
        {section === "General" && <><Section title="Appearance">
          <Row label="Language">
            <select className="ai-provider" aria-label={t("Language")} value={locale()} onChange={event => {
              setError(null);
              void setLocale(event.target.value === "en-US" ? "en-US" : "pt-BR")
                .catch(() => setError("Couldn't save the language setting. Try again."));
            }}>
              <option value="pt-BR" lang="pt-BR">Português (Brasil)</option>
              <option value="en-US" lang="en-US">English</option>
            </select>
          </Row>
          <Row label="Theme">
            <Choice label="Theme" value={theme === "dark" ? "dark" : "light"} onChange={onTheme}
              options={[{ id: "light", name: "Light" }, { id: "dark", name: "Dark" }]} />
          </Row>
          <Row label="PDF dark mode" hint="Dims bright pages for night reading. Images keep their colors.">
            <Switch label="PDF dark mode" checked={night} onChange={onNight} />
          </Row>
        </Section>

        <Section title="Reading">
          <Row label="Scroll one page at a time" hint="Turn a page with each mouse wheel click or trackpad swipe.">
            <Switch label="Scroll one page at a time" checked={wheelPaging} onChange={onWheelPaging} />
          </Row>
          <Row label="Scan languages" hint="Portuguese and English are included. Download other languages once to recognize scans offline.">
            <ScanLanguagePicker value={scanLanguages} onChange={onScanLanguages} />
          </Row>
        </Section>

        </>}

        {ai && section === "Ask AI" && (
          <section className="settings-section">
            <Row label="Provider">
              <select aria-label={t("Ask AI provider")} className="ai-provider" value={provider} onChange={event => {
                const next = event.target.value as AiProvider;
                setProvider(next); setError(null); saveAiPreference("odisigner-pdf:ai-provider", next);
              }}>{Object.entries(PROVIDERS).map(([id, name]) => <option key={id} value={id}>{t(name)}</option>)}</select>
            </Row>
            {provider === "chatgpt" && <Row
              label="ChatGPT"
              hint={!aiStatus ? "Checking…" : aiStatus.chatgpt.connected
                ? <>{aiStatus.chatgpt.email ? t("Signed in as {email}.", { email: aiStatus.chatgpt.email }) : t("Signed in.")} {t("Uses your ChatGPT plan")} · <a href={USAGE_URL} target="_blank" rel="noreferrer">{t("Manage usage")}</a></>
                : "Use your ChatGPT plan (Go, Plus, or Pro). No API key needed."}
            >
              {aiStatus?.chatgpt.connected ? (
                <button className="btn ghost" onClick={async () => setAiStatus({ ...aiStatus, chatgpt: await ai!.signOutChatGPT() })}>{t("Sign out")}</button>
              ) : (
                <button className="btn primary" disabled={!aiStatus} onClick={async () => {
                  setSigningIn(true);
                  setError(null);
                  const result = await signInChatGPT(ai!);
                  setSigningIn(false);
                  setError(result.error);
                  setAiStatus(result.status);
                }}>{t(signingIn ? "Open the sign-in page again" : "Continue with ChatGPT")}</button>
              )}
            </Row>}
            {provider === "claude" && <Row
              label="Claude"
              hint={!aiStatus ? "Checking…" : !aiStatus.claude.installed
                ? <>{t("Uses your Claude subscription through")} <a href={CLAUDE_CODE_URL} target="_blank" rel="noreferrer">Claude Code</a>. {t("Install it and sign in once.")}</>
                : aiStatus.claude.loggedIn
                  ? t(aiStatus.claude.subscription ? "{claude} is signed in with your Claude subscription." : "{claude} is signed in.", { claude: `Claude Code ${aiStatus.claude.version ?? ""}`.trim() })
                  : "Claude Code is installed but not signed in. Run claude in a terminal and sign in."}
            >
              <button className="btn ghost" disabled={!aiStatus} onClick={async () => setAiStatus({ ...aiStatus!, claude: await ai!.recheckClaude() })}>{t("Check again")}</button>
            </Row>}
            {provider === "openrouter" && (aiStatus ? <OpenRouterSettings ai={ai} configured={!!aiStatus.openrouter?.configured}
              onConfigured={configured => setAiStatus({ ...aiStatus, openrouter: { configured } })} /> : <p className="settings-hint">{t("Checking connection…")}</p>)}
            {provider === "custom" && (aiStatus ? <CustomEndpointSettings ai={ai} status={aiStatus.custom}
              onStatus={custom => setAiStatus({ ...aiStatus, custom })} /> : <p className="settings-hint">{t("Checking connection…")}</p>)}
          </section>
        )}

        {section === "Storage" && <><StoredData /><Section title="Recognized text">
          <Row label="Saved recognized text" hint={ocrCleared ? "Saved recognized text has been removed." : "Recognized text is stored on this device so you can search it later."}>
            <button className="btn ghost" onClick={async () => {
              try { await clearRecognizedText(); setOcrCleared(true); setError(null); }
              catch { setError("Couldn't clear saved recognized text. Please try again."); }
            }}>{t("Clear saved text")}</button>
          </Row>
        </Section>

        <Section title="Signature">
          <Row label="Remembered signature" hint={savedSignature
            ? "Saved on this computer (unencrypted) for quick signing."
            : "None. You can choose to remember one when you sign a document."}>
            <button className="btn ghost" disabled={!savedSignature} onClick={() => {
              try { localStorage.removeItem("odisigner-pdf:signature"); setSavedSignature(false); }
              catch { setError("Couldn't forget the signature. Please try again."); }
            }}>{t("Forget")}</button>
          </Row>
        </Section></>}

        {desktop && section === "General" && (
          <Section title="Updates">
            {updatable && (
              <Row label="Automatic updates" hint={autoUpdate === false
                ? "Off: no background checks or downloads. You can still check manually."
                : notifyOnly
                  ? "Odisigner PDF lets you know when a new version is available on GitHub."
                  : "Downloads updates in the background and installs them when Odisigner PDF closes."}>
                <Switch label="Automatic updates" checked={autoUpdate === true} disabled={autoUpdate === null || savingUpdate} onChange={async (on) => {
                  setSavingUpdate(true);
                  setError(null);
                  try { setAutoUpdate(await desktop.setAutoUpdateEnabled(on)); }
                  catch { setError("Couldn't save the update setting. Try again."); }
                  finally { setSavingUpdate(false); }
                }} />
              </Row>
            )}
            <Row label={`Odisigner PDF ${info?.version ?? ""}`.trim()} hint={updateSummary(status) || (status.checkedAt ? t("Last checked {date}", { date: new Date(status.checkedAt).toLocaleString(locale()) }) : undefined)}>
              {updatable ? (
                <button className="btn ghost" disabled={status.state === "checking" || status.state === "downloading"}
                  onClick={() => status.state === "ready" ? desktop.installUpdate() : status.state === "available" ? void desktop.openDownload() : desktop.checkForUpdates()}>
                  {status.state === "ready" ? t("Restart and update") : status.state === "available" ? t("Download {version}", { version: status.version ?? "" }) : t("Check for updates")}
                </button>
              ) : null}
            </Row>
          </Section>
        )}

        {section === "General" && <Section title="About">
          <Row label="What's new" hint="Odisigner PDF changes and release notes from the original Folio project.">
            <button className="btn ghost" onClick={onOpenChangelog}>{t("View changelog")}</button>
          </Row>
        </Section>}

        {error && <p className="form-error">{t(error)}</p>}
      </div>
    </Modal>
  );
}
