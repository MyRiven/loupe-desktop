import { expect, test } from "@playwright/test";
import type { Server } from "node:http";
import { launch } from "./app";
import { version as packageVersion } from "../../package.json";
import { startFakeLoupe } from "./fake-loupe";

let origin: string;
let server: Server;

test.beforeAll(async () => {
  ({ origin, server } = await startFakeLoupe());
});
test.afterAll(() => server.close());

test("opens the login page with the desktop bridge, sandboxed", async () => {
  const { app } = await launch({ origin });
  const window = await app.firstWindow();
  await expect(window).toHaveTitle("Login");
  expect(window.url()).toBe(`${origin}/login`);
  const page = await window.evaluate(() => ({
    bridge: { ...(window as unknown as { loupeDesktop: Record<string, unknown> }).loupeDesktop, setBadgeCount: typeof (window as unknown as { loupeDesktop: { setBadgeCount: unknown } }).loupeDesktop.setBadgeCount },
    require: typeof (window as unknown as { require?: unknown }).require,
    process: typeof (window as unknown as { process?: unknown }).process,
    userAgent: navigator.userAgent,
  }));
  expect(page.bridge).toMatchObject({ mode: "staff", version: packageVersion, setBadgeCount: "function" });
  expect(page.require).toBe("undefined");
  expect(page.process).toBe("undefined");
  expect(page.userAgent).toMatch(new RegExp(`LoupeDesktop/${packageVersion.replaceAll(".", "\\.")}$`));
  await app.close();
});

test("keeps Loupe pages in the app and sends the rest to the browser", async () => {
  const { app, external } = await launch({ origin });
  const window = await app.firstWindow();
  await expect(window).toHaveTitle("Login");

  await window.locator("#external").dispatchEvent("click");
  await expect.poll(external).toEqual(["https://example.com/docs"]);
  await window.locator("#external-blank").dispatchEvent("click");
  await expect.poll(external).toEqual(["https://example.com/docs", "https://example.com/blank"]);
  expect(app.windows()).toHaveLength(1);

  await window.locator("#file").dispatchEvent("click");
  await window.waitForTimeout(500);
  expect(window.url()).toBe(`${origin}/login`);
  expect(await external()).toHaveLength(2);

  await window.locator("#admin").dispatchEvent("click");
  await expect(window).toHaveTitle("Dashboard");

  // A same-origin window.open becomes an app window; an external one goes to the browser.
  const [child] = await Promise.all([app.waitForEvent("window"), window.evaluate(() => globalThis.open("/riven/admin/events"))]);
  await expect(child).toHaveTitle("Events");
  await window.evaluate(() => globalThis.open("https://example.com/popup"));
  await expect.poll(external).toContain("https://example.com/popup");
  expect(app.windows()).toHaveLength(2);
  await app.close();
});

test("reopens the last admin page at the next launch", async () => {
  const first = await launch({ origin });
  const window = await first.app.firstWindow();
  await window.locator("#admin").dispatchEvent("click");
  await expect(window).toHaveTitle("Dashboard");
  await window.click("#events");
  await expect(window).toHaveTitle("Events");
  await first.app.close();
  expect(first.settings()).toMatchObject({ staff: { lastPath: "/riven/admin/events" } });

  const second = await launch({ origin, userData: first.userData });
  const reopened = await second.app.firstWindow();
  await expect(reopened).toHaveTitle("Events");
  await second.app.close();
});

test("reopens the window at its last size and place, and maximized", async () => {
  type Bounds = { x: number; y: number; width: number; height: number };
  const windowBounds = (app: Awaited<ReturnType<typeof launch>>["app"]) =>
    app.evaluate(({ BrowserWindow }) => {
      const [window] = BrowserWindow.getAllWindows();
      return { bounds: window!.getNormalBounds(), maximized: window!.isMaximized() };
    });

  const first = await launch({ origin });
  await first.app.firstWindow();
  const target = await first.app.evaluate(({ BrowserWindow, screen }) => {
    const area = screen.getPrimaryDisplay().workArea;
    const bounds = { x: area.x + 60, y: area.y + 40, width: 1000, height: 700 };
    BrowserWindow.getAllWindows()[0]!.setBounds(bounds);
    return bounds;
  });
  await expect.poll(() => first.settings()?.staff?.bounds as Bounds | undefined).toEqual(target);
  await first.app.close();

  const second = await launch({ origin, userData: first.userData });
  await second.app.firstWindow();
  expect(await windowBounds(second.app)).toEqual({ bounds: target, maximized: false });
  // CI runs on Linux under xvfb, where no window manager answers "maximize". The app ships
  // for macOS and Windows only, where this half runs.
  if (process.platform === "linux") {
    await second.app.close();
    return;
  }
  await second.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.maximize());
  await expect.poll(() => second.settings()?.staff?.maximized).toBe(true);
  await second.app.close();
  // The size before maximizing is kept, so un-maximizing goes back to it.
  expect(second.settings()?.staff?.bounds).toEqual(target);

  const third = await launch({ origin, userData: first.userData });
  await third.app.firstWindow();
  await expect.poll(async () => (await windowBounds(third.app)).maximized).toBe(true);
  expect((await windowBounds(third.app)).bounds).toEqual(target);
  await third.app.close();
});

test("asks before leaving a page with unsaved changes", async () => {
  const { app } = await launch({ origin });
  const window = await app.firstWindow();
  await window.locator("#admin").dispatchEvent("click");
  await expect(window).toHaveTitle("Dashboard");
  await window.click("#guard");

  // First answer "Stay", then "Leave" (the dialog's buttons are [Leave, Stay]).
  await app.evaluate(({ dialog }) => {
    const answers = [1, 0];
    (globalThis as unknown as { __asked: number }).__asked = 0;
    dialog.showMessageBoxSync = (() => {
      (globalThis as unknown as { __asked: number }).__asked += 1;
      return answers.shift() ?? 0;
    }) as typeof dialog.showMessageBoxSync;
  });
  // Playwright would wait for the refused navigation: read the page title directly.
  const title = () => window.evaluate(() => document.title).catch(() => "");
  await window.evaluate(() => void (location.href = "/riven/admin/events"));
  await window.waitForTimeout(800);
  expect(await title()).toBe("Dashboard");
  await window.evaluate(() => void (location.href = "/riven/admin/events"));
  await expect.poll(title).toBe("Events");
  expect(await app.evaluate(() => (globalThis as unknown as { __asked: number }).__asked)).toBe(2);
  await app.close();
});

test("sets up a kiosk from the File menu", async () => {
  const { app, settings } = await launch({ origin });
  await app.firstWindow();
  const [setup] = await Promise.all([
    app.waitForEvent("window"),
    app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById("configure-kiosk")?.click()),
  ]);
  await expect(setup.locator("h1")).toHaveText("Set up a kiosk");

  await setup.fill("#url", `${origin}/riven/admin`);
  await setup.fill("#code", "2468");
  await setup.fill("#confirm", "2468");
  await setup.click("#submit");
  await expect(setup.locator("#url-error")).toContainText("/k/map/");
  await expect(setup.locator("#url")).toHaveAttribute("aria-invalid", "true");

  await setup.fill("#url", `${origin}/riven/k/map/hall`);
  await setup.fill("#confirm", "1357");
  await setup.click("#submit");
  await expect(setup.locator("#confirm-error")).toHaveText("The two codes are different.");

  await setup.fill("#confirm", "2468");
  const closed = app.waitForEvent("close");
  await setup.click("#submit");
  await closed; // The app restarts into the kiosk (the tests make it just quit).
  const saved = settings() as { kiosk?: { url: string; exitCodeHash: string } };
  expect(saved.kiosk?.url).toBe(`${origin}/riven/k/map/hall`);
  expect(saved.kiosk?.exitCodeHash).toMatch(/^scrypt\$/);
  expect(JSON.stringify(saved)).not.toContain("2468");
});
