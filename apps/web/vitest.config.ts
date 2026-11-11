import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  // tsconfig sets "jsx": "preserve" for Next's own build pipeline; esbuild
  // needs an explicit runtime here or it falls back to the classic
  // transform, which requires `React` in scope and fails under Vitest.
  esbuild: {
    jsx: "automatic",
  },
  resolve: {
    // Next's bundler reads tsconfig's "paths" automatically; plain Vite
    // (which Vitest uses) does not, so the "@/*" alias is declared again
    // here to match apps/web/tsconfig.json.
    alias: {
      "@": path.resolve(dirname, "src"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
