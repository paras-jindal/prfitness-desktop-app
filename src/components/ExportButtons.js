"use client";

import { useState } from "react";

export default function ExportButtons({
  onExportCsv,
  onExportExcel,
  disabled = false,
  className = "",
  label = "Export",
}) {
  const [busy, setBusy] = useState("");

  const run = async (type, fn) => {
    if (!fn || busy) return;
    setBusy(type);
    try {
      await fn();
    } catch (err) {
      alert(`Export failed: ${err?.message || err}`);
    } finally {
      setBusy("");
    }
  };

  return (
    <div className={`inline-flex items-center gap-1.5 print:hidden ${className}`}>
      {onExportCsv && (
        <button
          type="button"
          disabled={disabled || Boolean(busy)}
          onClick={() => run("csv", onExportCsv)}
          className="px-3 py-2 rounded-xl glass hover:bg-white/10 text-foreground border border-white/10 text-xs font-semibold transition-all disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
          title={`${label} as CSV`}
        >
          <span>📄</span>
          <span>{busy === "csv" ? "..." : "CSV"}</span>
        </button>
      )}
      {onExportExcel && (
        <button
          type="button"
          disabled={disabled || Boolean(busy)}
          onClick={() => run("excel", onExportExcel)}
          className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-all disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
          title={`${label} as Excel (.xlsx)`}
        >
          <span>📊</span>
          <span>{busy === "excel" ? "..." : "Excel"}</span>
        </button>
      )}
    </div>
  );
}
