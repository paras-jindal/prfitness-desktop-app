const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const { AppError, newId, nowIso, todayDateStr, toFloat } = require("./helpers");

function rowToExpense(row) {
  if (!row) return null;
  return {
    expense_id: row.id,
    gym_id: row.gym_id,
    category: row.category || "Other Adhoc",
    title: row.title || "",
    amount: row.amount || 0,
    payment_mode: row.payment_mode || "Cash",
    date: row.date || "",
    notes: row.notes || "",
    created_at: row.created_at || "",
  };
}

function createExpense(gymId = DEFAULT_GYM_ID, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const expId = newId();
  const now = nowIso();
  const date = data.date || todayDateStr();

  db.prepare(
    `INSERT INTO expenses (id, gym_id, category, title, amount, payment_mode, date, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    expId,
    id,
    data.category || "Other Adhoc",
    data.title || "Adhoc Expense",
    toFloat(data.amount, 0),
    data.payment_mode || "Cash",
    date,
    data.notes || "",
    now
  );
  return rowToExpense(db.prepare("SELECT * FROM expenses WHERE id = ?").get(expId));
}

function listExpenses(gymId = DEFAULT_GYM_ID, category) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  if (category && category !== "all") {
    return db
      .prepare("SELECT * FROM expenses WHERE gym_id = ? AND category = ? ORDER BY date DESC")
      .all(id, category)
      .map(rowToExpense);
  }
  return db
    .prepare("SELECT * FROM expenses WHERE gym_id = ? ORDER BY date DESC")
    .all(id)
    .map(rowToExpense);
}

function updateExpense(gymId = DEFAULT_GYM_ID, expenseId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const existing = db
    .prepare("SELECT * FROM expenses WHERE id = ? AND gym_id = ?")
    .get(expenseId, id);
  if (!existing) throw new AppError("Expense not found", 404);

  db.prepare(
    `UPDATE expenses
     SET category = ?, title = ?, amount = ?, payment_mode = ?, date = ?, notes = ?
     WHERE id = ? AND gym_id = ?`
  ).run(
    data.category ?? existing.category,
    data.title ?? existing.title,
    data.amount !== undefined ? toFloat(data.amount, existing.amount) : existing.amount,
    data.payment_mode ?? existing.payment_mode,
    data.date ?? existing.date,
    data.notes ?? existing.notes,
    expenseId,
    id
  );
  return rowToExpense(db.prepare("SELECT * FROM expenses WHERE id = ?").get(expenseId));
}

function deleteExpense(gymId = DEFAULT_GYM_ID, expenseId) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const result = db.prepare("DELETE FROM expenses WHERE id = ? AND gym_id = ?").run(expenseId, id);
  if (result.changes === 0) throw new AppError("Expense not found", 404);
  return { deleted: true };
}

module.exports = { createExpense, listExpenses, updateExpense, deleteExpense };
