const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const { log } = require("../logger");
const { runMigrations } = require("./migrations");
const {
  createAutoBackup,
  maybeCreateDailyBackup,
  createBackupFile,
  verifySqliteFile,
  listBackups,
  getBackupDir,
} = require("./backup");
const { createFullZipBackup, restoreFullZipBackup } = require("./fullBackup");

let dbInstance = null;
let currentDbPath = null;
let electronApp = null;

function resolveDatabasePath(app) {
  const dataDir = path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const isDev = !app.isPackaged || process.env.NODE_ENV === "development";
  const dbFilename = isDev ? "gym-dev.db" : "gym.db";
  return path.join(dataDir, dbFilename);
}

function getDbPath() {
  return currentDbPath;
}

function getDb() {
  if (!dbInstance || !dbInstance.open) {
    throw new Error("Database connection is not open.");
  }
  return dbInstance;
}

async function initDatabase(app) {
  electronApp = app;
  currentDbPath = resolveDatabasePath(app);
  const envLabel = !app.isPackaged || process.env.NODE_ENV === "development" ? "development" : "production";
  log.info(`Opening ${envLabel} SQLite database`, { dbPath: currentDbPath });

  dbInstance = new Database(currentDbPath);
  dbInstance.pragma("journal_mode = WAL");
  dbInstance.pragma("foreign_keys = ON");
  dbInstance.pragma("busy_timeout = 5000");

  const migrationResult = await runMigrations({
    app,
    db: dbInstance,
    dbPath: currentDbPath,
  });

  log.info("Database ready", {
    dbPath: currentDbPath,
    schemaVersion: migrationResult.currentVersion,
    envLabel,
  });

  return { db: dbInstance, dbPath: currentDbPath, envLabel, ...migrationResult };
}

function closeDatabase() {
  if (dbInstance && dbInstance.open) {
    try {
      dbInstance.pragma("wal_checkpoint(TRUNCATE)");
    } catch {
      // Non-fatal
    }
    dbInstance.close();
    log.info("Database connection closed cleanly", { dbPath: currentDbPath });
  }
  dbInstance = null;
}

async function backupDatabase(reason = "auto") {
  if (!electronApp || !currentDbPath) return null;
  return createAutoBackup({
    app: electronApp,
    db: dbInstance,
    dbPath: currentDbPath,
    reason,
  });
}

async function exportDatabaseBackup(destinationPath) {
  if (!currentDbPath) throw new Error("Database is not initialized.");
  return createBackupFile({
    db: dbInstance,
    dbPath: currentDbPath,
    destinationPath,
    reason: "manual-export",
  });
}

async function restoreDatabaseBackup(sourcePath) {
  if (!electronApp || !currentDbPath) {
    throw new Error("Database is not initialized.");
  }
  // 1. Validate backup integrity before touching the live DB
  verifySqliteFile(sourcePath);

  // 2. Create a safety backup of the current live DB
  const safetyBackupPath = await createAutoBackup({
    app: electronApp,
    db: dbInstance,
    dbPath: currentDbPath,
    reason: "pre-restore",
  });

  // 3. Cleanly close live DB and clear stale WAL/SHM sidecar files
  closeDatabase();
  for (const suffix of ["-wal", "-shm"]) {
    const sidecar = `${currentDbPath}${suffix}`;
    if (fs.existsSync(sidecar)) {
      fs.unlinkSync(sidecar);
    }
  }

  // 4. Atomically replace live DB with verified backup
  const tempPath = `${currentDbPath}.restore-tmp`;
  fs.copyFileSync(sourcePath, tempPath);
  fs.renameSync(tempPath, currentDbPath);

  // 5. Reopen & run forward-only migrations (in case restoring an older backup)
  await initDatabase(electronApp);

  log.info("Database restored successfully from backup", {
    sourcePath,
    safetyBackupPath,
    dbPath: currentDbPath,
  });

  return { restoredFrom: sourcePath, safetyBackupPath, dbPath: currentDbPath };
}

async function exportFullBackup(destinationPath, photosDir) {
  if (!electronApp || !currentDbPath) throw new Error("Database is not initialized.");
  return createFullZipBackup({
    app: electronApp,
    db: dbInstance,
    dbPath: currentDbPath,
    photosDir,
    destinationPath,
  });
}

async function restoreAnyBackup(sourcePath, photosDir) {
  if (String(sourcePath || "").toLowerCase().endsWith(".zip")) {
    return restoreFullZipBackup({
      sourcePath,
      photosDir,
      restoreDbFn: restoreDatabaseBackup,
    });
  }
  return restoreDatabaseBackup(sourcePath);
}

async function runDailyBackupIfNeeded() {
  if (!electronApp || !currentDbPath) return null;
  return maybeCreateDailyBackup({
    app: electronApp,
    db: dbInstance,
    dbPath: currentDbPath,
  });
}

function getDatabaseInfo() {
  const sizeBytes = currentDbPath && fs.existsSync(currentDbPath)
    ? fs.statSync(currentDbPath).size
    : 0;
  const schemaVersion = dbInstance && dbInstance.open
    ? dbInstance.prepare("SELECT COALESCE(MAX(version), 0) AS v FROM schema_migrations").get().v
    : 0;
  const backups = electronApp ? listBackups(electronApp) : [];
  return {
    dbPath: currentDbPath,
    backupDir: electronApp ? getBackupDir(electronApp) : "",
    sizeBytes,
    schemaVersion,
    backups,
    lastBackupAt: backups[0]?.createdAt || "",
    lastBackupName: backups[0]?.name || "",
    isDevelopment: !electronApp?.isPackaged || process.env.NODE_ENV === "development",
  };
}

module.exports = {
  resolveDatabasePath,
  getDb,
  getDbPath,
  initDatabase,
  closeDatabase,
  backupDatabase,
  runDailyBackupIfNeeded,
  exportDatabaseBackup,
  exportFullBackup,
  restoreDatabaseBackup,
  restoreAnyBackup,
  getDatabaseInfo,
};
