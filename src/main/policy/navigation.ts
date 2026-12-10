// Where a page loaded in a Loupe window may go. Pure: no Electron import, unit-tested.
//
// The app only ever shows the Loupe origin of its environment (https://loupe.ch in
// production). Anything else opens in the user's default browser, or nowhere.

/** Schemes handed to the operating system (default browser, mail client, phone). */
const EXTERNAL_SCHEMES = new Set(["https:", "http:", "mailto:", "tel:"]);

export type NavigationDecision =
  /** Stays in the window: same origin as the app. */
  | { kind: "internal" }
  /** Opens in the default browser or the matching app (mail, phone). */
  | { kind: "external"; url: string }
  /** Goes nowhere: unknown scheme, file:, javascript:, malformed address. */
  | { kind: "blocked" };

export type WindowOpenDecision =
  | NavigationDecision
  /** `window.open("", …)` or about:blank: a same-origin scratch window (check-in printing). */
  | { kind: "blank" };

const parse = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

/** A top-level navigation of a Loupe window (link click, `location` change, server redirect). */
export function decideNavigation(url: string, origin: string): NavigationDecision {
  const target = parse(url);
  if (!target) return { kind: "blocked" };
  if (target.origin === origin) return { kind: "internal" };
  if (EXTERNAL_SCHEMES.has(target.protocol)) return { kind: "external", url: target.href };
  return { kind: "blocked" };
}

/** A `window.open` or `target="_blank"` link of a Loupe window. */
export function decideWindowOpen(url: string, origin: string): WindowOpenDecision {
  if (url === "" || url === "about:blank") return { kind: "blank" };
  return decideNavigation(url, origin);
}
