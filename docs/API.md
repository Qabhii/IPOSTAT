# API

Fastify 5, JSON, local only (`127.0.0.1:4100` by default). All routes are `GET`; any request that announces a body is refused before parsing.

## Authentication

Every route except `GET /v1/health/live` requires `Authorization: Bearer <SVC_WEB_TOKEN>`. There is one service identity (the web app). The token is compared in constant time, must be 32-256 characters, and is never logged. Repeated or malformed `Authorization` headers are rejected.

> This is a service-to-service shim, not user authentication. See the [roadmap](ROADMAP.md).

## Errors

Errors use `application/problem+json` (RFC 9457 style) with a stable `type`, `title`, `status` and a generic `detail`; they never include SQL text, stack traces, tokens or provider output.

| Status | Meaning |
| --- | --- |
| 400 | Invalid query/path parameter (unknown parameters are rejected) |
| 401 | Missing or invalid token |
| 403 | Browser-origin requests are refused; the API accepts server-to-server calls only |
| 404 | Unknown route or IPO |
| 413 / 414 | Request body or URL too large |
| 500 | Unexpected error (generic body; details only in the server log) |
| 503 | No data provider configured, upstream unavailable, or shutting down (with `Retry-After`) |

## Endpoints

### `GET /v1/health/live`
Public liveness. `200 {"status":"ok"}`.

### `GET /v1/health/ready`
Authenticated readiness: pings the database and returns `503` if it is unreachable or the process is shutting down. The body currently reports a fixed `status: "degraded"` / `rightsState: "degraded"`; the rights-state field is a placeholder and is not yet computed.

### `GET /v1/research/ipos`
Paginated catalogue.

| Parameter | Values | Default |
| --- | --- | --- |
| `board` | `mainboard`, `sme` | all |
| `status` | `upcoming`, `open`, `closed`, `listed` | all |
| `search` | text, max 100 characters | none |
| `hasGmp` | `true` | off |
| `sort` | `openDate`, `closeDate`, `name`, `gmpPercent` | `openDate` |
| `dir` | `asc`, `desc` | `desc` |
| `page` | integer ≥ 1 | 1 |
| `pageSize` | 1-50 | 10 |

Response: `{ data: IpoRecord[], page: { page, pageSize, totalItems, totalPages }, source: SourceMeta }`.

### `GET /v1/research/summary`
Totals for the provider window: `total`, `byStatus`, `byBoard`, `withGmp` and a `coverage` note; never presented as market-wide totals. Response: `{ data, source }`.

### `GET /v1/research/ipos/:id`
One IPO with detail: terms, dates, subscription by category and GMP history. `404` if the id does not exist or is malformed.

## Value conventions

- Money is an integer number of **paise**; ratios and percentages are exact decimals, not floats.
- A field that has no observation is `null` or marked unavailable. It is never `0`.
- Every response carries `source` metadata (display name, attribution, last successful sync) so clients can show provenance and staleness.

The authoritative types are in `packages/contracts` and `apps/api/src/modules/research/domain.ts`.
