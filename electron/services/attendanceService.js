const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const { AppError, newId, todayDateStr, nowTimeStr } = require("./helpers");

function rowToAttendance(row) {
  if (!row) return null;
  return {
    gym_id: row.gym_id,
    member_id: row.member_id,
    member_name: row.member_name || "",
    date: row.date || "",
    check_in_time: row.check_in_time || "",
    check_out_time: row.check_out_time || "",
  };
}

function checkIn(gymId = DEFAULT_GYM_ID, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const member = db
    .prepare("SELECT * FROM members WHERE id = ? AND gym_id = ?")
    .get(data.member_id, id);
  if (!member) {
    throw new AppError("Member not found", 404);
  }

  const today = data.date || todayDateStr();
  const openRecord = db
    .prepare(
      `SELECT id FROM attendance
       WHERE gym_id = ? AND member_id = ? AND date = ? AND check_out_time = ''`
    )
    .get(id, data.member_id, today);
  if (openRecord) {
    throw new AppError("Member is already checked in today", 400);
  }

  const recId = newId();
  const memberName = String(data.member_name || "").trim() || member.name;
  db.prepare(
    `INSERT INTO attendance (id, gym_id, member_id, member_name, date, check_in_time, check_out_time)
     VALUES (?, ?, ?, ?, ?, ?, '')`
  ).run(recId, id, data.member_id, memberName, today, nowTimeStr());

  return rowToAttendance(db.prepare("SELECT * FROM attendance WHERE id = ?").get(recId));
}

function checkOut(gymId = DEFAULT_GYM_ID, date, memberId) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  let record = db
    .prepare(
      `SELECT * FROM attendance
       WHERE gym_id = ? AND date = ? AND member_id = ? AND check_out_time = ''
       ORDER BY check_in_time DESC LIMIT 1`
    )
    .get(id, date, memberId);

  if (!record) {
    record = db
      .prepare(
        `SELECT * FROM attendance
         WHERE gym_id = ? AND date = ? AND member_id = ?
         ORDER BY check_in_time DESC LIMIT 1`
      )
      .get(id, date, memberId);
  }
  if (!record) {
    throw new AppError("Attendance record not found", 404);
  }

  db.prepare("UPDATE attendance SET check_out_time = ? WHERE id = ?").run(nowTimeStr(), record.id);
  return rowToAttendance(db.prepare("SELECT * FROM attendance WHERE id = ?").get(record.id));
}

function getAttendance(gymId = DEFAULT_GYM_ID, date) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  return db
    .prepare("SELECT * FROM attendance WHERE gym_id = ? AND date = ? ORDER BY check_in_time DESC")
    .all(id, date)
    .map(rowToAttendance);
}

function getMemberAttendance(gymId = DEFAULT_GYM_ID, memberId) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  return db
    .prepare("SELECT * FROM attendance WHERE gym_id = ? AND member_id = ? ORDER BY date DESC")
    .all(id, memberId)
    .map(rowToAttendance);
}

module.exports = { checkIn, checkOut, getAttendance, getMemberAttendance };
