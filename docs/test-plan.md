# Test plan on real machines

The automated tests (`pnpm test`, `pnpm test:e2e`) cover the rules: navigation, permissions,
kiosk lock-down, exit code, settings. What only real machines and a signed build can show:

## Machines

- Mac with Apple Silicon and an Intel Mac, latest macOS and macOS 12.
- Windows 11 and Windows 10, one of them with an integrated Intel GPU (a typical library PC),
  one with a touch screen.

## Install and update

- [ ] Mac: the .dmg opens with no Gatekeeper warning; the app is in Applications.
- [ ] Windows: note what SmartScreen says (an OV certificate builds its reputation over time).
- [ ] Windows: `Loupe-Setup.exe /S /allusers` installs for every user, silently. (The per-user `/S`
      install and an update from 1.0.0 to 1.0.1, relaunch included, pass in CI on a GitHub Windows
      machine, unsigned: `test/windows/`.)
- [ ] Update (the whole Mac flow already passes against a local feed with a self-signed test
      certificate: check, download, prompt, install, relaunch as N+1; redo it with Developer ID
      builds and on Windows): install version N, publish N+1, see the staff prompt within 6 hours (or Help ›
      Check for Updates), restart, version N+1 runs. Same for a kiosk at its nightly restart.
- [ ] `loupe://open?path=/<library>/admin/events` opens that page (from Safari / Edge's address bar).

## Staff

- [ ] Sign in, quit, reopen: still signed in, on the last admin page, same window size and place.
- [ ] **Cmd/Ctrl+Z in the admin, a rich-text editor and the map editor**: the site's own undo
      wins over the Edit menu.
- [ ] Copy, paste, spelling suggestions and the right-click menu in a text field.
- [ ] Export a PDF report and a CSV: save dialog, file opens.
- [ ] Print a reservation check-in ticket.
- [ ] Drag a file from the Finder / Explorer into an upload field.
- [ ] Two people edit the same page (live collaboration) and see each other (presence).
- [ ] Map: renderer diagnostics show WebGPU; on a machine without WebGPU, WebGL2 takes over.
- [ ] Leave the map editor with unsaved changes: the app asks Leave / Stay.
- [ ] Unread notifications: the Dock badge (Mac) or red dot on the taskbar button (Windows)
      follows the bell's count.
- [ ] A link to another site opens in the default browser.
- [ ] Assistant dictation asks for the microphone once (Mac), then works.

## Kiosk

- [ ] Starts full screen at session opening; no menu bar, no Dock or taskbar.
- [ ] Reload, zoom, print, developer keys do nothing; typing in the map search works.
- [ ] Pull the network cable: the notice shows; plug it back: the map returns within 15 s.
- [ ] Kill the page process (Activity Monitor / Task Manager): the map returns.
- [ ] Leave it running 24 hours: nightly restart happened, memory stays flat, screen stayed on.
- [ ] Exit shortcut + wrong code: refused; right code: Quit / Turn off.
- [ ] Machine config: the app starts as that kiosk; Turn off is not offered.
