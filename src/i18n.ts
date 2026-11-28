import { useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, formatMessage, isLocale, type Locale, type MessageDescriptor } from "../electron/locale-format.mjs";
export { message } from "../electron/locale-format.mjs";
import type { ReaderFrame } from "./documentTabs";
import { readSetting, writeSetting } from "./preferences";

// The English source messages are also the English catalog. Placeholders are named so
// translations can change their order. Only application-authored messages go through t().
const catalogs = import.meta.glob<Record<string, string>>("../electron/locales/*.json", { eager: true, import: "default" });
const portuguese: Record<string, string> = Object.assign(Object.create(null), ...Object.values(catalogs));
export type { Locale };
const setting = "odisigner-pdf:locale";
const normalize = (value: unknown): Locale => isLocale(value) ? value : DEFAULT_LOCALE;

export class LocalePreference {
  private current: Locale = DEFAULT_LOCALE;
  private listeners = new Set<() => void>();
  private writing = Promise.resolve();
  snapshot = () => this.current;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private apply(value: unknown) {
    const next = normalize(value);
    if (next === this.current) return;
    this.current = next;
    for (const listener of this.listeners) listener();
  }

  async initialize() {
    if (window.folioDesktop) {
      this.apply(await window.folioDesktop.getLocale().catch(() => null));
    } else {
      this.apply(readSetting(setting));
      window.addEventListener("storage", event => {
        if (event.key === null || event.key === setting) this.apply(readSetting(setting));
      });
    }
  }

  async set(next: Locale) {
    const desktop = typeof window !== "undefined" && window.folioDesktop;
    if (desktop) {
      // All readers write through their host. Rapid choices must reach disk in the same order.
      const write = this.writing.then(async () => {
        await desktop.setLocale(next);
        this.apply(next);
      });
      this.writing = write.catch(() => {});
      await write;
    } else {
      writeSetting(setting, next);
      this.apply(next);
    }
  }
}

// A reader gets the host object when its iframe is created, even with storage disabled.
export const windowLocale = new LocalePreference();
function preference() {
  const frame = typeof window !== "undefined" ? window.frameElement as ReaderFrame | null : null;
  return frame?.readerContext?.language ?? windowLocale;
}
export const locale = () => preference().snapshot();
export const setLocale = (next: Locale) => preference().set(next);
export const onLocaleChange = (listener: () => void) => preference().subscribe(listener);
export function useLocale() {
  const store = preference();
  return useSyncExternalStore(store.subscribe, store.snapshot, store.snapshot);
}

/** Keep messages in open dialogs and background tabs in the currently selected language. */
export type UiText = string | MessageDescriptor;

export class UiError extends Error {
  constructor(readonly text: UiText) {
    super(t(text));
  }
}

export function t(text: UiText, values?: Record<string, string | number>): string {
  if (typeof text === "string") return formatMessage(locale(), portuguese, text, values);
  const args = Object.fromEntries(Object.entries(text.values ?? {}).map(([name, value]) =>
    [name, typeof value === "object" ? t(value) : value]));
  return formatMessage(locale(), portuguese, text.key, args);
}
