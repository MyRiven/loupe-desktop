# Loupe desktop

The Loupe desktop app for macOS and Windows. Two modes:

- **Staff**: the Loupe admin in its own window, with native menus and an unread badge on the app icon.
- **Kiosk**: a locked full-screen map for a library's public screen (`docs/kiosk-it-guide.md`).

It is an Electron shell around the Loupe site (`https://loupe.ch`): the site is not bundled, so the
app is always up to date with it.

## Develop

Node 26.14 and pnpm 12 through corepack.

```bash
corepack pnpm install
corepack pnpm dev:local     # http://localhost:3001, the shared local Loupe server
corepack pnpm dev:staging   # https://staging.loupe.ch
corepack pnpm dev           # https://loupe.ch
```

A development build keeps its data apart from the installed app (`Loupe-dev` in the user data folder).

## Test

```bash
corepack pnpm typecheck
corepack pnpm test        # rules: navigation, permissions, kiosk, deep links, 7 languages
corepack pnpm test:e2e    # the real app against a fake Loupe site (Playwright)
```

Real-machine checks: `docs/test-plan.md`. Releases: `docs/releasing.md`.

## Layout

| Path | Role |
|---|---|
| `src/main/index.ts` | Lifecycle: staff app or kiosk, deep links, single instance |
| `src/main/policy/` | Pure rules: navigation, permissions, origin, kiosk, deep links (unit-tested) |
| `src/main/guards.ts` | Applies the rules to every page, by session (staff, kiosk, local) |
| `src/main/windows/` | Staff windows and the app's own small windows |
| `src/main/kiosk.ts` | Kiosk mode: lock-down, exit code, recovery, nightly restart |
| `src/main/menu.ts`, `context-menu.ts` | Native menus and right-click menu |
| `src/main/updater.ts` | Automatic updates from GitHub releases |
| `src/main/badge.ts` | Unread badge on the app icon |
| `src/i18n/messages.ts` | The shell's strings in Loupe's 7 languages |
| `src/preload/` | `window.loupeDesktop` (site) and `window.loupeLocal` (own pages) |
| `src/renderer/` | The app's own pages: kiosk setup, kiosk exit |
| `electron-builder.config.cjs`, `build/` | Installers, icons, entitlements |
| `.github/workflows/release.yml` | Tag `vX.Y.Z` → signed installers on a draft release |
