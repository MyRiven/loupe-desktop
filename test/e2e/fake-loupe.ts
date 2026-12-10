// A fake Loupe site for the end-to-end tests: just enough pages to exercise the shell.
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

const page = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head><body><main id="main-content">${body}</main></body></html>`;

const PAGES: Record<string, string> = {
  "/login": page(
    "Login",
    `<h1>Login</h1>
     <a id="admin" href="/riven/admin">Admin</a>
     <a id="external" href="https://example.com/docs">External</a>
     <a id="external-blank" href="https://example.com/blank" target="_blank">External, new tab</a>
     <a id="file" href="file:///etc/hosts">File</a>`,
  ),
  "/riven/admin": page(
    "Dashboard",
    `<h1>Dashboard</h1>
     <button id="guard">Unsaved changes</button>
     <a id="events" href="/riven/admin/events">Events</a>
     <script>
       document.getElementById("guard").addEventListener("click", () => {
         window.addEventListener("beforeunload", (event) => { event.preventDefault(); event.returnValue = ""; });
       });
     </script>`,
  ),
  "/riven/admin/events": page("Events", `<h1>Events</h1>`),
  "/riven/k/map/hall": page(
    "Kiosk hall",
    `<h1>Hall</h1>
     <input id="search" aria-label="Search">
     <a id="floor" href="/riven/k/map/etage">Floor</a>
     <a id="admin" href="/riven/admin">Admin</a>
     <a id="external" href="https://example.com/">External</a>
     <button id="push">Client-side route to the admin</button>
     <script>
       document.getElementById("push").addEventListener("click", () => history.pushState({}, "", "/riven/admin"));
     </script>`,
  ),
  "/riven/k/map/etage": page("Kiosk floor", `<h1>Floor</h1>`),
};

export async function startFakeLoupe(): Promise<{ origin: string; server: Server }> {
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://localhost").pathname;
    const html = PAGES[path];
    response.writeHead(html ? 200 : 404, { "content-type": "text/html; charset=utf-8" });
    response.end(request.method === "HEAD" ? undefined : (html ?? page("Not found", "Not found")));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { origin: `http://127.0.0.1:${port}`, server };
}
