const fs = require("fs");
const os = require("os");
const path = require("path");
const JSZip = require("jszip");
const { log } = require("../logger");
const { createBackupFile, verifySqliteFile } = require("./backup");

const SAFE_PHOTO_RE = /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

async function createFullZipBackup({ app, db, dbPath, photosDir, destinationPath }) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "prf-full-backup-"));
  const tempDbPath = path.join(tempDir, "gym.db");

  try {
    // 1. Consistent live SQLite snapshot
    await createBackupFile({ db, dbPath, destinationPath: tempDbPath, reason: "full-zip-temp" });

    // 2. Pack gym.db + photos/ + manifest.json into a single ZIP file
    const zip = new JSZip();
    zip.file("gym.db", fs.readFileSync(tempDbPath));

    let photoCount = 0;
    if (photosDir && fs.existsSync(photosDir)) {
      const photosFolder = zip.folder("photos");
      const files = fs.readdirSync(photosDir).filter((f) => SAFE_PHOTO_RE.test(f));
      for (const filename of files) {
        const fullPath = path.join(photosDir, filename);
        if (fs.statSync(fullPath).isFile()) {
          photosFolder.file(filename, fs.readFileSync(fullPath));
          photoCount += 1;
        }
      }
    }

    zip.file(
      "manifest.json",
      JSON.stringify(
        {
          app: "PR Fitness Gym",
          version: app?.getVersion?.() || "1.0.0",
          createdAt: new Date().toISOString(),
          photoCount,
        },
        null,
        2
      )
    );

    const zipBuffer = await zip.generateAsync({
      type: "nodebuffer",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });

    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(destinationPath, zipBuffer);

    log.info("Full ZIP backup created (DB + photos)", {
      destinationPath,
      photoCount,
      sizeBytes: zipBuffer.length,
    });

    return { destinationPath, photoCount, sizeBytes: zipBuffer.length };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Non-fatal temp cleanup
    }
  }
}

async function restoreFullZipBackup({ sourcePath, photosDir, restoreDbFn }) {
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new Error("Backup file does not exist.");
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "prf-full-restore-"));
  try {
    const zipBuffer = fs.readFileSync(sourcePath);
    const zip = await JSZip.loadAsync(zipBuffer);

    const dbEntry = zip.file("gym.db");
    if (!dbEntry) {
      throw new Error("Selected backup ZIP does not contain a valid gym.db database file.");
    }

    const extractedDbPath = path.join(tempDir, "gym.db");
    const dbContent = await dbEntry.async("nodebuffer");
    fs.writeFileSync(extractedDbPath, dbContent);

    // Integrity check BEFORE touching live database or photos
    verifySqliteFile(extractedDbPath);

    // Restore DB (automatically creates a safety backup of live DB first)
    const dbOutcome = await restoreDbFn(extractedDbPath);

    // Restore member photos safely (prevent Zip Slip traversal)
    let restoredPhotos = 0;
    if (photosDir) {
      fs.mkdirSync(photosDir, { recursive: true });
      const photoEntries = Object.keys(zip.files).filter(
        (key) => key.startsWith("photos/") && !zip.files[key].dir
      );
      for (const entryKey of photoEntries) {
        const baseName = path.basename(entryKey);
        if (!SAFE_PHOTO_RE.test(baseName)) continue;
        const buf = await zip.files[entryKey].async("nodebuffer");
        fs.writeFileSync(path.join(photosDir, baseName), buf);
        restoredPhotos += 1;
      }
    }

    log.info("Full ZIP backup restored", {
      sourcePath,
      restoredPhotos,
      safetyBackupPath: dbOutcome.safetyBackupPath,
    });

    return {
      ...dbOutcome,
      restoredPhotos,
      isFullZip: true,
    };
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Non-fatal
    }
  }
}

module.exports = {
  createFullZipBackup,
  restoreFullZipBackup,
};
