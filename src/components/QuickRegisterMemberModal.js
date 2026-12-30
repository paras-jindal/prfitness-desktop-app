"use client";

import { useState } from "react";
import { gymApi } from "@/lib/api";
import { LEAD_SOURCE_OPTIONS } from "@/lib/phone";
import ReferralField from "@/components/ReferralField";
import MemberAvatar, { primePhotoCache } from "@/components/MemberAvatar";
import PhotoCaptureModal from "@/components/PhotoCaptureModal";

export default function QuickRegisterMemberModal({
  gymId,
  initialPhone = "",
  members = [],
  mode = "api", // "api" creates member immediately; "local" returns details to caller
  onClose,
  onSuccess,
}) {
  const [form, setForm] = useState({
    name: "",
    phone: initialPhone,
    email: "",
    lead_source: "",
    is_referred: false,
    referred_by_member_id: "",
    referred_by_name: "",
    referred_by_phone: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState("");
  const [showPhotoModal, setShowPhotoModal] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setError("Name and Phone Number are required.");
      return;
    }
    setError("");
    if (mode === "local") {
      onSuccess({
        ...form,
        name: form.name.trim(),
        phone: form.phone.trim(),
        photoDataUrl,
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await gymApi.createMember(gymId, {
        ...form,
        name: form.name.trim(),
        phone: form.phone.trim(),
        allocate_subscription: false,
      });
      if (photoDataUrl && created?.member_id) {
        try {
          const saved = await gymApi.saveMemberPhoto(gymId, created.member_id, photoDataUrl);
          primePhotoCache(saved.photo_filename, saved.dataUrl);
          created.photo_filename = saved.photo_filename;
        } catch (photoErr) {
          console.error("Failed to save member photo:", photoErr);
        }
      }
      onSuccess(created);
    } catch (err) {
      setError(err.message || "Failed to register member");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in">
      <div className="glass max-w-lg w-full rounded-3xl border border-primary/30 p-6 shadow-2xl bg-gradient-to-br from-surface-light to-surface">
        <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-4">
          <div>
            <h3 className="text-lg font-bold text-foreground">Register New Member</h3>
            <p className="text-xs text-muted">
              Phone number not found — add client details to register and link automatically
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-muted hover:text-foreground text-xl"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-danger/20 border border-danger/30 text-danger text-xs">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-surface/60 border border-white/5">
            <MemberAvatar name={form.name || "New"} previewSrc={photoDataUrl} size="lg" />
            <div className="flex-1">
              <p className="text-xs font-semibold text-foreground mb-1">Member Photo (Optional)</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowPhotoModal(true)}
                  className="px-3 py-1 rounded-lg bg-primary/20 hover:bg-primary/30 text-primary-light border border-primary/30 text-[11px] font-semibold"
                >
                  {photoDataUrl ? "Change Photo" : "Add / Capture Photo"}
                </button>
                {photoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl("")}
                    className="px-2.5 py-1 rounded-lg bg-danger/10 text-danger text-[11px] font-semibold"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">
                Phone Number (Unique ID) *
              </label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="e.g. 9876543210"
                className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">
                Full Name *
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Rahul Sharma"
                className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">
                Email <span className="text-muted/60 font-normal">(Optional)</span>
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="email@example.com"
                className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
              />
            </div>
            <div>
              <label className="block text-xs text-muted mb-1 font-semibold">
                Lead Source <span className="text-muted/60 font-normal">(Optional)</span>
              </label>
              <select
                value={form.lead_source}
                onChange={(e) =>
                  setForm({
                    ...form,
                    lead_source: e.target.value,
                    is_referred: e.target.value === "Friends" ? true : form.is_referred,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground focus:outline-none focus:border-primary/50"
              >
                <option value="">Select source</option>
                {LEAD_SOURCE_OPTIONS.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <ReferralField
            compact
            value={form}
            members={members}
            onChange={(ref) => setForm({ ...form, ...ref })}
          />

          <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-white/10 text-muted hover:text-foreground text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white font-semibold text-xs disabled:opacity-50"
            >
              {submitting ? "Registering..." : "Save & Link Member →"}
            </button>
          </div>
        </form>
      </div>
      {showPhotoModal && (
        <PhotoCaptureModal
          title="Capture or Upload Member Photo"
          onCapture={(url) => {
            setPhotoDataUrl(url);
            setShowPhotoModal(false);
          }}
          onClose={() => setShowPhotoModal(false)}
        />
      )}
    </div>
  );
}
