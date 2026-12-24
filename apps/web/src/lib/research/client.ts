/**
 * Server-side research client: Next.js server components -> apps/api.
 *
 * - Runs only on the server. Its settings are not NEXT_PUBLIC_ variables, so
 *   neither the service token nor the API address reaches the browser, and
 *   no provider key ever exists in the web app at all.
 * - The API must be on loopback (local-only milestone).
 * - Every response is validated against the research contract; anything
 *   else becomes an explicit `invalid-response` state.
 * - There is no synthetic fallback: every failure is reported as what it is.
 */
import {
  parseResearchCatalogue,
  parseResearchDetail,
  parseResearchFilings,
  parseResearchSummary,
  type ResearchSummary,
  RESEARCH_IPO_ID,
  type ResearchCatalogue,
  type ResearchDetail,
  type ResearchFilings,
  type ResearchStatus,
} from "@ipo-stat/contracts";

export type ResearchFailure =
  /** The web app has no API address/token configured. */
  | "not-connected"
  /** The API is reachable but holds no verified data yet. */
  | "provider-not-configured"
  /** The API is unavailable (including timeouts). */
  | "unavailable"
  | "not-found"
  /** The API answered with something that is not the research contract. */
  | "invalid-response";

export type ResearchResult<T> = { ok: true; value: T } | { ok: false; failure: ResearchFailure };

export interface CatalogueRequest {
  board?: "mainboard" | "sme" | undefined;
  status?: ResearchStatus | undefined;
  search?: string | undefined;
  sort?: "openDate" | "closeDate" | "name";
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export type FilingStage = "draft" | "rhp" | "prospectus";

export interface FilingsRequest {
  stage?: FilingStage;
  page?: number;
  pageSize?: number;
}

export interface ResearchClient {
  catalogue(request: CatalogueRequest): Promise<ResearchResult<ResearchCatalogue>>;
  detail(id: string): Promise<ResearchResult<ResearchDetail>>;
  filings(request: FilingsRequest): Promise<ResearchResult<ResearchFilings>>;
  summary(): Promise<ResearchResult<ResearchSummary>>;
}

interface ClientConfig {
  baseUrl: string;
  token: string;
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);
const TOKEN = /^[A-Za-z0-9._~+/=-]{32,256}$/;
const TIMEOUT_MS = 8_000;

export function readClientConfig(env: Record<string, string | undefined>): ClientConfig | null {
  const rawUrl = env.IPOSTAT_API_URL;
  const token = env.IPOSTAT_API_TOKEN;
  if (!rawUrl || !token || !TOKEN.test(token)) return null;
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" || !LOOPBACK.has(url.hostname) || url.pathname !== "/" || url.search || url.username) {
    return null;
  }
  return { baseUrl: url.origin, token };
}

function failureFromProblem(status: number, body: unknown): ResearchFailure {
  const type = typeof (body as { type?: unknown } | null)?.type === "string" ? (body as { type: string }).type : "";
  if (status === 404) return "not-found";
  if (status === 503 && type.endsWith("/provider-not-configured")) return "provider-not-configured";
  if (status === 503) return "unavailable";
  // 401/403/400/5xx from our own API are configuration or contract faults.
  return "invalid-response";
}

export function createResearchClient(
  env: Record<string, string | undefined>,
  fetchImpl: typeof fetch = fetch,
): ResearchClient {
  const config = readClientConfig(env);

  async function get<T>(path: string, parse: (body: unknown) => T): Promise<ResearchResult<T>> {
    if (!config) return { ok: false, failure: "not-connected" };
    let response: Response;
    try {
      response = await fetchImpl(`${config.baseUrl}${path}`, {
        method: "GET",
        headers: { authorization: `Bearer ${config.token}`, accept: "application/json" },
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      return { ok: false, failure: "unavailable" };
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { ok: false, failure: response.ok ? "invalid-response" : failureFromProblem(response.status, null) };
    }
    if (!response.ok) return { ok: false, failure: failureFromProblem(response.status, body) };
    try {
      return { ok: true, value: parse(body) };
    } catch {
      return { ok: false, failure: "invalid-response" };
    }
  }

  return {
    catalogue(request) {
      const params = new URLSearchParams();
      if (request.board) params.set("board", request.board);
      if (request.status) params.set("status", request.status);
      if (request.search) params.set("search", request.search.slice(0, 100));
      if (request.sort) params.set("sort", request.sort);
      if (request.dir) params.set("dir", request.dir);
      if (request.page) params.set("page", String(request.page));
      if (request.pageSize) params.set("pageSize", String(request.pageSize));
      const qs = params.toString();
      return get(`/v1/research/ipos${qs ? `?${qs}` : ""}`, parseResearchCatalogue);
    },
    filings(request) {
      const params = new URLSearchParams();
      if (request.stage) params.set("stage", request.stage);
      if (request.page) params.set("page", String(request.page));
      if (request.pageSize) params.set("pageSize", String(request.pageSize));
      const qs = params.toString();
      return get(`/v1/research/filings${qs ? `?${qs}` : ""}`, parseResearchFilings);
    },
    summary() {
      return get("/v1/research/summary", parseResearchSummary);
    },
    async detail(id) {
      // Unknown shapes (including old demo ids) can never exist: not found.
      if (!RESEARCH_IPO_ID.test(id)) return { ok: false, failure: "not-found" };
      return get(`/v1/research/ipos/${id}`, parseResearchDetail);
    },
  };
}

/** The client used by pages: configured from the server environment at request time. */
export function researchClient(): ResearchClient {
  return createResearchClient(process.env);
}
