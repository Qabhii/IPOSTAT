import { defineConfig } from "vitest/config";

// Real PostgreSQL 17 integration tests. The global setup refuses to run (and
// the command fails) when DATABASE_URL_TEST is missing or not loopback, so a
// missing database is reported as BLOCKED rather than silently skipped.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/integration/**/*.test.ts"],
    globalSetup: ["test/integration/global-setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // Each file creates and drops its own database; run files one at a time
    // so concurrency tests control their own parallelism.
    fileParallelism: false,
  },
});
