// electron-builder config for the Windows install-and-update test (CI only): the release config,
// unsigned, with its update feed on a local server instead of GitHub Releases.
const base = require("../../electron-builder.config.cjs");
const { azureSignOptions: _unsigned, ...win } = base.win;

/** @type {import("electron-builder").Configuration} */
module.exports = {
  ...base,
  directories: { ...base.directories, output: process.env.LOUPE_DESKTOP_OUT ?? "out" },
  publish: [{ provider: "generic", url: "http://127.0.0.1:8765" }],
  win,
};
