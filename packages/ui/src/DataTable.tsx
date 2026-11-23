import type { ReactNode } from "react";
import { EmptyState } from "./DataStates";

export interface DataTableColumn<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  align?: "left" | "right";
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string;
  caption: string;
  emptyMessage: string;
  /**
   * Tighter padding and no enforced minimum width, for small summary tables
   * inside cards. The default keeps a 32rem minimum so wide research tables
   * scroll horizontally on narrow screens instead of crushing their columns.
   */
  compact?: boolean;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  caption,
  emptyMessage,
  compact = false,
}: DataTableProps<T>) {
  if (rows.length === 0) {
    return <EmptyState message={emptyMessage} />;
  }

  const cellPadding = compact ? "py-2 pr-3" : "py-3 pr-4";

  return (
    // tabIndex + role="region" + aria-label make the horizontally-scrolling
    // wrapper itself keyboard-focusable and announced as a scrollable
    // region on narrow (mobile) viewports, per WCAG 2.1.1 — otherwise a
    // keyboard-only user has no way to reach content that overflows past
    // the visible edge once the table is wider than its container.
    <div
      // `relative` makes this the containing block for visually hidden
      // (absolutely positioned sr-only) text in cells; without it that text
      // escapes the scroll container and widens the whole page on phones.
      className="relative overflow-x-auto rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className={`tabular w-full border-collapse text-sm ${compact ? "" : "min-w-[32rem]"}`}>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-paper-300 text-left text-xs uppercase tracking-wider text-ink-600">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`${cellPadding} font-semibold ${column.align === "right" ? "text-right" : "text-left"}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey(row, index)} className="border-b border-paper-200 text-ink-900 last:border-0">
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`${cellPadding} ${column.align === "right" ? "text-right" : "text-left"}`}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
