import { defineConfig, devices } from "@playwright/test";

/**
 * Real-browser verification for Milestone 1 Final Corrections item 4.
 * Not part of `pnpm test` (which must run without a browser installed);
 * run explicitly via `pnpm --filter web test:e2e` once Chromium is
 * installed (`npx playwright install chromium`).
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3200",
  },
  webServer: {
    command: "pnpm start -p 3200",
    url: "http://127.0.0.1:3200",
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    {
      name: "Desktop Chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "Mobile Chromium",
      use: { ...devices["Pixel 7"] },
    },
  ],
});
