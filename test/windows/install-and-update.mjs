// Windows install-and-update test, run by CI on a GitHub Windows machine (see ci.yml).
// Needs out/1.0.0/Loupe-Setup.exe and out/1.0.1/{Loupe-Setup.exe,latest.yml}, built unsigned by
// test/windows/builder.cjs with the update feed at http://127.0.0.1:8765.
//
// 1. installs 1.0.0 silently, as IT would (`/S`);
// 2. starts it: the staff window must load https://loupe.ch with the desktop bridge;
// 3. serves 1.0.1 as the update; the app downloads it and asks to restart ("Restart now" answered);
// 4. the installed app must become 1.0.1 and start again.
import { _electron } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const out = join(root, "out");
const log = [];
const step = (message) => {
  log.push(`[${new Date().toISOString()}] ${message}`);
  console.log(message);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(what, check, timeoutMs) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(1000);
  }
}

function installedExe() {
  const programs = join(process.env.LOCALAPPDATA ?? "", "Programs");
  if (!existsSync(programs)) return null;
  for (const name of readdirSync(programs)) {
    const exe = join(programs, name, "Loupe.exe");
    if (existsSync(exe)) return exe;
  }
  return null;
}

function productVersion(exe) {
  return execFileSync("powershell", ["-NoProfile", "-Command", `(Get-Item '${exe}').VersionInfo.ProductVersion`], {
    encoding: "utf8",
  }).trim();
}

/** The feed holds every request until `open()`: the update must not land before the test answers the prompt. */
function serveFeed(dir) {
  let open;
  const opened = new Promise((resolve) => (open = resolve));
  const server = createServer(async (request, response) => {
    await opened;
    const file = join(dir, decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname));
    step(`feed: ${request.method} ${request.url}`);
    if (!file.startsWith(dir) || !existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-length": statSync(file).size });
    createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => server.listen(8765, "127.0.0.1", () => resolve({ server, open })));
}

let app;
let feed;
try {
  step("Installing 1.0.0 silently");
  execFileSync(join(out, "1.0.0", "Loupe-Setup.exe"), ["/S"], { stdio: "inherit" });
  const exe = await waitFor("the installed Loupe.exe", installedExe, 60_000);
  const installed = productVersion(exe);
  step(`Installed ${exe}, version ${installed}`);
  if (!installed.startsWith("1.0.0")) throw new Error(`Expected 1.0.0, got ${installed}`);

  feed = await serveFeed(join(out, "1.0.1"));

  step("Starting the installed app");
  app = await _electron.launch({ executablePath: exe });
  app.process().stdout?.on("data", (data) => log.push(String(data).trimEnd()));
  app.process().stderr?.on("data", (data) => log.push(String(data).trimEnd()));
  // Answer the restart prompt as a user would ("Restart now").
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
  });
  const page = await app.firstWindow();
  await page.waitForLoadState("domcontentloaded");
  const url = page.url();
  const mode = await page.evaluate(() => window.loupeDesktop?.mode ?? null);
  step(`Window: ${url}, bridge mode ${mode}`);
  if (!url.startsWith("https://loupe.ch/")) throw new Error(`Expected https://loupe.ch, got ${url}`);
  if (mode !== "staff") throw new Error(`Expected the staff bridge, got ${mode}`);
  feed.open();

  step("Waiting for the update to download and the app to quit to install it");
  const exited = new Promise((resolve) => app.process().once("exit", resolve));
  await Promise.race([exited, sleep(180_000).then(() => Promise.reject(new Error("The app never quit to install the update")))]);
  app = undefined;

  const updated = await waitFor(
    "version 1.0.1 on disk",
    () => {
      const version = existsSync(exe) ? productVersion(exe) : "";
      return version.startsWith("1.0.1") ? version : null;
    },
    180_000,
  );
  step(`Updated: ${exe} is now ${updated}`);
  // "Restart now" brings the app back once installed.
  await waitFor(
    "the updated app to start again",
    () => execFileSync("tasklist", ["/FI", "IMAGENAME eq Loupe.exe"], { encoding: "utf8" }).includes("Loupe.exe"),
    60_000,
  );
  step("The updated app is running again");
} catch (error) {
  step(`FAILED: ${error instanceof Error ? error.stack : error}`);
  process.exitCode = 1;
} finally {
  await app?.close().catch(() => undefined);
  feed?.server.close();
  try {
    execFileSync("taskkill", ["/IM", "Loupe.exe", "/F"], { stdio: "ignore" });
  } catch {
    // Not running.
  }
  writeFileSync(join(out, "install-and-update.log"), `${log.join("\n")}\n`);
}
