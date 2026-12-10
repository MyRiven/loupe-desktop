// Unread notifications badge on the app icon, fed by the site through the preload bridge.
import { app, ipcMain, type IpcMainEvent } from "electron";
import { badgeCount } from "./policy/config";

/** Only the top frame of a Loupe page may set the badge. */
const fromLoupe = (event: IpcMainEvent, origin: string): boolean => {
  const frame = event.senderFrame;
  if (!frame || frame.parent) return false;
  try {
    return new URL(frame.url).origin === origin;
  } catch {
    return false;
  }
};

export function installBadge(origin: string): void {
  ipcMain.on("loupe:set-badge-count", (event, value: unknown) => {
    if (!fromLoupe(event, origin)) return;
    const count = badgeCount(value);
    if (count === null) return;
    // macOS Dock and Linux launchers. The Windows taskbar overlay comes with the
    // native menus (phase 2): it needs a drawn icon per count.
    if (process.platform !== "win32") app.setBadgeCount(count);
  });
}
