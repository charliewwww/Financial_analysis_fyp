/**
 * Cycle 189 Track 189B (206th Vitest suite — 20 focused tests):
 * - Pure unit tests (6) for `buildWatchlistHealthPillars`
 * - Pure unit tests (5) for `buildWatchlistRiskAskPrompt`
 * - Component tests (5) for interactive Health Score 4-Pillar Diagnostic Breakdown Drawer
 * - Component tests (4) for 1-Click Privacy-Safe `Ask Chat on Risk` action
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  WatchlistRiskGuard,
  buildWatchlistHealthPillars,
  buildWatchlistRiskAskPrompt,
  clearGuardRegimeCache,
  computeOvernightHeatBudget,
  computeWatchlistDiversificationScore,
  computeWatchlistRiskSummary,
  type OvernightHeatBudget,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import * as api from "@/lib/api";
import * as chatEvents from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

vi.mock("@/lib/api", () => ({
  fetchMarketRegime: vi.fn().mockRejectedValue(new Error("offline")),
}));

const BALANCED_STRONG_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
  { ticker: "JPM", sector: "Financials", signal: "NEUTRAL", evidencePct: 84 },
  { ticker: "COST", sector: "Consumer Staples", signal: "BULLISH", evidencePct: 82 },
];

const CONCENTRATED_CROWDED_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
  { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 86 },
  { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
  { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 88 },
  { ticker: "JPM", sector: "Financials", signal: null, evidencePct: 78 },
];

const HIGH_RISK_ROWS: WatchlistRiskRow[] = [
  { ticker: "NVDA", sector: "Semiconductors", signal: "BULLISH", evidencePct: 58 },
  { ticker: "AMD", sector: "Semiconductors", signal: "BULLISH", evidencePct: 54 },
  { ticker: "AVGO", sector: "Semiconductors", signal: "BULLISH", evidencePct: 56 },
  { ticker: "TSM", sector: "Semiconductors", signal: "BULLISH", evidencePct: 52 },
  { ticker: "LLY", sector: "Healthcare", signal: "BULLISH", evidencePct: 60 },
];

const FORBIDDEN_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`, "i");
const FORBIDDEN_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`, "i");

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearGuardRegimeCache();
  vi.mocked(api.fetchMarketRegime).mockRejectedValue(new Error("offline"));
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearPortfolioState();
  clearTickerNotes();
  clearGuardRegimeCache();
  vi.restoreAllMocks();
});

// ── 1. Pure unit tests: buildWatchlistHealthPillars (6 tests) ────────────────

describe("buildWatchlistHealthPillars (pure helper)", () => {
  it("returns all 4 pillars with status 'strong' for a diversified, balanced, high-evidence, low-heat watchlist", () => {
    const summary = computeWatchlistRiskSummary(BALANCED_STRONG_ROWS)!;
    const heat = computeOvernightHeatBudget(BALANCED_STRONG_ROWS, 1, 5); // 3 * 1% = 3% (60% util)

    const pillars = buildWatchlistHealthPillars(summary, heat);
    expect(pillars.map((p) => p.id)).toEqual([
      "sector",
      "crowding",
      "evidence",
      "heat",
    ]);

    expect(pillars[0]).toMatchObject({
      id: "sector",
      label: "Sector Spread",
      metric: "25% in AI & Semiconductors",
      status: "strong",
    });
    expect(pillars[1]).toMatchObject({
      id: "crowding",
      label: "Directional Balance",
      metric: "50% Bull · 25% Bear",
      status: "strong",
    });
    expect(pillars[2]).toMatchObject({
      id: "evidence",
      label: "Evidence Backing",
      metric: "86% avg",
      status: "strong",
    });
    expect(pillars[3]).toMatchObject({
      id: "heat",
      label: "Overnight Heat",
      metric: "3% / 5% cap",
      status: "strong",
    });
    for (const pillar of pillars) {
      expect(pillar.tip.trim().length).toBeGreaterThan(10);
    }
  });

  it("classifies Sector Spread boundaries cleanly: <45% strong, 45..59% watch when concentrated, >=60% risk", () => {
    // 2 stocks in 2 sectors -> 50% each, not concentrated (<3 stocks), <60% -> strong
    const twoSplitRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 86 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 84 },
    ];
    const twoSplitSector = buildWatchlistHealthPillars(
      computeWatchlistRiskSummary(twoSplitRows)!,
      computeOvernightHeatBudget(twoSplitRows, 1, 5),
    )[0];
    expect(twoSplitSector.metric).toBe("50% in Healthcare");
    expect(twoSplitSector.status).toBe("strong");

    // 4 stocks with 2 in Semis (50% >= 45%, < 60%) -> watch
    const fiftyPctRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 88 },
      { ticker: "AMD", sector: "Semis", signal: "NEUTRAL", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
      { ticker: "JPM", sector: "Financials", signal: "BULLISH", evidencePct: 82 },
    ];
    const watchSector = buildWatchlistHealthPillars(
      computeWatchlistRiskSummary(fiftyPctRows)!,
      computeOvernightHeatBudget(fiftyPctRows, 1, 5),
    )[0];
    expect(watchSector.metric).toBe("50% in Semis");
    expect(watchSector.status).toBe("watch");

    // 5 stocks with 3 in AI & Semiconductors (60% >= 60%) -> risk
    const riskSector = buildWatchlistHealthPillars(
      computeWatchlistRiskSummary(CONCENTRATED_CROWDED_ROWS)!,
      computeOvernightHeatBudget(CONCENTRATED_CROWDED_ROWS, 1, 5),
    )[0];
    expect(riskSector.metric).toBe("60% in AI & Semiconductors");
    expect(riskSector.status).toBe("risk");
  });

  it("classifies Directional Balance as 'watch' for bullish crowding, bearish crowding, and 0 directional calls", () => {
    // 75% bullish crowding
    const bullCrowded = buildWatchlistHealthPillars(
      computeWatchlistRiskSummary(CONCENTRATED_CROWDED_ROWS)!,
      computeOvernightHeatBudget(CONCENTRATED_CROWDED_ROWS, 1, 5),
    )[1];
    expect(bullCrowded.metric).toBe("75% Bull · 25% Bear");
    expect(bullCrowded.status).toBe("watch");
    expect(bullCrowded.tip.toLowerCase()).toContain("bullish");

    // 75% bearish crowding
    const bearCrowdedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "Semis", signal: "BEARISH", evidencePct: 85 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 83 },
      { ticker: "JPM", sector: "Financials", signal: "BEARISH", evidencePct: 81 },
      { ticker: "COST", sector: "Consumer", signal: "BULLISH", evidencePct: 82 },
    ];
    const bearCrowded = buildWatchlistHealthPillars(
      computeWatchlistRiskSummary(bearCrowdedRows)!,
      computeOvernightHeatBudget(bearCrowdedRows, 1, 5),
    )[1];
    expect(bearCrowded.metric).toBe("25% Bull · 75% Bear");
    expect(bearCrowded.status).toBe("watch");
    expect(bearCrowded.tip.toLowerCase()).toContain("bearish");

    // 0 directional calls
    const unscannedRows: WatchlistRiskRow[] = [
      { ticker: "AAPL", sector: "Tech", signal: null, evidencePct: null },
      { ticker: "MSFT", sector: "Cloud", signal: null, evidencePct: null },
    ];
    const noCalls = buildWatchlistHealthPillars(
      computeWatchlistRiskSummary(unscannedRows)!,
      computeOvernightHeatBudget(unscannedRows, 1, 5),
    )[1];
    expect(noCalls.metric).toBe("No directional calls");
    expect(noCalls.status).toBe("watch");
  });

  it("classifies Evidence Backing thresholds accurately: >=80 strong, 65..79 watch, <65 risk, and null -> watch 'Awaiting scans'", () => {
    const makeEvidRows = (ev: number | null): WatchlistRiskRow[] => [
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: ev },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: ev },
    ];

    const checkEvid = (ev: number | null) => {
      const rows = makeEvidRows(ev);
      return buildWatchlistHealthPillars(
        computeWatchlistRiskSummary(rows)!,
        computeOvernightHeatBudget(rows, 1, 5),
      )[2];
    };

    expect(checkEvid(80)).toMatchObject({ metric: "80% avg", status: "strong" });
    expect(checkEvid(79)).toMatchObject({ metric: "79% avg", status: "watch" });
    expect(checkEvid(65)).toMatchObject({ metric: "65% avg", status: "watch" });
    expect(checkEvid(64)).toMatchObject({ metric: "64% avg", status: "risk" });
    expect(checkEvid(null)).toMatchObject({
      metric: "Awaiting scans",
      status: "watch",
    });
  });

  it("classifies Overnight Heat accurately: idle strong, <80% util strong, >=80% util watch, and elevated risk citing maxSafePositions", () => {
    const baseSummary = computeWatchlistRiskSummary(CONCENTRATED_CROWDED_ROWS)!;

    // 0 active setups -> idle strong
    const idleHeat: OvernightHeatBudget = {
      activeSetups: 0,
      riskPerTradePct: 1,
      totalHeatPct: 0,
      ceilingPct: 5,
      status: "idle",
      maxSafePositions: 5,
      utilizationPct: 0,
    };
    expect(buildWatchlistHealthPillars(baseSummary, idleHeat)[3]).toMatchObject({
      metric: "0% idle",
      status: "strong",
    });

    // 4 active setups × 1% = 4% / 5% cap -> 80% utilization -> watch
    const nearCapHeat = computeOvernightHeatBudget(CONCENTRATED_CROWDED_ROWS, 1, 5);
    expect(nearCapHeat.utilizationPct).toBe(80);
    expect(buildWatchlistHealthPillars(baseSummary, nearCapHeat)[3]).toMatchObject({
      metric: "4% / 5% cap",
      status: "watch",
    });

    // 4 active setups × 2% = 8% / 5% cap -> elevated (maxSafePositions = 2) -> risk + mentions 2 trades
    const elevatedHeat = computeOvernightHeatBudget(CONCENTRATED_CROWDED_ROWS, 2, 5);
    const elevatedPillar = buildWatchlistHealthPillars(baseSummary, elevatedHeat)[3];
    expect(elevatedPillar.metric).toBe("8% / 5% cap");
    expect(elevatedPillar.status).toBe("risk");
    expect(elevatedPillar.tip).toContain("2 trades");
  });

  it("never mutates deeply frozen summary or heatBudget inputs and returns a fresh array", () => {
    const summary = computeWatchlistRiskSummary(BALANCED_STRONG_ROWS)!;
    const heat = computeOvernightHeatBudget(BALANCED_STRONG_ROWS, 1, 5);
    Object.freeze(summary);
    Object.freeze(summary.topSector);
    Object.freeze(heat);

    const first = buildWatchlistHealthPillars(summary, heat);
    const second = buildWatchlistHealthPillars(summary, heat);
    expect(first).toEqual(second);
    expect(first).not.toBe(second);
  });
});

// ── 2. Pure unit tests: buildWatchlistRiskAskPrompt (5 tests) ────────────────

describe("buildWatchlistRiskAskPrompt (pure helper)", () => {
  it("builds a complete interrogation prompt with scope, Health Score & Grade, top sector, crowding, evidence, active heat, macro regime, and compare pair", () => {
    const summary = computeWatchlistRiskSummary(CONCENTRATED_CROWDED_ROWS)!;
    const heat = computeOvernightHeatBudget(CONCENTRATED_CROWDED_ROWS, 2, 5); // 8.0% vs 5% ceiling
    const health = computeWatchlistDiversificationScore(summary, heat);

    const prompt = buildWatchlistRiskAskPrompt({
      summary,
      heatBudget: heat,
      health,
      scopeLabel: "US Universe",
      regimeLabel: "Cautious",
    });

    expect(prompt).toContain("US Universe");
    expect(prompt).toContain(
      `Health ${health.score}/100 · Grade ${health.grade}`,
    );
    expect(prompt).toContain("60% in AI & Semiconductors");
    expect(prompt).toContain("75% Bullish / 25% Bearish");
    expect(prompt).toContain("86%");
    expect(prompt).toContain("8.0% vs 5% ceiling");
    expect(prompt).toContain("Cautious");
    expect(prompt).toContain("NVDA vs LLY");
    expect(prompt).not.toContain("$");
  });

  it("omits optional macro regime, idle overnight heat, and missing compare pair gracefully while auto-computing health if omitted", () => {
    const unscannedRows: WatchlistRiskRow[] = [
      { ticker: "AAPL", sector: "Consumer Tech", signal: null, evidencePct: null },
      { ticker: "MSFT", sector: "Cloud & Software", signal: null, evidencePct: null },
    ];
    const summary = computeWatchlistRiskSummary(unscannedRows)!;
    const idleHeat = computeOvernightHeatBudget(unscannedRows, 1, 5);

    const prompt = buildWatchlistRiskAskPrompt({
      summary,
      heatBudget: idleHeat,
    });

    expect(prompt).toContain("watchlist portfolio");
    expect(prompt).toContain("Health 90/100 · Grade A");
    expect(prompt).toContain("0 directional calls");
    expect(prompt).toContain("awaiting scans");
    expect(prompt).not.toContain("overnight heat");
    expect(prompt).not.toContain("macro regime");
    expect(prompt).not.toContain("compare pair");
  });

  it("defensively strips $, HK$, US$, dollar balances, share counts, and newlines for strict privacy safety", () => {
    const noisyRows: WatchlistRiskRow[] = [
      {
        ticker: "0700.HK",
        sector: "HK$500,000 Tech & AI ($250k · 1,200 shares)",
        signal: "BULLISH",
        evidencePct: 88,
      },
      {
        ticker: "9988.HK",
        sector: "HK$500,000 Tech & AI ($250k · 1,200 shares)",
        signal: "BULLISH",
        evidencePct: 84,
      },
      {
        ticker: "1299.HK",
        sector: "HK Financials",
        signal: "BEARISH",
        evidencePct: 82,
      },
    ];
    const summary = computeWatchlistRiskSummary(noisyRows)!;
    const heat = computeOvernightHeatBudget(noisyRows, 1, 5);
    const health = computeWatchlistDiversificationScore(summary, heat);

    const prompt = buildWatchlistRiskAskPrompt({
      summary,
      heatBudget: heat,
      health,
      scopeLabel: "Personal Portfolio\nUS$120,000 HKD 500k 400 shares",
      regimeLabel: "Risk-Off ($VIX elevated — guard USD 75,000)",
    });

    expect(prompt).not.toMatch(/[\r\n]/);
    expect(prompt).not.toContain("$");
    expect(prompt).not.toMatch(/HK\$/i);
    expect(prompt).not.toMatch(/US\$/i);
    expect(prompt).not.toContain("500,000");
    expect(prompt).not.toContain("120,000");
    expect(prompt).not.toContain("75,000");
    expect(prompt).not.toContain("250k");
    expect(prompt).not.toContain("500k");
    expect(prompt).not.toMatch(/\bshares?\b/i);
    expect(prompt).toContain("Personal Portfolio");
    expect(prompt).toContain("Risk-Off");
    expect(prompt).toContain("0700.HK vs 1299.HK");
  });

  it("formats fractional overnight heat and custom ceilings cleanly alongside HKEX compare pairs", () => {
    const hkRows: WatchlistRiskRow[] = [
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 90 },
      { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 82 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "BEARISH", evidencePct: 84 },
    ];
    const summary = computeWatchlistRiskSummary(hkRows)!;
    const heat = computeOvernightHeatBudget(hkRows, 0.5, 3); // 3 * 0.5% = 1.5% vs 3% ceiling
    const health = computeWatchlistDiversificationScore(summary, heat);

    const prompt = buildWatchlistRiskAskPrompt({
      summary,
      heatBudget: heat,
      health,
      scopeLabel: "HKEX Favourites",
      regimeLabel: "Risk-Off",
    });

    expect(prompt).toContain("HKEX Favourites");
    expect(prompt).toContain("1.5% vs 3% ceiling");
    expect(prompt).toContain("Risk-Off");
    expect(prompt).toContain("0700.HK vs 1299.HK");
  });

  it("uses Personal Portfolio / In-Book scope labels verbatim when provided", () => {
    const summary = computeWatchlistRiskSummary(BALANCED_STRONG_ROWS)!;
    const heat = computeOvernightHeatBudget(BALANCED_STRONG_ROWS, 1, 5);
    const health = computeWatchlistDiversificationScore(summary, heat);

    const prompt = buildWatchlistRiskAskPrompt({
      summary,
      heatBudget: heat,
      health,
      scopeLabel: "Personal Portfolio",
    });

    expect(prompt).toContain("Personal Portfolio");
    expect(prompt).toContain("Health 100/100 · Grade A");
    expect(prompt).toContain("3.0% vs 5% ceiling");
  });
});

// ── 3. Component tests: Interactive Health Score 4-Pillar Drawer (5 tests) ───

describe("WatchlistRiskGuard — Interactive Health Score 4-Pillar Breakdown Drawer", () => {
  it("starts closed, opens on clicking risk-guard-score-pill with ARIA wiring, rotating chevron, and tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_CROWDED_ROWS}
        scopeLabel="US Universe"
      />,
    );

    const pill = screen.getByTestId("risk-guard-score-pill");
    expect(pill.tagName).toBe("BUTTON");
    expect(pill).toHaveAttribute("type", "button");
    expect(pill).toHaveAttribute("aria-expanded", "false");
    expect(pill).toHaveAttribute("aria-controls", "risk-guard-health-drawer-panel");
    expect(pill).toHaveAttribute("data-health-grade", "B");
    expect(pill).toHaveAttribute("data-health-score", "70");
    expect(pill).toHaveTextContent("Health 70/100 · Grade B");
    expect(screen.queryByTestId("risk-guard-health-drawer")).not.toBeInTheDocument();

    const chevron = pill.querySelector("svg");
    expect(chevron).not.toBeNull();
    expect(chevron?.getAttribute("class") ?? "").not.toContain("rotate-180");

    fireEvent.click(pill);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pill).toHaveAttribute("aria-expanded", "true");
    expect(pill).toHaveAttribute("data-expanded", "true");
    expect(chevron?.getAttribute("class") ?? "").toContain("rotate-180");

    const drawer = screen.getByTestId("risk-guard-health-drawer");
    expect(drawer).toBeInTheDocument();
    expect(drawer).toHaveAttribute("id", "risk-guard-health-drawer-panel");
    expect(drawer).toHaveAttribute("role", "region");
  });

  it("renders all 4 diagnostic pillars inside the drawer with accurate data-status, colored tags, metrics, and tips", () => {
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");

    render(<WatchlistRiskGuard rows={HIGH_RISK_ROWS} scopeLabel="High-Beta" />);
    fireEvent.click(screen.getByTestId("risk-guard-score-pill"));

    const drawer = screen.getByTestId("risk-guard-health-drawer");
    const sector = within(drawer).getByTestId("risk-guard-pillar-sector");
    const crowding = within(drawer).getByTestId("risk-guard-pillar-crowding");
    const evidence = within(drawer).getByTestId("risk-guard-pillar-evidence");
    const heat = within(drawer).getByTestId("risk-guard-pillar-heat");

    expect(sector).toHaveAttribute("data-status", "risk");
    expect(sector).toHaveTextContent("Sector Spread");
    expect(sector).toHaveTextContent("Risk");
    expect(sector).toHaveTextContent("80% in Semiconductors");

    expect(crowding).toHaveAttribute("data-status", "watch");
    expect(crowding).toHaveTextContent("Directional Balance");
    expect(crowding).toHaveTextContent("Watch");
    expect(crowding).toHaveTextContent("100% Bull · 0% Bear");

    expect(evidence).toHaveAttribute("data-status", "risk");
    expect(evidence).toHaveTextContent("Evidence Backing");
    expect(evidence).toHaveTextContent("Risk");
    expect(evidence).toHaveTextContent("56% avg");

    expect(heat).toHaveAttribute("data-status", "risk");
    expect(heat).toHaveTextContent("Overnight Heat");
    expect(heat).toHaveTextContent("Risk");
    expect(heat).toHaveTextContent("10% / 5% cap");
    expect(heat).toHaveTextContent("2 trades");
  });

  it("closes cleanly on a second click of risk-guard-score-pill AND via the Hide button, playing tick sound each time", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<WatchlistRiskGuard rows={BALANCED_STRONG_ROWS} />);

    const pill = screen.getByTestId("risk-guard-score-pill");
    fireEvent.click(pill);
    expect(screen.getByTestId("risk-guard-health-drawer")).toBeInTheDocument();

    // Close via score pill toggle
    soundSpy.mockClear();
    fireEvent.click(pill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pill).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("risk-guard-health-drawer")).not.toBeInTheDocument();

    // Re-open, then close via explicit Hide button inside drawer
    fireEvent.click(pill);
    expect(screen.getByTestId("risk-guard-health-drawer")).toBeInTheDocument();

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("risk-guard-health-drawer-close"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pill).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("risk-guard-health-drawer")).not.toBeInTheDocument();
  });

  it("updates all 4 open-drawer pillars live when risk/trade, heat ceiling, or In Book scope changes", () => {
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_CROWDED_ROWS}
        scopeLabel="US Universe"
      />,
    );

    fireEvent.click(screen.getByTestId("risk-guard-score-pill"));
    const drawer = screen.getByTestId("risk-guard-health-drawer");

    // Baseline: 4 setups × 1% = 4% / 5% (80% util -> watch), 60% Semis -> risk
    expect(within(drawer).getByTestId("risk-guard-pillar-sector")).toHaveAttribute(
      "data-status",
      "risk",
    );
    expect(within(drawer).getByTestId("risk-guard-pillar-heat")).toHaveAttribute(
      "data-status",
      "watch",
    );

    // Raise risk/trade to 2% -> 8% / 5% cap -> elevated risk
    fireEvent.click(screen.getByTestId("heat-risk-pct-2"));
    expect(within(drawer).getByTestId("risk-guard-pillar-heat")).toHaveAttribute(
      "data-status",
      "risk",
    );
    expect(within(drawer).getByTestId("risk-guard-pillar-heat")).toHaveTextContent(
      "8% / 5% cap",
    );

    // Lower risk/trade to 0.5% -> 2% / 5% cap -> strong
    fireEvent.click(screen.getByTestId("heat-risk-pct-0.5"));
    expect(within(drawer).getByTestId("risk-guard-pillar-heat")).toHaveAttribute(
      "data-status",
      "strong",
    );

    // Toggle In Book scope (LLY + JPM) -> sector drops to 50% Financials (2 stocks -> strong)
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    expect(within(drawer).getByTestId("risk-guard-pillar-sector")).toHaveAttribute(
      "data-status",
      "strong",
    );
    expect(within(drawer).getByTestId("risk-guard-pillar-sector")).toHaveTextContent(
      "50% in Financials",
    );
  });

  it("uses solid opaque surface tokens (bg-white dark:bg-[#161e2e]), 2x2 grid, brushed-gold Watch tag, zero forbidden tokens, and zero nested interactive tags", () => {
    const { container } = render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_CROWDED_ROWS}
        scopeLabel="US Universe"
      />,
    );

    fireEvent.click(screen.getByTestId("risk-guard-score-pill"));

    const drawer = screen.getByTestId("risk-guard-health-drawer");
    expect(drawer).toHaveClass("bg-white", "dark:bg-[#161e2e]", "min-w-0", "max-w-full");

    const grid = drawer.querySelector(".grid");
    expect(grid).not.toBeNull();
    expect(grid?.className).toContain("grid-cols-1");
    expect(grid?.className).toContain("sm:grid-cols-2");

    // Watch status pill carries exact high-contrast brushed-gold styling
    const crowdingPillar = within(drawer).getByTestId("risk-guard-pillar-crowding");
    expect(crowdingPillar.innerHTML).toContain("border-[var(--al-gold)]");
    expect(crowdingPillar.innerHTML).toContain("bg-[#fef9eb]");
    expect(crowdingPillar.innerHTML).toContain("text-[#7c5a00]");
    expect(crowdingPillar.innerHTML).toContain("dark:bg-[#241d0c]");
    expect(crowdingPillar.innerHTML).toContain("dark:text-[#f5d57a]");

    expect(container.innerHTML).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(container.innerHTML).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(
      container.querySelectorAll("a a, a button, button a, button button"),
    ).toHaveLength(0);
  });
});

// ── 4. Component tests: 1-Click Privacy-Safe Ask Chat on Risk (4 tests) ──────

describe("WatchlistRiskGuard — 1-Click Privacy-Safe Ask Chat on Risk", () => {
  it("renders Ask Chat on Risk beside Save Note with print:hidden + brushed-gold styling and dispatches OPEN_EVIDENCE_CHAT_EVENT + tick sound", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const receivedDetails: Array<
      chatEvents.OpenEvidenceChatDetail & { prompt?: string }
    > = [];
    const listener = (event: Event) => {
      receivedDetails.push(
        (event as CustomEvent<chatEvents.OpenEvidenceChatDetail & { prompt?: string }>)
          .detail,
      );
    };
    window.addEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <WatchlistRiskGuard
          rows={CONCENTRATED_CROWDED_ROWS}
          scopeLabel="US Universe"
        />,
      );

      const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
      const saveBtn = screen.getByTestId("risk-guard-save-note-btn");
      const askBtn = screen.getByTestId("risk-guard-ask-chat-btn");

      expect(copyBtn.nextElementSibling).toBe(saveBtn);
      expect(saveBtn.nextElementSibling).toBe(askBtn);
      expect(askBtn).toHaveTextContent("Ask Chat on Risk");
      expect(askBtn).toHaveAttribute("data-target-ticker", "NVDA");
      expect(askBtn.querySelector("svg")).not.toBeNull();
      expect(askBtn).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "border-[var(--al-gold)]",
        "bg-[#fef9eb]",
        "text-[#7c5a00]",
        "dark:bg-[#241d0c]",
        "dark:text-[#f5d57a]",
      );

      fireEvent.click(askBtn);

      expect(openChatSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(receivedDetails).toHaveLength(1);
      expect(receivedDetails[0].ticker).toBe("NVDA");
      expect(receivedDetails[0].prompt).toContain("US Universe");
      expect(receivedDetails[0].prompt).toContain("Health 70/100 · Grade B");
      expect(receivedDetails[0].prompt).toContain("60% in AI & Semiconductors");
      expect(receivedDetails[0].prompt).toContain("75% Bullish / 25% Bearish");
      expect(receivedDetails[0].prompt).toContain("4.0% vs 5% ceiling");
      expect(receivedDetails[0].prompt).toContain("NVDA vs LLY");
    } finally {
      window.removeEventListener(chatEvents.OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("includes hydrated live macro regime label inside the dispatched Ask Chat on Risk prompt", async () => {
    vi.mocked(api.fetchMarketRegime).mockResolvedValueOnce({
      as_of: "2026-12-24T04:00:00Z",
      regime: "cautious",
      regime_label: "Cautious",
      vix_level: 22.8,
      regime_note: "Elevated cross-asset vol",
      indices: [],
    });
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_CROWDED_ROWS}
        scopeLabel="US Universe"
      />,
    );

    await screen.findByTestId("risk-guard-regime-pill");
    fireEvent.click(screen.getByTestId("risk-guard-ask-chat-btn"));

    expect(openChatSpy).toHaveBeenCalledTimes(1);
    const detail = openChatSpy.mock.calls[0]?.[0] as chatEvents.OpenEvidenceChatDetail & {
      prompt?: string;
    };
    expect(detail.ticker).toBe("NVDA");
    expect(detail.prompt).toContain("macro regime is Cautious");
  });

  it("resolves anchor ticker across In-Book scope toggle and falls back to normalized HKEX rows[0] when comparePair is null", () => {
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    // Branch 1: In-Book scope shifts anchor from NVDA to held primary LLY
    upsertPortfolioHolding({
      ticker: "LLY",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "JPM",
      shares: 12,
      avgCost: 230,
      currency: "USD",
    });

    const { unmount } = render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_CROWDED_ROWS}
        scopeLabel="US Universe"
      />,
    );
    expect(screen.getByTestId("risk-guard-ask-chat-btn")).toHaveAttribute(
      "data-target-ticker",
      "NVDA",
    );

    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    const askBtn = screen.getByTestId("risk-guard-ask-chat-btn");
    expect(askBtn).toHaveAttribute("data-target-ticker", "LLY");

    fireEvent.click(askBtn);
    expect(openChatSpy).toHaveBeenCalledTimes(1);
    const inBookDetail = openChatSpy.mock.calls[0]?.[0] as chatEvents.OpenEvidenceChatDetail & {
      prompt?: string;
    };
    expect(inBookDetail.ticker).toBe("LLY");
    expect(inBookDetail.prompt).toContain("US Universe · In Book");

    // Branch 2: Uncovered HKEX rows (no comparePair) -> normalized 0700.HK anchor
    unmount();
    openChatSpy.mockClear();
    const uncoveredHkRows: WatchlistRiskRow[] = [
      { ticker: "700.HK", sector: "HK Tech", signal: null, evidencePct: null },
      { ticker: "1299.HK", sector: "HK Financials", signal: null, evidencePct: null },
    ];
    render(<WatchlistRiskGuard rows={uncoveredHkRows} scopeLabel="HKEX" />);
    expect(screen.queryByTestId("risk-guard-compare-link")).not.toBeInTheDocument();

    const hkAskBtn = screen.getByTestId("risk-guard-ask-chat-btn");
    expect(hkAskBtn).toHaveAttribute("data-target-ticker", "0700.HK");
    fireEvent.click(hkAskBtn);
    expect(openChatSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        ticker: "0700.HK",
      }),
    );
  });

  it("never leaks Personal Portfolio share counts, avg costs, or currency balances in the dispatched Ask Chat on Risk prompt", () => {
    const openChatSpy = vi.spyOn(chatEvents, "openEvidenceChat");

    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 150,
        avgCost: 136.5,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "LLY",
        shares: 42,
        avgCost: 782.25,
        currency: "USD",
      });
    });

    render(
      <WatchlistRiskGuard
        rows={CONCENTRATED_CROWDED_ROWS}
        scopeLabel="US Universe"
      />,
    );

    // Toggle to In Book scope and click Ask Chat on Risk
    fireEvent.click(screen.getByTestId("risk-guard-in-book-pill"));
    fireEvent.click(screen.getByTestId("risk-guard-ask-chat-btn"));

    expect(openChatSpy).toHaveBeenCalledTimes(1);
    const detail = openChatSpy.mock.calls[0]?.[0] as chatEvents.OpenEvidenceChatDetail & {
      prompt?: string;
    };
    const prompt = detail.prompt ?? "";
    expect(prompt.length).toBeGreaterThan(20);
    expect(prompt).not.toContain("$");
    expect(prompt).not.toMatch(/HK\$/i);
    expect(prompt).not.toMatch(/US\$/i);
    expect(prompt).not.toContain("136.5");
    expect(prompt).not.toContain("782.25");
    expect(prompt).not.toContain("150");
    expect(prompt).not.toContain("42");
    expect(prompt).not.toMatch(/\bshares?\b/i);
  });
});
