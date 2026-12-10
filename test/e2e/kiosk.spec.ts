import { expect, test, type Page } from "@playwright/test";
import type { Server } from "node:http";
import { launch } from "./app";
import { startFakeLoupe } from "./fake-loupe";

let origin: string;
let server: Server;

test.beforeAll(async () => {
  ({ origin, server } = await startFakeLoupe());
});
test.afterAll(() => server.close());

const machineConfig = () => ({ kioskUrl: `${origin}/riven/k/map/hall`, exitCode: "2468" });
const command = process.platform === "darwin" ? "meta" : "control";

/**
 * Presses keys through Electron itself: the app's keyboard filter (before-input-event) sees
 * them as it sees a real keyboard, which Playwright's simulated keys bypass.
 */
const press = (app: Awaited<ReturnType<typeof launch>>["app"], keyCode: string, modifiers: string[] = []) =>
  app.evaluate(
    ({ webContents }, { keyCode, modifiers }) => {
      const kiosk = webContents.getAllWebContents().find((contents) => contents.getURL().includes("/k/map/"));
      kiosk?.sendInputEvent({ type: "keyDown", keyCode, modifiers: modifiers as Electron.InputEvent["modifiers"] });
      kiosk?.sendInputEvent({ type: "keyUp", keyCode, modifiers: modifiers as Electron.InputEvent["modifiers"] });
    },
    { keyCode, modifiers },
  );
const pressExitShortcut = (app: Awaited<ReturnType<typeof launch>>["app"]) => press(app, "L", [command, "alt", "shift"]);
const title = (window: Page) => window.evaluate(() => document.title).catch(() => "");

const kioskWindow = async (app: Awaited<ReturnType<typeof launch>>["app"]): Promise<Page> => {
  const window = await app.firstWindow();
  await expect(window).toHaveTitle("Kiosk hall");
  return window;
};

test("shows the configured map with the kiosk bridge", async () => {
  const { app } = await launch({ origin, machineConfig: machineConfig() });
  const window = await kioskWindow(app);
  const mode = await window.evaluate(() => (window as unknown as { loupeDesktop: { mode: string } }).loupeDesktop.mode);
  expect(mode).toBe("kiosk");
  await app.evaluate(({ app: electronApp }) => electronApp.exit(0)).catch(() => undefined);
});

test("never leaves the organization's kiosk pages", async () => {
  const { app, external } = await launch({ origin, machineConfig: machineConfig() });
  const window = await kioskWindow(app);

  await window.locator("#admin").dispatchEvent("click");
  await window.waitForTimeout(500);
  expect(await title(window)).toBe("Kiosk hall");

  await window.locator("#external").dispatchEvent("click");
  await window.evaluate(() => globalThis.open("https://example.com/popup"));
  await window.evaluate(() => globalThis.open("/riven/k/map/etage"));
  await window.waitForTimeout(500);
  expect(await external()).toEqual([]);
  expect(app.windows()).toHaveLength(1);

  // A client-side route out of the kiosk sends it back home.
  await window.locator("#push").dispatchEvent("click");
  await expect.poll(() => window.url()).toBe(`${origin}/riven/k/map/hall`);

  await window.click("#floor");
  await expect.poll(() => title(window)).toBe("Kiosk floor");
  await app.evaluate(({ app: electronApp }) => electronApp.exit(0)).catch(() => undefined);
});

test("refuses to close without the exit code, then quits with it", async () => {
  const { app } = await launch({ origin, machineConfig: machineConfig() });
  const window = await kioskWindow(app);

  // Closing the window or quitting is refused.
  await app.evaluate(({ BrowserWindow, app: electronApp }) => {
    BrowserWindow.getAllWindows()[0]?.close();
    electronApp.quit();
  });
  await window.waitForTimeout(500);
  await expect(window).toHaveTitle("Kiosk hall");

  // Visitors can type in the search; reload and zoom keys do nothing.
  await window.click("#search");
  await window.keyboard.type("roman");
  await expect(window.locator("#search")).toHaveValue("roman");
  await window.evaluate(() => ((globalThis as unknown as { __stillHere: boolean }).__stillHere = true));
  await press(app, "R", [command]);
  await press(app, "F5");
  await press(app, "=", [command]);
  await window.waitForTimeout(800);
  expect(await window.evaluate(() => (globalThis as unknown as { __stillHere?: boolean }).__stillHere)).toBe(true);
  expect(await app.evaluate(({ webContents }) => webContents.getAllWebContents().map((contents) => contents.getZoomLevel()))).toEqual([0]);

  const [prompt] = await Promise.all([app.waitForEvent("window"), pressExitShortcut(app)]);
  await expect(prompt.locator("h1")).toHaveText("Leave the kiosk");
  await prompt.fill("#code", "1111");
  await prompt.press("#code", "Enter");
  await expect(prompt.locator("#code-error")).toHaveText("Wrong code.");

  await prompt.fill("#code", "2468");
  await prompt.press("#code", "Enter");
  // Set up by IT: it can be quit, not turned off.
  await expect(prompt.locator("#quit")).toBeVisible();
  await expect(prompt.locator("#disable")).toBeHidden();
  await expect(prompt.locator("#managed")).toBeVisible();

  const closed = app.waitForEvent("close");
  await prompt.click("#quit");
  await closed;
});

test("a kiosk set up in the app can be turned off with its code", async () => {
  const first = await launch({ origin });
  await first.app.firstWindow();
  await first.app.close();
  // As saved by the setup page (see staff.spec.ts).
  const { hashExitCode } = await import("../../src/main/policy/kiosk");
  const { writeFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  writeFileSync(
    join(first.userData, "settings.json"),
    JSON.stringify({ kiosk: { url: `${origin}/riven/k/map/hall`, exitCodeHash: hashExitCode("1357") } }),
  );

  const { app, settings } = await launch({ origin, userData: first.userData });
  await kioskWindow(app);
  const [prompt] = await Promise.all([app.waitForEvent("window"), pressExitShortcut(app)]);
  await prompt.fill("#code", "1357");
  await prompt.press("#code", "Enter");
  await expect(prompt.locator("#disable")).toBeVisible();
  const closed = app.waitForEvent("close");
  await prompt.click("#disable");
  await closed;
  expect(settings()).not.toHaveProperty("kiosk");
});

test("refuses a broken machine config instead of starting the staff app", async () => {
  const { app } = await launch({ origin, machineConfig: { kioskUrl: `${origin}/riven/admin`, exitCode: "2468" } });
  // It exits with an error (a development build logs it instead of showing a box).
  await app.waitForEvent("close");
});
