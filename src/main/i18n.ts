// The app's language, chosen once from the system's preferred languages.
import { app } from "electron";
import { devOverride } from "./env";
import { format, MESSAGES, pickLocale, type Locale, type MessageKey, type Messages } from "../i18n/messages";

let locale: Locale | null = null;

export function currentLocale(): Locale {
  locale ??= pickLocale([devOverride("LOUPE_DESKTOP_LOCALE") ?? "", ...app.getPreferredSystemLanguages()].filter(Boolean));
  return locale;
}

export function messages(): Messages {
  return MESSAGES[currentLocale()];
}

export function t(key: MessageKey, values?: Record<string, string | number>): string {
  return format(messages()[key], values);
}
