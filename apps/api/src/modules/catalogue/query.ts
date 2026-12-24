/** The catalogue service contract and its pure query helpers. */
import type { Board, CatalogueSummary, DocumentType, FilingRecord, IpoDetailRecord, IpoRecord, IpoStatus, SourceMeta } from "./domain.ts";

/** Same format as canonicalIpoId (ingest/identity.ts). */
export const INTERNAL_IPO_ID = /^ipo_[a-z2-7]{20}$/;

export type UnavailableReason = "not-configured" | "upstream";

export class ResearchUnavailable extends Error {
  readonly reason: UnavailableReason;
  constructor(reason: UnavailableReason) {
    super(`Research data unavailable: ${reason}`);
    this.name = "ResearchUnavailable";
    this.reason = reason;
  }
}

export class ResearchNotFound extends Error {
  constructor() {
    super("IPO not found");
    this.name = "ResearchNotFound";
  }
}

export type SortField = "openDate" | "closeDate" | "name";

export interface CatalogueQuery {
  board?: Board | undefined;
  status?: IpoStatus | undefined;
  search?: string | undefined;
  sort: SortField;
  dir: "asc" | "desc";
  page: number;
  pageSize: number;
}

export type FilingStage = "draft" | "rhp" | "prospectus";
export const STAGE_TYPES: Record<FilingStage, readonly DocumentType[]> = {
  draft: ["drhp", "udrhp", "drhp_addendum", "draft_abridged_prospectus"],
  rhp: ["rhp", "rhp_addendum", "abridged_prospectus"],
  prospectus: ["prospectus", "prospectus_addendum"],
};

export interface FilingsQuery {
  stage?: FilingStage | undefined;
  search?: string | undefined;
  page: number;
  pageSize: number;
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface ResearchReader {
  listIpos(query: CatalogueQuery): Promise<{ page: Paged<IpoRecord>; source: SourceMeta }>;
  summary(): Promise<{ summary: CatalogueSummary; source: SourceMeta }>;
  getIpo(id: string): Promise<{ record: IpoDetailRecord; source: SourceMeta }>;
  listFilings(query: FilingsQuery): Promise<{ page: Paged<FilingRecord>; source: SourceMeta }>;
}

/** Unknown dates always sort last, whichever direction is asked for. */
export function compareRecords(a: IpoRecord, b: IpoRecord, sort: SortField, dir: "asc" | "desc"): number {
  const sign = dir === "asc" ? 1 : -1;
  if (sort !== "name") {
    const x = a[sort];
    const y = b[sort];
    if (x !== y) {
      if (x === null) return 1;
      if (y === null) return -1;
      return sign * (x < y ? -1 : 1);
    }
    return a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  }
  return sign * a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
}

/** Always at least one page; a page past the end shows the last one. */
export function pageInfo(totalItems: number, page: number, pageSize: number): Omit<Paged<never>, "items"> {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  return { page: Math.min(page, totalPages), pageSize, totalItems, totalPages };
}

export function paginate<T>(items: T[], page: number, pageSize: number): Paged<T> {
  const info = pageInfo(items.length, page, pageSize);
  const start = (info.page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), ...info };
}

export interface LifecycleDates {
  open: string | null;
  close: string | null;
  listingConfirmed: boolean;
}

/**
 * Status from what is known today (IST). A listing date that has passed
 * without confirmation leaves the issue "closed": listing is never assumed.
 */
export function deriveStatus(d: LifecycleDates, today: string): IpoStatus {
  if (d.listingConfirmed) return "listed";
  if (d.close !== null && today > d.close) return "closed";
  if (d.open !== null && today >= d.open) return "open";
  return "upcoming";
}
