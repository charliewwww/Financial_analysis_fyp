/**
 * Unit & integration tests for Track 16C & Track 17C:
 * - WatchlistRiskGuard: concentration detection (>= 45% in one sector with >= 3 names),
 *   balanced spread across sectors, one-sided bullish crowding (>= 75% with >= 3 covered),
 *   avg evidence backing readout, clickable sector chips, supply-chain & top-bull-vs-hedge links,
 *   Cycle 16 QA P2 fallback links (0 Bullish + Neutral + Bearish -> Top Quality vs Bearish,
 *   and >= 2 covered fallback -> Top Two Covered), and graceful null render when < 2 rows.
 * - FloatingEvidenceChat: mobile 390x844 compact circular FAB footprint & accessibility.
 * - ListBoard: 3-Mode Investor Lens Strip (All / Commuter / Swing (5d) / Compounder (12m)),
 *   localStorage persistence under `marketpulse-investor-lens`, deterministic row re-ordering,
 *   1-line active lens caption & Reset button.
 * - Track 19C: Pullback & Momentum Micro-Cues (`list-setup-cue`), 1W Momentum Micro-Bar
 *   (`list-1w-momentum-bar`), and `/performance` Zero-Lookahead Proof -> `/plans` cross-link.
 * - Track 20C: Broadened deterministic Setup Cues (`High-evid trend`, `High-conv split`)
 *   and 1-click `Setups` quick-filter toggle (`list-setups-only-toggle`).
 * - Track 21B: Instant `30s Read` Blitz Drawer integration (`list-row-30s-btn` ->
 *   `instant-brief-drawer`), Hands-Free Keyboard Triage (`J / K / I / Esc`), and
 *   Setup Cue Legend Popover (`list-setup-legend-btn` -> `list-setup-legend`).
 * - Track 22A: Unified daily HKT Commute Review Triage (`R` key + `list-reviewed-check`
 *   badges via shared `commute-review-store.ts`) on `/list`, and Conflicting-Sector
 *   Empty-State Guard (`list-clear-sector-btn`) when `Setups` + sector yields 0 rows.
 * - Track 30B: 2-Row Quick-Compare Selection (`list-compare-select-{TICKER}`,
 *   100% solid opaque `list-compare-floating-bar`, launch link, swap, 3rd-ticker shift,
 *   clear, and non-conflicting Escape handling).
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getHktDateKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  evaluateLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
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
import { buildTickerTrustSummary } from "@/lib/trust";
import { AppNav } from "@/components/AppNav";
import { MobileNav } from "@/components/MobileNav";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import {
  OVERNIGHT_HEAT_CEILING_PRESETS,
  OVERNIGHT_HEAT_CEILING_STORAGE_KEY,
  OVERNIGHT_HEAT_RISK_STORAGE_KEY,
  WatchlistRiskGuard,
  buildWatchlistRiskGuardBriefMarkdown,
  buildWatchlistRiskGuardNoteSummary,
  clearGuardRegimeCache,
  computeOvernightHeatBudget,
  computeWatchlistDiversificationScore,
  computeWatchlistRiskSummary,
  readOvernightHeatCeilingPct,
  writeOvernightHeatCeilingPct,
  type WatchlistHealthGrade,
  type WatchlistHealthScore,
  type WatchlistRiskRow,
} from "@/components/WatchlistRiskGuard";
import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import {
  ListBoard,
  clearListCatalystCache,
  deriveListGapBadge,
  formatListCatalystPill,
  formatTradingViewSymbol,
  formatTradingViewWatchlist,
} from "@/components/ListBoard";
import {
  PortfolioRiskAllocator,
  buildPortfolioOrderTicketText,
  clearPortfolioAllocatorCache,
  computePortfolioAllocation,
  computePortfolioStressMetrics,
  extractAllocatorRowLevels,
  selectAllocatorHydrationCardId,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import { fmtMoney, resolveBoardTrustBadge } from "@/components/TickerBoard";
import { metadata as listPageMetadata } from "@/app/list/page";
import PerformancePage from "@/app/performance/page";
import type {
  MarketCatalystItem,
  MarketQuotesResponse,
  MarketRegimeResponse,
  PerformanceReport,
} from "@/lib/api";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
}));

vi.mock("@/lib/api", () => ({
  addToWatchlist: vi.fn(),
  askSignalEvidence: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAgents: vi.fn().mockResolvedValue([]),
  fetchBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchMe: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchRun: vi.fn(),
  fetchRuns: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 12 }),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn().mockResolvedValue([]),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  resolveOutcomes: vi.fn(),
  retryBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.history.replaceState({}, "", "/list");
  document.body.style.overflow = "";
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  clearListCatalystCache();
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearGuardRegimeCache();
  clearListCatalystCache();
  vi.useRealTimers();
  vi.clearAllMocks();
  document.body.style.overflow = "";
});

describe("WatchlistRiskGuard", () => {
  it("returns null gracefully when fewer than 2 rows are supplied", () => {
    const { container: emptyContainer } = render(<WatchlistRiskGuard rows={[]} />);
    expect(emptyContainer.firstChild).toBeNull();

    const singleRow: WatchlistRiskRow[] = [
      {
        ticker: "NVDA",
        sector: "AI & Semiconductors",
        signal: "BULLISH",
        evidencePct: 86,
      },
    ];
    const { container: singleContainer } = render(
      <WatchlistRiskGuard rows={singleRow} />,
    );
    expect(singleContainer.firstChild).toBeNull();
  });

  it("triggers the Concentrated amber pill and correlation notice when top sector >= 45% (>= 3 stocks)", () => {
    const concentratedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 82 },
      { ticker: "AVGO", sector: "AI & Semiconductors", signal: "NEUTRAL", evidencePct: 78 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "BULLISH", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 80 },
    ];

    render(<WatchlistRiskGuard rows={concentratedRows} />);

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toBeInTheDocument();
    expect(
      within(guard).getByText("PORTFOLIO GUARD · Concentration & Directional Exposure"),
    ).toBeInTheDocument();

    const statusPill = within(guard).getByTestId("risk-guard-status-pill");
    expect(statusPill).toHaveAttribute("data-variant", "amber");
    expect(statusPill).toHaveTextContent("Concentrated · 60% AI & Semiconductors");

    const sectorTile = within(guard).getByTestId("risk-tile-sector");
    expect(sectorTile).toHaveTextContent("Top Sector Weight");
    expect(sectorTile).toHaveTextContent("60%");
    expect(sectorTile).toHaveTextContent("in AI & Semiconductors");
    expect(sectorTile).toHaveTextContent(
      "Correlated drawdown risk if this theme reverses.",
    );

    const evidenceTile = within(guard).getByTestId("risk-tile-evidence");
    expect(evidenceTile).toHaveTextContent("83%");
    expect(evidenceTile).toHaveTextContent("across 5 covered stocks");
  });

  it("shows Balanced Spread neutral pill when 3 sectors are evenly split", () => {
    const balancedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 88 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 76 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 82 },
    ];

    render(<WatchlistRiskGuard rows={balancedRows} />);

    const statusPill = screen.getByTestId("risk-guard-status-pill");
    expect(statusPill).toHaveAttribute("data-variant", "gray");
    expect(statusPill).toHaveTextContent("Balanced Spread · 3 sectors");

    expect(
      screen.queryByText(/Correlated drawdown risk if this theme reverses/i),
    ).not.toBeInTheDocument();
  });

  it("flags one-sided bullish crowding when >= 75% of covered stocks (>= 3) are bullish", () => {
    const crowdedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 88 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "BULLISH", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BULLISH", evidencePct: 80 },
      { ticker: "TSLA", sector: "EV & Autonomy", signal: "BEARISH", evidencePct: 72 },
    ];

    render(<WatchlistRiskGuard rows={crowdedRows} />);

    const crowdingTile = screen.getByTestId("risk-tile-crowding");
    expect(crowdingTile).toHaveTextContent("Directional Crowding");
    expect(crowdingTile).toHaveTextContent("75% Bullish");
    expect(crowdingTile).toHaveTextContent("25% Bearish");
    expect(crowdingTile).toHaveTextContent(/One-sided bullish bias/i);
  });

  it("triggers onSelectSector when clicking a sector chip and renders exact supply-chain & bull-vs-hedge links", () => {
    const onSelectSector = vi.fn();
    const rows: WatchlistRiskRow[] = [
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 76 },
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 80 },
      { ticker: "TSLA", sector: "EV & Autonomy", signal: "BEARISH", evidencePct: 85 },
      { ticker: "RIVN", sector: "EV & Autonomy", signal: "BEARISH", evidencePct: 68 },
    ];

    render(
      <WatchlistRiskGuard
        rows={rows}
        activeSector="all"
        onSelectSector={onSelectSector}
      />,
    );

    const semiChip = screen.getByRole("button", {
      name: /AI & Semiconductors · 40% \(2\)/i,
    });
    fireEvent.click(semiChip);
    expect(onSelectSector).toHaveBeenCalledTimes(1);
    expect(onSelectSector).toHaveBeenCalledWith("AI & Semiconductors");

    const shockLink = screen.getByRole("link", {
      name: /Simulate Supply-Chain Shock/i,
    });
    expect(shockLink).toHaveAttribute("href", "/supply-chain");

    // Top bull by evidence is NVDA (92% > AMD 76%); top hedge is TSLA (85% > RIVN 68%)
    const compareLink = screen.getByRole("link", {
      name: /Compare Top Bull vs Top Hedge/i,
    });
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=TSLA",
    );
  });

  it("falls back to top NEUTRAL ticker as hedge when no BEARISH ticker exists", () => {
    const rows: WatchlistRiskRow[] = [
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 86 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 78 },
      { ticker: "0005.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 71 },
    ];

    render(<WatchlistRiskGuard rows={rows} />);

    const compareLink = screen.getByRole("link", {
      name: /Compare Top Bull vs Top Hedge/i,
    });
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=1299.HK",
    );
  });

  it("renders Compare Top Quality vs Bearish → when 0 BULLISH rows exist alongside NEUTRAL and BEARISH (Cycle 16 QA P2)", () => {
    const rows: WatchlistRiskRow[] = [
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 76 },
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "NEUTRAL", evidencePct: 88 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 84 },
      { ticker: "TSLA", sector: "EV & Autonomy", signal: "BEARISH", evidencePct: 70 },
    ];

    render(<WatchlistRiskGuard rows={rows} />);

    // 0% Bullish · 50% Bearish
    const crowdingTile = screen.getByTestId("risk-tile-crowding");
    expect(crowdingTile).toHaveTextContent("0% Bullish");
    expect(crowdingTile).toHaveTextContent("50% Bearish");

    // Top quality NEUTRAL (NVDA 88% > MSFT 76%) vs top BEARISH (LLY 84% > TSLA 70%)
    const compareLink = screen.getByTestId("risk-guard-compare-link");
    expect(compareLink).toHaveTextContent("Compare Top Quality vs Bearish →");
    expect(compareLink).toHaveAttribute("data-compare-kind", "quality-vs-bearish");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=LLY",
    );
  });

  it("renders Compare Top Two Covered → whenever >= 2 covered stocks exist without an opposing side", () => {
    const rows: WatchlistRiskRow[] = [
      { ticker: "AAPL", sector: "Consumer Tech", signal: "NEUTRAL", evidencePct: 74 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 86 },
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "NEUTRAL", evidencePct: 91 },
    ];

    render(<WatchlistRiskGuard rows={rows} />);

    const compareLink = screen.getByTestId("risk-guard-compare-link");
    expect(compareLink).toHaveTextContent("Compare Top Two Covered →");
    expect(compareLink).toHaveAttribute("data-compare-kind", "top-two");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=MSFT",
    );
  });

  it("highlights the active sector chip case-insensitively with aria-pressed='true', warm-gold border, and × clear cue", () => {
    const onSelectSector = vi.fn();
    const rows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 82 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 80 },
    ];

    render(
      <WatchlistRiskGuard
        rows={rows}
        activeSector="ai & semiconductors"
        onSelectSector={onSelectSector}
      />,
    );

    const activeChip = screen.getByRole("button", {
      name: /AI & Semiconductors · 50% \(2\)/i,
    });
    const inactiveChip = screen.getByRole("button", {
      name: /Cloud & Software · 25% \(1\)/i,
    });

    expect(activeChip).toHaveAttribute("aria-pressed", "true");
    expect(activeChip).toHaveAttribute("data-active", "true");
    expect(activeChip.className).toContain("border-[var(--al-gold)]");
    expect(within(activeChip).getByTestId("risk-sector-clear-cue")).toHaveTextContent("×");

    expect(inactiveChip).toHaveAttribute("aria-pressed", "false");
    expect(inactiveChip).toHaveAttribute("data-active", "false");
    expect(within(inactiveChip).queryByTestId("risk-sector-clear-cue")).not.toBeInTheDocument();
  });

  it("computes deterministic Sleep-Well overnight heat budget via computeOvernightHeatBudget", () => {
    const rows: WatchlistRiskRow[] = [
      { ticker: "nvda", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
      { ticker: "NVDA ", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 }, // duplicate ticker ignored
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 82 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 84 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 80 },
      { ticker: "AAPL", sector: "Consumer Tech", signal: "MIXED", evidencePct: 75 },
      { ticker: "PLTR", sector: "Cloud & Software", signal: null, evidencePct: null },
      { ticker: "   ", sector: "Cloud & Software", signal: "BULLISH", evidencePct: 70 }, // blank ticker ignored
    ];

    // 3 active directional setups (NVDA, AMD, LLY) at 1% risk/trade -> 3% total (safe)
    expect(computeOvernightHeatBudget(rows, 1)).toEqual({
      activeSetups: 3,
      riskPerTradePct: 1,
      totalHeatPct: 3,
      ceilingPct: 5,
      status: "safe",
      maxSafePositions: 5,
      utilizationPct: 60,
    });

    // At 2% risk/trade -> 6% total (elevated > 5% ceiling, cap at 2 trades, bar clamps at 100%)
    expect(computeOvernightHeatBudget(rows, 2)).toEqual({
      activeSetups: 3,
      riskPerTradePct: 2,
      totalHeatPct: 6,
      ceilingPct: 5,
      status: "elevated",
      maxSafePositions: 2,
      utilizationPct: 100,
    });

    // At 0.5% risk/trade -> 1.5% total (safe, maxSafePositions = 10)
    expect(computeOvernightHeatBudget(rows, 0.5)).toEqual({
      activeSetups: 3,
      riskPerTradePct: 0.5,
      totalHeatPct: 1.5,
      ceilingPct: 5,
      status: "safe",
      maxSafePositions: 10,
      utilizationPct: 30,
    });

    // Invalid risk/trade sanitizes cleanly back to 1%
    expect(computeOvernightHeatBudget(rows, 0).riskPerTradePct).toBe(1);
    expect(computeOvernightHeatBudget(rows, -2).riskPerTradePct).toBe(1);
    expect(computeOvernightHeatBudget(rows, Number.NaN).riskPerTradePct).toBe(1);

    // Zero directional setups -> idle
    expect(
      computeOvernightHeatBudget(
        [
          { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 80 },
          { ticker: "PLTR", sector: "Cloud & Software", signal: null, evidencePct: null },
        ],
        1,
      ),
    ).toEqual({
      activeSetups: 0,
      riskPerTradePct: 1,
      totalHeatPct: 0,
      ceilingPct: 5,
      status: "idle",
      maxSafePositions: 5,
      utilizationPct: 0,
    });
  });

  it("renders Sleep-Well Overnight Heat Budget, toggles 2% (elevated) & 0.5% (safe), and persists selection to localStorage", () => {
    const rows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 82 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 84 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 80 },
    ];

    const { unmount } = render(<WatchlistRiskGuard rows={rows} />);

    const heatStrip = screen.getByTestId("watchlist-heat-budget");
    expect(heatStrip).toHaveAttribute("data-heat-status", "safe");
    expect(heatStrip).toHaveTextContent("Overnight heat budget");
    expect(heatStrip).toHaveTextContent("3 × 1% = 3% total risk");
    expect(within(heatStrip).getByTestId("watchlist-heat-status-pill")).toHaveTextContent(
      "Within 5% Sleep-Well ceiling",
    );

    const btn05 = within(heatStrip).getByTestId("heat-risk-pct-0.5");
    const btn1 = within(heatStrip).getByTestId("heat-risk-pct-1");
    const btn2 = within(heatStrip).getByTestId("heat-risk-pct-2");

    expect(btn05.className).toContain("al-chip-btn");
    expect(btn1.className).toContain("al-chip-btn");
    expect(btn2.className).toContain("al-chip-btn");
    expect(btn1).toHaveAttribute("aria-pressed", "true");
    expect(btn05).toHaveAttribute("aria-pressed", "false");
    expect(btn2).toHaveAttribute("aria-pressed", "false");
    expect(within(heatStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
      width: "60%",
    });

    // Click 2% -> 6% total risk > 5% ceiling -> elevated warning & persists "2"
    fireEvent.click(btn2);
    expect(btn2).toHaveAttribute("aria-pressed", "true");
    expect(btn1).toHaveAttribute("aria-pressed", "false");
    expect(heatStrip).toHaveAttribute("data-heat-status", "elevated");
    expect(heatStrip).toHaveTextContent("3 × 2% = 6% total risk");
    expect(within(heatStrip).getByTestId("watchlist-heat-status-pill")).toHaveTextContent(
      "Over 5% ceiling · cap at 2 trades",
    );
    expect(within(heatStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
      width: "100%",
    });
    expect(
      window.localStorage.getItem("mp_watchlist_risk_per_trade_pct_v1"),
    ).toBe("2");

    // Remount picks up persisted "2" from localStorage automatically
    unmount();
    render(<WatchlistRiskGuard rows={rows} />);
    const remountedStrip = screen.getByTestId("watchlist-heat-budget");
    expect(within(remountedStrip).getByTestId("heat-risk-pct-2")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(remountedStrip).toHaveTextContent("Over 5% ceiling · cap at 2 trades");

    // Click 0.5% -> 1.5% total risk -> back within 5% ceiling & persists "0.5"
    fireEvent.click(within(remountedStrip).getByTestId("heat-risk-pct-0.5"));
    expect(within(remountedStrip).getByTestId("heat-risk-pct-0.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(remountedStrip).toHaveAttribute("data-heat-status", "safe");
    expect(remountedStrip).toHaveTextContent("3 × 0.5% = 1.5% total risk");
    expect(
      within(remountedStrip).getByTestId("watchlist-heat-status-pill"),
    ).toHaveTextContent("Within 5% Sleep-Well ceiling");
    expect(within(remountedStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
      width: "30%",
    });
    expect(
      window.localStorage.getItem("mp_watchlist_risk_per_trade_pct_v1"),
    ).toBe("0.5");
  });

  it("hides watchlist-heat-budget when there are 0 active directional setups", () => {
    const neutralOnlyRows: WatchlistRiskRow[] = [
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 86 },
      { ticker: "AAPL", sector: "Consumer Tech", signal: "MIXED", evidencePct: 78 },
      { ticker: "PLTR", sector: "Cloud & Software", signal: null, evidencePct: null },
    ];

    render(<WatchlistRiskGuard rows={neutralOnlyRows} />);

    expect(screen.getByTestId("watchlist-risk-guard")).toBeInTheDocument();
    expect(screen.queryByTestId("watchlist-heat-budget")).not.toBeInTheDocument();
  });
});

describe("FloatingEvidenceChat mobile 390x844 FAB polish", () => {
  it("renders a compact circular icon FAB on mobile while keeping Chat accessible by role", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <FloatingEvidenceChat />
      </QueryClientProvider>,
    );

    const chatBtn = screen.getByRole("button", { name: /chat/i });
    expect(chatBtn).toHaveAttribute("aria-label", "Open Evidence Chat");
    expect(chatBtn.className).toContain("h-10");
    expect(chatBtn.className).toContain("w-10");
    expect(chatBtn.className).toContain("rounded-full");
    expect(chatBtn.className).toContain("bottom-4");
    expect(chatBtn.className).toContain("right-3");
    expect(chatBtn.className).toContain("sm:bottom-5");
    expect(chatBtn.className).toContain("sm:right-5");

    const labelSpan = within(chatBtn).getByText("Chat");
    expect(labelSpan.className).toContain("hidden");
    expect(labelSpan.className).toContain("sm:inline");
  });
});

describe("ListBoard + WatchlistRiskGuard integration", () => {
  it("mounts WatchlistRiskGuard below Coverage Stance Spectrum and filters /list rows when clicking a sector chip", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.4,
          change_1w_pct: 5.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 162.0,
          change_1d_pct: 1.1,
          change_1w_pct: 3.0,
          volume: 28_000_000,
          error: null,
        },
        {
          ticker: "AVGO",
          sectors: ["AI & Semiconductors"],
          price: 174.5,
          change_1d_pct: 0.7,
          change_1w_pct: 1.9,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.4,
          change_1w_pct: -2.2,
          volume: 4_100_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "NVDA",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Orders",
      key_risk: "Supply",
      confidence: 0.86,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    const agents: AgentSummary[] = [
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ];

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue(agents);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", confidence: 0.9 }),
        makeCard({ id: 2, ticker: "AMD", signal: "BULLISH", confidence: 0.8 }),
        makeCard({ id: 3, ticker: "AVGO", signal: "BULLISH", confidence: 0.82 }),
        makeCard({ id: 4, ticker: "LLY", signal: "BEARISH", confidence: 0.88 }),
      ],
      total: 4,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const riskGuardToggle = await screen.findByTestId("list-risk-guard-toggle");
    expect(riskGuardToggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(riskGuardToggle);

    const guard = await screen.findByTestId("watchlist-risk-guard");
    expect(within(guard).getByTestId("risk-guard-status-pill")).toHaveTextContent(
      "Concentrated · 75% AI & Semiconductors",
    );
    expect(within(guard).getByTestId("risk-tile-crowding")).toHaveTextContent(
      /One-sided bullish bias/i,
    );
    expect(
      within(guard).getByRole("link", { name: /Compare Top Bull vs Top Hedge/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=LLY");

    // Clicking the Healthcare chip filters the table to LLY only and marks chip active with ×
    const healthcareChip = within(guard).getByRole("button", {
      name: /Healthcare · 25% \(1\)/i,
    });
    expect(healthcareChip).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(healthcareChip);
    await waitFor(() => {
      expect(healthcareChip).toHaveAttribute("aria-pressed", "true");
      expect(within(healthcareChip).getByTestId("risk-sector-clear-cue")).toHaveTextContent("×");
      expect(
        screen.getByRole("button", { name: "Ask Evidence Chat about LLY" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Ask Evidence Chat about NVDA" }),
      ).not.toBeInTheDocument();
    });

    // Clicking the active Healthcare chip again toggles the filter back off
    fireEvent.click(healthcareChip);
    await waitFor(() => {
      expect(healthcareChip).toHaveAttribute("aria-pressed", "false");
      expect(
        screen.getByRole("button", { name: "Ask Evidence Chat about NVDA" }),
      ).toBeInTheDocument();
    });
  });
});

describe("ListBoard Investor Lens strip", () => {
  it("switches across All / Commuter / Swing (5d) / Compounder (12m), persists to localStorage, re-orders rows cleanly, and resets to All", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 5,
      rows: [
        // Uncovered big 1D gainer -> #1 under default All (1D sort), bottom under lenses
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 92.5,
          change_1d_pct: 5.4,
          change_1w_pct: 9.0,
          volume: 55_000_000,
          error: null,
        },
        // Active short-term swing mover (BULLISH, short=BUY, huge 1d/1w move, moderate 72% evidence)
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 168.0,
          change_1d_pct: 3.8,
          change_1w_pct: 7.4,
          volume: 38_000_000,
          error: null,
        },
        // High-evidence Commuter directional standout (BULLISH, 92% evidence, modest 1d move)
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 0.9,
          change_1w_pct: 2.1,
          volume: 42_000_000,
          error: null,
        },
        // Calm Compounder hold (NEUTRAL near-term, long=BUY, 86% evidence, low 0.3% volatility)
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 0.3,
          change_1w_pct: 0.8,
          volume: 19_000_000,
          error: null,
        },
        // High-evidence Bearish directional call (BEARISH, 84% evidence, long=AVOID)
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.6,
          change_1w_pct: -2.9,
          volume: 4_100_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "NVDA",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Upcoming product cycle",
      key_risk: "Macro slowdown",
      confidence: 0.86,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({
          id: 1,
          ticker: "NVDA",
          signal: "BULLISH",
          confidence: 0.92,
          conviction: 4,
          horizons: {
            short: { stance: "HOLD", conviction: 3, window: "5d" },
            long: { stance: "HOLD", conviction: 4, window: "6–12m" },
          },
        }),
        makeCard({
          id: 2,
          ticker: "LLY",
          signal: "BEARISH",
          confidence: 0.84,
          conviction: 4,
          horizons: {
            short: { stance: "AVOID", conviction: 4, window: "5d" },
            long: { stance: "AVOID", conviction: 4, window: "6–12m" },
          },
        }),
        makeCard({
          id: 3,
          ticker: "MSFT",
          signal: "NEUTRAL",
          confidence: 0.86,
          conviction: 4,
          horizons: {
            short: { stance: "HOLD", conviction: 3, window: "5d" },
            long: { stance: "BUY", conviction: 5, window: "6–12m" },
          },
        }),
        makeCard({
          id: 4,
          ticker: "AMD",
          signal: "BULLISH",
          confidence: 0.72,
          conviction: 4,
          horizons: {
            short: { stance: "BUY", conviction: 5, window: "5d" },
            long: { stance: "HOLD", conviction: 3, window: "6–12m" },
          },
        }),
      ],
      total: 4,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const strip = await screen.findByTestId("investor-lens-strip");
    const getRowOrder = () =>
      screen
        .getAllByTestId("list-quote-row")
        .map((row) => row.getAttribute("data-ticker"));

    // Wait for rows to render in default All (1D desc) order: PLTR, AMD, NVDA, MSFT, LLY
    await waitFor(() => {
      expect(getRowOrder()).toEqual(["PLTR", "AMD", "NVDA", "MSFT", "LLY"]);
    });

    const allBtn = within(strip).getByRole("button", { name: "All" });
    const commuterBtn = within(strip).getByRole("button", { name: "Commuter" });
    const swingBtn = within(strip).getByRole("button", { name: "Swing (5d)" });
    const compounderBtn = within(strip).getByRole("button", { name: "Compounder (12m)" });

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(commuterBtn).toHaveAttribute(
      "title",
      "High-evidence (≥75%) setups ready for quick review",
    );
    expect(screen.queryByTestId("investor-lens-caption")).not.toBeInTheDocument();

    // 1. Activate Commuter lens -> persists to localStorage, shows caption, prioritizes high-evidence (>=75%) directional rows first
    fireEvent.click(commuterBtn);

    expect(commuterBtn).toHaveAttribute("aria-pressed", "true");
    expect(commuterBtn.className).toContain("border-[var(--al-gold)]");
    expect(commuterBtn.className).toContain("bg-[var(--al-gold-container)]");

    // Cycle 17 QA P2 fix: All (and every other inactive lens pill) drops all warm-gold active border/bg styling
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn).toHaveAttribute("data-active", "false");
    expect(allBtn.className).toContain("border-[var(--al-outline)]");
    expect(allBtn.className).toContain("bg-[var(--al-surface-card)]");
    expect(allBtn.className).toContain("text-[var(--al-on-surface-muted)]");
    expect(allBtn.className).not.toContain("border-[var(--al-gold)]");
    expect(allBtn.className).not.toContain("al-gold-container");
    expect(swingBtn.className).not.toContain("border-[var(--al-gold)]");
    expect(compounderBtn.className).not.toContain("border-[var(--al-gold)]");

    expect(window.localStorage.getItem("marketpulse-investor-lens")).toBe("commuter");
    const commuterCaption = screen.getByTestId("investor-lens-caption");
    expect(commuterCaption).toHaveTextContent(
      "Commuter lens · sorted by evidence rigor & clear desk consensus",
    );
    // Expected Commuter order:
    // Tier 4 (>=75% + directional): NVDA (92% BULLISH), LLY (84% BEARISH)
    // Tier 3 (>=75% + neutral): MSFT (86% NEUTRAL)
    // Tier 2 (<75% + directional): AMD (72% BULLISH)
    // Tier 0 (uncovered): PLTR
    expect(getRowOrder()).toEqual(["NVDA", "LLY", "MSFT", "AMD", "PLTR"]);

    // 2. Switch to Swing (5d) -> prioritizes short-term directional movers with strongest 1d/1w momentum
    fireEvent.click(swingBtn);
    expect(swingBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("marketpulse-investor-lens")).toBe("swing");
    expect(screen.getByTestId("investor-lens-caption")).toHaveTextContent(
      /Swing \(5d\) lens/i,
    );
    expect(getRowOrder()[0]).toBe("AMD");
    expect(getRowOrder()[4]).toBe("PLTR");

    // 3. Switch to Compounder (12m) -> prioritizes long-term BUY/HOLD stance & strong evidence backing
    fireEvent.click(compounderBtn);
    expect(compounderBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("marketpulse-investor-lens")).toBe("compounder");
    expect(screen.getByTestId("investor-lens-caption")).toHaveTextContent(
      /Compounder \(12m\) lens/i,
    );
    // MSFT has long=BUY (Tier 5), NVDA has long=HOLD + 92% ev (Tier 4), AMD long=HOLD + 72% ev (Tier 4), LLY long=AVOID (Tier 1), PLTR uncovered (Tier 0)
    expect(getRowOrder()).toEqual(["MSFT", "NVDA", "AMD", "LLY", "PLTR"]);

    // 4. Clicking Reset returns to All, clears caption, persists "all", and restores default 1D order
    fireEvent.click(screen.getByTestId("investor-lens-reset"));
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("marketpulse-investor-lens")).toBe("all");
    expect(screen.queryByTestId("investor-lens-caption")).not.toBeInTheDocument();
    expect(getRowOrder()).toEqual(["PLTR", "AMD", "NVDA", "MSFT", "LLY"]);
  });
});

describe("ListBoard Pullback & Momentum Micro-Cues and 1W Momentum Micro-Bar (Track 19C)", () => {
  it("renders Pullback entry on a -2.4% BULLISH dip, Extended +1w on a +7.5% BULLISH rally, BEARISH cues, and clamped 1W micro-bars", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 6,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 192.5,
          change_1d_pct: -0.9,
          change_1w_pct: -2.4,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 174.2,
          change_1d_pct: 2.1,
          change_1w_pct: 7.5,
          volume: 35_000_000,
          error: null,
        },
        {
          ticker: "TSLA",
          sectors: ["EV & Autonomy"],
          price: 245.0,
          change_1d_pct: 1.4,
          change_1w_pct: 2.6,
          volume: 51_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 760.0,
          change_1d_pct: -1.3,
          change_1w_pct: -4.2,
          volume: 3_800_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 0.4,
          change_1w_pct: 1.5,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "SMCI",
          sectors: ["AI & Semiconductors"],
          price: 62.0,
          change_1d_pct: 4.5,
          change_1w_pct: 14.0,
          volume: 27_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "NVDA",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Orders",
      key_risk: "Supply",
      confidence: 0.86,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", confidence: 0.9 }),
        makeCard({ id: 2, ticker: "AMD", signal: "BULLISH", confidence: 0.84 }),
        makeCard({ id: 3, ticker: "TSLA", signal: "BEARISH", confidence: 0.81 }),
        makeCard({ id: 4, ticker: "LLY", signal: "BEARISH", confidence: 0.86 }),
        makeCard({ id: 5, ticker: "MSFT", signal: "BULLISH", confidence: 0.72 }),
        // SMCI intentionally uncovered to confirm uncovered rows emit no setup cue
      ],
      total: 5,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const rows = await screen.findAllByTestId("list-quote-row");
    const rowByTicker = (ticker: string) => {
      const match = rows.find((el) => el.getAttribute("data-ticker") === ticker);
      if (!match) throw new Error(`Row for ${ticker} not found`);
      return match;
    };

    // Wait for signals query to hydrate cues
    await waitFor(() => {
      expect(within(rowByTicker("NVDA")).getByTestId("list-setup-cue")).toBeInTheDocument();
    });

    // 1. BULLISH + -2.4% 1W -> Pullback entry + negative 1W momentum bar (2.4/10 * 50 = 12.0%)
    const nvdaRow = rowByTicker("NVDA");
    const nvdaCue = within(nvdaRow).getByTestId("list-setup-cue");
    expect(nvdaCue).toHaveTextContent("Pullback entry");
    expect(nvdaCue).toHaveAttribute(
      "title",
      "Bullish consensus on a 1-week dip — check 20d/50d SMA entry",
    );
    const nvdaBar = within(nvdaRow).getByTestId("list-1w-momentum-bar");
    const nvdaFill = nvdaBar.querySelector('[data-direction="negative"]') as HTMLElement | null;
    expect(nvdaFill).not.toBeNull();
    expect(parseFloat(nvdaFill?.style.width ?? "")).toBeCloseTo(12, 1);

    // 2. BULLISH + +7.5% 1W -> Extended +1w + positive 1W momentum bar (7.5/10 * 50 = 37.5%)
    const amdRow = rowByTicker("AMD");
    const amdCue = within(amdRow).getByTestId("list-setup-cue");
    expect(amdCue).toHaveTextContent("Extended +1w");
    expect(amdCue).toHaveAttribute(
      "title",
      "Strong 1-week rally — watch for pullback before chasing",
    );
    const amdBar = within(amdRow).getByTestId("list-1w-momentum-bar");
    const amdFill = amdBar.querySelector('[data-direction="positive"]') as HTMLElement | null;
    expect(amdFill).not.toBeNull();
    expect(parseFloat(amdFill?.style.width ?? "")).toBeCloseTo(37.5, 1);

    // 3. BEARISH + +2.6% 1W -> Bounce into risk
    const tslaCue = within(rowByTicker("TSLA")).getByTestId("list-setup-cue");
    expect(tslaCue).toHaveTextContent("Bounce into risk");
    expect(tslaCue).toHaveAttribute(
      "title",
      "Rallying against bearish 4-desk consensus",
    );

    // 4. BEARISH + -4.2% 1W -> Downtrend intact
    const llyCue = within(rowByTicker("LLY")).getByTestId("list-setup-cue");
    expect(llyCue).toHaveTextContent("Downtrend intact");

    // 5. Mild BULLISH +1.5% 1W below 80% evidence (MSFT) and uncovered row (SMCI) -> no setup cue; SMCI +14% bar clamps at 50%
    expect(within(rowByTicker("MSFT")).queryByTestId("list-setup-cue")).not.toBeInTheDocument();
    const smciRow = rowByTicker("SMCI");
    expect(within(smciRow).queryByTestId("list-setup-cue")).not.toBeInTheDocument();
    const smciFill = within(smciRow)
      .getByTestId("list-1w-momentum-bar")
      .querySelector('[data-direction="positive"]') as HTMLElement | null;
    expect(parseFloat(smciFill?.style.width ?? "")).toBeCloseTo(50, 1);
  });
});

describe("ListBoard Broadened Setup Cues & Setups Quick-Filter Toggle (Track 20C)", () => {
  it("renders High-evid trend and High-conv split cues and filters rows cleanly with list-setups-only-toggle", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 7,
      rows: [
        // 1. BULLISH + >=80% evidence + mild +1.2% 1W -> High-evid trend
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 452.0,
          change_1d_pct: 0.6,
          change_1w_pct: 1.2,
          volume: 21_000_000,
          error: null,
        },
        // 2. BULLISH + >=80% evidence + null 1W -> High-evid trend
        {
          ticker: "AVGO",
          sectors: ["AI & Semiconductors"],
          price: 181.5,
          change_1d_pct: 0.4,
          change_1w_pct: null,
          volume: 17_000_000,
          error: null,
        },
        // 3. NEUTRAL consensus with 2B / 2S / 3N desks -> High-conv split
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 216.0,
          change_1d_pct: 0.2,
          change_1w_pct: 0.5,
          volume: 38_000_000,
          error: null,
        },
        // 4. MIXED consensus with 2B / 2S desks -> High-conv split
        {
          ticker: "META",
          sectors: ["Cloud & Software"],
          price: 590.0,
          change_1d_pct: -0.3,
          change_1w_pct: 0.9,
          volume: 14_000_000,
          error: null,
        },
        // 5. BULLISH + -2.2% 1W dip -> Pullback entry (existing cue takes priority over High-evid trend)
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 190.2,
          change_1d_pct: -0.8,
          change_1w_pct: -2.2,
          volume: 45_000_000,
          error: null,
        },
        // 6. Mild BULLISH +1.1% 1W with <80% evidence (74%) & +1.6% 1D -> NO setup cue (excluded by Setups toggle)
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 165.0,
          change_1d_pct: 1.6,
          change_1w_pct: 1.1,
          volume: 31_000_000,
          error: null,
        },
        // 7. Uncovered row -> NO setup cue (excluded by Setups toggle)
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 94.0,
          change_1d_pct: 3.2,
          change_1w_pct: 4.5,
          volume: 52_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "MSFT",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Thesis summary.",
      key_catalyst: "Catalyst",
      key_risk: "Risk",
      confidence: 0.85,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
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
      {
        id: 3,
        name: "Value Analyst",
        description: "Value lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
      {
        id: 4,
        name: "Risk Analyst",
        description: "Risk lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
      {
        id: 5,
        name: "Macro Analyst",
        description: "Macro lens",
        is_builtin: false,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
      {
        id: 6,
        name: "Credit Analyst",
        description: "Credit lens",
        is_builtin: false,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
      {
        id: 7,
        name: "Quant Analyst",
        description: "Quant lens",
        is_builtin: false,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // MSFT: BULLISH + 86% evidence + +1.2% 1W -> High-evid trend
        makeCard({ id: 1, ticker: "MSFT", agent_id: 1, signal: "BULLISH", confidence: 0.86 }),
        // AVGO: BULLISH + 80% evidence + null 1W -> High-evid trend
        makeCard({ id: 2, ticker: "AVGO", agent_id: 1, signal: "BULLISH", confidence: 0.8 }),
        // AAPL: 2 BULLISH / 2 BEARISH / 3 NEUTRAL -> NEUTRAL consensus + 2B/2S -> High-conv split
        makeCard({ id: 3, ticker: "AAPL", agent_id: 1, signal: "BULLISH", confidence: 0.82 }),
        makeCard({ id: 4, ticker: "AAPL", agent_id: 2, signal: "BULLISH", confidence: 0.8 }),
        makeCard({ id: 5, ticker: "AAPL", agent_id: 3, signal: "BEARISH", confidence: 0.78 }),
        makeCard({ id: 6, ticker: "AAPL", agent_id: 4, signal: "BEARISH", confidence: 0.76 }),
        makeCard({ id: 7, ticker: "AAPL", agent_id: 5, signal: "NEUTRAL", confidence: 0.74 }),
        makeCard({ id: 8, ticker: "AAPL", agent_id: 6, signal: "NEUTRAL", confidence: 0.74 }),
        makeCard({ id: 9, ticker: "AAPL", agent_id: 7, signal: "NEUTRAL", confidence: 0.74 }),
        // META: 2 BULLISH / 2 BEARISH -> MIXED consensus + 2B/2S -> High-conv split
        makeCard({ id: 10, ticker: "META", agent_id: 1, signal: "BULLISH", confidence: 0.84 }),
        makeCard({ id: 11, ticker: "META", agent_id: 2, signal: "BULLISH", confidence: 0.82 }),
        makeCard({ id: 12, ticker: "META", agent_id: 3, signal: "BEARISH", confidence: 0.8 }),
        makeCard({ id: 13, ticker: "META", agent_id: 4, signal: "BEARISH", confidence: 0.78 }),
        // NVDA: BULLISH + 92% evidence + -2.2% 1W -> Pullback entry
        makeCard({ id: 14, ticker: "NVDA", agent_id: 1, signal: "BULLISH", confidence: 0.92 }),
        // AMD: BULLISH + 74% evidence + +1.1% 1W -> no setup cue
        makeCard({ id: 15, ticker: "AMD", agent_id: 1, signal: "BULLISH", confidence: 0.74 }),
      ],
      total: 15,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const getVisibleTickers = () =>
      screen
        .getAllByTestId("list-quote-row")
        .map((row) => row.getAttribute("data-ticker"));

    const rowByTicker = (ticker: string) => {
      const match = screen
        .getAllByTestId("list-quote-row")
        .find((el) => el.getAttribute("data-ticker") === ticker);
      if (!match) throw new Error(`Row for ${ticker} not found`);
      return match;
    };

    // Wait for signals query to hydrate cues and default All list to render all 7 rows
    await waitFor(() => {
      expect(within(rowByTicker("MSFT")).getByTestId("list-setup-cue")).toBeInTheDocument();
    });
    expect(getVisibleTickers()).toHaveLength(7);

    // 1. BULLISH + >=80% evidence + mild +1.2% 1W -> High-evid trend
    const msftCue = within(rowByTicker("MSFT")).getByTestId("list-setup-cue");
    expect(msftCue).toHaveTextContent("High-evid trend");
    expect(msftCue).toHaveAttribute("data-cue-kind", "high-evid-trend");
    expect(msftCue).toHaveAttribute(
      "title",
      "Bullish consensus backed by ≥80% audited evidence",
    );

    // 2. BULLISH + >=80% evidence + null 1W -> High-evid trend
    const avgoCue = within(rowByTicker("AVGO")).getByTestId("list-setup-cue");
    expect(avgoCue).toHaveTextContent("High-evid trend");
    expect(avgoCue).toHaveAttribute("data-cue-kind", "high-evid-trend");

    // 3. NEUTRAL + 2B/2S desks -> High-conv split
    const aaplCue = within(rowByTicker("AAPL")).getByTestId("list-setup-cue");
    expect(aaplCue).toHaveTextContent("High-conv split");
    expect(aaplCue).toHaveAttribute("data-cue-kind", "high-conv-split");
    expect(aaplCue).toHaveAttribute(
      "title",
      "Active bull vs bear specialist clash (2B/2S) — inspect debate before sizing",
    );

    // 4. MIXED + 2B/2S desks -> High-conv split
    const metaCue = within(rowByTicker("META")).getByTestId("list-setup-cue");
    expect(metaCue).toHaveTextContent("High-conv split");
    expect(metaCue).toHaveAttribute("data-cue-kind", "high-conv-split");

    // 5. BULLISH + -2.2% dip + 92% evidence preserves Pullback entry priority
    const nvdaCue = within(rowByTicker("NVDA")).getByTestId("list-setup-cue");
    expect(nvdaCue).toHaveTextContent("Pullback entry");

    // 6. Non-qualifying rows (AMD <80% evidence mild move, PLTR uncovered) emit no setup cue
    expect(within(rowByTicker("AMD")).queryByTestId("list-setup-cue")).not.toBeInTheDocument();
    expect(within(rowByTicker("PLTR")).queryByTestId("list-setup-cue")).not.toBeInTheDocument();

    // 7. Setups quick-filter toggle shows exact live count (5) and defaults to inactive
    const quickBar = screen.getByRole("group", { name: /quick desk intuition filters/i });
    const setupsToggle = within(quickBar).getByTestId("list-setups-only-toggle");
    const allChip = within(quickBar).getByRole("button", { name: /^All\s*\(7\)$/i });
    expect(setupsToggle).toHaveTextContent(/Setups\s*\(5\)/);
    expect(setupsToggle).toHaveAttribute("aria-pressed", "false");
    expect(allChip).toHaveAttribute("aria-pressed", "true");

    // 8. Clicking Setups filters strictly to the 5 stocks with active setup cues (excluding AMD & PLTR)
    fireEvent.click(setupsToggle);
    expect(setupsToggle).toHaveAttribute("aria-pressed", "true");
    expect(setupsToggle).toHaveAttribute("data-active", "true");
    expect(getVisibleTickers()).toEqual(["MSFT", "AVGO", "AAPL", "META", "NVDA"]);
    expect(screen.getAllByTestId("list-setup-cue")).toHaveLength(5);

    // 9. Works cleanly alongside Investor Lens (Commuter sorts high-evidence directional setups first)
    const lensStrip = screen.getByTestId("investor-lens-strip");
    fireEvent.click(within(lensStrip).getByRole("button", { name: "Commuter" }));
    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "AVGO", "META", "AAPL"]);

    // 10. Works cleanly alongside ticker search and updates Setups count live
    const searchInput = screen.getByLabelText("Filter by ticker");
    fireEvent.change(searchInput, { target: { value: "AA" } });
    expect(getVisibleTickers()).toEqual(["AAPL"]);
    expect(setupsToggle).toHaveTextContent(/Setups\s*\(1\)/);
    fireEvent.change(searchInput, { target: { value: "" } });
    expect(setupsToggle).toHaveTextContent(/Setups\s*\(5\)/);

    // 11. Clicking All restores the full 7-stock list
    fireEvent.click(allChip);
    expect(allChip).toHaveAttribute("aria-pressed", "true");
    expect(setupsToggle).toHaveAttribute("aria-pressed", "false");
    expect(getVisibleTickers()).toHaveLength(7);
  });
});

describe("PerformancePage ZeroLookaheadBenchmarkProof -> /plans cross-link (Track 19C)", () => {
  it("renders a quiet institutional Plans & ROI → chip link beside Protocol pointing to /plans", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      horizon_trading_days: 5,
      meaningful_min: 30,
      meaningful: false,
      counts: { calls: 0, scored: 0, pending: 0, correct: 0 },
      hit_rate: null,
      directional_hit_rate: null,
      wilson_low: null,
      wilson_high: null,
      p_value_vs_coin: null,
      significant: false,
      avg_followed_return_pct: null,
      median_followed_return_pct: null,
      avg_excess_followed_pct: null,
      baselines: {
        coin_flip: 0.5,
        always_up: null,
        momentum: null,
        benchmark_avg_pct: null,
      },
      brier_score: null,
      information_coefficient: null,
      calibration: [],
      by_agent: [],
      by_source: [],
      by_market: [],
      equity_curve: [],
      max_drawdown_pct: 0,
      sharpe: null,
      turnover: 0,
      cost_per_correct_usd: null,
      estimated_cost_usd: null,
      alerts: [],
      latest: {},
      calls: [],
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <PerformancePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const proofCard = await screen.findByTestId("benchmark-proof-card");
    const protocolBtn = within(proofCard).getByRole("button", { name: /Protocol/i });
    const plansLink = within(proofCard).getByRole("link", { name: /Plans & ROI →/i });

    expect(protocolBtn).toBeInTheDocument();
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink.className).toContain("al-chip-btn");
    expect(plansLink.parentElement).toBe(protocolBtn.parentElement);
  });
});

describe("ListBoard 30s Blitz Drawer, Keyboard Triage (J/K/I/Esc) & Setup Cue Legend (Track 21B)", () => {
  async function setupTrack21BBoard() {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        // Row 0 (1D desc): NVDA (covered, BULLISH)
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 3.2,
          change_1w_pct: -2.1,
          volume: 42_000_000,
          error: null,
        },
        // Row 1 (1D desc): AMD (covered, BULLISH)
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 168.5,
          change_1d_pct: 1.8,
          change_1w_pct: 7.2,
          volume: 31_000_000,
          error: null,
        },
        // Row 2 (1D desc): PLTR (uncovered)
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 94.0,
          change_1d_pct: 0.5,
          change_1w_pct: 1.4,
          volume: 52_000_000,
          error: null,
        },
        // Row 3 (1D desc): LLY (covered, BEARISH)
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 780.0,
          change_1d_pct: -1.4,
          change_1w_pct: 2.5,
          volume: 4_100_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "NVDA",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Hyperscaler GB200 rack orders accelerate CoWoS utilization.",
      key_catalyst: "CoWoS packaging ramp exceeds guidance.",
      key_risk: "Export licensing delays.",
      confidence: 0.88,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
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
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(null as unknown as SignalCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // Stale older NVDA agent 1 card (should be deduplicated by newer card id=11)
        makeCard({
          id: 10,
          ticker: "NVDA",
          agent_id: 1,
          signal: "NEUTRAL",
          conviction: 2,
          one_line: "Stale older NVDA thesis.",
          created_at: "2026-06-08T08:00:00Z",
        }),
        makeCard({
          id: 11,
          ticker: "NVDA",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 5,
          confidence: 0.91,
          one_line: "Blackwell rack demand keeps CoWoS booked through year-end.",
          created_at: "2026-06-10T10:00:00Z",
        }),
        makeCard({
          id: 12,
          ticker: "NVDA",
          agent_id: 2,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.85,
          one_line: "Relative strength holds above 20d support.",
          created_at: "2026-06-10T10:05:00Z",
        }),
        makeCard({
          id: 21,
          ticker: "AMD",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          confidence: 0.84,
          one_line: "MI350 cloud traction lifts data center GPU mix.",
          created_at: "2026-06-10T10:00:00Z",
        }),
        makeCard({
          id: 31,
          ticker: "LLY",
          agent_id: 1,
          signal: "BEARISH",
          conviction: 4,
          confidence: 0.82,
          one_line: "Pricing pressure weighs on incremental GLP-1 margin.",
          created_at: "2026-06-10T10:00:00Z",
        }),
      ],
      total: 5,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const rowByTicker = (ticker: string) => {
      const match = screen
        .getAllByTestId("list-quote-row")
        .find((el) => el.getAttribute("data-ticker") === ticker);
      if (!match) throw new Error(`Row for ${ticker} not found`);
      return match;
    };

    await waitFor(() => {
      expect(within(rowByTicker("NVDA")).getByTestId("list-row-30s-btn")).toBeInTheDocument();
    });

    return { rowByTicker };
  }

  it("opens InstantThesisPulseModal from list-row-30s-btn, steps cleanly across filtered covered rows, and closes on Escape without resetting filters", async () => {
    const { rowByTicker } = await setupTrack21BBoard();

    // Covered rows show 30s button; uncovered row (PLTR) does not
    const nvda30s = within(rowByTicker("NVDA")).getByTestId("list-row-30s-btn");
    expect(nvda30s).toHaveAttribute("aria-label", "Open 30s brief for NVDA");
    expect(within(rowByTicker("PLTR")).queryByTestId("list-row-30s-btn")).not.toBeInTheDocument();

    // Activate Bullish quick filter so only covered Bullish names (NVDA, AMD) are visible
    const quickBar = screen.getByRole("group", { name: /quick desk intuition filters/i });
    const bullishFilterBtn = within(quickBar).getByRole("button", { name: /^Bullish\s*\(2\)$/i });
    fireEvent.click(bullishFilterBtn);
    expect(bullishFilterBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByTestId("list-quote-row").map((el) => el.getAttribute("data-ticker"))).toEqual([
      "NVDA",
      "AMD",
    ]);

    // Click 30s on NVDA -> opens InstantThesisPulseModal with filtered tickerQueue [NVDA, AMD]
    fireEvent.click(within(rowByTicker("NVDA")).getByTestId("list-row-30s-btn"));

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByText("NVIDIA")).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-synthesis")).toHaveTextContent(
      "Blackwell rack demand keeps CoWoS booked through year-end.",
    );
    expect(within(drawer).queryByText("Stale older NVDA thesis.")).not.toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-stepper-position")).toHaveTextContent("1 / 2");

    // Step forward with ArrowRight -> moves to AMD (2 / 2)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    await waitFor(() => {
      expect(within(drawer).getByRole("heading", { name: "AMD" })).toBeInTheDocument();
    });
    expect(within(drawer).getByTestId("instant-brief-stepper-position")).toHaveTextContent("2 / 2");
    expect(within(drawer).getByTestId("instant-brief-synthesis")).toHaveTextContent(
      "MI350 cloud traction lifts data center GPU mix.",
    );

    // Press Escape -> closes drawer while keeping Bullish filter & rows intact
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });
    expect(bullishFilterBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByTestId("list-quote-row").map((el) => el.getAttribute("data-ticker"))).toEqual([
      "NVDA",
      "AMD",
    ]);
  });

  it("supports hands-free J / K / I / Esc keyboard triage on /list and ignores events in inputs or uncovered rows", async () => {
    await setupTrack21BBoard();

    // Quiet desktop-only hint badge is present
    const hintBadge = screen.getByTestId("list-keyboard-hint");
    expect(hintBadge).toHaveTextContent("J/K move · I 30s brief");
    expect(hintBadge.className).toContain("hidden");
    expect(hintBadge.className).toContain("lg:inline-flex");

    const rows = screen.getAllByTestId("list-quote-row");
    expect(rows.map((el) => el.getAttribute("data-ticker"))).toEqual([
      "NVDA",
      "AMD",
      "PLTR",
      "LLY",
    ]);

    const scrollSpy = vi.fn();
    for (const row of rows) {
      row.scrollIntoView = scrollSpy;
    }

    // Typing J while ticker filter input is focused must be ignored
    const searchInput = screen.getByLabelText("Filter by ticker");
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: "j" });
    expect(rows[0]).not.toHaveAttribute("data-keyboard-focused", "true");
    searchInput.blur();

    // Press J -> focuses row 0 (NVDA) with warm-gold ring and scrolls into view
    fireEvent.keyDown(window, { key: "j" });
    expect(rows[0]).toHaveAttribute("data-keyboard-focused", "true");
    expect(rows[0].className).toContain("ring-2");
    expect(rows[0].className).toContain("ring-[var(--al-gold)]/70");
    expect(rows[1]).not.toHaveAttribute("data-keyboard-focused");
    expect(scrollSpy).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" });

    // Press J -> moves focus to row 1 (AMD); Press J -> row 2 (PLTR uncovered)
    fireEvent.keyDown(window, { key: "j" });
    expect(rows[1]).toHaveAttribute("data-keyboard-focused", "true");
    fireEvent.keyDown(window, { key: "j" });
    expect(rows[2]).toHaveAttribute("data-keyboard-focused", "true");

    // Pressing I on uncovered row (PLTR) does not open the drawer
    fireEvent.keyDown(window, { key: "i" });
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // Press K twice -> returns to row 0 (NVDA)
    fireEvent.keyDown(window, { key: "k" });
    expect(rows[1]).toHaveAttribute("data-keyboard-focused", "true");
    fireEvent.keyDown(window, { key: "k" });
    expect(rows[0]).toHaveAttribute("data-keyboard-focused", "true");

    // Press I on covered row 0 (NVDA) -> opens InstantThesisPulseModal for NVDA
    fireEvent.keyDown(window, { key: "i" });
    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();

    // Pressing J while drawer is open is ignored by ListBoard triage
    fireEvent.keyDown(window, { key: "j" });
    expect(rows[0]).toHaveAttribute("data-keyboard-focused", "true");

    // Press Escape once -> closes drawer, keeping focus on row 0
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });
    expect(rows[0]).toHaveAttribute("data-keyboard-focused", "true");

    // Press Escape again -> clears keyboard focus ring
    fireEvent.keyDown(window, { key: "Escape" });
    for (const row of rows) {
      expect(row).not.toHaveAttribute("data-keyboard-focused");
    }
  });

  it("toggles Setup Cue Legend popover open and closed showing all 6 deterministic setup cue definitions", async () => {
    await setupTrack21BBoard();

    const legendBtn = screen.getByTestId("list-setup-legend-btn");
    expect(legendBtn).toHaveAttribute("aria-label", "Setup cue definitions");
    expect(legendBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("list-setup-legend")).not.toBeInTheDocument();

    // Open legend
    fireEvent.click(legendBtn);
    expect(legendBtn).toHaveAttribute("aria-expanded", "true");

    const legend = screen.getByTestId("list-setup-legend");
    expect(legend.className).toContain("bg-[var(--al-surface-elevated)]");

    // All 6 deterministic setup cues and their rules are visible
    expect(within(legend).getByText("Pullback entry")).toBeInTheDocument();
    expect(within(legend).getByText("Bullish consensus + 1W dip ≤ -1.5%")).toBeInTheDocument();
    expect(within(legend).getByText("High-evid trend")).toBeInTheDocument();
    expect(
      within(legend).getByText("Bullish consensus + ≥ 80% audited evidence"),
    ).toBeInTheDocument();
    expect(within(legend).getByText("Extended +1w")).toBeInTheDocument();
    expect(within(legend).getByText("Bullish consensus + 1W rally ≥ +6.0%")).toBeInTheDocument();
    expect(within(legend).getByText("Bounce into risk")).toBeInTheDocument();
    expect(
      within(legend).getByText("Bearish consensus + 1W bounce ≥ +2.0%"),
    ).toBeInTheDocument();
    expect(within(legend).getByText("Downtrend intact")).toBeInTheDocument();
    expect(
      within(legend).getByText("Bearish consensus + 1W slide ≤ -3.0%"),
    ).toBeInTheDocument();
    expect(within(legend).getByText("High-conv split")).toBeInTheDocument();
    expect(
      within(legend).getByText("Active 2B vs 2S specialist desk clash"),
    ).toBeInTheDocument();

    // Legend pills must not duplicate row list-setup-cue testids
    expect(within(legend).queryAllByTestId("list-setup-cue")).toHaveLength(0);

    // Close legend by clicking toggle button again
    fireEvent.click(legendBtn);
    expect(legendBtn).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("list-setup-legend")).not.toBeInTheDocument();
  });

  it("marks tickers reviewed in HKT localStorage via R shortcut inside /list 30s drawer, auto-advances across covered tickers, and shows list-reviewed-check badges (Track 22A)", async () => {
    const { rowByTicker } = await setupTrack21BBoard();

    const hktDateKey = getHktDateKey();
    expect(hktDateKey).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const expectedStorageKey = `marketpulse-commute-reviewed:${hktDateKey}`;

    // Initially no reviewed badges appear on /list rows
    expect(screen.queryAllByTestId("list-reviewed-check")).toHaveLength(0);

    // Open 30s Blitz Drawer from NVDA (covered queue: NVDA, AMD, LLY; skips uncovered PLTR)
    fireEvent.click(within(rowByTicker("NVDA")).getByTestId("list-row-30s-btn"));
    const drawer = await screen.findByTestId("instant-brief-drawer");
    const stepper = within(drawer).getByTestId("instant-brief-stepper");

    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(stepper).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "1 / 3",
    );
    expect(within(stepper).getByTestId("instant-brief-mark-reviewed")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Press R -> marks NVDA reviewed in HKT localStorage, auto-advances to AMD, and renders ✓ on NVDA row
    fireEvent.keyDown(document, { key: "r" });

    await waitFor(() => {
      expect(within(drawer).getByRole("heading", { name: "AMD" })).toBeInTheDocument();
    });
    expect(within(stepper).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "2 / 3",
    );
    expect(stepper).toHaveTextContent("Reviewed 1/3");
    expect(
      JSON.parse(window.localStorage.getItem(expectedStorageKey) ?? "[]"),
    ).toEqual(["NVDA"]);

    const nvdaCheck = within(rowByTicker("NVDA")).getByTestId("list-reviewed-check");
    expect(nvdaCheck).toHaveTextContent("✓");
    expect(nvdaCheck).toHaveAttribute("title", "Reviewed today");
    expect(
      within(rowByTicker("AMD")).queryByTestId("list-reviewed-check"),
    ).not.toBeInTheDocument();

    // Press R on AMD -> marks AMD reviewed, skips uncovered PLTR, and auto-advances to LLY (3 / 3)
    fireEvent.keyDown(document, { key: "R" });

    await waitFor(() => {
      expect(within(drawer).getByRole("heading", { name: "LLY" })).toBeInTheDocument();
    });
    expect(within(stepper).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "3 / 3",
    );
    expect(stepper).toHaveTextContent("Reviewed 2/3");
    expect(
      JSON.parse(window.localStorage.getItem(expectedStorageKey) ?? "[]"),
    ).toEqual(["NVDA", "AMD"]);

    const amdCheck = within(rowByTicker("AMD")).getByTestId("list-reviewed-check");
    expect(amdCheck).toHaveTextContent("✓");
    expect(amdCheck).toHaveAttribute("title", "Reviewed today");
    expect(
      within(rowByTicker("PLTR")).queryByTestId("list-reviewed-check"),
    ).not.toBeInTheDocument();

    // Clicking Mark Reviewed on final stock (LLY) updates localStorage & badge without closing drawer
    fireEvent.click(within(stepper).getByTestId("instant-brief-mark-reviewed"));
    expect(stepper).toHaveTextContent("Reviewed 3/3");
    expect(
      JSON.parse(window.localStorage.getItem(expectedStorageKey) ?? "[]"),
    ).toEqual(["NVDA", "AMD", "LLY"]);
    expect(
      within(rowByTicker("LLY")).getByTestId("list-reviewed-check"),
    ).toHaveTextContent("✓");

    // Close drawer -> all 3 reviewed badges remain visible on /list
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });
    expect(screen.getAllByTestId("list-reviewed-check")).toHaveLength(3);
  });

  it("renders Conflicting-Sector Empty-State Guard with Clear sector filter when Setups + sector returns 0 rows (Track 22A)", async () => {
    await setupTrack21BBoard();

    const getVisibleTickers = () =>
      screen
        .queryAllByTestId("list-quote-row")
        .map((el) => el.getAttribute("data-ticker"));

    // Activate Setups quick filter -> 3 setup rows visible (NVDA, AMD, LLY); Cloud & Software (PLTR) has 0 setups
    const setupsToggle = screen.getByTestId("list-setups-only-toggle");
    fireEvent.click(setupsToggle);
    expect(setupsToggle).toHaveAttribute("aria-pressed", "true");
    expect(getVisibleTickers()).toEqual(["NVDA", "AMD", "LLY"]);

    // Filter by conflicting sector "Cloud & Software" -> 0 rows + empty-state guard
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    const cloudSectorBtn = within(sectorGroup).getByRole("button", {
      name: "Cloud & Software",
    });
    fireEvent.click(cloudSectorBtn);

    expect(getVisibleTickers()).toEqual([]);
    expect(
      screen.getByText("No active setups in Cloud & Software right now."),
    ).toBeInTheDocument();

    const clearSectorBtn = screen.getByTestId("list-clear-sector-btn");
    expect(clearSectorBtn).toHaveTextContent("Clear sector filter");
    const showAllBtn = screen.getByRole("button", { name: "Show all stocks" });
    expect(showAllBtn).toBeInTheDocument();

    // Clicking Clear sector filter clears only the sector filter, keeping Setups active and revealing the 3 setups
    fireEvent.click(clearSectorBtn);

    expect(screen.queryByTestId("list-clear-sector-btn")).not.toBeInTheDocument();
    expect(setupsToggle).toHaveAttribute("aria-pressed", "true");
    expect(
      within(sectorGroup).getByRole("button", { name: "All sectors" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(getVisibleTickers()).toEqual(["NVDA", "AMD", "LLY"]);

    // Re-enter conflicting empty state and verify Show all stocks clears all filters
    fireEvent.click(cloudSectorBtn);
    expect(screen.getByTestId("list-clear-sector-btn")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all stocks" }));
    expect(setupsToggle).toHaveAttribute("aria-pressed", "false");
    expect(getVisibleTickers()).toEqual(["NVDA", "AMD", "PLTR", "LLY"]);
  });
});

describe("ListBoard 2-Row Quick-Compare Selection (Track 30B)", () => {
  it("selects NVDA and MSFT into the solid opaque floating compare bar, swaps order, shifts on a 3rd ticker, clears cleanly, and handles Escape without conflict", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.8,
          change_1w_pct: 4.9,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 1.4,
          change_1w_pct: 2.3,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.1,
          change_1w_pct: -2.4,
          volume: 4_100_000,
          error: null,
        },
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 94.0,
          change_1d_pct: 0.6,
          change_1w_pct: 1.2,
          volume: 52_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "NVDA",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Orders",
      key_risk: "Supply",
      confidence: 0.88,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", confidence: 0.91 }),
        makeCard({ id: 2, ticker: "MSFT", signal: "BULLISH", confidence: 0.85 }),
        makeCard({ id: 3, ticker: "LLY", signal: "BEARISH", confidence: 0.84 }),
      ],
      total: 3,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const nvdaCompareBtn = await screen.findByTestId("list-compare-select-NVDA");
    const msftCompareBtn = screen.getByTestId("list-compare-select-MSFT");
    const llyCompareBtn = screen.getByTestId("list-compare-select-LLY");
    const pltrCompareBtn = screen.getByTestId("list-compare-select-PLTR");

    // Zero clutter at rest: floating bar does not render until a stock is selected
    expect(screen.queryByTestId("list-compare-floating-bar")).not.toBeInTheDocument();
    expect(nvdaCompareBtn).toHaveAttribute("aria-pressed", "false");
    expect(nvdaCompareBtn).toHaveAttribute("aria-label", "Select NVDA to compare");
    expect(pltrCompareBtn).toHaveAttribute("aria-label", "Select PLTR to compare");

    // 1. Clicking NVDA opens the 100% solid opaque floating bar prompting to pick 1 more stock
    fireEvent.click(nvdaCompareBtn);
    expect(nvdaCompareBtn).toHaveAttribute("aria-pressed", "true");
    expect(nvdaCompareBtn.className).toContain("border-[var(--al-gold)]");
    expect(nvdaCompareBtn.className).toContain("bg-[var(--al-gold-container)]");
    expect(nvdaCompareBtn.className).toContain("text-[var(--al-gold)]");

    const floatingBar = screen.getByTestId("list-compare-floating-bar");
    expect(floatingBar.className).toContain("bg-white");
    expect(floatingBar.className).toContain("dark:bg-[#161e2e]");
    expect(floatingBar.className).toContain("bottom-16");
    expect(floatingBar.className).toContain("sm:bottom-5");
    expect(floatingBar.className).toContain("max-w-[calc(100vw-1.5rem)]");
    expect(floatingBar.className).not.toContain("backdrop-blur");
    expect(floatingBar.className).not.toContain("al-glass");
    expect(floatingBar).toHaveTextContent(/Compare NVDA\s*·\s*pick 1 more stock/i);
    expect(within(floatingBar).queryByTestId("list-compare-launch-link")).not.toBeInTheDocument();
    expect(within(floatingBar).getByTestId("list-compare-clear-btn")).toBeInTheDocument();

    // 2. Clicking MSFT renders list-compare-launch-link pointing to /tickers?ticker=NVDA&compare=MSFT
    fireEvent.click(msftCompareBtn);
    expect(msftCompareBtn).toHaveAttribute("aria-pressed", "true");

    const launchLink = within(floatingBar).getByTestId("list-compare-launch-link");
    expect(launchLink).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
    expect(launchLink).toHaveTextContent("Compare NVDA vs MSFT →");
    expect(launchLink.className).toContain("al-gold-gradient");

    // 3. Clicking Swap reverses the pair to /tickers?ticker=MSFT&compare=NVDA
    fireEvent.click(within(floatingBar).getByTestId("list-compare-swap-btn"));
    expect(launchLink).toHaveAttribute("href", "/tickers?ticker=MSFT&compare=NVDA");
    expect(launchLink).toHaveTextContent("Compare MSFT vs NVDA →");

    // 4. Clicking a 3rd ticker (LLY) shifts [prev[1], next] -> [NVDA, LLY]
    fireEvent.click(llyCompareBtn);
    expect(msftCompareBtn).toHaveAttribute("aria-pressed", "false");
    expect(nvdaCompareBtn).toHaveAttribute("aria-pressed", "true");
    expect(llyCompareBtn).toHaveAttribute("aria-pressed", "true");
    expect(launchLink).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=LLY");
    expect(launchLink).toHaveTextContent("Compare NVDA vs LLY →");

    // 5. Clicking Clear dismisses the floating bar cleanly and resets selection state
    fireEvent.click(within(floatingBar).getByTestId("list-compare-clear-btn"));
    expect(screen.queryByTestId("list-compare-floating-bar")).not.toBeInTheDocument();
    expect(nvdaCompareBtn).toHaveAttribute("aria-pressed", "false");
    expect(llyCompareBtn).toHaveAttribute("aria-pressed", "false");

    // 6. Non-conflicting Escape: keyboard-focused row consumes Escape first, second Escape clears compare bar
    fireEvent.click(nvdaCompareBtn);
    expect(screen.getByTestId("list-compare-floating-bar")).toBeInTheDocument();

    const rows = screen.getAllByTestId("list-quote-row");
    for (const row of rows) {
      row.scrollIntoView = vi.fn();
    }
    fireEvent.keyDown(window, { key: "j" });
    expect(rows[0]).toHaveAttribute("data-keyboard-focused", "true");

    // First Escape clears keyboard focus without clearing compare selection
    fireEvent.keyDown(window, { key: "Escape" });
    expect(rows[0]).not.toHaveAttribute("data-keyboard-focused");
    expect(screen.getByTestId("list-compare-floating-bar")).toBeInTheDocument();

    // Second Escape clears compare selection cleanly
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("list-compare-floating-bar")).not.toBeInTheDocument();
    expect(nvdaCompareBtn).toHaveAttribute("aria-pressed", "false");
  });
});

describe("ListBoard 1-Click Watchlist Packet Export (.md) & Partial-Evidence Label (Track 32C)", () => {
  it("downloads a structured Markdown table (marketpulse-watchlist-us-*.md) for currently filtered watchlist rows, consensus signals, and setup cues, and flips to Exported", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.4,
          change_1w_pct: 5.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 162.0,
          change_1d_pct: -1.2,
          change_1w_pct: -2.5,
          volume: 28_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.4,
          change_1w_pct: -3.8,
          volume: 4_100_000,
          error: null,
        },
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 94.0,
          change_1d_pct: 0.6,
          change_1w_pct: 1.2,
          volume: 52_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 1,
      ticker: "NVDA",
      run_id: "run-1",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Orders",
      key_risk: "Supply",
      confidence: 0.88,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 5, confidence: 0.9 }),
        makeCard({ id: 2, ticker: "AMD", signal: "BULLISH", conviction: 4, confidence: 0.82 }),
        makeCard({ id: 3, ticker: "LLY", signal: "BEARISH", conviction: 4, confidence: 0.84 }),
      ],
      total: 3,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const exportBtn = await screen.findByTestId("list-export-packet-btn");
    await waitFor(() => expect(exportBtn).not.toBeDisabled());
    expect(exportBtn.className).toContain("al-chip-btn");
    expect(exportBtn).toHaveTextContent("Export (.md)");

    // Filter to Bullish + Commuter lens so only NVDA and AMD are visible (LLY and PLTR excluded)
    const quickGroup = screen.getByRole("group", { name: /quick desk intuition filters/i });
    fireEvent.click(within(quickGroup).getByRole("button", { name: /bullish/i }));

    const lensGroup = screen.getByRole("group", { name: /investor lens/i });
    fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));

    expect(
      screen.getAllByTestId("list-quote-row").map((el) => el.getAttribute("data-ticker")),
    ).toEqual(["NVDA", "AMD"]);

    let capturedBlob: Blob | null = null;
    let capturedFilename = "";
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:mock-watchlist-packet";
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
      vi.useFakeTimers();

      fireEvent.click(exportBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      expect(capturedFilename).toMatch(
        /^marketpulse-watchlist-us-\d{4}-\d{2}-\d{2}\.md$/,
      );
      expect(capturedBlob).not.toBeNull();

      // Immediately flips calmly to ✓ Exported and reverts after 2s
      expect(exportBtn).toHaveTextContent("✓ Exported");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(exportBtn).toHaveTextContent("✓ Exported");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(exportBtn).toHaveTextContent("Export (.md)");
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-watchlist-packet");
    } finally {
      vi.useRealTimers();
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
    }

    const markdown = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error ?? new Error("Failed to read Blob"));
      reader.readAsText(capturedBlob!);
    });
    expect(markdown).toContain("Market: US");
    expect(markdown).toContain("Lens: Commuter");
    expect(markdown).toContain("Total rows: 2 (of 4)");
    expect(markdown).toContain("Active setups: 2");
    expect(markdown).toContain(
      "| Ticker | Name | Sector | Price | 1D % | 1W % | Desk Consensus | Evidence | Setup Cue |",
    );
    expect(markdown).toContain(
      "| NVDA | NVIDIA | AI & Semiconductors | $196.40 | +2.4% | +5.1% | BULLISH (5.0/5) | 90% | High-evid trend |",
    );
    expect(markdown).toContain(
      "| AMD | AMD | AI & Semiconductors | $162.00 | -1.2% | -2.5% | BULLISH (4.0/5) | 82% | Pullback entry |",
    );
    expect(markdown).not.toContain("| LLY |");
    expect(markdown).not.toContain("| PLTR |");
  });

  it("replaces alarming insufficient evidence with accurate partial-evidence desk label on mixed boards while reserving insufficient evidence for zero grounded cards", () => {
    const now = new Date("2026-06-12T12:00:00Z");
    const groundedCard = (id: number, agentId: number): SignalCard => ({
      id,
      ticker: "0700.HK",
      run_id: `run-${id}`,
      agent_id: agentId,
      signal: "BULLISH",
      conviction: 4,
      one_line: "WeChat Video Accounts monetization and cloud AI accelerate operating leverage.",
      key_catalyst: "Mini-shop GMV expansion and domestic gaming releases drive margin growth.",
      key_risk: "Regulatory tightening or ad spend slowdown could cap earnings growth.",
      confidence: 0.86,
      signal_type: "FUNDAMENTAL_SHIFT",
      conviction_stated: true,
      validation_score: "2/2 claims verified",
      supply_chain_impact: [],
      sources: [
        {
          url: "https://www1.hkexnews.hk/tencent-q1.pdf",
          title: "Tencent Q1 Filing",
          domain: "hkexnews.hk",
        },
      ],
      numerical_claims: [
        { claim: "Ad revenue +20% YoY", verified: true, source: "HKEX" },
      ],
      sector_context: "HK Tech",
      created_at: "2026-06-12T10:00:00Z",
      status: "active",
    });

    const thinCard = (id: number, agentId: number): SignalCard => ({
      ...groundedCard(id, agentId),
      confidence: 0.49,
      sources: [],
      numerical_claims: [],
      validation_score: "Technical only",
    });

    // 3 grounded desks + 1 thin Technical-only desk -> "1 partial-evidence desk" (amber)
    const mixedOneThin = [
      groundedCard(1, 1),
      groundedCard(2, 2),
      groundedCard(3, 3),
      thinCard(4, 4),
    ];
    const mixedOneTrust = buildTickerTrustSummary(mixedOneThin, 4, now);
    expect(mixedOneTrust.state).toBe("insufficient_evidence");
    expect(resolveBoardTrustBadge(mixedOneTrust, mixedOneThin)).toEqual({
      label: "1 partial-evidence desk",
      variant: "amber",
      usableCount: 3,
      thinCount: 1,
    });

    // 2 grounded desks + 2 thin desks -> plural "2 partial-evidence desks" (amber)
    const mixedTwoThin = [
      groundedCard(1, 1),
      groundedCard(2, 2),
      thinCard(3, 3),
      thinCard(4, 4),
    ];
    const mixedTwoTrust = buildTickerTrustSummary(mixedTwoThin, 4, now);
    expect(resolveBoardTrustBadge(mixedTwoTrust, mixedTwoThin)).toEqual({
      label: "2 partial-evidence desks",
      variant: "amber",
      usableCount: 2,
      thinCount: 2,
    });

    // 0 grounded desks -> preserves "Insufficient evidence" (red)
    const allThin = [thinCard(1, 1), thinCard(2, 2)];
    const allThinTrust = buildTickerTrustSummary(allThin, 4, now);
    expect(resolveBoardTrustBadge(allThinTrust, allThin)).toEqual({
      label: "Insufficient evidence",
      variant: "red",
      usableCount: 0,
      thinCount: 2,
    });

    // 0 cards -> preserves "Insufficient evidence" (red)
    const emptyTrust = buildTickerTrustSummary([], 4, now);
    expect(resolveBoardTrustBadge(emptyTrust, [])).toEqual({
      label: "Insufficient evidence",
      variant: "red",
      usableCount: 0,
      thinCount: 0,
    });
  });
});

describe("Track 33B — TickerBoard HKEX currency formatting & PortfolioRiskAllocator", () => {
  it("formats HKD and .HK tickers with HK$ prefix while keeping $ for USD tickers in fmtMoney", () => {
    expect(fmtMoney(388.4, "HKD")).toBe("HK$388.40");
    expect(fmtMoney(388.4, "0700.HK")).toBe("HK$388.40");
    expect(fmtMoney(341, "0700.HK")).toBe("HK$341.00");
    expect(fmtMoney(388.4, "HK$")).toBe("HK$388.40");
    expect(fmtMoney(196.4, "USD")).toBe("$196.40");
    expect(fmtMoney(196.4, "NVDA")).toBe("$196.40");
    expect(fmtMoney(196.4)).toBe("$196.40");
    expect(fmtMoney(null, "0700.HK")).toBe("-");
    expect(fmtMoney(undefined, "NVDA")).toBe("-");
  });

  it("computes US multi-stock allocation within 5% heat cap and auto-scales when 6 setups × 1% exceed 5%", () => {
    // 2 setups (NVDA + MSFT) at 1% risk each on $25,000 -> 2.0% heat (no scaling)
    const twoStock = computePortfolioAllocation({
      market: "us",
      accountSize: 25_000,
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
        {
          ticker: "MSFT",
          name: "Microsoft",
          signal: "BULLISH",
          spot: 450,
          stop: 425,
          stopBasis: "50d SMA",
        },
      ],
    });

    expect(twoStock.wasHeatScaled).toBe(false);
    expect(twoStock.effectiveRiskPerTradePct).toBe(1);
    expect(twoStock.sizedCount).toBe(2);
    expect(twoStock.rows[0].shares).toBe(25);
    expect(twoStock.rows[0].notional).toBe(5_000);
    expect(twoStock.rows[0].maxRisk).toBe(250);
    expect(twoStock.rows[1].shares).toBe(10);
    expect(twoStock.rows[1].notional).toBe(4_500);
    expect(twoStock.rows[1].maxRisk).toBe(250);
    expect(twoStock.totalDeployed).toBe(9_500);
    expect(twoStock.combinedRiskDollars).toBe(500);
    expect(twoStock.combinedHeatPct).toBe(2);

    // 6 directional setups × 1% = 6% > 5% Sleep-Well ceiling -> auto-scales strictly under 5.0%
    // (on $100,000 cash so risk-budget scaling governs without hitting cash cap)
    const sixSetups = computePortfolioAllocation({
      market: "us",
      accountSize: 100_000,
      riskPerTradePct: 1,
      candidates: [
        { ticker: "NVDA", signal: "BULLISH", spot: 200, stop: 185, stopBasis: "Support" },
        { ticker: "MSFT", signal: "BULLISH", spot: 450, stop: 415, stopBasis: "Support" },
        { ticker: "AAPL", signal: "BULLISH", spot: 220, stop: 200, stopBasis: "Support" },
        { ticker: "AMZN", signal: "BULLISH", spot: 210, stop: 192, stopBasis: "Support" },
        { ticker: "META", signal: "BULLISH", spot: 600, stop: 550, stopBasis: "Support" },
        { ticker: "LLY", signal: "BEARISH", spot: 780, stop: 830, stopBasis: "Resistance" },
      ],
    });

    expect(sixSetups.wasHeatScaled).toBe(true);
    expect(sixSetups.rawCombinedHeatPct).toBe(6);
    expect(sixSetups.effectiveRiskPerTradePct).toBeCloseTo(0.83, 2);
    expect(sixSetups.sizedCount).toBe(6);
    expect(sixSetups.combinedHeatPct).toBeLessThanOrEqual(5);
    expect(sixSetups.combinedRiskDollars).toBeLessThanOrEqual(5_000);
    expect(sixSetups.totalDeployed).toBeLessThanOrEqual(100_000);
    // Bearish row uses Short / Hedge geometry (stop > spot): floor(833.33 / 50) = 16
    const llyRow = sixSetups.rows.find((r) => r.ticker === "LLY");
    expect(llyRow?.side).toBe("SHORT");
    expect(llyRow?.riskPerShare).toBe(50);
    expect(llyRow?.shares).toBe(16);
    expect(llyRow?.isCapitalCapped).toBe(false);

    // Tight stops on $50,000 cash: water-filling cash cap prevents exceeding 100% cash
    const cashCapped = computePortfolioAllocation({
      market: "us",
      accountSize: 50_000,
      riskPerTradePct: 1,
      candidates: [
        { ticker: "NVDA", signal: "BULLISH", spot: 200, stop: 190, stopBasis: "Support" },
        { ticker: "MSFT", signal: "BULLISH", spot: 450, stop: 430, stopBasis: "Support" },
        { ticker: "AAPL", signal: "BULLISH", spot: 220, stop: 210, stopBasis: "Support" },
        { ticker: "AMZN", signal: "BULLISH", spot: 210, stop: 200, stopBasis: "Support" },
        { ticker: "META", signal: "BULLISH", spot: 600, stop: 575, stopBasis: "Support" },
        { ticker: "LLY", signal: "BEARISH", spot: 780, stop: 805, stopBasis: "Resistance" },
      ],
    });

    expect(cashCapped.wasHeatScaled).toBe(true);
    expect(cashCapped.totalDeployed).toBeLessThanOrEqual(50_000);
    expect(cashCapped.combinedHeatPct).toBeLessThanOrEqual(5);
    const cappedLly = cashCapped.rows.find((r) => r.ticker === "LLY");
    expect(cappedLly?.isCapitalCapped).toBe(true);
    expect(cappedLly?.shares).toBe(10);
  });

  it("floors HKEX positions to authentic board lots (0700.HK 100, 9988.HK 100, 1299.HK 200) and flags Below 1 lot when budget < 1 lot risk", () => {
    const hkSized = computePortfolioAllocation({
      market: "hk",
      accountSize: 250_000,
      riskPerTradePct: 1, // HK$2,500 budget per trade
      candidates: [
        {
          ticker: "0700.HK",
          name: "Tencent 騰訊",
          signal: "BULLISH",
          spot: 388.4,
          stop: 368.4, // risk/sh = 20 -> 1 lot (100 sh) risks HK$2,000 -> 1 lot
          stopBasis: "Support",
        },
        {
          ticker: "9988.HK",
          name: "Alibaba 阿里巴巴",
          signal: "BULLISH",
          spot: 112,
          stop: 104, // risk/sh = 8 -> raw 312 sh -> 3 lots (300 sh), risks HK$2,400
          stopBasis: "50d SMA",
        },
        {
          ticker: "1299.HK",
          name: "AIA 友邦",
          signal: "BULLISH",
          spot: 64,
          stop: 56, // lot=200, risk/sh = 8 -> raw 312 sh -> 1 lot (200 sh), risks HK$1,600
          stopBasis: "Support",
        },
      ],
    });

    expect(hkSized.currencyPrefix).toBe("HK$");
    expect(hkSized.wasHeatScaled).toBe(false);
    expect(hkSized.sizedCount).toBe(3);

    const tencent = hkSized.rows.find((r) => r.ticker === "0700.HK")!;
    expect(tencent.boardLotSize).toBe(100);
    expect(tencent.lots).toBe(1);
    expect(tencent.shares).toBe(100);
    expect(tencent.notional).toBe(38_840);
    expect(tencent.maxRisk).toBe(2_000);

    const alibaba = hkSized.rows.find((r) => r.ticker === "9988.HK")!;
    expect(alibaba.boardLotSize).toBe(100);
    expect(alibaba.lots).toBe(3);
    expect(alibaba.shares).toBe(300);
    expect(alibaba.notional).toBe(33_600);
    expect(alibaba.maxRisk).toBe(2_400);

    const aia = hkSized.rows.find((r) => r.ticker === "1299.HK")!;
    expect(aia.boardLotSize).toBe(200);
    expect(aia.lots).toBe(1);
    expect(aia.shares).toBe(200);
    expect(aia.notional).toBe(12_800);
    expect(aia.maxRisk).toBe(1_600);

    // Order ticket includes authentic lot counts and disclaimer
    const ticket = buildPortfolioOrderTicketText(hkSized, new Date("2026-06-12T00:00:00Z"));
    expect(ticket).toContain("HKEX (2026-06-12)");
    expect(ticket).toContain("100 sh (1 lot)");
    expect(ticket).toContain("300 sh (3 lots)");
    expect(ticket).toContain("200 sh (1 lot)");
    expect(ticket).toContain("not financial advice");

    // Below 1 lot warning when 1-lot risk (100 * 30 = HK$3,000) exceeds HK$1,000 budget (1% of HK$100k)
    const smallHk = computePortfolioAllocation({
      market: "hk",
      accountSize: 100_000,
      riskPerTradePct: 1,
      candidates: [
        {
          ticker: "0700.HK",
          name: "Tencent 騰訊",
          signal: "BULLISH",
          spot: 388.4,
          stop: 358.4,
          stopBasis: "Support",
        },
        {
          ticker: "0005.HK",
          name: "HSBC 滙豐",
          signal: "BULLISH",
          spot: 72,
          stop: null, // missing stop -> never invented!
        },
      ],
    });

    expect(smallHk.belowOneLotCount).toBe(1);
    expect(smallHk.missingLevelsCount).toBe(1);
    expect(smallHk.sizedCount).toBe(0);
    expect(smallHk.rows[0].status).toBe("below_one_lot");
    expect(smallHk.rows[0].lots).toBe(0);
    expect(smallHk.rows[0].shares).toBe(0);
    expect(smallHk.rows[0].oneLotCost).toBe(38_840);
    expect(smallHk.rows[0].oneLotRisk).toBe(3_000);
    expect(smallHk.rows[1].status).toBe("missing_levels");
    expect(smallHk.rows[1].stop).toBeNull();
  });

  it("renders HKEX Below 1 lot & Run desk for stop cues cleanly in PortfolioRiskAllocator", () => {
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 100_000, riskPct: 1 }),
    );
    const hkRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 88,
        leadCardId: 700,
        cards: [
          {
            id: 700,
            ticker: "0700.HK",
            run_id: "r-700",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 4,
            one_line: "Gaming momentum.",
            key_catalyst: "New launches",
            key_risk: "Support at HK$358.40",
            confidence: 0.88,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
            technical_snapshot: [{ ticker: "0700.HK", support_level: 358.4 }],
            created_at: "2026-06-12T08:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "0005.HK",
        name: "HSBC 滙豐",
        signal: "BULLISH",
        conviction: 3,
        confidencePct: 76,
        leadCardId: null,
        cards: [],
        quotePrice: 72,
      },
    ];

    render(<PortfolioRiskAllocator rows={hkRows} market="hk" />);

    const desktop = screen.getByTestId("allocator-desktop-table");
    expect(within(desktop).getByTestId("allocator-row-0700.HK")).toHaveTextContent(
      "Below 1 lot (min HK$38,840)",
    );
    expect(within(desktop).getByTestId("allocator-row-0005.HK")).toHaveTextContent(
      "Run desk for stop",
    );
  });

  it("integrates with ListBoard: lazily hydrates lead cards on open, displays sized setups & combined heat, copies ticket, and closes cleanly", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 200,
          change_1d_pct: 2.2,
          change_1w_pct: 4.5,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 450,
          change_1d_pct: 1.1,
          change_1w_pct: 2.0,
          volume: 21_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 220,
          change_1d_pct: 0.2,
          change_1w_pct: 0.4,
          volume: 30_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 101,
      ticker: "NVDA",
      run_id: "run-101",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Orders",
      key_risk: "Macro slowdown",
      confidence: 0.88,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-12T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    // List endpoint returns lightweight summary cards WITHOUT price_snapshot / technical_snapshot
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 101, ticker: "NVDA", signal: "BULLISH", confidence: 0.91 }),
        makeCard({ id: 102, ticker: "MSFT", signal: "BULLISH", confidence: 0.85 }),
        makeCard({ id: 103, ticker: "AAPL", signal: "NEUTRAL", confidence: 0.78 }),
      ],
      total: 3,
      page: 1,
      page_size: 100,
    });

    vi.mocked(api.fetchSignalCard).mockImplementation(async (cardId: number) => {
      if (cardId === 101) {
        return makeCard({
          id: 101,
          ticker: "NVDA",
          signal: "BULLISH",
          price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
          technical_snapshot: [{ ticker: "NVDA", support_level: 190, sma_50: 185 }],
        });
      }
      if (cardId === 102) {
        return makeCard({
          id: 102,
          ticker: "MSFT",
          signal: "BULLISH",
          price_snapshot: [{ ticker: "MSFT", price: 450, currency: "USD" }],
          technical_snapshot: [{ ticker: "MSFT", support_level: 425 }],
        });
      }
      return makeCard({
        id: 103,
        ticker: "AAPL",
        signal: "NEUTRAL",
        price_snapshot: [{ ticker: "AAPL", price: 220, currency: "USD" }],
        technical_snapshot: [{ ticker: "AAPL", support_level: 205 }],
      });
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const openBtn = await screen.findByTestId("list-open-allocator-btn");
    await waitFor(() => expect(openBtn).not.toBeDisabled());
    expect(openBtn.className).toContain("al-chip-btn");
    expect(openBtn).toHaveTextContent("Size Top Setups");

    // Lazy hydration guard: panel is closed initially and fetchSignalCard has NOT been called
    expect(screen.queryByTestId("portfolio-risk-allocator")).not.toBeInTheDocument();
    expect(api.fetchSignalCard).not.toHaveBeenCalled();

    // Open PortfolioRiskAllocator -> lazily fetches lead cards for directional setups (101, 102)
    fireEvent.click(openBtn);
    const allocator = await screen.findByTestId("portfolio-risk-allocator");
    expect(allocator).toBeInTheDocument();

    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(101);
      expect(api.fetchSignalCard).toHaveBeenCalledWith(102);
    });

    const desktopTable = within(allocator).getByTestId("allocator-desktop-table");
    await waitFor(() => {
      expect(within(desktopTable).getByTestId("allocator-row-NVDA")).toHaveTextContent(
        "25 sh",
      );
      expect(within(desktopTable).getByTestId("allocator-row-MSFT")).toHaveTextContent(
        "10 sh",
      );
    });

    // Ticker links directly to #trade-discipline-planner
    const nvdaLink = within(
      within(desktopTable).getByTestId("allocator-row-NVDA"),
    ).getByRole("link");
    expect(nvdaLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA#trade-discipline-planner",
    );

    // Combined Heat KPI displays 2.00% / 5.0% cap and -$500
    const heatKpi = within(allocator).getByTestId("allocator-kpi-heat");
    expect(heatKpi).toHaveTextContent("2.00%");
    expect(heatKpi).toHaveTextContent("/ 5.0% cap");
    expect(heatKpi).toHaveTextContent("-$500");

    // Copy Order Ticket copies text and flips to ✓ Copied ticket
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      const copyBtn = within(allocator).getByTestId("allocator-copy-ticket-btn");
      expect(copyBtn).toHaveTextContent("Copy Order Ticket");
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied ticket");
      });

      const copiedText = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedText).toContain("MARKETPULSE PORTFOLIO ORDER TICKET — US");
      expect(copiedText).toContain("| NVDA | LONG | $200.00 | $190.00 (Support) | 25 sh |");
      expect(copiedText).toContain("| MSFT | LONG | $450.00 | $425.00 (Support) | 10 sh |");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }

    // Close cleanly via close button
    fireEvent.click(within(allocator).getByTestId("allocator-close-btn"));
    expect(screen.queryByTestId("portfolio-risk-allocator")).not.toBeInTheDocument();
  });

  it("keeps 0700.HK spot (HK$341.00) coherent with newest hydrated Card #31 stop (HK$334.40 / HK$376.66) instead of mixing older quotePrice HK$388.40", async () => {
    const api = await import("@/lib/api");

    const baseCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 13,
      ticker: "0700.HK",
      run_id: "run-old",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "Tencent checks.",
      key_catalyst: "WeChat Video Accounts monetization.",
      key_risk: "Macro ad softness.",
      confidence: 0.9,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-06-10T10:00:00Z",
      status: "active",
      ...overrides,
    });

    // Older Card #13 (June 10, higher conviction, so leadCardId=13) vs newer summary Card #31
    // (June 15, >10m newer, summary payload omits snapshots and only mentions 50-day SMA HK$376.66)
    // alongside a stale/divergent watchlist feed quotePrice HK$388.40.
    const olderCard13 = baseCard({
      id: 13,
      run_id: "run-13",
      created_at: "2026-06-10T10:00:00Z",
      numerical_claims: [
        {
          claim: "0700.HK spot price HK$388.40 above 50-day SMA HK$374.20",
          verified: true,
          source: "Market",
        },
      ],
    });
    const summaryCard31 = baseCard({
      id: 31,
      run_id: "run-31",
      agent_id: 2,
      conviction: 4,
      created_at: "2026-06-15T10:00:00Z",
      numerical_claims: [
        {
          claim: "0700.HK below 50-day SMA HK$376.66",
          verified: true,
          source: "Market",
        },
      ],
    });

    const hydratedCard31: SignalCard = {
      ...summaryCard31,
      price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          support_level: 334.4,
          resistance_level: 359.2,
          sma_50: 376.66,
        },
      ],
    };

    const hkRow: AllocatorWatchlistRow = {
      ticker: "0700.HK",
      name: "Tencent 騰訊",
      signal: "BULLISH",
      conviction: 4,
      confidencePct: 86,
      leadCardId: 13,
      quotePrice: 388.4,
      cards: [olderCard13, summaryCard31],
    };

    // 1. 10m newer-run hydration rule picks Card #31 over older Card #13
    expect(selectAllocatorHydrationCardId(hkRow)).toBe(31);

    // 2. Direct coherence check: hydrated Card #31 supplies BOTH spot (HK$341.00) and stop (HK$334.40),
    //    never overridden by divergent quotePrice HK$388.40
    expect(extractAllocatorRowLevels(hkRow, hydratedCard31)).toEqual({
      spot: 341,
      stop: 334.4,
      stopBasis: "Support",
    });

    // 3. Bearish setup with SMA50 HK$376.66 (no resistance) also stays anchored to Card #31 spot HK$341.00
    const bearishSmaOnlyCard31: SignalCard = {
      ...summaryCard31,
      signal: "BEARISH",
      price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          sma_50: 376.66,
        },
      ],
    };
    expect(
      extractAllocatorRowLevels(
        { ...hkRow, signal: "BEARISH" },
        bearishSmaOnlyCard31,
      ),
    ).toEqual({
      spot: 341,
      stop: 376.66,
      stopBasis: "50d SMA",
    });

    // 4. Component integration: PortfolioRiskAllocator hydrates Card #31 (even though summaryCard31
    //    mentions SMA50 HK$376.66 and quotePrice is HK$388.40) and renders HK$341.00 / HK$334.40 cleanly
    vi.mocked(api.fetchSignalCard).mockImplementation(async (cardId: number) => {
      if (cardId === 31) return hydratedCard31;
      return olderCard13;
    });

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 250_000, riskPct: 1 }),
    );

    render(<PortfolioRiskAllocator rows={[hkRow]} market="hk" />);

    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(31);
    });
    expect(api.fetchSignalCard).not.toHaveBeenCalledWith(13);

    const desktop = screen.getByTestId("allocator-desktop-table");
    const row0700 = within(desktop).getByTestId("allocator-row-0700.HK");
    await waitFor(() => {
      expect(row0700).toHaveTextContent("HK$341.00");
      expect(row0700).toHaveTextContent("HK$334.40");
      expect(row0700).toHaveTextContent("Support");
    });
    expect(row0700).not.toHaveTextContent("HK$388.40");
    expect(row0700).not.toHaveTextContent("HK$376.66");
  });

  it("toggles Overnight Gap Stress Test (0% -> -3% Gap Shock -> -5% Tail Shock), updates Stressed Heat KPI & ceiling highlight, and includes stress drawdown in Copy Order Ticket", async () => {
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 250_000, riskPct: 2 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "2");

    // 2 US setups at 2%/trade on $25,000 ($500 risk budget each):
    // - NVDA: spot $200, stop $190 -> risk/sh $10 -> 50 sh ($10,000 notional), planned risk $500 (2.00%)
    // - MSFT: spot $450, stop $425 -> risk/sh $25 -> 20 sh ($9,000 notional), planned risk $500 (2.00%)
    // Total planned: $1,000 (4.00% heat, within 5.0% ceiling), $19,000 deployed.
    // Under -3% Gap Shock: slippage = $19,000 * 3% = $570 -> stressed loss = $1,570 (6.28% > 5.0% cap -> amber breach, +2.28% slippage)
    // Under -5% Tail Shock: slippage = $19,000 * 5% = $950 -> stressed loss = $1,950 (7.80% >= 7.5% -> crimson breach, +3.80% slippage)
    const usRows: AllocatorWatchlistRow[] = [
      {
        ticker: "NVDA",
        name: "NVIDIA",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 901,
        cards: [
          {
            id: 901,
            ticker: "NVDA",
            run_id: "run-901",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "AI demand.",
            key_catalyst: "Blackwell",
            key_risk: "Support $190",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
            technical_snapshot: [{ ticker: "NVDA", support_level: 190 }],
            created_at: "2026-06-15T10:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "MSFT",
        name: "Microsoft",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 86,
        leadCardId: 902,
        cards: [
          {
            id: 902,
            ticker: "MSFT",
            run_id: "run-902",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 4,
            one_line: "Azure growth.",
            key_catalyst: "Cloud",
            key_risk: "Support $425",
            confidence: 0.86,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "MSFT", price: 450, currency: "USD" }],
            technical_snapshot: [{ ticker: "MSFT", support_level: 425 }],
            created_at: "2026-06-15T10:00:00Z",
            status: "active",
          },
        ],
      },
    ];

    // Pure helper verification for both US and HKEX currencies
    const baseAlloc = computePortfolioAllocation({
      market: "us",
      accountSize: 25_000,
      riskPerTradePct: 2,
      candidates: [
        { ticker: "NVDA", signal: "BULLISH", spot: 200, stop: 190, stopBasis: "Support" },
        { ticker: "MSFT", signal: "BULLISH", spot: 450, stop: 425, stopBasis: "Support" },
      ],
    });
    const stress3 = computePortfolioStressMetrics(baseAlloc, 3);
    expect(stress3.stressedLossDollars).toBe(1_570);
    expect(stress3.totalGapSlippageDollars).toBe(570);
    expect(stress3.stressedHeatPct).toBe(6.28);
    expect(stress3.slippageHeatDeltaPct).toBe(2.28);
    expect(stress3.breachesCeiling).toBe(true);
    expect(stress3.severity).toBe("amber");

    const stress5 = computePortfolioStressMetrics(baseAlloc, 5);
    expect(stress5.stressedLossDollars).toBe(1_950);
    expect(stress5.totalGapSlippageDollars).toBe(950);
    expect(stress5.stressedHeatPct).toBe(7.8);
    expect(stress5.slippageHeatDeltaPct).toBe(3.8);
    expect(stress5.breachesCeiling).toBe(true);
    expect(stress5.severity).toBe("crimson");

    // Non-breaching stress test (1% risk -> 2.00% planned + 1.14% gap = 3.14% <= 5.0% -> within_cap, NO breach highlight)
    const safeAlloc = computePortfolioAllocation({
      market: "us",
      accountSize: 25_000,
      riskPerTradePct: 1,
      candidates: [
        { ticker: "NVDA", signal: "BULLISH", spot: 200, stop: 190, stopBasis: "Support" },
        { ticker: "MSFT", signal: "BULLISH", spot: 450, stop: 425, stopBasis: "Support" },
      ],
    });
    const safeStress3 = computePortfolioStressMetrics(safeAlloc, 3);
    expect(safeStress3.stressedHeatPct).toBe(3.14);
    expect(safeStress3.breachesCeiling).toBe(false);
    expect(safeStress3.severity).toBe("within_cap");

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      render(<PortfolioRiskAllocator rows={usRows} market="us" />);

      const toggle = screen.getByTestId("allocator-stress-toggle");
      const btn0 = within(toggle).getByTestId("allocator-stress-0");
      const btn3 = within(toggle).getByTestId("allocator-stress-3");
      const btn5 = within(toggle).getByTestId("allocator-stress-5");

      expect(btn0).toHaveAttribute("aria-pressed", "true");
      expect(btn0).toHaveTextContent("Normal Stops (0%)");
      expect(btn3).toHaveTextContent("-3% Gap Shock");
      expect(btn5).toHaveTextContent("-5% Tail Shock");

      const heatKpi = screen.getByTestId("allocator-kpi-heat");
      expect(heatKpi).toHaveTextContent("Combined Heat");
      expect(heatKpi).toHaveTextContent("4.00%");
      expect(heatKpi).toHaveTextContent("-$1,000");
      expect(heatKpi).toHaveAttribute("data-stress-breach", "false");

      // Normal 0% ticket omits Overnight Stress line
      fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
      await waitFor(() => expect(writeTextMock).toHaveBeenCalledTimes(1));
      expect(String(writeTextMock.mock.calls[0]?.[0])).not.toContain("Overnight Stress");

      // Switch to -3% Gap Shock -> 6.28% Stressed Heat, -$1,570, +2.28% slippage, amber breach
      fireEvent.click(btn3);
      expect(btn3).toHaveAttribute("aria-pressed", "true");
      expect(btn0).toHaveAttribute("aria-pressed", "false");
      expect(heatKpi).toHaveTextContent("Stressed Heat");
      expect(heatKpi).toHaveTextContent("6.28%");
      expect(heatKpi).toHaveTextContent("-$1,570");
      expect(heatKpi).toHaveTextContent("+2.28% gap slippage vs planned");
      expect(heatKpi).toHaveAttribute("data-stress-breach", "true");
      expect(heatKpi).toHaveAttribute("data-stress-severity", "amber");

      // Switch to -5% Tail Shock -> 7.80% Stressed Heat, -$1,950, +3.80% slippage, crimson breach
      fireEvent.click(btn5);
      expect(btn5).toHaveAttribute("aria-pressed", "true");
      expect(heatKpi).toHaveTextContent("Stressed Heat");
      expect(heatKpi).toHaveTextContent("7.80%");
      expect(heatKpi).toHaveTextContent("-$1,950");
      expect(heatKpi).toHaveTextContent("+3.80% gap slippage vs planned");
      expect(heatKpi).toHaveAttribute("data-stress-breach", "true");
      expect(heatKpi).toHaveAttribute("data-stress-severity", "crimson");

      // Copy Order Ticket under -5% Tail Shock includes Overnight Stress drawdown line
      fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
      await waitFor(() => expect(writeTextMock).toHaveBeenCalledTimes(2));
      const stressedTicket = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(stressedTicket).toContain(
        "Overnight Stress (-5% Tail Shock): Stressed Heat 7.80% (-$1,950 worst-case | +3.80% / +$950 gap slippage vs planned · BREACHES 5.0% Sleep-Well cap)",
      );

      // Lower risk to 0.5%/trade -> stressed heat stays within 5.0% cap -> calm within_cap (no breach highlight!)
      fireEvent.click(screen.getByTestId("allocator-risk-pct-0.5"));
      expect(heatKpi).toHaveAttribute("data-stress-breach", "false");
      expect(heatKpi).toHaveAttribute("data-stress-severity", "within_cap");
      expect(heatKpi).toHaveTextContent("Stressed Heat");

      // HKEX stress ticket check (HK$)
      const hkAlloc = computePortfolioAllocation({
        market: "hk",
        accountSize: 250_000,
        riskPerTradePct: 1,
        candidates: [
          {
            ticker: "0700.HK",
            name: "Tencent 騰訊",
            signal: "BULLISH",
            spot: 341.0,
            stop: 334.4,
            stopBasis: "Support",
          },
        ],
      });
      const hkStressedTicket = buildPortfolioOrderTicketText(
        hkAlloc,
        new Date("2026-06-15T00:00:00Z"),
        3,
      );
      expect(hkStressedTicket).toContain("Overnight Stress (-3% Gap Shock): Stressed Heat");
      expect(hkStressedTicket).toContain("-HK$");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });
});

describe("Track 36C — PortfolioRiskAllocator mobile unclipped layout & 1-click Arm Sized Stops", () => {
  it("renders HKEX KPI subtexts and stacked mobile Size / Notional / Risk rows without truncate clipping", () => {
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    // 0700.HK: spot 341, stop 334.4 -> risk/sh 6.6 -> 3 lots (300 sh), Notional HK$102,300, Risk -HK$1,980 (0.79%)
    // 9988.HK: spot 93.5, stop 86 -> risk/sh 7.5 -> 3 lots (300 sh), Notional HK$28,050, Risk -HK$2,250 (0.90%)
    // Total Deployed: HK$130,350 (52.1% cash · HK$119,650 free)
    const hkRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 3601,
        cards: [
          {
            id: 3601,
            ticker: "0700.HK",
            run_id: "run-3601",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "Gaming & ads solid.",
            key_catalyst: "Video accounts",
            key_risk: "Support HK$334.40",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
            technical_snapshot: [{ ticker: "0700.HK", support_level: 334.4 }],
            created_at: "2026-06-15T10:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "9988.HK",
        name: "Alibaba 阿里巴巴",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 84,
        leadCardId: 3602,
        cards: [
          {
            id: 3602,
            ticker: "9988.HK",
            run_id: "run-3602",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 4,
            one_line: "Cloud & buybacks.",
            key_catalyst: "Cloud AI",
            key_risk: "Support HK$86.00",
            confidence: 0.84,
            signal_type: "value",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "9988.HK", price: 93.5, currency: "HKD" }],
            technical_snapshot: [{ ticker: "9988.HK", support_level: 86.0 }],
            created_at: "2026-06-15T10:00:00Z",
            status: "active",
          },
        ],
      },
    ];

    render(<PortfolioRiskAllocator rows={hkRows} market="hk" />);

    // 1. All 4 KPI tiles allow natural wrapping with zero `truncate` clipping
    const deployedKpi = screen.getByTestId("allocator-kpi-deployed");
    const deployedSubtext = screen.getByTestId("allocator-kpi-deployed-subtext");
    expect(deployedSubtext).toHaveTextContent("52.1% cash · HK$119,650 free");
    expect(deployedSubtext.className).toContain("whitespace-normal");
    expect(deployedSubtext.className).toContain("break-words");
    expect(deployedSubtext.className).toContain("leading-snug");
    expect(deployedSubtext.className).not.toContain("truncate");

    for (const tileId of [
      "allocator-kpi-account",
      "allocator-kpi-deployed",
      "allocator-kpi-heat",
      "allocator-kpi-sized",
    ]) {
      const tile = screen.getByTestId(tileId);
      expect(tile.querySelectorAll(".truncate")).toHaveLength(0);
    }
    expect(deployedKpi).toHaveTextContent("HK$130,350");

    // 2. Mobile stacked card separates Shares/Lots, Notional, and Risk across 3 unclipped lines
    const mobileCards = screen.getByTestId("allocator-mobile-cards");
    const tencentMobile = within(mobileCards).getByTestId("allocator-mobile-row-0700.HK");
    expect(tencentMobile.querySelectorAll(".truncate")).toHaveLength(0);

    const sizeLine = within(tencentMobile).getByTestId("allocator-mobile-size-0700.HK");
    const notionalLine = within(tencentMobile).getByTestId("allocator-mobile-notional-0700.HK");
    const riskLine = within(tencentMobile).getByTestId("allocator-mobile-risk-0700.HK");

    expect(sizeLine).toHaveTextContent("300 sh (3 lots)");
    expect(sizeLine.className).not.toContain("truncate");
    expect(sizeLine.className).toContain("whitespace-normal");

    expect(notionalLine).toHaveTextContent("Notional HK$102,300");
    expect(notionalLine.className).not.toContain("truncate");
    expect(notionalLine.className).toContain("whitespace-normal");

    expect(riskLine).toHaveTextContent("Risk -HK$1,980 · 0.79%");
    expect(riskLine.className).not.toContain("truncate");
    expect(riskLine.className).toContain("whitespace-normal");

    // 3. Under -5% Tail Shock, slippage sublabel & stressed mobile risk line also wrap cleanly without truncate
    fireEvent.click(screen.getByTestId("allocator-stress-5"));
    const slippageSublabel = screen.getByTestId("allocator-heat-slippage-sublabel");
    expect(slippageSublabel.className).not.toContain("truncate");
    expect(slippageSublabel.className).toContain("whitespace-normal");
    expect(riskLine).toHaveTextContent("Stressed -HK$7,095 · 2.84%");
    expect(riskLine.className).not.toContain("truncate");
  });

  it("arms stops for all sized rows (LONG below + BEARISH SHORT above) with armedSpot coherence, syncs live to AppNav/MobileNav, and reacts when alerts are cleared", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_000,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 200,
          change_1d_pct: 1.0,
          change_1w_pct: 2.0,
          volume: 40_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 780,
          change_1d_pct: -1.0,
          change_1w_pct: -2.0,
          volume: 4_000_000,
          error: null,
        },
      ],
    });

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 100_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    const rows: AllocatorWatchlistRow[] = [
      {
        ticker: "NVDA",
        name: "NVIDIA",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 3611,
        cards: [
          {
            id: 3611,
            ticker: "NVDA",
            run_id: "run-3611",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "AI demand.",
            key_catalyst: "Blackwell",
            key_risk: "Support $190",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
            technical_snapshot: [{ ticker: "NVDA", support_level: 190 }],
            created_at: "2026-06-15T10:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "LLY",
        name: "Eli Lilly",
        signal: "BEARISH",
        conviction: 4,
        confidencePct: 86,
        leadCardId: 3612,
        cards: [
          {
            id: 3612,
            ticker: "LLY",
            run_id: "run-3612",
            agent_id: 1,
            signal: "BEARISH",
            conviction: 4,
            one_line: "Valuation resistance.",
            key_catalyst: "Pricing pressure",
            key_risk: "Resistance $830",
            confidence: 0.86,
            signal_type: "risk",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "LLY", price: 780, currency: "USD" }],
            technical_snapshot: [{ ticker: "LLY", resistance_level: 830 }],
            created_at: "2026-06-15T10:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "AAPL",
        name: "Apple",
        signal: "BULLISH",
        conviction: 3,
        confidencePct: 75,
        leadCardId: null,
        cards: [],
        quotePrice: 220, // Missing stop -> not eligible
      },
    ];

    render(
      <div>
        <AppNav />
        <MobileNav />
        <PortfolioRiskAllocator rows={rows} market="us" />
      </div>,
    );

    const armBtn = screen.getByTestId("allocator-arm-stops-btn");
    expect(armBtn.className).toContain("al-chip-btn");
    expect(armBtn).toHaveTextContent("Arm Sized Stops (2)");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("allocator-arm-stops-status")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-alerts-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mobile-nav-alerts-badge")).not.toBeInTheDocument();

    // 1-click Arm Sized Stops (2)
    fireEvent.click(armBtn);

    expect(armBtn).toHaveTextContent("Sized Stops Armed (2)");
    expect(armBtn).toHaveAttribute("data-armed", "true");
    expect(armBtn).toHaveAttribute("aria-pressed", "true");
    expect(armBtn.className).toContain("border-[var(--al-gold)]");
    expect(armBtn.className).toContain("bg-[#fef9eb]");
    expect(armBtn.className).toContain("dark:bg-[#241d0c]");

    const status = screen.getByTestId("allocator-arm-stops-status");
    expect(status).toHaveTextContent("Armed 2 stop alerts · synced to bell");

    // Verify localStorage payload & directional / armedSpot quote-coherence protection
    const storedRaw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    expect(storedRaw).not.toBeNull();
    const stored = JSON.parse(storedRaw ?? "[]") as LevelAlertRule[];
    expect(stored).toHaveLength(2);

    const nvdaStop = stored.find((rule) => rule.ticker === "NVDA");
    const llyStop = stored.find((rule) => rule.ticker === "LLY");
    expect(nvdaStop).toMatchObject({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    expect(llyStop).toMatchObject({
      id: "LLY:stop",
      ticker: "LLY",
      kind: "stop",
      price: 830,
      direction: "above",
      currencyPrefix: "$",
      armedSpot: 780,
    });

    // At live armed spots: ZERO false triggers (bearish short stop watches above $830)
    const atArmedSpot = evaluateLevelAlerts(
      stored,
      new Map([
        ["NVDA", 200],
        ["LLY", 780],
      ]),
    );
    expect(atArmedSpot.triggeredCount).toBe(0);
    expect(atArmedSpot.items.every((item) => item.status === "watching")).toBe(true);

    // Divergent >20% sandbox quotes stay calm watching with quoteDiverged=true
    const diverged = evaluateLevelAlerts(
      stored,
      new Map([
        ["NVDA", 140],
        ["LLY", 990],
      ]),
    );
    expect(diverged.triggeredCount).toBe(0);
    expect(diverged.items.every((item) => item.quoteDiverged)).toBe(true);

    // Genuine short stop breach within 20% ($835 >= $830) triggers accurately
    const shortStopHit = evaluateLevelAlerts(stored, new Map([["LLY", 835]]));
    expect(shortStopHit.items.find((item) => item.id === "LLY:stop")?.status).toBe(
      "triggered",
    );

    // Syncs live into AppNav & MobileNav alert count badges
    expect(screen.getByTestId("nav-alerts-badge")).toHaveTextContent("2");
    expect(screen.getByTestId("mobile-nav-alerts-badge")).toHaveTextContent("2");

    // Clearing via AppNav bell popover flips button cleanly back to Arm Sized Stops (2)
    fireEvent.click(screen.getByTestId("nav-alerts-bell"));
    const popover = screen.getByTestId("nav-alerts-popover");
    await waitFor(() => {
      expect(within(popover).getByText("≤ $190.00")).toBeInTheDocument();
      expect(within(popover).getByText("≥ $830.00")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTestId("nav-alerts-clear-all"));

    expect(armBtn).toHaveTextContent("Arm Sized Stops (2)");
    expect(armBtn).toHaveAttribute("data-armed", "false");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByTestId("allocator-arm-stops-status")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-alerts-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("mobile-nav-alerts-badge")).not.toBeInTheDocument();
  });

  it("omits Arm Sized Stops when 0 rows are sized, preserves pre-existing entry/target alerts on HKEX arm, and clears confirmation after 2.5s", () => {
    // 1. Omitted cleanly when eligibleCount === 0
    const unsizedRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0005.HK",
        name: "HSBC 滙豐",
        signal: "BULLISH",
        conviction: 3,
        confidencePct: 76,
        leadCardId: null,
        cards: [],
        quotePrice: 72,
      },
    ];
    const { rerender } = render(
      <PortfolioRiskAllocator rows={unsizedRows} market="hk" />,
    );
    expect(screen.queryByTestId("allocator-arm-stops-btn")).not.toBeInTheDocument();

    // 2. Pre-existing entry/target alerts for 0700.HK are preserved when arming sized stop
    act(() => {
      armTickerPlanAlerts({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 338,
        entryLabel: "Entry (20d SMA)",
        stopPrice: 325,
        targetPrice: 372,
        armedSpot: 341,
      });
    });

    vi.useFakeTimers();
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 25_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    const hkSizedRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 3621,
        cards: [
          {
            id: 3621,
            ticker: "0700.HK",
            run_id: "run-3621",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "Gaming momentum.",
            key_catalyst: "New launches",
            key_risk: "Support HK$334.40",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
            technical_snapshot: [{ ticker: "0700.HK", support_level: 334.4 }],
            created_at: "2026-06-15T10:00:00Z",
            status: "active",
          },
        ],
      },
    ];

    rerender(<PortfolioRiskAllocator rows={hkSizedRows} market="hk" />);

    const armBtn = screen.getByTestId("allocator-arm-stops-btn");
    // Prior stop was HK$325 != HK$334.40 so button invites arming the updated sized stop
    expect(armBtn).toHaveTextContent("Arm Sized Stops (1)");

    fireEvent.click(armBtn);
    expect(armBtn).toHaveTextContent("Sized Stops Armed (1)");
    expect(screen.getByTestId("allocator-arm-stops-status")).toHaveTextContent(
      "Armed 1 stop alert · synced to bell",
    );

    const stored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(stored).toHaveLength(3);
    expect(stored.find((r) => r.kind === "entry")?.price).toBe(338);
    expect(stored.find((r) => r.kind === "stop")).toMatchObject({
      price: 334.4,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 341,
    });
    expect(stored.find((r) => r.kind === "target")?.price).toBe(372);

    // Calm confirmation auto-clears after 2.5s while armed button state persists
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(screen.queryByTestId("allocator-arm-stops-status")).not.toBeInTheDocument();
    expect(armBtn).toHaveTextContent("Sized Stops Armed (1)");
  });

  it("renders inline amber earnings badge & header warning strictly for sized rows reporting within 14d while keeping distant/unsized rows clutter-free", async () => {
    const api = await import("@/lib/api");

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    const rows: AllocatorWatchlistRow[] = [
      {
        ticker: "NVDA",
        name: "NVIDIA",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 3801,
        cards: [
          {
            id: 3801,
            ticker: "NVDA",
            run_id: "run-3801",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "Blackwell demand strong.",
            key_catalyst: "Earnings guidance",
            key_risk: "Support $190",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
            technical_snapshot: [{ ticker: "NVDA", support_level: 190 }],
            created_at: "2026-12-20T10:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "MSFT",
        name: "Microsoft",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 86,
        leadCardId: 3802,
        cards: [
          {
            id: 3802,
            ticker: "MSFT",
            run_id: "run-3802",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 4,
            one_line: "Azure momentum steady.",
            key_catalyst: "Enterprise AI seats",
            key_risk: "Support $425",
            confidence: 0.86,
            signal_type: "fundamental",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "MSFT", price: 450, currency: "USD" }],
            technical_snapshot: [{ ticker: "MSFT", support_level: 425 }],
            created_at: "2026-12-20T10:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "AAPL",
        name: "Apple",
        signal: "BULLISH",
        conviction: 3,
        confidencePct: 78,
        leadCardId: null,
        cards: [],
        quotePrice: 225, // Missing stop -> unsized, should never show earnings clutter
      },
    ];

    const catalystItems: MarketCatalystItem[] = [
      {
        ticker: "NVDA",
        earnings_date: "2026-12-24",
        days_to_earnings: 4,
        is_earnings_estimate: false,
        eps_estimate_avg: 0.89,
        eps_estimate_low: 0.84,
        eps_estimate_high: 0.95,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
      {
        ticker: "MSFT",
        earnings_date: "2027-01-29",
        days_to_earnings: 40,
        is_earnings_estimate: true,
        eps_estimate_avg: 3.12,
        eps_estimate_low: 3.05,
        eps_estimate_high: 3.2,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "clear",
      },
      {
        ticker: "AAPL",
        earnings_date: "2026-12-23",
        days_to_earnings: 3,
        is_earnings_estimate: false,
        eps_estimate_avg: 2.35,
        eps_estimate_low: 2.28,
        eps_estimate_high: 2.42,
        revenue_estimate_avg: null,
        ex_dividend_date: null,
        dividend_date: null,
        days_to_dividend: null,
        event_risk_level: "imminent",
      },
    ];

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: catalystItems,
    });

    const view = render(<PortfolioRiskAllocator rows={rows} market="us" />);

    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledWith([
        "NVDA",
        "MSFT",
        "AAPL",
      ]);
    });

    // Imminent <=14d sized row (NVDA) renders compact amber badge in desktop & mobile views
    const nvdaBadge = await screen.findByTestId("allocator-earnings-badge-NVDA");
    expect(nvdaBadge).toHaveTextContent("Earnings in 4d");
    expect(nvdaBadge).toHaveAttribute(
      "title",
      "Earnings on 2026-12-24 — consider smaller size for overnight gap risk",
    );
    expect(nvdaBadge.className).toContain("bg-amber-50");
    expect(nvdaBadge.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaBadge.className).toContain("text-amber-900");

    const mobileCards = screen.getByTestId("allocator-mobile-cards");
    const nvdaMobileRow = within(mobileCards).getByTestId(
      "allocator-mobile-row-NVDA",
    );
    const nvdaMobileBadge = within(nvdaMobileRow).getByTestId(
      "allocator-mobile-earnings-badge-NVDA",
    );
    expect(nvdaMobileBadge).toHaveTextContent("Earnings in 4d");
    expect(nvdaMobileBadge).toHaveAttribute(
      "title",
      "Earnings on 2026-12-24 — consider smaller size for overnight gap risk",
    );
    expect(nvdaMobileRow.querySelectorAll(".truncate")).toHaveLength(0);

    // Header summary counts only sized rows reporting within 14d (NVDA = 1; AAPL is unsized)
    expect(
      screen.getByTestId("allocator-earnings-summary-badge"),
    ).toHaveTextContent("1 setup reports within 14d");

    // Distant (>14d) MSFT and unsized AAPL render zero earnings badge clutter
    expect(
      screen.queryByTestId("allocator-earnings-badge-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-mobile-earnings-badge-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-earnings-badge-AAPL"),
    ).not.toBeInTheDocument();

    // Empty catalyst payload renders zero badges and zero header warning
    view.unmount();
    clearPortfolioAllocatorCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [],
    });

    render(<PortfolioRiskAllocator rows={rows} market="us" />);
    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);
    });
    expect(
      screen.queryByTestId("allocator-earnings-badge-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-earnings-summary-badge"),
    ).not.toBeInTheDocument();
  });
});

describe("Track 39A — PortfolioRiskAllocator -> Personal Trade Journal loop & ListBoard toolbar pill", () => {
  it("logs sized US & HKEX setups into marketpulse-trade-journal-v1, reveals allocator-journal-link and list-journal-link, and hides cleanly when cleared", async () => {
    const api = await import("@/lib/api");

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 100_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 200.0,
          change_1d_pct: 2.1,
          change_1w_pct: 4.5,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 780.0,
          change_1d_pct: -1.4,
          change_1w_pct: -2.8,
          volume: 4_100_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 220.0,
          change_1d_pct: 0.4,
          change_1w_pct: 1.0,
          volume: 30_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 3901,
      ticker: "NVDA",
      run_id: "run-3901",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "Demand solid.",
      key_catalyst: "Orders",
      key_risk: "Support $190",
      confidence: 0.9,
      signal_type: "momentum",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-12-20T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Momentum Analyst",
        description: "Momentum lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [],
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({
        id: 3903,
        ticker: "AAPL",
        signal: "BULLISH",
        key_risk: "Macro slowdown",
        price_snapshot: [{ ticker: "AAPL", price: 220, currency: "USD" }],
        technical_snapshot: [],
      }),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({
          id: 3901,
          ticker: "NVDA",
          signal: "BULLISH",
          price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
          technical_snapshot: [{ ticker: "NVDA", support_level: 190 }],
        }),
        makeCard({
          id: 3902,
          ticker: "LLY",
          signal: "BEARISH",
          key_risk: "Resistance $830",
          price_snapshot: [{ ticker: "LLY", price: 780, currency: "USD" }],
          technical_snapshot: [{ ticker: "LLY", resistance_level: 830 }],
        }),
        makeCard({
          id: 3903,
          ticker: "AAPL",
          signal: "BULLISH",
          key_risk: "Macro slowdown",
          price_snapshot: [{ ticker: "AAPL", price: 220, currency: "USD" }],
          technical_snapshot: [],
        }),
      ],
      total: 3,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    // Wait for ListBoard rows & Size Top Setups CTA; journal pill is hidden when journal is empty
    const openAllocatorBtn = await screen.findByTestId("list-open-allocator-btn");
    await waitFor(() => expect(openAllocatorBtn).not.toBeDisabled());
    expect(screen.queryByTestId("list-journal-link")).not.toBeInTheDocument();

    // Open Portfolio Ticket Allocator inside ListBoard
    fireEvent.click(openAllocatorBtn);
    const allocator = await screen.findByTestId("portfolio-risk-allocator");
    const logBtn = within(allocator).getByTestId("allocator-log-journal-btn");
    expect(logBtn.className).toContain("al-chip-btn");
    expect(logBtn).toHaveTextContent("Log Sized Plans (2)");
    expect(
      within(allocator).queryByTestId("allocator-journal-link"),
    ).not.toBeInTheDocument();

    // Activate -3% Gap Shock so the logged note records the active stress test
    fireEvent.click(within(allocator).getByTestId("allocator-stress-3"));

    // Click Log Sized Plans (2)
    fireEvent.click(logBtn);

    expect(logBtn).toHaveTextContent("✓ Logged 2 Plans");
    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(logBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(logBtn.style.color).toBe("var(--al-green-fg)");

    const allocatorJournalLink = within(allocator).getByTestId(
      "allocator-journal-link",
    );
    expect(allocatorJournalLink).toHaveAttribute("href", "/profile#trade-journal");
    expect(allocatorJournalLink).toHaveTextContent("Journal (2) →");

    const listJournalLink = screen.getByTestId("list-journal-link");
    expect(listJournalLink).toHaveAttribute("href", "/profile#trade-journal");
    expect(listJournalLink).toHaveTextContent("Journal (2)");

    // Verify authentic US LONG + SHORT entries persisted in localStorage
    const storedAfterUs = JSON.parse(
      window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY) ?? "[]",
    ) as TradeJournalEntry[];
    expect(storedAfterUs).toHaveLength(2);

    const nvdaPlan = storedAfterUs.find((entry) => entry.ticker === "NVDA");
    const llyPlan = storedAfterUs.find((entry) => entry.ticker === "LLY");
    expect(storedAfterUs.find((entry) => entry.ticker === "AAPL")).toBeUndefined();

    expect(nvdaPlan).toMatchObject({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 200,
      stopPrice: 190,
      targetPrice: null,
      plannedRr: null,
      shares: 100,
      lots: null,
      lotSize: null,
      notional: 20_000,
      riskAmount: 1_000,
      riskPct: 1,
      status: "planned",
    });
    expect(nvdaPlan?.note).toContain("Portfolio Allocator");
    expect(nvdaPlan?.note).toContain("Support");
    expect(nvdaPlan?.note).toContain("-3% Gap Shock");

    expect(llyPlan).toMatchObject({
      ticker: "LLY",
      currencyPrefix: "$",
      direction: "SHORT",
      stance: "BEARISH",
      entryPrice: 780,
      stopPrice: 830,
      targetPrice: null,
      plannedRr: null,
      shares: 20,
      lots: null,
      lotSize: null,
      notional: 15_600,
      riskAmount: 1_000,
      riskPct: 1,
      status: "planned",
    });
    expect(llyPlan?.note).toContain("Portfolio Allocator");
    expect(llyPlan?.note).toContain("Resistance");
    expect(llyPlan?.note).toContain("-3% Gap Shock");

    // Log HKEX board-lot setup (0700.HK: 3 lots = 300 sh, 100 sh/lot) and confirm live reactivity
    const hkRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 3911,
        cards: [
          makeCard({
            id: 3911,
            ticker: "0700.HK",
            signal: "BULLISH",
            key_risk: "Support HK$334.40",
            price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
            technical_snapshot: [{ ticker: "0700.HK", support_level: 334.4 }],
          }),
        ],
      },
    ];
    const hkView = render(<PortfolioRiskAllocator rows={hkRows} market="hk" />);
    const hkLogBtn = within(hkView.container).getByTestId(
      "allocator-log-journal-btn",
    );
    expect(hkLogBtn).toHaveTextContent("Log Sized Plans (1)");

    fireEvent.click(hkLogBtn);
    expect(hkLogBtn).toHaveTextContent("✓ Logged 1 Plan");

    const storedAfterHk = JSON.parse(
      window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY) ?? "[]",
    ) as TradeJournalEntry[];
    expect(storedAfterHk).toHaveLength(3);
    const tencentPlan = storedAfterHk.find((entry) => entry.ticker === "0700.HK");
    expect(tencentPlan).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: null,
      plannedRr: null,
      shares: 300,
      lots: 3,
      lotSize: 100,
      notional: 102_300,
      riskAmount: 1_980,
      riskPct: 0.79,
      status: "planned",
    });
    expect(tencentPlan?.note).toContain("Portfolio Allocator");
    expect(tencentPlan?.note).toContain("Support");
    expect(tencentPlan?.note).not.toContain("Gap Shock");

    // Both allocator link and Watchlist toolbar pill update live to 3 entries
    expect(screen.getByTestId("list-journal-link")).toHaveTextContent(
      "Journal (3)",
    );
    expect(within(allocator).getByTestId("allocator-journal-link")).toHaveTextContent(
      "Journal (3) →",
    );

    // Clearing the trade journal hides list-journal-link & allocator-journal-link cleanly
    act(() => {
      clearTradeJournal();
    });
    expect(screen.queryByTestId("list-journal-link")).not.toBeInTheDocument();
    expect(
      within(allocator).queryByTestId("allocator-journal-link"),
    ).not.toBeInTheDocument();
    expect(logBtn).toHaveTextContent("Log Sized Plans (2)");
    hkView.unmount();
  });

  it("omits allocator-log-journal-btn when 0 setups are sized and auto-resets confirmation state after 2.5s", () => {
    const unsizedRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0005.HK",
        name: "HSBC 滙豐",
        signal: "BULLISH",
        conviction: 3,
        confidencePct: 76,
        leadCardId: null,
        cards: [],
        quotePrice: 72,
      },
    ];
    const { rerender } = render(
      <PortfolioRiskAllocator rows={unsizedRows} market="hk" />,
    );
    expect(
      screen.queryByTestId("allocator-log-journal-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-journal-link"),
    ).not.toBeInTheDocument();

    vi.useFakeTimers();
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    const sizedRows: AllocatorWatchlistRow[] = [
      {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 3921,
        cards: [
          {
            id: 3921,
            ticker: "0700.HK",
            run_id: "run-3921",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "Gaming momentum.",
            key_catalyst: "Launches",
            key_risk: "Support HK$334.40",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
            technical_snapshot: [{ ticker: "0700.HK", support_level: 334.4 }],
            created_at: "2026-12-20T10:00:00Z",
            status: "active",
          },
        ],
      },
    ];

    rerender(<PortfolioRiskAllocator rows={sizedRows} market="hk" />);

    const logBtn = screen.getByTestId("allocator-log-journal-btn");
    expect(logBtn).toHaveTextContent("Log Sized Plans (1)");

    fireEvent.click(logBtn);
    expect(logBtn).toHaveTextContent("✓ Logged 1 Plan");
    expect(screen.getByTestId("allocator-journal-link")).toHaveTextContent(
      "Journal (1) →",
    );

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(logBtn).toHaveTextContent("Log Sized Plans (1)");
    expect(logBtn).toHaveAttribute("data-logged", "false");
    expect(screen.getByTestId("allocator-journal-link")).toHaveTextContent(
      "Journal (1) →",
    );
  });
});

describe("Track 41C — Live Macro Regime Context & Per-Ticker Halve Earnings Risk", () => {
  it("renders WatchlistRiskGuard risk_off regime pill (VIX 27.4), switches risk/trade to 0.5% via 1-click CTA syncing localStorage & PortfolioRiskAllocator, caches for 5m, and renders calm risk_on display", async () => {
    const api = await import("@/lib/api");

    const riskOffPayload: MarketRegimeResponse = {
      as_of: "2026-12-20T12:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      regime_note: "VIX elevated above 25 — tighten overnight risk per trade.",
      vix_level: 27.4,
      indices: [],
    };
    vi.mocked(api.fetchMarketRegime).mockResolvedValue(riskOffPayload);

    const guardRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 82 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 84 },
    ];
    const allocatorRows: AllocatorWatchlistRow[] = [
      {
        ticker: "NVDA",
        name: "NVIDIA",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 4101,
        cards: [
          {
            id: 4101,
            ticker: "NVDA",
            run_id: "run-4101",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "Demand firm.",
            key_catalyst: "Guidance",
            key_risk: "Support $190",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
            technical_snapshot: [{ ticker: "NVDA", support_level: 190 }],
            created_at: "2026-12-20T10:00:00Z",
            status: "active",
          },
        ],
      },
    ];

    const { unmount } = render(
      <>
        <WatchlistRiskGuard rows={guardRows} />
        <PortfolioRiskAllocator rows={allocatorRows} market="us" />
      </>,
    );

    const regimePill = await screen.findByTestId("risk-guard-regime-pill");
    expect(regimePill).toHaveAttribute("data-regime", "risk_off");
    expect(regimePill).toHaveTextContent(
      "Risk-Off · VIX 27.4 — consider 0.5% risk/trade",
    );
    const regimeSectorsLink = within(regimePill).getByTestId(
      "risk-guard-regime-sectors-link",
    );
    expect(regimeSectorsLink).toHaveAttribute("href", "/sectors");
    expect(regimeSectorsLink).toHaveAttribute(
      "title",
      "Open Sector Rotation Leaderboard",
    );
    expect(regimeSectorsLink).toHaveTextContent("Sectors →");

    // Defensive 1-click button is shown when riskPerTradePct > 0.5 (default 1%)
    const defensiveBtn = screen.getByTestId("risk-guard-defensive-btn");
    expect(defensiveBtn).toHaveTextContent("Set 0.5%");
    expect(screen.getByTestId("heat-risk-pct-1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("allocator-risk-pct-1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Clicking Set 0.5% immediately updates WatchlistRiskGuard, localStorage, and PortfolioRiskAllocator
    fireEvent.click(defensiveBtn);

    expect(screen.getByTestId("heat-risk-pct-0.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("watchlist-heat-readout")).toHaveTextContent(
      "3 × 0.5% = 1.5% total risk",
    );
    expect(
      window.localStorage.getItem("mp_watchlist_risk_per_trade_pct_v1"),
    ).toBe("0.5");
    expect(screen.getByTestId("allocator-risk-pct-0.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // CTA hides cleanly once 0.5% is active
    expect(
      screen.queryByTestId("risk-guard-defensive-btn"),
    ).not.toBeInTheDocument();

    // Remount within 5-minute cache reuses cached regime without another API call
    unmount();
    render(<WatchlistRiskGuard rows={guardRows} />);
    expect(screen.getByTestId("risk-guard-regime-pill")).toHaveTextContent(
      "Risk-Off · VIX 27.4 — consider 0.5% risk/trade",
    );
    expect(api.fetchMarketRegime).toHaveBeenCalledTimes(1);

    // Calm risk_on display: neutral/sage pill without defensive CTA even at 1% risk
    cleanup();
    clearGuardRegimeCache();
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-20T12:05:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "Broad equity breadth and calm volatility.",
      vix_level: 13.8,
      indices: [],
    });

    render(<WatchlistRiskGuard rows={guardRows} />);
    const calmPill = await screen.findByTestId("risk-guard-regime-pill");
    expect(calmPill).toHaveAttribute("data-regime", "risk_on");
    expect(calmPill).toHaveTextContent("Risk-On · VIX 13.8");
    expect(calmPill).not.toHaveTextContent(/consider 0\.5%/i);
    const calmSectorsLink = within(calmPill).getByTestId(
      "risk-guard-regime-sectors-link",
    );
    expect(calmSectorsLink).toHaveAttribute("href", "/sectors");
    expect(calmSectorsLink).toHaveTextContent("Sectors →");
    expect(
      screen.queryByTestId("risk-guard-defensive-btn"),
    ).not.toBeInTheDocument();

    // Unavailable regime endpoint omits pill cleanly with zero errors
    cleanup();
    clearGuardRegimeCache();
    vi.mocked(api.fetchMarketRegime).mockRejectedValue(
      new Error("Regime offline"),
    );
    render(<WatchlistRiskGuard rows={guardRows} />);
    await waitFor(() => {
      expect(api.fetchMarketRegime).toHaveBeenCalledTimes(3);
    });
    expect(
      screen.queryByTestId("risk-guard-regime-pill"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("risk-guard-regime-sectors-link"),
    ).not.toBeInTheDocument();
  });

  it("halves ONLY specified tickers' target risk budget before sizing US shares & HKEX board lots in computePortfolioAllocation", () => {
    const usBase = computePortfolioAllocation({
      market: "us",
      accountSize: 50_000,
      riskPerTradePct: 1,
      candidates: [
        { ticker: "NVDA", signal: "BULLISH", spot: 200, stop: 190, stopBasis: "Support" },
        { ticker: "MSFT", signal: "BULLISH", spot: 450, stop: 425, stopBasis: "Support" },
      ],
    });
    expect(usBase.rows[0].shares).toBe(50);
    expect(usBase.rows[0].earningsHaircutApplied).toBe(false);
    expect(usBase.rows[1].shares).toBe(20);
    expect(usBase.rows[1].earningsHaircutApplied).toBe(false);
    expect(usBase.combinedHeatPct).toBe(2);

    const usHalved = computePortfolioAllocation(
      {
        market: "us",
        accountSize: 50_000,
        riskPerTradePct: 1,
        candidates: [
          { ticker: "NVDA", signal: "BULLISH", spot: 200, stop: 190, stopBasis: "Support" },
          { ticker: "MSFT", signal: "BULLISH", spot: 450, stop: 425, stopBasis: "Support" },
        ],
      },
      new Set(["NVDA"]),
    );
    expect(usHalved.rows[0]).toMatchObject({
      ticker: "NVDA",
      shares: 25,
      notional: 5_000,
      maxRisk: 250,
      riskPctOfAccount: 0.5,
      earningsHaircutApplied: true,
    });
    expect(usHalved.rows[1]).toMatchObject({
      ticker: "MSFT",
      shares: 20,
      notional: 9_000,
      maxRisk: 500,
      riskPctOfAccount: 1,
      earningsHaircutApplied: false,
    });
    expect(usHalved.combinedRiskDollars).toBe(750);
    expect(usHalved.combinedHeatPct).toBe(1.5);
    expect(usHalved.totalDeployed).toBe(14_000);

    // HKEX board-lot rounding: 0700.HK (100 sh/lot, rps HK$6.60) halves from HK$2,500 -> HK$1,250 -> 1 lot (100 sh)
    // while non-earnings 9988.HK (100 sh/lot, rps HK$5.00) stays untouched at 5 lots (500 sh)
    const hkHalved = computePortfolioAllocation(
      {
        market: "hk",
        accountSize: 250_000,
        riskPerTradePct: 1,
        candidates: [
          { ticker: "0700.HK", signal: "BULLISH", spot: 341, stop: 334.4, stopBasis: "Support" },
          { ticker: "9988.HK", signal: "BULLISH", spot: 100, stop: 95, stopBasis: "Support" },
        ],
      },
      new Set(["0700.HK"]),
    );
    expect(hkHalved.rows[0]).toMatchObject({
      ticker: "0700.HK",
      boardLotSize: 100,
      lots: 1,
      shares: 100,
      maxRisk: 660,
      earningsHaircutApplied: true,
      status: "sized",
    });
    expect(hkHalved.rows[1]).toMatchObject({
      ticker: "9988.HK",
      boardLotSize: 100,
      lots: 5,
      shares: 500,
      maxRisk: 2_500,
      earningsHaircutApplied: false,
      status: "sized",
    });
  });

  it("toggles PortfolioRiskAllocator Halve Earnings Risk ON to halve ONLY imminent NVDA (4d) while keeping clear MSFT (40d) unchanged, updating Combined Heat, Order Ticket, and Trade Journal", async () => {
    const api = await import("@/lib/api");

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    const rows: AllocatorWatchlistRow[] = [
      {
        ticker: "NVDA",
        name: "NVIDIA",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 4111,
        cards: [
          {
            id: 4111,
            ticker: "NVDA",
            run_id: "run-4111",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 5,
            one_line: "Blackwell demand strong.",
            key_catalyst: "Earnings guidance",
            key_risk: "Support $190",
            confidence: 0.9,
            signal_type: "momentum",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
            technical_snapshot: [{ ticker: "NVDA", support_level: 190 }],
            created_at: "2026-12-20T10:00:00Z",
            status: "active",
          },
        ],
      },
      {
        ticker: "MSFT",
        name: "Microsoft",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 86,
        leadCardId: 4112,
        cards: [
          {
            id: 4112,
            ticker: "MSFT",
            run_id: "run-4112",
            agent_id: 1,
            signal: "BULLISH",
            conviction: 4,
            one_line: "Azure growth steady.",
            key_catalyst: "AI cloud demand",
            key_risk: "Support $425",
            confidence: 0.86,
            signal_type: "fundamental",
            conviction_stated: true,
            validation_score: "PASSED",
            supply_chain_impact: [],
            sources: [],
            numerical_claims: [],
            sector_context: null,
            price_snapshot: [{ ticker: "MSFT", price: 450, currency: "USD" }],
            technical_snapshot: [{ ticker: "MSFT", support_level: 425 }],
            created_at: "2026-12-20T10:00:00Z",
            status: "active",
          },
        ],
      },
    ];

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          is_earnings_estimate: false,
          eps_estimate_avg: 0.89,
          eps_estimate_low: 0.84,
          eps_estimate_high: 0.95,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
        {
          ticker: "MSFT",
          earnings_date: "2027-01-29",
          days_to_earnings: 40,
          is_earnings_estimate: true,
          eps_estimate_avg: 3.12,
          eps_estimate_low: 3.05,
          eps_estimate_high: 3.2,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "clear",
        },
      ],
    });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      const view = render(<PortfolioRiskAllocator rows={rows} market="us" />);

      const halveBtn = await screen.findByTestId("allocator-halve-earnings-btn");
      expect(halveBtn).toHaveTextContent("Halve Earnings Risk (1)");
      expect(halveBtn).toHaveAttribute("aria-pressed", "false");

      const nvdaRow = screen.getByTestId("allocator-row-NVDA");
      const msftRow = screen.getByTestId("allocator-row-MSFT");
      const heatKpi = screen.getByTestId("allocator-kpi-heat");
      const deployedKpi = screen.getByTestId("allocator-kpi-deployed");

      // Baseline (toggle OFF): NVDA = 50 sh ($500 risk), MSFT = 20 sh ($500 risk), Combined Heat = 2.00%
      expect(nvdaRow).toHaveTextContent("50 sh");
      expect(nvdaRow).toHaveTextContent("-$500");
      expect(msftRow).toHaveTextContent("20 sh");
      expect(msftRow).toHaveTextContent("-$500");
      expect(heatKpi).toHaveTextContent("2.00%");
      expect(heatKpi).toHaveTextContent("-$1,000");
      expect(deployedKpi).toHaveTextContent("$19,000");
      expect(
        screen.queryByTestId("allocator-earnings-haircut-badge-NVDA"),
      ).not.toBeInTheDocument();

      // Toggle ON -> halves ONLY NVDA (25 sh, -$250, 0.50%), leaves MSFT unchanged (20 sh, -$500, 1.00%)
      fireEvent.click(halveBtn);

      expect(halveBtn).toHaveTextContent("✓ ½ Risk on Earnings (1)");
      expect(halveBtn).toHaveAttribute("aria-pressed", "true");

      expect(nvdaRow).toHaveTextContent("25 sh");
      expect(nvdaRow).toHaveTextContent("-$250");
      expect(nvdaRow).toHaveTextContent("0.50%");
      expect(
        within(nvdaRow).getByTestId("allocator-earnings-haircut-badge-NVDA"),
      ).toHaveTextContent("½ Earnings");

      const nvdaMobileRow = screen.getByTestId("allocator-mobile-row-NVDA");
      expect(
        within(nvdaMobileRow).getByTestId(
          "allocator-mobile-earnings-haircut-badge-NVDA",
        ),
      ).toHaveTextContent("½ Earnings");
      expect(
        within(nvdaMobileRow).getByTestId("allocator-mobile-size-NVDA"),
      ).toHaveTextContent("25 sh");
      expect(nvdaMobileRow.querySelectorAll(".truncate")).toHaveLength(0);

      expect(msftRow).toHaveTextContent("20 sh");
      expect(msftRow).toHaveTextContent("-$500");
      expect(msftRow).toHaveTextContent("1.00%");
      expect(
        within(msftRow).queryByTestId("allocator-earnings-haircut-badge-MSFT"),
      ).not.toBeInTheDocument();

      // Combined Heat & Total Deployed update automatically
      expect(heatKpi).toHaveTextContent("1.50%");
      expect(heatKpi).toHaveTextContent("-$750");
      expect(deployedKpi).toHaveTextContent("$14,000");

      // Copy Order Ticket exports halved NVDA (25 sh) & unchanged MSFT (20 sh)
      fireEvent.click(screen.getByTestId("allocator-copy-ticket-btn"));
      await waitFor(() => expect(writeTextMock).toHaveBeenCalledTimes(1));
      const copiedText = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedText).toContain("Earnings Risk Haircut (0.5×): NVDA");
      expect(copiedText).toContain("| NVDA | LONG | $200.00 |");
      expect(copiedText).toContain("| 25 sh | $5,000 (10.0%) | -$250 (0.50%) |");
      expect(copiedText).toContain("| 20 sh | $9,000 (18.0%) | -$500 (1.00%) |");

      // Log Sized Plans persists halved NVDA & full MSFT into the Personal Trade Journal
      fireEvent.click(screen.getByTestId("allocator-log-journal-btn"));
      const storedJournal = JSON.parse(
        window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY) ?? "[]",
      ) as TradeJournalEntry[];
      const nvdaEntry = storedJournal.find((entry) => entry.ticker === "NVDA");
      const msftEntry = storedJournal.find((entry) => entry.ticker === "MSFT");
      expect(nvdaEntry).toMatchObject({
        shares: 25,
        notional: 5_000,
        riskAmount: 250,
        riskPct: 0.5,
      });
      expect(nvdaEntry?.note).toContain("½ Earnings risk");
      expect(msftEntry).toMatchObject({
        shares: 20,
        notional: 9_000,
        riskAmount: 500,
        riskPct: 1,
      });
      expect(msftEntry?.note).not.toContain("½ Earnings");

      // Toggle OFF restores full NVDA size & removes ½ Earnings badge
      fireEvent.click(halveBtn);
      expect(halveBtn).toHaveTextContent("Halve Earnings Risk (1)");
      expect(halveBtn).toHaveAttribute("aria-pressed", "false");
      expect(nvdaRow).toHaveTextContent("50 sh");
      expect(heatKpi).toHaveTextContent("2.00%");
      expect(
        screen.queryByTestId("allocator-earnings-haircut-badge-NVDA"),
      ).not.toBeInTheDocument();

      // Zero clutter when 0 setups report within 14d
      view.unmount();
      clearPortfolioAllocatorCache();
      vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
        as_of: "2026-12-20T00:00:00Z",
        items: [],
      });
      render(<PortfolioRiskAllocator rows={rows} market="us" />);
      await waitFor(() => {
        expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);
      });
      expect(
        screen.queryByTestId("allocator-halve-earnings-btn"),
      ).not.toBeInTheDocument();
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });
});

describe("Track 44B — Live Event-Risk Countdown Pills on /list & PortfolioRiskAllocator", () => {
  const isoOffset = (days: number): string =>
    new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

  const makeCatalyst = (
    overrides: Partial<MarketCatalystItem> & { ticker: string },
  ): MarketCatalystItem => ({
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
  });

  it("formats /list catalyst countdown pills with strict Priority 1/2/3 precedence and zero clutter outside windows", () => {
    const now = new Date("2026-12-20T12:00:00Z");

    // Priority 1: Imminent earnings (0..14d) beats imminent dividend (<=7d)
    expect(
      formatListCatalystPill(
        makeCatalyst({
          ticker: "AMD",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          dividend_date: "2026-12-23",
          days_to_dividend: 3,
          event_risk_level: "imminent",
        }),
        now,
      ),
    ).toEqual({
      label: "Earn 4d",
      tone: "amber",
      title: "Earnings on 2026-12-24 (4d)",
    });

    expect(
      formatListCatalystPill(
        makeCatalyst({
          ticker: "TSLA",
          earnings_date: "2026-12-20",
          days_to_earnings: 0,
          event_risk_level: "imminent",
        }),
        now,
      ),
    ).toEqual({
      label: "Earn today",
      tone: "amber",
      title: "Earnings on 2026-12-20 (0d)",
    });

    // Priority 2: Imminent dividend (0..7d) when earnings > 14d or null, ignoring past ex_dividend_date
    expect(
      formatListCatalystPill(
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2027-01-27",
          days_to_earnings: 38,
          ex_dividend_date: "2026-06-11",
          dividend_date: "2026-12-23",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        }),
        now,
      ),
    ).toEqual({
      label: "Div 3d",
      tone: "gold",
      title: "Dividend on 2026-12-23 (3d)",
    });

    expect(
      formatListCatalystPill(
        makeCatalyst({
          ticker: "0700.HK",
          ex_dividend_date: "2026-12-20",
          dividend_date: "2027-01-12",
          days_to_dividend: 0,
          event_risk_level: "dividend_soon",
        }),
        now,
      ),
    ).toEqual({
      label: "Div today",
      tone: "gold",
      title: "Ex-Dividend on 2026-12-20 (0d)",
    });

    // Priority 3: Upcoming earnings (15..90d) -> muted pill
    expect(
      formatListCatalystPill(
        makeCatalyst({
          ticker: "MSFT",
          earnings_date: "2027-01-27",
          days_to_earnings: 38,
          event_risk_level: "clear",
        }),
        now,
      ),
    ).toEqual({
      label: "Earn 38d",
      tone: "muted",
      title: "Next Earnings on 2027-01-27 (38d)",
    });

    // Outside windows (>90d earnings, >7d dividend, negative, null) -> null
    expect(
      formatListCatalystPill(
        makeCatalyst({
          ticker: "AAPL",
          earnings_date: "2027-04-20",
          days_to_earnings: 121,
          dividend_date: "2027-01-10",
          days_to_dividend: 21,
        }),
        now,
      ),
    ).toBeNull();
    expect(
      formatListCatalystPill(
        makeCatalyst({
          ticker: "LLY",
          days_to_earnings: -2,
          days_to_dividend: -1,
        }),
        now,
      ),
    ).toBeNull();
    expect(formatListCatalystPill(null, now)).toBeNull();
  });

  it("renders list-catalyst-pill-NVDA (Div 3d), list-catalyst-pill-MSFT (Earn 38d), and amber Earn 4d on /list, caches for 5m, and omits cleanly on empty or failed fetch", async () => {
    const api = await import("@/lib/api");

    const pastExDiv = isoOffset(-120);
    const divDate3d = isoOffset(3);
    const earnDate4d = isoOffset(4);
    const earnDate38d = isoOffset(38);
    const earnDate120d = isoOffset(120);

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.4,
          change_1w_pct: 5.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 1.1,
          change_1w_pct: 2.3,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 162.0,
          change_1d_pct: 0.9,
          change_1w_pct: 1.4,
          volume: 28_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 225.5,
          change_1d_pct: 0.2,
          change_1w_pct: 0.8,
          volume: 30_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 4401,
      ticker: "NVDA",
      run_id: "run-4401",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      one_line: "Demand check.",
      key_catalyst: "Orders",
      key_risk: "Supply",
      confidence: 0.86,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-12-20T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 4401, ticker: "NVDA", signal: "BULLISH" }),
        makeCard({ id: 4402, ticker: "MSFT", signal: "BULLISH" }),
        makeCard({ id: 4403, ticker: "AMD", signal: "BULLISH" }),
      ],
      total: 3,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: earnDate38d,
          days_to_earnings: 38,
          ex_dividend_date: pastExDiv,
          dividend_date: divDate3d,
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "MSFT",
          earnings_date: earnDate38d,
          days_to_earnings: 38,
          event_risk_level: "clear",
        }),
        makeCatalyst({
          ticker: "AMD",
          earnings_date: earnDate4d,
          days_to_earnings: 4,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "AAPL",
          earnings_date: earnDate120d,
          days_to_earnings: 120,
          event_risk_level: "clear",
        }),
      ],
    });

    const renderList = () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      return render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );
    };

    const view = renderList();

    const nvdaPill = await screen.findByTestId("list-catalyst-pill-NVDA");
    expect(nvdaPill).toHaveTextContent("Div 3d");
    expect(nvdaPill).toHaveAttribute("data-tone", "gold");
    expect(nvdaPill).toHaveAttribute("title", `Dividend on ${divDate3d} (3d)`);

    const msftPill = screen.getByTestId("list-catalyst-pill-MSFT");
    expect(msftPill).toHaveTextContent("Earn 38d");
    expect(msftPill).toHaveAttribute("data-tone", "muted");
    expect(msftPill).toHaveAttribute(
      "title",
      `Next Earnings on ${earnDate38d} (38d)`,
    );

    const amdPill = screen.getByTestId("list-catalyst-pill-AMD");
    expect(amdPill).toHaveTextContent("Earn 4d");
    expect(amdPill).toHaveAttribute("data-tone", "amber");
    expect(amdPill).toHaveAttribute("title", `Earnings on ${earnDate4d} (4d)`);
    expect(amdPill.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(amdPill.style.color).toBe("var(--al-amber-fg)");

    // Distant >90d earnings renders zero clutter
    expect(
      screen.queryByTestId("list-catalyst-pill-AAPL"),
    ).not.toBeInTheDocument();

    // Remount within 5-minute TTL reuses module cache without another API call
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);
    view.unmount();
    const cachedView = renderList();
    expect(await screen.findByTestId("list-catalyst-pill-NVDA")).toHaveTextContent(
      "Div 3d",
    );
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);

    // Empty catalyst payload omits all pills cleanly
    cachedView.unmount();
    clearListCatalystCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [],
    });
    const emptyView = renderList();
    await screen.findAllByTestId("list-quote-row");
    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);
    });
    expect(
      screen.queryByTestId("list-catalyst-pill-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("list-catalyst-pill-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("list-catalyst-pill-AMD"),
    ).not.toBeInTheDocument();

    // Failed catalyst endpoint degrades silently with zero pills or errors
    emptyView.unmount();
    clearListCatalystCache();
    vi.mocked(api.fetchMarketCatalysts).mockRejectedValue(
      new Error("Catalysts offline"),
    );
    renderList();
    await screen.findAllByTestId("list-quote-row");
    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(3);
    });
    expect(
      screen.queryByTestId("list-catalyst-pill-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("list-catalyst-pill-AMD"),
    ).not.toBeInTheDocument();
  });

  it("renders PortfolioRiskAllocator allocator-dividend-badge-NVDA (Div in 3d) on desktop & mobile without interfering with allocator-earnings-badge-* or Halve Earnings Risk", async () => {
    const api = await import("@/lib/api");

    const pastExDiv = isoOffset(-120);
    const divDate3d = isoOffset(3);
    const earnDate4d = isoOffset(4);
    const earnDate38d = isoOffset(38);

    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 50_000, accountHkd: 250_000, riskPct: 1 }),
    );
    window.localStorage.setItem("mp_watchlist_risk_per_trade_pct_v1", "1");

    const makeCard = (
      id: number,
      ticker: string,
      price: number,
      support: number,
    ): SignalCard => ({
      id,
      ticker,
      run_id: `run-${id}`,
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "Setup intact.",
      key_catalyst: "Demand",
      key_risk: `Support $${support}`,
      confidence: 0.9,
      signal_type: "momentum",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      price_snapshot: [{ ticker, price, currency: "USD" }],
      technical_snapshot: [{ ticker, support_level: support }],
      created_at: "2026-12-20T10:00:00Z",
      status: "active",
    });

    const rows: AllocatorWatchlistRow[] = [
      {
        ticker: "NVDA",
        name: "NVIDIA",
        signal: "BULLISH",
        conviction: 5,
        confidencePct: 90,
        leadCardId: 4421,
        cards: [makeCard(4421, "NVDA", 200, 190)],
      },
      {
        ticker: "AMD",
        name: "AMD",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 84,
        leadCardId: 4422,
        cards: [makeCard(4422, "AMD", 160, 150)],
      },
      {
        ticker: "MSFT",
        name: "Microsoft",
        signal: "BULLISH",
        conviction: 4,
        confidencePct: 86,
        leadCardId: 4423,
        cards: [makeCard(4423, "MSFT", 450, 425)],
      },
      {
        ticker: "AAPL",
        name: "Apple",
        signal: "BULLISH",
        conviction: 3,
        confidencePct: 78,
        leadCardId: null,
        cards: [],
        quotePrice: 225, // Unsized -> zero badge clutter
      },
    ];

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: earnDate38d,
          days_to_earnings: 38,
          ex_dividend_date: pastExDiv,
          dividend_date: divDate3d,
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "AMD",
          earnings_date: earnDate4d,
          days_to_earnings: 4,
          dividend_date: divDate3d,
          days_to_dividend: 3,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "MSFT",
          earnings_date: earnDate38d,
          days_to_earnings: 38,
          dividend_date: isoOffset(14),
          days_to_dividend: 14,
          event_risk_level: "clear",
        }),
        makeCatalyst({
          ticker: "AAPL",
          dividend_date: divDate3d,
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    const view = render(<PortfolioRiskAllocator rows={rows} market="us" />);

    // NVDA sized row with distant earnings (38d) + imminent dividend (3d) shows calm gold badge on desktop & mobile
    const nvdaDivBadge = await screen.findByTestId(
      "allocator-dividend-badge-NVDA",
    );
    expect(nvdaDivBadge).toHaveTextContent("Div in 3d");
    expect(nvdaDivBadge).toHaveAttribute(
      "title",
      `Dividend on ${divDate3d} (3d)`,
    );
    expect(
      screen.queryByTestId("allocator-earnings-badge-NVDA"),
    ).not.toBeInTheDocument();

    const mobileCards = screen.getByTestId("allocator-mobile-cards");
    const nvdaMobileRow = within(mobileCards).getByTestId(
      "allocator-mobile-row-NVDA",
    );
    const nvdaMobileDivBadge = within(nvdaMobileRow).getByTestId(
      "allocator-mobile-dividend-badge-NVDA",
    );
    expect(nvdaMobileDivBadge).toHaveTextContent("Div in 3d");
    expect(nvdaMobileDivBadge).toHaveAttribute(
      "title",
      `Dividend on ${divDate3d} (3d)`,
    );
    expect(nvdaMobileRow.querySelectorAll(".truncate")).toHaveLength(0);

    // AMD imminent earnings (4d) wins over dividend -> shows earnings badge only
    expect(
      screen.getByTestId("allocator-earnings-badge-AMD"),
    ).toHaveTextContent("Earnings in 4d");
    expect(
      screen.queryByTestId("allocator-dividend-badge-AMD"),
    ).not.toBeInTheDocument();
    expect(
      within(mobileCards).queryByTestId("allocator-mobile-dividend-badge-AMD"),
    ).not.toBeInTheDocument();

    // MSFT (>7d dividend) and unsized AAPL omit dividend badge cleanly
    expect(
      screen.queryByTestId("allocator-dividend-badge-MSFT"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-dividend-badge-AAPL"),
    ).not.toBeInTheDocument();

    // Earnings summary & Halve Earnings Risk count ONLY AMD (1), never NVDA dividend
    expect(
      screen.getByTestId("allocator-earnings-summary-badge"),
    ).toHaveTextContent("1 setup reports within 14d");
    const halveBtn = screen.getByTestId("allocator-halve-earnings-btn");
    expect(halveBtn).toHaveTextContent("Halve Earnings Risk (1)");

    const nvdaRow = screen.getByTestId("allocator-row-NVDA");
    const amdRow = screen.getByTestId("allocator-row-AMD");
    expect(nvdaRow).toHaveTextContent("50 sh");
    expect(amdRow).toHaveTextContent("50 sh");

    // Toggling Halve Earnings Risk halves AMD (25 sh) while keeping NVDA untouched (50 sh) & dividend badge intact
    fireEvent.click(halveBtn);
    expect(amdRow).toHaveTextContent("25 sh");
    expect(nvdaRow).toHaveTextContent("50 sh");
    expect(
      within(nvdaRow).getByTestId("allocator-dividend-badge-NVDA"),
    ).toHaveTextContent("Div in 3d");
    expect(
      within(nvdaRow).queryByTestId("allocator-earnings-haircut-badge-NVDA"),
    ).not.toBeInTheDocument();

    // Dividend-only portfolio renders allocator-dividend-badge-NVDA without triggering earnings summary or Halve Earnings Risk
    view.unmount();
    clearPortfolioAllocatorCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-20T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: earnDate38d,
          days_to_earnings: 38,
          ex_dividend_date: pastExDiv,
          dividend_date: divDate3d,
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        }),
      ],
    });
    render(<PortfolioRiskAllocator rows={[rows[0]]} market="us" />);
    expect(
      await screen.findByTestId("allocator-dividend-badge-NVDA"),
    ).toHaveTextContent("Div in 3d");
    expect(
      screen.getByTestId("allocator-mobile-dividend-badge-NVDA"),
    ).toHaveTextContent("Div in 3d");
    expect(
      screen.queryByTestId("allocator-earnings-summary-badge"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("allocator-halve-earnings-btn"),
    ).not.toBeInTheDocument();
  });
});

describe("ListBoard Gap ±3.0% badges & Print Sheet (Track 53B)", () => {
  it("renders list-gap-badge-* with symmetric 1-decimal ±3.0% threshold (emerald >= +3.0%, crimson <= -3.0%) and omits cleanly on +2.94% or null", async () => {
    const api = await import("@/lib/api");

    // Symmetric 1-decimal rounding helper checks
    expect(deriveListGapBadge(2.96)).toEqual({
      tone: "green",
      rounded1: 3,
      title: "Large ≥3% single-session move — verify stop & sizing before market open",
    });
    expect(deriveListGapBadge(2.95)?.tone).toBe("green");
    expect(deriveListGapBadge(-2.95)?.tone).toBe("red");
    expect(deriveListGapBadge(-2.96)?.rounded1).toBe(-3);
    expect(deriveListGapBadge(-3.4)?.tone).toBe("red");
    expect(deriveListGapBadge(2.94)).toBeNull();
    expect(deriveListGapBadge(-2.94)).toBeNull();
    expect(deriveListGapBadge(0)).toBeNull();
    expect(deriveListGapBadge(null)).toBeNull();
    expect(deriveListGapBadge(Number.NaN)).toBeNull();
    expect(deriveListGapBadge(Number.POSITIVE_INFINITY)).toBeNull();

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 5,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.96,
          change_1w_pct: 4.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "TSLA",
          sectors: ["EV & Autonomy"],
          price: 248.1,
          change_1d_pct: -3.4,
          change_1w_pct: -5.2,
          volume: 65_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 162.0,
          change_1d_pct: -2.96,
          change_1w_pct: -1.8,
          volume: 28_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 2.94,
          change_1w_pct: 3.1,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 225.5,
          change_1d_pct: null,
          change_1w_pct: null,
          volume: 30_000_000,
          error: null,
        },
      ],
    };

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    // +2.96% rounds symmetrically to +3.0% -> emerald Gap badge
    const nvdaBadge = await screen.findByTestId("list-gap-badge-NVDA");
    expect(nvdaBadge).toHaveTextContent("Gap");
    expect(nvdaBadge).toHaveAttribute("data-gap-tone", "green");
    expect(nvdaBadge).toHaveAttribute(
      "title",
      "Large ≥3% single-session move — verify stop & sizing before market open",
    );
    expect(nvdaBadge.className).toContain("whitespace-nowrap");
    expect(nvdaBadge.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(nvdaBadge.style.color).toBe("var(--al-green-fg)");
    const nvdaRow = nvdaBadge.closest('[data-testid="list-quote-row"]');
    expect(nvdaRow).not.toBeNull();
    expect(nvdaRow).toHaveTextContent("+3.0%");

    // -3.4% -> crimson Gap badge
    const tslaBadge = screen.getByTestId("list-gap-badge-TSLA");
    expect(tslaBadge).toHaveTextContent("Gap");
    expect(tslaBadge).toHaveAttribute("data-gap-tone", "red");
    expect(tslaBadge).toHaveAttribute(
      "title",
      "Large ≥3% single-session move — verify stop & sizing before market open",
    );
    expect(tslaBadge.className).toContain("whitespace-nowrap");
    expect(tslaBadge.style.backgroundColor).toBe("var(--al-red-bg)");
    expect(tslaBadge.style.color).toBe("var(--al-red-fg)");
    expect(tslaBadge.closest('[data-testid="list-quote-row"]')).toHaveTextContent(
      "-3.4%",
    );

    // -2.96% rounds symmetrically to -3.0% -> crimson Gap badge
    const amdBadge = screen.getByTestId("list-gap-badge-AMD");
    expect(amdBadge).toHaveTextContent("Gap");
    expect(amdBadge).toHaveAttribute("data-gap-tone", "red");
    expect(amdBadge.closest('[data-testid="list-quote-row"]')).toHaveTextContent(
      "-3.0%",
    );

    // +2.94% (+2.9%) and null omit Gap badge cleanly
    expect(screen.queryByTestId("list-gap-badge-MSFT")).not.toBeInTheDocument();
    expect(screen.queryByTestId("list-gap-badge-AAPL")).not.toBeInTheDocument();
    const rows = screen.getAllByTestId("list-quote-row");
    const msftRow = rows.find((el) => el.getAttribute("data-ticker") === "MSFT");
    expect(msftRow).toHaveTextContent("+2.9%");
  });

  it("renders Print Sheet button (print:hidden) calling window.print() and <section> list-print-masthead with active market, lens/filter, and visible/covered counts", async () => {
    const api = await import("@/lib/api");

    const usQuotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 3.5,
          change_1w_pct: 5.2,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.4,
          change_1w_pct: -2.1,
          volume: 4_100_000,
          error: null,
        },
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 92.5,
          change_1d_pct: 0.8,
          change_1w_pct: 1.5,
          volume: 55_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 5301,
      ticker: "NVDA",
      run_id: "run-5301",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "Demand remains robust.",
      key_catalyst: "Blackwell ramp",
      key_risk: "Supply constraint",
      confidence: 0.9,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-12-20T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(usQuotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 5301, ticker: "NVDA", signal: "BULLISH" }),
        makeCard({ id: 5302, ticker: "LLY", signal: "BEARISH" }),
      ],
      total: 2,
      page: 1,
      page_size: 100,
    });

    const printSpy = vi
      .spyOn(window, "print")
      .mockImplementation(() => {});

    const renderList = () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      return render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );
    };

    try {
      const view = renderList();

      await screen.findAllByTestId("list-quote-row");

      // Print Sheet button sits cleanly beside Export (.md) with .al-chip-btn & print:hidden
      const printBtn = screen.getByTestId("list-print-sheet-btn");
      expect(printBtn).toHaveTextContent("Print Sheet");
      expect(printBtn.className).toContain("al-chip-btn");
      expect(printBtn.className).toContain("print:hidden");
      expect(printBtn.parentElement?.className).toContain("flex-wrap");
      expect(printBtn.parentElement?.className).toContain("min-w-0");
      expect(printBtn.parentElement?.className).toContain("max-w-full");

      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Print-Only Institutional Masthead uses <section> (never <header>) with hidden print:block
      const masthead = screen.getByTestId("list-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead).toHaveClass("hidden", "print:block", "al-print-block");
      expect(masthead.className).toContain("border-b-2");
      expect(masthead.className).toContain("border-[var(--al-gold)]");
      expect(masthead).toHaveTextContent(
        "MarketPulse · Watchlist & Universe Sheet",
      );
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("Market: US Equities");
      expect(masthead).toHaveTextContent("Lens: All");
      expect(masthead).toHaveTextContent("Filter: All");
      expect(masthead).toHaveTextContent("3 of 3 visible · 2 covered");

      // Filtering updates lens, filter, and visible counts live in the print masthead
      const quickGroup = screen.getByRole("group", {
        name: /quick desk intuition filters/i,
      });
      fireEvent.click(within(quickGroup).getByRole("button", { name: /bullish/i }));
      const lensGroup = screen.getByRole("group", { name: /investor lens/i });
      fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));

      expect(masthead).toHaveTextContent("Lens: Commuter");
      expect(masthead).toHaveTextContent("Filter: Bullish");
      expect(masthead).toHaveTextContent("1 of 3 visible · 2 covered");

      // HKEX market reflects Hong Kong (HKEX) label and HK counts
      view.unmount();
      window.localStorage.setItem("marketpulse-market", "hk");
      window.localStorage.removeItem("marketpulse-investor-lens");

      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "hk", name: "HK", currency: "HKD" },
        scanned_at: Math.floor(Date.now() / 1000),
        count: 2,
        rows: [
          {
            ticker: "0700.HK",
            sectors: ["HK Tech"],
            price: 412.6,
            change_1d_pct: 3.2,
            change_1w_pct: 4.5,
            volume: 18_000_000,
            error: null,
          },
          {
            ticker: "9988.HK",
            sectors: ["HK Tech"],
            price: 88.4,
            change_1d_pct: -0.9,
            change_1w_pct: 1.2,
            volume: 24_000_000,
            error: null,
          },
        ],
      });
      vi.mocked(api.fetchSignals).mockResolvedValue({
        items: [makeCard({ id: 5310, ticker: "0700.HK", signal: "BULLISH" })],
        total: 1,
        page: 1,
        page_size: 100,
      });

      renderList();
      await screen.findByTestId("list-gap-badge-0700.HK");

      const hkMasthead = screen.getByTestId("list-print-masthead");
      expect(hkMasthead.tagName).toBe("SECTION");
      expect(hkMasthead).toHaveTextContent("Market: Hong Kong (HKEX)");
      expect(hkMasthead).toHaveTextContent("2 of 2 visible · 1 covered");
    } finally {
      printSpy.mockRestore();
    }
  });
});

describe("ListBoard 1-Click Gaps (N) Quick Filter & Masthead/Title Audit (Track 54A)", () => {
  it("renders list-filter-gaps (Gaps (2)) for |rounded1| >= 3.0%, filters rows strictly, updates list-print-masthead to Gaps (≥3%), keeps masthead mounted while loading, and hides cleanly when 0 gaps exist", async () => {
    const api = await import("@/lib/api");

    // Verify /list metadata title uses clean UTF-8 em dash (no mojibake)
    expect(listPageMetadata.title).toBe("Watchlist — MarketPulse");

    const quotesWithGaps: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.96, // rounds symmetrically to +3.0% -> qualifies
          change_1w_pct: 4.5,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "TSLA",
          sectors: ["EV & Autonomy"],
          price: 248.1,
          change_1d_pct: -3.4, // -3.4% -> qualifies
          change_1w_pct: -5.1,
          volume: 65_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 2.94, // +2.9% -> below 3.0% threshold
          change_1w_pct: 2.1,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 225.5,
          change_1d_pct: null, // null -> excluded
          change_1w_pct: null,
          volume: 30_000_000,
          error: null,
        },
      ],
    };

    let resolveQuotes!: (value: MarketQuotesResponse) => void;
    const pendingQuotes = new Promise<MarketQuotesResponse>((resolve) => {
      resolveQuotes = resolve;
    });

    vi.mocked(api.fetchMarketQuotes).mockReturnValueOnce(pendingQuotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });

    const renderList = () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      return render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );
    };

    const view = renderList();

    // Masthead mounts unconditionally as <section> even while quotes are still loading
    const loadingMasthead = screen.getByTestId("list-print-masthead");
    expect(loadingMasthead.tagName).toBe("SECTION");
    expect(loadingMasthead).toHaveClass(
      "al-print-block",
      "hidden",
      "border-b-2",
      "border-[var(--al-gold)]",
      "pb-3",
      "mb-4",
      "print:block",
    );
    expect(screen.queryByTestId("list-filter-gaps")).not.toBeInTheDocument();

    // Resolve quotes with 2 gapping rows (NVDA +2.96% -> +3.0%, TSLA -3.4%)
    await act(async () => {
      resolveQuotes(quotesWithGaps);
    });
    await screen.findAllByTestId("list-quote-row");

    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    expect(quickGroup.className).toContain("flex-wrap");
    expect(quickGroup.className).toContain("min-w-0");
    expect(quickGroup.className).toContain("max-w-full");

    const gapsBtn = within(quickGroup).getByTestId("list-filter-gaps");
    expect(gapsBtn).toHaveTextContent("Gaps (2)");
    expect(gapsBtn).toHaveAttribute("aria-pressed", "false");
    expect(gapsBtn).toHaveAttribute("data-active", "false");

    const getVisibleTickers = () =>
      screen
        .queryAllByTestId("list-quote-row")
        .map((el) => el.getAttribute("data-ticker"));

    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "TSLA", "AAPL"]);

    // Clicking Gaps (2) filters table strictly to NVDA (+3.0%) & TSLA (-3.4%) and updates masthead
    fireEvent.click(gapsBtn);
    expect(gapsBtn).toHaveAttribute("aria-pressed", "true");
    expect(gapsBtn).toHaveAttribute("data-active", "true");
    expect(getVisibleTickers()).toEqual(["NVDA", "TSLA"]);

    const masthead = screen.getByTestId("list-print-masthead");
    expect(masthead).toHaveTextContent("Filter: Gaps (≥3%)");
    expect(masthead).toHaveTextContent("2 of 4 visible");

    // Conflicting sector with 0 gaps offers Clear sector filter recovery
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    fireEvent.click(
      within(sectorGroup).getByRole("button", { name: "Cloud & Software" }),
    );
    expect(getVisibleTickers()).toEqual([]);
    expect(
      screen.getByText("No ≥3% gaps in Cloud & Software right now."),
    ).toBeInTheDocument();
    const clearSectorBtn = screen.getByTestId("list-clear-sector-btn");
    fireEvent.click(clearSectorBtn);
    expect(getVisibleTickers()).toEqual(["NVDA", "TSLA"]);
    expect(gapsBtn).toHaveAttribute("aria-pressed", "true");

    // Clicking active Gaps pill toggles back to All and restores all 4 rows
    fireEvent.click(gapsBtn);
    expect(gapsBtn).toHaveAttribute("aria-pressed", "false");
    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "TSLA", "AAPL"]);
    expect(masthead).toHaveTextContent("Filter: All");

    // When 0 stocks have >= 3.0% gaps, list-filter-gaps hides cleanly (zero clutter)
    view.unmount();
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 2.94,
          change_1w_pct: 1.8,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 225.5,
          change_1d_pct: -2.94,
          change_1w_pct: -0.7,
          volume: 30_000_000,
          error: null,
        },
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 92.5,
          change_1d_pct: null,
          change_1w_pct: null,
          volume: 55_000_000,
          error: null,
        },
      ],
    });

    renderList();
    await screen.findAllByTestId("list-quote-row");
    expect(screen.queryByTestId("list-filter-gaps")).not.toBeInTheDocument();
    expect(screen.getByTestId("list-print-masthead").tagName).toBe("SECTION");
  });
});

describe("ListBoard 1-Click Copy TradingView Watchlist (Track 65B)", () => {
  it("formats HKEX leading-zero stripping, US NASDAQ/NYSE mapping (incl. PLTR & SHOP on NASDAQ), unmapped fallback, and order-preserving deduplication", () => {
    // HKEX leading-zero stripping
    expect(formatTradingViewSymbol("0700.HK")).toBe("HKEX:700");
    expect(formatTradingViewSymbol("0005.HK")).toBe("HKEX:5");
    expect(formatTradingViewSymbol("9988.HK")).toBe("HKEX:9988");
    expect(formatTradingViewSymbol("1299.HK")).toBe("HKEX:1299");
    expect(formatTradingViewSymbol("3033.HK")).toBe("HKEX:3033");
    expect(formatTradingViewSymbol(" 0700.hk ")).toBe("HKEX:700");

    // US NASDAQ & NYSE mapping (including PLTR & SHOP accurately on NASDAQ)
    expect(formatTradingViewSymbol("NVDA")).toBe("NASDAQ:NVDA");
    expect(formatTradingViewSymbol("msft")).toBe("NASDAQ:MSFT");
    expect(formatTradingViewSymbol("PLTR")).toBe("NASDAQ:PLTR");
    expect(formatTradingViewSymbol("SHOP")).toBe("NASDAQ:SHOP");
    expect(formatTradingViewSymbol("LLY")).toBe("NYSE:LLY");
    expect(formatTradingViewSymbol("TSM")).toBe("NYSE:TSM");
    expect(formatTradingViewSymbol("JPM")).toBe("NYSE:JPM");
    expect(formatTradingViewSymbol("BABA")).toBe("NYSE:BABA");

    // Unmapped US fallback returns clean normalized bare symbol without mislabeling exchange
    expect(formatTradingViewSymbol("RIVN")).toBe("RIVN");
    expect(formatTradingViewSymbol("  acmr ")).toBe("ACMR");
    expect(formatTradingViewSymbol("   ")).toBe("");

    // Watchlist formatting: normalizes, deduplicates preserving first-seen order, joins with ", "
    expect(
      formatTradingViewWatchlist([
        "NVDA",
        "msft",
        "LLY",
        " nvda ",
        "",
        "   ",
        "TSM",
        "acmr",
        "LLY",
      ]),
    ).toBe("NASDAQ:NVDA, NASDAQ:MSFT, NYSE:LLY, NYSE:TSM, ACMR");

    expect(
      formatTradingViewWatchlist([
        "0700.HK",
        "9988.HK",
        "1299.HK",
        "0005.HK",
        " 0700.hk ",
        "700.HK",
      ]),
    ).toBe("HKEX:700, HKEX:9988, HKEX:1299, HKEX:5");

    expect(formatTradingViewWatchlist(["", "   "])).toBe("");
  });

  it("copies only the currently filtered visible rows on /list (respecting lens, Gaps, and search), flips to emerald ✓ Copied TV (N) for 2s, carries print:hidden, and disables on 0 rows", async () => {
    const api = await import("@/lib/api");

    const usQuotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 3.6, // >= 3.0% gap
          change_1w_pct: 5.2,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 0.9,
          change_1w_pct: 2.1,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -3.2, // <= -3.0% gap
          change_1w_pct: -4.1,
          volume: 4_100_000,
          error: null,
        },
        {
          ticker: "ACMR",
          sectors: ["AI & Semiconductors"],
          price: 26.8,
          change_1d_pct: 4.5, // >= 3.0% gap, unmapped bare symbol
          change_1w_pct: 6.1,
          volume: 1_900_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 6501,
      ticker: "NVDA",
      run_id: "run-6501",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "Demand remains strong.",
      key_catalyst: "Product cycle",
      key_risk: "Supply constraint",
      confidence: 0.9,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-12-20T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(usQuotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 6501, ticker: "NVDA", signal: "BULLISH", confidence: 0.92 }),
        makeCard({ id: 6502, ticker: "LLY", signal: "BEARISH", confidence: 0.88 }),
        makeCard({ id: 6503, ticker: "MSFT", signal: "NEUTRAL", confidence: 0.78 }),
      ],
      total: 3,
      page: 1,
      page_size: 100,
    });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const renderList = () => {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      return render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );
    };

    try {
      const view = renderList();
      await screen.findAllByTestId("list-quote-row");

      const copyTvBtn = screen.getByTestId("list-copy-tv-btn");
      expect(copyTvBtn).not.toBeDisabled();
      expect(copyTvBtn).toHaveTextContent("TradingView");
      expect(copyTvBtn.className).toContain("al-chip-btn");
      expect(copyTvBtn.className).toContain("al-print-hide");
      expect(copyTvBtn.className).toContain("print:hidden");
      expect(copyTvBtn.className).toContain("min-w-0");
      expect(copyTvBtn.className).toContain("max-w-full");
      expect(copyTvBtn.className).toContain("shrink-0");
      expect(copyTvBtn.className).toContain("whitespace-nowrap");
      expect(copyTvBtn.getAttribute("title")).toContain("ACMR, NASDAQ:NVDA, NASDAQ:MSFT, NYSE:LLY");

      // Apply Gaps filter + Commuter lens: visible rows re-order by Commuter lens (NVDA 92%, LLY 88%, uncovered ACMR)
      fireEvent.click(screen.getByTestId("list-filter-gaps"));
      const lensGroup = screen.getByRole("group", { name: /investor lens/i });
      fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));

      expect(
        screen
          .getAllByTestId("list-quote-row")
          .map((el) => el.getAttribute("data-ticker")),
      ).toEqual(["NVDA", "LLY", "ACMR"]);

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyTvBtn);
        await Promise.resolve();
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock).toHaveBeenLastCalledWith(
        "NASDAQ:NVDA, NYSE:LLY, ACMR",
      );
      expect(copyTvBtn).toHaveTextContent("✓ Copied TV (3)");
      expect(copyTvBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyTvBtn.style.color).toBe("var(--al-green-fg)");

      // Confirmation stays active before 2000ms and reverts cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyTvBtn).toHaveTextContent("✓ Copied TV (3)");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyTvBtn).toHaveTextContent("TradingView");
      expect(copyTvBtn.style.backgroundColor).toBe("");

      // Narrow further with ticker search ("LL") -> only LLY visible and copied
      const searchInput = screen.getByLabelText("Filter by ticker");
      fireEvent.change(searchInput, { target: { value: "LL" } });
      expect(
        screen
          .getAllByTestId("list-quote-row")
          .map((el) => el.getAttribute("data-ticker")),
      ).toEqual(["LLY"]);

      await act(async () => {
        fireEvent.click(copyTvBtn);
        await Promise.resolve();
      });
      expect(writeTextMock).toHaveBeenLastCalledWith("NYSE:LLY");
      expect(copyTvBtn).toHaveTextContent("✓ Copied TV (1)");

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyTvBtn).toHaveTextContent("TradingView");

      // Search with 0 matching rows disables the button cleanly
      fireEvent.change(searchInput, { target: { value: "ZZZZZ" } });
      expect(screen.queryAllByTestId("list-quote-row")).toHaveLength(0);
      expect(copyTvBtn).toBeDisabled();
      expect(copyTvBtn).toHaveAttribute(
        "title",
        "No visible stocks to copy for TradingView",
      );

      // Verify HKEX leading-zero formatting in /list HK market
      vi.useRealTimers();
      view.unmount();
      window.localStorage.setItem("marketpulse-market", "hk");
      window.localStorage.removeItem("marketpulse-investor-lens");

      vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
        market: { id: "hk", name: "HK", currency: "HKD" },
        scanned_at: Math.floor(Date.now() / 1000),
        count: 3,
        rows: [
          {
            ticker: "0700.HK",
            sectors: ["HK Tech"],
            price: 412.6,
            change_1d_pct: 2.5,
            change_1w_pct: 4.1,
            volume: 18_000_000,
            error: null,
          },
          {
            ticker: "0005.HK",
            sectors: ["HK Financials"],
            price: 78.2,
            change_1d_pct: 1.2,
            change_1w_pct: 2.0,
            volume: 12_000_000,
            error: null,
          },
          {
            ticker: "9988.HK",
            sectors: ["HK Tech"],
            price: 88.4,
            change_1d_pct: -0.9,
            change_1w_pct: 1.2,
            volume: 24_000_000,
            error: null,
          },
        ],
      });
      vi.mocked(api.fetchSignals).mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        page_size: 100,
      });

      const hkView = renderList();
      await screen.findAllByTestId("list-quote-row");

      const hkCopyTvBtn = screen.getByTestId("list-copy-tv-btn");
      expect(hkCopyTvBtn.getAttribute("title")).toContain(
        "HKEX:700, HKEX:5, HKEX:9988",
      );

      vi.useFakeTimers();
      await act(async () => {
        fireEvent.click(hkCopyTvBtn);
        await Promise.resolve();
      });

      expect(writeTextMock).toHaveBeenLastCalledWith(
        "HKEX:700, HKEX:5, HKEX:9988",
      );
      expect(hkCopyTvBtn).toHaveTextContent("✓ Copied TV (3)");

      // Unmounting while 2s timer is pending cleans up safely with no errors
      hkView.unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });
});

describe("ListBoard In-Place Anti-FOMO Buy Reality Check & Craft Polish (Track 76B)", () => {
  it("renders list-row-buy-check-${ticker} as a sibling button on covered rows only, opens BuyRealityCheckModal in-place hydrated with live spot + earnings catalyst + lazy levels + consensus without resetting /list filters, blocks J/K/I while open, and closes cleanly on Escape", async () => {
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 3.4,
          change_1w_pct: -2.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 165.0,
          change_1d_pct: 1.5,
          change_1w_pct: -2.5,
          volume: 31_000_000,
          error: null,
        },
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 92.5,
          change_1d_pct: 0.9,
          change_1w_pct: 1.2,
          volume: 55_000_000,
          error: null,
        },
      ],
    };

    const makeCard = (overrides: Partial<SignalCard>): SignalCard => ({
      id: 7601,
      ticker: "NVDA",
      run_id: "run-7601",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      one_line: "Hyperscaler demand accelerates.",
      key_catalyst: "Blackwell rack shipments",
      key_risk: "Supply constraint",
      confidence: 0.9,
      signal_type: "supply_chain",
      conviction_stated: true,
      validation_score: "PASSED",
      supply_chain_impact: [],
      sources: [],
      numerical_claims: [],
      sector_context: null,
      created_at: "2026-12-22T10:00:00Z",
      status: "active",
      ...overrides,
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-28",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          dividend_date: null,
          ex_dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // List card omits technical_snapshot so lazy fetchSignalCard hydration is exercised
        makeCard({ id: 7601, ticker: "NVDA", signal: "BULLISH", confidence: 0.9 }),
        makeCard({ id: 7602, ticker: "AMD", signal: "BULLISH", confidence: 0.84 }),
      ],
      total: 2,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue({
      ...makeCard({ id: 7601, ticker: "NVDA", signal: "BULLISH", confidence: 0.9 }),
      price_snapshot: [{ ticker: "NVDA", price: 190.0, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          sma_20: 180.0,
          sma_50: 170.0,
          support_level: 176.0,
          resistance_level: 210.0,
        },
      ],
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );

      // Wait for covered rows & live catalyst cache to hydrate
      await screen.findByTestId("list-catalyst-pill-NVDA");

      const rowByTicker = (ticker: string) => {
        const match = screen
          .getAllByTestId("list-quote-row")
          .find((el) => el.getAttribute("data-ticker") === ticker);
        if (!match) throw new Error(`Row for ${ticker} not found`);
        return match;
      };

      // Covered rows expose list-row-buy-check-${ticker} as a valid sibling button (never nested in <a>)
      const nvdaCheckBtn = within(rowByTicker("NVDA")).getByTestId(
        "list-row-buy-check-NVDA",
      );
      expect(nvdaCheckBtn.tagName).toBe("BUTTON");
      expect(nvdaCheckBtn.closest("a")).toBeNull();
      expect(nvdaCheckBtn).toHaveAttribute("aria-label", "Should I Buy NVDA Now?");
      expect(nvdaCheckBtn).toHaveAttribute(
        "title",
        "Should I Buy Now? — 5-check Anti-FOMO Reality Gate",
      );
      expect(nvdaCheckBtn.className).toContain("print:hidden");
      expect(
        within(rowByTicker("AMD")).getByTestId("list-row-buy-check-AMD"),
      ).toBeInTheDocument();

      // Uncovered row omits the Check button cleanly
      expect(
        within(rowByTicker("PLTR")).queryByTestId("list-row-buy-check-PLTR"),
      ).not.toBeInTheDocument();

      // Activate lens, Setups filter, compare selection, and keyboard focus BEFORE opening modal
      const lensGroup = screen.getByRole("group", { name: /investor lens/i });
      const commuterBtn = within(lensGroup).getByRole("button", { name: /commuter/i });
      fireEvent.click(commuterBtn);
      const setupsBtn = screen.getByTestId("list-setups-only-toggle");
      fireEvent.click(setupsBtn);
      fireEvent.click(screen.getByTestId("list-compare-select-NVDA"));
      expect(screen.getByTestId("list-compare-floating-bar")).toBeInTheDocument();

      fireEvent.keyDown(window, { key: "j" });
      expect(rowByTicker("NVDA")).toHaveAttribute("data-keyboard-focused", "true");

      soundSpy.mockClear();

      // Click Check on NVDA -> plays tick sound & opens BuyRealityCheckModal in-place
      fireEvent.click(
        within(rowByTicker("NVDA")).getByTestId("list-row-buy-check-NVDA"),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const modal = await screen.findByTestId("buy-reality-check-modal");
      expect(modal).toBeInTheDocument();
      expect(within(modal).getByText("NVDA")).toBeInTheDocument();
      expect(within(modal).getByText("NVIDIA")).toBeInTheDocument();
      // Uses live row.price ($196.40) rather than stale snapshot price ($190.00)
      expect(modal).toHaveTextContent("Spot $196.40");

      // Wait for lazy fetchSignalCard hydration of SMA20 / support / resistance
      await waitFor(() => {
        expect(api.fetchSignalCard).toHaveBeenCalledWith(7601);
        expect(within(modal).getByTestId("buy-check-row-chase")).toHaveAttribute(
          "data-status",
          "fail",
        );
      });

      // Verify live earnings catalyst (5d) + consensus (BULLISH · 90% ev) + verdict (DO_NOT_CHASE)
      expect(within(modal).getByTestId("buy-check-row-chase")).toHaveTextContent(
        "+9.1%",
      );
      expect(within(modal).getByTestId("buy-check-row-event")).toHaveAttribute(
        "data-status",
        "fail",
      );
      expect(within(modal).getByTestId("buy-check-row-event")).toHaveTextContent(
        "Earnings in 5d — binary gap trap",
      );
      expect(within(modal).getByTestId("buy-check-row-desk")).toHaveAttribute(
        "data-status",
        "pass",
      );
      expect(within(modal).getByTestId("buy-check-row-desk")).toHaveTextContent(
        "BULLISH · 90% ev",
      );
      expect(within(modal).getByTestId("buy-check-verdict")).toHaveAttribute(
        "data-verdict",
        "DO_NOT_CHASE",
      );

      // While BuyRealityCheckModal is open, J / K / I are blocked completely
      fireEvent.keyDown(window, { key: "j" });
      expect(rowByTicker("NVDA")).toHaveAttribute("data-keyboard-focused", "true");
      expect(rowByTicker("AMD")).not.toHaveAttribute("data-keyboard-focused");

      fireEvent.keyDown(window, { key: "k" });
      expect(rowByTicker("NVDA")).toHaveAttribute("data-keyboard-focused", "true");

      fireEvent.keyDown(window, { key: "i" });
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

      // Layered Escape: first Escape closes BuyRealityCheckModal ONLY — preserving filters, focus & compare bar
      fireEvent.keyDown(window, { key: "Escape" });
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(commuterBtn).toHaveAttribute("aria-pressed", "true");
      expect(setupsBtn).toHaveAttribute("aria-pressed", "true");
      expect(rowByTicker("NVDA")).toHaveAttribute("data-keyboard-focused", "true");
      expect(screen.getByTestId("list-compare-floating-bar")).toBeInTheDocument();

      // Subsequent Escape presses resume ListBoard triage (focus first, then compare bar)
      fireEvent.keyDown(window, { key: "Escape" });
      expect(rowByTicker("NVDA")).not.toHaveAttribute("data-keyboard-focused");
      expect(screen.getByTestId("list-compare-floating-bar")).toBeInTheDocument();

      fireEvent.keyDown(window, { key: "Escape" });
      expect(
        screen.queryByTestId("list-compare-floating-bar"),
      ).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("hydrates HKEX BuyRealityCheckModal directly from embedded raw_pipeline_state without extra fetchSignalCard calls", async () => {
    const api = await import("@/lib/api");
    window.localStorage.setItem("marketpulse-market", "hk");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "hk", name: "HK", currency: "HKD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 2,
      rows: [
        {
          ticker: "0700.HK",
          sectors: ["HK Tech"],
          price: 412.0,
          change_1d_pct: 1.8,
          change_1w_pct: 2.2,
          volume: 18_000_000,
          error: null,
        },
        {
          ticker: "9988.HK",
          sectors: ["HK Tech"],
          price: 88.4,
          change_1d_pct: -0.6,
          change_1w_pct: 1.0,
          volume: 24_000_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Value Analyst",
        description: "Value lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2027-01-27",
          days_to_earnings: 35,
          is_earnings_estimate: true,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          dividend_date: null,
          ex_dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "clear",
        },
      ],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        {
          id: 7610,
          ticker: "0700.HK",
          run_id: "run-7610",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          one_line: "WeChat gaming cash flow compounds.",
          key_catalyst: "Mini-game monetization",
          key_risk: "Regulatory noise",
          confidence: 0.86,
          signal_type: "value",
          conviction_stated: true,
          validation_score: "PASSED",
          supply_chain_impact: [],
          sources: [],
          numerical_claims: [],
          sector_context: null,
          created_at: "2026-12-22T10:00:00Z",
          status: "active",
          raw_pipeline_state: JSON.stringify({
            prices: [{ ticker: "0700.HK", price: 412.0, currency: "HKD" }],
            technicals: [
              {
                ticker: "0700.HK",
                sma_20: 405.0,
                support_level: 392.0,
                resistance_level: 460.0,
              },
            ],
          }),
        } as SignalCard,
      ],
      total: 1,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findByTestId("list-catalyst-pill-0700.HK");

    const hkCheckBtn = screen.getByTestId("list-row-buy-check-0700.HK");
    expect(hkCheckBtn.closest("a")).toBeNull();
    expect(
      screen.queryByTestId("list-row-buy-check-9988.HK"),
    ).not.toBeInTheDocument();

    fireEvent.click(hkCheckBtn);

    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(api.fetchSignalCard).not.toHaveBeenCalled();
    expect(within(modal).getByText("0700.HK")).toBeInTheDocument();
    expect(within(modal).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(modal).toHaveTextContent("HKEX · HKD");
    expect(modal).toHaveTextContent("Spot HK$412.00");
    expect(modal).toHaveTextContent("1 lot = 100 sh");
    expect(within(modal).getByTestId("buy-check-row-rr")).toHaveTextContent("2.4:1");
    expect(within(modal).getByTestId("buy-check-row-event")).toHaveAttribute(
      "data-status",
      "pass",
    );
    expect(within(modal).getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "GO",
    );
  });

  it("applies .al-magnetic-card specular craft (zero al-glass, reduced-motion safe) on summary & spectrum surfaces and fires opt-in playDeskSound('tick') on lens, Setups, Gaps, and TradingView controls", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 3.6,
          change_1w_pct: -2.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 0.7,
          change_1w_pct: 1.1,
          volume: 19_000_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        {
          id: 7621,
          ticker: "NVDA",
          run_id: "run-7621",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          one_line: "Demand check.",
          key_catalyst: "Orders",
          key_risk: "Supply",
          confidence: 0.88,
          signal_type: "supply_chain",
          conviction_stated: true,
          validation_score: "PASSED",
          supply_chain_impact: [],
          sources: [],
          numerical_claims: [],
          sector_context: null,
          created_at: "2026-12-22T10:00:00Z",
          status: "active",
        },
      ],
      total: 1,
      page: 1,
      page_size: 100,
    });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    let reduceMotion = false;
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches:
          query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(16);
        return 1;
      });

    // Lightweight Web Audio stub so opt-in playDeskSound("tick") actually executes end-to-end
    const origAudioCtx = (window as unknown as { AudioContext?: unknown }).AudioContext;
    const oscStart = vi.fn();
    class FakeAudioContext {
      currentTime = 0;
      state = "running";
      destination = {};
      createOscillator() {
        return {
          type: "triangle",
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: oscStart,
          stop: vi.fn(),
          onended: null,
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
      }
    }
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: FakeAudioContext,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );

      const spectrum = await screen.findByTestId("list-coverage-spectrum");
      const summaryStrip = screen.getByTestId("list-summary-strip");

      // Both Coverage Stance Spectrum and all 4 Watchlist Summary tiles use .al-magnetic-card with ZERO .al-glass
      expect(spectrum).toHaveClass("al-magnetic-card");
      expect(spectrum).not.toHaveClass("al-glass");

      const summaryTiles = summaryStrip.querySelectorAll(".al-magnetic-card");
      expect(summaryTiles).toHaveLength(4);
      for (const tile of Array.from(summaryTiles)) {
        expect(tile).not.toHaveClass("al-glass");
      }

      // Pointer tracking updates --mx / --my and respects prefers-reduced-motion: reduce
      vi.spyOn(spectrum, "getBoundingClientRect").mockReturnValue({
        left: 20,
        top: 50,
        right: 620,
        bottom: 150,
        width: 600,
        height: 100,
        x: 20,
        y: 50,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(spectrum, { clientX: 140, clientY: 90 });
      expect(spectrum.style.getPropertyValue("--mx")).toBe("120px");
      expect(spectrum.style.getPropertyValue("--my")).toBe("40px");

      reduceMotion = true;
      fireEvent.mouseMove(spectrum, { clientX: 300, clientY: 120 });
      expect(spectrum.style.getPropertyValue("--mx")).toBe("120px");
      expect(spectrum.style.getPropertyValue("--my")).toBe("40px");

      // While muted (default), clicks invoke playDeskSound("tick") which silently returns false
      const lensGroup = screen.getByRole("group", { name: /investor lens/i });
      fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
      expect(soundSpy.mock.results.at(-1)?.value).toBe(false);
      expect(oscStart).not.toHaveBeenCalled();

      // Enable opt-in desk audio -> lens switches, Setups, Gaps, and TradingView export all emit tick & play tone
      deskAudio.setDeskSoundEnabled(true);
      soundSpy.mockClear();
      oscStart.mockClear();

      fireEvent.click(within(lensGroup).getByRole("button", { name: /swing/i }));
      fireEvent.click(within(lensGroup).getByRole("button", { name: /compounder/i }));
      fireEvent.click(within(lensGroup).getByRole("button", { name: /^all$/i }));
      fireEvent.click(screen.getByTestId("list-setups-only-toggle"));
      fireEvent.click(screen.getByTestId("list-filter-gaps"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("list-copy-tv-btn"));
        await Promise.resolve();
      });

      expect(soundSpy).toHaveBeenCalledTimes(6);
      for (const [arg] of soundSpy.mock.calls) {
        expect(arg).toBe("tick");
      }
      for (const result of soundSpy.mock.results) {
        expect(result.value).toBe(true);
      }
      expect(oscStart).toHaveBeenCalledTimes(6);
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
      Object.defineProperty(window, "AudioContext", {
        configurable: true,
        writable: true,
        value: origAudioCtx,
      });
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });
});

describe("ListBoard Live Personal Holdings Overlay & In Book Filter (Track 83A)", () => {
  it("omits list-filter-in-book and all list-row-in-book-* pills cleanly when portfolio is empty or holds no rows in the active market (0 clutter)", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.1,
          change_1w_pct: 4.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 0.8,
          change_1w_pct: 1.5,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 225.5,
          change_1d_pct: -0.5,
          change_1w_pct: 0.2,
          volume: 30_000_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findAllByTestId("list-quote-row");

    // Empty portfolio: zero In Book filter pill and zero per-row badges
    expect(screen.queryByTestId("list-filter-in-book")).not.toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid^="list-row-in-book-"]'),
    ).toHaveLength(0);

    // Holding a ticker outside the active US market (0700.HK) still keeps US board completely clutter-free
    act(() => {
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 352.0,
        currency: "HKD",
      });
    });

    expect(screen.queryByTestId("list-filter-in-book")).not.toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid^="list-row-in-book-"]'),
    ).toHaveLength(0);
  });

  it("renders list-row-in-book-NVDA ('In Book · 15 sh') without nested <a>, filters strictly with list-filter-in-book ('In Book (1)'), updates list-print-masthead, scopes TradingView copy to NASDAQ:NVDA, plays desk tick, and toggles back cleanly", async () => {
    const api = await import("@/lib/api");

    upsertPortfolioHolding({
      ticker: " nvda ",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 3.4,
          change_1w_pct: -2.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 1.2,
          change_1w_pct: 1.8,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 165.0,
          change_1d_pct: -0.9,
          change_1w_pct: -1.4,
          volume: 28_000_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        {
          id: 8301,
          ticker: "NVDA",
          run_id: "run-8301",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 5,
          one_line: "Blackwell rack shipments accelerate.",
          key_catalyst: "Hyperscaler capex",
          key_risk: "Supply constraint",
          confidence: 0.9,
          signal_type: "supply_chain",
          conviction_stated: true,
          validation_score: "PASSED",
          supply_chain_impact: [],
          sources: [],
          numerical_claims: [],
          sector_context: null,
          created_at: "2026-12-23T10:00:00Z",
          status: "active",
        },
      ],
      total: 1,
      page: 1,
      page_size: 100,
    });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );

      await screen.findAllByTestId("list-quote-row");

      const getVisibleTickers = () =>
        screen
          .queryAllByTestId("list-quote-row")
          .map((el) => el.getAttribute("data-ticker"));

      expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "AMD"]);

      // NVDA row renders compact brushed-gold In Book badge with zero nested <a> tags and zero .al-glass
      const nvdaRow = screen
        .getAllByTestId("list-quote-row")
        .find((el) => el.getAttribute("data-ticker") === "NVDA");
      expect(nvdaRow).toBeDefined();
      expect(nvdaRow!.querySelectorAll("a a")).toHaveLength(0);

      const nvdaInBookBadge = within(nvdaRow!).getByTestId("list-row-in-book-NVDA");
      expect(nvdaInBookBadge.tagName).toBe("SPAN");
      expect(nvdaInBookBadge).toHaveTextContent("In Book · 15 sh");
      expect(nvdaInBookBadge).toHaveAttribute(
        "title",
        "Held in Personal Portfolio Co-Pilot",
      );
      expect(nvdaInBookBadge.className).not.toContain("al-glass");

      // Non-held rows render nothing
      expect(
        screen.queryByTestId("list-row-in-book-MSFT"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("list-row-in-book-AMD"),
      ).not.toBeInTheDocument();

      // Quick filter group displays In Book (1) pill with print:hidden right beside Setups & Gaps
      const quickGroup = screen.getByRole("group", {
        name: /quick desk intuition filters/i,
      });
      const inBookBtn = within(quickGroup).getByTestId("list-filter-in-book");
      expect(inBookBtn).toHaveTextContent("In Book (1)");
      expect(inBookBtn).toHaveAttribute("aria-pressed", "false");
      expect(inBookBtn).toHaveAttribute("data-active", "false");
      expect(inBookBtn.className).toContain("print:hidden");
      expect(inBookBtn.className).not.toContain("al-glass");

      soundSpy.mockClear();

      // Click In Book (1) -> plays tick, filters strictly to NVDA, updates print masthead, scopes TradingView copy
      fireEvent.click(inBookBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookBtn).toHaveAttribute("aria-pressed", "true");
      expect(inBookBtn).toHaveAttribute("data-active", "true");
      expect(getVisibleTickers()).toEqual(["NVDA"]);

      const masthead = screen.getByTestId("list-print-masthead");
      expect(masthead).toHaveTextContent("Filter: In Book");
      expect(masthead).toHaveTextContent("1 of 3 visible");

      const copyTvBtn = screen.getByTestId("list-copy-tv-btn");
      await act(async () => {
        fireEvent.click(copyTvBtn);
        await Promise.resolve();
      });
      expect(writeTextMock).toHaveBeenLastCalledWith("NASDAQ:NVDA");
      expect(copyTvBtn).toHaveTextContent("✓ Copied TV (1)");

      // Click In Book (1) again -> plays tick and toggles cleanly back to all 3 rows
      soundSpy.mockClear();
      fireEvent.click(inBookBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookBtn).toHaveAttribute("aria-pressed", "false");
      expect(inBookBtn).toHaveAttribute("data-active", "false");
      expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "AMD"]);
      expect(masthead).toHaveTextContent("Filter: All");
    } finally {
      soundSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it("composes In Book with lens & search, recovers cleanly via 1-click clear on conflicting filters, formats large share counts, and reacts live to portfolio clearing", async () => {
    const api = await import("@/lib/api");

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 1000,
      avgCost: 438.0,
      currency: "USD",
    });

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 1.8,
          change_1w_pct: 3.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 0.4,
          change_1w_pct: 1.2,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.1,
          change_1w_pct: -2.0,
          volume: 4_100_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Value Analyst",
        description: "Value lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        {
          id: 8311,
          ticker: "MSFT",
          run_id: "run-8311",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 5,
          one_line: "Cloud backlog compounds steadily.",
          key_catalyst: "Azure enterprise renewals",
          key_risk: "Capex pacing",
          confidence: 0.94,
          signal_type: "value",
          conviction_stated: true,
          validation_score: "PASSED",
          supply_chain_impact: [],
          sources: [],
          numerical_claims: [],
          sector_context: null,
          created_at: "2026-12-23T10:00:00Z",
          status: "active",
        },
        {
          id: 8312,
          ticker: "NVDA",
          run_id: "run-8312",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          one_line: "AI compute demand holds firm.",
          key_catalyst: "Rack shipments",
          key_risk: "Export controls",
          confidence: 0.82,
          signal_type: "value",
          conviction_stated: true,
          validation_score: "PASSED",
          supply_chain_impact: [],
          sources: [],
          numerical_claims: [],
          sector_context: null,
          created_at: "2026-12-23T10:00:00Z",
          status: "active",
        },
      ],
      total: 2,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findAllByTestId("list-quote-row");

    const getVisibleTickers = () =>
      screen
        .queryAllByTestId("list-quote-row")
        .map((el) => el.getAttribute("data-ticker"));

    // Verify locale-formatted share count and In Book (2) pill
    expect(screen.getByTestId("list-row-in-book-MSFT")).toHaveTextContent(
      "In Book · 1,000 sh",
    );
    const inBookBtn = screen.getByTestId("list-filter-in-book");
    expect(inBookBtn).toHaveTextContent("In Book (2)");

    // Activate In Book (2) + Commuter lens -> strictly held rows ordered by evidence (MSFT 94% before NVDA 82%)
    fireEvent.click(inBookBtn);
    const lensGroup = screen.getByRole("group", { name: /investor lens/i });
    fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));
    expect(getVisibleTickers()).toEqual(["MSFT", "NVDA"]);

    const masthead = screen.getByTestId("list-print-masthead");
    expect(masthead).toHaveTextContent("Lens: Commuter");
    expect(masthead).toHaveTextContent("Filter: In Book");

    // Combine In Book with conflicting search ("LLY") -> 0 rows + 1-click Clear In Book filter recovery
    const searchInput = screen.getByLabelText("Filter by ticker");
    fireEvent.change(searchInput, { target: { value: "LLY" } });
    expect(getVisibleTickers()).toEqual([]);
    expect(
      screen.getByText("No In Book holdings match this filter"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("list-clear-in-book-btn"));
    expect(getVisibleTickers()).toEqual(["LLY"]);
    expect(inBookBtn).toHaveAttribute("aria-pressed", "false");

    // Clear search, re-enable In Book, and combine with conflicting sector ("Healthcare") -> 1-click Clear sector filter
    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(inBookBtn);
    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    fireEvent.click(within(sectorGroup).getByRole("button", { name: "Healthcare" }));
    expect(getVisibleTickers()).toEqual([]);
    expect(
      screen.getByText("No In Book holdings in Healthcare right now."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("list-clear-sector-btn"));
    expect(getVisibleTickers()).toEqual(["MSFT", "NVDA"]);
    expect(inBookBtn).toHaveAttribute("aria-pressed", "true");

    // Clearing portfolio live removes pill & badges and unblocks all rows automatically
    act(() => {
      clearPortfolioState();
    });
    expect(screen.queryByTestId("list-filter-in-book")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("list-row-in-book-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("list-row-in-book-MSFT"),
    ).not.toBeInTheDocument();
    expect(getVisibleTickers()).toEqual(["MSFT", "NVDA", "LLY"]);
  });
});

describe("ListBoard Mobile Non-Truncating In Book Pill & Stagger Choreography (Track 84B)", () => {
  it("renders list-row-in-book-NVDA with shrink-0 whitespace-nowrap inside a wrapping metadata container and applies .al-stagger-in with --stagger-idx capped at 8 across filter/lens transitions", async () => {
    const api = await import("@/lib/api");

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 200,
      avgCost: 438.0,
      currency: "USD",
    });

    const tickers = [
      { ticker: "NVDA", sector: "AI & Semiconductors", price: 196.4, d1: 3.6, w1: -2.1 },
      { ticker: "MSFT", sector: "Cloud & Software", price: 448.2, d1: 2.2, w1: 1.4 },
      { ticker: "AAPL", sector: "Consumer Tech", price: 228.0, d1: 1.9, w1: 0.9 },
      { ticker: "AMD", sector: "AI & Semiconductors", price: 165.0, d1: 1.7, w1: 3.1 },
      { ticker: "AMZN", sector: "Cloud & Software", price: 212.5, d1: 1.5, w1: 2.0 },
      { ticker: "AVGO", sector: "AI & Semiconductors", price: 179.3, d1: 1.3, w1: 1.8 },
      { ticker: "GOOGL", sector: "Cloud & Software", price: 184.1, d1: 1.1, w1: 0.6 },
      { ticker: "META", sector: "Consumer Tech", price: 595.0, d1: 0.9, w1: 1.2 },
      { ticker: "TSLA", sector: "EV & Autonomy", price: 262.4, d1: 0.7, w1: -0.4 },
      { ticker: "LLY", sector: "Healthcare", price: 785.0, d1: 0.5, w1: -1.0 },
      { ticker: "NFLX", sector: "Consumer Tech", price: 690.0, d1: 0.3, w1: 0.4 },
    ];

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: tickers.length,
      rows: tickers.map((t) => ({
        ticker: t.ticker,
        sectors: [t.sector],
        price: t.price,
        change_1d_pct: t.d1,
        change_1w_pct: t.w1,
        volume: 25_000_000,
        error: null,
      })),
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-05-01T00:00:00Z",
        updated_at: null,
      },
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        {
          id: 8401,
          ticker: "NVDA",
          run_id: "run-8401",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 5,
          one_line: "Rack shipments accelerate across hyperscalers.",
          key_catalyst: "Blackwell ramp",
          key_risk: "Lead times",
          confidence: 0.91,
          signal_type: "supply_chain",
          conviction_stated: true,
          validation_score: "PASSED",
          supply_chain_impact: [],
          sources: [],
          numerical_claims: [],
          sector_context: null,
          created_at: "2026-12-23T10:00:00Z",
          status: "active",
        },
        {
          id: 8402,
          ticker: "MSFT",
          run_id: "run-8402",
          agent_id: 1,
          signal: "BULLISH",
          conviction: 4,
          one_line: "Azure AI commitments expand.",
          key_catalyst: "Enterprise renewals",
          key_risk: "Capex pacing",
          confidence: 0.86,
          signal_type: "supply_chain",
          conviction_stated: true,
          validation_score: "PASSED",
          supply_chain_impact: [],
          sources: [],
          numerical_claims: [],
          sector_context: null,
          created_at: "2026-12-23T10:00:00Z",
          status: "active",
        },
      ],
      total: 2,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    const rows = await screen.findAllByTestId("list-quote-row");
    expect(rows).toHaveLength(11);

    // 1. Mobile P2 regression: In Book pills must NOT be squeezed/truncated and must sit in a wrapping flex container
    const nvdaPill = screen.getByTestId("list-row-in-book-NVDA");
    expect(nvdaPill).toHaveTextContent("In Book · 15 sh");
    expect(nvdaPill).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(nvdaPill.className).not.toContain("overflow-hidden");
    expect(nvdaPill.className).not.toContain("truncate");
    expect(nvdaPill.className).not.toContain("al-glass");
    expect(nvdaPill.querySelector(".truncate")).toBeNull();

    const nvdaPillWrapper = nvdaPill.parentElement;
    expect(nvdaPillWrapper).not.toBeNull();
    expect(nvdaPillWrapper).toHaveClass(
      "flex-wrap",
      "items-center",
      "gap-x-2",
      "gap-y-1",
      "basis-full",
    );

    const msftPill = screen.getByTestId("list-row-in-book-MSFT");
    expect(msftPill).toHaveTextContent("In Book · 200 sh");
    expect(msftPill).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(msftPill.querySelector(".truncate")).toBeNull();

    // 2. Fluid stagger entrance choreography: every row carries .al-stagger-in and caps --stagger-idx at 8
    rows.forEach((row, idx) => {
      expect(row).toHaveClass("al-stagger-in");
      expect(row.className).not.toContain("al-glass");
      expect(row.style.getPropertyValue("--stagger-idx")).toBe(
        String(Math.min(idx, 8)),
      );
    });
    expect(rows[9].style.getPropertyValue("--stagger-idx")).toBe("8");
    expect(rows[10].style.getPropertyValue("--stagger-idx")).toBe("8");

    // 3. Discrete filter & lens transitions replay the stagger wave by remounting the list container
    const initialUl = rows[0].closest("ul");
    expect(initialUl).not.toBeNull();

    // Click In Book (2) -> remounts <ul> with fresh 0..1 stagger indices
    const inBookBtn = screen.getByTestId("list-filter-in-book");
    fireEvent.click(inBookBtn);
    const inBookRows = screen.getAllByTestId("list-quote-row");
    expect(inBookRows).toHaveLength(2);
    const inBookUl = inBookRows[0].closest("ul");
    expect(inBookUl).not.toBe(initialUl);
    expect(inBookRows[0].style.getPropertyValue("--stagger-idx")).toBe("0");
    expect(inBookRows[1].style.getPropertyValue("--stagger-idx")).toBe("1");

    // Toggle In Book off, then click Gaps -> remounts <ul>
    fireEvent.click(inBookBtn);
    const allAgainUl = screen.getAllByTestId("list-quote-row")[0].closest("ul");
    expect(allAgainUl).not.toBe(inBookUl);

    fireEvent.click(screen.getByTestId("list-filter-gaps"));
    const gapRows = screen.getAllByTestId("list-quote-row");
    expect(gapRows).toHaveLength(1);
    const gapsUl = gapRows[0].closest("ul");
    expect(gapsUl).not.toBe(allAgainUl);
    expect(gapRows[0]).toHaveClass("al-stagger-in");
    expect(gapRows[0].style.getPropertyValue("--stagger-idx")).toBe("0");

    // Click Setups -> remounts <ul>
    fireEvent.click(screen.getByTestId("list-setups-only-toggle"));
    const setupRows = screen.getAllByTestId("list-quote-row");
    expect(setupRows).toHaveLength(2);
    const setupsUl = setupRows[0].closest("ul");
    expect(setupsUl).not.toBe(gapsUl);

    // Switch Investor Lens to Commuter -> remounts <ul>
    const lensGroup = screen.getByRole("group", { name: /investor lens/i });
    fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));
    const commuterUl = screen.getAllByTestId("list-quote-row")[0].closest("ul");
    expect(commuterUl).not.toBe(setupsUl);

    // Free-text search typing does NOT remount <ul> per keystroke
    const searchInput = screen.getByLabelText("Filter by ticker");
    fireEvent.change(searchInput, { target: { value: "NV" } });
    const searchedRows = screen.getAllByTestId("list-quote-row");
    expect(searchedRows).toHaveLength(1);
    expect(searchedRows[0].closest("ul")).toBe(commuterUl);
  });
});

describe("ListBoard Direct Row Pin, Conditional Pinned Filter & Evidence/Conviction Sorts (Track 88C)", () => {
  const makeCard88C = (overrides: Partial<SignalCard>): SignalCard => ({
    id: 8800,
    ticker: "NVDA",
    run_id: "run-8800",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler demand holds firm.",
    key_catalyst: "Blackwell rack ramp",
    key_risk: "Supply bottlenecks",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-23T10:00:00Z",
    status: "active",
    ...overrides,
  });

  const builtinAgents88C: AgentSummary[] = [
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

  it("toggles pinned-tickers-store live via sibling list-row-pin-${ticker} buttons on both covered & uncovered rows, plays tick audio, and reveals list-filter-pinned scoped to the active market", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.5,
          change_1w_pct: 4.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 1.1,
          change_1w_pct: 1.8,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 92.5,
          change_1d_pct: 0.4,
          change_1w_pct: 2.0,
          volume: 55_000_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(builtinAgents88C);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard88C({ id: 8801, ticker: "NVDA", confidence: 0.91, conviction: 5 }),
        makeCard88C({ id: 8802, ticker: "MSFT", confidence: 0.85, conviction: 4 }),
      ],
      total: 2,
      page: 1,
      page_size: 100,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );

      await screen.findAllByTestId("list-quote-row");

      // 0 pinned in US -> list-filter-pinned stays completely hidden
      expect(screen.queryByTestId("list-filter-pinned")).not.toBeInTheDocument();

      // Pinning an HKEX ticker outside the active US market keeps US list-filter-pinned hidden
      act(() => {
        togglePinnedTicker("0700.HK");
      });
      expect(screen.queryByTestId("list-filter-pinned")).not.toBeInTheDocument();

      // Both covered (NVDA) and uncovered (PLTR) rows expose a valid sibling <button type="button"> NEVER nested in <a>
      const nvdaPinBtn = screen.getByTestId("list-row-pin-NVDA");
      const pltrPinBtn = screen.getByTestId("list-row-pin-PLTR");

      for (const [btn, sym] of [
        [nvdaPinBtn, "NVDA"],
        [pltrPinBtn, "PLTR"],
      ] as const) {
        expect(btn.tagName).toBe("BUTTON");
        expect(btn).toHaveAttribute("type", "button");
        expect(btn.closest("a")).toBeNull();
        expect(btn).toHaveAttribute("aria-pressed", "false");
        expect(btn).toHaveAttribute("aria-label", `Pin ${sym}`);
        expect(btn.className).toContain("print:hidden");
        expect(btn.querySelector("svg")).toHaveAttribute("fill", "none");
      }

      // Click pin on covered NVDA -> syncs store, fills brushed-gold star, plays tick, reveals Pinned (1)
      soundSpy.mockClear();
      fireEvent.click(nvdaPinBtn);
      expect(isTickerPinned("NVDA")).toBe(true);
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(nvdaPinBtn).toHaveAttribute("aria-label", "Unpin NVDA");
      expect(nvdaPinBtn.querySelector("svg")).toHaveAttribute("fill", "currentColor");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const pinnedFilterBtn = screen.getByTestId("list-filter-pinned");
      expect(pinnedFilterBtn).toHaveTextContent("Pinned (1)");
      expect(pinnedFilterBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinnedFilterBtn).toHaveClass("shrink-0", "whitespace-nowrap", "print:hidden");

      // Click pin on uncovered PLTR -> increments Pinned (2), store contains both newest-first
      soundSpy.mockClear();
      fireEvent.click(pltrPinBtn);
      expect(isTickerPinned("PLTR")).toBe(true);
      expect(readPinnedTickers()).toEqual(["PLTR", "NVDA", "0700.HK"]);
      expect(pltrPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pltrPinBtn).toHaveAttribute("aria-label", "Unpin PLTR");
      expect(pinnedFilterBtn).toHaveTextContent("Pinned (2)");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Unpinning both removes list-filter-pinned cleanly
      fireEvent.click(nvdaPinBtn);
      expect(pinnedFilterBtn).toHaveTextContent("Pinned (1)");
      fireEvent.click(pltrPinBtn);
      expect(screen.queryByTestId("list-filter-pinned")).not.toBeInTheDocument();
      expect(readPinnedTickers()).toEqual(["0700.HK"]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("filters strictly to pinned rows via list-filter-pinned, composes with Investor Lens & search, updates list-print-masthead & TradingView export, and plays tick audio", async () => {
    const api = await import("@/lib/api");

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    togglePinnedTicker("NVDA");
    togglePinnedTicker("MSFT");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.8,
          change_1w_pct: 3.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 0.7,
          change_1w_pct: 1.5,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -1.1,
          change_1w_pct: -2.0,
          volume: 4_100_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(builtinAgents88C);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard88C({ id: 8811, ticker: "NVDA", confidence: 0.82, conviction: 4 }),
        makeCard88C({ id: 8812, ticker: "MSFT", confidence: 0.94, conviction: 5 }),
        makeCard88C({ id: 8813, ticker: "LLY", signal: "BEARISH", confidence: 0.89, conviction: 4 }),
      ],
      total: 3,
      page: 1,
      page_size: 100,
    });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );

      await screen.findAllByTestId("list-quote-row");

      const getVisibleTickers = () =>
        screen
          .queryAllByTestId("list-quote-row")
          .map((el) => el.getAttribute("data-ticker"));

      expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "LLY"]);

      // Quick filter group places Pinned (2) right next to In Book (1)
      const quickGroup = screen.getByRole("group", {
        name: /quick desk intuition filters/i,
      });
      const inBookBtn = within(quickGroup).getByTestId("list-filter-in-book");
      const pinnedBtn = within(quickGroup).getByTestId("list-filter-pinned");
      expect(inBookBtn.nextElementSibling).toBe(pinnedBtn);
      expect(pinnedBtn).toHaveTextContent("Pinned (2)");

      // Activate Pinned (2) -> plays tick, filters strictly to NVDA + MSFT, updates print masthead & TV copy
      soundSpy.mockClear();
      fireEvent.click(pinnedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(pinnedBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinnedBtn).toHaveAttribute("data-active", "true");
      expect(getVisibleTickers()).toEqual(["NVDA", "MSFT"]);

      const masthead = screen.getByTestId("list-print-masthead");
      expect(masthead).toHaveTextContent("Filter: Pinned");
      expect(masthead).toHaveTextContent("2 of 3 visible");

      const copyTvBtn = screen.getByTestId("list-copy-tv-btn");
      await act(async () => {
        fireEvent.click(copyTvBtn);
        await Promise.resolve();
      });
      expect(writeTextMock).toHaveBeenLastCalledWith("NASDAQ:NVDA, NASDAQ:MSFT");

      // Compose with Commuter lens -> ranks MSFT (94%) before NVDA (82%)
      const lensGroup = screen.getByRole("group", { name: /investor lens/i });
      fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));
      expect(getVisibleTickers()).toEqual(["MSFT", "NVDA"]);
      expect(masthead).toHaveTextContent("Lens: Commuter");
      expect(masthead).toHaveTextContent("Filter: Pinned");

      // Compose with ticker search -> narrows cleanly to NVDA
      const searchInput = screen.getByLabelText("Filter by ticker");
      fireEvent.change(searchInput, { target: { value: "NV" } });
      expect(getVisibleTickers()).toEqual(["NVDA"]);

      // Clicking Pinned (2) again toggles filter back off cleanly
      fireEvent.change(searchInput, { target: { value: "" } });
      soundSpy.mockClear();
      fireEvent.click(pinnedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(pinnedBtn).toHaveAttribute("aria-pressed", "false");
      expect(getVisibleTickers()).toEqual(["MSFT", "LLY", "NVDA"]);
      expect(masthead).toHaveTextContent("Filter: All");
    } finally {
      soundSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
      });
    }
  });

  it("recovers cleanly when unpinning the last visible pinned row, on conflicting sector/search filters, and on external clearPinnedTickers()", async () => {
    const api = await import("@/lib/api");

    togglePinnedTicker("NVDA");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.2,
          change_1w_pct: 3.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 1.0,
          change_1w_pct: 1.4,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "LLY",
          sectors: ["Healthcare"],
          price: 785.0,
          change_1d_pct: -0.9,
          change_1w_pct: -1.6,
          volume: 4_100_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(builtinAgents88C);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findAllByTestId("list-quote-row");

    const getVisibleTickers = () =>
      screen
        .queryAllByTestId("list-quote-row")
        .map((el) => el.getAttribute("data-ticker"));

    // 1. Activate Pinned (1) -> strictly NVDA -> unpin NVDA directly from the row -> auto-resets cleanly to all 3 rows
    fireEvent.click(screen.getByTestId("list-filter-pinned"));
    expect(getVisibleTickers()).toEqual(["NVDA"]);

    fireEvent.click(screen.getByTestId("list-row-pin-NVDA"));
    expect(screen.queryByTestId("list-filter-pinned")).not.toBeInTheDocument();
    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "LLY"]);

    // Re-pinning MSFT later stays on All (does NOT snap back into Pinned mode)
    fireEvent.click(screen.getByTestId("list-row-pin-MSFT"));
    expect(screen.getByTestId("list-filter-pinned")).toHaveAttribute("aria-pressed", "false");
    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "LLY"]);

    // 2. Conflicting sector while Pinned is active -> 1-click Clear sector filter recovers cleanly
    fireEvent.click(screen.getByTestId("list-row-pin-NVDA"));
    fireEvent.click(screen.getByTestId("list-filter-pinned"));
    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT"]);

    const sectorGroup = screen.getByRole("group", { name: /filter by sector/i });
    fireEvent.click(within(sectorGroup).getByRole("button", { name: "Healthcare" }));
    expect(getVisibleTickers()).toEqual([]);
    expect(screen.getByText("No pinned stocks in Healthcare right now.")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("list-clear-sector-btn"));
    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT"]);

    // 3. Unpinning the last visible pinned row under search ("NV") while MSFT remains pinned -> 1-click Clear Pinned filter recovers
    const searchInput = screen.getByLabelText("Filter by ticker");
    fireEvent.change(searchInput, { target: { value: "NV" } });
    expect(getVisibleTickers()).toEqual(["NVDA"]);

    fireEvent.click(screen.getByTestId("list-row-pin-NVDA"));
    expect(getVisibleTickers()).toEqual([]);
    expect(screen.getByText("No pinned stocks match this filter")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("list-clear-pinned-btn"));
    expect(getVisibleTickers()).toEqual(["NVDA"]);

    // 4. Clearing pinned ideas externally while Pinned is active unblocks all rows automatically
    fireEvent.change(searchInput, { target: { value: "" } });
    fireEvent.click(screen.getByTestId("list-filter-pinned"));
    expect(getVisibleTickers()).toEqual(["MSFT"]);

    act(() => {
      clearPinnedTickers();
    });
    expect(screen.queryByTestId("list-filter-pinned")).not.toBeInTheDocument();
    expect(getVisibleTickers()).toEqual(["NVDA", "MSFT", "LLY"]);
  });

  it("ranks covered rows deterministically by audited Evidence score (%) via list-sort-evidence above uncovered rows, playing opt-in tick audio", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 6,
      rows: [
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 92.5,
          change_1d_pct: 6.5,
          change_1w_pct: 9.0,
          volume: 55_000_000,
          error: null,
        },
        {
          ticker: "AMD",
          sectors: ["AI & Semiconductors"],
          price: 165.0,
          change_1d_pct: 3.0,
          change_1w_pct: 4.2,
          volume: 28_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: 1.5,
          change_1w_pct: 2.0,
          volume: 19_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 228.0,
          change_1d_pct: 0.2,
          change_1w_pct: 0.8,
          volume: 30_000_000,
          error: null,
        },
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: -0.8,
          change_1w_pct: -1.2,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "ZETA",
          sectors: ["Cloud & Software"],
          price: 24.5,
          change_1d_pct: -2.0,
          change_1w_pct: -3.5,
          volume: 4_000_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(builtinAgents88C);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard88C({ id: 8821, ticker: "AMD", confidence: 0.76, conviction: 4 }),
        makeCard88C({ id: 8822, ticker: "MSFT", confidence: 0.88, conviction: 4 }),
        makeCard88C({ id: 8823, ticker: "AAPL", confidence: 0.88, conviction: 3 }),
        makeCard88C({ id: 8824, ticker: "NVDA", confidence: 0.94, conviction: 5 }),
      ],
      total: 4,
      page: 1,
      page_size: 100,
    });

    const origAudioCtx = window.AudioContext;
    const oscStart = vi.fn();
    class MockAudioContext {
      currentTime = 0;
      state = "running";
      destination = {};
      resume = vi.fn().mockResolvedValue(undefined);
      createOscillator() {
        return {
          type: "sine",
          frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
          start: oscStart,
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
    }
    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: MockAudioContext,
    });
    deskAudio.setDeskSoundEnabled(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );

      await screen.findAllByTestId("list-quote-row");

      const getOrder = () =>
        screen
          .getAllByTestId("list-quote-row")
          .map((row) => row.getAttribute("data-ticker"));

      // Default sort remains 1D descending
      expect(screen.getByTestId("list-sort-1d")).toHaveAttribute("aria-pressed", "true");
      expect(getOrder()).toEqual(["PLTR", "AMD", "MSFT", "AAPL", "NVDA", "ZETA"]);

      // Click Evidence -> ranks NVDA (94%), AAPL & MSFT (88% tie-broken A–Z), AMD (76%), then uncovered PLTR & ZETA (A–Z)
      const evidenceBtn = screen.getByTestId("list-sort-evidence");
      expect(evidenceBtn).toHaveClass("shrink-0", "whitespace-nowrap");
      soundSpy.mockClear();
      oscStart.mockClear();

      fireEvent.click(evidenceBtn);
      expect(evidenceBtn).toHaveAttribute("aria-pressed", "true");
      expect(evidenceBtn).toHaveAttribute("data-active", "true");
      expect(getOrder()).toEqual(["NVDA", "AAPL", "MSFT", "AMD", "PLTR", "ZETA"]);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(oscStart).toHaveBeenCalledTimes(1);
    } finally {
      soundSpy.mockRestore();
      Object.defineProperty(window, "AudioContext", {
        configurable: true,
        writable: true,
        value: origAudioCtx,
      });
    }
  });

  it("ranks covered rows deterministically by mean desk Conviction (X/5) via list-sort-conviction with evidence & ticker tie-breakers, playing opt-in tick audio", async () => {
    const api = await import("@/lib/api");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 7,
      rows: [
        { ticker: "PLTR", sectors: ["Cloud & Software"], price: 92.5, change_1d_pct: 5.5, change_1w_pct: 8.0, volume: 55_000_000, error: null },
        { ticker: "TSLA", sectors: ["EV & Autonomy"], price: 258.0, change_1d_pct: 3.1, change_1w_pct: 4.0, volume: 48_000_000, error: null },
        { ticker: "AMD", sectors: ["AI & Semiconductors"], price: 165.0, change_1d_pct: 2.0, change_1w_pct: 2.5, volume: 28_000_000, error: null },
        { ticker: "MSFT", sectors: ["Cloud & Software"], price: 448.2, change_1d_pct: 1.2, change_1w_pct: 1.5, volume: 19_000_000, error: null },
        { ticker: "META", sectors: ["Consumer Tech"], price: 595.0, change_1d_pct: 0.9, change_1w_pct: 1.1, volume: 14_000_000, error: null },
        { ticker: "AAPL", sectors: ["Consumer Tech"], price: 228.0, change_1d_pct: 0.4, change_1w_pct: 0.6, volume: 30_000_000, error: null },
        { ticker: "NVDA", sectors: ["AI & Semiconductors"], price: 196.4, change_1d_pct: -0.5, change_1w_pct: -0.9, volume: 42_000_000, error: null },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(builtinAgents88C);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        // NVDA mean conviction = (5 + 4) / 2 = 4.5, evidence 84%
        makeCard88C({ id: 8831, ticker: "NVDA", agent_id: 1, conviction: 5, confidence: 0.86 }),
        makeCard88C({ id: 8832, ticker: "NVDA", agent_id: 2, conviction: 4, confidence: 0.82 }),
        // AAPL & MSFT tied at conviction 4.0 and evidence 92% -> AAPL before MSFT
        makeCard88C({ id: 8833, ticker: "MSFT", agent_id: 1, conviction: 4, confidence: 0.92 }),
        makeCard88C({ id: 8834, ticker: "AAPL", agent_id: 1, conviction: 4, confidence: 0.92 }),
        // AMD conviction 4.0, lower evidence 80% -> after MSFT
        makeCard88C({ id: 8835, ticker: "AMD", agent_id: 1, conviction: 4, confidence: 0.8 }),
        // TSLA mean conviction = (2 + 3) / 2 = 2.5, high evidence 91%
        makeCard88C({ id: 8836, ticker: "TSLA", agent_id: 1, conviction: 2, confidence: 0.92 }),
        makeCard88C({ id: 8837, ticker: "TSLA", agent_id: 2, conviction: 3, confidence: 0.9 }),
        // META covered with unstated conviction (-1) but 86% evidence -> ranks above uncovered PLTR (-1, -1)
        makeCard88C({ id: 8838, ticker: "META", agent_id: 1, conviction: 0, conviction_stated: false, confidence: 0.86 }),
      ],
      total: 8,
      page: 1,
      page_size: 100,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <OvernightProvider>
              <ListBoard />
            </OvernightProvider>
          </MarketProvider>
        </QueryClientProvider>,
      );

      await screen.findAllByTestId("list-quote-row");

      const getOrder = () =>
        screen
          .getAllByTestId("list-quote-row")
          .map((row) => row.getAttribute("data-ticker"));

      const convictionBtn = screen.getByTestId("list-sort-conviction");
      expect(convictionBtn).toHaveClass("shrink-0", "whitespace-nowrap");
      soundSpy.mockClear();

      fireEvent.click(convictionBtn);
      expect(convictionBtn).toHaveAttribute("aria-pressed", "true");
      expect(convictionBtn).toHaveAttribute("data-active", "true");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(getOrder()).toEqual(["NVDA", "AAPL", "MSFT", "AMD", "TSLA", "META", "PLTR"]);

      // Respects Investor Lens cleanly (consistent with 1D/1W/A-Z) and restores Conviction sort on lens reset
      const lensGroup = screen.getByRole("group", { name: /investor lens/i });
      fireEvent.click(within(lensGroup).getByRole("button", { name: /commuter/i }));
      expect(convictionBtn).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(screen.getByTestId("investor-lens-reset"));
      expect(getOrder()).toEqual(["NVDA", "AAPL", "MSFT", "AMD", "TSLA", "META", "PLTR"]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces zero .al-glass, zero nested <button> inside <a>, and mobile non-truncating wrapping across upgraded ListBoard controls", async () => {
    const api = await import("@/lib/api");

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    togglePinnedTicker("NVDA");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 3.4,
          change_1w_pct: -2.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "PLTR",
          sectors: ["Cloud & Software"],
          price: 92.5,
          change_1d_pct: 1.0,
          change_1w_pct: 1.5,
          volume: 55_000_000,
          error: null,
        },
      ],
    });
    vi.mocked(api.fetchAgents).mockResolvedValue(builtinAgents88C);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      latest: {},
    } as unknown as PerformanceReport);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeCard88C({ id: 8841, ticker: "NVDA", confidence: 0.91, conviction: 5 })],
      total: 1,
      page: 1,
      page_size: 100,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <OvernightProvider>
            <ListBoard />
          </OvernightProvider>
        </MarketProvider>
      </QueryClientProvider>,
    );

    await screen.findAllByTestId("list-quote-row");

    // 1. 100% zero .al-glass anywhere in upgraded ListBoard DOM
    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);

    // 2. Zero nested <button> inside <a> and zero nested <a> inside <a>
    expect(container.querySelectorAll("a button")).toHaveLength(0);
    expect(container.querySelectorAll("a a")).toHaveLength(0);

    // 3. Mobile 390x844 wrapping & non-truncation invariants intact
    const sortGroup = screen.getByRole("group", { name: /sort stocks/i });
    expect(sortGroup).toHaveClass("flex-wrap");
    for (const id of [
      "list-sort-1d",
      "list-sort-1w",
      "list-sort-evidence",
      "list-sort-conviction",
      "list-sort-ticker",
    ]) {
      expect(screen.getByTestId(id)).toHaveClass("shrink-0", "whitespace-nowrap");
    }

    expect(screen.getByTestId("list-filter-pinned")).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(screen.getByTestId("list-filter-in-book")).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(screen.getByTestId("list-row-in-book-NVDA")).toHaveClass("shrink-0", "whitespace-nowrap");
  });
});

describe("Cycle 109 Track 109C: Sleep-Well Heat Ceiling Quick-Tuner & Copy Risk Brief", () => {
  const fourDirectionalRows: WatchlistRiskRow[] = [
    { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
    { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
    { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 80 },
    { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
    { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 78 },
  ];

  it("tunes the Sleep-Well heat ceiling across 3% / 5% / 8%, flipping a 4% heat budget between safe and elevated, persisting to localStorage, and playing tick audio", () => {
    expect(OVERNIGHT_HEAT_CEILING_PRESETS).toEqual([3, 5, 8]);
    expect(readOvernightHeatCeilingPct()).toBe(5);

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { unmount } = render(<WatchlistRiskGuard rows={fourDirectionalRows} />);

      const heatStrip = screen.getByTestId("watchlist-heat-budget");
      const ceilingGroup = within(heatStrip).getByRole("group", {
        name: "Heat ceiling",
      });
      const btn3 = within(ceilingGroup).getByTestId("heat-ceiling-pct-3");
      const btn5 = within(ceilingGroup).getByTestId("heat-ceiling-pct-5");
      const btn8 = within(ceilingGroup).getByTestId("heat-ceiling-pct-8");

      // Default 5% ceiling: 4 × 1% = 4% -> safe (80% utilization)
      expect(btn5).toHaveAttribute("aria-pressed", "true");
      expect(btn5).toHaveAttribute("data-active", "true");
      expect(btn3).toHaveAttribute("aria-pressed", "false");
      expect(btn8).toHaveAttribute("aria-pressed", "false");
      expect(heatStrip).toHaveAttribute("data-heat-status", "safe");
      expect(within(heatStrip).getByTestId("watchlist-heat-status-pill")).toHaveTextContent(
        "Within 5% Sleep-Well ceiling",
      );
      expect(within(heatStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
        width: "80%",
      });

      // Switch ceiling from 5% -> 3%: 4% heat flips to elevated (100% bar, cap at 3 trades)
      soundSpy.mockClear();
      fireEvent.click(btn3);
      expect(btn3).toHaveAttribute("aria-pressed", "true");
      expect(btn3).toHaveAttribute("data-active", "true");
      expect(btn5).toHaveAttribute("aria-pressed", "false");
      expect(heatStrip).toHaveAttribute("data-heat-status", "elevated");
      expect(within(heatStrip).getByTestId("watchlist-heat-status-pill")).toHaveTextContent(
        "Over 3% ceiling · cap at 3 trades",
      );
      expect(within(heatStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
        width: "100%",
      });
      expect(window.localStorage.getItem(OVERNIGHT_HEAT_CEILING_STORAGE_KEY)).toBe("3");
      expect(readOvernightHeatCeilingPct()).toBe(3);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Remount preserves persisted 3% ceiling
      unmount();
      render(<WatchlistRiskGuard rows={fourDirectionalRows} />);
      const remountedStrip = screen.getByTestId("watchlist-heat-budget");
      expect(within(remountedStrip).getByTestId("heat-ceiling-pct-3")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(remountedStrip).toHaveAttribute("data-heat-status", "elevated");

      // Switch ceiling to 8%: 4% heat returns to safe (50% utilization)
      fireEvent.click(within(remountedStrip).getByTestId("heat-ceiling-pct-8"));
      expect(within(remountedStrip).getByTestId("heat-ceiling-pct-8")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(remountedStrip).toHaveAttribute("data-heat-status", "safe");
      expect(
        within(remountedStrip).getByTestId("watchlist-heat-status-pill"),
      ).toHaveTextContent("Within 8% Sleep-Well ceiling");
      expect(within(remountedStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
        width: "50%",
      });
      expect(window.localStorage.getItem(OVERNIGHT_HEAT_CEILING_STORAGE_KEY)).toBe("8");

      // External writer updates mounted component reactively
      act(() => {
        writeOvernightHeatCeilingPct(5);
      });
      expect(within(remountedStrip).getByTestId("heat-ceiling-pct-5")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders high-contrast solid editorial brushed-gold active pill classes (zero .al-glass, zero .al-chip-btn on Ceiling) and mobile-safe wrapping", () => {
    const { container } = render(<WatchlistRiskGuard rows={fourDirectionalRows} />);

    // Zero .al-glass tokens anywhere in WatchlistRiskGuard
    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);

    const activeCeiling = screen.getByTestId("heat-ceiling-pct-5");
    const inactiveCeiling = screen.getByTestId("heat-ceiling-pct-3");

    expect(activeCeiling.className).not.toContain("al-chip-btn");
    expect(activeCeiling.className).toContain("border-[var(--al-gold)]");
    expect(activeCeiling.className).toContain("bg-[#fef9eb]");
    expect(activeCeiling.className).toContain("text-[#7c5a00]");
    expect(activeCeiling.className).toContain("dark:bg-[#241d0c]");
    expect(activeCeiling.className).toContain("dark:text-[#f5d57a]");
    expect(inactiveCeiling.className).not.toContain("al-chip-btn");
    expect(inactiveCeiling.className).not.toContain("bg-[#fef9eb]");

    // Risk/trade preserves .al-chip-btn & data-active while upgrading selected contrast
    const activeRisk = screen.getByTestId("heat-risk-pct-1");
    expect(activeRisk.className).toContain("al-chip-btn");
    expect(activeRisk).toHaveAttribute("data-active", "true");
    expect(activeRisk).toHaveAttribute("aria-pressed", "true");
    expect(activeRisk.className).toContain("bg-[#fef9eb]");
    expect(activeRisk.className).toContain("bg-none");
    expect(activeRisk.className).toContain("text-[#7c5a00]");
    expect(activeRisk.className).toContain("dark:bg-[#241d0c]");
    expect(activeRisk.className).toContain("dark:text-[#f5d57a]");

    // Mobile 390x844 overflow guards
    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toHaveClass("min-w-0", "max-w-full");
    expect(screen.getByRole("group", { name: "Heat ceiling" })).toHaveClass("flex-wrap");
    expect(screen.getByTestId("risk-guard-copy-brief-btn")).toHaveClass(
      "shrink-0",
      "whitespace-nowrap",
    );
  });

  it("formats buildWatchlistRiskGuardBriefMarkdown for a concentrated, over-ceiling portfolio with live macro regime & scope label", () => {
    const summary = computeWatchlistRiskSummary(fourDirectionalRows);
    expect(summary).not.toBeNull();
    const heat = computeOvernightHeatBudget(fourDirectionalRows, 1, 3);
    const regime: MarketRegimeResponse = {
      as_of: "2026-12-23T12:00:00Z",
      regime: "risk_off",
      regime_label: "Risk-Off",
      vix_level: 27.4,
      regime_note: "Elevated volatility",
      indices: [],
    };

    const md = buildWatchlistRiskGuardBriefMarkdown(summary!, heat, regime, "US Universe");

    expect(md).toContain("# Watchlist Portfolio Guard Brief (US Universe)");
    expect(md).toContain("Concentrated");
    expect(md).toContain("Top Sector: AI & Semiconductors 60% (3/5)");
    expect(md).toContain("correlated drawdown risk");
    expect(md).toContain("60% Bullish / 20% Bearish (5 directional calls)");
    expect(md).toContain("84% across 5 covered stocks");
    expect(md).toContain(
      "4 × 1% = 4% vs 3% Sleep-Well ceiling (OVER CEILING, max 3 safe trades)",
    );
    expect(md).toContain("Macro Regime:** Risk-Off · VIX 27.4");
    expect(md).toContain("Suggested Pair Comparison:** NVDA vs LLY");
  });

  it("formats buildWatchlistRiskGuardBriefMarkdown cleanly for balanced spread, safe heat, omitted regime/scope, and N/A evidence", () => {
    const balancedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 88 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 76 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 82 },
    ];
    const balancedSummary = computeWatchlistRiskSummary(balancedRows)!;
    const safeHeat = computeOvernightHeatBudget(balancedRows, 1, 5);

    const balancedMd = buildWatchlistRiskGuardBriefMarkdown(balancedSummary, safeHeat, null);
    expect(balancedMd).toMatch(/^# Watchlist Portfolio Guard Brief\n/);
    expect(balancedMd).toContain("Balanced Spread (3 sectors)");
    expect(balancedMd).not.toContain("correlated drawdown risk");
    expect(balancedMd).toContain(
      "2 × 1% = 2% vs 5% Sleep-Well ceiling (Within ceiling, max 5 safe trades)",
    );
    expect(balancedMd).not.toContain("Macro Regime:");

    // Uncovered rows: N/A evidence + idle heat (no Overnight Heat Budget line) + no compare pair
    const uncoveredRows: WatchlistRiskRow[] = [
      { ticker: "AAPL", sector: "Consumer Tech", signal: null, evidencePct: null },
      { ticker: "MSFT", sector: "Cloud & Software", signal: null, evidencePct: null },
    ];
    const uncoveredSummary = computeWatchlistRiskSummary(uncoveredRows)!;
    const idleHeat = computeOvernightHeatBudget(uncoveredRows, 1, 5);
    const uncoveredMd = buildWatchlistRiskGuardBriefMarkdown(uncoveredSummary, idleHeat);

    expect(uncoveredMd).toContain("Avg Evidence Backing:** N/A");
    expect(uncoveredMd).not.toContain("Overnight Heat Budget:");
    expect(uncoveredMd).not.toContain("Suggested Pair Comparison:");
  });

  it("copies Markdown brief on click, renders <Check /> + 'Copied brief' with ZERO duplicate '✓ ', plays tick audio, and reverts after 1800ms", async () => {
    const copySpy = vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.useFakeTimers();
    try {
      render(
        <WatchlistRiskGuard rows={fourDirectionalRows} scopeLabel="US Universe" />,
      );

      const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
      expect(copyBtn).toHaveTextContent("Copy Risk Brief");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedText = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedText).toContain("# Watchlist Portfolio Guard Brief (US Universe)");
      expect(copiedText).toContain("Top Sector: AI & Semiconductors 60% (3/5)");
      expect(copiedText).toContain(
        "4 × 1% = 4% vs 5% Sleep-Well ceiling (Within ceiling, max 5 safe trades)",
      );

      // Shows <Check /> SVG + "Copied brief" with ZERO duplicate "✓ " prefix
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.className).toContain("border-[var(--al-gold)]");
      expect(copyBtn.className).toContain("bg-[#fef9eb]");
      expect(copyBtn.className).toContain("text-[#7c5a00]");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Reverts cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(1799);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(copyBtn).toHaveTextContent("Copy Risk Brief");
    } finally {
      vi.useRealTimers();
      copySpy.mockRestore();
      soundSpy.mockRestore();
    }
  });

  it("cleans up the pending 1800ms Copy Risk Brief timer on unmount via window.clearTimeout", async () => {
    const copySpy = vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    vi.useFakeTimers();
    try {
      const setTimeoutSpy = vi.spyOn(window, "setTimeout");
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      try {
        const { unmount } = render(<WatchlistRiskGuard rows={fourDirectionalRows} />);

        const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
        setTimeoutSpy.mockClear();
        await act(async () => {
          fireEvent.click(copyBtn);
          await Promise.resolve();
        });
        expect(copyBtn).toHaveTextContent("Copied brief");

        const copyTimerCallIdx = setTimeoutSpy.mock.calls.findIndex(
          (call) => call[1] === 1800,
        );
        expect(copyTimerCallIdx).toBeGreaterThanOrEqual(0);
        const copyTimerId = setTimeoutSpy.mock.results[copyTimerCallIdx]?.value;
        expect(copyTimerId).toBeDefined();

        clearTimeoutSpy.mockClear();
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalledWith(copyTimerId);
      } finally {
        clearTimeoutSpy.mockRestore();
        setTimeoutSpy.mockRestore();
      }
    } finally {
      vi.useRealTimers();
      copySpy.mockRestore();
    }
  });

  it("stays idle without showing Copied brief or playing audio if clipboard write fails", async () => {
    const copySpy = vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(false);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      render(<WatchlistRiskGuard rows={fourDirectionalRows} />);

      const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copyBtn).toHaveTextContent("Copy Risk Brief");
      expect(copyBtn).not.toHaveTextContent("Copied brief");
      expect(soundSpy).not.toHaveBeenCalled();

      copySpy.mockRejectedValueOnce(new Error("Clipboard denied"));
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copy Risk Brief");
      expect(soundSpy).not.toHaveBeenCalled();
    } finally {
      copySpy.mockRestore();
      soundSpy.mockRestore();
    }
  });
});

describe("Cycle 129 Track 129B: Live Portfolio Overlap Badge, Brief Enrichment & Cut to 0.5%/trade Quick-Fix", () => {
  const usRows: WatchlistRiskRow[] = [
    { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 92 },
    { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 84 },
    { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 80 },
    { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
    { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 78 },
  ];

  beforeEach(() => {
    clearPortfolioState();
  });

  afterEach(() => {
    cleanup();
    clearPortfolioState();
  });

  it("hides risk-guard-in-book-pill when 0 holdings overlap the watchlist rows", () => {
    render(<WatchlistRiskGuard rows={usRows} scopeLabel="US Universe" />);
    expect(screen.queryByTestId("risk-guard-in-book-pill")).not.toBeInTheDocument();

    // Holding tickers outside the active watchlist still leaves 0 overlap
    act(() => {
      upsertPortfolioHolding({
        ticker: "AAPL",
        shares: 25,
        avgCost: 220,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "1299.HK",
        shares: 1000,
        avgCost: 68.5,
        currency: "HKD",
      });
    });

    expect(screen.queryByTestId("risk-guard-in-book-pill")).not.toBeInTheDocument();
  });

  it("renders solid brushed-gold risk-guard-in-book-pill with exact In Book M/N count, tooltip in rows order, and live portfolio reactivity", () => {
    // Insert holdings in reverse order of usRows to verify rows display order is preserved
    upsertPortfolioHolding({
      ticker: "lly",
      shares: 4,
      avgCost: 760,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: " nvda ",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });

    render(<WatchlistRiskGuard rows={usRows} scopeLabel="US Universe" />);

    const pill = screen.getByTestId("risk-guard-in-book-pill");
    expect(pill).toHaveTextContent("In Book 2/5");
    expect(pill).toHaveAttribute(
      "title",
      "Already held in Personal Portfolio: NVDA, LLY",
    );
    expect(pill.querySelector("svg")).not.toBeNull();
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");

    // Live reactive update when another held ticker is added
    act(() => {
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 10,
        avgCost: 438,
        currency: "USD",
      });
    });
    expect(screen.getByTestId("risk-guard-in-book-pill")).toHaveTextContent(
      "In Book 3/5",
    );
    expect(screen.getByTestId("risk-guard-in-book-pill")).toHaveAttribute(
      "title",
      "Already held in Personal Portfolio: NVDA, LLY, MSFT",
    );

    // Clearing personal portfolio hides the badge immediately
    act(() => {
      clearPortfolioState();
    });
    expect(screen.queryByTestId("risk-guard-in-book-pill")).not.toBeInTheDocument();
  });

  it("matches canonical HKEX tickers bidirectionally (700.HK <-> 0700.HK and 5.HK <-> 0005.HK) while deduplicating rows", () => {
    // Direction 1: Watchlist uses 700.HK & 5.HK while Portfolio stores 0700.HK & 0005.HK
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "0005.HK",
      shares: 400,
      avgCost: 66,
      currency: "HKD",
    });

    const unpaddedRows: WatchlistRiskRow[] = [
      { ticker: "700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 88 },
      { ticker: "700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 88 }, // duplicate row ignored
      { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 76 },
      { ticker: "5.HK", sector: "HK Financials", signal: "BULLISH", evidencePct: 81 },
    ];

    const { unmount } = render(<WatchlistRiskGuard rows={unpaddedRows} scopeLabel="HKEX" />);

    const pillDir1 = screen.getByTestId("risk-guard-in-book-pill");
    expect(pillDir1).toHaveTextContent("In Book 2/3");
    expect(pillDir1).toHaveAttribute(
      "title",
      "Already held in Personal Portfolio: 700.HK, 5.HK",
    );

    // Direction 2: Portfolio stores unpadded 700.HK while Watchlist uses padded 0700.HK
    unmount();
    clearPortfolioState();
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 100,
      avgCost: 360,
      currency: "HKD",
    });

    const paddedRows: WatchlistRiskRow[] = [
      { ticker: "0700.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 88 },
      { ticker: "9988.HK", sector: "HK Tech", signal: "BULLISH", evidencePct: 82 },
      { ticker: "1299.HK", sector: "HK Financials", signal: "NEUTRAL", evidencePct: 75 },
    ];

    render(<WatchlistRiskGuard rows={paddedRows} scopeLabel="HKEX" />);
    const pillDir2 = screen.getByTestId("risk-guard-in-book-pill");
    expect(pillDir2).toHaveTextContent("In Book 1/3");
    expect(pillDir2).toHaveAttribute(
      "title",
      "Already held in Personal Portfolio: 0700.HK",
    );
  });

  it("includes Portfolio Overlap line in buildWatchlistRiskGuardBriefMarkdown when inBookTickers is non-empty and stays 100% backward-compatible when omitted", () => {
    const summary = computeWatchlistRiskSummary(usRows)!;
    const heat = computeOvernightHeatBudget(usRows, 1, 5);

    const withoutOverlap = buildWatchlistRiskGuardBriefMarkdown(
      summary,
      heat,
      null,
      "US Universe",
    );
    expect(withoutOverlap).not.toContain("Portfolio Overlap:");

    const withEmptyOverlap = buildWatchlistRiskGuardBriefMarkdown(
      summary,
      heat,
      null,
      "US Universe",
      [],
    );
    expect(withEmptyOverlap).toBe(withoutOverlap);

    const withOverlap = buildWatchlistRiskGuardBriefMarkdown(
      summary,
      heat,
      null,
      "US Universe",
      ["NVDA", " nvda ", "LLY"],
    );
    expect(withOverlap).toContain(
      "- **Portfolio Overlap:** 2/5 already held (NVDA, LLY)",
    );
  });

  it("wires live portfolio overlap tickers into Copy Risk Brief clipboard Markdown and omits the line when holdings are cleared", async () => {
    const copySpy = vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 136.5,
        currency: "USD",
      });
      upsertPortfolioHolding({
        ticker: "MSFT",
        shares: 10,
        avgCost: 438,
        currency: "USD",
      });

      render(<WatchlistRiskGuard rows={usRows} scopeLabel="US Universe" />);

      const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const firstCopied = copySpy.mock.calls[0]?.[0] ?? "";
      expect(firstCopied).toContain(
        "- **Portfolio Overlap:** 2/5 already held (NVDA, MSFT)",
      );

      // Clear holdings -> next Copy Risk Brief omits Portfolio Overlap cleanly
      act(() => {
        clearPortfolioState();
      });
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(2);
      const secondCopied = copySpy.mock.calls[1]?.[0] ?? "";
      expect(secondCopied).not.toContain("Portfolio Overlap:");
    } finally {
      copySpy.mockRestore();
      soundSpy.mockRestore();
    }
  });

  it("hides risk-guard-fit-ceiling-btn when heat is within ceiling or when risk/trade is already 0.5%", () => {
    // 4 directional setups × 1% = 4% <= 5% default ceiling -> safe -> button hidden
    render(<WatchlistRiskGuard rows={usRows} />);
    expect(screen.getByTestId("watchlist-heat-budget")).toHaveAttribute(
      "data-heat-status",
      "safe",
    );
    expect(
      screen.queryByTestId("risk-guard-fit-ceiling-btn"),
    ).not.toBeInTheDocument();

    // Even when elevated (8 directional setups × 0.5% = 4% > 3% ceiling), if risk/trade is already 0.5% -> button hidden
    cleanup();
    window.localStorage.setItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY, "0.5");
    writeOvernightHeatCeilingPct(3);

    const eightDirectionalRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 90 },
      { ticker: "AMD", sector: "Semis", signal: "BULLISH", evidencePct: 86 },
      { ticker: "AVGO", sector: "Semis", signal: "BULLISH", evidencePct: 84 },
      { ticker: "TSM", sector: "Semis", signal: "BULLISH", evidencePct: 82 },
      { ticker: "MSFT", sector: "Cloud", signal: "BULLISH", evidencePct: 85 },
      { ticker: "AMZN", sector: "Cloud", signal: "BULLISH", evidencePct: 81 },
      { ticker: "LLY", sector: "Health", signal: "BEARISH", evidencePct: 80 },
      { ticker: "UNH", sector: "Health", signal: "BEARISH", evidencePct: 78 },
    ];

    render(<WatchlistRiskGuard rows={eightDirectionalRows} />);
    const heatStrip = screen.getByTestId("watchlist-heat-budget");
    expect(heatStrip).toHaveAttribute("data-heat-status", "elevated");
    expect(heatStrip).toHaveTextContent("8 × 0.5% = 4% total risk");
    expect(
      screen.queryByTestId("risk-guard-fit-ceiling-btn"),
    ).not.toBeInTheDocument();
  });

  it("shows risk-guard-fit-ceiling-btn when elevated at 2% or 1% risk/trade, cuts to 0.5% in 1 click, updates heat utilization live, fires tick sound, and hides cleanly", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      render(<WatchlistRiskGuard rows={usRows} />);

      const heatStrip = screen.getByTestId("watchlist-heat-budget");
      // Raise risk/trade to 2%: 4 × 2% = 8% > 5% ceiling -> elevated
      fireEvent.click(within(heatStrip).getByTestId("heat-risk-pct-2"));
      expect(heatStrip).toHaveAttribute("data-heat-status", "elevated");
      expect(within(heatStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
        width: "100%",
      });

      const fitBtn = within(heatStrip).getByTestId("risk-guard-fit-ceiling-btn");
      expect(fitBtn).toHaveTextContent("Cut to 0.5%/trade");
      expect(fitBtn.className).toContain("al-print-hide");
      expect(fitBtn.className).toContain("print:hidden");

      // Positioned right beside watchlist-heat-status-pill
      const statusPill = within(heatStrip).getByTestId("watchlist-heat-status-pill");
      expect(statusPill.nextElementSibling).toBe(fitBtn);

      soundSpy.mockClear();
      fireEvent.click(fitBtn);

      // Immediately drops risk/trade to 0.5% (4 × 0.5% = 2% -> 40% of 5% ceiling -> safe)
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(window.localStorage.getItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY)).toBe(
        "0.5",
      );
      expect(within(heatStrip).getByTestId("heat-risk-pct-0.5")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(heatStrip).toHaveAttribute("data-heat-status", "safe");
      expect(heatStrip).toHaveTextContent("4 × 0.5% = 2% total risk");
      expect(within(heatStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
        width: "40%",
      });
      expect(
        within(heatStrip).queryByTestId("risk-guard-fit-ceiling-btn"),
      ).not.toBeInTheDocument();

      // Also works from 1% risk/trade against a 3% ceiling (4 × 1% = 4% > 3% -> elevated -> Cut to 0.5% -> 2% -> 67% safe)
      fireEvent.click(within(heatStrip).getByTestId("heat-risk-pct-1"));
      fireEvent.click(within(heatStrip).getByTestId("heat-ceiling-pct-3"));
      expect(heatStrip).toHaveAttribute("data-heat-status", "elevated");

      const fitBtnAt1 = within(heatStrip).getByTestId("risk-guard-fit-ceiling-btn");
      soundSpy.mockClear();
      fireEvent.click(fitBtnAt1);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(heatStrip).toHaveAttribute("data-heat-status", "safe");
      expect(heatStrip).toHaveTextContent("4 × 0.5% = 2% total risk");
      expect(within(heatStrip).getByTestId("watchlist-heat-bar-fill")).toHaveStyle({
        width: "67%",
      });
      expect(
        within(heatStrip).queryByTestId("risk-guard-fit-ceiling-btn"),
      ).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("reduces heat toward ceiling and hides risk-guard-fit-ceiling-btn automatically even when 0.5% remains above a tight 3% ceiling", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      writeOvernightHeatCeilingPct(3);
      const eightDirectionalRows: WatchlistRiskRow[] = [
        { ticker: "NVDA", sector: "Semis", signal: "BULLISH", evidencePct: 90 },
        { ticker: "AMD", sector: "Semis", signal: "BULLISH", evidencePct: 86 },
        { ticker: "AVGO", sector: "Semis", signal: "BULLISH", evidencePct: 84 },
        { ticker: "TSM", sector: "Semis", signal: "BULLISH", evidencePct: 82 },
        { ticker: "MSFT", sector: "Cloud", signal: "BULLISH", evidencePct: 85 },
        { ticker: "AMZN", sector: "Cloud", signal: "BULLISH", evidencePct: 81 },
        { ticker: "LLY", sector: "Health", signal: "BEARISH", evidencePct: 80 },
        { ticker: "UNH", sector: "Health", signal: "BEARISH", evidencePct: 78 },
      ];

      render(<WatchlistRiskGuard rows={eightDirectionalRows} />);

      const heatStrip = screen.getByTestId("watchlist-heat-budget");
      expect(heatStrip).toHaveTextContent("8 × 1% = 8% total risk");
      const fitBtn = within(heatStrip).getByTestId("risk-guard-fit-ceiling-btn");

      fireEvent.click(fitBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(heatStrip).toHaveTextContent("8 × 0.5% = 4% total risk");
      expect(heatStrip).toHaveAttribute("data-heat-status", "elevated");
      // Already at 0.5% minimum preset -> quick-fix CTA hides cleanly
      expect(
        within(heatStrip).queryByTestId("risk-guard-fit-ceiling-btn"),
      ).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces zero .al-glass, zero backdrop-blur, and 390px mobile-safe min-w-0 max-w-full layout when both overlap pill and fit-ceiling button are rendered", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    window.localStorage.setItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY, "2");

    const { container } = render(
      <WatchlistRiskGuard rows={usRows} scopeLabel="US Universe" />,
    );

    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);
    expect(container.innerHTML).not.toMatch(/\bbackdrop-blur\b/);

    const guard = screen.getByTestId("watchlist-risk-guard");
    expect(guard).toHaveClass("min-w-0", "max-w-full");

    const inBookPill = screen.getByTestId("risk-guard-in-book-pill");
    expect(inBookPill).toHaveClass("shrink-0", "whitespace-nowrap", "max-w-full");
    expect(inBookPill.parentElement).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    const fitBtn = screen.getByTestId("risk-guard-fit-ceiling-btn");
    expect(fitBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "shrink-0",
      "whitespace-nowrap",
      "max-w-full",
    );
    expect(fitBtn.parentElement).toHaveClass(
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
  });
});

describe("Cycle 143 Track 143B: Watchlist Health Score & Grade + Privacy-Safe 1-Click Save Guard Note", () => {
  const balancedGradeARows: WatchlistRiskRow[] = [
    { ticker: "NVDA", sector: "Technology", signal: "BULLISH", evidencePct: 90 },
    { ticker: "AMD", sector: "Technology", signal: "BULLISH", evidencePct: 86 },
    { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 88 },
    { ticker: "JPM", sector: "Financials", signal: "BULLISH", evidencePct: 84 },
    { ticker: "COST", sector: "Consumer", signal: "NEUTRAL", evidencePct: 82 },
  ];

  const moderateGradeBRows: WatchlistRiskRow[] = [
    { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 78 },
    { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 74 },
    { ticker: "MSFT", sector: "Cloud & Software", signal: "NEUTRAL", evidencePct: 72 },
    { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 76 },
  ];

  const watchGradeCRows: WatchlistRiskRow[] = [
    { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 76 },
    { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 74 },
    { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 72 },
    { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 70 },
  ];

  const extremeGradeDRows: WatchlistRiskRow[] = [
    { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 58 },
    { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 54 },
    { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 56 },
    { ticker: "TSM", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 52 },
    { ticker: "LLY", sector: "Healthcare", signal: "BULLISH", evidencePct: 55 },
  ];

  beforeEach(() => {
    clearTickerNotes();
    clearGuardRegimeCache();
  });

  afterEach(() => {
    cleanup();
    clearTickerNotes();
    clearGuardRegimeCache();
  });

  it("computes Grade A (Well Balanced) for diversified, non-crowded, within-ceiling, high-evidence watchlists and exact 85 boundary", () => {
    const balancedSummary = computeWatchlistRiskSummary(balancedGradeARows)!;
    const safeHeat = computeOvernightHeatBudget(balancedGradeARows, 1, 5);
    const perfect = computeWatchlistDiversificationScore(balancedSummary, safeHeat);

    expect(perfect).toEqual<WatchlistHealthScore>({
      score: 100,
      grade: "A",
      label: "Well Balanced",
    });

    // Moderate sector concentration (50%, -15) with no crowding, safe heat, high evidence (>=80) -> 85 (Grade A boundary)
    const boundaryARows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 88 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "NEUTRAL", evidencePct: 84 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "BULLISH", evidencePct: 82 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 86 },
    ];
    const boundarySummary = computeWatchlistRiskSummary(boundaryARows)!;
    const boundaryHeat = computeOvernightHeatBudget(boundaryARows, 1, 5);
    expect(computeWatchlistDiversificationScore(boundarySummary, boundaryHeat)).toEqual({
      score: 85,
      grade: "A",
      label: "Well Balanced",
    });
  });

  it("computes Grade B (Sound Guard) for moderate concentration + mid evidence (77) and exact 70 boundary", () => {
    // 50% top sector (-15), no crowding (0), safe heat (0), avgEvidence 75 (-8) -> 77
    const summaryB = computeWatchlistRiskSummary(moderateGradeBRows)!;
    const heatSafe = computeOvernightHeatBudget(moderateGradeBRows, 1, 5);
    expect(computeWatchlistDiversificationScore(summaryB, heatSafe)).toEqual({
      score: 77,
      grade: "B",
      label: "Sound Guard",
    });

    // 50% top sector (-15), no crowding (0), moderate elevated heat 4% vs 3% ceiling (-15), avgEvidence 86 (0) -> 70 boundary
    const highEvidConcentratedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 90 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BULLISH", evidencePct: 86 },
      { ticker: "MSFT", sector: "Cloud & Software", signal: "BEARISH", evidencePct: 84 },
      { ticker: "LLY", sector: "Healthcare", signal: "BEARISH", evidencePct: 84 },
    ];
    const summary70 = computeWatchlistRiskSummary(highEvidConcentratedRows)!;
    const heatModElevated = computeOvernightHeatBudget(highEvidConcentratedRows, 1, 3);
    expect(computeWatchlistDiversificationScore(summary70, heatModElevated)).toEqual({
      score: 70,
      grade: "B",
      label: "Sound Guard",
    });
  });

  it("computes Grade C (Watch Concentration) for severe concentration + crowding and also penalizes bearish crowding", () => {
    // 75% top sector (-25), 75% bullish crowding (-15), safe heat (0), avgEvidence 73 (-8) -> 52 (Grade C)
    const summaryC = computeWatchlistRiskSummary(watchGradeCRows)!;
    const safeHeat = computeOvernightHeatBudget(watchGradeCRows, 1, 5);
    expect(computeWatchlistDiversificationScore(summaryC, safeHeat)).toEqual({
      score: 52,
      grade: "C",
      label: "Watch Concentration",
    });

    // Bearish crowding (>= 75% bearish) applies the same -15 directional crowding deduction
    const bearishCrowdedRows: WatchlistRiskRow[] = [
      { ticker: "NVDA", sector: "AI & Semiconductors", signal: "BEARISH", evidencePct: 78 },
      { ticker: "AMD", sector: "AI & Semiconductors", signal: "BEARISH", evidencePct: 76 },
      { ticker: "AVGO", sector: "AI & Semiconductors", signal: "BEARISH", evidencePct: 74 },
      { ticker: "LLY", sector: "Healthcare", signal: "BULLISH", evidencePct: 72 },
    ];
    const bearSummary = computeWatchlistRiskSummary(bearishCrowdedRows)!;
    const bearHeat = computeOvernightHeatBudget(bearishCrowdedRows, 1, 5);
    expect(bearSummary.isBearishCrowded).toBe(true);
    expect(computeWatchlistDiversificationScore(bearSummary, bearHeat)).toEqual({
      score: 52,
      grade: "C",
      label: "Watch Concentration",
    });
  });

  it("computes Grade D (High Risk Bias) for extreme concentration + crowding + severe elevated heat + low evidence, clamped 0..100", () => {
    // 80% top sector (-25), 100% bullish crowding (-15), 5×2%=10% > 5*1.5=7.5% (-25), avgEvidence 55 < 65 (-20) -> 15
    const summaryD = computeWatchlistRiskSummary(extremeGradeDRows)!;
    const severeHeat = computeOvernightHeatBudget(extremeGradeDRows, 2, 5);
    const result = computeWatchlistDiversificationScore(summaryD, severeHeat);

    expect(result).toEqual({
      score: 15,
      grade: "D",
      label: "High Risk Bias",
    });
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("applies -10 for null avgEvidence and distinguishes elevated heat <= 1.5x ceiling (-15) vs > 1.5x ceiling (-25)", () => {
    const nullEvidenceRows: WatchlistRiskRow[] = [
      { ticker: "AAPL", sector: "Technology", signal: null, evidencePct: null },
      { ticker: "LLY", sector: "Healthcare", signal: null, evidencePct: null },
      { ticker: "JPM", sector: "Financials", signal: null, evidencePct: null },
    ];
    const nullSummary = computeWatchlistRiskSummary(nullEvidenceRows)!;
    const idleHeat = computeOvernightHeatBudget(nullEvidenceRows, 1, 5);
    expect(nullSummary.avgEvidence).toBeNull();
    expect(computeWatchlistDiversificationScore(nullSummary, idleHeat)).toEqual({
      score: 90,
      grade: "A",
      label: "Well Balanced",
    });

    // Exact 1.5x ceiling boundary: 4.5% heat on 3% ceiling (9 setups × 0.5%) -> NOT > 4.5 -> -15 (100 - 15 = 85)
    const balancedSummary = computeWatchlistRiskSummary(balancedGradeARows)!;
    const atBoundaryHeat = {
      activeSetups: 9,
      riskPerTradePct: 0.5 as const,
      totalHeatPct: 4.5,
      ceilingPct: 3,
      status: "elevated" as const,
      maxSafePositions: 6,
      utilizationPct: 100,
    };
    expect(computeWatchlistDiversificationScore(balancedSummary, atBoundaryHeat)).toEqual({
      score: 85,
      grade: "A",
      label: "Well Balanced",
    });

    // Just over 1.5x ceiling: 5.0% heat on 3% ceiling (> 4.5) -> -25 (100 - 25 = 75)
    const overBoundaryHeat = {
      ...atBoundaryHeat,
      activeSetups: 10,
      totalHeatPct: 5.0,
    };
    expect(computeWatchlistDiversificationScore(balancedSummary, overBoundaryHeat)).toEqual({
      score: 75,
      grade: "B",
      label: "Sound Guard",
    });
  });

  it("formats buildWatchlistRiskGuardNoteSummary concisely with optional scope & regime labels and handles uncovered rows cleanly", () => {
    const summary = computeWatchlistRiskSummary(balancedGradeARows)!;
    const heat = computeOvernightHeatBudget(balancedGradeARows, 1, 5);
    const health = computeWatchlistDiversificationScore(summary, heat);

    const baseNote = buildWatchlistRiskGuardNoteSummary({
      summary,
      heatBudget: heat,
      health,
    });
    expect(baseNote).toBe(
      "Guard Health 100/100 (A) · Top sector Technology 40% · 60% Bull / 20% Bear · Heat 4.0%/5% · Avg Evid 86%",
    );
    expect(baseNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    const withRegimeAndScope = buildWatchlistRiskGuardNoteSummary({
      summary,
      heatBudget: heat,
      health,
      scopeLabel: "US Universe",
      regimeLabel: "Risk-On",
    });
    expect(withRegimeAndScope).toBe(
      "Guard Health 100/100 (A) · US Universe · Top sector Technology 40% · 60% Bull / 20% Bear · Heat 4.0%/5% · Avg Evid 86% · Regime: Risk-On",
    );
    expect(withRegimeAndScope.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // Uncovered rows: 0 directional calls & Avg Evid N/A
    const uncoveredRows: WatchlistRiskRow[] = [
      { ticker: "AAPL", sector: "Consumer Tech", signal: null, evidencePct: null },
      { ticker: "MSFT", sector: "Cloud & Software", signal: null, evidencePct: null },
    ];
    const uncoveredSummary = computeWatchlistRiskSummary(uncoveredRows)!;
    const idleHeat = computeOvernightHeatBudget(uncoveredRows, 1, 5);
    const uncoveredHealth = computeWatchlistDiversificationScore(uncoveredSummary, idleHeat);
    const uncoveredNote = buildWatchlistRiskGuardNoteSummary({
      summary: uncoveredSummary,
      heatBudget: idleHeat,
      health: uncoveredHealth,
    });
    expect(uncoveredNote).toContain("0 directional calls");
    expect(uncoveredNote).toContain("Heat 0.0%/5%");
    expect(uncoveredNote).toContain("Avg Evid N/A");
  });

  it("caps buildWatchlistRiskGuardNoteSummary at <= TICKER_NOTE_MAX_LENGTH (single-line) and strips any $ / HK$ currency leaks", () => {
    const longSectorRows: WatchlistRiskRow[] = [
      {
        ticker: "0700.HK",
        sector: "Ultra-Long Hong Kong HK$500B Enterprise Cloud & AI Platform Infrastructure Ecosystem $999",
        signal: "BULLISH",
        evidencePct: 88,
      },
      {
        ticker: "9988.HK",
        sector: "Ultra-Long Hong Kong HK$500B Enterprise Cloud & AI Platform Infrastructure Ecosystem $999",
        signal: "BULLISH",
        evidencePct: 84,
      },
      {
        ticker: "1299.HK",
        sector: "HK Financials",
        signal: "BEARISH",
        evidencePct: 80,
      },
    ];
    const summary = computeWatchlistRiskSummary(longSectorRows)!;
    const heat = computeOvernightHeatBudget(longSectorRows, 1, 5);
    const health = computeWatchlistDiversificationScore(summary, heat);

    const note = buildWatchlistRiskGuardNoteSummary({
      summary,
      heatBudget: heat,
      health,
      scopeLabel: "HK$250k Core Book\nWatchlist Priority Tier One Two Three",
      regimeLabel: "Risk-Off ($VIX elevated — protect US$100k account)",
    });

    expect(note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(note).toMatch(/…$/);
    expect(note).not.toMatch(/[\r\n]/);
    expect(note).not.toContain("$");
    expect(note).not.toMatch(/HK\$/i);
    expect(note).not.toMatch(/US\$/i);
  });

  it("renders risk-guard-score-pill in header with exact emerald (A), brushed-gold (B), amber (C), and rose (D) solid styling", () => {
    const cases: Array<{
      rows: WatchlistRiskRow[];
      riskPct?: string;
      expectedGrade: WatchlistHealthGrade;
      expectedText: string;
      requiredClasses: string[];
    }> = [
      {
        rows: balancedGradeARows,
        expectedGrade: "A",
        expectedText: "Health 100/100 · Grade A",
        requiredClasses: ["bg-emerald-50", "text-emerald-700", "dark:text-emerald-300", "tabular-nums"],
      },
      {
        rows: moderateGradeBRows,
        expectedGrade: "B",
        expectedText: "Health 77/100 · Grade B",
        requiredClasses: [
          "border-[var(--al-gold)]",
          "bg-[#fef9eb]",
          "text-[#7c5a00]",
          "dark:bg-[#241d0c]",
          "dark:text-[#f5d57a]",
          "tabular-nums",
        ],
      },
      {
        rows: watchGradeCRows,
        expectedGrade: "C",
        expectedText: "Health 52/100 · Grade C",
        requiredClasses: ["bg-amber-50", "text-amber-800", "dark:text-amber-300", "tabular-nums"],
      },
      {
        rows: extremeGradeDRows,
        riskPct: "2",
        expectedGrade: "D",
        expectedText: "Health 15/100 · Grade D",
        requiredClasses: ["bg-rose-50", "text-rose-700", "dark:text-rose-300", "tabular-nums"],
      },
    ];

    for (const tc of cases) {
      cleanup();
      window.localStorage.clear();
      if (tc.riskPct) {
        window.localStorage.setItem(OVERNIGHT_HEAT_RISK_STORAGE_KEY, tc.riskPct);
      }
      render(<WatchlistRiskGuard rows={tc.rows} />);
      const pill = screen.getByTestId("risk-guard-score-pill");
      expect(pill).toHaveAttribute("data-health-grade", tc.expectedGrade);
      expect(pill).toHaveTextContent(tc.expectedText);
      for (const cls of tc.requiredClasses) {
        expect(pill.className).toContain(cls);
      }
    }
  });

  it("updates risk-guard-score-pill live when heat risk/trade and ceiling toggles flip status between safe and elevated", () => {
    render(<WatchlistRiskGuard rows={balancedGradeARows} />);

    // Default: 4 active setups × 1% = 4% <= 5% ceiling -> safe -> 100/100 Grade A
    const pill = screen.getByTestId("risk-guard-score-pill");
    expect(pill).toHaveTextContent("Health 100/100 · Grade A");
    expect(pill).toHaveAttribute("data-health-grade", "A");

    // Flip ceiling to 3%: 4% > 3% (<= 4.5% = 1.5x) -> elevated (-15) -> 85/100 Grade A
    fireEvent.click(screen.getByTestId("heat-ceiling-pct-3"));
    expect(pill).toHaveTextContent("Health 85/100 · Grade A");
    expect(pill).toHaveAttribute("data-health-score", "85");

    // Raise risk/trade to 2%: 8% > 4.5% (1.5x of 3% ceiling) -> severe elevated (-25) -> 75/100 Grade B (brushed-gold)
    fireEvent.click(screen.getByTestId("heat-risk-pct-2"));
    expect(pill).toHaveTextContent("Health 75/100 · Grade B");
    expect(pill).toHaveAttribute("data-health-grade", "B");
    expect(pill.className).toContain("bg-[#fef9eb]");

    // Cut risk/trade to 0.5%: 2% <= 3% ceiling -> back to safe -> 100/100 Grade A (emerald)
    fireEvent.click(screen.getByTestId("heat-risk-pct-0.5"));
    expect(pill).toHaveTextContent("Health 100/100 · Grade A");
    expect(pill).toHaveAttribute("data-health-grade", "A");
    expect(pill.className).toContain("bg-emerald-50");
  });

  it("saves privacy-safe Guard Note under comparePair.primary via risk-guard-save-note-btn, includes live regime, plays complete sound, flips to emerald Saved Note (zero duplicate ✓) for 2000ms, and reverts", async () => {
    const api = await import("@/lib/api");
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.mocked(api.fetchMarketRegime).mockResolvedValueOnce({
      as_of: "2026-12-24T03:00:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      vix_level: 14.2,
      regime_note: "Constructive breadth",
      indices: [],
    });

    try {
      render(
        <WatchlistRiskGuard rows={balancedGradeARows} scopeLabel="US Universe" />,
      );

      // Wait for live regime pill so regimeLabel is hydrated before switching to fake timers
      await screen.findByTestId("risk-guard-regime-pill");

      vi.useFakeTimers();

      const saveBtn = screen.getByTestId("risk-guard-save-note-btn");
      expect(saveBtn).toHaveTextContent("Save Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");
      expect(saveBtn).toHaveAttribute("data-target-ticker", "NVDA");

      fireEvent.click(saveBtn);

      // Persisted cleanly to ticker-notes-store under comparePair.primary ("NVDA")
      const stored = getTickerNote("NVDA");
      expect(stored).not.toBeNull();
      expect(stored!.ticker).toBe("NVDA");
      expect(stored!.note).toContain("Guard Health 100/100 (A)");
      expect(stored!.note).toContain("US Universe");
      expect(stored!.note).toContain("Top sector Technology 40%");
      expect(stored!.note).toContain("60% Bull / 20% Bear");
      expect(stored!.note).toContain("Heat 4.0%/5%");
      expect(stored!.note).toContain("Avg Evid 86%");
      expect(stored!.note).toContain("Regime: Risk-On");
      expect(stored!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
      expect(stored!.note).not.toContain("$");
      expect(stored!.note).not.toMatch(/HK\$/i);

      // Plays complete audio & flips to emerald single-check Saved Note (zero duplicate "✓")
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveAttribute("data-saved", "true");
      expect(saveBtn).toHaveTextContent("Saved Note");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveBtn.className).toContain("bg-emerald-50");
      expect(saveBtn.className).toContain("text-emerald-700");
      expect(saveBtn.className).toContain("dark:text-emerald-300");

      // Stays saved through 1999ms and reverts cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(1999);
      });
      expect(saveBtn).toHaveTextContent("Saved Note");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(saveBtn).toHaveTextContent("Save Note");
      expect(saveBtn).toHaveAttribute("data-saved", "false");
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
    }
  });

  it("falls back to rows[0] ticker when comparePair is null (normalizing HKEX 700.HK -> 0700.HK) and skips Save Note button if no valid ticker exists", () => {
    const uncoveredHkRows: WatchlistRiskRow[] = [
      { ticker: "700.HK", sector: "HK Tech", signal: null, evidencePct: null },
      { ticker: "1299.HK", sector: "HK Financials", signal: null, evidencePct: null },
    ];

    const { unmount } = render(<WatchlistRiskGuard rows={uncoveredHkRows} />);
    expect(screen.queryByTestId("risk-guard-compare-link")).not.toBeInTheDocument();

    const saveBtn = screen.getByTestId("risk-guard-save-note-btn");
    expect(saveBtn).toHaveAttribute("data-target-ticker", "0700.HK");
    fireEvent.click(saveBtn);

    const saved = getTickerNote("0700.HK");
    expect(saved).not.toBeNull();
    expect(saved!.note).toContain("Guard Health 90/100 (A)");
    expect(saved!.note).toContain("0 directional calls");
    expect(saved!.note).toContain("Avg Evid N/A");

    // Rows whose primary/first tickers normalize to empty (invalid HK numeric 0.HK / 00.HK) skip rendering Save Note button
    unmount();
    const invalidTickerRows: WatchlistRiskRow[] = [
      { ticker: "0.HK", sector: "Unclassified", signal: null, evidencePct: null },
      { ticker: "00.HK", sector: "Unclassified", signal: null, evidencePct: null },
    ];
    render(<WatchlistRiskGuard rows={invalidTickerRows} />);
    expect(screen.getByTestId("watchlist-risk-guard")).toBeInTheDocument();
    expect(screen.queryByTestId("risk-guard-save-note-btn")).not.toBeInTheDocument();
  });

  it("cleans up the pending 2000ms Save Guard Note timer on unmount via window.clearTimeout", () => {
    vi.useFakeTimers();
    try {
      const setTimeoutSpy = vi.spyOn(window, "setTimeout");
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      try {
        const { unmount } = render(<WatchlistRiskGuard rows={balancedGradeARows} />);

        const saveBtn = screen.getByTestId("risk-guard-save-note-btn");
        setTimeoutSpy.mockClear();
        fireEvent.click(saveBtn);
        expect(saveBtn).toHaveTextContent("Saved Note");

        const saveTimerIdx = setTimeoutSpy.mock.calls.findIndex(
          (call) => call[1] === 2000,
        );
        expect(saveTimerIdx).toBeGreaterThanOrEqual(0);
        const saveTimerId = setTimeoutSpy.mock.results[saveTimerIdx]?.value;
        expect(saveTimerId).toBeDefined();

        clearTimeoutSpy.mockClear();
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalledWith(saveTimerId);
      } finally {
        clearTimeoutSpy.mockRestore();
        setTimeoutSpy.mockRestore();
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("includes Health Score & Grade cleanly in buildWatchlistRiskGuardBriefMarkdown and Copy Risk Brief clipboard output", async () => {
    const summary = computeWatchlistRiskSummary(moderateGradeBRows)!;
    const heat = computeOvernightHeatBudget(moderateGradeBRows, 1, 5);

    const mdWithHeat = buildWatchlistRiskGuardBriefMarkdown(summary, heat, null, "US Core");
    expect(mdWithHeat).toContain("- **Health Score:** 77/100 · Grade B (Sound Guard)");

    // Backward-compatible fallback when heatBudget is omitted
    const mdWithoutHeat = buildWatchlistRiskGuardBriefMarkdown(summary);
    expect(mdWithoutHeat).toContain("- **Health Score:** 77/100 · Grade B (Sound Guard)");

    // Clicking Copy Risk Brief writes Health Score & Grade to clipboard
    const copySpy = vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    try {
      render(<WatchlistRiskGuard rows={moderateGradeBRows} scopeLabel="US Core" />);
      await act(async () => {
        fireEvent.click(screen.getByTestId("risk-guard-copy-brief-btn"));
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      const copied = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copied).toContain("- **Health Score:** 77/100 · Grade B (Sound Guard)");
    } finally {
      copySpy.mockRestore();
    }
  });

  it("enforces zero .al-glass, zero backdrop-blur, print:hidden on Save Note, footer placement beside Copy Risk Brief, and mobile-safe wrapping", () => {
    const { container } = render(
      <WatchlistRiskGuard rows={moderateGradeBRows} scopeLabel="US Core" />,
    );

    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);
    expect(container.innerHTML).not.toMatch(/\bbackdrop-blur\b/);

    const scorePill = screen.getByTestId("risk-guard-score-pill");
    expect(scorePill).toHaveClass("shrink-0", "whitespace-nowrap", "max-w-full");
    expect(scorePill.parentElement).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const copyBtn = screen.getByTestId("risk-guard-copy-brief-btn");
    const saveBtn = screen.getByTestId("risk-guard-save-note-btn");
    expect(copyBtn.nextElementSibling).toBe(saveBtn);
    expect(saveBtn).toHaveClass(
      "print:hidden",
      "shrink-0",
      "whitespace-nowrap",
      "max-w-full",
    );
    expect(saveBtn.parentElement).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
  });
});
