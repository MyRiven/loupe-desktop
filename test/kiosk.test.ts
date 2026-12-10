import { describe, expect, it } from "vitest";
import {
  hashExitCode,
  isKioskBlockedKey,
  isKioskExitShortcut,
  isKioskNavigationAllowed,
  isValidExitCode,
  msUntilDailyTime,
  parseKioskUrl,
  parseMachineConfig,
  verifyExitCode,
  type KeyInput,
} from "../src/main/policy/kiosk";

const origin = "https://loupe.ch";

describe("parseKioskUrl", () => {
  it("accepts the kiosk address the admin shows", () => {
    expect(parseKioskUrl(" https://loupe.ch/riven/k/map/rez-de-chaussee ", origin)).toEqual({
      url: "https://loupe.ch/riven/k/map/rez-de-chaussee",
      prefix: "/riven/k/",
    });
    expect(parseKioskUrl("https://loupe.ch/riven/k/map/hall/?lang=de#x", origin)?.url).toBe("https://loupe.ch/riven/k/map/hall/?lang=de");
  });

  it("refuses other pages, other hosts and other schemes", () => {
    for (const input of [
      "https://loupe.ch/riven/admin",
      "https://loupe.ch/riven/map/hall",
      "https://loupe.ch/riven/k/map/",
      "https://loupe.ch/riven/k/map/hall/extra",
      "https://staging.loupe.ch/riven/k/map/hall",
      "https://bibliotheque.example/riven/k/map/hall",
      "file:///riven/k/map/hall",
      "riven/k/map/hall",
    ]) {
      expect(parseKioskUrl(input, origin)).toBeNull();
    }
  });
});

describe("isKioskNavigationAllowed", () => {
  it("keeps the kiosk inside its organization's kiosk pages", () => {
    expect(isKioskNavigationAllowed("https://loupe.ch/riven/k/map/hall", origin, "/riven/k/")).toBe(true);
    expect(isKioskNavigationAllowed("https://loupe.ch/riven/k/map/etage-1?x=1", origin, "/riven/k/")).toBe(true);
    expect(isKioskNavigationAllowed("https://loupe.ch/riven/admin", origin, "/riven/k/")).toBe(false);
    expect(isKioskNavigationAllowed("https://loupe.ch/other/k/map/hall", origin, "/riven/k/")).toBe(false);
    expect(isKioskNavigationAllowed("https://loupe.ch/login", origin, "/riven/k/")).toBe(false);
    expect(isKioskNavigationAllowed("https://www.youtube.com/", origin, "/riven/k/")).toBe(false);
  });
});

const key = (k: string, mods: Partial<KeyInput> = {}): KeyInput => ({
  type: "keyDown",
  key: k,
  code: /^[a-z]$/i.test(k) ? `Key${k.toUpperCase()}` : k,
  control: false,
  meta: false,
  alt: false,
  shift: false,
  ...mods,
});

describe("kiosk keys", () => {
  it("recognises the exit shortcut on each platform", () => {
    expect(isKioskExitShortcut(key("L", { meta: true, alt: true, shift: true }), "darwin")).toBe(true);
    // What a Mac really reports for Cmd+Option+Shift+L.
    expect(isKioskExitShortcut({ ...key("Ò", { meta: true, alt: true, shift: true }), code: "KeyL" }, "darwin")).toBe(true);
    expect(isKioskExitShortcut(key("L", { control: true, alt: true, shift: true }), "win32")).toBe(true);
    expect(isKioskExitShortcut(key("L", { control: true, alt: true, shift: true }), "darwin")).toBe(false);
    expect(isKioskExitShortcut(key("l", { meta: true, alt: true }), "darwin")).toBe(false);
    expect(isKioskExitShortcut({ ...key("L", { meta: true, alt: true, shift: true }), type: "keyUp" }, "darwin")).toBe(false);
  });

  it("swallows reload, zoom, print, devtools and window keys", () => {
    expect(isKioskBlockedKey(key("F5"), "win32")).toBe(true);
    expect(isKioskBlockedKey(key("F12"), "win32")).toBe(true);
    expect(isKioskBlockedKey(key("r", { control: true }), "win32")).toBe(true);
    expect(isKioskBlockedKey(key("=", { meta: true }), "darwin")).toBe(true);
    expect(isKioskBlockedKey(key("p", { meta: true }), "darwin")).toBe(true);
    expect(isKioskBlockedKey(key("ArrowLeft", { alt: true }), "win32")).toBe(true);
    expect(isKioskBlockedKey({ ...key("ˆ", { meta: true, alt: true }), code: "KeyI" }, "darwin")).toBe(true);
  });

  it("lets visitors type in the map search", () => {
    for (const k of ["a", "R", "é", "Backspace", "Enter", "ArrowDown", "Escape", " "]) {
      expect(isKioskBlockedKey(key(k), "darwin")).toBe(false);
    }
    expect(isKioskBlockedKey(key("A", { shift: true }), "win32")).toBe(false);
    // Ctrl on a Mac is not the command key.
    expect(isKioskBlockedKey(key("r", { control: true }), "darwin")).toBe(false);
  });
});

describe("exit code", () => {
  it("accepts 4 to 8 digits only", () => {
    expect(isValidExitCode("2468")).toBe(true);
    expect(isValidExitCode("12345678")).toBe(true);
    for (const code of ["123", "123456789", "12a4", "", " 1234"]) expect(isValidExitCode(code)).toBe(false);
  });

  it("keeps a salted hash, never the code, and verifies it", () => {
    const stored = hashExitCode("2468");
    expect(stored).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(stored).not.toContain("2468");
    expect(verifyExitCode("2468", stored)).toBe(true);
    expect(verifyExitCode("2469", stored)).toBe(false);
    expect(verifyExitCode("abcd", stored)).toBe(false);
    expect(verifyExitCode("2468", "plain$2468")).toBe(false);
    expect(hashExitCode("2468")).not.toBe(stored);
  });
});

describe("parseMachineConfig", () => {
  it("reads an IT-managed kiosk", () => {
    const config = parseMachineConfig({ kioskUrl: "https://loupe.ch/riven/k/map/hall", exitCode: "2468" }, origin);
    expect(config).toMatchObject({ url: "https://loupe.ch/riven/k/map/hall", prefix: "/riven/k/", nightlyRestart: "04:00", managed: true });
    expect(config && "exitCodeHash" in config && verifyExitCode("2468", config.exitCodeHash)).toBe(true);
  });

  it("takes a ready-made hash and a restart time", () => {
    const exitCodeHash = hashExitCode("1357");
    expect(parseMachineConfig({ kioskUrl: "https://loupe.ch/riven/k/map/hall", exitCodeHash, nightlyRestart: "05:30" }, origin)).toMatchObject({
      exitCodeHash,
      nightlyRestart: "05:30",
    });
  });

  it("ignores a file without a kiosk and explains a broken one", () => {
    expect(parseMachineConfig(null, origin)).toBeNull();
    expect(parseMachineConfig({}, origin)).toBeNull();
    expect(parseMachineConfig([], origin)).toHaveProperty("error");
    expect(parseMachineConfig({ kioskUrl: "https://loupe.ch/riven/admin", exitCode: "2468" }, origin)).toHaveProperty("error");
    expect(parseMachineConfig({ kioskUrl: "https://loupe.ch/riven/k/map/hall" }, origin)).toHaveProperty("error");
    expect(parseMachineConfig({ kioskUrl: "https://loupe.ch/riven/k/map/hall", exitCode: 2468 }, origin)).toHaveProperty("error");
    expect(parseMachineConfig({ kioskUrl: "https://loupe.ch/riven/k/map/hall", exitCode: "2468", nightlyRestart: "25:00" }, origin)).toHaveProperty("error");
  });
});

describe("msUntilDailyTime", () => {
  it("counts to tonight or to tomorrow", () => {
    const now = new Date(2026, 11, 10, 22, 0, 0);
    expect(msUntilDailyTime("23:30", now)).toBe(90 * 60_000);
    expect(msUntilDailyTime("04:00", now)).toBe(6 * 3_600_000);
    expect(msUntilDailyTime("22:00", now)).toBe(24 * 3_600_000);
  });
});
