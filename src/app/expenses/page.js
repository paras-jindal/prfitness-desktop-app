"use client";

import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect, useCallback } from "react";
import { gymApi } from "@/lib/api";
import ExportButtons from "@/components/ExportButtons";
import { exportToCsv, exportToExcel } from "@/lib/export";

export default function ExpensesPage() {
  const gymId = DEFAULT_GYM_ID;
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    category: "Trainer Fee",
    title: "",
    amount: "",
    payment_mode: "Cash",
    date: new Date().toISOString().split("T")[0],
    notes: "",
  });

  const categories = [
    { name: "Trainer Fee", icon: "🏆" },
    { name: "Referral Bonus", icon: "🎁" },
    { name: "Electricity Bill", icon: "⚡" },
    { name: "Water Bill", icon: "💧" },
    { name: "Maid / Staff Salary", icon: "🧹" },
    { name: "Equipment Maintenance", icon: "🔧" },
    { name: "Rent", icon: "🏢" },
    { name: "Other Adhoc", icon: "📝" },
  ];

  const loadExpenses = useCallback(() => {
    setLoading(true);
    gymApi.listExpenses(gymId, selectedCategory === "all" ? undefined : selectedCategory)
      .then(setExpenses)
      .catch((e) => console.error("Failed to load expenses:", e))
      .finally(() => setLoading(false));
  }, [gymId, selectedCategory]);

  useEffect(() => {
    let cancelled = false;
    gymApi.listExpenses(gymId, selectedCategory === "all" ? undefined : selectedCategory)
      .then((data) => {
        if (!cancelled) setExpenses(data);
      })
      .catch((e) => console.error("Failed to load expenses:", e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gymId, selectedCategory]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!form.title || !form.amount) {
      alert("Please enter a Title and Amount.");
      return;
    }
    setSubmitting(true);
    try {
      await gymApi.createExpense(gymId, {
        ...form,
        amount: parseFloat(form.amount) || 0,
      });
      setForm({
        category: "Trainer Fee",
        title: "",
        amount: "",
        payment_mode: "Cash",
        date: new Date().toISOString().split("T")[0],
        notes: "",
      });
      setShowForm(false);
      loadExpenses();
    } catch (e) {
      alert("Failed to add expense: " + e.message);
    }
    setSubmitting(false);
  };

  const handleDelete = async (expenseId) => {
    if (!confirm("Are you sure you want to delete this expense record?")) return;
    try {
      await gymApi.deleteExpense(gymId, expenseId);
      loadExpenses();
    } catch (e) {
      alert("Failed to delete: " + e.message);
    }
  };

  // Calculations for summary cards
  const totalExpenses = expenses.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const currentMonthPrefix = new Date().toISOString().slice(0, 7); // YYYY-MM
  const thisMonthExpenses = expenses
    .filter((e) => (e.date || "").startsWith(currentMonthPrefix))
    .reduce((acc, curr) => acc + (curr.amount || 0), 0);

  // Filter by search term
  const filteredExpenses = expenses.filter((e) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      (e.title && e.title.toLowerCase().includes(q)) ||
      (e.category && e.category.toLowerCase().includes(q)) ||
      (e.notes && e.notes.toLowerCase().includes(q))
    );
  });

  const getCategoryIcon = (cat) => {
    const found = categories.find((c) => c.name === cat);
    return found ? found.icon : "💸";
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground tracking-tight flex items-center gap-3">
            <span>💸</span> <span>Adhoc Expenses & Bills</span>
          </h1>
          <p className="text-sm text-muted mt-1">
            Track trainer salaries, utility bills (electricity, water), maid payments, and maintenance costs.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap self-start sm:self-auto">
          <ExportButtons
            label="Export expenses"
            disabled={filteredExpenses.length === 0}
            onExportCsv={() =>
              exportToCsv({
                label: "expenses",
                columns: [
                  { key: "date", header: "Date" },
                  { key: "category", header: "Category" },
                  { key: "title", header: "Title" },
                  { key: "amount", header: "Amount" },
                  { key: "payment_mode", header: "Payment Mode" },
                  { key: "notes", header: "Notes" },
                ],
                rows: filteredExpenses,
              })
            }
            onExportExcel={() =>
              exportToExcel({
                label: "expenses",
                sheets: [
                  {
                    name: "Expenses",
                    columns: [
                      { key: "date", header: "Date", width: 14 },
                      { key: "category", header: "Category", width: 22 },
                      { key: "title", header: "Title", width: 28 },
                      { key: "amount", header: "Amount (₹)", width: 14 },
                      { key: "payment_mode", header: "Payment Mode", width: 16 },
                      { key: "notes", header: "Notes", width: 32 },
                    ],
                    rows: filteredExpenses,
                  },
                ],
              })
            }
          />
          <button
            onClick={() => setShowForm(true)}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-primary to-accent hover:from-primary-dark hover:to-accent text-white font-semibold shadow-lg shadow-primary/20 transition-all hover:scale-105 flex items-center gap-2"
          >
            <span>+</span> <span>Add Adhoc Expense</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="glass rounded-3xl p-6 border border-white/10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/10 rounded-full blur-2xl -mr-6 -mt-6"></div>
          <span className="text-xs font-bold uppercase tracking-wider text-muted block mb-2">Total Expenses Logged</span>
          <div className="text-3xl font-extrabold text-foreground tracking-tight">₹{totalExpenses.toLocaleString()}</div>
          <div className="text-xs text-muted mt-2">Across {expenses.length} recorded items</div>
        </div>

        <div className="glass rounded-3xl p-6 border border-white/10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/10 rounded-full blur-2xl -mr-6 -mt-6"></div>
          <span className="text-xs font-bold uppercase tracking-wider text-muted block mb-2">This Month ({new Date().toLocaleString('default', { month: 'short' })})</span>
          <div className="text-3xl font-extrabold text-amber-400 tracking-tight">₹{thisMonthExpenses.toLocaleString()}</div>
          <div className="text-xs text-muted mt-2">Current calendar month spending</div>
        </div>

        <div className="glass rounded-3xl p-6 border border-white/10 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-primary/10 rounded-full blur-2xl -mr-6 -mt-6"></div>
          <span className="text-xs font-bold uppercase tracking-wider text-muted block mb-2">Active Category Filter</span>
          <div className="text-2xl font-bold text-primary-light truncate">
            {selectedCategory === "all" ? "🌐 All Categories" : `${getCategoryIcon(selectedCategory)} ${selectedCategory}`}
          </div>
          <div className="text-xs text-muted mt-2">Showing {filteredExpenses.length} matching entries</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center justify-between glass rounded-2xl p-4 border border-white/5">
        <div className="flex flex-wrap gap-2 items-center">
          <button
            onClick={() => setSelectedCategory("all")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
              selectedCategory === "all"
                ? "bg-primary/20 text-primary-light border-primary/50 shadow-sm"
                : "bg-surface-light/50 border-white/5 text-muted hover:text-foreground hover:bg-white/5"
            }`}
          >
            All Expenses
          </button>
          {categories.map((cat) => (
            <button
              key={cat.name}
              onClick={() => setSelectedCategory(cat.name)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 border ${
                selectedCategory === cat.name
                  ? "bg-primary/20 text-primary-light border-primary/50 shadow-sm font-bold"
                  : "bg-surface-light/50 border-white/5 text-muted hover:text-foreground hover:bg-white/5"
              }`}
            >
              <span>{cat.icon}</span> <span>{cat.name}</span>
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="🔍 Search expense title or note..."
            className="w-full pl-9 pr-4 py-2 rounded-xl bg-surface-light border border-white/10 text-xs text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
          />
        </div>
      </div>

      {/* Add Expense Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="glass max-w-lg w-full rounded-3xl p-6 border border-white/10 shadow-2xl animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <span>💸</span> <span>Log New Adhoc Expense</span>
              </h3>
              <button
                onClick={() => setShowForm(false)}
                className="w-8 h-8 rounded-xl bg-surface-light hover:bg-white/10 text-muted hover:text-foreground flex items-center justify-center transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAdd} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Expense Category *</label>
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto p-1">
                  {categories.map((cat) => (
                    <button
                      key={cat.name}
                      type="button"
                      onClick={() => setForm({ ...form, category: cat.name })}
                      className={`p-2.5 rounded-xl text-xs font-medium text-left transition-all border flex items-center gap-2 ${
                        form.category === cat.name
                          ? "bg-primary/20 text-primary-light border-primary/50 font-bold shadow-sm"
                          : "bg-surface-light border-white/5 text-muted hover:text-foreground hover:bg-white/5"
                      }`}
                    >
                      <span>{cat.icon}</span> <span className="truncate">{cat.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Title / Description *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. July Trainer Fee for Amit; Electricity Bill for June"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Amount (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="e.g. 5000"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
                  />
                </div>

                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Payment Mode</label>
                  <select
                    value={form.payment_mode}
                    onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                  >
                    <option value="Cash">💵 Cash</option>
                    <option value="UPI">📱 UPI / GPay</option>
                    <option value="Card">💳 Card</option>
                    <option value="Bank Transfer">🏦 Bank Transfer</option>
                    <option value="Online">🌐 Online</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Expense Date</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                  />
                </div>

                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Optional Note</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="e.g. Paid via GPay to Ramesh"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-white/10 mt-6">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent hover:from-primary-dark hover:to-accent text-white font-semibold disabled:opacity-50 transition-all shadow-lg shadow-primary/20"
                >
                  {submitting ? "Saving..." : "Save Expense →"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Expenses Table */}
      <div className="glass rounded-3xl overflow-hidden border border-white/5">
        {loading ? (
          <div className="p-12 text-center text-muted animate-pulse">Loading adhoc expenses...</div>
        ) : filteredExpenses.length === 0 ? (
          <div className="p-12 text-center text-muted">
            <div className="text-4xl mb-3">💸</div>
            <h4 className="text-base font-bold text-foreground mb-1">No expenses found</h4>
            <p className="text-xs text-muted mb-4">You have not logged any expenses matching the current filter.</p>
            <button
              onClick={() => setShowForm(true)}
              className="px-4 py-2 rounded-xl bg-primary/20 text-primary-light border border-primary/30 text-xs font-semibold hover:bg-primary/30 transition-all"
            >
              + Log Your First Expense
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs text-muted uppercase bg-white/[0.02]">
                  <th className="px-6 py-4 font-semibold">Category</th>
                  <th className="px-6 py-4 font-semibold">Title / Description</th>
                  <th className="px-6 py-4 font-semibold">Amount</th>
                  <th className="px-6 py-4 font-semibold">Payment Mode</th>
                  <th className="px-6 py-4 font-semibold">Date</th>
                  <th className="px-6 py-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredExpenses.map((e) => (
                  <tr key={e.expense_id} className="hover:bg-surface-light/40 transition-colors">
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-foreground">
                        <span>{getCategoryIcon(e.category)}</span> <span>{e.category}</span>
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-foreground">{e.title}</div>
                      {e.notes && (
                        <div className="text-xs text-primary-light mt-0.5 inline-flex items-center gap-1">
                          <span>💬</span> <span>{e.notes}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 font-extrabold text-red-400 text-base">
                      ₹{e.amount.toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1 text-xs text-muted bg-surface-light px-2.5 py-1 rounded-lg border border-white/5">
                        <span>{e.payment_mode === "Cash" ? "💵" : e.payment_mode === "UPI" ? "📱" : "💳"}</span>
                        <span>{e.payment_mode}</span>
                      </span>
                    </td>
                    <td className="px-6 py-4 text-xs text-muted font-medium">
                      {e.date ? new Date(e.date).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => handleDelete(e.expense_id)}
                        className="w-8 h-8 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 flex items-center justify-center transition-colors inline-flex"
                        title="Delete expense record"
                      >
                        🗑️
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
