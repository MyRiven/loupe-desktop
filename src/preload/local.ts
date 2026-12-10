// Preload of the app's own pages (kiosk setup, kiosk exit). The main process checks that
// each call comes from the right local page.
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld(
  "loupeLocal",
  Object.freeze({
    messages: () => ipcRenderer.invoke("loupe:local-messages"),
    submitKioskSetup: (input: { url: string; code: string; confirm: string }) => ipcRenderer.invoke("loupe:kiosk-setup", input),
    verifyExitCode: (code: string) => ipcRenderer.invoke("loupe:kiosk-exit-verify", code),
    exitAction: (action: "quit" | "disable") => ipcRenderer.invoke("loupe:kiosk-exit-action", action),
    close: () => ipcRenderer.send("loupe:local-close"),
  }),
);
