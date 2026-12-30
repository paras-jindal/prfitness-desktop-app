# PR Fitness Gym — Desktop App

Offline-first **Windows desktop gym management application** built with **Electron**, **Next.js (Static Export)**, and local **SQLite (`better-sqlite3`)** exclusively for **PR Fitness Gym** (Gandhi Nagar, Bengaluru).

## Key Features
- **100% Offline & Local:** All member records, billing, attendance, trainers, classes, expenses, referrals, and customer photos are stored safely inside `%APPDATA%\PR Fitness Gym\`.
- **Member Photos:** Upload from computer or capture with webcam, click to enlarge, auto-compressed local storage.
- **Exports & Portability:** One-click **CSV** & **Excel (`.xlsx`)** exports on every table/report, plus **Full Backup & Restore (`.zip`)** containing both the database and all photos.
- **Safe Updates & Zero Data Loss:** Automatic daily backups, pre-migration backups, pre-update backups, safe uninstall (preserves `%APPDATA%`), and GitHub Releases auto-updates via `electron-updater`.
- **Built-in Diagnostics:** One-click **Export Support Diagnostics (`.zip`)** (no member PII), live DB health check & log viewer, and `Ctrl+Shift+I` DevTools access.

## Quick Commands

```bash
npm install
npm run dev        # Run desktop app in development mode (uses isolated gym-dev.db)
npm test           # Run Vitest unit tests
npm run lint       # Run ESLint
npm run build:win  # Build Windows NSIS installer -> dist/PR-Fitness-Gym-Setup-<version>.exe
npm run release    # Build & publish Windows release to GitHub Releases (requires GH_TOKEN)
```

For full setup, release, auto-update testing, and handoff instructions, see [README-DESKTOP.md](./README-DESKTOP.md).
