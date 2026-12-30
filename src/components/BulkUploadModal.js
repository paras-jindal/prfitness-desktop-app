"use client";

import { useState, useMemo } from "react";
import { gymApi } from "@/lib/api";
import {
  normalizePhone,
  findMemberByPhoneLocal,
  parseOnboardingFile,
  triggerExcelTemplateDownload,
  triggerCsvTemplateDownload,
  triggerFaultyRowsExcelDownload,
  triggerFaultyRowsCsvDownload,
  DEFAULT_PLAN_OPTIONS,
  PAYMENT_MODE_OPTIONS,
  PAYMENT_STATUS_OPTIONS,
} from "@/lib/phone";
import QuickRegisterMemberModal from "@/components/QuickRegisterMemberModal";

export default function BulkUploadModal({
  gymId,
  members = [],
  plans = [],
  onClose,
  onImported,
}) {
  const [bulkItems, setBulkItems] = useState([]);
  const [bulkUploading, setBulkUploading] = useState(false);
  const [registerTarget, setRegisterTarget] = useState(null); // { index, phone }
  const [importReport, setImportReport] = useState(null);

  const rowStatuses = useMemo(() => {
    const seenPhones = new Set();
    return bulkItems.map((row) => {
      const norm = normalizePhone(row.phone);
      const existing = norm ? findMemberByPhoneLocal(members, norm) : null;
      if (existing) {
        return { type: "linked", label: `Linked (${existing.name})`, member: existing };
      }
      if (row.name?.trim() || (norm && seenPhones.has(norm))) {
        if (norm) seenPhones.add(norm);
        return { type: "new", label: "New Member" };
      }
      return { type: "missing_details", label: "Needs Details" };
    });
  }, [bulkItems, members]);

  const missingCount = rowStatuses.filter((s) => s.type === "missing_details").length;

  const findNextMissing = (items, currentIndex = -1) => {
    const seen = new Set();
    for (let i = 0; i < items.length; i += 1) {
      const r = items[i];
      const norm = normalizePhone(r.phone);
      const existing = norm ? findMemberByPhoneLocal(members, norm) : null;
      if (!existing && !r.name?.trim() && !(norm && seen.has(norm))) {
        if (i !== currentIndex) {
          return { index: i, phone: r.phone || "" };
        }
      }
      if (norm && r.name?.trim()) seen.add(norm);
    }
    return null;
  };

  const planOptions = useMemo(() => {
    const names = Array.isArray(plans)
      ? plans.map((p) => (p?.name || "").trim()).filter(Boolean)
      : [];
    return names.length > 0 ? Array.from(new Set(names)) : DEFAULT_PLAN_OPTIONS;
  }, [plans]);

  const planPriceMap = useMemo(() => {
    const map = {};
    if (Array.isArray(plans)) {
      plans.forEach((p) => {
        if (p?.name) map[p.name.trim().toLowerCase()] = Number(p.amount ?? p.price) || 0;
      });
    }
    return map;
  }, [plans]);

  const handleFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseOnboardingFile(file);
      if (parsed.length === 0) {
        alert("File appears to be empty or has no valid rows.");
        return;
      }
      setBulkItems(parsed);
      const firstMissing = findNextMissing(parsed);
      if (firstMissing) {
        setRegisterTarget(firstMissing);
      }
    } catch (err) {
      alert("Failed to read file: " + (err?.message || "Invalid format"));
    } finally {
      if (e.target) e.target.value = "";
    }
  };

  const sampleRowCount = useMemo(
    () =>
      bulkItems.filter((r) =>
        String(r.notes || "").toUpperCase().includes("[SAMPLE")
      ).length,
    [bulkItems]
  );

  const handleRemoveSampleRows = () => {
    const filtered = bulkItems.filter(
      (r) => !String(r.notes || "").toUpperCase().includes("[SAMPLE")
    );
    setBulkItems(filtered);
    const firstMissing = findNextMissing(filtered);
    setRegisterTarget(firstMissing);
  };

  const updateRowField = (index, field, value) => {
    setBulkItems((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, [field]: value };
        if (field === "plan_name") {
          const matchedPrice = planPriceMap[String(value || "").trim().toLowerCase()];
          if (matchedPrice > 0) {
            const wasMatchingAmount = !row.paid_amount || Number(row.paid_amount) === Number(row.amount);
            next.amount = matchedPrice;
            if (wasMatchingAmount && (next.payment_status || "").toLowerCase() !== "pending") {
              next.paid_amount = matchedPrice;
            }
          }
        }
        return next;
      })
    );
  };

  const handleRegisterSuccess = (details) => {
    if (!registerTarget) return;
    const targetNorm = normalizePhone(details.phone);
    const updated = bulkItems.map((row, idx) => {
      const rowNorm = normalizePhone(row.phone);
      const isMatch = idx === registerTarget.index || (targetNorm && rowNorm === targetNorm);
      if (!isMatch) return row;
      return {
        ...row,
        name: details.name,
        phone: details.phone,
        email: row.email || details.email || "",
        lead_source: row.lead_source || details.lead_source || "",
        is_referred:
          Boolean(row.is_referred || details.is_referred || details.referred_by_member_id || details.referred_by_name || details.referred_by_phone),
        referred_by_member_id: row.referred_by_member_id || details.referred_by_member_id || "",
        referred_by_name: row.referred_by_name || details.referred_by_name || "",
        referred_by_phone: row.referred_by_phone || details.referred_by_phone || "",
      };
    });
    setBulkItems(updated);
    const nextMissing = findNextMissing(updated);
    setRegisterTarget(nextMissing);
  };

  const handleConfirmBulkUpload = async () => {
    if (bulkItems.length === 0 || missingCount > 0) return;
    setBulkUploading(true);
    try {
      const res = await gymApi.bulkUploadMembers(gymId, bulkItems);
      const createdCount = res.created_count ?? res.created_members?.length ?? 0;
      const linkedCount = res.linked_count ?? 0;
      const subscriptionsCount = res.created_subscriptions?.length || 0;
      const rawErrors = Array.isArray(res.errors) ? res.errors : [];
      const failedCount = Math.max(res.failed_count || 0, rawErrors.length);

      if (failedCount > 0) {
        const enrichedErrors = rawErrors.map((err) => {
          const fallbackItem =
            typeof err.index === "number" ? bulkItems[err.index] || {} : {};
          const item = err.item && typeof err.item === "object" ? err.item : fallbackItem;
          return {
            row: err.row ?? (typeof err.index === "number" ? err.index + 2 : "—"),
            index: err.index,
            phone: err.phone || item.phone || "",
            name: err.name || item.name || "Unknown",
            plan_name: err.plan_name || item.plan_name || "",
            error: err.error || "Could not process row",
            item,
          };
        });
        if (createdCount + linkedCount > 0) {
          onImported();
        }
        setImportReport({
          createdCount,
          linkedCount,
          subscriptionsCount,
          failedCount,
          errors: enrichedErrors,
        });
        return;
      }

      const msg = [
        `Onboarded ${createdCount} new member(s)`,
        `Linked ${linkedCount} existing member(s) by phone`,
        `Recorded ${subscriptionsCount} plan/payment record(s)`,
      ];
      alert(msg.join(" · "));
      onImported();
      onClose();
    } catch (e) {
      alert("Bulk upload failed: " + e.message);
    } finally {
      setBulkUploading(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
        <div className="glass max-w-5xl w-full rounded-3xl border border-emerald-500/30 p-6 shadow-2xl bg-gradient-to-br from-surface-light to-surface flex flex-col max-h-[90vh]">
          <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-5 flex-shrink-0">
            <div className="flex items-center gap-3">
              <span className="text-3xl">📤</span>
              <div>
                <h3 className="font-bold text-foreground text-xl">
                  Bulk Upload Members & Payments
                </h3>
                <p className="text-xs text-muted">
                  Uses phone number as unique ID — links payments to existing clients or registers new ones
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-muted hover:text-foreground text-xl"
            >
              ✕
            </button>
          </div>

          <div className="space-y-4 overflow-y-auto flex-grow pr-2">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="text-xl">💡</span>
                <p className="text-xs text-muted/90 leading-relaxed">
                  Download the Excel template with built-in dropdown lists (`Plan_Name`, `Payment_Mode`, `Payment_Status`, `Online_Mode`, `Lead_Source`) so invalid entries are prevented. Existing members are linked automatically by `Phone`.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => triggerExcelTemplateDownload(plans)}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-semibold whitespace-nowrap"
                >
                  📥 Excel Template (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => triggerCsvTemplateDownload()}
                  className="px-2.5 py-2 rounded-xl glass hover:bg-white/10 border border-white/10 text-muted hover:text-foreground text-xs font-medium whitespace-nowrap"
                  title="Download plain CSV version"
                >
                  CSV
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-2 uppercase tracking-wider">
                Select Excel (.xlsx) or CSV File
              </label>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileSelect}
                className="w-full px-4 py-3 rounded-xl bg-surface-light border border-white/10 text-foreground text-sm file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-500/20 file:text-emerald-300 hover:file:bg-emerald-500/30 transition-all"
              />
            </div>

            {bulkItems.length > 0 && (
              <div className="space-y-2">
                {sampleRowCount > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="text-amber-200 font-medium">
                      ⚠️ Found {sampleRowCount} sample row(s) marked <strong>[SAMPLE - DELETE BEFORE UPLOAD]</strong>. Remove them before importing real clients.
                    </span>
                    <button
                      type="button"
                      onClick={handleRemoveSampleRows}
                      className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold whitespace-nowrap"
                    >
                      🗑️ Remove Sample Rows
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between text-xs font-semibold text-muted uppercase tracking-wider">
                  <span>Preview ({bulkItems.length} rows):</span>
                  {missingCount > 0 ? (
                    <span className="text-warning font-bold">
                      ⚠️ {missingCount} unregistered phone(s) need details
                    </span>
                  ) : (
                    <span className="text-emerald-400 font-bold">
                      ✓ All rows ready to import
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto max-h-64 border border-white/10 rounded-2xl bg-black/20">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-white/5 text-muted border-b border-white/10 sticky top-0">
                      <tr>
                        <th className="px-3 py-2">Phone</th>
                        <th className="px-3 py-2">Member</th>
                        <th className="px-3 py-2">Match Status</th>
                        <th className="px-3 py-2">Plan</th>
                        <th className="px-3 py-2">Mode</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Paid / Fee</th>
                        <th className="px-3 py-2">Paid Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {bulkItems.slice(0, 30).map((row, idx) => {
                        const st = rowStatuses[idx];
                        const allPlans =
                          row.plan_name && !planOptions.includes(row.plan_name)
                            ? [row.plan_name, ...planOptions]
                            : planOptions;
                        const matchedMode =
                          PAYMENT_MODE_OPTIONS.find(
                            (m) => m.toLowerCase() === String(row.payment_mode || "Cash").trim().toLowerCase()
                          ) ||
                          row.payment_mode ||
                          "Cash";
                        const allModes = PAYMENT_MODE_OPTIONS.includes(matchedMode)
                          ? PAYMENT_MODE_OPTIONS
                          : [matchedMode, ...PAYMENT_MODE_OPTIONS];
                        const matchedStatus =
                          PAYMENT_STATUS_OPTIONS.find(
                            (s) => s.toLowerCase() === String(row.payment_status || "paid").trim().toLowerCase()
                          ) ||
                          String(row.payment_status || "paid").trim().toLowerCase() ||
                          "paid";
                        return (
                          <tr key={idx} className="hover:bg-white/5">
                            <td className="px-3 py-2 font-mono text-foreground">
                              {row.phone || "—"}
                            </td>
                            <td className="px-3 py-2 font-bold text-foreground">
                              {row.name || st.member?.name || "—"}
                            </td>
                            <td className="px-3 py-2">
                              {st.type === "linked" && (
                                <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary-light text-[10px] font-bold">
                                  🔗 {st.label}
                                </span>
                              )}
                              {st.type === "new" && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                                  ✨ {st.label}
                                </span>
                              )}
                              {st.type === "missing_details" && (
                                <button
                                  type="button"
                                  onClick={() => setRegisterTarget({ index: idx, phone: row.phone })}
                                  className="px-2.5 py-0.5 rounded-full bg-warning/20 hover:bg-warning/30 text-warning border border-warning/40 text-[10px] font-bold"
                                >
                                  ➕ Register Member
                                </button>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <select
                                aria-label={`Plan for row ${idx + 1}`}
                                value={row.plan_name || ""}
                                onChange={(e) => updateRowField(idx, "plan_name", e.target.value)}
                                className="px-2 py-1 rounded-lg bg-surface border border-white/10 text-primary-light text-xs focus:outline-none focus:border-primary/50"
                              >
                                <option value="">Select plan</option>
                                {allPlans.map((p) => (
                                  <option key={p} value={p}>
                                    {p}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                aria-label={`Payment Mode for row ${idx + 1}`}
                                value={matchedMode}
                                onChange={(e) => updateRowField(idx, "payment_mode", e.target.value)}
                                className="px-2 py-1 rounded-lg bg-surface border border-white/10 text-foreground text-xs focus:outline-none focus:border-primary/50"
                              >
                                {allModes.map((m) => (
                                  <option key={m} value={m}>
                                    {m}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2">
                              <select
                                aria-label={`Payment Status for row ${idx + 1}`}
                                value={matchedStatus}
                                onChange={(e) => updateRowField(idx, "payment_status", e.target.value)}
                                className="px-2 py-1 rounded-lg bg-surface border border-white/10 text-foreground text-xs focus:outline-none focus:border-primary/50"
                              >
                                {PAYMENT_STATUS_OPTIONS.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 font-bold text-emerald-400">
                              ₹{row.paid_amount ?? row.amount} / ₹{row.amount}
                            </td>
                            <td className="px-3 py-2 text-muted">
                              {row.paid_date || row.start_date || "Today"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10 mt-5 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl glass text-sm font-medium text-muted hover:text-foreground transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={bulkItems.length === 0 || missingCount > 0 || bulkUploading}
              onClick={handleConfirmBulkUpload}
              className={`px-6 py-2.5 rounded-xl font-bold text-sm transition-all flex items-center gap-2 ${
                bulkItems.length > 0 && missingCount === 0 && !bulkUploading
                  ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-black shadow-lg shadow-emerald-500/20 hover:scale-105"
                  : "bg-white/10 text-muted cursor-not-allowed"
              }`}
            >
              <span>
                {bulkUploading ? "⏳ Importing..." : "✅ Confirm & Import Records"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {registerTarget && (
        <QuickRegisterMemberModal
          gymId={gymId}
          initialPhone={registerTarget.phone}
          members={members}
          mode="local"
          onClose={() => setRegisterTarget(null)}
          onSuccess={handleRegisterSuccess}
        />
      )}

      {importReport && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in"
          role="dialog"
          aria-label="Faulty Rows Report"
        >
          <div className="glass max-w-4xl w-full rounded-3xl border border-danger/40 p-6 shadow-2xl bg-gradient-to-br from-surface-light to-surface flex flex-col max-h-[88vh]">
            <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4 mb-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl">⚠️</span>
                <div>
                  <h3 className="font-bold text-foreground text-xl">
                    {importReport.failedCount} Faulty Row(s) Found During Processing
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    Imported {importReport.createdCount} new member(s), linked{" "}
                    {importReport.linkedCount} existing member(s), recorded{" "}
                    {importReport.subscriptionsCount} subscription(s). Download the faulty rows below to fix and re-upload.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-muted hover:text-foreground text-xl"
              >
                ✕
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-danger/10 border border-danger/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <p className="text-xs text-foreground/90 leading-relaxed">
                The downloaded Excel sheet contains only the failed rows plus the exact{" "}
                <strong className="text-danger font-bold">Error_Reason</strong> column and dropdown validations. Fix the values and upload that file again.
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => triggerFaultyRowsExcelDownload(importReport.errors, plans)}
                  className="px-4 py-2 rounded-xl bg-danger hover:bg-danger/90 text-white text-xs font-bold whitespace-nowrap shadow-lg shadow-danger/20"
                >
                  📥 Download Faulty Rows (.xlsx)
                </button>
                <button
                  type="button"
                  aria-label="Download Faulty Rows CSV"
                  onClick={() => triggerFaultyRowsCsvDownload(importReport.errors)}
                  className="px-2.5 py-2 rounded-xl glass hover:bg-white/10 border border-white/10 text-muted hover:text-foreground text-xs font-medium whitespace-nowrap"
                >
                  CSV
                </button>
              </div>
            </div>

            <div className="overflow-auto flex-grow border border-white/10 rounded-2xl bg-black/25">
              <table className="w-full text-xs text-left">
                <thead className="bg-white/5 text-muted border-b border-white/10 sticky top-0">
                  <tr>
                    <th className="px-3 py-2.5">Row #</th>
                    <th className="px-3 py-2.5">Phone</th>
                    <th className="px-3 py-2.5">Name</th>
                    <th className="px-3 py-2.5">Plan</th>
                    <th className="px-3 py-2.5">Issue / Error Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {importReport.errors.map((err, i) => (
                    <tr key={i} className="hover:bg-white/5">
                      <td className="px-3 py-2 font-mono text-muted">
                        #{err.row}
                      </td>
                      <td className="px-3 py-2 font-mono text-foreground">
                        {err.phone || "—"}
                      </td>
                      <td className="px-3 py-2 font-semibold text-foreground">
                        {err.name || "—"}
                      </td>
                      <td className="px-3 py-2 text-primary-light">
                        {err.plan_name || "—"}
                      </td>
                      <td className="px-3 py-2 text-danger font-medium">
                        {err.error}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-white/10 mt-4">
              <button
                type="button"
                onClick={() => {
                  setImportReport(null);
                  setBulkItems([]);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold"
              >
                📤 Re-upload Fixed File
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl glass text-xs font-medium text-muted hover:text-foreground"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
