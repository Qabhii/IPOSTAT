/**
 * Entry point for the internal research service (Approval A06).
 * Local development only: binds to loopback, never to a public interface.
 */
import { buildApp } from "./app.ts";
import { ConfigError, parseApiConfig, parseApiDatabaseUrl } from "./config/env.ts";
import { createPool } from "./db/pool.ts";
import { ServiceAuthenticator } from "./http/service-auth.ts";
import { createShutdown } from "./lifecycle.ts";
import { safeError } from "./logging/logger.ts";
import { PgResearchService } from "./modules/catalogue/pg-service.ts";

async function main(): Promise<void> {
  let config;
  try {
    config = parseApiConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) {
      // Messages are value-free by construction (see env.ts).
      process.stderr.write(`${err.message}\n`);
      process.exit(78); // EX_CONFIG
    }
    throw err;
  }

  const authenticator = new ServiceAuthenticator(config.SVC_WEB_TOKEN);
  // Placeholder logger until the app exists; replaced immediately below.
  let poolLogger: { warn(obj: object, msg: string): void } = { warn: () => undefined };
  // The whole process runs as the least-privilege reader identity
  // (ipostat_api_rt): it can use the ipostat_read views and nothing else.
  const pool = createPool(
    { ...config, database: parseApiDatabaseUrl(process.env) },
    { warn: (obj, msg) => poolLogger.warn(obj, msg) },
  );
  const research = new PgResearchService(pool, { staleAfterHours: config.RESEARCH_STALE_HOURS });

  const handle = buildApp({
    pool,
    authenticator,
    research,
    logLevel: config.LOG_LEVEL,
    requestTimeoutMs: config.REQUEST_TIMEOUT_MS,
  });
  poolLogger = handle.app.log;
  const shutdown = createShutdown({
    handle,
    pool,
    timeoutMs: config.SHUTDOWN_TIMEOUT_MS,
    exit: (code) => process.exit(code),
  });

  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.on("unhandledRejection", (err) => {
    handle.app.log.error({ error: safeError(err) }, "unhandled rejection");
    void shutdown("unhandledRejection", 1);
  });
  process.on("uncaughtException", (err) => {
    handle.app.log.error({ error: safeError(err) }, "uncaught exception");
    void shutdown("uncaughtException", 1);
  });

  await handle.app.listen({ host: config.API_HOST, port: config.API_PORT });
  handle.app.log.info({ host: config.API_HOST, port: config.API_PORT }, "listening");
}

main().catch((err: unknown) => {
  // Fixed text plus allow-listed type/code only; never the error's own message (F04).
  process.stderr.write(`Startup failed: ${JSON.stringify(safeError(err))}\n`);
  process.exit(1);
});
