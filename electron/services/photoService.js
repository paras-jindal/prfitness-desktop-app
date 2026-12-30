const fs = require("fs");
const path = require("path");
const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const { AppError } = require("./helpers");
const { log } = require("../logger");

const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp)$/i;

const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const EXT_TO_MIME = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

let photosDirPath = null;

function initPhotosDir(app) {
  const isDev = !app.isPackaged || process.env.NODE_ENV === "development";
  const folderName = isDev ? "photos-dev" : "photos";
  photosDirPath = path.join(app.getPath("userData"), "data", folderName);
  fs.mkdirSync(photosDirPath, { recursive: true });
  log.info("Member photos directory ready", { photosDir: photosDirPath });
  return photosDirPath;
}

function getPhotosDir() {
  if (!photosDirPath) {
    throw new AppError("Photos storage directory is not initialized.", 500);
  }
  fs.mkdirSync(photosDirPath, { recursive: true });
  return photosDirPath;
}

function sanitizeFilename(filename) {
  const base = path.basename(String(filename || "").trim());
  if (!base || !SAFE_FILENAME_RE.test(base)) {
    return "";
  }
  return base;
}

function safeRemoveFile(filename) {
  const safe = sanitizeFilename(filename);
  if (!safe || !photosDirPath) return;
  const target = path.join(photosDirPath, safe);
  try {
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  } catch (err) {
    log.warn("Could not delete old member photo:", err.message);
  }
}

function buildPhotoFilename(memberId, ext) {
  const safeId = String(memberId).replace(/[^a-zA-Z0-9_-]/g, "");
  return `member_${safeId}_${Date.now()}.${ext}`;
}

function getMemberPhotoDataUrl(filename) {
  const safe = sanitizeFilename(filename);
  if (!safe) return null;
  const dir = getPhotosDir();
  const filePath = path.join(dir, safe);
  if (!fs.existsSync(filePath)) return null;

  const ext = path.extname(safe).toLowerCase();
  const mime = EXT_TO_MIME[ext] || "image/jpeg";
  const buffer = fs.readFileSync(filePath);
  return {
    filename: safe,
    dataUrl: `data:${mime};base64,${buffer.toString("base64")}`,
    sizeBytes: buffer.length,
  };
}

function saveMemberPhotoFromDataUrl(gymId = DEFAULT_GYM_ID, memberId, dataUrl) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const member = db.prepare("SELECT id, photo_filename FROM members WHERE id = ? AND gym_id = ?").get(memberId, id);
  if (!member) throw new AppError("Member not found", 404);

  const match = String(dataUrl || "").match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new AppError("Unsupported image format. Use JPG, PNG, or WebP.", 400);
  }

  const mime = match[1].toLowerCase();
  const ext = MIME_TO_EXT[mime];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0) {
    throw new AppError("Image data is empty.", 400);
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    throw new AppError("Photo is too large. Maximum allowed size is 5 MB.", 400);
  }

  const dir = getPhotosDir();
  const nextFilename = buildPhotoFilename(memberId, ext);
  const destPath = path.join(dir, nextFilename);
  fs.writeFileSync(destPath, buffer);

  const previousFilename = member.photo_filename;
  db.prepare("UPDATE members SET photo_filename = ? WHERE id = ? AND gym_id = ?").run(
    nextFilename,
    memberId,
    id
  );

  if (previousFilename && previousFilename !== nextFilename) {
    safeRemoveFile(previousFilename);
  }

  log.info("Saved member photo", { memberId, filename: nextFilename, sizeBytes: buffer.length });
  return {
    member_id: memberId,
    photo_filename: nextFilename,
    dataUrl: `data:${mime};base64,${buffer.toString("base64")}`,
    sizeBytes: buffer.length,
  };
}

function saveMemberPhotoFromFile(gymId = DEFAULT_GYM_ID, memberId, sourcePath) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const member = db.prepare("SELECT id, photo_filename FROM members WHERE id = ? AND gym_id = ?").get(memberId, id);
  if (!member) throw new AppError("Member not found", 404);

  if (!sourcePath || !fs.existsSync(sourcePath)) {
    throw new AppError("Selected photo file does not exist.", 400);
  }

  const ext = path.extname(sourcePath).toLowerCase();
  const mime = EXT_TO_MIME[ext];
  if (!mime) {
    throw new AppError("Unsupported image file. Choose a JPG, PNG, or WebP image.", 400);
  }

  const stat = fs.statSync(sourcePath);
  if (stat.size === 0) throw new AppError("Selected image file is empty.", 400);
  if (stat.size > MAX_PHOTO_BYTES) {
    throw new AppError("Photo is too large. Maximum allowed size is 5 MB.", 400);
  }

  const dir = getPhotosDir();
  const nextExt = ext === ".jpeg" ? "jpg" : ext.slice(1);
  const nextFilename = buildPhotoFilename(memberId, nextExt);
  const destPath = path.join(dir, nextFilename);
  fs.copyFileSync(sourcePath, destPath);

  const previousFilename = member.photo_filename;
  db.prepare("UPDATE members SET photo_filename = ? WHERE id = ? AND gym_id = ?").run(
    nextFilename,
    memberId,
    id
  );

  if (previousFilename && previousFilename !== nextFilename) {
    safeRemoveFile(previousFilename);
  }

  const buffer = fs.readFileSync(destPath);
  log.info("Imported member photo from file", { memberId, filename: nextFilename, sizeBytes: buffer.length });
  return {
    member_id: memberId,
    photo_filename: nextFilename,
    dataUrl: `data:${mime};base64,${buffer.toString("base64")}`,
    sizeBytes: buffer.length,
  };
}

function deleteMemberPhoto(gymId = DEFAULT_GYM_ID, memberId) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const member = db.prepare("SELECT id, photo_filename FROM members WHERE id = ? AND gym_id = ?").get(memberId, id);
  if (!member) throw new AppError("Member not found", 404);

  const prev = member.photo_filename;
  db.prepare("UPDATE members SET photo_filename = '' WHERE id = ? AND gym_id = ?").run(memberId, id);
  if (prev) safeRemoveFile(prev);
  log.info("Removed member photo", { memberId, previousFilename: prev });
  return { member_id: memberId, photo_filename: "", deleted: true };
}

function getPhotosStats() {
  if (!photosDirPath || !fs.existsSync(photosDirPath)) {
    return { photosDir: photosDirPath || "", count: 0, totalSizeBytes: 0 };
  }
  const files = fs.readdirSync(photosDirPath).filter((f) => SAFE_FILENAME_RE.test(f));
  let totalSizeBytes = 0;
  for (const f of files) {
    try {
      totalSizeBytes += fs.statSync(path.join(photosDirPath, f)).size;
    } catch {
      // Ignore transient file errors
    }
  }
  return { photosDir: photosDirPath, count: files.length, totalSizeBytes };
}

module.exports = {
  initPhotosDir,
  getPhotosDir,
  getMemberPhotoDataUrl,
  saveMemberPhotoFromDataUrl,
  saveMemberPhotoFromFile,
  deleteMemberPhoto,
  getPhotosStats,
};
