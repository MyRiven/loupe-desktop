// Loupe desktop: main process.
import { app, BrowserWindow, session } from "electron";
import { installBadge } from "./badge";
import { installGlobalGuards, installPermissionGuards } from "./guards";
import { resolveOrigin } from "./policy/config";
import { flushSettings } from "./settings";
import { createStaffWindow, staffChildWindowOptions, type StaffWindowContext } from "./windows/staff";

declare const __APP_VERSION__: string;

const origin = resolveOrigin(process.env.LOUPE_DESKTOP_ORIGIN, app.isPackaged);

// A development build keeps its own data, so it never mixes sessions with the installed app.
if (!app.isPackaged) app.setPath("userData", `${app.getPath("userData")}-dev`);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let context: StaffWindowContext | null = null;

  const focusOrOpen = () => {
    const [existing] = BrowserWindow.getAllWindows();
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    } else if (context) {
      createStaffWindow(context, { restore: true });
    }
  };

  app.on("second-instance", focusOrOpen);

  void app.whenReady().then(() => {
    const staffSession = session.fromPartition("persist:staff");
    // Identifies the app in server logs; the site detects it through window.loupeDesktop.
    staffSession.setUserAgent(`${staffSession.getUserAgent()} LoupeDesktop/${__APP_VERSION__}`);
    installPermissionGuards(staffSession, origin, "staff");

    context = { origin, session: staffSession };
    const staffContext = context;
    installGlobalGuards({ origin, childWindowOptions: () => staffChildWindowOptions(staffContext) });
    installBadge(origin);

    createStaffWindow(staffContext, { restore: true });

    // macOS: clicking the Dock icon with no window open opens one.
    app.on("activate", focusOrOpen);
  });

  app.on("window-all-closed", () => {
    // macOS apps stay in the Dock with no window; Windows and Linux quit.
    if (process.platform !== "darwin") app.quit();
  });

  // After every window has closed and recorded its bounds (before-quit runs too early).
  app.on("will-quit", flushSettings);
}
