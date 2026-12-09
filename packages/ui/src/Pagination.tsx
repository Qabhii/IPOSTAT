export interface PaginationProps {
  page: number;
  totalPages: number;
  buildHref: (page: number) => string;
}

export function Pagination({ page, totalPages, buildHref }: PaginationProps) {
  const hasPrevious = page > 1;
  const hasNext = page < totalPages;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-4 text-sm">
      {hasPrevious ? (
        <a
          href={buildHref(page - 1)}
          className="inline-flex min-h-10 items-center rounded-md border border-ink-300 bg-white px-4 font-medium text-ink-900 hover:bg-paper-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          Previous
        </a>
      ) : (
        <span aria-disabled="true" className="inline-flex min-h-10 items-center rounded-md border border-paper-300 px-4 text-ink-600">
          Previous
        </span>
      )}

      <span aria-current="page" className="text-ink-600">
        Page {page} of {totalPages}
      </span>

      {hasNext ? (
        <a
          href={buildHref(page + 1)}
          className="inline-flex min-h-10 items-center rounded-md border border-ink-300 bg-white px-4 font-medium text-ink-900 hover:bg-paper-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          Next
        </a>
      ) : (
        <span aria-disabled="true" className="inline-flex min-h-10 items-center rounded-md border border-paper-300 px-4 text-ink-600">
          Next
        </span>
      )}
    </nav>
  );
}
