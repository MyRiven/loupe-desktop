// Environment and persisted-settings rules. Pure: no Electron import, unit-tested.

/** The only origin a packaged app ever loads. */
export const PRODUCTION_ORIGIN = "https://loupe.ch";

/** Origins a development build may load with LOUPE_DESKTOP_ORIGIN. */
const DEVELOPMENT_ORIGINS = new Set(["https://staging.loupe.ch", "https://loupe.ch"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The Loupe origin the app loads. A packaged app is pinned to production; a build run
 * from the sources may point at staging or a local server through LOUPE_DESKTOP_ORIGIN.
 */
export function resolveOrigin(requested: string | undefined, isPackaged: boolean): string {
  if (isPackaged || !requested) return PRODUCTION_ORIGIN;
  let url: URL;
  try {
    url = new URL(requested);
  } catch {
    throw new Error(`LOUPE_DESKTOP_ORIGIN is not an address: ${requested}`);
  }
  if (DEVELOPMENT_ORIGINS.has(url.origin)) return url.origin;
  if (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname)) return url.origin;
  throw new Error(
    `LOUPE_DESKTOP_ORIGIN must be https://staging.loupe.ch, https://loupe.ch or http://localhost:<port>, not ${requested}`,
  );
}

/**
 * Whether a page is worth reopening at the next launch: a same-origin page of the staff
 * workspace. Anything else (login, a public page) makes the next launch start at /login,
 * which sends a signed-in member to their admin.
 */
export function restorablePath(url: string, origin: string): string | null {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  if (target.origin !== origin) return null;
  const isStaffPage = /^\/[^/]+\/admin(?:\/|$)/.test(target.pathname) || /^\/superadmin(?:\/|$)/.test(target.pathname);
  return isStaffPage ? `${target.pathname}${target.search}${target.hash}` : null;
}

/** The address a staff window opens: the last staff page, or the login page. */
export function startUrl(origin: string, lastPath: string | null | undefined): string {
  const path = lastPath && restorablePath(`${origin}${lastPath}`, origin);
  return `${origin}${path || "/login"}`;
}

export interface Rectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const DEFAULT_WINDOW_SIZE = { width: 1440, height: 900 } as const;
export const MIN_WINDOW_SIZE = { width: 800, height: 600 } as const;

/**
 * Saved window bounds, kept only if at least a usable part of the title bar is on one
 * of the current screens (a monitor may have been unplugged since).
 */
export function visibleBounds(saved: Rectangle | undefined, workAreas: readonly Rectangle[]): Rectangle | undefined {
  if (!saved) return undefined;
  const values = [saved.x, saved.y, saved.width, saved.height];
  if (!values.every(Number.isFinite)) return undefined;
  const width = Math.max(saved.width, MIN_WINDOW_SIZE.width);
  const height = Math.max(saved.height, MIN_WINDOW_SIZE.height);
  const titleBar = { x: saved.x, y: saved.y, width, height: 40 };
  const onScreen = workAreas.some((area) => {
    const overlapX = Math.min(titleBar.x + titleBar.width, area.x + area.width) - Math.max(titleBar.x, area.x);
    const overlapY = Math.min(titleBar.y + titleBar.height, area.y + area.height) - Math.max(titleBar.y, area.y);
    return overlapX >= 100 && overlapY >= 20;
  });
  return onScreen ? { x: saved.x, y: saved.y, width, height } : undefined;
}

/** The unread count the site sends for the app icon badge: a whole number, capped. */
export function badgeCount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) return null;
  return Math.min(value, 9999);
}
