export const DEFAULT_LOCALE: "pt-BR";
export type Locale = typeof DEFAULT_LOCALE | "en-US";
export function isLocale(value: unknown): value is Locale;
export interface MessageDescriptor { key: string; values?: Record<string, string | number | MessageDescriptor> }
export function message(key: string, values?: MessageDescriptor["values"]): MessageDescriptor;
export function formatMessage(locale: Locale, catalog: Record<string, string>, key: string, values?: Record<string, string | number>): string;
