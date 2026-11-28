import { t, locale } from "./i18n";
import { useEffect, useState, type ReactNode } from "react";
import type { PDFDocumentProxy } from "./pdf";
import { Icon } from "./icons";
import { keys } from "./platform";
import { RELEASES_URL } from "./updates";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="pill-btn" onClick={onClose} aria-label={t("Close")}>
            <Icon name="close" size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function formatBytes(n: number) {
  const mb = n >= 1024 ** 2;
  const amount = mb ? n / 1024 ** 2 : n >= 1024 ? n / 1024 : n;
  const digits = mb ? 1 : 0;
  return amount.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits }) +
    (mb ? " MB" : n >= 1024 ? " KB" : " B");
}

const EDITIONS: Record<string, string> = {
  installed: "Installed",
  portable: "Portable - update manually",
  appimage: "AppImage",
  package: "Linux package",
};

export function AboutDialog({ onClose }: { onClose: () => void }) {
  const desktop = window.folioDesktop;
  const [info, setInfo] = useState<Awaited<ReturnType<FolioDesktop["getAppInfo"]>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    desktop?.getAppInfo().then(info => { if (!cancelled) setInfo(info); }).catch(() => {
      if (!cancelled) setError("Couldn't read application details.");
    });
    return () => { cancelled = true; };
  }, [desktop]);
  return <Modal title={t("About Odisigner PDF")} onClose={onClose}>
    <dl className="info-list">
      <div><dt>{t("Version")}</dt><dd>{info?.version ?? (desktop ? t("Loading...") : t("Browser edition"))}</dd></div>
      <div><dt>{t("Edition")}</dt><dd>{t(EDITIONS[info?.mode ?? ""] ?? (desktop ? "Development" : "Web"))}</dd></div>
      {info && <div><dt>{t("Location")}</dt><dd className="installation-path">{info.location}</dd></div>}
    </dl>
    <div className="about-update">
      {!desktop && <p>{t("Documents and reading preferences stay on this device.")}</p>}
      {(info?.mode === "package" || info?.mode === "portable") &&
        <p className="search-hint">{t("Check the")} <a href={RELEASES_URL} target="_blank" rel="noreferrer">{t("Odisigner PDF releases page")}</a> {t("for updates to this edition.")}</p>}
      <div className="form-actions">
        {desktop && <button className="btn ghost" onClick={() => {
          void desktop.openInstallation().then(message => setError(message || null)).catch(() => setError("Couldn't open the installation folder."));
        }}>{t("Open installation folder")}</button>}
      </div>
      {error && <p className="form-error">{t(error)}</p>}
    </div>
  </Modal>;
}

export function pageDimensions(width: number, height: number, compact = false) {
  const language = locale();
  const metric = language === "pt-BR";
  const digits = metric ? 1 : 2;
  const format = (points: number) => (points / 72 * (metric ? 25.4 : 1)).toLocaleString(language,
    { minimumFractionDigits: compact ? 0 : digits, maximumFractionDigits: digits });
  return t(metric ? "{width} × {height} mm" : "{width} × {height} in", { width: format(width), height: format(height) });
}

function parsePdfDate(s?: string) {
  const m = s?.match(/D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?/);
  if (!m) return null;
  const d = new Date(+m[1], +(m[2] ?? 1) - 1, +(m[3] ?? 1), +(m[4] ?? 0), +(m[5] ?? 0));
  return d.toLocaleString(locale(), { dateStyle: "medium", timeStyle: "short" });
}

export function InfoDialog({ pdf, name, size, onClose }: { pdf: PDFDocumentProxy; name: string; size: number; onClose: () => void }) {
  const [rows, setRows] = useState<[string, string][]>([]);
  const language = locale();

  useEffect(() => {
    let active = true;
    (async () => {
      const { info } = (await pdf.getMetadata()) as { info: Record<string, string> };
      const first = await pdf.getPage(1);
      const [, , w, h] = first.view;
      if (!active) return;
      setRows(
        [
          ["File", name],
          ["Title", info.Title],
          ["Author", info.Author],
          ["Subject", info.Subject],
          ["Pages", pdf.numPages.toLocaleString(language)],
          ["Page size", pageDimensions(w, h)],
          ["File size", formatBytes(size)],
          ["Created", parsePdfDate(info.CreationDate)],
          ["Modified", parsePdfDate(info.ModDate)],
          ["Application", info.Creator],
          ["Producer", info.Producer],
          ["PDF version", info.PDFFormatVersion],
        ].filter((r): r is [string, string] => !!r[1]),
      );
    })();
    return () => { active = false; };
  }, [pdf, name, size, language]);

  return (
    <Modal title={t("Document info")} onClose={onClose}>
      <dl className="info-list">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{t(k)}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Open file", "Ctrl O"],
  ["New tab", "Ctrl T"],
  ["Close tab", "Ctrl W"],
  ["Next tab", "Control Tab"],
  ["Previous tab", "Control Shift Tab"],
  ["Open from URL", "Ctrl Shift O"],
  ["Back / forward through links", "Alt ← / Alt →"],
  ["Highlight selection or enter Highlight mode", "H"],
  ["Write a note on the selection", "N"],
  ["Remove a clicked highlight", "Delete"],
  ["Find", "Ctrl F"],
  ["Save / download", "Ctrl S"],
  ["Print", "Ctrl P"],
  ["Zoom in / out", "Ctrl + / −"],
  ["Reset zoom", "Ctrl 0"],
  ["Toggle sidebar", "Ctrl \\"],
  ["Select tool", "V"],
  ["Draw", "D"],
  ["Add text", "T"],
  ["Rotate pages", "R"],
  ["In Organize pages: delete the selected pages", "Delete / Backspace"],
  ["In Organize pages: undo / redo", "Ctrl Z / Ctrl Shift Z"],
  ["Two-page view", "2"],
  ["Focus mode", "F"],
  ["First / last page", "Home / End"],
  ["Settings", "Ctrl ,"],
  ["Shortcuts", "?"],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={t("Keyboard shortcuts")} onClose={onClose}>
      <dl className="info-list shortcuts">
        {SHORTCUTS.map(([k, v]) => (
          <div key={k}>
            <dt>{t(k)}</dt>
            <dd>
              {keys(v).split(" ").map((key, i) => (key === "/" ? <span key={i}> / </span> : <kbd key={i}>{key}</kbd>))}
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}

/** Returns the http(s) URL in `text`, or null if it isn't a single web link. */
export function parseWebUrl(text: string | null | undefined) {
  const value = (text ?? "").trim();
  if (!value || /\s/.test(value)) return null;
  try {
    const explicit = /^[a-z][a-z\d+.-]*:/i.test(value);
    const url = new URL(explicit ? value : "https://" + value);
    // Without a scheme, only accept text that looks like a domain ("example.com/a.pdf").
    return (url.protocol === "http:" || url.protocol === "https:") && (explicit || url.hostname.includes(".")) ? url.toString() : null;
  } catch {
    return null;
  }
}

export function OpenUrlDialog({ initial = "", onSubmit, onClose }: { initial?: string; onSubmit: (url: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const url = parseWebUrl(value);
  return (
    <Modal title={t("Open from URL")} onClose={onClose}>
      <form
        className="password-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (url) onSubmit(url);
        }}
      >
        <p>{t("Paste a link to a PDF or a webpage. Webpages become a PDF you can highlight and mark up. You can also drop or paste a link anywhere in Odisigner PDF.")}</p>
        <input type="url" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={t("https://example.com/article")} aria-label={t("PDF URL")} />
        {value.trim() && !url && <p className="form-error">{t("Enter an http:// or https:// address.")}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="submit" className="btn primary" disabled={!url}>
            {t("Open")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function PasswordDialog({
  name,
  error,
  onSubmit,
  onCancel,
}: {
  name: string;
  error?: string;
  onSubmit: (pw: string) => void;
  onCancel: () => void;
}) {
  const [pw, setPw] = useState("");
  return (
    <Modal title={t("Password required")} onClose={onCancel}>
      <form
        className="password-form"
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(pw);
        }}
      >
        <p>
          {t("“{name}” is protected. Enter its password to open it.", { name })}
        </p>
        <input type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t("Password")} />
        {error && <p className="form-error">{t(error)}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onCancel}>
            {t("Cancel")}
          </button>
          <button type="submit" className="btn primary" disabled={!pw}>
            {t("Open")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
