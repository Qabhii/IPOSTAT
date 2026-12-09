import { parseExplorerQuery } from "@ipo-stat/contracts";
import { describe, expect, it } from "vitest";
import { buildExplorerHref, buildSortHref, sortIndicator } from "./explorerLinks";

describe("buildExplorerHref", () => {
  it("merges overrides onto the current query and serializes only non-defaults", () => {
    const current = parseExplorerQuery({ offeringType: "sme" });
    expect(buildExplorerHref(current, { page: 3 })).toBe("/ipos?offeringType=sme&page=3");
  });

  it("returns the bare route when the merged query is entirely default", () => {
    const current = parseExplorerQuery({});
    expect(buildExplorerHref(current, {})).toBe("/ipos");
  });
});

describe("buildSortHref", () => {
  it("starts a new sort ascending when a different field is clicked", () => {
    const current = parseExplorerQuery({ sortBy: "openDate", sortDirection: "desc" });
    expect(buildSortHref(current, "name")).toBe("/ipos?sortBy=name&sortDirection=asc");
  });

  it("toggles direction when the same field is clicked again", () => {
    const current = parseExplorerQuery({ sortBy: "name", sortDirection: "asc" });
    expect(buildSortHref(current, "name")).toBe("/ipos?sortBy=name");
  });

  it("always resets to page 1, since sorting changes which items are on the current page", () => {
    const current = parseExplorerQuery({ page: "4" });
    expect(buildSortHref(current, "name")).not.toContain("page=4");
  });
});

describe("sortIndicator", () => {
  it("shows an indicator only for the active sort field", () => {
    const current = parseExplorerQuery({ sortBy: "name", sortDirection: "asc" });
    expect(sortIndicator(current, "name")).not.toBe("");
    expect(sortIndicator(current, "openDate")).toBe("");
  });
});
