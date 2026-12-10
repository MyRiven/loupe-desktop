// Error reports of the app itself to Rustrak (errors.riven.sh, Sentry-compatible).
// The site already reports its own errors; this covers the shell: main-process exceptions
// and page or GPU process crashes. Off unless the build was given a DSN.
import * as Sentry from "@sentry/electron/main";
import { app } from "electron";
import { APP_VERSION, isDevelopment, SENTRY_DSN } from "./env";

let enabled = false;

export function startDiagnostics(): void {
  if (isDevelopment || !SENTRY_DSN) return;
  enabled = true;
  Sentry.init({
    dsn: SENTRY_DSN,
    release: `loupe-desktop@${APP_VERSION}`,
    environment: "production",
    // Rustrak takes events, not native minidumps: crashes are reported as events below.
    integrations: (defaults) => defaults.filter((integration) => !/minidump/i.test(integration.name)),
  });
}

export function reportProcessGone(kind: string, details: { reason: string; exitCode: number }): void {
  if (details.reason === "clean-exit") return;
  console.error(`${kind} process gone`, details);
  if (enabled) Sentry.captureMessage(`${kind} process gone: ${details.reason}`, { level: "error", extra: { ...details } });
}

export function installCrashReports(): void {
  app.on("child-process-gone", (_event, details) => reportProcessGone(details.type, details));
}
