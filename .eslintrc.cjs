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
    // Stage 2A.1 (Approval A06) split the former single "app" element into
    // "web" and "api". The web app keeps exactly its previous permissions.
    // The internal research service imports no workspace package yet: not the
    // UI, not the web app, and not the Stage 1 synthetic contracts, which
    // stay a frontend fixture concern. Neither app may import the other.
    "boundaries/elements": [
      { type: "web", pattern: "apps/web/*" },
      { type: "api", pattern: "apps/api/*" },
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
          { from: "web", allow: ["ui", "contracts"] },
          // api -> api lets apps/api/test import apps/api/src (separate folders
          // of the same element); nothing outside apps/api is allowed.
          { from: "api", allow: ["api"] },
          { from: "ui", allow: ["contracts"] },
          { from: "contracts", allow: [] },
        ],
      },
    ],
  },
  overrides: [
    {
      // Parameterized SQL only (A06): the SQL argument of `.query()` may not
      // be a template literal with substitutions or a string concatenation.
      // Values go in the separate parameter array.
      files: ["apps/api/src/**/*.ts"],
      rules: {
        "no-restricted-syntax": [
          "error",
          {
            selector: "CallExpression[callee.property.name='query'] > TemplateLiteral.arguments:first-child[expressions.length>0]",
            message: "Build SQL with parameters ($1, $2...) and a values array, not template substitution.",
          },
          {
            selector: "CallExpression[callee.property.name='query'] > BinaryExpression.arguments:first-child[operator='+']",
            message: "Build SQL with parameters ($1, $2...) and a values array, not string concatenation.",
          },
        ],
      },
    },
    {
      // Phase 01: grey market premium code is decommissioned. It is kept
      // compiling and tested in isolation; no running code may reach it.
      files: ["apps/api/src/**/*.ts"],
      excludedFiles: ["apps/api/src/modules/legacy-gmp/**"],
      rules: {
        "no-restricted-imports": ["error", { patterns: [{ group: ["**/legacy-gmp/**"], message: "The GMP module is decommissioned." }] }],
      },
    },
    {
      // No synthetic data on any runtime path (owner real-data directive,
      // 2026-11-23). The invented Stage 1 fixtures are reachable only via
      // "@ipo-stat/contracts/testing", and only test files may import it.
      files: ["apps/web/src/**/*.{ts,tsx}", "packages/ui/src/**/*.{ts,tsx}"],
      excludedFiles: ["**/*.test.ts", "**/*.test.tsx"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [{ name: "@ipo-stat/contracts/testing", message: "Synthetic fixtures are test-only." }],
            patterns: [
              {
                group: ["**/fixtures", "**/fixtures.*", "**/testing", "**/test-support/**", "@/test-support/**"],
                message: "Synthetic fixtures are test-only.",
              },
            ],
          },
        ],
      },
    },
  ],
};
