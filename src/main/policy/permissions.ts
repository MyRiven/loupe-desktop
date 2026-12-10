// Which browser permissions a Loupe page gets. Pure: no Electron import, unit-tested.
//
// Electron grants every permission by default, so the app answers each request itself.
// Only the Loupe origin of the environment gets anything; everything else is refused.

export type AppMode = "staff" | "kiosk";

/** Permissions the admin uses: copy buttons, share menus, map fullscreen, pointer capture. */
const STAFF_PERMISSIONS = new Set([
  "clipboard-read",
  "clipboard-sanitized-write",
  "fullscreen",
  "pointerLock",
]);

/** A kiosk is a locked public screen: fullscreen only. */
const KIOSK_PERMISSIONS = new Set(["fullscreen"]);

export interface PermissionRequest {
  permission: string;
  /** Origin of the frame asking (Electron's `requestingUrl` / `requestingOrigin`). */
  requestingUrl: string;
  /** For `media`: the devices asked for. */
  mediaTypes?: readonly string[];
}

const originOf = (url: string): string | null => {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

export function isPermissionAllowed(request: PermissionRequest, origin: string, mode: AppMode): boolean {
  if (originOf(request.requestingUrl) !== origin) return false;
  if (mode === "kiosk") return KIOSK_PERMISSIONS.has(request.permission);
  if (STAFF_PERMISSIONS.has(request.permission)) return true;
  // Dictation in the admin assistant: the microphone, never the camera (the site's
  // Permissions-Policy already refuses the camera).
  if (request.permission === "media") {
    const types = request.mediaTypes ?? [];
    return types.length > 0 && types.every((type) => type === "audio");
  }
  return false;
}
