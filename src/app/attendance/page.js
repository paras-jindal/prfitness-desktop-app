"use client";

import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect, useCallback } from "react";
import { gymApi } from "@/lib/api";
import { findMemberByPhoneLocal } from "@/lib/phone";
import QuickRegisterMemberModal from "@/components/QuickRegisterMemberModal";
import MemberAvatar, { PhotoLightbox } from "@/components/MemberAvatar";
import ExportButtons from "@/components/ExportButtons";
import { exportToCsv, exportToExcel } from "@/lib/export";

export default function AttendancePage() {
  const gymId = DEFAULT_GYM_ID;
  const [records, setRecords] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [selectedMember, setSelectedMember] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [checking, setChecking] = useState(false);
  const [phoneQuery, setPhoneQuery] = useState("");
  const [phoneStatus, setPhoneStatus] = useState("");
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [lightbox, setLightbox] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [att, mem] = await Promise.all([
        gymApi.getAttendance(gymId, date),
        gymApi.listMembers(gymId, "active"),
      ]);
      setRecords(att);
      setMembers(mem);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [gymId, date]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      gymApi.getAttendance(gymId, date),
      gymApi.listMembers(gymId, "active"),
    ])
      .then(([att, mem]) => {
        if (!cancelled) {
          setRecords(att);
          setMembers(mem);
        }
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gymId, date]);

  const handleCheckIn = async () => {
    if (!selectedMember) return;
    setChecking(true);
    try {
      const member = members.find((m) => m.member_id === selectedMember);
      await gymApi.checkIn(gymId, { member_id: selectedMember, member_name: member?.name || "" });
      setSelectedMember("");
      loadData();
    } catch (e) { alert("Failed: " + e.message); }
    setChecking(false);
  };

  const handleCheckOut = async (memberId) => {
    try {
      await gymApi.checkOut(gymId, date, memberId);
      loadData();
    } catch (e) { alert("Failed: " + e.message); }
  };

  const checkedInIds = new Set(records.map((r) => r.member_id));

  // Filter attendance records by search term
  const filteredRecords = records.filter((r) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      (r.member_name && r.member_name.toLowerCase().includes(q)) ||
      (r.member_id && r.member_id.toLowerCase().includes(q))
    );
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-1">Attendance</h1>
          <p className="text-muted">Daily check-in management and chronological search</p>
        </div>
        <div className="flex items-center gap-3">
          <ExportButtons
            label="Export attendance"
            disabled={filteredRecords.length === 0}
            onExportCsv={() =>
              exportToCsv({
                label: `attendance_${date}`,
                columns: [
                  { key: "date", header: "Date" },
                  { key: "member_name", header: "Member Name" },
                  { key: "check_in_time", header: "Check-In Time" },
                  { key: "check_out_time", header: "Check-Out Time" },
                  { key: "status", header: "Status", format: (r) => (r.check_out_time ? "Completed" : "In Gym") },
                ],
                rows: filteredRecords,
              })
            }
            onExportExcel={() =>
              exportToExcel({
                label: `attendance_${date}`,
                sheets: [
                  {
                    name: "Attendance",
                    columns: [
                      { key: "date", header: "Date", width: 14 },
                      { key: "member_name", header: "Member Name", width: 24 },
                      { key: "check_in_time", header: "Check-In Time", width: 15 },
                      { key: "check_out_time", header: "Check-Out Time", width: 15 },
                      { key: "status", header: "Status", width: 14, format: (r) => (r.check_out_time ? "Completed" : "In Gym") },
                    ],
                    rows: filteredRecords,
                  },
                ],
              })
            }
          />
          <div className="glass rounded-xl px-4 py-2 text-2xl font-bold gradient-text">
            {records.length}
            <span className="text-sm text-muted ml-2 font-normal">today</span>
          </div>
        </div>
      </div>

      {/* Date Picker + Check-in */}
      <div className="glass rounded-2xl p-6 mb-8 flex flex-col lg:flex-row gap-4 items-end border border-white/5">
        <div className="flex-1 w-full">
          <label className="block text-sm text-muted mb-1.5">Date</label>
          <input
            id="attendance-date"
            type="date"
            style={{ colorScheme: "dark" }}
            onClick={(e) => e.target.showPicker && e.target.showPicker()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50 cursor-pointer"
          />
        </div>
        <div className="flex-1 w-full">
          <label className="block text-sm text-muted mb-1.5">Phone Lookup</label>
          <div className="flex gap-2">
            <input
              id="attendance-phone-lookup"
              type="tel"
              value={phoneQuery}
              onChange={(e) => {
                setPhoneQuery(e.target.value);
                setPhoneStatus("");
              }}
              placeholder="Phone number..."
              className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
            />
            <button
              type="button"
              onClick={async () => {
                if (!phoneQuery.trim()) return;
                const localMatch = findMemberByPhoneLocal(members, phoneQuery);
                if (localMatch) {
                  setSelectedMember(localMatch.member_id);
                  setPhoneStatus(`✓ ${localMatch.name}`);
                  return;
                }
                try {
                  const remote = await gymApi.lookupMemberByPhone(gymId, phoneQuery);
                  setMembers((prev) => (prev.some((m) => m.member_id === remote.member_id) ? prev : [...prev, remote]));
                  setSelectedMember(remote.member_id);
                  setPhoneStatus(`✓ ${remote.name}`);
                } catch {
                  setShowRegisterModal(true);
                }
              }}
              className="px-3.5 py-2.5 rounded-xl bg-primary/20 hover:bg-primary/30 text-primary-light border border-primary/30 text-xs font-semibold whitespace-nowrap"
            >
              Find
            </button>
          </div>
          {phoneStatus && <p className="text-[11px] text-emerald-400 mt-1 font-semibold">{phoneStatus}</p>}
        </div>
        <div className="flex-1 w-full">
          <label className="block text-sm text-muted mb-1.5">Quick Check-in</label>
          <select
            id="checkin-member-select"
            value={selectedMember}
            onChange={(e) => setSelectedMember(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
          >
            <option value="">Select a member...</option>
            {members.filter((m) => !checkedInIds.has(m.member_id)).map((m) => (
              <option key={m.member_id} value={m.member_id}>
                {m.name} {m.phone ? `(${m.phone})` : ""}
              </option>
            ))}
          </select>
        </div>
        <button
          id="checkin-btn"
          onClick={handleCheckIn}
          disabled={!selectedMember || checking}
          className="px-6 py-2.5 rounded-xl bg-success hover:bg-success/80 text-white font-medium transition-all disabled:opacity-50 whitespace-nowrap shadow-lg shadow-success/20"
        >
          {checking ? "Checking in..." : "✅ Check In"}
        </button>
      </div>

      {/* Selected Member Photo Verification Card */}
      {selectedMember && (() => {
        const previewMember = members.find((m) => m.member_id === selectedMember);
        if (!previewMember) return null;
        return (
          <div className="glass rounded-2xl p-4 mb-6 border border-primary/25 flex items-center gap-4 animate-fade-in-up">
            <MemberAvatar
              name={previewMember.name}
              filename={previewMember.photo_filename}
              size="lg"
              onClick={(url) => {
                if (url) setLightbox({ name: previewMember.name, url });
              }}
            />
            <div>
              <p className="text-sm font-bold text-foreground">{previewMember.name}</p>
              <p className="text-xs text-muted">{previewMember.phone || "No phone"} • Ready to check in</p>
            </div>
          </div>
        );
      })()}

      {/* Records */}
      <div className="glass rounded-2xl overflow-hidden border border-white/5">
        <div className="px-6 py-4 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/[0.02]">
          <h3 className="font-semibold text-foreground">
            Attendance Log — {new Date(date + "T00:00:00").toLocaleDateString("en", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </h3>
          <div className="relative max-w-xs w-full">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="🔍 Search attendance by member..."
              className="w-full px-3 py-1.5 rounded-xl bg-surface-light border border-white/10 text-xs text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
            />
            {searchTerm && (
              <button onClick={() => setSearchTerm("")} className="absolute right-3 top-2 text-xs text-muted hover:text-foreground">
                ✕
              </button>
            )}
          </div>
        </div>
        {loading ? (
          <div className="p-12 text-center text-muted">Loading attendance logs...</div>
        ) : filteredRecords.length === 0 ? (
          <div className="p-12 text-center text-muted">No attendance records found matching criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-muted bg-white/[0.02]">
                  <th className="px-6 py-4 font-medium">Member Name</th>
                  <th className="px-6 py-4 font-medium">Check-in Time</th>
                  <th className="px-6 py-4 font-medium">Check-out Time</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredRecords.map((r) => {
                  const memberObj = members.find((m) => m.member_id === r.member_id);
                  return (
                  <tr key={r.member_id} className="hover:bg-surface-light/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar
                          name={r.member_name || r.member_id.slice(0, 8)}
                          filename={memberObj?.photo_filename || ""}
                          size="sm"
                          onClick={(url) => {
                            if (url) setLightbox({ name: r.member_name || "Member", url });
                          }}
                        />
                        <span className="font-semibold text-foreground">{r.member_name || r.member_id.slice(0, 8)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono text-success">{r.check_in_time}</td>
                    <td className="px-6 py-4 font-mono">{r.check_out_time || <span className="text-muted">—</span>}</td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${r.check_out_time ? "bg-surface-lighter text-muted border border-white/5" : "bg-success/20 text-success border border-success/30 animate-pulse"}`}>
                        {r.check_out_time ? "Completed" : "In Gym"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {!r.check_out_time && (
                        <button onClick={() => handleCheckOut(r.member_id)} className="px-4 py-1.5 rounded-xl bg-accent/20 text-accent border border-accent/30 text-xs hover:bg-accent/30 transition-colors font-medium">
                          Check Out
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {showRegisterModal && (
        <QuickRegisterMemberModal
          gymId={gymId}
          initialPhone={phoneQuery}
          members={members}
          mode="api"
          onClose={() => setShowRegisterModal(false)}
          onSuccess={(created) => {
            setMembers((prev) => [...prev, created]);
            setSelectedMember(created.member_id);
            setPhoneStatus(`✓ ${created.name}`);
            setShowRegisterModal(false);
          }}
        />
      )}
      {lightbox && (
        <PhotoLightbox
          name={lightbox.name}
          url={lightbox.url}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}
