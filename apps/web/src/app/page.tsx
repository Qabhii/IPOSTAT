import { FeatureGrid } from "@/components/home/FeatureGrid";
import { Hero } from "@/components/home/Hero";
import { MarketSnapshot } from "@/components/home/MarketSnapshot";
import { ValueStrip } from "@/components/home/ValueStrip";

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
