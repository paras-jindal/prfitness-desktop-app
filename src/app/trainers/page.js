"use client";

import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect, useCallback } from "react";
import { gymApi } from "@/lib/api";
import ExportButtons from "@/components/ExportButtons";
import { exportToCsv, exportToExcel } from "@/lib/export";

export default function TrainersPage() {
  const gymId = DEFAULT_GYM_ID;
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", specialization: "", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const [expandedTrainer, setExpandedTrainer] = useState(null);
  const [workouts, setWorkouts] = useState([]);
  const [diets, setDiets] = useState([]);
  const [plansLoading, setPlansLoading] = useState(false);

  const [editingWorkout, setEditingWorkout] = useState(null);
  const [editingDiet, setEditingDiet] = useState(null);
  const [workoutForm, setWorkoutForm] = useState({ plan_name: "", duration: "", exercises: "", notes: "" });
  const [dietForm, setDietForm] = useState({ plan_name: "", meals: "", notes: "" });

  // Edit trainer state
  const [editingTrainer, setEditingTrainer] = useState(null);
  const [editForm, setEditForm] = useState({ name: "", specialization: "", email: "", phone: "", status: "active" });

  const loadTrainers = useCallback(() => {
    setLoading(true);
    gymApi.listTrainers(gymId).then(setTrainers).catch(console.error).finally(() => setLoading(false));
  }, [gymId]);

  useEffect(() => {
    let cancelled = false;
    gymApi.listTrainers(gymId)
      .then((data) => {
        if (!cancelled) setTrainers(data);
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gymId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await gymApi.createTrainer(gymId, form);
      setForm({ name: "", specialization: "", email: "", phone: "" });
      setShowForm(false);
      loadTrainers();
    } catch (e) { alert("Failed: " + e.message); }
    setSubmitting(false);
  };

  const openEditModal = (e, t) => {
    e.stopPropagation();
    setEditingTrainer(t);
    setEditForm({
      name: t.name || "",
      specialization: t.specialization || "",
      email: t.email || "",
      phone: t.phone || "",
      status: t.status || "active",
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await gymApi.updateTrainer(gymId, editingTrainer.trainer_id, editForm);
      setEditingTrainer(null);
      loadTrainers();
    } catch (err) {
      alert("Failed to update trainer: " + err.message);
    }
    setSubmitting(false);
  };

  const openWorkoutEdit = (w) => {
    setEditingWorkout(w);
    setWorkoutForm({
      plan_name: w.plan_name || "",
      duration: w.duration || "",
      exercises: (w.exercises || []).join("\n"),
      notes: w.notes || "",
    });
  };

  const handleWorkoutEditSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await gymApi.updateWorkoutPlan(gymId, editingWorkout.trainer_id, editingWorkout.plan_id, {
        ...workoutForm,
        exercises: workoutForm.exercises.split("\n").map(ex => ex.trim()).filter(ex => ex),
      });
      setEditingWorkout(null);
      toggleTrainer(expandedTrainer, true);
    } catch (err) { alert("Failed: " + err.message); }
    setSubmitting(false);
  };

  const openDietEdit = (d) => {
    setEditingDiet(d);
    setDietForm({
      plan_name: d.plan_name || "",
      meals: (d.meals || []).join("\n"),
      notes: d.notes || "",
    });
  };

  const handleDietEditSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await gymApi.updateDietPlan(gymId, editingDiet.trainer_id, editingDiet.plan_id, {
        ...dietForm,
        meals: dietForm.meals.split("\n").map(m => m.trim()).filter(m => m),
      });
      setEditingDiet(null);
      toggleTrainer(expandedTrainer, true);
    } catch (err) { alert("Failed: " + err.message); }
    setSubmitting(false);
  };

  const handleDeleteWorkout = async (w) => {
    if (!confirm("Are you sure you want to delete this workout plan?")) return;
    try {
      await gymApi.deleteWorkoutPlan(gymId, w.trainer_id, w.plan_id);
      toggleTrainer(expandedTrainer, true);
    } catch (err) { alert("Failed to delete: " + err.message); }
  };

  const handleDeleteDiet = async (d) => {
    if (!confirm("Are you sure you want to delete this diet plan?")) return;
    try {
      await gymApi.deleteDietPlan(gymId, d.trainer_id, d.plan_id);
      toggleTrainer(expandedTrainer, true);
    } catch (err) { alert("Failed to delete: " + err.message); }
  };

  const toggleTrainer = async (trainerId, forceReload = false) => {
    if (expandedTrainer === trainerId && !forceReload) {
      setExpandedTrainer(null);
      return;
    }
    setExpandedTrainer(trainerId);
    setPlansLoading(true);
    try {
      const [w, d] = await Promise.all([
        gymApi.listWorkoutPlans(gymId, trainerId),
        gymApi.listDietPlans(gymId, trainerId),
      ]);
      setWorkouts(w);
      setDiets(d);
    } catch (e) { console.error(e); }
    setPlansLoading(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-1 flex items-center gap-2">
            <span>🏆</span> <span>Trainers</span>
          </h1>
          <p className="text-muted text-sm">Manage gym trainers, workout schedules, and diet programs</p>
        </div>
        <div className="flex items-center gap-3">
          <ExportButtons
            label="Export trainers"
            disabled={trainers.length === 0}
            onExportCsv={() =>
              exportToCsv({
                label: "trainers",
                columns: [
                  { key: "name", header: "Name" },
                  { key: "specialization", header: "Specialization" },
                  { key: "phone", header: "Phone" },
                  { key: "email", header: "Email" },
                  { key: "status", header: "Status" },
                ],
                rows: trainers,
              })
            }
            onExportExcel={() =>
              exportToExcel({
                label: "trainers",
                sheets: [
                  {
                    name: "Trainers",
                    columns: [
                      { key: "name", header: "Name", width: 22 },
                      { key: "specialization", header: "Specialization", width: 24 },
                      { key: "phone", header: "Phone", width: 16 },
                      { key: "email", header: "Email", width: 24 },
                      { key: "status", header: "Status", width: 12 },
                    ],
                    rows: trainers,
                  },
                ],
              })
            }
          />
          <button id="add-trainer-btn" onClick={() => setShowForm(!showForm)} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent hover:from-primary-dark hover:to-accent text-white font-semibold text-sm transition-all hover:scale-105 shadow-lg shadow-primary/20">
            + Add Trainer
          </button>
        </div>
      </div>

      {/* Add Form */}
      {showForm && (
        <form onSubmit={handleAdd} className="glass rounded-2xl p-6 mb-6 animate-fade-in-up border border-white/10 shadow-xl">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold text-foreground">Add New Trainer</h3>
            <button type="button" onClick={() => setShowForm(false)} className="text-muted hover:text-foreground">✕</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">Full Name *</label>
              <input id="trainer-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Amit Kumar" className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">Specialization</label>
              <input id="trainer-spec" value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} placeholder="e.g. Strength & Conditioning" className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">Email</label>
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="e.g. amit@gym.com" className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">Phone Number</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="e.g. +91 98765 43210" className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-6">
            <button type="button" onClick={() => setShowForm(false)} className="px-5 py-2 rounded-xl border border-white/10 text-muted hover:text-foreground text-sm">Cancel</button>
            <button type="submit" disabled={submitting} className="px-6 py-2 rounded-xl bg-primary text-white font-semibold text-sm disabled:opacity-50 hover:bg-primary-dark transition-all">{submitting ? "Adding..." : "Add Trainer →"}</button>
          </div>
        </form>
      )}

      {/* Edit Trainer Modal */}
      {editingTrainer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="glass max-w-lg w-full rounded-3xl p-6 border border-white/10 shadow-2xl animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <span>✏️</span> <span>Edit Trainer Details</span>
              </h3>
              <button
                onClick={() => setEditingTrainer(null)}
                className="w-8 h-8 rounded-xl bg-surface-light hover:bg-white/10 text-muted hover:text-foreground flex items-center justify-center transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Full Name *</label>
                <input
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                />
              </div>

              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Specialization</label>
                <input
                  value={editForm.specialization}
                  onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Email</label>
                  <input
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Phone</label>
                  <input
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                >
                  <option value="active">🟢 Active</option>
                  <option value="inactive">🔴 Inactive</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-white/10 mt-6">
                <button
                  type="button"
                  onClick={() => setEditingTrainer(null)}
                  className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent hover:from-primary-dark hover:to-accent text-white font-semibold disabled:opacity-50 transition-all shadow-lg shadow-primary/20"
                >
                  {submitting ? "Saving..." : "Save Changes →"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Trainer Cards */}
      {loading ? (
        <div className="text-center text-muted py-12 animate-pulse">Loading trainers...</div>
      ) : trainers.length === 0 ? (
        <div className="glass rounded-2xl p-12 text-center text-muted border border-white/5">
          <div className="text-4xl mb-3">🏆</div>
          <h4 className="text-base font-bold text-foreground mb-1">No trainers added yet</h4>
          <p className="text-xs text-muted mb-4">Add your trainers to start assigning workout schedules and diet programs.</p>
        </div>
      ) : (
        <div className="space-y-4 stagger">
          {trainers.map((t) => (
            <div key={t.trainer_id} className="glass rounded-2xl overflow-hidden border border-white/5 transition-all hover:border-white/10">
              {/* Trainer Header */}
              <div className="w-full px-6 py-5 flex items-center justify-between hover:bg-surface-light/30 transition-colors">
                <button
                  onClick={() => toggleTrainer(t.trainer_id)}
                  className="flex items-center gap-4 flex-1 text-left"
                >
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-accent to-orange-500 flex items-center justify-center text-xl shadow-md">
                    🏆
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">{t.name}</h3>
                    <p className="text-xs text-muted mt-0.5">{t.specialization || "General Trainer"} • {t.email || "No email"}{t.phone ? ` • 📞 ${t.phone}` : ""}</p>
                  </div>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    onClick={(e) => openEditModal(e, t)}
                    className="px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-primary-light border border-white/10 transition-all hover:scale-105 flex items-center gap-1.5"
                    title="Edit trainer details"
                  >
                    <span>✏️</span> <span>Edit Details</span>
                  </button>

                  <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${t.status === "active" ? "bg-success/20 text-success border border-success/30" : "bg-danger/20 text-danger border border-danger/30"}`}>
                    {t.status}
                  </span>

                  <button
                    onClick={() => toggleTrainer(t.trainer_id)}
                    className={`p-2 rounded-xl text-muted hover:text-foreground transition-transform ${expandedTrainer === t.trainer_id ? "rotate-180 bg-white/5" : ""}`}
                  >
                    ▼
                  </button>
                </div>
              </div>

              {/* Expanded Plans */}
              {expandedTrainer === t.trainer_id && (
                <div className="border-t border-white/5 px-6 py-6 bg-black/10 animate-fade-in-up">
                  {plansLoading ? (
                    <div className="text-center text-muted py-4 animate-pulse text-sm">Loading assigned workout & diet plans...</div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Workout Plans */}
                      <div>
                        <h4 className="text-sm font-bold text-primary-light mb-3 flex items-center gap-2">
                          <span>💪</span> <span>Assigned Workout Plans ({workouts.length})</span>
                        </h4>
                        {workouts.length === 0 ? (
                          <p className="text-xs text-muted bg-surface-light/50 p-4 rounded-xl border border-white/5">No workout plans created by this trainer yet.</p>
                        ) : (
                          <div className="space-y-3">
                            {workouts.map((w) => (
                              <div key={w.plan_id} className="glass-light rounded-xl p-4 border border-white/5 relative group">
                                <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-all">
                                  <button
                                    onClick={() => openWorkoutEdit(w)}
                                    className="w-7 h-7 rounded-lg bg-surface hover:bg-white/10 flex items-center justify-center border border-white/10"
                                    title="Edit"
                                  >
                                    ✏️
                                  </button>
                                  <button
                                    onClick={() => handleDeleteWorkout(w)}
                                    className="w-7 h-7 rounded-lg bg-danger/10 text-danger hover:bg-danger/20 flex items-center justify-center border border-danger/20"
                                    title="Delete"
                                  >
                                    ✕
                                  </button>
                                </div>
                                <h5 className="font-bold text-foreground text-sm mb-1">{w.plan_name}</h5>
                                <p className="text-xs text-muted mb-2.5">Duration: <span className="text-foreground font-medium">{w.duration || "—"}</span></p>
                                <div className="flex flex-wrap gap-1.5">
                                  {w.exercises.map((ex, i) => (
                                    <span key={i} className="px-2.5 py-1 rounded-lg bg-surface text-xs text-primary-light border border-primary/20 font-medium">{ex}</span>
                                  ))}
                                </div>
                                {w.notes && <p className="text-xs text-muted/70 mt-2.5 italic bg-black/20 p-2 rounded-lg">💬 {w.notes}</p>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Diet Plans */}
                      <div>
                        <h4 className="text-sm font-bold text-accent-light mb-3 flex items-center gap-2">
                          <span>🥗</span> <span>Assigned Diet Plans ({diets.length})</span>
                        </h4>
                        {diets.length === 0 ? (
                          <p className="text-xs text-muted bg-surface-light/50 p-4 rounded-xl border border-white/5">No diet plans created by this trainer yet.</p>
                        ) : (
                          <div className="space-y-3">
                            {diets.map((d) => (
                              <div key={d.plan_id} className="glass-light rounded-xl p-4 border border-white/5 relative group">
                                <div className="absolute top-3 right-3 flex gap-2 opacity-0 group-hover:opacity-100 transition-all">
                                  <button
                                    onClick={() => openDietEdit(d)}
                                    className="w-7 h-7 rounded-lg bg-surface hover:bg-white/10 flex items-center justify-center border border-white/10"
                                    title="Edit"
                                  >
                                    ✏️
                                  </button>
                                  <button
                                    onClick={() => handleDeleteDiet(d)}
                                    className="w-7 h-7 rounded-lg bg-danger/10 text-danger hover:bg-danger/20 flex items-center justify-center border border-danger/20"
                                    title="Delete"
                                  >
                                    ✕
                                  </button>
                                </div>
                                <h5 className="font-bold text-foreground text-sm mb-2">{d.plan_name}</h5>
                                <ul className="space-y-1.5">
                                  {d.meals.map((meal, i) => (
                                    <li key={i} className="text-xs text-muted flex items-start gap-2 bg-surface/50 px-2.5 py-1 rounded-md">
                                      <span className="text-accent font-bold">•</span> <span className="text-foreground">{meal}</span>
                                    </li>
                                  ))}
                                </ul>
                                {d.notes && <p className="text-xs text-muted/70 mt-2.5 italic bg-black/20 p-2 rounded-lg">💬 {d.notes}</p>}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Edit Workout Modal */}
      {editingWorkout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="glass max-w-lg w-full rounded-3xl p-6 border border-white/10 shadow-2xl animate-scale-up">
            <h3 className="text-lg font-bold text-foreground mb-4">Edit Workout Plan</h3>
            <form onSubmit={handleWorkoutEditSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Plan Name *</label>
                <input required value={workoutForm.plan_name} onChange={e => setWorkoutForm({...workoutForm, plan_name: e.target.value})} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Duration</label>
                <input value={workoutForm.duration} onChange={e => setWorkoutForm({...workoutForm, duration: e.target.value})} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Exercises (One per line)</label>
                <textarea rows="4" value={workoutForm.exercises} onChange={e => setWorkoutForm({...workoutForm, exercises: e.target.value})} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Notes</label>
                <input value={workoutForm.notes} onChange={e => setWorkoutForm({...workoutForm, notes: e.target.value})} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-white/10 mt-6">
                <button type="button" onClick={() => setEditingWorkout(null)} className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground">Cancel</button>
                <button type="submit" disabled={submitting} className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold transition-all">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Diet Modal */}
      {editingDiet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="glass max-w-lg w-full rounded-3xl p-6 border border-white/10 shadow-2xl animate-scale-up">
            <h3 className="text-lg font-bold text-foreground mb-4">Edit Diet Plan</h3>
            <form onSubmit={handleDietEditSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Plan Name *</label>
                <input required value={dietForm.plan_name} onChange={e => setDietForm({...dietForm, plan_name: e.target.value})} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Meals (One per line)</label>
                <textarea rows="4" value={dietForm.meals} onChange={e => setDietForm({...dietForm, meals: e.target.value})} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
              </div>
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Notes</label>
                <input value={dietForm.notes} onChange={e => setDietForm({...dietForm, notes: e.target.value})} className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-white/10 mt-6">
                <button type="button" onClick={() => setEditingDiet(null)} className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground">Cancel</button>
                <button type="submit" disabled={submitting} className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold transition-all">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
