import { describe, expect, it } from "vitest";
import { format, LOCALES, MESSAGES, pickLocale } from "../src/i18n/messages";
import { deepLinkFromArgv, deepLinkTarget } from "../src/main/policy/deep-link";

const origin = "https://loupe.ch";

describe("deepLinkTarget", () => {
  it("opens a Loupe page", () => {
    expect(deepLinkTarget("loupe://open?path=/riven/admin/events", origin)).toBe("https://loupe.ch/riven/admin/events");
    expect(deepLinkTarget("loupe://open?path=%2Friven%2Fadmin%3Ftab%3Ddraft", origin)).toBe("https://loupe.ch/riven/admin?tab=draft");
  });

  it("never leaves the Loupe origin", () => {
    for (const link of [
      "loupe://open?path=//evil.example/x",
      "loupe://open?path=https://evil.example/",
      "loupe://open?path=/\\evil.example",
      "loupe://open?path=riven/admin",
      "loupe://open",
      "loupe://other?path=/riven/admin",
      "https://loupe.ch/riven/admin",
      "nonsense",
    ]) {
      expect(deepLinkTarget(link, origin)).toBeNull();
    }
  });

  it("finds the link among Windows command-line arguments", () => {
    expect(deepLinkFromArgv(["Loupe.exe", "--flag", "loupe://open?path=/riven/admin"])).toBe("loupe://open?path=/riven/admin");
    expect(deepLinkFromArgv(["Loupe.exe"])).toBeNull();
  });
});

describe("messages", () => {
  it("has every string in the 7 languages, with the same placeholders", () => {
    const keys = Object.keys(MESSAGES.en).sort();
    for (const locale of LOCALES) {
      expect(Object.keys(MESSAGES[locale]).sort(), locale).toEqual(keys);
      for (const key of keys) {
        const text = MESSAGES[locale][key as keyof typeof MESSAGES.en];
        expect(text.trim(), `${locale}.${key}`).not.toBe("");
        const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
        expect(placeholders(text), `${locale}.${key}`).toEqual(placeholders(MESSAGES.en[key as keyof typeof MESSAGES.en]));
        // House rule for Loupe copy: no em dash.
        expect(text, `${locale}.${key}`).not.toContain("—");
      }
    }
  });

  it("follows the system language, else English", () => {
    expect(pickLocale(["fr-CH", "en-US"])).toBe("fr");
    expect(pickLocale(["pt-BR", "de-CH"])).toBe("de");
    expect(pickLocale(["lb-LU"])).toBe("lb");
    expect(pickLocale(["ja-JP"])).toBe("en");
    expect(pickLocale([])).toBe("en");
  });

  it("fills placeholders", () => {
    expect(format("{count} unread", { count: 3 })).toBe("3 unread");
    expect(format("{missing} stays", {})).toBe("{missing} stays");
  });
});
