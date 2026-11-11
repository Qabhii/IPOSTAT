/**
 * Enforces D13: packages/ui and packages/contracts are presentation/shared-type
 * boundaries only. apps/web may import them but never reach into another
 * app's internals. No backend package exists yet at Stage 1.
 *
 * `boundaries/root-path` is pinned to this file's directory (the monorepo
 * root) rather than left to default to `process.cwd()`. Without this, the
 * element patterns below ("apps/*", "packages/ui/*", ...) only match when
 * ESLint happens to be invoked from the repo root; invoked from inside a
 * package directory (e.g. `cd packages/ui && eslint src`), paths resolve
 * relative to that directory instead and every file silently falls outside
 * all configured elements, so the rule never fires. Remediation for
 * Milestone 1 Finding 2.
 */
module.exports = {
  root: true,
  parser: "@typescript-eslint/parser",
  plugins: ["@typescript-eslint", "boundaries"],
  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  settings: {
    "import/resolver": {
      node: {
        extensions: [".js", ".jsx", ".ts", ".tsx"],
      },
    },
    "boundaries/root-path": __dirname,
    // Default is ["import"] only, which silently misses `export * from`,
    // `export { x } from`, `require(...)`, and `import(...)` forms.
    // Remediation for Milestone 1 Finding 2.
    "boundaries/dependency-nodes": ["import", "export", "require", "dynamic-import"],
    "boundaries/elements": [
      { type: "app", pattern: "apps/*" },
      { type: "ui", pattern: "packages/ui/*" },
      { type: "contracts", pattern: "packages/contracts/*" },
    ],
  },
  rules: {
    "boundaries/element-types": [
      "error",
      {
        default: "disallow",
        rules: [
          { from: "app", allow: ["ui", "contracts"] },
          { from: "ui", allow: ["contracts"] },
          { from: "contracts", allow: [] },
        ],
      },
    ],
  },
};
