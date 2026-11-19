/**
 * Health endpoints (Stage 2 API_CONTRACTS.md section 4).
 *
 * GET /v1/health/live  - unauthenticated, no detail: { status: "ok" }.
 * GET /v1/health/ready - service-authenticated.
 *   Database reachable -> 200 { status: "degraded", rightsState: "degraded", rightsEpoch: 0 }
 *   Database unreachable or shutting down -> 503 unavailable (problem+json, Retry-After)
 *
 * Why "degraded" while the database is up: 2A.1 has no rights engine, so the
 * service cannot vouch for rights state. It reports degraded (fail closed)
 * instead of claiming "ok", as proposed in the A06 readiness assessment for
 * Codex finding F03. 2A.1 serves no rights-governed data, so nothing depends
 * on this being "ready" yet.
 */
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { pingDatabase } from "../../db/pool.ts";
import { safeError } from "../../logging/logger.ts";
import { HttpProblem } from "../../http/problem.ts";
import { noQuery, parseQuery } from "../../http/query.ts";

export interface HealthDeps {
  pool: pg.Pool;
  isShuttingDown(): boolean;
}

export interface LiveResponse {
  status: "ok";
}

export interface ReadyResponse {
  status: "ready" | "degraded";
  rightsState: "ok" | "degraded";
  rightsEpoch: number;
}

export function registerHealthRoutes(app: FastifyInstance, deps: HealthDeps): void {
  app.get("/v1/health/live", { config: { public: true } }, async (request): Promise<LiveResponse> => {
    parseQuery(noQuery, request.query);
    return { status: "ok" };
  });

  app.get("/v1/health/ready", async (request): Promise<ReadyResponse> => {
    parseQuery(noQuery, request.query);
    if (deps.isShuttingDown()) throw new HttpProblem("unavailable", { retryAfterSeconds: 5 });
    try {
      await pingDatabase(deps.pool);
    } catch (err) {
      request.log.warn({ error: safeError(err) }, "readiness: database unavailable");
      throw new HttpProblem("unavailable", { retryAfterSeconds: 5 });
    }
    return { status: "degraded", rightsState: "degraded", rightsEpoch: 0 };
  });
}
