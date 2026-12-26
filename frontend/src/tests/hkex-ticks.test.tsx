/**
 * Unit & component integration tests for Cycle 92 Track 92A:
 * Official HKEX Rule 501 Spread Table / Price Tick-Size Engine (`hkex-ticks.ts`)
 * integrated into `TradeDisciplinePlanner.tsx` and `ScaledEntryTrancheCard.tsx`.
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildScaledEntryBrokerSheet,
  computeScaledEntryPlan,
  ScaledEntryTrancheCard,
} from "@/components/ScaledEntryTrancheCard";
import {
  buildSingleTradeTicketMarkdown,
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  computeTradePlan,
  evaluatePreTradeFlightCheck,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import {
  formatHkexTickSize,
  getHkexTickSize,
  HKEX_SPREAD_BANDS,
  isValidHkexTick,
  roundToHkexTick,
} from "@/lib/hkex-ticks";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "0700.HK",
    currencyPrefix: "HK$",
    spot: 341,
    sma20: 338,
    sma50: 336,
    support: 334.4,
    resistance: 359.2,
    rsi14: 48,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Official HKEX Rule 501 Spread Table Pure Engine ───────────────────────

describe("hkex-ticks official Rule 501 spread table engine", () => {
  it("exports all 11 official HKEX Part A spread bands with contiguous price bounds", () => {
    expect(HKEX_SPREAD_BANDS).toHaveLength(11);
    expect(HKEX_SPREAD_BANDS.map((band) => band.tickSize)).toEqual([
      0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5,
    ]);
    expect(HKEX_SPREAD_BANDS[0]).toEqual({
      minPrice: 0.01,
      maxPrice: 0.25,
      tickSize: 0.001,
    });
    expect(HKEX_SPREAD_BANDS[10]).toEqual({
      minPrice: 5000,
      maxPrice: 9995,
      tickSize: 5,
    });
    for (let i = 1; i < HKEX_SPREAD_BANDS.length; i++) {
      expect(HKEX_SPREAD_BANDS[i].minPrice).toBe(
        HKEX_SPREAD_BANDS[i - 1].maxPrice,
      );
    }
  });

  it("resolves exact tick sizes across all 11 bands and exact boundary transitions", () => {
    // Band 1: < 0.25 -> 0.001
    expect(getHkexTickSize(0.01)).toBe(0.001);
    expect(getHkexTickSize(0.24)).toBe(0.001);
    expect(getHkexTickSize(0.249)).toBe(0.001);

    // Band 2: [0.25, 0.50) -> 0.005
    expect(getHkexTickSize(0.25)).toBe(0.005);
    expect(getHkexTickSize(0.495)).toBe(0.005);

    // Band 3: [0.50, 10) -> 0.01
    expect(getHkexTickSize(0.5)).toBe(0.01);
    expect(getHkexTickSize(9.99)).toBe(0.01);

    // Band 4: [10, 20) -> 0.02
    expect(getHkexTickSize(10)).toBe(0.02);
    expect(getHkexTickSize(19.98)).toBe(0.02);

    // Band 5: [20, 100) -> 0.05
    expect(getHkexTickSize(20)).toBe(0.05);
    expect(getHkexTickSize(85)).toBe(0.05);
    expect(getHkexTickSize(99.95)).toBe(0.05);

    // Band 6: [100, 200) -> 0.10
    expect(getHkexTickSize(100)).toBe(0.1);
    expect(getHkexTickSize(199.9)).toBe(0.1);

    // Band 7: [200, 500) -> 0.20
    expect(getHkexTickSize(200)).toBe(0.2);
    expect(getHkexTickSize(341)).toBe(0.2);
    expect(getHkexTickSize(499.8)).toBe(0.2);

    // Band 8: [500, 1000) -> 0.50
    expect(getHkexTickSize(500)).toBe(0.5);
    expect(getHkexTickSize(999.5)).toBe(0.5);

    // Band 9: [1000, 2000) -> 1.00
    expect(getHkexTickSize(1000)).toBe(1);
    expect(getHkexTickSize(1999)).toBe(1);

    // Band 10: [2000, 5000) -> 2.00
    expect(getHkexTickSize(2000)).toBe(2);
    expect(getHkexTickSize(4998)).toBe(2);

    // Band 11: >= 5000 -> 5.00
    expect(getHkexTickSize(5000)).toBe(5);
    expect(getHkexTickSize(9995)).toBe(5);

    // Invalid / non-positive fallback -> 0.01
    expect(getHkexTickSize(0)).toBe(0.01);
    expect(getHkexTickSize(-12)).toBe(0.01);
    expect(getHkexTickSize(Number.NaN)).toBe(0.01);
    expect(getHkexTickSize(Number.POSITIVE_INFINITY)).toBe(0.01);
  });

  it("rounds prices via roundToHkexTick (nearest, down, up) with zero IEEE-754 float drift", () => {
    // 0700.HK band (0.20 tick)
    expect(roundToHkexTick(341.37)).toBe(341.4);
    expect(roundToHkexTick(341.37, "nearest")).toBe(341.4);
    expect(roundToHkexTick(341.37, "down")).toBe(341.2);
    expect(roundToHkexTick(341.37, "up")).toBe(341.4);

    // 9988.HK band (0.05 tick)
    expect(roundToHkexTick(88.13, "nearest")).toBe(88.15);
    expect(roundToHkexTick(88.13, "down")).toBe(88.1);
    expect(roundToHkexTick(88.13, "up")).toBe(88.15);

    // Sub-cent penny stock band (0.005 tick) including IEEE-754 tricky 0.29 * 1000 = 289.99999999999994
    expect(roundToHkexTick(0.29, "down")).toBe(0.29);
    expect(roundToHkexTick(0.29, "up")).toBe(0.29);
    expect(roundToHkexTick(0.29, "nearest")).toBe(0.29);
    expect(roundToHkexTick(0.252, "down")).toBe(0.25);
    expect(roundToHkexTick(0.252, "up")).toBe(0.255);
    expect(roundToHkexTick(0.253, "nearest")).toBe(0.255);

    // Band boundary crossing (199.96 in 0.10 band -> up/nearest lands cleanly on 200.00 valid in 0.20 band)
    expect(roundToHkexTick(199.96, "down")).toBe(199.9);
    expect(roundToHkexTick(199.96, "nearest")).toBe(200);
    expect(roundToHkexTick(199.96, "up")).toBe(200);
    expect(isValidHkexTick(roundToHkexTick(199.96, "up"))).toBe(true);

    // High-price bands (1.00, 2.00, 5.00)
    expect(roundToHkexTick(1500.4, "down")).toBe(1500);
    expect(roundToHkexTick(1500.4, "up")).toBe(1501);
    expect(roundToHkexTick(2501.3, "down")).toBe(2500);
    expect(roundToHkexTick(2501.3, "up")).toBe(2502);
    expect(roundToHkexTick(5002.4, "nearest")).toBe(5000);
    expect(roundToHkexTick(5002.6, "nearest")).toBe(5005);

    // Non-positive / invalid returns 0 cleanly
    expect(roundToHkexTick(0)).toBe(0);
    expect(roundToHkexTick(-50, "up")).toBe(0);
    expect(roundToHkexTick(Number.NaN)).toBe(0);
  });

  it("validates exact HKEX ticks via isValidHkexTick and formats tick labels cleanly", () => {
    // Valid ticks across bands (including float arithmetic artifact 341.1 + 0.1)
    expect(isValidHkexTick(0.249)).toBe(true);
    expect(isValidHkexTick(0.255)).toBe(true);
    expect(isValidHkexTick(0.29)).toBe(true);
    expect(isValidHkexTick(5.43)).toBe(true);
    expect(isValidHkexTick(14.08)).toBe(true);
    expect(isValidHkexTick(88.15)).toBe(true);
    expect(isValidHkexTick(150.3)).toBe(true);
    expect(isValidHkexTick(341)).toBe(true);
    expect(isValidHkexTick(341.1 + 0.1)).toBe(true);
    expect(isValidHkexTick(520.5)).toBe(true);
    expect(isValidHkexTick(1250)).toBe(true);
    expect(isValidHkexTick(2504)).toBe(true);
    expect(isValidHkexTick(5015)).toBe(true);

    // Off-tick prices rejected
    expect(isValidHkexTick(0.252)).toBe(false);
    expect(isValidHkexTick(0.2901)).toBe(false);
    expect(isValidHkexTick(14.09)).toBe(false);
    expect(isValidHkexTick(88.13)).toBe(false);
    expect(isValidHkexTick(150.35)).toBe(false);
    expect(isValidHkexTick(339.02)).toBe(false);
    expect(isValidHkexTick(341.1)).toBe(false);
    expect(isValidHkexTick(520.43)).toBe(false);
    expect(isValidHkexTick(1250.5)).toBe(false);
    expect(isValidHkexTick(2501)).toBe(false);
    expect(isValidHkexTick(5002)).toBe(false);

    // Invalid inputs
    expect(isValidHkexTick(0)).toBe(false);
    expect(isValidHkexTick(-10)).toBe(false);
    expect(isValidHkexTick(Number.NaN)).toBe(false);
    expect(isValidHkexTick(Number.POSITIVE_INFINITY)).toBe(false);

    // Formatting
    expect(formatHkexTickSize(0.001)).toBe("HK$0.001");
    expect(formatHkexTickSize(0.005)).toBe("HK$0.005");
    expect(formatHkexTickSize(0.01)).toBe("HK$0.01");
    expect(formatHkexTickSize(0.02)).toBe("HK$0.02");
    expect(formatHkexTickSize(0.05)).toBe("HK$0.05");
    expect(formatHkexTickSize(0.1)).toBe("HK$0.10");
    expect(formatHkexTickSize(0.2)).toBe("HK$0.20");
    expect(formatHkexTickSize(0.5)).toBe("HK$0.50");
    expect(formatHkexTickSize(1)).toBe("HK$1.00");
    expect(formatHkexTickSize(2)).toBe("HK$2.00");
    expect(formatHkexTickSize(5)).toBe("HK$5.00");
    expect(formatHkexTickSize(0)).toBe("HK$0.01");
    expect(formatHkexTickSize(Number.NaN)).toBe("HK$0.01");
  });
});

// ── 2. TradeDisciplinePlanner HKEX Tick Integration ──────────────────────────

describe("TradeDisciplinePlanner HKEX tick badge & broker ticket snapping", () => {
  it("renders planner-hkex-tick-badge for 0700.HK (HK$0.20) and 9988.HK (HK$0.05), updates across band boundaries on anchor switch, and keeps zero .al-glass", () => {
    // 1. 0700.HK @ HK$341 -> HKEX Tick: HK$0.20
    const tencentView = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 341,
      sma20: 338,
      sma50: 336,
      support: 334.4,
      resistance: 359.2,
    });
    const tencentBadge = screen.getByTestId("planner-hkex-tick-badge");
    expect(tencentBadge).toHaveTextContent("HKEX Tick: HK$0.20");
    expect(tencentBadge).toHaveAttribute(
      "title",
      "Official HKEX Rule 501 spread table minimum price step — broker order tickets auto-snap to valid ticks",
    );
    expect(tencentBadge).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(tencentView.container.querySelector(".al-glass")).toBeNull();
    tencentView.unmount();

    // 2. 9988.HK @ HK$85 -> HKEX Tick: HK$0.05
    const babaView = renderPlanner({
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      spot: 85,
      sma20: 83,
      sma50: 80,
      support: 80,
      resistance: 95,
    });
    expect(screen.getByTestId("planner-hkex-tick-badge")).toHaveTextContent(
      "HKEX Tick: HK$0.05",
    );
    expect(babaView.container.querySelector(".al-glass")).toBeNull();
    babaView.unmount();

    // 3. Band-crossing anchor switch: Spot HK$202 (0.20 tick) -> 20d SMA HK$198 (0.10 tick)
    const boundaryView = renderPlanner({
      ticker: "0388.HK",
      currencyPrefix: "HK$",
      spot: 202,
      sma20: 198,
      sma50: 190,
      support: 190,
      resistance: 225,
    });
    expect(screen.getByTestId("planner-hkex-tick-badge")).toHaveTextContent(
      "HKEX Tick: HK$0.20",
    );
    const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
    fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));
    expect(screen.getByTestId("planner-hkex-tick-badge")).toHaveTextContent(
      "HKEX Tick: HK$0.10",
    );
    boundaryView.unmount();
  });

  it("completely omits planner-hkex-tick-badge and HKEX Tick Precision markdown line on US tickers (NVDA)", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { container } = renderPlanner({
      ticker: "NVDA",
      currencyPrefix: "$",
      spot: 200,
      sma20: 195,
      sma50: 192,
      support: 190,
      resistance: 220,
    });

    expect(
      screen.queryByTestId("planner-hkex-tick-badge"),
    ).not.toBeInTheDocument();
    expect(container.querySelector(".al-glass")).toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0] as string).not.toContain(
      "HKEX Tick Precision",
    );
  });

  it("includes HKEX Tick Precision with tick-snapped Entry / Stop / Target prices in Copy Ticket Markdown for off-tick HKEX prices", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    // Off-tick 0700.HK setup: Entry 341.37 -> 341.40, Stop 334.43 -> 334.40 (down), Target 359.27 -> 359.20
    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 341.37,
      sma20: 338.13,
      sma50: 336.05,
      support: 334.43,
      resistance: 359.27,
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId("planner-copy-ticket-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedMd = writeText.mock.calls[0][0] as string;
    expect(copiedMd).toContain(
      "- HKEX Tick Precision: HK$0.20 (Entry HK$341.40 · Stop HK$334.40 · Target HK$359.20)",
    );
    expect(copiedMd).toContain(
      "- **Broker Bracket (GTC):** LIMIT BUY 300 sh (3 lots) @ HK$341.40 · STOP HK$334.40",
    );
  });

  it("snaps HKEX SHORT stop upward in buildSingleTradeTicketMarkdown so protective stop never tightens off-tick", () => {
    const hkPlan = computeTradePlan({
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      spot: 88.13,
      sma20: 87,
      sma50: 85.5,
      support: 85.02,
      resistance: 95.12,
      rsi14: 46,
      consensusSignal: "BEARISH",
      evidenceScorePct: 84,
      accountSize: 250_000,
      riskPct: 1,
      entryAnchor: "spot",
    });
    const flightCheck = evaluatePreTradeFlightCheck({
      hasValidStop: true,
      stopDistancePct: hkPlan.stopPct,
      rr: hkPlan.rrBase,
      daysToEarnings: 40,
      regime: "risk_on",
      vixLevel: 16.5,
    });

    // SHORT mirrored stop = 88.13 + (88.13 - 85.02) = 91.24 -> rounds UP to 91.25 (0.05 tick)
    // Entry 88.13 -> 88.15; Target = 88.13 - (95.12 - 88.13) = 81.14 -> nearest 81.15
    const shortMd = buildSingleTradeTicketMarkdown({
      ticker: "9988.HK",
      consensusSignal: "BEARISH",
      direction: "SHORT",
      plan: hkPlan,
      flightCheck,
    });
    expect(shortMd).toContain(
      "- HKEX Tick Precision: HK$0.05 (Entry HK$88.15 · Stop HK$91.25 · Target HK$81.15)",
    );
    expect(shortMd).toContain(
      "LIMIT SELL 800 sh (8 lots) @ HK$88.15 · STOP HK$91.25",
    );
  });
});

// ── 3. ScaledEntryTrancheCard HKEX Tick Integration ──────────────────────────

describe("ScaledEntryTrancheCard HKEX tick badge & tick-snapped tranche orders", () => {
  it("renders tranche-hkex-tick-badge on HKEX tickers (0700.HK & 9988.HK), omits on US NVDA, and keeps zero .al-glass", () => {
    const hkView = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );
    const hkBadge = screen.getByTestId("tranche-hkex-tick-badge");
    expect(hkBadge).toHaveTextContent("HKEX Tick HK$0.20");
    expect(hkBadge).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(hkView.container.querySelector(".al-glass")).toBeNull();
    hkView.unmount();

    const babaView = render(
      <ScaledEntryTrancheCard
        ticker="9988.HK"
        currencyPrefix="HK$"
        entryPrice={85}
        stopPrice={80}
        targetPrice={95}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );
    expect(screen.getByTestId("tranche-hkex-tick-badge")).toHaveTextContent(
      "HKEX Tick HK$0.05",
    );
    babaView.unmount();

    const usView = render(
      <ScaledEntryTrancheCard
        ticker="NVDA"
        currencyPrefix="$"
        entryPrice={200}
        stopPrice={190}
        targetPrice={220}
        maxRiskDollars={250}
        maxPositionDollars={25_000}
        isHkex={false}
        direction="LONG"
      />,
    );
    expect(
      screen.queryByTestId("tranche-hkex-tick-badge"),
    ).not.toBeInTheDocument();
    expect(usView.container.querySelector(".al-glass")).toBeNull();
    usView.unmount();
  });

  it("snaps HKEX tranche limit prices onto exact valid HKEX ticks (LONG down, SHORT up) while preserving risk & board-lot caps", () => {
    // 1. HKEX LONG 0700.HK with snapHkexTicks: true
    // Raw rungs: 341.00, 339.02, 337.04 -> snapped down to 341.00, 339.00, 337.00 (0.20 tick)
    const hkLongSnapped = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
      snapHkexTicks: true,
    })!;

    expect(hkLongSnapped.hkexTickSize).toBe(0.2);
    expect(hkLongSnapped.tranches.map((row) => row.limitPrice)).toEqual([
      341, 339, 337,
    ]);
    for (const row of hkLongSnapped.tranches) {
      expect(isValidHkexTick(row.limitPrice)).toBe(true);
      expect(row.limitPrice).toBeLessThanOrEqual(hkLongSnapped.entryPrice);
      expect(row.shares % 100).toBe(0);
    }
    expect(hkLongSnapped.totalMaxLoss).toBeLessThanOrEqual(2_500);
    expect(hkLongSnapped.totalCapital).toBeLessThanOrEqual(250_000);

    // 2. HKEX SHORT 0700.HK with snapHkexTicks: true
    // Raw rungs: 341.00, 342.98, 344.96 -> snapped UP to 341.00, 343.00, 345.00 (0.20 tick)
    const hkShortSnapped = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 347.6,
      targetPrice: 322.8,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "SHORT",
      snapHkexTicks: true,
    })!;

    expect(hkShortSnapped.tranches.map((row) => row.limitPrice)).toEqual([
      341, 343, 345,
    ]);
    for (const row of hkShortSnapped.tranches) {
      expect(isValidHkexTick(row.limitPrice)).toBe(true);
      expect(row.limitPrice).toBeGreaterThanOrEqual(hkShortSnapped.entryPrice);
      expect(row.shares % 100).toBe(0);
    }
    expect(hkShortSnapped.totalMaxLoss).toBeLessThanOrEqual(2_500);

    // 3. Rendered ScaledEntryTrancheCard with snapHkexTicks={true} shows exact valid tick limits
    const { container } = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
        snapHkexTicks={true}
      />,
    );
    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));
    expect(screen.getByTestId("scaled-entry-tranche-1")).toHaveTextContent(
      "HK$341.00",
    );
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveTextContent(
      "HK$339.00",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveTextContent(
      "HK$337.00",
    );
    expect(container.querySelector(".al-glass")).toBeNull();
  });

  it("surfaces inline HKEX tick-snapped broker prices and Rule 501 sheet annotations on off-tick HKEX tranches while omitting them on US sheets", () => {
    const hkView = render(
      <ScaledEntryTrancheCard
        ticker="0700.HK"
        currencyPrefix="HK$"
        entryPrice={341}
        stopPrice={334.4}
        targetPrice={359.2}
        maxRiskDollars={2_500}
        maxPositionDollars={250_000}
        isHkex={true}
        boardLot={100}
        direction="LONG"
      />,
    );

    fireEvent.click(screen.getByTestId("scaled-entry-preset-pyramid_40_35_25"));

    // T1 (HK$341.00) is already on-tick -> no redundant inline tick hint; T2 & T3 show valid ticks HK$339.00 & HK$337.00
    expect(
      screen.queryByTestId("scaled-entry-tranche-1-hkex-tick"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("scaled-entry-tranche-2-hkex-tick"),
    ).toHaveTextContent("Tick HK$339.00");
    expect(
      screen.getByTestId("scaled-entry-tranche-3-hkex-tick"),
    ).toHaveTextContent("Tick HK$337.00");
    expect(screen.getByTestId("scaled-entry-tranche-2")).toHaveAttribute(
      "data-hkex-snapped-price",
      "339",
    );
    expect(screen.getByTestId("scaled-entry-tranche-3")).toHaveAttribute(
      "data-hkex-snapped-price",
      "337",
    );
    hkView.unmount();

    // Broker sheet includes HKEX Tick header, per-leg [HKEX Tick: ...] annotations, and Rule 501 footer
    const hkPlan = computeScaledEntryPlan({
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      maxRiskDollars: 2_500,
      maxPositionDollars: 250_000,
      isHkex: true,
      boardLot: 100,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    for (const row of hkPlan.tranches) {
      expect(isValidHkexTick(row.hkexSnappedLimitPrice)).toBe(true);
    }

    const hkSheet = buildScaledEntryBrokerSheet({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      brokerLabel: "Futu / Moomoo",
      plan: hkPlan,
      stopPrice: 334.4,
      targetPrice: 359.2,
    });
    expect(hkSheet).toContain("HKEX Tick: HK$0.20");
    expect(hkSheet).toContain("[HKEX Tick: HK$339.00]");
    expect(hkSheet).toContain("[HKEX Tick: HK$337.00]");
    expect(hkSheet).toContain("HKEX Tick Precision (Rule 501): HK$0.20");

    // US broker sheet stays clean with zero HKEX tick noise
    const usPlan = computeScaledEntryPlan({
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: 220,
      maxRiskDollars: 250,
      maxPositionDollars: 25_000,
      isHkex: false,
      preset: "pyramid_40_35_25",
      direction: "LONG",
    })!;
    const usSheet = buildScaledEntryBrokerSheet({
      ticker: "NVDA",
      currencyPrefix: "$",
      brokerLabel: "IBKR",
      plan: usPlan,
      stopPrice: 190,
      targetPrice: 220,
    });
    expect(usSheet).not.toContain("HKEX Tick");
  });

  it("renders both planner-hkex-tick-badge and tranche-hkex-tick-badge coherently when mounted live inside TradeDisciplinePlanner", () => {
    const { container } = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 341,
      sma20: 338,
      sma50: 336,
      support: 334.4,
      resistance: 359.2,
    });

    expect(screen.getByTestId("planner-hkex-tick-badge")).toHaveTextContent(
      "HKEX Tick: HK$0.20",
    );
    expect(screen.getByTestId("tranche-hkex-tick-badge")).toHaveTextContent(
      "HKEX Tick HK$0.20",
    );
    expect(container.querySelector(".al-glass")).toBeNull();
  });
});
