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

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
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
  allocatorBasketCsvFilename,
  buildAllocatorBasketCsv,
  buildPortfolioOrderTicketText,
  clearPortfolioAllocatorCache,
  computeBasketFeeSummary,
  computePortfolioAllocation,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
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

function makeCatalystItem(
  overrides: Partial<api.MarketCatalystItem> & { ticker: string },
): api.MarketCatalystItem {
  return {
    earnings_date: null,
    days_to_earnings: null,
    is_earnings_estimate: false,
    eps_estimate_avg: null,
    eps_estimate_low: null,
    eps_estimate_high: null,
    revenue_estimate_avg: null,
    ex_dividend_date: null,
    dividend_date: null,
    days_to_dividend: null,
    event_risk_level: "clear",
    ...overrides,
  };
}

describe("PortfolioRiskAllocator 1-Click Skip Earnings ≤14d Toggle (Track 63A)", () => {
  it("hides allocator-skip-earnings-btn cleanly when zero stocks have imminent earnings (<= 14d)", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        makeCatalystItem({
          ticker: "NVDA",
          earnings_date: "2027-01-04",
          days_to_earnings: 15,
          event_risk_level: "approaching",
        }),
        makeCatalystItem({
          ticker: "MSFT",
          earnings_date: null,
          days_to_earnings: null,
          dividend_date: "2026-12-23",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    const view = render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );

    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByTestId("allocator-dividend-badge-MSFT"),
    ).toHaveTextContent("Div in 3d");
    expect(
      screen.queryByTestId("allocator-skip-earnings-btn"),
    ).not.toBeInTheDocument();

    // Empty catalyst items also hide the button with zero clutter
    view.unmount();
    clearPortfolioAllocatorCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T09:00:00Z",
      items: [],
    });

    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);
    });
    expect(
      screen.queryByTestId("allocator-skip-earnings-btn"),
    ).not.toBeInTheDocument();
  });

  it("excludes imminent-earnings NVDA in 1 click across KPIs, gap stress, stops, journal & Order Ticket, then re-includes NVDA cleanly on second click", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        makeCatalystItem({
          ticker: "NVDA",
          earnings_date: "2026-12-25",
          days_to_earnings: 5,
          event_risk_level: "imminent",
        }),
        makeCatalystItem({
          ticker: "MSFT",
          earnings_date: "2027-01-29",
          days_to_earnings: 40,
          event_risk_level: "clear",
        }),
      ],
    });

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

    const skipBtn = await screen.findByTestId("allocator-skip-earnings-btn");
    expect(skipBtn).toHaveTextContent("Skip Earnings ≤14d (1)");
    expect(skipBtn).toHaveAttribute("aria-pressed", "false");
    expect(skipBtn).toHaveAttribute("data-skipped", "false");
    expect(skipBtn.className).toContain("print:hidden");
    expect(skipBtn.className).toContain("min-w-0");
    expect(skipBtn.className).toContain("max-w-full");
    expect(skipBtn.className).toContain("shrink-0");
    expect(skipBtn.className).toContain("whitespace-nowrap");
    expect(skipBtn.className).toContain("border-amber-500/35");
    expect(skipBtn.className).toContain("bg-amber-500/10");
    expect(skipBtn.querySelector("svg")).not.toBeNull();

    const nvdaToggle = screen.getByTestId("allocator-toggle-NVDA");
    const nvdaMobileToggle = screen.getByTestId("allocator-mobile-toggle-NVDA");
    const msftToggle = screen.getByTestId("allocator-toggle-MSFT");

    expect(nvdaToggle).toBeChecked();
    expect(msftToggle).toBeChecked();
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$9,500",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "2.00% / 5.0% cap",
    );

    // Click 1 -> excludes NVDA immediately across the entire allocator
    fireEvent.click(skipBtn);

    expect(nvdaToggle).not.toBeChecked();
    expect(nvdaMobileToggle).not.toBeChecked();
    expect(msftToggle).toBeChecked();
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveAttribute(
      "data-excluded",
      "true",
    );

    expect(skipBtn).toHaveTextContent("✓ Earnings Skipped (1)");
    expect(skipBtn).toHaveAttribute("aria-pressed", "true");
    expect(skipBtn).toHaveAttribute("data-skipped", "true");
    expect(screen.getByTestId("allocator-select-all-btn")).toHaveTextContent(
      "Select all (1 skipped)",
    );

    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$4,500",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "1.00% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent("-$250");
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "1 / 2 listed",
    );

    // Arm Sized Stops & Log Sized Plans act ONLY on MSFT (never NVDA)
    const armBtn = screen.getByTestId("allocator-arm-stops-btn");
    expect(armBtn).toHaveTextContent("Arm Sized Stops (1)");
    fireEvent.click(armBtn);
    const armedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(armedAlerts.map((rule) => rule.ticker)).toEqual(["MSFT"]);

    const logBtn = screen.getByTestId("allocator-log-journal-btn");
    expect(logBtn).toHaveTextContent("Log Sized Plans (1)");
    fireEvent.click(logBtn);
    const journalEntries = JSON.parse(
      window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY) ?? "[]",
    ) as TradeJournalEntry[];
    expect(journalEntries.map((entry) => entry.ticker)).toEqual(["MSFT"]);

    // Copy Order Ticket Markdown excludes NVDA completely
    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const skippedTicket = writeText.mock.calls[0][0] as string;
    expect(skippedTicket).toContain("| MSFT |");
    expect(skippedTicket).toContain("Deployed: $4,500");
    expect(skippedTicket).toContain("Combined Heat: 1.00%");
    expect(skippedTicket).not.toContain("NVDA");

    // Overnight Gap Stress (-3%) excludes NVDA ($250 planned + $135 gap = $385 -> 1.54%)
    fireEvent.click(screen.getByTestId("allocator-stress-3"));
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "1.54% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent("-$385");

    // Click 2 -> symmetrically re-includes NVDA cleanly
    fireEvent.click(skipBtn);

    expect(nvdaToggle).toBeChecked();
    expect(nvdaMobileToggle).toBeChecked();
    expect(msftToggle).toBeChecked();
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveAttribute(
      "data-excluded",
      "false",
    );
    expect(skipBtn).toHaveTextContent("Skip Earnings ≤14d (1)");
    expect(skipBtn).toHaveAttribute("aria-pressed", "false");
    expect(skipBtn).toHaveAttribute("data-skipped", "false");
    expect(
      screen.queryByTestId("allocator-select-all-btn"),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$9,500",
    );
    expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
      "2 / 2 listed",
    );
    // Under active -3% gap shock, restored basket includes NVDA ($500 + $150 + $135 = $785 -> 3.14%)
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "3.14% / 5.0% cap",
    );
    expect(screen.getByTestId("allocator-arm-stops-btn")).toHaveTextContent(
      "Arm Sized Stops (2)",
    );
    expect(screen.getByTestId("allocator-log-journal-btn")).toHaveTextContent(
      "Log Sized Plans (2)",
    );

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(2);
    });
    const restoredTicket = writeText.mock.calls[1][0] as string;
    expect(restoredTicket).toContain("| NVDA |");
    expect(restoredTicket).toContain("| MSFT |");
    expect(restoredTicket).toContain("Deployed: $9,500");
  });

  it("skips multiple imminent-earnings tickers (0d..14d), lifts 5.0% heat scaling, and preserves manual non-earnings exclusions on re-include", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 250_000, riskPct: 2 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        makeCatalystItem({
          ticker: "NVDA",
          earnings_date: "2026-12-25",
          days_to_earnings: 5,
          event_risk_level: "imminent",
        }),
        makeCatalystItem({
          ticker: "LLY",
          earnings_date: "2026-12-20",
          days_to_earnings: 0,
          event_risk_level: "imminent",
        }),
        makeCatalystItem({
          ticker: "MSFT",
          earnings_date: "2027-01-29",
          days_to_earnings: 40,
          event_risk_level: "clear",
        }),
      ],
    });

    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow(), makeLlyShortRow()]}
        market="us"
      />,
    );

    const skipBtn = await screen.findByTestId("allocator-skip-earnings-btn");
    expect(skipBtn).toHaveTextContent("Skip Earnings ≤14d (2)");
    expect(
      screen.getByTestId("allocator-heat-scaled-badge"),
    ).toBeInTheDocument();

    // 1-click Skip excludes both NVDA (5d) and LLY (0d), lifting the 5.0% heat cap so MSFT sizes up to 40 sh (2.00%)
    fireEvent.click(skipBtn);

    expect(skipBtn).toHaveTextContent("✓ Earnings Skipped (2)");
    expect(skipBtn).toHaveAttribute("aria-pressed", "true");
    expect(skipBtn).toHaveAttribute("data-skipped", "true");
    expect(screen.getByTestId("allocator-toggle-NVDA")).not.toBeChecked();
    expect(screen.getByTestId("allocator-toggle-LLY")).not.toBeChecked();
    expect(screen.getByTestId("allocator-toggle-MSFT")).toBeChecked();
    expect(
      screen.queryByTestId("allocator-heat-scaled-badge"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent("40 sh");
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "2.00% / 5.0% cap",
    );

    // Manually exclude MSFT, then click Earnings Skipped -> re-includes ONLY NVDA & LLY while preserving MSFT exclusion
    fireEvent.click(screen.getByTestId("allocator-toggle-MSFT"));
    expect(screen.getByTestId("allocator-select-all-btn")).toHaveTextContent(
      "Select all (3 skipped)",
    );

    fireEvent.click(skipBtn);

    expect(skipBtn).toHaveTextContent("Skip Earnings ≤14d (2)");
    expect(skipBtn).toHaveAttribute("aria-pressed", "false");
    expect(skipBtn).toHaveAttribute("data-skipped", "false");
    expect(screen.getByTestId("allocator-toggle-NVDA")).toBeChecked();
    expect(screen.getByTestId("allocator-toggle-LLY")).toBeChecked();
    expect(screen.getByTestId("allocator-toggle-MSFT")).not.toBeChecked();
    expect(screen.getByTestId("allocator-select-all-btn")).toHaveTextContent(
      "Select all (1 skipped)",
    );
  });
});

async function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === "function") {
    return blob.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () =>
      reject(reader.error ?? new Error("FileReader failed"));
    reader.readAsText(blob);
  });
}

describe("PortfolioRiskAllocator 1-Click RFC-4180 Export CSV & Broker GTC Column (Track 66C)", () => {
  it("builds strict RFC-4180 CSV with US/HKEX board lots, comma/quote escaping, formula-injection neutralization, excluded filtering, and Broker GTC in Order Ticket", () => {
    const stamp = new Date("2026-12-20T09:00:00Z");
    expect(allocatorBasketCsvFilename("us", stamp)).toBe(
      "marketpulse-basket-us-2026-12-20.csv",
    );
    expect(allocatorBasketCsvFilename("hk", stamp)).toBe(
      "marketpulse-basket-hk-2026-12-20.csv",
    );

    const usAllocation = computePortfolioAllocation({
      market: "us",
      accountSize: 25_000,
      riskPerTradePct: 1,
      candidates: [
        {
          ticker: "NVDA",
          name: 'NVIDIA, "AI" Corp',
          signal: "BULLISH",
          spot: 200,
          stop: 190,
          stopBasis: "Support",
          target: 230,
        },
        {
          ticker: "LLY",
          name: "=CMD|' /C calc'!A0",
          signal: "BEARISH",
          spot: 780,
          stop: 830,
          stopBasis: "Resistance",
          target: 680,
        },
        {
          ticker: "MSFT",
          name: "Microsoft",
          signal: "BULLISH",
          spot: 450,
          stop: null, // missing_levels -> must be omitted from CSV
        },
      ],
    });

    const usCsv = buildAllocatorBasketCsv(usAllocation);
    const usLines = usCsv.split("\r\n");
    expect(usLines).toHaveLength(3);
    expect(usLines[0]).toBe(
      "Ticker,Name,Market,Side,OrderType,TimeInForce,Shares,BoardLots,Currency,Entry,Stop,Target,PlannedRR,PlannedRisk,RiskPct,Notional",
    );
    // US LONG: blank BoardLots, USD, comma + quotes escaped per RFC-4180, clean numeric prices/qty
    expect(usLines[1]).toBe(
      'NVDA,"NVIDIA, ""AI"" Corp",US,LONG,LIMIT,GTC,25,,USD,200.00,190.00,230.00,3.00,250.00,1.00,5000.00',
    );
    // US SHORT: leading '=' neutralized with single-quote on text field while numbers stay unprefixed
    expect(usLines[2]).toBe(
      "LLY,'=CMD|' /C calc'!A0,US,SHORT,LIMIT,GTC,5,,USD,780.00,830.00,680.00,2.00,250.00,1.00,3900.00",
    );
    expect(usCsv).not.toContain("MSFT");

    // Excluded tickers passed directly are omitted cleanly
    const usFilteredCsv = buildAllocatorBasketCsv(
      usAllocation,
      new Set(["lly"]),
    );
    expect(usFilteredCsv.split("\r\n")).toHaveLength(2);
    expect(usFilteredCsv).toContain("NVDA");
    expect(usFilteredCsv).not.toContain("LLY");

    // HKEX allocation with authentic board lots (0700.HK 100 sh/lot -> 3 lots = 300 sh)
    // and below_one_lot row omitted cleanly
    const hkAllocation = computePortfolioAllocation({
      market: "hk",
      accountSize: 250_000,
      riskPerTradePct: 1,
      candidates: [
        {
          ticker: "0700.HK",
          name: "Tencent 騰訊",
          signal: "BULLISH",
          spot: 341,
          stop: 334.4,
          stopBasis: "Support",
          target: 359.2,
        },
        {
          ticker: "0388.HK",
          name: "HKEX 港交所",
          signal: "BULLISH",
          spot: 320,
          stop: 280, // 100 sh/lot -> 1 lot risk HK$4,000 > HK$2,500 budget -> below_one_lot
          stopBasis: "Support",
        },
      ],
    });

    const hkCsv = buildAllocatorBasketCsv(hkAllocation);
    const hkLines = hkCsv.split("\r\n");
    expect(hkLines).toHaveLength(2);
    expect(hkLines[1]).toBe(
      "0700.HK,Tencent 騰訊,HKEX,LONG,LIMIT,GTC,300,3,HKD,341.00,334.40,359.20,2.76,1980.00,0.79,102300.00",
    );
    expect(hkCsv).not.toContain("0388.HK");

    // Copy Order Ticket Markdown appends concise Broker GTC column without breaking existing columns
    const usTicket = buildPortfolioOrderTicketText(usAllocation, stamp);
    expect(usTicket).toContain(
      "| Ticker | Side | Spot | Hard Stop | Size | Notional | Max Risk | Broker GTC |",
    );
    expect(usTicket).toContain("| LIMIT BUY · GTC |");
    expect(usTicket).toContain("| LIMIT SELL · GTC |");
  });

  it("downloads text/csv with marketpulse-basket-us-*.csv filename, flips to emerald ✓ Saved CSV for 2s, carries print:hidden, and disables when all rows are unchecked", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    let capturedBlob: Blob | null = null;
    let capturedFilename = "";
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-allocator-basket-us";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedFilename = this.download;
      });

    try {
      render(
        <PortfolioRiskAllocator
          rows={[makeUsRow(), makeMsftRow()]}
          market="us"
        />,
      );
      await screen.findByTestId("allocator-fx-equiv");

      const exportBtn = screen.getByTestId("allocator-export-csv-btn");
      expect(exportBtn).toHaveTextContent("Export CSV");
      expect(exportBtn).not.toBeDisabled();
      expect(exportBtn).toHaveAttribute("data-saved", "false");
      expect(exportBtn.className).toContain("al-chip-btn");
      expect(exportBtn.className).toContain("al-print-hide");
      expect(exportBtn.className).toContain("print:hidden");
      expect(exportBtn.className).toContain("min-w-0");
      expect(exportBtn.className).toContain("max-w-full");
      expect(exportBtn.className).toContain("shrink-0");
      expect(exportBtn.className).toContain("whitespace-nowrap");

      vi.useFakeTimers();
      fireEvent.click(exportBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-allocator-basket-us",
      );
      expect(capturedFilename).toMatch(
        /^marketpulse-basket-us-\d{4}-\d{2}-\d{2}\.csv$/,
      );
      expect(capturedBlob).toBeInstanceOf(Blob);
      expect(capturedBlob!.type).toBe("text/csv;charset=utf-8");

      // Flips cleanly to emerald ✓ Saved CSV for 2000ms
      expect(exportBtn).toHaveTextContent("✓ Saved CSV");
      expect(exportBtn).toHaveAttribute("data-saved", "true");
      expect(exportBtn.className).toContain("border-emerald-500/40");
      expect(exportBtn.className).toContain("bg-emerald-500/10");
      expect(exportBtn.className).toContain("text-emerald-700");
      expect(exportBtn.className).toContain("dark:text-emerald-300");

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(exportBtn).toHaveTextContent("Export CSV");
      expect(exportBtn).toHaveAttribute("data-saved", "false");
      vi.useRealTimers();

      const csvText = await readBlobText(capturedBlob!);
      const lines = csvText.split("\r\n");
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe(
        "Ticker,Name,Market,Side,OrderType,TimeInForce,Shares,BoardLots,Currency,Entry,Stop,Target,PlannedRR,PlannedRisk,RiskPct,Notional",
      );
      expect(lines[1]).toBe(
        "NVDA,NVIDIA,US,LONG,LIMIT,GTC,25,,USD,200.00,190.00,,,250.00,1.00,5000.00",
      );
      expect(lines[2]).toBe(
        "MSFT,Microsoft,US,LONG,LIMIT,GTC,10,,USD,450.00,425.00,,,250.00,1.00,4500.00",
      );

      // Unchecking all rows disables Export CSV cleanly
      fireEvent.click(screen.getByTestId("allocator-toggle-NVDA"));
      fireEvent.click(screen.getByTestId("allocator-toggle-MSFT"));
      expect(exportBtn).toBeDisabled();
    } finally {
      vi.useRealTimers();
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });

  it("respects Skip Earnings ≤14d exclusions and exports authentic HKEX board lots (3 lots = 300 sh on 0700.HK)", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T09:00:00Z",
      items: [
        makeCatalystItem({
          ticker: "NVDA",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          event_risk_level: "imminent",
        }),
        makeCatalystItem({
          ticker: "MSFT",
          earnings_date: "2027-01-29",
          days_to_earnings: 40,
          event_risk_level: "clear",
        }),
      ],
    });

    const capturedBlobs: Blob[] = [];
    const capturedFilenames: string[] = [];
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlobs.push(obj as Blob);
        return `blob:mock-allocator-basket-${capturedBlobs.length}`;
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        capturedFilenames.push(this.download);
      });

    try {
      const usView = render(
        <PortfolioRiskAllocator
          rows={[makeUsRow(), makeMsftRow()]}
          market="us"
        />,
      );

      const skipBtn = await screen.findByTestId("allocator-skip-earnings-btn");
      fireEvent.click(skipBtn);

      fireEvent.click(screen.getByTestId("allocator-export-csv-btn"));
      expect(capturedBlobs).toHaveLength(1);
      const usSkippedCsv = await readBlobText(capturedBlobs[0]!);
      expect(usSkippedCsv).toContain("MSFT,Microsoft,US,LONG,LIMIT,GTC,10,,USD");
      expect(usSkippedCsv).not.toContain("NVDA");
      usView.unmount();

      // HKEX basket: 0700.HK spot 341, support 334.4, resistance 359.2 on HK$250k @ 1% -> 300 sh (3 lots)
      const hkCard = makeCard({
        id: 6601,
        ticker: "0700.HK",
        signal: "BULLISH",
        price_snapshot: [{ ticker: "0700.HK", price: 341, currency: "HKD" }],
        technical_snapshot: [
          {
            ticker: "0700.HK",
            support: 334.4,
            resistance: 359.2,
            sma50: 330,
          },
        ],
      });
      const hkRow3Lots: AllocatorWatchlistRow = {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 88,
        leadCardId: hkCard.id,
        cards: [hkCard],
      };

      render(<PortfolioRiskAllocator rows={[hkRow3Lots]} market="hk" />);
      await screen.findByTestId("allocator-fx-equiv");

      fireEvent.click(screen.getByTestId("allocator-export-csv-btn"));
      expect(capturedBlobs).toHaveLength(2);
      expect(capturedFilenames[1]).toMatch(
        /^marketpulse-basket-hk-\d{4}-\d{2}-\d{2}\.csv$/,
      );
      const hkCsv = await readBlobText(capturedBlobs[1]!);
      const hkLines = hkCsv.split("\r\n");
      expect(hkLines).toHaveLength(2);
      expect(hkLines[1]).toBe(
        "0700.HK,Tencent 騰訊,HKEX,LONG,LIMIT,GTC,300,3,HKD,341.00,334.40,359.20,2.76,1980.00,0.79,102300.00",
      );
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }
  });
});

describe("PortfolioRiskAllocator Real Broker Fee Reality & HKEX Rule 501 Tick Precision (Track 94A)", () => {
  beforeEach(() => {
    resetPersonalRiskProfile();
  });

  afterEach(() => {
    cleanup();
    resetPersonalRiskProfile();
  });

  it("computes exact multi-stock basket fee summaries via computeBasketFeeSummary for HKEX (0.10% stamp duty + Futu/IBKR) and US baskets", () => {
    // 1. HKEX 2-stock basket under Futu / Moomoo:
    // 0700.HK: 100 sh @ 520 = HK$52,000 -> stamp 52 + levies 6.42 + futu 15 = 73.42 (RT 146.84)
    // 9988.HK: 300 sh @ 100 = HK$30,000 -> stamp 30 + levies 4.55 + futu 15 = 49.55 (RT 99.10)
    // Ignored row (0 shares) must not skew counts or fees.
    const hkRows = [
      { ticker: "0700.HK", shares: 100, entryPrice: 520, maxLoss: 2500 },
      { ticker: "9988.HK", shares: 300, entryPrice: 100, maxLoss: 2000 },
      { ticker: "0388.HK", shares: 0, entryPrice: 320, maxLoss: 0 },
    ];

    const hkFutu = computeBasketFeeSummary(hkRows, true, "futu");
    expect(hkFutu).toEqual({
      brokerLabel: "Futu / Moomoo",
      sizedCount: 2,
      totalOneWayFees: 122.97,
      totalRoundTripFees: 245.94,
      totalStampDutyOneWay: 82,
      roundTripDragPct: 0.3,
      netMaxLossWithFees: 4745.94,
    });

    // 2. HKEX basket under IBKR (0.08% comm, min HK$18):
    // 0700.HK: 52 + 6.42 + 41.60 = 100.02 (RT 200.04)
    // 9988.HK: 30 + 4.55 + 24.00 = 58.55 (RT 117.10)
    const hkIbkr = computeBasketFeeSummary(hkRows, true, "ibkr");
    expect(hkIbkr).toEqual({
      brokerLabel: "IBKR",
      sizedCount: 2,
      totalOneWayFees: 158.57,
      totalRoundTripFees: 317.14,
      totalStampDutyOneWay: 82,
      roundTripDragPct: 0.39,
      netMaxLossWithFees: 4817.14,
    });

    // 3. US 2-stock basket under Futu / Moomoo and IBKR:
    // NVDA: 25 sh @ $200 = $5,000; MSFT: 10 sh @ $450 = $4,500 (notional $9,500, gross loss $500)
    const usRows = [
      { ticker: "NVDA", shares: 25, entryPrice: 200, maxLoss: 250 },
      { ticker: "MSFT", shares: 10, entryPrice: 450, maxLoss: 250 },
    ];

    const usFutu = computeBasketFeeSummary(usRows, false, "futu");
    expect(usFutu).toEqual({
      brokerLabel: "Futu / Moomoo",
      sizedCount: 2,
      totalOneWayFees: 3.98,
      totalRoundTripFees: 7.96,
      totalStampDutyOneWay: 0,
      roundTripDragPct: 0.08,
      netMaxLossWithFees: 507.96,
    });

    const usIbkr = computeBasketFeeSummary(usRows, false, "ibkr");
    expect(usIbkr).toEqual({
      brokerLabel: "IBKR",
      sizedCount: 2,
      totalOneWayFees: 2,
      totalRoundTripFees: 4,
      totalStampDutyOneWay: 0,
      roundTripDragPct: 0.04,
      netMaxLossWithFees: 504,
    });

    // 4. Empty basket -> clean zeros
    expect(computeBasketFeeSummary([], true, "futu")).toEqual({
      brokerLabel: "Futu / Moomoo",
      sizedCount: 0,
      totalOneWayFees: 0,
      totalRoundTripFees: 0,
      totalStampDutyOneWay: 0,
      roundTripDragPct: 0,
      netMaxLossWithFees: 0,
    });
  });

  it("defaults allocator-fee-toggle OFF, plays tick sound on toggle, renders live-reactive broker fees from risk-profile-store, and appends Est. Basket Fees to copied Markdown ONLY when ON", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      render(
        <PortfolioRiskAllocator
          rows={[makeUsRow(), makeMsftRow()]}
          market="us"
        />,
      );
      await screen.findByTestId("allocator-fx-equiv");

      const feeToggle = screen.getByTestId("allocator-fee-toggle");
      expect(feeToggle).toHaveAttribute("aria-pressed", "false");
      expect(feeToggle).toHaveTextContent("Est. Fees");
      expect(feeToggle.className).toContain("print:hidden");
      expect(feeToggle.className).toContain("shrink-0");
      expect(feeToggle.className).toContain("whitespace-nowrap");
      expect(
        screen.queryByTestId("allocator-fee-summary"),
      ).not.toBeInTheDocument();

      // Copy while OFF -> MUST NOT include Est. Basket Fees line
      fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("allocator-copy-ticket-btn")).toHaveTextContent(
          "✓ Copied ticket",
        );
      });
      expect(writeText.mock.calls[0][0] as string).not.toContain(
        "Est. Basket Fees",
      );

      // Toggle ON -> calls playDeskSound("tick") & renders solid-surface fee summary
      fireEvent.click(feeToggle);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(feeToggle).toHaveAttribute("aria-pressed", "true");
      expect(feeToggle).toHaveTextContent("Est. Fees · Futu / Moomoo");

      const feeSummary = screen.getByTestId("allocator-fee-summary");
      expect(feeSummary).toHaveAttribute("data-broker", "futu");
      expect(feeSummary).toHaveAttribute("data-market", "US");
      expect(feeSummary).toHaveTextContent("$3.98");
      expect(feeSummary).toHaveTextContent("$7.96");
      expect(feeSummary).toHaveTextContent("0.08% drag across 2 orders");
      expect(feeSummary).toHaveTextContent("-$507.96");
      expect(feeSummary).toHaveTextContent("incl. round-trip fees");

      // Copy while ON -> appends clean - Est. Basket Fees (Futu / Moomoo) line
      fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId("allocator-copy-ticket-btn")).toHaveTextContent(
          "✓ Copied ticket",
        );
      });
      const futuTicket = writeText.mock.calls[1][0] as string;
      expect(futuTicket).toContain(
        "- Est. Basket Fees (Futu / Moomoo): 1-Way $3.98 | Round-Trip $7.96 (0.08%) | Net Max Loss: -$507.96",
      );

      // Live broker reactivity from risk-profile-store -> switch to IBKR without remount
      act(() => {
        savePersonalRiskProfile({ preferredBroker: "IBKR" });
      });

      expect(feeToggle).toHaveTextContent("Est. Fees · IBKR");
      expect(feeSummary).toHaveAttribute("data-broker", "ibkr");
      expect(feeSummary).toHaveTextContent("$2.00");
      expect(feeSummary).toHaveTextContent("$4.00");
      expect(feeSummary).toHaveTextContent("0.04% drag across 2 orders");
      expect(feeSummary).toHaveTextContent("-$504.00");

      // Toggle OFF -> hides summary cleanly again
      fireEvent.click(feeToggle);
      expect(feeToggle).toHaveAttribute("aria-pressed", "false");
      expect(feeToggle).toHaveTextContent("Est. Fees");
      expect(
        screen.queryByTestId("allocator-fee-summary"),
      ).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders HKEX stamp duty inside allocator-fee-summary and appends HKEX fee breakdown to copied HKEX ticket when ON", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // 0700.HK: 100 sh @ HK$520 (stop HK$495, max loss HK$2,500)
    // Futu HKEX: 1-Way HK$73.42 (incl. HK$52 stamp duty), Round-Trip HK$146.84 (0.28%), Net Max Loss -HK$2,646.84
    render(<PortfolioRiskAllocator rows={[makeHkRow()]} market="hk" />);
    await screen.findByTestId("allocator-fx-equiv");

    fireEvent.click(screen.getByTestId("allocator-fee-toggle"));

    const feeSummary = screen.getByTestId("allocator-fee-summary");
    expect(feeSummary).toHaveAttribute("data-market", "HKEX");
    expect(feeSummary).toHaveTextContent("HK$73.42");
    expect(feeSummary).toHaveTextContent("incl. HK$52 stamp duty");
    expect(feeSummary).toHaveTextContent("HK$146.84");
    expect(feeSummary).toHaveTextContent("0.28% drag across 1 order");
    expect(feeSummary).toHaveTextContent("-HK$2,646.84");

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const hkTicket = writeText.mock.calls[0][0] as string;
    expect(hkTicket).toContain(
      "- Est. Basket Fees (Futu / Moomoo): 1-Way HK$73.42 (incl. HK$52 stamp duty) | Round-Trip HK$146.84 (0.28%) | Net Max Loss: -HK$2,646.84",
    );
  });

  it("renders allocator-hkex-tick-badge ONLY on HKEX baskets with sized setups and snaps HKEX entry/stop prices to official Rule 501 ticks in copied Markdown", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // 1. US basket omits allocator-hkex-tick-badge and omits HKEX tick note in Markdown
    const usView = render(
      <PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />,
    );
    await screen.findByTestId("allocator-fx-equiv");
    expect(
      screen.queryByTestId("allocator-hkex-tick-badge"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    expect(writeText.mock.calls[0][0] as string).not.toContain(
      "HKEX Rule 501 Tick Precision",
    );
    usView.unmount();

    // 2. HKEX basket with off-tick prices:
    // 0700.HK LONG: spot 520.33 (band 500-1000 -> HK$0.50 tick -> 520.50), stop 498.13 (band 200-500 -> HK$0.20 tick, LONG rounds down -> 498.00; 1 lot risk HK$2,220 <= HK$2,500)
    // 9988.HK SHORT: spot 93.47 (band 20-100 -> HK$0.05 tick -> 93.45), resistance stop 98.12 (SHORT rounds up -> 98.15)
    const offTickTencentCard = makeCard({
      id: 9401,
      ticker: "0700.HK",
      signal: "BULLISH",
      price_snapshot: [{ ticker: "0700.HK", price: 520.33, currency: "HKD" }],
      technical_snapshot: [
        { ticker: "0700.HK", support: 498.13, sma50: 490.0 },
      ],
    });
    const offTickBabaCard = makeCard({
      id: 9402,
      ticker: "9988.HK",
      signal: "BEARISH",
      price_snapshot: [{ ticker: "9988.HK", price: 93.47, currency: "HKD" }],
      technical_snapshot: [
        { ticker: "9988.HK", resistance: 98.12, sma50: 99.0 },
      ],
    });
    const offTickHkRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 84,
        leadCardId: offTickTencentCard.id,
        cards: [offTickTencentCard],
      },
      {
        ticker: "9988.HK",
        name: "Alibaba 阿里巴巴",
        signal: "BEARISH",
        conviction: 4,
        confidencePct: 80,
        leadCardId: offTickBabaCard.id,
        cards: [offTickBabaCard],
      },
    ];

    render(<PortfolioRiskAllocator rows={offTickHkRows} market="hk" />);
    await screen.findByTestId("allocator-fx-equiv");

    const tickBadge = screen.getByTestId("allocator-hkex-tick-badge");
    expect(tickBadge).toHaveTextContent("HKEX Rule 501 Ticks");
    expect(tickBadge.className).toContain("shrink-0");
    expect(tickBadge.className).toContain("whitespace-nowrap");

    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("allocator-copy-ticket-btn")).toHaveTextContent(
        "✓ Copied ticket",
      );
    });
    const hkTicket = writeText.mock.calls[1][0] as string;
    expect(hkTicket).toContain("| 0700.HK | LONG | HK$520.50 | HK$498.00 (Support) |");
    expect(hkTicket).toContain("| 9988.HK | SHORT | HK$93.45 | HK$98.15 (Resistance) |");
    expect(hkTicket).toContain(
      "- HKEX Rule 501 Tick Precision: 0700.HK: Entry HK$520.50 / Stop HK$498.00 (HK$0.50 tick) · 9988.HK: Entry HK$93.45 / Stop HK$98.15 (HK$0.05 tick)",
    );

    // Excluding all rows hides allocator-hkex-tick-badge cleanly (sizedCount === 0)
    fireEvent.click(screen.getByTestId("allocator-toggle-0700.HK"));
    fireEvent.click(screen.getByTestId("allocator-toggle-9988.HK"));
    expect(
      screen.queryByTestId("allocator-hkex-tick-badge"),
    ).not.toBeInTheDocument();
  });

  it("enforces zero .al-glass tokens in PortfolioRiskAllocator source and rendered fee + HKEX UI with solid editorial surfaces", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const componentPath = path.resolve(
      __dirname,
      "../components/PortfolioRiskAllocator.tsx",
    );
    const source = fs.readFileSync(componentPath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);

    const { container } = render(
      <PortfolioRiskAllocator rows={[makeHkRow()]} market="hk" />,
    );
    await screen.findByTestId("allocator-fx-equiv");
    fireEvent.click(screen.getByTestId("allocator-fee-toggle"));

    expect(container.querySelector(".al-glass")).toBeNull();
    const feeSummary = screen.getByTestId("allocator-fee-summary");
    expect(feeSummary.className).toContain("bg-white");
    expect(feeSummary.className).toContain("dark:bg-[#161e2e]");
    expect(feeSummary.className).not.toContain("al-glass");
  });

  it("applies high-contrast solid brushed-gold Light & Dark Mode classes on active allocator-fee-toggle without conflicting al-chip-btn override", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const feeToggle = screen.getByTestId("allocator-fee-toggle");
    expect(feeToggle).toHaveAttribute("aria-pressed", "false");
    expect(feeToggle.className).toContain("al-chip-btn");

    // Toggle ON -> explicit high-contrast solid editorial brushed-gold classes & ZERO conflicting al-chip-btn
    fireEvent.click(feeToggle);

    expect(feeToggle).toHaveAttribute("aria-pressed", "true");
    expect(feeToggle.className).not.toContain("al-chip-btn");
    expect(feeToggle.className).toContain("border-[var(--al-gold)]");
    expect(feeToggle.className).toContain("bg-[#fef9eb]");
    expect(feeToggle.className).toContain("text-[#7c5a00]");
    expect(feeToggle.className).toContain("dark:bg-[#241d0c]");
    expect(feeToggle.className).toContain("dark:text-[#f5d57a]");
    expect(feeToggle.className).toContain("dark:border-[var(--al-gold)]");
    expect(feeToggle.style.backgroundColor).toBe("");
    expect(feeToggle.style.color).toBe("");
  });
});
