import { defineConfig } from "vitest/config";

// Unit and in-process HTTP tests. These never need PostgreSQL; database
// behaviour is covered only by the real-database suite in
// vitest.integration.config.ts, never by a mocked database.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/unit/**/*.test.ts"],
    testTimeout: 15_000,
  },
});
