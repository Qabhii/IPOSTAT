import { describe, expect, it } from "vitest";
import {
  ConfigError,
  EXAMPLE_TOKEN_PLACEHOLDER,
  parseApiConfig,
  parseDatabaseConfig,
} from "../../src/config/env.ts";

const TOKEN = "A".repeat(20) + "synthetic-token-value";
const DB_URL = "postgres://synthetic_user:synthetic-pw-123@127.0.0.1:55432/ipostat";

function valid(overrides: Record<string, string | undefined> = {}) {
  return { DATABASE_URL: DB_URL, SVC_WEB_TOKEN: TOKEN, ...overrides };
}

function problemsOf(fn: () => unknown): readonly string[] {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(ConfigError);
    return (err as ConfigError).problems;
  }
  throw new Error("expected a ConfigError");
}

describe("parseApiConfig", () => {
  it("applies safe defaults", () => {
    const config = parseApiConfig(valid());
    expect(config).toMatchObject({
      NODE_ENV: "development",
      LOG_LEVEL: "info",
      API_HOST: "127.0.0.1",
      API_PORT: 4100,
      DB_POOL_MAX: 10,
      DB_CONNECT_TIMEOUT_MS: 2_000,
      DB_STATEMENT_TIMEOUT_MS: 5_000,
      REQUEST_TIMEOUT_MS: 10_000,
      SHUTDOWN_TIMEOUT_MS: 10_000,
    });
  });

  it("copies only declared variables", () => {
    const config = parseApiConfig(valid({ HOME: "/somewhere", AWS_SECRET_ACCESS_KEY: "nope" }));
    expect(Object.keys(config)).not.toContain("HOME");
    expect(Object.keys(config)).not.toContain("AWS_SECRET_ACCESS_KEY");
  });

  it("reports every missing variable at once", () => {
    const problems = problemsOf(() => parseApiConfig({}));
    expect(problems).toEqual(expect.arrayContaining(["DATABASE_URL is required", "SVC_WEB_TOKEN is required"]));
  });

  it.each([
    ["short token", { SVC_WEB_TOKEN: "x".repeat(31) }, "SVC_WEB_TOKEN must be 32 to 256 characters"],
    ["long token", { SVC_WEB_TOKEN: "x".repeat(257) }, "SVC_WEB_TOKEN must be 32 to 256 characters"],
    ["token with spaces", { SVC_WEB_TOKEN: "a b".repeat(20) }, "SVC_WEB_TOKEN may contain only"],
    ["example placeholder", { SVC_WEB_TOKEN: EXAMPLE_TOKEN_PLACEHOLDER }, "still the .env.example placeholder"],
    ["public bind", { API_HOST: "0.0.0.0" }, "API_HOST must be a loopback address"],
    ["LAN bind", { API_HOST: "192.168.1.10" }, "API_HOST must be a loopback address"],
    ["non-postgres URL", { DATABASE_URL: "mysql://u:p@127.0.0.1/db" }, "DATABASE_URL must use the postgres:// scheme"],
    ["remote database", { DATABASE_URL: "postgres://u:p@db.example.com:5432/db" }, "DATABASE_URL must point to a loopback host"],
    ["no database name", { DATABASE_URL: "postgres://u:p@127.0.0.1:5432" }, "DATABASE_URL must name a database"],
    ["unparseable URL", { DATABASE_URL: "not a url" }, "DATABASE_URL must be a valid URL"],
    ["production", { NODE_ENV: "production" }, "NODE_ENV=production is refused"],
    ["unknown NODE_ENV", { NODE_ENV: "staging" }, "NODE_ENV must be development or test"],
    ["port out of range", { API_PORT: "80" }, "API_PORT must be between 1024 and 65535"],
    ["non-numeric pool", { DB_POOL_MAX: "ten" }, "DB_POOL_MAX must be a whole number"],
    ["pool too large", { DB_POOL_MAX: "500" }, "DB_POOL_MAX must be between 1 and 20"],
    ["bad log level", { LOG_LEVEL: "verbose" }, "LOG_LEVEL must be one of"],
  ])("rejects %s", (_name, overrides, expected) => {
    const problems = problemsOf(() => parseApiConfig(valid(overrides)));
    expect(problems.some((p) => p.includes(expected))).toBe(true);
  });

  it("accepts IPv6 and named loopback", () => {
    expect(parseApiConfig(valid({ API_HOST: "::1" })).API_HOST).toBe("::1");
    expect(parseApiConfig(valid({ DATABASE_URL: "postgres://u:p@[::1]:5432/db" })).DATABASE_URL).toContain("[::1]");
    expect(parseApiConfig(valid({ DATABASE_URL: "postgresql://u:p@localhost/db" })).DATABASE_URL).toContain("localhost");
  });

  it("never includes a secret value in error messages", () => {
    const secretPassword = "pw-must-not-leak-9f8e7d";
    const secretToken = "tok-must-not-leak";
    let message = "";
    try {
      parseApiConfig({
        DATABASE_URL: `postgres://u:${secretPassword}@remote.example.com/db`,
        SVC_WEB_TOKEN: secretToken,
        API_HOST: "0.0.0.0",
        LOG_LEVEL: "loud-secret-level",
      });
    } catch (err) {
      message = (err as Error).message;
    }
    expect(message).toContain("DATABASE_URL");
    expect(message).toContain("SVC_WEB_TOKEN");
    for (const secret of [secretPassword, secretToken, "remote.example.com", "loud-secret-level", "0.0.0.0"]) {
      expect(message).not.toContain(secret);
    }
  });
});

describe("parseDatabaseConfig", () => {
  it("does not require API-only variables", () => {
    const config = parseDatabaseConfig({ DATABASE_URL: DB_URL });
    expect(config.DATABASE_URL).toBe(DB_URL);
    expect(Object.keys(config)).not.toContain("SVC_WEB_TOKEN");
  });
});
