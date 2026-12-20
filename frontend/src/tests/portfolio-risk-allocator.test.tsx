/**
 * Unit & integration tests for Cycle 46 Track 46B:
 * PortfolioRiskAllocator Cross-Border HKD/USD FX Exposure Lens & Order Ticket Footnote
 *
 * Covers:
 * - US portfolio (`market="us"`) rendering `allocator-fx-equiv` with accurate
 *   `≈ HK$<deployed> deployed · HK$<risk> max risk (@ 7.78)`
 * - HKEX portfolio (`market="hk"`) rendering `allocator-fx-equiv` with accurate
 *   `≈ $<deployed> deployed · $<risk> max risk (@ 7.78)`
 * - Order Ticket (`buildPortfolioOrderTicketText` & Copy Order Ticket button)
 *   appending a concise FX Reference footnote when `fxRate` is provided while
 *   staying 100% backwards-compatible when omitted
 * - Graceful silent omit when `fetchMarketFx` rejects or when `totalDeployed === 0`,
 *   plus TTL cache behavior & reset via `clearPortfolioAllocatorCache()`
 */

import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PortfolioRiskAllocator,
  buildPortfolioOrderTicketText,
  clearPortfolioAllocatorCache,
  computePortfolioAllocation,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import * as api from "@/lib/api";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchSignalCard: vi.fn(),
}));

function makeCard(
  overrides: Partial<SignalCard> & { id: number; ticker: string },
): SignalCard {
  return {
    run_id: `run-${overrides.id}`,
    agent_id: 1,
    signal: "BULLISH",
    signal_type: "equity",
    confidence: 0.82,
    conviction: 4,
    conviction_stated: true,
    one_line: "Clean trend above support.",
    key_catalyst: "Earnings momentum remains solid.",
    key_risk: "Loss of support invalidates setup.",
    validation_score: "verified",
    supply_chain_impact: null,
    sources: null,
    numerical_claims: null,
    sector_context: null,
    created_at: "2026-12-20T08:00:00Z",
    status: "active",
    price_snapshot: [{ ticker: overrides.ticker, price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: overrides.ticker, support: 190, sma50: 185 }],
    ...overrides,
  };
}

function makeUsRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 501,
    ticker: "NVDA",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: "NVDA", support: 190, sma50: 188 }],
  });
  return {
    ticker: "NVDA",
    name: "NVIDIA",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 84,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeHkRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 601,
    ticker: "0700.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "0700.HK", price: 520, currency: "HKD" }],
    technical_snapshot: [{ ticker: "0700.HK", support: 495, sma50: 490 }],
  });
  return {
    ticker: "0700.HK",
    name: "Tencent 騰訊",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 82,
    leadCardId: card.id,
    cards: [card],
  };
}

const MOCK_FX_RESPONSE: api.MarketFxResponse = {
  pair: "USDHKD",
  rate: 7.78,
  inverse_rate: 0.1285,
  as_of: "2026-12-20T09:00:00Z",
  source: "yfinance",
  cached: false,
};

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioAllocatorCache();
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-20T09:00:00Z",
    items: [],
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioAllocatorCache();
  vi.clearAllMocks();
});

describe("PortfolioRiskAllocator FX Conversion Lens (Track 46B)", () => {
  it("renders HK$ cross-currency equivalent pill for US portfolios and appends FX reference to copied Order Ticket", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // Default US account = $25,000, risk = 1% ($250); NVDA spot $200, stop $190 -> 25 sh
    // Deployed = $5,000 -> * 7.78 = HK$38,900; Max Risk = $250 -> * 7.78 = HK$1,945
    render(<PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />);

    const fxPill = await screen.findByTestId("allocator-fx-equiv");
    expect(fxPill).toHaveTextContent(
      "HKD Equiv ≈ HK$38,900 deployed · HK$1,945 max risk (@ 7.78)",
    );

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain(
      "FX Reference (HKD Equiv): ≈ HK$38,900 deployed · HK$1,945 max risk (@ 7.78)",
    );
  });

  it("renders US$ cross-currency equivalent pill for HKEX portfolios and appends FX reference to copied Order Ticket", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // Default HK account = HK$250,000, risk = 1% (HK$2,500); 0700.HK spot HK$520, stop HK$495 -> 1 lot (100 sh)
    // Deployed = HK$52,000 -> / 7.78 = $6,684; Max Risk = HK$2,500 -> / 7.78 = $321
    render(<PortfolioRiskAllocator rows={[makeHkRow()]} market="hk" />);

    const fxPill = await screen.findByTestId("allocator-fx-equiv");
    expect(fxPill).toHaveTextContent(
      "USD Equiv ≈ $6,684 deployed · $321 max risk (@ 7.78)",
    );

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain(
      "FX Reference (USD Equiv): ≈ $6,684 deployed · $321 max risk (@ 7.78)",
    );
  });

  it("keeps buildPortfolioOrderTicketText backwards-compatible without fxRate and appends FX footnote when fxRate is provided", () => {
    const usAllocation = computePortfolioAllocation({
      market: "us",
      accountSize: 50_000,
      riskPerTradePct: 1,
      candidates: [
        {
          ticker: "NVDA",
          name: "NVIDIA",
          signal: "BULLISH",
          spot: 200,
          stop: 190,
          stopBasis: "Support",
        },
      ],
    });
    const stamp = new Date("2026-12-20T00:00:00Z");

    const withoutFx = buildPortfolioOrderTicketText(usAllocation, stamp);
    expect(withoutFx).not.toContain("FX Reference");

    const withFx = buildPortfolioOrderTicketText(usAllocation, stamp, 0, 7.78);
    // 50 sh * $200 = $10,000 -> HK$77,800; 50 sh * $10 = $500 -> HK$3,890
    expect(withFx).toContain(
      "FX Reference (HKD Equiv): ≈ HK$77,800 deployed · HK$3,890 max risk (@ 7.78)",
    );

    const invalidFx = buildPortfolioOrderTicketText(usAllocation, stamp, 0, 0);
    expect(invalidFx).not.toContain("FX Reference");
  });

  it("omits allocator-fx-equiv cleanly when fetchMarketFx rejects or when totalDeployed is 0, and resets FX cache via clearPortfolioAllocatorCache", async () => {
    // 1. Missing levels -> totalDeployed === 0 -> does not call fetchMarketFx and omits pill
    const unsizedRow: AllocatorWatchlistRow = {
      ticker: "MSFT",
      name: "Microsoft",
      signal: "BULLISH",
      conviction: 3,
      confidencePct: 70,
      leadCardId: null,
      cards: [],
    };
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const { unmount } = render(
      <PortfolioRiskAllocator rows={[unsizedRow]} market="us" />,
    );
    expect(api.fetchMarketFx).not.toHaveBeenCalled();
    expect(screen.queryByTestId("allocator-fx-equiv")).not.toBeInTheDocument();
    unmount();

    // 2. When fetchMarketFx rejects -> silent omit, zero error banner, copied ticket omits FX Reference
    vi.mocked(api.fetchMarketFx).mockRejectedValueOnce(new Error("FX offline"));
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const view2 = render(
      <PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />,
    );
    await waitFor(() => {
      expect(api.fetchMarketFx).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId("allocator-fx-equiv")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0] as string).not.toContain("FX Reference");
    view2.unmount();

    // 3. Successful fetch caches rate across mounts until clearPortfolioAllocatorCache() is called
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const view3 = render(
      <PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />,
    );
    await screen.findByTestId("allocator-fx-equiv");
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(2);
    view3.unmount();

    const view4 = render(
      <PortfolioRiskAllocator rows={[makeHkRow()]} market="hk" />,
    );
    expect(screen.getByTestId("allocator-fx-equiv")).toHaveTextContent(
      "USD Equiv ≈ $6,684 deployed · $321 max risk (@ 7.78)",
    );
    // Reused cached rate without another network call
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(2);
    view4.unmount();

    // Clearing cache forces a fresh fetch on next mount
    clearPortfolioAllocatorCache();
    render(<PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />);
    await screen.findByTestId("allocator-fx-equiv");
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(3);
  });
});
