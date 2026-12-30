const { getDb } = require("../database");
const { DEFAULT_GYM_ID, DEFAULT_GYM_PROFILE } = require("./constants");
const { nowIso } = require("./helpers");

function rowToGym(row) {
  if (!row) return null;
  return {
    gym_id: row.id,
    name: row.name,
    owner_name: row.owner_name,
    owner_email: row.owner_email || "",
    phone: row.phone || "",
    address: row.address || "",
    services: row.services || DEFAULT_GYM_PROFILE.services || "",
    status: row.status || "active",
    created_at: row.created_at || "",
  };
}

function getGym(gymId = DEFAULT_GYM_ID) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM gyms WHERE id = ?").get(gymId || DEFAULT_GYM_ID);
  if (row) return rowToGym(row);
  // Fallback to default gym if any caller passes legacy id
  const fallback = db.prepare("SELECT * FROM gyms WHERE id = ?").get(DEFAULT_GYM_ID);
  return rowToGym(fallback);
}

function updateGym(data = {}, gymId = DEFAULT_GYM_ID) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  let existing = db.prepare("SELECT * FROM gyms WHERE id = ?").get(id);
  if (!existing) {
    db.prepare(
      `INSERT INTO gyms (id, name, owner_name, owner_email, phone, address, services, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      DEFAULT_GYM_PROFILE.name,
      DEFAULT_GYM_PROFILE.owner_name,
      DEFAULT_GYM_PROFILE.owner_email,
      DEFAULT_GYM_PROFILE.phone,
      DEFAULT_GYM_PROFILE.address,
      DEFAULT_GYM_PROFILE.services,
      "active",
      nowIso()
    );
    existing = db.prepare("SELECT * FROM gyms WHERE id = ?").get(id);
  }

  const next = {
    name: data.name !== undefined ? String(data.name).trim() || existing.name : existing.name,
    owner_name: data.owner_name !== undefined ? String(data.owner_name).trim() : existing.owner_name,
    owner_email: data.owner_email !== undefined ? String(data.owner_email).trim() : existing.owner_email,
    phone: data.phone !== undefined ? String(data.phone).trim() : existing.phone,
    address: data.address !== undefined ? String(data.address).trim() : existing.address,
    services: data.services !== undefined ? String(data.services).trim() : (existing.services || ""),
  };

  db.prepare(
    `UPDATE gyms SET name = ?, owner_name = ?, owner_email = ?, phone = ?, address = ?, services = ? WHERE id = ?`
  ).run(next.name, next.owner_name, next.owner_email, next.phone, next.address, next.services, id);

  return getGym(id);
}

module.exports = { getGym, updateGym };
