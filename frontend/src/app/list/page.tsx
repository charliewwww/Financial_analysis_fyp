import { ListBoard } from "@/components/ListBoard";
import { HubSubNav } from "@/components/HubSubNav";
import { DESK_SUB_NAV } from "@/lib/hub-nav";

export const metadata = { title: "Watchlist — MarketPulse" };

export default function ListPage() {
  return (
    <div className="space-y-5">
      <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />
      <ListBoard />
    </div>
  );
}
