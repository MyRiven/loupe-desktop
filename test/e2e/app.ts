// Launches the built app for a test, with its own data folder and the fake site's origin.
import { _electron as electron, type ElectronApplication } from "@playwright/test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Settings } from "../../src/main/settings";

export interface Launch {
  origin: string;
  userData?: string;
  machineConfig?: object;
}

export interface LaunchedApp {
  app: ElectronApplication;
  userData: string;
  /** Addresses the app handed to the default browser (shell.openExternal, stubbed). */
  external: () => Promise<string[]>;
  settings: () => Settings;
}

export async function launch({ origin, userData = mkdtempSync(join(tmpdir(), "loupe-desktop-e2e-")), machineConfig }: Launch): Promise<LaunchedApp> {
  const machineConfigPath = join(userData, "machine-config.json");
  if (machineConfig) writeFileSync(machineConfigPath, JSON.stringify(machineConfig));
  const app = await electron.launch({
    args: ["."],
    env: {
      ...process.env,
      LOUPE_DESKTOP_ORIGIN: origin,
      LOUPE_DESKTOP_USER_DATA: userData,
      LOUPE_DESKTOP_MACHINE_CONFIG: machineConfigPath,
      LOUPE_DESKTOP_KIOSK_WINDOWED: "1",
      LOUPE_DESKTOP_E2E: "1",
      LOUPE_DESKTOP_LOCALE: "en",
    },
  });
  // Never open the developer's real browser: record what would have been opened.
  await app
    .evaluate(({ shell }) => {
      const opened: string[] = [];
      (globalThis as unknown as { __opened: string[] }).__opened = opened;
      shell.openExternal = async (url: string) => void opened.push(url);
    })
    .catch(() => undefined); // An app that refuses to start has already quit.
  return {
    app,
    userData,
    external: () => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened),
    settings: () => {
      try {
        return JSON.parse(readFileSync(join(userData, "settings.json"), "utf8"));
      } catch {
        return {};
      }
    },
  };
}
