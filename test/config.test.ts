import { describe, expect, it } from "vitest";
import { badgeCount, PRODUCTION_ORIGIN, resolveOrigin, restorablePath, startUrl, visibleBounds } from "../src/main/policy/config";

describe("resolveOrigin", () => {
  it("pins a packaged app to production, whatever the environment says", () => {
    expect(resolveOrigin("http://localhost:3001", true)).toBe(PRODUCTION_ORIGIN);
    expect(resolveOrigin("https://evil.example", true)).toBe(PRODUCTION_ORIGIN);
  });

  it("lets a development build use staging or a local server", () => {
    expect(resolveOrigin(undefined, false)).toBe(PRODUCTION_ORIGIN);
    expect(resolveOrigin("https://staging.loupe.ch/", false)).toBe("https://staging.loupe.ch");
    expect(resolveOrigin("http://localhost:3001", false)).toBe("http://localhost:3001");
    expect(resolveOrigin("http://127.0.0.1:3001/x", false)).toBe("http://127.0.0.1:3001");
  });

  it("refuses any other origin, even in development", () => {
    expect(() => resolveOrigin("https://evil.example", false)).toThrow(/LOUPE_DESKTOP_ORIGIN/);
    expect(() => resolveOrigin("http://staging.loupe.ch", false)).toThrow();
    expect(() => resolveOrigin("https://localhost:3001", false)).toThrow();
    expect(() => resolveOrigin("nonsense", false)).toThrow();
  });
});

describe("restorablePath and startUrl", () => {
  const origin = "https://loupe.ch";

  it("remembers staff pages with their query and hash", () => {
    expect(restorablePath("https://loupe.ch/riven/admin/pages?tab=draft#top", origin)).toBe("/riven/admin/pages?tab=draft#top");
    expect(restorablePath("https://loupe.ch/riven/admin", origin)).toBe("/riven/admin");
    expect(restorablePath("https://loupe.ch/superadmin/crm", origin)).toBe("/superadmin/crm");
  });

  it("forgets public pages, the login page and other origins", () => {
    expect(restorablePath("https://loupe.ch/riven", origin)).toBeNull();
    expect(restorablePath("https://loupe.ch/login", origin)).toBeNull();
    expect(restorablePath("https://loupe.ch/riven/administration", origin)).toBeNull();
    expect(restorablePath("https://staging.loupe.ch/riven/admin", origin)).toBeNull();
  });

  it("opens the last staff page, or the login page", () => {
    expect(startUrl(origin, "/riven/admin/events")).toBe("https://loupe.ch/riven/admin/events");
    expect(startUrl(origin, undefined)).toBe("https://loupe.ch/login");
    expect(startUrl(origin, "/riven")).toBe("https://loupe.ch/login");
    // A tampered settings file cannot send the window to another host.
    expect(startUrl(origin, "@evil.example/riven/admin")).toBe("https://loupe.ch/login");
    expect(startUrl(origin, "//evil.example/riven/admin")).toBe("https://loupe.ch/login");
  });
});

describe("visibleBounds", () => {
  const screens = [{ x: 0, y: 0, width: 1920, height: 1080 }];

  it("keeps bounds that are on a screen", () => {
    expect(visibleBounds({ x: 100, y: 100, width: 1200, height: 800 }, screens)).toEqual({ x: 100, y: 100, width: 1200, height: 800 });
  });

  it("drops bounds left on an unplugged monitor", () => {
    expect(visibleBounds({ x: 2500, y: 100, width: 1200, height: 800 }, screens)).toBeUndefined();
    expect(visibleBounds({ x: 100, y: -500, width: 1200, height: 800 }, screens)).toBeUndefined();
  });

  it("raises a window smaller than the minimum", () => {
    expect(visibleBounds({ x: 10, y: 10, width: 200, height: 100 }, screens)).toEqual({ x: 10, y: 10, width: 800, height: 600 });
  });

  it("ignores missing or broken values", () => {
    expect(visibleBounds(undefined, screens)).toBeUndefined();
    expect(visibleBounds({ x: Number.NaN, y: 0, width: 800, height: 600 }, screens)).toBeUndefined();
  });
});

describe("badgeCount", () => {
  it("accepts whole counts and caps them", () => {
    expect(badgeCount(0)).toBe(0);
    expect(badgeCount(12)).toBe(12);
    expect(badgeCount(123456)).toBe(9999);
  });

  it("rejects anything else", () => {
    for (const value of [-1, 1.5, Number.NaN, "3", null, undefined, {}]) expect(badgeCount(value)).toBeNull();
  });
});
