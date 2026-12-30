"use client";

import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { gymApi } from "@/lib/api";
import { findMemberByPhoneLocal, triggerExcelTemplateDownload } from "@/lib/phone";
import ExportButtons from "@/components/ExportButtons";
import { exportToCsv, exportToExcel } from "@/lib/export";
import QuickRegisterMemberModal from "@/components/QuickRegisterMemberModal";
import BulkUploadModal from "@/components/BulkUploadModal";

export default function SubscriptionsPage() {
  const gymId = DEFAULT_GYM_ID;
  const [subs, setSubs] = useState([]);
  const [members, setMembers] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState(new Date().toISOString().slice(0, 7)); // e.g. "2026-07" or "2026" or "all"
  const [showForm, setShowForm] = useState(false);
  const [isRenewal, setIsRenewal] = useState(false);
  const [form, setForm] = useState(() => ({
    member_id: "",
    plan_name: "",
    amount: "",
    cash_amount: "",
    online_amount: "",
    online_mode: "UPI",
    paid_amount: "",
    due_date: "",
    payment_status: "pending",
    payment_mode: "Cash",
    start_date: "",
    expiry_date: "",
    notes: "",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [freezeModalSub, setFreezeModalSub] = useState(null);
  const [freezeDays, setFreezeDays] = useState(14);
  const [paymentModalSub, setPaymentModalSub] = useState(null);
  const [installments, setInstallments] = useState([]);
  const [installmentsLoading, setInstallmentsLoading] = useState(false);
  const [payForm, setPayForm] = useState({
    payment_mode: "Cash",
    cash_amount: "",
    online_amount: "",
    online_mode: "UPI",
    amount: "",
    due_date: "",
    notes: "",
  });
  const [customDays, setCustomDays] = useState("");
  const [gymSettings, setGymSettings] = useState(null);
  const [phoneQuery, setPhoneQuery] = useState("");
  const [phoneLookupMessage, setPhoneLookupMessage] = useState("");
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showBulkUpload, setShowBulkUpload] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [subList, memberList, expList, settingsData] = await Promise.all([
        gymApi.listSubscriptions(gymId),
        gymApi.listMembers(gymId),
        gymApi.listExpenses(gymId).catch(() => []),
        gymApi.getSettings(gymId).catch(() => null),
      ]);
      setSubs(subList);
      setMembers(memberList);
      setExpenses(expList);
      setGymSettings(settingsData);
    } catch (e) { console.error(e); }
    setLoading(false);
  }, [gymId]);

  const loadInstallments = async (subId) => {
    setInstallmentsLoading(true);
    try {
      const list = await gymApi.listPaymentInstallments(gymId, subId);
      setInstallments(list);
    } catch (e) {
      console.error("Failed to load installments:", e);
      setInstallments([]);
    }
    setInstallmentsLoading(false);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      gymApi.listSubscriptions(gymId),
      gymApi.listMembers(gymId),
      gymApi.listExpenses(gymId).catch(() => []),
      gymApi.getSettings(gymId).catch(() => null),
    ])
      .then(([subList, memberList, expList, settingsData]) => {
        if (!cancelled) {
          setSubs(subList);
          setMembers(memberList);
          setExpenses(expList);
          setGymSettings(settingsData);
        }
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gymId]);

  const resetForm = () => {
    const today = new Date().toISOString().split("T")[0];
    const defaultExpiry = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
    setForm({
      member_id: "",
      plan_name: "",
      amount: "",
      cash_amount: "",
      online_amount: "",
      online_mode: "UPI",
      paid_amount: "",
      due_date: "",
      payment_status: "paid",
      payment_mode: "Cash",
      start_date: today,
      expiry_date: defaultExpiry,
      notes: "",
    });
    setIsRenewal(false);
  };

  const openNewForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openRenewForm = (sub) => {
    const today = new Date().toISOString().split("T")[0];
    let startDay = today;

    // If the old plan has expiry in the future or today, start the renewal from the expiry date!
    if (sub.expiry_date) {
      const expDate = new Date(sub.expiry_date);
      if (expDate >= new Date(today)) {
        startDay = sub.expiry_date.split("T")[0];
      }
    }

    // Calculate duration based on the old plan (or default 30 days)
    let durationDays = 30;
    if (sub.start_date && sub.expiry_date) {
      const start = new Date(sub.start_date);
      const expiry = new Date(sub.expiry_date);
      const diff = Math.round((expiry - start) / (1000 * 60 * 60 * 24));
      if (diff > 0) durationDays = diff;
    }

    const startTimestamp = new Date(startDay).getTime();
    const newExpiry = new Date(startTimestamp + durationDays * 86400000).toISOString().split("T")[0];

    setForm({
      member_id: sub.member_id,
      plan_name: sub.plan_name,
      amount: String(sub.amount),
      cash_amount: "",
      online_amount: "",
      online_mode: "UPI",
      paid_amount: "",
      due_date: "",
      payment_status: "paid", // When renewing, default to paid
      payment_mode: sub.payment_mode || "Cash",
      start_date: startDay,
      expiry_date: newExpiry,
      notes: sub.notes || "",
    });
    setIsRenewal(true);
    setShowForm(true);
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.member_id || !form.plan_name || !form.amount) {
      alert("Please fill in Member, Plan Name, and Amount.");
      return;
    }
    setSubmitting(true);
    try {
      const member = members.find((m) => m.member_id === form.member_id);
      await gymApi.createSubscription(gymId, {
        ...form,
        amount: parseFloat(form.amount) || 0,
        cash_amount: parseFloat(form.cash_amount) || 0,
        online_amount: parseFloat(form.online_amount) || 0,
        online_mode: form.online_mode || "UPI",
        paid_amount: parseFloat(form.paid_amount) || 0,
        due_date: form.due_date || "",
        member_name: member?.name || "",
        paid_date: form.payment_status === "paid" || (parseFloat(form.paid_amount) || 0) > 0 ? new Date().toISOString() : "",
      });
      resetForm();
      setShowForm(false);
      loadData();
    } catch (e) { alert("Failed: " + e.message); }
    setSubmitting(false);
  };

  const openPaymentModal = (sub) => {
    setPayForm({
      payment_mode: "Cash",
      cash_amount: "",
      online_amount: "",
      online_mode: "UPI",
      amount: "",
      due_date: sub.due_date || "",
      notes: "",
    });
    setInstallments([]);
    setPaymentModalSub(sub);
    loadInstallments(sub.sub_id);
  };

  const handleAddInstallment = async () => {
    if (!paymentModalSub) return;
    const isSplit = payForm.payment_mode === "Split (Cash + Online)" || payForm.payment_mode === "Split";
    let instAmount;
    if (isSplit) {
      instAmount = (parseFloat(payForm.cash_amount) || 0) + (parseFloat(payForm.online_amount) || 0);
    } else {
      instAmount = parseFloat(payForm.amount) || 0;
    }
    if (instAmount <= 0) {
      alert("Please enter an amount greater than 0.");
      return;
    }
    try {
      await gymApi.addPaymentInstallment(gymId, paymentModalSub.sub_id, {
        amount: instAmount,
        payment_mode: payForm.payment_mode,
        online_mode: payForm.online_mode || "",
        cash_amount: isSplit ? (parseFloat(payForm.cash_amount) || 0) : (payForm.payment_mode === "Cash" ? instAmount : 0),
        online_amount: isSplit ? (parseFloat(payForm.online_amount) || 0) : (payForm.payment_mode !== "Cash" ? instAmount : 0),
        notes: payForm.notes || "",
        due_date: payForm.due_date || "",
      });
      setPayForm({ payment_mode: "Cash", cash_amount: "", online_amount: "", online_mode: "UPI", amount: "", due_date: "", notes: "" });
      await loadInstallments(paymentModalSub.sub_id);
      loadData();
    } catch (e) {
      alert("Failed to record payment: " + e.message);
    }
  };

  const handleMarkPaid = async (subId) => {
    try {
      await gymApi.updateSubscription(gymId, subId, { payment_status: "paid", paid_date: new Date().toISOString() });
      loadData();
    } catch (e) { alert("Failed: " + e.message); }
  };

  const handleToggleFreeze = async (sub) => {
    if (sub.status === "frozen") {
      try {
        await gymApi.updateSubscription(gymId, sub.sub_id, { status: "active" });
        loadData();
      } catch (e) { alert("Failed: " + e.message); }
    } else {
      setFreezeDays(14);
      setFreezeModalSub(sub);
    }
  };

  const handleConfirmFreeze = async () => {
    if (!freezeModalSub) return;
    try {
      await gymApi.updateSubscription(gymId, freezeModalSub.sub_id, {
        status: "frozen",
        freeze_days: parseInt(freezeDays || 0, 10),
      });
      setFreezeModalSub(null);
      loadData();
    } catch (e) { alert("Failed: " + e.message); }
  };

  const calculateNewExpiry = (dateStr, days) => {
    if (!dateStr) return "No Expiry Date";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    d.setDate(d.getDate() + parseInt(days || 0, 10));
    return d.toLocaleDateString();
  };

  const isExpired = (sub) => {
    if (!sub.expiry_date) return false;
    return new Date(sub.expiry_date) < new Date();
  };

  const statusColors = {
    paid: "bg-success/20 text-success border border-success/30",
    pending: "bg-warning/20 text-warning border border-warning/30",
    overdue: "bg-danger/20 text-danger border border-danger/30",
    frozen: "bg-cyan-500/20 text-cyan-300 border border-cyan-500/30",
  };

  const paymentModeIcons = {
    Cash: "💵",
    Card: "💳",
    UPI: "📱",
    "Bank Transfer": "🏦",
    Online: "🌐",
  };

  // Quick plan presets — 1-Day to Yearly (fetched from settings)
  const planPresets = gymSettings?.subscription_plans || [
    { name: "Monthly", amount: 2000, days: 30, icon: "📅" }
  ];

  const applyPreset = (preset) => {
    const today = form.start_date || new Date().toISOString().split("T")[0];
    const startTimestamp = new Date(today).getTime();
    const expiry = new Date(startTimestamp + preset.days * 86400000).toISOString().split("T")[0];
    setForm({ ...form, plan_name: preset.name, amount: String(preset.amount), start_date: today, expiry_date: expiry });
    setCustomDays("");
  };

  const applyCustomDays = (days) => {
    const d = parseInt(days, 10);
    if (!d || d <= 0) return;
    const today = form.start_date || new Date().toISOString().split("T")[0];
    const startTimestamp = new Date(today).getTime();
    const expiry = new Date(startTimestamp + d * 86400000).toISOString().split("T")[0];
    setForm({ ...form, expiry_date: expiry });
  };

  const isSubscriptionInPeriod = (s, period) => {
    if (!period || period === "all") return true;
    const sDate = (s.start_date || "").slice(0, 10);
    const pDate = (s.paid_date || "").slice(0, 10);
    const eDate = (s.expiry_date || "").slice(0, 10);

    if (sDate.startsWith(period) || pDate.startsWith(period) || eDate.startsWith(period)) {
      return true;
    }

    if (sDate && eDate) {
      if (period.length === 7) { // YYYY-MM
        const monthStart = `${period}-01`;
        const monthEnd = `${period}-31`;
        if (sDate <= monthEnd && eDate >= monthStart) return true;
      }
      if (period.length === 4) { // YYYY
        const yearStart = `${period}-01-01`;
        const yearEnd = `${period}-12-31`;
        if (sDate <= yearEnd && eDate >= yearStart) return true;
      }
      if (period.length === 10) { // YYYY-MM-DD
        if (sDate <= period && eDate >= period) return true;
      }
    }
    return false;
  };

  // 1. Filter by Selected Period (supports YYYY, YYYY-MM, YYYY-MM-DD, or "all" with range overlap check!)
  const periodSubs = subs.filter((s) => isSubscriptionInPeriod(s, selectedPeriod));

  const periodExpenses = expenses.filter((e) => {
    if (selectedPeriod === "all" || !selectedPeriod) return true;
    const eDate = e.date || "";
    return eDate.startsWith(selectedPeriod);
  });
  const totalPeriodExpenses = periodExpenses.reduce((a, e) => a + (e.amount || 0), 0);
  const periodCollected = periodSubs.filter((s) => s.payment_status === "paid").reduce((a, s) => a + s.amount, 0);
  const periodNetCashflow = periodCollected - totalPeriodExpenses;

  // 2. Filter by Status (client-side so summary cards always show accurate period totals!)
  const statusFilteredSubs = periodSubs.filter((s) => {
    if (!filter) return true;
    if (filter === "frozen") return s.status === "frozen";
    return s.payment_status === filter && s.status !== "frozen";
  });

  // 3. Filter by Search Term
  const filteredSubs = statusFilteredSubs.filter((s) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    const memName = s.member_name || members.find((m) => m.member_id === s.member_id)?.name || "";
    return (
      (memName && memName.toLowerCase().includes(q)) ||
      (s.plan_name && s.plan_name.toLowerCase().includes(q)) ||
      (s.notes && s.notes.toLowerCase().includes(q))
    );
  });

  // Format period name for display
  const getPeriodDisplayName = (val) => {
    if (val === "all" || !val) return "All-Time History";
    if (val.length === 4) return `Year ${val}`;
    try {
      const parts = val.split("-");
      if (parts.length === 2) {
        const dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1);
        return dateObj.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      }
      if (parts.length === 3) {
        const dateObj = new Date(val + "T00:00:00");
        return dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      }
    } catch (e) {
      return val;
    }
    return val;
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-3xl font-bold">Subscriptions Management</h1>
            <span className="px-3 py-1 rounded-full bg-primary/20 text-primary-light border border-primary/30 text-xs font-semibold uppercase tracking-wider">
              📅 {getPeriodDisplayName(selectedPeriod)}
            </span>
          </div>
          <p className="text-muted">Track memberships, payments, discount comments, and period-scoped statistics</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <ExportButtons
            label="Export subscriptions"
            disabled={filteredSubs.length === 0}
            onExportCsv={() =>
              exportToCsv({
                label: "subscriptions",
                columns: [
                  { key: "member_name", header: "Member Name" },
                  { key: "plan_name", header: "Plan" },
                  { key: "amount", header: "Total Amount" },
                  { key: "paid_amount", header: "Paid Amount" },
                  { key: "pending_amount", header: "Pending Amount" },
                  { key: "cash_amount", header: "Cash" },
                  { key: "online_amount", header: "Online" },
                  { key: "online_mode", header: "Online Mode" },
                  { key: "payment_mode", header: "Payment Mode" },
                  { key: "payment_status", header: "Payment Status" },
                  { key: "status", header: "Membership Status" },
                  { key: "start_date", header: "Start Date", format: (s) => (s.start_date || "").slice(0, 10) },
                  { key: "expiry_date", header: "Expiry Date", format: (s) => (s.expiry_date || "").slice(0, 10) },
                  { key: "due_date", header: "Due Date", format: (s) => (s.due_date || "").slice(0, 10) },
                  { key: "paid_date", header: "Paid Date", format: (s) => (s.paid_date || "").slice(0, 10) },
                  { key: "notes", header: "Notes" },
                ],
                rows: filteredSubs,
              })
            }
            onExportExcel={() =>
              exportToExcel({
                label: "subscriptions",
                sheets: [
                  {
                    name: "Subscriptions",
                    columns: [
                      { key: "member_name", header: "Member Name", width: 22 },
                      { key: "plan_name", header: "Plan", width: 18 },
                      { key: "amount", header: "Total Amount (₹)", width: 16 },
                      { key: "paid_amount", header: "Paid Amount (₹)", width: 16 },
                      { key: "pending_amount", header: "Pending Amount (₹)", width: 16 },
                      { key: "cash_amount", header: "Cash (₹)", width: 12 },
                      { key: "online_amount", header: "Online (₹)", width: 12 },
                      { key: "online_mode", header: "Online Mode", width: 14 },
                      { key: "payment_mode", header: "Payment Mode", width: 16 },
                      { key: "payment_status", header: "Payment Status", width: 14 },
                      { key: "status", header: "Membership Status", width: 16 },
                      { key: "start_date", header: "Start Date", width: 13, format: (s) => (s.start_date || "").slice(0, 10) },
                      { key: "expiry_date", header: "Expiry Date", width: 13, format: (s) => (s.expiry_date || "").slice(0, 10) },
                      { key: "due_date", header: "Due Date", width: 13, format: (s) => (s.due_date || "").slice(0, 10) },
                      { key: "paid_date", header: "Paid Date", width: 13, format: (s) => (s.paid_date || "").slice(0, 10) },
                      { key: "notes", header: "Notes", width: 28 },
                    ],
                    rows: filteredSubs,
                  },
                ],
              })
            }
          />
          <button
            type="button"
            onClick={() => triggerExcelTemplateDownload(planPresets)}
            className="px-4 py-2.5 rounded-xl glass hover:bg-white/10 text-foreground font-medium text-sm transition-all flex items-center gap-2 border border-white/10"
            title="Download Excel (.xlsx) template with dropdown lists for plans and payments"
          >
            <span>📥</span> <span>Excel Template</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBulkUpload(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-medium text-sm transition-all hover:scale-105 shadow-lg shadow-emerald-500/20 flex items-center gap-2"
          >
            <span>📤</span> <span>Bulk Upload Payments</span>
          </button>
          <button id="add-sub-btn" onClick={openNewForm} className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-medium text-sm transition-all hover:scale-105 glow shadow-lg shadow-primary/20">
            + New Subscription
          </button>
        </div>
      </div>

      {/* Calendar Scope Bar: Current Month, Current Year, All-Time + Interactive Dropdown & Date Picker (NO TEXT BOX) */}
      <div className="glass rounded-3xl p-5 mb-8 border border-white/10 flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-gradient-to-r from-primary/10 via-surface-light to-accent/10 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 flex-wrap">
          
          {/* Option 1: Preset Scope Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setSelectedPeriod(new Date().toISOString().slice(0, 7))}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                selectedPeriod === new Date().toISOString().slice(0, 7)
                  ? "bg-primary text-white shadow-lg shadow-primary/30 scale-105"
                  : "glass-light text-muted hover:text-foreground"
              }`}
            >
              <span>⭐</span> <span>Current Month</span>
            </button>
            
            <button
              onClick={() => setSelectedPeriod(new Date().getFullYear().toString())}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                selectedPeriod === new Date().getFullYear().toString()
                  ? "bg-success text-white shadow-lg shadow-success/30 scale-105"
                  : "glass-light text-muted hover:text-foreground"
              }`}
            >
              <span>📅</span> <span>Current Year ({new Date().getFullYear()})</span>
            </button>

            <button
              onClick={() => setSelectedPeriod("all")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                selectedPeriod === "all"
                  ? "bg-accent text-white shadow-lg shadow-accent/30 scale-105"
                  : "glass-light text-muted hover:text-foreground"
              }`}
            >
              <span>🌐</span> <span>All-Time View</span>
            </button>
          </div>

          {/* Option 2: Interactive Month & Year Selectors (Guaranteed No Text Box) */}
          <div className="flex items-center gap-2 bg-surface p-1.5 rounded-2xl border border-white/10 shadow-inner flex-wrap">
            <span className="text-xs font-bold text-primary-light pl-2 flex items-center gap-1">
              <span>🗓️</span> <span>Pick Period:</span>
            </span>
            
            {/* Month Dropdown */}
            <select
              value={selectedPeriod.length >= 7 ? selectedPeriod.slice(5, 7) : ""}
              onChange={(e) => {
                const yr = selectedPeriod.length >= 4 ? selectedPeriod.slice(0, 4) : new Date().getFullYear().toString();
                const mo = e.target.value;
                setSelectedPeriod(mo ? `${yr}-${mo}` : yr);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-surface-light border border-white/10 text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="">Whole Year</option>
              <option value="01">Jan (01)</option>
              <option value="02">Feb (02)</option>
              <option value="03">Mar (03)</option>
              <option value="04">Apr (04)</option>
              <option value="05">May (05)</option>
              <option value="06">Jun (06)</option>
              <option value="07">Jul (07)</option>
              <option value="08">Aug (08)</option>
              <option value="09">Sep (09)</option>
              <option value="10">Oct (10)</option>
              <option value="11">Nov (11)</option>
              <option value="12">Dec (12)</option>
            </select>

            {/* Year Dropdown */}
            <select
              value={selectedPeriod.length >= 4 ? selectedPeriod.slice(0, 4) : new Date().getFullYear().toString()}
              onChange={(e) => {
                const yr = e.target.value;
                const mo = selectedPeriod.length >= 7 ? selectedPeriod.slice(5, 7) : "";
                setSelectedPeriod(mo ? `${yr}-${mo}` : yr);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-surface-light border border-white/10 text-xs font-bold text-foreground focus:outline-none focus:border-primary cursor-pointer"
            >
              <option value="2024">2024</option>
              <option value="2025">2025</option>
              <option value="2026">2026</option>
              <option value="2027">2027</option>
            </select>

            {/* Interactive Calendar Date Picker Button */}
            <div className="relative flex items-center" title="Pick an exact calendar date">
              <input
                type="date"
                style={{ colorScheme: "dark" }}
                value={selectedPeriod.length === 10 ? selectedPeriod : ""}
                onChange={(e) => setSelectedPeriod(e.target.value || "all")}
                onClick={(e) => e.target.showPicker && e.target.showPicker()}
                className="w-8 h-8 opacity-0 absolute inset-0 cursor-pointer z-10"
              />
              <button type="button" className="w-8 h-8 rounded-xl bg-primary/20 border border-primary/40 text-sm flex items-center justify-center hover:bg-primary/30 transition-colors">
                📅
              </button>
            </div>
          </div>

        </div>
        <div className="text-xs text-muted font-medium px-3.5 py-2 rounded-xl glass-light border border-white/5 flex items-center gap-2">
          <span>Active Scope: <strong className="text-primary-light">{getPeriodDisplayName(selectedPeriod)}</strong></span>
          <span>•</span>
          <span><strong className="text-foreground">{periodSubs.length}</strong> record(s)</span>
        </div>
      </div>

      {/* Summary Scoped to Selected Period Subs */}
      {!loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-5 mb-8 stagger">
          <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-success/5 to-transparent shadow-md">
            <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Collected ({selectedPeriod === "all" ? "All-Time" : "Period"})</p>
            <p className="text-2xl font-extrabold text-success">₹{periodCollected.toLocaleString()}</p>
          </div>
          <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-red-500/5 to-transparent shadow-md relative group">
            <div className="flex justify-between items-center mb-1">
              <p className="text-xs font-semibold text-muted uppercase tracking-wider">Adhoc Expenses</p>
              <Link href="/expenses/" className="text-[10px] text-red-400 font-bold hover:underline">View →</Link>
            </div>
            <p className="text-2xl font-extrabold text-red-400">₹{totalPeriodExpenses.toLocaleString()}</p>
          </div>
          <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-emerald-500/5 to-transparent shadow-md">
            <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Net Profit / Cashflow</p>
            <p className={`text-2xl font-extrabold ${periodNetCashflow >= 0 ? "text-emerald-400" : "text-orange-400"}`}>₹{periodNetCashflow.toLocaleString()}</p>
          </div>
          <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-warning/5 to-transparent shadow-md">
            <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Pending Dues</p>
            <p className="text-2xl font-extrabold text-warning">₹{periodSubs.filter((s) => s.payment_status === "pending").reduce((a, s) => a + s.amount, 0).toLocaleString()}</p>
          </div>
          <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-danger/5 to-transparent shadow-md">
            <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Overdue</p>
            <p className="text-2xl font-extrabold text-danger">₹{periodSubs.filter((s) => s.payment_status === "overdue").reduce((a, s) => a + s.amount, 0).toLocaleString()}</p>
          </div>
          <div className="glass rounded-2xl p-5 border border-white/5 shadow-md">
            <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider">Expired Plans</p>
            <p className="text-2xl font-extrabold text-muted">{periodSubs.filter((s) => isExpired(s)).length}</p>
          </div>
        </div>
      )}

      {/* Search and Status Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex gap-2 flex-wrap">
          {["", "paid", "pending", "overdue", "frozen"].map((s) => (
            <button key={s} onClick={() => setFilter(s)} className={`px-4 py-2 rounded-xl text-sm capitalize transition-all ${filter === s ? "bg-primary/20 text-primary-light border border-primary/30 font-medium" : "glass text-muted hover:text-foreground"}`}>
              {s || "All Statuses"}
            </button>
          ))}
        </div>
        <div className="relative max-w-sm w-full">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="🔍 Search by member, plan, or comment..."
            className="w-full px-4 py-2 rounded-xl bg-surface-light border border-white/10 text-sm text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm("")} className="absolute right-3 top-2 text-xs text-muted hover:text-foreground">
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Add / Renew Form */}
      {showForm && (
        <form onSubmit={handleAdd} className="glass rounded-2xl p-6 mb-8 border border-primary/30 animate-fade-in-up shadow-xl">
          <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
            <h3 className="text-lg font-semibold text-primary-light flex items-center gap-2">
              <span>{isRenewal ? "🔄" : "➕"}</span> {isRenewal ? "Renew / Extend Subscription" : "New Subscription Plan"}
            </h3>
            {isRenewal && (
              <span className="px-3 py-1 rounded-full bg-accent/20 text-accent border border-accent/30 text-xs font-medium animate-pulse">
                ⚡ Early Renewal Chaining Enabled — Start Date automatically chained from previous expiration!
              </span>
            )}
          </div>

          {/* Quick Plan Presets */}
          <div className="mb-5">
            <label className="block text-xs text-muted mb-2 uppercase tracking-wider font-semibold">⚡ Quick Plan Presets — Click to auto-fill</label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">
              {planPresets.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`flex flex-col items-center justify-center p-2.5 rounded-xl border transition-all text-center gap-0.5 ${
                    form.plan_name === preset.name
                      ? "bg-primary/25 text-primary-light border-primary/50 shadow-lg shadow-primary/10 scale-105"
                      : "glass-light border-white/5 text-muted hover:text-foreground hover:border-primary/30 hover:bg-primary/10"
                  }`}
                >
                  <span className="text-lg leading-tight">{preset.icon}</span>
                  <span className="text-[10px] font-bold leading-tight">{preset.name}</span>
                  <span className="text-[9px] text-muted/80">₹{preset.amount.toLocaleString()}</span>
                  <span className="text-[9px] text-muted/60">{preset.days === 1 ? "1 day" : preset.days < 30 ? `${preset.days} days` : preset.days < 365 ? `${preset.days / 30}mo` : "1yr"}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 bg-surface/60 px-3 py-2 rounded-xl border border-white/5">
              <span className="text-xs font-semibold text-muted whitespace-nowrap">🗓️ Custom Duration:</span>
              <input
                type="number"
                min="1"
                max="999"
                value={customDays}
                onChange={(e) => {
                  setCustomDays(e.target.value);
                  if (e.target.value) applyCustomDays(e.target.value);
                }}
                placeholder="e.g. 45 days"
                className="w-28 px-3 py-1.5 rounded-lg bg-surface border border-white/10 text-foreground text-xs focus:outline-none focus:border-primary/50"
              />
              <span className="text-xs text-muted">days → auto-sets expiry from start date</span>
            </div>
          </div>

          {/* Phone Number Lookup & Auto-Link */}
          <div className="mb-4 p-3.5 rounded-2xl bg-surface/60 border border-white/10 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-bold text-primary-light uppercase tracking-wider mb-1">
                📱 Lookup Client by Phone Number (Unique ID)
              </label>
              <div className="flex gap-2">
                <input
                  id="sub-phone-lookup"
                  type="tel"
                  value={phoneQuery}
                  onChange={(e) => {
                    setPhoneQuery(e.target.value);
                    setPhoneLookupMessage("");
                  }}
                  placeholder="Enter 10-digit phone number..."
                  className="flex-1 px-3 py-2 rounded-xl bg-surface-light border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!phoneQuery.trim()) return;
                    const localMatch = findMemberByPhoneLocal(members, phoneQuery);
                    if (localMatch) {
                      setForm({ ...form, member_id: localMatch.member_id });
                      setPhoneLookupMessage(`✓ Linked: ${localMatch.name} (${localMatch.phone})`);
                      return;
                    }
                    try {
                      const remote = await gymApi.lookupMemberByPhone(gymId, phoneQuery);
                      setMembers((prev) => (prev.some((m) => m.member_id === remote.member_id) ? prev : [...prev, remote]));
                      setForm({ ...form, member_id: remote.member_id });
                      setPhoneLookupMessage(`✓ Linked: ${remote.name} (${remote.phone})`);
                    } catch {
                      setPhoneLookupMessage("not_found");
                      setShowRegisterModal(true);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-primary/20 hover:bg-primary/30 text-primary-light border border-primary/30 text-xs font-semibold whitespace-nowrap"
                >
                  🔍 Find / Link
                </button>
              </div>
              {phoneLookupMessage && phoneLookupMessage !== "not_found" && (
                <p className="text-xs text-emerald-400 font-semibold mt-1.5">{phoneLookupMessage}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-xs text-muted mb-1">Member <span className="text-danger">*</span></label>
              <select id="sub-member" required value={form.member_id} onChange={(e) => setForm({ ...form, member_id: e.target.value })} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50">
                <option value="">Select Member</option>
                {members.map((m) => (
                  <option key={m.member_id} value={m.member_id}>
                    {m.name} {m.phone ? `— ${m.phone}` : ""} {m.status !== "active" ? `(${m.status})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Plan Name <span className="text-danger">*</span></label>
              <input id="sub-plan" required value={form.plan_name} onChange={(e) => setForm({ ...form, plan_name: e.target.value })} placeholder="e.g. Monthly Basic, Annual Premium" className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Amount (₹) <span className="text-danger">*</span> — enter custom amount</label>
              <input id="sub-amount" required type="number" step="0.01" min="0" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="e.g. 2000, 1500" className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
            <div>
              <label className="block text-xs text-muted mb-1">Mode of Payment</label>
              <select id="sub-mode" value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50">
                <option value="Cash">💵 Cash</option>
                <option value="UPI">📱 UPI</option>
                <option value="Card">💳 Credit / Debit Card</option>
                <option value="Bank Transfer">🏦 Bank Transfer</option>
                <option value="Online">🌐 Online / Payment Gateway</option>
                <option value="Split (Cash + Online)">🔀 Split (Cash + Online)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Payment Status</label>
              <select id="sub-status" value={form.payment_status} onChange={(e) => setForm({ ...form, payment_status: e.target.value })} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50">
                <option value="paid">Paid</option>
                <option value="partial">Partial Payment</option>
                <option value="pending">Pending</option>
                <option value="overdue">Overdue</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Start Date</label>
              <input
                id="sub-start"
                type="date"
                style={{ colorScheme: "dark" }}
                onClick={(e) => e.target.showPicker && e.target.showPicker()}
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Expiry Date</label>
              <input
                id="sub-expiry"
                type="date"
                style={{ colorScheme: "dark" }}
                onClick={(e) => e.target.showPicker && e.target.showPicker()}
                value={form.expiry_date}
                onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
              />
            </div>
          </div>

          {/* Payment Breakdown — Pay Now vs Pay Later */}
          <div className="bg-surface/60 p-4 rounded-xl border border-white/10 mb-4 shadow-inner">
            <p className="text-xs font-bold text-primary-light mb-3 uppercase tracking-wider flex items-center gap-1.5">
              <span>💳</span> <span>Payment Breakdown</span>
            </p>
            <div className="flex gap-2 mb-4">
              <button
                type="button"
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  form.payment_status !== "pending" || parseFloat(form.paid_amount) > 0 || form.cash_amount || form.online_amount
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "glass border border-white/10 text-muted"
                }`}
                onClick={() => setForm({ ...form, payment_status: "paid" })}
              >
                💰 Pay Now
              </button>
              <button
                type="button"
                className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                  form.payment_status === "pending" && !parseFloat(form.paid_amount) && !parseFloat(form.cash_amount) && !parseFloat(form.online_amount)
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    : "glass border border-white/10 text-muted"
                }`}
                onClick={() => setForm({ ...form, payment_status: "pending", paid_amount: "", cash_amount: "", online_amount: "" })}
              >
                📅 Pay Later (Start Today)
              </button>
            </div>

            {form.payment_status === "pending" && !parseFloat(form.paid_amount) && !parseFloat(form.cash_amount) && !parseFloat(form.online_amount) ? (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 mb-3">
                <p className="text-xs font-bold text-amber-300 mb-2 flex items-center gap-1.5">
                  <span>📅</span> <span>Pay Later — Member starts today, pays on a specific date</span>
                </p>
                <div className="flex items-center gap-3">
                  <label className="text-[11px] font-bold text-amber-400 whitespace-nowrap">Payment Promised By: <span className="text-danger">*</span></label>
                  <input
                    type="date"
                    style={{ colorScheme: "dark" }}
                    onClick={(e) => e.target.showPicker && e.target.showPicker()}
                    value={form.due_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    className="flex-1 px-3 py-1.5 rounded-lg bg-surface border border-amber-500/40 text-amber-300 font-semibold text-xs focus:outline-none cursor-pointer"
                  />
                </div>
                <p className="text-[10px] text-muted mt-1.5">Member can attend gym now. Payment recorded as Pending with this promised date.</p>
              </div>
            ) : (
              <>
                {form.payment_mode === "Split (Cash + Online)" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                    <div>
                      <label className="block text-[11px] text-muted mb-1 font-semibold">💵 Cash Paid (₹)</label>
                      <input type="number" step="0.01" min="0" value={form.cash_amount} onChange={(e) => setForm({ ...form, cash_amount: e.target.value })} placeholder="0.00" className="w-full px-3 py-2 rounded-lg bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-muted mb-1 font-semibold">🌐 Online Paid (₹)</label>
                      <input type="number" step="0.01" min="0" value={form.online_amount} onChange={(e) => setForm({ ...form, online_amount: e.target.value })} placeholder="0.00" className="w-full px-3 py-2 rounded-lg bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-muted mb-1 font-semibold">📱 Online Method</label>
                      <select value={form.online_mode} onChange={(e) => setForm({ ...form, online_mode: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50">
                        <option value="UPI">📱 UPI</option>
                        <option value="Card">💳 Credit / Debit Card</option>
                        <option value="Bank Transfer">🏦 Bank Transfer</option>
                        <option value="Online Gateway">🌐 Gateway</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="mb-3">
                    <label className="block text-[11px] text-muted mb-1 font-semibold">💰 Amount Paid Today (₹) — leave empty to pay full amount</label>
                    <input type="number" step="0.01" min="0" value={form.paid_amount} onChange={(e) => setForm({ ...form, paid_amount: e.target.value })} placeholder={`e.g. ${form.amount || "2000"} (Full amount)`} className="w-full px-3 py-2 rounded-lg bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50" />
                  </div>
                )}
                {(() => {
                  const totalFee = parseFloat(form.amount) || 0;
                  const paidNow = form.payment_mode === "Split (Cash + Online)"
                    ? (parseFloat(form.cash_amount) || 0) + (parseFloat(form.online_amount) || 0)
                    : (form.paid_amount !== "" && form.paid_amount !== null ? parseFloat(form.paid_amount) || 0 : totalFee);
                  const due = Math.max(0, totalFee - paidNow);
                  return (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/5">
                      <div className="text-xs font-semibold">
                        <span className="text-muted">Total Paid: </span><span className="text-emerald-400 font-bold">₹{paidNow.toLocaleString()}</span>
                        <span className="mx-2 text-white/20">|</span>
                        <span className="text-muted">Remaining Due: </span><span className={`font-bold ${due > 0 ? "text-warning" : "text-emerald-400"}`}>₹{due.toLocaleString()}</span>
                        {due > 0 && <span className="ml-2 px-2 py-0.5 rounded bg-warning/20 text-warning text-[10px] font-bold">🟡 Partial</span>}
                      </div>
                      {due > 0 && (
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] font-bold text-warning whitespace-nowrap">📅 Promised Due Date:</label>
                          <input
                            type="date" style={{ colorScheme: "dark" }}
                            onClick={(e) => e.target.showPicker && e.target.showPicker()}
                            value={form.due_date}
                            onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                            className="px-2.5 py-1 rounded-lg bg-surface border border-warning/40 text-warning font-semibold text-xs focus:outline-none cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
          </div>

          <div className="mb-6">
            <label className="block text-xs text-muted mb-1">Discount Comment / Note (Optional)</label>
            <input
              id="sub-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. 1-day subscription for ₹200; 10% student discount applied"
              className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
            />
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
            <button type="button" onClick={() => { setShowForm(false); resetForm(); }} className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground">Cancel</button>
            <button type="submit" disabled={submitting} className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold disabled:opacity-50 shadow-lg shadow-primary/20 transition-all">
              {submitting ? "Processing..." : isRenewal ? "Confirm Renewal Plan →" : "Save Subscription →"}
            </button>
          </div>
        </form>
      )}

      {/* Table */}
      <div className="glass rounded-2xl overflow-hidden border border-white/5">
        {loading ? (
          <div className="p-12 text-center text-muted">Loading subscriptions...</div>
        ) : filteredSubs.length === 0 ? (
          <div className="p-12 text-center text-muted">
            No subscriptions found for <strong>{getPeriodDisplayName(selectedPeriod)}</strong> matching your filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-muted bg-white/[0.02]">
                  <th className="px-6 py-4 font-medium">Member</th>
                  <th className="px-6 py-4 font-medium">Plan Name</th>
                  <th className="px-6 py-4 font-medium">Amount</th>
                  <th className="px-6 py-4 font-medium">Payment Mode</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium">Start Date</th>
                  <th className="px-6 py-4 font-medium">Expiry Date</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredSubs.map((s) => {
                  const expired = isExpired(s);
                  return (
                    <tr key={s.sub_id} className={`hover:bg-surface-light/50 transition-colors ${expired ? "bg-red-950/10" : ""}`}>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-foreground">{s.member_name || members.find((m) => m.member_id === s.member_id)?.name || s.member_id.slice(0, 8)}</div>
                        {s.notes && (
                          <div className="text-xs text-primary-light mt-0.5 inline-flex items-center gap-1 bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                            <span>💬</span> <span>{s.notes}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-muted">{s.plan_name}</td>
                      <td className="px-6 py-4">
                        <div className="font-extrabold text-foreground text-base">₹{s.amount.toLocaleString()}</div>
                        {(s.payment_status === "partial" || (s.paid_amount > 0 && s.paid_amount < s.amount)) ? (
                          <div className="mt-1 p-1.5 rounded-lg bg-warning/10 border border-warning/20 text-[11px] leading-tight">
                            <div className="font-bold text-warning flex items-center justify-between gap-2">
                              <span>🟡 Paid: ₹{(s.paid_amount || 0).toLocaleString()}</span>
                              <span>Due: ₹{(s.pending_amount !== undefined ? s.pending_amount : s.amount - (s.paid_amount || 0)).toLocaleString()}</span>
                            </div>
                            {s.due_date && (
                              <div className="text-amber-300 font-semibold mt-0.5 flex items-center gap-1">
                                <span>📅 Promised by:</span> <span>{new Date(s.due_date).toLocaleDateString()}</span>
                              </div>
                            )}
                          </div>
                        ) : s.payment_status === "pending" && s.due_date ? (
                          <div className="mt-1 text-[11px] text-amber-400 font-semibold flex items-center gap-1 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                            <span>📅 Promised by:</span> <span>{new Date(s.due_date).toLocaleDateString()}</span>
                          </div>
                        ) : null}
                        {s.payment_mode?.includes("Split") ? (
                          <div className="text-[10px] text-muted font-medium mt-1 flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded">
                            <span>💵 ₹{(s.cash_amount || 0).toLocaleString()}</span>
                            <span>+</span>
                            <span>🌐 ₹{(s.online_amount || 0).toLocaleString()} ({s.online_mode || "Online"})</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-light border border-white/5 text-xs font-medium text-foreground">
                          <span>{paymentModeIcons[s.payment_mode] || "💵"}</span>
                          <span>{s.payment_mode || "Cash"}</span>
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusColors[s.payment_status?.toLowerCase()] || "bg-white/10 text-muted"}`}>{s.payment_status}</span>
                          {s.status === "frozen" && (
                            <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1 animate-pulse">
                              <span>❄️</span> <span>Frozen</span>
                            </span>
                          )}
                          {expired && (
                            <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-medium">
                              Expired
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-muted">{s.start_date ? new Date(s.start_date).toLocaleDateString() : "—"}</td>
                      <td className={`px-6 py-4 font-medium ${expired ? "text-danger" : "text-muted"}`}>
                        {s.expiry_date ? new Date(s.expiry_date).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2 flex-wrap">
                          <button
                            onClick={() => openPaymentModal(s)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs hover:bg-emerald-500/30 transition-colors font-bold flex items-center gap-1 shadow-sm"
                            title="Record or update partial/split payment and promised due date"
                          >
                            <span>💰</span> <span>{s.payment_status === "paid" ? "Payment Details" : "Record Payment"}</span>
                          </button>
                          {s.payment_status !== "paid" && (
                            <button onClick={() => handleMarkPaid(s.sub_id)} className="px-3 py-1.5 rounded-lg bg-success/20 text-success border border-success/30 text-xs hover:bg-success/30 transition-colors font-medium">
                              ✓ Mark Paid
                            </button>
                          )}
                          <button
                            onClick={() => handleToggleFreeze(s)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                              s.status === "frozen"
                                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30"
                                : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30"
                            }`}
                            title={s.status === "frozen" ? "Unfreeze this subscription and resume membership" : "Freeze this subscription and pause membership"}
                          >
                            <span>{s.status === "frozen" ? "🔥" : "❄️"}</span>
                            <span>{s.status === "frozen" ? "Unfreeze Plan" : "Freeze Plan"}</span>
                          </button>
                          <button
                            onClick={() => openRenewForm(s)}
                            className="px-3 py-1.5 rounded-lg bg-accent/20 text-accent border border-accent/30 text-xs hover:bg-accent/30 transition-colors font-medium flex items-center gap-1"
                            title="Renew or extend this subscription plan"
                          >
                            <span>🔄</span>
                            <span>{expired ? "Renew Plan" : "Extend / Renew"}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Freeze Duration Modal */}
      {freezeModalSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass max-w-md w-full rounded-3xl border border-cyan-500/30 p-6 shadow-2xl bg-gradient-to-br from-surface-light to-surface space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <span className="text-2xl">❄️</span>
                <div>
                  <h3 className="font-bold text-foreground text-lg">Freeze Membership Plan</h3>
                  <p className="text-xs text-muted">Pause subscription & extend expiration date</p>
                </div>
              </div>
              <button onClick={() => setFreezeModalSub(null)} className="text-muted hover:text-foreground text-xl">✕</button>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Member Name:</span>
                <span className="font-bold text-foreground">{freezeModalSub.member_name || members.find((m) => m.member_id === freezeModalSub.member_id)?.name || freezeModalSub.member_id.slice(0, 8)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Plan:</span>
                <span className="font-semibold text-primary-light">{freezeModalSub.plan_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Current Expiry:</span>
                <span className="font-medium text-foreground">{freezeModalSub.expiry_date ? new Date(freezeModalSub.expiry_date).toLocaleDateString() : "—"}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-2 uppercase tracking-wider">How many days to freeze?</label>
              <div className="grid grid-cols-4 gap-2 mb-3">
                {[7, 14, 30, 60].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFreezeDays(d)}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      freezeDays === d
                        ? "bg-cyan-500 text-black shadow-lg shadow-cyan-500/20"
                        : "glass text-muted hover:text-foreground border border-white/5"
                    }`}
                  >
                    {d} Days
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={freezeDays}
                  onChange={(e) => setFreezeDays(parseInt(e.target.value || 0, 10))}
                  placeholder="Custom days"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground text-sm focus:outline-none focus:border-cyan-500"
                />
                <span className="text-xs text-muted whitespace-nowrap">Days total</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1">
                <span>⚡ Automatic Expiry Extension:</span>
              </div>
              <p className="text-muted/90">
                The expiration date will be automatically pushed back by <strong className="text-cyan-300 font-bold">+{freezeDays} days</strong> to <strong className="text-foreground underline">{calculateNewExpiry(freezeModalSub.expiry_date, freezeDays)}</strong>.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFreezeModalSub(null)}
                className="px-5 py-2.5 rounded-xl glass text-sm font-medium text-muted hover:text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmFreeze}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-black font-bold text-sm shadow-lg shadow-cyan-500/20 hover:opacity-95 transition-opacity flex items-center gap-1.5"
              >
                <span>❄️</span> <span>Confirm Freeze & Extend Expiry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Record Payment — Installment History Modal */}
      {paymentModalSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass max-w-xl w-full rounded-3xl border border-emerald-500/30 shadow-2xl bg-gradient-to-br from-surface-light to-surface flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between border-b border-white/10 p-6 pb-4 flex-shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-2xl">💰</span>
                <div>
                  <h3 className="font-bold text-foreground text-lg">Payment Installments</h3>
                  <p className="text-xs text-muted">Track all payments · history + add new installment</p>
                </div>
              </div>
              <button onClick={() => { setPaymentModalSub(null); loadData(); }} className="text-muted hover:text-foreground text-xl">✕</button>
            </div>

            <div className="overflow-y-auto flex-1 p-6 space-y-5">
              {(() => {
                const sub = subs.find(s => s.sub_id === paymentModalSub.sub_id) || paymentModalSub;
                const paidSoFar = sub.paid_amount || 0;
                const remaining = Math.max(0, (sub.amount || 0) - paidSoFar);
                return (
                  <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted">Member:</span>
                      <span className="font-bold text-foreground">{sub.member_name || members.find((m) => m.member_id === sub.member_id)?.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted">Plan / Total Fee:</span>
                      <span className="font-semibold text-primary-light">{sub.plan_name} — <strong className="text-foreground">₹{(sub.amount || 0).toLocaleString()}</strong></span>
                    </div>
                    <div className="pt-2 border-t border-white/5 grid grid-cols-3 gap-3 text-center">
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-wider mb-0.5">Paid So Far</p>
                        <p className="text-base font-extrabold text-emerald-400">₹{paidSoFar.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-wider mb-0.5">Remaining</p>
                        <p className={`text-base font-extrabold ${remaining > 0 ? "text-warning" : "text-emerald-400"}`}>₹{remaining.toLocaleString()}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted uppercase tracking-wider mb-0.5">Status</p>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          sub.payment_status === "paid" ? "bg-success/20 text-success border border-success/30" :
                          sub.payment_status === "partial" ? "bg-warning/20 text-warning border border-warning/30" :
                          "bg-muted/10 text-muted border border-white/10"
                        }`}>{sub.payment_status}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div>
                <p className="text-xs font-bold text-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <span>🕐</span> <span>Payment History</span>
                  {installmentsLoading && <span className="text-[10px] text-primary-light animate-pulse ml-1">Loading...</span>}
                </p>
                {installments.length === 0 && !installmentsLoading ? (
                  <div className="text-xs text-muted/50 italic text-center py-4 border border-dashed border-white/10 rounded-xl">
                    No installments recorded yet — add one below
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {installments.map((inst, i) => {
                      const modeIcon = { Cash: "💵", UPI: "📱", Card: "💳", "Bank Transfer": "🏦", "Split (Cash + Online)": "🔀", Online: "🌐" };
                      return (
                        <div key={inst.installment_id} className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20">
                          <div className="flex items-center gap-2.5">
                            <div className="w-6 h-6 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-[10px] font-bold text-emerald-300">
                              {installments.length - i}
                            </div>
                            <div>
                              <p className="text-xs font-bold text-foreground">₹{(inst.amount || 0).toLocaleString()}</p>
                              {inst.notes && <p className="text-[10px] text-muted">{inst.notes}</p>}
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/5 text-[10px] font-semibold text-foreground">
                              {modeIcon[inst.payment_mode] || "💰"} {inst.payment_mode}
                            </span>
                            <p className="text-[10px] text-muted mt-0.5">
                              {inst.paid_at ? new Date(inst.paid_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : ""}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {(() => {
                const sub = subs.find(s => s.sub_id === paymentModalSub.sub_id) || paymentModalSub;
                const remaining = Math.max(0, (sub.amount || 0) - (sub.paid_amount || 0));
                const isSplit = payForm.payment_mode === "Split (Cash + Online)";
                return (
                  <div className="bg-surface/60 p-4 rounded-2xl border border-emerald-500/20 space-y-3">
                    <p className="text-xs font-bold text-emerald-300 uppercase tracking-wider flex items-center justify-between">
                      <span>➕ Add New Payment</span>
                      {remaining > 0 && (
                        <button type="button" onClick={() => setPayForm({ ...payForm, amount: String(remaining), payment_mode: "Cash" })}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold hover:bg-emerald-500/25 transition-colors">
                          ⚡ Pay Full Remaining ₹{remaining.toLocaleString()}
                        </button>
                      )}
                    </p>
                    <div>
                      <label className="block text-[11px] text-muted mb-1 font-semibold">Payment Mode</label>
                      <select value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value, amount: "", cash_amount: "", online_amount: "" })}
                        className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-emerald-500 font-semibold">
                        <option value="Cash">💵 Cash</option>
                        <option value="UPI">📱 UPI</option>
                        <option value="Card">💳 Credit / Debit Card</option>
                        <option value="Bank Transfer">🏦 Bank Transfer</option>
                        <option value="Online">🌐 Online Gateway</option>
                        <option value="Split (Cash + Online)">🔀 Split (Cash + Online)</option>
                      </select>
                    </div>
                    {isSplit ? (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] text-muted mb-1 font-semibold">💵 Cash (₹)</label>
                          <input type="number" step="0.01" min="0" value={payForm.cash_amount} onChange={(e) => setPayForm({ ...payForm, cash_amount: e.target.value })} placeholder="0.00" className="w-full px-3 py-2 rounded-lg bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-emerald-500" />
                        </div>
                        <div>
                          <label className="block text-[11px] text-muted mb-1 font-semibold">🌐 Online (₹)</label>
                          <input type="number" step="0.01" min="0" value={payForm.online_amount} onChange={(e) => setPayForm({ ...payForm, online_amount: e.target.value })} placeholder="0.00" className="w-full px-3 py-2 rounded-lg bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-emerald-500" />
                        </div>
                        <div className="col-span-2">
                          <label className="block text-[11px] text-muted mb-1 font-semibold">📱 Online Method</label>
                          <select value={payForm.online_mode} onChange={(e) => setPayForm({ ...payForm, online_mode: e.target.value })} className="w-full px-3 py-2 rounded-lg bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-emerald-500">
                            <option value="UPI">📱 UPI</option>
                            <option value="Card">💳 Card</option>
                            <option value="Bank Transfer">🏦 Bank Transfer</option>
                            <option value="Online Gateway">🌐 Gateway</option>
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] text-muted mb-1 font-semibold">Amount (₹)</label>
                        <input type="number" step="0.01" min="0" value={payForm.amount}
                          onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                          placeholder={remaining > 0 ? `e.g. ${remaining} (remaining balance)` : "Amount for this installment"}
                          className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-emerald-500 font-semibold" />
                      </div>
                    )}
                    {(() => {
                      const thisAmount = isSplit ? (parseFloat(payForm.cash_amount) || 0) + (parseFloat(payForm.online_amount) || 0) : parseFloat(payForm.amount) || 0;
                      const sub2 = subs.find(s => s.sub_id === paymentModalSub.sub_id) || paymentModalSub;
                      const newTotal = (sub2.paid_amount || 0) + thisAmount;
                      const newRemaining = Math.max(0, (sub2.amount || 0) - newTotal);
                      if (thisAmount <= 0) return null;
                      return (
                        <div className="flex justify-between text-xs font-semibold px-1">
                          <span className="text-muted">After this: Paid <span className="text-emerald-400">₹{newTotal.toLocaleString()}</span></span>
                          <span className="text-muted">Remaining <span className={newRemaining > 0 ? "text-warning" : "text-emerald-400"}>₹{newRemaining.toLocaleString()}</span></span>
                        </div>
                      );
                    })()}
                    <div>
                      <label className="block text-[11px] text-muted mb-1 font-semibold">Note (optional)</label>
                      <input type="text" value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                        placeholder="e.g. Cash received at front desk"
                        className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-xs focus:outline-none focus:border-emerald-500" />
                    </div>
                    {(() => {
                      const sub2 = subs.find(s => s.sub_id === paymentModalSub.sub_id) || paymentModalSub;
                      const thisAmount = isSplit ? (parseFloat(payForm.cash_amount) || 0) + (parseFloat(payForm.online_amount) || 0) : parseFloat(payForm.amount) || 0;
                      const newRemaining = Math.max(0, (sub2.amount || 0) - (sub2.paid_amount || 0) - thisAmount);
                      if (newRemaining <= 0) return null;
                      return (
                        <div className="flex items-center gap-3 pt-1 border-t border-white/5">
                          <label className="text-[11px] font-bold text-warning whitespace-nowrap">📅 Promised by:</label>
                          <input type="date" style={{ colorScheme: "dark" }} onClick={(e) => e.target.showPicker && e.target.showPicker()}
                            value={payForm.due_date} onChange={(e) => setPayForm({ ...payForm, due_date: e.target.value })}
                            className="flex-1 px-3 py-1.5 rounded-lg bg-surface border border-warning/40 text-warning font-semibold text-xs focus:outline-none cursor-pointer" />
                        </div>
                      );
                    })()}
                    <button type="button" onClick={handleAddInstallment}
                      className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-black font-extrabold text-sm shadow-lg shadow-emerald-500/20 hover:opacity-95 transition-opacity flex items-center justify-center gap-1.5">
                      <span>✅</span> <span>Record This Payment</span>
                    </button>
                  </div>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/10 flex-shrink-0">
              <button type="button" onClick={() => { setPaymentModalSub(null); loadData(); }}
                className="px-5 py-2.5 rounded-xl glass text-sm font-medium text-muted hover:text-foreground transition-colors">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showRegisterModal && (
        <QuickRegisterMemberModal
          gymId={gymId}
          initialPhone={phoneQuery}
          members={members}
          mode="api"
          onClose={() => setShowRegisterModal(false)}
          onSuccess={(created) => {
            setMembers((prev) => [...prev, created]);
            setForm((prev) => ({ ...prev, member_id: created.member_id }));
            setPhoneLookupMessage(`✓ Registered & Linked: ${created.name} (${created.phone})`);
            setShowRegisterModal(false);
          }}
        />
      )}

      {showBulkUpload && (
        <BulkUploadModal
          gymId={gymId}
          members={members}
          plans={planPresets}
          onClose={() => setShowBulkUpload(false)}
          onImported={loadData}
        />
      )}
    </div>
  );
}