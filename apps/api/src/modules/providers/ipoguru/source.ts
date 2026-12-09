/**
 * IPO Guru as a `ResearchSource`: client calls plus validation/normalization.
 * Only documented endpoints are used: `/ipos` (one bulk call for the whole
 * catalogue, no per-IPO polling), `/ipos/{slug}`, `/ipos/{slug}/gmp/history`
 * and `/ipos/{slug}/subscription`, the last three only when an IPO's detail
 * page is requested.
 */
import type { ResearchSource } from "../../research/service.ts";
import { IPOGURU_HOME, ProviderError, type IpoGuruClient } from "./client.ts";
import {
  InvalidProviderResponse,
  parseCatalogue,
  parseDetail,
  parseGmpHistory,
  parseSubscription,
  type QuarantinedRow,
} from "./normalize.ts";
import { IPOGURU_CAPABILITIES } from "./capabilities.ts";

export interface IpoGuruSourceOptions {
  client: IpoGuruClient;
  catalogueMonths: number;
  onQuarantinedRows?: (rows: QuarantinedRow[]) => void;
}

function validated<T>(parse: () => T): T {
  try {
    return parse();
  } catch (err) {
    if (err instanceof InvalidProviderResponse) throw new ProviderError("invalid-response");
    throw err;
  }
}

export function createIpoGuruSource(options: IpoGuruSourceOptions): ResearchSource {
  const { client } = options;
  return {
    provider: "ipoguru",
    providerName: "IPO Guru",
    attributionUrl: IPOGURU_HOME,
    capabilities: IPOGURU_CAPABILITIES,
    coverage: `IPOs that opened in the last ${options.catalogueMonths} months, plus announced upcoming issues, as covered by IPO Guru`,
    remainingToday: () => client.remainingToday,
    async catalogue() {
      const response = await client.catalogue(options.catalogueMonths);
      const parsed = validated(() => parseCatalogue(response.body));
      if (parsed.quarantined.length > 0) options.onQuarantinedRows?.(parsed.quarantined);
      return {
        plan: parsed.plan ?? response.plan,
        records: parsed.records,
        quarantined: parsed.quarantined.length,
      };
    },
    async detail(slug) {
      const response = await client.detail(slug);
      const parsed = validated(() => parseDetail(response.body));
      if (parsed.record.provenance.providerRef !== slug) throw new ProviderError("invalid-response");
      return { plan: parsed.plan ?? response.plan, record: parsed.record };
    },
    async gmpHistory(slug) {
      const response = await client.gmpHistory(slug);
      return validated(() => parseGmpHistory(response.body));
    },
    async subscription(slug) {
      const response = await client.subscription(slug);
      return validated(() => parseSubscription(response.body));
    },
  };
}
