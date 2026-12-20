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
  within,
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
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  TRADE_JOURNAL_STORAGE_KEY,
  clearTradeJournal,
  type TradeJournalEntry,
} from "@/lib/trade-journal-store";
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

function makeMsftRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 502,
    ticker: "MSFT",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "MSFT", price: 450, currency: "USD" }],
    technical_snapshot: [{ ticker: "MSFT", support: 425, sma50: 420 }],
  });
  return {
    ticker: "MSFT",
    name: "Microsoft",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 80,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeLlyShortRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 503,
    ticker: "LLY",
    signal: "BEARISH",
    price_snapshot: [{ ticker: "LLY", price: 780, currency: "USD" }],
    technical_snapshot: [{ ticker: "LLY", resistance: 830, sma50: 840 }],
  });
  return {
    ticker: "LLY",
    name: "Eli Lilly",
    signal: "BEARISH",
    conviction: 4,
    confidencePct: 79,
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

describe("PortfolioRiskAllocator Per-Stock Include / Exclude Checkboxes (Track 57A)", () => {
  it("excludes MSFT from deployed notional, heat, gap stress, Order Ticket, Arm Sized Stops, and Log Sized Plans, and restores full basket via Select all", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // Default US account = $25,000, risk = 1% ($250/trade):
    // NVDA ($200/$190, rps $10) -> 25 sh, $5,000 notional, $250 risk (1.00%)
    // MSFT ($450/$425, rps $25) -> 10 sh, $4,500 notional, $250 risk (1.00%)
    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );

    const nvdaToggle = screen.getByTestId("allocator-toggle-NVDA");
    const msftToggle = screen.getByTestId("allocator-toggle-MSFT");
    const msftMobileToggle = screen.getByTestId("allocator-mobile-toggle-MSFT");

    expect(nvdaToggle).toBeChecked();
    expect(nvdaToggle).toHaveAttribute(
      "aria-label",
      "Include NVDA in basket sizing",
    );
    expect(msftToggle).toBeChecked();
    expect(msftToggle).toHaveAttribute(
      "aria-label",
      "Include MSFT in basket sizing",
    );
    expect(msftMobileToggle).toBeChecked();
    expect(msftMobileToggle).toHaveAttribute(
      "aria-label",
      "Include MSFT in basket sizing",
    );
    expect(
      screen.queryByTestId("allocator-select-all-btn"),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$9,500",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "2.00% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "2 / 2 listed",
    );
    expect(screen.getByTestId("allocator-arm-stops-btn")).toHaveTextContent(
      "Arm Sized Stops (2)",
    );
    expect(screen.getByTestId("allocator-log-journal-btn")).toHaveTextContent(
      "Log Sized Plans (2)",
    );
    expect(await screen.findByTestId("allocator-fx-equiv")).toHaveTextContent(
      "HKD Equiv ≈ HK$73,910 deployed · HK$3,890 max risk (@ 7.78)",
    );

    // Uncheck MSFT -> live basket recalculates immediately for NVDA only
    fireEvent.click(msftToggle);

    expect(msftToggle).not.toBeChecked();
    expect(msftMobileToggle).not.toBeChecked();

    const selectAllBtn = screen.getByTestId("allocator-select-all-btn");
    expect(selectAllBtn).toHaveTextContent("Select all (1 skipped)");
    expect(selectAllBtn.className).toContain("al-chip-btn");

    // MSFT stays visible in desktop & mobile views with calm opacity-60 + Excluded badge
    const msftDesktopRow = screen.getByTestId("allocator-row-MSFT");
    expect(msftDesktopRow).toHaveAttribute("data-excluded", "true");
    expect(msftDesktopRow).toHaveAttribute("data-row-status", "excluded");
    expect(msftDesktopRow.className).toContain("opacity-60");
    expect(
      within(msftDesktopRow).getByTestId("allocator-excluded-badge-MSFT"),
    ).toHaveTextContent("Excluded");

    const msftMobileRow = screen.getByTestId("allocator-mobile-row-MSFT");
    expect(msftMobileRow).toHaveAttribute("data-excluded", "true");
    expect(msftMobileRow.className).toContain("opacity-60");
    expect(msftMobileRow.querySelectorAll(".truncate")).toHaveLength(0);
    expect(
      within(msftMobileRow).getByTestId("allocator-mobile-excluded-badge-MSFT"),
    ).toHaveTextContent("Excluded");

    // KPIs recalculate cleanly without MSFT
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$5,000",
    );
    expect(
      screen.getByTestId("allocator-kpi-deployed-subtext"),
    ).toHaveTextContent("20.0% cash · $20,000 free");
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "1.00% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent("-$250");
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "1 / 2 listed",
    );
    expect(screen.getByTestId("allocator-kpi-sized-subtext")).toHaveTextContent(
      "1 excluded · 1.00%/trade",
    );
    expect(screen.getByTestId("allocator-fx-equiv")).toHaveTextContent(
      "HKD Equiv ≈ HK$38,900 deployed · HK$1,945 max risk (@ 7.78)",
    );

    // Arm Sized Stops (1) arms ONLY NVDA (never MSFT)
    const armBtn = screen.getByTestId("allocator-arm-stops-btn");
    expect(armBtn).toHaveTextContent("Arm Sized Stops (1)");
    fireEvent.click(armBtn);
    const armedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(armedAlerts.map((rule) => rule.ticker)).toEqual(["NVDA"]);

    // Log Sized Plans (1) logs ONLY NVDA (never MSFT)
    const logBtn = screen.getByTestId("allocator-log-journal-btn");
    expect(logBtn).toHaveTextContent("Log Sized Plans (1)");
    fireEvent.click(logBtn);
    const journalEntries = JSON.parse(
      window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY) ?? "[]",
    ) as TradeJournalEntry[];
    expect(journalEntries.map((entry) => entry.ticker)).toEqual(["NVDA"]);

    // Copy Order Ticket excludes MSFT completely
    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const excludedTicket = writeText.mock.calls[0][0] as string;
    expect(excludedTicket).toContain("| NVDA |");
    expect(excludedTicket).toContain("Deployed: $5,000");
    expect(excludedTicket).toContain("Combined Heat: 1.00%");
    expect(excludedTicket).not.toContain("MSFT");

    // Overnight Gap Stress (-3%) excludes MSFT ($250 planned + $150 gap = $400 -> 1.60%)
    fireEvent.click(screen.getByTestId("allocator-stress-3"));
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "1.60% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent("-$400");

    // Clicking Select all (1 skipped) restores MSFT and full basket sizing cleanly
    fireEvent.click(selectAllBtn);

    expect(
      screen.queryByTestId("allocator-select-all-btn"),
    ).not.toBeInTheDocument();
    expect(msftToggle).toBeChecked();
    expect(msftMobileToggle).toBeChecked();
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveAttribute(
      "data-excluded",
      "false",
    );
    expect(screen.getByTestId("allocator-row-MSFT").className).not.toContain(
      "opacity-60",
    );
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("10 sh");
    expect(
      screen.queryByTestId("allocator-excluded-badge-MSFT"),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$9,500",
    );
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "2 / 2 listed",
    );
    // Under active -3% gap shock, restored basket includes MSFT ($500 + $150 + $135 = $785 -> 3.14%)
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "3.14% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent("-$785");
    expect(screen.getByTestId("allocator-arm-stops-btn")).toHaveTextContent(
      "Arm Sized Stops (2)",
    );
    expect(screen.getByTestId("allocator-log-journal-btn")).toHaveTextContent(
      "Log Sized Plans (2)",
    );
  });

  it("lifts the 5.0% heat cap when excluding a stock frees risk budget, and handles excluding every stock without hiding rows", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 250_000, riskPct: 2 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");

    // 3 setups × 2% = 6.0% > 5.0% cap -> auto-scaled to 1.67% ($833.33/trade):
    // NVDA = 83 sh, MSFT = 33 sh, LLY = 16 sh
    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow(), makeLlyShortRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    expect(
      screen.getByTestId("allocator-heat-scaled-badge"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("83 sh");
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("33 sh");
    expect(screen.getByTestId("allocator-row-LLY")).toHaveTextContent("16 sh");

    // Exclude LLY -> 2 × 2% = 4.0% <= 5.0% cap -> heat scaling lifts and NVDA/MSFT size up!
    fireEvent.click(screen.getByTestId("allocator-toggle-LLY"));

    expect(
      screen.queryByTestId("allocator-heat-scaled-badge"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent(
      "100 sh",
    );
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("40 sh");
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "4.00% / 5.0% cap",
    );

    // Exclude remaining two -> rows stay rendered & re-checkable, actions disable/hide cleanly
    fireEvent.click(screen.getByTestId("allocator-toggle-NVDA"));
    fireEvent.click(screen.getByTestId("allocator-toggle-MSFT"));

    expect(
      screen.queryByTestId("allocator-empty-state"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-select-all-btn")).toHaveTextContent(
      "Select all (3 skipped)",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent("$0");
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "0.00% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-copy-ticket-btn")).toBeDisabled();
    expect(
      screen.queryByTestId("allocator-arm-stops-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-log-journal-btn"),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("allocator-fx-equiv")).not.toBeInTheDocument();

    // Re-checking via mobile checkbox restores NVDA immediately
    fireEvent.click(screen.getByTestId("allocator-mobile-toggle-NVDA"));
    expect(screen.getByTestId("allocator-toggle-NVDA")).toBeChecked();
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent(
      "100 sh",
    );
    expect(screen.getByTestId("allocator-select-all-btn")).toHaveTextContent(
      "Select all (2 skipped)",
    );
  });

  it("resets excluded tickers cleanly when switching markets (US <-> HK)", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const usRows = [makeUsRow(), makeMsftRow()];
    const hkRows = [makeHkRow()];

    const { rerender } = render(
      <PortfolioRiskAllocator rows={usRows} market="us" />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    fireEvent.click(screen.getByTestId("allocator-toggle-MSFT"));
    expect(screen.getByTestId("allocator-select-all-btn")).toHaveTextContent(
      "Select all (1 skipped)",
    );

    // Switch to HK market -> starts fresh cleanly
    rerender(<PortfolioRiskAllocator rows={hkRows} market="hk" />);
    expect(
      screen.queryByTestId("allocator-select-all-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-toggle-0700.HK")).toBeChecked();

    // Switch back to US market -> MSFT is included again (fresh state)
    rerender(<PortfolioRiskAllocator rows={usRows} market="us" />);
    expect(
      screen.queryByTestId("allocator-select-all-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-toggle-NVDA")).toBeChecked();
    expect(screen.getByTestId("allocator-toggle-MSFT")).toBeChecked();
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$9,500",
    );
  });
});
