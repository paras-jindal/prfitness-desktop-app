const { Menu, shell, dialog } = require("electron");
const { log } = require("./logger");

function buildAppMenu({ app, getMainWindow, checkForUpdates, logsDir }) {
  const isMac = process.platform === "darwin";
  const isDev = !app.isPackaged;

  const viewSubmenu = [
    { role: "reload" },
    { role: "forceReload" },
    ...(isDev ? [{ role: "toggleDevTools" }] : []),
    { type: "separator" },
    { role: "resetZoom" },
    { role: "zoomIn" },
    { role: "zoomOut" },
    { type: "separator" },
    { role: "togglefullscreen" },
  ];

  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "Open Data Folder",
          click: async () => {
            const path = require("path");
            await shell.openPath(path.join(app.getPath("userData"), "data"));
          },
        },
        {
          label: "Open Member Photos Folder",
          click: async () => {
            const { getPhotosDir } = require("./services/photoService");
            await shell.openPath(getPhotosDir());
          },
        },
        {
          label: "Open Backups Folder",
          click: async () => {
            const path = require("path");
            await shell.openPath(path.join(app.getPath("userData"), "backups"));
          },
        },
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: viewSubmenu,
    },
    {
      label: "Help",
      submenu: [
        {
          label: "Check for Updates",
          click: () => {
            checkForUpdates({ manual: true });
          },
        },
        {
          label: "Open Logs Folder",
          click: async () => {
            log.info("Opening logs folder from menu", { logsDir });
            await shell.openPath(logsDir);
          },
        },
        {
          label: "Export Support Diagnostics (.zip)",
          click: async () => {
            const path = require("path");
            const { formatTimestamp } = require("./database/backup");
            const { exportDiagnosticsBundle } = require("./diagnostics");
            const win = getMainWindow();
            const result = await dialog.showSaveDialog(win || undefined, {
              title: "Save Support Diagnostics Bundle",
              defaultPath: path.join(app.getPath("documents"), `PR-Fitness-Diagnostics-${formatTimestamp()}.zip`),
              filters: [{ name: "Diagnostics ZIP", extensions: ["zip"] }],
            });
            if (!result.canceled && result.filePath) {
              try {
                await exportDiagnosticsBundle({ app, logsDir, destinationPath: result.filePath });
                dialog.showMessageBox(win || undefined, {
                  type: "info",
                  title: "Diagnostics Saved",
                  message: "Support diagnostics bundle saved!",
                  detail: `Send this file to your developer for troubleshooting:\n${result.filePath}`,
                  buttons: ["OK"],
                });
              } catch (err) {
                dialog.showErrorBox("Diagnostics Export Failed", err?.message || String(err));
              }
            }
          },
        },
        {
          label: "Developer Tools (Debug)",
          accelerator: "CmdOrCtrl+Shift+I",
          click: () => {
            const win = getMainWindow();
            if (win && !win.isDestroyed()) {
              win.webContents.toggleDevTools();
              log.info("Developer Tools toggled from Help menu");
            }
          },
        },
        { type: "separator" },
        {
          label: "About PR Fitness Gym",
          click: () => {
            const path = require("path");
            const { nativeImage } = require("electron");
            const win = getMainWindow();
            const iconImg = nativeImage.createFromPath(path.join(__dirname, "logo.png"));
            dialog.showMessageBox(win || undefined, {
              type: "info",
              title: "About PR Fitness Gym",
              icon: iconImg.isEmpty() ? undefined : iconImg,
              message: "PR Fitness Gym — One More Rep",
              detail: [
                `Version: ${app.getVersion()}`,
                `Phone: 078370 35075`,
                `Address: Hotel Basant Residency, 4th Main Rd, Gandhi Nagar, Bengaluru, Karnataka 560009`,
                "",
                `Electron: ${process.versions.electron}`,
                `Chrome: ${process.versions.chrome}`,
                `Node.js: ${process.versions.node}`,
                "",
                "100% local offline-first gym management software.",
              ].join("\n"),
              buttons: ["OK"],
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
  return menu;
}

module.exports = { buildAppMenu };
