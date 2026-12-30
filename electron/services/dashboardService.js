const { DEFAULT_GYM_ID } = require("./constants");
const { todayDateStr } = require("./helpers");
const { listMembers } = require("./memberService");
const { listSubscriptions } = require("./subscriptionService");
const { getAttendance } = require("./attendanceService");

function getDashboard(gymId = DEFAULT_GYM_ID) {
  const id = gymId || DEFAULT_GYM_ID;
  const members = listMembers(id);
  const activeMembers = members.filter((m) => m.status === "active");

  const subs = listSubscriptions(id);
  const totalRevenue = subs.reduce((sum, s) => sum + (s.paid_amount || 0), 0);
  const pendingDues = subs
    .filter((s) => s.status !== "frozen")
    .reduce((sum, s) => sum + (s.pending_amount || 0), 0);

  const paidCount = subs.filter((s) => s.payment_status === "paid").length;
  const partialCount = subs.filter((s) => s.payment_status === "partial").length;
  const pendingCount = subs.filter((s) => s.payment_status === "pending").length;
  const overdueCount = subs.filter((s) => s.payment_status === "overdue").length;

  const today = todayDateStr();
  const todayAttendance = getAttendance(id, today);

  const attendanceTrend = [];
  for (let i = 6; i >= 0; i -= 1) {
    const dt = new Date();
    dt.setUTCDate(dt.getUTCDate() - i);
    const dateStr = dt.toISOString().slice(0, 10);
    const dayAtt = getAttendance(id, dateStr);
    attendanceTrend.push({ date: dateStr, count: dayAtt.length });
  }

  return {
    total_members: members.length,
    active_members: activeMembers.length,
    total_revenue: totalRevenue,
    pending_dues: pendingDues,
    today_attendance: todayAttendance.length,
    subscription_breakdown: {
      paid: paidCount,
      partial: partialCount,
      pending: pendingCount,
      overdue: overdueCount,
    },
    attendance_trend: attendanceTrend,
  };
}

module.exports = { getDashboard };
