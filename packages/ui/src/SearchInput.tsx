export interface SearchInputProps {
  name: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
}

/** A labeled search field, meant to live inside a caller-provided `<form method="get">`. */
export function SearchInput({ name, label, defaultValue, placeholder }: SearchInputProps) {
  const id = `search-${name}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-ink-600">
        {label}
      </label>
      <input
        id={id}
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="min-h-10 rounded-md border border-ink-400 bg-white px-3 text-sm text-ink-900 placeholder:text-ink-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
      />
    </div>
  );
}
