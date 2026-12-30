const { getDb } = require("../database");
const { DEFAULT_GYM_ID } = require("./constants");
const {
  AppError,
  newId,
  nowIso,
  normalizePhone,
  toFloat,
  toInt,
  isValidDateString,
} = require("./helpers");
const { createSubscription, rowToSubscription } = require("./subscriptionService");

function rowToMember(row) {
  if (!row) return null;
  return {
    member_id: row.id,
    gym_id: row.gym_id,
    name: row.name,
    email: row.email || "",
    phone: row.phone || "",
    status: row.status || "active",
    join_date: row.join_date || "",
    gender: row.gender || "",
    age: row.age || 0,
    address: row.address || "",
    emergency_contact: row.emergency_contact || "",
    notes: row.notes || "",
    lead_source: row.lead_source || "",
    is_referred: Boolean(row.is_referred),
    referred_by_member_id: row.referred_by_member_id || "",
    referred_by_name: row.referred_by_name || "",
    referred_by_phone: row.referred_by_phone || "",
    photo_filename: row.photo_filename || "",
  };
}

function findMemberByPhoneRow(db, gymId, phone) {
  const target = normalizePhone(phone);
  if (!target) return null;
  const rows = db.prepare("SELECT * FROM members WHERE gym_id = ? AND phone != ''").all(gymId);
  return rows.find((m) => normalizePhone(m.phone) === target) || null;
}

function lookupMemberByPhone(gymId = DEFAULT_GYM_ID, phone) {
  const db = getDb();
  const row = findMemberByPhoneRow(db, gymId || DEFAULT_GYM_ID, phone);
  if (!row) {
    throw new AppError("Member not found", 404);
  }
  return rowToMember(row);
}

function resolveReferralFields(db, gymId, data, { phoneMap = null, selfMemberId = null, memberPhone = "" } = {}) {
  const explicitFlag = data.is_referred;
  let refMemberId = String(data.referred_by_member_id || "").trim();
  let refName = String(data.referred_by_name || "").trim();
  let refPhone = String(data.referred_by_phone || "").trim();

  if (explicitFlag === false && !(refMemberId || refName || refPhone)) {
    return { is_referred: 0, referred_by_member_id: "", referred_by_name: "", referred_by_phone: "" };
  }

  const isRef = Boolean(explicitFlag) || Boolean(refMemberId || refName || refPhone);
  if (!isRef) {
    return { is_referred: 0, referred_by_member_id: "", referred_by_name: "", referred_by_phone: "" };
  }

  let referrer = null;
  if (refMemberId) {
    if (selfMemberId && refMemberId === selfMemberId) {
      throw new AppError("A member cannot refer themselves", 400);
    }
    referrer = db.prepare("SELECT * FROM members WHERE id = ? AND gym_id = ?").get(refMemberId, gymId);
    if (!referrer) throw new AppError("Referring member not found", 404);
  } else if (refPhone) {
    const normRefPhone = normalizePhone(refPhone);
    const normSelfPhone = normalizePhone(memberPhone);
    if (normRefPhone && normSelfPhone && normRefPhone === normSelfPhone) {
      throw new AppError("A member cannot refer themselves", 400);
    }
    referrer = (phoneMap && phoneMap.get(normRefPhone)) || findMemberByPhoneRow(db, gymId, refPhone);
    if (referrer && selfMemberId && referrer.id === selfMemberId) {
      throw new AppError("A member cannot refer themselves", 400);
    }
  }

  if (referrer) {
    refMemberId = referrer.id;
    refName = refName || referrer.name;
    refPhone = refPhone || referrer.phone || "";
  }

  return {
    is_referred: 1,
    referred_by_member_id: refMemberId,
    referred_by_name: refName,
    referred_by_phone: refPhone,
  };
}

function createMember(gymId = DEFAULT_GYM_ID, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const rawName = String(data.name || "").trim();
  if (!rawName) throw new AppError("Member name is required", 400);

  const rawPhone = String(data.phone || "").trim();
  if (rawPhone) {
    const existing = findMemberByPhoneRow(db, id, rawPhone);
    if (existing) {
      throw new AppError(`Member with phone ${rawPhone} already exists (${existing.name})`, 409);
    }
  }

  const referral = resolveReferralFields(db, id, data, { memberPhone: rawPhone });
  const nowStr = nowIso();
  const joinDate = data.start_date || nowStr;
  const memberId = newId();

  const runTx = db.transaction(() => {
    db.prepare(
      `INSERT INTO members (
        id, gym_id, name, email, phone, status, join_date, gender, age, address,
        emergency_contact, notes, lead_source, is_referred, referred_by_member_id,
        referred_by_name, referred_by_phone
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      memberId,
      id,
      rawName,
      data.email || "",
      rawPhone,
      data.status || "active",
      joinDate,
      data.gender || "",
      toInt(data.age, 0),
      data.address || "",
      data.emergency_contact || "",
      data.notes || "",
      data.lead_source || "",
      referral.is_referred,
      referral.referred_by_member_id,
      referral.referred_by_name,
      referral.referred_by_phone
    );

    const plan = String(data.plan_name || "").trim();
    const amt = toFloat(data.amount, 0);
    const shouldAllocate = data.allocate_subscription ?? Boolean(plan || amt > 0);
    if (shouldAllocate && (plan || amt > 0)) {
      createSubscription(id, {
        member_id: memberId,
        member_name: rawName,
        plan_name: plan || "Initial Membership Plan",
        amount: amt,
        paid_amount: toFloat(data.paid_amount, 0),
        payment_mode: data.payment_mode || "Cash",
        payment_status: data.payment_status || "paid",
        start_date: data.start_date || joinDate.split("T")[0],
        expiry_date: data.expiry_date || "",
        notes: data.notes || "",
        status: "active",
      });
    }
  });

  runTx();
  return rowToMember(db.prepare("SELECT * FROM members WHERE id = ?").get(memberId));
}

function listMembers(gymId = DEFAULT_GYM_ID, status) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  if (status) {
    return db.prepare("SELECT * FROM members WHERE gym_id = ? AND status = ?").all(id, status).map(rowToMember);
  }
  return db.prepare("SELECT * FROM members WHERE gym_id = ?").all(id).map(rowToMember);
}

function getMember(gymId = DEFAULT_GYM_ID, memberId) {
  const db = getDb();
  const row = db.prepare("SELECT * FROM members WHERE id = ? AND gym_id = ?").get(memberId, gymId || DEFAULT_GYM_ID);
  if (!row) throw new AppError("Member not found", 404);
  return rowToMember(row);
}

function updateMember(gymId = DEFAULT_GYM_ID, memberId, data = {}) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const existing = db.prepare("SELECT * FROM members WHERE id = ? AND gym_id = ?").get(memberId, id);
  if (!existing) throw new AppError("Member not found", 404);

  let nextPhone = existing.phone;
  if (data.phone !== undefined && data.phone !== null) {
    const newPhone = String(data.phone).trim();
    if (newPhone) {
      const conflict = findMemberByPhoneRow(db, id, newPhone);
      if (conflict && conflict.id !== memberId) {
        throw new AppError(`Phone ${newPhone} is already linked to ${conflict.name}`, 409);
      }
    }
    nextPhone = newPhone;
  }

  let ref = {
    is_referred: existing.is_referred,
    referred_by_member_id: existing.referred_by_member_id,
    referred_by_name: existing.referred_by_name,
    referred_by_phone: existing.referred_by_phone,
  };
  if (
    "is_referred" in data ||
    "referred_by_member_id" in data ||
    "referred_by_name" in data ||
    "referred_by_phone" in data
  ) {
    ref = resolveReferralFields(
      db,
      id,
      {
        is_referred: data.is_referred !== undefined ? data.is_referred : Boolean(existing.is_referred),
        referred_by_member_id: data.referred_by_member_id ?? existing.referred_by_member_id,
        referred_by_name: data.referred_by_name ?? existing.referred_by_name,
        referred_by_phone: data.referred_by_phone ?? existing.referred_by_phone,
      },
      { selfMemberId: memberId, memberPhone: nextPhone }
    );
  }

  db.prepare(
    `UPDATE members
     SET name = ?, email = ?, phone = ?, status = ?, gender = ?, age = ?, address = ?,
         emergency_contact = ?, notes = ?, lead_source = ?, is_referred = ?,
         referred_by_member_id = ?, referred_by_name = ?, referred_by_phone = ?
     WHERE id = ? AND gym_id = ?`
  ).run(
    data.name ?? existing.name,
    data.email ?? existing.email,
    nextPhone,
    data.status ?? existing.status,
    data.gender ?? existing.gender,
    data.age !== undefined && data.age !== null ? toInt(data.age, 0) : existing.age,
    data.address ?? existing.address,
    data.emergency_contact ?? existing.emergency_contact,
    data.notes ?? existing.notes,
    data.lead_source ?? existing.lead_source,
    ref.is_referred,
    ref.referred_by_member_id,
    ref.referred_by_name,
    ref.referred_by_phone,
    memberId,
    id
  );

  return rowToMember(db.prepare("SELECT * FROM members WHERE id = ?").get(memberId));
}

function deleteMember(gymId = DEFAULT_GYM_ID, memberId) {
  updateMember(gymId, memberId, { status: "inactive" });
  return { deleted: true };
}

function validateBulkItem(rawItem) {
  if (!rawItem || typeof rawItem !== "object") {
    throw new Error("Row payload must be an object");
  }
  const cleaned = { ...rawItem };
  for (const numField of ["age", "amount", "paid_amount", "cash_amount", "online_amount"]) {
    const v = cleaned[numField];
    if (v === "" || v === null || v === undefined) {
      cleaned[numField] = 0;
    } else {
      const parsed = Number(v);
      if (Number.isNaN(parsed) || parsed < 0) {
        throw new Error(`${numField}: must be a non-negative number`);
      }
      cleaned[numField] = parsed;
    }
  }
  if (cleaned.age > 150) {
    throw new Error("age: must be <= 150");
  }
  for (const dateField of ["paid_date", "start_date", "expiry_date", "due_date"]) {
    const val = String(cleaned[dateField] || "").trim();
    if (val && !isValidDateString(val)) {
      throw new Error(`Invalid ${dateField} '${val}' — expected YYYY-MM-DD`);
    }
  }
  const norm = normalizePhone(cleaned.phone || "");
  if (!norm) {
    throw new Error("Phone number is required and must contain digits");
  }
  return cleaned;
}

function bulkUploadMembers(gymId = DEFAULT_GYM_ID, items = []) {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const nowStr = nowIso();
  const createdMembers = [];
  const linkedMembers = [];
  const createdSubs = [];
  const errors = [];

  const existingAll = db.prepare("SELECT * FROM members WHERE gym_id = ? AND phone != ''").all(id);
  const phoneMap = new Map();
  for (const m of existingAll) {
    const norm = normalizePhone(m.phone);
    if (norm && !phoneMap.has(norm)) phoneMap.set(norm, m);
  }

  for (let idx = 0; idx < items.length; idx += 1) {
    const rawItem = items[idx];
    const rawPhone = String((rawItem && rawItem.phone) || "").trim();
    const rawName = String((rawItem && rawItem.name) || "").trim();

    try {
      const item = validateBulkItem(rawItem);
      const normPhone = normalizePhone(item.phone);

      let rowCreatedMember = null;
      let rowLinkedMember = null;
      let rowSub = null;

      const processRow = db.transaction(() => {
        let memberRow = phoneMap.get(normPhone);
        if (memberRow) {
          const updates = {
            email: memberRow.email || item.email || "",
            gender: memberRow.gender || item.gender || "",
            address: memberRow.address || item.address || "",
            emergency_contact: memberRow.emergency_contact || item.emergency_contact || "",
            lead_source: memberRow.lead_source || item.lead_source || "",
            age: memberRow.age || toInt(item.age, 0),
          };
          let ref = {
            is_referred: memberRow.is_referred,
            referred_by_member_id: memberRow.referred_by_member_id,
            referred_by_name: memberRow.referred_by_name,
            referred_by_phone: memberRow.referred_by_phone,
          };
          if (
            !memberRow.is_referred &&
            (item.is_referred || item.referred_by_member_id || item.referred_by_name || item.referred_by_phone)
          ) {
            ref = resolveReferralFields(db, id, item, {
              phoneMap,
              selfMemberId: memberRow.id,
              memberPhone: item.phone,
            });
          }
          db.prepare(
            `UPDATE members
             SET email = ?, gender = ?, address = ?, emergency_contact = ?, lead_source = ?, age = ?,
                 is_referred = ?, referred_by_member_id = ?, referred_by_name = ?, referred_by_phone = ?
             WHERE id = ? AND gym_id = ?`
          ).run(
            updates.email,
            updates.gender,
            updates.address,
            updates.emergency_contact,
            updates.lead_source,
            updates.age,
            ref.is_referred,
            ref.referred_by_member_id,
            ref.referred_by_name,
            ref.referred_by_phone,
            memberRow.id,
            id
          );
          memberRow = db.prepare("SELECT * FROM members WHERE id = ?").get(memberRow.id);
          phoneMap.set(normPhone, memberRow);
          rowLinkedMember = rowToMember(memberRow);
        } else {
          if (!rawName) {
            throw new Error(`Member not found for phone '${rawPhone || "missing"}'; name is required to register`);
          }
          const resolvedRef = resolveReferralFields(db, id, item, {
            phoneMap,
            memberPhone: item.phone,
          });
          const mId = newId();
          db.prepare(
            `INSERT INTO members (
              id, gym_id, name, email, phone, status, join_date, gender, age, address,
              emergency_contact, notes, lead_source, is_referred, referred_by_member_id,
              referred_by_name, referred_by_phone
            ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            mId,
            id,
            rawName,
            item.email || "",
            String(item.phone || "").trim(),
            item.start_date || nowStr,
            item.gender || "",
            toInt(item.age, 0),
            item.address || "",
            item.emergency_contact || "",
            item.notes || "",
            item.lead_source || "",
            resolvedRef.is_referred,
            resolvedRef.referred_by_member_id,
            resolvedRef.referred_by_name,
            resolvedRef.referred_by_phone
          );
          memberRow = db.prepare("SELECT * FROM members WHERE id = ?").get(mId);
          phoneMap.set(normPhone, memberRow);
          rowCreatedMember = rowToMember(memberRow);
        }

        const plan = String(item.plan_name || "").trim();
        const amt = toFloat(item.amount, 0);
        const paidAmt = toFloat(item.paid_amount, 0);
        const cashAmt = toFloat(item.cash_amount, 0);
        const onlineAmt = toFloat(item.online_amount, 0);
        if (plan || amt > 0 || paidAmt > 0 || cashAmt > 0 || onlineAmt > 0) {
          const effectiveAmt = amt > 0 ? amt : paidAmt || cashAmt + onlineAmt;
          rowSub = createSubscription(id, {
            member_id: memberRow.id,
            member_name: memberRow.name,
            plan_name: plan || "Bulk Imported Plan",
            amount: effectiveAmt,
            paid_amount: paidAmt,
            cash_amount: cashAmt,
            online_amount: onlineAmt,
            online_mode: item.online_mode || "",
            payment_mode: item.payment_mode || "Cash",
            payment_status: item.payment_status || "paid",
            start_date: item.start_date || item.paid_date || nowStr.slice(0, 10),
            expiry_date: item.expiry_date || "",
            paid_date: item.paid_date || "",
            due_date: item.due_date || "",
            notes: item.notes || "",
            status: "active",
          });
        }
      });

      processRow();

      if (rowCreatedMember) createdMembers.push(rowCreatedMember);
      if (rowLinkedMember) linkedMembers.push(rowLinkedMember);
      if (rowSub) createdSubs.push(rowSub);
    } catch (err) {
      errors.push({
        index: idx,
        row: idx + 2,
        name: rawName || "Unknown",
        phone: rawPhone,
        plan_name: String((rawItem && rawItem.plan_name) || ""),
        error: err.message,
        item: rawItem && typeof rawItem === "object" ? rawItem : { value: rawItem },
      });
    }
  }

  return {
    success_count: createdMembers.length + linkedMembers.length,
    created_count: createdMembers.length,
    linked_count: linkedMembers.length,
    failed_count: errors.length,
    errors,
    created_members: createdMembers,
    linked_members: linkedMembers,
    created_subscriptions: createdSubs,
  };
}

function referrerTier(count) {
  if (count >= 5) return "Ambassador";
  if (count >= 3) return "Champion";
  return "Advocate";
}

function getReferralAnalytics(gymId = DEFAULT_GYM_ID, period = "") {
  const db = getDb();
  const id = gymId || DEFAULT_GYM_ID;
  const membersAll = db.prepare("SELECT * FROM members WHERE gym_id = ?").all(id);
  const subsAll = db.prepare("SELECT * FROM subscriptions WHERE gym_id = ?").all(id);
  const bonusExpenses = db
    .prepare("SELECT * FROM expenses WHERE gym_id = ? AND category = 'Referral Bonus'")
    .all(id);

  const memberById = new Map(membersAll.map((m) => [m.id, m]));
  const subsByMember = new Map();
  for (const sub of subsAll) {
    const sd = rowToSubscription(sub);
    if (sd.status === "cancelled") continue;
    if (!subsByMember.has(sd.member_id)) subsByMember.set(sd.member_id, []);
    subsByMember.get(sd.member_id).push(sd);
  }

  let periodClean = String(period || "").trim();
  if (periodClean === "all") periodClean = "";

  const inPeriod = (m) => {
    if (!periodClean) return true;
    if ((m.join_date || "").startsWith(periodClean)) return true;
    return (subsByMember.get(m.id) || []).some(
      (s) =>
        (s.start_date || "").startsWith(periodClean) ||
        (s.paid_date || "").startsWith(periodClean)
    );
  };

  const periodMembers = membersAll.filter(inPeriod);
  const referredList = periodMembers.filter(
    (m) => m.is_referred || m.referred_by_member_id || m.referred_by_name || m.referred_by_phone
  );

  const groups = new Map();
  const referredRows = [];
  let totalBusiness = 0;
  let totalCollected = 0;
  let totalPending = 0;
  let activeReferred = 0;

  for (const m of referredList) {
    const mSubs = subsByMember.get(m.id) || [];
    const mBusiness = mSubs.reduce((sum, s) => sum + toFloat(s.amount, 0), 0);
    const mCollected = mSubs.reduce((sum, s) => sum + toFloat(s.paid_amount, 0), 0);
    const mPending = mSubs.reduce((sum, s) => sum + toFloat(s.pending_amount, 0), 0);
    const plansBought = mSubs.map((s) => s.plan_name).filter(Boolean);

    totalBusiness += mBusiness;
    totalCollected += mCollected;
    totalPending += mPending;
    if ((m.status || "active") === "active") activeReferred += 1;

    const refId = String(m.referred_by_member_id || "").trim();
    const linkedRef = refId ? memberById.get(refId) : null;
    let refName = (linkedRef ? linkedRef.name : "") || String(m.referred_by_name || "").trim();
    const refPhone = (linkedRef ? linkedRef.phone : "") || String(m.referred_by_phone || "").trim();
    if (!refName && refPhone) refName = refPhone;
    if (!refName) refName = "Unspecified Referrer";

    const normRefPhone = normalizePhone(refPhone);
    let refKey;
    let refType;
    let refStatus;
    if (linkedRef) {
      refKey = `member:${linkedRef.id}`;
      refType = "Member";
      refStatus = linkedRef.status || "active";
    } else if (refId) {
      refKey = `member:${refId}`;
      refType = "Member";
      refStatus = "unknown";
    } else if (normRefPhone) {
      refKey = `phone:${normRefPhone}`;
      refType = "External";
      refStatus = "external";
    } else {
      refKey = `name:${refName.toLowerCase()}`;
      refType = "External";
      refStatus = "external";
    }

    referredRows.push({
      member_id: m.id,
      name: m.name,
      phone: m.phone || "",
      status: m.status || "active",
      join_date: m.join_date || "",
      lead_source: m.lead_source || "",
      plans: plansBought,
      subscription_count: mSubs.length,
      total_business: Math.round(mBusiness * 100) / 100,
      collected_revenue: Math.round(mCollected * 100) / 100,
      pending_amount: Math.round(mPending * 100) / 100,
      referrer_key: refKey,
      referred_by_member_id: linkedRef ? linkedRef.id : refId,
      referred_by_name: refName,
      referred_by_phone: refPhone,
      referrer_type: refType,
    });

    if (!groups.has(refKey)) {
      groups.set(refKey, {
        referrer_key: refKey,
        referrer_member_id: linkedRef ? linkedRef.id : refId,
        referrer_name: refName,
        referrer_phone: refPhone,
        referrer_type: refType,
        referrer_status: refStatus,
        referral_count: 0,
        active_referrals: 0,
        total_business: 0,
        collected_revenue: 0,
        pending_amount: 0,
        latest_referral_date: "",
        referred_members: [],
      });
    }
    const grp = groups.get(refKey);
    grp.referral_count += 1;
    if ((m.status || "active") === "active") grp.active_referrals += 1;
    grp.total_business = Math.round((grp.total_business + mBusiness) * 100) / 100;
    grp.collected_revenue = Math.round((grp.collected_revenue + mCollected) * 100) / 100;
    grp.pending_amount = Math.round((grp.pending_amount + mPending) * 100) / 100;
    if ((m.join_date || "") > grp.latest_referral_date) {
      grp.latest_referral_date = m.join_date || "";
    }
    grp.referred_members.push({
      member_id: m.id,
      name: m.name,
      phone: m.phone || "",
      status: m.status || "active",
      collected_revenue: Math.round(mCollected * 100) / 100,
      total_business: Math.round(mBusiness * 100) / 100,
      join_date: m.join_date || "",
    });
  }

  const leaderboard = Array.from(groups.values()).map((grp) => ({
    ...grp,
    retention_rate_pct: grp.referral_count
      ? Math.round((grp.active_referrals / grp.referral_count) * 100)
      : 0,
    avg_ticket_size: grp.referral_count
      ? Math.round((grp.collected_revenue / grp.referral_count) * 100) / 100
      : 0,
    tier: referrerTier(grp.referral_count),
  }));

  leaderboard.sort((a, b) => {
    if (b.collected_revenue !== a.collected_revenue) return b.collected_revenue - a.collected_revenue;
    if (b.referral_count !== a.referral_count) return b.referral_count - a.referral_count;
    return a.referrer_name.toLowerCase().localeCompare(b.referrer_name.toLowerCase());
  });

  const topByBusiness = leaderboard[0] || null;
  const topByCount = leaderboard.length
    ? leaderboard.reduce((best, cur) => {
        if (cur.referral_count > best.referral_count) return cur;
        if (cur.referral_count === best.referral_count && cur.collected_revenue > best.collected_revenue) return cur;
        return best;
      })
    : null;

  const totalPayouts = bonusExpenses
    .filter((e) => !periodClean || (e.date || "").startsWith(periodClean))
    .reduce((sum, e) => sum + toFloat(e.amount, 0), 0);

  const totalMembersCount = periodMembers.length;
  const referredCount = referredList.length;

  const unlinkedCandidates = membersAll
    .filter((m) => !(m.is_referred || m.referred_by_member_id || m.referred_by_name || m.referred_by_phone))
    .map(rowToMember);

  return {
    summary: {
      total_members: totalMembersCount,
      total_referred: referredCount,
      referral_rate_pct: totalMembersCount ? Math.round((referredCount / totalMembersCount) * 1000) / 10 : 0,
      active_referred: activeReferred,
      inactive_or_frozen_referred: referredCount - activeReferred,
      unique_referrers: leaderboard.length,
      total_business_amount: Math.round(totalBusiness * 100) / 100,
      total_collected_revenue: Math.round(totalCollected * 100) / 100,
      total_pending_amount: Math.round(totalPending * 100) / 100,
      avg_revenue_per_referral: referredCount ? Math.round((totalCollected / referredCount) * 100) / 100 : 0,
      total_referral_payouts: Math.round(totalPayouts * 100) / 100,
      net_referral_revenue: Math.round((totalCollected - totalPayouts) * 100) / 100,
      top_referrer_by_business: topByBusiness,
      top_referrer_by_count: topByCount,
    },
    leaderboard,
    referred_members: referredRows,
    unlinked_candidates: unlinkedCandidates,
    referral_payouts: bonusExpenses.map((e) => ({
      expense_id: e.id,
      gym_id: e.gym_id,
      category: e.category,
      title: e.title,
      amount: e.amount || 0,
      payment_mode: e.payment_mode || "Cash",
      date: e.date || "",
      notes: e.notes || "",
      created_at: e.created_at || "",
    })),
  };
}

module.exports = {
  lookupMemberByPhone,
  createMember,
  listMembers,
  getMember,
  updateMember,
  deleteMember,
  bulkUploadMembers,
  getReferralAnalytics,
};
