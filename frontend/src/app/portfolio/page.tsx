import { HubSubNav } from "@/components/HubSubNav";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import { DESK_SUB_NAV } from "@/lib/hub-nav";

export default function PortfolioPage() {
  return (
    <div className="space-y-5">
      <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />
      <PortfolioCopilotPanel />
    </div>
  );
}
