// File › Set Up as Kiosk: the kiosk address and its exit code.
import { bridge, byId, closeOnEscape, setError, translate } from "./local";

void (async () => {
  const messages = await translate();
  const form = byId<HTMLFormElement>("form");
  const fields = {
    url: byId<HTMLInputElement>("url"),
    code: byId<HTMLInputElement>("code"),
    confirm: byId<HTMLInputElement>("confirm"),
  };
  const submit = byId<HTMLButtonElement>("submit");
  byId("cancel").addEventListener("click", () => bridge.close());
  closeOnEscape();
  fields.url.focus();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    for (const input of Object.values(fields)) setError(input, "");
    submit.disabled = true;
    const result = await bridge.submitKioskSetup({
      url: fields.url.value,
      code: fields.code.value,
      confirm: fields.confirm.value,
    });
    if (result.ok) return; // The app restarts into the kiosk.
    submit.disabled = false;
    const field = fields[(result.field as keyof typeof fields) ?? "url"] ?? fields.url;
    setError(field, result.error ? messages[result.error] : "");
    field.focus();
  });
})();
