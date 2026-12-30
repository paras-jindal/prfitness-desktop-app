const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const { AppError, newId, nowIso, toFloat } = require("./helpers");

function rowToInstallment(row) {
  if (!row) return null;
  return {
    installment_id: row.id,
    gym_id: row.gym_id,
    sub_id: row.sub_id,
    amount: row.amount || 0,
    cash_amount: row.cash_amount || 0,
    online_amount: row.online_amount || 0,
    payment_mode: row.payment_mode || "Cash",
    online_mode: row.online_mode || "",
    notes: row.notes || "",
    paid_at: row.paid_at || "",
  };
}

function addInstallment(gymId = DEFAULT_GYM_ID, subId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const sub = db.prepare("SELECT * FROM subscriptions WHERE id = ? AND gym_id = ?").get(subId, id);
  if (!sub) throw new AppError("Subscription not found", 404);

  const rawAmount = toFloat(data.amount, 0);
  if (rawAmount <= 0) {
    throw new AppError("Payment amount must be greater than 0", 400);
  }

  const now = nowIso();
  const paymentMode = data.payment_mode || "Cash";
  let onlineMode = data.online_mode || "";
  let instCash = toFloat(data.cash_amount, 0);
  let instOnline = toFloat(data.online_amount, 0);
  let instAmount = rawAmount;

  if (["Split (Cash + Online)", "Split"].includes(paymentMode)) {
    if (instCash === 0 && instOnline === 0) {
      instCash = rawAmount / 2;
      instOnline = rawAmount / 2;
    }
    instAmount = instCash + instOnline;
  } else if (paymentMode === "Cash") {
    instCash = rawAmount;
    instOnline = 0;
  } else {
    instOnline = rawAmount;
    instCash = 0;
    if (!onlineMode) onlineMode = paymentMode;
  }

  const runTx = db.transaction(() => {
    const existing = db
      .prepare("SELECT * FROM payment_installments WHERE sub_id = ? AND gym_id = ?")
      .all(subId, id);

    let totalCash = existing.reduce((sum, i) => sum + (i.cash_amount || 0), 0);
    let totalOnline = existing.reduce((sum, i) => sum + (i.online_amount || 0), 0);

    // Backfill legacy initial payment if needed
    if (existing.length === 0 && (sub.paid_amount || 0) > 0) {
      let priorCash = sub.cash_amount || 0;
      let priorOnline = sub.online_amount || 0;
      if (priorCash === 0 && priorOnline === 0) {
        if (sub.payment_mode === "Cash") priorCash = sub.paid_amount;
        else priorOnline = sub.paid_amount;
      }
      db.prepare(
        `INSERT INTO payment_installments (
          id, gym_id, sub_id, amount, cash_amount, online_amount, payment_mode, online_mode, notes, paid_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        newId(),
        id,
        subId,
        sub.paid_amount,
        priorCash,
        priorOnline,
        sub.payment_mode || "Cash",
        sub.online_mode || "",
        "Initial subscription payment",
        sub.paid_date || now
      );
      totalCash += priorCash;
      totalOnline += priorOnline;
    }

    const instId = newId();
    db.prepare(
      `INSERT INTO payment_installments (
        id, gym_id, sub_id, amount, cash_amount, online_amount, payment_mode, online_mode, notes, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      instId,
      id,
      subId,
      instAmount,
      instCash,
      instOnline,
      paymentMode,
      onlineMode,
      data.notes || "",
      now
    );

    totalCash += instCash;
    totalOnline += instOnline;
    const totalPaid = totalCash + totalOnline;
    const subAmt = sub.amount || 0;

    let paymentStatus = "pending";
    let paidDate = sub.paid_date || "";
    let dueDate = data.due_date || sub.due_date || "";
    if (totalPaid >= subAmt && subAmt > 0) {
      paymentStatus = "paid";
      if (!paidDate) paidDate = now;
      dueDate = "";
    } else if (totalPaid > 0 && totalPaid < subAmt) {
      paymentStatus = "partial";
      if (!paidDate) paidDate = now;
    }

    db.prepare(
      `UPDATE subscriptions
       SET cash_amount = ?, online_amount = ?, paid_amount = ?, payment_status = ?, paid_date = ?, due_date = ?
       WHERE id = ? AND gym_id = ?`
    ).run(totalCash, totalOnline, totalPaid, paymentStatus, paidDate, dueDate, subId, id);

    return rowToInstallment(db.prepare("SELECT * FROM payment_installments WHERE id = ?").get(instId));
  });

  return runTx();
}

function listInstallments(gymId = DEFAULT_GYM_ID, subId) {
  const db = getDb();
  return db
    .prepare("SELECT * FROM payment_installments WHERE sub_id = ? AND gym_id = ? ORDER BY paid_at DESC")
    .all(subId, gymId || DEFAULT_GYM_ID)
    .map(rowToInstallment);
}

module.exports = { addInstallment, listInstallments };
