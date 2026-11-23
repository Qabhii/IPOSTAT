import type { ResearchDetail } from "@ipo-stat/contracts";
import type { ResearchClient, ResearchFailure } from "./client";

export type PreviewState =
  | { kind: "ok"; detail: ResearchDetail }
  | { kind: "empty" }
  | { kind: "failure"; failure: ResearchFailure };

/**
 * Picks one real IPO for the home-page research preview: the open IPO that
 * closes soonest, else the next upcoming one, else the most recently closed.
 * No ranking or recommendation is implied; it is simply the most current.
 */
export async function loadPreview(client: ResearchClient): Promise<PreviewState> {
  const attempts = [
    { status: "open", sort: "closeDate", dir: "asc" },
    { status: "upcoming", sort: "openDate", dir: "asc" },
    { status: "closed", sort: "closeDate", dir: "desc" },
  ] as const;
  for (const attempt of attempts) {
    const list = await client.catalogue({ ...attempt, pageSize: 1 });
    if (!list.ok) return { kind: "failure", failure: list.failure };
    const first = list.value.data[0];
    if (!first) continue;
    const detail = await client.detail(first.id);
    return detail.ok ? { kind: "ok", detail: detail.value } : { kind: "failure", failure: detail.failure };
  }
  return { kind: "empty" };
}
