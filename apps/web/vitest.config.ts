import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig sets "jsx": "preserve" for Next's own build pipeline; esbuild
  // needs an explicit runtime here or it falls back to the classic
  // transform, which requires `React` in scope and fails under Vitest.
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.tsx"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
