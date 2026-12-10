// Regenerates the app icons from build/icon-mac.svg and build/icon-windows.svg (both drawn
// from loupe-app's public/icons/loupe-icon.svg). macOS only: it uses sips and iconutil.
// Output, committed: build/icon.icns (macOS), build/icon.ico (Windows), build/icon.png.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const build = new URL("../build/", import.meta.url).pathname;
const work = mkdtempSync(join(tmpdir(), "loupe-icons-"));

const rasterize = (svg, size, out) => {
  execFileSync("sips", ["-s", "format", "png", "-z", String(size), String(size), join(build, svg), "--out", out], { stdio: "ignore" });
  return out;
};

// macOS: an .iconset folder of the standard sizes, packed by iconutil.
const iconset = join(work, "icon.iconset");
execFileSync("mkdir", ["-p", iconset]);
for (const size of [16, 32, 128, 256, 512]) {
  rasterize("icon-mac.svg", size, join(iconset, `icon_${size}x${size}.png`));
  rasterize("icon-mac.svg", size * 2, join(iconset, `icon_${size}x${size}@2x.png`));
}
execFileSync("iconutil", ["-c", "icns", iconset, "-o", join(build, "icon.icns")]);
rasterize("icon-mac.svg", 1024, join(build, "icon.png"));

// Windows: an .ico holding PNG images (supported since Windows Vista).
const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map((size) => readFileSync(rasterize("icon-windows.svg", size, join(work, `win-${size}.png`))));
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((size, index) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size === 256 ? 0 : size, 0);
  entry.writeUInt8(size === 256 ? 0 : size, 1);
  entry.writeUInt8(0, 2);
  entry.writeUInt8(0, 3);
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(images[index].length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += images[index].length;
  return entry;
});
writeFileSync(join(build, "icon.ico"), Buffer.concat([header, ...entries, ...images]));

rmSync(work, { recursive: true, force: true });
console.log("Icons written to build/");
