// Loupe desktop: main process. Starts either the staff app (the admin, the default) or a
// kiosk (one map, full screen), depending on the machine config file and the app's settings.
import { app, BrowserWindow, type IpcMainEvent } from "electron";
import { installBadge } from "./badge";
import { installContextMenu } from "./context-menu";
import { installCrashReports, startDiagnostics } from "./diagnostics";
import { configureUserData, isDevelopment, origin } from "./env";
import { installGlobalGuards, installPermissionGuards } from "./guards";
import {
  allowKioskQuit,
  failKioskConfig,
  installKioskSetupIpc,
  loadKioskConfig,
  openKioskSetup,
  runningKiosk,
  startKiosk,
} from "./kiosk";
import { installKioskMenu, installStaffMenu } from "./menu";
import { installDownloads, installKioskUnload, installUnloadDialog } from "./page-events";
import { deepLinkFromArgv, deepLinkTarget, PROTOCOL } from "./policy/deep-link";
import { appSessions } from "./sessions";
import { flushSettings } from "./settings";
import { checkForUpdatesFromMenu, startUpdater } from "./updater";
import { createStaffWindow, staffChildWindowOptions, type StaffWindowContext } from "./windows/staff";

configureUserData();
startDiagnostics();

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let staffContext: StaffWindowContext | null = null;
  let pendingLink: string | null = deepLinkFromArgv(process.argv);

  const focusOrOpen = () => {
    const [existing] = BrowserWindow.getAllWindows();
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    } else if (staffContext) {
      createStaffWindow(staffContext, { restore: true });
    }
  };

  /** loupe://open?path=… opens that Loupe page in the front staff window. */
  const openLink = (link: string) => {
    if (!staffContext) {
      pendingLink = link;
      return;
    }
    if (runningKiosk()) return;
    const target = deepLinkTarget(link, origin);
    if (!target) return;
    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    if (window) {
      void window.loadURL(target);
      if (window.isMinimized()) window.restore();
      window.focus();
    } else {
      createStaffWindow(staffContext, { restore: true, url: target });
    }
  };

  // macOS hands links over by event (possibly before the app is ready).
  app.on("open-url", (event, link) => {
    event.preventDefault();
    openLink(link);
  });
  // Windows starts a second instance with the link in its arguments.
  app.on("second-instance", (_event, argv) => {
    const link = deepLinkFromArgv(argv);
    if (link) openLink(link);
    else focusOrOpen();
  });

  if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);

  void app.whenReady().then(() => {
    const sessions = appSessions();
    const kiosk = loadKioskConfig();
    if (kiosk && "error" in kiosk) return failKioskConfig(kiosk.error);

    installCrashReports();
    installDownloads(sessions.staff, sessions.kiosk, sessions.local);
    installPermissionGuards(sessions.staff, origin, "staff");
    installPermissionGuards(sessions.kiosk, origin, "kiosk");
    installPermissionGuards(sessions.local, origin, "none");

    const context: StaffWindowContext = { origin, session: sessions.staff };
    installGlobalGuards({
      origin,
      staffChildWindowOptions: () => staffChildWindowOptions(context),
      kiosk: runningKiosk,
      onStaffContents: (contents) => {
        installContextMenu(contents);
        installUnloadDialog(contents);
      },
      onKioskContents: installKioskUnload,
    });

    if (kiosk) {
      installKioskMenu();
      startUpdater("kiosk");
      startKiosk(kiosk);
      return;
    }

    const isStaffPage = (event: IpcMainEvent) => event.sender.session === sessions.staff;
    installBadge(origin, isStaffPage);
    installKioskSetupIpc();
    installStaffMenu({
      origin,
      newWindow: () => createStaffWindow(context, { restore: false }),
      configureKiosk: () => openKioskSetup(BrowserWindow.getFocusedWindow()),
      checkForUpdates: () => void checkForUpdatesFromMenu(),
    });
    startUpdater("staff");

    staffContext = context;
    if (pendingLink && deepLinkTarget(pendingLink, origin)) openLink(pendingLink);
    else createStaffWindow(context, { restore: true });
    pendingLink = null;

    // macOS: clicking the Dock icon with no window open opens one.
    app.on("activate", focusOrOpen);
  });

  app.on("window-all-closed", () => {
    // macOS apps stay in the Dock with no window; Windows and Linux quit.
    if (process.platform !== "darwin" || runningKiosk()) {
      allowKioskQuit();
      app.quit();
    }
  });

  // After every window has closed and recorded its bounds (before-quit runs too early).
  app.on("will-quit", flushSettings);

  if (isDevelopment) process.on("SIGTERM", () => app.exit(0));
}
