/**
 * `pnpm --filter @ipo-stat/api db:migrate`: applies pending migrations to the
 * local database named by DATABASE_URL (loopback only, see env.ts).
 * Output contains versions, file names and fixed messages only; never
 * connection details or driver error text (F04).
 */
import { ConfigError, parseDatabaseConfig } from "../config/env.ts";
import { safeError } from "../logging/logger.ts";
import { defaultMigrationsDirectory, migrate, MigrationError } from "./migrate.ts";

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
  try {
    const result = await migrate(config.database, defaultMigrationsDirectory());
    for (const m of result.applied) {
      process.stdout.write(`applied ${String(m.version).padStart(4, "0")}_${m.name}\n`);
    }
    process.stdout.write(
      `migrations: ${result.applied.length} applied, ${result.alreadyApplied} already applied\n`,
    );
    return 0;
  } catch (err) {
    // MigrationError messages are templates built from validated file names,
    // versions and SQLSTATE codes. Anything else is reported by type/code only.
    const detail = err instanceof MigrationError ? err.message : JSON.stringify(safeError(err));
    process.stderr.write(`migration failed: ${detail}\n`);
    return 1;
  }
}

process.exitCode = await run();
