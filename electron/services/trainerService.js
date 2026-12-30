const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const { AppError, newId, safeJsonParse } = require("./helpers");

function rowToTrainer(row) {
  if (!row) return null;
  return {
    trainer_id: row.id,
    gym_id: row.gym_id,
    name: row.name,
    specialization: row.specialization || "",
    email: row.email || "",
    phone: row.phone || "",
    status: row.status || "active",
  };
}

function rowToWorkout(row) {
  if (!row) return null;
  const exercises = safeJsonParse(row.exercises, []);
  return {
    plan_id: row.id,
    gym_id: row.gym_id,
    trainer_id: row.trainer_id,
    member_id: row.member_id || "",
    plan_name: row.plan_name,
    exercises: Array.isArray(exercises) ? exercises : [],
    duration: row.duration || "",
    notes: row.notes || "",
  };
}

function rowToDiet(row) {
  if (!row) return null;
  const meals = safeJsonParse(row.meals, []);
  return {
    plan_id: row.id,
    gym_id: row.gym_id,
    trainer_id: row.trainer_id,
    member_id: row.member_id || "",
    plan_name: row.plan_name,
    meals: Array.isArray(meals) ? meals : [],
    notes: row.notes || "",
  };
}

function createTrainer(gymId = DEFAULT_GYM_ID, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const trainerId = newId();
  db.prepare(
    `INSERT INTO trainers (id, gym_id, name, specialization, email, phone, status)
     VALUES (?, ?, ?, ?, ?, ?, 'active')`
  ).run(trainerId, id, data.name, data.specialization || "", data.email || "", data.phone || "");
  return rowToTrainer(db.prepare("SELECT * FROM trainers WHERE id = ?").get(trainerId));
}

function listTrainers(gymId = DEFAULT_GYM_ID) {
  const db = getDb();
  return db
    .prepare("SELECT * FROM trainers WHERE gym_id = ?")
    .all(gymId || DEFAULT_GYM_ID)
    .map(rowToTrainer);
}

function updateTrainer(gymId = DEFAULT_GYM_ID, trainerId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const existing = db.prepare("SELECT * FROM trainers WHERE id = ? AND gym_id = ?").get(trainerId, id);
  if (!existing) throw new AppError("Trainer not found", 404);

  db.prepare(
    `UPDATE trainers SET name = ?, specialization = ?, email = ?, phone = ?, status = ?
     WHERE id = ? AND gym_id = ?`
  ).run(
    data.name ?? existing.name,
    data.specialization ?? existing.specialization,
    data.email ?? existing.email,
    data.phone ?? existing.phone,
    data.status ?? existing.status,
    trainerId,
    id
  );
  return rowToTrainer(db.prepare("SELECT * FROM trainers WHERE id = ?").get(trainerId));
}

function deleteTrainer(gymId = DEFAULT_GYM_ID, trainerId) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const runTx = db.transaction(() => {
    db.prepare("DELETE FROM workout_plans WHERE trainer_id = ? AND gym_id = ?").run(trainerId, id);
    db.prepare("DELETE FROM diet_plans WHERE trainer_id = ? AND gym_id = ?").run(trainerId, id);
    const res = db.prepare("DELETE FROM trainers WHERE id = ? AND gym_id = ?").run(trainerId, id);
    if (res.changes === 0) throw new AppError("Trainer not found", 404);
  });
  runTx();
  return { deleted: true };
}

function createWorkoutPlan(gymId = DEFAULT_GYM_ID, trainerId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const trainer = db.prepare("SELECT id FROM trainers WHERE id = ? AND gym_id = ?").get(trainerId, id);
  if (!trainer) throw new AppError("Trainer not found", 404);
  if (data.member_id) {
    const member = db.prepare("SELECT id FROM members WHERE id = ? AND gym_id = ?").get(data.member_id, id);
    if (!member) throw new AppError("Member not found", 404);
  }
  const planId = newId();
  db.prepare(
    `INSERT INTO workout_plans (id, gym_id, trainer_id, member_id, plan_name, exercises, duration, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    planId,
    id,
    trainerId,
    data.member_id || "",
    data.plan_name,
    JSON.stringify(Array.isArray(data.exercises) ? data.exercises : []),
    data.duration || "",
    data.notes || ""
  );
  return rowToWorkout(db.prepare("SELECT * FROM workout_plans WHERE id = ?").get(planId));
}

function listWorkoutPlans(gymId = DEFAULT_GYM_ID, trainerId) {
  const db = getDb();
  return db
    .prepare("SELECT * FROM workout_plans WHERE gym_id = ? AND trainer_id = ?")
    .all(gymId || DEFAULT_GYM_ID, trainerId)
    .map(rowToWorkout);
}

function updateWorkoutPlan(gymId = DEFAULT_GYM_ID, trainerId, planId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const existing = db
    .prepare("SELECT * FROM workout_plans WHERE id = ? AND gym_id = ? AND trainer_id = ?")
    .get(planId, id, trainerId);
  if (!existing) throw new AppError("Workout plan not found", 404);

  db.prepare(
    `UPDATE workout_plans SET plan_name = ?, exercises = ?, duration = ?, notes = ?
     WHERE id = ? AND gym_id = ? AND trainer_id = ?`
  ).run(
    data.plan_name ?? existing.plan_name,
    data.exercises !== undefined ? JSON.stringify(data.exercises) : existing.exercises,
    data.duration ?? existing.duration,
    data.notes ?? existing.notes,
    planId,
    id,
    trainerId
  );
  return rowToWorkout(db.prepare("SELECT * FROM workout_plans WHERE id = ?").get(planId));
}

function deleteWorkoutPlan(gymId = DEFAULT_GYM_ID, trainerId, planId) {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM workout_plans WHERE id = ? AND gym_id = ? AND trainer_id = ?")
    .run(planId, gymId || DEFAULT_GYM_ID, trainerId);
  if (res.changes === 0) throw new AppError("Workout plan not found", 404);
  return { deleted: true };
}

function createDietPlan(gymId = DEFAULT_GYM_ID, trainerId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const trainer = db.prepare("SELECT id FROM trainers WHERE id = ? AND gym_id = ?").get(trainerId, id);
  if (!trainer) throw new AppError("Trainer not found", 404);
  if (data.member_id) {
    const member = db.prepare("SELECT id FROM members WHERE id = ? AND gym_id = ?").get(data.member_id, id);
    if (!member) throw new AppError("Member not found", 404);
  }
  const planId = newId();
  db.prepare(
    `INSERT INTO diet_plans (id, gym_id, trainer_id, member_id, plan_name, meals, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    planId,
    id,
    trainerId,
    data.member_id || "",
    data.plan_name,
    JSON.stringify(Array.isArray(data.meals) ? data.meals : []),
    data.notes || ""
  );
  return rowToDiet(db.prepare("SELECT * FROM diet_plans WHERE id = ?").get(planId));
}

function listDietPlans(gymId = DEFAULT_GYM_ID, trainerId) {
  const db = getDb();
  return db
    .prepare("SELECT * FROM diet_plans WHERE gym_id = ? AND trainer_id = ?")
    .all(gymId || DEFAULT_GYM_ID, trainerId)
    .map(rowToDiet);
}

function updateDietPlan(gymId = DEFAULT_GYM_ID, trainerId, planId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const existing = db
    .prepare("SELECT * FROM diet_plans WHERE id = ? AND gym_id = ? AND trainer_id = ?")
    .get(planId, id, trainerId);
  if (!existing) throw new AppError("Diet plan not found", 404);

  db.prepare(
    `UPDATE diet_plans SET plan_name = ?, meals = ?, notes = ?
     WHERE id = ? AND gym_id = ? AND trainer_id = ?`
  ).run(
    data.plan_name ?? existing.plan_name,
    data.meals !== undefined ? JSON.stringify(data.meals) : existing.meals,
    data.notes ?? existing.notes,
    planId,
    id,
    trainerId
  );
  return rowToDiet(db.prepare("SELECT * FROM diet_plans WHERE id = ?").get(planId));
}

function deleteDietPlan(gymId = DEFAULT_GYM_ID, trainerId, planId) {
  const db = getDb();
  const res = db
    .prepare("DELETE FROM diet_plans WHERE id = ? AND gym_id = ? AND trainer_id = ?")
    .run(planId, gymId || DEFAULT_GYM_ID, trainerId);
  if (res.changes === 0) throw new AppError("Diet plan not found", 404);
  return { deleted: true };
}

module.exports = {
  createTrainer,
  listTrainers,
  updateTrainer,
  deleteTrainer,
  createWorkoutPlan,
  listWorkoutPlans,
  updateWorkoutPlan,
  deleteWorkoutPlan,
  createDietPlan,
  listDietPlans,
  updateDietPlan,
  deleteDietPlan,
};
