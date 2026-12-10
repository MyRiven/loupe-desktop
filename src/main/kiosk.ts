// Kiosk mode: one Loupe map, full screen, for visitors. Locked keys and navigation, exit by
// a hidden shortcut plus a code, recovery from crashes and network loss, a nightly restart.
import { app, BrowserWindow, dialog, ipcMain, powerMonitor, powerSaveBlocker } from "electron";
import { existsSync, readFileSync } from "node:fs";
import { reportProcessGone } from "./diagnostics";
import { distPath, isDevelopment, isEndToEndTest, machineConfigPath, origin, restartApp } from "./env";
import { currentLocale, messages, t } from "./i18n";
import {
  DEFAULT_NIGHTLY_RESTART,
  EXIT_ATTEMPTS_BEFORE_LOCK,
  EXIT_LOCK_MS,
  hashExitCode,
  isKioskBlockedKey,
  isKioskExitShortcut,
  isValidExitCode,
  msUntilDailyTime,
  parseKioskUrl,
  parseMachineConfig,
  verifyExitCode,
  type KioskConfig,
} from "./policy/kiosk";
import { appSessions } from "./sessions";
import { flushSettings, readSettings, updateSettings } from "./settings";
import { restartForTheNight } from "./updater";
import { localPageOf, openLocalWindow } from "./windows/local";

const OFFLINE_RETRY_MS = 15_000;
const UNRESPONSIVE_GRACE_MS = 15_000;

let config: KioskConfig | null = null;
let kioskWindow: BrowserWindow | null = null;
let allowQuit = false;

/** The kiosk to run, if any: the machine config file first, then the app's own setting. */
export function loadKioskConfig(): KioskConfig | { error: string } | null {
  const path = machineConfigPath();
  if (existsSync(path)) {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(path, "utf8"));
    } catch {
      return { error: `${path} is not valid JSON.` };
    }
    const machine = parseMachineConfig(raw, origin);
    if (machine) return "error" in machine ? { error: `${path}: ${machine.error}` } : machine;
  }
  const saved = readSettings().kiosk;
  const target = saved && parseKioskUrl(saved.url, origin);
  if (!saved || !target) return null;
  return {
    ...target,
    exitCodeHash: saved.exitCodeHash,
    nightlyRestart: saved.nightlyRestart ?? DEFAULT_NIGHTLY_RESTART,
    managed: false,
  };
}

export const runningKiosk = (): { url: string; prefix: string } | null => config;

/** Quitting is refused while the kiosk runs, except through these doors. */
export function allowKioskQuit(): void {
  allowQuit = true;
}

const offlinePage = () => {
  const text = messages();
  const escape = (value: string) => value.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!doctype html><html lang="${currentLocale()}"><meta charset="utf-8"><title>Loupe</title>
<style>html,body{margin:0;height:100%;background:#fff;color:#0d0d0d;font:16px/1.5 -apple-system,"Segoe UI",Inter,system-ui,sans-serif}
main{height:100%;display:grid;place-content:center;text-align:center;padding:24px}h1{font-size:28px;margin:0 0 8px}p{margin:0;color:#5d5d5d}</style>
<main><h1>${escape(text.offlineTitle)}</h1><p>${escape(text.offlineMessage)}</p></main></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
};

function startKioskWindow(current: KioskConfig): BrowserWindow {
  const windowed = isDevelopment && process.env.LOUPE_DESKTOP_KIOSK_WINDOWED === "1";
  const window = new BrowserWindow({
    ...(windowed ? { width: 1280, height: 800 } : { kiosk: true, fullscreen: true }),
    show: false,
    title: "Loupe",
    backgroundColor: "#FFFFFF",
    autoHideMenuBar: true,
    webPreferences: {
      session: appSessions().kiosk,
      preload: distPath("preload", "kiosk.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: isDevelopment,
    },
  });
  if (process.platform !== "darwin") window.removeMenu();
  window.once("ready-to-show", () => window.show());
  const contents = window.webContents;

  let offlineTimer: NodeJS.Timeout | null = null;
  const goHome = () => void window.loadURL(current.url);
  const showOffline = () => {
    if (offlineTimer) return;
    void window.loadURL(offlinePage());
    offlineTimer = setInterval(async () => {
      try {
        const response = await appSessions().kiosk.fetch(current.url, { method: "HEAD", cache: "no-store" });
        if (response.status < 500) {
          if (offlineTimer) clearInterval(offlineTimer);
          offlineTimer = null;
          goHome();
        }
      } catch {
        // Still offline.
      }
    }, OFFLINE_RETRY_MS);
  };

  contents.on("before-input-event", (event, input) => {
    if (isKioskExitShortcut(input, process.platform)) {
      event.preventDefault();
      openExitPrompt();
    } else if (isKioskBlockedKey(input, process.platform)) {
      event.preventDefault();
    }
  });
  contents.on("did-fail-load", (_event, errorCode, _description, _url, isMainFrame) => {
    // -3 is an aborted load (the page moved on by itself), not a failure.
    if (isMainFrame && errorCode !== -3) showOffline();
  });
  contents.on("render-process-gone", (_event, details) => {
    reportProcessGone("kiosk renderer", details);
    setTimeout(goHome, 2_000);
  });
  let unresponsiveTimer: NodeJS.Timeout | null = null;
  contents.on("unresponsive", () => {
    unresponsiveTimer ??= setTimeout(() => contents.forcefullyCrashRenderer(), UNRESPONSIVE_GRACE_MS);
  });
  contents.on("responsive", () => {
    if (unresponsiveTimer) clearTimeout(unresponsiveTimer);
    unresponsiveTimer = null;
  });

  // Alt+F4, the window's close button on Windows, Cmd+W: the kiosk stays.
  window.on("close", (event) => {
    if (!allowQuit) event.preventDefault();
  });
  window.on("session-end", () => allowKioskQuit());

  goHome();
  return window;
}

let exitWindow: BrowserWindow | null = null;
let verifiedUntil = 0;
let failures = 0;
let lockedUntil = 0;

function openExitPrompt(): void {
  if (exitWindow && !exitWindow.isDestroyed()) {
    exitWindow.focus();
    return;
  }
  verifiedUntil = 0;
  exitWindow = openLocalWindow("kiosk-exit", { parent: kioskWindow ?? undefined, width: 420, height: 380 });
  exitWindow.setAlwaysOnTop(true, "screen-saver");
  exitWindow.on("closed", () => {
    exitWindow = null;
    verifiedUntil = 0;
  });
}

function installKioskIpc(): void {
  ipcMain.handle("loupe:kiosk-exit-verify", (event, code: unknown) => {
    if (localPageOf(event) !== "kiosk-exit" || !config) return { error: "kioskExitWrong" };
    if (Date.now() < lockedUntil) return { error: "kioskExitWrong", locked: true };
    if (typeof code === "string" && verifyExitCode(code, config.exitCodeHash)) {
      failures = 0;
      verifiedUntil = Date.now() + 60_000;
      return { ok: true, managed: config.managed };
    }
    failures += 1;
    if (failures >= EXIT_ATTEMPTS_BEFORE_LOCK) {
      failures = 0;
      lockedUntil = Date.now() + EXIT_LOCK_MS;
    }
    return { error: "kioskExitWrong" };
  });

  ipcMain.handle("loupe:kiosk-exit-action", (event, action: unknown) => {
    if (localPageOf(event) !== "kiosk-exit" || !config || Date.now() > verifiedUntil) return { error: "kioskExitWrong" };
    if (action === "quit") {
      allowKioskQuit();
      app.quit();
      return { ok: true };
    }
    if (action === "disable" && !config.managed) {
      updateSettings((settings) => delete settings.kiosk, true);
      if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: false });
      allowKioskQuit();
      restartApp();
      return { ok: true };
    }
    return { error: "kioskExitWrong" };
  });
}

/** Starts the kiosk: one window, the screen kept awake, a restart every night. */
export function startKiosk(current: KioskConfig): void {
  config = current;
  installKioskIpc();
  const { kiosk } = appSessions();
  // A public screen starts fresh: no cookie or storage from the day before.
  void kiosk.clearStorageData().finally(() => {
    kioskWindow = startKioskWindow(current);
  });

  powerSaveBlocker.start("prevent-display-sleep");
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true });

  setTimeout(() => {
    allowKioskQuit();
    flushSettings();
    restartForTheNight();
  }, msUntilDailyTime(current.nightlyRestart, new Date())).unref();

  app.on("before-quit", (event) => {
    if (!allowQuit) event.preventDefault();
  });
  // Shutting the computer down or logging out must not be blocked by the kiosk.
  powerMonitor.on("shutdown", () => allowKioskQuit());

  // A GPU process that keeps crashing leaves the map black: restart the whole app.
  let gpuCrashes: number[] = [];
  app.on("child-process-gone", (_event, details) => {
    if (details.type !== "GPU" || details.reason === "clean-exit") return;
    const now = Date.now();
    gpuCrashes = [...gpuCrashes.filter((at) => now - at < 3_600_000), now];
    if (gpuCrashes.length >= 3) {
      allowKioskQuit();
      restartApp();
    }
  });
}

/** File › Set Up as Kiosk: the setup page, then a restart into the kiosk. */
export function openKioskSetup(parent: BrowserWindow | null): void {
  const window = openLocalWindow("kiosk-setup", { parent: parent ?? undefined, width: 520, height: 640 });
  window.on("closed", () => undefined);
}

export function installKioskSetupIpc(): void {
  ipcMain.handle("loupe:kiosk-setup", (event, input: unknown) => {
    if (localPageOf(event) !== "kiosk-setup") return { error: "kioskUrlInvalid" };
    const { url, code, confirm } = (input ?? {}) as Record<string, unknown>;
    const target = typeof url === "string" ? parseKioskUrl(url, origin) : null;
    if (!target) return { error: "kioskUrlInvalid", field: "url" };
    if (typeof code !== "string" || !isValidExitCode(code)) return { error: "kioskCodeInvalid", field: "code" };
    if (code !== confirm) return { error: "kioskCodeMismatch", field: "confirm" };
    updateSettings((settings) => {
      settings.kiosk = { url: target.url, exitCodeHash: hashExitCode(code), nightlyRestart: DEFAULT_NIGHTLY_RESTART };
    }, true);
    setTimeout(() => {
      restartApp();
    }, 300);
    return { ok: true };
  });
}

/** A broken machine config on a public screen: say so plainly, then stop. */
export function failKioskConfig(error: string): void {
  const text = `${t("kioskManaged")}\n\n${error}`;
  if (isEndToEndTest) console.error(text);
  else dialog.showErrorBox("Loupe", text);
  app.exit(1);
}
