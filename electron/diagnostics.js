const fs = require("fs");
const os = require("os");
const path = require("path");
const JSZip = require("jszip");
const { log } = require("./logger");
const { getDb, getDatabaseInfo } = require("./database");
const { getPhotosStats } = require("./services/photoService");

const TABLES_TO_COUNT = [
  "gyms",
  "gym_settings",
  "members",
  "subscriptions",
  "payment_installments",
  "attendance",
  "trainers",
  "workout_plans",
  "diet_plans",
  "classes",
  "expenses",
  "schema_migrations",
];

function collectDatabaseHealth() {
  const info = getDatabaseInfo();
  const photoStats = getPhotosStats();
  let integrityCheck = "unknown";
  let journalMode = "unknown";
  let foreignKeys = "unknown";
  const tableCounts = {};

  try {
    const db = getDb();
    integrityCheck = db.pragma("integrity_check", { simple: true });
    journalMode = db.pragma("journal_mode", { simple: true });
    foreignKeys = db.pragma("foreign_keys", { simple: true });

    const existingTables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((r) => r.name)
    );

    for (const table of TABLES_TO_COUNT) {
      if (existingTables.has(table)) {
        tableCounts[table] = db.prepare(`SELECT COUNT(*) AS c FROM "${table}"`).get().c;
      }
    }
  } catch (err) {
    integrityCheck = `ERROR: ${err.message}`;
  }

  return {
    dbPath: info.dbPath,
    sizeBytes: info.sizeBytes,
    schemaVersion: info.schemaVersion,
    isDevelopment: info.isDevelopment,
    integrityCheck,
    journalMode,
    foreignKeys,
    backupCount: info.backups?.length || 0,
    lastBackupAt: info.lastBackupAt || null,
    photos: {
      photosDir: photoStats.photosDir,
      count: photoStats.count,
      totalSizeBytes: photoStats.totalSizeBytes,
    },
    tableCounts,
  };
}

function collectSystemInfo(app, logsDir) {
  return {
    generatedAt: new Date().toISOString(),
    appName: app?.getName?.() || "PR Fitness Gym",
    appVersion: app?.getVersion?.() || "unknown",
    isPackaged: Boolean(app?.isPackaged),
    platform: process.platform,
    osRelease: os.release(),
    osType: os.type(),
    arch: process.arch,
    cpus: os.cpus()?.length || 0,
    totalMemoryMB: Math.round(os.totalmem() / (1024 * 1024)),
    freeMemoryMB: Math.round(os.freemem() / (1024 * 1024)),
    uptimeSeconds: Math.round(process.uptime()),
    versions: {
      electron: process.versions.electron || "n/a",
      chrome: process.versions.chrome || "n/a",
      node: process.versions.node || "n/a",
    },
    paths: {
      userData: app?.getPath?.("userData") || "",
      logs: logsDir || "",
      documents: app?.getPath?.("documents") || "",
    },
  };
}

function readRecentLogLines(logsDir, maxLines = 150) {
  if (!logsDir || !fs.existsSync(logsDir)) {
    return { lines: [], errorLines: [], logFiles: [] };
  }
  const logFiles = fs
    .readdirSync(logsDir)
    .filter((f) => f.endsWith(".log"))
    .sort();
  const mainLogPath = path.join(logsDir, "main.log");
  if (!fs.existsSync(mainLogPath)) {
    return { lines: [], errorLines: [], logFiles };
  }
  try {
    const raw = fs.readFileSync(mainLogPath, "utf8");
    const allLines = raw.split(/\r?\n/).filter(Boolean);
    const lines = allLines.slice(-maxLines);
    const errorLines = allLines
      .filter((l) => /\[(error|warn)\]/i.test(l) || /uncaught|unhandled|exception/i.test(l))
      .slice(-100);
    return { lines, errorLines, logFiles };
  } catch (err) {
    return { lines: [`Failed to read log: ${err.message}`], errorLines: [], logFiles };
  }
}

function getLiveDiagnostics({ app, logsDir }) {
  const system = collectSystemInfo(app, logsDir);
  const dbHealth = collectDatabaseHealth();
  const logs = readRecentLogLines(logsDir, 120);
  return { system, dbHealth, logs };
}

async function exportDiagnosticsBundle({ app, logsDir, destinationPath }) {
  const diag = getLiveDiagnostics({ app, logsDir });
  const zip = new JSZip();

  zip.file("system-info.json", JSON.stringify(diag.system, null, 2));
  zip.file("db-health.json", JSON.stringify(diag.dbHealth, null, 2));
  zip.file(
    "recent-errors.txt",
    diag.logs.errorLines.length > 0
      ? diag.logs.errorLines.join("\n")
      : "No warnings or errors recorded."
  );

  // Include log files ONLY (never member personal data!)
  if (logsDir && fs.existsSync(logsDir)) {
    const logsFolder = zip.folder("logs");
    for (const file of diag.logs.logFiles.slice(-5)) {
      const fullPath = path.join(logsDir, file);
      try {
        if (fs.statSync(fullPath).isFile()) {
          logsFolder.file(file, fs.readFileSync(fullPath));
        }
      } catch {
        // Skip unreadable log
      }
    }
  }

  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
  fs.writeFileSync(destinationPath, buffer);

  log.info("Support diagnostics bundle exported", {
    destinationPath,
    sizeBytes: buffer.length,
    errorCount: diag.logs.errorLines.length,
  });

  return {
    destinationPath,
    sizeBytes: buffer.length,
    errorCount: diag.logs.errorLines.length,
    integrityCheck: diag.dbHealth.integrityCheck,
  };
}

module.exports = {
  collectDatabaseHealth,
  collectSystemInfo,
  getLiveDiagnostics,
  exportDiagnosticsBundle,
};
