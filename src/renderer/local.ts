// Shared helpers of the app's own pages.
import type { MessageKey, Messages } from "../i18n/messages";

export interface LoupeLocal {
  messages(): Promise<{ locale: string; messages: Messages }>;
  submitKioskSetup(input: { url: string; code: string; confirm: string }): Promise<{ ok?: true; error?: MessageKey; field?: string }>;
  verifyExitCode(code: string): Promise<{ ok?: true; managed?: boolean; error?: MessageKey; locked?: boolean }>;
  exitAction(action: "quit" | "disable"): Promise<{ ok?: true; error?: MessageKey }>;
  close(): void;
}

export const bridge = (window as unknown as { loupeLocal: LoupeLocal }).loupeLocal;

export const byId = <T extends HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
};

/** Fills every `[data-text]` element and the page language; returns the messages. */
export async function translate(): Promise<Messages> {
  const { locale, messages } = await bridge.messages();
  document.documentElement.lang = locale;
  for (const element of document.querySelectorAll<HTMLElement>("[data-text]")) {
    element.textContent = messages[element.dataset.text as MessageKey] ?? "";
  }
  return messages;
}

/** Shows (or clears) an error under a field, tied to it for screen readers. */
export function setError(input: HTMLInputElement, message: string): void {
  byId(`${input.id}-error`).textContent = message;
  input.setAttribute("aria-invalid", message ? "true" : "false");
}

/** Escape closes the page, like a dialog. */
export function closeOnEscape(): void {
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") bridge.close();
  });
}
