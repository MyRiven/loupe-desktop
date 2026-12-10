// Automatic updates from the published GitHub releases (electron-updater).
// Staff: checked at launch and every 6 hours, downloaded in the background, then a
// "Restart now / Later" prompt; Later installs on the next quit.
// Kiosk: never prompts; a downloaded update installs at the nightly restart.
import { app, BrowserWindow, dialog } from "electron";
import { autoUpdater } from "electron-updater";
import { isDevelopment, restartApp } from "./env";
import { t } from "./i18n";

const SIX_HOURS = 6 * 60 * 60 * 1000;

let mode: "staff" | "kiosk" = "staff";
let downloadedVersion: string | null = null;
let prompted = false;

/** Updates only run in a packaged, signed app (a development build has no update feed). */
const enabled = () => !isDevelopment;

export function startUpdater(appMode: "staff" | "kiosk"): void {
  mode = appMode;
  if (!enabled()) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = console;

  autoUpdater.on("update-downloaded", (info) => {
    downloadedVersion = info.version;
    if (mode === "staff" && !prompted) {
      prompted = true;
      void promptRestart(info.version);
    }
  });
  autoUpdater.on("error", (error) => console.error("Update error", error));

  void autoUpdater.checkForUpdates().catch(() => undefined);
  setInterval(() => void autoUpdater.checkForUpdates().catch(() => undefined), SIX_HOURS).unref();
}

async function promptRestart(version: string): Promise<void> {
  const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  const options: Electron.MessageBoxOptions = {
    type: "info",
    buttons: [t("restartNow"), t("later")],
    defaultId: 0,
    cancelId: 1,
    title: t("updateReadyTitle"),
    message: t("updateReadyTitle"),
    detail: t("updateReadyMessage", { version }),
  };
  const { response } = window ? await dialog.showMessageBox(window, options) : await dialog.showMessageBox(options);
  // Silent on Windows (no installer window) and back on screen afterwards, as on macOS.
  if (response === 0) autoUpdater.quitAndInstall(true, true);
}

/** Help › Check for Updates: says what happened, unlike the silent background check. */
export async function checkForUpdatesFromMenu(): Promise<void> {
  if (!enabled()) {
    await dialog.showMessageBox({ type: "info", message: t("upToDate"), buttons: [t("ok")] });
    return;
  }
  if (downloadedVersion) return promptRestart(downloadedVersion);
  try {
    const result = await autoUpdater.checkForUpdates();
    const available = result?.isUpdateAvailable ?? false;
    if (!available) await dialog.showMessageBox({ type: "info", message: t("upToDate"), detail: app.getVersion(), buttons: [t("ok")] });
    // When one is available it downloads, and "update-downloaded" prompts.
    prompted = false;
  } catch {
    await dialog.showMessageBox({ type: "warning", message: t("updateFailed"), buttons: [t("ok")] });
  }
}

/** Nightly kiosk restart: installs a waiting update, else simply restarts. */
export function restartForTheNight(): void {
  if (enabled() && downloadedVersion) {
    autoUpdater.quitAndInstall(true, true);
    return;
  }
  restartApp();
}
