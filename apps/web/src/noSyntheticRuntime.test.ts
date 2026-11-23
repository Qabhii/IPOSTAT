/**
 * Owner real-data directive (2026-11-23), Stage 1 acceptance: no runtime
 * source can reach or render synthetic IPO data. Scans every non-test source
 * file in apps/web/src and packages/ui/src, plus the contracts runtime entry.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../../..");

function runtimeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "test-support" ? [] : runtimeFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const FILES = [...runtimeFiles(path.join(ROOT, "apps/web/src")), ...runtimeFiles(path.join(ROOT, "packages/ui/src"))];

const FORBIDDEN: Array<[string, RegExp]> = [
  ["synthetic fixture exports", /\bSYNTHETIC_[A-Z_]+\b/],
  ["test-only contracts entry", /@ipo-stat\/contracts\/testing/],
  ["test-support folder", /test-support/],
  ["fixtures module", /["'][^"']*fixtures["']/],
  ["retired demo IPO ids", /demo-(mb|sme)-\d+/],
  ["demo IPO names or demo copy", /\bDemo [A-Z]/],
  ["snapshot fixture module", /snapshotData/],
];

describe("no synthetic data on runtime paths", () => {
  it("scans a meaningful set of runtime files", () => {
    expect(FILES.length).toBeGreaterThan(20);
  });

  for (const [label, pattern] of FORBIDDEN) {
    it(`no runtime file references ${label}`, () => {
      const offenders = FILES.filter((f) => pattern.test(readFileSync(f, "utf8"))).map((f) => path.relative(ROOT, f));
      expect(offenders).toEqual([]);
    });
  }

  it("no runtime string or JSX text uses demo/prototype wording (comments excluded)", () => {
    // `placeholder` is allowed here only as the technical HTML attribute/prop
    // name; the rendered placeholder values are checked in userFacingCopy.test.
    const wording = /\b(demo|synthetic|mock(ed)?|prototype|samples?|fake|coming soon|soon)\b/i;
    const offenders = FILES.flatMap((f) => {
      const code = readFileSync(f, "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/(^|[^:])\/\/.*$/gm, "$1")
        .replace(/\{\/\*[\s\S]*?\*\/\}/g, "");
      const m = wording.exec(code);
      return m ? [`${path.relative(ROOT, f)}: "${m[0]}"`] : [];
    });
    expect(offenders).toEqual([]);
  });

  it("the contracts runtime entry does not export the fixtures", () => {
    const index = readFileSync(path.join(ROOT, "packages/contracts/src/index.ts"), "utf8");
    expect(index).not.toMatch(/export \* from "\.\/fixtures"/);
  });
});
