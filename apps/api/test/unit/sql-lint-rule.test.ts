/**
 * Regression test for the parameterized-SQL lint rule (.eslintrc.cjs override
 * for apps/api/src): runs the real ESLint CLI on a temporary file.
 */
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../../../..");
const ESLINT = path.join(ROOT, "node_modules/.bin/eslint");

function lint(source: string): Array<{ line: number; ruleId: string | null }> {
  const file = path.join(ROOT, "apps/api/src", `__tmp_sql_rule_${process.pid}.ts`);
  writeFileSync(file, source, "utf8");
  try {
    const run = spawnSync(ESLINT, ["--format", "json", file], { cwd: ROOT, encoding: "utf8" });
    const parsed = JSON.parse(run.stdout) as Array<{ messages: Array<{ line: number; ruleId: string | null }> }>;
    return parsed.flatMap((f) => f.messages).filter((m) => m.ruleId === "no-restricted-syntax");
  } finally {
    rmSync(file, { force: true });
  }
}

const PRELUDE = "declare const c: { query(t: string, v?: unknown[]): void };\ndeclare const id: string;\n";

describe("parameterized SQL lint rule", () => {
  it("rejects template substitution and concatenation in .query()", () => {
    const messages = lint(
      PRELUDE +
        "c.query(`SELECT * FROM t WHERE id = ${id}`);\n" +
        'c.query("SELECT * FROM t WHERE id = " + id);\n',
    );
    expect(messages.map((m) => m.line)).toEqual([3, 4]);
  });

  it("allows parameterized and constant SQL", () => {
    const messages = lint(
      PRELUDE + 'c.query("SELECT * FROM t WHERE id = $1", [id]);\nc.query(`SELECT 1`);\n',
    );
    expect(messages).toEqual([]);
  });
});
