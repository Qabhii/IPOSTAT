/**
 * Codex F04: errors are logged as an allow-listed type and code with a fixed
 * message chosen at the call site. The error's own text never reaches logs.
 */
import { describe, expect, it } from "vitest";
import { safeError } from "../../src/logging/logger.ts";
import { bearer, createTestApp } from "../support/app.ts";

const SECRETS = {
  url: "postgres://admin:hunter2@127.0.0.1/ipostat",
  param: "param-value-4242",
  token: "tok_9f8e7d6c5b4a",
  cookie: "session=cookie-secret-77",
};

/** An error shaped like a node-postgres error, carrying secrets in every text field. */
function pgLikeError(): Error {
  return Object.assign(new Error(`invalid input syntax for type integer: "${SECRETS.param}" via ${SECRETS.url}`), {
    code: "22P02",
    detail: `Key (token)=(${SECRETS.token}) ${SECRETS.cookie}`,
    hint: SECRETS.url,
    where: SECRETS.param,
  });
}

describe("safeError", () => {
  it("keeps only an allow-listed type and code", () => {
    expect(safeError(pgLikeError())).toEqual({ type: "Error", code: "22P02" });
    expect(JSON.stringify(safeError(pgLikeError()))).not.toMatch(/hunter2|param-value|tok_|cookie-secret/);
  });

  it.each([
    ["SQLSTATE", "57014", true],
    ["Fastify", "FST_ERR_BAD_URL", true],
    ["Node", "ERR_HTTP_REQUEST_TIMEOUT", true],
    ["system", "ECONNREFUSED", true],
    ["free text", "password=leak", false],
    ["lower case", "econnrefused", false],
    ["too long SQLSTATE-like", "570144", false],
  ])("code allow-list: %s", (_label, code, kept) => {
    const log = safeError(Object.assign(new Error("x"), { code }));
    expect(log.code === code).toBe(kept);
  });

  it("does not trust arbitrary error names", () => {
    const err = new Error("x");
    err.name = "postgres://u:pw@h/db";
    expect(safeError(err)).toEqual({ type: "Error" });
    const typed = new TypeError("x");
    expect(safeError(typed)).toEqual({ type: "TypeError" });
  });

  it("handles non-Error values without inspecting them", () => {
    expect(safeError(SECRETS.url)).toEqual({ type: "NonError" });
  });
});

describe("error logging path end to end", () => {
  it("logs a thrown driver-style error with no message, detail, SQL parameters, URL, token or cookie", async () => {
    const t = createTestApp();
    t.app.get("/v1/__test/pg-error", async () => {
      throw pgLikeError();
    });
    const res = await t.app.inject({
      method: "GET",
      url: "/v1/__test/pg-error",
      headers: { ...bearer(t.token), cookie: SECRETS.cookie },
    });
    expect(res.statusCode).toBe(500);
    const text = t.logs.text;
    expect(text).toContain('"msg":"unhandled error"');
    expect(text).toContain('"code":"22P02"');
    for (const secret of [...Object.values(SECRETS), "hunter2", "invalid input syntax", t.token]) {
      expect(text).not.toContain(secret);
      expect(res.body).not.toContain(secret);
    }
    await t.app.close();
    await t.pool.end();
  });

  it("logs a pino-serialized `err` with placeholders instead of its text", async () => {
    const t = createTestApp();
    t.app.log.error({ err: pgLikeError() }, "fixed diagnostic");
    const record = t.logs.records().find((r) => r.msg === "fixed diagnostic");
    expect(record?.err).toEqual({ type: "Error", code: "22P02", message: "[omitted]", stack: "[omitted]" });
    expect(t.logs.text).not.toMatch(/hunter2|param-value|tok_|cookie-secret/);
    await t.app.close();
    await t.pool.end();
  });
});
