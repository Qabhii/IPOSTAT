/**
 * Read-only catalogue routes. Service-authenticated (`svc-web`) by the
 * app-wide default-deny hook; no route opts out.
 *
 * GET /v1/research/ipos       catalogue: filter, search, sort, bounded pagination
 * GET /v1/research/ipos/:id   one IPO with subscription, documents and citations
 * GET /v1/research/summary    counts by status and board
 * GET /v1/research/filings    DRHP, RHP, prospectus and addenda filed with SEBI
 *
 * Every 200 carries `source` (name, attribution URL, last successful check,
 * stale). Failures are problem+json: 503 provider-not-configured while no
 * verified data is stored, 404 not-found for an unknown id. Responses are
 * `no-store` (app default).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { HttpProblem } from "../../http/problem.ts";
import { noQuery, parseQuery } from "../../http/query.ts";
import type { CatalogueSummary, FilingRecord, IpoDetailRecord, IpoRecord, SourceMeta } from "./domain.ts";
import { INTERNAL_IPO_ID, ResearchNotFound, ResearchUnavailable, type ResearchReader } from "./query.ts";

export const MAX_PAGE_SIZE = 50;
export const MAX_SEARCH_LENGTH = 100;

const intParam = (min: number, max: number, fallback: number) =>
  z
    .string()
    .regex(/^\d{1,6}$/)
    .optional()
    .transform((v) => (v === undefined ? fallback : Number(v)))
    .pipe(z.number().int().min(min).max(max));

const searchParam = z
  .string()
  .max(MAX_SEARCH_LENGTH)
  .optional()
  .transform((v) => (v === undefined ? undefined : v.trim().replace(/\s+/g, " ")));

const catalogueQuery = z
  .object({
    board: z.enum(["mainboard", "sme"]).optional(),
    status: z.enum(["upcoming", "open", "closed", "listed"]).optional(),
    search: searchParam,
    sort: z.enum(["openDate", "closeDate", "name"]).default("openDate"),
    dir: z.enum(["asc", "desc"]).default("desc"),
    page: intParam(1, 100_000, 1),
    pageSize: intParam(1, MAX_PAGE_SIZE, 10),
  })
  .strict();

const filingsQuery = z
  .object({
    stage: z.enum(["draft", "rhp", "prospectus"]).optional(),
    search: searchParam,
    page: intParam(1, 100_000, 1),
    pageSize: intParam(1, MAX_PAGE_SIZE, 20),
  })
  .strict();

const idParams = z.object({ id: z.string().regex(INTERNAL_IPO_ID) }).strict();

export interface CatalogueResponse {
  data: IpoRecord[];
  page: { page: number; pageSize: number; totalItems: number; totalPages: number };
  source: SourceMeta;
}

export interface FilingsResponse {
  data: FilingRecord[];
  page: CatalogueResponse["page"];
  source: SourceMeta;
}

export interface SummaryResponse {
  data: CatalogueSummary;
  source: SourceMeta;
}

export interface DetailResponse {
  data: IpoDetailRecord;
  source: SourceMeta;
}

function toProblem(err: unknown): never {
  if (err instanceof ResearchUnavailable) {
    if (err.reason === "not-configured") throw new HttpProblem("provider-not-configured");
    throw new HttpProblem("upstream-unavailable", { retryAfterSeconds: 60 });
  }
  if (err instanceof ResearchNotFound) throw new HttpProblem("not-found");
  throw err;
}

export function registerResearchRoutes(app: FastifyInstance, deps: { research: ResearchReader }): void {
  app.get("/v1/research/ipos", async (request): Promise<CatalogueResponse> => {
    const q = parseQuery(catalogueQuery, request.query);
    try {
      const { page, source } = await deps.research.listIpos({
        board: q.board,
        status: q.status,
        search: q.search,
        sort: q.sort,
        dir: q.dir,
        page: q.page,
        pageSize: q.pageSize,
      });
      const { items, ...pageInfo } = page;
      return { data: items, page: pageInfo, source };
    } catch (err) {
      return toProblem(err);
    }
  });

  app.get("/v1/research/filings", async (request): Promise<FilingsResponse> => {
    const q = parseQuery(filingsQuery, request.query);
    try {
      const { page, source } = await deps.research.listFilings(q);
      const { items, ...pageInfo } = page;
      return { data: items, page: pageInfo, source };
    } catch (err) {
      return toProblem(err);
    }
  });

  app.get("/v1/research/summary", async (request): Promise<SummaryResponse> => {
    parseQuery(noQuery, request.query);
    try {
      const { summary, source } = await deps.research.summary();
      return { data: summary, source };
    } catch (err) {
      return toProblem(err);
    }
  });

  app.get("/v1/research/ipos/:id", async (request): Promise<DetailResponse> => {
    parseQuery(noQuery, request.query);
    const params = idParams.safeParse(request.params);
    // An id that cannot exist is simply not found; it is never echoed.
    if (!params.success) throw new HttpProblem("not-found");
    try {
      const { record, source } = await deps.research.getIpo(params.data.id);
      return { data: record, source };
    } catch (err) {
      return toProblem(err);
    }
  });
}
