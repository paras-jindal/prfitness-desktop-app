"use client";

import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect, useCallback } from "react";
import { gymApi } from "@/lib/api";
import ExportButtons from "@/components/ExportButtons";
import { exportToCsv, exportToExcel } from "@/lib/export";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_COLORS = {
  Monday: "bg-blue-500/20 text-blue-400",
  Tuesday: "bg-purple-500/20 text-purple-400",
  Wednesday: "bg-success/20 text-success",
  Thursday: "bg-accent/20 text-accent",
  Friday: "bg-pink-500/20 text-pink-400",
  Saturday: "bg-cyan-500/20 text-cyan-400",
  Sunday: "bg-red-500/20 text-red-400",
};

export default function ClassesPage() {
  const gymId = DEFAULT_GYM_ID;
  const [classes, setClasses] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ class_name: "", trainer_id: "", capacity: 20, schedule: [] });
  const [scheduleDay, setScheduleDay] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cls, trs] = await Promise.all([gymApi.listClasses(gymId), gymApi.listTrainers(gymId)]);
      setClasses(cls);
      setTrainers(trs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [gymId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([gymApi.listClasses(gymId), gymApi.listTrainers(gymId)])
      .then(([cls, trs]) => {
        if (!cancelled) {
          setClasses(cls);
          setTrainers(trs);
        }
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gymId]);

  const addScheduleSlot = () => {
    if (!scheduleDay || !scheduleTime) return;
    setForm({ ...form, schedule: [...form.schedule, { day: scheduleDay, time: scheduleTime }] });
    setScheduleDay("");
    setScheduleTime("");
  };

  const removeSlot = (i) => {
    setForm({ ...form, schedule: form.schedule.filter((_, idx) => idx !== i) });
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const trainer = trainers.find((t) => t.trainer_id === form.trainer_id);
      await gymApi.createClass(gymId, { ...form, trainer_name: trainer?.name || "" });
      setForm({ class_name: "", trainer_id: "", capacity: 20, schedule: [] });
      setShowForm(false);
      loadData();
    } catch (e) { alert("Failed: " + e.message); }
    setSubmitting(false);
  };

  const handleCancel = async (classId) => {
    if (!confirm("Cancel this class?")) return;
    try {
      await gymApi.deleteClass(gymId, classId);
      loadData();
    } catch (e) { alert("Failed: " + e.message); }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-1">Classes</h1>
          <p className="text-muted">Schedule and manage group classes and batches</p>
        </div>
        <div className="flex items-center gap-3">
          <ExportButtons
            label="Export classes"
            disabled={classes.length === 0}
            onExportCsv={() =>
              exportToCsv({
                label: "classes",
                columns: [
                  { key: "class_name", header: "Class Name" },
                  { key: "trainer_name", header: "Trainer" },
                  { key: "schedule", header: "Schedule", format: (c) => (c.schedule || []).map((s) => `${s.day} ${s.time}`).join("; ") },
                  { key: "enrolled", header: "Enrolled", format: (c) => (c.enrolled_members || []).length },
                  { key: "capacity", header: "Capacity" },
                  { key: "status", header: "Status" },
                ],
                rows: classes,
              })
            }
            onExportExcel={() =>
              exportToExcel({
                label: "classes",
                sheets: [
                  {
                    name: "Classes",
                    columns: [
                      { key: "class_name", header: "Class Name", width: 24 },
                      { key: "trainer_name", header: "Trainer", width: 20 },
                      { key: "schedule", header: "Schedule", width: 32, format: (c) => (c.schedule || []).map((s) => `${s.day} ${s.time}`).join("; ") },
                      { key: "enrolled", header: "Enrolled", width: 10, format: (c) => (c.enrolled_members || []).length },
                      { key: "capacity", header: "Capacity", width: 10 },
                      { key: "status", header: "Status", width: 12 },
                    ],
                    rows: classes,
                  },
                ],
              })
            }
          />
          <button id="add-class-btn" onClick={() => setShowForm(!showForm)} className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-medium text-sm transition-all hover:scale-105">
            + New Class
          </button>
        </div>
      </div>

      {/* Add Form */}
      {showForm && (
        <form onSubmit={handleAdd} className="glass rounded-2xl p-6 mb-6 animate-fade-in-up">
          <h3 className="text-lg font-semibold mb-4">Create New Class</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <input id="class-name" required value={form.class_name} onChange={(e) => setForm({ ...form, class_name: e.target.value })} placeholder="Class name" className="px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
            <select id="class-trainer" value={form.trainer_id} onChange={(e) => setForm({ ...form, trainer_id: e.target.value })} className="px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50">
              <option value="">Select Trainer (optional)</option>
              {trainers.map((t) => <option key={t.trainer_id} value={t.trainer_id}>{t.name}</option>)}
            </select>
            <input id="class-capacity" type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: parseInt(e.target.value) })} placeholder="Capacity" className="px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50" />
          </div>

          {/* Schedule Builder */}
          <div className="mb-4">
            <label className="block text-sm text-muted mb-2">Schedule</label>
            <div className="flex gap-2 mb-3">
              <select value={scheduleDay} onChange={(e) => setScheduleDay(e.target.value)} className="flex-1 px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50">
                <option value="">Day</option>
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <input value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} placeholder="e.g. 06:00-07:00" className="flex-1 px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50" />
              <button type="button" onClick={addScheduleSlot} className="px-4 py-2 rounded-xl bg-surface-lighter text-foreground hover:bg-primary/20 transition-colors">+ Add</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {form.schedule.map((s, i) => (
                <span key={i} className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-2 ${DAY_COLORS[s.day] || "bg-surface-lighter text-muted"}`}>
                  {s.day} {s.time}
                  <button type="button" onClick={() => removeSlot(i)} className="hover:text-danger">×</button>
                </span>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setShowForm(false)} className="px-5 py-2 rounded-xl border border-white/10 text-muted hover:text-foreground">Cancel</button>
            <button type="submit" disabled={submitting} className="px-6 py-2 rounded-xl bg-primary text-white font-medium disabled:opacity-50">{submitting ? "Creating..." : "Create Class"}</button>
          </div>
        </form>
      )}

      {/* Class Cards */}
      {loading ? (
        <div className="text-center text-muted py-12">Loading classes...</div>
      ) : classes.length === 0 ? (
        <div className="glass rounded-2xl p-12 text-center text-muted">No classes yet.</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 stagger">
          {classes.map((cls) => (
            <div key={cls.class_id} className={`glass rounded-2xl p-6 transition-all hover:scale-[1.02] ${cls.status === "cancelled" ? "opacity-50" : ""}`}>
              <div className="flex items-start justify-between mb-4">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-purple-500 flex items-center justify-center text-lg">
                  📅
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${cls.status === "active" ? "bg-success/20 text-success" : "bg-danger/20 text-danger"}`}>
                  {cls.status}
                </span>
              </div>

              <h3 className="text-lg font-semibold mb-1">{cls.class_name}</h3>
              <p className="text-sm text-muted mb-3">
                {cls.trainer_name || "No trainer"} • Cap: {cls.capacity}
              </p>

              {/* Schedule Tags */}
              <div className="flex flex-wrap gap-1.5 mb-4">
                {(cls.schedule || []).map((s, i) => (
                  <span key={i} className={`px-2.5 py-1 rounded-lg text-xs font-medium ${DAY_COLORS[s.day] || "bg-surface-lighter text-muted"}`}>
                    {s.day?.slice(0, 3)} {s.time}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-white/5">
                <span className="text-xs text-muted">
                  {(cls.enrolled_members || []).length} enrolled
                </span>
                {cls.status === "active" && (
                  <button onClick={() => handleCancel(cls.class_id)} className="px-3 py-1.5 rounded-lg bg-danger/20 text-danger text-xs hover:bg-danger/30 transition-colors">
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Weekly Calendar View */}
      {!loading && classes.length > 0 && (
        <div className="glass rounded-2xl p-6 mt-8">
          <h3 className="text-lg font-semibold mb-4">Weekly Schedule</h3>
          <div className="grid grid-cols-7 gap-2">
            {DAYS.map((day) => (
              <div key={day} className="text-center">
                <p className="text-xs font-semibold text-muted mb-2">{day.slice(0, 3)}</p>
                <div className="space-y-1.5">
                  {classes
                    .filter((c) => c.status === "active" && (c.schedule || []).some((s) => s.day === day))
                    .map((c) => {
                      const slot = c.schedule.find((s) => s.day === day);
                      return (
                        <div key={c.class_id} className={`p-2 rounded-lg text-xs ${DAY_COLORS[day]}`}>
                          <p className="font-medium truncate">{c.class_name}</p>
                          <p className="opacity-70">{slot?.time}</p>
                        </div>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
