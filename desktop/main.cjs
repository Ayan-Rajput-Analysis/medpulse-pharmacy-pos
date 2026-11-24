/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * MedPulse Counter Desktop POS — Native Electron Windows Shell (Phase 2)
 * Connects directly to the shared atomic database & SSE stream at http://localhost:3000/desktop
 */
const { app, BrowserWindow, globalShortcut } = require("electron");

const DESKTOP_COUNTER_URL =
  process.env.MEDPULSE_DESKTOP_URL || "http://localhost:3000/desktop";

function createCounterWindow() {
  const mainWindow = new BrowserWindow({
    width: 1500,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    title: "MedPulse Counter Desktop POS",
    backgroundColor: "#A4B6AB",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadURL(DESKTOP_COUNTER_URL);
}

app.whenReady().then(() => {
  createCounterWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createCounterWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});
