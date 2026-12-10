// `loupe://open?path=/<organization>/admin/...` opens a Loupe page in the app.
// Pure: no Electron import, unit-tested.

export const PROTOCOL = "loupe";

/** The same-origin address a deep link opens, or null for anything malformed or foreign. */
export function deepLinkTarget(link: string, origin: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== `${PROTOCOL}:` || url.hostname !== "open") return null;
  const path = url.searchParams.get("path");
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return null;
  let target: URL;
  try {
    target = new URL(path, origin);
  } catch {
    return null;
  }
  return target.origin === origin ? target.href : null;
}

/** On Windows the link arrives as a command-line argument. */
export function deepLinkFromArgv(argv: readonly string[]): string | null {
  return argv.find((arg) => arg.startsWith(`${PROTOCOL}://`)) ?? null;
}
