/**
 * Phone number normalization, Excel (.xlsx) template generation with dropdowns,
 * and spreadsheet/CSV parsing helpers.
 */

import { DEFAULT_GYM_NAME } from "@/lib/gym";

export function buildDownloadFilename(baseLabel, ext, customName = "", date = new Date()) {
  const safeCustomName = typeof customName === "string" ? customName.trim() : "";
  const rawName = String(safeCustomName || DEFAULT_GYM_NAME).trim();
  const slug =
    rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "pr_fitness_gym";
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") +
    "_" +
    [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join("-");
  return `${slug}_${baseLabel}_${stamp}.${ext}`;
}

export function normalizePhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function findMemberByPhoneLocal(members, phone) {
  const target = normalizePhone(phone);
  if (!target) return null;
  return (members || []).find((m) => normalizePhone(m.phone) === target) || null;
}

export function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export const DEFAULT_PLAN_OPTIONS = [
  "1-Day Pass",
  "7-Day Trial",
  "Monthly",
  "Quarterly",
  "6 Months",
  "Yearly",
];

export const PAYMENT_MODE_OPTIONS = [
  "Cash",
  "UPI",
  "Card",
  "Bank Transfer",
  "Online",
  "Split (Cash + Online)",
];

export const PAYMENT_STATUS_OPTIONS = ["paid", "partial", "pending", "overdue"];

export const ONLINE_MODE_OPTIONS = ["UPI", "Card", "Bank Transfer", "Online Gateway"];

export const LEAD_SOURCE_OPTIONS = [
  "Walk-in",
  "Instagram",
  "Friends",
  "Facebook",
  "Google",
  "WhatsApp",
  "Poster",
  "Other",
];

export const ONBOARDING_CSV_HEADERS = [
  "Phone",
  "Name",
  "Plan_Name",
  "Amount",
  "Paid_Amount",
  "Payment_Mode",
  "Payment_Status",
  "Paid_Date",
  "Start_Date",
  "Expiry_Date",
  "Due_Date",
  "Cash_Amount",
  "Online_Amount",
  "Online_Mode",
  "Lead_Source",
  "Email",
  "Notes",
  "Referred_By_Phone",
  "Referred_By_Name",
];

function formatDateCell(val) {
  if (!val) return "";
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().split("T")[0];
  }
  if (typeof val === "object") {
    if (val.text) return String(val.text).trim();
    if (val.result !== undefined) return formatDateCell(val.result);
  }
  return String(val).trim();
}

function cellToString(val) {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return formatDateCell(val);
  if (typeof val === "object") {
    if (val.text) return String(val.text).trim();
    if (val.result !== undefined) return cellToString(val.result);
    if (Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text || "").join("").trim();
    }
  }
  return String(val).trim();
}

const STANDARD_EXCEL_COLUMNS = [
  { header: "Phone", key: "phone", width: 16 },
  { header: "Name", key: "name", width: 22 },
  { header: "Plan_Name", key: "plan_name", width: 18 },
  { header: "Amount", key: "amount", width: 12 },
  { header: "Paid_Amount", key: "paid_amount", width: 14 },
  { header: "Payment_Mode", key: "payment_mode", width: 22 },
  { header: "Payment_Status", key: "payment_status", width: 16 },
  { header: "Paid_Date", key: "paid_date", width: 14 },
  { header: "Start_Date", key: "start_date", width: 14 },
  { header: "Expiry_Date", key: "expiry_date", width: 14 },
  { header: "Due_Date", key: "due_date", width: 14 },
  { header: "Cash_Amount", key: "cash_amount", width: 14 },
  { header: "Online_Amount", key: "online_amount", width: 14 },
  { header: "Online_Mode", key: "online_mode", width: 16 },
  { header: "Lead_Source", key: "lead_source", width: 15 },
  { header: "Email", key: "email", width: 24 },
  { header: "Notes", key: "notes", width: 44 },
  { header: "Referred_By_Phone", key: "referred_by_phone", width: 18 },
  { header: "Referred_By_Name", key: "referred_by_name", width: 22 },
];

function colIndexToLetter(index1Based) {
  let num = index1Based;
  let letter = "";
  while (num > 0) {
    const rem = (num - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

function resolveDropdownColumns(columns = []) {
  const map = {};
  (columns || []).forEach((col, idx) => {
    if (col?.key) {
      map[col.key] = colIndexToLetter(idx + 1);
    }
  });
  return {
    plan_name: map.plan_name,
    payment_mode: map.payment_mode,
    payment_status: map.payment_status,
    online_mode: map.online_mode,
    lead_source: map.lead_source,
  };
}

function resolvePlanNames(plans = []) {
  return Array.from(
    new Set([
      ...(plans || []).map((p) => p?.name).filter(Boolean),
      ...(plans?.length ? [] : DEFAULT_PLAN_OPTIONS),
    ])
  );
}

function addOptionsSheetAndDropdowns(workbook, sheet, planNames, colLetters, maxValidationRow = 500) {
  const guideSheet = workbook.addWorksheet("Options");
  guideSheet.columns = [
    { header: "Plan_Name", width: 22 },
    { header: "Payment_Mode", width: 24 },
    { header: "Payment_Status", width: 18 },
    { header: "Online_Mode", width: 20 },
    { header: "Lead_Source", width: 18 },
    { header: "Quick Guide", width: 65 },
  ];
  guideSheet.getRow(1).font = { bold: true };

  const guideLines = [
    "IMPORTANT: Yellow rows 2-4 are SAMPLE examples — delete them before uploading your data.",
    "1. Phone is the unique client ID. For existing members, Name can be left blank.",
    "2. Use the dropdown arrows on Plan_Name, Payment_Mode, Payment_Status, Online_Mode, and Lead_Source.",
    "3. Format all dates as YYYY-MM-DD (e.g. 2026-07-01).",
    "4. For Split payments, fill both Cash_Amount and Online_Amount.",
    "5. Save and upload this .xlsx file in PR Fitness Gym Bulk Upload.",
  ];

  const maxRows = Math.max(
    planNames.length,
    PAYMENT_MODE_OPTIONS.length,
    PAYMENT_STATUS_OPTIONS.length,
    ONLINE_MODE_OPTIONS.length,
    LEAD_SOURCE_OPTIONS.length,
    guideLines.length
  );

  for (let i = 0; i < maxRows; i += 1) {
    guideSheet.addRow([
      planNames[i] || "",
      PAYMENT_MODE_OPTIONS[i] || "",
      PAYMENT_STATUS_OPTIONS[i] || "",
      ONLINE_MODE_OPTIONS[i] || "",
      LEAD_SOURCE_OPTIONS[i] || "",
      guideLines[i] || "",
    ]);
  }

  const applyDropdown = (colLetter, optionColLetter, optionCount, promptTitle) => {
    if (!colLetter || optionCount <= 0) return;
    const formula = `Options!$${optionColLetter}$2:$${optionColLetter}$${optionCount + 1}`;
    for (let r = 2; r <= maxValidationRow; r += 1) {
      sheet.getCell(`${colLetter}${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [formula],
        showErrorMessage: true,
        errorStyle: "stop",
        errorTitle: `Invalid ${promptTitle}`,
        error: `Please select a valid ${promptTitle} from the dropdown list.`,
      };
    }
  };

  applyDropdown(colLetters.plan_name, "A", planNames.length, "Plan Name");
  applyDropdown(colLetters.payment_mode, "B", PAYMENT_MODE_OPTIONS.length, "Payment Mode");
  applyDropdown(colLetters.payment_status, "C", PAYMENT_STATUS_OPTIONS.length, "Payment Status");
  applyDropdown(colLetters.online_mode, "D", ONLINE_MODE_OPTIONS.length, "Online Mode");
  applyDropdown(colLetters.lead_source, "E", LEAD_SOURCE_OPTIONS.length, "Lead Source");
}

function triggerFileDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function buildOnboardingExcelBuffer(plans = []) {
  const ExcelJSModule = await import("exceljs");
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PR Fitness Gym";
  workbook.created = new Date();

  const planNames = resolvePlanNames(plans);

  // Sheet 1: Main Onboarding & Payments sheet
  const sheet = workbook.addWorksheet("Onboarding & Payments", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = STANDARD_EXCEL_COLUMNS.map((c) => ({ ...c }));

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4F46E5" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  const samplePlan1 = planNames[2] || planNames[0] || "Monthly";
  const samplePlan2 = planNames[3] || planNames[0] || "Quarterly";

  const sampleRows = [
    {
      phone: "9876543210",
      name: "Rahul Sharma",
      plan_name: samplePlan1,
      amount: 2000,
      paid_amount: 2000,
      payment_mode: "UPI",
      payment_status: "paid",
      paid_date: "2026-07-01",
      start_date: "2026-07-01",
      expiry_date: "2026-07-31",
      due_date: "",
      cash_amount: 0,
      online_amount: 2000,
      online_mode: "UPI",
      lead_source: "Instagram",
      email: "rahul@example.com",
      notes: "[SAMPLE - DELETE BEFORE UPLOAD] Full UPI payment",
    },
    {
      phone: "9123456780",
      name: "Priya Patel",
      plan_name: samplePlan2,
      amount: 5000,
      paid_amount: 3000,
      payment_mode: "Split (Cash + Online)",
      payment_status: "partial",
      paid_date: "2026-07-05",
      start_date: "2026-07-05",
      expiry_date: "2026-10-03",
      due_date: "2026-07-20",
      cash_amount: 1500,
      online_amount: 1500,
      online_mode: "UPI",
      lead_source: "Friends",
      email: "priya@example.com",
      notes: "[SAMPLE - DELETE BEFORE UPLOAD] Split partial payment",
    },
    {
      phone: "9988776655",
      name: "Amit Verma",
      plan_name: samplePlan1,
      amount: 2000,
      paid_amount: 2000,
      payment_mode: "Cash",
      payment_status: "paid",
      paid_date: "2026-07-10",
      start_date: "2026-07-10",
      expiry_date: "2026-08-09",
      due_date: "",
      cash_amount: 2000,
      online_amount: 0,
      online_mode: "",
      lead_source: "Walk-in",
      email: "amit@example.com",
      notes: "[SAMPLE - DELETE BEFORE UPLOAD] Full cash payment",
      referred_by_phone: "",
      referred_by_name: "",
    },
  ];

  sampleRows[1].referred_by_phone = "9876543210";
  sampleRows[1].referred_by_name = "Rahul Sharma";

  sampleRows.forEach((sampleData) => {
    const sampleRow = sheet.addRow(sampleData);
    sampleRow.eachCell((cell) => {
      cell.font = { italic: true, color: { argb: "FF92400E" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFFEF3C7" },
      };
    });
  });

  addOptionsSheetAndDropdowns(workbook, sheet, planNames, resolveDropdownColumns(sheet.columns));

  return workbook.xlsx.writeBuffer();
}

export async function triggerExcelTemplateDownload(plans = [], customName = "") {
  const buffer = await buildOnboardingExcelBuffer(plans);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerFileDownload(blob, buildDownloadFilename("onboarding_payments_template", "xlsx", customName));
}

export async function buildFaultyRowsExcelBuffer(faultyEntries = [], plans = []) {
  const ExcelJSModule = await import("exceljs");
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PR Fitness Gym";
  workbook.created = new Date();

  const planNames = resolvePlanNames(plans);
  const sheet = workbook.addWorksheet("Faulty Rows (Fix & Re-upload)", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Error_Reason", key: "error_reason", width: 42 },
    ...STANDARD_EXCEL_COLUMNS.map((c) => ({ ...c })),
  ];

  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: colNumber === 1 ? "FFB91C1C" : "FF4F46E5" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });

  (faultyEntries || []).forEach((entry) => {
    const src = entry?.item && typeof entry.item === "object" ? entry.item : entry || {};
    const row = sheet.addRow({
      error_reason: entry?.error || "Validation error",
      phone: src.phone ?? entry?.phone ?? "",
      name: src.name ?? entry?.name ?? "",
      plan_name: src.plan_name ?? entry?.plan_name ?? "",
      amount: src.amount ?? "",
      paid_amount: src.paid_amount ?? "",
      payment_mode: src.payment_mode ?? "",
      payment_status: src.payment_status ?? "",
      paid_date: src.paid_date ?? "",
      start_date: src.start_date ?? "",
      expiry_date: src.expiry_date ?? "",
      due_date: src.due_date ?? "",
      cash_amount: src.cash_amount ?? "",
      online_amount: src.online_amount ?? "",
      online_mode: src.online_mode ?? "",
      lead_source: src.lead_source ?? "",
      email: src.email ?? "",
      notes: src.notes ?? "",
      referred_by_phone: src.referred_by_phone ?? "",
      referred_by_name: src.referred_by_name ?? "",
    });
    const errCell = row.getCell(1);
    errCell.font = { bold: true, color: { argb: "FF991B1B" } };
    errCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFFEE2E2" },
    };
  });

  addOptionsSheetAndDropdowns(
    workbook,
    sheet,
    planNames,
    resolveDropdownColumns(sheet.columns),
    Math.max(100, (faultyEntries?.length || 0) + 50)
  );

  return workbook.xlsx.writeBuffer();
}

export async function triggerFaultyRowsExcelDownload(
  faultyEntries = [],
  plans = [],
  customName = ""
) {
  const buffer = await buildFaultyRowsExcelBuffer(faultyEntries, plans);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerFileDownload(blob, buildDownloadFilename("faulty_rows", "xlsx", customName));
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildFaultyRowsCsv(faultyEntries = []) {
  const headers = ["Error_Reason", ...ONBOARDING_CSV_HEADERS];
  const lines = [headers.join(",")];
  (faultyEntries || []).forEach((entry) => {
    const src = entry?.item && typeof entry.item === "object" ? entry.item : entry || {};
    const vals = [
      entry?.error || "Validation error",
      src.phone ?? entry?.phone ?? "",
      src.name ?? entry?.name ?? "",
      src.plan_name ?? entry?.plan_name ?? "",
      src.amount ?? "",
      src.paid_amount ?? "",
      src.payment_mode ?? "",
      src.payment_status ?? "",
      src.paid_date ?? "",
      src.start_date ?? "",
      src.expiry_date ?? "",
      src.due_date ?? "",
      src.cash_amount ?? "",
      src.online_amount ?? "",
      src.online_mode ?? "",
      src.lead_source ?? "",
      src.email ?? "",
      src.notes ?? "",
      src.referred_by_phone ?? "",
      src.referred_by_name ?? "",
    ];
    lines.push(vals.map(escapeCsvCell).join(","));
  });
  return `${lines.join("\n")}\n`;
}

export function triggerFaultyRowsCsvDownload(faultyEntries = [], customName = "") {
  const csv = buildFaultyRowsCsv(faultyEntries);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerFileDownload(blob, buildDownloadFilename("faulty_rows", "csv", customName));
}

export async function buildReferralsExcelBuffer(analytics = {}) {
  const ExcelJSModule = await import("exceljs");
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PR Fitness Gym";
  workbook.created = new Date();

  const lbSheet = workbook.addWorksheet("Referrer Leaderboard", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  lbSheet.columns = [
    { header: "Rank", key: "rank", width: 8 },
    { header: "Referrer_Name", key: "referrer_name", width: 24 },
    { header: "Referrer_Phone", key: "referrer_phone", width: 16 },
    { header: "Type", key: "referrer_type", width: 12 },
    { header: "Tier", key: "tier", width: 14 },
    { header: "People_Referred", key: "referral_count", width: 16 },
    { header: "Active_Referrals", key: "active_referrals", width: 16 },
    { header: "Retention_Pct", key: "retention_rate_pct", width: 14 },
    { header: "Collected_Revenue", key: "collected_revenue", width: 18 },
    { header: "Total_Business", key: "total_business", width: 16 },
    { header: "Pending_Amount", key: "pending_amount", width: 16 },
    { header: "Latest_Referral_Date", key: "latest_referral_date", width: 20 },
  ];
  lbSheet.getRow(1).font = { bold: true };
  (analytics.leaderboard || []).forEach((row, idx) => {
    lbSheet.addRow({ rank: idx + 1, ...row });
  });

  const memSheet = workbook.addWorksheet("Referred Customers", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  memSheet.columns = [
    { header: "Member_Name", key: "name", width: 22 },
    { header: "Phone", key: "phone", width: 16 },
    { header: "Status", key: "status", width: 12 },
    { header: "Join_Date", key: "join_date", width: 18 },
    { header: "Plans", key: "plans", width: 24 },
    { header: "Collected_Revenue", key: "collected_revenue", width: 18 },
    { header: "Total_Business", key: "total_business", width: 16 },
    { header: "Pending_Amount", key: "pending_amount", width: 16 },
    { header: "Referred_By_Name", key: "referred_by_name", width: 22 },
    { header: "Referred_By_Phone", key: "referred_by_phone", width: 16 },
    { header: "Referrer_Type", key: "referrer_type", width: 14 },
  ];
  memSheet.getRow(1).font = { bold: true };
  (analytics.referred_members || []).forEach((row) => {
    memSheet.addRow({
      ...row,
      plans: Array.isArray(row.plans) ? row.plans.join(", ") : "",
    });
  });

  return workbook.xlsx.writeBuffer();
}

export async function triggerReferralsExcelDownload(analytics = {}, customName = "") {
  const buffer = await buildReferralsExcelBuffer(analytics);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerFileDownload(blob, buildDownloadFilename("referrals_report", "xlsx", customName));
}

export function buildOnboardingCsvTemplate() {
  const header = ONBOARDING_CSV_HEADERS.join(",");
  const row1 =
    "9876543210,Rahul Sharma,Monthly,2000,2000,UPI,paid,2026-07-01,2026-07-01,2026-07-31,,0,2000,UPI,Instagram,rahul@example.com,[SAMPLE - DELETE BEFORE UPLOAD] Full UPI payment,,";
  const row2 =
    "9123456780,Priya Patel,Quarterly,5000,3000,Split (Cash + Online),partial,2026-07-05,2026-07-05,2026-10-03,2026-07-20,1500,1500,UPI,Friends,priya@example.com,[SAMPLE - DELETE BEFORE UPLOAD] Split partial payment,9876543210,Rahul Sharma";
  const row3 =
    "9988776655,Amit Verma,Monthly,2000,2000,Cash,paid,2026-07-10,2026-07-10,2026-08-09,,2000,0,,Walk-in,amit@example.com,[SAMPLE - DELETE BEFORE UPLOAD] Full cash payment,,";
  return `${header}\n${row1}\n${row2}\n${row3}\n`;
}

export function triggerCsvTemplateDownload(customName = "") {
  const csv = buildOnboardingCsvTemplate();
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerFileDownload(blob, buildDownloadFilename("onboarding_payments_template", "csv", customName));
}

const HEADER_ALIASES = {
  phone: "phone",
  mobile: "phone",
  phone_number: "phone",
  contact: "phone",
  name: "name",
  member_name: "name",
  full_name: "name",
  email: "email",
  gender: "gender",
  age: "age",
  address: "address",
  emergency_contact: "emergency_contact",
  emergency: "emergency_contact",
  lead_source: "lead_source",
  source: "lead_source",
  plan_name: "plan_name",
  plan: "plan_name",
  amount: "amount",
  total_amount: "amount",
  fee: "amount",
  paid_amount: "paid_amount",
  paid: "paid_amount",
  cash_amount: "cash_amount",
  cash: "cash_amount",
  online_amount: "online_amount",
  online: "online_amount",
  online_mode: "online_mode",
  payment_mode: "payment_mode",
  mode: "payment_mode",
  payment_status: "payment_status",
  status: "payment_status",
  paid_date: "paid_date",
  payment_date: "paid_date",
  start_date: "start_date",
  expiry_date: "expiry_date",
  end_date: "expiry_date",
  due_date: "due_date",
  notes: "notes",
  note: "notes",
  is_referred: "is_referred",
  referred: "is_referred",
  referred_by_phone: "referred_by_phone",
  referrer_phone: "referred_by_phone",
  referred_phone: "referred_by_phone",
  referred_by_name: "referred_by_name",
  referrer_name: "referred_by_name",
  referred_by: "referred_by_name",
};

function parseNumberOrPreserveRaw(rawVal) {
  if (rawVal === null || rawVal === undefined || rawVal === "") return 0;
  if (typeof rawVal === "number") return Number.isFinite(rawVal) ? rawVal : String(rawVal);
  const trimmed = String(rawVal).trim();
  if (!trimmed) return 0;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : trimmed;
}

function mapRawRowToItem(row) {
  const phone = String(row.phone || "").trim();
  const name = String(row.name || "").trim();
  const planName = String(row.plan_name || "").trim();
  const rawAmt = String(row.amount ?? "").trim();
  const rawPaidAmt = String(row.paid_amount ?? "").trim();
  if (!phone && !name && !planName && !rawAmt && !rawPaidAmt) return null;

  const refPhone = String(row.referred_by_phone || "").trim();
  const refName = String(row.referred_by_name || "").trim();
  const explicitRef = String(row.is_referred || "").trim().toLowerCase();
  const isReferred =
    Boolean(refPhone || refName) || explicitRef === "true" || explicitRef === "yes" || explicitRef === "1";

  return {
    name,
    phone,
    email: String(row.email || "").trim(),
    gender: String(row.gender || "").trim(),
    age: parseNumberOrPreserveRaw(row.age),
    address: String(row.address || "").trim(),
    emergency_contact: String(row.emergency_contact || "").trim(),
    lead_source: String(row.lead_source || "").trim(),
    is_referred: isReferred,
    referred_by_phone: refPhone,
    referred_by_name: refName,
    plan_name: planName,
    amount: parseNumberOrPreserveRaw(row.amount),
    paid_amount: parseNumberOrPreserveRaw(row.paid_amount),
    cash_amount: parseNumberOrPreserveRaw(row.cash_amount),
    online_amount: parseNumberOrPreserveRaw(row.online_amount),
    online_mode: String(row.online_mode || "").trim(),
    payment_mode: String(row.payment_mode || "Cash").trim() || "Cash",
    payment_status: String(row.payment_status || "paid").trim() || "paid",
    paid_date: formatDateCell(row.paid_date),
    start_date: formatDateCell(row.start_date),
    expiry_date: formatDateCell(row.expiry_date),
    due_date: formatDateCell(row.due_date),
    notes: String(row.notes || "").trim(),
  };
}

function normalizeHeaderKey(raw) {
  const clean = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return HEADER_ALIASES[clean] || clean;
}

export function parseOnboardingCsv(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return [];

  const fieldKeys = parseCsvLine(lines[0]).map(normalizeHeaderKey);
  const items = [];
  for (let i = 1; i < lines.length; i += 1) {
    const vals = parseCsvLine(lines[i]);
    if (vals.every((v) => !v)) continue;
    const row = {};
    fieldKeys.forEach((key, idx) => {
      if (key) row[key] = vals[idx] || "";
    });
    const mapped = mapRawRowToItem(row);
    if (mapped) items.push(mapped);
  }
  return items;
}

export async function parseOnboardingFile(file) {
  const fileName = (file?.name || "").toLowerCase();
  if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
    const ExcelJSModule = await import("exceljs");
    const ExcelJS = ExcelJSModule.default || ExcelJSModule;
    const workbook = new ExcelJS.Workbook();
    const buffer =
      typeof file.arrayBuffer === "function"
        ? await file.arrayBuffer()
        : await new Response(file).arrayBuffer();
    await workbook.xlsx.load(buffer);
    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount <= 1) return [];

    const headerRow = sheet.getRow(1);
    const fieldKeys = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      fieldKeys[colNumber] = normalizeHeaderKey(cellToString(cell.value));
    });

    const items = [];
    for (let r = 2; r <= sheet.rowCount; r += 1) {
      const sheetRow = sheet.getRow(r);
      const raw = {};
      let hasAny = false;
      sheetRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        const key = fieldKeys[colNumber];
        if (!key) return;
        const val = cell.value;
        if (val !== null && val !== undefined && String(val).trim() !== "") {
          hasAny = true;
          raw[key] = val instanceof Date ? formatDateCell(val) : cellToString(val);
        }
      });
      if (!hasAny) continue;
      const mapped = mapRawRowToItem(raw);
      if (mapped) items.push(mapped);
    }
    return items;
  }

  const text =
    typeof file.text === "function"
      ? await file.text()
      : await new Response(file).text();
  return parseOnboardingCsv(text);
}
