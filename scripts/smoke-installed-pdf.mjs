// Run on a disposable desktop (Xvfb on Linux). Exercise the file argument and the
// renderer of the installed app without the development main-process test hooks.
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";
import { electronPath } from "./electron-path.mjs";
import { readerPage } from "./reader-page.mjs";

const installDir = process.argv[2];
if (!installDir || !path.isAbsolute(installDir)) throw new Error("Pass the absolute installation directory or .app bundle.");
const scratch = mkdtempSync(path.join(tmpdir(), "odisigner-installed-"));
const pdf = path.join(scratch, "Installer acceptance.pdf");
// This fixture is external to the app, so opening the bundled welcome sample cannot pass.
copyFileSync(new URL("./fixtures/arabic-editing.pdf", import.meta.url), pdf);

const executable = electronPath(process.env, installDir);
const child = spawn(executable, [
  `--user-data-dir=${path.join(scratch, "profile")}`, "--remote-debugging-port=0", pdf,
], { stdio: ["ignore", "ignore", "pipe"] });
const deadline = setTimeout(() => child.kill(), 90_000);
let browser;
try {
  const endpoint = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => reject(new Error(`${executable} exited before startup (${signal || code}).`)));
    createInterface({ input: child.stderr }).on("line", line => {
      const match = /^DevTools listening on (ws:\/\/127\.0\.0\.1:\d+\/\S+)$/.exec(line);
      if (match) resolve(match[1]);
      else console.error(line);
    });
  });
  browser = await chromium.connectOverCDP(endpoint, { timeout: 15_000 });
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? await context.waitForEvent("page", { timeout: 30_000 });
  await page.waitForFunction(title => document.title === title, path.basename(pdf) + " — Odisigner PDF", { timeout: 30_000 });
  await readerPage(page).locator(".textLayer").getByText("Folio · Editing example", { exact: true }).waitFor({ timeout: 30_000 });
  console.log(`Opened ${path.basename(pdf)} and rendered its text with ${executable}`);
} finally {
  clearTimeout(deadline);
  child.kill();
  await browser?.close();
}
