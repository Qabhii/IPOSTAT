/**
 * Graceful shutdown (Approval A06).
 *
 * On the first SIGTERM/SIGINT (or a fatal error):
 *   1. new requests get 503 unavailable;
 *   2. the listener closes; idle keep-alive sockets close immediately and
 *      in-flight requests are allowed to finish;
 *   3. the database pool ends after HTTP has drained;
 *   4. exit 0, or exit 1 if a fatal error started the shutdown.
 * A hard deadline forces exit 1 if draining takes longer than
 * SHUTDOWN_TIMEOUT_MS. Repeated signals do not restart the sequence.
 */
import type pg from "pg";
import type { AppHandle } from "./app.ts";
import { closePool } from "./db/pool.ts";
import { safeError } from "./logging/logger.ts";

export interface ShutdownOptions {
  handle: AppHandle;
  pool: pg.Pool;
  timeoutMs: number;
  exit(code: number): void;
}

export function createShutdown(options: ShutdownOptions): (reason: string, exitCode?: number) => Promise<void> {
  let started: Promise<void> | undefined;
  const log = options.handle.app.log;

  return (reason, exitCode = 0) => {
    if (started) return started;
    started = (async () => {
      log.info({ reason }, "shutdown started");
      options.handle.beginShutdown();
      const deadline = setTimeout(() => {
        log.error({ timeoutMs: options.timeoutMs }, "shutdown deadline exceeded; forcing exit");
        options.exit(1);
      }, options.timeoutMs);
      deadline.unref();
      let code = exitCode;
      try {
        await options.handle.app.close();
        await closePool(options.pool);
        log.info({}, "shutdown complete");
      } catch (err) {
        code = 1;
        log.error({ error: safeError(err) }, "shutdown failed");
      } finally {
        clearTimeout(deadline);
      }
      options.exit(code);
    })();
    return started;
  };
}
