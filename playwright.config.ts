import { defineConfig } from "@playwright/test";

// End-to-end tests drive the real app (dist/, from `pnpm build`) against a tiny fake Loupe
// site served by test/e2e/fake-loupe.ts.
export default defineConfig({
  testDir: "test/e2e",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
});
