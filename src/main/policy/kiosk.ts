// Kiosk rules: which address a kiosk shows, where it may go, which keys it ignores, how its
// exit code is kept. Pure apart from node:crypto: no Electron import, unit-tested.
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export interface KioskTarget {
  /** Full address of the kiosk page. */
  url: string;
  /** Path prefix the kiosk may never leave: `/<organization>/k/`. */
  prefix: string;
}

const KIOSK_PATH = /^\/([^/]+)\/k\/map\/([^/]+)\/?$/;

/** A kiosk address pasted from the admin (or a machine config), on the app's origin only. */
export function parseKioskUrl(input: string, origin: string): KioskTarget | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const match = KIOSK_PATH.exec(url.pathname);
  if (!match) return null;
  url.hash = "";
  return { url: url.href, prefix: `/${match[1]}/k/` };
}

/** A kiosk only moves inside its own `/<organization>/k/` pages; everything else goes nowhere. */
export function isKioskNavigationAllowed(url: string, origin: string, prefix: string): boolean {
  try {
    const target = new URL(url);
    return target.origin === origin && target.pathname.startsWith(prefix);
  } catch {
    return false;
  }
}

export interface KeyInput {
  type: string;
  key: string;
  /** Physical key (`KeyL`): with Option held, a Mac's `key` is another character (`Ò`). */
  code: string;
  control: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
}

const command = (input: KeyInput, platform: NodeJS.Platform) => (platform === "darwin" ? input.meta : input.control);

/** Staff leave a kiosk with Ctrl+Alt+Shift+L (Cmd+Option+Shift+L on a Mac), then the exit code. */
export function isKioskExitShortcut(input: KeyInput, platform: NodeJS.Platform): boolean {
  return input.type === "keyDown" && command(input, platform) && input.alt && input.shift && input.code === "KeyL";
}

/** Keys a visitor could use to reload, zoom, print, open tools or windows: swallowed. */
export function isKioskBlockedKey(input: KeyInput, platform: NodeJS.Platform): boolean {
  if (input.type !== "keyDown") return false;
  const key = input.key.toLowerCase();
  if (["f5", "f11", "f12", "browserback", "browserforward", "browserrefresh"].includes(key)) return true;
  if (input.alt && ["arrowleft", "arrowright", "f4", "home"].includes(key)) return true;
  if (command(input, platform)) {
    if (["r", "p", "n", "t", "w", "q", "s", "o", "f", "g", "h", "m", "u", "j", "i", "+", "=", "-", "0", "[", "]"].includes(key)) return true;
    // With Option or Alt held the character changes; the physical key does not.
    if (/^Key[RPNTWQSOFGHMUJI]$|^Digit0$|^Equal$|^Minus$|^Bracket(Left|Right)$/.test(input.code)) return true;
  }
  return false;
}

const CODE = /^\d{4,8}$/;

export function isValidExitCode(code: string): boolean {
  return CODE.test(code);
}

/** `scrypt$<salt hex>$<hash hex>`: what the settings keep instead of the code itself. */
export function hashExitCode(code: string, salt: Buffer = randomBytes(16)): string {
  if (!isValidExitCode(code)) throw new Error("Invalid exit code");
  return `scrypt$${salt.toString("hex")}$${scryptSync(code, salt, 32).toString("hex")}`;
}

export function verifyExitCode(code: string, stored: string): boolean {
  if (!isValidExitCode(code)) return false;
  const [scheme, saltHex, hashHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(code, Buffer.from(saltHex, "hex"), expected.length);
  return expected.length === 32 && timingSafeEqual(actual, expected);
}

export interface KioskConfig {
  url: string;
  prefix: string;
  /** Hash of the exit code (see hashExitCode). */
  exitCodeHash: string;
  /** Local time of the daily restart, `HH:MM`. */
  nightlyRestart: string;
  /** Set by IT through the machine config file: the app cannot turn it off. */
  managed: boolean;
}

export const DEFAULT_NIGHTLY_RESTART = "04:00";
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * The machine config file IT deploys (`/Library/Application Support/Loupe/config.json`,
 * `%PROGRAMDATA%\Loupe\config.json`):
 * `{ "kioskUrl": "https://loupe.ch/<org>/k/map/<map>", "exitCode": "2468", "nightlyRestart": "04:00" }`.
 * `exitCodeHash` may replace `exitCode`. Returns an error message for a broken file.
 */
export function parseMachineConfig(raw: unknown, origin: string): KioskConfig | { error: string } | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return { error: "The machine config is not a JSON object." };
  const config = raw as Record<string, unknown>;
  if (config.kioskUrl === undefined) return null;
  if (typeof config.kioskUrl !== "string") return { error: "kioskUrl must be a string." };
  const target = parseKioskUrl(config.kioskUrl, origin);
  if (!target) return { error: `kioskUrl is not a Loupe kiosk address on ${origin}.` };

  let exitCodeHash: string;
  if (typeof config.exitCodeHash === "string" && config.exitCodeHash.startsWith("scrypt$")) {
    exitCodeHash = config.exitCodeHash;
  } else if (typeof config.exitCode === "string" && isValidExitCode(config.exitCode)) {
    exitCodeHash = hashExitCode(config.exitCode);
  } else {
    return { error: "exitCode (4 to 8 digits, as a string) or exitCodeHash is required." };
  }

  const nightlyRestart = config.nightlyRestart ?? DEFAULT_NIGHTLY_RESTART;
  if (typeof nightlyRestart !== "string" || !TIME.test(nightlyRestart)) return { error: "nightlyRestart must be HH:MM." };
  return { ...target, exitCodeHash, nightlyRestart, managed: true };
}

/** Milliseconds from `now` to the next `HH:MM` local time (tomorrow if already past). */
export function msUntilDailyTime(time: string, now: Date): number {
  const match = TIME.exec(time) ?? TIME.exec(DEFAULT_NIGHTLY_RESTART)!;
  const next = new Date(now);
  next.setHours(Number(match[1]), Number(match[2]), 0, 0);
  if (next.getTime() <= now.getTime()) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** After this many wrong codes in a row, the exit prompt refuses for a minute. */
export const EXIT_ATTEMPTS_BEFORE_LOCK = 5;
export const EXIT_LOCK_MS = 60_000;
