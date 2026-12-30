"use client";

import { useRouter } from "next/navigation";
import { DEFAULT_GYM_ID } from "@/lib/gym";
import { useState, useEffect, useCallback } from "react";
import { gymApi } from "@/lib/api";
import { triggerExcelTemplateDownload } from "@/lib/phone";
import BulkUploadModal from "@/components/BulkUploadModal";
import ReferralField from "@/components/ReferralField";
import MemberAvatar, { PhotoLightbox, primePhotoCache, invalidatePhotoCache } from "@/components/MemberAvatar";
import PhotoCaptureModal from "@/components/PhotoCaptureModal";
import ExportButtons from "@/components/ExportButtons";
import { exportToCsv, exportToExcel } from "@/lib/export";

export default function MembersPage() {
  const router = useRouter();
  const gymId = DEFAULT_GYM_ID;
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [gymSettings, setGymSettings] = useState(null);
  
  // Member 360 Profile Modal states
  const [selectedMember, setSelectedMember] = useState(null);
  const [activeTab, setActiveTab] = useState("profile"); // profile | billing | attendance
  const [memberSubs, setMemberSubs] = useState([]);
  const [memberAtt, setMemberAtt] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [freezeModalSub, setFreezeModalSub] = useState(null);
  const [freezeDays, setFreezeDays] = useState(14);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [editingReferral, setEditingReferral] = useState(null);
  const [pendingNewPhoto, setPendingNewPhoto] = useState("");
  const [photoModalTarget, setPhotoModalTarget] = useState(null); // "new" | member object | null
  const [photoBusy, setPhotoBusy] = useState(false);
  const [lightbox, setLightbox] = useState(null); // { name, url }

  // Start & End Subscription states
  const [showStartSubModal, setShowStartSubModal] = useState(false);
  const [startSubForm, setStartSubForm] = useState(() => ({
    plan_name: "Monthly Basic",
    amount: "2000",
    paid_amount: "2000",
    payment_mode: "Cash",
    payment_status: "paid",
    start_date: new Date().toISOString().split("T")[0],
    expiry_date: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
    notes: "",
  }));
  const [showEndSubModal, setShowEndSubModal] = useState(false);
  const [endReason, setEndReason] = useState("Moving out of city");
  const [customEndReason, setCustomEndReason] = useState("");

  const [form, setForm] = useState(() => ({
    name: "",
    email: "",
    phone: "",
    status: "active",
    gender: "",
    age: "",
    address: "",
    emergency_contact: "",
    notes: "",
    lead_source: "",
    is_referred: false,
    referred_by_member_id: "",
    referred_by_name: "",
    referred_by_phone: "",
    allocate_subscription: true,
    plan_name: "Monthly Basic",
    amount: "2000",
    paid_amount: "2000",
    payment_mode: "Cash",
    payment_status: "paid",
    start_date: new Date().toISOString().split("T")[0],
    expiry_date: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
  }));
  const [submitting, setSubmitting] = useState(false);
  const [leadSourceFilter, setLeadSourceFilter] = useState("");

  const LEAD_SOURCES = [
    { value: "", label: "All Sources" },
    { value: "Walk-in", label: "Walk-in", icon: "walk" },
    { value: "Instagram", label: "Instagram", icon: "instagram" },
    { value: "Friends", label: "Friends / Referral", icon: "friends" },
    { value: "Facebook", label: "Facebook", icon: "facebook" },
    { value: "Google", label: "Google Search", icon: "google" },
    { value: "WhatsApp", label: "WhatsApp", icon: "whatsapp" },
    { value: "Poster", label: "Poster / Banner", icon: "poster" },
    { value: "Other", label: "Other", icon: "other" },
  ];

  const LEAD_SOURCE_ICONS = {
    "Walk-in": "🚶",
    "Instagram": "📸",
    "Friends": "👥",
    "Facebook": "📘",
    "Google": "🔍",
    "WhatsApp": "💬",
    "Poster": "📌",
    "Other": "❓",
  };

  const loadMembers = useCallback(() => {
    setLoading(true);
    gymApi.listMembers(gymId, filter || undefined)
      .then(setMembers)
      .catch((e) => console.error(e))
      .finally(() => setLoading(false));
  }, [gymId, filter]);

  useEffect(() => {
    let cancelled = false;
    gymApi.listMembers(gymId, filter || undefined)
      .then((data) => {
        if (!cancelled) setMembers(data);
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    gymApi.getSettings(gymId)
      .then((data) => {
        if (!cancelled) setGymSettings(data);
      })
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [gymId, filter]);

  const planPresets = gymSettings?.subscription_plans || [
    { name: "Monthly", amount: 2000, days: 30, icon: "📅" } // fallback
  ];

  const applyPreset = (preset) => {
    const today = form.start_date || new Date().toISOString().split("T")[0];
    const startTimestamp = new Date(today).getTime();
    const expiry = new Date(startTimestamp + preset.days * 86400000).toISOString().split("T")[0];
    setForm({ ...form, plan_name: preset.name, amount: String(preset.amount), paid_amount: String(preset.amount), start_date: today, expiry_date: expiry, allocate_subscription: true });
  };

  const resetForm = () => {
    const today = new Date().toISOString().split("T")[0];
    const defaultExpiry = new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0];
    setForm({
      name: "",
      email: "",
      phone: "",
      status: "active",
      gender: "",
      age: "",
      address: "",
      emergency_contact: "",
      notes: "",
      lead_source: "",
      is_referred: false,
      referred_by_member_id: "",
      referred_by_name: "",
      referred_by_phone: "",
      allocate_subscription: true,
      plan_name: "Monthly Basic",
      amount: "2000",
      paid_amount: "2000",
      payment_mode: "Cash",
      payment_status: "paid",
      start_date: today,
      expiry_date: defaultExpiry,
    });
    setPendingNewPhoto("");
  };

  const handleSelectMember = (member) => {
    setSelectedMember(member);
    setActiveTab("profile");
    setMemberSubs([]);
    setMemberAtt([]);
    setEditingReferral(null);
  };

  const handleSaveMemberReferral = async () => {
    if (!selectedMember || !editingReferral) return;
    try {
      const updated = await gymApi.updateMember(gymId, selectedMember.member_id, editingReferral);
      setSelectedMember(updated);
      setEditingReferral(null);
      loadMembers();
    } catch (e) {
      alert("Failed to update referral: " + e.message);
    }
  };

  // When a member is clicked, load their billing & attendance history
  useEffect(() => {
    if (!selectedMember) {
      return;
    }
    let cancelled = false;
    Promise.all([
      gymApi.getMemberSubscriptions(gymId, selectedMember.member_id).catch(() => []),
      gymApi.getMemberAttendance(gymId, selectedMember.member_id).catch(() => []),
    ])
      .then(([subs, att]) => {
        if (!cancelled) {
          setMemberSubs(subs);
          setMemberAtt(att);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedMember, gymId]);

  const handleAdd = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await gymApi.createMember(gymId, {
        ...form,
        age: parseInt(form.age || 0, 10),
        amount: form.allocate_subscription ? parseFloat(form.amount || 0) : 0,
        paid_amount: form.allocate_subscription ? parseFloat(form.paid_amount || 0) : 0,
        plan_name: form.allocate_subscription ? form.plan_name : "",
      });
      if (pendingNewPhoto && created?.member_id) {
        try {
          const savedPhoto = await gymApi.saveMemberPhoto(gymId, created.member_id, pendingNewPhoto);
          primePhotoCache(savedPhoto.photo_filename, savedPhoto.dataUrl);
        } catch (photoErr) {
          alert("Member created, but failed to save photo: " + photoErr.message);
        }
      }
      resetForm();
      setShowForm(false);
      loadMembers();
    } catch (e) {
      alert("Failed: " + e.message);
    }
    setSubmitting(false);
  };

  const handleSaveCapturedPhoto = async (dataUrl) => {
    const target = photoModalTarget;
    setPhotoModalTarget(null);
    if (!target) return;
    if (target === "new") {
      setPendingNewPhoto(dataUrl);
      return;
    }
    setPhotoBusy(true);
    try {
      const prevFilename = target.photo_filename;
      const saved = await gymApi.saveMemberPhoto(gymId, target.member_id, dataUrl);
      if (prevFilename) invalidatePhotoCache(prevFilename);
      primePhotoCache(saved.photo_filename, saved.dataUrl);
      const nextMember = { ...target, photo_filename: saved.photo_filename };
      setMembers((prev) => prev.map((m) => (m.member_id === target.member_id ? nextMember : m)));
      if (selectedMember?.member_id === target.member_id) {
        setSelectedMember(nextMember);
      }
    } catch (err) {
      alert("Failed to save photo: " + err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemoveMemberPhoto = async (member) => {
    if (!member?.photo_filename) return;
    if (!confirm(`Remove photo for ${member.name}?`)) return;
    setPhotoBusy(true);
    try {
      await gymApi.deleteMemberPhoto(gymId, member.member_id);
      invalidatePhotoCache(member.photo_filename);
      const nextMember = { ...member, photo_filename: "" };
      setMembers((prev) => prev.map((m) => (m.member_id === member.member_id ? nextMember : m)));
      if (selectedMember?.member_id === member.member_id) {
        setSelectedMember(nextMember);
      }
    } catch (err) {
      alert("Failed to remove photo: " + err.message);
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleDelete = async (memberId) => {
    if (!confirm("Deactivate this member?")) return;
    try {
      await gymApi.deleteMember(gymId, memberId);
      loadMembers();
      if (selectedMember && selectedMember.member_id === memberId) {
        setSelectedMember(null);
      }
    } catch (e) {
      alert("Failed: " + e.message);
    }
  };

  const handleMarkPaid = async (subId) => {
    try {
      await gymApi.updateSubscription(gymId, subId, { payment_status: "paid", paid_date: new Date().toISOString() });
      if (selectedMember) {
        const subs = await gymApi.getMemberSubscriptions(gymId, selectedMember.member_id);
        setMemberSubs(subs);
      }
    } catch (e) { alert("Failed: " + e.message); }
  };

  const handleToggleFreezeSub = async (sub) => {
    if (sub.status === "frozen") {
      try {
        await gymApi.updateSubscription(gymId, sub.sub_id, { status: "active" });
        if (selectedMember) {
          const subs = await gymApi.getMemberSubscriptions(gymId, selectedMember.member_id);
          setMemberSubs(subs);
          loadMembers();
        }
      } catch (e) { alert("Failed: " + e.message); }
    } else {
      setFreezeDays(14);
      setFreezeModalSub(sub);
    }
  };

  const handleConfirmFreezeSub = async () => {
    if (!freezeModalSub) return;
    try {
      await gymApi.updateSubscription(gymId, freezeModalSub.sub_id, {
        status: "frozen",
        freeze_days: parseInt(freezeDays || 0, 10),
      });
      setFreezeModalSub(null);
      if (selectedMember) {
        const subs = await gymApi.getMemberSubscriptions(gymId, selectedMember.member_id);
        setMemberSubs(subs);
        setSelectedMember({ ...selectedMember, status: "frozen" });
        loadMembers();
      }
    } catch (e) { alert("Failed: " + e.message); }
  };

  const handleUnfreezeMember = async (member) => {
    if (!confirm(`Unfreeze membership for ${member.name} and restore active status?`)) return;
    try {
      // 1. Update member status to active
      await gymApi.updateMember(gymId, member.member_id, { status: "active" });

      // 2. Unfreeze any frozen subscriptions for this member
      const subs = await gymApi.getMemberSubscriptions(gymId, member.member_id).catch(() => []);
      for (const sub of subs) {
        if (sub.status === "frozen") {
          await gymApi.updateSubscription(gymId, sub.sub_id, { status: "active" });
        }
      }

      loadMembers();
      if (selectedMember && selectedMember.member_id === member.member_id) {
        setSelectedMember({ ...selectedMember, status: "active" });
        const updatedSubs = await gymApi.getMemberSubscriptions(gymId, member.member_id).catch(() => []);
        setMemberSubs(updatedSubs);
      }
    } catch (e) {
      alert("Failed to unfreeze member: " + e.message);
    }
  };

  const handleQuickFreezeMember = async (member) => {
    try {
      const subs = await gymApi.getMemberSubscriptions(gymId, member.member_id).catch(() => []);
      const activeSub = subs.find((s) => s.status === "active");
      if (activeSub) {
        setFreezeDays(gymSettings?.default_freeze_days || 14);
        setFreezeModalSub(activeSub);
      } else {
        if (!confirm(`Freeze membership for ${member.name}?`)) return;
        await gymApi.updateMember(gymId, member.member_id, { status: "frozen" });
        loadMembers();
        if (selectedMember && selectedMember.member_id === member.member_id) {
          setSelectedMember({ ...selectedMember, status: "frozen" });
        }
      }
    } catch (e) {
      alert("Failed to freeze member: " + e.message);
    }
  };

  const calculateNewExpiry = (dateStr, days) => {
    if (!dateStr) return "No Expiry Date";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    d.setDate(d.getDate() + parseInt(days || 0, 10));
    return d.toLocaleDateString();
  };

  const handleStartSubPresetChange = (presetName) => {
    const preset = planPresets.find((p) => p.name === presetName);
    if (preset) {
      // eslint-disable-next-line react-hooks/purity
      const startDt = new Date(startSubForm.start_date || Date.now());
      const expDt = new Date(startDt.getTime() + preset.days * 86400000);
      setStartSubForm({
        ...startSubForm,
        plan_name: preset.name,
        amount: preset.amount.toString(),
        paid_amount: preset.amount.toString(),
        expiry_date: expDt.toISOString().split("T")[0],
      });
    } else {
      setStartSubForm({ ...startSubForm, plan_name: presetName });
    }
  };

  const handleConfirmStartSub = async (e) => {
    e.preventDefault();
    if (!selectedMember) return;
    setSubmitting(true);
    try {
      await gymApi.createSubscription(gymId, {
        member_id: selectedMember.member_id,
        member_name: selectedMember.name,
        plan_name: startSubForm.plan_name,
        amount: parseFloat(startSubForm.amount) || 0,
        paid_amount: parseFloat(startSubForm.paid_amount) || 0,
        payment_mode: startSubForm.payment_mode,
        payment_status: startSubForm.payment_status,
        start_date: startSubForm.start_date,
        expiry_date: startSubForm.expiry_date,
        notes: startSubForm.notes,
        status: "active",
      });
      if (selectedMember.status !== "active") {
        await gymApi.updateMember(gymId, selectedMember.member_id, { status: "active" });
        setSelectedMember({ ...selectedMember, status: "active" });
      }
      const subs = await gymApi.getMemberSubscriptions(gymId, selectedMember.member_id);
      setMemberSubs(subs);
      loadMembers();
      setShowStartSubModal(false);
      alert("Subscription started successfully!");
    } catch (err) {
      alert("Failed to start subscription: " + err.message);
    }
    setSubmitting(false);
  };

  const handleConfirmEndSub = async (e) => {
    e.preventDefault();
    if (!selectedMember) return;
    const finalReason = endReason === "Other" ? customEndReason : endReason;
    if (!finalReason) {
      alert("Please provide a reason for ending the subscription.");
      return;
    }
    setSubmitting(true);
    try {
      const activeSubs = memberSubs.filter((s) => s.status === "active" || !s.status);
      for (const s of activeSubs) {
        await gymApi.updateSubscription(gymId, s.sub_id, {
          status: "cancelled",
          notes: s.notes ? `${s.notes} | [Ended: ${finalReason}]` : `[Ended: ${finalReason}]`,
        });
      }
      await gymApi.updateMember(gymId, selectedMember.member_id, { status: "inactive" });
      setSelectedMember({ ...selectedMember, status: "inactive" });
      const subs = await gymApi.getMemberSubscriptions(gymId, selectedMember.member_id);
      setMemberSubs(subs);
      loadMembers();
      setShowEndSubModal(false);
      alert("Subscription ended and membership marked inactive.");
    } catch (err) {
      alert("Failed to end subscription: " + err.message);
    }
    setSubmitting(false);
  };


  const downloadExcelTemplate = () => {
    triggerExcelTemplateDownload(planPresets);
  };

  const statusColors = {
    active: "bg-success/20 text-success border border-success/30",
    inactive: "bg-danger/20 text-danger border border-danger/30",
    frozen: "bg-blue-500/20 text-blue-400 border border-blue-500/30",
  };

  const paymentModeIcons = {
    Cash: "💵",
    Card: "💳",
    UPI: "📱",
    "Bank Transfer": "🏦",
    Online: "🌐",
  };

  const isExpired = (sub) => {
    if (!sub.expiry_date) return false;
    return new Date(sub.expiry_date) < new Date();
  };

  // Filter members by search term
  const filteredMembers = members.filter((m) => {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      (m.name && m.name.toLowerCase().includes(q)) ||
      (m.email && m.email.toLowerCase().includes(q)) ||
      (m.phone && m.phone.toLowerCase().includes(q)) ||
      (m.address && m.address.toLowerCase().includes(q)) ||
      (m.notes && m.notes.toLowerCase().includes(q))
    );
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold mb-1">Members Directory</h1>
          <p className="text-muted">Manage profiles, search directory, and access Member 360° histories</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <ExportButtons
            label="Export members"
            disabled={filteredMembers.length === 0}
            onExportCsv={() =>
              exportToCsv({
                label: "members",
                columns: [
                  { key: "name", header: "Name" },
                  { key: "phone", header: "Phone" },
                  { key: "email", header: "Email" },
                  { key: "status", header: "Status" },
                  { key: "gender", header: "Gender" },
                  { key: "age", header: "Age" },
                  { key: "address", header: "Address" },
                  { key: "emergency_contact", header: "Emergency Contact" },
                  { key: "lead_source", header: "Lead Source" },
                  { key: "referred_by_name", header: "Referred By" },
                  { key: "join_date", header: "Joined Date", format: (m) => (m.join_date ? String(m.join_date).slice(0, 10) : "") },
                  { key: "notes", header: "Notes" },
                ],
                rows: filteredMembers,
              })
            }
            onExportExcel={() =>
              exportToExcel({
                label: "members",
                sheets: [
                  {
                    name: "Members",
                    columns: [
                      { key: "name", header: "Name", width: 22 },
                      { key: "phone", header: "Phone", width: 16 },
                      { key: "email", header: "Email", width: 24 },
                      { key: "status", header: "Status", width: 12 },
                      { key: "gender", header: "Gender", width: 10 },
                      { key: "age", header: "Age", width: 8 },
                      { key: "address", header: "Address", width: 28 },
                      { key: "emergency_contact", header: "Emergency Contact", width: 18 },
                      { key: "lead_source", header: "Lead Source", width: 14 },
                      { key: "referred_by_name", header: "Referred By", width: 20 },
                      { key: "join_date", header: "Joined Date", width: 14, format: (m) => (m.join_date ? String(m.join_date).slice(0, 10) : "") },
                      { key: "notes", header: "Notes", width: 30 },
                    ],
                    rows: filteredMembers,
                  },
                ],
              })
            }
          />
          <button
            onClick={downloadExcelTemplate}
            className="px-4 py-2.5 rounded-xl glass hover:bg-white/10 text-foreground font-medium text-sm transition-all flex items-center gap-2 border border-white/10"
            title="Download Excel (.xlsx) template with dropdown lists for plans and payments"
          >
            <span>📥</span> <span>Excel Template</span>
          </button>
          <button
            onClick={() => setShowBulkUpload(true)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white font-medium text-sm transition-all hover:scale-105 shadow-lg shadow-emerald-500/20 flex items-center gap-2"
          >
            <span>📤</span> <span>Bulk Upload</span>
          </button>
          <button
            id="add-member-btn"
            onClick={() => setShowForm(!showForm)}
            className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-medium text-sm transition-all hover:scale-105 glow"
          >
            {showForm ? "✕ Close Form" : "+ Add New Member"}
          </button>
        </div>
      </div>

      {/* Filters and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex gap-2 flex-wrap">
          {["", "active", "inactive", "frozen"].map((s) => {
            const count = s ? members.filter((m) => m.status === s).length : members.length;
            const label = s === "frozen" ? "🧊 Frozen" : s === "active" ? "🟢 Active" : s === "inactive" ? "⚪ Inactive" : "All Members";
            return (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-4 py-2 rounded-xl text-sm transition-all flex items-center gap-2 ${
                  filter === s
                    ? "bg-primary/20 text-primary-light border border-primary/30 font-semibold shadow-sm"
                    : "glass text-muted hover:text-foreground"
                }`}
              >
                <span>{label}</span>
                <span className="text-[11px] px-1.5 py-0.5 rounded-full bg-white/10 font-mono">{count}</span>
              </button>
            );
          })}
        </div>
        <div className="relative max-w-sm w-full">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="🔍 Search by name, phone, email, or notes..."
            className="w-full px-4 py-2 rounded-xl bg-surface-light border border-white/10 text-sm text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm("")} className="absolute right-3 top-2 text-xs text-muted hover:text-foreground">
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Add Form */}
      {showForm && (
        <form onSubmit={handleAdd} className="glass rounded-2xl p-6 mb-8 border border-primary/30 animate-fade-in-up shadow-xl">
          <h3 className="text-lg font-semibold mb-4 text-primary-light flex items-center gap-2">
            <span>👤</span> Add Member Details
          </h3>
          <div className="flex flex-wrap items-center gap-4 mb-5 p-4 rounded-2xl bg-surface/50 border border-white/5">
            <MemberAvatar
              name={form.name || "New"}
              previewSrc={pendingNewPhoto}
              size="lg"
              onClick={pendingNewPhoto ? (url) => setLightbox({ name: form.name || "New Member", url }) : undefined}
            />
            <div className="flex-1 min-w-[200px]">
              <p className="text-xs font-semibold text-foreground mb-1">Member Photo (Optional)</p>
              <p className="text-[11px] text-muted mb-2">Upload from computer or capture directly with webcam</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPhotoModalTarget("new")}
                  className="px-3 py-1.5 rounded-xl bg-primary/20 hover:bg-primary/30 text-primary-light border border-primary/30 text-xs font-semibold"
                >
                  {pendingNewPhoto ? "Change Photo" : "Add Photo"}
                </button>
                {pendingNewPhoto && (
                  <button
                    type="button"
                    onClick={() => setPendingNewPhoto("")}
                    className="px-3 py-1.5 rounded-xl bg-danger/10 hover:bg-danger/20 text-danger border border-danger/20 text-xs font-semibold"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-xs text-muted mb-1">Full Name *</label>
              <input
                id="member-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rahul Sharma"
                className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Email</label>
              <input
                id="member-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="e.g. rahul@example.com"
                className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1">Phone</label>
              <input
                id="member-phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="e.g. +91 9876543210"
                className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
              />
            </div>
          </div>

          <div className="mb-4">
            <button
              type="button"
              onClick={() => setShowOptionalFields((prev) => !prev)}
              className="text-xs font-semibold text-primary-light hover:underline flex items-center gap-1.5"
            >
              <span>{showOptionalFields ? "▾" : "▸"}</span>
              <span>
                {showOptionalFields
                  ? "Hide Additional Details"
                  : "Optional Details (Gender, Age, Emergency Contact, Address, Notes)"}
              </span>
            </button>
          </div>

          {showOptionalFields && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                <div>
                  <label className="block text-xs text-muted mb-1">Gender</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">Age</label>
                  <input
                    type="number"
                    min="0"
                    max="120"
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: e.target.value })}
                    placeholder="e.g. 28"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
                  >
                    <option value="active">Active</option>
                    <option value="frozen">Frozen</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">Emergency Contact</label>
                  <input
                    value={form.emergency_contact}
                    onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
                    placeholder="e.g. +91 9000000000"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                  <label className="block text-xs text-muted mb-1">Address</label>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="e.g. Sector 18, Noida"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1">Notes / Medical / Goals</label>
                  <input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="e.g. Weight loss goal; shoulder injury"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground placeholder:text-muted/50 focus:outline-none focus:border-primary/50"
                  />
                </div>
              </div>
            </>
          )}

          {/* Lead Source — How did they find us? */}
          <div className="mb-6">
            <label className="block text-xs text-muted mb-2 font-semibold uppercase tracking-wider">
              📡 How did they find us? <span className="text-muted/50 font-normal normal-case">(optional)</span>
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
              {[
                { value: "Walk-in", icon: "🚶", label: "Walk-in" },
                { value: "Instagram", icon: "📸", label: "Instagram" },
                { value: "Friends", icon: "👥", label: "Friends" },
                { value: "Facebook", icon: "📘", label: "Facebook" },
                { value: "Google", icon: "🔍", label: "Google" },
                { value: "WhatsApp", icon: "💬", label: "WhatsApp" },
                { value: "Poster", icon: "📌", label: "Poster" },
                { value: "Other", icon: "❓", label: "Other" },
              ].map((src) => (
                <button
                  key={src.value}
                  type="button"
                  onClick={() => {
                    const nextSrc = form.lead_source === src.value ? "" : src.value;
                    setForm({
                      ...form,
                      lead_source: nextSrc,
                      is_referred: nextSrc === "Friends" ? true : form.is_referred,
                    });
                  }}
                  className={`flex flex-col items-center justify-center py-2 rounded-xl border text-center gap-0.5 transition-all ${
                    form.lead_source === src.value
                      ? "bg-accent/25 text-accent border-accent/50 shadow-md scale-105"
                      : "glass-light border-white/5 text-muted hover:text-foreground hover:border-accent/30 hover:bg-accent/5"
                  }`}
                >
                  <span className="text-base">{src.icon}</span>
                  <span className="text-[9px] font-bold leading-tight">{src.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Referral Attribution — Was this customer referred & by whom? */}
          <div className="mb-6">
            <ReferralField
              value={form}
              members={members}
              onChange={(ref) => setForm({ ...form, ...ref })}
            />
          </div>

          {/* Initial Subscription Allocation Section */}
          <div className="mt-6 pt-6 border-t border-white/10">
            <div className="flex items-center justify-between mb-4">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.allocate_subscription}
                  onChange={(e) => setForm({ ...form, allocate_subscription: e.target.checked })}
                  className="w-5 h-5 rounded accent-primary bg-surface-light border-white/10"
                />
                <span className="text-base font-bold text-primary-light flex items-center gap-1.5">
                  <span>⚡ Allocate Initial Subscription Plan</span>
                  <span className="text-xs font-normal text-muted">(Auto-populates in Subscriptions tab)</span>
                </span>
              </label>
            </div>

            {form.allocate_subscription && (
              <div className="p-4 rounded-2xl bg-surface-light/40 border border-white/5 space-y-4 animate-fade-in">
                <div>
                  <span className="text-xs text-muted block mb-2">⚡ Quick Plan Presets</span>
                  <div className="flex flex-wrap gap-2">
                    {planPresets.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all border ${
                          form.plan_name === preset.name
                            ? "bg-primary/20 text-primary-light border-primary/50 font-bold"
                            : "bg-surface-light border-white/10 text-muted hover:text-foreground hover:bg-white/5"
                        }`}
                      >
                        {preset.name} (₹{preset.amount.toLocaleString()})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs text-muted mb-1">Plan Name *</label>
                    <input
                      value={form.plan_name}
                      onChange={(e) => setForm({ ...form, plan_name: e.target.value })}
                      placeholder="e.g. Monthly Basic"
                      required={form.allocate_subscription}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-muted mb-1">Amount (₹) *</label>
                    <input
                      type="number"
                      min="0"
                      value={form.amount}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      required={form.allocate_subscription}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-muted mb-1">Payment Mode</label>
                    <select
                      value={form.payment_mode}
                      onChange={(e) => setForm({ ...form, payment_mode: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                    >
                      <option value="Cash">💵 Cash</option>
                      <option value="UPI">📱 UPI / GPay / PhonePe</option>
                      <option value="Card">💳 Credit / Debit Card</option>
                      <option value="Bank Transfer">🏦 Bank Transfer</option>
                      <option value="Online">🌐 Online</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-muted mb-1">Payment Status</label>
                    <select
                      value={form.payment_status}
                      onChange={(e) => setForm({ ...form, payment_status: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                    >
                      <option value="paid">✅ Paid</option>
                      <option value="partial">⚠️ Partial</option>
                      <option value="pending">⏳ Pending</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-muted mb-1">Paid Amount (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={form.paid_amount}
                      onChange={(e) => {
                        const paid = e.target.value;
                        const amt = parseFloat(form.amount) || 0;
                        const p = parseFloat(paid) || 0;
                        let status = "pending";
                        if (p > 0 && p < amt) status = "partial";
                        else if (p >= amt && amt > 0) status = "paid";
                        setForm({ ...form, paid_amount: paid, payment_status: status });
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-muted mb-1">Pending Amount (₹)</label>
                    <div className="w-full px-3 py-2 rounded-xl bg-surface-light border border-white/5 text-foreground text-sm font-mono opacity-80 cursor-not-allowed">
                      ₹{Math.max(0, (parseFloat(form.amount) || 0) - (parseFloat(form.paid_amount) || 0)).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-muted mb-1">Start Date</label>
                    <input
                      type="date"
                      value={form.start_date}
                      onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-muted mb-1">Expiry Date</label>
                    <input
                      type="date"
                      value={form.expiry_date}
                      onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-sm focus:outline-none focus:border-primary/50"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground"
            >
              Cancel
            </button>
            <button
              id="submit-member-btn"
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold disabled:opacity-50 transition-all shadow-lg shadow-primary/20"
            >
              {submitting ? "Adding..." : "Save Member Profile →"}
            </button>
          </div>
        </form>
      )}

      {/* Members Table */}
      <div className="glass rounded-2xl overflow-hidden border border-white/5">
        {loading ? (
          <div className="p-12 text-center text-muted">Loading member directory...</div>
        ) : filteredMembers.length === 0 ? (
          <div className="p-12 text-center text-muted">No members found matching criteria.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5 text-left text-muted bg-white/[0.02]">
                  <th className="px-6 py-4 font-medium">Member Name</th>
                  <th className="px-6 py-4 font-medium">Contact</th>
                  <th className="px-6 py-4 font-medium">Demographics</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium">Joined Date</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filteredMembers.map((m) => (
                  <tr key={m.member_id} className="hover:bg-surface-light/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar
                          name={m.name}
                          filename={m.photo_filename}
                          size="md"
                          onClick={(url) => {
                            if (url) setLightbox({ name: m.name, url });
                          }}
                          title={m.photo_filename ? "Click to view full photo" : m.name}
                        />
                        <div>
                          <div className="font-semibold text-foreground">{m.name}</div>
                          {m.notes && <div className="text-xs text-primary-light line-clamp-1 mt-0.5">📝 {m.notes}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-foreground">{m.phone || "No phone"}</div>
                      <div className="text-xs text-muted">{m.email || "No email"}</div>
                    </td>
                    <td className="px-6 py-4 text-xs text-muted">
                      <div>
                        {m.gender || "—"}{m.age ? `, ${m.age} yrs` : ""}
                      </div>
                      {m.address && <div className="text-muted/70 truncate max-w-[150px]">📍 {m.address}</div>}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusColors[m.status] || "bg-surface-lighter text-muted"}`}>
                        {m.status}
                      </span>
                      {m.lead_source && (
                        <div className="mt-1">
                          <span className="px-2 py-0.5 rounded-lg bg-accent/15 text-accent text-[10px] font-semibold border border-accent/20">
                            {{
                              "Walk-in": "🚶", "Instagram": "📸", "Friends": "👥",
                              "Facebook": "📘", "Google": "🔍", "WhatsApp": "💬",
                              "Poster": "📌", "Other": "❓",
                            }[m.lead_source] || "📡"} {m.lead_source}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-muted">{new Date(m.join_date).toLocaleDateString()}</td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => {
                            setSelectedMember(m);
                            setActiveTab("profile");
                          }}
                          className="px-3 py-1.5 rounded-xl bg-primary/20 text-primary-light hover:bg-primary/30 border border-primary/30 text-xs transition-all font-medium flex items-center gap-1.5"
                        >
                          <span>👁️</span>
                          <span>Member 360°</span>
                        </button>

                        {m.status === "frozen" ? (
                          <button
                            onClick={() => handleUnfreezeMember(m)}
                            className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500/20 to-blue-500/20 hover:from-cyan-500/30 hover:to-blue-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm shadow-cyan-500/10 hover:scale-105"
                            title="Unfreeze this member and restore active status"
                          >
                            <span>🧊</span>
                            <span>Unfreeze</span>
                          </button>
                        ) : m.status === "active" ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleQuickFreezeMember(m)}
                              className="px-2.5 py-1.5 rounded-xl bg-blue-500/15 text-blue-300 hover:bg-blue-500/25 border border-blue-500/30 text-xs font-medium transition-all flex items-center gap-1 hover:scale-105"
                              title="Freeze this member's membership"
                            >
                              <span>❄️</span>
                              <span>Freeze</span>
                            </button>
                            <button
                              onClick={() => handleDelete(m.member_id)}
                              className="px-2.5 py-1.5 rounded-xl bg-danger/10 text-danger text-xs hover:bg-danger/20 border border-danger/20 transition-colors"
                              title="Deactivate this member"
                            >
                              Deactivate
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={async () => {
                              if (confirm(`Reactivate ${m.name}?`)) {
                                await gymApi.updateMember(gymId, m.member_id, { status: "active" });
                                loadMembers();
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-medium transition-all"
                            title="Reactivate this member"
                          >
                            Reactivate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Member 360° Profile Hub Modal */}
      {selectedMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md animate-fade-in">
          <div className="glass max-w-3xl w-full rounded-3xl p-6 border border-white/10 shadow-2xl animate-scale-up max-h-[90vh] flex flex-col">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4 flex-shrink-0">
              <div className="flex items-center gap-3">
                <div className="flex flex-col items-center gap-1">
                  <MemberAvatar
                    name={selectedMember.name}
                    filename={selectedMember.photo_filename}
                    size="lg"
                    onClick={(url) => {
                      if (url) setLightbox({ name: selectedMember.name, url });
                      else setPhotoModalTarget(selectedMember);
                    }}
                    title={selectedMember.photo_filename ? "Click to view full photo" : "Click to add photo"}
                  />
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <button
                      type="button"
                      disabled={photoBusy}
                      onClick={() => setPhotoModalTarget(selectedMember)}
                      className="text-primary-light hover:underline font-semibold disabled:opacity-50"
                    >
                      {selectedMember.photo_filename ? "Change" : "+ Photo"}
                    </button>
                    {selectedMember.photo_filename && (
                      <button
                        type="button"
                        disabled={photoBusy}
                        onClick={() => handleRemoveMemberPhoto(selectedMember)}
                        className="text-danger hover:underline font-semibold disabled:opacity-50"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-foreground flex items-center gap-2">
                    {selectedMember.name}
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${statusColors[selectedMember.status]}`}>
                      {selectedMember.status}
                    </span>
                  </h3>
                  <p className="text-xs text-muted">Member ID: {selectedMember.member_id}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                {selectedMember.status === "frozen" ? (
                  <button
                    onClick={() => handleUnfreezeMember(selectedMember)}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white font-bold text-xs shadow-md shadow-cyan-500/20 transition-all flex items-center gap-1.5 hover:scale-105"
                    title="Unfreeze this member and resume active benefits"
                  >
                    <span>🧊</span> <span>Unfreeze Member</span>
                  </button>
                ) : selectedMember.status === "active" ? (
                  <button
                    onClick={() => handleQuickFreezeMember(selectedMember)}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-500/30 font-bold text-xs transition-all flex items-center gap-1.5 hover:scale-105"
                    title="Freeze this member's membership"
                  >
                    <span>❄️</span> <span>Freeze Member</span>
                  </button>
                ) : null}
                <button
                  onClick={() => {
                    setStartSubForm({
                      plan_name: "Monthly Basic",
                      amount: "2000",
                      payment_mode: "Cash",
                      payment_status: "paid",
                      start_date: new Date().toISOString().split("T")[0],
                      expiry_date: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
                      notes: "",
                    });
                    setShowStartSubModal(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-success to-emerald-600 hover:from-success/90 hover:to-emerald-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1 hover:scale-105"
                >
                  <span>🚀</span> <span>Start Subscription</span>
                </button>
                <button
                  onClick={() => setShowEndSubModal(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 font-bold text-xs transition-all flex items-center gap-1 hover:scale-105"
                >
                  <span>🛑</span> <span>End Subscription</span>
                </button>
                <button
                  onClick={() => setSelectedMember(null)}
                  className="w-8 h-8 rounded-xl bg-surface-light hover:bg-white/10 text-muted hover:text-foreground flex items-center justify-center transition-colors ml-2"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-white/10 mb-6 gap-2 flex-shrink-0">
              <button
                onClick={() => setActiveTab("profile")}
                className={`px-4 py-2.5 rounded-t-xl text-sm font-medium transition-all flex items-center gap-2 border-b-2 ${
                  activeTab === "profile"
                    ? "border-primary text-primary-light bg-primary/10"
                    : "border-transparent text-muted hover:text-foreground hover:bg-white/5"
                }`}
              >
                <span>📋</span> <span>Profile & Demographics</span>
              </button>
              <button
                onClick={() => setActiveTab("billing")}
                className={`px-4 py-2.5 rounded-t-xl text-sm font-medium transition-all flex items-center gap-2 border-b-2 ${
                  activeTab === "billing"
                    ? "border-primary text-primary-light bg-primary/10"
                    : "border-transparent text-muted hover:text-foreground hover:bg-white/5"
                }`}
              >
                <span>💳</span> <span>Subscriptions ({memberSubs.length})</span>
              </button>
              <button
                onClick={() => setActiveTab("attendance")}
                className={`px-4 py-2.5 rounded-t-xl text-sm font-medium transition-all flex items-center gap-2 border-b-2 ${
                  activeTab === "attendance"
                    ? "border-primary text-primary-light bg-primary/10"
                    : "border-transparent text-muted hover:text-foreground hover:bg-white/5"
                }`}
              >
                <span>✅</span> <span>Attendance History ({memberAtt.length})</span>
              </button>
            </div>

            {/* Tab Body */}
            <div className="overflow-y-auto flex-1 pr-1 space-y-4">
              
              {/* TAB 1: PROFILE */}
              {activeTab === "profile" && (
                <div className="space-y-4 text-sm animate-fade-in">
                  {selectedMember.status === "frozen" && (
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-500/15 to-cyan-500/10 border border-blue-500/30 text-blue-200 flex items-center justify-between gap-4 shadow-sm">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">🧊</span>
                        <div>
                          <div className="font-bold text-sm text-foreground">Membership is Currently Frozen</div>
                          <div className="text-xs text-muted">This member&apos;s access and billing are temporarily paused.</div>
                        </div>
                      </div>
                      <button
                        onClick={() => handleUnfreezeMember(selectedMember)}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white font-bold text-xs shadow-md shadow-cyan-500/20 transition-all hover:scale-105 flex items-center gap-1.5 flex-shrink-0"
                      >
                        <span>🔥</span>
                        <span>Unfreeze Now</span>
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-surface-light/50 border border-white/5">
                    <div>
                      <span className="text-xs text-muted block mb-1">Gender</span>
                      <span className="font-medium text-foreground text-base">{selectedMember.gender || "Not specified"}</span>
                    </div>
                    <div>
                      <span className="text-xs text-muted block mb-1">Age</span>
                      <span className="font-medium text-foreground text-base">{selectedMember.age ? `${selectedMember.age} Years` : "Not specified"}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-surface-light/50 border border-white/5">
                    <div>
                      <span className="text-xs text-muted block mb-1">Phone Number</span>
                      <span className="font-medium text-foreground text-base">{selectedMember.phone || "—"}</span>
                    </div>
                    <div>
                      <span className="text-xs text-muted block mb-1">Email Address</span>
                      <span className="font-medium text-foreground text-base">{selectedMember.email || "—"}</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-light/50 border border-white/5 space-y-4">
                    <div>
                      <span className="text-xs text-muted block mb-1">Emergency Contact</span>
                      <span className="font-medium text-foreground text-base">{selectedMember.emergency_contact || "Not specified"}</span>
                    </div>
                    <div>
                      <span className="text-xs text-muted block mb-1">Residential Address</span>
                      <span className="font-medium text-foreground text-base">{selectedMember.address || "Not specified"}</span>
                    </div>
                  </div>

                  {selectedMember.notes && (
                    <div className="p-4 rounded-2xl bg-primary/10 border border-primary/20 text-primary-light">
                      <span className="text-xs font-semibold block mb-1 uppercase tracking-wider">📝 Notes, Medical Conditions & Goals</span>
                      <p className="text-sm leading-relaxed">{selectedMember.notes}</p>
                    </div>
                  )}

                  {/* Lead Source & Referral Info */}
                  <div className="p-4 rounded-2xl bg-surface-light/50 border border-white/5 space-y-3">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <span className="text-xs text-muted block mb-1">📡 How They Found Us</span>
                        {selectedMember.lead_source ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-accent/20 text-accent border border-accent/30 text-sm font-bold">
                            {{
                              "Walk-in": "🚶", "Instagram": "📸", "Friends": "👥",
                              "Facebook": "📘", "Google": "🔍", "WhatsApp": "💬",
                              "Poster": "📌", "Other": "❓",
                            }[selectedMember.lead_source] || "📡"} {selectedMember.lead_source}
                          </span>
                        ) : (
                          <span className="text-sm text-muted/50 italic">Not recorded</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingReferral(
                            editingReferral
                              ? null
                              : {
                                  is_referred: Boolean(selectedMember.is_referred),
                                  referred_by_member_id: selectedMember.referred_by_member_id || "",
                                  referred_by_name: selectedMember.referred_by_name || "",
                                  referred_by_phone: selectedMember.referred_by_phone || "",
                                }
                          )
                        }
                        className="px-3 py-1.5 rounded-xl glass border border-white/10 hover:border-emerald-500/40 text-xs font-semibold text-emerald-300"
                      >
                        {editingReferral ? "Cancel Edit" : "🎁 Edit Referral"}
                      </button>
                    </div>

                    {editingReferral ? (
                      <div className="space-y-3 pt-2 border-t border-white/10">
                        <ReferralField
                          compact
                          value={editingReferral}
                          members={members}
                          excludeMemberId={selectedMember.member_id}
                          onChange={setEditingReferral}
                        />
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleSaveMemberReferral}
                            className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-black text-xs font-bold"
                          >
                            Save Referral Details
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                        <div>
                          <span className="text-xs text-muted block mb-1">🎁 Referred By</span>
                          {selectedMember.is_referred ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold">
                              🤝 {selectedMember.referred_by_name || selectedMember.referred_by_phone || "Referred Member"}
                              {selectedMember.referred_by_phone ? ` (${selectedMember.referred_by_phone})` : ""}
                            </span>
                          ) : (
                            <span className="text-xs text-muted/60">No — Direct / Organic Join</span>
                          )}
                        </div>
                        <div>
                          <span className="text-xs text-muted block mb-1">🌟 Members Referred by {selectedMember.name}</span>
                          {(() => {
                            const brought = members.filter(
                              (m) => m.referred_by_member_id === selectedMember.member_id
                            );
                            if (brought.length === 0) {
                              return <span className="text-xs text-muted/60">0 referrals brought yet</span>;
                            }
                            return (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-primary/20 text-primary-light border border-primary/30 text-xs font-bold">
                                👥 {brought.length} member(s): {brought.slice(0, 3).map((b) => b.name).join(", ")}
                                {brought.length > 3 ? ` +${brought.length - 3} more` : ""}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: SUBSCRIPTIONS */}
              {activeTab === "billing" && (
                <div className="animate-fade-in">
                  {loadingHistory ? (
                    <div className="p-8 text-center text-muted">Loading subscriptions...</div>
                  ) : memberSubs.length === 0 ? (
                    <div className="p-8 text-center text-muted glass rounded-2xl border border-white/5">
                      No subscription records found for this member.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {memberSubs.map((s) => {
                        const expired = isExpired(s);
                        return (
                          <div
                            key={s.sub_id}
                            className={`p-4 rounded-2xl glass border transition-all ${
                              expired ? "border-red-500/20 bg-red-950/10" : "border-white/10 bg-surface-light/30"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-4 mb-2">
                              <div>
                                <h4 className="font-bold text-foreground text-base flex items-center gap-2">
                                  <span>{s.plan_name}</span>
                                  <span className="text-lg font-extrabold text-primary-light">₹{s.amount.toLocaleString()}</span>
                                </h4>
                                <div className="flex items-center gap-3 text-xs text-muted mt-1">
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 border border-white/10 text-foreground font-medium">
                                    <span>{paymentModeIcons[s.payment_mode] || "💵"}</span>
                                    <span>{s.payment_mode || "Cash"}</span>
                                  </span>
                                  <span>Start: {s.start_date ? new Date(s.start_date).toLocaleDateString() : "—"}</span>
                                  <span>Expiry: {s.expiry_date ? new Date(s.expiry_date).toLocaleDateString() : "—"}</span>
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${statusColors[s.payment_status] || "bg-surface-lighter"}`}>
                                    {s.payment_status}
                                  </span>
                                  {s.status === "frozen" && (
                                    <span className="px-2.5 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-xs font-bold flex items-center gap-1 animate-pulse">
                                      <span>❄️</span> <span>Frozen</span>
                                    </span>
                                  )}
                                  {expired && (
                                    <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/30 text-xs font-medium">
                                      Expired
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Discount Comment / Note */}
                            {s.notes && (
                              <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between text-xs text-primary-light">
                                <span className="flex items-center gap-1.5 font-medium">
                                  <span>💬 Discount / Note:</span> <span>{s.notes}</span>
                                </span>
                              </div>
                            )}

                            {/* Actions inside modal */}
                            <div className="mt-3 pt-3 border-t border-white/5 flex items-center justify-end gap-2 flex-wrap">
                              {s.payment_status !== "paid" && (
                                <button
                                  onClick={() => handleMarkPaid(s.sub_id)}
                                  className="px-3 py-1 rounded-lg bg-success/20 text-success border border-success/30 text-xs font-medium hover:bg-success/30 transition-colors"
                                >
                                  ✓ Mark Paid
                                </button>
                              )}
                              <button
                                onClick={() => handleToggleFreezeSub(s)}
                                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                                  s.status === "frozen"
                                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30"
                                    : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30"
                                }`}
                                title={s.status === "frozen" ? "Unfreeze this subscription and resume membership" : "Freeze this subscription and pause membership"}
                              >
                                <span>{s.status === "frozen" ? "🔥" : "❄️"}</span>
                                <span>{s.status === "frozen" ? "Unfreeze Plan" : "Freeze Plan"}</span>
                              </button>
                              <button
                                onClick={() => {
                                  setStartSubForm({
                                    plan_name: s.plan_name || "Monthly Basic",
                                    amount: s.amount ? s.amount.toString() : "2000",
                                    payment_mode: s.payment_mode || "Cash",
                                    payment_status: "paid",
                                    start_date: new Date().toISOString().split("T")[0],
                                    expiry_date: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
                                    notes: "",
                                  });
                                  setShowStartSubModal(true);
                                }}
                                className="px-3 py-1 rounded-lg bg-gradient-to-r from-success to-emerald-600 text-white text-xs font-bold hover:scale-105 transition-all flex items-center gap-1"
                              >
                                <span>🚀</span> <span>Renew / Start Plan Here</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: ATTENDANCE HISTORY */}
              {activeTab === "attendance" && (
                <div className="animate-fade-in">
                  {loadingHistory ? (
                    <div className="p-8 text-center text-muted">Loading attendance logs...</div>
                  ) : memberAtt.length === 0 ? (
                    <div className="p-8 text-center text-muted glass rounded-2xl border border-white/5">
                      No attendance check-in records found for this member.
                    </div>
                  ) : (
                    <div className="glass rounded-2xl overflow-hidden border border-white/5">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-white/5 text-left text-muted bg-white/[0.02]">
                            <th className="px-4 py-3 font-medium">Date</th>
                            <th className="px-4 py-3 font-medium">Check-in</th>
                            <th className="px-4 py-3 font-medium">Check-out</th>
                            <th className="px-4 py-3 font-medium text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {memberAtt.map((att, idx) => (
                            <tr key={idx} className="hover:bg-surface-light/50 transition-colors">
                              <td className="px-4 py-3 font-medium text-foreground">
                                {new Date(att.date + "T00:00:00").toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" })}
                              </td>
                              <td className="px-4 py-3 font-mono text-success">{att.check_in_time}</td>
                              <td className="px-4 py-3 font-mono">{att.check_out_time || <span className="text-muted">—</span>}</td>
                              <td className="px-4 py-3 text-right">
                                <span className={`px-2 py-0.5 rounded text-xs font-medium ${att.check_out_time ? "bg-white/5 text-muted border border-white/5" : "bg-success/20 text-success border border-success/30"}`}>
                                  {att.check_out_time ? "Completed" : "In Gym"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* Footer */}
            <div className="flex justify-between items-center pt-4 border-t border-white/10 mt-4 flex-shrink-0 gap-3 flex-wrap">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setStartSubForm({
                      plan_name: "Monthly Basic",
                      amount: "2000",
                      payment_mode: "Cash",
                      payment_status: "paid",
                      start_date: new Date().toISOString().split("T")[0],
                      expiry_date: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0],
                      notes: "",
                    });
                    setShowStartSubModal(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-success to-emerald-600 hover:from-success/90 hover:to-emerald-700 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5"
                >
                  <span>🚀</span> <span>Start / Renew Subscription</span>
                </button>
                <button
                  onClick={() => setShowEndSubModal(true)}
                  className="px-4 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 border border-red-500/30 font-bold text-xs transition-all flex items-center gap-1.5"
                >
                  <span>🛑</span> <span>End Subscription</span>
                </button>
              </div>
              <button
                onClick={() => setSelectedMember(null)}
                className="px-6 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold transition-all shadow-lg shadow-primary/20"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Start / Renew Subscription Modal */}
      {showStartSubModal && selectedMember && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass max-w-lg w-full rounded-3xl p-6 border border-emerald-500/30 shadow-2xl animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
              <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
                <span>🚀</span> <span>Start Subscription for {selectedMember.name}</span>
              </h3>
              <button
                onClick={() => setShowStartSubModal(false)}
                className="w-8 h-8 rounded-xl bg-surface-light hover:bg-white/10 text-muted hover:text-foreground flex items-center justify-center transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmStartSub} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Select Plan Preset</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {planPresets.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => handleStartSubPresetChange(p.name)}
                      className={`p-2.5 rounded-xl text-xs font-semibold border text-left transition-all ${
                        startSubForm.plan_name === p.name
                          ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-sm"
                          : "bg-surface-light border-white/5 text-muted hover:text-foreground"
                      }`}
                    >
                      <div className="font-bold">{p.name}</div>
                      <div className="text-[10px] text-muted mt-0.5">₹{p.amount} • {p.days}d</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Plan Name *</label>
                  <input
                    type="text"
                    required
                    value={startSubForm.plan_name}
                    onChange={(e) => setStartSubForm({ ...startSubForm, plan_name: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Amount (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={startSubForm.amount}
                    onChange={(e) => setStartSubForm({ ...startSubForm, amount: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={startSubForm.start_date}
                    onChange={(e) => {
                      const st = e.target.value;
                      const preset = planPresets.find((p) => p.name === startSubForm.plan_name);
                      if (preset) {
                        const d = new Date(st);
                        d.setDate(d.getDate() + preset.days);
                        setStartSubForm({ ...startSubForm, start_date: st, expiry_date: d.toISOString().split("T")[0] });
                      } else {
                        setStartSubForm({ ...startSubForm, start_date: st });
                      }
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Expiry Date *</label>
                  <input
                    type="date"
                    required
                    value={startSubForm.expiry_date}
                    onChange={(e) => setStartSubForm({ ...startSubForm, expiry_date: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Payment Mode</label>
                  <select
                    value={startSubForm.payment_mode}
                    onChange={(e) => setStartSubForm({ ...startSubForm, payment_mode: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                  >
                    <option value="Cash">💵 Cash</option>
                    <option value="UPI">📱 UPI / GPay</option>
                    <option value="Card">💳 Card</option>
                    <option value="Bank Transfer">🏦 Bank Transfer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Payment Status</label>
                  <select
                    value={startSubForm.payment_status}
                    onChange={(e) => setStartSubForm({ ...startSubForm, payment_status: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                  >
                    <option value="paid">✅ Paid</option>
                    <option value="partial">⚠️ Partial</option>
                    <option value="pending">⏳ Pending</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Paid Amount (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={startSubForm.paid_amount}
                    onChange={(e) => {
                      const paid = e.target.value;
                      const amt = parseFloat(startSubForm.amount) || 0;
                      const p = parseFloat(paid) || 0;
                      let status = "pending";
                      if (p > 0 && p < amt) status = "partial";
                      else if (p >= amt && amt > 0) status = "paid";
                      setStartSubForm({ ...startSubForm, paid_amount: paid, payment_status: status });
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Pending Amount (₹)</label>
                  <div className="w-full px-4 py-2.5 rounded-xl bg-surface/50 border border-white/5 text-foreground font-mono opacity-80 cursor-not-allowed">
                    ₹{Math.max(0, (parseFloat(startSubForm.amount) || 0) - (parseFloat(startSubForm.paid_amount) || 0)).toLocaleString()}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs text-muted mb-1 font-semibold">Optional Discount / Note</label>
                <input
                  type="text"
                  value={startSubForm.notes}
                  onChange={(e) => setStartSubForm({ ...startSubForm, notes: e.target.value })}
                  placeholder="e.g. 10% Diwali Discount applied"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-white/10 mt-6">
                <button
                  type="button"
                  onClick={() => setShowStartSubModal(false)}
                  className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-success to-emerald-600 hover:from-success/90 hover:to-emerald-700 text-white font-semibold disabled:opacity-50 shadow-lg shadow-emerald-500/20"
                >
                  {submitting ? "Starting..." : "Confirm & Activate Plan →"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* End Subscription Modal */}
      {showEndSubModal && selectedMember && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
          <div className="glass max-w-md w-full rounded-3xl p-6 border border-red-500/30 shadow-2xl animate-scale-up">
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
              <h3 className="text-lg font-bold text-red-400 flex items-center gap-2">
                <span>🛑</span> <span>End Subscription</span>
              </h3>
              <button
                onClick={() => setShowEndSubModal(false)}
                className="w-8 h-8 rounded-xl bg-surface-light hover:bg-white/10 text-muted hover:text-foreground flex items-center justify-center transition-colors"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmEndSub} className="space-y-4 text-sm">
              <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-300 text-xs">
                ⚠️ Ending the subscription will mark <strong>{selectedMember.name}</strong> as <strong className="underline">Inactive</strong> and cancel any currently active payment plans. Please specify a reason below.
              </div>

              <div>
                <label className="block text-xs text-muted mb-2 font-semibold">Reason for Ending Subscription *</label>
                <div className="space-y-2">
                  {[
                    "Moving out of city",
                    "Medical / Injury reasons",
                    "Financial constraints",
                    "Switched to another gym",
                    "Course / Plan completed",
                    "Other",
                  ].map((r) => (
                    <label
                      key={r}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${
                        endReason === r
                          ? "bg-red-500/20 border-red-500/50 text-white font-bold"
                          : "bg-surface-light/50 border-white/5 text-muted hover:text-foreground"
                      }`}
                    >
                      <input
                        type="radio"
                        name="endReason"
                        value={r}
                        checked={endReason === r}
                        onChange={() => setEndReason(r)}
                        className="text-red-500 focus:ring-red-500"
                      />
                      <span>{r}</span>
                    </label>
                  ))}
                </div>
              </div>

              {endReason === "Other" && (
                <div>
                  <label className="block text-xs text-muted mb-1 font-semibold">Specify Custom Reason *</label>
                  <input
                    type="text"
                    required
                    value={customEndReason}
                    onChange={(e) => setCustomEndReason(e.target.value)}
                    placeholder="e.g. Taking a 3 month break for exams"
                    className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground focus:outline-none focus:border-red-500/50"
                  />
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-white/10 mt-6">
                <button
                  type="button"
                  onClick={() => setShowEndSubModal(false)}
                  className="px-5 py-2.5 rounded-xl border border-white/10 text-muted hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold disabled:opacity-50 shadow-lg shadow-red-500/20"
                >
                  {submitting ? "Processing..." : "Confirm & End Subscription"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Upload Modal */}
      {showBulkUpload && (
        <BulkUploadModal
          gymId={gymId}
          members={members}
          plans={planPresets}
          onClose={() => setShowBulkUpload(false)}
          onImported={loadMembers}
        />
      )}

      {/* Freeze Duration Modal */}
      {freezeModalSub && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-fade-in">
          <div className="glass max-w-md w-full rounded-3xl border border-cyan-500/30 p-6 shadow-2xl bg-gradient-to-br from-surface-light to-surface space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <span className="text-2xl">❄️</span>
                <div>
                  <h3 className="font-bold text-foreground text-lg">Freeze Membership Plan</h3>
                  <p className="text-xs text-muted">Pause subscription & extend expiration date</p>
                </div>
              </div>
              <button onClick={() => setFreezeModalSub(null)} className="text-muted hover:text-foreground text-xl">✕</button>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Member Name:</span>
                <span className="font-bold text-foreground">{freezeModalSub.member_name || freezeModalSub.member_id.slice(0, 8)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Plan:</span>
                <span className="font-semibold text-primary-light">{freezeModalSub.plan_name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Current Expiry:</span>
                <span className="font-medium text-foreground">{freezeModalSub.expiry_date ? new Date(freezeModalSub.expiry_date).toLocaleDateString() : "—"}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted mb-2 uppercase tracking-wider">How many days to freeze?</label>
              <div className="grid grid-cols-4 gap-2 mb-3">
                {[7, 14, 30, 60].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setFreezeDays(d)}
                    className={`py-2 rounded-xl text-xs font-bold transition-all ${
                      freezeDays === d
                        ? "bg-cyan-500 text-black shadow-lg shadow-cyan-500/20"
                        : "glass text-muted hover:text-foreground border border-white/5"
                    }`}
                  >
                    {d} Days
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={freezeDays}
                  onChange={(e) => setFreezeDays(parseInt(e.target.value || 0, 10))}
                  placeholder="Custom days"
                  className="w-full px-4 py-2.5 rounded-xl bg-surface-light border border-white/10 text-foreground text-sm focus:outline-none focus:border-cyan-500"
                />
                <span className="text-xs text-muted whitespace-nowrap">Days total</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs space-y-1">
              <div className="font-bold flex items-center gap-1">
                <span>⚡ Automatic Expiry Extension:</span>
              </div>
              <p className="text-muted/90">
                The expiration date will be automatically pushed back by <strong className="text-cyan-300 font-bold">+{freezeDays} days</strong> to <strong className="text-foreground underline">{calculateNewExpiry(freezeModalSub.expiry_date, freezeDays)}</strong>.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setFreezeModalSub(null)}
                className="px-5 py-2.5 rounded-xl glass text-sm font-medium text-muted hover:text-foreground transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmFreezeSub}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 text-black font-bold text-sm shadow-lg shadow-cyan-500/20 hover:opacity-95 transition-opacity flex items-center gap-1.5"
              >
                <span>❄️</span> <span>Confirm Freeze & Extend Expiry</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {photoModalTarget && (
        <PhotoCaptureModal
          title={photoModalTarget === "new" ? "Add Member Photo" : `Photo — ${photoModalTarget.name}`}
          onCapture={handleSaveCapturedPhoto}
          onClose={() => setPhotoModalTarget(null)}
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
