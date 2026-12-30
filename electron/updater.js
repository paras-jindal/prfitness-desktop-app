const { dialog } = require("electron");
const { autoUpdater } = require("electron-updater");
const { log } = require("./logger");
const { backupDatabase, closeDatabase } = require("./database");

let updaterInitialized = false;
let lastManualCheck = false;
let downloadedUpdateInfo = null;
let installOnQuit = false;

function sendStatus(getMainWindow, payload) {
  const win = getMainWindow?.();
  if (win && !win.isDestroyed()) {
    win.webContents.send("updater:status", payload);
  }
}

function initAutoUpdater({ app, getMainWindow }) {
  if (!app.isPackaged) {
    log.info("Auto-updater disabled in unpackaged/development mode.");
    return;
  }
  if (updaterInitialized) return;
  updaterInitialized = true;

  // Pipe updater logs straight into electron-log at info level
  autoUpdater.logger = log;
  autoUpdater.logger.transports.file.level = "info";

  // Auto-download in background once available, but ask before restarting
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("checking-for-update", () => {
    log.info("Updater: checking for updates...");
    sendStatus(getMainWindow, { state: "checking" });
  });

  autoUpdater.on("update-available", (info) => {
    log.info("Updater: update available", { version: info?.version });
    sendStatus(getMainWindow, {
      state: "available",
      version: info?.version,
      releaseNotes: normalizeReleaseNotes(info?.releaseNotes),
      releaseDate: info?.releaseDate,
    });
  });

  autoUpdater.on("update-not-available", (info) => {
    log.info("Updater: already up to date", { version: info?.version });
    sendStatus(getMainWindow, { state: "up-to-date", version: info?.version });
    if (lastManualCheck) {
      lastManualCheck = false;
      const win = getMainWindow?.();
      dialog.showMessageBox(win || undefined, {
        type: "info",
        title: "No Updates Available",
        message: `You are running the latest version of PR Fitness Gym (v${app.getVersion()}).`,
        buttons: ["OK"],
      });
    }
  });

  autoUpdater.on("download-progress", (progress) => {
    const percent = Math.round(progress?.percent || 0);
    log.info(`Updater: download progress ${percent}%`);
    sendStatus(getMainWindow, {
      state: "downloading",
      percent,
      bytesPerSecond: progress?.bytesPerSecond || 0,
      transferred: progress?.transferred || 0,
      total: progress?.total || 0,
    });
  });

  autoUpdater.on("update-downloaded", (info) => {
    downloadedUpdateInfo = info;
    log.info("Updater: update downloaded and ready to install", { version: info?.version });
    sendStatus(getMainWindow, {
      state: "downloaded",
      version: info?.version,
      releaseNotes: normalizeReleaseNotes(info?.releaseNotes),
    });
  });

  autoUpdater.on("error", (err) => {
    log.error("Updater error:", err?.stack || err?.message || err);
    sendStatus(getMainWindow, {
      state: "error",
      message: err?.message || "Failed to check for updates.",
    });
    if (lastManualCheck) {
      lastManualCheck = false;
      const win = getMainWindow?.();
      dialog.showMessageBox(win || undefined, {
        type: "warning",
        title: "Update Check Failed",
        message: "Could not check for updates right now.",
        detail: err?.message || "Please check your internet connection and try again.",
        buttons: ["OK"],
      });
    }
  });
}

function normalizeReleaseNotes(releaseNotes) {
  if (!releaseNotes) return "";
  if (typeof releaseNotes === "string") return releaseNotes;
  if (Array.isArray(releaseNotes)) {
    return releaseNotes
      .map((entry) => (typeof entry === "string" ? entry : `${entry.version || ""}: ${entry.note || ""}`))
      .join("\n");
  }
  return String(releaseNotes);
}

async function checkForUpdates({ app, getMainWindow, manual = false }) {
  if (!app.isPackaged) {
    if (manual) {
      const win = getMainWindow?.();
      dialog.showMessageBox(win || undefined, {
        type: "info",
        title: "Development Mode",
        message: "Auto-updates are disabled while running in development mode.",
        detail: "Install a packaged Windows build to test GitHub Releases auto-updates.",
        buttons: ["OK"],
      });
    }
    return { skipped: true, reason: "unpackaged" };
  }

  lastManualCheck = manual;
  try {
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    log.error("Manual/auto update check threw:", err?.stack || err);
    return { ok: false, error: err?.message || "Update check failed" };
  }
}

async function quitAndInstallUpdate() {
  log.info("Preparing pre-update backup and database shutdown before quitAndInstall()");
  try {
    await backupDatabase(`pre-update-${downloadedUpdateInfo?.version || "latest"}`);
  } catch (err) {
    log.error("Pre-update backup failed (continuing install):", err?.stack || err);
  }
  closeDatabase();
  setImmediate(() => {
    autoUpdater.quitAndInstall(false, true);
  });
}

function setInstallOnQuit(flag) {
  installOnQuit = Boolean(flag);
  autoUpdater.autoInstallOnAppQuit = installOnQuit;
  log.info("Updater: install on next quit set to", installOnQuit);
}

module.exports = {
  initAutoUpdater,
  checkForUpdates,
  quitAndInstallUpdate,
  setInstallOnQuit,
};
