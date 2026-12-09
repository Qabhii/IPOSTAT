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
    ["no database name", { DATABASE_URL: "postgres://u:p@127.0.0.1:5432" }, "DATABASE_URL must name one database"],
    // F01: options in the URL would override validated settings in the driver.
    ["?host= override", { DATABASE_URL: "postgres://u:p@127.0.0.1/db?host=db.example.com" }, "must not contain query parameters"],
    ["?statement_timeout= override", { DATABASE_URL: "postgres://u:p@127.0.0.1/db?statement_timeout=0" }, "must not contain query parameters"],
    ["?options= override", { DATABASE_URL: "postgres://u:p@127.0.0.1/db?options=-c%20statement_timeout%3D0" }, "must not contain query parameters"],
    ["?sslmode=", { DATABASE_URL: "postgres://u:p@127.0.0.1/db?sslmode=disable" }, "must not contain query parameters"],
    ["empty query string", { DATABASE_URL: "postgres://u:p@127.0.0.1/db?" }, "must not contain query parameters"],
    ["fragment", { DATABASE_URL: "postgres://u:p@127.0.0.1/db#x" }, "must not contain a fragment"],
    ["missing user", { DATABASE_URL: "postgres://:p@127.0.0.1/db" }, "DATABASE_URL must name a user"],
    ["missing password", { DATABASE_URL: "postgres://u@127.0.0.1/db" }, "DATABASE_URL must include a password"],
    ["two path segments", { DATABASE_URL: "postgres://u:p@127.0.0.1/db/x" }, "DATABASE_URL must name one database"],
    ["bad port", { DATABASE_URL: "postgres://u:p@127.0.0.1:0/db" }, "DATABASE_URL must use a valid port"],
    ["bad percent-encoding", { DATABASE_URL: "postgres://u:%E0%A4%A@127.0.0.1/db" }, "invalid percent-encoding"],
    ["PGBINARY set", { PGBINARY: "true" }, "PGBINARY must not be set"],
    ["PGREPLICATION set", { PGREPLICATION: "database" }, "PGREPLICATION must not be set"],
    ["PGSSLNEGOTIATION set", { PGSSLNEGOTIATION: "direct" }, "PGSSLNEGOTIATION must not be set"],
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
    expect(parseApiConfig(valid({ DATABASE_URL: "postgres://u:p@[::1]:5432/db" })).database.host).toBe("::1");
    expect(parseApiConfig(valid({ DATABASE_URL: "postgresql://u:p@localhost/db" })).database.host).toBe("localhost");
  });

  it("exposes the database as validated fields and drops the raw URL", () => {
    const config = parseApiConfig(valid({ DATABASE_URL: "postgres://syn_user:p%40ss%2Fword@127.0.0.1:55432/ipostat" }));
    expect(config.database).toEqual({
      host: "127.0.0.1",
      port: 55432,
      user: "syn_user",
      password: "p@ss/word",
      database: "ipostat",
    });
    expect(Object.keys(config)).not.toContain("DATABASE_URL");
    expect(JSON.stringify(config)).not.toContain("postgres://");
  });

  it("defaults the port to 5432", () => {
    expect(parseApiConfig(valid({ DATABASE_URL: "postgres://u:p@127.0.0.1/db" })).database.port).toBe(5432);
  });

  it("never echoes query-string contents in the error", () => {
    const problems = problemsOf(() =>
      parseApiConfig(valid({ DATABASE_URL: "postgres://u:p@127.0.0.1/db?host=attacker.example&password=leakme" })),
    );
    expect(problems.join("\n")).not.toMatch(/attacker\.example|leakme/);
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
    expect(config.database.database).toBe("ipostat");
    expect(Object.keys(config)).not.toContain("SVC_WEB_TOKEN");
  });
});

describe("IPO Guru provider settings (A07/master directive)", () => {
  const KEY = "synthetic-provider-key-0123456789";

  it("keeps the provider off by default, with documented-safe defaults", () => {
    const config = parseApiConfig(valid());
    expect(config.IPOGURU_ENABLED).toBe(false);
    expect(config.IPOGURU_CACHE_SECONDS).toBe(600);
    expect(config.IPOGURU_MAX_PER_MINUTE).toBe(20);
  });

  it("requires a key when enabled, and never echoes the key in problems", () => {
    expect(problemsOf(() => parseApiConfig(valid({ IPOGURU_ENABLED: "true" })))).toContain(
      "IPOGURU_API_KEY is required when IPOGURU_ENABLED=true",
    );
    const bad = "short key with spaces";
    const problems = problemsOf(() => parseApiConfig(valid({ IPOGURU_ENABLED: "true", IPOGURU_API_KEY: bad })));
    expect(problems.join("\n")).not.toContain(bad);
    expect(parseApiConfig(valid({ IPOGURU_ENABLED: "true", IPOGURU_API_KEY: KEY })).IPOGURU_ENABLED).toBe(true);
  });

  it("bounds freshness to the provider's 5-15 minute caching guidance and rate to the top plan", () => {
    expect(problemsOf(() => parseApiConfig(valid({ IPOGURU_CACHE_SECONDS: "60" })))).toHaveLength(1);
    expect(problemsOf(() => parseApiConfig(valid({ IPOGURU_CACHE_SECONDS: "3600" })))).toHaveLength(1);
    expect(problemsOf(() => parseApiConfig(valid({ IPOGURU_MAX_PER_MINUTE: "100" })))).toHaveLength(1);
    expect(problemsOf(() => parseApiConfig(valid({ IPOGURU_ENABLED: "yes" })))).toHaveLength(1);
  });
});

describe("ingestion worker configuration (A09)", () => {
  const base = { LOADER_DATABASE_URL: "postgres://u:p@127.0.0.1:55432/ipostat" };
  it("keeps live synchronization off and the Apify run cap at $0.125 by default", async () => {
    const { parseIngestConfig } = await import("../../src/config/env.ts");
    const c = parseIngestConfig(base);
    expect(c).toMatchObject({ SYNC_ENABLED: false, SYNC_SOURCES: [], APIFY_MAX_CHARGE_USD: 0.125, PROVIDER_MONTHLY_BUDGET_USD: 0, SYNC_HOUR_IST: 7 });
  });
  it("rejects unknown sync sources and non-loopback databases without echoing values", async () => {
    const { parseIngestConfig, ConfigError } = await import("../../src/config/env.ts");
    expect(() => parseIngestConfig({ ...base, SYNC_SOURCES: "ipoguru,evil" })).toThrow(ConfigError);
    expect(() => parseIngestConfig({ LOADER_DATABASE_URL: "postgres://u:secretpw@db.example.com:5432/x" })).toThrow(/LOADER_DATABASE_URL/);
    try {
      parseIngestConfig({ LOADER_DATABASE_URL: "postgres://u:secretpw@db.example.com:5432/x" });
    } catch (e) {
      expect(String((e as Error).message)).not.toContain("secretpw");
    }
  });
});
