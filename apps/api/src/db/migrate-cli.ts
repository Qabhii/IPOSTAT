/**
 * `pnpm --filter @ipo-stat/api db:migrate`: applies pending migrations to the
 * local database named by DATABASE_URL (loopback only, see env.ts).
 * Output contains versions and names only, never connection details.
 */
import { ConfigError, parseDatabaseConfig } from "../config/env.ts";
import { safeError } from "../logging/logger.ts";
import { defaultMigrationsDirectory, migrate } from "./migrate.ts";
import { closePool, createPool } from "./pool.ts";

async function run(): Promise<number> {
  let config;
  try {
    config = parseDatabaseConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) {
      process.stderr.write(`${err.message}\n`);
      return 78;
    }
    throw err;
  }
  const pool = createPool(
    { ...config, DB_POOL_MAX: 1 },
    { warn: (obj, msg) => process.stderr.write(`${msg} ${JSON.stringify(obj)}\n`) },
    "ipostat-migrate",
  );
  try {
    const result = await migrate(pool, defaultMigrationsDirectory());
    for (const m of result.applied) {
      process.stdout.write(`applied ${String(m.version).padStart(4, "0")}_${m.name}\n`);
    }
    process.stdout.write(
      `migrations: ${result.applied.length} applied, ${result.alreadyApplied} already applied\n`,
    );
    return 0;
  } catch (err) {
    process.stderr.write(`migration failed: ${safeError(err).message}\n`);
    return 1;
  } finally {
    await closePool(pool);
  }
}

process.exitCode = await run();
