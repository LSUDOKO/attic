import { defineConfig, devices } from "@playwright/test";

const PORT = "8095";
export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  // Every test may run an old computer, and each needs a processor core.
  workers: 2,
  reporter: "list",
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: "bun e2e/server.ts", env: { PORT }, url: `http://localhost:${PORT}/api/health`, timeout: 120_000, gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 } },
});
