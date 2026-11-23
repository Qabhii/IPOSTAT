/**
 * What the IPO Guru adapter supplies and under which terms (directive §6.3).
 * Sources: https://www.ipoguru.in/ipo-gmp-details-developer-api (read
 * 2026-11-23/24), https://www.ipoguru.in/terms-conditions. Statements here
 * are what the provider PUBLISHES; anything unpublished is marked as such.
 * No written licence has been received (docs/providers/PROVIDER_PERMISSION_REQUESTS.md).
 */
import type { ProviderCapabilities } from "../../research/domain.ts";

export const IPOGURU_CAPABILITIES: ProviderCapabilities = {
  provider: "ipoguru",
  providerName: "IPO Guru",
  homepage: "https://www.ipoguru.in",
  authentication: "api-key-header (X-API-KEY), server-side only",
  fields: [
    "catalogue: name, board, lifecycle, open/close/allotment/listing dates, price band, issue price, lot size, minimum investment, issue size",
    "current GMP (amount, percentage, reading time)",
    "listing price and listing gain (listing confirmation)",
    "detail: refund and demat-credit dates, face value, issue type, exchanges, NSE symbol, BSE scrip code",
    "day-wise GMP history (Standard plan and above)",
    "subscription by investor category (Standard plan and above)",
  ],
  coverage:
    "Mainboard and SME issues; the catalogue covers issues opened in the configured recent window. GMP history spans an issue's own bidding window only (31 days at most).",
  rateLimits: "Per key: Free 1/min 10/day, Basic 10/min 250/day, Standard 20/min 1,000/day, Pro 40/min 3,000/day; daily quota resets at midnight IST.",
  licence:
    "Commercial use on a paid plan (published FAQ). No resale or redistribution as a data feed. Credit link to ipoguru.in wherever data appears. GMP must not be presented as advice or a listing-gain prediction. No written licence received yet.",
  cacheMaxSeconds: 900,
  historicalStorage: "not-granted",
  updateSemantics:
    "GMP updated through the day (archive sampled three times a day); subscription follows exchange releases; `is_listed` only means the listing date has passed, so listing is confirmed only by a published listing price.",
  errorBehaviour:
    "401/403 key problems (not retried), 402 plan scope missing (section reported as not in plan), 404 unknown slug, 422 invalid parameter, 429 burst limit (Retry-After honoured) or daily quota (blocked until IST midnight), 5xx/timeouts retried with bounded backoff.",
};
