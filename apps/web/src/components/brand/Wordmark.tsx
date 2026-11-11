/**
 * IPO STAT wordmark: an original three-bar glyph plus the name. The glyph is
 * decorative; the visible text carries the accessible name.
 */
export function Wordmark({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const text = tone === "dark" ? "text-paper-50" : "text-ink-950";
  return (
    <span className={`inline-flex items-center gap-2 ${text}`}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5 text-brand-400" fill="currentColor">
        <rect x="1" y="11" width="4" height="8" rx="1" />
        <rect x="8" y="6" width="4" height="13" rx="1" />
        <rect x="15" y="1" width="4" height="18" rx="1" />
      </svg>
      <span className="text-lg font-bold tracking-tight">IPO STAT</span>
    </span>
  );
}
