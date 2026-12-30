"use client";

import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect, useCallback, useMemo } from "react";
import { gymApi } from "@/lib/api";
import { triggerReferralsExcelDownload } from "@/lib/phone";
import { exportToCsv } from "@/lib/export";
import ReferralField from "@/components/ReferralField";

const TIER_STYLES = {
  Ambassador: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  Champion: "bg-primary/20 text-primary-light border-primary/40",
  Advocate: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
};

const TIER_ICONS = {
  Ambassador: "👑",
  Champion: "🔥",
  Advocate: "🤝",
};

export default function ReferralsPage() {
  const gymId = DEFAULT_GYM_ID;
  const [analytics, setAnalytics] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState("");
  const [sortBy, setSortBy] = useState("business"); // business | count | total | retention
  const [activeTab, setActiveTab] = useState("leaderboard"); // leaderboard | referred | unassigned
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedReferrerKey, setSelectedReferrerKey] = useState("");

  // Assign / Edit Referrer modal
  const [assignTarget, setAssignTarget] = useState(null);
  const [assignForm, setAssignForm] = useState({
    is_referred: true,
    referred_by_member_id: "",
    referred_by_name: "",
    referred_by_phone: "",
  });

  // Log Referral Reward Bonus modal
  const [bonusTarget, setBonusTarget] = useState(null);
  const [bonusForm, setBonusForm] = useState({
    amount: "500",
    payment_mode: "Cash",
    date: new Date().toISOString().split("T")[0],
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [refData, allMembers] = await Promise.all([
        gymApi.getReferralAnalytics(gymId, period || undefined),
        gymApi.listMembers(gymId).catch(() => []),
      ]);
      setAnalytics(refData);
      setMembers(allMembers);
    } catch (e) {
      console.error("Failed to load referral analytics:", e);
    } finally {
      setLoading(false);
    }
  }, [gymId, period]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      gymApi.getReferralAnalytics(gymId, period || undefined),
      gymApi.listMembers(gymId).catch(() => []),
    ])
      .then(([refData, allMembers]) => {
        if (!cancelled) {
          setAnalytics(refData);
          setMembers(allMembers);
        }
      })
      .catch((e) => console.error("Failed to load referral analytics:", e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gymId, period]);

  const sortedLeaderboard = useMemo(() => {
    const list = [...(analytics?.leaderboard || [])];
    list.sort((a, b) => {
      if (sortBy === "count") {
        return b.referral_count - a.referral_count || b.collected_revenue - a.collected_revenue;
      }
      if (sortBy === "total") {
        return b.total_business - a.total_business || b.referral_count - a.referral_count;
      }
      if (sortBy === "retention") {
        return b.retention_rate_pct - a.retention_rate_pct || b.referral_count - a.referral_count;
      }
      return b.collected_revenue - a.collected_revenue || b.referral_count - a.referral_count;
    });
    if (!searchTerm.trim()) return list;
    const q = searchTerm.toLowerCase();
    return list.filter(
      (r) =>
        (r.referrer_name || "").toLowerCase().includes(q) ||
        (r.referrer_phone || "").toLowerCase().includes(q)
    );
  }, [analytics, sortBy, searchTerm]);

  const filteredReferred = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return (analytics?.referred_members || []).filter((m) => {
      if (statusFilter && m.status !== statusFilter) return false;
      if (selectedReferrerKey && m.referrer_key !== selectedReferrerKey) return false;
      if (!q) return true;
      return (
        (m.name || "").toLowerCase().includes(q) ||
        (m.phone || "").toLowerCase().includes(q) ||
        (m.referred_by_name || "").toLowerCase().includes(q) ||
        (m.referred_by_phone || "").toLowerCase().includes(q)
      );
    });
  }, [analytics, searchTerm, statusFilter, selectedReferrerKey]);

  const filteredUnassigned = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = [...(analytics?.unlinked_candidates || [])];
    // Put lead_source === "Friends" first since they likely have an unrecorded referrer
    list.sort((a, b) => {
      const aFriend = a.lead_source === "Friends" ? 0 : 1;
      const bFriend = b.lead_source === "Friends" ? 0 : 1;
      return aFriend - bFriend;
    });
    if (!q) return list;
    return list.filter(
      (m) =>
        (m.name || "").toLowerCase().includes(q) ||
        (m.phone || "").toLowerCase().includes(q)
    );
  }, [analytics, searchTerm]);

  const openAssignModal = (member) => {
    setAssignTarget(member);
    setAssignForm({
      is_referred: true,
      referred_by_member_id: member.referred_by_member_id || "",
      referred_by_name: member.referred_by_name || "",
      referred_by_phone: member.referred_by_phone || "",
    });
  };

  const handleSaveAssign = async (e) => {
    e.preventDefault();
    if (!assignTarget) return;
    setSaving(true);
    try {
      await gymApi.updateMember(gymId, assignTarget.member_id, assignForm);
      setAssignTarget(null);
      await loadData();
    } catch (err) {
      alert("Failed to update referral: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const openBonusModal = (referrer) => {
    setBonusTarget(referrer);
    setBonusForm({
      amount: "500",
      payment_mode: "Cash",
      date: new Date().toISOString().split("T")[0],
      notes: `Referral reward for ${referrer.referral_count} member(s) referred`,
    });
  };

  const handleSaveBonus = async (e) => {
    e.preventDefault();
    if (!bonusTarget) return;
    setSaving(true);
    try {
      await gymApi.createExpense(gymId, {
        category: "Referral Bonus",
        title: `Referral Bonus — ${bonusTarget.referrer_name}`,
        amount: parseFloat(bonusForm.amount || "0"),
        payment_mode: bonusForm.payment_mode,
        date: bonusForm.date,
        notes: bonusForm.notes,
      });
      setBonusTarget(null);
      await loadData();
    } catch (err) {
      alert("Failed to record referral bonus: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const summary = analytics?.summary || {};
  const topByBusiness = summary.top_referrer_by_business;
  const topByCount = summary.top_referrer_by_count;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const currentYear = new Date().toISOString().slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-1 flex items-center gap-2.5">
            <span>🎁</span>
            <span>Referral & Partner Analytics</span>
          </h1>
          <p className="text-muted text-sm">
            Track who brings the most members, collected revenue, retention, and reward payouts
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 p-1 rounded-xl glass border border-white/10 text-xs">
            {[
              { label: "All Time", val: "" },
              { label: "This Year", val: currentYear },
              { label: "This Month", val: currentMonth },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setPeriod(p.val)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                  period === p.val
                    ? "bg-primary text-white shadow-sm"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            type="month"
            aria-label="Filter referrals by month"
            value={period.length === 7 ? period : ""}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-surface-light border border-white/10 text-xs text-foreground focus:outline-none focus:border-primary/50"
          />
          <button
            type="button"
            disabled={!analytics}
            onClick={() =>
              analytics &&
              exportToCsv({
                label: "referrals_leaderboard",
                columns: [
                  { key: "referrer_name", header: "Referrer Name" },
                  { key: "referrer_phone", header: "Phone" },
                  { key: "referrer_type", header: "Type" },
                  { key: "tier", header: "Tier" },
                  { key: "referral_count", header: "Total Referrals" },
                  { key: "active_referrals", header: "Active" },
                  { key: "total_business", header: "Total Business" },
                  { key: "collected_revenue", header: "Collected Revenue" },
                  { key: "pending_amount", header: "Pending Amount" },
                ],
                rows: analytics.leaderboard || [],
              })
            }
            className="px-3 py-2 rounded-xl glass hover:bg-white/10 border border-white/10 text-foreground text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <span>📄</span> <span>CSV</span>
          </button>
          <button
            type="button"
            disabled={!analytics}
            onClick={() => analytics && triggerReferralsExcelDownload(analytics)}
            className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <span>📥</span> <span>Export Referrals (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass rounded-2xl p-5 border border-emerald-500/20">
          <div className="text-xs text-muted font-semibold uppercase tracking-wider mb-1">
            Referred Customers
          </div>
          <div className="text-3xl font-extrabold text-emerald-400">
            {summary.total_referred ?? 0}
          </div>
          <div className="text-xs text-muted mt-1">
            {summary.referral_rate_pct ?? 0}% of {summary.total_members ?? 0} members ·{" "}
            {summary.unique_referrers ?? 0} referrer(s)
          </div>
        </div>

        <div className="glass rounded-2xl p-5 border border-primary/20">
          <div className="text-xs text-muted font-semibold uppercase tracking-wider mb-1">
            Business Generated
          </div>
          <div className="text-3xl font-extrabold text-primary-light">
            ₹{Number(summary.total_collected_revenue || 0).toLocaleString("en-IN")}
          </div>
          <div className="text-xs text-muted mt-1">
            Plan value: ₹{Number(summary.total_business_amount || 0).toLocaleString("en-IN")} · Avg ₹
            {Number(summary.avg_revenue_per_referral || 0).toLocaleString("en-IN")}/member
          </div>
        </div>

        <div className="glass rounded-2xl p-5 border border-cyan-500/20">
          <div className="text-xs text-muted font-semibold uppercase tracking-wider mb-1">
            Active Retention & Net ROI
          </div>
          <div className="text-3xl font-extrabold text-cyan-300">
            {summary.total_referred
              ? Math.round(((summary.active_referred || 0) / summary.total_referred) * 100)
              : 0}
            %
          </div>
          <div className="text-xs text-muted mt-1">
            {summary.active_referred || 0} active · Payouts: ₹
            {Number(summary.total_referral_payouts || 0).toLocaleString("en-IN")}
          </div>
        </div>

        <div className="glass rounded-2xl p-5 border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-transparent">
          <div className="text-xs text-amber-300 font-semibold uppercase tracking-wider mb-1">
            🏆 Top Performers
          </div>
          {topByBusiness ? (
            <div className="space-y-1 text-xs">
              <div className="text-foreground font-bold truncate">
                💰 {topByBusiness.referrer_name} (₹
                {Number(topByBusiness.collected_revenue || 0).toLocaleString("en-IN")})
              </div>
              {topByCount && (
                <div className="text-muted truncate">
                  👥 Most People: <strong className="text-foreground">{topByCount.referrer_name}</strong> (
                  {topByCount.referral_count})
                </div>
              )}
            </div>
          ) : (
            <div className="text-xs text-muted mt-2">No referrals recorded in this period yet.</div>
          )}
        </div>
      </div>

      {/* Tabs + Search + Sort Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {[
            { id: "leaderboard", label: `🏆 Leaderboard (${analytics?.leaderboard?.length || 0})` },
            { id: "referred", label: `👥 Referred Customers (${analytics?.referred_members?.length || 0})` },
            { id: "unassigned", label: `🔗 Unassigned Members (${analytics?.unlinked_candidates?.length || 0})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                activeTab === tab.id
                  ? "bg-primary/20 text-primary-light border-primary/40"
                  : "glass border-white/10 text-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {activeTab === "leaderboard" && (
            <select
              aria-label="Sort leaderboard"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 rounded-xl bg-surface-light border border-white/10 text-xs text-foreground focus:outline-none focus:border-primary/50"
            >
              <option value="business">Sort: Most Business (₹ Collected)</option>
              <option value="count">Sort: Most People Referred</option>
              <option value="total">Sort: Highest Plan Value</option>
              <option value="retention">Sort: Highest Retention</option>
            </select>
          )}
          {activeTab === "referred" && (
            <>
              <select
                aria-label="Filter referred status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-surface-light border border-white/10 text-xs text-foreground"
              >
                <option value="">All Status</option>
                <option value="active">Active</option>
                <option value="frozen">Frozen</option>
                <option value="inactive">Inactive</option>
              </select>
              {selectedReferrerKey && (
                <button
                  type="button"
                  onClick={() => setSelectedReferrerKey("")}
                  className="px-3 py-2 rounded-xl bg-primary/20 text-primary-light text-xs font-semibold"
                >
                  Clear Referrer Filter ✕
                </button>
              )}
            </>
          )}
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="🔍 Search referrer or member..."
            className="px-3.5 py-2 rounded-xl bg-surface-light border border-white/10 text-xs text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50 w-56"
          />
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="glass rounded-2xl p-12 text-center text-muted text-sm">
          Loading referral analytics...
        </div>
      ) : activeTab === "leaderboard" ? (
        sortedLeaderboard.length === 0 ? (
          <div className="glass rounded-2xl p-12 text-center space-y-2 border border-white/10">
            <div className="text-4xl">🎁</div>
            <h3 className="font-bold text-foreground">No Referrals Tracked Yet</h3>
            <p className="text-xs text-muted max-w-md mx-auto">
              Mark &ldquo;Yes, Referred&rdquo; when registering a member, or switch to the Unassigned Members tab to credit existing referrals.
            </p>
          </div>
        ) : (
          <div className="glass rounded-2xl border border-white/10 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-white/5 text-muted border-b border-white/10 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Rank & Referrer</th>
                  <th className="px-4 py-3">Tier</th>
                  <th className="px-4 py-3">People Brought</th>
                  <th className="px-4 py-3">Active / Retention</th>
                  <th className="px-4 py-3">Business (Collected / Plan)</th>
                  <th className="px-4 py-3">Pending</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {sortedLeaderboard.map((ref, idx) => (
                  <tr key={ref.referrer_key} className="hover:bg-white/[0.03] transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center font-bold text-foreground">
                          {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`}
                        </span>
                        <div>
                          <div className="font-bold text-foreground text-sm flex items-center gap-1.5">
                            <span>{ref.referrer_name}</span>
                            <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-medium text-muted">
                              {ref.referrer_type}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted font-mono">
                            {ref.referrer_phone || "No phone"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold ${
                          TIER_STYLES[ref.tier] || TIER_STYLES.Advocate
                        }`}
                      >
                        <span>{TIER_ICONS[ref.tier] || "🤝"}</span>
                        <span>{ref.tier}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-extrabold text-base text-foreground">
                        {ref.referral_count}
                      </div>
                      <div className="text-[11px] text-muted truncate max-w-[180px]">
                        {ref.referred_members.map((m) => m.name).join(", ")}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-cyan-300">
                        {ref.active_referrals}/{ref.referral_count} active
                      </span>
                      <span className="text-muted ml-1">({ref.retention_rate_pct}%)</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-extrabold text-emerald-400 text-sm">
                        ₹{Number(ref.collected_revenue || 0).toLocaleString("en-IN")}
                      </div>
                      <div className="text-[11px] text-muted">
                        Plan: ₹{Number(ref.total_business || 0).toLocaleString("en-IN")}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-warning">
                      ₹{Number(ref.pending_amount || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedReferrerKey(ref.referrer_key);
                          setActiveTab("referred");
                        }}
                        className="px-2.5 py-1.5 rounded-lg glass border border-white/10 hover:border-primary/40 text-xs font-semibold text-primary-light"
                      >
                        View Members
                      </button>
                      <button
                        type="button"
                        onClick={() => openBonusModal(ref)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs font-bold"
                      >
                        💸 Log Bonus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : activeTab === "referred" ? (
        <div className="glass rounded-2xl border border-white/10 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-white/5 text-muted border-b border-white/10 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Referred By</th>
                <th className="px-4 py-3">Plans Purchased</th>
                <th className="px-4 py-3">Business (Collected / Total)</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredReferred.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-4 py-8 text-center text-muted">
                    No referred members match this filter.
                  </td>
                </tr>
              ) : (
                filteredReferred.map((m) => (
                  <tr key={m.member_id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <div className="font-bold text-foreground">{m.name}</div>
                      <div className="text-[11px] text-muted font-mono">{m.phone || "No phone"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          m.status === "active"
                            ? "bg-success/20 text-success"
                            : m.status === "frozen"
                            ? "bg-blue-500/20 text-blue-300"
                            : "bg-danger/20 text-danger"
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-emerald-300">{m.referred_by_name}</div>
                      <div className="text-[11px] text-muted font-mono">
                        {m.referred_by_phone || m.referrer_type}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-primary-light">
                      {m.plans?.length ? m.plans.join(", ") : "No plan yet"}
                    </td>
                    <td className="px-4 py-3 font-bold text-emerald-400">
                      ₹{Number(m.collected_revenue || 0).toLocaleString("en-IN")} / ₹
                      {Number(m.total_business || 0).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openAssignModal(m)}
                        className="px-2.5 py-1 rounded-lg glass border border-white/10 hover:border-emerald-500/40 text-xs font-semibold text-emerald-300"
                      >
                        Edit Referrer
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="glass rounded-2xl border border-white/10 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-white/5 text-muted border-b border-white/10 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Lead Source</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Credit Referrer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredUnassigned.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-4 py-8 text-center text-muted">
                    All members are already linked or none match search.
                  </td>
                </tr>
              ) : (
                filteredUnassigned.map((m) => (
                  <tr key={m.member_id} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-bold text-foreground">{m.name}</td>
                    <td className="px-4 py-3 font-mono text-muted">{m.phone || "—"}</td>
                    <td className="px-4 py-3">
                      {m.lead_source === "Friends" ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                          👥 Friends (Needs Referrer)
                        </span>
                      ) : (
                        <span className="text-muted">{m.lead_source || "Direct"}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{m.status}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openAssignModal(m)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-bold"
                      >
                        🎁 Assign Referrer
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Assign / Edit Referrer Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass max-w-lg w-full rounded-3xl border border-emerald-500/30 p-6 shadow-2xl bg-gradient-to-br from-surface-light to-surface space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-bold text-foreground text-lg">
                  Set Referrer for {assignTarget.name}
                </h3>
                <p className="text-xs text-muted">Link this customer to a member or external partner</p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                className="text-muted hover:text-foreground text-xl"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveAssign} className="space-y-4">
              <ReferralField
                value={assignForm}
                members={members}
                excludeMemberId={assignTarget.member_id}
                onChange={setAssignForm}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="px-4 py-2 rounded-xl glass text-xs text-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black font-bold text-xs disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Referrer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Log Referral Bonus Modal */}
      {bonusTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass max-w-md w-full rounded-3xl border border-amber-500/30 p-6 shadow-2xl bg-gradient-to-br from-surface-light to-surface space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="font-bold text-foreground text-lg">Log Referral Reward Payout</h3>
                <p className="text-xs text-muted">
                  Records a &ldquo;Referral Bonus&rdquo; expense for {bonusTarget.referrer_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBonusTarget(null)}
                className="text-muted hover:text-foreground text-xl"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveBonus} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-muted mb-1 font-semibold">Reward Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={bonusForm.amount}
                    onChange={(e) => setBonusForm({ ...bonusForm, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground"
                  />
                </div>
                <div>
                  <label className="block text-muted mb-1 font-semibold">Payment Mode</label>
                  <select
                    value={bonusForm.payment_mode}
                    onChange={(e) => setBonusForm({ ...bonusForm, payment_mode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-muted mb-1 font-semibold">Payout Date</label>
                <input
                  type="date"
                  value={bonusForm.date}
                  onChange={(e) => setBonusForm({ ...bonusForm, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground"
                />
              </div>
              <div>
                <label className="block text-muted mb-1 font-semibold">Notes</label>
                <input
                  type="text"
                  value={bonusForm.notes}
                  onChange={(e) => setBonusForm({ ...bonusForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBonusTarget(null)}
                  className="px-4 py-2 rounded-xl glass text-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold disabled:opacity-50"
                >
                  {saving ? "Recording..." : "✅ Record Bonus Payout"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
