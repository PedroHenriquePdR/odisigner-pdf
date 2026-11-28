import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import { isBundledScanLanguage, SCAN_LANGUAGES, type ScanLanguage } from "./scanLanguage";
import { installedScanLanguages, installScanLanguage } from "./scanLanguagePacks";
import { locale, t, UiError, type UiText } from "./i18n";

function searchable(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function ScanLanguagePicker({ value, onChange }: { value: ScanLanguage[]; onChange: (next: ScanLanguage[]) => void }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const session = useRef<AbortController | null>(null);
  const [installed, setInstalled] = useState<Set<ScanLanguage> | null>(null);
  const [downloading, setDownloading] = useState("");
  const [error, setError] = useState<UiText>("");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(value);
  const selected = SCAN_LANGUAGES.filter(language => value.includes(language.id));
  const filter = searchable(query);
  const other = SCAN_LANGUAGES.filter(language => !value.includes(language.id))
    .sort((a, b) => t(a.name).localeCompare(t(b.name), locale()));
  const visible = [...selected, ...other]
    .filter(language => searchable([t(language.name), language.name, language.nativeName].join(" ")).includes(filter));
  const summary = selected.length === 1 ? t(selected[0].name) : t("{count} languages", { count: selected.length });
  const missing = SCAN_LANGUAGES.filter(({ id }) => draft.includes(id) && !installed?.has(id) && !isBundledScanLanguage(id));
  const megabytes = (missing.reduce((sum, language) => sum + language.bytes, 0) / 1_000_000)
    .toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  useEffect(() => () => session.current?.abort(), []);

  async function apply() {
    const signal = session.current?.signal;
    if (!signal || signal.aborted) return;
    setError("");
    try {
      for (const language of missing) {
        setDownloading(language.name);
        await installScanLanguage(language.id, signal);
        signal.throwIfAborted();
        setInstalled(previous => new Set(previous).add(language.id));
      }
      if (!panel.current?.matches(":popover-open")) return;
      if (missing.length || draft.join("+") !== value.join("+")) onChange([...draft]);
      panel.current?.hidePopover();
    } catch (reason) {
      if (!signal.aborted) setError(reason instanceof UiError ? reason.text : reason instanceof Error ? reason.message : "Couldn't save the language pack.");
    } finally {
      if (!signal.aborted) setDownloading("");
    }
  }

  return <div className="scan-picker" onKeyDown={event => {
    if (event.key === "Escape" && panel.current?.matches(":popover-open")) {
      event.stopPropagation();
      event.preventDefault();
      panel.current.hidePopover();
    }
  }}>
    <button type="button" className="btn scan-picker-trigger" popoverTarget={id} aria-haspopup="dialog"
      aria-label={t("Scan languages: {summary}", { summary })} onClick={() => { setDraft(value); setQuery(""); }}>
      {summary}<Icon name="chevronDown" size={14} />
    </button>
    <div ref={panel} id={id} popover="auto" role="dialog" aria-label={t("Choose scan languages")} className="scan-picker-panel"
      onToggle={event => {
        session.current?.abort();
        if (event.newState !== "open") return;
        session.current = new AbortController();
        const { signal } = session.current;
        setInstalled(null);
        setDownloading("");
        setError("");
        search.current?.focus();
        void installedScanLanguages().then(packs => { if (!signal.aborted) setInstalled(packs); }).catch(() => {
          if (!signal.aborted) setError("Couldn't read saved language packs. Check device storage and reopen the list.");
        });
      }}>
      <input ref={search} type="search" aria-label={t("Search languages")} placeholder={t("Search languages")}
        value={query} onChange={event => setQuery(event.target.value)} />
      <div className="scan-picker-options">
        {visible.map(({ id: code, name, nativeName }) => <label key={code}>
          <input type="checkbox" aria-label={t(name)} checked={draft.includes(code)} disabled={!!downloading}
            onChange={event => setDraft(event.target.checked ? [...draft, code] : draft.filter(item => item !== code))} />
          <span>{t(name)}</span>{nativeName && nativeName !== t(name) && <small dir="auto">{nativeName}</small>}
          {installed && !installed.has(code) && <span title={t("One-time download")} className="scan-pack-icon"><Icon name="download" size={13} /></span>}
        </label>)}
        {!visible.length && <p role="status">{t("No matching languages")}</p>}
      </div>
      {error && <p role="alert" className="form-error">{t(error)}</p>}
      <footer>
        <span role="status">{downloading ? t("Downloading {language}…", { language: t(downloading) }) : draft.length
          ? t(draft.length === 1 ? "1 selected" : "{count} selected", { count: draft.length }) : t("Choose a language")}</span>
        <button type="button" className="btn primary" disabled={!draft.length || !!downloading || (!installed && !!missing.length)}
          onClick={() => void apply()}>{missing.length ? t("Download · {size} MB", { size: megabytes }) : t("Apply")}</button>
      </footer>
    </div>
  </div>;
}
