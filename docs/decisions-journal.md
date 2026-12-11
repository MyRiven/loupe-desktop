# Decisions journal

Dated decisions, newest first. Later entries supersede earlier ones.

## Journal

### v1.0.0 for macOS; Windows ships unsigned until Azure — 11 December 2026

Matthieu: « pousse les 3 commits et fais la v1.0.0 Mac », « ok publie »; on Windows, asked
whether Azure and paying were required: « Oui, sors-le » (an unsigned installer now).

- v1.0.0 was published for macOS only: notarized, accepted by Gatekeeper. Notarization was
  refused (HTTP 403, « A required agreement is missing ») for about four hours after the
  program agreement was accepted, with nothing else to accept: Apple's own sync delay.
- The release workflow now creates the tag's draft before the builds (two parallel uploads
  had made two drafts).
- The repository stays public: it holds only the shell, readable in any downloaded app anyway.
- Windows: v1.0.1 ships an unsigned installer (`WINDOWS_ALLOW_UNSIGNED=true`); SmartScreen
  warns until it is signed. Azure Artifact Signing (about 10 USD a month, identity check of
  1 to 30 business days) once a Windows customer needs it. The Microsoft Store (signed by
  Microsoft, but its own updates) and a classic certificate (about 200 to 400 EUR a year)
  were set aside.

### Signing accounts: Riven's Apple team, Azure for Windows — 11 December 2026

Matthieu: « Je sais pas où c'est », « vérifie toi », « fais le toi ».

- Apple: Riven already has a team, RIVEN SARL, whose account holder is `admin@riven.ch`.
  The personal Apple ID only sees Inovae (expired) and LOUIFOURTEEN. The account holder must
  accept the updated program agreement and request App Store Connect API access before a key
  can be created; the Developer ID certificate is made from the request in `~/LoupeSigning`.
- Windows: Microsoft's Artifact Signing quickstart (updated 20 November 2026) lists Switzerland
  among the countries whose organizations get Public Trust certificates. It supersedes the
  plan's OV fallback; validation takes 1 to 30 business days and may ask for a recent
  commercial-register extract.
- `scripts/release-secrets.sh` sets the secrets from this Mac, values never shown.

### Phases 2 to 4 landed: staff mode, kiosk, packaging — 10 December 2026

Matthieu: « vas y termine tout ça ». Built and tested locally, nothing pushed or published:

- Staff: native menus and right-click menu in 7 languages, downloads with a save dialog, a
  Leave / Stay dialog for unsaved changes (Electron otherwise blocks silently), new windows,
  `loupe://open?path=…`, unread badge (Dock count on macOS, red dot overlay on Windows),
  automatic updates with a restart prompt.
- Kiosk: machine config file for IT (wins over the app's own setting, cannot be turned off from
  the app), or File › Set Up as Kiosk. Locked to `/<organization>/k/`, client-side routes out of
  it reset to the map, keys filtered, exit by Ctrl/Cmd+Alt+Shift+L plus a 4 to 8 digit code kept
  as a scrypt hash, five wrong codes lock a minute. Recovers from network loss, page crash,
  hang and repeated GPU crashes; nightly restart installs updates; storage wiped at start.
- The exit shortcut matches the physical key: on a Mac, Cmd+Option+Shift+L reports "Ò".
- Packaging: universal macOS dmg + zip (hardened runtime, notarization by API key), Windows
  NSIS x64 (per user, `/S /allusers` for IT), stable asset names for loupe.ch links, Azure
  Trusted Signing or a .pfx, draft releases only. The CLI `--dir` build loads https://loupe.ch
  and ignores `LOUPE_DESKTOP_ORIGIN`, as intended.
- Sentry (`@sentry/electron`) for the shell only, off without a DSN, minidumps dropped (Rustrak
  takes events): crashes are sent as messages.
- Site side in loupe-app `6e7a7e2c` (staging, local): bridge, badge, kiosk handover, `/desktop-app`
  page and the `desktop-app` guide. Checked against the local site: the bell showed 10 unread and
  `app.getBadgeCount()` returned 10. The page's download links need the public repository and a
  first published release before the page ships.
- Verified: unit and end-to-end tests (window size, place and maximized state kept across
  launches included), an unsigned `--dir` build, unsigned dmg, zip and NSIS built on the Mac.
- Update flow, checked on the Mac against a local generic feed: a packaged 1.0.0 read
  `latest-mac.yml`, found 1.0.1, downloaded `Loupe-mac.zip` and checked its sha512; Squirrel.Mac then
  refused to install it because the build is unsigned ("did not pass validation"), as expected.
  Then, with Matthieu's agreement, both builds were signed with a self-signed certificate held in a
  throwaway keychain (deleted afterwards): Squirrel.Mac accepted 1.0.1, the restart prompt answered
  "Restart now", ShipIt replaced the app and relaunched it as 1.0.1, signature still valid. A
  self-signed certificate has no Team ID, so that test also needed
  `com.apple.security.cs.disable-library-validation`; a Developer ID build does not, and the
  shipped entitlements leave it out.
  A `--dir` build has no `app-update.yml` (its "Update error ENOENT" is harmless); release builds do.
  Not verified, needs the signing accounts or real machines: Developer ID signing,
  notarization and Gatekeeper, the update on Windows, Windows on a real PC (see `docs/test-plan.md`).
- Version 1.0.0: the first tag will be `v1.0.0`, released as a draft until the real-machine checks pass.
- Matthieu: « Yes » to a Windows test without a PC: CI job `windows-install-and-update` builds
  unsigned 1.0.0 and 1.0.1 installers, installs 1.0.0 with `/S`, checks the staff window loads
  https://loupe.ch with the bridge, then updates it to 1.0.1 from a local feed. Writing it showed that
  `NODE_ENV=production node …` fails under pnpm on Windows (cmd): `build:production` now passes
  `--production`. First green run on 10 December 2026: installed 1.0.0.0, window on
  https://loupe.ch/login with the staff bridge, 1.0.1 downloaded, "Restart now" installed it silently
  and relaunched it. "Restart now" now calls `quitAndInstall(true, true)`: before, Windows showed the
  installer and did not bring the app back. A first update downloads in full (no cached installer
  for the differential download yet), as expected.
- Matthieu: « Oui vas y ». The public repository `MyRiven/loupe-desktop` and the Rustrak project
  `loupe-desktop` (id 20, DSN in the repository variable) were created and `main` pushed. Still waiting:
  the signing secrets, then the `v1.0.0` tag and the draft release.

### Desktop app: Electron shell, staff and kiosk — 10 December 2026

Matthieu: « C'est dure de faire une app pour macos avec loupe ? », then « et possible de faire une app
windows aussi avec ça ? » and « ok fais un plan pour ça. » Choices made on the plan:

- **Electron**, like Notion, Claude, Slack or Linear: Chromium keeps the WebGPU map identical to Chrome,
  and one codebase builds macOS and Windows. The shell loads the site online, so it ships no Loupe code.
- **Staff and kiosk in v1**: the admin in a native window; the map kiosk
  (`/<organization>/k/map/<slug>`) locked full screen, configured from the app or by a machine config file.
- **Own repository** (`loupe-desktop`): nothing shared with the frontend, and `loupe-app`'s CI has no path
  filter, so a desktop change there would redeploy the site.
- **Installers and updates on GitHub Releases** (public repository, `electron-updater`). A release is
  built as a draft; publishing it is Matthieu's act and is what updates installed apps.
- Facts the shell relies on: the admin lives only on the Loupe host (`loupe.ch`, never a library's
  domain); sign-in is the site's own form and cookie on that host, so it works inside the window.

Phases: 0 accounts and certificates (Apple Developer, Windows code signing, GitHub repository, Rustrak
project; Matthieu), 1 foundation, 2 staff mode, 3 kiosk mode, 4 packaging and updates, 5 tests on real
machines, 6 launch (download page `/desktop-app`, admin link, guide). Phase 1 landed on this date.
