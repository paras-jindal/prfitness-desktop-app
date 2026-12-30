# PR Fitness Gym — Desktop App Guide

This project is a production-ready **Electron + Next.js (Static Export) + Local SQLite (`better-sqlite3`)** desktop application built exclusively for **PR Fitness Gym**.

- **100% offline-first & single-laptop:** No Python server, no cloud database, no multi-tenant admin panel, and no login portal required.
- **Data safety:** The live database is isolated inside `%APPDATA%\PR Fitness Gym\data\gym.db`, while development runs use `%APPDATA%\PR Fitness Gym\data\gym-dev.db`.
- **Automatic updates:** Powered by `electron-updater` and GitHub Releases (`paras-jindal/prfitness-desktop-app`).

---

## 1. Development Mode

```bash
npm install
npm run rebuild:native   # Ensures better-sqlite3 matches Electron's Node ABI
npm run dev
```

This starts:
1. Next.js dev server at `http://127.0.0.1:3000`
2. Electron shell with `NODE_ENV=development`, loading the app and opening `gym-dev.db` (never touches `gym.db`).

### Useful Paths on Windows
| Purpose | Path |
|---|---|
| Production DB | `%APPDATA%\PR Fitness Gym\data\gym.db` |
| Development DB | `%APPDATA%\PR Fitness Gym\data\gym-dev.db` |
| Automatic Backups | `%APPDATA%\PR Fitness Gym\backups\` |
| Rotating Logs (5 MB max) | `%APPDATA%\PR Fitness Gym\logs\main.log` |

> Tip: Use **Help → Open Logs Folder** or **Settings → Data & Backup** inside the app for one-click access.

---

## 2. Building the Windows Installer Locally (No Publish)

```bash
npm run build:win
```

Output installer:
`dist/PR-Fitness-Gym-Setup-<version>.exe`

The NSIS setup wizard provides:
- Custom installation directory choice
- Explicit **Desktop Shortcut** opt-in/out wizard page
- Start Menu shortcut
- Safe uninstaller that removes binaries **without deleting** `%APPDATA%` database or backups

> To use your real brand logo, replace `build/icon.ico` (multi-size 16–256px) and `build/icon.png` (256×256px).

---

## 3. Manual Release (`npm run release` with `GH_TOKEN`)

1. Create a GitHub Personal Access Token (classic `repo` scope, or fine-grained with **Contents: Read & write** on `paras-jindal/prfitness-desktop-app`).
2. Bump `"version"` in `package.json` (e.g. `1.0.0` → `1.0.1`).
3. Set `GH_TOKEN` in PowerShell and run the release command:

```powershell
$env:GH_TOKEN="ghp_your_token_here"
npm run release
```

This builds Next.js, packages the Windows NSIS installer, generates `latest.yml` + `app-update.yml`, and uploads them directly to GitHub Releases.

> **Using a separate public releases repo?** If your source repo is private, change `build.publish[0].repo` in `package.json` to your public releases repository name so clients can download updates without authentication.

---

## 4. Automated Release Pipeline (GitHub Actions on `v*.*.*` Tags)

The workflow `.github/workflows/release.yml` automatically builds and publishes Windows releases when you push a version tag:

```bash
# 1. Update version in package.json to 1.0.0
git add package.json
git commit -m "chore: release v1.0.0"

# 2. Tag and push
git tag v1.0.0
git push origin main --tags
```

GitHub Actions (`windows-latest`) runs `npm ci`, `npm run build:next`, and `npx electron-builder --win --publish always` using `GITHUB_TOKEN`.

---

## 5. Testing the `1.0.0 → 1.0.1` Auto-Update Loop

1. Confirm `package.json` has `"version": "1.0.0"`.
2. Release `v1.0.0` (via `git tag v1.0.0 && git push --tags` or manual `npm run release`).
3. Download and install `PR-Fitness-Gym-Setup-1.0.0.exe` on your Windows machine.
4. Open the app, add a test member (this verifies zero data loss across updates!), and close/keep it open.
5. Bump `"version"` in `package.json` to `"1.0.1"`, commit, and release `v1.0.1` (making sure it is **published**, not left as a draft).
6. In the installed `1.0.0` app, click **Help → Check for Updates** (or relaunch the app):
   - An update banner appears with version `1.0.1` and download progress bar.
   - Once downloaded, click **Restart & Install Now**.
   - Confirm a pre-update backup appears in `%APPDATA%\PR Fitness Gym\backups\`.
   - Confirm the app restarts on `v1.0.1` and your test member is still intact!

---

## 6. Database Migrations & Backup Safety

- Migrations live in `electron/database/migrations.js` (`MIGRATIONS` array).
- Always append new versioned migrations — **never modify** an already-shipped migration.
- Before applying any migration to an existing database, the app automatically writes a timestamped snapshot to `backups/gym-pre-migration-v<N>-<timestamp>.db`.
- An automatic silent **daily backup** runs once per day on app launch.
- Manual **Download Full Backup (.zip)** (includes both `gym.db` and all member photos!) and **Restore From Backup File** (accepts `.zip` or `.db`, with SQLite integrity check + automatic pre-restore safety backup) are available in **Settings → Backup & Safety**.

---

## 7. Handing Off to a Non-Developer Gym Owner

1. Send them just **one file**: `dist/PR-Fitness-Gym-Setup-1.0.0.exe` (or the GitHub Release download link).
2. They double-click it, click **Next → Next → Install → Finish** (the Desktop shortcut checkbox is pre-checked for them).
3. On first launch, the Dashboard shows a simple 3-step **Welcome to PR Fitness Gym!** guide.
4. For future updates, push a new `v*.*.*` git tag — they simply click **Check for Updates** in **Settings → Help & Updates** (or wait for the automatic banner) and click **Restart & Install Now**. All member records and photos remain intact.
5. Tell them once a week to open **Settings → Backup & Safety** → **Export Everything / Move to Another PC (.zip)** and save it to a USB pen drive or Google Drive.

---

## 8. Moving to Another PC & Exporting Reports

- **Move the entire app + data + photos to another PC:**
  1. On the old PC: **Settings → Backup & Safety → Export Full Backup (.zip)**.
  2. On the new PC: install `PR-Fitness-Gym-Setup-1.0.0.exe`, open **Settings → Backup & Safety → Import / Restore Backup File**, and pick the `.zip`.
- **CSV & Excel (`.xlsx`) reports:**
  Every key section includes one-click **CSV** and **Excel** export buttons: **Members**, **Subscriptions**, **Expenses**, **Attendance**, **Trainers**, **Classes**, **Referrals**, and **Insights** (multi-sheet executive workbook).

---

## 9. Developer Debugging & Support Diagnostics

When the gym owner reports an issue:
1. Ask them to open **Settings → Help & Updates → Export Diagnostics (.zip)** (or **Help → Export Support Diagnostics (.zip)** in the top menu).
   - Contains `system-info.json`, `db-health.json` (`integrity_check`, schema version, table row counts, photo count), `recent-errors.txt`, and rotating `logs/` files.
   - Contains **no personal member records**.
2. On the gym laptop itself, open **Settings → Help & Updates → Developer Debug Panel** to run live DB health checks, inspect row counts, and view `main.log`.
3. Press **`Ctrl+Shift+I`** (or **Help → Developer Tools (Debug)**) anytime to open Chromium DevTools even in packaged production builds.


