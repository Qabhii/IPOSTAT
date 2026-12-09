import { parseExplorerQuery } from "@ipo-stat/contracts";
import { render } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { IpoSearchForm } from "./IpoSearchForm";

describe("IpoSearchForm", () => {
  it("submits as a GET request to /ipos", () => {
    const query = parseExplorerQuery({});
    const { container } = render(<IpoSearchForm query={query} />);
    const form = container.querySelector("form");
    expect(form).toHaveAttribute("method", "get");
    expect(form).toHaveAttribute("action", "/ipos");
  });

  it("preserves active non-default filters as hidden fields so a new search doesn't reset them", () => {
    const query = parseExplorerQuery({ offeringType: "sme", status: "open", sortBy: "name", sortDirection: "asc" });
    const { container } = render(<IpoSearchForm query={query} />);
    const hidden = (name: string) => container.querySelector(`input[type="hidden"][name="${name}"]`);
    expect(hidden("offeringType")).toHaveValue("sme");
    expect(hidden("status")).toHaveValue("open");
    expect(hidden("sortBy")).toHaveValue("name");
    expect(hidden("sortDirection")).toHaveValue("asc");
  });

  it("preserves a non-default pageSize as a hidden field (M2-01 regression)", () => {
    const query = parseExplorerQuery({ pageSize: "50" });
    const { container } = render(<IpoSearchForm query={query} />);
    expect(container.querySelector('input[type="hidden"][name="pageSize"]')).toHaveValue("50");
  });

  it("omits the pageSize hidden field when it's already the default", () => {
    const query = parseExplorerQuery({});
    const { container } = render(<IpoSearchForm query={query} />);
    expect(container.querySelector('input[name="pageSize"]')).toBeNull();
  });

  it("omits hidden fields for default values, keeping the submitted URL clean", () => {
    const query = parseExplorerQuery({});
    const { container } = render(<IpoSearchForm query={query} />);
    expect(container.querySelectorAll('input[type="hidden"]')).toHaveLength(0);
  });

  it("does not include a hidden page field, so a new search starts at page 1", () => {
    const query = parseExplorerQuery({ page: "5" });
    const { container } = render(<IpoSearchForm query={query} />);
    expect(container.querySelector('input[name="page"]')).toBeNull();
  });

  it("has no detectable accessibility violations", async () => {
    const query = parseExplorerQuery({ search: "demo" });
    const { container } = render(<IpoSearchForm query={query} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
