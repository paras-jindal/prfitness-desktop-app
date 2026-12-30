const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const { log } = require("../logger");

const MAX_AUTO_BACKUPS = 20;

function formatTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    "_",
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("");
}

function getBackupDir(app) {
  const dir = path.join(app.getPath("userData"), "backups");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function pruneOldBackups(backupDir, maxKeep = MAX_AUTO_BACKUPS) {
  try {
    const entries = fs
      .readdirSync(backupDir)
      .filter((name) => name.endsWith(".db"))
      .map((name) => {
        const fullPath = path.join(backupDir, name);
        return { name, fullPath, mtime: fs.statSync(fullPath).mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);

    for (const old of entries.slice(maxKeep)) {
      try {
        fs.unlinkSync(old.fullPath);
      } catch {
        // Non-fatal
      }
    }
  } catch (err) {
    log.warn("Failed pruning old backups:", err.message);
  }
}

async function createBackupFile({ db, dbPath, destinationPath, reason = "manual" }) {
  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });

  if (db && db.open) {
    try {
      db.pragma("wal_checkpoint(TRUNCATE)");
    } catch {
      // Checkpoint may be skipped if readonly or non-WAL
    }
    await db.backup(destinationPath);
  } else if (fs.existsSync(dbPath)) {
    fs.copyFileSync(dbPath, destinationPath);
  } else {
    throw new Error("Database file does not exist yet to back up.");
  }

  log.info(`Database backup created (${reason})`, { destinationPath });
  return destinationPath;
}

async function createAutoBackup({ app, db, dbPath, reason = "auto" }) {
  if (!dbPath || !fs.existsSync(dbPath)) {
    return null;
  }
  const backupDir = getBackupDir(app);
  const safeReason = String(reason).replace(/[^a-z0-9_-]/gi, "-");
  const filename = `gym-${safeReason}-${formatTimestamp()}.db`;
  const destinationPath = path.join(backupDir, filename);

  await createBackupFile({ db, dbPath, destinationPath, reason });
  pruneOldBackups(backupDir);
  return destinationPath;
}

function verifySqliteFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error("Backup file does not exist.");
  }
  const stat = fs.statSync(filePath);
  if (stat.size === 0) {
    throw new Error("Backup file is empty.");
  }
  let testDb;
  try {
    testDb = new Database(filePath, { readonly: true, fileMustExist: true });
    const integrity = testDb.pragma("integrity_check", { simple: true });
    if (integrity !== "ok") {
      throw new Error(`SQLite integrity check failed: ${integrity}`);
    }
    const tables = testDb
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((r) => r.name);
    if (!tables.includes("members") || !tables.includes("gyms")) {
      throw new Error("Selected file is not a valid PR Fitness Gym database backup.");
    }
  } finally {
    if (testDb && testDb.open) {
      testDb.close();
    }
  }
}

async function maybeCreateDailyBackup({ app, db, dbPath }) {
  if (!dbPath || !fs.existsSync(dbPath)) return null;
  const backupDir = getBackupDir(app);
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const todayPrefix = `gym-daily-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;

  const alreadyBackedUpToday = fs
    .readdirSync(backupDir)
    .some((name) => name.startsWith(todayPrefix) && name.endsWith(".db"));

  if (alreadyBackedUpToday) {
    return null;
  }

  return createAutoBackup({ app, db, dbPath, reason: "daily" });
}

function listBackups(app) {
  const backupDir = getBackupDir(app);
  try {
    return fs
      .readdirSync(backupDir)
      .filter((name) => name.endsWith(".db"))
      .map((name) => {
        const fullPath = path.join(backupDir, name);
        const stat = fs.statSync(fullPath);
        return {
          name,
          path: fullPath,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString(),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch {
    return [];
  }
}

module.exports = {
  getBackupDir,
  createBackupFile,
  createAutoBackup,
  maybeCreateDailyBackup,
  verifySqliteFile,
  listBackups,
  formatTimestamp,
};
