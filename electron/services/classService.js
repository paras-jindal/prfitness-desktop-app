const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const { AppError, newId, safeJsonParse, toInt } = require("./helpers");

function rowToClass(row) {
  if (!row) return null;
  const schedule = safeJsonParse(row.schedule, []);
  const enrolled = safeJsonParse(row.enrolled_members, []);
  return {
    class_id: row.id,
    gym_id: row.gym_id,
    class_name: row.class_name,
    trainer_id: row.trainer_id || "",
    trainer_name: row.trainer_name || "",
    schedule: Array.isArray(schedule) ? schedule : [],
    capacity: row.capacity || 20,
    enrolled_members: Array.isArray(enrolled) ? enrolled : [],
    status: row.status || "active",
  };
}

function createClass(gymId = DEFAULT_GYM_ID, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const clsId = newId();
  const schedule = Array.isArray(data.schedule) && typeof data.schedule[0] === "object"
    ? data.schedule
    : [];

  db.prepare(
    `INSERT INTO classes (id, gym_id, class_name, trainer_id, trainer_name, schedule, capacity, enrolled_members, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 'active')`
  ).run(
    clsId,
    id,
    String(data.class_name || "").trim(),
    data.trainer_id || "",
    data.trainer_name || "",
    JSON.stringify(schedule),
    toInt(data.capacity, 20) || 20
  );
  return rowToClass(db.prepare("SELECT * FROM classes WHERE id = ?").get(clsId));
}

function listClasses(gymId = DEFAULT_GYM_ID) {
  const db = getDb();
  return db
    .prepare("SELECT * FROM classes WHERE gym_id = ?")
    .all(gymId || DEFAULT_GYM_ID)
    .map(rowToClass);
}

function updateClass(gymId = DEFAULT_GYM_ID, classId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const existing = db
    .prepare("SELECT * FROM classes WHERE id = ? AND gym_id = ?")
    .get(classId, id);
  if (!existing) throw new AppError("Class not found", 404);

  const schedule = data.schedule !== undefined
    ? JSON.stringify(
        Array.isArray(data.schedule) && typeof data.schedule[0] === "object"
          ? data.schedule
          : []
      )
    : existing.schedule;

  db.prepare(
    `UPDATE classes
     SET class_name = ?, trainer_id = ?, trainer_name = ?, capacity = ?, status = ?, schedule = ?
     WHERE id = ? AND gym_id = ?`
  ).run(
    data.class_name ?? existing.class_name,
    data.trainer_id ?? existing.trainer_id,
    data.trainer_name ?? existing.trainer_name,
    data.capacity !== undefined ? toInt(data.capacity, existing.capacity) : existing.capacity,
    data.status ?? existing.status,
    schedule,
    classId,
    id
  );
  return rowToClass(db.prepare("SELECT * FROM classes WHERE id = ?").get(classId));
}

function deleteClass(gymId = DEFAULT_GYM_ID, classId) {
  updateClass(gymId, classId, { status: "cancelled" });
  return { deleted: true };
}

function enrollMember(gymId = DEFAULT_GYM_ID, classId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const memberId = typeof data === "string" ? data : data.member_id;

  const existing = db
    .prepare("SELECT * FROM classes WHERE id = ? AND gym_id = ?")
    .get(classId, id);
  if (!existing) throw new AppError("Class not found", 404);

  const member = db
    .prepare("SELECT id FROM members WHERE id = ? AND gym_id = ?")
    .get(memberId, id);
  if (!member) throw new AppError("Member not found", 404);

  const enrolled = safeJsonParse(existing.enrolled_members, []);
  if (enrolled.includes(memberId)) {
    throw new AppError("Member already enrolled in this class", 400);
  }
  if (enrolled.length >= (existing.capacity || 20)) {
    throw new AppError("Class is at full capacity", 400);
  }

  enrolled.push(memberId);
  db.prepare("UPDATE classes SET enrolled_members = ? WHERE id = ? AND gym_id = ?").run(
    JSON.stringify(enrolled),
    classId,
    id
  );
  return rowToClass(db.prepare("SELECT * FROM classes WHERE id = ?").get(classId));
}

module.exports = { createClass, listClasses, updateClass, deleteClass, enrollMember };
