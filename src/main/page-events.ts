// Downloads and "leave this page?" for each session.
import { app, BrowserWindow, dialog, type Session, type WebContents } from "electron";
import { t } from "./i18n";

/**
 * Staff downloads (PDF and CSV reports, file exports) ask where to save, like a browser.
 * A kiosk never downloads anything.
 */
export function installDownloads(staff: Session, kiosk: Session, local: Session): void {
  staff.on("will-download", (_event, item) => {
    // No save path set: Electron shows the system's save dialog, starting in Downloads.
    item.setSaveDialogOptions({ defaultPath: `${app.getPath("downloads")}/${item.getFilename()}` });
    item.once("done", (_doneEvent, state) => {
      if (state === "completed" && process.platform === "darwin") app.dock?.downloadFinished(item.getSavePath());
    });
  });
  for (const locked of [kiosk, local]) locked.on("will-download", (_event, item) => item.cancel());
}

/**
 * A page with unsaved changes (map editor, opening hours) asks before leaving. Chrome shows its
 * own dialog; Electron shows none and silently cancels, so the app asks instead.
 */
export function installUnloadDialog(contents: WebContents): void {
  contents.on("will-prevent-unload", (event) => {
    const window = BrowserWindow.fromWebContents(contents);
    const options: Electron.MessageBoxSyncOptions = {
      type: "question",
      buttons: [t("leave"), t("stay")],
      defaultId: 1,
      cancelId: 1,
      title: t("unsavedTitle"),
      message: t("unsavedTitle"),
      detail: t("unsavedMessage"),
    };
    const choice = window ? dialog.showMessageBoxSync(window, options) : dialog.showMessageBoxSync(options);
    // preventDefault here means "ignore the page's beforeunload and leave".
    if (choice === 0) event.preventDefault();
  });
}

/** A kiosk never stays stuck on a page that refuses to unload. */
export function installKioskUnload(contents: WebContents): void {
  contents.on("will-prevent-unload", (event) => event.preventDefault());
}
