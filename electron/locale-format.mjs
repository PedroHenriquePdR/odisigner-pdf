export const DEFAULT_LOCALE = "pt-BR";
export const isLocale = value => value === DEFAULT_LOCALE || value === "en-US";

/** A message crossing IPC stays in source form until the receiving view renders it. */
export const message = (key, values) => values ? { key, values } : { key };

/** Replace only the template's named placeholders. Inserted document and user strings stay literal. */
export function formatMessage(locale, catalog, key, values) {
  const message = locale === DEFAULT_LOCALE && Object.hasOwn(catalog, key) ? catalog[key] : key;
  if (!values) return message;
  return message.replace(/\{(\w+)\}/g, (placeholder, name) => {
    if (!Object.hasOwn(values, name)) return placeholder;
    const value = values[name];
    return typeof value === "number" ? value.toLocaleString(locale) : value ?? placeholder;
  });
}
