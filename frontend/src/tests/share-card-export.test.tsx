/**
 * Unit & integration tests for Cycle 71 Track 71A:
 * 1-Click Shareable Institutional PNG Flex Cards
 *
 * Covers:
 * - Pure 1200×630 dark-obsidian (#0c1322) + brushed-gold (#d4af37) SVG builders:
 *   buildTradePlanShareCardSvg, buildBuyCheckShareCardSvg, buildJournalScorecardShareCardSvg
 * - Strict XML well-formedness & XML escaping (&, <, >, ") via DOMParser
 * - shareCardFilename formatting across plan / buy-check / scorecard
 * - downloadShareCardPng both in 2× Retina Canvas->PNG mode and graceful jsdom SVG fallback,
 *   including Blob URL creation, <a download> click, and URL.revokeObjectURL cleanup
 * - 1-click Share Card buttons on TradeDisciplinePlanner, BuyRealityCheckModal, and
 *   TradeJournalPanel: print:hidden, 2s emerald "✓ Saved PNG" revert, shares > 0 guard,
 *   mobile non-truncation on BuyRealityCheckModal, and >= 2 closed trades visibility guard
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import {
  clearTradeJournalFxCache,
  TradeJournalPanel,
} from "@/components/TradeJournalPanel";
import * as api from "@/lib/api";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  buildBuyCheckShareCardSvg,
  buildCompareShareCardSvg,
  buildDailyBriefShareCardSvg,
  buildDisciplineStreakShareCardSvg,
  buildJournalScorecardShareCardSvg,
  buildPerformanceProofShareCardSvg,
  buildPortfolioHealthShareCardSvg,
  buildPortfolioStressShareCardSvg,
  buildTradePlanShareCardSvg,
  buildWeeklyReviewShareCardSvg,
  COMPARE_CARD_WATERMARK,
  compareShareCardFilename,
  DAILY_BRIEF_WATERMARK,
  dailyBriefShareCardFilename,
  DISCIPLINE_STREAK_WATERMARK,
  disciplineStreakShareCardFilename,
  downloadCompareShareCardPng,
  downloadDailyBriefShareCardPng,
  downloadDisciplineStreakShareCardPng,
  downloadPerformanceProofShareCardPng,
  downloadPortfolioHealthShareCardPng,
  downloadPortfolioStressShareCardPng,
  downloadShareCardPng,
  downloadWeeklyReviewShareCardPng,
  PERFORMANCE_PROOF_WATERMARK,
  PORTFOLIO_HEALTH_WATERMARK,
  PORTFOLIO_STRESS_WATERMARK,
  portfolioHealthShareCardFilename,
  portfolioStressShareCardFilename,
  SHARE_CARD_WATERMARK,
  shareCardFilename,
  WEEKLY_REVIEW_WATERMARK,
  type CompareShareCardInput,
  type DailyBriefShareCardInput,
  type DisciplineStreakShareCardCell,
  type PerformanceProofShareCardInput,
  type PortfolioHealthShareCardInput,
  type PortfolioStressShareCardPayload,
  type WeeklyReviewShareCardInput,
} from "@/lib/share-card-export";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

const FIXED_NOW = new Date("2026-12-23T14:47:05Z"); // 2026-12-23 · 22:47 HKT

function assertValidSvg1200x630(svg: string): Document {
  expect(svg).toContain('width="1200"');
  expect(svg).toContain('height="630"');
  expect(svg).toContain('viewBox="0 0 1200 630"');
  expect(svg).toContain("#0c1322");
  expect(svg).toContain("#1e293b");
  expect(svg).toContain("#d4af37");
  expect(svg).toContain(SHARE_CARD_WATERMARK);

  const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
  expect(parsed.querySelector("parsererror")).toBeNull();
  const root = parsed.documentElement;
  expect(root.tagName.toLowerCase()).toBe("svg");
  expect(root.getAttribute("width")).toBe("1200");
  expect(root.getAttribute("height")).toBe("630");
  return parsed;
}

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  clearTradeJournalFxCache();
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766448000,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  clearTradeJournalFxCache();
  document.body.style.overflow = "";
});

// ── 1. Pure SVG Builders, XML Escaping & Filename ─────────────────────────────

describe("share-card-export SVG builders & filename helpers", () => {
  it("formats deterministic shareCardFilename slugs across all 3 card kinds", () => {
    expect(shareCardFilename("plan", "0700.HK", FIXED_NOW)).toBe(
      "marketpulse-plan-0700-hk-2026-12-23.png",
    );
    expect(shareCardFilename("buy-check", "NVDA", FIXED_NOW)).toBe(
      "marketpulse-buy-check-nvda-2026-12-23.png",
    );
    expect(shareCardFilename("scorecard", "HKD", FIXED_NOW)).toBe(
      "marketpulse-scorecard-hkd-2026-12-23.png",
    );
    expect(shareCardFilename("scorecard", "  ", FIXED_NOW)).toBe(
      "marketpulse-scorecard-desk-2026-12-23.png",
    );
  });

  it("builds a well-formed 1200×630 Trade Plan SVG (HKEX board lots + US shares) with strict XML escaping", () => {
    const hkSvg = buildTradePlanShareCardSvg({
      ticker: "0700.HK",
      direction: "LONG",
      marketLabel: "HKEX · HKD",
      currencyPrefix: "HK$",
      consensusSignal: "BULLISH",
      verdictLabel: "4/4 Ready to Stage",
      verdictStatus: "pass",
      shares: 300,
      boardLots: 3,
      boardLotSize: 100,
      positionCost: 156_000,
      allocationPct: 31.2,
      entryPrice: 520,
      anchorLabel: '20d SMA <"Bid"> & Pullback',
      stopPrice: 495,
      stopPct: 4.8,
      stopBasisLabel: 'Support <495> & "Floor"',
      actualMaxLoss: 7_500,
      actualRiskPct: 1.5,
      baseTarget: 570,
      basePct: 9.6,
      rrBase: 2.0,
      rewardBase: 15_000,
      ladderRungs: [
        { multiple: 1, label: "1R", targetPrice: 545, profitAmount: 7_500 },
        { multiple: 2, label: "2R", targetPrice: 570, profitAmount: 15_000 },
        { multiple: 3, label: "3R", targetPrice: 595, profitAmount: 22_500 },
      ],
      gapStress: {
        loss3: 11_955,
        pct3: 2.4,
        loss5: 14_925,
        pct5: 3.0,
        elevated: true,
      },
      now: FIXED_NOW,
    });

    assertValidSvg1200x630(hkSvg);
    expect(hkSvg).toContain("0700.HK");
    expect(hkSvg).toContain("LONG · HKEX · HKD");
    expect(hkSvg).toContain("300 sh · 3 lots");
    expect(hkSvg).toContain("ENTRY");
    expect(hkSvg).toContain("HK$520.00");
    expect(hkSvg).toContain("HARD STOP");
    expect(hkSvg).toContain("HK$495.00");
    expect(hkSvg).toContain("BASE TARGET / R:R");
    expect(hkSvg).toContain("HK$570.00");
    expect(hkSvg).toContain("2.0:1 R:R");
    expect(hkSvg).toContain("1R / 2R / 3R SCALE-OUT");
    expect(hkSvg).toContain("HK$545.00");
    expect(hkSvg).toContain("HK$595.00");
    expect(hkSvg).toContain("OVERNIGHT -3% / -5% GAP GUARD");
    expect(hkSvg).toContain("-3% Gap: -HK$11,955 (-2.4%)");
    expect(hkSvg).toContain("-5% Gap: -HK$14,925 (-3.0%)");
    expect(hkSvg).toContain("2026-12-23 · 22:47 HKT");
    // XML escaping verified for &, <, >, "
    expect(hkSvg).toContain("&lt;&quot;Bid&quot;&gt;");
    expect(hkSvg).toContain("&amp;");
    expect(hkSvg).not.toContain('<"Bid">');

    // US share count without board lots renders compact `12 sh`
    const usSvg = buildTradePlanShareCardSvg({
      ticker: "NVDA",
      direction: "LONG",
      currencyPrefix: "$",
      shares: 12,
      boardLots: null,
      entryPrice: 200,
      anchorLabel: "Spot",
      stopPrice: 190,
      stopPct: 5,
      actualMaxLoss: 120,
      actualRiskPct: 0.5,
      baseTarget: 220,
      basePct: 10,
      rrBase: 2.0,
      now: FIXED_NOW,
    });
    assertValidSvg1200x630(usSvg);
    expect(usSvg).toContain("12 sh");
    expect(usSvg).not.toContain("lots");
  });

  it("builds a well-formed 1200×630 Buy Reality Check SVG across verdicts with all 5 check badges & XML escaping", () => {
    const svg = buildBuyCheckShareCardSvg({
      ticker: "NVDA",
      companyName: 'NVIDIA <"AI"> & Co',
      isHk: false,
      currencyPrefix: "$",
      verdict: "DO_NOT_CHASE",
      verdictLabel: "DO NOT CHASE",
      budget: 10_000,
      spot: 150,
      stop: 130,
      target: 178,
      spotRr: 1.4,
      recommendedLimitPrice: 139.31,
      recommendedLimitBasis: "20d SMA pullback",
      pullbackRr: 4.16,
      affordableShares: 66,
      affordableLots: null,
      deployedCapital: 9_900,
      remainingBuffer: 100,
      criteria: [
        {
          id: "chase",
          label: "20d SMA Extension",
          status: "fail",
          metric: "+7.7%",
          detail: 'Extended >6.0% & above "20d SMA"',
        },
        {
          id: "rr",
          label: "Spot Reward-to-Risk",
          status: "fail",
          metric: "1.4:1",
          detail: "Asymmetry <1.5:1 floor",
        },
        {
          id: "event",
          label: "Earnings Trap Guard",
          status: "caution",
          metric: "18d",
          detail: "Approaching earnings window",
        },
        {
          id: "lot",
          label: "Budget & Share Sizing",
          status: "pass",
          metric: "66 sh",
          detail: "Deploys $9,900 · $100 buffer",
        },
        {
          id: "desk",
          label: "Desk & Concentration",
          status: "pass",
          metric: "BULLISH · 86% ev",
          detail: "Bullish desk alignment",
        },
      ],
      now: FIXED_NOW,
    });

    assertValidSvg1200x630(svg);
    expect(svg).toContain("NVDA");
    expect(svg).toContain("DO NOT CHASE");
    expect(svg).toContain("Spot $150.00 → Limit $139.31");
    expect(svg).toContain("R:R 1.4:1 → 4.2:1");
    expect(svg).toContain("Budget $10,000 · 66 sh");
    expect(svg).toContain("PASS");
    expect(svg).toContain("CAUTION");
    expect(svg).toContain("FAIL");
    expect(svg).toContain("2026-12-23 · 22:47 HKT");
    expect(svg).toContain("NVIDIA &lt;&quot;AI&quot;&gt; &amp; Co");
    expect(svg).toContain("Extended &gt;6.0% &amp; above &quot;20d SMA&quot;");

    // Verify GO (emerald) and WAIT_PULLBACK (gold) verdict color treatments
    const goSvg = buildBuyCheckShareCardSvg({
      ticker: "0700.HK",
      isHk: true,
      currencyPrefix: "HK$",
      verdict: "GO",
      budget: 50_000,
      spot: 341,
      stop: 320,
      target: 390,
      spotRr: 2.33,
      recommendedLimitPrice: 336,
      pullbackRr: 3.38,
      lotSize: 100,
      affordableShares: 100,
      affordableLots: 1,
      deployedCapital: 34_100,
      remainingBuffer: 15_900,
      criteria: [],
      now: FIXED_NOW,
    });
    assertValidSvg1200x630(goSvg);
    expect(goSvg).toContain("#10b981");
    expect(goSvg).toContain("100 sh (1 lot)");

    const waitSvg = buildBuyCheckShareCardSvg({
      ticker: "MSFT",
      currencyPrefix: "$",
      verdict: "WAIT_PULLBACK",
      budget: 5_000,
      spot: 420,
      stop: 400,
      target: 460,
      spotRr: 2.0,
      recommendedLimitPrice: 410,
      pullbackRr: 5.0,
      affordableShares: 11,
      deployedCapital: 4_620,
      remainingBuffer: 380,
      criteria: [],
      now: FIXED_NOW,
    });
    assertValidSvg1200x630(waitSvg);
    expect(waitSvg).toContain("WAIT FOR PULLBACK");
    expect(waitSvg).toContain("#d4af37");
  });

  it("builds a well-formed 1200×630 Journal Prop-Desk Scorecard SVG capped to top 2 insights with XML escaping", () => {
    const svg = buildJournalScorecardShareCardSvg({
      edgeGrade: "A",
      currencyScopeLabel: "All Currencies",
      closedCount: 5,
      hitTargetCount: 4,
      winRatePct: 80,
      expectancyR: 1.4,
      netR: 7.0,
      definedStopPct: 100,
      avgRiskPct: 0.8,
      avgPlannedRr: 2.5,
      peakR: 7.0,
      maxDrawdownR: -1.0,
      curvePoints: [
        { cumulativeR: 0, status: "baseline" },
        { cumulativeR: 2.0, status: "hit_target" },
        { cumulativeR: 1.0, status: "stopped" },
        { cumulativeR: 4.0, status: "hit_target" },
        { cumulativeR: 7.0, status: "hit_target" },
      ],
      insights: [
        {
          id: "market-edge",
          kind: "leak",
          title: 'US & <"FOMO"> Leak',
          metric: "HKEX +2.5R vs US -1.0R",
          prescription: 'Cut US size <50% & focus on "A+" HKEX setups.',
        },
        {
          id: "asymmetry-discipline",
          kind: "strength",
          title: "Strong Asymmetric Edge",
          metric: "Exp +1.4R · 100% stops",
          prescription: "Keep requiring >=2.0:1 R:R setups.",
        },
        {
          id: "third-insight-excluded",
          kind: "rule",
          title: "Third Insight Should Be Capped",
          metric: "N/A",
          prescription: "Must not render beyond 2 insights.",
        },
      ],
      now: FIXED_NOW,
    });

    assertValidSvg1200x630(svg);
    expect(svg).toContain("Personal Prop-Desk Scorecard");
    expect(svg).toContain("DISCIPLINE GRADE A");
    expect(svg).toContain("CLOSED WIN RATE");
    expect(svg).toContain("80%");
    expect(svg).toContain("REALIZED EXPECTANCY");
    expect(svg).toContain("+1.4R");
    expect(svg).toContain("NET R");
    expect(svg).toContain("+7.00R");
    expect(svg).toContain("DEFINED STOP %");
    expect(svg).toContain("100%");
    expect(svg).toContain("Peak +7.0R · Max DD -1.0R · 5 Closed");
    expect(svg).toContain("US &amp; &lt;&quot;FOMO&quot;&gt; Leak");
    expect(svg).toContain("Strong Asymmetric Edge");
    expect(svg).not.toContain("Third Insight Should Be Capped");
    expect(svg).toContain("2026-12-23 · 22:47 HKT");
  });

  it("builds a well-formed 1200×630 Discipline Streak Certificate SVG with 30 heatmap rect tiles, gold completed tiles, today ring, XML escaping, and zero <script>", () => {
    const completedOffsets = new Set([0, 1, 2, 10, 11, 12, 13, 14, 24, 25, 26, 27, 28, 29]);
    const cells: DisciplineStreakShareCardCell[] = Array.from(
      { length: 30 },
      (_, idx) => {
        const dayNum = idx + 1;
        const completed = completedOffsets.has(idx);
        const partial = !completed && (idx === 5 || idx === 19);
        const level = (completed ? 3 : partial ? 2 : 0) as 0 | 1 | 2 | 3;
        return {
          dateKey: `2026-12-${String(dayNum).padStart(2, "0")}`,
          shortLabel: `Dec ${dayNum}`,
          stepsDone: level,
          completed,
          level,
          isToday: idx === 29,
        };
      },
    );

    expect(disciplineStreakShareCardFilename("2026-12-23", FIXED_NOW)).toBe(
      "marketpulse-discipline-streak-2026-12-23.png",
    );
    expect(disciplineStreakShareCardFilename(undefined, FIXED_NOW)).toBe(
      "marketpulse-discipline-streak-2026-12-23.png",
    );

    const svg = buildDisciplineStreakShareCardSvg({
      currentStreakDays: 6,
      bestStreakDays: 11,
      completedLast30Days: 14,
      consistencyPct: 47,
      completedLast7Days: 6,
      totalCompletedDays: 29,
      todayCompleted: true,
      todayHktKey: "2026-12-23",
      traderLabel: 'HK Desk <script>alert("xss")</script> & "Alpha"',
      cells,
      now: FIXED_NOW,
    });

    expect(svg).toContain('width="1200"');
    expect(svg).toContain('height="630"');
    expect(svg).toContain('viewBox="0 0 1200 630"');
    expect(svg).toContain("#0c1322");
    expect(svg).toContain("#d4af37");
    expect(svg).toContain("#1e293b");
    expect(svg).toContain("MARKETPULSE");
    expect(svg).toContain("SLEEP-WELL DISCIPLINE RECORD");
    expect(svg).toContain("2026-12-23 · 22:47 HKT");
    expect(svg).toContain("CURRENT STREAK");
    expect(svg).toContain("6d");
    expect(svg).toContain("BEST STREAK");
    expect(svg).toContain("11d");
    expect(svg).toContain("30-DAY CONSISTENCY");
    expect(svg).toContain("47%");
    expect(svg).toContain("14/30 days · Last 7d: 6/7");
    expect(svg).toContain("29 total Sleep-Well days");
    expect(svg).toContain(DISCIPLINE_STREAK_WATERMARK);

    // Strict XML well-formedness & zero executable <script> tags
    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(parsed.querySelectorAll("script")).toHaveLength(0);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(svg).toContain("&amp;");

    // Exactly 30 inline SVG <rect> heatmap tiles with brushed-gold completed & slate missed fills + today ring
    const tiles = Array.from(
      parsed.querySelectorAll('#discipline-heatmap-tiles rect[data-heatmap-tile="true"]'),
    );
    expect(tiles).toHaveLength(30);

    const goldTiles = tiles.filter((el) => el.getAttribute("fill") === "#d4af37");
    expect(goldTiles).toHaveLength(14);
    expect(
      goldTiles.every((el) => el.getAttribute("data-completed") === "true"),
    ).toBe(true);

    const missedSlateTiles = tiles.filter(
      (el) => el.getAttribute("fill") === "#1e293b",
    );
    expect(missedSlateTiles).toHaveLength(14);

    const todayRing = parsed.querySelector(
      '#discipline-today-ring rect[data-today-ring="true"]',
    );
    expect(todayRing).not.toBeNull();
    expect(tiles[29]?.getAttribute("data-today")).toBe("true");

    // Partial cells input still pads cleanly to 30 <rect> tiles
    const paddedSvg = buildDisciplineStreakShareCardSvg({
      currentStreakDays: 1,
      bestStreakDays: 1,
      completedLast30Days: 1,
      cells: [
        {
          dateKey: "2026-12-23",
          shortLabel: "Dec 23",
          stepsDone: 3,
          completed: true,
          level: 3,
          isToday: true,
        },
      ],
      now: FIXED_NOW,
    });
    const paddedParsed = new DOMParser().parseFromString(
      paddedSvg,
      "image/svg+xml",
    );
    expect(paddedParsed.querySelector("parsererror")).toBeNull();
    expect(
      paddedParsed.querySelectorAll('#discipline-heatmap-tiles rect'),
    ).toHaveLength(30);
    expect(paddedSvg).toContain("3%");
    expect(paddedSvg).toContain("1/30 days · Last 7d: 1/7");
  });

  it("builds a well-formed 1200×630 Privacy-Safe Portfolio Health SVG (maskBalances true vs false), XML escaping, ribbon segments, and zero <script>", () => {
    expect(portfolioHealthShareCardFilename(FIXED_NOW)).toBe(
      "marketpulse-portfolio-health-2026-12-23.png",
    );

    const baseInput: PortfolioHealthShareCardInput = {
      displayCurrency: "HKD",
      totalEquity: 345_678,
      unrealizedPnl: 28_450.5,
      unrealizedPnlPct: 9.4,
      hkexPct: 44.5,
      usPct: 33.5,
      cashPct: 22.0,
      protectedCount: 3,
      totalHoldingsCount: 4,
      overnightShock5Pct: -3.9,
      overnightShock5Amount: 13_481,
      topHoldings: [
        {
          ticker: '0700.HK <script>alert("x")</script>',
          market: "HKEX",
          weightPct: 34.2,
          pnlPct: 12.1,
          hasStop: true,
        },
        {
          ticker: "NVDA & Co",
          market: "US",
          weightPct: 19.5,
          pnlPct: 8.6,
          hasStop: true,
        },
        {
          ticker: "MSFT",
          market: "US",
          weightPct: 14.0,
          pnlPct: 3.2,
          hasStop: true,
        },
        {
          ticker: "1299.HK",
          market: "HKEX",
          weightPct: 10.3,
          pnlPct: -1.4,
          hasStop: false,
        },
        {
          ticker: "EXTRA.HK",
          market: "HKEX",
          weightPct: 4.0,
          pnlPct: 1.0,
          hasStop: false,
        },
      ],
      maxSingleNameTicker: "0700.HK",
      maxSingleNamePct: 34.2,
      fxRate: 7.78,
      maskBalances: true,
      now: FIXED_NOW,
    };

    // 1. Privacy-Safe (% Only) Mode: maskBalances = true
    const maskedSvg = buildPortfolioHealthShareCardSvg(baseInput);
    expect(maskedSvg).toContain('width="1200"');
    expect(maskedSvg).toContain('height="630"');
    expect(maskedSvg).toContain('viewBox="0 0 1200 630"');
    expect(maskedSvg).toContain("#0c1322");
    expect(maskedSvg).toContain("#d4af37");
    expect(maskedSvg).toContain("#38bdf8");
    expect(maskedSvg).toContain("#64748b");
    expect(maskedSvg).toContain("MARKETPULSE");
    expect(maskedSvg).toContain("PORTFOLIO HEALTH SNAPSHOT");
    expect(maskedSvg).toContain("PRIVACY MODE · % ONLY");
    expect(maskedSvg).toContain("••• (Hidden)");
    expect(maskedSvg).toContain("+9.4%");
    expect(maskedSvg).toContain("HKEX 44.5% · US 33.5% · Cash 22%");
    expect(maskedSvg).toContain("3/4 · 75%");
    expect(maskedSvg).toContain("3/4 Protected");
    expect(maskedSvg).toContain("-3.9%");
    expect(maskedSvg).toContain("0700.HK 34.2%");
    expect(maskedSvg).toContain("2026-12-23 · 22:47 HKT");
    expect(maskedSvg).toContain(
      "Disciplined HKEX &amp; US Portfolio Co-Pilot · MarketPulse · Not financial advice",
    );
    // Exact balances MUST be hidden in masked mode!
    expect(maskedSvg).not.toContain("345,678");
    expect(maskedSvg).not.toContain("28,450");
    expect(maskedSvg).not.toContain("13,481");
    expect(maskedSvg).not.toContain("HK$");
    // Capped to top 4 holdings
    expect(maskedSvg).not.toContain("EXTRA.HK");
    // XML escaping & zero executable <script>
    expect(maskedSvg).not.toContain("<script>");
    expect(maskedSvg).toContain("&lt;");
    expect(maskedSvg).toContain("&amp;");

    const parsedMasked = new DOMParser().parseFromString(
      maskedSvg,
      "image/svg+xml",
    );
    expect(parsedMasked.querySelector("parsererror")).toBeNull();
    expect(parsedMasked.querySelectorAll("script")).toHaveLength(0);
    expect(parsedMasked.documentElement.textContent).toContain(
      PORTFOLIO_HEALTH_WATERMARK,
    );

    // Explicit XSS payload in maxSingleNameTicker escapes <, >, ", & completely without <script>
    const xssSvg = buildPortfolioHealthShareCardSvg({
      ...baseInput,
      maxSingleNameTicker: '<script>"x"&y</script>',
    });
    expect(xssSvg).not.toContain("<script>");
    expect(xssSvg).toContain("&lt;SCRIPT&gt;&quot;X&quot;&amp;Y&lt;/SCRIPT&gt;");
    const parsedXss = new DOMParser().parseFromString(xssSvg, "image/svg+xml");
    expect(parsedXss.querySelector("parsererror")).toBeNull();
    expect(parsedXss.querySelectorAll("script")).toHaveLength(0);
    expect(
      parsedMasked.querySelector(
        '#portfolio-allocation-ribbon rect[data-allocation-segment="hkex"]',
      )?.getAttribute("fill"),
    ).toBe("#d4af37");
    expect(
      parsedMasked.querySelector(
        '#portfolio-allocation-ribbon rect[data-allocation-segment="us"]',
      )?.getAttribute("fill"),
    ).toBe("#38bdf8");
    expect(
      parsedMasked.querySelector(
        '#portfolio-allocation-ribbon rect[data-allocation-segment="cash"]',
      )?.getAttribute("fill"),
    ).toBe("#64748b");

    // 2. Full Balance Mode: maskBalances = false
    const unmaskedSvg = buildPortfolioHealthShareCardSvg({
      ...baseInput,
      topHoldings: [
        { ticker: "0700.HK", market: "HKEX", weightPct: 24.5, hasStop: true },
        { ticker: "NVDA", market: "US", weightPct: 19.5, hasStop: true },
      ],
      maxSingleNameTicker: "0700.HK",
      maxSingleNamePct: 24.5,
      maskBalances: false,
    });
    const parsedUnmasked = new DOMParser().parseFromString(
      unmaskedSvg,
      "image/svg+xml",
    );
    expect(parsedUnmasked.querySelector("parsererror")).toBeNull();
    expect(parsedUnmasked.querySelectorAll("script")).toHaveLength(0);
    expect(unmaskedSvg).not.toContain("PRIVACY MODE · % ONLY");
    expect(unmaskedSvg).not.toContain("••• (Hidden)");
    expect(unmaskedSvg).toContain("HK$345,678");
    expect(unmaskedSvg).toContain("+HK$28,450.50");
    expect(unmaskedSvg).toContain("-HK$13,481");
    expect(unmaskedSvg).toContain("+9.4%");
    expect(unmaskedSvg).toContain("Balanced · Max single-name 24.5%");
  });

  it("builds a well-formed 1200×630 Head-to-Head Compare SVG with Edge Winner & Split Decision banners, $ & HK$ legs, XML escaping, and zero <script>", () => {
    expect(compareShareCardFilename("NVDA", "0700.HK", FIXED_NOW)).toBe(
      "marketpulse-compare-NVDA-vs-0700-HK-2026-12-23.png",
    );
    expect(compareShareCardFilename(" nvda ", "0700.hk", FIXED_NOW)).toBe(
      "marketpulse-compare-NVDA-vs-0700-HK-2026-12-23.png",
    );
    expect(compareShareCardFilename("  ", "", FIXED_NOW)).toBe(
      "marketpulse-compare-LEGA-vs-LEGB-2026-12-23.png",
    );

    const winnerInput: CompareShareCardInput = {
      legA: {
        ticker: "NVDA",
        companyName: 'NVIDIA <"Blackwell"> & Co',
        market: "US",
        currencyPrefix: "$",
        signal: "BULLISH",
        spot: 196.4,
        change1dPct: 1.4,
        conviction: 4.0,
        evidencePct: 82,
        bullishCount: 2,
        neutralCount: 1,
        bearishCount: 1,
        keyCatalyst:
          'CoWoS & rack checks <script>alert("xss")</script> accelerating [SOURCE: Reuters].',
        spotRr: 2.5,
      },
      legB: {
        ticker: "0700.HK",
        companyName: "Tencent 騰訊",
        market: "HKEX",
        currencyPrefix: "HK$",
        signal: "BULLISH",
        spot: 485.6,
        change1dPct: 3.15,
        conviction: 4.5,
        evidencePct: 90,
        bullishCount: 4,
        neutralCount: 0,
        bearishCount: 0,
        keyCatalyst:
          "WeChat Video Accounts & mini-games expanding margin mix [SOURCE: HKEX].",
        spotRr: 2.8,
      },
      winnerTicker: "0700.HK",
      now: FIXED_NOW,
    };

    const winnerSvg = buildCompareShareCardSvg(winnerInput);
    expect(winnerSvg).toContain('width="1200"');
    expect(winnerSvg).toContain('height="630"');
    expect(winnerSvg).toContain('viewBox="0 0 1200 630"');
    expect(winnerSvg).toContain("#0c1322");
    expect(winnerSvg).toContain("#d4af37");
    expect(winnerSvg).toContain("MARKETPULSE");
    expect(winnerSvg).toContain("4-DESK HEAD-TO-HEAD COMPARISON");
    expect(winnerSvg).toContain("2026-12-23 · 22:47 HKT");
    expect(winnerSvg).toContain("EDGE WINNER · 0700.HK");
    expect(winnerSvg).toContain("Higher 4-Desk Conviction, Evidence &amp; Desk Alignment");
    expect(winnerSvg).toContain("NVDA");
    expect(winnerSvg).toContain("0700.HK");
    expect(winnerSvg).toContain("Tencent 騰訊");
    expect(winnerSvg).toContain("US");
    expect(winnerSvg).toContain("HKEX");
    expect(winnerSvg).toContain("BULLISH");
    expect(winnerSvg).toContain("$196.40");
    expect(winnerSvg).toContain("HK$485.60");
    expect(winnerSvg).toContain("1D +1.4%");
    expect(winnerSvg).toContain("Gap +3.2%");
    expect(winnerSvg).toContain("4.0/5");
    expect(winnerSvg).toContain("4.5/5");
    expect(winnerSvg).toContain("82%");
    expect(winnerSvg).toContain("90%");
    expect(winnerSvg).toContain("2 Bull");
    expect(winnerSvg).toContain("1 Hold");
    expect(winnerSvg).toContain("1 Bear");
    expect(winnerSvg).toContain("4 Bull");
    expect(winnerSvg).toContain("VS");
    expect(winnerSvg).toContain(COMPARE_CARD_WATERMARK);
    expect(winnerSvg).not.toContain("[SOURCE:");

    // XML well-formedness, escaping & zero executable <script> tags
    expect(winnerSvg).not.toContain("<script>");
    expect(winnerSvg).toContain("NVIDIA &lt;&quot;Blackwell&quot;&gt; &amp; Co");
    expect(winnerSvg).toContain("&lt;script&gt;");
    const parsedWinner = new DOMParser().parseFromString(
      winnerSvg,
      "image/svg+xml",
    );
    expect(parsedWinner.querySelector("parsererror")).toBeNull();
    expect(parsedWinner.querySelectorAll("script")).toHaveLength(0);
    expect(
      parsedWinner
        .querySelector("#compare-verdict-banner")
        ?.getAttribute("data-winner"),
    ).toBe("0700.HK");
    expect(
      parsedWinner.querySelector("#compare-leg-A")?.getAttribute("data-winner"),
    ).toBe("false");
    expect(
      parsedWinner.querySelector("#compare-leg-B")?.getAttribute("data-winner"),
    ).toBe("true");
    expect(parsedWinner.querySelector("#compare-vs-badge")).not.toBeNull();

    // Split Decision mode + BEARISH / NEUTRAL badges + XSS in headline
    const splitSvg = buildCompareShareCardSvg({
      legA: {
        ticker: "MSFT",
        companyName: "Microsoft",
        signal: "NEUTRAL",
        spot: 432.1,
        change1dPct: -0.3,
        conviction: 3.5,
        evidencePct: 88,
        bullishCount: 1,
        neutralCount: 2,
        bearishCount: 1,
        keyEdge: "Azure AI cloud margin durability",
      },
      legB: {
        ticker: "9988.HK",
        companyName: "Alibaba 阿里巴巴",
        signal: "BEARISH",
        spot: 92.5,
        change1dPct: -3.4,
        conviction: 3.8,
        evidencePct: 76,
        bullishCount: 1,
        neutralCount: 1,
        bearishCount: 2,
        keyEdge: "Cloud spin-off valuation re-rating",
      },
      winnerTicker: null,
      now: FIXED_NOW,
    });
    const parsedSplit = new DOMParser().parseFromString(
      splitSvg,
      "image/svg+xml",
    );
    expect(parsedSplit.querySelector("parsererror")).toBeNull();
    expect(parsedSplit.querySelectorAll("script")).toHaveLength(0);
    expect(splitSvg).toContain("SPLIT DECISION");
    expect(splitSvg).toContain("Review Both Legs");
    expect(splitSvg).toContain("NEUTRAL");
    expect(splitSvg).toContain("BEARISH");
    expect(splitSvg).toContain("$432.10");
    expect(splitSvg).toContain("HK$92.50");
    expect(splitSvg).toContain("1D -0.3%");
    expect(splitSvg).toContain("Gap -3.4%");
    expect(
      parsedSplit
        .querySelector("#compare-verdict-banner")
        ?.getAttribute("data-winner"),
    ).toBe("NONE");

    // Explicit XSS payload in edgeHeadline & winnerTicker escapes safely
    const xssSvg = buildCompareShareCardSvg({
      ...winnerInput,
      winnerTicker: '<script>"x"&y</script>',
      edgeHeadline: '<script>alert("edge")</script> & check',
    });
    expect(xssSvg).not.toContain("<script>");
    expect(xssSvg).toContain("&lt;script&gt;alert(&quot;edge&quot;)&lt;/script&gt; &amp; check");
    const parsedXss = new DOMParser().parseFromString(xssSvg, "image/svg+xml");
    expect(parsedXss.querySelector("parsererror")).toBeNull();
    expect(parsedXss.querySelectorAll("script")).toHaveLength(0);
  });

  it("builds a well-formed 1200×630 Daily Market Brief SVG with macro regime pill, up to 3 prioritized $ & HK$ setups, sanitized thesis, XML escaping, and zero <script>", () => {
    const preHkexNow = new Date("2026-12-23T00:15:00Z"); // 2026-12-23 · 08:15 HKT
    const preUsNow = new Date("2026-12-23T13:00:00Z"); // 2026-12-23 · 21:00 HKT

    expect(dailyBriefShareCardFilename(preHkexNow)).toBe(
      "marketpulse-daily-brief-2026-12-23.png",
    );
    expect(dailyBriefShareCardFilename(preUsNow)).toBe(
      "marketpulse-daily-brief-2026-12-23.png",
    );

    const briefInput: DailyBriefShareCardInput = {
      marketScopeLabel: "US + HKEX",
      sessionWindowLabel: "08:15 HKT · Pre-HKEX Brief",
      macroRegimeLabel: "Risk-On",
      macroRegimeKey: "risk_on",
      actionCount: 2,
      watchCount: 1,
      ignoreCount: 1,
      gapCount: 1,
      reviewedCount: 2,
      totalCount: 4,
      rows: [
        // Deliberately unsorted input to verify Action -> Watch -> Ignore prioritization & top-3 cap
        {
          ticker: "1299.HK",
          companyName: "AIA 友邦",
          market: "HKEX",
          currencyPrefix: "HK$",
          bucket: "ignore",
          signal: "NEUTRAL",
          evidencePct: 70,
          spot: 64.5,
          change1dPct: 0.2,
          thesis: "Fourth-ranked Ignore row must be excluded beyond top 3.",
        },
        {
          ticker: "LLY",
          companyName: "Eli Lilly",
          market: "US",
          currencyPrefix: "$",
          bucket: "watch",
          signal: "NEUTRAL",
          evidencePct: 72,
          spot: 812.4,
          change1dPct: -1.1,
          thesis: "GLP-1 supply checks mixed; wait for support retest.",
          bullishCount: 1,
          neutralCount: 2,
          bearishCount: 1,
        },
        {
          ticker: "0700.HK",
          companyName: "Tencent 騰訊",
          market: "HKEX",
          currencyPrefix: "HK$",
          bucket: "action",
          signal: "BULLISH",
          evidencePct: 90,
          spot: 485.6,
          change1dPct: 3.4,
          thesis:
            "**WeChat Video** & mini-games margin expansion [SOURCE: HKEX Filing] <script>alert(\"xss\")</script>.",
          bullishCount: 3,
          neutralCount: 1,
          bearishCount: 0,
        },
        {
          ticker: "NVDA",
          companyName: 'NVIDIA <"Blackwell"> & Co',
          market: "US",
          currencyPrefix: "$",
          bucket: "action",
          signal: "BEARISH",
          evidencePct: 84,
          spot: 196.4,
          change1dPct: -1.8,
          thesis:
            "**Rack yield** checks flagged by supply desk [SOURCE: Reuters].",
          bullishCount: 1,
          neutralCount: 0,
          bearishCount: 3,
        },
      ],
      now: preHkexNow,
    };

    const svg = buildDailyBriefShareCardSvg(briefInput);
    expect(svg).toContain('width="1200"');
    expect(svg).toContain('height="630"');
    expect(svg).toContain('viewBox="0 0 1200 630"');
    expect(svg).toContain("#0c1322");
    expect(svg).toContain("#d4af37");
    expect(svg).toContain("MARKETPULSE");
    expect(svg).toContain("60-SECOND COMMUTE BRIEF");
    expect(svg).toContain("US + HKEX");
    expect(svg).toContain("08:15 HKT · Pre-HKEX Brief");
    expect(svg).toContain("2026-12-23 · 08:15 HKT");
    expect(svg).toContain("MACRO · Risk-On");
    expect(svg).toContain("2 Action");
    expect(svg).toContain("1 Watch");
    expect(svg).toContain("1 Gap (≥3%)");
    expect(svg).toContain("2 / 4 reviewed");
    expect(svg).toContain("ACTION");
    expect(svg).toContain("WATCH");
    expect(svg).toContain("0700.HK");
    expect(svg).toContain("Tencent 騰訊");
    expect(svg).toContain("HK$485.60");
    expect(svg).toContain("Gap +3.4%");
    expect(svg).toContain("BULLISH");
    expect(svg).toContain("90% Evid");
    expect(svg).toContain("NVDA");
    expect(svg).toContain("$196.40");
    expect(svg).toContain("1D -1.8%");
    expect(svg).toContain("BEARISH");
    expect(svg).toContain("84% Evid");
    expect(svg).toContain("LLY");
    expect(svg).toContain("NEUTRAL");
    expect(svg).toContain("$812.40");
    expect(svg).toContain(DAILY_BRIEF_WATERMARK);

    // Markdown ** and [SOURCE: ...] stripped cleanly; 4th Ignore row excluded
    expect(svg).not.toContain("**");
    expect(svg).not.toContain("[SOURCE:");
    expect(svg).not.toContain("1299.HK");
    expect(svg).toContain("WeChat Video &amp; mini-games margin expansion");
    expect(svg).toContain("Rack yield checks flagged by supply desk.");

    // Strict XML escaping & zero executable <script> tags
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("NVIDIA &lt;&quot;Blackwell&quot;&gt; &amp; Co");
    expect(svg).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");

    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(parsed.querySelectorAll("script")).toHaveLength(0);
    const setupRows = Array.from(
      parsed.querySelectorAll('#daily-brief-setups g[data-setup-row="true"]'),
    );
    expect(setupRows).toHaveLength(3);
    expect(setupRows.map((el) => el.getAttribute("data-ticker"))).toEqual([
      "0700.HK",
      "NVDA",
      "LLY",
    ]);

    // Cautious & Risk-Off macro pills + default 21:00 HKT Pre-US window label + IGNORE pill + omitted macro
    const cautiousSvg = buildDailyBriefShareCardSvg({
      marketScopeLabel: "US",
      macroRegimeLabel: "Cautious",
      macroRegimeKey: "cautious",
      actionCount: 0,
      watchCount: 0,
      gapCount: 0,
      reviewedCount: 1,
      totalCount: 1,
      rows: [
        {
          ticker: "MSFT",
          companyName: "Microsoft",
          bucket: "ignore",
          signal: "NEUTRAL",
          evidencePct: 68,
          spot: 432.1,
          change1dPct: 0.0,
          thesis: "Range-bound consolidation ahead of cloud guide.",
        },
      ],
      now: preUsNow,
    });
    expect(cautiousSvg).toContain("21:00 HKT · Pre-US Brief");
    expect(cautiousSvg).toContain("MACRO · Cautious");
    expect(cautiousSvg).toContain("IGNORE");
    expect(cautiousSvg).toContain("1 / 1 reviewed");
    expect(cautiousSvg).toContain("0 Gaps (≥3%)");

    const riskOffSvg = buildDailyBriefShareCardSvg({
      marketScopeLabel: "HKEX",
      macroRegimeLabel: "Risk-Off",
      macroRegimeKey: "risk_off",
      actionCount: 1,
      watchCount: 0,
      gapCount: 2,
      reviewedCount: 0,
      totalCount: 2,
      rows: [],
      now: preUsNow,
    });
    expect(riskOffSvg).toContain("MACRO · Risk-Off");
    expect(riskOffSvg).toContain("2 Gaps (≥3%)");
    expect(
      new DOMParser()
        .parseFromString(riskOffSvg, "image/svg+xml")
        .querySelector("parsererror"),
    ).toBeNull();

    // Omitting macro regime renders calm DESK TRIAGE SUMMARY without macro pill
    const noMacroSvg = buildDailyBriefShareCardSvg({
      marketScopeLabel: "US + HKEX",
      actionCount: 0,
      watchCount: 0,
      rows: [],
      now: preHkexNow,
    });
    expect(noMacroSvg).toContain("DESK TRIAGE SUMMARY");
    expect(noMacroSvg).not.toContain("MACRO ·");
  });
});

// ── 2. downloadShareCardPng (Canvas PNG + jsdom SVG Fallback) ─────────────────

describe("downloadShareCardPng", () => {
  it("falls back cleanly to crisp .svg Blob download in headless/jsdom and revokes object URLs", async () => {
    vi.useFakeTimers();

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-fallback-svg");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickedDownloads: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedDownloads.push(this.download);
      });
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const svg = buildTradePlanShareCardSvg({
        ticker: "NVDA",
        direction: "LONG",
        currencyPrefix: "$",
        shares: 25,
        entryPrice: 200,
        anchorLabel: "Spot",
        stopPrice: 190,
        stopPct: 5,
        actualMaxLoss: 250,
        actualRiskPct: 1,
        baseTarget: 220,
        basePct: 10,
        rrBase: 2.0,
        now: FIXED_NOW,
      });

      const ok = await downloadShareCardPng(
        svg,
        "marketpulse-plan-nvda-2026-12-23.png",
      );

      expect(ok).toBe(true);
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(clickedDownloads).toEqual([
        "marketpulse-plan-nvda-2026-12-23.svg",
      ]);

      vi.advanceTimersByTime(1050);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-fallback-svg");
    } finally {
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("rasterizes 2× Retina PNG via Canvas->toBlob when Canvas 2D & Image are available and revokes both URLs", async () => {
    vi.useFakeTimers();

    let urlCounter = 0;
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        urlCounter += 1;
        return `blob:mock-card-${urlCounter}`;
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickedDownloads: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedDownloads.push(this.download);
      });

    const scaleMock = vi.fn();
    const fillRectMock = vi.fn();
    const drawImageMock = vi.fn();
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: scaleMock,
        fillRect: fillRectMock,
        drawImage: drawImageMock,
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((callback) => {
        callback(new Blob(["png-bytes"], { type: "image/png" }));
      });

    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const svg = buildTradePlanShareCardSvg({
        ticker: "0700.HK",
        direction: "LONG",
        currencyPrefix: "HK$",
        shares: 100,
        boardLots: 1,
        entryPrice: 520,
        anchorLabel: "Spot",
        stopPrice: 495,
        stopPct: 4.8,
        actualMaxLoss: 2_500,
        actualRiskPct: 1,
        baseTarget: 570,
        basePct: 9.6,
        rrBase: 2.0,
        now: FIXED_NOW,
      });

      const ok = await downloadShareCardPng(
        svg,
        "marketpulse-plan-0700-hk-2026-12-23.png",
      );

      expect(ok).toBe(true);
      expect(scaleMock).toHaveBeenCalledWith(2, 2);
      expect(drawImageMock).toHaveBeenCalledWith(expect.any(MockImage), 0, 0, 1200, 630);
      expect(toBlobSpy).toHaveBeenCalledWith(expect.any(Function), "image/png");
      expect(clickedDownloads).toEqual([
        "marketpulse-plan-0700-hk-2026-12-23.png",
      ]);
      // Intermediate SVG URL revoked immediately after drawImage
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-card-1");

      vi.advanceTimersByTime(1050);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-card-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("recovers cleanly to SVG download and revokes URLs when Image rasterization errors", async () => {
    vi.useFakeTimers();

    let urlCounter = 0;
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        urlCounter += 1;
        return `blob:mock-err-card-${urlCounter}`;
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickedDownloads: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clickedDownloads.push(this.download);
      });
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: vi.fn(),
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D);

    const OriginalImage = globalThis.Image;
    class FailingImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onerror?.();
        });
      }
    }
    vi.stubGlobal("Image", FailingImage);

    try {
      const svg = buildJournalScorecardShareCardSvg({
        edgeGrade: "B",
        closedCount: 2,
        winRatePct: 50,
        expectancyR: 0.5,
        netR: 1.0,
        definedStopPct: 100,
        peakR: 2.0,
        maxDrawdownR: -1.0,
        insights: [],
        now: FIXED_NOW,
      });

      const ok = await downloadShareCardPng(
        svg,
        "marketpulse-scorecard-all-2026-12-23.png",
      );

      expect(ok).toBe(true);
      expect(clickedDownloads).toEqual([
        "marketpulse-scorecard-all-2026-12-23.svg",
      ]);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-err-card-1");

      vi.advanceTimersByTime(1050);
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-err-card-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("downloadDisciplineStreakShareCardPng downloads marketpulse-discipline-streak-YYYY-MM-DD.png in Canvas mode and .svg in jsdom fallback", async () => {
    vi.useFakeTimers();

    const sampleInput = {
      currentStreakDays: 4,
      bestStreakDays: 7,
      completedLast30Days: 12,
      consistencyPct: 40,
      completedLast7Days: 5,
      todayCompleted: true,
      todayHktKey: "2026-12-23",
      cells: [
        {
          dateKey: "2026-12-23",
          shortLabel: "Dec 23",
          stepsDone: 3,
          completed: true,
          level: 3 as const,
          isToday: true,
        },
      ],
      now: FIXED_NOW,
    };

    // 1. jsdom fallback (.svg)
    const createUrlFallback = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-discipline-svg");
    const revokeUrlFallback = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const ctxFallbackSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const okFallback = await downloadDisciplineStreakShareCardPng(sampleInput);
      expect(okFallback).toBe(true);
      expect(downloads).toEqual([
        "marketpulse-discipline-streak-2026-12-23.svg",
      ]);

      vi.advanceTimersByTime(1050);
      expect(revokeUrlFallback).toHaveBeenCalledWith("blob:mock-discipline-svg");
    } finally {
      ctxFallbackSpy.mockRestore();
      clickSpy.mockRestore();
      revokeUrlFallback.mockRestore();
      createUrlFallback.mockRestore();
    }

    // 2. 2× Retina Canvas -> PNG mode
    let counter = 0;
    const createUrlPng = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        counter += 1;
        return `blob:mock-discipline-png-${counter}`;
      });
    const revokeUrlPng = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const pngDownloads: string[] = [];
    const clickPngSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        pngDownloads.push(this.download);
      });
    const ctxPngSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: vi.fn(),
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(new Blob(["png-bytes"], { type: "image/png" }));
      });
    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const okPng = await downloadDisciplineStreakShareCardPng(sampleInput);
      expect(okPng).toBe(true);
      expect(pngDownloads).toEqual([
        "marketpulse-discipline-streak-2026-12-23.png",
      ]);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-discipline-png-1");

      vi.advanceTimersByTime(1050);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-discipline-png-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      ctxPngSpy.mockRestore();
      clickPngSpy.mockRestore();
      revokeUrlPng.mockRestore();
      createUrlPng.mockRestore();
    }
  });

  it("downloadPortfolioHealthShareCardPng downloads marketpulse-portfolio-health-YYYY-MM-DD.png in Canvas mode and .svg in jsdom fallback", async () => {
    vi.useFakeTimers();

    const sampleInput: PortfolioHealthShareCardInput = {
      displayCurrency: "HKD",
      totalEquity: 250_000,
      unrealizedPnl: 12_500,
      unrealizedPnlPct: 5.3,
      hkexPct: 48,
      usPct: 32,
      cashPct: 20,
      protectedCount: 4,
      totalHoldingsCount: 4,
      overnightShock5Pct: -4.0,
      overnightShock5Amount: 10_000,
      topHoldings: [
        { ticker: "0700.HK", market: "HKEX", weightPct: 28, hasStop: true },
        { ticker: "NVDA", market: "US", weightPct: 20, hasStop: true },
      ],
      maskBalances: true,
      now: FIXED_NOW,
    };

    // 1. jsdom fallback (.svg)
    const createUrlFallback = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-health-svg");
    const revokeUrlFallback = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const ctxFallbackSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const okFallback =
        await downloadPortfolioHealthShareCardPng(sampleInput);
      expect(okFallback).toBe(true);
      expect(downloads).toEqual([
        "marketpulse-portfolio-health-2026-12-23.svg",
      ]);

      vi.advanceTimersByTime(1050);
      expect(revokeUrlFallback).toHaveBeenCalledWith("blob:mock-health-svg");
    } finally {
      ctxFallbackSpy.mockRestore();
      clickSpy.mockRestore();
      revokeUrlFallback.mockRestore();
      createUrlFallback.mockRestore();
    }

    // 2. 2× Retina Canvas -> PNG mode
    let counter = 0;
    const createUrlPng = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        counter += 1;
        return `blob:mock-health-png-${counter}`;
      });
    const revokeUrlPng = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const pngDownloads: string[] = [];
    const clickPngSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        pngDownloads.push(this.download);
      });
    const ctxPngSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: vi.fn(),
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(new Blob(["png-bytes"], { type: "image/png" }));
      });
    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const okPng = await downloadPortfolioHealthShareCardPng(sampleInput);
      expect(okPng).toBe(true);
      expect(pngDownloads).toEqual([
        "marketpulse-portfolio-health-2026-12-23.png",
      ]);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-health-png-1");

      vi.advanceTimersByTime(1050);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-health-png-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      ctxPngSpy.mockRestore();
      clickPngSpy.mockRestore();
      revokeUrlPng.mockRestore();
      createUrlPng.mockRestore();
    }
  });

  it("downloadCompareShareCardPng downloads marketpulse-compare-NVDA-vs-0700-HK-YYYY-MM-DD.png in Canvas mode and .svg in jsdom fallback", async () => {
    vi.useFakeTimers();

    const sampleInput: CompareShareCardInput = {
      legA: {
        ticker: "NVDA",
        companyName: "NVIDIA",
        market: "US",
        currencyPrefix: "$",
        signal: "BULLISH",
        spot: 196.4,
        change1dPct: 1.4,
        conviction: 4.3,
        evidencePct: 86,
        bullishCount: 3,
        neutralCount: 0,
        bearishCount: 1,
        keyCatalyst: "Blackwell rack shipments accelerating into Q3.",
      },
      legB: {
        ticker: "0700.HK",
        companyName: "Tencent 騰訊",
        market: "HKEX",
        currencyPrefix: "HK$",
        signal: "NEUTRAL",
        spot: 485.6,
        change1dPct: -0.3,
        conviction: 3.0,
        evidencePct: 74,
        bullishCount: 1,
        neutralCount: 2,
        bearishCount: 1,
        keyCatalyst: "WeChat Video Accounts monetization scaling.",
      },
      winnerTicker: "NVDA",
      now: FIXED_NOW,
    };

    // 1. jsdom fallback (.svg)
    const createUrlFallback = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-compare-svg");
    const revokeUrlFallback = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const ctxFallbackSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const okFallback = await downloadCompareShareCardPng(sampleInput);
      expect(okFallback).toBe(true);
      expect(downloads).toEqual([
        "marketpulse-compare-NVDA-vs-0700-HK-2026-12-23.svg",
      ]);

      vi.advanceTimersByTime(1050);
      expect(revokeUrlFallback).toHaveBeenCalledWith("blob:mock-compare-svg");
    } finally {
      ctxFallbackSpy.mockRestore();
      clickSpy.mockRestore();
      revokeUrlFallback.mockRestore();
      createUrlFallback.mockRestore();
    }

    // 2. 2× Retina Canvas -> PNG mode
    let counter = 0;
    const createUrlPng = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        counter += 1;
        return `blob:mock-compare-png-${counter}`;
      });
    const revokeUrlPng = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const pngDownloads: string[] = [];
    const clickPngSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        pngDownloads.push(this.download);
      });
    const scaleMock = vi.fn();
    const drawImageMock = vi.fn();
    const ctxPngSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: scaleMock,
        fillRect: vi.fn(),
        drawImage: drawImageMock,
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(new Blob(["png-bytes"], { type: "image/png" }));
      });
    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const okPng = await downloadCompareShareCardPng(sampleInput);
      expect(okPng).toBe(true);
      expect(scaleMock).toHaveBeenCalledWith(2, 2);
      expect(drawImageMock).toHaveBeenCalledWith(
        expect.any(MockImage),
        0,
        0,
        1200,
        630,
      );
      expect(pngDownloads).toEqual([
        "marketpulse-compare-NVDA-vs-0700-HK-2026-12-23.png",
      ]);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-compare-png-1");

      vi.advanceTimersByTime(1050);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-compare-png-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      ctxPngSpy.mockRestore();
      clickPngSpy.mockRestore();
      revokeUrlPng.mockRestore();
      createUrlPng.mockRestore();
    }
  });

  it("downloadDailyBriefShareCardPng downloads marketpulse-daily-brief-YYYY-MM-DD.png in Canvas mode and .svg in jsdom fallback", async () => {
    vi.useFakeTimers();

    const sampleInput: DailyBriefShareCardInput = {
      marketScopeLabel: "US + HKEX",
      sessionWindowLabel: "08:15 HKT · Pre-HKEX Brief",
      macroRegimeLabel: "Risk-On",
      macroRegimeKey: "risk_on",
      actionCount: 2,
      watchCount: 1,
      gapCount: 1,
      reviewedCount: 1,
      totalCount: 3,
      rows: [
        {
          ticker: "0700.HK",
          companyName: "Tencent 騰訊",
          market: "HKEX",
          currencyPrefix: "HK$",
          bucket: "action",
          signal: "BULLISH",
          evidencePct: 90,
          spot: 485.6,
          change1dPct: 3.4,
          thesis: "WeChat Video Accounts monetization scaling.",
        },
        {
          ticker: "NVDA",
          companyName: "NVIDIA",
          market: "US",
          currencyPrefix: "$",
          bucket: "action",
          signal: "BULLISH",
          evidencePct: 86,
          spot: 196.4,
          change1dPct: 1.4,
          thesis: "Blackwell rack shipments accelerating into Q3.",
        },
      ],
      now: FIXED_NOW,
    };

    // 1. jsdom fallback (.svg)
    const createUrlFallback = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-daily-brief-svg");
    const revokeUrlFallback = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const ctxFallbackSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const okFallback = await downloadDailyBriefShareCardPng(sampleInput);
      expect(okFallback).toBe(true);
      expect(downloads).toEqual(["marketpulse-daily-brief-2026-12-23.svg"]);

      vi.advanceTimersByTime(1050);
      expect(revokeUrlFallback).toHaveBeenCalledWith(
        "blob:mock-daily-brief-svg",
      );
    } finally {
      ctxFallbackSpy.mockRestore();
      clickSpy.mockRestore();
      revokeUrlFallback.mockRestore();
      createUrlFallback.mockRestore();
    }

    // 2. 2× Retina Canvas -> PNG mode
    let counter = 0;
    const createUrlPng = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        counter += 1;
        return `blob:mock-daily-brief-png-${counter}`;
      });
    const revokeUrlPng = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const pngDownloads: string[] = [];
    const clickPngSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        pngDownloads.push(this.download);
      });
    const scaleMock = vi.fn();
    const drawImageMock = vi.fn();
    const ctxPngSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: scaleMock,
        fillRect: vi.fn(),
        drawImage: drawImageMock,
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(new Blob(["png-bytes"], { type: "image/png" }));
      });
    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const okPng = await downloadDailyBriefShareCardPng(sampleInput);
      expect(okPng).toBe(true);
      expect(scaleMock).toHaveBeenCalledWith(2, 2);
      expect(drawImageMock).toHaveBeenCalledWith(
        expect.any(MockImage),
        0,
        0,
        1200,
        630,
      );
      expect(pngDownloads).toEqual([
        "marketpulse-daily-brief-2026-12-23.png",
      ]);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-daily-brief-png-1");

      vi.advanceTimersByTime(1050);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-daily-brief-png-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      ctxPngSpy.mockRestore();
      clickPngSpy.mockRestore();
      revokeUrlPng.mockRestore();
      createUrlPng.mockRestore();
    }
  });
});

// ── 2B. Weekly Executive Review Scorecard (8th Retina 1200×630 Privacy-Safe Card) ──

describe("buildWeeklyReviewShareCardSvg & downloadWeeklyReviewShareCardPng", () => {
  it("builds a well-formed 1200×630 Grade A Weekly Review SVG with 4 pillar bars, all privacy-safe metrics, and ZERO $ / HK$ dollar leak", () => {
    const input: WeeklyReviewShareCardInput = {
      grade: "A",
      gradeLabel: "Institutional Discipline",
      processScore: 95,
      breakdown: {
        discipline: 28,
        riskRules: 20,
        journal: 29,
        portfolio: 18,
      },
      currentStreakDays: 14,
      completedLast7Days: 7,
      winRatePct: 75,
      expectancyR: 1.15,
      closedTradesCount: 4,
      holdingsCount: 4,
      stopProtectedCount: 3,
      defaultRiskPct: 1.0,
      preferredBroker: "IBKR",
      asOfDate: "2026-12-23",
      now: FIXED_NOW,
    };

    const svg = buildWeeklyReviewShareCardSvg(input);

    expect(svg).toContain('width="1200"');
    expect(svg).toContain('height="630"');
    expect(svg).toContain('viewBox="0 0 1200 630"');
    expect(svg).toContain("#0c1322");
    expect(svg).toContain("#d4af37");
    expect(svg).toContain("MARKETPULSE");
    expect(svg).toContain("WEEKLY EXECUTIVE REVIEW · PRIVACY-SAFE");
    expect(svg).toContain("2026-12-23 · 22:47 HKT");
    expect(svg).toContain("Institutional Discipline");
    expect(svg).toContain("95");
    expect(svg).toContain("/100");
    expect(svg).toContain("Discipline");
    expect(svg).toContain("28/30");
    expect(svg).toContain("Risk Rules");
    expect(svg).toContain("20/20");
    expect(svg).toContain("Journal");
    expect(svg).toContain("29/30");
    expect(svg).toContain("Portfolio");
    expect(svg).toContain("18/20");
    expect(svg).toContain("14d");
    expect(svg).toContain("7/7d last week");
    expect(svg).toContain("75% · +1.15R");
    expect(svg).toContain("4 closed trades");
    expect(svg).toContain("3/4 protected");
    expect(svg).toContain("75% hard-stop coverage");
    expect(svg).toContain("1.0% cap");
    expect(svg).toContain("Broker · IBKR");
    expect(svg).toContain(WEEKLY_REVIEW_WATERMARK);

    // Strict privacy invariant: ZERO dollar signs or HK$ currency leaks anywhere in SVG
    expect(svg).not.toContain("$");
    expect(svg).not.toContain("HK$");

    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(parsed.querySelectorAll("script")).toHaveLength(0);
    expect(
      parsed.querySelectorAll('#weekly-review-pillars [data-weekly-pillar]'),
    ).toHaveLength(4);
    expect(
      parsed.querySelector('#weekly-review-hero')?.getAttribute("data-grade"),
    ).toBe("A");
    expect(
      parsed
        .querySelector('#weekly-review-hero')
        ?.getAttribute("data-process-score"),
    ).toBe("95");
  });

  it("renders Grade D empty state with null journal edge, 0 holdings, custom /25 ceilings, and deterministic shareCardFilename", () => {
    expect(shareCardFilename("weekly-review", "2026-12-23", FIXED_NOW)).toBe(
      "marketpulse-weekly-review-2026-12-23-2026-12-23.png",
    );

    const svg = buildWeeklyReviewShareCardSvg({
      grade: "D",
      gradeLabel: "Needs Structure",
      processScore: 10,
      breakdown: {
        discipline: 0,
        riskRules: 10,
        journal: 0,
        portfolio: 0,
      },
      breakdownMax: {
        discipline: 25,
        riskRules: 25,
        journal: 25,
        portfolio: 25,
      },
      currentStreakDays: 0,
      completedLast7Days: 0,
      winRatePct: null,
      expectancyR: null,
      closedTradesCount: 0,
      holdingsCount: 0,
      stopProtectedCount: 0,
      defaultRiskPct: 1.5,
      preferredBroker: "Futu / Moomoo",
      asOfDate: "2026-12-23",
    });

    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(
      parsed.querySelector('#weekly-review-hero')?.getAttribute("data-grade"),
    ).toBe("D");
    expect(svg).toContain("Needs Structure");
    expect(svg).toContain("0/25");
    expect(svg).toContain("10/25");
    expect(svg).toContain("0d");
    expect(svg).toContain("0/7d last week");
    expect(svg).toContain("0 closed trades");
    expect(svg).toContain("0 holdings");
    expect(svg).toContain("1.5% cap");
    expect(svg).toContain("2026-12-23 · HKT");
    expect(svg).not.toContain("$");
    expect(svg).not.toContain("HK$");
  });

  it("strictly XML-escapes special characters and strips executable <script> payloads in dynamic fields", () => {
    const svg = buildWeeklyReviewShareCardSvg({
      grade: "B",
      gradeLabel: 'Desk <"Alpha"> & Rigor',
      processScore: 76,
      breakdown: {
        discipline: 22,
        riskRules: 18,
        journal: 20,
        portfolio: 16,
      },
      currentStreakDays: 5,
      completedLast7Days: 5,
      winRatePct: 60,
      expectancyR: 0.8,
      closedTradesCount: 5,
      holdingsCount: 3,
      stopProtectedCount: 2,
      defaultRiskPct: 1.0,
      preferredBroker: '<script>alert("x")</script> & Futu',
      asOfDate: '2026-12-23 <"HKT">',
      now: FIXED_NOW,
    });

    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(parsed.querySelectorAll("script")).toHaveLength(0);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;&quot;Alpha&quot;&gt; &amp; Rigor");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).not.toContain("$");
  });

  it("downloadWeeklyReviewShareCardPng triggers PNG download in 2× Retina Canvas mode and .svg fallback in jsdom", async () => {
    vi.useFakeTimers();

    const sampleInput: WeeklyReviewShareCardInput = {
      grade: "A",
      gradeLabel: "Institutional Discipline",
      processScore: 92,
      breakdown: {
        discipline: 28,
        riskRules: 20,
        journal: 26,
        portfolio: 18,
      },
      currentStreakDays: 10,
      completedLast7Days: 7,
      winRatePct: 67,
      expectancyR: 0.9,
      closedTradesCount: 3,
      holdingsCount: 2,
      stopProtectedCount: 2,
      defaultRiskPct: 1.0,
      preferredBroker: "IBKR",
      asOfDate: "2026-12-23",
      now: FIXED_NOW,
    };

    // 1. jsdom fallback (.svg)
    const createUrlFallback = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-weekly-review-svg");
    const revokeUrlFallback = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const ctxFallbackSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const okFallback = await downloadWeeklyReviewShareCardPng(sampleInput);
      expect(okFallback).toBe(true);
      expect(downloads).toEqual([
        "marketpulse-weekly-review-2026-12-23-2026-12-23.svg",
      ]);

      vi.advanceTimersByTime(1050);
      expect(revokeUrlFallback).toHaveBeenCalledWith(
        "blob:mock-weekly-review-svg",
      );
    } finally {
      ctxFallbackSpy.mockRestore();
      clickSpy.mockRestore();
      revokeUrlFallback.mockRestore();
      createUrlFallback.mockRestore();
    }

    // 2. 2× Retina Canvas -> PNG mode
    let counter = 0;
    const createUrlPng = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        counter += 1;
        return `blob:mock-weekly-review-png-${counter}`;
      });
    const revokeUrlPng = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const pngDownloads: string[] = [];
    const clickPngSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        pngDownloads.push(this.download);
      });
    const scaleMock = vi.fn();
    const drawImageMock = vi.fn();
    const ctxPngSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: scaleMock,
        fillRect: vi.fn(),
        drawImage: drawImageMock,
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(new Blob(["png-bytes"], { type: "image/png" }));
      });
    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const okPng = await downloadWeeklyReviewShareCardPng(sampleInput);
      expect(okPng).toBe(true);
      expect(scaleMock).toHaveBeenCalledWith(2, 2);
      expect(drawImageMock).toHaveBeenCalledWith(
        expect.any(MockImage),
        0,
        0,
        1200,
        630,
      );
      expect(pngDownloads).toEqual([
        "marketpulse-weekly-review-2026-12-23-2026-12-23.png",
      ]);
      expect(revokeUrlPng).toHaveBeenCalledWith(
        "blob:mock-weekly-review-png-1",
      );

      vi.advanceTimersByTime(1050);
      expect(revokeUrlPng).toHaveBeenCalledWith(
        "blob:mock-weekly-review-png-2",
      );
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      ctxPngSpy.mockRestore();
      clickPngSpy.mockRestore();
      revokeUrlPng.mockRestore();
      createUrlPng.mockRestore();
    }
  });
});

// ── 2C. Verified Track Record Proof Card (9th Retina 1200×630 Card) ──────────

describe("buildPerformanceProofShareCardSvg & downloadPerformanceProofShareCardPng", () => {
  it("builds well-formed 1200×630 US (Gross) and HKEX (Net after Broker Fees) Track Record Proof SVGs with alpha, 4 tiles, 2-bar comparison, and disclaimer", () => {
    const usInput: PerformanceProofShareCardInput = {
      marketLabel: "US Equities",
      benchmarkLabel: "SPY",
      currencyPrefix: "$",
      startingCapital: 25_000,
      endingEquity: 27_150,
      netReturnPct: 8.6,
      netPnl: 2_150,
      benchmarkReturnPct: 3.1,
      alphaReturnPct: 5.5,
      winsCount: 9,
      lossesCount: 3,
      eligibleCount: 12,
      maxDrawdownPct: 2.4,
      positionSlicePct: 20,
      includeFees: false,
      brokerLabel: "Futu / Moomoo",
      totalEstFees: 0,
      asOfDate: "2026-12-23",
      now: FIXED_NOW,
    };

    const usSvg = buildPerformanceProofShareCardSvg(usInput);
    expect(usSvg).toContain('width="1200"');
    expect(usSvg).toContain('height="630"');
    expect(usSvg).toContain('viewBox="0 0 1200 630"');
    expect(usSvg).toContain("#0c1322");
    expect(usSvg).toContain("#d4af37");
    expect(usSvg).toContain("MARKETPULSE");
    expect(usSvg).toContain("AUDITED TRACK RECORD PROOF");
    expect(usSvg).toContain("2026-12-23 · 22:47 HKT");
    expect(usSvg).toContain("US EQUITIES");
    expect(usSvg).toContain("12 AUDITED CALLS");
    expect(usSvg).toContain("$27,150");
    expect(usSvg).toContain("+8.6%");
    expect(usSvg).toContain("+$2,150");
    expect(usSvg).toContain("ALPHA VS SPY");
    expect(usSvg).toContain("+5.5%");
    expect(usSvg).toContain("SPY Same-Slice: +3.1%");
    expect(usSvg).toContain("WIN RATE");
    expect(usSvg).toContain("75%");
    expect(usSvg).toContain("9W / 3L (12 calls)");
    expect(usSvg).toContain("MAX PAPER DRAWDOWN");
    expect(usSvg).toContain("-2.4%");
    expect(usSvg).toContain("SLICE SIZE");
    expect(usSvg).toContain("20% / call");
    expect(usSvg).toContain("EXECUTION MODE");
    expect(usSvg).toContain("Gross Paper");
    expect(usSvg).toContain("SPY Benchmark (Same 20% Slice)");
    expect(usSvg).toContain(PERFORMANCE_PROOF_WATERMARK);

    const parsedUs = new DOMParser().parseFromString(usSvg, "image/svg+xml");
    expect(parsedUs.querySelector("parsererror")).toBeNull();
    expect(parsedUs.querySelectorAll("script")).toHaveLength(0);
    expect(
      parsedUs.querySelectorAll("#performance-proof-metrics [data-metric-tile]"),
    ).toHaveLength(4);
    expect(
      parsedUs.querySelector(
        '#performance-proof-comparison [data-comparison-bar="strategy"]',
      ),
    ).not.toBeNull();
    expect(
      parsedUs.querySelector(
        '#performance-proof-comparison [data-comparison-bar="benchmark"]',
      ),
    ).not.toBeNull();

    // HKEX Net after Broker Fees with ^HSI benchmark
    const hkSvg = buildPerformanceProofShareCardSvg({
      marketLabel: "HKEX Equities",
      benchmarkLabel: "^HSI",
      currencyPrefix: "HK$",
      startingCapital: 250_000,
      endingEquity: 268_400,
      netReturnPct: 7.4,
      netPnl: 18_400,
      benchmarkReturnPct: 2.2,
      alphaReturnPct: 5.2,
      winsCount: 7,
      lossesCount: 3,
      eligibleCount: 10,
      maxDrawdownPct: 3.1,
      positionSlicePct: 33,
      includeFees: true,
      brokerLabel: "IBKR",
      totalEstFees: 1_240,
      asOfDate: "2026-12-23",
    });

    const parsedHk = new DOMParser().parseFromString(hkSvg, "image/svg+xml");
    expect(parsedHk.querySelector("parsererror")).toBeNull();
    expect(hkSvg).toContain("HKEX EQUITIES");
    expect(hkSvg).toContain("HK$268,400");
    expect(hkSvg).toContain("+7.4%");
    expect(hkSvg).toContain("+HK$18,400");
    expect(hkSvg).toContain("ALPHA VS ^HSI");
    expect(hkSvg).toContain("+5.2%");
    expect(hkSvg).toContain("^HSI Same-Slice: +2.2%");
    expect(hkSvg).toContain("33% / call");
    expect(hkSvg).toContain("Net after Broker Fees");
    expect(hkSvg).toContain("IBKR · Est. HK$1,240");
    expect(hkSvg).toContain("2026-12-23 · HKT");
    expect(hkSvg).toContain(PERFORMANCE_PROOF_WATERMARK);
  });

  it("strictly XML-escapes special characters, strips executable <script> tags, and handles null benchmark gracefully", () => {
    expect(shareCardFilename("performance-proof", "us", FIXED_NOW)).toBe(
      "marketpulse-performance-proof-us-2026-12-23.png",
    );

    const svg = buildPerformanceProofShareCardSvg({
      marketLabel: 'US <"Alpha"> & Desk',
      benchmarkLabel: 'SPY & <"Bench">',
      currencyPrefix: "$",
      startingCapital: 10_000,
      endingEquity: 9_650,
      netReturnPct: -3.5,
      netPnl: -350,
      benchmarkReturnPct: null,
      alphaReturnPct: null,
      winsCount: 1,
      lossesCount: 3,
      eligibleCount: 4,
      maxDrawdownPct: 4.8,
      positionSlicePct: 10,
      includeFees: true,
      brokerLabel: '<script>alert("xss")</script> & Futu',
      totalEstFees: 8.45,
      asOfDate: '2026-12-23 <"HKT">',
      now: FIXED_NOW,
    });

    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(parsed.querySelectorAll("script")).toHaveLength(0);
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;&quot;ALPHA&quot;&gt; &amp; DESK");
    expect(svg).toContain("&lt;script&gt;");
    expect(svg).toContain("Unavailable");
    expect(svg).toContain("-$350");
    expect(svg).toContain("-3.5%");
    expect(
      parsed.querySelector(
        '#performance-proof-comparison [data-comparison-bar="benchmark"]',
      ),
    ).toBeNull();
  });

  it("downloadPerformanceProofShareCardPng triggers .svg fallback in jsdom and 2× Retina PNG in Canvas mode with deterministic filenames", async () => {
    vi.useFakeTimers();

    const hkProofInput: PerformanceProofShareCardInput = {
      marketLabel: "HKEX Equities",
      benchmarkLabel: "^HSI",
      currencyPrefix: "HK$",
      startingCapital: 100_000,
      endingEquity: 106_200,
      netReturnPct: 6.2,
      netPnl: 6_200,
      benchmarkReturnPct: 1.9,
      alphaReturnPct: 4.3,
      winsCount: 4,
      lossesCount: 1,
      eligibleCount: 5,
      maxDrawdownPct: 1.2,
      positionSlicePct: 20,
      includeFees: true,
      brokerLabel: "Futu / Moomoo",
      totalEstFees: 387,
      asOfDate: "2026-12-23",
      now: FIXED_NOW,
    };

    // 1. jsdom fallback (.svg)
    const createUrlFallback = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-perf-proof-svg");
    const revokeUrlFallback = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const ctxFallbackSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const okFallback = await downloadPerformanceProofShareCardPng(hkProofInput);
      expect(okFallback).toBe(true);
      expect(downloads).toEqual([
        "marketpulse-performance-proof-hkex-2026-12-23.svg",
      ]);

      vi.advanceTimersByTime(1050);
      expect(revokeUrlFallback).toHaveBeenCalledWith("blob:mock-perf-proof-svg");
    } finally {
      ctxFallbackSpy.mockRestore();
      clickSpy.mockRestore();
      revokeUrlFallback.mockRestore();
      createUrlFallback.mockRestore();
    }

    // 2. 2× Retina Canvas -> PNG mode (US market)
    let counter = 0;
    const createUrlPng = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        counter += 1;
        return `blob:mock-perf-proof-png-${counter}`;
      });
    const revokeUrlPng = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const pngDownloads: string[] = [];
    const clickPngSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        pngDownloads.push(this.download);
      });
    const scaleMock = vi.fn();
    const drawImageMock = vi.fn();
    const ctxPngSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: scaleMock,
        fillRect: vi.fn(),
        drawImage: drawImageMock,
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(new Blob(["png-bytes"], { type: "image/png" }));
      });
    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const okPng = await downloadPerformanceProofShareCardPng({
        ...hkProofInput,
        marketLabel: "US Equities",
        benchmarkLabel: "SPY",
        currencyPrefix: "$",
      });
      expect(okPng).toBe(true);
      expect(scaleMock).toHaveBeenCalledWith(2, 2);
      expect(drawImageMock).toHaveBeenCalledWith(
        expect.any(MockImage),
        0,
        0,
        1200,
        630,
      );
      expect(pngDownloads).toEqual([
        "marketpulse-performance-proof-us-2026-12-23.png",
      ]);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-perf-proof-png-1");

      vi.advanceTimersByTime(1050);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-perf-proof-png-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      ctxPngSpy.mockRestore();
      clickPngSpy.mockRestore();
      revokeUrlPng.mockRestore();
      createUrlPng.mockRestore();
    }
  });
});

// ── 2D. Portfolio Stress-Test Survival Card (10th Retina 1200×630 Card) ──────

describe("buildPortfolioStressShareCardSvg & downloadPortfolioStressShareCardPng (10th Retina 1200×630 Card)", () => {
  const baseStressPayload: PortfolioStressShareCardPayload = {
    scenarioLabel: "US AI Correction",
    scenarioSlug: "us-ai",
    displayCurrency: "HKD",
    usShockPct: -12,
    hkShockPct: -4,
    fxRate: 7.8,
    liveFxRate: 7.78,
    baseEquity: 254_200,
    stressedEquity: 235_400,
    deltaAmount: -18_800,
    deltaPct: -7.4,
    breachedCount: 1,
    totalWithStops: 2,
    noStopCount: 1,
    totalHoldingsCount: 5,
    holdings: [
      { ticker: "0700.HK", market: "HKEX", shockPct: -4, status: "safe" },
      { ticker: "NVDA", market: "US", shockPct: -12, status: "no_stop" },
      { ticker: "MSFT", market: "US", shockPct: -12, status: "breached" },
      { ticker: "1299.HK", market: "HKEX", shockPct: -4, status: "safe" },
      { ticker: "AAPL", market: "US", shockPct: -12, status: "safe" },
    ],
    now: FIXED_NOW,
  };

  it("builds a well-formed 1200×630 SVG defaulting to strict privacy masking (maskBalances=true) with ZERO raw dollar/HKD amounts, scenario title, shock chips, stops, and up to 4 prioritized ticker badges", () => {
    // Omitting maskBalances defaults to true
    const maskedSvg = buildPortfolioStressShareCardSvg(baseStressPayload);

    expect(maskedSvg).toContain('width="1200"');
    expect(maskedSvg).toContain('height="630"');
    expect(maskedSvg).toContain('viewBox="0 0 1200 630"');
    expect(maskedSvg).toContain("#0c1322");
    expect(maskedSvg).toContain("#1e293b");
    expect(maskedSvg).toContain("#d4af37");
    expect(maskedSvg).toContain("MARKETPULSE");
    expect(maskedSvg).toContain("PORTFOLIO STRESS-TEST SURVIVAL CARD");
    expect(maskedSvg).toContain("US AI Correction");
    expect(maskedSvg).toContain("US -12.0%");
    expect(maskedSvg).toContain("HKEX -4.0%");
    expect(maskedSvg).toContain("USD/HKD 7.80");
    expect(maskedSvg).toContain("-7.4%");
    expect(maskedSvg).toContain("Masked (% only)");
    expect(maskedSvg).toContain("1 / 2 stops breached");
    expect(maskedSvg).toContain("EXPOSED");
    expect(maskedSvg).toContain("1 without hard stop");
    expect(maskedSvg).toContain("BREACHED");
    expect(maskedSvg).toContain("NO STOP");
    expect(maskedSvg).toContain("2026-12-23 · 22:47 HKT");
    expect(maskedSvg).toContain(
      `2026-12-23 · ${PORTFOLIO_STRESS_WATERMARK}`,
    );

    // Strict privacy guarantee: ZERO raw balances and ZERO currency symbols ($ / HK$)
    expect(maskedSvg).not.toContain("254,200");
    expect(maskedSvg).not.toContain("235,400");
    expect(maskedSvg).not.toContain("18,800");
    expect(maskedSvg).not.toContain("HK$");
    expect(maskedSvg).not.toContain("$");

    const parsed = new DOMParser().parseFromString(maskedSvg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(parsed.querySelectorAll("script")).toHaveLength(0);

    // Max 4 ticker badges prioritized: breached (MSFT) -> no_stop (NVDA) -> safe (0700.HK, 1299.HK); AAPL capped out
    const holdingNodes = Array.from(
      parsed.querySelectorAll("#stress-holdings-badges [data-stress-holding]"),
    );
    expect(holdingNodes).toHaveLength(4);
    expect(
      holdingNodes.map((n) => n.getAttribute("data-stress-holding")),
    ).toEqual(["MSFT", "NVDA", "0700.HK", "1299.HK"]);
    expect(maskedSvg).not.toContain("AAPL");
  });

  it("renders exact stressed equity & delta in HK$ / $ when maskBalances=false and supports RESILIENT, CAUTIOUS, and EXPOSED survival pills", () => {
    const unmaskedHkdSvg = buildPortfolioStressShareCardSvg({
      ...baseStressPayload,
      maskBalances: false,
    });
    const parsedHkd = new DOMParser().parseFromString(
      unmaskedHkdSvg,
      "image/svg+xml",
    );
    expect(parsedHkd.querySelector("parsererror")).toBeNull();
    expect(unmaskedHkdSvg).not.toContain("Masked (% only)");
    expect(unmaskedHkdSvg).toContain("HK$235,400");
    expect(unmaskedHkdSvg).toContain("-HK$18,800");
    expect(unmaskedHkdSvg).toContain("Base HK$254,200");
    expect(unmaskedHkdSvg).toContain("EXPOSED");

    // RESILIENT (USD book, 0 breaches, 0 unprotected, modest drawdown)
    const resilientUsdSvg = buildPortfolioStressShareCardSvg({
      scenarioLabel: "Custom Split Shock",
      displayCurrency: "USD",
      usShockPct: -3,
      hkShockPct: -2,
      fxRate: 7.78,
      baseEquity: 100_000,
      stressedEquity: 97_200,
      deltaAmount: -2_800,
      deltaPct: -2.8,
      breachedCount: 0,
      totalWithStops: 3,
      noStopCount: 0,
      holdings: [
        { ticker: "MSFT", market: "US", shockPct: -3, status: "safe" },
        { ticker: "NVDA", market: "US", shockPct: -3, status: "safe" },
      ],
      maskBalances: false,
      asOfDate: "2026-12-23",
    });
    const parsedResilient = new DOMParser().parseFromString(
      resilientUsdSvg,
      "image/svg+xml",
    );
    expect(parsedResilient.querySelector("parsererror")).toBeNull();
    expect(resilientUsdSvg).toContain("Custom Split Shock");
    expect(resilientUsdSvg).toContain("$97,200");
    expect(resilientUsdSvg).toContain("-$2,800");
    expect(resilientUsdSvg).toContain("0 / 3 stops breached");
    expect(resilientUsdSvg).toContain("0 without hard stop");
    expect(resilientUsdSvg).toContain("RESILIENT");
    expect(resilientUsdSvg).toContain("#10b981");

    // CAUTIOUS (0 breaches, 1 unprotected holding, moderate drawdown)
    const cautiousSvg = buildPortfolioStressShareCardSvg({
      ...baseStressPayload,
      scenarioLabel: "Fed Hawkish Shock",
      usShockPct: -8,
      hkShockPct: -8,
      fxRate: 7.85,
      deltaPct: -6.2,
      breachedCount: 0,
      totalWithStops: 2,
      noStopCount: 1,
      maskBalances: true,
    });
    const parsedCautious = new DOMParser().parseFromString(
      cautiousSvg,
      "image/svg+xml",
    );
    expect(parsedCautious.querySelector("parsererror")).toBeNull();
    expect(cautiousSvg).toContain("Fed Hawkish Shock");
    expect(cautiousSvg).toContain("CAUTIOUS");
    expect(cautiousSvg).toContain("#f59e0b");
    expect(cautiousSvg).not.toContain("$");
  });

  it("strictly XML-escapes special characters and strips executable <script> payloads across scenarioLabel, tickers, and dates", () => {
    const xssSvg = buildPortfolioStressShareCardSvg({
      ...baseStressPayload,
      scenarioLabel: 'Crash <"Tech"> & <script>alert(1)</script>',
      holdings: [
        {
          ticker: '0700<script>&"X"',
          market: "HKEX",
          shockPct: -10,
          status: "breached",
        },
      ],
      asOfDate: '2026-12-23 <"HKT">',
      maskBalances: true,
      now: undefined,
    });

    const parsed = new DOMParser().parseFromString(xssSvg, "image/svg+xml");
    expect(parsed.querySelector("parsererror")).toBeNull();
    expect(parsed.querySelectorAll("script")).toHaveLength(0);
    expect(xssSvg).not.toContain("<script>");
    expect(xssSvg).toContain("&lt;&quot;Tech&quot;&gt; &amp;");
    expect(xssSvg).toContain("&lt;");
    expect(xssSvg).not.toContain("$");
  });

  it("formats deterministic filenames and triggers downloadPortfolioStressShareCardPng in both jsdom .svg fallback and 2× Retina Canvas PNG mode", async () => {
    vi.useFakeTimers();

    expect(
      portfolioStressShareCardFilename("us-ai", undefined, FIXED_NOW),
    ).toBe("marketpulse-stress-us-ai-2026-12-23.png");
    expect(
      portfolioStressShareCardFilename("Custom Split Shock", "2026-12-23"),
    ).toBe("marketpulse-stress-custom-split-shock-2026-12-23.png");

    // 1. jsdom fallback (.svg)
    const createUrlFallback = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-stress-svg");
    const revokeUrlFallback = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloads: string[] = [];
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloads.push(this.download);
      });
    const ctxFallbackSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const okFallback = await downloadPortfolioStressShareCardPng({
        ...baseStressPayload,
        scenarioLabel: "HK Tech Selloff",
        scenarioSlug: "hk-tech",
      });
      expect(okFallback).toBe(true);
      expect(downloads).toEqual(["marketpulse-stress-hk-tech-2026-12-23.svg"]);

      vi.advanceTimersByTime(1050);
      expect(revokeUrlFallback).toHaveBeenCalledWith("blob:mock-stress-svg");
    } finally {
      ctxFallbackSpy.mockRestore();
      clickSpy.mockRestore();
      revokeUrlFallback.mockRestore();
      createUrlFallback.mockRestore();
    }

    // 2. 2× Retina Canvas -> PNG mode
    let counter = 0;
    const createUrlPng = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => {
        counter += 1;
        return `blob:mock-stress-png-${counter}`;
      });
    const revokeUrlPng = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const pngDownloads: string[] = [];
    const clickPngSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        pngDownloads.push(this.download);
      });
    const scaleMock = vi.fn();
    const drawImageMock = vi.fn();
    const ctxPngSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue({
        fillStyle: "",
        scale: scaleMock,
        fillRect: vi.fn(),
        drawImage: drawImageMock,
      } as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(new Blob(["png-bytes"], { type: "image/png" }));
      });
    const OriginalImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      decoding = "";
      set src(_value: string) {
        queueMicrotask(() => {
          this.onload?.();
        });
      }
    }
    vi.stubGlobal("Image", MockImage);

    try {
      const okPng = await downloadPortfolioStressShareCardPng(baseStressPayload);
      expect(okPng).toBe(true);
      expect(scaleMock).toHaveBeenCalledWith(2, 2);
      expect(drawImageMock).toHaveBeenCalledWith(
        expect.any(MockImage),
        0,
        0,
        1200,
        630,
      );
      expect(pngDownloads).toEqual(["marketpulse-stress-us-ai-2026-12-23.png"]);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-stress-png-1");

      vi.advanceTimersByTime(1050);
      expect(revokeUrlPng).toHaveBeenCalledWith("blob:mock-stress-png-2");
    } finally {
      vi.stubGlobal("Image", OriginalImage);
      toBlobSpy.mockRestore();
      ctxPngSpy.mockRestore();
      clickPngSpy.mockRestore();
      revokeUrlPng.mockRestore();
      createUrlPng.mockRestore();
    }
  });
});

// ── 3. UI Integration Across All 3 Surfaces ───────────────────────────────────

describe("1-Click Share Card UI wiring across Planner, Buy Check Modal, and Journal", () => {
  it("TradeDisciplinePlanner: renders planner-share-card-btn (print:hidden) beside Copy Ticket when shares > 0, flips to emerald ✓ Saved PNG for 2s, and hides when shares === 0", async () => {
    vi.useFakeTimers();

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-planner-card");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      const { unmount } = renderPlanner();

      const copyTicketBtn = screen.getByTestId("planner-copy-ticket-btn");
      const shareBtn = screen.getByTestId("planner-share-card-btn");
      expect(shareBtn).toBeInTheDocument();
      expect(shareBtn).toHaveTextContent("Share Card");
      expect(shareBtn.className).toContain("print:hidden");
      expect(copyTicketBtn.nextElementSibling).toBe(shareBtn);

      await act(async () => {
        fireEvent.click(shareBtn);
      });

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      // Holds emerald confirmation for 2s then reverts cleanly
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(shareBtn).toHaveTextContent("Share Card");
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-planner-card");

      // Unmount-safe timer check (click then unmount immediately before 2s expires)
      await act(async () => {
        fireEvent.click(shareBtn);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });

      // Hidden when shares === 0 (entry <= stop)
      renderPlanner({
        spot: 190,
        sma20: 190,
        sma50: 190,
        support: 190,
        resistance: 220,
      });
      expect(
        screen.queryByTestId("planner-share-card-btn"),
      ).not.toBeInTheDocument();
    } finally {
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("BuyRealityCheckModal: renders buy-check-share-card-btn inside flex-wrap buy-check-footer-actions with print:hidden, zero truncation, and 2s emerald ✓ Saved PNG", async () => {
    vi.useFakeTimers();

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-buy-check-card");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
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
      expect(modal.innerHTML).not.toContain("al-glass");
      expect(modal.innerHTML).not.toContain("backdrop-blur");

      const footerActions = screen.getByTestId("buy-check-footer-actions");
      expect(footerActions.className).toContain("flex-wrap");
      expect(footerActions.className).toContain("min-w-0");
      expect(footerActions.className).toContain("max-w-full");

      const shareBtn = within(footerActions).getByTestId(
        "buy-check-share-card-btn",
      );
      expect(shareBtn).toHaveTextContent("Share Card");
      expect(shareBtn.className).toContain("print:hidden");
      expect(shareBtn.className).toContain("min-w-0");
      expect(shareBtn.className).toContain("max-w-full");
      expect(shareBtn.innerHTML).not.toContain("truncate");

      await act(async () => {
        fireEvent.click(shareBtn);
      });

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      expect(shareBtn.className).toContain("emerald");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(shareBtn).toHaveTextContent("Share Card");
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-buy-check-card",
      );
    } finally {
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("TradeJournalPanel: hides journal-share-card-btn when < 2 closed trades exist, shows Share Scorecard beside Print/PDF when >= 2 closed, and flips to emerald ✓ Saved PNG for 2s", async () => {
    vi.useFakeTimers();

    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-journal-card");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);

    try {
      // 0 closed trades -> hidden
      render(<TradeJournalPanel />);
      expect(
        screen.queryByTestId("journal-share-card-btn"),
      ).not.toBeInTheDocument();

      // 1 closed trade -> still hidden
      act(() => {
        addTradeJournalEntry({
          id: "sc-1",
          createdAt: "2026-12-20T09:00:00Z",
          ticker: "0700.HK",
          currencyPrefix: "HK$",
          direction: "LONG",
          stance: "BULLISH",
          entryPrice: 520,
          stopPrice: 495,
          targetPrice: 570,
          plannedRr: 2.0,
          shares: 100,
          lots: 1,
          lotSize: 100,
          notional: 52_000,
          riskAmount: 2_500,
          riskPct: 1.0,
          note: "HKEX breakout",
          status: "hit_target",
        });
      });
      expect(
        screen.queryByTestId("journal-share-card-btn"),
      ).not.toBeInTheDocument();

      // 2 closed trades -> visible beside Print / PDF
      act(() => {
        addTradeJournalEntry({
          id: "sc-2",
          createdAt: "2026-12-21T09:00:00Z",
          ticker: "NVDA",
          currencyPrefix: "$",
          direction: "LONG",
          stance: "BULLISH",
          entryPrice: 200,
          stopPrice: 190,
          targetPrice: 225,
          plannedRr: 2.5,
          shares: 25,
          lots: null,
          lotSize: null,
          notional: 5_000,
          riskAmount: 250,
          riskPct: 1.0,
          note: "Pullback entry",
          status: "stopped",
        });
      });

      const printBtn = screen.getByTestId("journal-print-btn");
      const shareBtn = screen.getByTestId("journal-share-card-btn");
      expect(shareBtn).toBeInTheDocument();
      expect(shareBtn).toHaveTextContent("Share Scorecard");
      expect(shareBtn.className).toContain("print:hidden");
      expect(printBtn.nextElementSibling).toBe(shareBtn);

      await act(async () => {
        fireEvent.click(shareBtn);
      });

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(shareBtn).toHaveTextContent("Share Scorecard");
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-journal-card");
    } finally {
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });
});
