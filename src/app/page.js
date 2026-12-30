"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { gymApi } from "@/lib/api";
import { DEFAULT_GYM_ID } from "@/lib/gym";

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      gymApi.getDashboard(DEFAULT_GYM_ID),
      gymApi.listExpenses(DEFAULT_GYM_ID).catch(() => []),
    ])
      .then(([dashData, expList]) => {
        setData(dashData);
        setExpenses(expList || []);
      })
      .catch((e) => {
        console.error("Dashboard error:", e);
        setError(e.message || "Failed to load dashboard data.");
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-center text-muted py-20">Loading dashboard...</div>;
  if (error || !data) {
    return (
      <div className="text-center py-20">
        <p className="text-danger font-semibold mb-2">Failed to load dashboard data.</p>
        {error && <p className="text-xs text-muted">{error}</p>}
      </div>
    );
  }

  const totalExpenses = expenses.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const netProfit = (data.total_revenue || 0) - totalExpenses;

  const statCards = [
    { label: "Active Members", value: data.active_members, total: `/ ${data.total_members} total`, icon: "👥", color: "from-primary to-blue-500" },
    { label: "Total Revenue", value: `₹${(data.total_revenue || 0).toLocaleString()}`, sub: "Paid subscriptions", icon: "💰", color: "from-success to-emerald-400" },
    { label: "Adhoc Expenses", value: `₹${totalExpenses.toLocaleString()}`, sub: "Trainer fee, bills & salaries", icon: "💸", color: "from-red-500 to-rose-400" },
    { label: "Net Cashflow / Profit", value: `₹${netProfit.toLocaleString()}`, sub: netProfit >= 0 ? "Positive returns 📈" : "Deficit 📉", icon: "📊", color: netProfit >= 0 ? "from-emerald-600 to-teal-400" : "from-orange-600 to-red-500" },
    { label: "Pending Dues", value: `₹${(data.pending_dues || 0).toLocaleString()}`, sub: "Needs collection", icon: "⚠️", color: "from-warning to-orange-400" },
    { label: "Today's Attendance", value: data.today_attendance, sub: "Check-ins today", icon: "✅", color: "from-accent to-yellow-400" },
  ];

  const breakdown = data.subscription_breakdown || { paid: 0, partial: 0, pending: 0, overdue: 0 };
  const breakdownTotal = breakdown.paid + (breakdown.partial || 0) + breakdown.pending + breakdown.overdue;

  return (
    <div>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold mb-1">Dashboard &amp; Financial Overview</h1>
          <p className="text-muted">PR Fitness Gym — real-time performance, attendance trends, and profitability</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/members/"
            className="px-4 py-2 rounded-xl bg-primary/20 hover:bg-primary/30 text-primary-light border border-primary/30 text-xs font-semibold transition-all"
          >
            + Members
          </Link>
          <Link
            href="/attendance/"
            className="px-4 py-2 rounded-xl bg-success/15 hover:bg-success/25 text-success border border-success/30 text-xs font-semibold transition-all"
          >
            Check-In
          </Link>
        </div>
      </div>

      {/* Welcoming First-Run Guide for New Gym Setup */}
      {data.total_members === 0 && (
        <div className="glass rounded-3xl p-6 mb-8 border border-primary/30 bg-gradient-to-br from-primary/15 via-surface-light to-surface shadow-xl animate-fade-in-up">
          <div className="flex items-center gap-4 mb-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="PR Fitness Club" className="w-16 h-16 object-contain drop-shadow-lg flex-shrink-0" />
            <div>
              <h2 className="text-xl font-bold mb-1">Welcome to PR Fitness Gym!</h2>
              <p className="text-sm text-muted">
                Everything is ready and works offline on this PC. Start with these 3 easy steps:
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              href="/members/"
              className="p-4 rounded-2xl bg-surface/70 border border-white/10 hover:border-primary/40 transition-all hover:scale-[1.01]"
            >
              <div className="text-2xl mb-2">👥</div>
              <p className="font-bold text-sm text-foreground">1. Add Your Members</p>
              <p className="text-xs text-muted mt-1">Add members with photos, phone numbers, or import from Excel.</p>
            </Link>
            <Link
              href="/settings/"
              className="p-4 rounded-2xl bg-surface/70 border border-white/10 hover:border-primary/40 transition-all hover:scale-[1.01]"
            >
              <div className="text-2xl mb-2">💳</div>
              <p className="font-bold text-sm text-foreground">2. Check Plans &amp; Prices</p>
              <p className="text-xs text-muted mt-1">Customize monthly, quarterly, yearly fees and gym details.</p>
            </Link>
            <Link
              href="/attendance/"
              className="p-4 rounded-2xl bg-surface/70 border border-white/10 hover:border-primary/40 transition-all hover:scale-[1.01]"
            >
              <div className="text-2xl mb-2">✅</div>
              <p className="font-bold text-sm text-foreground">3. Daily Check-Ins</p>
              <p className="text-xs text-muted mt-1">Look up members by phone number and verify their photo.</p>
            </Link>
          </div>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6 mb-10 stagger">
        {statCards.map((card, i) => (
          <div key={i} className="glass rounded-2xl p-6 hover:scale-[1.02] transition-transform duration-300 border border-white/5 shadow-lg">
            <div className="flex items-start justify-between mb-4">
              <div className={`w-11 h-11 rounded-xl bg-gradient-to-br ${card.color} flex items-center justify-center text-lg text-white shadow-md`}>
                {card.icon}
              </div>
            </div>
            <p className="text-2xl font-bold mb-1">{card.value}</p>
            <p className="text-sm text-muted font-medium">{card.label}</p>
            {(card.total || card.sub) && (
              <p className="text-xs text-muted/70 mt-1">{card.total || card.sub}</p>
            )}
          </div>
        ))}
      </div>

      {/* Subscription Breakdown + Attendance Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-10">
        <div className="glass rounded-2xl p-6 border border-white/5">
          <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
            <span>💳</span> <span>Subscription Status</span>
          </h3>
          <div className="space-y-4">
            {[
              { label: "Paid", value: breakdown.paid, color: "bg-success", textColor: "text-success" },
              { label: "Partial", value: breakdown.partial || 0, color: "bg-primary-light", textColor: "text-primary-light" },
              { label: "Pending", value: breakdown.pending, color: "bg-warning", textColor: "text-warning" },
              { label: "Overdue", value: breakdown.overdue, color: "bg-danger", textColor: "text-danger" },
            ].map((item) => {
              const pct = breakdownTotal > 0 ? (item.value / breakdownTotal) * 100 : 0;
              return (
                <div key={item.label}>
                  <div className="flex justify-between text-sm mb-1.5">
                    <span className="text-muted">{item.label}</span>
                    <span className={`font-medium ${item.textColor}`}>{item.value}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-lighter overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.color} transition-all duration-1000 ease-out`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="glass rounded-2xl p-6 border border-white/5">
          <h3 className="text-lg font-semibold mb-6 flex items-center gap-2">
            <span>⚡</span> <span>7-Day Attendance Trend</span>
          </h3>
          <div className="flex items-end gap-3 h-40">
            {(data.attendance_trend || []).map((day, i) => {
              const maxCount = Math.max(...data.attendance_trend.map((d) => d.count), 1);
              const height = (day.count / maxCount) * 100;
              return (
                <div key={i} className="flex-1 flex flex-col items-center gap-2">
                  <span className="text-xs font-medium text-primary-light">{day.count}</span>
                  <div className="w-full rounded-t-lg bg-surface-lighter overflow-hidden" style={{ height: "120px" }}>
                    <div
                      className="w-full bg-gradient-to-t from-primary to-primary-light rounded-t-lg transition-all duration-1000 ease-out"
                      style={{ height: `${height}%`, marginTop: `${100 - height}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted">
                    {new Date(day.date).toLocaleDateString("en", { weekday: "short" })}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Adhoc Expenses Widget */}
      <div className="glass rounded-3xl p-6 border border-red-500/20 bg-gradient-to-br from-red-500/5 via-surface-light to-surface shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-white/10">
          <div>
            <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
              <span>💸</span> <span>Recent Adhoc Expenses &amp; Operational Bills</span>
            </h3>
            <p className="text-xs text-muted">Tracking gym overheads like trainer salaries, utility bills, and equipment maintenance</p>
          </div>
          <Link
            href="/expenses/"
            className="px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 text-xs font-bold transition-all hover:scale-105 flex items-center gap-1 w-fit"
          >
            <span>Manage All Expenses</span> <span>→</span>
          </Link>
        </div>

        {expenses.length === 0 ? (
          <div className="p-8 text-center text-muted glass rounded-2xl border border-white/5">
            No adhoc expenses logged yet. Click &quot;Manage All Expenses&quot; to record trainer fees, water/electricity bills, or rent.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {expenses.slice(0, 3).map((exp) => (
              <div key={exp.expense_id || exp.id} className="p-4 rounded-2xl glass border border-white/5 hover:border-white/20 transition-all bg-surface/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 text-[10px] font-bold uppercase tracking-wider border border-red-500/20">
                    {exp.category}
                  </span>
                  <span className="text-xs text-muted font-mono">{exp.date}</span>
                </div>
                <h4 className="font-bold text-foreground text-sm mb-1 truncate">{exp.title}</h4>
                <p className="text-lg font-extrabold text-red-400">₹{exp.amount?.toLocaleString()}</p>
                {exp.notes && <p className="text-xs text-muted mt-2 truncate">📝 {exp.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
