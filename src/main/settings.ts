// Settings kept between launches, in a JSON file of the app's user data folder.
import { app } from "electron";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Rectangle } from "./policy/config";

export interface Settings {
  staff?: {
    /** Last staff page, path only, relative to the environment's origin. */
    lastPath?: string;
    bounds?: Rectangle;
    maximized?: boolean;
  };
  /** A kiosk set up from the app (File › Set Up as Kiosk). A machine config file wins over it. */
  kiosk?: {
    url: string;
    exitCodeHash: string;
    nightlyRestart?: string;
  };
}

const file = () => join(app.getPath("userData"), "settings.json");

let cache: Settings | null = null;
let pending: NodeJS.Timeout | null = null;

export function readSettings(): Settings {
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(readFileSync(file(), "utf8"));
    cache = parsed && typeof parsed === "object" ? (parsed as Settings) : {};
  } catch {
    cache = {};
  }
  return cache;
}

function flush(): void {
  pending = null;
  const path = file();
  mkdirSync(dirname(path), { recursive: true });
  // Write then rename: a crash mid-write never leaves a truncated file.
  writeFileSync(`${path}.tmp`, JSON.stringify(readSettings(), null, 2));
  renameSync(`${path}.tmp`, path);
}

/** Changes the settings and saves them shortly after (navigation fires in bursts). */
export function updateSettings(change: (settings: Settings) => void, immediately = false): void {
  change(readSettings());
  if (pending) clearTimeout(pending);
  if (immediately) flush();
  else pending = setTimeout(flush, 500);
}

/** Saves what is still waiting, before the app quits. */
export function flushSettings(): void {
  if (pending) {
    clearTimeout(pending);
    flush();
  }
}
