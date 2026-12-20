import { TickerBoard } from "@/components/TickerBoard";
import { HubSubNav } from "@/components/HubSubNav";
import { DESK_SUB_NAV } from "@/lib/hub-nav";

export const metadata = { title: "Decision Desk — MarketPulse" };

export default async function TickersPage({
  searchParams,
}: {
  searchParams: Promise<{
    ticker?: string | string[];
    compare?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const rawTicker = Array.isArray(params.ticker) ? params.ticker[0] : params.ticker;
  const rawCompare = Array.isArray(params.compare) ? params.compare[0] : params.compare;
  return (
    <div className="space-y-5">
      <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />
      <TickerBoard initialTicker={rawTicker} initialCompare={rawCompare} />
    </div>
  );
}
