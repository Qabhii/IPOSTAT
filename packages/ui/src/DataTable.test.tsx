import { render, screen } from "@testing-library/react";
import { axe } from "jest-axe";
import { describe, expect, it } from "vitest";
import { DataTable } from "./DataTable";

interface Row {
  id: string;
  name: string;
}

const columns = [
  { key: "name", header: "Name", render: (row: Row) => row.name },
];

describe("DataTable", () => {
  it("renders a row per item", () => {
    render(
      <DataTable
        columns={columns}
        rows={[{ id: "1", name: "Alpha" }, { id: "2", name: "Beta" }]}
        rowKey={(row) => row.id}
        caption="Demo rows"
        emptyMessage="No rows"
      />,
    );
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
  });

  it("shows the empty message instead of an empty table when there are no rows", () => {
    render(
      <DataTable columns={columns} rows={[]} rowKey={(row) => row.id} caption="Demo rows" emptyMessage="No IPOs match these filters." />,
    );
    expect(screen.getByText("No IPOs match these filters.")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("makes the horizontally-scrolling wrapper keyboard-focusable and announced as a region (M2 additional correction 6)", () => {
    render(
      <DataTable
        columns={columns}
        rows={[{ id: "1", name: "Alpha" }]}
        rowKey={(row) => row.id}
        caption="Demo rows"
        emptyMessage="No rows"
      />,
    );
    const region = screen.getByRole("region", { name: "Demo rows" });
    expect(region).toHaveAttribute("tabIndex", "0");
  });

  it("has no detectable accessibility violations", async () => {
    const { container } = render(
      <DataTable
        columns={columns}
        rows={[{ id: "1", name: "Alpha" }]}
        rowKey={(row) => row.id}
        caption="Demo rows"
        emptyMessage="No rows"
      />,
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it("enforces a minimum table width by default but not in compact mode", () => {
    const props = {
      columns,
      rows: [{ id: "1", name: "Alpha" }],
      rowKey: (row: Row) => row.id,
      caption: "Demo rows",
      emptyMessage: "No rows",
    };
    const { rerender } = render(<DataTable {...props} />);
    expect(screen.getByRole("table").className).toContain("min-w-[32rem]");

    rerender(<DataTable {...props} compact />);
    expect(screen.getByRole("table").className).not.toContain("min-w-[32rem]");
    // Compact keeps the same keyboard-reachable scroll region.
    expect(screen.getByRole("region", { name: "Demo rows" })).toHaveAttribute("tabIndex", "0");
  });
});
