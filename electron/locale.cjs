const fs = require("node:fs");
const path = require("node:path");
const messages = require("./locales/desktop.json");
const { DEFAULT_LOCALE, isLocale, formatMessage, message } = require("./locale-format.mjs");

let locale = DEFAULT_LOCALE;
let settingsFile;

function loadLocale(profile) {
  settingsFile = path.join(profile, "language.json");
  try {
    const value = JSON.parse(fs.readFileSync(settingsFile, "utf8")).locale;
    locale = isLocale(value) ? value : DEFAULT_LOCALE;
  } catch { locale = DEFAULT_LOCALE; }
  return locale;
}

function setLocale(value) {
  if (!isLocale(value)) throw new TypeError(t("Unsupported language."));
  if (settingsFile) {
    try {
      fs.writeFileSync(settingsFile + ".tmp", JSON.stringify({ locale: value }), { mode: 0o600 });
      fs.renameSync(settingsFile + ".tmp", settingsFile);
    } catch { throw new Error(t("Couldn't save the language preference.")); }
  }
  locale = value;
}

const t = (key, values) => formatMessage(locale, messages, key, values);

module.exports = { getLocale: () => locale, loadLocale, setLocale, t, message };
