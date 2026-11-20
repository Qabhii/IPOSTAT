/**
 * A06 targeted remediation of F02 (MAJOR): the restrictive, auditable
 * migration format, checked before any database work. Database-level proof
 * (production migrate() on PostgreSQL 17, no durable change) is in
 * test/integration/migrate.test.ts.
 */
import { describe, expect, it } from "vitest";
import { MigrationError, validateMigrationSql } from "../../src/db/migrate.ts";
import { topLevelStatements } from "../../src/db/sql-lexer.ts";

function verdict(sql: string): string {
  try {
    validateMigrationSql("0002_t.sql", sql);
    return "accepted";
  } catch (err) {
    expect(err).toBeInstanceOf(MigrationError);
    return (err as Error).message;
  }
}

/** The continued E-string payload reproduced against PostgreSQL 17 at a744775. */
export const CONTINUED_E_STRING_BYPASS =
  "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\n" +
  "SELECT E'a'\n" +
  "'\\' ; SELECT 1 ; ' ; COMMIT; SELECT 'x\n" +
  "' ; -- '\n";

describe("restrictive format: the reproduced bypass", () => {
  it("rejects the continued E-string payload before the database is touched", () => {
    expect(verdict(CONTINUED_E_STRING_BYPASS)).toMatch(/backslash/);
  });

  it("would still reject it for the E-string even without the backslash rule", () => {
    expect(verdict(CONTINUED_E_STRING_BYPASS.replace("\\", "x"))).toMatch(/escape-string literal/);
  });
});

describe("restrictive format: no backslash anywhere", () => {
  it.each([
    ["standard string", "SELECT 'a\\b';"],
    ["standard string before COMMIT", "SELECT 'a\\'; COMMIT; --'"],
    ["line comment", "-- path C:\\temp\nSELECT 1;"],
    ["block comment", "/* \\ */ SELECT 1;"],
    ["quoted identifier", 'SELECT 1 AS "a\\b";'],
    ["dollar-quoted body", "DO $$ BEGIN RAISE NOTICE 'x\\y'; END $$;"],
    ["psql meta-command", "\\connect other\nSELECT 1;"],
  ])("%s", (_label, sql) => {
    expect(verdict(sql)).toMatch(/contains a backslash \(line \d+\)/);
  });

  it("reports the line of the backslash", () => {
    expect(verdict("SELECT 1;\nSELECT 2;\nSELECT '\\';")).toContain("(line 3)");
  });
});

describe("restrictive format: printable ASCII, tab and newlines only", () => {
  it.each([
    ["accented letter in a comment", "-- caf\u00e9\nSELECT 1;"],
    ["non-breaking space", "SELECT\u00a01;"],
    ["zero-width space", "SELECT 1;\u200b"],
    ["right-to-left override", "SELECT '\u202e';"],
    ["NUL", "SELECT 1;\u0000"],
    ["vertical tab", "SELECT\u000b1;"],
    ["form feed", "SELECT 1;\u000c"],
    ["DEL", "SELECT 1;\u007f"],
    ["emoji", "-- \u{1F600}\nSELECT 1;"],
  ])("rejects %s", (_label, sql) => {
    expect(verdict(sql)).toMatch(/outside printable ASCII/);
  });

  it("never echoes the offending character", () => {
    expect(verdict("-- caf\u00e9\nSELECT 1;")).not.toContain("\u00e9");
  });

  it("accepts tab, LF and CRLF", () => {
    expect(verdict("SELECT\t1;\r\nSELECT 2;\n")).toBe("accepted");
  });
});

describe("restrictive format: escape-string and Unicode-escape forms", () => {
  it.each([
    ["E-string", "SELECT E'abc';"],
    ["lower-case e-string", "SELECT e'abc';"],
    ["E-string on a later line", "SELECT 1;\nSELECT\nE'abc';"],
    ["E-string continuation", "SELECT E'a'\n'b';"],
  ])("rejects %s", (_label, sql) => {
    expect(verdict(sql)).toMatch(/escape-string literal \(E'\.\.\.'\)/);
  });

  it.each([
    ["U& string", "SELECT U&'d0061t';"],
    ["lower-case u& string", "SELECT u&'abc';"],
    ["U& identifier", 'SELECT 1 AS U&"x";'],
    ["UESCAPE clause", "SELECT U&'d!0061t' UESCAPE '!';"],
  ])("rejects %s", (_label, sql) => {
    expect(verdict(sql)).toMatch(/Unicode-escape form \(U&\)/);
  });
});

describe("restrictive format: what stays allowed", () => {
  it.each([
    ["standard string continuation across lines", "SELECT 'a'\n'b';"],
    ["doubled quotes", "SELECT 'it''s; COMMIT;';"],
    ["COMMIT inside a string, comment and dollar body", "SELECT 'COMMIT;'; -- COMMIT;\nDO $$ BEGIN RAISE NOTICE 'COMMIT;'; END $$;"],
    ["multiline statement with block comment", "CREATE TABLE ipostat_meta.t (\n  id int /* ; COMMIT; */,\n  note text\n);"],
    ["typed literal after a word ending in e (not an E prefix)", "SELECT date '2026-01-01';"],
    ["bit and hex strings", "SELECT B'101', X'1F';"],
    ["repository 0001", "CREATE SCHEMA IF NOT EXISTS ipostat;\nREVOKE CREATE ON SCHEMA public FROM PUBLIC;"],
  ])("%s", (_label, sql) => {
    expect(verdict(sql)).toBe("accepted");
  });

  it("still rejects transaction control and the string-semantics setting", () => {
    expect(verdict("SELECT 1; COMMIT;")).toContain("(COMMIT)");
    expect(verdict("SET standard_conforming_strings = on;")).toMatch(/mentions standard_conforming_strings/);
  });
});

describe("statement texts sent to the server, one per message", () => {
  it("are the raw source of each statement without its semicolon", () => {
    const s = topLevelStatements("CREATE TABLE a (id int);\n-- note ; here\nINSERT INTO a VALUES (1);\n");
    expect(s.map((x) => x.text.trim())).toEqual(["CREATE TABLE a (id int)", "-- note ; here\nINSERT INTO a VALUES (1)"]);
  });

  it("skip chunks that hold only comments and whitespace", () => {
    expect(topLevelStatements("SELECT 1; -- trailing\n/* only */ ;  ").map((x) => x.keywords[0])).toEqual(["SELECT"]);
  });

  it("keep literal-only chunks so the server rejects them instead of silently dropping them", () => {
    const s = topLevelStatements("'abc'; SELECT 1;");
    expect(s).toHaveLength(2);
    expect(s[0]?.keywords).toEqual([]);
    expect(s[0]?.text).toBe("'abc'");
  });

  it("keep semicolons inside literals, identifiers, comments and dollar quotes", () => {
    const s = topLevelStatements("SELECT 'a;b', \"c;d\" /* ; */ , $$e;f$$;");
    expect(s).toHaveLength(1);
    expect(s[0]?.text).toBe("SELECT 'a;b', \"c;d\" /* ; */ , $$e;f$$");
  });
});

describe("restrictive format: CR only as part of CRLF (R1)", () => {
  it.each([
    ["hidden COMMIT WORK", "CREATE TABLE t (id int);\n--\rCOMMIT\nWORK;\n", 2],
    ["hidden COMMIT AND NO CHAIN", "CREATE TABLE t (id int);\n-- note\rCOMMIT\nAND NO CHAIN;\n", 2],
    ["hidden END WORK", "CREATE TABLE t (id int);\n--\rEND\nWORK;\n", 2],
    ["hidden INSERT", "CREATE TABLE t (id int);\n--\rINSERT INTO t\nVALUES (1);\n", 2],
    ["lone CR as the first character", "\rSELECT 1;", 1],
    ["lone CR at end of file", "SELECT 1;\r", 1],
    ["CR CR LF", "SELECT 1;\r\r\nSELECT 2;", 1],
    ["lone CR inside a string literal", "SELECT 'a\rb';", 1],
    ["lone CR inside a block comment", "/* a\rb */ SELECT 1;", 1],
  ])("rejects %s and reports the line", (_label, sql, line) => {
    expect(verdict(sql)).toBe(
      `Migration 0002_t.sql contains a carriage return not followed by a line feed (line ${line}); use LF or CRLF line endings`,
    );
  });

  it.each([
    ["CRLF throughout", "-- note; COMMIT;\r\nCREATE TABLE t (id int);\r\nINSERT INTO t\r\nVALUES (1);\r\n"],
    ["mixed LF and CRLF", "-- note\nCREATE TABLE t (id int);\r\n-- x\r\nSELECT 1;\n"],
    ["CRLF inside a string literal", "SELECT 'a\r\nb';\r\n"],
  ])("accepts %s", (_label, sql) => {
    expect(verdict(sql)).toBe("accepted");
  });
});
