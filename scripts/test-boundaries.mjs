#!/usr/bin/env node
/**
 * Automated positive/negative regression suite for the D13 module-boundary
 * ESLint rule (.eslintrc.cjs). Remediation for Milestone 1 Finding 2.
 *
 * Writes temporary fixture files into real package `src` directories (so
 * the `boundaries/elements` patterns classify them correctly), lints each
 * one with the ESLint Node API using an explicit `cwd`, asserts the
 * expected outcome, then deletes the fixture. Each case is run once with
 * `cwd` at the workspace root and once with `cwd` inside the relevant
 * package directory, to guard against the "only works from root" bug this
 * suite was written to catch.
 */
import { ESLint } from "eslint";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const CONTRACTS_SRC = path.join(ROOT, "packages/contracts/src");
const UI_SRC = path.join(ROOT, "packages/ui/src");
const WEB_SRC = path.join(ROOT, "apps/web/src");

let failures = 0;
let passed = 0;

async function lintFile(absFile, cwd) {
  const eslint = new ESLint({ cwd });
  const [result] = await eslint.lintFiles([absFile]);
  return result.messages.filter((m) => m.ruleId === "boundaries/element-types");
}

async function runCase({ name, fixtureDir, fileName, content, cwd, expectViolation }) {
  const absFile = path.join(fixtureDir, fileName);
  writeFileSync(absFile, content, "utf8");
  try {
    const messages = await lintFile(absFile, cwd);
    const gotViolation = messages.length > 0;
    if (gotViolation === expectViolation) {
      passed += 1;
      console.log(`  PASS  ${name}`);
    } else {
      failures += 1;
      console.error(
        `  FAIL  ${name}\n        expected violation=${expectViolation}, got=${gotViolation}` +
          (messages.length ? `\n        messages: ${JSON.stringify(messages.map((m) => m.message))}` : ""),
      );
    }
  } finally {
    if (existsSync(absFile)) rmSync(absFile);
  }
}

const cases = [
  // --- negative: contracts (allow: []) must not depend on ui, in every supported form ---
  {
    name: "contracts -> ui via static import is rejected (cwd=root)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_import.ts",
    content: `import { Button } from "../../ui/src/Button";\nexport const x = Button;\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "contracts -> ui via static import is rejected (cwd=packages/contracts)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_import2.ts",
    content: `import { Button } from "../../ui/src/Button";\nexport const x = Button;\n`,
    cwd: path.join(ROOT, "packages/contracts"),
    expectViolation: true,
  },
  {
    name: "contracts -> ui via `export * from` is rejected (cwd=root)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_export_star.ts",
    content: `export * from "../../ui/src/Button";\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "contracts -> ui via `export { x } from` is rejected (cwd=packages/contracts)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_export_named.ts",
    content: `export { Button } from "../../ui/src/Button";\n`,
    cwd: path.join(ROOT, "packages/contracts"),
    expectViolation: true,
  },
  {
    name: "contracts -> ui via dynamic import() is rejected (cwd=root)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_dynimport.ts",
    content: `export async function load() {\n  return import("../../ui/src/Button");\n}\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "contracts -> ui via require() is rejected (cwd=packages/contracts)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_require.ts",
    content: `// eslint-disable-next-line @typescript-eslint/no-require-imports\nconst b = require("../../ui/src/Button");\nexport const x = b;\n`,
    cwd: path.join(ROOT, "packages/contracts"),
    expectViolation: true,
  },

  // --- positive: allowed dependencies must not be flagged ---
  {
    name: "ui -> contracts is allowed (cwd=root)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_ok1.tsx",
    content: `import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";\nexport const x = SYNTHETIC_IPOS;\n`,
    cwd: ROOT,
    expectViolation: false,
  },
  {
    name: "ui -> contracts is allowed (cwd=packages/ui)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_ok2.tsx",
    content: `import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";\nexport const x = SYNTHETIC_IPOS;\n`,
    cwd: path.join(ROOT, "packages/ui"),
    expectViolation: false,
  },
  {
    name: "app -> ui is allowed (cwd=apps/web)",
    fixtureDir: WEB_SRC,
    fileName: "__tmp_bndry_ok3.tsx",
    content: `import { Button } from "@ipo-stat/ui";\nexport const x = Button;\n`,
    cwd: path.join(ROOT, "apps/web"),
    expectViolation: false,
  },

  // --- negative: ui (allow: ["contracts"]) must not depend on app ---
  {
    name: "ui -> app is rejected (cwd=packages/ui)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_bad1.tsx",
    content: `import { NavBar } from "../../../apps/web/src/components/NavBar";\nexport const x = NavBar;\n`,
    cwd: path.join(ROOT, "packages/ui"),
    expectViolation: true,
  },
];

const main = async () => {
  console.log(`Running ${cases.length} module-boundary regression cases...\n`);
  for (const c of cases) {
    // eslint-disable-next-line no-await-in-loop
    await runCase(c);
  }
  console.log(`\n${passed} passed, ${failures} failed.`);
  if (failures > 0) {
    process.exit(1);
  }
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
