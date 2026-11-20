/**
 * Codex F02: transaction-control detection is SQL-aware. Statements are found
 * at top level wherever they appear; words inside comments, strings, quoted
 * identifiers and dollar quotes never count.
 */
import { describe, expect, it } from "vitest";
import { SqlLexError, topLevelStatements, transactionControlKeyword } from "../../src/db/sql-lexer.ts";
import { assertNoTransactionControl, MigrationError, validateMigrationSql } from "../../src/db/migrate.ts";

function rejects(sql: string): string | undefined {
  try {
    assertNoTransactionControl("0001_t.sql", sql);
    return undefined;
  } catch (err) {
    expect(err).toBeInstanceOf(MigrationError);
    return (err as Error).message;
  }
}

describe("rejects top-level transaction control anywhere in the file", () => {
  it.each([
    ["COMMIT after a statement on the same line", "CREATE TABLE t (id int); COMMIT;", "COMMIT"],
    ["ROLLBACK after a statement on the same line", "CREATE TABLE t (id int); ROLLBACK;", "ROLLBACK"],
    ["lower case", "create table t (id int); commit;", "COMMIT"],
    ["no trailing semicolon", "CREATE TABLE t (id int); COMMIT", "COMMIT"],
    ["after a comment on the same line", "SELECT 1; /* note */ COMMIT;", "COMMIT"],
    ["comment splitting the keyword from the semicolon", "SELECT 1; COMMIT/* x */;", "COMMIT"],
    ["after a line comment line", "SELECT 1; -- next\nCOMMIT;", "COMMIT"],
    ["after a string containing a semicolon", "SELECT 'a;b'; COMMIT;", "COMMIT"],
    ["after a dollar quote", "DO $$ BEGIN NULL; END $$; COMMIT;", "COMMIT"],
    ["COMMIT AND CHAIN", "SELECT 1; COMMIT AND CHAIN;", "COMMIT"],
    ["COMMIT PREPARED", "SELECT 1; COMMIT PREPARED 'x';", "COMMIT"],
    ["ROLLBACK TO SAVEPOINT", "SELECT 1; ROLLBACK TO SAVEPOINT s;", "ROLLBACK"],
    ["ABORT", "SELECT 1; ABORT;", "ABORT"],
    ["END", "SELECT 1; END;", "END"],
    ["BEGIN", "BEGIN; SELECT 1;", "BEGIN"],
    ["START TRANSACTION", "SELECT 1;START TRANSACTION;", "START TRANSACTION"],
    ["SAVEPOINT", "SELECT 1; SAVEPOINT s1;", "SAVEPOINT"],
    ["RELEASE", "SELECT 1; RELEASE SAVEPOINT s1;", "RELEASE"],
    ["PREPARE TRANSACTION", "SELECT 1; PREPARE TRANSACTION 'gx';", "PREPARE TRANSACTION"],
    ["CALL", "SELECT 1; CALL do_commit();", "CALL"],
    ["after an E-string with an escaped quote", "SELECT E'it\\'s;'; COMMIT;", "COMMIT"],
    ["after a doubled-quote string", "SELECT 'it''s;'; COMMIT;", "COMMIT"],
    ["after a quoted identifier containing a semicolon", 'SELECT 1 AS "a;b"; COMMIT;', "COMMIT"],
    ["after a tagged dollar quote containing $$", "SELECT $fn$ a $$ ; b $fn$; COMMIT;", "COMMIT"],
    ["after a nested block comment", "SELECT 1; /* a /* b */ ; */ COMMIT;", "COMMIT"],
  ])("%s", (_label, sql, keyword) => {
    expect(rejects(sql)).toContain(`(${keyword})`);
  });

  it("reports the line of the offending statement", () => {
    expect(rejects("CREATE TABLE a (id int);\n\nCREATE TABLE b (id int); COMMIT;\n")).toContain("on line 3");
  });
});

describe("allows the same words where they are not statements", () => {
  it.each([
    ["line comment", "-- COMMIT;\nSELECT 1;"],
    ["block comment", "/* COMMIT; ROLLBACK; */ SELECT 1;"],
    ["nested block comment", "/* outer /* COMMIT; */ still comment; */ SELECT 1;"],
    ["string literal", "SELECT 'COMMIT; ROLLBACK;';"],
    ["E-string with escaped quote", "SELECT E'\\'; COMMIT; \\'';"],
    ["doubled quotes", "SELECT 'x''; COMMIT; ''y';"],
    ["quoted identifier", 'CREATE TABLE "commit" (id int); SELECT "COMMIT; x" FROM t;'],
    ["dollar-quoted function body", "CREATE FUNCTION f() RETURNS void LANGUAGE plpgsql AS $$ BEGIN COMMIT; END $$;"],
    ["tagged dollar quote", "CREATE FUNCTION f() RETURNS text LANGUAGE sql AS $body$ SELECT 'x'; $body$;"],
    ["DO block", "DO $$ BEGIN RAISE NOTICE 'ok'; END $$;"],
    ["$1 is not a dollar quote", "PREPARE p(int) AS SELECT $1; SELECT 1;"],
    ["identifier containing $", "CREATE TABLE a$b (id int); SELECT 1;"],
    ["column named begin", "CREATE TABLE t (\"begin\" int, end_at int); SELECT 1;"],
    ["PREPARE of a statement", "PREPARE q AS SELECT 1;"],
    ["START of something else is not START TRANSACTION", "SELECT 1;"],
  ])("%s", (_label, sql) => {
    expect(rejects(sql)).toBeUndefined();
  });
});

describe("fails closed when the file cannot be tokenized", () => {
  it.each([
    ["unterminated string", "SELECT 'abc; COMMIT;"],
    ["unterminated E-string", "SELECT E'abc\\'; COMMIT;"],
    ["unterminated quoted identifier", 'SELECT "abc; COMMIT;'],
    ["unterminated block comment", "SELECT 1; /* COMMIT;"],
    ["unterminated nested comment", "SELECT 1; /* a /* b */ COMMIT;"],
    ["unterminated dollar quote", "SELECT $$ COMMIT;"],
  ])("%s", (_label, sql) => {
    expect(rejects(sql)).toMatch(/could not be tokenized/);
  });

  it("rejects a file with only comments", () => {
    expect(rejects("-- nothing\n/* here */")).toMatch(/contains no statements/);
  });

  it("rejects SQL-standard BEGIN ATOMIC bodies (documented, fails closed)", () => {
    expect(
      rejects("CREATE FUNCTION f() RETURNS int LANGUAGE sql BEGIN ATOMIC SELECT 1; END;"),
    ).toContain("(END)");
  });
});

describe("topLevelStatements", () => {
  it("splits on top-level semicolons only and blanks literals", () => {
    const s = topLevelStatements("SELECT 'a;b' AS x; -- c;\nINSERT INTO t VALUES ($$;$$); SELECT 2");
    expect(s.map((x) => x.keywords[0])).toEqual(["SELECT", "INSERT", "SELECT"]);
    expect(s.map((x) => x.line)).toEqual([1, 2, 2]);
  });

  it("throws SqlLexError on unterminated input", () => {
    expect(() => topLevelStatements("SELECT 'x")).toThrow(SqlLexError);
  });

  it("classifies keywords", () => {
    expect(transactionControlKeyword(["START", "TRANSACTION"])).toBe("START TRANSACTION");
    expect(transactionControlKeyword(["START"])).toBeUndefined();
    expect(transactionControlKeyword(["PREPARE", "Q"])).toBeUndefined();
    expect(transactionControlKeyword(["CREATE", "TABLE"])).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// F02 correction pass: adversarial inputs around string semantics.
// The lexer assumes standard_conforming_strings=on; the runner forces it on,
// verifies it, and rejects any file that mentions it.
// ---------------------------------------------------------------------------

describe("F02: files may not touch standard_conforming_strings", () => {
  it.each([
    ["SET", "SET standard_conforming_strings = off; SELECT 1;"],
    ["SET LOCAL", "SET LOCAL standard_conforming_strings TO off; SELECT 1;"],
    ["SET SESSION mixed case", "set session STANDARD_CONFORMING_STRINGS = 'off';"],
    ["RESET", "RESET standard_conforming_strings;"],
    ["set_config in a string argument", "SELECT set_config('standard_conforming_strings', 'off', false);"],
    ["ALTER DATABASE", "ALTER DATABASE ipostat SET standard_conforming_strings = off;"],
    ["ALTER ROLE", "ALTER ROLE CURRENT_USER SET standard_conforming_strings = off;"],
    ["inside a DO body", "DO $$ BEGIN EXECUTE 'SET standard_conforming_strings = off'; END $$;"],
    ["in a comment", "-- standard_conforming_strings is on\nSELECT 1;"],
    [
      "the classic quote-parity attack",
      "SET standard_conforming_strings = off; SELECT 'a\\' , ' ; COMMIT; SELECT ' ';",
    ],
  ])("%s", (_label, sql) => {
    expect(() => validateMigrationSql("0001_t.sql", sql)).toThrow(/mentions standard_conforming_strings/);
  });
});

describe("F02: backslash handling under standard_conforming_strings=on", () => {
  it.each([
    // In a standard string a backslash is an ordinary character, so the
    // string ends at the next quote and COMMIT is top-level.
    ["backslash before the closing quote", "SELECT 'a\\'; COMMIT;"],
    ["backslash-quote then statement", "SELECT 'x\\' ; COMMIT; --'"],
    // In an E-string, \\ is one backslash, so the quote after it closes.
    ["E-string ending in an escaped backslash", "SELECT E'\\\\'; COMMIT;"],
    ["lower-case e prefix", "SELECT e'\\\\'; COMMIT;"],
    ["E-string with escaped quote then real close", "SELECT E'\\''; COMMIT;"],
    ["U&-string is a standard string", "SELECT U&'\\0041\\'; COMMIT;"],
  ])("finds the top-level COMMIT: %s", (_label, sql) => {
    expect(rejects(sql)).toContain("(COMMIT)");
  });

  it.each([
    ["E-string whose escaped quote keeps COMMIT inside", "SELECT E'\\'; COMMIT; '; SELECT 1;"],
    ["identifier ending in e is not an E prefix", 'SELECT "tablee"; SELECT 1;'],
  ])("keeps string contents inside the string: %s", (_label, sql) => {
    expect(rejects(sql)).toBeUndefined();
  });

  it("does not treat a word ending in E as an escape-string prefix", () => {
    // `same'...'` is invalid SQL either way; the lexer must not switch to
    // backslash escapes because the preceding word ends in "e".
    expect(() => topLevelStatements("SELECT same'\\'; COMMIT;")).not.toThrow();
    expect(transactionControlKeyword(topLevelStatements("SELECT same'\\'; COMMIT;")[1]!.keywords)).toBe("COMMIT");
  });
});

describe("R1: -- comments end at CR or LF, as in PostgreSQL (scan.l non_newline = [^\\n\\r])", () => {
  it.each([
    ["COMMIT WORK", "--\rCOMMIT\nWORK;", ["COMMIT", "WORK"], "COMMIT"],
    ["COMMIT AND NO CHAIN", "-- note\rCOMMIT\nAND NO CHAIN;", ["COMMIT", "AND", "NO"], "COMMIT"],
    ["END WORK", "--\rEND\nWORK;", ["END", "WORK"], "END"],
    ["INSERT", "--\rINSERT INTO t\nVALUES (1);", ["INSERT", "INTO", "T"], undefined],
  ])("sees the code after a lone CR: %s", (_label, sql, keywords, control) => {
    const [statement] = topLevelStatements(sql);
    expect(statement?.keywords).toEqual(keywords);
    expect(transactionControlKeyword(statement!.keywords)).toBe(control);
  });

  it("a comment ended by CRLF hides nothing and keeps line numbers", () => {
    const s = topLevelStatements("-- a; COMMIT;\r\nSELECT 1; -- b\r\nSELECT 2;\r\n");
    expect(s.map((x) => [x.line, x.keywords])).toEqual([
      [2, ["SELECT", "1"]],
      [3, ["SELECT", "2"]],
    ]);
  });

  it("assertNoTransactionControl alone (no format rule) now finds the hidden COMMIT", () => {
    expect(rejects("CREATE TABLE t (id int);\n--\rCOMMIT\nWORK;")).toContain("(COMMIT)");
  });
});
