// Applies the navigation and permission policies to every web page the app creates.
import { app, shell, type Session, type WebContents } from "electron";
import { decideNavigation, decideWindowOpen } from "./policy/navigation";
import { isPermissionAllowed, type AppMode } from "./policy/permissions";

export interface GuardContext {
  origin: string;
  /** Options for a same-origin window opened by the page (`target="_blank"`). */
  childWindowOptions: () => Electron.BrowserWindowConstructorOptions;
}

const openExternally = (url: string): void => {
  shell.openExternal(url).catch((error: unknown) => console.error("Could not open externally", url, error));
};

/** Every web contents of the app: windows, popups, and anything a page tries to embed. */
export function installGlobalGuards(context: GuardContext): void {
  app.on("web-contents-created", (_event, contents) => {
    // <webview> would escape every rule below.
    contents.on("will-attach-webview", (event) => event.preventDefault());

    contents.on("will-navigate", (event) => {
      if (!event.isMainFrame) return;
      const decision = decideNavigation(event.url, context.origin);
      if (decision.kind === "internal") return;
      event.preventDefault();
      if (decision.kind === "external") openExternally(decision.url);
    });

    contents.on("will-redirect", (event) => {
      if (!event.isMainFrame) return;
      const decision = decideNavigation(event.url, context.origin);
      if (decision.kind === "internal") return;
      event.preventDefault();
      if (decision.kind === "external") openExternally(decision.url);
    });

    contents.setWindowOpenHandler(({ url }) => {
      const decision = decideWindowOpen(url, context.origin);
      switch (decision.kind) {
        case "internal":
          return { action: "allow", overrideBrowserWindowOptions: context.childWindowOptions() };
        case "blank":
          // Scratch window the page writes into, then prints (check-in tickets).
          return { action: "allow", overrideBrowserWindowOptions: context.childWindowOptions() };
        case "external":
          openExternally(decision.url);
          return { action: "deny" };
        case "blocked":
          return { action: "deny" };
      }
    });
  });
}

/** Permission answers for one session (staff or kiosk). */
export function installPermissionGuards(session: Session, origin: string, mode: AppMode): void {
  session.setPermissionRequestHandler((contents: WebContents, permission, callback, details) => {
    const mediaTypes = "mediaTypes" in details ? details.mediaTypes : undefined;
    callback(isPermissionAllowed({ permission, requestingUrl: details.requestingUrl, mediaTypes }, origin, mode));
  });
  session.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    isPermissionAllowed({ permission, requestingUrl: requestingOrigin }, origin, mode),
  );
  // Device pickers (USB, serial, HID, Bluetooth): never.
  session.setDevicePermissionHandler(() => false);
}
