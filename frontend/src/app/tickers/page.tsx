import { TickerBoard } from "@/components/TickerBoard";
import { HubSubNav } from "@/components/HubSubNav";
import { DESK_SUB_NAV } from "@/lib/hub-nav";

export const metadata = { title: "Decision Desk — MarketPulse" };

export default async function TickersPage({
  searchParams,
}: {
  searchParams: Promise<{ ticker?: string | string[] }>;
}) {
  const params = await searchParams;
  const raw = Array.isArray(params.ticker) ? params.ticker[0] : params.ticker;
  return (
    <div className="space-y-5">
      <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />
      <TickerBoard initialTicker={raw} />
    </div>
  );
}
