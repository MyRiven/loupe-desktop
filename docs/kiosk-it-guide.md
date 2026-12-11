# Loupe kiosk: guide for IT departments

A Loupe kiosk is a computer that shows one library map full screen, for visitors. It runs the
Loupe desktop app in kiosk mode: the map only, no other page, no download, no browser.

## What the app does

- Starts full screen on the map, at each session opening.
- Stays on the library's kiosk pages: any other link goes nowhere. The map itself goes back to
  its start view after 60 seconds without a touch.
- Ignores reload, zoom, print, developer and window shortcuts.
- Keeps the screen awake.
- Comes back on its own after a network cut (a notice shows meanwhile, then the map returns) or
  a crash of the page.
- Restarts every night (04:00 by default), which also installs updates, never in front of a visitor.
- Starts each day with no cookie or stored data.

What the app **cannot** block, and the system must: switching apps (Alt+Tab, Cmd+Tab),
Ctrl+Alt+Del, the Windows key, notifications, logging out. Use a dedicated account, as below.

## Install

**Windows 10 / 11**

1. Download `Loupe-Setup.exe` from https://loupe.ch/desktop-app. It is not code-signed yet:
   SmartScreen warns about a downloaded copy ("More info" › "Run anyway"), or clear the
   download mark first with PowerShell `Unblock-File .\Loupe-Setup.exe`.
2. Install it for all users, silently: `Loupe-Setup.exe /S /allusers`.
3. Write the machine configuration (below) to `C:\ProgramData\Loupe\config.json`.
4. Recommended: a local standard account that opens automatically, with **Assigned Access**
   (Settings › Accounts › Other users › Set up a kiosk) on Loupe, or a Shell Launcher policy.

**macOS 12 or later**

1. Download `Loupe-mac.dmg` from https://loupe.ch/desktop-app and drag Loupe to Applications.
2. Write the machine configuration to `/Library/Application Support/Loupe/config.json`
   (owner root, mode 644).
3. Recommended: a standard account with automatic login, Loupe in its Login Items, no Dock
   auto-show, notifications off, and Screen Time limits on other apps.

## Machine configuration

```json
{
  "kioskUrl": "https://loupe.ch/<library>/k/map/<map>",
  "exitCode": "2468",
  "nightlyRestart": "04:00"
}
```

- `kioskUrl`: the kiosk address shown in the Loupe admin, in the map's publication settings.
- `exitCode`: 4 to 8 digits, as a string. Staff need it to leave the kiosk.
  `exitCodeHash` may replace it, to keep the code out of the file.
- `nightlyRestart`: optional, local time `HH:MM`.

When this file exists, the app always starts as this kiosk, and staff cannot turn kiosk mode
off from the app (only quit it). A malformed file stops the app with a message naming the error.

Without a machine configuration, a kiosk can also be set up from the app itself: menu
**File › Set Up as Kiosk…**, then the address and an exit code.

## Leaving the kiosk

Press **Ctrl+Alt+Shift+L** (on a Mac **Cmd+Option+Shift+L**), type the exit code, then choose
**Quit Loupe** or, for a kiosk set up from the app, **Turn off kiosk mode**. Five wrong codes in
a row lock the prompt for one minute.
