import { SYNTHETIC_IPOS } from "@ipo-stat/contracts";
import { BarsIcon, DatabaseIcon, FilterIcon, LayersIcon } from "./icons";

/**
 * Four plain statements about what this prototype actually is. The IPO and
 * segment counts are computed from the fixtures, not written in by hand.
 */
export function ValueStrip() {
  const mainboard = SYNTHETIC_IPOS.filter((ipo) => ipo.offeringType === "mainboard").length;
  const sme = SYNTHETIC_IPOS.filter((ipo) => ipo.offeringType === "sme").length;

  const items = [
    {
      Icon: DatabaseIcon,
      title: "Synthetic demo data",
      body: "Every IPO STAT company and figure is invented for product evaluation.",
    },
    {
      Icon: LayersIcon,
      title: "Mainboard & SME coverage",
      body: `${SYNTHETIC_IPOS.length} synthetic IPOs: ${mainboard} Mainboard, ${sme} SME.`,
    },
    {
      Icon: BarsIcon,
      title: "IPO analytics",
      body: "Price bands, category-wise subscription and GMP history.",
    },
    {
      Icon: FilterIcon,
      title: "Efficient research",
      body: "Filter, search, sort and page through IPOs in one place.",
    },
  ];

  return (
    <section aria-label="About this prototype" className="border-b border-paper-200 bg-paper-100">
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
