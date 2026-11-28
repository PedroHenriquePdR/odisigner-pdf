// A real desktop profile, two documents and a PDF form edit. The native prompt is intercepted
// so this check can run without opening a dialog or contacting the address in the test.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { _electron } from "playwright-core";
import { electronPath } from "./electron-path.mjs";
import { readerPage } from "./reader-page.mjs";

const root = path.resolve(import.meta.dirname, "..");
const profile = mkdtempSync(path.join(tmpdir(), "odisigner-pdf-locale-"));
const env = { ...process.env, LANG: "en_US.UTF-8", ODISIGNER_TEST_HIDDEN: "1", ODISIGNER_TEST_USER_DATA: profile, ODISIGNER_TEST_CONVERTER: "builtin" };
delete env.ELECTRON_RUN_AS_NODE;
const launch = (...files) => _electron.launch({ executablePath: electronPath(env), args: [root, "--mute-audio", ...files], env });
const filename = "English.pdf";
const answer = "Revisão 42";
const saved = path.join(profile, "signed-off-form.pdf");
const form = await PDFDocument.create();
const field = form.getForm().createTextField("Review");
field.addToPage(form.addPage(), { x: 40, y: 600, width: 240, height: 25 });

async function nativeDialog(app, page, expected) {
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async (_window, options) => {
      globalThis.localeDialog = { title: options.title, buttons: options.buttons };
      return { response: options.cancelId };
    };
  });
  await page.evaluate(() => window.folioDesktop.fetchPdf("http://127.0.0.1/local.pdf", "locale"));
  const options = await app.evaluate(() => globalThis.localeDialog);
  assert.deepEqual(options, expected);
  const failure = await page.evaluate(async () => {
    const desktop = window.folioDesktop;
    const details = await desktop.fetchPdf("file:///example.pdf", "locale", true);
    const text = await desktop.fetchPdf("file:///example.pdf", "locale").catch(error => error.message);
    return { details, text, lang: document.documentElement.lang };
  });
  const key = "Only http:// and https:// links can be opened.";
  assert.deepEqual(failure.details, { error: { key } });
  assert.equal(failure.text, failure.lang === "pt-BR" ? "Só é possível abrir links que começam com http:// ou https://." : key);
}

async function switchLanguage(page, next) {
  const toEnglish = next === "en-US";
  await page.getByRole("button", { name: toEnglish ? "Mais" : "More", exact: true }).click();
  await page.getByRole("menuitem", { name: toEnglish ? /^Configurações/ : /^Settings/ }).click();
  const selector = page.getByRole("combobox", { name: toEnglish ? "Idioma" : "Language", exact: true });
  assert.equal(await selector.inputValue(), toEnglish ? "pt-BR" : "en-US");
  await selector.selectOption(next);
  await page.getByRole("dialog", { name: toEnglish ? "Settings" : "Configurações" })
    .getByRole("button", { name: toEnglish ? "Close" : "Fechar", exact: true }).click();
}

async function checkWordFailure(page, name) {
  const errorText = {
    "en-US": `Couldn't convert “${name}” to PDF. The document may be damaged or protected with a password.`,
    "pt-BR": `Não foi possível converter “${name}” em PDF. O documento pode estar danificado ou protegido por senha.`,
  };
  const expectError = text => page.waitForFunction(expected => document.querySelector(".toast.error")?.textContent === expected, text);
  await expectError(errorText["en-US"]);
  for (const locale of ["pt-BR", "en-US"]) {
    await switchLanguage(page, locale);
    await expectError(errorText[locale]);
  }
}

let app = await launch();
try {
  await app.evaluate(({ dialog }) => { dialog.showMessageBoxSync = () => 0; });
  const page = readerPage(await app.firstWindow());
  await page.locator("html[lang='pt-BR'] .welcome").waitFor();
  assert.equal(await page.window.locator("html").getAttribute("lang"), "pt-BR");
  await nativeDialog(app, page, { title: "Abrir um endereço local?", buttons: ["Abrir", "Cancelar"] });

  const files = [[filename, Array.from(await form.save())], ["Settings.pdf", Array.from(readFileSync(path.join(root, "public/sample.pdf")))]];
  await page.evaluate(files => {
    const transfer = new DataTransfer();
    for (const [name, data] of files) transfer.items.add(new File([Uint8Array.from(data)], name, { type: "application/pdf" }));
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer }));
  }, files);
  const pdfPage = page.locator(".page").first();
  await page.getByRole("region", { name: /^Página .*1/ }).first().waitFor();
  await page.locator(".annotationLayer input").fill(answer);
  await page.getByRole("button", { name: /English\.pdf.*não salv/i }).waitFor();
  await page.getByRole("tab", { name: "Settings.pdf" }).click();
  await pdfPage.waitFor();
  await switchLanguage(page, "en-US");
  await page.getByRole("region", { name: /^Page .*1/ }).first().waitFor();
  assert.equal(await page.window.locator("html").getAttribute("lang"), "en-US");

  await page.getByRole("button", { name: "New tab", exact: true }).click();
  await page.getByRole("button", { name: /Try a sample/ }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.lang), "en-US");
  await page.getByRole("tab", { name: filename }).click();
  await page.getByRole("region", { name: /^Page .*1/ }).first().waitFor();
  assert.equal(await page.locator(".annotationLayer input").inputValue(), answer);
  await page.getByRole("button", { name: "Close English.pdf, unsaved changes", exact: true }).waitFor();
  await nativeDialog(app, page, { title: "Open a local address?", buttons: ["Open", "Cancel"] });

  await app.evaluate(({ session }, target) => {
    globalThis.localeDownload = new Promise(resolve => session.defaultSession.once("will-download", (_event, item) => {
      item.setSavePath(target);
      item.once("done", (_event, state) => resolve(state));
    }));
  }, saved);
  await page.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Save a copy/ }).click();
  assert.equal(await app.evaluate(() => globalThis.localeDownload), "completed");
  const copy = await PDFDocument.load(readFileSync(saved));
  assert.equal(copy.getForm().getTextField("Review").getText(), answer);
  await app.close();
  const launchedWord = path.join(profile, "Library {reason}.docx");
  writeFileSync(launchedWord, "This is not a Word document.");
  app = await launch(launchedWord);
  const reopened = readerPage(await app.firstWindow());
  await reopened.locator("html[lang='en-US'] .app").waitFor();
  assert.equal(await reopened.evaluate(() => window.folioDesktop.getLocale()), "en-US");
  await checkWordFailure(reopened, path.basename(launchedWord));
  const droppedWord = path.join(profile, "Settings {name}.docx");
  writeFileSync(droppedWord, "This is not a Word document.");
  await reopened.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file"; input.id = "word-drop-fixture"; document.body.append(input);
  });
  const input = reopened.locator("#word-drop-fixture");
  await input.setInputFiles(droppedWord);
  await input.evaluate(node => {
    const transfer = new DataTransfer();
    transfer.items.add(node.files[0]);
    window.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer }));
    node.remove();
  });
  await checkWordFailure(reopened, path.basename(droppedWord));
  console.log("ok  Word failures from a desktop launch and a file drop follow both language changes and preserve filenames");
  console.log("ok  pt-BR first run, native and PDF.js translations, three live tabs, exported edits and English after restart");
} finally { await app.close(); }
