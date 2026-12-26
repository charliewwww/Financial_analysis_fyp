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
  act,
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
  buildBuyCheckNoteSnippet,
  buildBuyCheckVerdictMarkdown,
  BuyRealityCheckModal,
  computePreBuyPortfolioImpact,
  evaluateBuyRealityCheck,
  mergeBuyCheckNoteSnippet,
  PORTFOLIO_HOLDINGS_STORAGE_KEY,
} from "@/components/BuyRealityCheckModal";
import { computeTradeFeeEstimate } from "@/lib/broker-fees";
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
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
  type PortfolioState,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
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
  clearTickerNotes();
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
  clearTickerNotes();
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
    expect(list.className).toContain("divide-[var(--al-outline)]");
    expect(list.className).not.toContain("divide-[var(--al-outline)]/75");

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

// ── 4. Cycle 91A: Your Book Impact Pre-Buy Portfolio Guard Strip ──────────────

describe("Cycle 91A: Your Book Impact pre-buy portfolio guard", () => {
  beforeEach(() => {
    clearPortfolioState();
    resetPersonalRiskProfile();
  });

  afterEach(() => {
    cleanup();
    clearPortfolioState();
    resetPersonalRiskProfile();
  });

  it("computePreBuyPortfolioImpact returns null for empty portfolio or zero capital, and computes new non-tech vs already-owned Tech/AI cap & cluster breaches", () => {
    const emptyState: PortfolioState = {
      holdings: [],
      idleCashUsd: 10_000,
      idleCashHkd: 80_000,
    };

    expect(
      computePreBuyPortfolioImpact({
        ticker: "NVDA",
        buyCapitalLocal: 5_000,
        isHk: false,
        portfolioState: emptyState,
        maxSingleNameCapPct: 30,
      }),
    ).toBeNull();

    const techHeavyBook: PortfolioState = {
      holdings: [
        {
          id: "h-nvda",
          ticker: "NVDA",
          shares: 100,
          avgCost: 100,
          currency: "USD",
          addedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "h-msft",
          ticker: "MSFT",
          shares: 25,
          avgCost: 400,
          currency: "USD",
          addedAt: "2026-01-01T00:00:00Z",
        },
      ],
      idleCashUsd: 12_000,
      idleCashHkd: 0,
    };

    expect(
      computePreBuyPortfolioImpact({
        ticker: "JPM",
        buyCapitalLocal: 0,
        isHk: false,
        portfolioState: techHeavyBook,
        maxSingleNameCapPct: 30,
      }),
    ).toBeNull();

    // New non-tech diversifier (JPM) reduces Tech/AI cluster from 100% -> 80% without triggering Tech/AI elevation warning
    const newDiversifier = computePreBuyPortfolioImpact({
      ticker: "JPM",
      buyCapitalLocal: 5_000,
      isHk: false,
      portfolioState: techHeavyBook,
      maxSingleNameCapPct: 30,
    });
    expect(newDiversifier).toEqual({
      isOwned: false,
      existingShares: 0,
      sectorLabel: "Financials & Insurance",
      isTechClusterTicker: false,
      currentWeightPct: 0,
      postWeightPct: 20,
      exceedsSingleNameCap: false,
      maxSingleNameCapPct: 30,
      currentTechClusterPct: 100,
      postTechClusterPct: 80,
      elevatesTechClusterWarning: false,
      idleCashLocal: 12_000,
      buyCapitalLocal: 5_000,
      cashCovered: true,
      cashShortfallLocal: 0,
    });

    // Already-owned Tech/AI holding (NVDA) breaching both single-name cap (>30%) & Tech/AI cluster (>65%) with cash shortfall
    const balancedBook: PortfolioState = {
      holdings: [
        {
          id: "h-nvda",
          ticker: "NVDA",
          shares: 50,
          avgCost: 100, // $5,000 (25.0%)
          currency: "USD",
          addedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "h-msft",
          ticker: "MSFT",
          shares: 15,
          avgCost: 400, // $6,000 (30.0%)
          currency: "USD",
          addedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "h-jpm",
          ticker: "JPM",
          shares: 45,
          avgCost: 200, // $9,000 (45.0%)
          currency: "USD",
          addedAt: "2026-01-01T00:00:00Z",
        },
      ],
      idleCashUsd: 4_000,
      idleCashHkd: 90_000,
    };

    const ownedBreach = computePreBuyPortfolioImpact({
      ticker: "NVDA",
      buyCapitalLocal: 6_000,
      isHk: false,
      portfolioState: balancedBook,
      maxSingleNameCapPct: 30,
    });
    expect(ownedBreach).toEqual({
      isOwned: true,
      existingShares: 50,
      sectorLabel: "Semiconductors & AI Hardware",
      isTechClusterTicker: true,
      currentWeightPct: 25,
      postWeightPct: 42.3,
      exceedsSingleNameCap: true,
      maxSingleNameCapPct: 30,
      currentTechClusterPct: 55,
      postTechClusterPct: 65.4,
      elevatesTechClusterWarning: true,
      idleCashLocal: 4_000,
      buyCapitalLocal: 6_000,
      cashCovered: false,
      cashShortfallLocal: 2_000,
    });

    // Stricter >25% single-name cap breach while Tech/AI stays below 65%
    const stricterCap = computePreBuyPortfolioImpact({
      ticker: "NVDA",
      buyCapitalLocal: 2_000,
      isHk: false,
      portfolioState: balancedBook,
      maxSingleNameCapPct: 25,
    });
    expect(stricterCap?.postWeightPct).toBe(31.8);
    expect(stricterCap?.exceedsSingleNameCap).toBe(true);
    expect(stricterCap?.postTechClusterPct).toBe(59.1);
    expect(stricterCap?.elevatesTechClusterWarning).toBe(false);
    expect(stricterCap?.cashCovered).toBe(true);
    expect(stricterCap?.cashShortfallLocal).toBe(0);
  });

  it("computePreBuyPortfolioImpact handles HKEX (HK$) FX normalization, China Internet Tech/AI cluster, and idleCashHkd coverage vs shortfall", () => {
    const hkBook: PortfolioState = {
      holdings: [
        {
          id: "h-0700",
          ticker: "0700.HK",
          shares: 200,
          avgCost: 350, // HK$70,000 (50%)
          currency: "HKD",
          addedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "h-1299",
          ticker: "1299.HK",
          shares: 1000,
          avgCost: 70, // HK$70,000 (50%)
          currency: "HKD",
          addedAt: "2026-01-01T00:00:00Z",
        },
      ],
      idleCashUsd: 1_000,
      idleCashHkd: 50_000,
    };

    const hkShortfall = computePreBuyPortfolioImpact({
      ticker: "700.HK",
      buyCapitalLocal: 70_000,
      isHk: true,
      portfolioState: hkBook,
      maxSingleNameCapPct: 30,
      fxRate: 7.78,
    });

    expect(hkShortfall).toEqual({
      isOwned: true,
      existingShares: 200,
      sectorLabel: "China Internet & Platform",
      isTechClusterTicker: true,
      currentWeightPct: 50,
      postWeightPct: 66.7,
      exceedsSingleNameCap: true,
      maxSingleNameCapPct: 30,
      currentTechClusterPct: 50,
      postTechClusterPct: 66.7,
      elevatesTechClusterWarning: true,
      idleCashLocal: 50_000,
      buyCapitalLocal: 70_000,
      cashCovered: false,
      cashShortfallLocal: 20_000,
    });

    const hkCovered = computePreBuyPortfolioImpact({
      ticker: "0700.HK",
      buyCapitalLocal: 33_600,
      isHk: true,
      portfolioState: hkBook,
      maxSingleNameCapPct: 30,
      fxRate: 7.78,
    });
    expect(hkCovered?.cashCovered).toBe(true);
    expect(hkCovered?.cashShortfallLocal).toBe(0);
    expect(hkCovered?.idleCashLocal).toBe(50_000);
  });

  it("BuyRealityCheckModal hides buy-check-portfolio-impact when portfolio is empty and renders live with zero .al-glass once holdings exist", () => {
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

    expect(
      screen.queryByTestId("buy-check-portfolio-impact"),
    ).not.toBeInTheDocument();

    act(() => {
      upsertPortfolioHolding({ ticker: "NVDA", shares: 50, avgCost: 100 });
      upsertPortfolioHolding({ ticker: "MSFT", shares: 15, avgCost: 400 });
      upsertPortfolioHolding({ ticker: "JPM", shares: 45, avgCost: 200 });
      setPortfolioIdleCash({ idleCashUsd: 6_000 });
    });

    const strip = screen.getByTestId("buy-check-portfolio-impact");
    expect(strip).toBeInTheDocument();
    expect(strip).toHaveTextContent("Your Book Impact");
    expect(strip).toHaveTextContent("In Book · 50 sh");
    expect(strip).toHaveTextContent("Semiconductors & AI Hardware");
    expect(strip).toHaveTextContent("Covered ($6,000)");
    expect(screen.getByTestId("buy-check-portfolio-link")).toHaveAttribute(
      "href",
      "/portfolio",
    );

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal.querySelector(".al-glass")).toBeNull();
    expect(modal.innerHTML).not.toContain("al-glass");
    expect(modal.innerHTML).not.toContain("backdrop-blur");
  });

  it("BuyRealityCheckModal reacts live to budget presets, Pullback Limit presets, and Personal Risk Profile single-name cap", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 40, avgCost: 100 }); // $4,000 (20%)
    upsertPortfolioHolding({ ticker: "MSFT", shares: 20, avgCost: 300 }); // $6,000 (30%)
    upsertPortfolioHolding({ ticker: "JPM", shares: 50, avgCost: 200 }); // $10,000 (50%)
    setPortfolioIdleCash({ idleCashUsd: 6_000 });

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

    // Default $5,000 @ Recommended $139.31 -> 35 sh = $4,875.85 deployed
    // Post weight = (8875.85 / 24875.85) = 35.7% (> 30% cap); Tech/AI = 59.8% (<= 65%); Cash covered ($6,000)
    expect(screen.getByTestId("buy-check-impact-weight")).toHaveAttribute(
      "data-warning",
      "true",
    );
    expect(screen.getByTestId("buy-check-impact-cap-warning")).toHaveTextContent(
      "> 30% cap",
    );
    expect(screen.getByTestId("buy-check-impact-post-weight")).toHaveTextContent(
      "35.7%",
    );
    expect(
      screen.queryByTestId("buy-check-impact-tech-warning"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("buy-check-impact-cash")).toHaveAttribute(
      "data-status",
      "covered",
    );

    // Switch to $2k preset -> 14 sh = $1,950.34 deployed -> post weight 27.1% (within default 30% cap)
    fireEvent.click(screen.getByTestId("buy-check-preset-2000"));
    expect(screen.getByTestId("buy-check-impact-post-weight")).toHaveTextContent(
      "27.1%",
    );
    expect(screen.getByTestId("buy-check-impact-weight")).toHaveAttribute(
      "data-warning",
      "false",
    );
    expect(
      screen.queryByTestId("buy-check-impact-cap-warning"),
    ).not.toBeInTheDocument();

    // Lower Personal Risk Profile maxSingleNameCapPct to 25% -> 27.1% now triggers > 25% cap warning
    act(() => {
      savePersonalRiskProfile({ maxSingleNameCapPct: 25 });
    });
    fireEvent.click(screen.getByTestId("buy-check-preset-2000"));
    expect(screen.getByTestId("buy-check-impact-weight")).toHaveAttribute(
      "data-warning",
      "true",
    );
    expect(screen.getByTestId("buy-check-impact-cap-warning")).toHaveTextContent(
      "> 25% cap",
    );

    // Switch to $10k preset -> 71 sh @ $139.31 = $9,891.01 deployed
    // Tech/AI jumps from 50.0% -> 66.5% (>65% cluster warning) & Idle Cash flips to Shortfall $3,891.01
    fireEvent.click(screen.getByTestId("buy-check-preset-10000"));
    expect(screen.getByTestId("buy-check-impact-sector")).toHaveAttribute(
      "data-warning",
      "true",
    );
    expect(
      screen.getByTestId("buy-check-impact-tech-warning"),
    ).toHaveTextContent(">65% cluster");
    expect(screen.getByTestId("buy-check-impact-post-tech")).toHaveTextContent(
      "66.5%",
    );
    expect(screen.getByTestId("buy-check-impact-cash")).toHaveAttribute(
      "data-status",
      "shortfall",
    );
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Shortfall $3,891.01",
    );

    // Switch Pullback Limit Preset to -2% Dip ($147.00) -> 68 sh = $9,996 deployed -> Shortfall $3,996
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-dip-2pct"));
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Shortfall $3,996",
    );
  });

  it("BuyRealityCheckModal renders HKEX (HK$) new-position book impact using idleCashHkd and updates live across HK$ presets & pullback anchors", () => {
    upsertPortfolioHolding({ ticker: "1299.HK", shares: 1000, avgCost: 70 }); // HK$70,000
    upsertPortfolioHolding({ ticker: "NVDA", shares: 50, avgCost: 140 }); // $7,000
    setPortfolioIdleCash({ idleCashUsd: 100, idleCashHkd: 40_000 });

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

    const strip = screen.getByTestId("buy-check-portfolio-impact");
    expect(strip).toHaveTextContent("New →");
    expect(strip).toHaveTextContent("China Internet & Platform");
    // Recommended limit HK$336 -> 1 lot (100 sh) = HK$33,600 <= idleCashHkd HK$40,000 (ignores idleCashUsd=$100)
    expect(screen.getByTestId("buy-check-impact-cash")).toHaveAttribute(
      "data-status",
      "covered",
    );
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Covered (HK$40,000)",
    );

    // Click HK$100k -> 2 lots (200 sh) @ HK$336 = HK$67,200 -> Shortfall HK$27,200
    fireEvent.click(screen.getByTestId("buy-check-preset-100000"));
    expect(screen.getByTestId("buy-check-impact-cash")).toHaveAttribute(
      "data-status",
      "shortfall",
    );
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Shortfall HK$27,200",
    );

    // Switch pullback anchor to Near Support (+1%) = HK$323.20 -> 3 lots (300 sh) = HK$96,960 -> Shortfall HK$56,960
    fireEvent.click(screen.getByTestId("buy-check-limit-preset-near-support"));
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Shortfall HK$56,960",
    );

    // Responsive 3-tile grid & zero glassmorphism
    const grid = strip.querySelector(".grid");
    expect(grid?.className).toContain("grid-cols-1");
    expect(grid?.className).toContain("sm:grid-cols-3");
    expect(strip.innerHTML).not.toContain("al-glass");
    expect(strip.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 5. Cycle 104A: Save Verdict to Note, Copy Verdict (.md) & Dark Mode Contrast ──

describe("Cycle 104A: Save Verdict to Note, Copy Verdict (.md) & Dark Mode Nudge Contrast", () => {
  beforeEach(() => {
    clearTickerNotes();
    clearPortfolioState();
    resetPersonalRiskProfile();
  });

  afterEach(() => {
    cleanup();
    clearTickerNotes();
    clearPortfolioState();
    resetPersonalRiskProfile();
  });

  it("buildBuyCheckNoteSnippet formats HK$/$ pullback limit vs GO spot, appends book-impact caution, and strictly caps <= TICKER_NOTE_MAX_LENGTH", () => {
    // 1. HKEX WAIT_PULLBACK with pullback limit
    const hkWait = evaluateBuyRealityCheck({
      ticker: "0700.HK",
      budget: 50_000,
      spot: 356,
      sma20: 341, // +4.4% -> caution -> WAIT_PULLBACK
      sma50: 325,
      stop: 318,
      target: 394, // Pullback R:R @ 341 = (394 - 341) / (341 - 318) = 53 / 23 = 2.30:1
      consensusSignal: "BULLISH",
      evidencePct: 86,
      daysToEarnings: 35,
    });
    expect(hkWait.verdict).toBe("WAIT_PULLBACK");

    const hkSnippet = buildBuyCheckNoteSnippet({
      result: hkWait,
      activeLimitPrice: 341,
      activePullbackRr: 2.3,
    });
    expect(hkSnippet).toBe(
      "[Buy Check · WAIT] 0700.HK pullback limit HK$341.00 · Stop HK$318.00 · R:R 2.3:1",
    );
    expect(hkSnippet.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(hkSnippet).not.toMatch(/[\r\n]/);

    // 2. US GO defaults to spot entry, and switches to pullback limit when nudged
    const usGo = evaluateBuyRealityCheck({
      ticker: "NVDA",
      budget: 5_000,
      spot: 140,
      sma20: 138,
      sma50: 130,
      stop: 130,
      target: 165,
      consensusSignal: "BULLISH",
      evidencePct: 88,
      daysToEarnings: 40,
    });
    expect(usGo.verdict).toBe("GO");

    const usGoSpotSnippet = buildBuyCheckNoteSnippet({ result: usGo });
    expect(usGoSpotSnippet).toBe(
      "[Buy Check · GO] NVDA spot $140.00 · Stop $130.00 · R:R 2.5:1",
    );

    const usGoNudgedSnippet = buildBuyCheckNoteSnippet({
      result: usGo,
      activeLimitPrice: 137.2,
      activePullbackRr: 3.86,
      usePullbackLimit: true,
    });
    expect(usGoNudgedSnippet).toBe(
      "[Buy Check · GO] NVDA pullback limit $137.20 · Stop $130.00 · R:R 3.9:1",
    );

    // 3. Optional book-impact caution & hard length cap
    const cautionSnippet = buildBuyCheckNoteSnippet({
      result: hkWait,
      activeLimitPrice: 341,
      activePullbackRr: 2.3,
      portfolioImpact: {
        isOwned: true,
        existingShares: 200,
        sectorLabel: "China Internet & Platform",
        isTechClusterTicker: true,
        currentWeightPct: 50,
        postWeightPct: 66.7,
        exceedsSingleNameCap: true,
        maxSingleNameCapPct: 30,
        currentTechClusterPct: 50,
        postTechClusterPct: 66.7,
        elevatesTechClusterWarning: true,
        idleCashLocal: 20_000,
        buyCapitalLocal: 34_100,
        cashCovered: false,
        cashShortfallLocal: 14_100,
      },
    });
    expect(cautionSnippet).toContain("Caution:");
    expect(cautionSnippet).toContain(">30% cap (66.7%)");
    expect(cautionSnippet).toContain("Cash -HK$14,100");
    expect(cautionSnippet.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // Synthetic oversized ticker forces clamp strictly <= TICKER_NOTE_MAX_LENGTH
    const oversized = buildBuyCheckNoteSnippet({
      result: {
        ...hkWait,
        ticker: "VERY-LONG-SYNTHETIC-TICKER-".repeat(8),
      },
      activeLimitPrice: 341,
      activePullbackRr: 2.3,
    });
    expect(oversized.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(oversized.endsWith("…")).toBe(true);
  });

  it("mergeBuyCheckNoteSnippet appends custom notes with ' · ', replaces prior Buy Check blocks without spamming, and clamps <= TICKER_NOTE_MAX_LENGTH", () => {
    const first =
      "[Buy Check · WAIT] 0700.HK pullback limit HK$341.00 · Stop HK$318.00 · R:R 2.3:1";
    const updated =
      "[Buy Check · WAIT] 0700.HK pullback limit HK$321.18 · Stop HK$318.00 · R:R 22.9:1";

    // Fresh note
    expect(mergeBuyCheckNoteSnippet(null, first)).toBe(first);

    // Append cleanly to existing custom thesis
    const merged = mergeBuyCheckNoteSnippet("Core HK compounder", first);
    expect(merged).toBe(`Core HK compounder · ${first}`);

    // Idempotent repeated click
    expect(mergeBuyCheckNoteSnippet(merged, first)).toBe(merged);

    // Updating pullback limit replaces prior [Buy Check · ...] cleanly while keeping custom note
    const replaced = mergeBuyCheckNoteSnippet(merged, updated);
    expect(replaced).toBe(`Core HK compounder · ${updated}`);
    expect(replaced.match(/\[Buy Check · /g)).toHaveLength(1);

    // Replacing a leading [Buy Check · ...] prefix keeps trailing custom prose
    const replacedPrefix = mergeBuyCheckNoteSnippet(
      `${first} · Review after Q3 earnings`,
      updated,
    );
    expect(replacedPrefix).toBe(`${updated} · Review after Q3 earnings`);

    // Very long existing custom note clamps cleanly <= TICKER_NOTE_MAX_LENGTH while retaining verdict
    const longCustom = "A".repeat(190);
    const clamped = mergeBuyCheckNoteSnippet(longCustom, first);
    expect(clamped.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(clamped).toContain(first);
  });

  it("buildBuyCheckVerdictMarkdown builds complete Notion/WhatsApp brief with 5 checks and optional Your Book Impact", () => {
    const res = evaluateBuyRealityCheck({
      ticker: "0700.HK",
      budget: 50_000,
      spot: 356,
      sma20: 341,
      sma50: 325,
      stop: 318,
      target: 394,
      consensusSignal: "BULLISH",
      evidencePct: 86,
      daysToEarnings: 35,
    });

    const mdWithoutBook = buildBuyCheckVerdictMarkdown({
      result: res,
      companyName: "Tencent 騰訊",
      budget: 50_000,
      activeLimitPrice: 341,
      activeLimitBasis: "20d SMA pullback",
      activePullbackRr: 2.3,
      portfolioImpact: null,
    });

    expect(mdWithoutBook).toContain(
      '# MarketPulse "Should I Buy Now?" Verdict — 0700.HK',
    );
    expect(mdWithoutBook).toContain("**Company:** Tencent 騰訊");
    expect(mdWithoutBook).toContain("**Verdict:** WAIT FOR PULLBACK");
    expect(mdWithoutBook).toContain("**Score:** 3/5 pass · 1 caution · 1 fail");
    expect(mdWithoutBook).toContain(
      "Spot HK$356.00 · Pullback Limit HK$341.00 (20d SMA pullback) · Stop HK$318.00 · Target HK$394.00",
    );
    expect(mdWithoutBook).toContain("## 5 Institutional Checks");
    expect(mdWithoutBook).toContain("| 20d SMA Extension |");
    expect(mdWithoutBook).toContain("| Spot Reward-to-Risk |");
    expect(mdWithoutBook).toContain("| Earnings Trap Guard |");
    expect(mdWithoutBook).toContain("| HKEX Board-Lot Sizing |");
    expect(mdWithoutBook).toContain("| Desk & Concentration |");
    expect(mdWithoutBook).not.toContain("## Your Book Impact");

    const mdWithBook = buildBuyCheckVerdictMarkdown({
      result: res,
      companyName: "Tencent 騰訊",
      budget: 50_000,
      activeLimitPrice: 341,
      activeLimitBasis: "20d SMA pullback",
      activePullbackRr: 2.3,
      portfolioImpact: {
        isOwned: true,
        existingShares: 200,
        sectorLabel: "China Internet & Platform",
        isTechClusterTicker: true,
        currentWeightPct: 50,
        postWeightPct: 60.2,
        exceedsSingleNameCap: true,
        maxSingleNameCapPct: 30,
        currentTechClusterPct: 50,
        postTechClusterPct: 60.2,
        elevatesTechClusterWarning: false,
        idleCashLocal: 40_000,
        buyCapitalLocal: 34_100,
        cashCovered: true,
        cashShortfallLocal: 0,
      },
    });

    expect(mdWithBook).toContain("## Your Book Impact");
    expect(mdWithBook).toContain("In Book · 200 sh (50.0% → 60.2%)");
    expect(mdWithBook).toContain("Exceeds 30% single-name cap");
    expect(mdWithBook).toContain("China Internet & Platform");
    expect(mdWithBook).toContain("Idle Cash (HKD):");
    expect(mdWithBook).toContain("Covered (HK$40,000 idle vs HK$34,100 ticket)");
  });

  it("clicking buy-check-save-note-btn saves fresh & merged notes to ticker-notes-store, plays complete sound, flips to single-check solid emerald Saved to Note, and reverts after 2s", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.useFakeTimers();
    try {
      render(
        <BuyRealityCheckModal
          open
          onClose={vi.fn()}
          ticker="0700.HK"
          companyName="Tencent 騰訊"
          spot={356}
          sma20={341}
          sma50={325}
          stop={318}
          target={394}
          consensusSignal="BULLISH"
          evidencePct={86}
          daysToEarnings={35}
        />,
      );

      const saveBtn = screen.getByTestId("buy-check-save-note-btn");
      expect(saveBtn).toHaveClass("print:hidden");
      expect(saveBtn).toHaveTextContent("Save to Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");

      // 1. Fresh note save
      fireEvent.click(saveBtn);

      expect(playSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved to Note");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelector("svg")).not.toBeNull();
      expect(saveBtn.className).toContain("bg-emerald-600");
      expect(saveBtn.className).toContain("dark:bg-emerald-500");

      const firstSaved = getTickerNote("0700.HK");
      expect(firstSaved?.note).toBe(
        "[Buy Check · WAIT] 0700.HK pullback limit HK$341.00 · Stop HK$318.00 · R:R 2.3:1",
      );

      // Reverts cleanly after 2s
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveTextContent("Save to Note");

      // 2. Existing custom note preserved & subsequent pullback-limit update replaces prior block without spam
      act(() => {
        saveTickerNote("0700.HK", "Core HK compounder");
      });
      fireEvent.click(saveBtn);

      const mergedNote = getTickerNote("0700.HK");
      expect(mergedNote?.note).toBe(
        "Core HK compounder · [Buy Check · WAIT] 0700.HK pullback limit HK$341.00 · Stop HK$318.00 · R:R 2.3:1",
      );

      // Nudge to Near Support (+1% = HK$321.18) and click Save to Note again
      fireEvent.click(screen.getByTestId("buy-check-limit-preset-near-support"));
      fireEvent.click(saveBtn);

      const updatedNote = getTickerNote("0700.HK");
      expect(updatedNote?.note).toContain("Core HK compounder · ");
      expect(updatedNote?.note).toContain("pullback limit HK$321.18");
      expect(updatedNote?.note).not.toContain("HK$341.00");
      expect(updatedNote?.note.match(/\[Buy Check · /g)).toHaveLength(1);
      expect(updatedNote!.note.length).toBeLessThanOrEqual(
        TICKER_NOTE_MAX_LENGTH,
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("clicking buy-check-copy-btn copies Markdown brief, flips to single-check solid emerald Copied Verdict for 2s, and cleans up pending timeouts on unmount", async () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 50, avgCost: 100 });
    setPortfolioIdleCash({ idleCashUsd: 6_000 });

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    try {
      const { unmount } = render(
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

      const copyBtn = screen.getByTestId("buy-check-copy-btn");
      expect(copyBtn).toHaveClass("print:hidden");
      expect(copyBtn).toHaveTextContent("Copy Verdict");
      expect(copyBtn).toHaveAttribute("data-copied", "false");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMarkdown = copySpy.mock.calls[0][0];
      expect(copiedMarkdown).toContain(
        '# MarketPulse "Should I Buy Now?" Verdict — NVDA',
      );
      expect(copiedMarkdown).toContain("**Verdict:** DO NOT CHASE");
      expect(copiedMarkdown).toContain("## 5 Institutional Checks");
      expect(copiedMarkdown).toContain("## Your Book Impact");
      expect(playSpy).toHaveBeenCalledWith("tick");

      expect(copyBtn).toHaveAttribute("data-copied", "true");
      expect(copyBtn).toHaveTextContent("Copied Verdict");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.className).toContain("bg-emerald-600");
      expect(copyBtn.className).toContain("dark:bg-emerald-500");

      // Reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn).toHaveTextContent("Copy Verdict");

      // Trigger both feedback timers and unmount early -> both timers cleared cleanly
      clearTimeoutSpy.mockClear();
      fireEvent.click(screen.getByTestId("buy-check-save-note-btn"));
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(screen.getByTestId("buy-check-save-note-btn")).toHaveAttribute(
        "data-saved",
        "true",
      );
      expect(copyBtn).toHaveAttribute("data-copied", "true");

      unmount();
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("audits Pullback Limit Nudge Pills for high-contrast Light/Dark brushed-gold styling and enforces zero .al-glass & wrap-safe utility actions", () => {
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

    const recBtn = screen.getByTestId("buy-check-limit-preset-recommended");
    const dip2Btn = screen.getByTestId("buy-check-limit-preset-dip-2pct");
    const nearSupportBtn = screen.getByTestId(
      "buy-check-limit-preset-near-support",
    );

    const expectedActiveGoldClasses = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];

    // Default active pill: Recommended
    for (const cls of expectedActiveGoldClasses) {
      expect(recBtn.className).toContain(cls);
    }
    expect(recBtn.textContent).not.toContain("✓");

    // Click -2% Dip -> inherits high-contrast Light/Dark gold styling
    fireEvent.click(dip2Btn);
    for (const cls of expectedActiveGoldClasses) {
      expect(dip2Btn.className).toContain(cls);
    }
    expect(dip2Btn.textContent).not.toContain("✓");

    // Click Near Support (+1%) -> inherits high-contrast Light/Dark gold styling
    fireEvent.click(nearSupportBtn);
    for (const cls of expectedActiveGoldClasses) {
      expect(nearSupportBtn.className).toContain(cls);
    }
    expect(nearSupportBtn.textContent).not.toContain("✓");

    // Utility row is print:hidden, wrap-safe, non-truncating, with zero .al-glass / backdrop-blur
    const utilityRow = screen.getByTestId("buy-check-utility-actions");
    expect(utilityRow.className).toContain("print:hidden");
    expect(utilityRow.className).toContain("flex-wrap");
    expect(utilityRow.className).toContain("min-w-0");
    expect(utilityRow.className).toContain("max-w-full");

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal.querySelector(".al-glass")).toBeNull();
    expect(modal.className).not.toContain("al-glass");
    expect(modal.innerHTML).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 6. Cycle 125A: Hide $ Privacy Mask & Live Broker Fee Reality Preview ─────

describe("Cycle 125A: Hide $ Privacy Mask & Live Broker Fee Reality Preview", () => {
  beforeEach(() => {
    clearPortfolioState();
    resetPersonalRiskProfile();
  });

  afterEach(() => {
    cleanup();
    clearPortfolioState();
    resetPersonalRiskProfile();
  });

  it("buildBuyCheckVerdictMarkdown masks budget, deployed/buffer, fee estimate, and covered idle cash to [Hidden] when hideMoney is true while staying backward-compatible when omitted", () => {
    const res = evaluateBuyRealityCheck({
      ticker: "0700.HK",
      budget: 50_000,
      spot: 356,
      sma20: 341,
      sma50: 325,
      stop: 318,
      target: 394,
      consensusSignal: "BULLISH",
      evidencePct: 86,
      daysToEarnings: 35,
    });
    const feeEst = computeTradeFeeEstimate({
      market: "HKEX",
      notional: 34_100,
      shares: 100,
      broker: "futu",
      sideCount: 2,
    });
    const impact = {
      isOwned: true,
      existingShares: 200,
      sectorLabel: "China Internet & Platform",
      isTechClusterTicker: true,
      currentWeightPct: 50,
      postWeightPct: 60.2,
      exceedsSingleNameCap: true,
      maxSingleNameCapPct: 30,
      currentTechClusterPct: 50,
      postTechClusterPct: 60.2,
      elevatesTechClusterWarning: false,
      idleCashLocal: 40_000,
      buyCapitalLocal: 34_100,
      cashCovered: true,
      cashShortfallLocal: 0,
    };

    const maskedMd = buildBuyCheckVerdictMarkdown({
      result: res,
      companyName: "Tencent 騰訊",
      budget: 50_000,
      activeLimitPrice: 341,
      activeLimitBasis: "20d SMA pullback",
      activePullbackRr: 2.3,
      portfolioImpact: impact,
      feeEstimate: feeEst,
      feeBrokerLabel: "Futu / Moomoo HK",
      hideMoney: true,
    });

    // Personal dollar figures replaced with [Hidden]
    expect(maskedMd).toContain("- **Ticket Budget:** [Hidden] (100 sh · 1 lot)");
    expect(maskedMd).toContain(
      `- **Est. Round-Trip Fees (Futu / Moomoo HK):** [Hidden] (${feeEst.roundTripPct.toFixed(2)}% drag · incl. 0.10% HKEX Stamp Duty)`,
    );
    expect(maskedMd).toContain("Deploys [Hidden] · [Hidden] buffer");
    expect(maskedMd).toContain(
      "- **Idle Cash (HKD):** Covered ([Hidden] idle vs [Hidden] ticket)",
    );

    // Zero dollar budget / deployed / buffer / fee / cash leaks
    expect(maskedMd).not.toContain("HK$50,000");
    expect(maskedMd).not.toContain("HK$35,600");
    expect(maskedMd).not.toContain("HK$14,400");
    expect(maskedMd).not.toContain("HK$40,000");
    expect(maskedMd).not.toContain("HK$34,100");
    expect(maskedMd).not.toContain(`HK$${feeEst.roundTripCost.toFixed(2)}`);

    // Public price levels, shares/lots, R:R, 5 checks, fee drag %, and weight shifts preserved
    expect(maskedMd).toContain(
      "Spot HK$356.00 · Pullback Limit HK$341.00 (20d SMA pullback) · Stop HK$318.00 · Target HK$394.00",
    );
    expect(maskedMd).toContain("- **Reward-to-Risk:** Spot 1.0:1 → Pullback 2.3:1");
    expect(maskedMd).toContain("## 5 Institutional Checks");
    expect(maskedMd).toContain("| HKEX Board-Lot Sizing | 100 sh (1 lot) | PASS |");
    expect(maskedMd).toContain("In Book · 200 sh (50.0% → 60.2%)");

    // Backward-compatible default (hideMoney omitted -> unmasked dollars)
    const defaultMd = buildBuyCheckVerdictMarkdown({
      result: res,
      companyName: "Tencent 騰訊",
      budget: 50_000,
      activeLimitPrice: 341,
      activeLimitBasis: "20d SMA pullback",
      activePullbackRr: 2.3,
      portfolioImpact: impact,
    });
    expect(defaultMd).toContain("- **Ticket Budget:** HK$50,000 (100 sh · 1 lot)");
    expect(defaultMd).toContain("Covered (HK$40,000 idle vs HK$34,100 ticket)");
    expect(defaultMd).not.toContain("[Hidden]");
  });

  it("buildBuyCheckVerdictMarkdown masks cash shortfall and HKEX min-lot failure dollar figures to [Hidden] when hideMoney is true", () => {
    const failedLot = evaluateBuyRealityCheck({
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
    const shortfallImpact = {
      isOwned: true,
      existingShares: 100,
      sectorLabel: "China Internet & Platform",
      isTechClusterTicker: true,
      currentWeightPct: 40,
      postWeightPct: 55.5,
      exceedsSingleNameCap: true,
      maxSingleNameCapPct: 30,
      currentTechClusterPct: 40,
      postTechClusterPct: 55.5,
      elevatesTechClusterWarning: false,
      idleCashLocal: 12_000,
      buyCapitalLocal: 34_100,
      cashCovered: false,
      cashShortfallLocal: 22_100,
    };

    const md = buildBuyCheckVerdictMarkdown({
      result: failedLot,
      budget: 20_000,
      portfolioImpact: shortfallImpact,
      hideMoney: true,
    });

    expect(md).toContain("- **Ticket Budget:** [Hidden]");
    expect(md).toContain("Need [Hidden] for 1 min lot (100 sh)");
    expect(md).toContain(
      "- **Idle Cash (HKD):** Shortfall [Hidden] ([Hidden] idle vs [Hidden] ticket)",
    );
    expect(md).not.toContain("HK$20,000");
    expect(md).not.toContain("HK$34,100");
    expect(md).not.toContain("HK$22,100");
    expect(md).not.toContain("HK$12,000");
    expect(md).toContain("40.0% → 55.5%");
  });

  it("buy-check-privacy-btn toggles to brushed-gold Show $ with playDeskSound('tick'), masks on-screen HKEX dollar totals to ••••, and restores cleanly on toggle-off", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350 });
    upsertPortfolioHolding({ ticker: "1299.HK", shares: 1000, avgCost: 70 });
    setPortfolioIdleCash({ idleCashHkd: 40_000 });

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

    const privacyBtn = screen.getByTestId("buy-check-privacy-btn");
    const pinBtn = screen.getByTestId("buy-check-pin-btn");
    expect(privacyBtn.parentElement).toBe(pinBtn.parentElement);
    expect(privacyBtn).toHaveClass("print:hidden");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");

    // Baseline unmasked values visible before toggle
    expect(screen.getByTestId("buy-check-budget-input")).toHaveValue(50000);
    expect(screen.getByTestId("buy-check-min-lot-summary")).toHaveTextContent(
      "1 lot = 100 sh (HK$34,100)",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "Deploys HK$34,100 · HK$15,900 buffer",
    );
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent(
      "HK$107.72",
    );
    expect(screen.getByTestId("buy-check-impact-ticket")).toHaveTextContent(
      "HK$33,600 ticket",
    );
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Covered (HK$40,000)",
    );

    // Toggle Hide $ ON
    fireEvent.click(privacyBtn);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-hidden", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.textContent).not.toContain("✓");
    for (const cls of [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ]) {
      expect(privacyBtn.className).toContain(cls);
    }

    // Personal dollar readouts masked to ••••
    expect(screen.getByTestId("buy-check-budget-input")).toHaveValue("••••");
    expect(screen.getByTestId("buy-check-min-lot-summary")).toHaveTextContent(
      "1 lot = 100 sh (••••)",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "Deploys •••• · •••• buffer",
    );
    expect(screen.getByTestId("buy-check-row-lot")).not.toHaveTextContent(
      "HK$34,100",
    );
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent("••••");
    expect(screen.getByTestId("buy-check-impact-ticket")).toHaveTextContent(
      "· •••• ticket",
    );
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Covered (••••)",
    );
    expect(screen.getByTestId("buy-check-impact-cash")).toHaveTextContent(
      "Covered by idle cash · •••• left",
    );
    expect(screen.getByTestId("buy-check-impact-cash")).not.toHaveTextContent(
      "HK$40,000",
    );

    // Public price levels, share/lot counts, 5/5 verdict checks, fee drag %, and weight shifts remain visible
    expect(screen.getByTestId("buy-check-pullback-strip")).toHaveTextContent(
      "Spot HK$341.00",
    );
    expect(screen.getByTestId("buy-check-active-limit-price")).toHaveTextContent(
      "HK$336.00",
    );
    expect(screen.getByTestId("buy-check-pullback-strip")).toHaveTextContent(
      "Stop HK$320.00 · Target HK$390.00",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "100 sh (1 lot)",
    );
    expect(screen.getByTestId("buy-check-verdict")).toHaveTextContent(
      "4/5 pass · 1 caution",
    );
    expect(screen.getByTestId("buy-check-rr-upgrade-copy")).toHaveTextContent(
      "Waiting for HK$336.00 upgrades R:R from 2.3:1 → 3.4:1",
    );
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.32% drag",
    );
    expect(screen.getByTestId("buy-check-impact-weight")).toHaveTextContent(
      "In Book · 200 sh (50.0% →",
    );

    // Toggle Hide $ OFF -> restores cleanly
    fireEvent.click(privacyBtn);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(screen.getByTestId("buy-check-budget-input")).toHaveValue(50000);
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent(
      "HK$107.72",
    );
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Covered (HK$40,000)",
    );
    expect(screen.getByTestId("buy-check-row-lot")).toHaveTextContent(
      "Deploys HK$34,100 · HK$15,900 buffer",
    );
  });

  it("Hide $ masks Your Book Impact shortfall dollar readouts to •••• while keeping cap & cluster % warnings visible", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 40, avgCost: 100 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 20, avgCost: 300 });
    upsertPortfolioHolding({ ticker: "JPM", shares: 50, avgCost: 200 });
    setPortfolioIdleCash({ idleCashUsd: 6_000 });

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

    fireEvent.click(screen.getByTestId("buy-check-preset-10000"));
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Shortfall $3,891.01",
    );

    fireEvent.click(screen.getByTestId("buy-check-privacy-btn"));

    const cashTile = screen.getByTestId("buy-check-impact-cash");
    expect(screen.getByTestId("buy-check-impact-cash-status")).toHaveTextContent(
      "Shortfall ••••",
    );
    expect(cashTile).toHaveTextContent("Idle •••• vs •••• ticket");
    expect(cashTile).not.toHaveTextContent("$3,891.01");
    expect(cashTile).not.toHaveTextContent("$6,000");
    expect(cashTile).not.toHaveTextContent("$9,891.01");

    // Concentration % warnings stay 100% visible
    expect(screen.getByTestId("buy-check-impact-cap-warning")).toHaveTextContent(
      "> 30% cap",
    );
    expect(
      screen.getByTestId("buy-check-impact-tech-warning"),
    ).toHaveTextContent(">65% cluster");
    expect(screen.getByTestId("buy-check-impact-post-tech")).toHaveTextContent(
      "66.5%",
    );
  });

  it("Copy Verdict emits [Hidden] without leaking dollar budget, deployed/buffer, fee, or idle cash totals while Hide $ is active", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350 });
    upsertPortfolioHolding({ ticker: "1299.HK", shares: 1000, avgCost: 70 });
    setPortfolioIdleCash({ idleCashHkd: 40_000 });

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

    fireEvent.click(screen.getByTestId("buy-check-privacy-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("buy-check-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0][0];

    expect(copiedMarkdown).toContain(
      "- **Ticket Budget:** [Hidden] (100 sh · 1 lot)",
    );
    expect(copiedMarkdown).toContain(
      "- **Est. Round-Trip Fees (Futu / Moomoo HK):** [Hidden] (0.32% drag · incl. 0.10% HKEX Stamp Duty)",
    );
    expect(copiedMarkdown).toContain("Deploys [Hidden] · [Hidden] buffer");
    expect(copiedMarkdown).toContain(
      "- **Idle Cash (HKD):** Covered ([Hidden] idle vs [Hidden] ticket)",
    );

    // Zero dollar budget / cash / fee leaks
    expect(copiedMarkdown).not.toContain("HK$50,000");
    expect(copiedMarkdown).not.toContain("HK$34,100");
    expect(copiedMarkdown).not.toContain("HK$15,900");
    expect(copiedMarkdown).not.toContain("HK$40,000");
    expect(copiedMarkdown).not.toContain("HK$33,600");
    expect(copiedMarkdown).not.toContain("HK$107.72");

    // Prices, R:R, and % weights preserved
    expect(copiedMarkdown).toContain("Spot HK$341.00");
    expect(copiedMarkdown).toContain("Pullback Limit HK$336.00");
    expect(copiedMarkdown).toContain("Stop HK$320.00");
    expect(copiedMarkdown).toContain("Target HK$390.00");
    expect(copiedMarkdown).toContain("50.0% →");
  });

  it("buy-check-fee-reality renders HKEX (0700.HK) round-trip fees with 0.10% HKEX Stamp Duty, reacts live to budget presets, and hides when 0 lots are affordable", () => {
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

    // Default HK$50k -> 1 lot = 100 sh @ HK$336 (notional HK$33,600)
    const feeStrip = screen.getByTestId("buy-check-fee-reality");
    expect(feeStrip).toHaveAttribute("data-market", "HKEX");
    expect(feeStrip).toHaveAttribute("data-broker", "futu");
    expect(screen.getByTestId("buy-check-fee-broker")).toHaveTextContent(
      "Futu / Moomoo HK",
    );
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent(
      "HK$107.72",
    );
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.32% drag",
    );
    expect(feeStrip).toHaveTextContent(
      "incl. 0.10% HKEX Stamp Duty (HK$34/side)",
    );
    expect(feeStrip).toHaveTextContent("100 sh");

    // Insufficient budget HK$20k -> 0 lots affordable -> strip hidden cleanly
    fireEvent.click(screen.getByTestId("buy-check-preset-20000"));
    expect(
      screen.queryByTestId("buy-check-fee-reality"),
    ).not.toBeInTheDocument();

    // Scale up to HK$100k -> 2 lots = 200 sh @ HK$336 (notional HK$67,200) -> HK$181.42 / 0.27% drag
    fireEvent.click(screen.getByTestId("buy-check-preset-100000"));
    const scaledStrip = screen.getByTestId("buy-check-fee-reality");
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent(
      "HK$181.42",
    );
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.27% drag",
    );
    expect(scaledStrip).toHaveTextContent(
      "incl. 0.10% HKEX Stamp Duty (HK$68/side)",
    );
    expect(scaledStrip).toHaveTextContent("200 sh");
  });

  it("buy-check-fee-reality renders US (NVDA) round-trip fees without HKEX Stamp Duty and reacts live to preferredBroker & budget changes", () => {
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

    // Default $5k -> 35 sh @ $139.31 (Futu US: $4.00 RT, 0.08% drag)
    const feeStrip = screen.getByTestId("buy-check-fee-reality");
    expect(feeStrip).toHaveAttribute("data-market", "US");
    expect(feeStrip).toHaveAttribute("data-broker", "futu");
    expect(screen.getByTestId("buy-check-fee-broker")).toHaveTextContent(
      "Futu / Moomoo US",
    );
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent("$4.00");
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.08% drag",
    );
    expect(feeStrip).not.toHaveTextContent("HKEX Stamp Duty");

    // Switch preferredBroker in Personal Risk Profile to IBKR -> live recompute ($2.02 RT, 0.04% drag)
    act(() => {
      savePersonalRiskProfile({ preferredBroker: "IBKR" });
    });
    expect(screen.getByTestId("buy-check-fee-reality")).toHaveAttribute(
      "data-broker",
      "ibkr",
    );
    expect(screen.getByTestId("buy-check-fee-broker")).toHaveTextContent(
      "IBKR US",
    );
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent("$2.02");
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.04% drag",
    );

    // Scale budget to $25k -> 179 sh @ $139.31 (IBKR US: $2.06 RT, 0.01% drag)
    fireEvent.click(screen.getByTestId("buy-check-preset-25000"));
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent("$2.06");
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.01% drag",
    );
  });

  it("masks buy-check-fee-reality dollar fee and HKEX stamp duty amount to •••• when Hide $ is toggled while keeping broker label, 0.10% HKEX Stamp Duty, share count, and live % drag visible", () => {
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

    fireEvent.click(screen.getByTestId("buy-check-privacy-btn"));

    const feeStrip = screen.getByTestId("buy-check-fee-reality");
    expect(screen.getByTestId("buy-check-fee-broker")).toHaveTextContent(
      "Futu / Moomoo HK",
    );
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent("••••");
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.32% drag",
    );
    expect(feeStrip).toHaveTextContent("incl. 0.10% HKEX Stamp Duty (••••)");
    expect(feeStrip).toHaveTextContent("100 sh");
    expect(feeStrip).not.toHaveTextContent("HK$107.72");
    expect(feeStrip).not.toHaveTextContent("HK$34");

    // Live budget preset switch updates % drag & shares while dollar fee stays masked
    fireEvent.click(screen.getByTestId("buy-check-preset-100000"));
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent("••••");
    expect(screen.getByTestId("buy-check-fee-drag-pct")).toHaveTextContent(
      "0.27% drag",
    );
    expect(feeStrip).toHaveTextContent("200 sh");
    expect(feeStrip).not.toHaveTextContent("HK$181.42");
    expect(feeStrip).not.toHaveTextContent("HK$68");
  });

  it("keeps zero .al-glass, zero backdrop-blur, mobile-safe min-w-0/max-w-full layout, and resets Hide $ cleanly when reopening the modal", () => {
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350 });
    setPortfolioIdleCash({ idleCashHkd: 40_000 });

    const { rerender } = render(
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

    fireEvent.click(screen.getByTestId("buy-check-privacy-btn"));
    expect(screen.getByTestId("buy-check-privacy-btn")).toHaveAttribute(
      "data-hidden",
      "true",
    );

    const feeStrip = screen.getByTestId("buy-check-fee-reality");
    expect(feeStrip.className).toContain("min-w-0");
    expect(feeStrip.className).toContain("max-w-full");

    const modal = screen.getByTestId("buy-reality-check-modal");
    expect(modal.querySelector(".al-glass")).toBeNull();
    expect(modal.className).not.toContain("al-glass");
    expect(modal.innerHTML).not.toContain("al-glass");
    expect(modal.className).not.toContain("backdrop-blur");
    expect(modal.innerHTML).not.toContain("backdrop-blur");

    // Close and reopen -> Hide $ resets cleanly to false
    rerender(
      <BuyRealityCheckModal
        open={false}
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
    rerender(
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

    const reopenedBtn = screen.getByTestId("buy-check-privacy-btn");
    expect(reopenedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reopenedBtn).toHaveAttribute("data-hidden", "false");
    expect(reopenedBtn).toHaveTextContent("Hide $");
    expect(screen.getByTestId("buy-check-fee-amount")).toHaveTextContent(
      "HK$107.72",
    );
  });
});
