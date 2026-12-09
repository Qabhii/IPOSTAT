export interface FilterOption {
  label: string;
  href: string;
  active: boolean;
}

export interface FilterGroup {
  legend: string;
  options: FilterOption[];
}

export interface FilterBarProps {
  groups: FilterGroup[];
}

/**
 * Renders as plain `<a>` navigation (GET requests), not buttons with
 * client-side state — filters are expressed entirely as URL query values
 * so results are linkable, shareable, and work without client JS.
 */
export function FilterBar({ groups }: FilterBarProps) {
  return (
    <div className="flex flex-wrap gap-6">
      {groups.map((group) => (
        <fieldset key={group.legend} className="flex flex-col gap-1">
          <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-ink-600">
            {group.legend}
          </legend>
          <div className="flex flex-wrap gap-2">
            {group.options.map((option) => (
              <a
                key={option.href}
                href={option.href}
                aria-current={option.active ? "true" : undefined}
                className={`inline-flex min-h-10 items-center rounded-full border px-4 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 ${
                  option.active
                    ? "border-ink-900 bg-ink-900 font-medium text-paper-50"
                    : "border-paper-300 bg-white text-ink-700 hover:border-ink-300 hover:bg-paper-100"
                }`}
              >
                {option.label}
              </a>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
