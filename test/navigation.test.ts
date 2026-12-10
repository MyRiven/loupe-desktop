import { describe, expect, it } from "vitest";
import { decideNavigation, decideWindowOpen } from "../src/main/policy/navigation";

const origin = "https://loupe.ch";

describe("decideNavigation", () => {
  it("keeps Loupe pages in the window", () => {
    expect(decideNavigation("https://loupe.ch/riven/admin/pages", origin)).toEqual({ kind: "internal" });
  });

  it("sends other sites to the default browser", () => {
    expect(decideNavigation("https://www.youtube.com/watch?v=1", origin)).toEqual({
      kind: "external",
      url: "https://www.youtube.com/watch?v=1",
    });
  });

  it("sends a library's own domain to the browser: the admin never lives there", () => {
    expect(decideNavigation("https://bibliotheque.sierre.ch/agenda", origin).kind).toBe("external");
  });

  it("treats another Loupe host as external, not as the app", () => {
    expect(decideNavigation("https://staging.loupe.ch/riven/admin", origin).kind).toBe("external");
    expect(decideNavigation("https://api.loupe.ch/api/manager/files/1?download=1", origin).kind).toBe("external");
    expect(decideNavigation("http://loupe.ch/riven/admin", origin).kind).toBe("external");
  });

  it("hands mail and phone links to the system", () => {
    expect(decideNavigation("mailto:hello@riven.ch", origin).kind).toBe("external");
    expect(decideNavigation("tel:+41270000000", origin).kind).toBe("external");
  });

  it("blocks schemes that could run code or read files", () => {
    for (const url of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,hi", "loupe://open", "not a url"]) {
      expect(decideNavigation(url, origin)).toEqual({ kind: "blocked" });
    }
  });

  it("does not take a look-alike host for the app", () => {
    expect(decideNavigation("https://loupe.ch.evil.example/riven/admin", origin).kind).toBe("external");
    expect(decideNavigation("https://loupe.ch@evil.example/", origin).kind).toBe("external");
  });

  it("works against a local development server", () => {
    expect(decideNavigation("http://localhost:3001/riven/admin", "http://localhost:3001")).toEqual({ kind: "internal" });
    expect(decideNavigation("http://localhost:5904/api", "http://localhost:3001").kind).toBe("external");
  });
});

describe("decideWindowOpen", () => {
  it("allows the blank window the check-in print writes into", () => {
    expect(decideWindowOpen("", origin)).toEqual({ kind: "blank" });
    expect(decideWindowOpen("about:blank", origin)).toEqual({ kind: "blank" });
  });

  it("opens same-origin links in an app window and the rest outside", () => {
    expect(decideWindowOpen("https://loupe.ch/riven/agenda", origin)).toEqual({ kind: "internal" });
    expect(decideWindowOpen("https://vimeo.com/1", origin).kind).toBe("external");
    expect(decideWindowOpen("about:srcdoc", origin)).toEqual({ kind: "blocked" });
  });
});
