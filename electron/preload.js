const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("prFitness", {
  isDesktop: true,
  api: {
    invoke: (channel, payload) => ipcRenderer.invoke("api:invoke", channel, payload),
  },
  db: {
    getInfo: () => ipcRenderer.invoke("db:getInfo"),
    createAutoBackup: () => ipcRenderer.invoke("db:createAutoBackup"),
    exportBackup: () => ipcRenderer.invoke("db:exportBackup"),
    restoreBackup: () => ipcRenderer.invoke("db:restoreBackup"),
    openBackupsFolder: () => ipcRenderer.invoke("db:openBackupsFolder"),
    openDataFolder: () => ipcRenderer.invoke("db:openDataFolder"),
    openPhotosFolder: () => ipcRenderer.invoke("db:openPhotosFolder"),
  },
  members: {
    pickAndSavePhoto: (memberId) => ipcRenderer.invoke("members:pickAndSavePhoto", { memberId }),
  },
  app: {
    getInfo: () => ipcRenderer.invoke("app:getInfo"),
    openLogsFolder: () => ipcRenderer.invoke("app:openLogsFolder"),
    toggleDevTools: () => ipcRenderer.invoke("app:toggleDevTools"),
  },
  diagnostics: {
    get: () => ipcRenderer.invoke("diagnostics:get"),
    exportBundle: () => ipcRenderer.invoke("diagnostics:exportBundle"),
  },
  log: {
    info: (message, meta) => ipcRenderer.send("log:write", "info", message, meta),
    warn: (message, meta) => ipcRenderer.send("log:write", "warn", message, meta),
    error: (message, meta) => ipcRenderer.send("log:write", "error", message, meta),
    debug: (message, meta) => ipcRenderer.send("log:write", "debug", message, meta),
  },
  updater: {
    check: () => ipcRenderer.invoke("updater:check"),
    quitAndInstall: () => ipcRenderer.invoke("updater:quitAndInstall"),
    installOnNextQuit: () => ipcRenderer.invoke("updater:installOnNextQuit"),
    onStatus: (callback) => {
      if (typeof callback !== "function") return () => {};
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on("updater:status", listener);
      return () => ipcRenderer.removeListener("updater:status", listener);
    },
  },
});
