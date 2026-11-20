/**
 * Minimal PostgreSQL lexer for migration validation (Codex 2A.1 finding F02).
 *
 * Purpose: find every TOP-LEVEL statement in a migration file and the
 * keywords it starts with, so transaction-control statements are rejected
 * wherever they appear, including after other SQL on the same line
 * (`CREATE TABLE t (id int); COMMIT;`). A line-start regex cannot do that.
 *
 * It recognizes, and skips the contents of:
 *   -- line comments (ended by CR or LF, as in PostgreSQL) and nested
 *     slash-star block comments
 *   'standard strings' with '' escapes (standard_conforming_strings = on,
 *     the PostgreSQL default since 9.1), including U&'...' and B'...'/X'...'
 *   E'escape strings' with backslash escapes
 *   "quoted identifiers" with "" escapes
 *   $$dollar quotes$$ and $tag$tagged dollar quotes$tag$; `$1` parameters and
 *     `$` inside identifiers are not dollar quotes
 * and splits statements at semicolons outside all of the above.
 *
 * Anything it cannot tokenize (an unterminated string, comment, identifier or
 * dollar quote) is an error: the file is rejected rather than guessed at.
 *
 * Limitation, by design: SQL-standard function bodies (`BEGIN ATOMIC ... END`)
 * contain top-level semicolons, so their inner statements look top-level and a
 * trailing `END` is rejected. Such migrations fail closed; use a dollar-quoted
 * body instead.
 */

export class SqlLexError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SqlLexError";
  }
}

export interface TopLevelStatement {
  /** 1-based line on which the statement's first keyword appears. */
  line: number;
  /** Leading words of the statement, upper-cased, comments and literals removed (at most 3). */
  keywords: string[];
  /** The statement's raw source text, without its terminating semicolon. */
  text: string;
  /**
   * Lexical forms used by the statement that the restrictive migration format
   * rejects: "escape-string" (E'...') and "unicode-escape" (U&'...' or U&"...").
   */
  forms: string[];
}

const IDENT_CHAR = /[A-Za-z0-9_$\u0080-￿]/;
const DOLLAR_TAG = /^\$([A-Za-z_\u0080-￿][A-Za-z0-9_\u0080-￿]*)?\$/;

/**
 * Returns the top-level statements of `sql`. Literal, identifier and comment
 * contents are replaced with a single space so their words never count as
 * keywords.
 */
export function topLevelStatements(sql: string): TopLevelStatement[] {
  const statements: TopLevelStatement[] = [];
  let current = "";
  let currentLine = 1;
  let line = 1;
  let i = 0;
  const n = sql.length;
  // Raw-text bookkeeping for the statement being scanned.
  let start = 0;
  let sawToken = false; // any code or literal, i.e. more than comments and whitespace
  let forms = new Set<string>();

  // A statement is emitted when it contains anything besides comments and
  // whitespace, even if that is only a literal, so nothing is ever silently
  // dropped: such text is still sent to (and rejected by) the server.
  const flush = (end: number) => {
    if (sawToken) {
      const words = current.trim().split(/\s+/).filter(Boolean);
      statements.push({
        line: currentLine,
        keywords: words.slice(0, 3).map((w) => w.toUpperCase()),
        text: sql.slice(start, end),
        forms: [...forms],
      });
    }
    current = "";
    sawToken = false;
    forms = new Set();
  };

  const advance = (to: number) => {
    for (let k = i; k < to; k += 1) if (sql[k] === "\n") line += 1;
    i = to;
  };

  while (i < n) {
    const ch = sql[i]!;
    const next = sql[i + 1];

    if (current.trim() === "" && !/\s/.test(ch)) currentLine = line;

    // -- line comment. PostgreSQL ends it at CR OR LF (scan.l:
    // `non_newline [^\n\r]`); ending it at LF only let `--\rCOMMIT\nWORK`
    // hide a COMMIT WORK from this lexer (Codex 2A.1 R1). The restrictive
    // format also rejects any CR not followed by LF, so both rules agree.
    if (ch === "-" && next === "-") {
      const end = sql.slice(i).search(/[\r\n]/);
      advance(end === -1 ? n : i + end);
      current += " ";
      continue;
    }

    // /* block comment */, nestable in PostgreSQL
    if (ch === "/" && next === "*") {
      let depth = 1;
      let k = i + 2;
      while (k < n && depth > 0) {
        if (sql[k] === "/" && sql[k + 1] === "*") {
          depth += 1;
          k += 2;
        } else if (sql[k] === "*" && sql[k + 1] === "/") {
          depth -= 1;
          k += 2;
        } else {
          k += 1;
        }
      }
      if (depth > 0) throw new SqlLexError(`Unterminated block comment starting on line ${line}`);
      advance(k);
      current += " ";
      continue;
    }

    // 'string' or E'escape string' (prefix letter already consumed as a word char)
    if (ch === "'") {
      sawToken = true;
      const prefix = previousWord(current);
      const escapeString = /^[eE]$/.test(prefix);
      if (escapeString) forms.add("escape-string");
      if (/[uU]&$/.test(current)) forms.add("unicode-escape");
      let k = i + 1;
      for (;;) {
        if (k >= n) throw new SqlLexError(`Unterminated string literal starting on line ${line}`);
        if (escapeString && sql[k] === "\\") {
          k += 2;
          continue;
        }
        if (sql[k] === "'") {
          if (sql[k + 1] === "'") {
            k += 2;
            continue;
          }
          break;
        }
        k += 1;
      }
      advance(k + 1);
      current += " ";
      continue;
    }

    // "quoted identifier"
    if (ch === '"') {
      sawToken = true;
      if (/[uU]&$/.test(current)) forms.add("unicode-escape");
      let k = i + 1;
      for (;;) {
        if (k >= n) throw new SqlLexError(`Unterminated quoted identifier starting on line ${line}`);
        if (sql[k] === '"') {
          if (sql[k + 1] === '"') {
            k += 2;
            continue;
          }
          break;
        }
        k += 1;
      }
      advance(k + 1);
      current += " ";
      continue;
    }

    // $tag$ dollar quote $tag$ (not $1, not part of an identifier)
    if (ch === "$" && !(i > 0 && IDENT_CHAR.test(sql[i - 1]!))) {
      const match = DOLLAR_TAG.exec(sql.slice(i));
      if (match) {
        const tag = match[0];
        const close = sql.indexOf(tag, i + tag.length);
        if (close === -1) throw new SqlLexError(`Unterminated dollar-quoted string starting on line ${line}`);
        sawToken = true;
        advance(close + tag.length);
        current += " ";
        continue;
      }
    }

    if (ch === ";") {
      const end = i;
      advance(i + 1);
      flush(end);
      start = i;
      continue;
    }

    if (!/\s/.test(ch)) sawToken = true;
    current += ch;
    advance(i + 1);
  }
  flush(n);
  return statements;
}

/** The trailing run of identifier characters in `text` (used to spot E'...'). */
function previousWord(text: string): string {
  const match = /[A-Za-z0-9_$]+$/.exec(text);
  return match ? match[0] : "";
}

/** Statements that end, open or split the runner's transaction. */
export function transactionControlKeyword(keywords: readonly string[]): string | undefined {
  const [first, second] = keywords;
  switch (first) {
    case "BEGIN":
    case "COMMIT":
    case "ROLLBACK":
    case "ABORT":
    case "END":
    case "SAVEPOINT":
    case "RELEASE":
      return first;
    case "START":
      return second === "TRANSACTION" ? "START TRANSACTION" : undefined;
    case "PREPARE":
      return second === "TRANSACTION" ? "PREPARE TRANSACTION" : undefined;
    // A procedure may issue COMMIT; there is no legitimate need in a migration.
    case "CALL":
      return "CALL";
    default:
      return undefined;
  }
}
