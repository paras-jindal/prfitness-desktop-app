const fs = require("fs");
const path = require("path");

const DEFAULT_STATE = {
  width: 1360,
  height: 860,
  x: undefined,
  y: undefined,
  isMaximized: false,
};

function getStateFilePath(app) {
  return path.join(app.getPath("userData"), "window-state.json");
}

function loadWindowState(app, screen) {
  const filePath = getStateFilePath(app);
  try {
    if (!fs.existsSync(filePath)) return { ...DEFAULT_STATE };
    const saved = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const state = {
      width: Number.isFinite(saved.width) ? Math.max(960, saved.width) : DEFAULT_STATE.width,
      height: Number.isFinite(saved.height) ? Math.max(640, saved.height) : DEFAULT_STATE.height,
      x: Number.isFinite(saved.x) ? saved.x : undefined,
      y: Number.isFinite(saved.y) ? saved.y : undefined,
      isMaximized: Boolean(saved.isMaximized),
    };

    // Ensure window is visible on at least one connected display
    if (state.x !== undefined && state.y !== undefined) {
      const displays = screen.getAllDisplays();
      const visible = displays.some(({ workArea }) => {
        return (
          state.x >= workArea.x - 100 &&
          state.x < workArea.x + workArea.width - 100 &&
          state.y >= workArea.y - 50 &&
          state.y < workArea.y + workArea.height - 100
        );
      });
      if (!visible) {
        state.x = undefined;
        state.y = undefined;
      }
    }
    return state;
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveWindowState(app, win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const filePath = getStateFilePath(app);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(
      filePath,
      JSON.stringify(
        {
          width: bounds.width,
          height: bounds.height,
          x: bounds.x,
          y: bounds.y,
          isMaximized,
        },
        null,
        2
      ),
      "utf8"
    );
  } catch {
    // Non-fatal
  }
}

module.exports = { loadWindowState, saveWindowState };
