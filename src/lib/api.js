/**
 * Centralized IPC API client for PR Fitness Gym Desktop App.
 * Routes all operations through Electron's secure preload bridge (window.prFitness)
 * to the isolated local SQLite database in the main process.
 */
import { DEFAULT_GYM_ID } from "@/lib/gym";

async function invoke(channel, payload) {
  if (typeof window === "undefined" || !window.prFitness?.api) {
    throw new Error(
      "Desktop database bridge is unavailable. Please run inside the PR Fitness Gym desktop app."
    );
  }
  const result = await window.prFitness.api.invoke(channel, payload);
  if (!result || !result.ok) {
    throw new Error(result?.error || `Operation failed (${channel})`);
  }
  return result.data;
}

export const desktopApi = {
  isAvailable: () => typeof window !== "undefined" && Boolean(window.prFitness?.isDesktop),
  getDbInfo: async () => {
    const res = await window.prFitness?.db?.getInfo();
    return res?.ok ? res.data : null;
  },
  createAutoBackup: async () => {
    const res = await window.prFitness?.db?.createAutoBackup();
    if (!res?.ok) throw new Error(res?.error || "Backup failed");
    return res.data;
  },
  exportBackup: async () => {
    const res = await window.prFitness?.db?.exportBackup();
    if (!res?.ok) throw new Error(res?.error || "Export backup failed");
    return res;
  },
  restoreBackup: async () => {
    const res = await window.prFitness?.db?.restoreBackup();
    if (!res?.ok) throw new Error(res?.error || "Restore backup failed");
    return res;
  },
  openBackupsFolder: () => window.prFitness?.db?.openBackupsFolder(),
  openDataFolder: () => window.prFitness?.db?.openDataFolder(),
  openPhotosFolder: () => window.prFitness?.db?.openPhotosFolder(),
  openLogsFolder: () => window.prFitness?.app?.openLogsFolder(),
  toggleDevTools: () => window.prFitness?.app?.toggleDevTools(),
  getDiagnostics: async () => {
    const res = await window.prFitness?.diagnostics?.get();
    if (!res?.ok) throw new Error(res?.error || "Failed to load diagnostics");
    return res.data;
  },
  exportDiagnosticsBundle: async () => {
    const res = await window.prFitness?.diagnostics?.exportBundle();
    if (!res?.ok) throw new Error(res?.error || "Failed to export diagnostics bundle");
    return res;
  },
  getAppInfo: () => window.prFitness?.app?.getInfo(),
  checkForUpdates: () => window.prFitness?.updater?.check(),
  quitAndInstall: () => window.prFitness?.updater?.quitAndInstall(),
  installOnNextQuit: () => window.prFitness?.updater?.installOnNextQuit(),
};

// Keep gymApi signature ergonomic (gymId param optional and defaults to PR Fitness Gym)
export const gymApi = {
  // Gym Profile
  getGym: () => invoke("gym:get"),
  updateGym: (data) => invoke("gym:update", data),

  // Dashboard
  getDashboard: () => invoke("dashboard:get"),

  // Members
  listMembers: (_gymId = DEFAULT_GYM_ID, status) =>
    invoke("members:list", { status: status || undefined }),
  createMember: (_gymId = DEFAULT_GYM_ID, data) =>
    invoke("members:create", data),
  lookupMemberByPhone: (_gymId = DEFAULT_GYM_ID, phone) =>
    invoke("members:lookupByPhone", { phone }),
  getReferralAnalytics: (_gymId = DEFAULT_GYM_ID, period) =>
    invoke("members:referralAnalytics", { period }),
  getMember: (_gymId = DEFAULT_GYM_ID, memberId) =>
    invoke("members:get", { memberId }),
  updateMember: (_gymId = DEFAULT_GYM_ID, memberId, data) =>
    invoke("members:update", { memberId, data }),
  deleteMember: (_gymId = DEFAULT_GYM_ID, memberId) =>
    invoke("members:delete", { memberId }),
  bulkUploadMembers: (_gymId = DEFAULT_GYM_ID, items) =>
    invoke("members:bulkUpload", { items }),
  getMemberPhoto: (filename) =>
    invoke("members:getPhoto", { filename }),
  saveMemberPhoto: (_gymId = DEFAULT_GYM_ID, memberId, dataUrl) =>
    invoke("members:savePhoto", { memberId, dataUrl }),
  pickAndSaveMemberPhoto: async (memberId) => {
    const res = await window.prFitness?.members?.pickAndSavePhoto(memberId);
    if (!res?.ok) throw new Error(res?.error || "Failed to save photo");
    return res;
  },
  deleteMemberPhoto: (_gymId = DEFAULT_GYM_ID, memberId) =>
    invoke("members:deletePhoto", { memberId }),

  // Subscriptions
  listSubscriptions: (_gymId = DEFAULT_GYM_ID, status) =>
    invoke("subscriptions:list", { status: status || undefined }),
  createSubscription: (_gymId = DEFAULT_GYM_ID, data) =>
    invoke("subscriptions:create", data),
  updateSubscription: (_gymId = DEFAULT_GYM_ID, subId, data) =>
    invoke("subscriptions:update", { subId, data }),
  getMemberSubscriptions: (_gymId = DEFAULT_GYM_ID, memberId) =>
    invoke("subscriptions:byMember", { memberId }),
  listPaymentInstallments: (_gymId = DEFAULT_GYM_ID, subId) =>
    invoke("payments:list", { subId }),
  addPaymentInstallment: (_gymId = DEFAULT_GYM_ID, subId, data) =>
    invoke("payments:add", { subId, data }),

  // Attendance
  checkIn: (_gymId = DEFAULT_GYM_ID, data) =>
    invoke("attendance:checkIn", data),
  checkOut: (_gymId = DEFAULT_GYM_ID, date, memberId) =>
    invoke("attendance:checkOut", { date, memberId }),
  getAttendance: (_gymId = DEFAULT_GYM_ID, date) =>
    invoke("attendance:getByDate", { date }),
  getMemberAttendance: (_gymId = DEFAULT_GYM_ID, memberId) =>
    invoke("attendance:byMember", { memberId }),

  // Trainers
  listTrainers: () => invoke("trainers:list"),
  createTrainer: (_gymId = DEFAULT_GYM_ID, data) =>
    invoke("trainers:create", data),
  updateTrainer: (_gymId = DEFAULT_GYM_ID, trainerId, data) =>
    invoke("trainers:update", { trainerId, data }),
  deleteTrainer: (_gymId = DEFAULT_GYM_ID, trainerId) =>
    invoke("trainers:delete", { trainerId }),
  listWorkoutPlans: (_gymId = DEFAULT_GYM_ID, trainerId) =>
    invoke("workouts:list", { trainerId }),
  createWorkoutPlan: (_gymId = DEFAULT_GYM_ID, trainerId, data) =>
    invoke("workouts:create", { trainerId, data }),
  updateWorkoutPlan: (_gymId = DEFAULT_GYM_ID, trainerId, planId, data) =>
    invoke("workouts:update", { trainerId, planId, data }),
  deleteWorkoutPlan: (_gymId = DEFAULT_GYM_ID, trainerId, planId) =>
    invoke("workouts:delete", { trainerId, planId }),
  listDietPlans: (_gymId = DEFAULT_GYM_ID, trainerId) =>
    invoke("diets:list", { trainerId }),
  createDietPlan: (_gymId = DEFAULT_GYM_ID, trainerId, data) =>
    invoke("diets:create", { trainerId, data }),
  updateDietPlan: (_gymId = DEFAULT_GYM_ID, trainerId, planId, data) =>
    invoke("diets:update", { trainerId, planId, data }),
  deleteDietPlan: (_gymId = DEFAULT_GYM_ID, trainerId, planId) =>
    invoke("diets:delete", { trainerId, planId }),

  // Classes
  listClasses: () => invoke("classes:list"),
  createClass: (_gymId = DEFAULT_GYM_ID, data) =>
    invoke("classes:create", data),
  updateClass: (_gymId = DEFAULT_GYM_ID, classId, data) =>
    invoke("classes:update", { classId, data }),
  deleteClass: (_gymId = DEFAULT_GYM_ID, classId) =>
    invoke("classes:delete", { classId }),
  enrollMember: (_gymId = DEFAULT_GYM_ID, classId, data) =>
    invoke("classes:enroll", { classId, data }),

  // Expenses
  listExpenses: (_gymId = DEFAULT_GYM_ID, category) =>
    invoke("expenses:list", { category: category || undefined }),
  createExpense: (_gymId = DEFAULT_GYM_ID, data) =>
    invoke("expenses:create", data),
  updateExpense: (_gymId = DEFAULT_GYM_ID, expenseId, data) =>
    invoke("expenses:update", { expenseId, data }),
  deleteExpense: (_gymId = DEFAULT_GYM_ID, expenseId) =>
    invoke("expenses:delete", { expenseId }),

  // Settings
  getSettings: () => invoke("settings:get"),
  updateSettings: (_gymId = DEFAULT_GYM_ID, data) =>
    invoke("settings:update", data),
};
