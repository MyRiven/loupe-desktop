// The app's own small pages (kiosk setup, kiosk exit code), loaded from dist/renderer in
// the isolated "local" session. They talk to the main process through `window.loupeLocal`.
import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";
import { pathToFileURL } from "node:url";
import { distPath } from "../env";
import { currentLocale, messages } from "../i18n";
import { appSessions } from "../sessions";

export type LocalPage = "kiosk-setup" | "kiosk-exit";

const pageUrl = (page: LocalPage) => pathToFileURL(distPath("renderer", `${page}.html`)).href;

/** The local page an IPC call comes from, or null for anything else (a Loupe page included). */
export function localPageOf(event: IpcMainInvokeEvent | Electron.IpcMainEvent): LocalPage | null {
  const frame = event.senderFrame;
  if (!frame || frame.parent || event.sender.session !== appSessions().local) return null;
  for (const page of ["kiosk-setup", "kiosk-exit"] as const) {
    if (frame.url === pageUrl(page)) return page;
  }
  return null;
}

let installed = false;

function installLocalIpc(): void {
  if (installed) return;
  installed = true;
  ipcMain.handle("loupe:local-messages", (event) => {
    if (!localPageOf(event)) throw new Error("Not a local page");
    return { locale: currentLocale(), messages: messages() };
  });
  ipcMain.on("loupe:local-close", (event) => {
    if (localPageOf(event)) BrowserWindow.fromWebContents(event.sender)?.close();
  });
}

export function openLocalWindow(page: LocalPage, options: { parent?: BrowserWindow; width: number; height: number }): BrowserWindow {
  installLocalIpc();
  const window = new BrowserWindow({
    width: options.width,
    height: options.height,
    parent: options.parent,
    modal: Boolean(options.parent),
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: "Loupe",
    backgroundColor: "#FFFFFF",
    autoHideMenuBar: true,
    webPreferences: {
      session: appSessions().local,
      preload: distPath("preload", "local.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: false,
    },
  });
  if (process.platform !== "darwin") window.removeMenu();
  window.once("ready-to-show", () => window.show());
  void window.loadURL(pageUrl(page));
  return window;
}
