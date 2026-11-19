/**
 * Service authentication for the internal research service (SD-12, partial,
 * under Approval A06).
 *
 * This is THE access control. The Origin rejection in guards.ts is a separate
 * layer that turns away browsers; it authenticates nothing and is never
 * consulted here.
 *
 * 2A.1 has one identity, `svc-web`, presented as `Authorization: Bearer <token>`.
 * The contract's short-lived signed token (audience `research-service`,
 * lifetime 5 minutes or less) is not implemented yet; this static local token
 * exercises the same code path and is a known limitation.
 */
// Default import (the module object) so tests can observe the timing-safe
// comparison without replacing it.
import crypto from "node:crypto";

export type ServiceIdentity = "svc-web";

export type AuthResult =
  | { ok: true; identity: ServiceIdentity }
  | { ok: false; reason: "missing" | "malformed" | "invalid" };

// One space, the scheme case-insensitively, then token characters only. A
// header longer than this bound is rejected before any hashing.
const BEARER = /^Bearer ([A-Za-z0-9._~+/=-]{1,256})$/i;
const MAX_HEADER_LENGTH = 300;

function digest(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export class ServiceAuthenticator {
  readonly #expectedDigest: Buffer;

  constructor(svcWebToken: string) {
    // Store only the digest so the raw token is not kept on this object.
    this.#expectedDigest = digest(svcWebToken);
  }

  /**
   * Verifies an Authorization header value.
   *
   * Comparison is timing-safe: both sides are reduced to fixed-length SHA-256
   * digests and compared with crypto.timingSafeEqual, so neither the token's
   * length nor the position of the first differing byte affects timing.
   */
  /**
   * Verifies the Authorization header(s) from Node's raw header list
   * (`[name, value, name, value, ...]`), where every occurrence is preserved.
   * request.headers is not used: Node discards all but the first repeated
   * Authorization header there, so a duplicate would go unnoticed (Codex F06).
   * Zero headers is "missing"; two or more is "malformed".
   */
  verifyRawHeaders(rawHeaders: readonly string[]): AuthResult {
    const values: string[] = [];
    for (let i = 0; i + 1 < rawHeaders.length; i += 2) {
      if (rawHeaders[i]!.toLowerCase() === "authorization") values.push(rawHeaders[i + 1]!);
    }
    if (values.length === 0) return { ok: false, reason: "missing" };
    if (values.length > 1) return { ok: false, reason: "malformed" };
    return this.verify(values[0]);
  }

  verify(header: string | string[] | undefined): AuthResult {
    if (header === undefined || header === "") return { ok: false, reason: "missing" };
    // Repeated Authorization headers are ambiguous: refuse rather than choose.
    if (Array.isArray(header)) return { ok: false, reason: "malformed" };
    if (header.length > MAX_HEADER_LENGTH) return { ok: false, reason: "malformed" };
    const match = BEARER.exec(header);
    if (!match || match[1] === undefined) return { ok: false, reason: "malformed" };
    const presented = digest(match[1]);
    return crypto.timingSafeEqual(presented, this.#expectedDigest)
      ? { ok: true, identity: "svc-web" }
      : { ok: false, reason: "invalid" };
  }
}
