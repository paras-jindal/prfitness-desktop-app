"use client";

import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect } from "react";
import Link from "next/link";
import { gymApi } from "@/lib/api";
import ExportButtons from "@/components/ExportButtons";
import { exportToCsv, exportToExcel } from "@/lib/export";

export default function InsightsPage() {
  const gymId = DEFAULT_GYM_ID;
  const [subs, setSubs] = useState([]);
  const [members, setMembers] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState(new Date().toISOString().slice(0, 7)); // e.g. "2026-07" or "2026" or "all"

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      gymApi.listSubscriptions(gymId),
      gymApi.listMembers(gymId),
      gymApi.listTrainers(gymId).catch(() => []),
      gymApi.listClasses(gymId).catch(() => []),
      gymApi.listExpenses(gymId).catch(() => []),
    ])
      .then(([subList, memberList, trainerList, classList, expList]) => {
        if (!cancelled) {
          setSubs(subList);
          setMembers(memberList);
          setTrainers(trainerList);
          setClasses(classList);
          setExpenses(expList);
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

  // Filter subscriptions by selected period (supports YYYY, YYYY-MM, YYYY-MM-DD, or "all")
  const periodSubs = subs.filter((s) => {
    if (selectedPeriod === "all" || !selectedPeriod) return true;
    const sDate = s.start_date || "";
    const pDate = s.paid_date || "";
    const eDate = s.expiry_date || "";
    return sDate.startsWith(selectedPeriod) || pDate.startsWith(selectedPeriod) || eDate.startsWith(selectedPeriod);
  });

  // Filter members acquired in this period
  const periodMembers = members.filter((m) => {
    if (selectedPeriod === "all" || !selectedPeriod) return true;
    return m.join_date && m.join_date.startsWith(selectedPeriod);
  });

  // Revenue Metrics
  const paidSubs = periodSubs.filter((s) => s.payment_status === "paid");
  const pendingSubs = periodSubs.filter((s) => s.payment_status === "pending");
  const overdueSubs = periodSubs.filter((s) => s.payment_status === "overdue");

  const totalCollected = paidSubs.reduce((a, s) => a + s.amount, 0);
  const totalPending = pendingSubs.reduce((a, s) => a + s.amount, 0);
  const totalOverdue = overdueSubs.reduce((a, s) => a + s.amount, 0);
  const totalExpected = totalCollected + totalPending + totalOverdue;
  const collectionRate = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0;

  // ARPU
  const activeMembers = members.filter((m) => m.status === "active");
  const arpu = activeMembers.length > 0 ? Math.round(totalCollected / activeMembers.length) : 0;

  // Expenses & Cashflow Metrics
  const periodExpenses = expenses.filter((e) => {
    if (selectedPeriod === "all" || !selectedPeriod) return true;
    const eDate = e.date || "";
    return eDate.startsWith(selectedPeriod);
  });
  const totalPeriodExpenses = periodExpenses.reduce((a, e) => a + (e.amount || 0), 0);
  const netProfit = totalCollected - totalPeriodExpenses;
  const profitMargin = totalCollected > 0 ? Math.round((netProfit / totalCollected) * 100) : 0;

  // Expense Category Breakdown
  const expenseCategories = ["Trainer Fee", "Electricity Bill", "Water Bill", "Maid / Staff Salary", "Equipment Maintenance", "Rent", "Other"];
  const expCatColors = {
    "Trainer Fee": "from-red-500 to-rose-600 bg-red-500",
    "Electricity Bill": "from-amber-500 to-yellow-600 bg-amber-500",
    "Water Bill": "from-blue-500 to-cyan-600 bg-blue-500",
    "Maid / Staff Salary": "from-purple-500 to-indigo-600 bg-purple-500",
    "Equipment Maintenance": "from-orange-500 to-amber-600 bg-orange-500",
    "Rent": "from-pink-500 to-rose-600 bg-pink-500",
    "Other": "from-gray-500 to-slate-600 bg-gray-500",
  };
  const expCatIcons = {
    "Trainer Fee": "🏋️‍♂️",
    "Electricity Bill": "⚡",
    "Water Bill": "💧",
    "Maid / Staff Salary": "🧹",
    "Equipment Maintenance": "🛠️",
    "Rent": "🏢",
    "Other": "📝",
  };
  const expBreakdown = expenseCategories.map((cat) => {
    const catExps = periodExpenses.filter((e) => (e.category || "Other") === cat);
    const amount = catExps.reduce((a, e) => a + (e.amount || 0), 0);
    const percentage = totalPeriodExpenses > 0 ? Math.round((amount / totalPeriodExpenses) * 100) : 0;
    return { category: cat, count: catExps.length, amount, percentage };
  }).filter((c) => c.amount > 0 || selectedPeriod === "all");

  // 1. Generate 6-Month Trend Graph Data
  const getLast6Months = () => {
    const list = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      list.push(`${yyyy}-${mm}`);
    }
    return list;
  };
  const last6Months = getLast6Months();

  const trendData = last6Months.map((monthStr) => {
    const mSubs = subs.filter((s) => {
      const pMonth = s.paid_date ? s.paid_date.slice(0, 7) : (s.start_date ? s.start_date.slice(0, 7) : "");
      return pMonth === monthStr && s.payment_status === "paid";
    });
    const rev = mSubs.reduce((a, s) => a + s.amount, 0);
    const mExps = expenses.filter((e) => (e.date || "").startsWith(monthStr));
    const exp = mExps.reduce((a, e) => a + (e.amount || 0), 0);
    const [y, m] = monthStr.split("-");
    const label = new Date(parseInt(y), parseInt(m) - 1).toLocaleDateString("en-US", { month: "short" });
    return { month: monthStr, label, revenue: rev, expense: exp, profit: rev - exp, count: mSubs.length };
  });
  const maxTrendVal = Math.max(...trendData.map((d) => Math.max(d.revenue, d.expense)), 10000);

  // Mode of payment breakdown
  const paymentModes = ["Cash", "UPI", "Card", "Bank Transfer", "Online"];
  const modeColors = {
    Cash: "from-green-500 to-emerald-600 bg-emerald-500",
    UPI: "from-blue-500 to-cyan-600 bg-cyan-500",
    Card: "from-purple-500 to-indigo-600 bg-indigo-500",
    "Bank Transfer": "from-amber-500 to-orange-600 bg-amber-500",
    Online: "from-pink-500 to-rose-600 bg-rose-500",
  };
  const modeBreakdown = paymentModes.map((mode) => {
    const modeSubs = paidSubs.filter((s) => (s.payment_mode || "Cash") === mode);
    const amount = modeSubs.reduce((a, s) => a + s.amount, 0);
    const percentage = totalCollected > 0 ? Math.round((amount / totalCollected) * 100) : 0;
    return { mode, count: modeSubs.length, amount, percentage };
  }).filter((m) => m.amount > 0 || selectedPeriod === "all");

  // Plan popularity breakdown
  const planMap = {};
  periodSubs.forEach((s) => {
    const name = s.plan_name || "Custom Plan";
    if (!planMap[name]) planMap[name] = { count: 0, revenue: 0 };
    planMap[name].count += 1;
    if (s.payment_status === "paid") planMap[name].revenue += s.amount;
  });
  const planList = Object.entries(planMap).map(([name, data]) => ({
    name,
    count: data.count,
    revenue: data.revenue,
    percentage: periodSubs.length > 0 ? Math.round((data.count / periodSubs.length) * 100) : 0,
  })).sort((a, b) => b.revenue - a.revenue);
  const maxPlanRev = Math.max(...planList.map((p) => p.revenue), 5000);

  // Format period name for display
  const getPeriodDisplayName = (val) => {
    if (val === "all" || !val) return "All-Time Aggregate";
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
    } catch {
      return val;
    }
    return val;
  };

  const modeIcons = {
    Cash: "💵",
    Card: "💳",
    UPI: "📱",
    "Bank Transfer": "🏦",
    Online: "🌐",
  };

  return (
    <div className="print:bg-white print:text-black print:p-0">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 print:mb-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="PR Fitness Club" className="w-12 h-12 object-contain flex-shrink-0 hidden print:block" />
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-3xl font-bold print:text-2xl">📈 Business Insights & Graphs</h1>
              <span className="px-3 py-1 rounded-full bg-primary/20 text-primary-light border border-primary/30 text-xs font-semibold uppercase tracking-wider print:bg-gray-200 print:text-black">
                📊 {getPeriodDisplayName(selectedPeriod)}
              </span>
            </div>
            <p className="text-muted print:text-gray-600">Executive financial intelligence, visual analytics graphs, and period-scoped reporting</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap print:hidden">
          <ExportButtons
            label="Export executive report"
            onExportCsv={() =>
              exportToCsv({
                label: `executive_summary_${selectedPeriod || "all"}`,
                columns: [
                  { key: "metric", header: "Metric" },
                  { key: "value", header: "Value" },
                ],
                rows: [
                  { metric: "Period", value: getPeriodDisplayName(selectedPeriod) },
                  { metric: "Total Members", value: members.length },
                  { metric: "New Members in Period", value: periodMembers.length },
                  { metric: "Collected Revenue (INR)", value: totalCollected },
                  { metric: "Pending Revenue (INR)", value: totalPending },
                  { metric: "Overdue Revenue (INR)", value: totalOverdue },
                  { metric: "Collection Rate (%)", value: collectionRate },
                  { metric: "Total Expenses (INR)", value: totalPeriodExpenses },
                  { metric: "Net Profit / Cashflow (INR)", value: totalCollected - totalPeriodExpenses },
                  { metric: "Total Trainers", value: trainers.length },
                  { metric: "Total Classes", value: classes.length },
                ],
              })
            }
            onExportExcel={() =>
              exportToExcel({
                label: `executive_report_${selectedPeriod || "all"}`,
                sheets: [
                  {
                    name: "Summary",
                    columns: [
                      { key: "metric", header: "Metric", width: 30 },
                      { key: "value", header: "Value", width: 22 },
                    ],
                    rows: [
                      { metric: "Period", value: getPeriodDisplayName(selectedPeriod) },
                      { metric: "Total Members", value: members.length },
                      { metric: "New Members in Period", value: periodMembers.length },
                      { metric: "Collected Revenue (₹)", value: totalCollected },
                      { metric: "Pending Revenue (₹)", value: totalPending },
                      { metric: "Overdue Revenue (₹)", value: totalOverdue },
                      { metric: "Collection Rate (%)", value: collectionRate },
                      { metric: "Total Expenses (₹)", value: totalPeriodExpenses },
                      { metric: "Net Profit / Cashflow (₹)", value: totalCollected - totalPeriodExpenses },
                      { metric: "Total Trainers", value: trainers.length },
                      { metric: "Total Classes", value: classes.length },
                    ],
                  },
                  {
                    name: "Members",
                    columns: [
                      { key: "name", header: "Name", width: 22 },
                      { key: "phone", header: "Phone", width: 16 },
                      { key: "status", header: "Status", width: 12 },
                      { key: "lead_source", header: "Lead Source", width: 14 },
                      { key: "join_date", header: "Joined", width: 13, format: (m) => (m.join_date || "").slice(0, 10) },
                    ],
                    rows: periodMembers,
                  },
                  {
                    name: "Subscriptions",
                    columns: [
                      { key: "member_name", header: "Member", width: 22 },
                      { key: "plan_name", header: "Plan", width: 18 },
                      { key: "amount", header: "Amount (₹)", width: 14 },
                      { key: "paid_amount", header: "Paid (₹)", width: 14 },
                      { key: "payment_status", header: "Status", width: 12 },
                      { key: "start_date", header: "Start", width: 13, format: (s) => (s.start_date || "").slice(0, 10) },
                      { key: "expiry_date", header: "Expiry", width: 13, format: (s) => (s.expiry_date || "").slice(0, 10) },
                    ],
                    rows: periodSubs,
                  },
                  {
                    name: "Expenses",
                    columns: [
                      { key: "date", header: "Date", width: 13 },
                      { key: "category", header: "Category", width: 20 },
                      { key: "title", header: "Title", width: 26 },
                      { key: "amount", header: "Amount (₹)", width: 14 },
                      { key: "payment_mode", header: "Mode", width: 14 },
                    ],
                    rows: periodExpenses,
                  },
                ],
              })
            }
          />
          <button
            onClick={() => window.print()}
            className="px-5 py-2.5 rounded-xl bg-accent/20 hover:bg-accent/30 text-accent border border-accent/30 font-medium text-sm transition-all flex items-center gap-2 shadow-lg shadow-accent/10"
          >
            <span>🖨️</span> <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Calendar Scope Bar: Current Month, Current Year, All-Time + Interactive Dropdown & Date Picker (NO TEXT BOX) */}
      <div className="glass rounded-3xl p-5 mb-8 border border-white/10 flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-gradient-to-r from-primary/10 via-surface-light to-accent/10 shadow-xl print:hidden">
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

      {loading ? (
        <div className="p-16 text-center text-muted glass rounded-3xl border border-white/5">Generating visual graphs and intelligence reports...</div>
      ) : (
        <div className="space-y-8 animate-fade-in">
          
          {/* SECTION 1: FINANCIAL OVERVIEW CARDS */}
          <div>
            <h2 className="text-lg font-bold mb-4 text-primary-light flex items-center gap-2 print:text-black">
              <span>💰</span> <span>Revenue & Financial Summary — {getPeriodDisplayName(selectedPeriod)}</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-5 stagger">
              <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-success/10 to-transparent print:border-gray-300 print:bg-white shadow-md">
                <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider print:text-gray-500">Total Collected</p>
                <p className="text-2xl font-black text-success print:text-black">₹{totalCollected.toLocaleString()}</p>
                <div className="mt-2 text-[11px] text-muted flex items-center justify-between">
                  <span>{paidSubs.length} invoice(s)</span>
                  <span className="text-success font-semibold">{collectionRate}% collected</span>
                </div>
              </div>

              <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-red-500/10 to-transparent print:border-gray-300 print:bg-white shadow-md relative group">
                <div className="flex justify-between items-center mb-1">
                  <p className="text-xs font-semibold text-muted uppercase tracking-wider print:text-gray-500">Adhoc Expenses</p>
                  <Link href="/expenses/" className="text-[10px] text-red-400 font-bold hover:underline print:hidden">Manage →</Link>
                </div>
                <p className="text-2xl font-black text-red-400 print:text-black">₹{totalPeriodExpenses.toLocaleString()}</p>
                <div className="mt-2 text-[11px] text-muted">
                  <span>{periodExpenses.length} expense record(s)</span>
                </div>
              </div>

              <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-emerald-500/10 to-transparent print:border-gray-300 print:bg-white shadow-md">
                <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider print:text-gray-500">Net Cashflow / Profit</p>
                <p className={`text-2xl font-black print:text-black ${netProfit >= 0 ? "text-emerald-400" : "text-orange-400"}`}>₹{netProfit.toLocaleString()}</p>
                <div className="mt-2 text-[11px] text-muted flex items-center justify-between">
                  <span>Margin: {profitMargin}%</span>
                  <span className={netProfit >= 0 ? "text-emerald-400" : "text-orange-400"}>{netProfit >= 0 ? "Surplus 📈" : "Deficit 📉"}</span>
                </div>
              </div>

              <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-warning/10 to-transparent print:border-gray-300 print:bg-white shadow-md">
                <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider print:text-gray-500">Pending Dues</p>
                <p className="text-2xl font-black text-warning print:text-black">₹{totalPending.toLocaleString()}</p>
                <div className="mt-2 text-[11px] text-muted">
                  <span>{pendingSubs.length} pending invoice(s)</span>
                </div>
              </div>

              <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-danger/10 to-transparent print:border-gray-300 print:bg-white shadow-md">
                <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider print:text-gray-500">Overdue Payments</p>
                <p className="text-2xl font-black text-danger print:text-black">₹{totalOverdue.toLocaleString()}</p>
                <div className="mt-2 text-[11px] text-muted">
                  <span>{overdueSubs.length} overdue plan(s)</span>
                </div>
              </div>

              <div className="glass rounded-2xl p-5 border border-white/5 bg-gradient-to-br from-primary/10 to-transparent print:border-gray-300 print:bg-white shadow-md">
                <p className="text-xs font-semibold text-muted mb-1 uppercase tracking-wider print:text-gray-500">ARPU (Avg / Member)</p>
                <p className="text-2xl font-black text-primary-light print:text-black">₹{arpu.toLocaleString()}</p>
                <div className="mt-2 text-[11px] text-muted">
                  <span>{activeMembers.length} active member(s)</span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: VISUAL GRAPHS & CHARTS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            
            {/* GRAPH 1: 6-Month Revenue vs Expense Trend Chart */}
            <div className="glass rounded-3xl p-6 border border-white/10 flex flex-col justify-between print:border-gray-300 print:bg-white shadow-xl">
              <div>
                <h3 className="font-bold text-lg mb-1 flex items-center justify-between text-foreground print:text-black">
                  <span>📊 6-Month Revenue vs Expense Graph</span>
                  <div className="flex items-center gap-3 text-[11px] font-medium">
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-success" /> Collections</span>
                    <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Expenses</span>
                  </div>
                </h3>
                <p className="text-xs text-muted mb-6">Monthly collections vs overhead expenditures over the past half year</p>

                {/* Bar Graph Area */}
                <div className="h-56 flex items-end justify-between gap-2 pt-6 pb-2 px-1 border-b border-white/10 relative">
                  {trendData.map((d) => {
                    const revHeightPct = Math.round((d.revenue / maxTrendVal) * 100);
                    const expHeightPct = Math.round((d.expense / maxTrendVal) * 100);
                    const isCurrent = d.month === selectedPeriod || (selectedPeriod === "all" && d.month === new Date().toISOString().slice(0, 7));
                    return (
                      <div key={d.month} className="flex-1 flex flex-col items-center gap-1.5 group h-full justify-end">
                        <div className="text-[9px] font-bold text-muted group-hover:text-foreground transition-colors text-center">
                          ₹{d.revenue > 0 ? (d.revenue / 1000).toFixed(1) + "k" : "0"} / <span className="text-red-400">₹{d.expense > 0 ? (d.expense / 1000).toFixed(1) + "k" : "0"}</span>
                        </div>
                        <div className="w-full flex items-end justify-center gap-1 h-40 bg-white/5 rounded-t-xl p-1">
                          {/* Revenue Bar */}
                          <div
                            className={`w-3.5 transition-all duration-700 rounded-t-lg ${
                              isCurrent
                                ? "bg-gradient-to-t from-success to-emerald-400 shadow-md shadow-success/30"
                                : "bg-gradient-to-t from-success/40 to-success/70 group-hover:from-success/70 group-hover:to-success"
                            }`}
                            style={{ height: `${Math.max(revHeightPct, 6)}%` }}
                            title={`Revenue: ₹${d.revenue.toLocaleString()}`}
                          />
                          {/* Expense Bar */}
                          <div
                            className={`w-3.5 transition-all duration-700 rounded-t-lg ${
                              isCurrent
                                ? "bg-gradient-to-t from-red-600 to-rose-400 shadow-md shadow-red-500/30"
                                : "bg-gradient-to-t from-red-500/40 to-red-500/70 group-hover:from-red-500/70 group-hover:to-red-500"
                            }`}
                            style={{ height: `${Math.max(expHeightPct, 6)}%` }}
                            title={`Expense: ₹${d.expense.toLocaleString()}`}
                          />
                        </div>
                        <span className={`text-[11px] font-semibold ${isCurrent ? "text-primary-light font-bold" : "text-muted"}`}>
                          {d.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="mt-4 text-xs text-muted flex items-center justify-between">
                <span>Peak Revenue: ₹{Math.max(...trendData.map(d => d.revenue)).toLocaleString()}</span>
                <span>Avg Monthly Expense: ₹{Math.round(trendData.reduce((a, b) => a + b.expense, 0) / 6).toLocaleString()}</span>
              </div>
            </div>

            {/* GRAPH 2: Plan Popularity Horizontal Bar Graph */}
            <div className="glass rounded-3xl p-6 border border-white/10 flex flex-col justify-between print:border-gray-300 print:bg-white shadow-xl">
              <div>
                <h3 className="font-bold text-lg mb-1 flex items-center justify-between text-foreground print:text-black">
                  <span>🏆 Plan Popularity & Revenue Graph</span>
                  <span className="text-xs font-normal text-muted bg-white/5 px-2.5 py-1 rounded-lg">Plan Distribution</span>
                </h3>
                <p className="text-xs text-muted mb-6">Visual comparison of revenue generated by membership tiers</p>

                {planList.length === 0 ? (
                  <div className="p-8 text-center text-muted text-sm">No subscription plans recorded for this period.</div>
                ) : (
                  <div className="space-y-5">
                    {planList.map((plan) => {
                      const widthPct = Math.round((plan.revenue / maxPlanRev) * 100);
                      return (
                        <div key={plan.name} className="space-y-1.5">
                          <div className="flex items-center justify-between text-sm font-semibold">
                            <span className="text-foreground flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full bg-primary" />
                              <span>{plan.name}</span>
                              <span className="text-xs font-normal text-muted">({plan.count} members)</span>
                            </span>
                            <span className="text-success font-bold">₹{plan.revenue.toLocaleString()}</span>
                          </div>
                          {/* Horizontal Bar */}
                          <div className="w-full h-3 rounded-full bg-white/5 overflow-hidden p-0.5 border border-white/5">
                            <div
                              className="h-full bg-gradient-to-r from-primary via-accent to-success rounded-full transition-all duration-700 shadow"
                              style={{ width: `${Math.max(widthPct, 6)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="mt-6 pt-4 border-t border-white/5 text-xs text-muted flex items-center justify-between">
                <span>Top Revenue Plan: <strong className="text-foreground">{planList[0]?.name || "None"}</strong></span>
                <span>Total Active Tiers: {planList.length}</span>
              </div>
            </div>

          </div>

          {/* SECTION 3: MODE OF PAYMENT STACKED GRAPH */}
          <div className="glass rounded-3xl p-6 border border-white/10 print:border-gray-300 print:bg-white shadow-xl">
            <h3 className="font-bold text-lg mb-1 flex items-center justify-between text-foreground print:text-black">
              <span>💳 Mode of Payment Distribution Graph</span>
              <span className="text-xs font-normal text-muted">Collection Methods</span>
            </h3>
            <p className="text-xs text-muted mb-6">Proportion of digital payments vs traditional cash collections</p>

            {/* Visual Stacked Proportional Bar Graph */}
            {modeBreakdown.length > 0 && (
              <div className="mb-6">
                <div className="w-full h-8 rounded-2xl bg-white/5 overflow-hidden flex p-1 border border-white/10 gap-1 shadow-inner">
                  {modeBreakdown.map((item) => (
                    <div
                      key={item.mode}
                      className={`h-full rounded-xl transition-all duration-700 flex items-center justify-center text-[10px] font-black text-white px-1 overflow-hidden bg-gradient-to-r ${modeColors[item.mode] || "bg-primary"}`}
                      style={{ width: `${Math.max(item.percentage, 5)}%` }}
                      title={`${item.mode}: ₹${item.amount.toLocaleString()} (${item.percentage}%)`}
                    >
                      {item.percentage > 8 && <span>{modeIcons[item.mode]} {item.percentage}%</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Mode Details Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {modeBreakdown.map((item) => (
                <div key={item.mode} className="p-4 rounded-2xl bg-surface-light/40 border border-white/5 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xl">{modeIcons[item.mode] || "💵"}</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-white/5 text-foreground">{item.percentage}%</span>
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-foreground">{item.mode}</h4>
                    <p className="text-lg font-black text-success mt-0.5">₹{item.amount.toLocaleString()}</p>
                    <p className="text-[11px] text-muted">{item.count} transaction(s)</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 3.5: ADHOC EXPENSE BREAKDOWN BY CATEGORY */}
          <div className="glass rounded-3xl p-6 border border-red-500/20 bg-gradient-to-br from-red-500/5 via-surface-light to-transparent print:border-gray-300 print:bg-white shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="font-bold text-lg mb-1 flex items-center gap-2 text-foreground print:text-black">
                  <span>💸 Adhoc Expense Breakdown Graph</span>
                  <span className="text-xs font-normal text-red-400 bg-red-500/10 border border-red-500/20 px-2.5 py-1 rounded-lg print:hidden">Overhead Distribution</span>
                </h3>
                <p className="text-xs text-muted">Categorical breakdown of gym expenditures (trainer salaries, utilities, rent, and maintenance)</p>
              </div>
              <Link
                href="/expenses/"
                className="px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 text-xs font-bold transition-all hover:scale-105 flex items-center gap-1 w-fit print:hidden"
              >
                <span>Manage Expenses</span> <span>→</span>
              </Link>
            </div>

            {/* Visual Stacked Proportional Bar Graph */}
            {expBreakdown.length === 0 ? (
              <div className="p-8 text-center text-muted text-sm glass rounded-2xl border border-white/5">
                No adhoc expenses recorded for this period ({getPeriodDisplayName(selectedPeriod)}). Click &ldquo;Manage Expenses&rdquo; to log bills or salaries.
              </div>
            ) : (
              <>
                <div className="mb-6">
                  <div className="w-full h-8 rounded-2xl bg-white/5 overflow-hidden flex p-1 border border-white/10 gap-1 shadow-inner">
                    {expBreakdown.map((item) => (
                      <div
                        key={item.category}
                        className={`h-full rounded-xl transition-all duration-700 flex items-center justify-center text-[10px] font-black text-white px-1 overflow-hidden bg-gradient-to-r ${expCatColors[item.category] || "from-red-500 to-rose-600 bg-red-500"}`}
                        style={{ width: `${Math.max(item.percentage, 5)}%` }}
                        title={`${item.category}: ₹${item.amount.toLocaleString()} (${item.percentage}%)`}
                      >
                        {item.percentage > 8 && <span>{expCatIcons[item.category] || "💸"} {item.percentage}%</span>}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Expense Details Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {expBreakdown.map((item) => (
                    <div key={item.category} className="p-4 rounded-2xl bg-surface/50 border border-white/5 hover:border-red-500/20 transition-all flex flex-col justify-between">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xl">{expCatIcons[item.category] || "💸"}</span>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-red-500/10 text-red-400 border border-red-500/20">{item.percentage}%</span>
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-foreground truncate">{item.category}</h4>
                        <p className="text-lg font-black text-red-400 mt-0.5">₹{item.amount.toLocaleString()}</p>
                        <p className="text-[11px] text-muted">{item.count} expense record(s)</p>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* SECTION 4: MEMBERSHIP & OPERATIONAL INTEL */}
          <div className="glass rounded-3xl p-6 border border-white/10 print:border-gray-300 print:bg-white shadow-xl">
            <h3 className="font-bold text-lg mb-4 flex items-center gap-2 text-foreground print:text-black">
              <span>👥 Membership Retention & Growth Statistics</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="p-5 rounded-2xl bg-surface-light/30 border border-white/5 print:border-gray-200">
                <span className="text-xs text-muted block mb-1">New Acquired Members ({selectedPeriod === "all" ? "All-Time" : "Period"})</span>
                <span className="text-2xl font-black text-primary-light print:text-black">+{periodMembers.length} Members</span>
                <p className="text-xs text-muted mt-1">Joined during this calendar timeframe</p>
              </div>
              <div className="p-5 rounded-2xl bg-surface-light/30 border border-white/5 print:border-gray-200">
                <span className="text-xs text-muted block mb-1">Active Membership Ratio</span>
                <span className="text-2xl font-black text-success print:text-black">{activeMembers.length} Active</span>
                <p className="text-xs text-muted mt-1">Out of {members.length} total registered directory profiles</p>
              </div>
              <div className="p-5 rounded-2xl bg-surface-light/30 border border-white/5 print:border-gray-200">
                <span className="text-xs text-muted block mb-1">Active Trainers & Faculty</span>
                <span className="text-2xl font-black text-accent print:text-black">{trainers.length} Trainers</span>
                <p className="text-xs text-muted mt-1">Managing {classes.length} scheduled workout classes</p>
              </div>
            </div>
          </div>

          {/* Print Report Footer Note */}
          <div className="text-center text-xs text-muted pt-4 border-t border-white/5 print:block hidden">
            PR Fitness Gym Executive Business Intelligence Report — Printed on {new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}
          </div>

        </div>
      )}
    </div>
  );
}
