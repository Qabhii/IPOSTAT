/**
 * Website-wide wording rule (owner instruction, 2026-11-23), component level.
 * Renders every page and state and scans visible text plus accessibility
 * attributes and page metadata. The browser-level twin of this check is
 * tests/e2e/user-facing-copy.spec.ts.
 *
 * Exclusion: the test-only record names ("Fixture <Word> Test Ltd") injected
 * by the research client stub are removed before scanning.
 */
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResearchClient, ResearchFailure } from "@/lib/research/client";
import { fixtureCatalogue, fixtureDetail, stubClient } from "@/test-support/researchFixtures";

const PROHIBITED = /\b(demo|synthetic|mock(ed)?|prototype|samples?|fixtures?|fake|placeholder|coming soon)\b/i;
const STUB_RECORD_NAME = /Fixture [A-Z][a-z]+ Test Ltd/g;

let client: ResearchClient & { requests: unknown[] };
vi.mock("@/lib/research/client", () => ({ researchClient: () => client }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const { Hero } = await import("./components/home/Hero");
const { ValueStrip } = await import("./components/home/ValueStrip");
const { FeatureGrid } = await import("./components/home/FeatureGrid");
const { MarketSnapshot } = await import("./components/home/MarketSnapshot");
const { default: IpoExplorerPage, metadata: explorerMeta } = await import("./app/ipos/page");
const { default: IpoDetailPage, metadata: detailMeta } = await import("./app/ipos/[id]/page");
const { default: IpoNotFound } = await import("./app/ipos/[id]/not-found");
const { default: NotFound } = await import("./app/not-found");
const { default: IposError } = await import("./app/ipos/error");
const { metadata: rootMeta } = await import("./app/layout");
const { NavBar } = await import("./components/NavBar");
const { IpoActivity } = await import("./components/home/IpoActivity");
const { default: GmpPage } = await import("./app/ipos/gmp/page");
const { default: ComparePage } = await import("./app/ipos/compare/page");
const { SiteFooter } = await import("./components/SiteFooter");
const { IPOGuruGMPWidget } = await import("./components/ipos/IPOGuruGMPWidget");

function copyOf(container: HTMLElement): string {
  const parts = [container.textContent ?? ""];
  for (const el of container.querySelectorAll("[aria-label], [title], [alt], [placeholder]")) {
    for (const attr of ["aria-label", "title", "alt", "placeholder"]) parts.push(el.getAttribute(attr) ?? "");
  }
  return parts.join("\n").replace(STUB_RECORD_NAME, "");
}

function expectClean(text: string) {
  const match = PROHIBITED.exec(text);
  expect(match ? `"${match[0]}" near: ${text.slice(Math.max(0, match.index - 60), match.index + 60)}` : null).toBeNull();
}

const FAILURES: ResearchFailure[] = ["not-connected", "provider-not-configured", "unavailable", "invalid-response"];

beforeEach(() => {
  client = stubClient({ catalogue: fixtureCatalogue(), detail: fixtureDetail() });
});

describe("user-facing copy has no demo/prototype wording", () => {
  it("site metadata (title, description, Open Graph)", () => {
    expectClean(JSON.stringify([rootMeta, explorerMeta, detailMeta]));
    expect(JSON.stringify(rootMeta)).toContain("IPO STAT");
  });

  it("navigation, footer, 404 and error pages", () => {
    for (const el of [<NavBar key="n" />, <SiteFooter key="f" />, <IpoNotFound key="i" />, <NotFound key="x" />, <IposError key="e" error={new Error("x")} reset={() => undefined} />]) {
      expectClean(copyOf(render(el).container));
    }
  });

  it("the third-party widget panel, enabled and disabled", () => {
    expectClean(copyOf(render(<IPOGuruGMPWidget enabled />).container));
    expectClean(copyOf(render(<IPOGuruGMPWidget enabled={false} />).container));
  });

  it("home page and market snapshot, with data and in every failure state", async () => {
    // The landing page's synchronous sections, then its async snapshot.
    expectClean(copyOf(render(<><ValueStrip /><FeatureGrid /></>).container));
    expectClean(copyOf(render(await Hero()).container));
    expectClean(copyOf(render(await MarketSnapshot()).container));
    for (const failure of FAILURES) {
      client = stubClient({ catalogue: failure });
      expectClean(copyOf(render(await MarketSnapshot()).container));
      expectClean(copyOf(render(await Hero()).container));
    }
  });

  it("IPO Explorer, with data, empty, and in every failure state", async () => {
    const explorer = async () => render(await IpoExplorerPage({ searchParams: Promise.resolve({}) })).container;
    expectClean(copyOf(await explorer()));
    client = stubClient({ catalogue: fixtureCatalogue([]) });
    expectClean(copyOf(await explorer()));
    for (const failure of FAILURES) {
      client = stubClient({ catalogue: failure });
      expectClean(copyOf(await explorer()));
    }
  });

  it("IPO activity, GMP tab and Compare, with data and without", async () => {
    const pages = async () => [
      render(await IpoActivity()).container,
      render(await GmpPage({ searchParams: Promise.resolve({}) })).container,
      render(await ComparePage({ searchParams: Promise.resolve({ a: "ipo_aaaaaaaaaaaaaaaaaaaa", b: "ipo_bbbbbbbbbbbbbbbbbbbb" }) })).container,
    ];
    for (const c of await pages()) expectClean(copyOf(c));
    for (const failure of FAILURES) {
      client = stubClient({ catalogue: failure, detail: failure });
      for (const c of await pages()) expectClean(copyOf(c));
    }
  });

  it("IPO detail, with data, plan-gated sections, and in every failure state", async () => {
    const detail = async () => render(await IpoDetailPage({ params: Promise.resolve({ id: "ipo_aaaaaaaaaaaaaaaaaaaa" }) })).container;
    expectClean(copyOf(await detail()));
    client = stubClient({ detail: fixtureDetail({ gmpHistory: { status: "not-in-plan" }, subscription: { status: "unavailable" }, gmp: null, listing: null }) });
    expectClean(copyOf(await detail()));
    for (const failure of FAILURES) {
      client = stubClient({ detail: failure });
      expectClean(copyOf(await detail()));
    }
  });
});
