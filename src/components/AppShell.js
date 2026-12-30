"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { desktopApi, gymApi } from "@/lib/api";
import { DEFAULT_GYM_NAME } from "@/lib/gym";
import UpdateBanner from "@/components/UpdateBanner";

const navItems = [
  { href: "/", label: "Dashboard", icon: "📊" },
  { href: "/insights/", label: "Insights", icon: "📈" },
  { href: "/members/", label: "Members", icon: "👥" },
  { href: "/referrals/", label: "Referrals", icon: "🎁" },
  { href: "/subscriptions/", label: "Subscriptions", icon: "💳" },
  { href: "/expenses/", label: "Expenses", icon: "💸" },
  { href: "/attendance/", label: "Attendance", icon: "✅" },
  { href: "/trainers/", label: "Trainers", icon: "🏆" },
  { href: "/classes/", label: "Classes", icon: "📅" },
  { href: "/settings/", label: "Settings", icon: "⚙️" },
];

export default function AppShell({ children }) {
  const pathname = usePathname() || "/";
  const [collapsed, setCollapsed] = useState(false);
  const [gymName, setGymName] = useState(DEFAULT_GYM_NAME);
  const [appVersion, setAppVersion] = useState("");
  const [isDevDb, setIsDevDb] = useState(false);

  useEffect(() => {
    if (!desktopApi.isAvailable()) return;
    gymApi
      .getGym()
      .then((gym) => {
        if (gym?.name) setGymName(gym.name);
      })
      .catch(() => {});
    desktopApi
      .getAppInfo()
      .then((info) => {
        if (info?.version) setAppVersion(info.version);
      })
      .catch(() => {});
    desktopApi
      .getDbInfo()
      .then((info) => {
        if (info) setIsDevDb(Boolean(info.isDevelopment));
      })
      .catch(() => {});
  }, []);

  const isActiveHref = (href) => {
    if (href === "/") return pathname === "/" || pathname === "";
    const cleanTarget = href.replace(/\/$/, "");
    const cleanPath = pathname.replace(/\/$/, "");
    return cleanPath === cleanTarget || cleanPath.startsWith(`${cleanTarget}/`);
  };

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Sidebar */}
      <aside
        className={`${collapsed ? "w-20" : "w-64"} flex-shrink-0 glass border-r border-white/5 flex flex-col transition-all duration-300 sticky top-0 h-screen`}
      >
        {/* Brand */}
        <div className="px-4 py-4 border-b border-white/5 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="PR Fitness Club"
              className={`${collapsed ? "w-10 h-10 mx-auto" : "w-11 h-11"} object-contain flex-shrink-0 drop-shadow-md`}
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-bold gradient-text truncate">{gymName}</p>
                <p className="text-[10px] text-muted uppercase tracking-wider">One More Rep</p>
              </div>
            )}
          </Link>
          {!collapsed && (
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="p-1.5 rounded-lg hover:bg-surface-light transition-colors text-muted hover:text-foreground flex-shrink-0"
              id="sidebar-toggle"
              title="Collapse sidebar"
            >
              ←
            </button>
          )}
        </div>
        {collapsed && (
          <div className="flex justify-center pt-2">
            <button
              onClick={() => setCollapsed(false)}
              className="p-1.5 rounded-lg hover:bg-surface-light transition-colors text-muted hover:text-foreground"
              id="sidebar-toggle"
              title="Expand sidebar"
            >
              →
            </button>
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = isActiveHref(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                id={`nav-${item.label.toLowerCase()}`}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                  active
                    ? "bg-primary/20 text-primary-light border border-primary/30"
                    : "text-muted hover:text-foreground hover:bg-surface-light"
                }`}
              >
                <span className="text-base flex-shrink-0">{item.icon}</span>
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Footer info */}
        <div className="px-4 py-3 border-t border-white/5 text-[11px] text-muted flex items-center justify-between">
          {!collapsed ? (
            <>
              <span className="truncate">Saved on This PC</span>
              {appVersion && <span className="font-mono text-[10px] opacity-75">v{appVersion}</span>}
            </>
          ) : (
            <span className="mx-auto" title="All data saved safely on this PC">💾</span>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-10 glass border-b border-white/5 px-8 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-foreground">{gymName}</span>
            {isDevDb && (
              <span className="px-2 py-0.5 rounded-full bg-warning/20 text-warning text-[10px] font-bold uppercase tracking-wider border border-warning/30">
                Practice Mode
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-success bg-success/10 px-3 py-1 rounded-full border border-success/20">
              <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
              <span>All Data Saved Safely</span>
            </div>
          </div>
        </header>

        {/* Non-blocking Auto-Update Banner / Restart Modal */}
        <UpdateBanner />

        {/* Page Content */}
        <div className="p-8 flex-1">{children}</div>
      </main>
    </div>
  );
}
