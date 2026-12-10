// Preload of staff windows (sandboxed). The only door between the site and the app:
// `window.loupeDesktop`, a small, frozen API. The site detects the app by its presence.
import { contextBridge, ipcRenderer } from "electron";

declare const __APP_VERSION__: string;

contextBridge.exposeInMainWorld(
  "loupeDesktop",
  Object.freeze({
    version: __APP_VERSION__,
    platform: process.platform,
    mode: "staff" as const,
    /** Unread notifications count shown on the app icon (0 hides the badge). */
    setBadgeCount(count: number): void {
      ipcRenderer.send("loupe:set-badge-count", count);
    },
  }),
);
