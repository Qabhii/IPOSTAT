import { BarsIcon, DatabaseIcon, FilterIcon, LayersIcon } from "./icons";

/** Four plain statements about how IPO STAT handles data. No figures. */
export function ValueStrip() {
  const items = [
    {
      Icon: DatabaseIcon,
      title: "Source-attributed data",
      body: "Every figure names its provider and when it was last updated. No demo data.",
    },
    {
      Icon: LayersIcon,
      title: "Mainboard & SME coverage",
      body: "Both boards, filtered and searchable in one list.",
    },
    {
      Icon: BarsIcon,
      title: "IPO analytics",
      body: "Price bands, category-wise subscription and GMP history.",
    },
    {
      Icon: FilterIcon,
      title: "Honest gaps",
      body: "Missing figures stay visibly missing; they are never shown as zero.",
    },
  ];

  return (
    <section aria-label="About IPO STAT" className="border-b border-paper-200 bg-paper-100">
      <ul className="mx-auto grid max-w-page gap-x-8 gap-y-6 px-4 py-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:divide-x lg:divide-paper-300 lg:px-8">
        {items.map(({ Icon, title, body }) => (
          <li key={title} className="flex gap-4 lg:pl-8 lg:first:pl-0">
            <Icon className="mt-0.5 h-6 w-6 shrink-0 text-brand-700" />
            <div>
              <p className="font-semibold text-ink-900">{title}</p>
              <p className="mt-1 text-sm text-ink-600">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
