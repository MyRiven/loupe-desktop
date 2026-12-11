// Staff windows: the Loupe admin in a native window.
import { BrowserWindow, screen, type Session } from "electron";
import { applyBadge } from "../badge";
import { distPath } from "../env";
import { DEFAULT_WINDOW_SIZE, MIN_WINDOW_SIZE, restorablePath, startUrl, visibleBounds } from "../policy/config";
import { readSettings, updateSettings } from "../settings";

export interface StaffWindowContext {
  origin: string;
  session: Session;
}

/** Locked-down page settings shared by every staff window and the windows it opens. */
export function staffWebPreferences(context: StaffWindowContext): Electron.WebPreferences {
  return {
    session: context.session,
    preload: distPath("preload", "staff.cjs"),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
    spellcheck: true,
  };
}

/**
 * macOS: no title bar. The traffic lights sit inside the site's 52px header row, centred on
 * it, and `titleBarOverlay` gives the page the Window Controls Overlay CSS variables
 * (`env(titlebar-area-x)`…) so the site leaves them room and marks its drag regions. Elsewhere
 * (Windows) the native title bar stays.
 */
export const STAFF_TITLE_BAR: Electron.BrowserWindowConstructorOptions =
  process.platform === "darwin"
    ? { titleBarStyle: "hidden", trafficLightPosition: { x: 18, y: 19 }, titleBarOverlay: true }
    : {};

export function staffChildWindowOptions(context: StaffWindowContext): Electron.BrowserWindowConstructorOptions {
  return {
    width: 1200,
    height: 800,
    minWidth: MIN_WINDOW_SIZE.width,
    minHeight: MIN_WINDOW_SIZE.height,
    backgroundColor: "#FFFFFF",
    ...STAFF_TITLE_BAR,
    webPreferences: staffWebPreferences(context),
  };
}

/**
 * Opens a staff window. The first one of a launch reopens where the member left off,
 * at the size and place it had; later ones (File › New Window) open the same page.
 */
export function createStaffWindow(context: StaffWindowContext, options: { restore: boolean; url?: string }): BrowserWindow {
  const saved = readSettings().staff;
  const workAreas = screen.getAllDisplays().map((display) => display.workArea);
  const bounds = options.restore ? visibleBounds(saved?.bounds, workAreas) : undefined;

  const window = new BrowserWindow({
    ...(bounds ?? DEFAULT_WINDOW_SIZE),
    minWidth: MIN_WINDOW_SIZE.width,
    minHeight: MIN_WINDOW_SIZE.height,
    show: false,
    title: "Loupe",
    backgroundColor: "#FFFFFF",
    ...STAFF_TITLE_BAR,
    webPreferences: staffWebPreferences(context),
  });

  if (options.restore && saved?.maximized) window.maximize();
  window.once("ready-to-show", () => {
    window.show();
    applyBadge(window);
  });

  const rememberPage = (url: string) => {
    const path = restorablePath(url, context.origin);
    if (path) updateSettings((settings) => void ((settings.staff ??= {}).lastPath = path));
  };
  window.webContents.on("did-navigate", (_event, url) => rememberPage(url));
  window.webContents.on("did-navigate-in-page", (_event, url, isMainFrame) => {
    if (isMainFrame) rememberPage(url);
  });

  // Recorded as the window changes, not only on close: a forced quit or a crash keeps them.
  const rememberBounds = () => {
    if (window.isDestroyed() || window.isMinimized() || window.isFullScreen()) return;
    updateSettings((settings) => {
      const staff = (settings.staff ??= {});
      staff.bounds = window.getNormalBounds();
      staff.maximized = window.isMaximized();
    });
  };
  window.on("resize", rememberBounds);
  window.on("move", rememberBounds);
  window.on("maximize", rememberBounds);
  window.on("unmaximize", rememberBounds);
  window.on("close", rememberBounds);

  void window.loadURL(options.url ?? startUrl(context.origin, saved?.lastPath));
  return window;
}
