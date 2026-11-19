/**
 * Builds the internal research service (Approval A06, Milestone 2A.1).
 *
 * Request pipeline, in order, for every request including unknown routes:
 *   1. shutting down?           -> 503 unavailable
 *   2. URL over 2,048 bytes?    -> 414 uri-too-long
 *   3. announces a body?        -> 413 payload-too-large
 *   4. has an Origin header?    -> 403 origin-not-allowed   (browser guard, not auth)
 *   5. service authentication   -> 401 service-auth-required (skipped only for
 *                                  routes explicitly marked `public: true`)
 *   6. route handler / 404 not-found
 * Default deny: a route is authenticated unless it opts out, and unknown
 * routes are authenticated too, so unauthenticated callers learn nothing
 * about which routes exist.
 */
import { randomUUID } from "node:crypto";
import Fastify, { LogController, type FastifyError, type FastifyInstance } from "fastify";
import type pg from "pg";
import { buildLoggerOptions, safeError, type LogSink } from "./logging/logger.ts";
import { assertNoBody, assertNoOrigin, assertUrlLength } from "./http/guards.ts";
import { HttpProblem, PROBLEM_CONTENT_TYPE, problemBody, type ProblemSlug } from "./http/problem.ts";
import type { ServiceAuthenticator, ServiceIdentity } from "./http/service-auth.ts";
import { registerHealthRoutes } from "./modules/health/routes.ts";

declare module "fastify" {
  interface FastifyContextConfig {
    /** Opt out of service authentication. Only /v1/health/live uses this. */
    public?: boolean;
  }
  interface FastifyRequest {
    serviceIdentity?: ServiceIdentity;
  }
}

export interface AppOptions {
  pool: pg.Pool;
  authenticator: ServiceAuthenticator;
  logLevel: string;
  requestTimeoutMs: number;
  logStream?: LogSink;
}

export interface AppHandle {
  app: FastifyInstance;
  /** Marks the service as shutting down; new requests then receive 503. */
  beginShutdown(): void;
  isShuttingDown(): boolean;
}

const LOGGED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

export function buildApp(options: AppOptions): AppHandle {
  let shuttingDown = false;

  const app = Fastify({
    logger: buildLoggerOptions({
      level: options.logLevel,
      ...(options.logStream ? { stream: options.logStream } : {}),
    }),
    // Fastify's own request logs include the raw URL; ours (onResponse below)
    // log only allow-listed fields, so the built-in ones are disabled.
    logController: new LogController({ disableRequestLogging: true, requestIdLogLabel: "reqId" }),
    // Never trust a caller-supplied request id; it would be echoed in errors.
    genReqId: () => randomUUID(),
    requestIdHeader: false,
    trustProxy: false,
    bodyLimit: 1_024,
    requestTimeout: options.requestTimeoutMs,
    connectionTimeout: options.requestTimeoutMs + 5_000,
    keepAliveTimeout: 5_000,
    routerOptions: { maxParamLength: 100 },
    return503OnClosing: false,
    forceCloseConnections: "idle",
  });

  app.addHook("onRequest", async (request) => {
    if (shuttingDown) throw new HttpProblem("unavailable", { retryAfterSeconds: 5 });
    assertUrlLength(request);
    assertNoBody(request);
    assertNoOrigin(request);
    if (request.routeOptions.config.public === true && !request.is404) return;
    const result = options.authenticator.verify(request.headers.authorization);
    // Missing, malformed and wrong credentials get the identical response.
    if (!result.ok) throw new HttpProblem("service-auth-required");
    request.serviceIdentity = result.identity;
  });

  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("x-content-type-options", "nosniff");
    reply.header("referrer-policy", "no-referrer");
    if (!reply.hasHeader("cache-control")) reply.header("cache-control", "no-store");
    // The service never sends CORS headers (contract section 1).
    for (const name of Object.keys(reply.getHeaders())) {
      if (name.toLowerCase().startsWith("access-control-")) reply.removeHeader(name);
    }
    return payload;
  });

  app.addHook("onResponse", async (request, reply) => {
    request.log.info(
      {
        method: LOGGED_METHODS.has(request.method) ? request.method : "OTHER",
        // Route template only: never the raw URL, which may hold a query string.
        route: request.is404 ? "(unmatched)" : (request.routeOptions.url ?? "(unknown)"),
        statusCode: reply.statusCode,
        durationMs: Math.round(reply.elapsedTime),
      },
      "request completed",
    );
  });

  app.setErrorHandler((error: FastifyError | HttpProblem | Error, request, reply) => {
    const slug = toProblemSlug(error);
    if (slug === "internal") {
      request.log.error({ error: safeError(error) }, "unhandled error");
    }
    const problem = error instanceof HttpProblem ? error : new HttpProblem(slug);
    if (problem.retryAfterSeconds !== undefined) {
      reply.header("retry-after", String(problem.retryAfterSeconds));
    }
    return reply
      .code(problem.status)
      .type(PROBLEM_CONTENT_TYPE)
      .send(problemBody(problem.slug, String(request.id), problem.errors));
  });

  app.setNotFoundHandler((request, reply) => {
    return reply
      .code(404)
      .type(PROBLEM_CONTENT_TYPE)
      .send(problemBody("not-found", String(request.id)));
  });

  registerHealthRoutes(app, { pool: options.pool, isShuttingDown: () => shuttingDown });

  return {
    app,
    beginShutdown: () => {
      shuttingDown = true;
    },
    isShuttingDown: () => shuttingDown,
  };
}

/** Maps any thrown value to a contract slug. Unknown errors become `internal`. */
function toProblemSlug(error: unknown): ProblemSlug {
  if (error instanceof HttpProblem) return error.slug;
  const code = (error as { code?: unknown }).code;
  if (code === "FST_ERR_CTP_BODY_TOO_LARGE") return "payload-too-large";
  const status = (error as { statusCode?: unknown }).statusCode;
  // Framework-level client errors (malformed request, unsupported media type,
  // invalid content length...) get a generic 400 with no internal detail.
  if (typeof status === "number" && status >= 400 && status < 500) return "bad-request";
  return "internal";
}
