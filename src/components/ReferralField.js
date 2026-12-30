"use client";

import { useState, useMemo } from "react";
import { normalizePhone } from "@/lib/phone";

/**
 * Reusable referral selector for member registration, profile editing, and quick popups.
 * Allows selecting an existing gym member (by name or phone) or entering an external referrer.
 */
export default function ReferralField({
  value = {},
  members = [],
  excludeMemberId = "",
  onChange,
  compact = false,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const isReferred = Boolean(
    value.is_referred ||
      value.referred_by_member_id ||
      value.referred_by_name ||
      value.referred_by_phone
  );

  const candidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = normalizePhone(searchQuery);
    const list = (members || []).filter((m) => m.member_id !== excludeMemberId);
    if (!q) return list.slice(0, 6);
    return list
      .filter((m) => {
        const nameMatch = (m.name || "").toLowerCase().includes(q);
        const phoneMatch =
          (m.phone || "").toLowerCase().includes(q) ||
          (qDigits && normalizePhone(m.phone).includes(qDigits));
        return nameMatch || phoneMatch;
      })
      .slice(0, 8);
  }, [members, excludeMemberId, searchQuery]);

  const setReferredToggle = (enabled) => {
    if (!enabled) {
      setSearchQuery("");
      onChange({
        is_referred: false,
        referred_by_member_id: "",
        referred_by_name: "",
        referred_by_phone: "",
      });
    } else {
      onChange({
        ...value,
        is_referred: true,
      });
    }
  };

  const selectMember = (m) => {
    setSearchQuery("");
    onChange({
      is_referred: true,
      referred_by_member_id: m.member_id,
      referred_by_name: m.name,
      referred_by_phone: m.phone || "",
    });
  };

  const clearLinkedMember = () => {
    onChange({
      is_referred: true,
      referred_by_member_id: "",
      referred_by_name: "",
      referred_by_phone: "",
    });
  };

  return (
    <div
      className={`rounded-2xl border border-white/10 bg-surface-light/40 ${
        compact ? "p-3 space-y-2.5" : "p-4 space-y-3"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <label className="text-xs font-semibold text-muted uppercase tracking-wider flex items-center gap-1.5">
          <span>🎁</span>
          <span>Was this customer referred?</span>
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReferredToggle(false)}
            className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all ${
              !isReferred
                ? "bg-white/15 text-foreground border-white/30"
                : "bg-surface border-white/10 text-muted hover:text-foreground"
            }`}
          >
            No (Direct)
          </button>
          <button
            type="button"
            onClick={() => setReferredToggle(true)}
            className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-all ${
              isReferred
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                : "bg-surface border-white/10 text-muted hover:text-foreground"
            }`}
          >
            ✓ Yes, Referred
          </button>
        </div>
      </div>

      {isReferred && (
        <div className="space-y-2.5 pt-1 animate-fade-in">
          {value.referred_by_member_id ? (
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs">
              <div className="text-emerald-200 font-semibold">
                🔗 Referred by Member:{" "}
                <span className="text-foreground font-bold">{value.referred_by_name}</span>
                {value.referred_by_phone ? ` (${value.referred_by_phone})` : ""}
              </div>
              <button
                type="button"
                onClick={clearLinkedMember}
                className="text-muted hover:text-danger font-bold px-2 py-0.5 rounded-lg hover:bg-white/10"
              >
                Change
              </button>
            </div>
          ) : (
            <>
              {(members || []).length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] text-muted font-medium">
                    Pick Existing Member Referrer (search by name or phone)
                  </label>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search existing member by name or phone..."
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-xs placeholder:text-muted/50 focus:outline-none focus:border-emerald-500/50"
                  />
                  {candidates.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-0.5">
                      {candidates.map((m) => (
                        <button
                          key={m.member_id}
                          type="button"
                          onClick={() => selectMember(m)}
                          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-emerald-500/20 border border-white/10 hover:border-emerald-500/40 text-[11px] text-foreground transition-all flex items-center gap-1"
                        >
                          <span className="font-semibold">{m.name}</span>
                          {m.phone && <span className="text-muted font-mono">({m.phone})</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-muted font-medium mb-1">
                    Referrer Name {(members || []).length > 0 ? "(or External Name)" : ""}
                  </label>
                  <input
                    type="text"
                    value={value.referred_by_name || ""}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        is_referred: true,
                        referred_by_member_id: "",
                        referred_by_name: e.target.value,
                      })
                    }
                    placeholder="e.g. Amit Kumar / Coach Ravi"
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-xs placeholder:text-muted/50 focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-muted font-medium mb-1">
                    Referrer Phone (Optional)
                  </label>
                  <input
                    type="text"
                    value={value.referred_by_phone || ""}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        is_referred: true,
                        referred_by_member_id: "",
                        referred_by_phone: e.target.value,
                      })
                    }
                    placeholder="e.g. 9876543210"
                    className="w-full px-3 py-2 rounded-xl bg-surface border border-white/10 text-foreground text-xs placeholder:text-muted/50 focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
