// Applies the navigation and permission rules to every web page the app creates, by session.
import { app, shell, type Session, type WebContents } from "electron";
import { isKioskNavigationAllowed } from "./policy/kiosk";
import { decideNavigation, decideWindowOpen } from "./policy/navigation";
import { isPermissionAllowed, type AppMode } from "./policy/permissions";
import { pageKind } from "./sessions";

export interface GuardContext {
  origin: string;
  /** Options for a same-origin window a staff page opens (`target="_blank"`). */
  staffChildWindowOptions: () => Electron.BrowserWindowConstructorOptions;
  /** The kiosk's `/<organization>/k/` prefix and home, when a kiosk runs. */
  kiosk: () => { prefix: string; url: string } | null;
  /** Extra wiring for each new staff page (context menu, unload dialog). */
  onStaffContents?: (contents: WebContents) => void;
  onKioskContents?: (contents: WebContents) => void;
}

const openExternally = (url: string): void => {
  shell.openExternal(url).catch((error: unknown) => console.error("Could not open externally", url, error));
};

function guardStaff(contents: WebContents, context: GuardContext): void {
  const onTopLevel = (event: Electron.Event<{ url: string; isMainFrame: boolean }>) => {
    if (!event.isMainFrame) return;
    const decision = decideNavigation(event.url, context.origin);
    if (decision.kind === "internal") return;
    event.preventDefault();
    if (decision.kind === "external") openExternally(decision.url);
  };
  contents.on("will-navigate", onTopLevel);
  contents.on("will-redirect", onTopLevel);

  contents.setWindowOpenHandler(({ url }) => {
    const decision = decideWindowOpen(url, context.origin);
    switch (decision.kind) {
      case "internal":
      case "blank": // scratch window the page writes into, then prints (check-in tickets)
        return { action: "allow", overrideBrowserWindowOptions: context.staffChildWindowOptions() };
      case "external":
        openExternally(decision.url);
        return { action: "deny" };
      case "blocked":
        return { action: "deny" };
    }
  });
}

function guardKiosk(contents: WebContents, context: GuardContext): void {
  const allowed = (url: string) => {
    const kiosk = context.kiosk();
    return kiosk !== null && isKioskNavigationAllowed(url, context.origin, kiosk.prefix);
  };
  const onTopLevel = (event: Electron.Event<{ url: string; isMainFrame: boolean }>) => {
    // The offline page is loaded by the app itself, never by the page.
    if (event.isMainFrame && !allowed(event.url)) event.preventDefault();
  };
  contents.on("will-navigate", onTopLevel);
  contents.on("will-redirect", onTopLevel);
  // The site's client-side router changes pages without a navigation event.
  contents.on("did-navigate-in-page", (_event, url, isMainFrame) => {
    const kiosk = context.kiosk();
    if (isMainFrame && kiosk && !allowed(url)) void contents.loadURL(kiosk.url);
  });
  // A kiosk never opens anything: no window, no browser.
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
}

function guardLocal(contents: WebContents): void {
  contents.on("will-navigate", (event) => event.preventDefault());
  contents.on("will-redirect", (event) => event.preventDefault());
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
}

/** Every web contents of the app: windows, popups, and anything a page tries to embed. */
export function installGlobalGuards(context: GuardContext): void {
  app.on("web-contents-created", (_event, contents) => {
    // <webview> would escape every rule below.
    contents.on("will-attach-webview", (event) => event.preventDefault());
    switch (pageKind(contents.session)) {
      case "staff":
        guardStaff(contents, context);
        context.onStaffContents?.(contents);
        break;
      case "kiosk":
        guardKiosk(contents, context);
        context.onKioskContents?.(contents);
        break;
      case "local":
        guardLocal(contents);
        break;
    }
  });
}

/** Permission answers for one session. */
export function installPermissionGuards(target: Session, origin: string, mode: AppMode | "none"): void {
  target.setPermissionRequestHandler((_contents, permission, callback, details) => {
    if (mode === "none") return callback(false);
    const mediaTypes = "mediaTypes" in details ? details.mediaTypes : undefined;
    callback(isPermissionAllowed({ permission, requestingUrl: details.requestingUrl, mediaTypes }, origin, mode));
  });
  target.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    mode === "none" ? false : isPermissionAllowed({ permission, requestingUrl: requestingOrigin }, origin, mode),
  );
  // Device pickers (USB, serial, HID, Bluetooth): never.
  target.setDevicePermissionHandler(() => false);
}
