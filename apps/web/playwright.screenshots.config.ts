import { defineConfig, devices } from "@playwright/test";

/** Screenshot capture for review evidence (see tests/screenshots/capture.spec.ts). */
export default defineConfig({
  testDir: "./tests/screenshots",
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:3200" },
  webServer: {
    command: "pnpm start:e2e",
    url: "http://127.0.0.1:3200",
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    { name: "desktop-1440", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile-393", use: { ...devices["Pixel 7"], viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 } },
  ],
});
