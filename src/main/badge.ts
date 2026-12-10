// Unread notifications badge on the app icon, fed by the site through the preload bridge.
// macOS: the Dock's red count. Windows: a red dot over the taskbar button, with the count
// in its accessible description.
import { app, BrowserWindow, ipcMain, nativeImage, type IpcMainEvent, type NativeImage } from "electron";
import { t } from "./i18n";
import { badgeCount } from "./policy/config";

let current = 0;
let dot: NativeImage | null = null;

/** A 16 px red dot, drawn in code (BGRA). */
function redDot(): NativeImage {
  if (dot) return dot;
  const size = 32;
  const pixels = Buffer.alloc(size * size * 4);
  const center = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x - center, y - center);
      const alpha = Math.max(0, Math.min(1, size / 2 - 1 - distance));
      const offset = (y * size + x) * 4;
      pixels[offset] = 0x30; // B
      pixels[offset + 1] = 0x3b; // G
      pixels[offset + 2] = 0xe5; // R
      pixels[offset + 3] = Math.round(alpha * 255);
    }
  }
  dot = nativeImage.createFromBitmap(pixels, { width: size, height: size, scaleFactor: 2 });
  return dot;
}

/** Applies the count to one window (Windows keeps the overlay per taskbar button). */
export function applyBadge(window: BrowserWindow): void {
  if (process.platform !== "win32" || window.isDestroyed()) return;
  window.setOverlayIcon(current > 0 ? redDot() : null, current > 0 ? t("badgeDescription", { count: current }) : "");
}

function show(count: number): void {
  current = count;
  if (process.platform === "win32") BrowserWindow.getAllWindows().forEach(applyBadge);
  else app.setBadgeCount(count);
}

/** Only the top frame of a Loupe staff page may set the badge. */
const fromLoupe = (event: IpcMainEvent, origin: string): boolean => {
  const frame = event.senderFrame;
  if (!frame || frame.parent) return false;
  try {
    return new URL(frame.url).origin === origin;
  } catch {
    return false;
  }
};

export function installBadge(origin: string, isStaff: (event: IpcMainEvent) => boolean): void {
  ipcMain.on("loupe:set-badge-count", (event, value: unknown) => {
    if (!isStaff(event) || !fromLoupe(event, origin)) return;
    const count = badgeCount(value);
    if (count !== null) show(count);
  });
}
