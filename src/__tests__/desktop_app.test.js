import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { gymApi, desktopApi } from "@/lib/api";
import UpdateBanner from "@/components/UpdateBanner";
import DashboardPage from "@/app/page";
import SettingsPage from "@/app/settings/page";

function installMockPrFitness() {
  let updaterListener = null;
  const mock = {
    isDesktop: true,
    api: {
      invoke: vi.fn(async (channel) => {
        if (channel === "gym:get") {
          return {
            ok: true,
            data: {
              gym_id: "pr-fitness",
              name: "PR Fitness Gym",
              owner_name: "PR Fitness Management",
              owner_email: "",
              phone: "",
              address: "",
            },
          };
        }
        if (channel === "settings:get") {
          return {
            ok: true,
            data: {
              id: "s1",
              gym_id: "pr-fitness",
              currency: "₹",
              timezone: "Asia/Kolkata",
              receipt_prefix: "PRF-",
              default_freeze_days: 14,
              subscription_plans: [{ name: "Monthly", amount: 2000, days: 30, icon: "📅" }],
            },
          };
        }
        if (channel === "dashboard:get") {
          return {
            ok: true,
            data: {
              total_members: 12,
              active_members: 10,
              total_revenue: 25000,
              pending_dues: 3000,
              today_attendance: 6,
              subscription_breakdown: { paid: 8, partial: 1, pending: 2, overdue: 1 },
              attendance_trend: [{ date: "2026-12-30", count: 6 }],
            },
          };
        }
        if (channel === "expenses:list") {
          return { ok: true, data: [{ expense_id: "e1", category: "Electricity Bill", title: "EB", amount: 2000, date: "2026-12-30" }] };
        }
        if (channel === "members:list") {
          return { ok: true, data: [{ member_id: "m1", name: "Aman" }] };
        }
        return { ok: true, data: {} };
      }),
    },
    db: {
      getInfo: vi.fn(async () => ({
        ok: true,
        data: {
          dbPath: "C:\\Users\\Test\\AppData\\Roaming\\PR Fitness Gym\\data\\gym.db",
          backupDir: "C:\\Users\\Test\\AppData\\Roaming\\PR Fitness Gym\\backups",
          sizeBytes: 24576,
          schemaVersion: 3,
          backups: [],
          isDevelopment: false,
        },
      })),
      createAutoBackup: vi.fn(async () => ({ ok: true, data: { path: "C:\\backups\\snap.db", info: { dbPath: "", backupDir: "", sizeBytes: 24576, schemaVersion: 3, backups: [] } } })),
      exportBackup: vi.fn(async () => ({ ok: true, data: { path: "C:\\docs\\backup.db" } })),
      restoreBackup: vi.fn(async () => ({ ok: true, canceled: true })),
      openBackupsFolder: vi.fn(),
      openDataFolder: vi.fn(),
    },
    app: {
      getInfo: vi.fn(async () => ({ version: "1.0.0", isPackaged: true })),
      openLogsFolder: vi.fn(),
    },
    updater: {
      check: vi.fn(),
      quitAndInstall: vi.fn(),
      installOnNextQuit: vi.fn(),
      onStatus: vi.fn((cb) => {
        updaterListener = cb;
        return () => {
          updaterListener = null;
        };
      }),
    },
  };
  window.prFitness = mock;
  return { mock, emitUpdate: (payload) => updaterListener?.(payload) };
}

describe("PR Fitness Desktop App", () => {
  beforeEach(() => {
    delete window.prFitness;
  });

  it("routes gymApi calls through Electron IPC bridge", async () => {
    const { mock } = installMockPrFitness();
    const members = await gymApi.listMembers("pr-fitness", "active");
    expect(members).toEqual([{ member_id: "m1", name: "Aman" }]);
    expect(mock.api.invoke).toHaveBeenCalledWith("members:list", { status: "active" });
    expect(desktopApi.isAvailable()).toBe(true);
  });

  it("renders PR Fitness Gym dashboard directly without login", async () => {
    installMockPrFitness();
    render(<DashboardPage />);
    await waitFor(() => expect(screen.getByText(/Dashboard & Financial Overview/i)).toBeInTheDocument());
    expect(screen.getByText("₹25,000")).toBeInTheDocument();
    expect(screen.getByText("₹23,000")).toBeInTheDocument(); // net profit
  });

  it("renders update progress bar and Restart & Install modal", async () => {
    const { mock, emitUpdate } = installMockPrFitness();
    render(<UpdateBanner />);

    emitUpdate({ state: "downloading", percent: 64, bytesPerSecond: 1024 * 1024 });
    await waitFor(() => expect(screen.getByText(/Downloading update\.\.\. 64%/i)).toBeInTheDocument());

    emitUpdate({ state: "downloaded", version: "1.0.1", releaseNotes: "Bug fixes" });
    await waitFor(() => expect(screen.getByText(/Update Ready to Install/i)).toBeInTheDocument());
    expect(screen.getByText(/Bug fixes/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Restart & Install Now/i }));
    expect(mock.updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });

  it("renders Settings Backup & Safety tab and exports full backup", async () => {
    const { mock } = installMockPrFitness();
    render(<SettingsPage />);
    await waitFor(() => expect(screen.getByText(/PR Fitness Gym Details/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Backup & Safety/i }));
    await waitFor(() => expect(screen.getByText(/Your Data Is Safe on This Computer/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /Export Full Backup/i }));
    await waitFor(() => expect(mock.db.exportBackup).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Full backup \(data \+ member photos\) saved safely to/i)).toBeInTheDocument();
  });
});
