// Bundles the main process, the preloads and the app's own pages into dist/.
// No runtime dependency ships with the app: everything it needs is in these bundles.
import { build } from "esbuild";
import { cp, readFile, rm } from "node:fs/promises";

const root = new URL("..", import.meta.url);
const pkg = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
// `--production` rather than NODE_ENV=production: pnpm runs scripts through cmd on Windows.
const production = process.argv.includes("--production") || process.env.NODE_ENV === "production";

await rm(new URL("dist", root), { recursive: true, force: true });

const define = {
  __APP_VERSION__: JSON.stringify(pkg.version),
  // Rustrak project of the desktop app; empty means no error reports.
  __SENTRY_DSN__: JSON.stringify(process.env.LOUPE_DESKTOP_SENTRY_DSN ?? ""),
};

const node = {
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  sourcemap: production ? false : "inline",
  minify: production,
  logLevel: "warning",
  define,
};

await Promise.all([
  build({ ...node, entryPoints: ["src/main/index.ts"], outfile: "dist/main/index.cjs" }),
  // Sandboxed preloads: one file each, only `electron` may be required.
  ...["staff", "kiosk", "local"].map((name) =>
    build({ ...node, entryPoints: [`src/preload/${name}.ts`], outfile: `dist/preload/${name}.cjs` }),
  ),
  // The app's own pages: plain browser scripts.
  build({
    bundle: true,
    platform: "browser",
    format: "iife",
    target: "chrome140",
    sourcemap: production ? false : "inline",
    minify: production,
    logLevel: "warning",
    entryPoints: ["src/renderer/kiosk-setup.ts", "src/renderer/kiosk-exit.ts"],
    outdir: "dist/renderer",
  }),
]);

for (const file of ["kiosk-setup.html", "kiosk-exit.html", "local.css"]) {
  await cp(new URL(`src/renderer/${file}`, root), new URL(`dist/renderer/${file}`, root));
}
console.log(`Built Loupe desktop ${pkg.version}${production ? " (production)" : ""}`);
