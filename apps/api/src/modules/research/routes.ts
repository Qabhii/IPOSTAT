/**
 * Read-only research routes (A07/master directive). Service-authenticated
 * (`svc-web`) by the app-wide default-deny hook; no route opts out.
 *
 * GET /v1/research/ipos       catalogue: filter, search, sort, bounded pagination
 * GET /v1/research/ipos/:id   one IPO with subscription and GMP history sections
 *
 * Every 200 carries `source` (provider, attribution URL, fetchedAt, stale,
 * plan). Failures are problem+json: 503 provider-not-configured when no
 * authorized provider is configured, 503 upstream-unavailable when the
 * provider fails and nothing usable is cached, 404 not-found for an unknown
 * id. Responses are `no-store` (app default): the web app must not build a
 * second, uncontrolled copy of provider data.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { HttpProblem } from "../../http/problem.ts";
import { noQuery, parseQuery } from "../../http/query.ts";
import { INTERNAL_IPO_ID } from "../providers/ipoguru/normalize.ts";
import type { CatalogueSummary, IpoDetailRecord, IpoRecord, SourceMeta } from "./domain.ts";
import { ResearchNotFound, ResearchUnavailable, type ResearchService } from "./service.ts";

export const MAX_PAGE_SIZE = 50;
export const MAX_SEARCH_LENGTH = 100;

const intParam = (min: number, max: number, fallback: number) =>
  z
    .string()
    .regex(/^\d{1,6}$/)
    .optional()
    .transform((v) => (v === undefined ? fallback : Number(v)))
    .pipe(z.number().int().min(min).max(max));

const catalogueQuery = z
  .object({
    board: z.enum(["mainboard", "sme"]).optional(),
    status: z.enum(["upcoming", "open", "closed", "listed"]).optional(),
    search: z
      .string()
      .max(MAX_SEARCH_LENGTH)
      .optional()
      .transform((v) => (v === undefined ? undefined : v.trim().replace(/\s+/g, " "))),
    hasGmp: z.enum(["true"]).optional(),
    sort: z.enum(["openDate", "closeDate", "name", "gmpPercent"]).default("openDate"),
    dir: z.enum(["asc", "desc"]).default("desc"),
    page: intParam(1, 100_000, 1),
    pageSize: intParam(1, MAX_PAGE_SIZE, 10),
  })
  .strict();

const idParams = z.object({ id: z.string().regex(INTERNAL_IPO_ID) }).strict();

export interface CatalogueResponse {
  data: IpoRecord[];
  page: { page: number; pageSize: number; totalItems: number; totalPages: number };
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

export function registerResearchRoutes(app: FastifyInstance, deps: { research: ResearchService }): void {
  app.get("/v1/research/ipos", async (request): Promise<CatalogueResponse> => {
    const q = parseQuery(catalogueQuery, request.query);
    try {
      const { page, source } = await deps.research.listIpos({
        board: q.board,
        status: q.status,
        search: q.search,
        hasGmp: q.hasGmp === "true" ? true : undefined,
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
