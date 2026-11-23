/**
 * RFC 9457 problem+json responses (Stage 2 API_CONTRACTS.md section 7).
 *
 * Every error the service returns goes through this module. Responses carry
 * a fixed title and a fixed, safe detail per slug; they never contain stack
 * traces, SQL, file paths, request URLs or internal identifiers. `instance`
 * is the request id as a URN, which identifies the request in logs without
 * revealing anything about it.
 *
 * `payload-too-large` and `bad-request` are not in the section 7 catalogue.
 * They are 2A.1 additions needed to bound request sizes and to answer
 * framework-level malformed requests; they are reported as proposed contract
 * additions rather than edited into the Stage 2 documents.
 */

export const PROBLEM_BASE = "https://ipostat.invalid/problems/";
export const PROBLEM_CONTENT_TYPE = "application/problem+json; charset=utf-8";

interface ProblemDefinition {
  status: number;
  title: string;
  detail: string;
}

export const PROBLEMS = {
  "invalid-query": {
    status: 400,
    title: "Invalid query",
    detail: "One or more query parameters are not accepted.",
  },
  "bad-request": {
    status: 400,
    title: "Bad request",
    detail: "The request could not be processed.",
  },
  "service-auth-required": {
    status: 401,
    title: "Service authentication required",
    detail: "A valid service credential is required.",
  },
  "forbidden-service": {
    status: 403,
    title: "Forbidden",
    detail: "This service identity may not perform this request.",
  },
  "origin-not-allowed": {
    status: 403,
    title: "Origin not allowed",
    detail: "Browser requests are not accepted by this service.",
  },
  "not-found": {
    status: 404,
    title: "Not found",
    detail: "The requested resource does not exist.",
  },
  "payload-too-large": {
    status: 413,
    title: "Payload too large",
    detail: "This service does not accept request bodies.",
  },
  "uri-too-long": {
    status: 414,
    title: "URI too long",
    detail: "The request URL must not exceed 2048 bytes.",
  },
  internal: {
    status: 500,
    title: "Internal error",
    detail: "An unexpected error occurred.",
  },
  "provider-not-configured": {
    status: 503,
    title: "No data provider configured",
    detail: "No authorized IPO data provider is configured for this service.",
  },
  "upstream-unavailable": {
    status: 503,
    title: "Data provider unavailable",
    detail: "The IPO data provider is unavailable and no usable copy is held. Retry later.",
  },
  unavailable: {
    status: 503,
    title: "Service unavailable",
    detail: "The service is not ready. Retry later.",
  },
} as const satisfies Record<string, ProblemDefinition>;

export type ProblemSlug = keyof typeof PROBLEMS;

export interface ValidationIssue {
  param: string;
  code: string;
}

export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  errors?: ValidationIssue[];
}

/** An error that maps directly to one problem+json response. */
export class HttpProblem extends Error {
  readonly slug: ProblemSlug;
  readonly errors: ValidationIssue[] | undefined;
  readonly retryAfterSeconds: number | undefined;

  constructor(
    slug: ProblemSlug,
    options: { errors?: ValidationIssue[]; retryAfterSeconds?: number } = {},
  ) {
    super(PROBLEMS[slug].title);
    this.name = "HttpProblem";
    this.slug = slug;
    this.errors = options.errors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  get status(): number {
    return PROBLEMS[this.slug].status;
  }
}

export function problemBody(slug: ProblemSlug, requestId: string, errors?: ValidationIssue[]): ProblemBody {
  const def = PROBLEMS[slug];
  const body: ProblemBody = {
    type: `${PROBLEM_BASE}${slug}`,
    title: def.title,
    status: def.status,
    detail: def.detail,
    instance: `urn:uuid:${requestId}`,
  };
  if (errors && errors.length > 0) body.errors = errors;
  return body;
}
