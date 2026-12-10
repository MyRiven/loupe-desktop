// Native menus, in the system's language. Staff get the full menu bar; a kiosk gets
// only what typing in the map search needs, and no shortcut that leaves or reloads.
import { app, BrowserWindow, clipboard, dialog, Menu, shell, type MenuItemConstructorOptions } from "electron";
import { APP_VERSION, isDevelopment } from "./env";
import { t } from "./i18n";

const isMac = process.platform === "darwin";

export interface MenuActions {
  origin: string;
  newWindow: () => void;
  configureKiosk: () => void;
  checkForUpdates: () => void;
}

const focusedContents = () => BrowserWindow.getFocusedWindow()?.webContents ?? null;

function showAbout(): void {
  void dialog.showMessageBox({ type: "info", title: t("about"), message: "Loupe", detail: `${APP_VERSION}\n© Riven` });
}

export function installStaffMenu(actions: MenuActions): void {
  app.setAboutPanelOptions({
    applicationName: "Loupe",
    applicationVersion: APP_VERSION,
    copyright: "© Riven",
    website: actions.origin,
  });

  const appMenu: MenuItemConstructorOptions = {
    label: "Loupe",
    submenu: [
      { label: t("about"), role: "about" },
      { label: t("checkForUpdates"), click: actions.checkForUpdates },
      { type: "separator" },
      { role: "services" },
      { type: "separator" },
      { label: t("hide"), role: "hide" },
      { label: t("hideOthers"), role: "hideOthers" },
      { label: t("showAll"), role: "unhide" },
      { type: "separator" },
      { label: t("quit"), role: "quit" },
    ],
  };

  const file: MenuItemConstructorOptions = {
    label: t("file"),
    submenu: [
      { label: t("newWindow"), accelerator: "CmdOrCtrl+N", click: actions.newWindow },
      { type: "separator" },
      { id: "configure-kiosk", label: t("configureKiosk"), click: actions.configureKiosk },
      { type: "separator" },
      { label: t("closeWindow"), role: "close" },
      ...(isMac ? [] : [{ type: "separator" } as const, { label: t("quit"), role: "quit" } as const]),
    ],
  };

  const edit: MenuItemConstructorOptions = {
    label: t("edit"),
    submenu: [
      { label: t("undo"), role: "undo" },
      { label: t("redo"), role: "redo" },
      { type: "separator" },
      { label: t("cut"), role: "cut" },
      { label: t("copy"), role: "copy" },
      { label: t("paste"), role: "paste" },
      { label: t("pasteAndMatchStyle"), role: "pasteAndMatchStyle" },
      { label: t("selectAll"), role: "selectAll" },
    ],
  };

  const view: MenuItemConstructorOptions = {
    label: t("view"),
    submenu: [
      { label: t("reload"), role: "reload" },
      { type: "separator" },
      { label: t("actualSize"), role: "resetZoom" },
      { label: t("zoomIn"), role: "zoomIn" },
      { label: t("zoomOut"), role: "zoomOut" },
      { type: "separator" },
      { label: t("toggleFullScreen"), role: "togglefullscreen" },
      ...(isDevelopment ? [{ type: "separator" } as const, { label: t("toggleDevTools"), role: "toggleDevTools" } as const] : []),
    ],
  };

  const go: MenuItemConstructorOptions = {
    label: t("go"),
    submenu: [
      {
        label: t("back"),
        accelerator: isMac ? "Cmd+[" : "Alt+Left",
        click: () => focusedContents()?.navigationHistory.goBack(),
      },
      {
        label: t("forward"),
        accelerator: isMac ? "Cmd+]" : "Alt+Right",
        click: () => focusedContents()?.navigationHistory.goForward(),
      },
      { type: "separator" },
      {
        label: t("copyPageAddress"),
        click: () => {
          const url = focusedContents()?.getURL();
          if (url) clipboard.writeText(url);
        },
      },
      {
        label: t("openInBrowser"),
        click: () => {
          const url = focusedContents()?.getURL();
          if (url?.startsWith(actions.origin)) void shell.openExternal(url);
        },
      },
    ],
  };

  const windowMenu: MenuItemConstructorOptions = {
    label: t("window"),
    role: "window",
    submenu: isMac
      ? [
          { label: t("minimize"), role: "minimize" },
          { label: t("zoom"), role: "zoom" },
          { type: "separator" },
          { label: t("bringAllToFront"), role: "front" },
        ]
      : [
          { label: t("minimize"), role: "minimize" },
          { label: t("closeWindow"), role: "close" },
        ],
  };

  const help: MenuItemConstructorOptions = {
    label: t("help"),
    role: "help",
    submenu: [
      { label: t("loupeHelp"), click: () => void shell.openExternal(`${actions.origin}/faq`) },
      { label: t("contactSupport"), click: () => void shell.openExternal(`${actions.origin}/contact`) },
      ...(isMac
        ? []
        : [
            { type: "separator" } as const,
            { label: t("checkForUpdates"), click: actions.checkForUpdates },
            { label: t("about"), click: showAbout },
          ]),
    ],
  };

  Menu.setApplicationMenu(Menu.buildFromTemplate([...(isMac ? [appMenu] : []), file, edit, view, go, windowMenu, help]));
}

/** Kiosk: a Mac needs an Edit menu for typing shortcuts; nothing else, no Quit shortcut. */
export function installKioskMenu(): void {
  if (!isMac) {
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: "Loupe", submenu: [{ label: t("about"), role: "about" }] },
      {
        label: t("edit"),
        submenu: [
          { label: t("undo"), role: "undo" },
          { label: t("redo"), role: "redo" },
          { type: "separator" },
          { label: t("cut"), role: "cut" },
          { label: t("copy"), role: "copy" },
          { label: t("paste"), role: "paste" },
          { label: t("selectAll"), role: "selectAll" },
        ],
      },
    ]),
  );
}
