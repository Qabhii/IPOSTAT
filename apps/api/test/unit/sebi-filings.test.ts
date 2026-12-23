/** Parser and client for the SEBI filing lists. Rows reproduce the page's markup with invented issuers. */
import { describe, expect, it } from "vitest";
import { AccessRefused, classify, fetchList, ListLayoutChanged, listUrl, parseList, SourceUnavailable, splitTitle } from "../../src/modules/documents/sebi.ts";
import { nameKey } from "../../src/modules/ingest/identity.ts";
import { listPage, row } from "../support/sebi-page.ts";

describe("parseList", () => {
  it("reads the filing and its nested abridged prospectus as separate documents", () => {
    const { filings, rejected } = parseList(listPage([row("Dec 02, 2026", "Example &amp; Sons Limited - RHP", "example-rhp_1", "Example &amp; Sons Limited - Abridged Prospectus")]), "rhp");
    expect(rejected).toEqual([]);
    expect(filings).toEqual([
      { company: "Example & Sons Limited", docType: "rhp", title: "Example & Sons Limited - RHP", url: "https://www.sebi.gov.in/filings/example-rhp_1.html", filedOn: "2026-12-02" },
      { company: "Example & Sons Limited", docType: "abridged_prospectus", title: "Example & Sons Limited - Abridged Prospectus", url: "https://www.sebi.gov.in/docs/example-rhp_1.pdf", filedOn: "2026-12-02" },
    ]);
  });

  it("rejects bad dates, foreign links and unreadable titles without guessing", () => {
    const page = listPage([
      row("Feb 30, 2026", "A Limited - RHP", "a"),
      row("Dec 01, 2026", "Untitled", "b"),
      row("Dec 01, 2026", "C Limited - RHP", "c").replace("https://www.sebi.gov.in", "https://evil.example"),
      row("Dec 01, 2026", "D Limited - RHP", "d"),
    ]);
    const { filings, rejected } = parseList(page, "rhp");
    expect(filings.map((f) => f.company)).toEqual(["D Limited"]);
    expect(rejected).toEqual(["row_layout", "title_unrecognised", "link_not_official"]);
  });

  it("refuses a page whose layout changed instead of reporting an empty list", () => {
    expect(() => parseList("<html>maintenance</html>", "rhp")).toThrow(ListLayoutChanged);
    expect(() => parseList(listPage([]), "rhp")).toThrow(ListLayoutChanged);
  });

  it("splits titles however the separator was typed", () => {
    for (const t of ["Foo India Limited_Addendum to the DRHP", "Foo India Limited- Addendum to DRHP", "Foo India Limited – Addendum DRHP"]) {
      const s = splitTitle(t)!;
      expect(s.company).toBe("Foo India Limited");
      expect(classify(s.what, "draft")).toBe("drhp_addendum");
    }
    expect(splitTitle("Bar Ltd. - Prospectus")).toEqual({ company: "Bar Ltd.", what: "Prospectus" });
  });

  it("classifies by what was filed", () => {
    expect(classify("UDRHP - 1", "draft")).toBe("udrhp");
    expect(classify("Corrigendum to RHP", "rhp")).toBe("rhp_addendum");
    expect(classify("Prospectus", "rhp")).toBe("prospectus");
    expect(classify("Draft Abridged Prospectus", "draft")).toBe("draft_abridged_prospectus");
    expect(classify("Letter", "draft")).toBe("other");
  });
});

describe("nameKey", () => {
  it("reconciles spellings of one issuer and keeps different issuers apart", () => {
    expect(new Set(["FOO & BAR (INDIA) LTD.", "Foo and Bar India Limited", "Foo & Bar (India) Limited"].map(nameKey)).size).toBe(1);
    expect(nameKey("Foo India Limited")).not.toBe(nameKey("Foo Limited"));
  });
});

describe("fetchList", () => {
  const signal = new AbortController().signal;
  const run = (responses: Array<Response | Error>) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const waits: number[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const r = responses[calls.length - 1]!;
      if (r instanceof Error) throw r;
      return r;
    }) as unknown as typeof fetch;
    return { calls, waits, result: fetchList("rhp", { signal, fetchImpl, sleep: async (ms) => void waits.push(ms) }) };
  };

  it("identifies itself honestly and requests only the public list page", async () => {
    const r = run([new Response("page")]);
    expect(await r.result).toBe("page");
    expect(r.calls[0]!.url).toBe(listUrl("rhp"));
    expect(r.calls[0]!.init.method ?? "GET").toBe("GET");
    expect((r.calls[0]!.init.headers as Record<string, string>)["user-agent"]).toBe("ipo-research-bot/0.1");
  });

  it("retries outages twice with growing pauses, then gives up", async () => {
    const ok = run([new Error("reset"), new Response("x", { status: 502 }), new Response("page")]);
    expect(await ok.result).toBe("page");
    expect(ok.waits).toEqual([5_000, 10_000]);
    const bad = run([new Error("a"), new Error("b"), new Error("c")]);
    await expect(bad.result).rejects.toBeInstanceOf(SourceUnavailable);
    expect(bad.calls).toHaveLength(3);
  });

  it("never repeats a refused request", async () => {
    for (const res of [new Response("", { status: 403 }), new Response("", { status: 429 }), new Response("", { status: 530 }), new Response("Unauthorized Request Blocked")]) {
      const r = run([res]);
      await expect(r.result).rejects.toBeInstanceOf(AccessRefused);
      expect(r.calls).toHaveLength(1);
    }
  });
});
