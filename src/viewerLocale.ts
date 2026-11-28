import { GenericL10n } from "./viewer";
import { locale, onLocaleChange } from "./i18n";

/** Page views and annotation editors retain the original l10n reference throughout an edit. */
export function viewerLocale(container: HTMLElement) {
  let current = new GenericL10n(locale());
  const l10n = new Proxy(current, {
    get(_target, key) {
      const member = Reflect.get(current, key);
      return typeof member === "function" ? member.bind(current) : member;
    },
  });
  let translated = current.translate(container);
  const stop = onLocaleChange(() => {
    const previous = current;
    const next = current = new GenericL10n(locale());
    // A slower initial Fluent load must finish before the next catalog repaints the labels.
    translated = translated.then(async () => {
      await previous.destroy();
      await next.translate(container);
    });
  });
  return { l10n, dispose() { stop(); void translated.then(() => current.destroy()); } };
}
