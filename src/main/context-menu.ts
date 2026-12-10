// Right-click menu of staff pages (Electron ships none): spelling, clipboard, links, images.
import { clipboard, Menu, shell, type MenuItemConstructorOptions, type WebContents } from "electron";
import { isDevelopment } from "./env";
import { t } from "./i18n";

const isWebLink = (url: string) => /^https?:\/\//i.test(url);

export function installContextMenu(contents: WebContents): void {
  contents.on("context-menu", (_event, params) => {
    const items: MenuItemConstructorOptions[] = [];

    if (params.misspelledWord) {
      for (const suggestion of params.dictionarySuggestions.slice(0, 5)) {
        items.push({ label: suggestion, click: () => contents.replaceMisspelling(suggestion) });
      }
      items.push({
        label: t("addToDictionary"),
        click: () => contents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      });
      items.push({ type: "separator" });
    }

    if (params.linkURL && isWebLink(params.linkURL)) {
      items.push(
        { label: t("openLinkInBrowser"), click: () => void shell.openExternal(params.linkURL) },
        { label: t("copyLink"), click: () => clipboard.writeText(params.linkURL) },
        { type: "separator" },
      );
    }

    if (params.mediaType === "image" && params.hasImageContents) {
      items.push({ label: t("copyImage"), click: () => contents.copyImageAt(params.x, params.y) }, { type: "separator" });
    }

    const { editFlags } = params;
    if (params.isEditable) {
      items.push(
        { label: t("cut"), role: "cut", enabled: editFlags.canCut },
        { label: t("copy"), role: "copy", enabled: editFlags.canCopy },
        { label: t("paste"), role: "paste", enabled: editFlags.canPaste },
        { label: t("selectAll"), role: "selectAll", enabled: editFlags.canSelectAll },
      );
    } else if (params.selectionText.trim()) {
      items.push({ label: t("copy"), role: "copy", enabled: editFlags.canCopy });
    }

    if (isDevelopment) {
      items.push({ type: "separator" }, { label: "Inspect", click: () => contents.inspectElement(params.x, params.y) });
    }

    const menu = items.filter((item, index, all) => {
      // No leading, trailing or doubled separators.
      if (item.type !== "separator") return true;
      return index > 0 && index < all.length - 1 && all[index - 1]?.type !== "separator";
    });
    if (menu.length) Menu.buildFromTemplate(menu).popup();
  });
}
