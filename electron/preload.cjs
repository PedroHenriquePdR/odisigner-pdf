// Minimal bridge between the Odisigner PDF page and the desktop shell.
const { contextBridge, ipcRenderer, webUtils } = require("electron");

// Electron prefixes rejected IPC calls with an English internal channel name.
async function invoke(channel, ...args) {
  try { return await ipcRenderer.invoke(channel, ...args); }
  catch (error) {
    const prefix = `Error invoking remote method '${channel}': `;
    if (!error.message.startsWith(prefix)) throw error;
    throw new Error(error.message.slice(prefix.length).replace(/^(?:Error|TypeError|RangeError): /, ""));
  }
}

contextBridge.exposeInMainWorld("folioDesktop", {
  getLocale: () => invoke("folio:get-locale"),
  setLocale: (locale) => invoke("folio:set-locale", locale),
  certificates: {
    inspect: (data, requestId) => invoke("folio:certificates-inspect", { data, requestId }),
    list: (password) => invoke("folio:certificates-list", password),
    sign: (request) => invoke("folio:certificates-sign", request),
    cancel: (requestId) => invoke("folio:certificates-cancel", requestId),
  },
  getPrinters: () => invoke("folio:printers"),
  printSheets: (job) => invoke("folio:print-sheets", job),
  /** Called with (name, data, note?) whenever a PDF is opened from Explorer, or a Word document has been converted. */
  onOpenFile(callback) {
    const listener = (_e, file) => callback(file.name, new Uint8Array(file.data), file.note ?? undefined, file.token);
    ipcRenderer.on("folio:open-file", listener);
    return () => ipcRenderer.removeListener("folio:open-file", listener);
  },
  /** Called with the file name when a Word document starts converting, and with a message if it fails. */
  onConverting(callback) {
    const listener = (_e, file) => callback(file.name, file.token);
    ipcRenderer.on("folio:converting", listener);
    return () => ipcRenderer.removeListener("folio:converting", listener);
  },
  onOpenFailed(callback) {
    const listener = (_e, failure) => callback(failure.name, failure.reason, failure.token);
    ipcRenderer.on("folio:open-failed", listener);
    return () => ipcRenderer.removeListener("folio:open-failed", listener);
  },
  onTabCommand(callback) {
    const listener = (_e, command) => callback(command);
    ipcRenderer.on("folio:tab-command", listener);
    return () => ipcRenderer.removeListener("folio:tab-command", listener);
  },
  /** Returns the converted PDF to the tab that opened the Word document. */
  openDocument: (file) => invoke("folio:open-document", webUtils.getPathForFile(file)),
  ready: () => invoke("folio:ready"),
  platform: process.platform,
  openDownload: () => invoke("folio:open-download"),
  downloadOcrModel: (code) => invoke("folio:download-ocr-model", code),
  /**
   * Downloads a PDF from an http(s) link; resolves to { name, data: Uint8Array }, or null if the user said no
   * or the request was stopped with cancelFetchPdf(id).
   */
  async fetchPdf(url, id, detailedErrors = false) {
    const file = await invoke("folio:fetch-pdf", url, id, detailedErrors);
    if (file.cancelled) return null;
    if (file.error) {
      if (detailedErrors === true) return { error: file.error };
      throw new Error(file.error);
    }
    return { name: file.name, data: new Uint8Array(file.data) };
  },
  cancelFetchPdf: (id) => invoke("folio:cancel-fetch-pdf", id),
  getAppInfo: () => invoke("folio:app-info"),
  openInstallation: () => invoke("folio:open-installation"),
  setTheme: (theme) => ipcRenderer.send("folio:theme", theme),
  installUpdate: () => ipcRenderer.send("folio:install-update"),
  /** Called with the updater state ({ state, version?, percent?, message? }) now and whenever it changes. */
  onUpdateStatus(callback) {
    const listener = (_e, status) => callback(status);
    ipcRenderer.on("folio:update-status-changed", listener);
    invoke("folio:update-state").then(callback);
    return () => ipcRenderer.removeListener("folio:update-status-changed", listener);
  },
  checkForUpdates: () => ipcRenderer.send("folio:check-update"),
  getAutoUpdateEnabled: () => invoke("folio:auto-update-setting"),
  setAutoUpdateEnabled: (enabled) => invoke("folio:set-auto-update-setting", enabled),
  ai: {
    status: () => invoke("folio:ai-status"),
    signInChatGPT: () => invoke("folio:ai-chatgpt-signin"),
    signOutChatGPT: () => invoke("folio:ai-chatgpt-signout"),
    chatgptWelcomeSeen: () => invoke("folio:ai-chatgpt-welcome-seen"),
    chatgptModels: () => invoke("folio:ai-chatgpt-models"),
    recheckClaude: () => invoke("folio:ai-claude-recheck"),
    openRouterKey: (action, key) => invoke("folio:ai-router-key", action, key),
    openRouterModels: () => invoke("folio:ai-router-models"),
    customEndpoint: (action, input) => invoke("folio:ai-custom-endpoint", action, input),
    customModels: () => invoke("folio:ai-custom-models"),
    ask: (request) => invoke("folio:ai-ask", request),
    cancel: (id) => invoke("folio:ai-cancel", id),
    /** Called with { id, type: "delta" | "done" | "error", text?, message?, code?, link? } for every answer. */
    onEvent(callback) {
      const listener = (_e, event) => callback(event);
      ipcRenderer.on("folio:ai-event", listener);
      return () => ipcRenderer.removeListener("folio:ai-event", listener);
    },
  },
});
