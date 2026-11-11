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
          className="rounded-md border border-slate-300 px-3 py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          Previous
        </a>
      ) : (
        <span aria-disabled="true" className="rounded-md border border-slate-200 px-3 py-1.5 text-slate-600">
          Previous
        </span>
      )}

      <span aria-current="page" className="text-slate-600">
        Page {page} of {totalPages}
      </span>

      {hasNext ? (
        <a
          href={buildHref(page + 1)}
          className="rounded-md border border-slate-300 px-3 py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          Next
        </a>
      ) : (
        <span aria-disabled="true" className="rounded-md border border-slate-200 px-3 py-1.5 text-slate-600">
          Next
        </span>
      )}
    </nav>
  );
}
