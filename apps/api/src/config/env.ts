/**
 * Environment validation for the internal research service (Approval A06).
 *
 * Rules:
 * - Fail fast at startup with every problem listed at once.
 * - Error messages name the variable and the rule, never the value, so a
 *   misconfigured secret cannot leak through a startup log.
 * - The service is local-only in 2A.1: it must bind to loopback, the
 *   database must be on loopback, and NODE_ENV=production is refused because
 *   no deployment is authorized.
 * - DATABASE_URL is parsed into validated fields (db/connection.ts) and the
 *   raw URL is not kept in the config: query parameters are refused because
 *   the driver would let them override validated settings (Codex F01).
 */
import { z } from "zod";
import { forbiddenPgEnv, LOOPBACK_HOSTS, parsePostgresUrl, type PgConnection } from "../db/connection.ts";

export { LOOPBACK_HOSTS };

/** Placeholder published in .env.example; refused so it is never used as a real token. */
export const EXAMPLE_TOKEN_PLACEHOLDER = "replace-with-a-local-random-token-of-at-least-32-characters";

const MIN_TOKEN_LENGTH = 32;
const MAX_TOKEN_LENGTH = 256;
// Restricting the alphabet keeps the token safe in an Authorization header
// and makes the header parser in service-auth.ts strict.
const TOKEN_ALPHABET = /^[A-Za-z0-9._~+/=-]+$/;

function intFromString(name: string, min: number, max: number, fallback: number) {
  return z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined || raw === "") return fallback;
      if (!/^\d+$/.test(raw)) {
        ctx.addIssue({ code: "custom", message: `${name} must be a whole number` });
        return z.NEVER;
      }
      const value = Number(raw);
      if (value < min || value > max) {
        ctx.addIssue({ code: "custom", message: `${name} must be between ${min} and ${max}` });
        return z.NEVER;
      }
      return value;
    });
}

/** Parses a PostgreSQL URL into validated fields; messages never contain the value. */
function loopbackPostgresUrl(name: string) {
  return z.string({ message: `${name} is required` }).transform((raw, ctx): PgConnection => {
    const parsed = parsePostgresUrl(name, raw);
    if (!parsed.ok) {
      for (const message of parsed.problems) ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return parsed.value;
  });
}

const logLevel = z
  .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"], {
    message: "LOG_LEVEL must be one of fatal, error, warn, info, debug, trace, silent",
  })
  .default("info");

const nodeEnv = z
  .string()
  .optional()
  .transform((raw, ctx) => {
    const value = raw === undefined || raw === "" ? "development" : raw;
    if (value === "production") {
      ctx.addIssue({
        code: "custom",
        message: "NODE_ENV=production is refused: no deployment is authorized (A06)",
      });
      return z.NEVER;
    }
    if (value !== "development" && value !== "test") {
      ctx.addIssue({ code: "custom", message: "NODE_ENV must be development or test" });
      return z.NEVER;
    }
    return value;
  });

/** Variables needed by anything that talks to the database (API and migration CLI). */
const databaseShape = {
  NODE_ENV: nodeEnv,
  LOG_LEVEL: logLevel,
  DATABASE_URL: loopbackPostgresUrl("DATABASE_URL"),
  DB_POOL_MAX: intFromString("DB_POOL_MAX", 1, 20, 10),
  DB_CONNECT_TIMEOUT_MS: intFromString("DB_CONNECT_TIMEOUT_MS", 100, 30_000, 2_000),
  DB_IDLE_TIMEOUT_MS: intFromString("DB_IDLE_TIMEOUT_MS", 1_000, 300_000, 10_000),
  DB_STATEMENT_TIMEOUT_MS: intFromString("DB_STATEMENT_TIMEOUT_MS", 100, 60_000, 5_000),
};

const apiShape = {
  ...databaseShape,
  API_HOST: z
    .string()
    .optional()
    .transform((raw, ctx) => {
      const value = raw === undefined || raw === "" ? "127.0.0.1" : raw;
      if (!LOOPBACK_HOSTS.has(value)) {
        ctx.addIssue({
          code: "custom",
          message: "API_HOST must be a loopback address: the service is not exposed publicly (A06)",
        });
        return z.NEVER;
      }
      return value;
    }),
  API_PORT: intFromString("API_PORT", 1024, 65_535, 4100),
  SVC_WEB_TOKEN: z.string({ message: "SVC_WEB_TOKEN is required" }).superRefine((raw, ctx) => {
    if (raw.length < MIN_TOKEN_LENGTH || raw.length > MAX_TOKEN_LENGTH) {
      ctx.addIssue({
        code: "custom",
        message: `SVC_WEB_TOKEN must be ${MIN_TOKEN_LENGTH} to ${MAX_TOKEN_LENGTH} characters`,
      });
    }
    if (!TOKEN_ALPHABET.test(raw)) {
      ctx.addIssue({
        code: "custom",
        message: "SVC_WEB_TOKEN may contain only letters, digits and . _ ~ + / = -",
      });
    }
    if (raw === EXAMPLE_TOKEN_PLACEHOLDER) {
      ctx.addIssue({
        code: "custom",
        message: "SVC_WEB_TOKEN is still the .env.example placeholder; generate a local value",
      });
    }
  }),
  REQUEST_TIMEOUT_MS: intFromString("REQUEST_TIMEOUT_MS", 1_000, 60_000, 10_000),
  SHUTDOWN_TIMEOUT_MS: intFromString("SHUTDOWN_TIMEOUT_MS", 1_000, 60_000, 10_000),
  // IPO Guru provider (A07/master directive). Off unless explicitly enabled
  // with a key; the key is validated for shape only and never echoed.
  IPOGURU_ENABLED: z
    .enum(["true", "false"], { message: "IPOGURU_ENABLED must be true or false" })
    .optional()
    .transform((v) => v === "true"),
  IPOGURU_API_KEY: z
    .string()
    .optional()
    .superRefine((raw, ctx) => {
      if (raw === undefined || raw === "") return;
      if (raw.length < 16 || raw.length > 256 || !/^[\x21-\x7e]+$/.test(raw)) {
        ctx.addIssue({
          code: "custom",
          message: "IPOGURU_API_KEY must be 16 to 256 printable characters without spaces",
        });
      }
    }),
  // Freshness 5-15 minutes, per the provider's published caching guidance.
  IPOGURU_CACHE_SECONDS: intFromString("IPOGURU_CACHE_SECONDS", 300, 900, 600),
  IPOGURU_MAX_STALE_SECONDS: intFromString("IPOGURU_MAX_STALE_SECONDS", 900, 7_200, 3_600),
  IPOGURU_TIMEOUT_MS: intFromString("IPOGURU_TIMEOUT_MS", 1_000, 20_000, 8_000),
  IPOGURU_MAX_PER_MINUTE: intFromString("IPOGURU_MAX_PER_MINUTE", 1, 40, 20),
  IPOGURU_CATALOGUE_MONTHS: intFromString("IPOGURU_CATALOGUE_MONTHS", 1, 24, 6),
};

const databaseSchema = z.object(databaseShape);
const apiSchema = z.object(apiShape).superRefine((v, ctx) => {
  if (v.IPOGURU_ENABLED && !v.IPOGURU_API_KEY) {
    ctx.addIssue({ code: "custom", message: "IPOGURU_API_KEY is required when IPOGURU_ENABLED=true" });
  }
});

/** The validated URL is exposed only as structured fields under `database`. */
type WithDatabase<T> = Omit<T, "DATABASE_URL"> & { database: PgConnection };

export type DatabaseConfig = WithDatabase<z.infer<typeof databaseSchema>>;
export type ApiConfig = WithDatabase<z.infer<typeof apiSchema>>;

export class ConfigError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(`Invalid configuration:\n  - ${problems.join("\n  - ")}`);
    this.name = "ConfigError";
    this.problems = problems;
  }
}

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Converts Zod issues to value-free messages. Custom issues carry messages we
 * wrote; for built-in issues only the variable name and issue code are used,
 * so no library message can ever echo the input.
 */
function describe(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const variable = issue.path.map(String).join(".") || "environment";
    if (issue.code === "custom") return issue.message;
    if (issue.code === "invalid_type") return `${variable} is required`;
    if (issue.code === "invalid_value") return issue.message;
    return `${variable} is invalid (${issue.code})`;
  });
}

function parseWith<T extends z.ZodType<{ DATABASE_URL: PgConnection }>>(
  schema: T,
  env: Env,
): WithDatabase<z.infer<T>> {
  // Only the declared keys are read; nothing else from the environment is
  // copied into the config object.
  const result = schema.safeParse(env);
  const problems = result.success ? [] : describe(result.error);
  // These PG* variables are read by the driver for options that cannot be
  // pinned to a non-empty value in its config, so they are refused outright.
  // Same list and helper as pgClientConfig(), which enforces it again for
  // every connection; reported here alongside other configuration problems.
  for (const name of forbiddenPgEnv(env)) {
    problems.push(`${name} must not be set: it would override validated database settings`);
  }
  if (!result.success || problems.length > 0) throw new ConfigError(problems);
  const { DATABASE_URL: database, ...rest } = result.data;
  return { ...rest, database } as WithDatabase<z.infer<T>>;
}

export function parseDatabaseConfig(env: Env): DatabaseConfig {
  return parseWith(databaseSchema, env);
}

export function parseApiConfig(env: Env): ApiConfig {
  return parseWith(apiSchema, env);
}
