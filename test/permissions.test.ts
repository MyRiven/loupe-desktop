import { describe, expect, it } from "vitest";
import { isPermissionAllowed } from "../src/main/policy/permissions";

const origin = "https://loupe.ch";
const fromLoupe = (permission: string, mediaTypes?: string[]) => ({
  permission,
  requestingUrl: "https://loupe.ch/riven/admin",
  mediaTypes,
});

describe("isPermissionAllowed", () => {
  it("gives the admin the clipboard, fullscreen and pointer lock", () => {
    for (const permission of ["clipboard-read", "clipboard-sanitized-write", "fullscreen", "pointerLock"]) {
      expect(isPermissionAllowed(fromLoupe(permission), origin, "staff")).toBe(true);
    }
  });

  it("gives the microphone for dictation, never the camera", () => {
    expect(isPermissionAllowed(fromLoupe("media", ["audio"]), origin, "staff")).toBe(true);
    expect(isPermissionAllowed(fromLoupe("media", ["video"]), origin, "staff")).toBe(false);
    expect(isPermissionAllowed(fromLoupe("media", ["audio", "video"]), origin, "staff")).toBe(false);
    expect(isPermissionAllowed(fromLoupe("media", []), origin, "staff")).toBe(false);
    expect(isPermissionAllowed(fromLoupe("media"), origin, "staff")).toBe(false);
  });

  it("refuses everything else, geolocation and notifications included", () => {
    for (const permission of ["geolocation", "notifications", "midi", "openExternal", "display-capture", "unknown"]) {
      expect(isPermissionAllowed(fromLoupe(permission), origin, "staff")).toBe(false);
    }
  });

  it("refuses any request from another origin, an embedded video for instance", () => {
    const fromYouTube = { permission: "fullscreen", requestingUrl: "https://www.youtube.com/embed/1" };
    expect(isPermissionAllowed(fromYouTube, origin, "staff")).toBe(false);
    expect(isPermissionAllowed({ permission: "fullscreen", requestingUrl: "" }, origin, "staff")).toBe(false);
  });

  it("gives a kiosk fullscreen only", () => {
    expect(isPermissionAllowed(fromLoupe("fullscreen"), origin, "kiosk")).toBe(true);
    expect(isPermissionAllowed(fromLoupe("clipboard-read"), origin, "kiosk")).toBe(false);
    expect(isPermissionAllowed(fromLoupe("media", ["audio"]), origin, "kiosk")).toBe(false);
  });
});
