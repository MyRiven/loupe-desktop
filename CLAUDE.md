# CLAUDE.md

Loupe desktop: an Electron shell (macOS + Windows) that loads the Loupe site online.
It holds no Loupe feature of its own; the site lives in `../loupe-app`. The workspace
rules of `../CLAUDE.md` apply (English commits, no AI attribution, never push without
Matthieu's explicit permission).

## Rules

- The app loads one origin: `https://loupe.ch` when packaged. `LOUPE_DESKTOP_ORIGIN`
  (staging or `http://localhost:<port>`) is read only by a build run from the sources.
- Every page runs with `contextIsolation`, `sandbox`, no Node. The site reaches the app
  only through `window.loupeDesktop` (`src/preload/`); keep it tiny, and validate every
  IPC message in the main process (sender origin, top frame, value).
- Navigation and permission rules are pure modules in `src/main/policy/`, unit-tested in
  `test/`. Change a rule there, with its test, never inline in a window.
- Anything not on the Loupe origin opens in the default browser (`shell.openExternal`,
  https/http/mailto/tel only), or nowhere.
- Staff and kiosk use separate sessions (`persist:staff`, `persist:kiosk`).
- No runtime dependency: esbuild bundles `dist/main/index.cjs` and `dist/preload/*.cjs`.

## Commands

```bash
corepack pnpm install
corepack pnpm dev:local     # against http://localhost:3001 (sign in: /dev/sign-in?redirect=/riven/admin)
corepack pnpm dev:staging
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:e2e      # Playwright drives the built app against test/e2e/fake-loupe.ts
corepack pnpm pack          # unsigned packaged app in release/
```

Shell strings live in `src/i18n/messages.ts`, in all 7 languages (a unit test checks it).
Development-only variables (`LOUPE_DESKTOP_ORIGIN`, `_USER_DATA`, `_MACHINE_CONFIG`, `_LOCALE`,
`_E2E`, `_KIOSK_WINDOWED`) are ignored by a packaged app: keep every new one behind `devOverride`.
Kiosk keys are matched on the physical key (`input.code`), and the end-to-end tests send them
with `webContents.sendInputEvent`: Playwright's simulated keys skip `before-input-event`.

## Plan and decisions

The v1 plan (phases 0 to 6) and its reasons are in `docs/decisions-journal.md`.
