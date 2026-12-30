const { getDb } = require("../database");
const { DEFAULT_GYM_ID, DEFAULT_PLANS } = require("./constants");
const { newId, safeJsonParse, toInt } = require("./helpers");

function rowToSettings(row) {
  if (!row) return null;
  const plans = safeJsonParse(row.subscription_plans, []);
  return {
    id: row.id,
    gym_id: row.gym_id,
    currency: row.currency || "₹",
    timezone: row.timezone || "Asia/Kolkata",
    receipt_prefix: row.receipt_prefix || "PRF-",
    default_freeze_days: row.default_freeze_days ?? 14,
    subscription_plans: Array.isArray(plans) && plans.length > 0 ? plans : DEFAULT_PLANS,
  };
}

function getSettings(gymId = DEFAULT_GYM_ID) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  let row = db.prepare("SELECT * FROM gym_settings WHERE gym_id = ?").get(id);
  if (!row) {
    db.prepare(
      `INSERT INTO gym_settings (id, gym_id, currency, timezone, receipt_prefix, default_freeze_days, subscription_plans)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(newId(), id, "₹", "Asia/Kolkata", "PRF-", 14, JSON.stringify(DEFAULT_PLANS));
    row = db.prepare("SELECT * FROM gym_settings WHERE gym_id = ?").get(id);
  } else {
    const parsed = safeJsonParse(row.subscription_plans, []);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      db.prepare("UPDATE gym_settings SET subscription_plans = ? WHERE gym_id = ?").run(
        JSON.stringify(DEFAULT_PLANS),
        id
      );
      row = db.prepare("SELECT * FROM gym_settings WHERE gym_id = ?").get(id);
    }
  }
  return rowToSettings(row);
}

function updateSettings(gymId = DEFAULT_GYM_ID, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const current = getSettings(id);

  const currency = data.currency !== undefined ? String(data.currency) : current.currency;
  const timezone = data.timezone !== undefined ? String(data.timezone) : current.timezone;
  const receipt_prefix = data.receipt_prefix !== undefined ? String(data.receipt_prefix) : current.receipt_prefix;
  const default_freeze_days = data.default_freeze_days !== undefined
    ? Math.max(0, Math.min(365, toInt(data.default_freeze_days, 14)))
    : current.default_freeze_days;
  const subscription_plans = Array.isArray(data.subscription_plans)
    ? data.subscription_plans
    : current.subscription_plans;

  db.prepare(
    `UPDATE gym_settings
     SET currency = ?, timezone = ?, receipt_prefix = ?, default_freeze_days = ?, subscription_plans = ?
     WHERE gym_id = ?`
  ).run(currency, timezone, receipt_prefix, default_freeze_days, JSON.stringify(subscription_plans), id);

  return getSettings(id);
}

module.exports = { getSettings, updateSettings };
