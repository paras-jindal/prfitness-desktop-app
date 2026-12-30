const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const { AppError, newId, nowIso, toFloat, toInt } = require("./helpers");

function rowToSubscription(row) {
  if (!row) return null;
  const amt = toFloat(row.amount, 0);
  let cash = toFloat(row.cash_amount, 0);
  let online = toFloat(row.online_amount, 0);
  let paid = toFloat(row.paid_amount, 0);

  if (paid === 0 && (cash > 0 || online > 0)) {
    paid = cash + online;
  }
  if (paid === 0 && row.payment_status === "paid") {
    paid = amt;
    if (row.payment_mode === "Cash") {
      cash = amt;
    } else if (["UPI", "Card", "Bank Transfer", "Online"].includes(row.payment_mode)) {
      online = amt;
    }
  }
  const pending = Math.max(0, amt - paid);
  let statusVal = row.payment_status || "pending";
  if (paid > 0 && paid < amt && statusVal !== "overdue") {
    statusVal = "partial";
  } else if (paid >= amt && amt > 0) {
    statusVal = "paid";
  }

  return {
    sub_id: row.id,
    gym_id: row.gym_id,
    member_id: row.member_id,
    member_name: row.member_name || "",
    plan_name: row.plan_name,
    amount: amt,
    cash_amount: cash,
    online_amount: online,
    online_mode: row.online_mode || "",
    paid_amount: paid,
    pending_amount: pending,
    payment_status: statusVal,
    payment_mode: row.payment_mode || "Cash",
    start_date: row.start_date || "",
    expiry_date: row.expiry_date || "",
    paid_date: row.paid_date || "",
    due_date: row.due_date || "",
    notes: row.notes || "",
    status: row.status || "active",
  };
}

function createSubscription(gymId = DEFAULT_GYM_ID, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const member = db.prepare("SELECT * FROM members WHERE id = ? AND gym_id = ?").get(data.member_id, id);
  if (!member) throw new AppError("Member not found", 404);

  const now = nowIso();
  const startDate = data.start_date || now;
  const expiryDate = data.expiry_date || "";
  const memberName = String(data.member_name || "").trim() || member.name;

  const amount = toFloat(data.amount, 0);
  let cashAmount = toFloat(data.cash_amount, 0);
  let onlineAmount = toFloat(data.online_amount, 0);
  let onlineMode = data.online_mode || "";
  let paidAmount = toFloat(data.paid_amount, 0);
  const paymentMode = data.payment_mode || "Cash";
  let paymentStatus = data.payment_status || "pending";

  if (paidAmount === 0 && (cashAmount > 0 || onlineAmount > 0)) {
    paidAmount = cashAmount + onlineAmount;
  }

  if (paidAmount === 0 && paymentStatus === "paid") {
    paidAmount = amount;
    if (paymentMode === "Cash") {
      cashAmount = amount;
    } else if (["UPI", "Card", "Bank Transfer", "Online"].includes(paymentMode)) {
      onlineAmount = amount;
      if (!onlineMode) onlineMode = paymentMode;
    } else if (["Split", "Split (Cash + Online)", "Partial Cash + Online"].includes(paymentMode)) {
      cashAmount = amount / 2;
      onlineAmount = amount / 2;
    }
  } else if (paidAmount > 0 && cashAmount === 0 && onlineAmount === 0) {
    if (paymentMode === "Cash") {
      cashAmount = paidAmount;
    } else if (["UPI", "Card", "Bank Transfer", "Online"].includes(paymentMode)) {
      onlineAmount = paidAmount;
      if (!onlineMode) onlineMode = paymentMode;
    }
  }

  if (paidAmount >= amount && amount > 0) {
    paymentStatus = "paid";
  } else if (paidAmount > 0 && paidAmount < amount) {
    paymentStatus = "partial";
  } else if (paidAmount === 0 && !["overdue", "cancelled"].includes(paymentStatus)) {
    paymentStatus = "pending";
  }

  const paidDate = data.paid_date || (["paid", "partial"].includes(paymentStatus) ? now : "");
  const status = data.status || "active";
  const subId = newId();

  db.prepare(
    `INSERT INTO subscriptions (
      id, gym_id, member_id, member_name, plan_name, amount, cash_amount, online_amount,
      online_mode, paid_amount, payment_status, payment_mode, start_date, expiry_date,
      paid_date, due_date, notes, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    subId,
    id,
    data.member_id,
    memberName,
    data.plan_name,
    amount,
    cashAmount,
    onlineAmount,
    onlineMode,
    paidAmount,
    paymentStatus,
    paymentMode,
    startDate,
    expiryDate,
    paidDate,
    data.due_date || "",
    data.notes || "",
    status
  );

  if (paidAmount > 0) {
    db.prepare(
      `INSERT INTO payment_installments (
        id, gym_id, sub_id, amount, cash_amount, online_amount, payment_mode, online_mode, notes, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId(),
      id,
      subId,
      paidAmount,
      cashAmount,
      onlineAmount,
      paymentMode,
      onlineMode,
      "Initial subscription payment",
      paidDate || now
    );
  }

  if (status === "active") {
    db.prepare("UPDATE members SET status = 'active' WHERE id = ? AND gym_id = ?").run(data.member_id, id);
  }

  return rowToSubscription(db.prepare("SELECT * FROM subscriptions WHERE id = ?").get(subId));
}

function listSubscriptions(gymId = DEFAULT_GYM_ID, status) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  let rows;
  if (status === "frozen") {
    rows = db.prepare("SELECT * FROM subscriptions WHERE gym_id = ? AND status = 'frozen' ORDER BY start_date DESC").all(id);
  } else if (status) {
    rows = db.prepare("SELECT * FROM subscriptions WHERE gym_id = ? AND payment_status = ? ORDER BY start_date DESC").all(id, status);
  } else {
    rows = db.prepare("SELECT * FROM subscriptions WHERE gym_id = ? ORDER BY start_date DESC").all(id);
  }

  return rows.map((row) => {
    const out = rowToSubscription(row);
    if (!out.member_name && row.member_id) {
      const mem = db.prepare("SELECT name FROM members WHERE id = ?").get(row.member_id);
      if (mem?.name) {
        db.prepare("UPDATE subscriptions SET member_name = ? WHERE id = ?").run(mem.name, row.id);
        out.member_name = mem.name;
      }
    }
    return out;
  });
}

function getMemberSubscriptions(gymId = DEFAULT_GYM_ID, memberId) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const rows = db
    .prepare("SELECT * FROM subscriptions WHERE gym_id = ? AND member_id = ? ORDER BY start_date DESC")
    .all(id, memberId);
  return rows.map((row) => {
    const out = rowToSubscription(row);
    if (!out.member_name && row.member_id) {
      const mem = db.prepare("SELECT name FROM members WHERE id = ?").get(row.member_id);
      if (mem?.name) {
        db.prepare("UPDATE subscriptions SET member_name = ? WHERE id = ?").run(mem.name, row.id);
        out.member_name = mem.name;
      }
    }
    return out;
  });
}

function updateSubscription(gymId = DEFAULT_GYM_ID, subId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const sub = db.prepare("SELECT * FROM subscriptions WHERE id = ? AND gym_id = ?").get(subId, id);
  if (!sub) throw new AppError("Subscription not found", 404);

  let paymentStatus = data.payment_status ?? sub.payment_status;
  let paidDate = data.paid_date ?? sub.paid_date;
  if (data.payment_status === "paid" && !paidDate) {
    paidDate = nowIso();
  }
  const paymentMode = data.payment_mode ?? sub.payment_mode;
  const cashAmount = data.cash_amount !== undefined ? toFloat(data.cash_amount, sub.cash_amount) : sub.cash_amount;
  const onlineAmount = data.online_amount !== undefined ? toFloat(data.online_amount, sub.online_amount) : sub.online_amount;
  const onlineMode = data.online_mode ?? sub.online_mode;

  let paidAmount = sub.paid_amount;
  if (data.paid_amount !== undefined && data.paid_amount !== null) {
    paidAmount = toFloat(data.paid_amount, sub.paid_amount);
  } else if (data.cash_amount !== undefined || data.online_amount !== undefined) {
    paidAmount = (cashAmount || 0) + (onlineAmount || 0);
  }

  if (data.cash_amount !== undefined || data.online_amount !== undefined || data.paid_amount !== undefined) {
    const subAmt = sub.amount || 0;
    if (paidAmount >= subAmt && subAmt > 0) {
      paymentStatus = "paid";
      if (!paidDate) paidDate = nowIso();
    } else if (paidAmount > 0 && paidAmount < subAmt) {
      paymentStatus = "partial";
      if (!paidDate) paidDate = nowIso();
    } else if (paidAmount === 0) {
      paymentStatus = "pending";
    }
  }

  const dueDate = data.due_date ?? sub.due_date;
  let notes = data.notes ?? sub.notes;
  let expiryDate = sub.expiry_date;
  const status = data.status ?? sub.status;

  if (data.status !== undefined && data.status !== null) {
    if (["frozen", "active", "cancelled", "inactive"].includes(data.status)) {
      const nextMemberStatus = ["cancelled", "inactive"].includes(data.status) ? "inactive" : data.status;
      db.prepare("UPDATE members SET status = ? WHERE id = ? AND gym_id = ?").run(
        nextMemberStatus,
        sub.member_id,
        id
      );
    }

    const freezeDays = toInt(data.freeze_days, 0);
    if (data.status === "frozen" && freezeDays > 0 && expiryDate) {
      const datePart = String(expiryDate).split("T")[0];
      const dt = new Date(`${datePart}T00:00:00Z`);
      if (!Number.isNaN(dt.getTime())) {
        dt.setUTCDate(dt.getUTCDate() + freezeDays);
        expiryDate = dt.toISOString().slice(0, 10);
        const noteStr = `[❄️ Frozen ${freezeDays} days; Expiry extended to ${expiryDate}]`;
        notes = notes ? `${notes} ${noteStr}`.trim() : noteStr;
      }
    }
  }

  db.prepare(
    `UPDATE subscriptions
     SET payment_status = ?, payment_mode = ?, cash_amount = ?, online_amount = ?, online_mode = ?,
         paid_amount = ?, paid_date = ?, due_date = ?, notes = ?, expiry_date = ?, status = ?
     WHERE id = ? AND gym_id = ?`
  ).run(
    paymentStatus,
    paymentMode,
    cashAmount,
    onlineAmount,
    onlineMode,
    paidAmount,
    paidDate,
    dueDate,
    notes,
    expiryDate,
    status,
    subId,
    id
  );

  return rowToSubscription(db.prepare("SELECT * FROM subscriptions WHERE id = ?").get(subId));
}

module.exports = {
  rowToSubscription,
  createSubscription,
  listSubscriptions,
  getMemberSubscriptions,
  updateSubscription,
};
