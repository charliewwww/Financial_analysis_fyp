/**
 * Unit & integration tests for Cycle 83 Track 83B:
 * - Underwater Position Recovery & Loss-Asymmetry Strip (`PortfolioRecoveryStrip.tsx`)
 * - 1-Click `Log Journal` Bridge inside `PortfolioCopilotPanel.tsx`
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearPortfolioCatalystCache } from "@/components/PortfolioCatalystRadar";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  buildUnderwaterRecoveryNoteSummary,
  buildUnderwaterRecoveryPlanMarkdown,
  computeHalveBreakevenPlan,
  computeUnderwaterRecoveryRows,
  DEFAULT_HALVE_BREAKEVEN_FRACTION,
  PortfolioRecoveryStrip,
  TRIM_ONE_THIRD_PAIN_FRACTION,
  type UnderwaterRecoveryRowInput,
} from "@/components/PortfolioRecoveryStrip";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/portfolio",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
}));

function makeCard(
  overrides: Partial<SignalCard> & {
    ticker: string;
    signal: Signal;
    spot?: number;
    support?: number;
    resistance?: number;
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, ...rest } = overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;

  return {
    id: 1,
    ticker,
    run_id: "run-83b",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
    key_risk: null,
    confidence: 0.85,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot: Object.keys(techRow).length > 1 ? [techRow] : [],
    created_at: "2026-12-23T00:00:00Z",
    status: "published",
    ...rest,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  resetPersonalRiskProfile();
  clearTradeJournal();
  clearTickerNotes();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 831,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 120,
        support: 112,
        resistance: 165,
      }),
      makeCard({
        id: 832,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 360,
        support: 340,
        resistance: 440,
      }),
      makeCard({
        id: 833,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 460,
        support: 430,
        resistance: 495,
      }),
    ],
    total: 3,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 1,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 360,
            change_1d_pct: -1.4,
            change_1w_pct: -3.2,
            volume: 11_000_000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: [],
          price: 120,
          change_1d_pct: -2.1,
          change_1w_pct: -5.4,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 460,
          change_1d_pct: 0.9,
          change_1w_pct: 2.0,
          volume: 15_000_000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-23T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T00:00:00Z",
    items: [
      {
        ticker: "NVDA",
        earnings_date: "2027-01-12",
        days_to_earnings: 20,
        is_earnings_estimate: true,
        eps_estimate_avg: 0.92,
        eps_estimate_low: 0.88,
        eps_estimate_high: 0.96,
        revenue_estimate_avg: 38_000_000_000,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "approaching",
      },
    ],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPortfolioCatalystCache();
  resetPersonalRiskProfile();
  clearTradeJournal();
  clearTickerNotes();
});

// ── 1. Pure Loss-Asymmetry Math (`computeUnderwaterRecoveryRows`) ────────────

describe("computeUnderwaterRecoveryRows", () => {
  it("computes exact loss-asymmetry math (-10% -> +11.1%, -20% -> +25.0%, -50% -> +100.0%), sorts deepest first, and filters green/noise rows", () => {
    const inputs: UnderwaterRecoveryRowInput[] = [
      // -10% drawdown -> needs +11.1%
      {
        ticker: "nvda",
        shares: 20,
        avgCost: 100,
        spotPrice: 90,
        currency: "USD",
      },
      // -50% drawdown -> needs +100.0% (deepest, must sort 1st)
      {
        ticker: "0700.HK",
        shares: 200,
        avgCost: 400,
        spotPrice: 200,
        currency: "HKD",
      },
      // -20% drawdown -> needs +25.0% (must sort 2nd)
      {
        ticker: "AAPL",
        shares: 10,
        avgCost: 200,
        spotPrice: 160,
        currency: "USD",
      },
      // Green holding -> excluded
      {
        ticker: "MSFT",
        shares: 10,
        avgCost: 400,
        spotPrice: 440,
        currency: "USD",
      },
      // Breakeven holding -> excluded
      {
        ticker: "AVGO",
        shares: 15,
        avgCost: 180,
        spotPrice: 180,
        currency: "USD",
      },
      // Rounding noise (-0.05% underwater, shallower than -0.1%) -> excluded
      {
        ticker: "META",
        shares: 5,
        avgCost: 100,
        spotPrice: 99.95,
        currency: "USD",
      },
      // Invalid zero spotPrice -> excluded
      {
        ticker: "TSLA",
        shares: 5,
        avgCost: 250,
        spotPrice: 0,
        currency: "USD",
      },
    ];

    const result = computeUnderwaterRecoveryRows(inputs);

    expect(result).toHaveLength(3);
    expect(result.map((r) => r.ticker)).toEqual(["0700.HK", "AAPL", "NVDA"]);

    // -50% -> +100.0%, gap HK$40,000
    expect(result[0]).toMatchObject({
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      drawdownPct: -50,
      requiredRallyPct: 100,
      gapToBreakevenLocal: 40_000,
    });

    // -20% -> +25.0%, gap $400
    expect(result[1]).toMatchObject({
      ticker: "AAPL",
      currency: "USD",
      currencyPrefix: "$",
      drawdownPct: -20,
      requiredRallyPct: 25,
      gapToBreakevenLocal: 400,
    });

    // -10% -> +11.1%, gap $200
    expect(result[2]).toMatchObject({
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      drawdownPct: -10,
      requiredRallyPct: 11.1,
      gapToBreakevenLocal: 200,
    });
  });

  it("includes holdings right at the -0.1% boundary and returns an empty array when all positions are green or breakeven", () => {
    const boundary = computeUnderwaterRecoveryRows([
      {
        ticker: "NVDA",
        shares: 10,
        avgCost: 100,
        spotPrice: 99.9,
        currency: "USD",
      },
    ]);
    expect(boundary).toHaveLength(1);
    expect(boundary[0].drawdownPct).toBe(-0.1);
    expect(boundary[0].requiredRallyPct).toBe(0.1);

    const allGreen = computeUnderwaterRecoveryRows([
      {
        ticker: "NVDA",
        shares: 15,
        avgCost: 120,
        spotPrice: 150,
        currency: "USD",
      },
      {
        ticker: "0700.HK",
        shares: 200,
        avgCost: 350,
        spotPrice: 350,
        currency: "HKD",
      },
    ]);
    expect(allGreen).toEqual([]);
  });
});

// ── 2. Standalone PortfolioRecoveryStrip Component Tests ─────────────────────

describe("PortfolioRecoveryStrip component", () => {
  it("returns null when all positions are green or at breakeven", () => {
    const { container } = render(
      <PortfolioRecoveryStrip
        rows={[
          {
            ticker: "NVDA",
            shares: 15,
            avgCost: 130,
            spotPrice: 150,
            currency: "USD",
          },
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 350,
            spotPrice: 350,
            currency: "HKD",
          },
        ]}
      />,
    );

    expect(container.firstChild).toBeNull();
    expect(
      screen.queryByTestId("portfolio-recovery-strip"),
    ).not.toBeInTheDocument();
  });

  it("renders solid Light/Dark surface (zero al-glass, print:hidden), exact eyebrow & educational anchor, deepest-first rows, Plan link, and Avg-Down Sim callback + smooth scroll + tick sound", () => {
    const onJumpToRebalance = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const scrollIntoViewMock = vi.fn();

    render(
      <div>
        <PortfolioRecoveryStrip
          rows={[
            {
              ticker: "NVDA",
              shares: 20,
              avgCost: 100,
              spotPrice: 88, // -12.0% -> Needs +13.6%, gap $240
              currency: "USD",
            },
            {
              ticker: "0700.HK",
              shares: 200,
              avgCost: 400,
              spotPrice: 320, // -20.0% -> Needs +25.0%, gap HK$16,000
              currency: "HKD",
            },
            {
              ticker: "MSFT",
              shares: 10,
              avgCost: 420,
              spotPrice: 460, // green -> omitted
              currency: "USD",
            },
          ]}
          onJumpToRebalance={onJumpToRebalance}
        />
        <div id="portfolio-rebalance-card" />
      </div>,
    );

    const rebalanceAnchor = document.getElementById("portfolio-rebalance-card");
    expect(rebalanceAnchor).not.toBeNull();
    rebalanceAnchor!.scrollIntoView = scrollIntoViewMock;

    const strip = screen.getByTestId("portfolio-recovery-strip");
    expect(strip).toBeInTheDocument();

    // Critical CI invariants: solid opaque Light/Dark surface, ZERO .al-glass, ZERO backdrop-blur, print:hidden, mobile-safe
    expect(strip.className).toContain("al-magnetic-card");
    expect(strip.className).toContain("print:hidden");
    expect(strip.className).toContain("bg-white");
    expect(strip.className).toContain("dark:bg-[#161e2e]");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(strip.className).not.toContain("al-glass");
    expect(strip.className).not.toContain("backdrop-blur");
    expect(strip.querySelector(".al-glass")).toBeNull();
    expect(strip.innerHTML).not.toContain("al-glass");

    // Exact eyebrow & educational anchor
    expect(strip).toHaveTextContent(
      "LOSS ASYMMETRY · UNDERWATER BREAK-EVEN RECOVERY",
    );
    expect(strip).toHaveTextContent(
      "-10% needs +11.1% · -20% needs +25.0% · -33% needs +50.0% — honoring hard stops protects compounding.",
    );

    // Deepest underwater first: 0700.HK (-20.0%) before NVDA (-12.0%); green MSFT excluded
    const renderedRows = strip.querySelectorAll('[data-testid^="recovery-row-"]');
    expect(Array.from(renderedRows).map((el) => el.getAttribute("data-testid"))).toEqual([
      "recovery-row-0700.HK",
      "recovery-row-NVDA",
    ]);
    expect(screen.queryByTestId("recovery-row-MSFT")).not.toBeInTheDocument();

    // Verify 0700.HK recovery numbers & HK$ gap
    expect(screen.getByTestId("recovery-drawdown-0700.HK")).toHaveTextContent(
      "-20.0%",
    );
    expect(screen.getByTestId("recovery-needed-0700.HK")).toHaveTextContent(
      "Needs +25.0%",
    );
    expect(screen.getByTestId("recovery-gap-0700.HK")).toHaveTextContent(
      "HK$16,000",
    );

    // Verify NVDA recovery numbers, $ gap, and Plan -> link
    expect(screen.getByTestId("recovery-drawdown-NVDA")).toHaveTextContent(
      "-12.0%",
    );
    expect(screen.getByTestId("recovery-needed-NVDA")).toHaveTextContent(
      "Needs +13.6%",
    );
    expect(screen.getByTestId("recovery-gap-NVDA")).toHaveTextContent("$240");
    expect(screen.getByTestId("recovery-plan-NVDA")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );

    // Click Avg-Down Sim -> plays tick, invokes callback, and smoothly scrolls to #portfolio-rebalance-card
    fireEvent.click(screen.getByTestId("recovery-avg-down-NVDA"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(onJumpToRebalance).toHaveBeenCalledTimes(1);
    expect(onJumpToRebalance).toHaveBeenCalledWith("NVDA");
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
  });
});

// ── 3. Integration Inside PortfolioCopilotPanel (Recovery Strip + Log Journal)

describe("PortfolioRecoveryStrip & Log Journal integration inside PortfolioCopilotPanel", () => {
  it("mounts PortfolioRecoveryStrip between PortfolioExposureCard and PortfolioCatalystRadar when underwater holdings exist, wires #portfolio-rebalance-card smooth scroll, and hides when all holdings are green", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const scrollIntoViewMock = vi.fn();

    act(() => {
      // NVDA underwater: avg $150 vs live spot $120 -> -20.0% -> Needs +25.0%
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 150,
        currency: "USD",
        note: "Core AI compute cycle",
      });
      // 0700.HK underwater: avg HK$400 vs live spot HK$360 -> -10.0% -> Needs +11.1%
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 400,
        currency: "HKD",
      });
      // MSFT green: avg $420 vs live spot $460
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 10,
        avgCost: 420,
        currency: "USD",
      });
      setPortfolioIdleCash({ idleCashUsd: 10_000, idleCashHkd: 80_000 });
    });

    render(<PortfolioCopilotPanel />);

    // Default Holdings tab shows PortfolioExposureCard cleanly without secondary modules stacked
    expect(await screen.findByTestId("portfolio-exposure-card")).toBeInTheDocument();
    expect(screen.queryByTestId("portfolio-recovery-strip")).not.toBeInTheDocument();

    // Switch to Risk & Stress tab -> Sector Balance -> Recovery Strip -> Stress Simulator
    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));
    const sectorStrip = await screen.findByTestId("portfolio-sector-balance-strip");
    const recoveryStrip = await screen.findByTestId("portfolio-recovery-strip");
    const stressSim = await screen.findByTestId("portfolio-stress-simulator");

    expect(
      sectorStrip.compareDocumentPosition(recoveryStrip) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      recoveryStrip.compareDocumentPosition(stressSim) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId("recovery-needed-NVDA")).toHaveTextContent(
        "Needs +25.0%",
      );
      expect(screen.getByTestId("recovery-needed-0700.HK")).toHaveTextContent(
        "Needs +11.1%",
      );
    });
    expect(screen.queryByTestId("recovery-row-MSFT")).not.toBeInTheDocument();

    // Clicking Avg-Down Sim auto-switches to Rebalance & DCA tab and smooth-scrolls #portfolio-rebalance-card
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;
    try {
      fireEvent.click(screen.getByTestId("recovery-avg-down-NVDA"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const rebalanceWrapper = document.getElementById(
        "portfolio-rebalance-card",
      );
      expect(rebalanceWrapper).not.toBeNull();
      expect(rebalanceWrapper!.className).toContain("scroll-mt-24");
      expect(
        screen.getByTestId("portfolio-tab-rebalance"),
      ).toHaveAttribute("aria-selected", "true");
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView;
    }

    // Zero .al-glass anywhere in PortfolioCopilotPanel
    expect(
      screen.getByTestId("portfolio-copilot-panel").querySelector(".al-glass"),
    ).toBeNull();

    // Return to Risk & Stress tab and turn all holdings green -> PortfolioRecoveryStrip hides cleanly!
    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 110,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 340,
        currency: "HKD",
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId("portfolio-recovery-strip"),
      ).not.toBeInTheDocument();
    });
  });

  it("logs holdings directly into trade-journal-store as open LONG entries via desktop & mobile Log Journal buttons, plays complete sound, flips to emerald Logged / In Journal, and shows muted In Journal for active entries", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    // Pre-seed MSFT as an active "planned" journal entry, and 0700.HK as a closed "hit_target" entry
    act(() => {
      addTradeJournalEntry({
        ticker: "MSFT",
        currencyPrefix: "$",
        direction: "LONG",
        stance: "NEUTRAL",
        entryPrice: 430,
        stopPrice: 405,
        shares: 10,
        notional: 4300,
        riskAmount: 250,
        riskPct: 1,
        note: "Pre-existing planned setup",
        status: "planned",
      });
      addTradeJournalEntry({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 320,
        stopPrice: 300,
        shares: 100,
        notional: 32000,
        riskAmount: 2000,
        riskPct: 1,
        note: "Earlier closed winner",
        status: "hit_target",
      });

      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 136.5,
        currency: "USD",
        note: "AI infrastructure capex leader",
      });
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 380,
        currency: "HKD",
      });
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 10,
        avgCost: 420,
        currency: "USD",
      });
    });

    render(<PortfolioCopilotPanel />);

    // Wait for live signal stops to hydrate (NVDA support 112, 0700.HK support 340)
    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toHaveTextContent(
        "Stop $112.00",
      );
    });

    // MSFT already has an active "planned" entry -> shows calm muted "In Journal" link to /profile#trade-journal
    const msftJournalEl = screen.getByTestId("portfolio-log-journal-MSFT");
    expect(msftJournalEl.tagName).toBe("A");
    expect(msftJournalEl).toHaveAttribute("href", "/profile#trade-journal");
    expect(msftJournalEl).toHaveTextContent("In Journal");
    expect(msftJournalEl.className).toContain("print:hidden");

    // NVDA has no active entry -> renders compact "Log Journal" button with print:hidden
    const nvdaLogBtn = screen.getByTestId("portfolio-log-journal-NVDA");
    expect(nvdaLogBtn.tagName).toBe("BUTTON");
    expect(nvdaLogBtn).toHaveTextContent("Log Journal");
    expect(nvdaLogBtn.className).toContain("print:hidden");

    // Click desktop Log Journal on NVDA -> persists "open" LONG entry, plays "complete", flips immediately to emerald Logged / In Journal!
    fireEvent.click(nvdaLogBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const entriesAfterNvda = readTradeJournal();
    const nvdaEntry = entriesAfterNvda.find(
      (entry) => entry.ticker === "NVDA" && entry.status === "open",
    );
    expect(nvdaEntry).toBeDefined();
    expect(nvdaEntry).toMatchObject({
      ticker: "NVDA",
      status: "open",
      direction: "LONG",
      entryPrice: 136.5,
      shares: 15,
      stopPrice: 112,
      currencyPrefix: "$",
      note: "AI infrastructure capex leader",
    });

    const nvdaLoggedLink = screen.getByTestId("portfolio-log-journal-NVDA");
    expect(nvdaLoggedLink.tagName).toBe("A");
    expect(nvdaLoggedLink).toHaveAttribute("href", "/profile#trade-journal");
    expect(nvdaLoggedLink).toHaveTextContent("✓ Logged");
    expect(nvdaLoggedLink).toHaveTextContent("In Journal");
    expect(nvdaLoggedLink.style.backgroundColor).toBe("var(--al-green-bg)");

    // 0700.HK only had a closed "hit_target" entry -> mobile button is still "Log Journal" and persists HK$ open entry with fallback note!
    const tencentMobileBtn = screen.getByTestId(
      "portfolio-mobile-log-journal-0700.HK",
    );
    expect(tencentMobileBtn.tagName).toBe("BUTTON");
    expect(tencentMobileBtn).toHaveTextContent("Log Journal");
    expect(tencentMobileBtn.className).toContain("print:hidden");

    soundSpy.mockClear();
    fireEvent.click(tencentMobileBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const tencentEntry = readTradeJournal().find(
      (entry) => entry.ticker === "0700.HK" && entry.status === "open",
    );
    expect(tencentEntry).toBeDefined();
    expect(tencentEntry).toMatchObject({
      ticker: "0700.HK",
      status: "open",
      direction: "LONG",
      entryPrice: 380,
      shares: 200,
      stopPrice: 340,
      currencyPrefix: "HK$",
      note: "Logged from Portfolio Co-Pilot",
    });

    const tencentMobileLoggedLink = screen.getByTestId(
      "portfolio-mobile-log-journal-0700.HK",
    );
    expect(tencentMobileLoggedLink.tagName).toBe("A");
    expect(tencentMobileLoggedLink).toHaveAttribute(
      "href",
      "/profile#trade-journal",
    );
    expect(tencentMobileLoggedLink).toHaveTextContent("In Journal");
  });

  it("auto-focuses PortfolioRebalanceCard to the clicked underwater holding in Add (Average In) mode with live shares and temporary gold highlight when clicking Avg-Down Sim", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const scrollIntoViewMock = vi.fn();

    act(() => {
      // NVDA underwater: avg $150 vs live spot $120 (-20%)
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 150,
        currency: "USD",
      });
      // 0700.HK underwater: avg HK$400 vs live spot HK$360 (-10%)
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 400,
        currency: "HKD",
      });
      // MSFT green: avg $420 vs live spot $460
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 10,
        avgCost: 420,
        currency: "USD",
      });
      // HK$160,000 idle cash -> +25% cash = HK$40,000 -> 100 sh (1 HKEX lot) @ HK$360
      setPortfolioIdleCash({ idleCashUsd: 10_000, idleCashHkd: 160_000 });
    });

    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-0700.HK")).toHaveTextContent(
        "HK$360.00",
      );
    });

    // Switch to Risk & Stress tab to inspect underwater 0700.HK recovery row
    fireEvent.click(screen.getByTestId("portfolio-tab-risk"));
    await waitFor(() => {
      expect(screen.getByTestId("recovery-needed-0700.HK")).toHaveTextContent(
        "Needs +11.1%",
      );
    });

    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;
    soundSpy.mockClear();
    try {
      fireEvent.click(screen.getByTestId("recovery-avg-down-0700.HK"));

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(
        screen.getByTestId("portfolio-tab-rebalance"),
      ).toHaveAttribute("aria-selected", "true");
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView;
    }

    // PortfolioRebalanceCard immediately selects 0700.HK, switches to Add (Average In), populates 1 board lot (100 sh), and highlights with brushed-gold ring
    expect(screen.getByTestId("rebalance-holding-0700.HK")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-mode-add")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-mode-trim")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(100);

    const rebalanceCard = screen.getByTestId("portfolio-rebalance-card");
    expect(rebalanceCard.className).toContain("ring-2");
    expect(rebalanceCard.className).toContain("ring-[var(--al-gold)]/55");

    // Highlight ring auto-clears cleanly after 1.2s
    await waitFor(
      () => {
        expect(
          screen.getByTestId("portfolio-rebalance-card").className,
        ).not.toContain("ring-[var(--al-gold)]/55");
      },
      { timeout: 2500 },
    );
  });

  it("auto-focuses PortfolioRebalanceCard to the top overweight holding in Trim (Lock Profit) mode when clicking Trim Sim inside PortfolioExposureCard", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const scrollIntoViewMock = vi.fn();

    act(() => {
      // MSFT: 100 sh @ $460 spot = $46,000 (~69% of total equity -> strictly > 30% single-name cap!)
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 100,
        avgCost: 420,
        currency: "USD",
      });
      // NVDA: 50 sh @ $120 spot = $6,000 (~9% weight)
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 50,
        avgCost: 150,
        currency: "USD",
      });
      // 0700.HK: 100 sh @ HK$360 spot = HK$36,000 (~$4,627, ~7% weight)
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 100,
        avgCost: 350,
        currency: "HKD",
      });
      setPortfolioIdleCash({ idleCashUsd: 10_000, idleCashHkd: 0 });
    });

    render(<PortfolioCopilotPanel />);

    // Wait for live quotes and >30% concentration warning on MSFT
    const trimSimBtn = await screen.findByTestId("exposure-trim-sim-btn");
    await waitFor(() => {
      expect(
        screen.getByTestId("exposure-concentration-warning"),
      ).toHaveTextContent("MSFT");
    });

    expect(trimSimBtn).toHaveTextContent("Trim Sim →");
    expect(trimSimBtn.className).toContain("print:hidden");
    expect(
      screen.getByTestId("portfolio-exposure-card").querySelector(".al-glass"),
    ).toBeNull();

    const origScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoViewMock;
    soundSpy.mockClear();
    try {
      fireEvent.click(trimSimBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(
        screen.getByTestId("portfolio-tab-rebalance"),
      ).toHaveAttribute("aria-selected", "true");
      expect(scrollIntoViewMock).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView;
    }

    // PortfolioRebalanceCard immediately selects overweight MSFT, switches to Trim (Lock Profit), populates 25% trim (25 sh), and highlights with gold ring
    expect(screen.getByTestId("rebalance-holding-MSFT")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-mode-trim")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("rebalance-mode-add")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("rebalance-shares-input")).toHaveValue(25);

    const rebalanceCard = screen.getByTestId("portfolio-rebalance-card");
    expect(rebalanceCard.className).toContain("ring-2");
    expect(rebalanceCard.className).toContain("ring-[var(--al-gold)]/55");

    // Highlight ring auto-clears cleanly after 1.2s
    await waitFor(
      () => {
        expect(
          screen.getByTestId("portfolio-rebalance-card").className,
        ).not.toContain("ring-[var(--al-gold)]/55");
      },
      { timeout: 2500 },
    );
  });
});

// ── 4. Cycle 102C: Halve-Breakeven Average-Down Math & Copy Recovery Plan ───

describe("Cycle 102C: computeHalveBreakevenPlan & buildUnderwaterRecoveryPlanMarkdown", () => {
  it("computes exact US whole-share math for Halve-Breakeven (0.5) and arbitrary Trim-1/3-Pain (0.67) target reductions", () => {
    // US NVDA underwater -20% (avg $150 vs spot $120 -> needs +25.0% rally)
    const halveUs = computeHalveBreakevenPlan({
      shares: 20,
      avgCost: 150,
      spotPrice: 120,
      boardLotSize: null,
    });
    expect(halveUs).toEqual({
      currentGainNeededPct: 25,
      targetGainFraction: 0.5,
      targetAvgCost: 135,
      rawAddShares: 20,
      boardLotSize: null,
      addBoardLots: null,
      addShares: 20,
      extraCapitalRequired: 2400,
      currentMarketValue: 2400,
      currentCostBasis: 3000,
      exposureMultiplierAdded: 1,
      doublesExposure: true,
      totalSharesAfter: 40,
      newBlendedAvgCost: 135,
      newGainNeededPct: 12.5,
    });

    // Arbitrary targetGainFraction = 0.67 (Trim ~1/3 of required rebound pain)
    const trimThirdUs = computeHalveBreakevenPlan({
      shares: 100,
      avgCost: 100,
      spotPrice: 80,
      boardLotSize: null,
      targetGainFraction: TRIM_ONE_THIRD_PAIN_FRACTION,
    });
    expect(trimThirdUs).toMatchObject({
      currentGainNeededPct: 25,
      targetGainFraction: 0.67,
      targetAvgCost: 93.4,
      rawAddShares: 49.25,
      boardLotSize: null,
      addBoardLots: null,
      addShares: 50,
      extraCapitalRequired: 4000,
      exposureMultiplierAdded: 0.5,
      doublesExposure: false,
      totalSharesAfter: 150,
      newBlendedAvgCost: 93.33,
      newGainNeededPct: 16.7,
    });
  });

  it("snaps HKEX positions cleanly to board lots (exact multiples & minimum 1-lot floor)", () => {
    // 0700.HK: 200 sh (2 lots of 100), avg HK$400, spot HK$320 -> +200 sh (2 lots), +HK$64,000, avg HK$360.00 (+12.5%)
    const tencent = computeHalveBreakevenPlan({
      shares: 200,
      avgCost: 400,
      spotPrice: 320,
      boardLotSize: 100,
    });
    expect(tencent).toMatchObject({
      currentGainNeededPct: 25,
      boardLotSize: 100,
      addBoardLots: 2,
      addShares: 200,
      extraCapitalRequired: 64_000,
      totalSharesAfter: 400,
      newBlendedAvgCost: 360,
      newGainNeededPct: 12.5,
      doublesExposure: true,
    });

    // 0005.HK: 400 sh/lot, odd-lot 200 sh held -> minimum 1 lot = 400 sh added -> avg drops below exact half!
    const hsbcMinOneLot = computeHalveBreakevenPlan({
      shares: 200,
      avgCost: 75,
      spotPrice: 60,
      boardLotSize: 400,
    });
    expect(hsbcMinOneLot).toMatchObject({
      boardLotSize: 400,
      addBoardLots: 1,
      addShares: 400,
      extraCapitalRequired: 24_000,
      totalSharesAfter: 600,
      newBlendedAvgCost: 65,
      newGainNeededPct: 8.3,
      exposureMultiplierAdded: 2,
      doublesExposure: true,
    });

    // 1299.HK: 200 sh/lot, 250 odd shares -> raw 250 sh snaps up cleanly to 2 lots (400 sh)
    const aiaSnapUp = computeHalveBreakevenPlan({
      shares: 250,
      avgCost: 80,
      spotPrice: 64,
      boardLotSize: 200,
    });
    expect(aiaSnapUp).toMatchObject({
      boardLotSize: 200,
      addBoardLots: 2,
      addShares: 400,
      extraCapitalRequired: 25_600,
      totalSharesAfter: 650,
      newBlendedAvgCost: 70.15,
      newGainNeededPct: 9.6,
    });
  });

  it("returns null cleanly for non-underwater or invalid inputs", () => {
    // Green position (spot > avg)
    expect(
      computeHalveBreakevenPlan({ shares: 10, avgCost: 100, spotPrice: 120 }),
    ).toBeNull();
    // Exact breakeven (spot === avg)
    expect(
      computeHalveBreakevenPlan({ shares: 10, avgCost: 100, spotPrice: 100 }),
    ).toBeNull();
    // Zero / negative shares, spot, or avgCost
    expect(
      computeHalveBreakevenPlan({ shares: 0, avgCost: 100, spotPrice: 80 }),
    ).toBeNull();
    expect(
      computeHalveBreakevenPlan({ shares: -5, avgCost: 100, spotPrice: 80 }),
    ).toBeNull();
    expect(
      computeHalveBreakevenPlan({ shares: 10, avgCost: 100, spotPrice: 0 }),
    ).toBeNull();
    expect(
      computeHalveBreakevenPlan({ shares: 10, avgCost: Number.NaN, spotPrice: 80 }),
    ).toBeNull();
    // Invalid boardLotSize or out-of-range targetGainFraction
    expect(
      computeHalveBreakevenPlan({
        shares: 100,
        avgCost: 100,
        spotPrice: 80,
        boardLotSize: -100,
      }),
    ).toBeNull();
    expect(
      computeHalveBreakevenPlan({
        shares: 100,
        avgCost: 100,
        spotPrice: 80,
        targetGainFraction: 1,
      }),
    ).toBeNull();
    expect(
      computeHalveBreakevenPlan({
        shares: 100,
        avgCost: 100,
        spotPrice: 80,
        targetGainFraction: 0,
      }),
    ).toBeNull();
  });

  it("builds crisp # MarketPulse Underwater Recovery & Loss-Asymmetry Plan Markdown with drawdown, rebound, hard-stop status, and Halve-Breakeven math", () => {
    const markdown = buildUnderwaterRecoveryPlanMarkdown(
      [
        {
          ticker: "0700.HK",
          shares: 200,
          avgCost: 400,
          spotPrice: 320,
          currency: "HKD",
          hasHardStop: false,
        },
        {
          ticker: "NVDA",
          shares: 20,
          avgCost: 100,
          spotPrice: 88,
          currency: "USD",
          stopPrice: 82,
          hasHardStop: true,
        },
        {
          ticker: "MSFT",
          shares: 10,
          avgCost: 400,
          spotPrice: 450,
          currency: "USD",
        },
      ],
      "HKD",
    );

    expect(markdown).toContain(
      "# MarketPulse Underwater Recovery & Loss-Asymmetry Plan",
    );
    expect(markdown).toContain("**Display Currency:** HKD");
    expect(markdown).toContain("**Underwater Positions:** 2");
    expect(markdown).toContain("**Hard-Stop Coverage:** 1/2 armed");
    expect(markdown).toContain(
      "| 0700.HK | HKEX | HK$320.00 / HK$400.00 | -20.0% | +25.0% | Unstopped (Caution) | +200 sh (2 lots · 100/lot) | +HK$64,000 | HK$360.00 (+12.5%) |",
    );
    expect(markdown).toContain(
      "| NVDA | US | $88.00 / $100.00 | -12.0% | +13.6% | Armed ($82.00) | +20 sh | +$1,760 | $94.00 (+6.8%) |",
    );
    expect(markdown).toContain(
      "Averaging down doubles exposure on unstopped position(s): 0700.HK",
    );
    // Green holding MSFT must not appear in recovery brief
    expect(markdown).not.toContain("MSFT");

    // Empty / all-green fallback stays clean
    const emptyBrief = buildUnderwaterRecoveryPlanMarkdown([], "USD");
    expect(emptyBrief).toContain(
      "# MarketPulse Underwater Recovery & Loss-Asymmetry Plan",
    );
    expect(emptyBrief).toContain("**Display Currency:** USD");
    expect(emptyBrief).toContain("0 — no underwater holdings");
  });
});

describe("Cycle 102C: PortfolioRecoveryStrip Halve-Breakeven UI, Copy Plan & Zero .al-glass", () => {
  it("renders inline recovery-avgdown-math-* per underwater holding, displays amber caution only on unstopped doubling exposure, and updates live when toggling Trim 1/3 Pain", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRecoveryStrip
        rows={[
          {
            // Unstopped HKEX position -> amber 2x exposure caution shown in Halve mode
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320,
            currency: "HKD",
          },
          {
            // Stopped US position -> calm card surface, no unstopped caution
            ticker: "NVDA",
            shares: 20,
            avgCost: 150,
            spotPrice: 120,
            currency: "USD",
            stopPrice: 112,
          },
          {
            // Unstopped US position -> caution in Halve mode (2x exposure), clears in Trim 1/3 mode (0.5x exposure!)
            ticker: "AAPL",
            shares: 100,
            avgCost: 100,
            spotPrice: 80,
            currency: "USD",
          },
        ]}
      />,
    );

    const tencentMath = screen.getByTestId("recovery-avgdown-math-0700.HK");
    expect(tencentMath).toHaveTextContent(
      "Halve rebound (+12.5%): +200 sh (2 lots) · +HK$64,000 → avg HK$360.00",
    );
    expect(tencentMath.className).toContain("font-mono");
    expect(tencentMath.className).toContain("tabular-nums");
    expect(tencentMath.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(
      screen.getByTestId("recovery-avgdown-caution-0700.HK"),
    ).toHaveTextContent("2× exposure on unstopped position");

    const nvdaMath = screen.getByTestId("recovery-avgdown-math-NVDA");
    expect(nvdaMath).toHaveTextContent(
      "Halve rebound (+12.5%): +20 sh · +$2,400 → avg $135.00",
    );
    expect(
      screen.queryByTestId("recovery-avgdown-caution-NVDA"),
    ).not.toBeInTheDocument();

    const aaplMath = screen.getByTestId("recovery-avgdown-math-AAPL");
    expect(aaplMath).toHaveTextContent(
      "Halve rebound (+12.5%): +100 sh · +$8,000 → avg $90.00",
    );
    expect(
      screen.getByTestId("recovery-avgdown-caution-AAPL"),
    ).toBeInTheDocument();

    // Switch target to Trim 1/3 Pain -> plays tick, updates math live, and clears 2x caution for AAPL (adds 0.5x)
    fireEvent.click(screen.getByTestId("recovery-target-trim-third"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("recovery-target-trim-third")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("recovery-avgdown-math-AAPL")).toHaveTextContent(
      "Trim 1/3 rebound (+16.7%): +50 sh · +$4,000 → avg $93.33",
    );
    expect(
      screen.queryByTestId("recovery-avgdown-caution-AAPL"),
    ).not.toBeInTheDocument();

    // Arming a live stop alert in level-alerts-store also clears 0700.HK's unstopped caution immediately
    fireEvent.click(screen.getByTestId("recovery-target-halve"));
    expect(
      screen.getByTestId("recovery-avgdown-caution-0700.HK"),
    ).toBeInTheDocument();
    act(() => {
      upsertSingleLevelAlert({
        id: "stop-0700-test",
        ticker: "0700.HK",
        kind: "stop",
        label: "Hard Stop",
        price: 300,
        direction: "below",
        currencyPrefix: "HK$",
      });
    });
    expect(
      screen.queryByTestId("recovery-avgdown-caution-0700.HK"),
    ).not.toBeInTheDocument();
  });

  it("copies Markdown recovery brief via recovery-copy-plan-btn (print:hidden), plays tick, shows single-check Copied Plan without literal checkmark for 2s, and cleans up timeout on unmount", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    const { unmount } = render(
      <PortfolioRecoveryStrip
        displayCurrency="HKD"
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320,
            currency: "HKD",
          },
          {
            ticker: "NVDA",
            shares: 20,
            avgCost: 150,
            spotPrice: 120,
            currency: "USD",
            stopPrice: 112,
          },
        ]}
      />,
    );

    const copyBtn = screen.getByTestId("recovery-copy-plan-btn");
    expect(copyBtn).toHaveTextContent("Copy Recovery Plan");
    expect(copyBtn.className).toContain("print:hidden");

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedMarkdown).toContain(
        "# MarketPulse Underwater Recovery & Loss-Asymmetry Plan",
      );
      expect(copiedMarkdown).toContain("0700.HK");
      expect(copiedMarkdown).toContain("+200 sh (2 lots · 100/lot)");
      expect(copiedMarkdown).toContain("NVDA");
      expect(copiedMarkdown).toContain("Armed ($112.00)");

      // Single-check emerald Copied Plan confirmation — ZERO literal "✓"!
      expect(copyBtn).toHaveTextContent("Copied Plan");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Remains Copied Plan just before 2s
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("Copied Plan");

      // Reverts cleanly after 2s
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Recovery Plan");

      // Re-click and unmount before 2s -> pending timeout cleared safely
      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copied Plan");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces zero .al-glass, zero duplicate checkmarks, and mobile-safe wrap guards in PortfolioRecoveryStrip source & DOM", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/PortfolioRecoveryStrip.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("✓");

    const { container } = render(
      <PortfolioRecoveryStrip
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320,
            currency: "HKD",
          },
        ]}
      />,
    );

    const strip = screen.getByTestId("portfolio-recovery-strip");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.className).toContain("min-w-0");
    expect(strip.className).toContain("max-w-full");
    expect(
      screen.getByTestId("recovery-avgdown-math-0700.HK").className,
    ).toContain("min-w-0");
    expect(
      screen.getByTestId("recovery-avgdown-math-0700.HK").className,
    ).toContain("max-w-full");
  });
});

// ── 5. Cycle 120A: Hide $ Privacy Mask & Per-Row Save to Note ───────────────

describe("Cycle 120A: Hide $ Privacy Mask & Per-Row Save to Note", () => {
  it("toggles Hide $ privacy mask with brushed-gold active state and tick sound, masking dollar gaps and extra capital with bullets while preserving %, prices, and share/lot counts", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRecoveryStrip
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320, // -20.0%, needs +25.0%, gap HK$16,000, halve add +200 sh (2 lots) +HK$64,000 -> avg HK$360.00
            currency: "HKD",
          },
          {
            ticker: "NVDA",
            shares: 20,
            avgCost: 150,
            spotPrice: 120, // -20.0%, needs +25.0%, gap $600, halve add +20 sh +$2,400 -> avg $135.00
            currency: "USD",
            stopPrice: 112,
          },
        ]}
      />,
    );

    const privacyBtn = screen.getByTestId("recovery-privacy-toggle-btn");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-active", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn.className).toContain("al-print-hide");
    expect(privacyBtn.className).toContain("print:hidden");
    expect(privacyBtn.className).toContain("border-[var(--al-outline)]");
    expect(privacyBtn.className).toContain("bg-slate-50");
    expect(privacyBtn.className).toContain("dark:bg-[#1e293b]");

    // Initially visible dollar totals
    expect(screen.getByTestId("recovery-gap-0700.HK")).toHaveTextContent(
      "HK$16,000 to break even",
    );
    expect(screen.getByTestId("recovery-gap-NVDA")).toHaveTextContent(
      "$600 to break even",
    );
    expect(
      screen.getByTestId("recovery-avgdown-math-0700.HK"),
    ).toHaveTextContent("+HK$64,000");
    expect(screen.getByTestId("recovery-avgdown-math-NVDA")).toHaveTextContent(
      "+$2,400",
    );

    // Enable privacy mask -> fires tick, applies brushed-gold active styling, masks only dollar totals
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-active", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

    // Dollar gaps masked cleanly
    expect(screen.getByTestId("recovery-gap-0700.HK")).toHaveTextContent(
      "•••• to break even",
    );
    expect(screen.getByTestId("recovery-gap-0700.HK").textContent).not.toContain(
      "HK$16,000",
    );
    expect(screen.getByTestId("recovery-gap-NVDA")).toHaveTextContent(
      "•••• to break even",
    );
    expect(screen.getByTestId("recovery-gap-NVDA").textContent).not.toContain(
      "$600",
    );

    // Extra capital masked cleanly while shares/lots, blended avg price, and rebound % stay visible
    const tencentMath = screen.getByTestId("recovery-avgdown-math-0700.HK");
    expect(tencentMath).toHaveTextContent(
      "Halve rebound (+12.5%): +200 sh (2 lots) · +•••• → avg HK$360.00",
    );
    expect(tencentMath.textContent).not.toContain("HK$64,000");

    const nvdaMath = screen.getByTestId("recovery-avgdown-math-NVDA");
    expect(nvdaMath).toHaveTextContent(
      "Halve rebound (+12.5%): +20 sh · +•••• → avg $135.00",
    );
    expect(nvdaMath.textContent).not.toContain("$2,400");

    // Drawdown %, required rally %, and Spot vs Avg prices remain fully visible
    expect(screen.getByTestId("recovery-drawdown-0700.HK")).toHaveTextContent(
      "-20.0%",
    );
    expect(screen.getByTestId("recovery-needed-0700.HK")).toHaveTextContent(
      "Needs +25.0%",
    );
    expect(screen.getByTestId("recovery-row-0700.HK")).toHaveTextContent(
      "Spot HK$320.00 vs Avg HK$400.00",
    );
    expect(screen.getByTestId("recovery-row-NVDA")).toHaveTextContent(
      "Spot $120.00 vs Avg $150.00",
    );

    // Toggle back off -> plays tick & restores raw dollar figures
    soundSpy.mockClear();
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(screen.getByTestId("recovery-gap-0700.HK")).toHaveTextContent(
      "HK$16,000 to break even",
    );
    expect(
      screen.getByTestId("recovery-avgdown-math-NVDA"),
    ).toHaveTextContent("+$2,400");
  });

  it("extends buildUnderwaterRecoveryPlanMarkdown with backward-compatible 4th param hideMoney=true replacing dollar totals with [Hidden] and zero dollar leaks", () => {
    const sampleRows: UnderwaterRecoveryRowInput[] = [
      {
        ticker: "0700.HK",
        shares: 200,
        avgCost: 400,
        spotPrice: 320,
        currency: "HKD",
        hasHardStop: false,
      },
      {
        ticker: "NVDA",
        shares: 20,
        avgCost: 100,
        spotPrice: 88,
        currency: "USD",
        stopPrice: 82,
        hasHardStop: true,
      },
    ];

    const maskedHalve = buildUnderwaterRecoveryPlanMarkdown(
      sampleRows,
      "HKD",
      DEFAULT_HALVE_BREAKEVEN_FRACTION,
      true,
    );

    expect(maskedHalve).toContain("**Privacy Mask:** Enabled ([Hidden]");
    expect(maskedHalve).toContain(
      "| 0700.HK | HKEX | HK$320.00 / HK$400.00 | -20.0% | +25.0% | Unstopped (Caution) | +200 sh (2 lots · 100/lot) | [Hidden] | HK$360.00 (+12.5%) |",
    );
    expect(maskedHalve).toContain(
      "| NVDA | US | $88.00 / $100.00 | -12.0% | +13.6% | Armed ($82.00) | +20 sh | [Hidden] | $94.00 (+6.8%) |",
    );
    // Zero raw dollar capital totals or dollar break-even gaps leaked
    expect(maskedHalve).not.toContain("64,000");
    expect(maskedHalve).not.toContain("16,000");
    expect(maskedHalve).not.toContain("1,760");
    expect(maskedHalve).not.toContain("$240");

    // Trim 1/3 mode with hideMoney=true also masks capital with [Hidden]
    const maskedTrimThird = buildUnderwaterRecoveryPlanMarkdown(
      sampleRows,
      "USD",
      TRIM_ONE_THIRD_PAIN_FRACTION,
      true,
    );
    expect(maskedTrimThird).toContain("Trim-1/3 Add");
    expect(maskedTrimThird).toContain("| [Hidden] |");
    expect(maskedTrimThird).not.toContain("32,000");

    // Empty rows fallback with hideMoney=true stays clean
    const maskedEmpty = buildUnderwaterRecoveryPlanMarkdown(
      [],
      "USD",
      DEFAULT_HALVE_BREAKEVEN_FRACTION,
      true,
    );
    expect(maskedEmpty).toContain("**Privacy Mask:** Enabled ([Hidden])");

    // Backward-compatible 3-arg call keeps dollar capital intact
    const unmasked = buildUnderwaterRecoveryPlanMarkdown(
      sampleRows,
      "HKD",
      DEFAULT_HALVE_BREAKEVEN_FRACTION,
    );
    expect(unmasked).toContain("+HK$64,000");
    expect(unmasked).toContain("+$1,760");
    expect(unmasked).not.toContain("[Hidden]");
  });

  it("wires active Hide $ privacy state into Copy Recovery Plan clipboard Markdown export", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioRecoveryStrip
        displayCurrency="HKD"
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320,
            currency: "HKD",
          },
          {
            ticker: "NVDA",
            shares: 20,
            avgCost: 150,
            spotPrice: 120,
            currency: "USD",
            stopPrice: 112,
          },
        ]}
      />,
    );

    // Enable Hide $ and switch to Trim 1/3 Pain before copying
    fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("recovery-target-trim-third"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("recovery-copy-plan-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const maskedMd = copySpy.mock.calls[0]?.[0] ?? "";
    expect(maskedMd).toContain("Trim-1/3 Add");
    expect(maskedMd).toContain("[Hidden]");
    expect(maskedMd).toContain("+100 sh (1 lot · 100/lot)");
    expect(maskedMd).toContain("+10 sh");
    expect(maskedMd).not.toContain("32,000");
    expect(maskedMd).not.toContain("16,000");
    expect(maskedMd).not.toContain("1,200");
    expect(maskedMd).not.toContain("$600");

    // Disable Hide $ and copy again -> raw extra capital returns cleanly
    fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("recovery-copy-plan-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    const unmaskedMd = copySpy.mock.calls[1]?.[0] ?? "";
    expect(unmaskedMd).toContain("+HK$32,000");
    expect(unmaskedMd).toContain("+$1,200");
    expect(unmaskedMd).not.toContain("[Hidden]");
  });

  it("persists concise <=200-char recovery math to ticker-notes-store for both US and HKEX lot-snapped holdings in Halve mode and plays complete sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioRecoveryStrip
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320,
            currency: "HKD",
          },
          {
            ticker: "NVDA",
            shares: 20,
            avgCost: 150,
            spotPrice: 120,
            currency: "USD",
            stopPrice: 112,
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId("recovery-save-note-0700.HK"));
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const hkNote = getTickerNote("0700.HK");
    expect(hkNote).not.toBeNull();
    expect(hkNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(hkNote!.note).toContain("-20.0%");
    expect(hkNote!.note).toContain("+25.0%");
    expect(hkNote!.note).toContain("Halve rebound");
    expect(hkNote!.note).toContain("+200 sh (2 lots)");
    expect(hkNote!.note).toContain("+HK$64,000");
    expect(hkNote!.note).toContain("HK$360.00");

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("recovery-save-note-NVDA"));
    expect(soundSpy).toHaveBeenCalledWith("complete");

    const usNote = getTickerNote("NVDA");
    expect(usNote).not.toBeNull();
    expect(usNote!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(usNote!.note).toContain("-20.0%");
    expect(usNote!.note).toContain("+25.0%");
    expect(usNote!.note).toContain("Halve rebound");
    expect(usNote!.note).toContain("+20 sh");
    expect(usNote!.note).toContain("+$2,400");
    expect(usNote!.note).toContain("$135.00");
  });

  it("saves Trim 1/3 recovery math and omits dollar capital totals in saved ticker notes when Hide $ is active", () => {
    render(
      <PortfolioRecoveryStrip
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320, // Trim 1/3: +100 sh (1 lot), +HK$32,000 -> avg HK$373.33
            currency: "HKD",
          },
          {
            ticker: "AAPL",
            shares: 100,
            avgCost: 100,
            spotPrice: 80, // Trim 1/3: +50 sh, +$4,000 -> avg $93.33
            currency: "USD",
          },
        ]}
      />,
    );

    // Switch to Trim 1/3 Pain without Hide $ -> saves Trim 1/3 note including +$4,000
    fireEvent.click(screen.getByTestId("recovery-target-trim-third"));
    fireEvent.click(screen.getByTestId("recovery-save-note-AAPL"));

    const aaplUnmasked = getTickerNote("AAPL");
    expect(aaplUnmasked).not.toBeNull();
    expect(aaplUnmasked!.note.length).toBeLessThanOrEqual(
      TICKER_NOTE_MAX_LENGTH,
    );
    expect(aaplUnmasked!.note).toContain("-20.0%");
    expect(aaplUnmasked!.note).toContain("+25.0%");
    expect(aaplUnmasked!.note).toContain("Trim 1/3");
    expect(aaplUnmasked!.note).toContain("+50 sh");
    expect(aaplUnmasked!.note).toContain("+$4,000");
    expect(aaplUnmasked!.note).toContain("$93.33");

    // Enable Hide $ -> saving notes now omits dollar capital totals completely
    fireEvent.click(screen.getByTestId("recovery-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("recovery-save-note-0700.HK"));
    fireEvent.click(screen.getByTestId("recovery-save-note-AAPL"));

    const hkHidden = getTickerNote("0700.HK");
    expect(hkHidden).not.toBeNull();
    expect(hkHidden!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(hkHidden!.note).toContain("-20.0%");
    expect(hkHidden!.note).toContain("+25.0%");
    expect(hkHidden!.note).toContain("Trim 1/3");
    expect(hkHidden!.note).toContain("+100 sh (1 lot)");
    expect(hkHidden!.note).toContain("HK$373.33");
    expect(hkHidden!.note).not.toContain("32,000");
    expect(hkHidden!.note).not.toContain("16,000");

    const aaplHidden = getTickerNote("AAPL");
    expect(aaplHidden).not.toBeNull();
    expect(aaplHidden!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(aaplHidden!.note).toContain("Trim 1/3");
    expect(aaplHidden!.note).toContain("+50 sh");
    expect(aaplHidden!.note).toContain("$93.33");
    expect(aaplHidden!.note).not.toContain("4,000");
    expect(aaplHidden!.note).not.toContain("2,000");
  });

  it("flips ONLY the clicked row's Save to Note button to solid emerald single-check Saved (zero literal checkmark) and resets independently after 2000ms", () => {
    vi.useFakeTimers();
    try {
      render(
        <PortfolioRecoveryStrip
          rows={[
            {
              ticker: "0700.HK",
              shares: 200,
              avgCost: 400,
              spotPrice: 320,
              currency: "HKD",
            },
            {
              ticker: "NVDA",
              shares: 20,
              avgCost: 150,
              spotPrice: 120,
              currency: "USD",
              stopPrice: 112,
            },
          ]}
        />,
      );

      const hkBtn = screen.getByTestId("recovery-save-note-0700.HK");
      const nvdaBtn = screen.getByTestId("recovery-save-note-NVDA");

      expect(hkBtn).toHaveTextContent("Save to Note");
      expect(hkBtn).toHaveAttribute("data-saved", "false");
      expect(nvdaBtn).toHaveTextContent("Save to Note");
      expect(nvdaBtn).toHaveAttribute("data-saved", "false");

      // Click 0700.HK at t=0 -> ONLY 0700.HK flips to solid emerald Saved with single <Check /> icon
      fireEvent.click(hkBtn);
      expect(hkBtn).toHaveAttribute("data-saved", "true");
      expect(hkBtn).toHaveTextContent("Saved");
      expect(hkBtn.textContent).not.toContain("✓");
      expect(hkBtn.querySelector("svg")).not.toBeNull();
      expect(hkBtn.className).toContain("bg-emerald-50");
      expect(hkBtn.className).toContain("text-emerald-800");
      expect(hkBtn.className).toContain("dark:bg-emerald-950");
      expect(hkBtn.className).toContain("dark:text-emerald-300");

      // Sibling NVDA button stays completely untouched
      expect(nvdaBtn).toHaveAttribute("data-saved", "false");
      expect(nvdaBtn).toHaveTextContent("Save to Note");

      // At t=1000ms, click NVDA so both rows have overlapping independent timers
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      fireEvent.click(nvdaBtn);
      expect(hkBtn).toHaveTextContent("Saved");
      expect(nvdaBtn).toHaveTextContent("Saved");
      expect(nvdaBtn.textContent).not.toContain("✓");

      // At t=1950ms, 0700.HK is still Saved; at t=2050ms, 0700.HK resets while NVDA stays Saved
      act(() => {
        vi.advanceTimersByTime(950);
      });
      expect(hkBtn).toHaveTextContent("Saved");

      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(hkBtn).toHaveTextContent("Save to Note");
      expect(hkBtn).toHaveAttribute("data-saved", "false");
      expect(nvdaBtn).toHaveTextContent("Saved");
      expect(nvdaBtn).toHaveAttribute("data-saved", "true");

      // At t=3050ms, NVDA resets cleanly too
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(nvdaBtn).toHaveTextContent("Save to Note");
      expect(nvdaBtn).toHaveAttribute("data-saved", "false");
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears all pending per-ticker Save to Note timers cleanly on unmount without post-unmount state updates", () => {
    vi.useFakeTimers();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      const { unmount } = render(
        <PortfolioRecoveryStrip
          rows={[
            {
              ticker: "0700.HK",
              shares: 200,
              avgCost: 400,
              spotPrice: 320,
              currency: "HKD",
            },
            {
              ticker: "NVDA",
              shares: 20,
              avgCost: 150,
              spotPrice: 120,
              currency: "USD",
            },
          ]}
        />,
      );

      fireEvent.click(screen.getByTestId("recovery-save-note-0700.HK"));
      fireEvent.click(screen.getByTestId("recovery-save-note-NVDA"));

      clearTimeoutSpy.mockClear();
      unmount();

      // Both per-ticker Map timers must be cleared on unmount
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(2);

      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it("enforces zero .al-glass / backdrop-blur, print:hidden on privacy & save-note buttons, mobile-safe wrap guards, and <=200-char fallback note formatting", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/PortfolioRecoveryStrip.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toContain("backdrop-blur");
    expect(source).not.toContain("✓");

    const { container } = render(
      <PortfolioRecoveryStrip
        rows={[
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 400,
            spotPrice: 320,
            currency: "HKD",
          },
        ]}
      />,
    );

    const privacyBtn = screen.getByTestId("recovery-privacy-toggle-btn");
    const saveNoteBtn = screen.getByTestId("recovery-save-note-0700.HK");

    expect(privacyBtn.className).toContain("al-print-hide");
    expect(privacyBtn.className).toContain("print:hidden");
    expect(saveNoteBtn.className).toContain("al-print-hide");
    expect(saveNoteBtn.className).toContain("print:hidden");
    expect(saveNoteBtn.parentElement?.className).toContain("min-w-0");
    expect(saveNoteBtn.parentElement?.className).toContain("max-w-full");
    expect(saveNoteBtn.parentElement?.className).toContain("flex-wrap");
    expect(saveNoteBtn.parentElement?.className).toContain("print:hidden");
    expect(container.querySelector(".al-glass")).toBeNull();

    // Pure note helper handles null plan cleanly within 200-char ceiling
    const fallbackNote = buildUnderwaterRecoveryNoteSummary(
      {
        ticker: "NVDA",
        currency: "USD",
        currencyPrefix: "$",
        shares: 0,
        avgCost: 150,
        spotPrice: 120,
        drawdownPct: -20,
        requiredRallyPct: 25,
        gapToBreakevenLocal: 0,
        stopPrice: null,
        hasHardStop: false,
        boardLotSize: null,
      },
      null,
      DEFAULT_HALVE_BREAKEVEN_FRACTION,
      true,
    );
    expect(fallbackNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(fallbackNote).toContain("-20.0%");
    expect(fallbackNote).toContain("+25.0%");
  });
});
