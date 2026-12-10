// Leaving the kiosk: the exit code, then quit or turn kiosk mode off.
import { bridge, byId, closeOnEscape, setError, translate } from "./local";

void (async () => {
  const messages = await translate();
  const codeForm = byId<HTMLFormElement>("code-form");
  const code = byId<HTMLInputElement>("code");
  byId("cancel").addEventListener("click", () => bridge.close());
  closeOnEscape();
  code.focus();

  codeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const result = await bridge.verifyExitCode(code.value);
    if (!result.ok) {
      code.value = "";
      setError(code, messages.kioskExitWrong);
      code.focus();
      return;
    }
    codeForm.hidden = true;
    byId("choices").hidden = false;
    // A kiosk set up by IT can only be quit, not turned off, from here.
    byId("managed").hidden = !result.managed;
    byId("disable").hidden = Boolean(result.managed);
    byId("quit").focus();
  });

  byId("quit").addEventListener("click", () => void bridge.exitAction("quit"));
  byId("disable").addEventListener("click", () => void bridge.exitAction("disable"));
})();
