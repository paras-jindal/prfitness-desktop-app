const { app, BrowserWindow, protocol, net, screen, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { pathToFileURL } = require("url");
const { configureLogger, log } = require("./logger");
const { loadWindowState, saveWindowState } = require("./windowState");
const { initDatabase, closeDatabase, runDailyBackupIfNeeded } = require("./database");
const { initPhotosDir } = require("./services/photoService");
const { buildAppMenu } = require("./menu");
const { initAutoUpdater, checkForUpdates } = require("./updater");
const { registerIpcHandlers } = require("./ipc/registerHandlers");

const PROTOCOL_SCHEME = "app";
const DEV_SERVER_URL = process.env.ELECTRON_START_URL || "http://127.0.0.1:3000";

let mainWindow = null;
let splashWindow = null;
let logsDir = "";
let isQuitting = false;

// Register privileged custom scheme for static Next.js export (must run before app ready)
protocol.registerSchemesAsPrivileged([
  {
    scheme: PROTOCOL_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

// Enforce Single-Instance Lock
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
  process.exit(0);
}

app.on("second-instance", () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }
});

function resolveStaticAssetPath(outDir, reqUrl) {
  const url = new URL(reqUrl);
  let pathname = decodeURIComponent(url.pathname || "/");

  // Block path traversal outside outDir
  const normalized = path.normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const directPath = path.join(outDir, normalized);

  if (fs.existsSync(directPath) && fs.statSync(directPath).isFile()) {
    return directPath;
  }

  // Trailing slash / Next.js exported folder -> index.html
  const indexCandidate = path.join(directPath, "index.html");
  if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) {
    return indexCandidate;
  }

  // Clean route URL without extension -> route.html
  const htmlCandidate = `${directPath}.html`;
  if (fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) {
    return htmlCandidate;
  }

  // Fallback to SPA root index.html for client-side navigation
  return path.join(outDir, "index.html");
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 300,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    center: true,
    show: true,
    backgroundColor: "#0f0d1b",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html"));
  splashWindow.on("closed", () => {
    splashWindow = null;
  });
}

function createMainWindow() {
  const state = loadWindowState(app, screen);
  const iconPath = path.join(__dirname, "..", "build", "icon.ico");

  mainWindow = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: "#0f0d1b",
    title: "PR Fitness Gym",
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });

  if (state.isMaximized) {
    mainWindow.maximize();
  }

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://") || url.startsWith("http://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  // Save window bounds on move/resize/close
  let saveTimer = null;
  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveWindowState(app, mainWindow), 250);
  };
  mainWindow.on("resize", scheduleSave);
  mainWindow.on("move", scheduleSave);
  mainWindow.on("close", () => {
    clearTimeout(saveTimer);
    saveWindowState(app, mainWindow);
  });

  mainWindow.once("ready-to-show", () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // Log renderer crashes/failures
  mainWindow.webContents.on("render-process-gone", (_event, details) => {
    log.error("Renderer process gone:", details);
  });

  const isDev = !app.isPackaged;
  if (isDev) {
    mainWindow.loadURL(DEV_SERVER_URL);
  } else {
    mainWindow.loadURL(`${PROTOCOL_SCHEME}://prfitness/`);
  }

  return mainWindow;
}

app.whenReady().then(async () => {
  const loggerInfo = configureLogger(app);
  logsDir = loggerInfo.logsDir;
  log.info("App startup", {
    name: app.getName(),
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    userData: app.getPath("userData"),
  });

  createSplashWindow();

  // Register custom app:// protocol to serve Next.js static export
  const outDir = path.join(__dirname, "..", "out");
  protocol.handle(PROTOCOL_SCHEME, (request) => {
    const targetFile = resolveStaticAssetPath(outDir, request.url);
    return net.fetch(pathToFileURL(targetFile).toString());
  });

  try {
    await initDatabase(app);
    initPhotosDir(app);
    // Automatic silent daily backup on launch so a non-developer never loses data
    runDailyBackupIfNeeded().catch((err) => {
      log.warn("Daily auto-backup skipped:", err?.message || err);
    });
  } catch (err) {
    log.error("Fatal database initialization failure:", err?.stack || err);
    const { dialog } = require("electron");
    dialog.showErrorBox(
      "Database Initialization Failed",
      `PR Fitness Gym could not open its local database.\n\n${err?.message || err}\n\nLogs folder: ${logsDir}`
    );
    app.quit();
    return;
  }

  registerIpcHandlers({
    app,
    getMainWindow: () => mainWindow,
    logsDir,
  });

  buildAppMenu({
    app,
    getMainWindow: () => mainWindow,
    checkForUpdates: (opts) => checkForUpdates({ app, getMainWindow: () => mainWindow, ...opts }),
    logsDir,
  });

  initAutoUpdater({ app, getMainWindow: () => mainWindow });
  createMainWindow();

  // Check for updates automatically after window settles (guarded by app.isPackaged)
  if (app.isPackaged) {
    setTimeout(() => {
      checkForUpdates({ app, getMainWindow: () => mainWindow, manual: false });
    }, 3500);
  }
});

app.on("before-quit", () => {
  if (isQuitting) return;
  isQuitting = true;
  log.info("App quitting — closing database cleanly");
  closeDatabase();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createMainWindow();
  }
});
