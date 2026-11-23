import { FeatureGrid } from "@/components/home/FeatureGrid";
import { Hero } from "@/components/home/Hero";
import { MarketSnapshot } from "@/components/home/MarketSnapshot";
import { ValueStrip } from "@/components/home/ValueStrip";

// The market snapshot reads live research data per request; never prerender
// it at build time (that would bake in whatever state the build machine saw).
export const dynamic = "force-dynamic";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <ValueStrip />
      <FeatureGrid />
      <MarketSnapshot />
    </>
  );
}
