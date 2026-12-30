"use client";

import { useState, useEffect, useCallback } from "react";
import { gymApi, desktopApi } from "@/lib/api";
import { DEFAULT_GYM_ID } from "@/lib/gym";

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState("profile"); // "profile" | "gym" | "plans" | "backup" | "help"
  const [appInfo, setAppInfo] = useState(null);
  const [showAdvancedBackup, setShowAdvancedBackup] = useState(false);
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [diagnostics, setDiagnostics] = useState(null);
  const [loadingDiag, setLoadingDiag] = useState(false);

  // Gym profile state
  const [gymProfile, setGymProfile] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Settings state
  const [settings, setSettings] = useState(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  // Backup / DB state
  const [dbInfo, setDbInfo] = useState(null);
  const [backupMessage, setBackupMessage] = useState(null);
  const [busyBackup, setBusyBackup] = useState(false);

  const loadDbInfo = useCallback(async () => {
    const info = await desktopApi.getDbInfo();
    if (info) setDbInfo(info);
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      gymApi.getGym().catch(() => null),
      gymApi.getSettings(DEFAULT_GYM_ID).catch(() => null),
      desktopApi.getDbInfo().catch(() => null),
      desktopApi.getAppInfo?.().catch(() => null),
    ])
      .then(([gym, s, info, aInfo]) => {
        if (cancelled) return;
        setGymProfile(gym);
        setSettings(s);
        setDbInfo(info);
        setAppInfo(aInfo);
      })
      .finally(() => {
        if (!cancelled) setLoadingSettings(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!gymProfile) return;
    setSavingProfile(true);
    setBackupMessage(null);
    try {
      const updated = await gymApi.updateGym({
        name: gymProfile.name,
        owner_name: gymProfile.owner_name,
        owner_email: gymProfile.owner_email,
        phone: gymProfile.phone,
        address: gymProfile.address,
        services: gymProfile.services,
      });
      setGymProfile(updated);
      setBackupMessage({ type: "success", text: "Gym profile saved successfully." });
    } catch (err) {
      setBackupMessage({ type: "error", text: "Failed to save gym profile: " + err.message });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settings) return;
    setSavingSettings(true);
    setBackupMessage(null);
    try {
      const updated = await gymApi.updateSettings(DEFAULT_GYM_ID, {
        currency: settings.currency,
        timezone: settings.timezone,
        receipt_prefix: settings.receipt_prefix,
        default_freeze_days: settings.default_freeze_days,
        subscription_plans: settings.subscription_plans,
      });
      setSettings(updated);
      setBackupMessage({ type: "success", text: "Settings saved successfully." });
    } catch (err) {
      setBackupMessage({ type: "error", text: "Failed to save settings: " + err.message });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleExportBackup = async () => {
    setBusyBackup(true);
    setBackupMessage(null);
    try {
      const res = await desktopApi.exportBackup();
      if (!res?.canceled && res?.data?.path) {
        setBackupMessage({
          type: "success",
          text: `Full backup (data + member photos) saved safely to: ${res.data.path}`,
        });
        if (res.data.info) setDbInfo(res.data.info);
      }
    } catch (err) {
      setBackupMessage({ type: "error", text: err.message });
    } finally {
      setBusyBackup(false);
    }
  };

  const handleQuickBackup = async () => {
    setBusyBackup(true);
    setBackupMessage(null);
    try {
      const data = await desktopApi.createAutoBackup();
      setBackupMessage({ type: "success", text: `Snapshot saved: ${data.path}` });
      if (data.info) setDbInfo(data.info);
    } catch (err) {
      setBackupMessage({ type: "error", text: err.message });
    } finally {
      setBusyBackup(false);
    }
  };

  const handleRestoreBackup = async () => {
    setBusyBackup(true);
    setBackupMessage(null);
    try {
      const res = await desktopApi.restoreBackup();
      if (!res?.canceled && res?.data) {
        const photoNote = res.data.isFullZip
          ? ` Restored ${res.data.restoredPhotos || 0} member photo(s).`
          : "";
        setBackupMessage({
          type: "success",
          text: `Your gym data has been restored successfully!${photoNote} Reloading now...`,
        });
        if (res.data.info) setDbInfo(res.data.info);
        setTimeout(() => window.location.reload(), 1200);
      }
    } catch (err) {
      setBackupMessage({ type: "error", text: "Restore failed: " + err.message });
    } finally {
      setBusyBackup(false);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes) return "0 KB";
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-1">Settings</h1>
          <p className="text-muted">Manage PR Fitness Gym profile, preferences, plans, and local database backups</p>
        </div>
      </div>

      {backupMessage && (
        <div
          className={`mb-6 p-4 rounded-2xl border text-sm ${
            backupMessage.type === "success"
              ? "bg-success/10 border-success/30 text-success"
              : "bg-danger/10 border-danger/30 text-danger"
          }`}
        >
          {backupMessage.type === "success" ? "✅ " : "⚠️ "}
          {backupMessage.text}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-4 border-b border-white/10 mb-8 overflow-x-auto">
        {[
          { key: "profile", label: "🏋️ Gym Profile" },
          { key: "gym", label: "⚙️ Preferences" },
          { key: "plans", label: "💳 Subscription Plans" },
          { key: "backup", label: "💾 Backup & Safety" },
          { key: "help", label: "❓ Help & Updates" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => {
              setActiveTab(tab.key);
              setBackupMessage(null);
              if (tab.key === "backup") loadDbInfo();
            }}
            className={`px-4 py-3 font-semibold text-sm whitespace-nowrap transition-colors border-b-2 ${
              activeTab === tab.key
                ? "border-primary text-primary-light"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab: Gym Profile */}
      {activeTab === "profile" && (
        <div className="glass rounded-3xl p-6 md:p-8 border border-white/10 shadow-xl max-w-2xl animate-fade-in-up">
          <div className="flex items-center gap-4 mb-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="PR Fitness Club" className="w-14 h-14 object-contain drop-shadow-md flex-shrink-0" />
            <div>
              <h2 className="text-xl font-bold">PR Fitness Gym Details</h2>
              <p className="text-xs text-muted">One More Rep — Official branch details &amp; services</p>
            </div>
          </div>
          {loadingSettings || !gymProfile ? (
            <div className="text-muted text-sm py-4">Loading gym profile...</div>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Gym Name</label>
                <input
                  required
                  value={gymProfile.name || ""}
                  onChange={(e) => setGymProfile({ ...gymProfile, name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Owner / Manager Name</label>
                  <input
                    value={gymProfile.owner_name || ""}
                    onChange={(e) => setGymProfile({ ...gymProfile, owner_name: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Contact Phone</label>
                  <input
                    value={gymProfile.phone || ""}
                    onChange={(e) => setGymProfile({ ...gymProfile, phone: e.target.value })}
                    placeholder="+91-XXXXXXXXXX"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Email</label>
                <input
                  type="email"
                  value={gymProfile.owner_email || ""}
                  onChange={(e) => setGymProfile({ ...gymProfile, owner_email: e.target.value })}
                  placeholder="contact@prfitnessgym.com"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Address</label>
                <textarea
                  rows={2}
                  value={gymProfile.address || ""}
                  onChange={(e) => setGymProfile({ ...gymProfile, address: e.target.value })}
                  placeholder="Enter PR Fitness Gym address..."
                  className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Services Offered</label>
                <textarea
                  rows={2}
                  value={gymProfile.services || ""}
                  onChange={(e) => setGymProfile({ ...gymProfile, services: e.target.value })}
                  placeholder="HIIT exercise classes, Aerobics, Crossfit, Zumba..."
                  className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                />
              </div>
              <div className="flex justify-end pt-4 border-t border-white/10">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold transition-all glow disabled:opacity-50"
                >
                  {savingProfile ? "Saving..." : "Save Profile"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Tab: General Preferences */}
      {activeTab === "gym" && (
        <div className="glass rounded-3xl p-6 md:p-8 border border-white/10 shadow-xl max-w-2xl animate-fade-in-up">
          <h2 className="text-xl font-bold mb-6">General Preferences</h2>
          {loadingSettings || !settings ? (
            <div className="text-muted text-sm py-4">Loading settings...</div>
          ) : (
            <form onSubmit={handleSaveSettings} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Currency Symbol</label>
                  <input
                    value={settings.currency}
                    onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Timezone</label>
                  <input
                    value={settings.timezone}
                    onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Receipt Prefix</label>
                  <input
                    value={settings.receipt_prefix}
                    onChange={(e) => setSettings({ ...settings, receipt_prefix: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Default Freeze Days</label>
                  <input
                    type="number"
                    min="1"
                    value={settings.default_freeze_days}
                    onChange={(e) => setSettings({ ...settings, default_freeze_days: parseInt(e.target.value, 10) || 1 })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-foreground"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-4 mt-6 border-t border-white/10">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold transition-all glow disabled:opacity-50"
                >
                  {savingSettings ? "Saving..." : "Save Settings"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Tab: Subscription Plans */}
      {activeTab === "plans" && (
        <div className="animate-fade-in-up">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold">Subscription Plans</h2>
            <button
              onClick={() => {
                const newPlans = [
                  ...(settings?.subscription_plans || []),
                  { name: "New Plan", amount: 1000, days: 30, icon: "⭐" },
                ];
                setSettings({ ...settings, subscription_plans: newPlans });
              }}
              className="px-4 py-2 rounded-xl bg-primary/20 text-primary-light border border-primary/30 hover:bg-primary/30 transition-all text-sm font-semibold"
            >
              + Add Plan
            </button>
          </div>

          {loadingSettings || !settings ? (
            <div className="text-muted text-sm py-4">Loading plans...</div>
          ) : (
            <form onSubmit={handleSaveSettings}>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 mb-8">
                {(settings.subscription_plans || []).map((plan, idx) => (
                  <div key={idx} className="glass rounded-2xl p-5 border border-white/10 relative group">
                    <button
                      type="button"
                      onClick={() => {
                        const newPlans = [...settings.subscription_plans];
                        newPlans.splice(idx, 1);
                        setSettings({ ...settings, subscription_plans: newPlans });
                      }}
                      className="absolute top-3 right-3 w-7 h-7 rounded-lg bg-danger/10 text-danger hover:bg-danger/20 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                    >
                      ✕
                    </button>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-muted mb-1">Plan Name</label>
                        <div className="flex gap-2">
                          <input
                            value={plan.icon}
                            onChange={(e) => {
                              const newPlans = [...settings.subscription_plans];
                              newPlans[idx] = { ...newPlans[idx], icon: e.target.value };
                              setSettings({ ...settings, subscription_plans: newPlans });
                            }}
                            className="w-12 px-2 py-2 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-center text-lg"
                            placeholder="Icon"
                          />
                          <input
                            required
                            value={plan.name}
                            onChange={(e) => {
                              const newPlans = [...settings.subscription_plans];
                              newPlans[idx] = { ...newPlans[idx], name: e.target.value };
                              setSettings({ ...settings, subscription_plans: newPlans });
                            }}
                            className="flex-1 px-3 py-2 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-muted mb-1">Amount (₹)</label>
                          <input
                            type="number"
                            required
                            min="0"
                            value={plan.amount}
                            onChange={(e) => {
                              const newPlans = [...settings.subscription_plans];
                              newPlans[idx] = { ...newPlans[idx], amount: parseInt(e.target.value, 10) || 0 };
                              setSettings({ ...settings, subscription_plans: newPlans });
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-muted mb-1">Duration (Days)</label>
                          <input
                            type="number"
                            required
                            min="1"
                            value={plan.days}
                            onChange={(e) => {
                              const newPlans = [...settings.subscription_plans];
                              newPlans[idx] = { ...newPlans[idx], days: parseInt(e.target.value, 10) || 1 };
                              setSettings({ ...settings, subscription_plans: newPlans });
                            }}
                            className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 focus:outline-none focus:border-primary/50 text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end pt-4 border-t border-white/10">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold transition-all glow disabled:opacity-50"
                >
                  {savingSettings ? "Saving..." : "Save Plans"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Tab: Backup & Safety (Non-Developer Friendly) */}
      {activeTab === "backup" && (
        <div className="space-y-6 max-w-4xl animate-fade-in-up">
          <div className="glass rounded-3xl p-6 md:p-8 border border-white/10 shadow-xl">
            <div className="flex items-start gap-4 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-success/20 text-success flex items-center justify-center text-2xl flex-shrink-0">
                🛡️
              </div>
              <div>
                <h2 className="text-xl font-bold mb-1">Your Data Is Safe on This Computer</h2>
                <p className="text-sm text-muted">
                  Every day when you open the app, a safety copy is saved automatically. Updates and reinstalls never erase your members, payments, or photos.
                </p>
              </div>
            </div>

            {dbInfo && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div className="p-4 rounded-2xl bg-surface/60 border border-white/5">
                  <p className="text-[11px] uppercase tracking-wider text-muted mb-1">Automatic Daily Backup</p>
                  <p className="text-sm font-bold text-success">✓ Turned ON</p>
                </div>
                <div className="p-4 rounded-2xl bg-surface/60 border border-white/5">
                  <p className="text-[11px] uppercase tracking-wider text-muted mb-1">Last Safety Copy</p>
                  <p className="text-sm font-bold text-foreground">
                    {dbInfo.lastBackupAt ? new Date(dbInfo.lastBackupAt).toLocaleString() : "Created on next restart"}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-surface/60 border border-white/5">
                  <p className="text-[11px] uppercase tracking-wider text-muted mb-1">Saved Member Photos</p>
                  <p className="text-sm font-bold text-foreground">
                    {dbInfo.count || 0} photos ({formatBytes(dbInfo.totalSizeBytes || 0)})
                  </p>
                </div>
              </div>
            )}

            {/* Simple 1-Click Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="p-5 rounded-2xl bg-primary/10 border border-primary/30 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-bold text-foreground mb-1">Export Everything / Move to Another PC</h3>
                  <p className="text-xs text-muted">
                    Saves all members, payments, attendance, expenses, settings, and member photos into <strong>one single ZIP file</strong> — copy it to a USB pen drive, Google Drive, or a new laptop.
                  </p>
                </div>
                <button
                  onClick={handleExportBackup}
                  disabled={busyBackup}
                  className="w-full py-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold transition-all disabled:opacity-50 shadow-lg shadow-primary/20"
                >
                  {busyBackup ? "Working..." : "⬇️ Export Full Backup (.zip)"}
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-surface/60 border border-white/10 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-bold text-foreground mb-1">Import Everything From Another PC</h3>
                  <p className="text-xs text-muted">
                    Moving from another computer or restoring old data? Pick your saved <strong>.zip</strong> (or <strong>.db</strong>) backup file to import everything. We save a safety copy first so nothing is lost.
                  </p>
                </div>
                <button
                  onClick={handleRestoreBackup}
                  disabled={busyBackup}
                  className="w-full py-3 rounded-xl bg-warning/20 hover:bg-warning/30 text-warning border border-warning/30 text-sm font-bold transition-all disabled:opacity-50"
                >
                  {busyBackup ? "Working..." : "⬆️ Import / Restore Backup File"}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
              <button
                onClick={handleQuickBackup}
                disabled={busyBackup}
                className="px-4 py-2 rounded-xl bg-surface-light hover:bg-surface-lighter border border-white/10 text-xs font-semibold transition-all disabled:opacity-50"
              >
                📸 Take Instant Safety Snapshot
              </button>
              <button
                type="button"
                onClick={() => setShowAdvancedBackup((prev) => !prev)}
                className="text-xs text-muted hover:text-foreground underline"
              >
                {showAdvancedBackup ? "Hide Advanced / Folders" : "Advanced / Open Folders"}
              </button>
            </div>

            {showAdvancedBackup && (
              <div className="mt-4 p-4 rounded-2xl bg-surface/50 border border-white/5 space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => desktopApi.openDataFolder()}
                    className="px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/10 text-xs text-muted hover:text-foreground transition-colors"
                  >
                    Open Data Folder
                  </button>
                  <button
                    onClick={() => desktopApi.openPhotosFolder()}
                    className="px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/10 text-xs text-muted hover:text-foreground transition-colors"
                  >
                    Open Photos Folder
                  </button>
                  <button
                    onClick={() => desktopApi.openBackupsFolder()}
                    className="px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/10 text-xs text-muted hover:text-foreground transition-colors"
                  >
                    Open Backups Folder
                  </button>
                  <button
                    onClick={() => desktopApi.openLogsFolder()}
                    className="px-3.5 py-2 rounded-xl border border-white/10 hover:bg-white/10 text-xs text-muted hover:text-foreground transition-colors"
                  >
                    Open Logs Folder
                  </button>
                </div>
                {dbInfo && (
                  <p className="text-[11px] text-muted font-mono break-all">
                    File: {dbInfo.dbPath} • Size: {formatBytes(dbInfo.sizeBytes)} • Format v{dbInfo.schemaVersion}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="glass rounded-3xl p-6 border border-white/10">
            <h3 className="text-lg font-bold mb-4">Recent Automatic Safety Copies</h3>
            {!dbInfo?.backups?.length ? (
              <p className="text-sm text-muted py-4">No snapshots yet. Click &quot;Take Instant Safety Snapshot&quot; above to create one right now.</p>
            ) : (
              <div className="divide-y divide-white/5 text-sm">
                {dbInfo.backups.slice(0, 8).map((b) => (
                  <div key={b.path} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">{b.name}</p>
                      <p className="text-[11px] text-muted">{new Date(b.createdAt).toLocaleString()}</p>
                    </div>
                    <span className="text-xs text-muted font-mono flex-shrink-0">{formatBytes(b.sizeBytes)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Help & Updates */}
      {activeTab === "help" && (
        <div className="space-y-6 max-w-4xl animate-fade-in-up">
          <div className="glass rounded-3xl p-6 md:p-8 border border-white/10 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold mb-1">App Updates</h2>
              <p className="text-sm text-muted">
                Current version: <strong className="text-foreground">v{appInfo?.version || "1.0.0"}</strong>. Updates install safely without losing any gym data.
              </p>
            </div>
            <button
              onClick={async () => {
                setCheckingUpdates(true);
                try {
                  await desktopApi.checkForUpdates();
                } finally {
                  setCheckingUpdates(false);
                }
              }}
              disabled={checkingUpdates}
              className="px-6 py-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold transition-all disabled:opacity-50 whitespace-nowrap"
            >
              {checkingUpdates ? "Checking..." : "Check for Updates"}
            </button>
          </div>

          <div className="glass rounded-3xl p-6 md:p-8 border border-white/10">
            <h2 className="text-xl font-bold mb-4">Quick Start Guide</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="p-4 rounded-2xl bg-surface/60 border border-white/5">
                <p className="font-bold text-foreground mb-1">1. Adding Members &amp; Photos</p>
                <p className="text-xs text-muted">Go to <strong>Members</strong> → <strong>Add Member</strong>. Upload a photo or snap one using your laptop webcam. Click any member&apos;s photo to enlarge it.</p>
              </div>
              <div className="p-4 rounded-2xl bg-surface/60 border border-white/5">
                <p className="font-bold text-foreground mb-1">2. Collecting Fees &amp; Part Payments</p>
                <p className="text-xs text-muted">Open <strong>Subscriptions</strong> or <strong>Member 360°</strong> to record Cash, UPI, Card, or Split payments and freeze memberships safely.</p>
              </div>
              <div className="p-4 rounded-2xl bg-surface/60 border border-white/5">
                <p className="font-bold text-foreground mb-1">3. Daily Reception Check-In</p>
                <p className="text-xs text-muted">Open <strong>Attendance</strong>, search by phone number or select a member to check their photo and mark Check-In / Check-Out.</p>
              </div>
              <div className="p-4 rounded-2xl bg-surface/60 border border-white/5">
                <p className="font-bold text-foreground mb-1">4. Weekly Pen-Drive Backup</p>
                <p className="text-xs text-muted">Once a week, open <strong>Backup &amp; Safety</strong> → <strong>Download Full Backup (.zip)</strong> and save it to a USB drive or Google Drive.</p>
              </div>
            </div>
          </div>

          <div className="glass rounded-3xl p-6 border border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-foreground">Need Technical Help?</h3>
                <p className="text-xs text-muted mt-0.5">
                  If something ever looks wrong, export a diagnostics ZIP (contains logs &amp; system health only — zero member data) and send it to your developer.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={async () => {
                    try {
                      const res = await desktopApi.exportDiagnosticsBundle();
                      if (!res?.canceled && res?.data?.destinationPath) {
                        setBackupMessage({
                          type: "success",
                          text: `Support diagnostics bundle saved to: ${res.data.destinationPath}`,
                        });
                      }
                    } catch (err) {
                      setBackupMessage({ type: "error", text: err.message });
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl bg-primary/20 hover:bg-primary/30 text-primary-light border border-primary/30 text-xs font-semibold whitespace-nowrap"
                >
                  Export Diagnostics (.zip)
                </button>
                <button
                  onClick={() => desktopApi.openLogsFolder()}
                  className="px-4 py-2.5 rounded-xl border border-white/15 hover:bg-white/10 text-xs font-semibold text-foreground whitespace-nowrap"
                >
                  Open Logs Folder
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={async () => {
                  const next = !showDiagnostics;
                  setShowDiagnostics(next);
                  if (next) {
                    setLoadingDiag(true);
                    try {
                      const data = await desktopApi.getDiagnostics();
                      setDiagnostics(data);
                    } catch (err) {
                      setBackupMessage({ type: "error", text: err.message });
                    } finally {
                      setLoadingDiag(false);
                    }
                  }
                }}
                className="text-xs text-muted hover:text-foreground underline"
              >
                {showDiagnostics ? "Hide Developer Debug Panel" : "Developer Debug Panel (Health Check & Live Logs)"}
              </button>
              {showDiagnostics && (
                <button
                  type="button"
                  onClick={() => desktopApi.toggleDevTools()}
                  className="px-3 py-1.5 rounded-lg bg-warning/15 hover:bg-warning/25 text-warning border border-warning/30 text-xs font-semibold"
                >
                  Toggle DevTools (Ctrl+Shift+I)
                </button>
              )}
            </div>

            {showDiagnostics && (
              <div className="p-4 rounded-2xl bg-surface/70 border border-white/10 space-y-4 text-xs">
                {loadingDiag ? (
                  <p className="text-muted">Running health check...</p>
                ) : diagnostics ? (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="p-3 rounded-xl bg-black/25 border border-white/5">
                        <p className="text-[10px] uppercase text-muted mb-1">Database Integrity</p>
                        <p className={`font-bold ${diagnostics.dbHealth?.integrityCheck === "ok" ? "text-success" : "text-danger"}`}>
                          {String(diagnostics.dbHealth?.integrityCheck || "unknown").toUpperCase()}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-black/25 border border-white/5">
                        <p className="text-[10px] uppercase text-muted mb-1">Runtime Versions</p>
                        <p className="font-mono text-[11px] text-foreground">
                          App v{diagnostics.system?.appVersion} • Electron {diagnostics.system?.versions?.electron}
                        </p>
                      </div>
                      <div className="p-3 rounded-xl bg-black/25 border border-white/5">
                        <p className="text-[10px] uppercase text-muted mb-1">Warnings / Errors</p>
                        <p className={`font-bold ${(diagnostics.logs?.errorLines?.length || 0) === 0 ? "text-success" : "text-warning"}`}>
                          {diagnostics.logs?.errorLines?.length || 0} found
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold text-muted mb-1">Table Row Counts</p>
                      <div className="flex flex-wrap gap-2">
                        {Object.entries(diagnostics.dbHealth?.tableCounts || {}).map(([tbl, count]) => (
                          <span key={tbl} className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 font-mono text-[11px]">
                            {tbl}: <strong>{count}</strong>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-[11px] font-semibold text-muted">Recent Logs (main.log)</p>
                        <button
                          type="button"
                          onClick={async () => {
                            setLoadingDiag(true);
                            try {
                              setDiagnostics(await desktopApi.getDiagnostics());
                            } finally {
                              setLoadingDiag(false);
                            }
                          }}
                          className="text-[11px] text-primary-light hover:underline"
                        >
                          Refresh
                        </button>
                      </div>
                      <pre className="p-3 rounded-xl bg-black/50 border border-white/10 text-[10px] font-mono text-muted max-h-56 overflow-auto whitespace-pre-wrap break-all">
                        {(diagnostics.logs?.lines || []).join("\n") || "No log lines recorded yet."}
                      </pre>
                    </div>
                  </>
                ) : (
                  <p className="text-muted">Diagnostics unavailable outside the desktop app.</p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
