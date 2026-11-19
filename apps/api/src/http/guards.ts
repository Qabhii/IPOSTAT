/**
 * Request guards that run before authentication. None of them authenticates
 * anything; they bound what reaches the service and turn away browsers.
 */
import type { FastifyRequest } from "fastify";
import { HttpProblem } from "./problem.ts";

export const MAX_URL_BYTES = 2_048;

/** 414 when the request target exceeds the contract's 2,048-byte bound. */
export function assertUrlLength(request: FastifyRequest): void {
  const target = request.raw.url ?? "";
  if (Buffer.byteLength(target, "utf8") > MAX_URL_BYTES) throw new HttpProblem("uri-too-long");
}

/**
 * Every 2A.1 route is a GET, so any request that announces a body is refused
 * before body parsing starts. Fastify's bodyLimit is a second bound.
 */
export function assertNoBody(request: FastifyRequest): void {
  const length = request.headers["content-length"];
  const transferEncoding = request.headers["transfer-encoding"];
  if (transferEncoding !== undefined) throw new HttpProblem("payload-too-large");
  if (length !== undefined && length !== "0") throw new HttpProblem("payload-too-large");
}

/**
 * Browsers attach an Origin header to cross-origin requests and to most
 * non-GET requests. The service is called only server-to-server, so any
 * Origin is refused (contract section 1). This is not authentication: a
 * non-browser client can omit the header, which is why service-auth.ts is
 * enforced independently on every non-public route.
 */
export function assertNoOrigin(request: FastifyRequest): void {
  if (request.headers.origin !== undefined) throw new HttpProblem("origin-not-allowed");
}
