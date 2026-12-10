// Preload of the kiosk window (sandboxed). Same bridge as staff windows, with mode "kiosk",
// so the site can drop controls the kiosk window already provides (fullscreen).
import { contextBridge } from "electron";

declare const __APP_VERSION__: string;

contextBridge.exposeInMainWorld(
  "loupeDesktop",
  Object.freeze({
    version: __APP_VERSION__,
    platform: process.platform,
    mode: "kiosk" as const,
    /** A kiosk shows no badge. */
    setBadgeCount(): void {},
  }),
);
