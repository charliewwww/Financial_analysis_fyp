import { TickerBoard } from "@/components/TickerBoard";
import { HubSubNav } from "@/components/HubSubNav";
import { DESK_SUB_NAV } from "@/lib/hub-nav";

export const metadata = { title: "Decision Desk — MarketPulse" };

function canonicalizeUrlTicker(
  raw: string | string[] | undefined,
): string | undefined {
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (typeof first !== "string") return undefined;
  const cleaned = first.trim().replace(/\s+/g, "").toUpperCase();
  if (!cleaned) return undefined;
  const hkMatch = /^(\d{1,4})\.HK$/.exec(cleaned);
  if (hkMatch) {
    return `${hkMatch[1].padStart(4, "0")}.HK`;
  }
  return cleaned;
}

export default async function TickersPage({
  searchParams,
}: {
  searchParams: Promise<{
    ticker?: string | string[];
    compare?: string | string[];
  }>;
}) {
  const params = await searchParams;
  return (
    <div className="min-w-0 max-w-full space-y-5">
      <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />
      <TickerBoard
        initialTicker={canonicalizeUrlTicker(params.ticker)}
        initialCompare={canonicalizeUrlTicker(params.compare)}
      />
    </div>
  );
}
