/**
 * IPO Guru API v2 HTTP client (server-side only).
 *
 * Documented behaviour this client follows (developer page, read 2026-11-23):
 *   - base URL https://www.ipoguru.in/api/v2, GET only, JSON;
 *   - key sent as the `X-API-KEY` header (never the `api_key` query
 *     parameter, which the provider warns lands in logs);
 *   - per-key burst limit per minute and a daily quota resetting at midnight
 *     IST (Free 1/10, Basic 10/250, Standard 20/1,000, Pro 40/3,000);
 *     `X-Plan`, `X-RateLimit-Remaining`, `Retry-After` on burst 429s;
 *   - errors are `{ success: false, error: <code> }`; branch on the code.
 *
 * Safety: the host is a constant; redirects are refused so the key can never
 * be sent elsewhere; the key never appears in errors or logs; every request
 * has a timeout; only transient failures are retried, a bounded number of
 * times, honouring Retry-After; after a daily-quota error no request is sent
 * until the documented reset.
 */
import { IPOGURU_SLUG } from "./normalize.ts";

export const IPOGURU_BASE_URL = "https://www.ipoguru.in/api/v2";
export const IPOGURU_HOME = "https://www.ipoguru.in";

/** Documented per-minute burst limits by plan. */
const PLAN_PER_MINUTE: Readonly<Record<string, number>> = { free: 1, basic: 10, standard: 20, pro: 40 };

export type ProviderErrorKind =
  | "not-configured"
  | "auth" // 401 missing_key / 403 invalid_key: do not retry
  | "plan" // 402 plan_upgrade_required
  | "quota" // 429 daily_quota_reached, or locally blocked until reset
  | "rate-limited" // 429 rate_limited after retries
  | "not-found" // 404
  | "bad-request" // 422: our parameters were rejected
  | "upstream" // 5xx or unexpected status
  | "timeout"
  | "network"
  | "invalid-response";

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly status: number | null;
  /** Provider error code (e.g. `plan_upgrade_required`), when one was sent. */
  readonly code: string | null;

  constructor(kind: ProviderErrorKind, status: number | null = null, code: string | null = null) {
    // Fixed message: never includes the URL, key, or response body.
    super(`IPO Guru request failed: ${kind}${status === null ? "" : ` (HTTP ${status})`}`);
    this.name = "ProviderError";
    this.kind = kind;
    this.status = status;
    this.code = code;
  }
}

export interface ProviderResponse {
  body: unknown;
  plan: string | null;
  remainingToday: number | null;
}

export interface IpoGuruClientOptions {
  apiKey: string;
  timeoutMs: number;
  /** Upper bound for requests per minute; the plan's documented limit applies if lower. */
  maxPerMinute: number;
  maxRetries?: number;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

type Query = Readonly<Record<string, string | number | undefined>>;

const MAX_RETRY_AFTER_S = 60;
const MAX_BODY_BYTES = 5 * 1024 * 1024;

/** Next midnight Asia/Kolkata (UTC+05:30, no DST) after `nowMs`. */
export function nextIstMidnight(nowMs: number): number {
  const offset = 330 * 60_000;
  const ist = new Date(nowMs + offset);
  const next = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1);
  return next - offset;
}

export class IpoGuruClient {
  readonly #apiKey: string;
  readonly #timeoutMs: number;
  readonly #maxPerMinute: number;
  readonly #maxRetries: number;
  readonly #fetch: typeof fetch;
  readonly #now: () => number;
  readonly #sleep: (ms: number) => Promise<void>;
  /** Until the first response reveals the plan, assume the most restrictive documented limit. */
  #planLimit = PLAN_PER_MINUTE.free!;
  #sent: number[] = [];
  #blockedUntil = 0;
  #remainingToday: number | null = null;
  #queue: Promise<void> = Promise.resolve();

  constructor(options: IpoGuruClientOptions) {
    if (!options.apiKey) throw new ProviderError("not-configured");
    this.#apiKey = options.apiKey;
    this.#timeoutMs = options.timeoutMs;
    this.#maxPerMinute = options.maxPerMinute;
    this.#maxRetries = options.maxRetries ?? 2;
    this.#fetch = options.fetch ?? fetch;
    this.#now = options.now ?? Date.now;
    this.#sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  /** Requests left today as last reported by X-RateLimit-Remaining, if any. */
  get remainingToday(): number | null {
    return this.#remainingToday;
  }

  /** The per-minute limit currently enforced. */
  get perMinuteLimit(): number {
    return Math.max(1, Math.min(this.#maxPerMinute, this.#planLimit));
  }

  catalogue(months: number): Promise<ProviderResponse> {
    return this.#get("/ipos", { months });
  }

  async detail(slug: string): Promise<ProviderResponse> {
    return this.#get(`/ipos/${this.#slug(slug)}`, {});
  }

  async gmpHistory(slug: string): Promise<ProviderResponse> {
    return this.#get(`/ipos/${this.#slug(slug)}/gmp/history`, {});
  }

  async subscription(slug: string): Promise<ProviderResponse> {
    return this.#get(`/ipos/${this.#slug(slug)}/subscription`, {});
  }

  #slug(slug: string): string {
    if (!IPOGURU_SLUG.test(slug)) throw new ProviderError("bad-request");
    return encodeURIComponent(slug);
  }

  async #get(path: string, query: Query): Promise<ProviderResponse> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.#once(path, query);
      } catch (err) {
        const retryable = err instanceof RetryableError;
        if (!retryable || attempt >= this.#maxRetries) {
          throw retryable ? err.final : err;
        }
        const backoff = err.retryAfterMs ?? Math.min(8_000, 500 * 2 ** attempt + Math.floor(Math.random() * 250));
        await this.#sleep(backoff);
      }
    }
  }

  /** Serializes requests so the per-minute window is respected under concurrency. */
  async #slot(): Promise<void> {
    const turn = this.#queue.then(async () => {
      for (;;) {
        const now = this.#now();
        if (now < this.#blockedUntil) throw new ProviderError("quota", 429, "daily_quota_reached");
        this.#sent = this.#sent.filter((t) => now - t < 60_000);
        if (this.#sent.length < this.perMinuteLimit) {
          this.#sent.push(now);
          return;
        }
        await this.#sleep(60_000 - (now - this.#sent[0]!) + 5);
      }
    });
    this.#queue = turn.catch(() => undefined);
    return turn;
  }

  async #once(path: string, query: Query): Promise<ProviderResponse> {
    await this.#slot();
    const url = new URL(`${IPOGURU_BASE_URL}${path}`);
    for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));

    let response: Response;
    try {
      response = await this.#fetch(url, {
        method: "GET",
        headers: { "X-API-KEY": this.#apiKey, accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(this.#timeoutMs),
      });
    } catch (err) {
      const name = (err as { name?: unknown }).name;
      const kind = name === "TimeoutError" || name === "AbortError" ? "timeout" : "network";
      throw new RetryableError(new ProviderError(kind));
    }

    const plan = response.headers.get("x-plan")?.trim().toLowerCase() || null;
    if (plan && PLAN_PER_MINUTE[plan] !== undefined) this.#planLimit = PLAN_PER_MINUTE[plan]!;
    const remainingRaw = response.headers.get("x-ratelimit-remaining");
    const remainingToday = remainingRaw !== null && /^\d{1,9}$/.test(remainingRaw) ? Number(remainingRaw) : null;
    if (remainingToday !== null) this.#remainingToday = remainingToday;
    if (remainingToday === 0) this.#blockedUntil = nextIstMidnight(this.#now());

    const body = await this.#readJson(response);

    if (response.ok) {
      if (typeof body !== "object" || body === null || (body as { success?: unknown }).success !== true) {
        throw new ProviderError("invalid-response", response.status);
      }
      return { body, plan, remainingToday };
    }

    const code = typeof (body as { error?: unknown } | null)?.error === "string"
      ? ((body as { error: string }).error.slice(0, 60))
      : null;
    switch (response.status) {
      case 401:
      case 403:
        throw new ProviderError("auth", response.status, code);
      case 402:
        throw new ProviderError("plan", 402, code);
      case 404:
        throw new ProviderError("not-found", 404, code);
      case 422:
        throw new ProviderError("bad-request", 422, code);
      case 429: {
        if (code === "daily_quota_reached") {
          this.#blockedUntil = nextIstMidnight(this.#now());
          throw new ProviderError("quota", 429, code);
        }
        const retryAfter = response.headers.get("retry-after");
        const seconds = retryAfter !== null && /^\d{1,4}$/.test(retryAfter) ? Number(retryAfter) : null;
        const final = new ProviderError("rate-limited", 429, code);
        // A wait longer than a minute is not worth holding a request open for.
        if (seconds !== null && seconds > MAX_RETRY_AFTER_S) throw final;
        throw new RetryableError(final, seconds === null ? undefined : seconds * 1000);
      }
      default:
        if (response.status >= 500) throw new RetryableError(new ProviderError("upstream", response.status, code));
        throw new ProviderError("upstream", response.status, code);
    }
  }

  async #readJson(response: Response): Promise<unknown> {
    const length = Number(response.headers.get("content-length") ?? "0");
    if (length > MAX_BODY_BYTES) throw new ProviderError("invalid-response", response.status);
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new RetryableError(new ProviderError("network", response.status));
    }
    if (text.length > MAX_BODY_BYTES) throw new ProviderError("invalid-response", response.status);
    if (text === "") return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      if (response.status >= 500) return null;
      throw new ProviderError("invalid-response", response.status);
    }
  }
}

class RetryableError extends Error {
  readonly final: ProviderError;
  readonly retryAfterMs: number | undefined;
  constructor(final: ProviderError, retryAfterMs?: number) {
    super(final.message);
    this.final = final;
    this.retryAfterMs = retryAfterMs;
  }
}
