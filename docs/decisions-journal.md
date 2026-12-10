# Decisions journal

Dated decisions, newest first. Later entries supersede earlier ones.

## Journal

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
