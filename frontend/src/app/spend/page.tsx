import { SpendBoard } from "@/components/SpendBoard";
import { HubSubNav } from "@/components/HubSubNav";
import { SYSTEM_SUB_NAV } from "@/lib/hub-nav";

export const metadata = { title: "Token Spend — MarketPulse" };

export default function SpendPage() {
  return (
    <div className="space-y-5">
      <HubSubNav items={SYSTEM_SUB_NAV} ariaLabel="System navigation" />
      <SpendBoard />
    </div>
  );
}
