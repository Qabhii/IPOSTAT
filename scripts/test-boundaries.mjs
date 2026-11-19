#!/usr/bin/env node
/**
 * Automated positive/negative regression suite for the D13 module-boundary
 * ESLint rule (.eslintrc.cjs). Remediation for Milestone 1 Finding 2;
 * rewritten for Milestone 1 Final Corrections item 1 to:
 *   - invoke the real `eslint` CLI as a child process (not the ESLint Node
 *     API's `cwd` option), so the test reflects exactly what a developer or
 *     CI runner actually executes;
 *   - run every case with the child process's cwd at both the workspace
 *     root and inside the relevant package directory;
 *   - prove the fix actually matters, by also running the same cases
 *     against deliberately-mutated copies of the config that lack
 *     `boundaries/root-path` or `boundaries/dependency-nodes`, and asserting
 *     the previously-caught violations go undetected without them (a
 *     regression-of-the-regression-test check).
 */
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ESLINT_BIN = path.join(ROOT, "node_modules/.bin/eslint");
const require = createRequire(import.meta.url);

const CONTRACTS_SRC = path.join(ROOT, "packages/contracts/src");
const UI_SRC = path.join(ROOT, "packages/ui/src");
const WEB_SRC = path.join(ROOT, "apps/web/src");
const API_SRC = path.join(ROOT, "apps/api/src");

let failures = 0;
let passed = 0;

function report(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failures += 1;
    console.error(`  FAIL  ${name}${detail ? `\n        ${detail}` : ""}`);
  }
}

/** Runs the real eslint CLI binary as a child process against one file. */
function lintFileViaChildProcess(absFile, cwd, { configPath } = {}) {
  const cliArgs = [];
  if (configPath) {
    cliArgs.push("--no-eslintrc", "--resolve-plugins-relative-to", ROOT, "--config", configPath);
  }
  cliArgs.push("--format", "json", absFile);

  const result = spawnSync(ESLINT_BIN, cliArgs, {
    cwd,
    encoding: "utf8",
  });
  // ESLint exits 1 when it finds lint errors — that's an expected, non-crash outcome.
  if (result.status === null) {
    throw new Error(`eslint child process did not start: ${result.error}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    throw new Error(
      `Could not parse eslint JSON output (status ${result.status}).\nstdout: ${result.stdout}\nstderr: ${result.stderr}`,
    );
  }
  const messages = parsed.flatMap((f) => f.messages);
  return messages.filter((m) => m.ruleId === "boundaries/element-types");
}

function writeFixture(fixtureDir, fileName, content) {
  const absFile = path.join(fixtureDir, fileName);
  writeFileSync(absFile, content, "utf8");
  return absFile;
}

function removeIfExists(file) {
  if (existsSync(file)) rmSync(file);
}

// ---------------------------------------------------------------------------
// Part 1: real config, via a real child process, from both root and package cwd
// ---------------------------------------------------------------------------

const realConfigCases = [
  {
    name: "contracts -> ui via static import is rejected (child process, cwd=root)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_import.ts",
    content: `import { Button } from "../../ui/src/Button";\nexport const x = Button;\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "contracts -> ui via static import is rejected (child process, cwd=packages/contracts)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_import2.ts",
    content: `import { Button } from "../../ui/src/Button";\nexport const x = Button;\n`,
    cwd: path.join(ROOT, "packages/contracts"),
    expectViolation: true,
  },
  {
    name: "contracts -> ui via `export * from` is rejected (child process, cwd=root)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_export_star.ts",
    content: `export * from "../../ui/src/Button";\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "contracts -> ui via `export { x } from` is rejected (child process, cwd=packages/contracts)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_export_named.ts",
    content: `export { Button } from "../../ui/src/Button";\n`,
    cwd: path.join(ROOT, "packages/contracts"),
    expectViolation: true,
  },
  {
    name: "contracts -> ui via dynamic import() is rejected (child process, cwd=root)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_dynimport.ts",
    content: `export async function load() {\n  return import("../../ui/src/Button");\n}\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "contracts -> ui via require() is rejected (child process, cwd=packages/contracts)",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_require.ts",
    content: `// eslint-disable-next-line @typescript-eslint/no-require-imports\nconst b = require("../../ui/src/Button");\nexport const x = b;\n`,
    cwd: path.join(ROOT, "packages/contracts"),
    expectViolation: true,
  },
  {
    name: "ui -> contracts is allowed (child process, cwd=root)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_ok1.tsx",
    content: `import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";\nexport const x = SYNTHETIC_IPOS;\n`,
    cwd: ROOT,
    expectViolation: false,
  },
  {
    name: "ui -> contracts is allowed (child process, cwd=packages/ui)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_ok2.tsx",
    content: `import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";\nexport const x = SYNTHETIC_IPOS;\n`,
    cwd: path.join(ROOT, "packages/ui"),
    expectViolation: false,
  },
  {
    name: "ui -> contracts re-exported is allowed (child process, cwd=packages/ui)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_ok_reexport.ts",
    content: `export * from "@ipo-stat/contracts";\n`,
    cwd: path.join(ROOT, "packages/ui"),
    expectViolation: false,
  },
  {
    name: "app -> ui is allowed (child process, cwd=apps/web)",
    fixtureDir: WEB_SRC,
    fileName: "__tmp_bndry_ok3.tsx",
    content: `import { Button } from "@ipo-stat/ui";\nexport const x = Button;\n`,
    cwd: path.join(ROOT, "apps/web"),
    expectViolation: false,
  },
  {
    name: "ui -> app is rejected (child process, cwd=packages/ui)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_bad1.tsx",
    content: `import { NavBar } from "../../../apps/web/src/components/NavBar";\nexport const x = NavBar;\n`,
    cwd: path.join(ROOT, "packages/ui"),
    expectViolation: true,
  },
  {
    name: "ui -> app via re-export is rejected (child process, cwd=packages/ui)",
    fixtureDir: UI_SRC,
    fileName: "__tmp_bndry_bad_reexport.ts",
    content: `export * from "../../../apps/web/src/components/NavBar";\n`,
    cwd: path.join(ROOT, "packages/ui"),
    expectViolation: true,
  },
  // Stage 2A.1 (Approval A06): the internal research service is isolated.
  {
    name: "api -> ui is rejected (child process, cwd=root)",
    fixtureDir: API_SRC,
    fileName: "__tmp_bndry_api_ui.ts",
    content: `import { Button } from "../../../packages/ui/src/Button";\nexport const x = Button;\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "api -> ui is rejected (child process, cwd=apps/api)",
    fixtureDir: API_SRC,
    fileName: "__tmp_bndry_api_ui2.ts",
    content: `import { Button } from "../../../packages/ui/src/Button";\nexport const x = Button;\n`,
    cwd: path.join(ROOT, "apps/api"),
    expectViolation: true,
  },
  {
    name: "api -> web is rejected (child process, cwd=apps/api)",
    fixtureDir: API_SRC,
    fileName: "__tmp_bndry_api_web.ts",
    content: `export * from "../../web/src/components/NavBar";\n`,
    cwd: path.join(ROOT, "apps/api"),
    expectViolation: true,
  },
  {
    name: "api -> contracts is rejected (child process, cwd=apps/api)",
    fixtureDir: API_SRC,
    fileName: "__tmp_bndry_api_contracts.ts",
    content: `import { SYNTHETIC_IPOS } from "../../../packages/contracts/src/fixtures";\nexport const x = SYNTHETIC_IPOS;\n`,
    cwd: path.join(ROOT, "apps/api"),
    expectViolation: true,
  },
  {
    name: "web -> api is rejected (child process, cwd=apps/web)",
    fixtureDir: WEB_SRC,
    fileName: "__tmp_bndry_web_api.ts",
    content: `import { buildApp } from "../../api/src/app";\nexport const x = buildApp;\n`,
    cwd: path.join(ROOT, "apps/web"),
    expectViolation: true,
  },
  {
    name: "web -> api via dynamic import() is rejected (child process, cwd=root)",
    fixtureDir: WEB_SRC,
    fileName: "__tmp_bndry_web_api_dyn.ts",
    content: `export async function load() {\n  return import("../../api/src/app");\n}\n`,
    cwd: ROOT,
    expectViolation: true,
  },
  {
    name: "api -> api (internal import) is allowed (child process, cwd=apps/api)",
    fixtureDir: API_SRC,
    fileName: "__tmp_bndry_api_ok.ts",
    content: `import { scrubSecrets } from "./logging/logger";\nexport const x = scrubSecrets;\n`,
    cwd: path.join(ROOT, "apps/api"),
    expectViolation: false,
  },
  {
    name: "web -> contracts is still allowed after the app split (child process, cwd=apps/web)",
    fixtureDir: WEB_SRC,
    fileName: "__tmp_bndry_web_contracts_ok.ts",
    content: `import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";\nexport const x = SYNTHETIC_IPOS;\n`,
    cwd: path.join(ROOT, "apps/web"),
    expectViolation: false,
  },
];

async function runRealConfigCase(c) {
  const absFile = writeFixture(c.fixtureDir, c.fileName, c.content);
  try {
    const messages = lintFileViaChildProcess(absFile, c.cwd);
    const gotViolation = messages.length > 0;
    report(
      c.name,
      gotViolation === c.expectViolation,
      `expected violation=${c.expectViolation}, got=${gotViolation}`,
    );
  } finally {
    removeIfExists(absFile);
  }
}

// ---------------------------------------------------------------------------
// Part 2: prove the fix matters — mutate the real config to remove each
// specific setting this suite depends on, and confirm the previously-caught
// violation now goes UNDETECTED (i.e. the regression test itself fails
// without the fix in place). Each mutated config is used only as an
// explicit `--config` file via `--no-eslintrc`, so the real `.eslintrc.cjs`
// is never touched.
// ---------------------------------------------------------------------------

function loadRealConfigObject() {
  // .eslintrc.cjs has no side effects beyond exporting a plain object.
  const configPath = require.resolve(path.join(ROOT, ".eslintrc.cjs"));
  delete require.cache[configPath];
  return structuredClone(require(configPath));
}

async function runMutationCase({ name, mutate, fixtureDir, fileName, content, cwd }) {
  const config = loadRealConfigObject();
  mutate(config);
  // Written inside the repo (not os.tmpdir()) so relative parser/plugin
  // resolution from the config file's own directory still finds this
  // project's node_modules.
  const scratchRoot = path.join(ROOT, ".tmp-boundaries-mutation");
  mkdirSync(scratchRoot, { recursive: true });
  const tmpDir = mkdtempSync(path.join(scratchRoot, "case-"));
  const configPath = path.join(tmpDir, "mutated.eslintrc.cjs");
  writeFileSync(configPath, `module.exports = ${JSON.stringify(config, null, 2)};\n`, "utf8");

  const absFile = writeFixture(fixtureDir, fileName, content);
  try {
    const messages = lintFileViaChildProcess(absFile, cwd, { configPath });
    const gotViolation = messages.length > 0;
    // The whole point: WITHOUT the fix, the known-bad import must slip
    // through undetected. If it's still caught, the mutation didn't
    // actually remove the protection this test is supposed to prove
    // matters, and that itself is a failure of this check.
    report(
      name,
      gotViolation === false,
      `expected the violation to go UNDETECTED without the fix; got violation=${gotViolation}`,
    );
  } finally {
    removeIfExists(absFile);
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

const mutationCases = [
  {
    name: "WITHOUT boundaries/root-path: contracts -> ui from packages/contracts goes undetected",
    mutate: (config) => {
      delete config.settings["boundaries/root-path"];
    },
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_mut_rootpath.ts",
    content: `import { Button } from "../../ui/src/Button";\nexport const x = Button;\n`,
    cwd: path.join(ROOT, "packages/contracts"),
  },
  {
    name: "WITHOUT boundaries/dependency-nodes: contracts -> ui via `export *` goes undetected",
    mutate: (config) => {
      delete config.settings["boundaries/dependency-nodes"];
    },
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_mut_depnodes.ts",
    content: `export * from "../../ui/src/Button";\n`,
    cwd: ROOT,
  },
];

// ---------------------------------------------------------------------------
// Part 3: confirm the real (unmutated) config still catches both cases above,
// to show the mutation cases above are testing what they claim and the real
// fix remains in force — not just that "some config" fails to catch them.
// ---------------------------------------------------------------------------

const confirmFixStillAppliesCases = [
  {
    name: "Confirms fix: WITH the real config, contracts -> ui from packages/contracts IS caught",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_confirm_rootpath.ts",
    content: `import { Button } from "../../ui/src/Button";\nexport const x = Button;\n`,
    cwd: path.join(ROOT, "packages/contracts"),
    expectViolation: true,
  },
  {
    name: "Confirms fix: WITH the real config, contracts -> ui via `export *` IS caught",
    fixtureDir: CONTRACTS_SRC,
    fileName: "__tmp_bndry_confirm_depnodes.ts",
    content: `export * from "../../ui/src/Button";\n`,
    cwd: ROOT,
    expectViolation: true,
  },
];

const main = async () => {
  console.log(
    `Running ${realConfigCases.length} real-config cases (child process, root + package cwd)...\n`,
  );
  for (const c of realConfigCases) {
    // eslint-disable-next-line no-await-in-loop
    await runRealConfigCase(c);
  }

  console.log(
    `\nRunning ${mutationCases.length} mutation cases (proving the fix matters)...\n`,
  );
  for (const c of mutationCases) {
    // eslint-disable-next-line no-await-in-loop
    await runMutationCase(c);
  }
  rmSync(path.join(ROOT, ".tmp-boundaries-mutation"), { recursive: true, force: true });

  console.log(`\nRunning ${confirmFixStillAppliesCases.length} fix-still-applies cases...\n`);
  for (const c of confirmFixStillAppliesCases) {
    // eslint-disable-next-line no-await-in-loop
    await runRealConfigCase(c);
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
