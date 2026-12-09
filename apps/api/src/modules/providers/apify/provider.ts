/**
 * Apify collection provider for the actor data_daemon/india-ipo-tracker (A08).
 *
 * Flow: start one asynchronous run with a hard cost cap and row limit, poll
 * the run until it ends, read its dataset, validate and normalize.
 *
 * Billing safety:
 *   - maxTotalChargeUsd and maxItems are sent with the start request, so the
 *     provider itself stops the run at the cap;
 *   - the start request is NEVER retried. If its outcome is unknown (network
 *     failure, 5xx, lost response) the run may exist and be billed, so the
 *     result is CollectionUncertain and the slot stays used;
 *   - polling and dataset reads are free GETs and may be retried a few times;
 *   - if polling runs out of time the run is aborted and the outcome is
 *     recorded as uncertain.
 *
 * The token comes from the private environment, travels only in the
 * Authorization header, and is never logged or placed in an error.
 */
import { CollectionFailed, CollectionUncertain, type CollectedBatch, type CollectionContext, type CollectionProvider } from "../../ingest/types.ts";
import { normalizeRows } from "./normalize.ts";

export const APIFY_SOURCE_ID = "src_apify_india_ipo_tracker";

export interface ApifyProviderOptions {
  token: string;
  actorId?: string;
  maxItems: number;
  maxChargeUsd: number;
  /** Per-row price used to estimate the charge when the provider does not report one. */
  perRowUsd?: number;
  fetch?: typeof fetch;
  requestTimeoutMs?: number;
  pollIntervalMs?: number;
  pollDeadlineMs?: number;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
}

const API = "https://api.apify.com/v2";
const TERMINAL_FAILED = new Set(["FAILED", "ABORTED", "TIMED-OUT"]);

export function createApifyProvider(options: ApifyProviderOptions): CollectionProvider {
  const actor = (options.actorId ?? "data_daemon~india-ipo-tracker").replace("/", "~");
  const doFetch = options.fetch ?? fetch;
  const requestTimeoutMs = options.requestTimeoutMs ?? 30_000;
  const pollIntervalMs = options.pollIntervalMs ?? 5_000;
  const pollDeadlineMs = options.pollDeadlineMs ?? 5 * 60_000;
  const perRowUsd = options.perRowUsd ?? 0.005;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const headers = { authorization: `Bearer ${options.token}`, "content-type": "application/json" };

  async function call(method: "GET" | "POST", path: string, body: unknown, signal: AbortSignal): Promise<Response> {
    return doFetch(`${API}${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(requestTimeoutMs)]),
      redirect: "error",
    });
  }

  /** Free, idempotent GET: up to three attempts. */
  async function getJson(path: string, signal: AbortSignal): Promise<unknown> {
    let last = "request_failed";
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const res = await call("GET", path, undefined, signal);
        if (res.ok) return await res.json();
        last = `http_${res.status}`;
        if (res.status < 500 && res.status !== 429) break;
      } catch {
        last = "network";
        if (signal.aborted) break;
      }
      await sleep(1_000 * (attempt + 1));
    }
    throw new CollectionFailed(last);
  }

  return {
    sourceId: APIFY_SOURCE_ID,
    billable: true,
    dailySlot: true,
    maxChargeUsd: options.maxChargeUsd,
    async collect(ctx: CollectionContext): Promise<CollectedBatch> {
      // 1. Start. Never retried.
      let runId: string;
      let datasetId: string;
      try {
        const res = await call(
          "POST",
          `/acts/${actor}/runs?maxItems=${options.maxItems}&maxTotalChargeUsd=${options.maxChargeUsd}`,
          { reports: ["gmp"], category: "all", includeIpoDetails: false, maxItems: options.maxItems },
          ctx.signal,
        );
        if (res.status >= 400 && res.status < 500) throw new CollectionFailed(`start_http_${res.status}`);
        if (!res.ok) throw new CollectionUncertain(`start_http_${res.status}`);
        const body = (await res.json()) as { data?: { id?: unknown; defaultDatasetId?: unknown } };
        if (typeof body.data?.id !== "string" || typeof body.data.defaultDatasetId !== "string") {
          throw new CollectionUncertain("start_response_invalid");
        }
        runId = body.data.id;
        datasetId = body.data.defaultDatasetId;
      } catch (err) {
        if (err instanceof CollectionFailed || err instanceof CollectionUncertain) throw err;
        throw new CollectionUncertain("start_no_response");
      }
      ctx.onProviderRun?.(runId);

      // 2. Poll to a terminal state.
      const deadline = Date.now() + pollDeadlineMs;
      let status = "READY";
      let usageUsd: number | null = null;
      while (Date.now() < deadline) {
        let data: { status?: unknown; usageTotalUsd?: unknown };
        try {
          data = ((await getJson(`/actor-runs/${runId}`, ctx.signal)) as { data?: typeof data }).data ?? {};
        } catch {
          throw new CollectionUncertain("poll_failed", runId);
        }
        status = typeof data.status === "string" ? data.status : "UNKNOWN";
        if (typeof data.usageTotalUsd === "number") usageUsd = data.usageTotalUsd;
        if (status === "SUCCEEDED" || TERMINAL_FAILED.has(status)) break;
        await sleep(pollIntervalMs);
      }
      if (status !== "SUCCEEDED") {
        if (!TERMINAL_FAILED.has(status)) {
          // Out of time: stop the run so it cannot keep billing, and record the doubt.
          await call("POST", `/actor-runs/${runId}/abort`, undefined, new AbortController().signal).catch(() => undefined);
          throw new CollectionUncertain("poll_timeout", runId);
        }
        throw new CollectionUncertain(`run_${status.toLowerCase().replace(/[^a-z0-9]/g, "_")}`, runId);
      }

      // 3. Dataset.
      let items: unknown;
      try {
        items = await getJson(`/datasets/${datasetId}/items?format=json&clean=true&limit=${options.maxItems}`, ctx.signal);
      } catch {
        // The run completed and was billed; the data could not be read.
        throw new CollectionUncertain("dataset_read_failed", runId);
      }
      if (!Array.isArray(items)) throw new CollectionUncertain("dataset_not_array", runId);

      const collectedAt = (options.now ?? (() => new Date()))();
      const { records, quarantined } = normalizeRows(items.slice(0, options.maxItems), collectedAt);
      const estimate = Math.min(options.maxChargeUsd, items.length * perRowUsd);
      return {
        sourceId: APIFY_SOURCE_ID,
        collectedAt,
        records,
        quarantined,
        chargedUsd: usageUsd ?? estimate,
        providerRunId: runId,
        providerDatasetId: datasetId,
      };
    },
  };
}
