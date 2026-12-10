// Bundles the main process and the preloads into single CommonJS files under dist/.
// No runtime dependency ships with the app: everything it needs is in these bundles.
import { build } from "esbuild";
import { readFile, rm } from "node:fs/promises";

const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const production = process.env.NODE_ENV === "production";

await rm(new URL("../dist", import.meta.url), { recursive: true, force: true });

const common = {
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  sourcemap: production ? false : "inline",
  minify: production,
  logLevel: "info",
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
};

await Promise.all([
  build({ ...common, entryPoints: ["src/main/index.ts"], outfile: "dist/main/index.cjs" }),
  // Sandboxed preloads: one file each, only `electron` may be required.
  build({ ...common, entryPoints: ["src/preload/staff.ts"], outfile: "dist/preload/staff.cjs" }),
]);
