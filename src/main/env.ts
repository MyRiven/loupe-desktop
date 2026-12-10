// What this run of the app is: packaged or from the sources, which origin, which folders.
import { app } from "electron";
import { join } from "node:path";
import { resolveOrigin } from "./policy/config";

declare const __APP_VERSION__: string;
declare const __SENTRY_DSN__: string;

export const APP_VERSION = __APP_VERSION__;
export const SENTRY_DSN = __SENTRY_DSN__;

export const isDevelopment = !app.isPackaged;

/** The only Loupe origin this run loads (production when packaged). */
export const origin = resolveOrigin(process.env.LOUPE_DESKTOP_ORIGIN, app.isPackaged);

/** Development-only overrides, ignored by a packaged app (used by the end-to-end tests). */
export const devOverride = (name: string): string | undefined => (isDevelopment ? process.env[name] || undefined : undefined);

/**
 * A development build keeps its data apart from the installed app; the end-to-end tests
 * give each run a throwaway folder. Must run before `app` is ready.
 */
export function configureUserData(): void {
  const override = devOverride("LOUPE_DESKTOP_USER_DATA");
  if (override) app.setPath("userData", override);
  else if (isDevelopment) app.setPath("userData", `${app.getPath("userData")}-dev`);
}

/** A development build driven by the end-to-end tests: no relaunch, no blocking error box. */
export const isEndToEndTest = devOverride("LOUPE_DESKTOP_E2E") === "1";

/** The kiosk config file IT deploys for every user of the machine. */
export function machineConfigPath(): string {
  const override = devOverride("LOUPE_DESKTOP_MACHINE_CONFIG");
  if (override) return override;
  switch (process.platform) {
    case "win32":
      return join(process.env.PROGRAMDATA ?? "C:\\ProgramData", "Loupe", "config.json");
    case "darwin":
      return "/Library/Application Support/Loupe/config.json";
    default:
      return "/etc/loupe/config.json";
  }
}

/**
 * Restarts the app (kiosk set up or turned off, nightly restart, repeated GPU crash). The
 * end-to-end tests ask a development build to quit instead, so no stray app is left behind.
 */
export function restartApp(): void {
  if (!isEndToEndTest) app.relaunch();
  app.exit(0);
}

/** Bundled files (preloads, local pages), next to the main bundle in dist/. */
export const distPath = (...parts: string[]): string => join(__dirname, "..", ...parts);
