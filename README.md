# Loupe desktop

The Loupe desktop app for macOS and Windows. Two modes:

- **Staff**: the Loupe admin in its own window, with native menus and an unread badge on the app icon.
- **Kiosk** (coming): a locked full-screen map for a library's public screen.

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

## Layout

| Path | Role |
|---|---|
| `src/main/index.ts` | Lifecycle, single instance, sessions |
| `src/main/policy/` | Pure rules: navigation, permissions, origin, saved state (unit-tested) |
| `src/main/guards.ts` | Applies the rules to every page and session |
| `src/main/windows/` | Staff window (kiosk to come) |
| `src/main/badge.ts` | Unread badge on the app icon |
| `src/preload/staff.ts` | `window.loupeDesktop`, the only bridge to the site |
| `scripts/build.mjs` | esbuild bundles into `dist/` |
