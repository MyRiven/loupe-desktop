// Installers and update feed (electron-builder). See docs/releasing.md.
//
// macOS: universal app (Apple Silicon + Intel), Developer ID signed, notarized; a .dmg to
// install and a .zip for automatic updates.
// Windows: NSIS installer (x64), signed; per-user by default, `/S /allusers` for IT.
// Both publish to a draft GitHub release; publishing the draft is what updates installed apps.

/** Windows signing: Azure Trusted Signing when its variables are set, else a certificate file (WIN_CSC_LINK). */
const azureSignOptions = process.env.AZURE_TRUSTED_SIGNING_ENDPOINT
  ? {
      publisherName: process.env.AZURE_TRUSTED_SIGNING_PUBLISHER ?? "Riven",
      endpoint: process.env.AZURE_TRUSTED_SIGNING_ENDPOINT,
      codeSigningAccountName: process.env.AZURE_TRUSTED_SIGNING_ACCOUNT,
      certificateProfileName: process.env.AZURE_TRUSTED_SIGNING_PROFILE,
    }
  : undefined;

/**
 * macOS icon. From macOS 26 the system draws app icons from an Icon Composer file
 * (build/icon.icon: the mark on white, no shadow, no glass), compiled by actool from Xcode 26,
 * which the release runner selects; electron-builder derives the older systems' .icns from it.
 * A local build without Xcode keeps build/icon.icns, which macOS 26 dresses with its own shadow.
 */
const macIcon = process.env.CI ? "build/icon.icon" : "build/icon.icns";

/** @type {import("electron-builder").Configuration} */
module.exports = {
  appId: "ch.loupe.desktop",
  productName: "Loupe",
  copyright: "© Riven",
  directories: { output: "release", buildResources: "build" },
  // Everything the app runs is bundled in dist/; no node_modules ship.
  files: ["dist/**/*", "package.json"],
  asar: true,
  npmRebuild: false,
  nodeGypRebuild: false,
  electronLanguages: ["en", "en-US", "en-GB", "fr", "de", "es", "it", "nl"],
  protocols: [{ name: "Loupe", schemes: ["loupe"] }],
  publish: [{ provider: "github", owner: "MyRiven", repo: "loupe-desktop", releaseType: "draft" }],

  mac: {
    category: "public.app-category.productivity",
    icon: macIcon,
    target: [
      { target: "dmg", arch: ["universal"] },
      { target: "zip", arch: ["universal"] },
    ],
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: "build/entitlements.mac.plist",
    entitlementsInherit: "build/entitlements.mac.plist",
    // Notarized when the App Store Connect API key variables are set (APPLE_API_KEY, _KEY_ID, _ISSUER).
    notarize: Boolean(process.env.APPLE_API_KEY),
    extendInfo: {
      NSMicrophoneUsageDescription: "Loupe uses the microphone only when you dictate a message to the assistant.",
      LSMinimumSystemVersion: "12.0",
    },
  },
  dmg: { artifactName: "Loupe-mac.${ext}", title: "Loupe" },

  win: {
    icon: "build/icon.ico",
    target: [{ target: "nsis", arch: ["x64"] }],
    ...(azureSignOptions ? { azureSignOptions } : {}),
  },
  nsis: {
    artifactName: "Loupe-Setup.${ext}",
    oneClick: false,
    perMachine: false,
    allowElevation: true,
    allowToChangeInstallationDirectory: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: "Loupe",
    deleteAppDataOnUninstall: false,
  },

  // Stable names, so loupe.ch can link to releases/latest/download/<name>.
  artifactName: "Loupe-${os}.${ext}",
};
