/**
 * Reusable CSV (Excel-friendly UTF-8 BOM) and Excel (.xlsx) export utilities
 * for PR Fitness Gym reports, directories, and financial ledgers.
 */
import { buildDownloadFilename } from "@/lib/phone";

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Export tabular rows to a UTF-8 CSV file (with BOM so Excel renders ₹ properly).
 * @param {Object} opts
 * @param {string} opts.label Base filename label (e.g., "members")
 * @param {Array<{ key: string, header: string, format?: (row: any) => any }>} opts.columns
 * @param {Array<Object>} opts.rows
 */
export function exportToCsv({ label, columns, rows }) {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(",");
  const dataLines = (rows || []).map((row) =>
    columns
      .map((c) => {
        const val = typeof c.format === "function" ? c.format(row) : row?.[c.key];
        return escapeCsvCell(val);
      })
      .join(",")
  );
  // Prepend UTF-8 BOM (\uFEFF) so Excel detects UTF-8 and displays ₹ symbol properly
  const csvContent = "\uFEFF" + [headerLine, ...dataLines].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const filename = buildDownloadFilename(label, "csv");
  triggerBlobDownload(blob, filename);
  return filename;
}

/**
 * Export one or more sheets to a styled Excel (.xlsx) workbook.
 * @param {Object} opts
 * @param {string} opts.label Base filename label (e.g., "executive_report")
 * @param {Array<{ name: string, columns: Array<{ key: string, header: string, width?: number, format?: (row: any) => any }>, rows: Array<Object> }>} opts.sheets
 */
export async function exportToExcel({ label, sheets }) {
  const ExcelJS = (await import("exceljs")).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "PR Fitness Gym";
  workbook.created = new Date();

  for (const sheetDef of sheets || []) {
    const safeName = String(sheetDef.name || "Sheet1").slice(0, 31).replace(/[\\/?*[\]:]/g, " ");
    const ws = workbook.addWorksheet(safeName, {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    ws.columns = (sheetDef.columns || []).map((col) => ({
      header: col.header,
      key: col.key,
      width: col.width || Math.max(14, Math.min(40, col.header.length + 6)),
    }));

    // Styled header row
    const headerRow = ws.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4F46E5" },
    };
    headerRow.alignment = { vertical: "middle", horizontal: "left" };
    headerRow.height = 24;

    for (const row of sheetDef.rows || []) {
      const mapped = {};
      for (const col of sheetDef.columns || []) {
        mapped[col.key] = typeof col.format === "function" ? col.format(row) : row?.[col.key] ?? "";
      }
      ws.addRow(mapped);
    }

    // Subtle zebra striping + auto-fit widths slightly based on data
    ws.eachRow((row, rowNumber) => {
      if (rowNumber > 1 && rowNumber % 2 === 0) {
        row.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF5F5FF" },
        };
      }
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const filename = buildDownloadFilename(label, "xlsx");
  triggerBlobDownload(blob, filename);
  return filename;
}
