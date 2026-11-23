import { defineConfig, devices } from "@playwright/test";

/**
 * Real-browser verification for Milestone 1 Final Corrections item 4.
 * Not part of `pnpm test` (which must run without a browser installed);
 * run explicitly via `pnpm --filter web test:e2e` once Chromium is
 * installed (`npx playwright install chromium`).
 */
/** Test-only shared secret between the web server and the stub research API. */
const E2E_RESEARCH_TOKEN = "e2e-only-token-not-a-secret-0123456789abcdef";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3200",
  },
  webServer: [
    {
      // TEST-ONLY stub of IPO STAT's own research API (tests/e2e/support).
      // Its records are invented "Fixture ... Test Ltd" entries; it is not a
      // provider and never stands in for real data outside this test run.
      command: "node tests/e2e/support/stub-research-api.mjs",
      url: "http://127.0.0.1:4199/v1/research/ipos",
      reuseExistingServer: false,
      timeout: 30_000,
      env: { STUB_RESEARCH_PORT: "4199", STUB_RESEARCH_TOKEN: E2E_RESEARCH_TOKEN },
    },
    {
      // Serves the isolated .next-e2e build; run `pnpm build:e2e` first
      // (`pnpm test:e2e` does both). Never touches the dev server's `.next`.
      command: "pnpm start:e2e",
      url: "http://127.0.0.1:3200",
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        IPOSTAT_API_URL: "http://127.0.0.1:4199",
        IPOSTAT_API_TOKEN: E2E_RESEARCH_TOKEN,
        // A07 (local only): the live IPO Guru widget check is opt-in, so the
        // default suite never contacts a third party.
        ...(process.env.IPOSTAT_E2E_LIVE_WIDGET === "1" ? { IPOSTAT_IPOGURU_WIDGET: "enabled" } : {}),
      },
    },
  ],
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
