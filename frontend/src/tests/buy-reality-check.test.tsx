/**
 * Unit + component + integration tests for Cycle 68 Track 68B:
 * 1-Click "Should I Buy Right Now?" Anti-FOMO Decision Gate
 * - Pure engine evaluateBuyRealityCheck across all 4 verdicts (GO, WAIT_PULLBACK, DO_NOT_CHASE, PASS)
 * - HKEX board-lot rejection vs pass (0700.HK @ HK$341), 20d SMA chase check, R:R upgrade math, <=14d earnings trap
 * - Solid-opaque modal surface (bg-white dark:bg-[#161e2e], isolation: isolate, zero al-glass, zero backdrop-blur)
 * - Live budget preset clicks & custom input recalculation, Pullback Trap Alert arming, Trade Journal logging, Escape & backdrop dismissal
 * - TickerBoard DecisionHero integration ("Should I Buy Now?" CTA hydrating snapshot levels + live earnings catalyst)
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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  BuyRealityCheckModal,
  evaluateBuyRealityCheck,
  PORTFOLIO_HOLDINGS_STORAGE_KEY,
} from "@/components/BuyRealityCheckModal";
import * as deskAudio from "@/lib/desk-audio";
import * as levelAlertsStore from "@/lib/level-alerts-store";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchRuns: vi.fn(),
  fetchRun: vi.fn(),
  fetchMe: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTradeJournal();
  const { clearTickerHeroCatalystCache, clearTickerHeroQuoteCache } =
    await import("@/components/TickerBoard");
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTradeJournal();
  document.body.style.overflow = "";
});

// ── 1. Pure Decision Engine: evaluateBuyRealityCheck ──────────────────────────

describe("evaluateBuyRealityCheck", () => {
  it("returns GO when all 5 criteria are disciplined and aligned", () => {
    const res = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 5_000,
      spot: 140,
      sma20: 138, // +1.45% extension -> pass
      sma50: 130,
      stop: 130,
      target: 165, // (165 - 140) / (140 - 130) = 2.5:1 -> pass
      consensusSignal: "BULLISH",
      evidencePct: 86,
      daysToEarnings: 35,
      macroPosture: "risk_on",
      existingWeightPct: 8,
    });

    expect(res.verdict).toBe("GO");
    expect(res.verdictLabel).toBe("GO");
    expect(res.passedCount).toBe(5);
    expect(res.failCount).toBe(0);
    expect(res.isHk).toBe(false);
    expect(res.currencyPrefix).toBe("$");
    expect(res.affordableShares).toBe(35);
    expect(res.deployedCapital).toBe(4_900);
    expect(res.remainingBuffer).toBe(100);
    expect(res.recommendedLimitPrice).toBe(138);
    expect(res.spotRr).toBe(2.5);
    expect(res.pullbackRr).toBe(3.38);
  });

  it("returns DO_NOT_CHASE when extended >6% above 20d SMA and calculates pullback R:R upgrade", () => {
    // Spot 150 vs SMA20 139.31 -> +7.67% (> 6.0% fail)
    // Stop 130, Target 178 -> Spot R:R = 28 / 20 = 1.4:1 (< 1.5 fail)
    // Pullback at 139.31 -> Pullback R:R = (178 - 139.31) / (139.31 - 130) = 38.69 / 9.31 = 4.16:1
    const res = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 10_000,
      spot: 150,
      sma20: 139.31,
      sma50: 130,
      stop: 130,
      target: 178,
      consensusSignal: "BULLISH",
      evidencePct: 84,
      daysToEarnings: 42,
    });

    expect(res.verdict).toBe("DO_NOT_CHASE");
    expect(res.verdictLabel).toBe("DO NOT CHASE");

    const chase = res.criteria.find((c) => c.id === "chase");
    const rr = res.criteria.find((c) => c.id === "rr");
    expect(chase?.status).toBe("fail");
    expect(chase?.detail).toContain("Extended +7.7% above 20d SMA");
    expect(rr?.status).toBe("fail");
    expect(rr?.detail).toContain("Asymmetry 1.4:1 below 1.5:1 floor");

    expect(res.recommendedLimitPrice).toBe(139.31);
    expect(res.spotRr).toBe(1.4);
    expect(res.pullbackRr).toBe(4.16);
    expect(res.pullbackRr!).toBeGreaterThan(res.spotRr!);
  });

  it("returns WAIT_PULLBACK on <=14d earnings trap, tight spot R:R, moderate SMA stretch, or risk_off macro", () => {
    const earningsTrap = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 5_000,
      spot: 140,
      sma20: 138,
      sma50: 130,
      stop: 130,
      target: 165,
      consensusSignal: "BULLISH",
      evidencePct: 85,
      daysToEarnings: 9,
    });
    expect(earningsTrap.verdict).toBe("WAIT_PULLBACK");
    const eventCheck = earningsTrap.criteria.find((c) => c.id === "event");
    expect(eventCheck?.status).toBe("fail");
    expect(eventCheck?.detail).toBe("Earnings in 9d — binary gap trap");

    const riskOff = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 5_000,
      spot: 140,
      sma20: 138,
      sma50: 130,
      stop: 130,
      target: 165,
      consensusSignal: "BULLISH",
      evidencePct: 85,
      daysToEarnings: 40,
      macroPosture: "risk_off",
    });
    expect(riskOff.verdict).toBe("WAIT_PULLBACK");

    const moderateChase = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 5_000,
      spot: 144,
      sma20: 138, // +4.35% -> caution
      sma50: 130,
      stop: 130,
      target: 175,
      consensusSignal: "BULLISH",
      evidencePct: 85,
      daysToEarnings: 40,
    });
    expect(moderateChase.verdict).toBe("WAIT_PULLBACK");
    expect(moderateChase.criteria.find((c) => c.id === "chase")?.status).toBe(
      "caution",
    );
  });

  it("returns DO_NOT_CHASE when BOTH spot R:R fails and earnings trap <=14d fails", () => {
    const res = evaluateBuyRealityCheck({
      ticker: "MSFT",
      budget: 10_000,
      spot: 420,
      sma20: 416, // +0.96% pass
      sma50: 400,
      stop: 400,
      target: 444, // (444 - 420) / (420 - 400) = 1.2:1 fail
      consensusSignal: "BULLISH",
      evidencePct: 82,
      daysToEarnings: 6, // fail
    });

    expect(res.verdict).toBe("DO_NOT_CHASE");
    expect(res.criteria.find((c) => c.id === "rr")?.status).toBe("fail");
    expect(res.criteria.find((c) => c.id === "event")?.status).toBe("fail");
  });

  it("handles HKEX board-lot rejection (HK$20,000 < 1 lot 0700.HK @ HK$341) vs pass (HK$50,000 -> 100 sh + HK$15,900 buffer)", () => {
    const rejected = evaluateBuyRealityCheck({
      ticker: "0700.HK",
      budget: 20_000,
      spot: 341,
      sma20: 336,
      sma50: 320,
      stop: 320,
      target: 390,
      consensusSignal: "BULLISH",
      evidencePct: 88,
      daysToEarnings: 45,
    });

    expect(rejected.isHk).toBe(true);
    expect(rejected.currencyPrefix).toBe("HK$");
    expect(rejected.lotSize).toBe(100);
    expect(rejected.minLotCost).toBe(34_100);
    expect(rejected.verdict).toBe("PASS");
    expect(rejected.affordableLots).toBe(0);
    expect(rejected.affordableShares).toBe(0);

    const lotFail = rejected.criteria.find((c) => c.id === "lot");
    expect(lotFail?.status).toBe("fail");
    expect(lotFail?.detail).toBe("Need HK$34,100 for 1 min lot (100 sh)");

    const passed = evaluateBuyRealityCheck({
      ticker: "0700.HK",
      budget: 50_000,
      spot: 341,
      sma20: 336,
      sma50: 320,
      stop: 320,
      target: 390,
      consensusSignal: "BULLISH",
      evidencePct: 88,
      daysToEarnings: 45,
    });

    expect(passed.verdict).toBe("GO");
    expect(passed.affordableLots).toBe(1);
    expect(passed.affordableShares).toBe(100);
    expect(passed.deployedCapital).toBe(34_100);
    expect(passed.remainingBuffer).toBe(15_900);

    const lotPass = passed.criteria.find((c) => c.id === "lot");
    expect(lotPass?.status).toBe("pass");
    expect(lotPass?.metric).toBe("100 sh (1 lot)");
    expect(lotPass?.detail).toContain("HK$34,100");
    expect(lotPass?.detail).toContain("HK$15,900");
  });

  it("returns PASS when desk consensus is BEARISH and flags concentration >20%", () => {
    const bearish = evaluateBuyRealityCheck({
      ticker: "TSLA",
      budget: 10_000,
      spot: 250,
      sma20: 248,
      sma50: 235,
      stop: 235,
      target: 290,
      consensusSignal: "BEARISH",
      evidencePct: 78,
      daysToEarnings: 50,
    });

    expect(bearish.verdict).toBe("PASS");
    const deskFail = bearish.criteria.find((c) => c.id === "desk");
    expect(deskFail?.status).toBe("fail");
    expect(deskFail?.detail).toBe(
      "Desk consensus is BEARISH — avoid long FOMO",
    );

    const concentrated = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 5_000,
      spot: 140,
      sma20: 138,
      sma50: 130,
      stop: 130,
      target: 165,
      consensusSignal: "BULLISH",
      evidencePct: 85,
      daysToEarnings: 45,
      existingWeightPct: 26.5,
    });
    const deskCaution = concentrated.criteria.find((c) => c.id === "desk");
    expect(deskCaution?.status).toBe("caution");
    expect(deskCaution?.detail).toBe("Already 26.5% of holdings");
  });

  it("clamps fallback recommendedLimitPrice (spot * 0.975) safely above stop when SMA20 is unavailable or below stop", () => {
    const noSma20 = evaluateBuyRealityCheck({
      ticker: "AAPL",
      budget: 5_000,
      spot: 200,
      sma20: null,
      sma50: 185,
      stop: 185,
      target: 230,
      consensusSignal: "BULLISH",
      evidencePct: 80,
      daysToEarnings: 30,
    });
    expect(noSma20.recommendedLimitPrice).toBe(195);

    const tightStop = evaluateBuyRealityCheck({
      ticker: "AAPL",
      budget: 5_000,
      spot: 100,
      sma20: 95, // below stop 98
      sma50: 90,
      stop: 98,
      target: 112,
      consensusSignal: "BULLISH",
      evidencePct: 80,
      daysToEarnings: 30,
    });
    // spot * 0.975 = 97.50 <= stop 98 -> clamped safely above stop (midpoint 99.00)
    expect(tightStop.recommendedLimitPrice).toBe(99);
    expect(tightStop.recommendedLimitPrice!).toBeGreaterThan(98);
    expect(tightStop.recommendedLimitPrice!).toBeLessThan(100);
  });
});

// ── 2. BuyRealityCheckModal UI & Store Interactions ───────────────────────────

describe("BuyRealityCheckModal", () => {
  it("renders a 100% solid-opaque portal modal (bg-white dark:bg-[#161e2e], isolation: isolate, zero al-glass, zero backdrop-blur) and closes on Escape", () => {
    const onClose = vi.fn();

    render(
      <BuyRealityCheckModal
        open
        onClose={onClose}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal).toBeInTheDocument();
    expect(modal.closest("body")).toBe(document.body);
    expect(modal).toHaveClass("bg-white");
    expect(modal).toHaveClass("dark:bg-[#161e2e]");
    expect(modal.style.isolation).toBe("isolate");
    expect(modal.className).not.toContain("al-glass");
    expect(modal.innerHTML).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.innerHTML).not.toContain("backdrop-blur");

    const backdrop = screen.getByTestId("buy-reality-check-backdrop");
    expect(backdrop.className).not.toContain("backdrop-blur");

    // Verdict banner & R:R upgrade copy
    const verdictBanner = screen.getByTestId("buy-check-verdict");
    expect(verdictBanner).toHaveAttribute("data-verdict", "DO_NOT_CHASE");
    expect(verdictBanner).toHaveTextContent("DO NOT CHASE");
    expect(screen.getByTestId("buy-check-pullback-strip")).toHaveTextContent(
      "Waiting for $139.31 upgrades R:R from 1.4:1 → 4.2:1",
    );

    // All 5 checklist rows rendered
    const criteria = screen.getByTestId("buy-check-criteria");
    expect(within(criteria).getByTestId("buy-check-row-chase")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(within(criteria).getByTestId("buy-check-row-rr")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(within(criteria).getByTestId("buy-check-row-event")).toHaveAttribute(
      "data-status",
      "pass",
    );
    expect(within(criteria).getByTestId("buy-check-row-lot")).toHaveAttribute(
      "data-status",
      "pass",
    );
    expect(within(criteria).getByTestId("buy-check-row-desk")).toHaveAttribute(
      "data-status",
      "pass",
    );

    // Escape key dismissal
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Backdrop click dismissal
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("recalculates HKEX board-lot affordability and verdict LIVE on preset clicks and custom budget input", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={40}
      />,
    );

    // Default HK budget is HK$50,000 -> 100 sh (1 lot) -> GO
    expect(screen.getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "GO",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "100 sh (1 lot)",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "HK$15,900 buffer",
    );

    // Click HK$20k preset -> below 1 lot (HK$34,100) -> PASS
    fireEvent.click(screen.getByTestId("buy-check-preset-20000"));
    expect(screen.getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "PASS",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "Need HK$34,100 for 1 min lot (100 sh)",
    );

    // Click HK$100k preset -> 200 sh (2 lots) -> GO
    fireEvent.click(screen.getByTestId("buy-check-preset-100000"));
    expect(screen.getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "GO",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "200 sh (2 lots)",
    );

    // Type custom budget HK$250,000 -> 700 sh (7 lots)
    const input = screen.getByTestId("buy-check-budget-input");
    fireEvent.change(input, { target: { value: "250000" } });
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "700 sh (7 lots)",
    );
  });

  it("arms 3 pullback trap alerts in level-alerts-store and logs disciplined limit plan into trade-journal-store", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );

    const armBtn = screen.getByTestId("buy-check-arm-trap-btn");
    expect(armBtn).toHaveTextContent("Set Pullback Alert");
    expect(armBtn).toHaveAttribute("data-armed", "false");

    // Click Set Pullback Alert -> arms 3 rules in level-alerts-store
    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("✓ Trap Armed (3)");
    expect(armBtn).toHaveAttribute("data-armed", "true");

    const storedAlertsRaw = window.localStorage.getItem(
      LEVEL_ALERTS_STORAGE_KEY,
    );
    expect(storedAlertsRaw).not.toBeNull();
    const storedAlerts = JSON.parse(storedAlertsRaw!) as Array<{
      id: string;
      kind: string;
      price: number;
    }>;
    expect(storedAlerts).toHaveLength(3);
    expect(storedAlerts.find((a) => a.kind === "entry")?.price).toBe(336);
    expect(storedAlerts.find((a) => a.kind === "stop")?.price).toBe(320);
    expect(storedAlerts.find((a) => a.kind === "target")?.price).toBe(390);

    // Click Log Plan -> persists HKEX board-lot planned entry into trade-journal-store
    const logBtn = screen.getByTestId("buy-check-log-plan-btn");
    expect(logBtn).toHaveTextContent("Log Plan");
    fireEvent.click(logBtn);
    expect(logBtn).toHaveTextContent("✓ Logged");
    expect(logBtn).toHaveAttribute("data-logged", "true");

    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 336,
      stopPrice: 320,
      targetPrice: 390,
      shares: 100,
      lots: 1,
      lotSize: 100,
      status: "planned",
    });
  });

  it("safely reads optional portfolio concentration from localStorage when existingHoldingWeightPct prop is omitted", () => {
    window.localStorage.setItem(
      PORTFOLIO_HOLDINGS_STORAGE_KEY,
      JSON.stringify([
        { ticker: "NVDA", shares: 200, avgCost: 140 }, // $28,000 -> 70% weight
        { ticker: "MSFT", shares: 30, avgCost: 400 }, // $12,000 -> 30% weight
      ]),
    );

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={85}
        daysToEarnings={35}
      />,
    );

    const deskRow = screen.getByTestId("buy-check-row-desk");
    expect(deskRow).toHaveAttribute("data-status", "caution");
    expect(deskRow).toHaveTextContent("Already 70% of holdings");
  });

  it("uses sm:max-w-2xl desktop modal, mobile-safe width, responsive stacked criteria grid with zero label truncation, and non-truncating footer buttons", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal.className).toContain("sm:max-w-2xl");
    expect(modal.className).not.toContain("sm:max-w-xl");
    expect(modal.className).toContain("w-[calc(100vw-24px)]");
    expect(modal.className).toContain("max-w-[calc(100vw-24px)]");

    const criteria = screen.getByTestId("buy-check-criteria");
    expect(criteria.querySelector("table")).toBeNull();
    const list = within(criteria).getByRole("list");
    expect(list.className).toContain("divide-y");
    expect(list.className).toContain("divide-[var(--al-outline)]/75");

    const criterionIds = ["chase", "rr", "event", "lot", "desk"] as const;
    for (const id of criterionIds) {
      const row = within(criteria).getByTestId(`buy-check-row-${id}`);
      expect(row.className).toContain("grid-cols-1");
      expect(row.className).toContain("sm:grid-cols-[175px_minmax(0,1fr)_auto]");

      const label = within(row).getByTestId(`buy-check-label-${id}`);
      expect(label.className).not.toContain("truncate");
      expect(label.parentElement?.className ?? "").not.toContain("truncate");
    }

    // 4th check label renders full HKEX Board-Lot Sizing without truncation
    const lotLabel = within(criteria).getByTestId("buy-check-label-lot");
    expect(lotLabel).toHaveTextContent("HKEX Board-Lot Sizing");
    expect(lotLabel.className).not.toContain("truncate");

    // Non-truncating footer actions across mobile & desktop
    const footerActions = screen.getByTestId("buy-check-footer-actions");
    expect(footerActions.className).toContain("flex-wrap");
    expect(footerActions.className).toContain("min-w-0");
    expect(footerActions.className).toContain("max-w-full");

    const armBtn = screen.getByTestId("buy-check-arm-trap-btn");
    const logBtn = screen.getByTestId("buy-check-log-plan-btn");
    expect(armBtn).toHaveTextContent("Set Pullback Alert");
    expect(logBtn).toHaveTextContent("Log Plan");
    expect(armBtn.className).toContain("min-w-0");
    expect(armBtn.className).toContain("max-w-full");
    expect(logBtn.className).toContain("min-w-0");
    expect(logBtn.className).toContain("max-w-full");
    expect(armBtn.innerHTML).not.toContain("truncate");
    expect(logBtn.innerHTML).not.toContain("truncate");
  });

  it("toggles pinned-tickers-store via buy-check-pin-btn, updates aria-pressed & brushed-gold star styling, and fires playDeskSound('tick')", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    const pinBtn = screen.getByTestId("buy-check-pin-btn");
    expect(pinBtn).toHaveClass("print:hidden");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin to Stalk");
    expect(readPinnedTickers()).toEqual([]);

    // Pin NVDA -> updates pinned-tickers-store, aria-pressed, brushed-gold star, and plays tick
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    const starSvg = pinBtn.querySelector("svg");
    expect(starSvg).not.toBeNull();
    expect(starSvg?.getAttribute("fill")).toBe("currentColor");
    expect(starSvg?.style.color).toBe("var(--al-gold)");
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Unpin NVDA -> reverts cleanly and plays tick again
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin to Stalk");
    expect(readPinnedTickers()).toEqual([]);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
  });

  it("switches Pullback Limit presets (Recommended → Near Support (+1%) → -2% Dip) to dynamically upgrade R:R, arm alerts via upsertSingleLevelAlert, log plan at active limit, and disable out-of-bounds presets", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const upsertSpy = vi.spyOn(levelAlertsStore, "upsertSingleLevelAlert");

    const { rerender } = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={130}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );

    const presetsBar = screen.getByTestId("buy-check-limit-presets");
    const recBtn = within(presetsBar).getByTestId(
      "buy-check-limit-preset-recommended",
    );
    const dip2Btn = within(presetsBar).getByTestId(
      "buy-check-limit-preset-dip-2pct",
    );
    const nearSupportBtn = within(presetsBar).getByTestId(
      "buy-check-limit-preset-near-support",
    );

    // Default: Recommended ($139.31 -> 4.2:1)
    expect(recBtn).toHaveAttribute("aria-pressed", "true");
    expect(dip2Btn).toHaveAttribute("aria-pressed", "false");
    expect(nearSupportBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$139.31",
    );
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "4.2:1",
    );

    // Switch to Near Support (+1%): 130 * 1.01 = $131.30 -> R:R = (178 - 131.30) / (131.30 - 130) = 35.9:1
    fireEvent.click(nearSupportBtn);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(nearSupportBtn).toHaveAttribute("aria-pressed", "true");
    expect(recBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$131.30",
    );
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "35.9:1",
    );

    // Arm pullback alert at Near Support ($131.30)
    const armBtn = screen.getByTestId("buy-check-arm-trap-btn");
    fireEvent.click(armBtn);
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        price: 131.3,
        direction: "below",
      }),
    );
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveTextContent("✓ Trap Armed (3)");

    const alertsAfterSupport = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)!,
    ) as Array<{ id: string; kind: string; price: number }>;
    expect(alertsAfterSupport).toHaveLength(3);
    expect(alertsAfterSupport.find((a) => a.kind === "entry")?.price).toBe(
      131.3,
    );

    // Switch to -2% Dip: 150 * 0.98 = $147.00 -> R:R = (178 - 147) / (147 - 130) = 1.8:1
    fireEvent.click(dip2Btn);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(dip2Btn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "$147.00",
    );
    expect(screen.getByTestId("buy-check-pullback-rr")).toHaveTextContent(
      "1.8:1",
    );
    // Armed state resets because active limit price changed from $131.30 to $147.00
    expect(armBtn).toHaveAttribute("data-armed", "false");

    // Re-arming updates entry alert price to $147.00 via upsertSingleLevelAlert while keeping stop & target
    fireEvent.click(armBtn);
    expect(upsertSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        price: 147,
        direction: "below",
      }),
    );
    const alertsAfterDip = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)!,
    ) as Array<{ id: string; kind: string; price: number }>;
    expect(alertsAfterDip).toHaveLength(3);
    expect(alertsAfterDip.find((a) => a.kind === "entry")?.price).toBe(147);
    expect(alertsAfterDip.find((a) => a.kind === "stop")?.price).toBe(130);
    expect(alertsAfterDip.find((a) => a.kind === "target")?.price).toBe(178);

    // Log Plan persists active limit price ($147.00), updated R:R (1.82), and recomputed share count (floor(5000/147) = 34)
    fireEvent.click(screen.getByTestId("buy-check-log-plan-btn"));
    const entries = readTradeJournal();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      ticker: "NVDA",
      entryPrice: 147,
      stopPrice: 130,
      targetPrice: 178,
      plannedRr: 1.82,
      shares: 34,
      status: "planned",
    });

    // Out-of-bounds guards: when spot=100, stop=99.5 -> -2% Dip ($98 <= $99.5) and Near Support ($100.50 >= $100) are disabled
    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        spot={100}
        sma20={99.8}
        sma50={95}
        stop={99.5}
        target={112}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );
    expect(screen.getByTestId("buy-check-limit-preset-dip-2pct")).toBeDisabled();
    expect(
      screen.getByTestId("buy-check-limit-preset-near-support"),
    ).toBeDisabled();
    expect(
      screen.getByTestId("buy-check-limit-preset-recommended"),
    ).not.toBeDisabled();

    // Missing stop/target omits buy-check-limit-presets cleanly
    rerender(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        spot={150}
        sma20={139.31}
        sma50={130}
        stop={null}
        target={178}
        consensusSignal="BULLISH"
        evidencePct={86}
        daysToEarnings={30}
      />,
    );
    expect(
      screen.queryByTestId("buy-check-limit-presets"),
    ).not.toBeInTheDocument();
  });

  it("keeps zero .al-glass and zero backdrop-blur inside the modal after pinning and nudging pullback limits", () => {
    render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );

    fireEvent.click(screen.getByTestId("buy-check-pin-btn"));
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-near-support"));

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal).toHaveClass("bg-white");
    expect(modal).toHaveClass("dark:bg-[#161e2e]");
    expect(modal.querySelector(".al-glass")).toBeNull();
    expect(modal.className).not.toContain("al-glass");
    expect(modal.innerHTML).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 3. TickerBoard DecisionHero Integration ───────────────────────────────────

describe("TickerBoard Should I Buy Now? DecisionHero wiring", () => {
  it("opens BuyRealityCheckModal from DecisionHero hydrated with coherent snapshot levels and live earnings catalyst", async () => {
    const api = await import("@/lib/api");

    const hydratedNvdaCard: SignalCard = {
      id: 901,
      ticker: "NVDA",
      run_id: "run-901",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Blackwell rack demand remains resilient.",
      key_catalyst: "Data center backlog extending through FY27.",
      key_risk: "Break below $130 invalidates trend.",
      confidence: 0.86,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "9/10",
      supply_chain_impact: [],
      sources: [
        {
          url: "https://reuters.com/nvda",
          title: "Reuters",
          domain: "reuters.com",
        },
      ],
      numerical_claims: [],
      price_snapshot: [
        {
          ticker: "NVDA",
          currency: "USD",
          price: 150,
          change_1d_pct: 2.4,
        },
      ],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 139.31,
          sma_50: 130,
          support_level: 130,
          resistance_level: 178,
          rsi_14: 64,
        },
      ],
      sector_context: null,
      created_at: "2026-06-12T10:00:00Z",
      status: "active",
    };

    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "pm@fund.io",
      username: "PM",
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: null,
      created_at: "2026-05-01T00:00:00Z",
      updated_at: null,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hydratedNvdaCard],
      total: 1,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(hydratedNvdaCard);
    vi.mocked(api.fetchRuns).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 8,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchMarkets).mockResolvedValue([]);
    vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      sectors: [],
    });
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-06-12T10:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-06-20",
          days_to_earnings: 8,
          is_earnings_estimate: false,
          eps_estimate_avg: 1.05,
          eps_estimate_low: 0.98,
          eps_estimate_high: 1.12,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1749722400,
      count: 0,
      rows: [],
    });

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    const triggerBtn = await screen.findByTestId("ticker-buy-check-btn");
    expect(triggerBtn).toHaveTextContent("Should I Buy Now?");
    expect(triggerBtn).toHaveClass("al-print-hide");
    expect(triggerBtn).toHaveClass("print:hidden");

    // Wait for live hero catalyst pill to finish loading so days_to_earnings=8 is hydrated
    await screen.findByTestId("ticker-hero-catalyst-pill");

    fireEvent.click(triggerBtn);

    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "DO_NOT_CHASE",
    );
    expect(within(modal).getByTestId("buy-check-row-chase")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(within(modal).getByTestId("buy-check-row-event")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(within(modal).getByTestId("buy-check-row-event")).toHaveTextContent(
      "Earnings in 8d — binary gap trap",
    );
    expect(
      within(modal).getByTestId("buy-check-pullback-strip"),
    ).toHaveTextContent("$139.31");

    // Close modal via Escape
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
  });
});
