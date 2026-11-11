import Link from "next/link";
import { ErrorState } from "@ipo-stat/ui";
import { PageContainer } from "@/components/PageContainer";

export default function IpoNotFound() {
  return (
    <PageContainer>
    <div className="space-y-4">
      <ErrorState message="We couldn't find a synthetic IPO with that identifier." />
      <Link href="/ipos" className="text-sm font-medium text-brand-800 underline">
        Back to IPO Explorer
      </Link>
    </div>
    </PageContainer>
  );
}
