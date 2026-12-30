"use client";

import { useEffect, useState } from "react";
import { desktopApi } from "@/lib/api";

export default function UpdateBanner() {
  const [status, setStatus] = useState(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.prFitness?.updater?.onStatus) {
      return undefined;
    }
    const unsubscribe = window.prFitness.updater.onStatus((payload) => {
      setStatus(payload);
      if (payload?.state === "available" || payload?.state === "downloading" || payload?.state === "downloaded") {
        setDismissed(false);
      }
    });
    return unsubscribe;
  }, []);

  if (!status || dismissed) return null;
  if (status.state === "checking" || status.state === "up-to-date") return null;

  const formatSpeed = (bps) => {
    if (!bps) return "";
    if (bps >= 1024 * 1024) return `${(bps / (1024 * 1024)).toFixed(1)} MB/s`;
    return `${Math.round(bps / 1024)} KB/s`;
  };

  if (status.state === "available") {
    return (
      <div className="mx-8 mt-4 p-4 rounded-2xl border border-primary/40 bg-primary/15 glass flex items-center justify-between gap-4 animate-fade-in-up">
        <div>
          <p className="text-sm font-semibold text-primary-light">
            🚀 Update available: v{status.version}
          </p>
          <p className="text-xs text-muted mt-0.5 line-clamp-2">
            {status.releaseNotes || "Downloading the latest update in the background..."}
          </p>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="px-3 py-1 rounded-lg text-xs text-muted hover:text-foreground border border-white/10"
        >
          Dismiss
        </button>
      </div>
    );
  }

  if (status.state === "downloading") {
    const pct = Math.max(0, Math.min(100, status.percent || 0));
    return (
      <div className="mx-8 mt-4 p-4 rounded-2xl border border-primary/30 bg-surface-light/90 glass animate-fade-in-up">
        <div className="flex items-center justify-between text-xs mb-2">
          <span className="font-semibold text-primary-light">
            Downloading update... {pct}%
          </span>
          <span className="text-muted font-mono">{formatSpeed(status.bytesPerSecond)}</span>
        </div>
        <div className="h-2 w-full rounded-full bg-surface-lighter overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-primary to-accent transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    );
  }

  if (status.state === "downloaded") {
    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-6">
        <div className="max-w-md w-full glass rounded-3xl p-6 border border-success/40 shadow-2xl animate-fade-in-up">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-11 h-11 rounded-2xl bg-success/20 text-success flex items-center justify-center text-xl">
              ✨
            </div>
            <div>
              <h3 className="text-lg font-bold">Update Ready to Install</h3>
              <p className="text-xs text-muted">PR Fitness Gym v{status.version} has finished downloading</p>
            </div>
          </div>
          {status.releaseNotes && (
            <div className="mb-4 p-3 rounded-xl bg-surface/70 border border-white/10 text-xs text-muted max-h-36 overflow-y-auto whitespace-pre-wrap">
              {status.releaseNotes}
            </div>
          )}
          <p className="text-xs text-muted mb-5">
            Your database will be backed up automatically before restarting.
          </p>
          <div className="flex items-center justify-end gap-3">
            <button
              onClick={async () => {
                await desktopApi.installOnNextQuit();
                setDismissed(true);
              }}
              className="px-4 py-2 rounded-xl border border-white/15 hover:bg-white/10 text-xs font-semibold text-foreground transition-colors"
            >
              Install on Next Quit
            </button>
            <button
              onClick={() => desktopApi.quitAndInstall()}
              className="px-5 py-2 rounded-xl bg-success hover:bg-emerald-600 text-white text-xs font-bold transition-all shadow-lg"
            >
              Restart &amp; Install Now
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status.state === "error") {
    return (
      <div className="mx-8 mt-4 p-3 rounded-xl border border-warning/30 bg-warning/10 flex items-center justify-between gap-4 text-xs">
        <span className="text-warning">
          ⚠️ Update notice: {status.message || "Unable to reach update server."}
        </span>
        <button
          onClick={() => setDismissed(true)}
          className="px-2 py-0.5 rounded border border-white/10 text-muted hover:text-foreground"
        >
          Close
        </button>
      </div>
    );
  }

  return null;
}
