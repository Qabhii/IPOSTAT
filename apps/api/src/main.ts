/**
 * Entry point for the internal research service (Approval A06).
 * Local development only: binds to loopback, never to a public interface.
 */
import { buildApp } from "./app.ts";
import { ConfigError, parseApiConfig } from "./config/env.ts";
import { createPool } from "./db/pool.ts";
import { ServiceAuthenticator } from "./http/service-auth.ts";
import { createShutdown } from "./lifecycle.ts";
import { safeError } from "./logging/logger.ts";
import { IpoGuruClient, ProviderError } from "./modules/providers/ipoguru/client.ts";
import { createIpoGuruSource } from "./modules/providers/ipoguru/source.ts";
import { ResearchService } from "./modules/research/service.ts";
import { ResearchSync } from "./modules/research/sync.ts";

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
  const pool = createPool(config, { warn: (obj, msg) => poolLogger.warn(obj, msg) });

  // Late-bound so research logs go through the app logger created below.
  let researchLog: { warn(obj: object, msg: string): void } = { warn: () => undefined };
  const source =
    config.IPOGURU_ENABLED && config.IPOGURU_API_KEY
      ? createIpoGuruSource({
          client: new IpoGuruClient({
            apiKey: config.IPOGURU_API_KEY,
            timeoutMs: config.IPOGURU_TIMEOUT_MS,
            maxPerMinute: config.IPOGURU_MAX_PER_MINUTE,
          }),
          catalogueMonths: config.IPOGURU_CATALOGUE_MONTHS,
          // Slugs and issue codes only: never row values.
          onQuarantinedRows: (rows) =>
            researchLog.warn({ provider: "ipoguru", quarantined: rows.slice(0, 20) }, "provider rows quarantined"),
        })
      : null;
  const research = new ResearchService(source, {
    freshSeconds: config.IPOGURU_CACHE_SECONDS,
    maxStaleSeconds: config.IPOGURU_MAX_STALE_SECONDS,
    onProviderError: (error, operation) =>
      researchLog.warn(
        {
          provider: "ipoguru",
          operation,
          error: safeError(error),
          // A fixed enum value and an HTTP status: never a URL, key or body.
          ...(error instanceof ProviderError ? { kind: error.kind, status: error.status } : {}),
        },
        "provider request failed",
      ),
  });

  const handle = buildApp({
    pool,
    authenticator,
    research,
    logLevel: config.LOG_LEVEL,
    requestTimeoutMs: config.REQUEST_TIMEOUT_MS,
  });
  poolLogger = handle.app.log;
  researchLog = handle.app.log;
  handle.app.log.info(
    { provider: "ipoguru", configured: source !== null },
    source ? "research provider configured" : "no research provider configured; research routes answer 503",
  );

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

  // Lifecycle-driven refresh keeps the shared copy current so user visits
  // do not each trigger provider calls. Starts only with a configured provider.
  const sync = new ResearchSync(research, undefined, {
    events: {
      transition: (e) => handle.app.log.info({ provider: "ipoguru", ...e }, "IPO lifecycle transition"),
      failure: (error, task) =>
        handle.app.log.warn(
          { provider: "ipoguru", task: task.split(":")[0], error: safeError(error), ...(error instanceof ProviderError ? { kind: error.kind } : {}) },
          "sync task failed",
        ),
    },
  });
  process.once("beforeExit", () => sync.stop());

  await handle.app.listen({ host: config.API_HOST, port: config.API_PORT });
  sync.start();
  handle.app.log.info({ host: config.API_HOST, port: config.API_PORT }, "listening");
}

main().catch((err: unknown) => {
  // Fixed text plus allow-listed type/code only; never the error's own message (F04).
  process.stderr.write(`Startup failed: ${JSON.stringify(safeError(err))}\n`);
  process.exit(1);
});
