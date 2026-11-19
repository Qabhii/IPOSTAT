import { describe, expect, it } from "vitest";
import { REDACTED, safeError, scrubSecrets } from "../../src/logging/logger.ts";

describe("scrubSecrets", () => {
  it.each([
    ["connection string", "failed: postgres://user:pa55@127.0.0.1:5432/db", "pa55"],
    ["postgresql scheme", "postgresql://u:topsecret@localhost/db?sslmode=disable", "topsecret"],
    ["bearer token", "header was Bearer abc.def-ghi", "abc.def-ghi"],
    ["password=", "password=s3cr3t host=x", "s3cr3t"],
    ["token:", 'token: "qwerty"', "qwerty"],
    ["api_key", "api_key=K-123", "K-123"],
    ["cookie", "cookie=session-xyz", "session-xyz"],
  ])("removes a %s", (_name, input, secret) => {
    const out = scrubSecrets(input);
    expect(out).not.toContain(secret);
    expect(out).toContain(REDACTED);
  });

  it("leaves ordinary text alone", () => {
    expect(scrubSecrets("relation does not exist")).toBe("relation does not exist");
  });

  it("bounds message length", () => {
    expect(scrubSecrets("a".repeat(5_000)).length).toBeLessThanOrEqual(501);
  });
});

describe("safeError", () => {
  it("keeps name, a safe code and a scrubbed message, never the stack", () => {
    const err = Object.assign(new Error("bad postgres://u:pw@localhost/db"), { code: "57014" });
    const log = safeError(err);
    expect(log).toEqual({ type: "Error", code: "57014", message: `bad postgres://${REDACTED}` });
    expect(JSON.stringify(log)).not.toContain("stack");
  });

  it("drops codes that are not simple identifiers", () => {
    const err = Object.assign(new Error("x"), { code: "password=leak" });
    expect(safeError(err).code).toBeUndefined();
  });

  it("handles non-Error values", () => {
    expect(safeError("postgres://u:pw@h/db")).toEqual({ type: "string", message: "non-Error value thrown" });
  });
});
