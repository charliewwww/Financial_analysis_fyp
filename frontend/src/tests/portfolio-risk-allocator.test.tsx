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
  buildRiskAllocatorNoteSummary,
  clearPortfolioAllocatorCache,
  computeBasketFeeSummary,
  computePortfolioAllocation,
  type AllocatedPositionRow,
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
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  TICKER_NOTE_MAX_LENGTH,
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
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
  clearPortfolioState();
  clearTickerNotes();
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
  clearPortfolioState();
  clearTickerNotes();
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
    expect(skipBtn.className).toContain("border-amber-300");
    expect(skipBtn.className).toContain("dark:border-amber-700");
    expect(skipBtn.className).toContain("bg-amber-50");
    expect(skipBtn.className).toContain("dark:bg-[#241d0c]");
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
      expect(exportBtn.className).toContain("border-emerald-300");
      expect(exportBtn.className).toContain("dark:border-emerald-700");
      expect(exportBtn.className).toContain("bg-emerald-50");
      expect(exportBtn.className).toContain("text-emerald-800");
      expect(exportBtn.className).toContain("dark:bg-[#0d241b]");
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

function makeHkBabaRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 602,
    ticker: "9988.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "9988.HK", price: 100, currency: "HKD" }],
    technical_snapshot: [{ ticker: "9988.HK", support: 92, sma50: 90 }],
  });
  return {
    ticker: "9988.HK",
    name: "Alibaba 阿里巴巴",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 80,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeHkBelowOneLotRow(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 603,
    ticker: "0388.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "0388.HK", price: 320, currency: "HKD" }],
    technical_snapshot: [{ ticker: "0388.HK", support: 280, sma50: 275 }],
  });
  return {
    ticker: "0388.HK",
    name: "HKEX 港交所",
    signal: "BULLISH",
    conviction: 3,
    confidencePct: 76,
    leadCardId: card.id,
    cards: [card],
  };
}

describe("PortfolioRiskAllocator Conditional 1-Click Skip In-Book Filter (Track 126B)", () => {
  it("hides allocator-skip-inbook-btn and In Book badges when zero portfolio holdings overlap the active basket", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const view1 = render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    expect(
      screen.queryByTestId("allocator-skip-inbook-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-in-book-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-in-book-MSFT"),
    ).not.toBeInTheDocument();
    view1.unmount();

    // Non-overlapping portfolio holding (AAPL) must also keep Skip In-Book hidden
    upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 20,
      avgCost: 220,
      currency: "USD",
    });

    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");
    expect(
      screen.queryByTestId("allocator-skip-inbook-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-in-book-NVDA"),
    ).not.toBeInTheDocument();
  });

  it("mounts Skip In-Book (N) and solid brushed-gold In Book badges for owned US holdings, excludes owned tickers on toggle with heat/sizing recalculation, and restores cleanly on toggle-off", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 250_000, riskPct: 2 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    try {
      // 3 setups × 2% = 6.0% > 5.0% cap -> auto-scaled: NVDA 83 sh, MSFT 33 sh, LLY 16 sh
      render(
        <PortfolioRiskAllocator
          rows={[makeUsRow(), makeMsftRow(), makeLlyShortRow()]}
          market="us"
        />,
      );
      await screen.findByTestId("allocator-fx-equiv");

      const skipInBookBtn = screen.getByTestId("allocator-skip-inbook-btn");
      expect(skipInBookBtn).toHaveTextContent("Skip In-Book (1)");
      expect(skipInBookBtn).toHaveAttribute("aria-pressed", "false");
      expect(skipInBookBtn).toHaveAttribute("data-active", "false");
      expect(skipInBookBtn.className).toContain("al-chip-btn");
      expect(skipInBookBtn.className).toContain("print:hidden");
      expect(skipInBookBtn.querySelector("svg")).not.toBeNull();

      // Solid brushed-gold In Book micro-badge appears ONLY on owned NVDA (desktop & mobile)
      const nvdaBadge = screen.getByTestId("allocator-in-book-NVDA");
      expect(nvdaBadge).toHaveTextContent("In Book");
      expect(nvdaBadge.className).toContain("border-[var(--al-gold)]");
      expect(nvdaBadge.className).toContain("bg-[#fef9eb]");
      expect(nvdaBadge.className).toContain("text-[#7c5a00]");
      expect(nvdaBadge.className).toContain("dark:bg-[#241d0c]");
      expect(nvdaBadge.className).toContain("dark:text-[#f5d57a]");
      expect(
        screen.getByTestId("allocator-mobile-in-book-NVDA"),
      ).toHaveTextContent("In Book");
      expect(
        screen.queryByTestId("allocator-in-book-MSFT"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("allocator-in-book-LLY"),
      ).not.toBeInTheDocument();

      expect(
        screen.getByTestId("allocator-heat-scaled-badge"),
      ).toBeInTheDocument();
      expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent(
        "33 sh",
      );

      // Toggle ON -> excludes NVDA, fires tick sound, lifts 5.0% heat cap so MSFT/LLY size up
      fireEvent.click(skipInBookBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(skipInBookBtn).toHaveAttribute("aria-pressed", "true");
      expect(skipInBookBtn).toHaveAttribute("data-active", "true");
      expect(skipInBookBtn.className).not.toContain("al-chip-btn");
      expect(skipInBookBtn.className).toContain("border-[var(--al-gold)]");
      expect(skipInBookBtn.className).toContain("bg-[#fef9eb]");
      expect(skipInBookBtn.className).toContain("text-[#7c5a00]");
      expect(skipInBookBtn.className).toContain("dark:bg-[#241d0c]");
      expect(skipInBookBtn.className).toContain("dark:text-[#f5d57a]");

      expect(
        screen.queryByTestId("allocator-row-NVDA"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("allocator-heat-scaled-badge"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("allocator-row-MSFT")).toHaveTextContent(
        "40 sh",
      );
      expect(screen.getByTestId("allocator-row-LLY")).toHaveTextContent(
        "20 sh",
      );
      // Deployed: 40 × $450 ($18,000) + 20 × $780 ($15,600) = $33,600; Free: $16,400; Heat: 4.00%
      expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
        "$33,600",
      );
      expect(
        screen.getByTestId("allocator-kpi-deployed-subtext"),
      ).toHaveTextContent("67.2% cash · $16,400 free");
      expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
        "4.00% / 5.0% cap",
      );
      expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
        "2 / 2 listed",
      );

      // Toggle OFF -> restores NVDA cleanly with In Book badge & original heat scaling
      fireEvent.click(skipInBookBtn);
      expect(skipInBookBtn).toHaveAttribute("aria-pressed", "false");
      expect(skipInBookBtn).toHaveAttribute("data-active", "false");
      expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent(
        "83 sh",
      );
      expect(screen.getByTestId("allocator-in-book-NVDA")).toHaveTextContent(
        "In Book",
      );
      expect(
        screen.getByTestId("allocator-heat-scaled-badge"),
      ).toBeInTheDocument();
      expect(screen.getByTestId("allocator-kpi-sized")).toHaveTextContent(
        "3 / 3 listed",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("matches canonical HKEX symbols (700.HK <-> 0700.HK), recalculates HKEX board lots when skipping owned stock, and derives effectiveSkipInBook cleanly when holdings clear", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    // Store unpadded "700.HK" in portfolio while watchlist row uses canonical "0700.HK"
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 480,
      currency: "HKD",
    });

    // HK$250k @ 1% = HK$2,500/trade:
    // 0700.HK (520 / 495, rps 25, 100/lot) -> 1 lot (100 sh), HK$52,000 notional, HK$2,500 risk
    // 9988.HK (100 / 92, rps 8, 100/lot) -> 3 lots (300 sh), HK$30,000 notional, HK$2,400 risk
    const view = render(
      <PortfolioRiskAllocator
        rows={[makeHkRow(), makeHkBabaRow()]}
        market="hk"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const skipBtn = screen.getByTestId("allocator-skip-inbook-btn");
    expect(skipBtn).toHaveTextContent("Skip In-Book (1)");
    expect(screen.getByTestId("allocator-in-book-0700.HK")).toHaveTextContent(
      "In Book",
    );
    expect(
      screen.queryByTestId("allocator-in-book-9988.HK"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "HK$82,000",
    );

    // Skip owned 0700.HK -> only 9988.HK remains (300 sh / 3 lots, HK$30,000 deployed, 0.96% heat)
    fireEvent.click(skipBtn);
    expect(
      screen.queryByTestId("allocator-row-0700.HK"),
    ).not.toBeInTheDocument();
    const babaRow = screen.getByTestId("allocator-row-9988.HK");
    expect(babaRow).toHaveTextContent("300 sh");
    expect(babaRow).toHaveTextContent("(3 lots)");
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "HK$30,000",
    );
    expect(
      screen.getByTestId("allocator-kpi-deployed-subtext"),
    ).toHaveTextContent("12.0% cash · HK$220,000 free");
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "0.96% / 5.0% cap",
    );

    // Clearing portfolio while skipInBook is active derives effectiveSkipInBook=false reactively
    act(() => {
      clearPortfolioState();
    });
    expect(
      screen.queryByTestId("allocator-skip-inbook-btn"),
    ).not.toBeInTheDocument();
    const restoredTencentRow = screen.getByTestId("allocator-row-0700.HK");
    expect(restoredTencentRow).toHaveTextContent("100 sh");
    expect(restoredTencentRow).toHaveTextContent("(1 lot)");
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "HK$82,000",
    );
    view.unmount();

    // Reverse direction: canonical "0700.HK" in portfolio matches unpadded "700.HK" watchlist row
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 500,
      currency: "HKD",
    });
    const unpaddedRow: AllocatorWatchlistRow = {
      ...makeHkRow(),
      ticker: "700.HK",
    };
    render(<PortfolioRiskAllocator rows={[unpaddedRow]} market="hk" />);
    expect(screen.getByTestId("allocator-skip-inbook-btn")).toHaveTextContent(
      "Skip In-Book (1)",
    );
    expect(screen.getByTestId("allocator-in-book-700.HK")).toHaveTextContent(
      "In Book",
    );
  });

  it("renders a clean recovery empty state when Skip In-Book excludes every active setup", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 190,
      currency: "USD",
    });

    render(<PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />);
    await screen.findByTestId("allocator-fx-equiv");

    fireEvent.click(screen.getByTestId("allocator-skip-inbook-btn"));

    const emptyState = screen.getByTestId("allocator-empty-state");
    expect(emptyState).toHaveTextContent(
      "All eligible setups in this view are already held in your portfolio.",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$0",
    );
    expect(screen.getByTestId("allocator-copy-ticket-btn")).toBeDisabled();

    fireEvent.click(within(emptyState).getByText("Show In-Book setups (1)"));
    expect(
      screen.queryByTestId("allocator-empty-state"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("25 sh");
  });
});

describe("PortfolioRiskAllocator 1-Click Hide $ Privacy Mask (Track 126B)", () => {
  it("defaults allocator-privacy-toggle-btn to Hide $, toggles to brushed-gold Show $ with playDeskSound('tick'), and restores cleanly on toggle-off", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    try {
      render(<PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />);
      await screen.findByTestId("allocator-fx-equiv");

      const privacyBtn = screen.getByTestId("allocator-privacy-toggle-btn");
      expect(privacyBtn).toHaveTextContent("Hide $");
      expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(privacyBtn).toHaveAttribute("data-hidden", "false");
      expect(privacyBtn.className).toContain("al-chip-btn");
      expect(privacyBtn.className).toContain("al-print-hide");
      expect(privacyBtn.className).toContain("print:hidden");
      expect(privacyBtn.querySelector("svg")).not.toBeNull();

      // Toggle ON -> brushed-gold Show $ without conflicting al-chip-btn
      fireEvent.click(privacyBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(privacyBtn).toHaveTextContent("Show $");
      expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
      expect(privacyBtn).toHaveAttribute("data-hidden", "true");
      expect(privacyBtn.className).not.toContain("al-chip-btn");
      expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
      expect(privacyBtn.className).toContain("bg-[#fef9eb]");
      expect(privacyBtn.className).toContain("text-[#7c5a00]");
      expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
      expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

      // Toggle OFF -> restores Hide $ cleanly
      fireEvent.click(privacyBtn);
      expect(soundSpy).toHaveBeenCalledTimes(2);
      expect(privacyBtn).toHaveTextContent("Hide $");
      expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
      expect(privacyBtn).toHaveAttribute("data-hidden", "false");
      expect(privacyBtn.className).toContain("al-chip-btn");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("masks all personal on-screen dollar totals to •••• across account, cash, heat, stress, FX, broker fees, and rows while preserving prices, shares, and percentages", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    // Enable -3% gap shock and Est. Fees so every personal dollar surface is rendered
    fireEvent.click(screen.getByTestId("allocator-stress-3"));
    fireEvent.click(screen.getByTestId("allocator-fee-toggle"));

    const accountInput = screen.getByTestId(
      "allocator-account-input",
    ) as HTMLInputElement;
    expect(accountInput.value).toBe("25000");
    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent(
      "$25,000",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$9,500",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent("-$785");
    expect(screen.getByTestId("allocator-fee-summary")).toHaveTextContent(
      "$3.98",
    );

    // Toggle Hide $ ON
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));

    // Custom input masks display to •••• and becomes readOnly while preserving numeric state
    expect(accountInput.value).toBe("••••");
    expect(accountInput).toHaveAttribute("readonly");

    // KPI tiles mask dollar balances while keeping % metrics readable
    const kpiAccount = screen.getByTestId("allocator-kpi-account");
    expect(kpiAccount).toHaveTextContent("••••");
    expect(kpiAccount).not.toHaveTextContent("$25,000");

    const kpiDeployed = screen.getByTestId("allocator-kpi-deployed");
    expect(kpiDeployed).toHaveTextContent("••••");
    expect(kpiDeployed).not.toHaveTextContent("$9,500");
    expect(kpiDeployed).not.toHaveTextContent("$15,500");
    expect(
      screen.getByTestId("allocator-kpi-deployed-subtext"),
    ).toHaveTextContent("38.0% cash · •••• free");

    const kpiHeat = screen.getByTestId("allocator-kpi-heat");
    expect(kpiHeat).toHaveTextContent("3.14% / 5.0% cap");
    expect(kpiHeat).toHaveTextContent("••••");
    expect(kpiHeat).toHaveTextContent("+1.14% gap slippage vs planned");
    expect(kpiHeat).not.toHaveTextContent("$785");

    // FX Equivalent masks cash totals while keeping exchange rate readable
    const fxStrip = screen.getByTestId("allocator-fx-equiv");
    expect(fxStrip).toHaveTextContent(
      "HKD Equiv ≈ •••• deployed · •••• max risk (@ 7.78)",
    );
    expect(fxStrip).not.toHaveTextContent("HK$73,910");

    // Basket Fee Summary masks all 3 dollar figures while keeping % drag readable
    const feeOneWay = screen.getByTestId("allocator-fee-oneway");
    const feeRoundTrip = screen.getByTestId("allocator-fee-roundtrip");
    const feeNetLoss = screen.getByTestId("allocator-fee-net-loss");
    expect(feeOneWay).toHaveTextContent("••••");
    expect(feeOneWay).not.toHaveTextContent("$3.98");
    expect(feeRoundTrip).toHaveTextContent("••••");
    expect(feeRoundTrip).toHaveTextContent("0.08% drag across 2 orders");
    expect(feeRoundTrip).not.toHaveTextContent("$7.96");
    expect(feeNetLoss).toHaveTextContent("••••");
    expect(feeNetLoss).not.toHaveTextContent("$792.96");

    // Desktop row keeps Spot/Stop prices, shares, weight %, and risk % readable while masking notional & risk/gap $
    const nvdaRow = screen.getByTestId("allocator-row-NVDA");
    expect(nvdaRow).toHaveTextContent("$200.00");
    expect(nvdaRow).toHaveTextContent("$190.00");
    expect(nvdaRow).toHaveTextContent("25 sh");
    expect(nvdaRow).toHaveTextContent("20.0%");
    expect(nvdaRow).toHaveTextContent("1.60%");
    expect(nvdaRow).toHaveTextContent("(+•••• gap)");
    expect(nvdaRow).not.toHaveTextContent("$5,000");
    expect(nvdaRow).not.toHaveTextContent("$400");
    expect(nvdaRow).not.toHaveTextContent("$150");

    // Mobile card keeps Spot/Stop & shares readable while masking Notional & Risk $
    expect(screen.getByTestId("allocator-mobile-size-NVDA")).toHaveTextContent(
      "25 sh",
    );
    expect(
      screen.getByTestId("allocator-mobile-notional-NVDA"),
    ).toHaveTextContent("Notional ••••");
    expect(screen.getByTestId("allocator-mobile-risk-NVDA")).toHaveTextContent(
      "Stressed •••• · 1.60%",
    );

    // Toggle Show $ back OFF -> exact stored numeric state & dollar readouts return cleanly
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    expect(accountInput.value).toBe("25000");
    expect(accountInput).not.toHaveAttribute("readonly");
    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent(
      "$25,000",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$9,500",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent("-$785");
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("$5,000");
    expect(screen.getByTestId("allocator-fee-oneway")).toHaveTextContent(
      "$3.98",
    );
  });

  it("masks HKEX one-lot cost/risk and stamp duty to •••• while keeping HKEX board lots, unit prices, and fee drag % readable", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    render(
      <PortfolioRiskAllocator
        rows={[makeHkRow(), makeHkBelowOneLotRow()]}
        market="hk"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    fireEvent.click(screen.getByTestId("allocator-fee-toggle"));
    expect(screen.getByTestId("allocator-fee-oneway")).toHaveTextContent(
      "incl. HK$52 stamp duty",
    );
    expect(screen.getByTestId("allocator-row-0388.HK")).toHaveTextContent(
      "Below 1 lot (min HK$32,000)",
    );

    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));

    // Sized 0700.HK keeps HK$ unit prices & board lots while masking Notional & Risk HK$
    const tencentRow = screen.getByTestId("allocator-row-0700.HK");
    expect(tencentRow).toHaveTextContent("HK$520.00");
    expect(tencentRow).toHaveTextContent("HK$495.00");
    expect(tencentRow).toHaveTextContent("100 sh");
    expect(tencentRow).toHaveTextContent("(1 lot)");
    expect(tencentRow).toHaveTextContent("100/lot");
    expect(tencentRow).toHaveTextContent("20.8%");
    expect(tencentRow).not.toHaveTextContent("HK$52,000");
    expect(tencentRow).not.toHaveTextContent("HK$2,500");

    // Below-1-lot 0388.HK masks oneLotCost & oneLotRisk on both desktop and mobile
    const hkexRow = screen.getByTestId("allocator-row-0388.HK");
    expect(hkexRow).toHaveTextContent("Below 1 lot (min ••••)");
    expect(hkexRow).toHaveTextContent("100/lot · risk ••••");
    expect(hkexRow).not.toHaveTextContent("HK$32,000");
    expect(hkexRow).not.toHaveTextContent("HK$4,000");

    const hkexMobileRow = screen.getByTestId("allocator-mobile-row-0388.HK");
    expect(hkexMobileRow).toHaveTextContent("Below 1 lot (min ••••)");
    expect(hkexMobileRow).not.toHaveTextContent("HK$32,000");

    // HKEX stamp duty masked while fee drag % remains readable
    expect(screen.getByTestId("allocator-fee-oneway")).toHaveTextContent(
      "incl. •••• stamp duty",
    );
    expect(screen.getByTestId("allocator-fee-oneway")).not.toHaveTextContent(
      "HK$52",
    );
    expect(screen.getByTestId("allocator-fee-roundtrip")).toHaveTextContent(
      "0.28% drag across 1 order",
    );
  });

  it("emits [Hidden] across all personal dollar figures in buildPortfolioOrderTicketText when hideMoney is true while remaining backward-compatible when omitted", () => {
    const stamp = new Date("2026-12-20T00:00:00Z");
    const hkAllocation = computePortfolioAllocation({
      market: "hk",
      accountSize: 250_000,
      riskPerTradePct: 1,
      candidates: [
        {
          ticker: "0700.HK",
          name: "Tencent 騰訊",
          signal: "BULLISH",
          spot: 520,
          stop: 495,
          stopBasis: "Support",
        },
        {
          ticker: "0388.HK",
          name: "HKEX 港交所",
          signal: "BULLISH",
          spot: 320,
          stop: 280,
          stopBasis: "Support",
        },
      ],
    });
    const feeSummary = computeBasketFeeSummary(
      [{ ticker: "0700.HK", shares: 100, entryPrice: 520, maxLoss: 2500 }],
      true,
      "futu",
    );

    // Backward-compatible default (hideMoney omitted) still renders full HK$ figures
    const normalText = buildPortfolioOrderTicketText(
      hkAllocation,
      stamp,
      3,
      7.78,
      feeSummary,
    );
    expect(normalText).toContain("Account: HK$250,000");
    expect(normalText).toContain("Deployed: HK$52,000 (20.8%)");
    expect(normalText).toContain("HK$52,000 (20.8%)");
    expect(normalText).toContain("-HK$2,500 (1.00%)");
    expect(normalText).toContain("min HK$32,000/lot");
    expect(normalText).toContain("incl. HK$52 stamp duty");
    expect(normalText).not.toContain("[Hidden]");

    // Privacy-masked export replaces ALL personal dollar balances with [Hidden]
    const hiddenText = buildPortfolioOrderTicketText(
      hkAllocation,
      stamp,
      3,
      7.78,
      feeSummary,
      true,
    );
    expect(hiddenText).toContain(
      "Account: [Hidden] | Risk: 1.0%/trade | Combined Heat: 1.00% / 5.0% Cap | Deployed: [Hidden] (20.8%)",
    );
    expect(hiddenText).toContain(
      "Overnight Stress (-3% Gap Shock): Stressed Heat 1.62% ([Hidden] worst-case | +0.62% / [Hidden] gap slippage vs planned · within 5.0% Sleep-Well cap)",
    );
    expect(hiddenText).toContain(
      "| 0700.HK | LONG | HK$520.00 | HK$495.00 (Support) | 100 sh (1 lot) | [Hidden] (20.8%) | [Hidden] (1.00%) | LIMIT BUY · GTC |",
    );
    expect(hiddenText).toContain("0388.HK (min [Hidden]/lot)");
    expect(hiddenText).toContain(
      "- Est. Basket Fees (Futu / Moomoo): 1-Way [Hidden] (incl. [Hidden] stamp duty) | Round-Trip [Hidden] (0.28%) | Net Max Loss: [Hidden]",
    );
    expect(hiddenText).toContain(
      "FX Reference (USD Equiv): ≈ [Hidden] deployed · [Hidden] max risk (@ 7.78)",
    );
    // Unit prices & Rule 501 tick precision stay intact
    expect(hiddenText).toContain(
      "- HKEX Rule 501 Tick Precision: 0700.HK: Entry HK$520.00 / Stop HK$495.00 (HK$0.50 tick)",
    );
    // Zero personal dollar leaks
    expect(hiddenText).not.toContain("HK$250,000");
    expect(hiddenText).not.toContain("HK$52,000");
    expect(hiddenText).not.toContain("HK$2,500");
    expect(hiddenText).not.toContain("HK$4,060");
    expect(hiddenText).not.toContain("HK$1,560");
    expect(hiddenText).not.toContain("HK$32,000");
    expect(hiddenText).not.toContain("HK$73.42");
    expect(hiddenText).not.toContain("HK$146.84");
    expect(hiddenText).not.toContain("$6,684");
  });

  it("wires active Hide $ privacy state into Copy Order Ticket clipboard output and restores full dollars when Show $ is toggled off", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />);
    await screen.findByTestId("allocator-fx-equiv");

    // Toggle Hide $ ON and copy ticket
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    const maskedTicket = writeText.mock.calls[0][0] as string;
    expect(maskedTicket).toContain("Account: [Hidden]");
    expect(maskedTicket).toContain("Deployed: [Hidden] (20.0%)");
    expect(maskedTicket).toContain(
      "| NVDA | LONG | $200.00 | $190.00 (Support) | 25 sh | [Hidden] (20.0%) | [Hidden] (1.00%) | LIMIT BUY · GTC |",
    );
    expect(maskedTicket).toContain(
      "FX Reference (HKD Equiv): ≈ [Hidden] deployed · [Hidden] max risk (@ 7.78)",
    );
    expect(maskedTicket).not.toContain("$25,000");
    expect(maskedTicket).not.toContain("$5,000");
    expect(maskedTicket).not.toContain("-$250");
    expect(maskedTicket).not.toContain("HK$38,900");

    // Toggle Show $ back OFF and copy ticket again -> full dollars restored
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(2);
    });
    const unmaskedTicket = writeText.mock.calls[1][0] as string;
    expect(unmaskedTicket).toContain("Account: $25,000");
    expect(unmaskedTicket).toContain("Deployed: $5,000 (20.0%)");
    expect(unmaskedTicket).not.toContain("[Hidden]");
  });

  it("enforces zero .al-glass, zero backdrop-blur, and 390px mobile overflow safety across Track 126B controls", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    const componentPath = path.resolve(
      __dirname,
      "../components/PortfolioRiskAllocator.tsx",
    );
    const source = fs.readFileSync(componentPath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    const { container } = render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const skipBtn = screen.getByTestId("allocator-skip-inbook-btn");
    const privacyBtn = screen.getByTestId("allocator-privacy-toggle-btn");
    for (const btn of [skipBtn, privacyBtn]) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).toContain("whitespace-nowrap");
    }

    fireEvent.click(privacyBtn);
    const nvdaMobileRow = screen.getByTestId("allocator-mobile-row-NVDA");
    expect(nvdaMobileRow.querySelectorAll(".truncate")).toHaveLength(0);
    expect(container.querySelector(".al-glass")).toBeNull();
  });
});

function makeAllocatedPositionRow(
  overrides: Partial<AllocatedPositionRow> = {},
): AllocatedPositionRow {
  return {
    ticker: "NVDA",
    name: "NVIDIA",
    signal: "BULLISH",
    side: "LONG",
    conviction: 4,
    confidencePct: 84,
    spot: 196.4,
    stop: 186.34,
    target: 222.91,
    plannedRr: 2.63,
    stopBasis: "Support",
    stopDistancePct: 5.12,
    riskPerShare: 10.06,
    boardLotSize: null,
    lots: null,
    shares: 25,
    notional: 4910,
    weightPct: 19.64,
    maxRisk: 251.5,
    riskPctOfAccount: 1.01,
    oneLotCost: null,
    oneLotRisk: null,
    isCapitalCapped: false,
    earningsHaircutApplied: false,
    status: "sized",
    ...overrides,
  };
}

function makeHkRowWithTarget(): AllocatorWatchlistRow {
  const card = makeCard({
    id: 611,
    ticker: "0700.HK",
    signal: "BULLISH",
    price_snapshot: [{ ticker: "0700.HK", price: 520, currency: "HKD" }],
    technical_snapshot: [
      { ticker: "0700.HK", support: 495, resistance: 595, sma50: 490 },
    ],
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

describe("PortfolioRiskAllocator 1-Click Save Top Pick Note (Track 137C)", () => {
  it("builds concise single-line US LONG and SHORT notes with Entry/Stop/Target, R:R, notional, and max loss", () => {
    const usLongNote = buildRiskAllocatorNoteSummary({
      topRow: makeAllocatedPositionRow(),
      market: "us",
      riskPct: 1,
    });
    expect(usLongNote).toBe(
      "[Risk Allocator] LONG NVDA 25 sh · Entry $196.40 · Stop $186.34 · Tgt $222.91 (2.6:1 R:R) · Risk 1% (-$251.50) · Size $4,910",
    );
    expect(usLongNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(usLongNote).not.toMatch(/[\r\n]/);

    const usShortNote = buildRiskAllocatorNoteSummary({
      topRow: makeAllocatedPositionRow({
        ticker: "LLY",
        name: "Eli Lilly",
        signal: "BEARISH",
        side: "SHORT",
        spot: 780,
        stop: 830,
        target: 680,
        plannedRr: null,
        riskPerShare: 50,
        shares: 16,
        notional: 12480,
        maxRisk: 800,
        riskPctOfAccount: 1.6,
      }),
      market: "us",
      riskPct: 1.67,
    });
    expect(usShortNote).toBe(
      "[Risk Allocator] SHORT LLY 16 sh · Entry $780.00 · Stop $830.00 · Tgt $680.00 (2.0:1 R:R) · Risk 1.67% (-$800) · Size $12,480",
    );
  });

  it("formats HKEX board lots (singular & plural) and HK$ currency levels in buildRiskAllocatorNoteSummary", () => {
    const tencentNote = buildRiskAllocatorNoteSummary({
      topRow: makeAllocatedPositionRow({
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        spot: 520,
        stop: 495,
        target: 595,
        plannedRr: 3,
        riskPerShare: 25,
        boardLotSize: 100,
        lots: 1,
        shares: 100,
        notional: 52000,
        maxRisk: 2500,
        riskPctOfAccount: 1,
      }),
      market: "hk",
      riskPct: 1,
    });
    expect(tencentNote).toBe(
      "[Risk Allocator] LONG 0700.HK 100 sh (1 lot) · Entry HK$520.00 · Stop HK$495.00 · Tgt HK$595.00 (3.0:1 R:R) · Risk 1% (-HK$2,500) · Size HK$52,000",
    );

    const babaNote = buildRiskAllocatorNoteSummary({
      topRow: makeAllocatedPositionRow({
        ticker: "9988.HK",
        name: "Alibaba 阿里巴巴",
        spot: 100,
        stop: 92,
        target: null,
        plannedRr: null,
        riskPerShare: 8,
        boardLotSize: 100,
        lots: 3,
        shares: 300,
        notional: 30000,
        maxRisk: 2400,
        riskPctOfAccount: 0.96,
      }),
      market: "hk",
      riskPct: 1,
    });
    expect(babaNote).toBe(
      "[Risk Allocator] LONG 9988.HK 300 sh (3 lots) · Entry HK$100.00 · Stop HK$92.00 · Risk 1% (-HK$2,400) · Size HK$30,000",
    );
  });

  it("strips raw notional & max-loss dollar totals when hideMoney is true while keeping unit prices & risk %, and enforces <= 200 char … cap", () => {
    const maskedUs = buildRiskAllocatorNoteSummary({
      topRow: makeAllocatedPositionRow(),
      market: "us",
      riskPct: 1,
      hideMoney: true,
    });
    expect(maskedUs).toBe(
      "[Risk Allocator] LONG NVDA 25 sh · Entry $196.40 · Stop $186.34 · Tgt $222.91 (2.6:1 R:R) · Risk 1% · Size [Hidden]",
    );
    expect(maskedUs).not.toContain("$4,910");
    expect(maskedUs).not.toContain("$251.50");

    const maskedHk = buildRiskAllocatorNoteSummary({
      topRow: makeAllocatedPositionRow({
        ticker: "0700.HK",
        spot: 520,
        stop: 495,
        target: 595,
        plannedRr: 3,
        boardLotSize: 100,
        lots: 1,
        shares: 100,
        notional: 52000,
        maxRisk: 2500,
      }),
      market: "hk",
      riskPct: 0.5,
      hideMoney: true,
    });
    expect(maskedHk).toBe(
      "[Risk Allocator] LONG 0700.HK 100 sh (1 lot) · Entry HK$520.00 · Stop HK$495.00 · Tgt HK$595.00 (3.0:1 R:R) · Risk 0.5% · Size [Hidden]",
    );
    expect(maskedHk).not.toContain("HK$52,000");
    expect(maskedHk).not.toContain("HK$2,500");

    // Extreme-length input caps cleanly to <= 200 chars with trailing ellipsis and zero newlines
    const overlong = buildRiskAllocatorNoteSummary({
      topRow: makeAllocatedPositionRow({
        ticker: `LONG\nTICKER_${"X".repeat(210)}`,
      }),
      market: "us",
      riskPct: 1,
    });
    expect(overlong.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(overlong.endsWith("…")).toBe(true);
    expect(overlong).not.toMatch(/[\r\n]/);
    expect(overlong.startsWith("[Risk Allocator] LONG ")).toBe(true);
  });

  it("hides allocator-save-note-btn cleanly when zero sized rows exist (missing levels, below 1 lot, or all unchecked)", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    // 1. Missing levels -> 0 sized rows -> hidden
    const missingRow: AllocatorWatchlistRow = {
      ticker: "MSFT",
      name: "Microsoft",
      signal: "BULLISH",
      conviction: 3,
      confidencePct: 70,
      leadCardId: null,
      cards: [],
    };
    const view1 = render(
      <PortfolioRiskAllocator rows={[missingRow]} market="us" />,
    );
    expect(
      screen.queryByTestId("allocator-save-note-btn"),
    ).not.toBeInTheDocument();
    view1.unmount();

    // 2. HKEX below-1-lot setup only -> 0 sized rows -> hidden
    const view2 = render(
      <PortfolioRiskAllocator rows={[makeHkBelowOneLotRow()]} market="hk" />,
    );
    expect(
      screen.queryByTestId("allocator-save-note-btn"),
    ).not.toBeInTheDocument();
    view2.unmount();

    // 3. Sized US row -> unchecking hides button; re-checking restores it
    render(<PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />);
    await screen.findByTestId("allocator-fx-equiv");
    expect(screen.getByTestId("allocator-save-note-btn")).toHaveTextContent(
      "Save NVDA Note",
    );

    fireEvent.click(screen.getByTestId("allocator-toggle-NVDA"));
    expect(
      screen.queryByTestId("allocator-save-note-btn"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("allocator-toggle-NVDA"));
    expect(screen.getByTestId("allocator-save-note-btn")).toHaveTextContent(
      "Save NVDA Note",
    );
  });

  it("saves top US pick note under topSizedRow.ticker, plays playDeskSound('complete'), flips to single-SVG emerald Saved NVDA (zero literal ✓), and reverts after 2000ms", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => false);

    try {
      render(
        <PortfolioRiskAllocator
          rows={[makeUsRow(), makeMsftRow()]}
          market="us"
        />,
      );
      await screen.findByTestId("allocator-fx-equiv");

      const saveBtn = screen.getByTestId("allocator-save-note-btn");
      expect(saveBtn).toHaveTextContent("Save NVDA Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.textContent).not.toContain("✓");

      vi.useFakeTimers();
      fireEvent.click(saveBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved NVDA");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(saveBtn.style.color).toBe("var(--al-green-fg)");

      const savedEntry = getTickerNote("NVDA");
      expect(savedEntry).not.toBeNull();
      expect(savedEntry!.ticker).toBe("NVDA");
      expect(savedEntry!.note).toBe(
        "[Risk Allocator] LONG NVDA 25 sh · Entry $200.00 · Stop $190.00 · Risk 1% (-$250) · Size $5,000",
      );
      expect(getTickerNote("MSFT")).toBeNull();

      // Still saved just before 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved NVDA");

      // Reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save NVDA Note");
      expect(saveBtn.style.backgroundColor).toBe("");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
    }
  });

  it("updates target ticker dynamically when Skip In-Book (N) filters out held names and saves HKEX .HK notes with board lots & HK$ levels", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    const view1 = render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    // Before Skip In-Book -> top pick is NVDA
    const saveBtn = screen.getByTestId("allocator-save-note-btn");
    expect(saveBtn).toHaveTextContent("Save NVDA Note");

    // Toggle Skip In-Book (1) ON -> NVDA excluded, top fresh sized pick becomes MSFT
    fireEvent.click(screen.getByTestId("allocator-skip-inbook-btn"));
    expect(saveBtn).toHaveTextContent("Save MSFT Note");

    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveTextContent("Saved MSFT");
    expect(getTickerNote("NVDA")).toBeNull();
    const msftNote = getTickerNote("MSFT");
    expect(msftNote).not.toBeNull();
    expect(msftNote!.note).toBe(
      "[Risk Allocator] LONG MSFT 10 sh · Entry $450.00 · Stop $425.00 · Risk 1% (-$250) · Size $4,500",
    );
    view1.unmount();

    // HKEX portfolio with target & R:R -> persists under 0700.HK with board lots & HK$ levels
    render(
      <PortfolioRiskAllocator
        rows={[makeHkRowWithTarget(), makeHkBabaRow()]}
        market="hk"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const hkSaveBtn = screen.getByTestId("allocator-save-note-btn");
    expect(hkSaveBtn).toHaveTextContent("Save 0700.HK Note");
    fireEvent.click(hkSaveBtn);
    expect(hkSaveBtn).toHaveTextContent("Saved 0700.HK");
    expect(hkSaveBtn.textContent).not.toContain("✓");
    expect(hkSaveBtn.querySelectorAll("svg")).toHaveLength(1);

    const hkNote = getTickerNote("0700.HK");
    expect(hkNote).not.toBeNull();
    expect(hkNote!.note).toBe(
      "[Risk Allocator] LONG 0700.HK 100 sh (1 lot) · Entry HK$520.00 · Stop HK$495.00 · Tgt HK$595.00 (3.0:1 R:R) · Risk 1% (-HK$2,500) · Size HK$52,000",
    );
  });

  it("respects active Hide $ privacy toggle when saving top pick note and restores raw dollars once Show $ is toggled off", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    render(<PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />);
    await screen.findByTestId("allocator-fx-equiv");

    // Enable Hide $ privacy mode -> save note omits notional & max-loss dollar totals
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("allocator-save-note-btn"));

    const maskedEntry = getTickerNote("NVDA");
    expect(maskedEntry).not.toBeNull();
    expect(maskedEntry!.note).toBe(
      "[Risk Allocator] LONG NVDA 25 sh · Entry $200.00 · Stop $190.00 · Risk 1% · Size [Hidden]",
    );
    expect(maskedEntry!.note).not.toContain("$5,000");
    expect(maskedEntry!.note).not.toContain("$250");

    // Disable Hide $ (Show $) -> saving again restores full notional & max-loss dollar figures
    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("allocator-save-note-btn"));

    const openEntry = getTickerNote("NVDA");
    expect(openEntry).not.toBeNull();
    expect(openEntry!.note).toBe(
      "[Risk Allocator] LONG NVDA 25 sh · Entry $200.00 · Stop $190.00 · Risk 1% (-$250) · Size $5,000",
    );
    expect(openEntry!.note).not.toContain("[Hidden]");
  });

  it("auto-resets Saved confirmation immediately when risk %, Hide $ privacy, or Skip In-Book filter changes", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 190,
      currency: "USD",
    });

    render(
      <PortfolioRiskAllocator
        rows={[makeUsRow(), makeMsftRow()]}
        market="us"
      />,
    );
    await screen.findByTestId("allocator-fx-equiv");

    const saveBtn = screen.getByTestId("allocator-save-note-btn");

    // 1. Risk preset change auto-resets via scoped key (zero useEffect setState)
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(saveBtn).toHaveTextContent("Saved NVDA");

    fireEvent.click(screen.getByTestId("allocator-risk-pct-2"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save NVDA Note");

    // 2. Privacy toggle auto-resets immediately
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");

    fireEvent.click(screen.getByTestId("allocator-privacy-toggle-btn"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save NVDA Note");

    // 3. Skip In-Book filter auto-resets immediately and targets MSFT
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");

    fireEvent.click(screen.getByTestId("allocator-skip-inbook-btn"));
    expect(saveBtn).toHaveAttribute("data-saved", "false");
    expect(saveBtn).toHaveTextContent("Save MSFT Note");
  });

  it("cleans up the 2000ms confirmation timeout on unmount and enforces zero .al-glass, zero backdrop-blur, print:hidden, mobile-safe layout, and adjacency to Copy Order Ticket", async () => {
    vi.mocked(api.fetchMarketFx).mockResolvedValue(MOCK_FX_RESPONSE);

    const componentPath = path.resolve(
      __dirname,
      "../components/PortfolioRiskAllocator.tsx",
    );
    const source = fs.readFileSync(componentPath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    let setTimeoutSpy: ReturnType<typeof vi.spyOn> | null = null;
    let clearTimeoutSpy: ReturnType<typeof vi.spyOn> | null = null;

    try {
      const { unmount, container } = render(
        <PortfolioRiskAllocator rows={[makeUsRow()]} market="us" />,
      );
      await screen.findByTestId("allocator-fx-equiv");

      const copyBtn = screen.getByTestId("allocator-copy-ticket-btn");
      const saveBtn = screen.getByTestId("allocator-save-note-btn");

      // Placed right beside Copy Order Ticket inside a mobile-safe flex-wrap container
      expect(saveBtn.parentElement).toBe(copyBtn.parentElement);
      expect(copyBtn.nextElementSibling).toBe(saveBtn);
      expect(saveBtn.parentElement?.className).toContain("flex-wrap");
      expect(saveBtn.parentElement?.className).toContain("min-w-0");
      expect(saveBtn.parentElement?.className).toContain("max-w-full");

      expect(saveBtn.className).toContain("al-chip-btn");
      expect(saveBtn.className).toContain("al-print-hide");
      expect(saveBtn.className).toContain("print:hidden");
      expect(saveBtn.className).toContain("min-w-0");
      expect(saveBtn.className).toContain("max-w-full");
      expect(saveBtn.className).toContain("shrink-0");
      expect(saveBtn.className).toContain("whitespace-nowrap");
      expect(saveBtn.className).not.toContain("al-glass");
      expect(saveBtn.className).not.toContain("backdrop-blur");
      expect(container.querySelector(".al-glass")).toBeNull();

      vi.useFakeTimers();
      const activeSetTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
      const activeClearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
      setTimeoutSpy = activeSetTimeoutSpy;
      clearTimeoutSpy = activeClearTimeoutSpy;

      fireEvent.click(saveBtn);
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.textContent).not.toContain("✓");

      const noteTimerCallIndex = activeSetTimeoutSpy.mock.calls.findIndex(
        (call) => call[1] === 2000,
      );
      expect(noteTimerCallIndex).toBeGreaterThanOrEqual(0);
      const noteTimerId =
        activeSetTimeoutSpy.mock.results[noteTimerCallIndex]?.value;
      expect(noteTimerId).toBeDefined();

      // Unmount before 2000ms -> exact 2000ms confirmation timeout is cleared cleanly
      unmount();
      expect(activeClearTimeoutSpy).toHaveBeenCalledWith(noteTimerId);

      act(() => {
        vi.advanceTimersByTime(5000);
      });
    } finally {
      setTimeoutSpy?.mockRestore();
      clearTimeoutSpy?.mockRestore();
      vi.useRealTimers();
    }
  });
});
