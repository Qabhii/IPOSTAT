/**
 * Builds the internal research service (Approval A06, Milestone 2A.1).
 *
 * Request pipeline, in order, for every request including unknown routes:
 *   1. shutting down?           -> 503 unavailable
 *   2. URL over 2,048 bytes?    -> 414 uri-too-long
 *   3. announces a body?        -> 413 payload-too-large
 *   4. has an Origin header?    -> 403 origin-not-allowed   (browser guard, not auth)
 *   5. service authentication   -> 401 service-auth-required (skipped only for
 *                                  GET on routes explicitly marked `public: true`)
 *   6. route handler / 404 not-found
 * Default deny: a route is authenticated unless it opts out, and unknown
 * routes are authenticated too, so unauthenticated callers learn nothing
 * about which routes exist. The opt-out covers GET only; Fastify's automatic
 * HEAD routes are disabled so no other method inherits it (Codex F06).
 *
 * Errors raised before routing (Codex F03) use the same fixed problem+json
 * bodies and security headers:
 *   - frameworkErrors: malformed URLs (FST_ERR_BAD_URL) and similar router
 *     errors -> 400 bad-request, never echoing the URL or query string;
 *   - clientErrorHandler: requests Node's HTTP parser rejects -> 400
 *     bad-request written directly to the socket.
 */
import { randomUUID } from "node:crypto";
import type { Socket } from "node:net";
import Fastify, { LogController, type FastifyError, type FastifyInstance, type FastifyReply } from "fastify";
import type pg from "pg";
import { buildLoggerOptions, safeError, type LogSink } from "./logging/logger.ts";
import { assertNoBody, assertNoOrigin, assertUrlLength } from "./http/guards.ts";
import { HttpProblem, PROBLEM_CONTENT_TYPE, problemBody, type ProblemSlug } from "./http/problem.ts";
import type { ServiceAuthenticator, ServiceIdentity } from "./http/service-auth.ts";
import { registerHealthRoutes } from "./modules/health/routes.ts";
import { registerResearchRoutes } from "./modules/research/routes.ts";
import type { ResearchService } from "./modules/research/service.ts";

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
  /** Read-only research data; an unconfigured service answers 503 provider-not-configured. */
  research: ResearchService;
  logStream?: LogSink;
}

export interface AppHandle {
  app: FastifyInstance;
  /** Marks the service as shutting down; new requests then receive 503. */
  beginShutdown(): void;
  isShuttingDown(): boolean;
}

const LOGGED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

/** Sent on every response, including framework and parser errors. */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "cache-control": "no-store",
};

function sendProblem(reply: FastifyReply, slug: ProblemSlug, requestId: string) {
  return reply
    .code(problemBody(slug, requestId).status)
    .headers(SECURITY_HEADERS)
    .type(PROBLEM_CONTENT_TYPE)
    .send(problemBody(slug, requestId));
}

/**
 * Answers a request Node's HTTP parser rejected. There is no Fastify request
 * or reply, so a fixed response is written to the socket. It contains no
 * part of the request.
 */
function writeClientError(socket: Socket): void {
  const body = JSON.stringify(problemBody("bad-request", randomUUID()));
  const head = [
    "HTTP/1.1 400 Bad Request",
    `Content-Type: ${PROBLEM_CONTENT_TYPE}`,
    `Content-Length: ${Buffer.byteLength(body)}`,
    ...Object.entries(SECURITY_HEADERS).map(([k, v]) => `${k}: ${v}`),
    "Connection: close",
  ].join("\r\n");
  socket.end(`${head}\r\n\r\n${body}`);
}

export function buildApp(options: AppOptions): AppHandle {
  let shuttingDown = false;

  // The frameworkErrors and clientErrorHandler callbacks below refer to `app`;
  // they only run while serving, after construction has completed.
  const app: FastifyInstance = Fastify({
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
    // A public GET must not make HEAD public as well (F06).
    exposeHeadRoutes: false,
    // Router errors such as an undecodable URL; Fastify's default reply
    // echoes the whole URL, query string included (F03).
    frameworkErrors: (error, request, reply) => {
      app.log.warn({ error: safeError(error) }, "framework error before routing");
      void sendProblem(reply, "bad-request", String(request.id));
    },
    // Requests Node's HTTP parser rejects (malformed request line, oversized
    // headers, header timeout). Fastify's default reply is not problem+json.
    clientErrorHandler: (error, socket) => {
      app.log.warn({ error: safeError(error) }, "client error before parsing");
      if (error.code === "ECONNRESET" || !socket.writable) {
        socket.destroy();
        return;
      }
      writeClientError(socket);
    },
  });

  app.addHook("onRequest", async (request) => {
    if (shuttingDown) throw new HttpProblem("unavailable", { retryAfterSeconds: 5 });
    assertUrlLength(request);
    assertNoBody(request);
    assertNoOrigin(request);
    // The opt-out is method-specific: only GET on a route marked public.
    if (request.method === "GET" && request.routeOptions.config.public === true && !request.is404) return;
    // Authenticate from the RAW header list: Node keeps only the first of
    // repeated Authorization headers in request.headers, which would hide a
    // duplicate (F06).
    const result = options.authenticator.verifyRawHeaders(request.raw.rawHeaders);
    // Missing, malformed, duplicated and wrong credentials get the identical response.
    if (!result.ok) throw new HttpProblem("service-auth-required");
    request.serviceIdentity = result.identity;
  });

  app.addHook("onSend", async (_request, reply, payload) => {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (name !== "cache-control" || !reply.hasHeader(name)) reply.header(name, value);
    }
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
  registerResearchRoutes(app, { research: options.research });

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
