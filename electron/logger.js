const path = require("path");
const fs = require("fs");
const log = require("electron-log");

const MAX_LOG_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ARCHIVED_LOGS = 5;

function rotateLogsIfNeeded(logsDir) {
  try {
    if (!fs.existsSync(logsDir)) return;
    const files = fs
      .readdirSync(logsDir)
      .filter((f) => f.endsWith(".log") || f.includes(".old"))
      .map((f) => {
        const fullPath = path.join(logsDir, f);
        return { name: f, fullPath, mtime: fs.statSync(fullPath).mtimeMs };
      })
      .filter((f) => f.name.includes(".old") || /\.\d+\.log$/.test(f.name))
      .sort((a, b) => b.mtime - a.mtime);

    for (const stale of files.slice(MAX_ARCHIVED_LOGS)) {
      try {
        fs.unlinkSync(stale.fullPath);
      } catch {
        // Ignore cleanup failures
      }
    }
  } catch {
    // Non-fatal
  }
}

function configureLogger(app) {
  const logsDir = app.getPath("logs");
  fs.mkdirSync(logsDir, { recursive: true });

  const mainLogPath = path.join(logsDir, "main.log");
  log.transports.file.resolvePathFn = () => mainLogPath;
  log.transports.file.maxSize = MAX_LOG_SIZE_BYTES;
  log.transports.file.level = "info";
  log.transports.file.format = "[{y}-{m}-{d} {h}:{i}:{s}.{ms}] [{level}] {text}";

  log.transports.file.archiveLogFn = (oldLogFile) => {
    const info = path.parse(oldLogFile.path);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const archivedPath = path.join(info.dir, `${info.name}.${stamp}.old.log`);
    try {
      fs.renameSync(oldLogFile.path, archivedPath);
    } catch {
      try {
        fs.copyFileSync(oldLogFile.path, archivedPath);
        fs.truncateSync(oldLogFile.path, 0);
      } catch {
        // Ignore rotation error
      }
    }
    rotateLogsIfNeeded(info.dir);
  };

  log.transports.console.level = app.isPackaged ? "warn" : "debug";

  rotateLogsIfNeeded(logsDir);

  process.on("uncaughtException", (error) => {
    log.error("Uncaught exception in main process:", error?.stack || error);
  });

  process.on("unhandledRejection", (reason) => {
    log.error(
      "Unhandled rejection in main process:",
      reason instanceof Error ? reason.stack || reason.message : reason
    );
  });

  if (process.versions?.electron && typeof log.initialize === "function") {
    log.initialize();
  }
  log.info("Logger initialized", {
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    logsDir,
  });

  return { log, logsDir, mainLogPath };
}

module.exports = { configureLogger, log };
