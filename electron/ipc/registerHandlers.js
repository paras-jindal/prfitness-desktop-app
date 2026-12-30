const { ipcMain, dialog, shell } = require("electron");
const path = require("path");
const { log } = require("../logger");
const {
  exportFullBackup,
  restoreAnyBackup,
  getDatabaseInfo,
  backupDatabase,
} = require("../database");
const { formatTimestamp } = require("../database/backup");
const { DEFAULT_GYM_ID } = require("../services/constants");
const gymService = require("../services/gymService");
const settingsService = require("../services/settingsService");
const memberService = require("../services/memberService");
const subscriptionService = require("../services/subscriptionService");
const paymentService = require("../services/paymentService");
const attendanceService = require("../services/attendanceService");
const trainerService = require("../services/trainerService");
const classService = require("../services/classService");
const expenseService = require("../services/expenseService");
const dashboardService = require("../services/dashboardService");
const photoService = require("../services/photoService");
const {
  checkForUpdates,
  quitAndInstallUpdate,
  setInstallOnQuit,
} = require("../updater");
const { getLiveDiagnostics, exportDiagnosticsBundle } = require("../diagnostics");

const API_HANDLERS = {
  // Gym Profile (single-tenant)
  "gym:get": () => gymService.getGym(DEFAULT_GYM_ID),
  "gym:update": (payload) => gymService.updateGym(payload, DEFAULT_GYM_ID),

  // Dashboard
  "dashboard:get": () => dashboardService.getDashboard(DEFAULT_GYM_ID),

  // Settings
  "settings:get": () => settingsService.getSettings(DEFAULT_GYM_ID),
  "settings:update": (payload) => settingsService.updateSettings(DEFAULT_GYM_ID, payload),

  // Members
  "members:list": (payload) => memberService.listMembers(DEFAULT_GYM_ID, payload?.status),
  "members:create": (payload) => memberService.createMember(DEFAULT_GYM_ID, payload),
  "members:lookupByPhone": (payload) => memberService.lookupMemberByPhone(DEFAULT_GYM_ID, payload?.phone),
  "members:referralAnalytics": (payload) => memberService.getReferralAnalytics(DEFAULT_GYM_ID, payload?.period),
  "members:get": (payload) => memberService.getMember(DEFAULT_GYM_ID, payload?.memberId),
  "members:update": (payload) => memberService.updateMember(DEFAULT_GYM_ID, payload?.memberId, payload?.data),
  "members:delete": (payload) => memberService.deleteMember(DEFAULT_GYM_ID, payload?.memberId),
  "members:bulkUpload": (payload) => memberService.bulkUploadMembers(DEFAULT_GYM_ID, payload?.items || []),
  "members:getPhoto": (payload) => photoService.getMemberPhotoDataUrl(payload?.filename),
  "members:savePhoto": (payload) =>
    photoService.saveMemberPhotoFromDataUrl(DEFAULT_GYM_ID, payload?.memberId, payload?.dataUrl),
  "members:deletePhoto": (payload) =>
    photoService.deleteMemberPhoto(DEFAULT_GYM_ID, payload?.memberId),

  // Subscriptions
  "subscriptions:list": (payload) => subscriptionService.listSubscriptions(DEFAULT_GYM_ID, payload?.status),
  "subscriptions:create": (payload) => subscriptionService.createSubscription(DEFAULT_GYM_ID, payload),
  "subscriptions:update": (payload) => subscriptionService.updateSubscription(DEFAULT_GYM_ID, payload?.subId, payload?.data),
  "subscriptions:byMember": (payload) => subscriptionService.getMemberSubscriptions(DEFAULT_GYM_ID, payload?.memberId),

  // Payments
  "payments:list": (payload) => paymentService.listInstallments(DEFAULT_GYM_ID, payload?.subId),
  "payments:add": (payload) => paymentService.addInstallment(DEFAULT_GYM_ID, payload?.subId, payload?.data),

  // Attendance
  "attendance:checkIn": (payload) => attendanceService.checkIn(DEFAULT_GYM_ID, payload),
  "attendance:checkOut": (payload) => attendanceService.checkOut(DEFAULT_GYM_ID, payload?.date, payload?.memberId),
  "attendance:getByDate": (payload) => attendanceService.getAttendance(DEFAULT_GYM_ID, payload?.date),
  "attendance:byMember": (payload) => attendanceService.getMemberAttendance(DEFAULT_GYM_ID, payload?.memberId),

  // Trainers & Plans
  "trainers:list": () => trainerService.listTrainers(DEFAULT_GYM_ID),
  "trainers:create": (payload) => trainerService.createTrainer(DEFAULT_GYM_ID, payload),
  "trainers:update": (payload) => trainerService.updateTrainer(DEFAULT_GYM_ID, payload?.trainerId, payload?.data),
  "trainers:delete": (payload) => trainerService.deleteTrainer(DEFAULT_GYM_ID, payload?.trainerId),
  "workouts:list": (payload) => trainerService.listWorkoutPlans(DEFAULT_GYM_ID, payload?.trainerId),
  "workouts:create": (payload) => trainerService.createWorkoutPlan(DEFAULT_GYM_ID, payload?.trainerId, payload?.data),
  "workouts:update": (payload) => trainerService.updateWorkoutPlan(DEFAULT_GYM_ID, payload?.trainerId, payload?.planId, payload?.data),
  "workouts:delete": (payload) => trainerService.deleteWorkoutPlan(DEFAULT_GYM_ID, payload?.trainerId, payload?.planId),
  "diets:list": (payload) => trainerService.listDietPlans(DEFAULT_GYM_ID, payload?.trainerId),
  "diets:create": (payload) => trainerService.createDietPlan(DEFAULT_GYM_ID, payload?.trainerId, payload?.data),
  "diets:update": (payload) => trainerService.updateDietPlan(DEFAULT_GYM_ID, payload?.trainerId, payload?.planId, payload?.data),
  "diets:delete": (payload) => trainerService.deleteDietPlan(DEFAULT_GYM_ID, payload?.trainerId, payload?.planId),

  // Classes
  "classes:list": () => classService.listClasses(DEFAULT_GYM_ID),
  "classes:create": (payload) => classService.createClass(DEFAULT_GYM_ID, payload),
  "classes:update": (payload) => classService.updateClass(DEFAULT_GYM_ID, payload?.classId, payload?.data),
  "classes:delete": (payload) => classService.deleteClass(DEFAULT_GYM_ID, payload?.classId),
  "classes:enroll": (payload) => classService.enrollMember(DEFAULT_GYM_ID, payload?.classId, payload?.data),

  // Expenses
  "expenses:list": (payload) => expenseService.listExpenses(DEFAULT_GYM_ID, payload?.category),
  "expenses:create": (payload) => expenseService.createExpense(DEFAULT_GYM_ID, payload),
  "expenses:update": (payload) => expenseService.updateExpense(DEFAULT_GYM_ID, payload?.expenseId, payload?.data),
  "expenses:delete": (payload) => expenseService.deleteExpense(DEFAULT_GYM_ID, payload?.expenseId),
};

function registerIpcHandlers({ app, getMainWindow, logsDir }) {
  // Unified typed API handler
  ipcMain.handle("api:invoke", async (_event, channel, payload) => {
    const handler = API_HANDLERS[channel];
    if (!handler) {
      return { ok: false, statusCode: 404, error: `Unknown API action: ${channel}` };
    }
    try {
      const data = await handler(payload);
      return { ok: true, data };
    } catch (err) {
      const statusCode = err?.statusCode || 500;
      if (statusCode >= 500) {
        log.error(`IPC api:invoke [${channel}] failed:`, err?.stack || err);
      }
      return { ok: false, statusCode, error: err?.message || "Unexpected database error" };
    }
  });

  // Database management & backup/restore
  ipcMain.handle("db:getInfo", async () => {
    return {
      ok: true,
      data: {
        ...getDatabaseInfo(),
        ...photoService.getPhotosStats(),
      },
    };
  });

  ipcMain.handle("members:pickAndSavePhoto", async (_event, payload) => {
    const win = getMainWindow();
    const pick = await dialog.showOpenDialog(win || undefined, {
      title: "Select Member Photo",
      properties: ["openFile"],
      filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp"] }],
    });
    if (pick.canceled || !pick.filePaths?.[0]) {
      return { ok: true, canceled: true };
    }
    try {
      const saved = photoService.saveMemberPhotoFromFile(
        DEFAULT_GYM_ID,
        payload?.memberId,
        pick.filePaths[0]
      );
      return { ok: true, data: saved };
    } catch (err) {
      log.error("Pick & save member photo failed:", err?.stack || err);
      return { ok: false, error: err?.message || "Failed to save member photo" };
    }
  });

  ipcMain.handle("db:openPhotosFolder", async () => {
    await shell.openPath(photoService.getPhotosDir());
    return { ok: true };
  });

  ipcMain.handle("db:createAutoBackup", async () => {
    try {
      const dest = await backupDatabase("manual");
      return {
        ok: true,
        data: { path: dest, info: { ...getDatabaseInfo(), ...photoService.getPhotosStats() } },
      };
    } catch (err) {
      log.error("Manual auto-backup failed:", err?.stack || err);
      return { ok: false, error: err?.message || "Backup failed" };
    }
  });

  ipcMain.handle("db:exportBackup", async () => {
    const win = getMainWindow();
    const defaultName = `PR-Fitness-Full-Backup-${formatTimestamp()}.zip`;
    const result = await dialog.showSaveDialog(win || undefined, {
      title: "Save Full Backup (All Data + Member Photos)",
      defaultPath: path.join(app.getPath("documents"), defaultName),
      filters: [{ name: "PR Fitness Full Backup (ZIP)", extensions: ["zip"] }],
    });
    if (result.canceled || !result.filePath) {
      return { ok: true, canceled: true };
    }
    try {
      const outcome = await exportFullBackup(result.filePath, photoService.getPhotosDir());
      return {
        ok: true,
        data: {
          path: result.filePath,
          photoCount: outcome.photoCount,
          sizeBytes: outcome.sizeBytes,
          info: { ...getDatabaseInfo(), ...photoService.getPhotosStats() },
        },
      };
    } catch (err) {
      log.error("Export full backup failed:", err?.stack || err);
      return { ok: false, error: err?.message || "Failed to save backup file" };
    }
  });

  ipcMain.handle("db:restoreBackup", async () => {
    const win = getMainWindow();
    const pick = await dialog.showOpenDialog(win || undefined, {
      title: "Choose Backup File to Restore",
      properties: ["openFile"],
      filters: [
        { name: "PR Fitness Backup (ZIP or DB)", extensions: ["zip", "db", "sqlite", "sqlite3"] },
      ],
    });
    if (pick.canceled || !pick.filePaths?.[0]) {
      return { ok: true, canceled: true };
    }

    const sourcePath = pick.filePaths[0];
    const confirm = await dialog.showMessageBox(win || undefined, {
      type: "warning",
      title: "Restore Your Gym Data?",
      message: "Restore PR Fitness Gym from this backup file?",
      detail: [
        `File: ${path.basename(sourcePath)}`,
        "",
        "Don't worry — a safety copy of your current data will be saved automatically before restoring.",
      ].join("\n"),
      buttons: ["Cancel", "Yes, Restore Now"],
      defaultId: 0,
      cancelId: 0,
    });
    if (confirm.response !== 1) {
      return { ok: true, canceled: true };
    }

    try {
      const outcome = await restoreAnyBackup(sourcePath, photoService.getPhotosDir());
      return {
        ok: true,
        data: {
          ...outcome,
          info: { ...getDatabaseInfo(), ...photoService.getPhotosStats() },
        },
      };
    } catch (err) {
      log.error("Restore backup failed:", err?.stack || err);
      return { ok: false, error: err?.message || "Failed to restore backup file" };
    }
  });

  ipcMain.handle("db:openBackupsFolder", async () => {
    const dir = path.join(app.getPath("userData"), "backups");
    await shell.openPath(dir);
    return { ok: true };
  });

  ipcMain.handle("db:openDataFolder", async () => {
    const dir = path.join(app.getPath("userData"), "data");
    await shell.openPath(dir);
    return { ok: true };
  });

  // App metadata & logs
  ipcMain.handle("app:getInfo", async () => ({
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    platform: process.platform,
    logsDir,
    userDataDir: app.getPath("userData"),
  }));

  ipcMain.handle("app:openLogsFolder", async () => {
    await shell.openPath(logsDir);
    return { ok: true };
  });

  ipcMain.handle("diagnostics:get", async () => {
    try {
      return { ok: true, data: getLiveDiagnostics({ app, logsDir }) };
    } catch (err) {
      log.error("diagnostics:get failed:", err?.stack || err);
      return { ok: false, error: err?.message || "Failed to collect diagnostics" };
    }
  });

  ipcMain.handle("diagnostics:exportBundle", async () => {
    const win = getMainWindow();
    const defaultName = `PR-Fitness-Diagnostics-${formatTimestamp()}.zip`;
    const result = await dialog.showSaveDialog(win || undefined, {
      title: "Save Support Diagnostics Bundle",
      defaultPath: path.join(app.getPath("documents"), defaultName),
      filters: [{ name: "Diagnostics ZIP", extensions: ["zip"] }],
    });
    if (result.canceled || !result.filePath) {
      return { ok: true, canceled: true };
    }
    try {
      const data = await exportDiagnosticsBundle({
        app,
        logsDir,
        destinationPath: result.filePath,
      });
      return { ok: true, data };
    } catch (err) {
      log.error("Export diagnostics failed:", err?.stack || err);
      return { ok: false, error: err?.message || "Failed to export diagnostics bundle" };
    }
  });

  ipcMain.handle("app:toggleDevTools", async () => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.toggleDevTools();
      log.info("Developer Tools toggled");
      return { ok: true };
    }
    return { ok: false, error: "Window unavailable" };
  });

  ipcMain.on("log:write", (_event, level, message, meta) => {
    const safeLevel = ["info", "warn", "error", "debug"].includes(level) ? level : "info";
    if (meta !== undefined) {
      log[safeLevel](`[renderer] ${message}`, meta);
    } else {
      log[safeLevel](`[renderer] ${message}`);
    }
  });

  // Auto-updater controls
  ipcMain.handle("updater:check", async () => {
    return checkForUpdates({ app, getMainWindow, manual: true });
  });

  ipcMain.handle("updater:quitAndInstall", async () => {
    await quitAndInstallUpdate();
    return { ok: true };
  });

  ipcMain.handle("updater:installOnNextQuit", async () => {
    setInstallOnQuit(true);
    return { ok: true };
  });
}

module.exports = { registerIpcHandlers };
