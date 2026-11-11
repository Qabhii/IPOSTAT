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
      <label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-slate-600">
        {label}
      </label>
      <input
        id={id}
        type="search"
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        className="rounded-md border border-slate-300 px-3 py-1.5 text-sm placeholder:text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
      />
    </div>
  );
}
