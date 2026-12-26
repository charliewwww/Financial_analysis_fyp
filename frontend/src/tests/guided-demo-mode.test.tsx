/**
 * Unit & integration tests for Cycle 79 Track 79B — 1-Click Full Interactive
 * HK/US Guided Demo Mode + Clean Reset:
 * 1. Fresh mount NEVER auto-seeds any personal local store.
 * 2. Clicking `Try Guided Demo (HK/US)` atomically populates all 5 stores
 *    (Portfolio, Trade Journal, 5-Day Discipline Streak, Risk Profile, 2 Alerts),
 *    lights up Mistake Autopsy Grade A + Cumulative R-Curve + Weekly Review Packet,
 *    flips launcher to `Guided HK/US Demo Active` with jump links, and plays `"complete"`.
 * 3. Clicking `Reset Demo` wipes all 5 stores back to empty/default state,
 *    hides the active banner, and plays `"tick"`.
 * 4. Deterministic `now` override & idempotency of repeated seeding.
 * 5. Zero `.al-glass`, solid `bg-white dark:bg-[#161e2e]` surface, `print:hidden`,
 *    `min-w-0 max-w-full`, and strict default-only exports on `app/page.tsx` & `app/plans/page.tsx`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GuidedDemoLauncher } from "@/components/GuidedDemoLauncher";
import {
  buildJournalCumulativeRSeries,
  computeJournalEdgeAutopsy,
} from "@/components/TradeJournalPanel";
import { computeWeeklyReviewSummary } from "@/components/WeeklyReviewPacketCard";
import {
  GUIDED_DEMO_CHANGE_EVENT,
  GUIDED_DEMO_PERSONAS,
  GUIDED_DEMO_PERSONA_STORAGE_KEY,
  GUIDED_DEMO_PRE_NOTES_BACKUP_KEY,
  GUIDED_DEMO_RISK_PROFILE,
  GUIDED_DEMO_STORAGE_KEY,
  getGuidedDemoPersona,
  getGuidedDemoPersonaMeta,
  isGuidedDemoActive,
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
  useGuidedDemoActive,
  useGuidedDemoPersona,
  type GuidedDemoPersonaId,
} from "@/lib/demo-workspace-seed";
import * as deskAudio from "@/lib/desk-audio";
import {
  DISCIPLINE_STREAK_STORAGE_KEY,
  clearDisciplineHistory,
  computeDisciplineStreak,
  getDisciplineHistory,
  getDisciplineHktDateKey,
  useDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
  useLevelAlerts,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  PINNED_TICKERS_STORAGE_KEY,
  clearPinnedTickers,
  readPinnedTickers,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  PORTFOLIO_STORAGE_KEY,
  clearPortfolioState,
  getPortfolioState,
  usePortfolioState,
} from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  RISK_PROFILE_STORAGE_KEY,
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  usePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  TICKER_NOTES_STORAGE_KEY,
  clearTickerNotes,
  readTickerNotes,
  saveTickerNote,
  useTickerNotes,
} from "@/lib/ticker-notes-store";
import {
  TRADE_JOURNAL_STORAGE_KEY,
  clearTradeJournal,
  computeJournalDisciplineStats,
  readTradeJournal,
  useTradeJournal,
} from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(actual.playDeskSound),
  };
});

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, page_size: 80 }),
  fetchPerformance: vi.fn().mockRejectedValue(new Error("offline")),
  fetchWatchlist: vi.fn().mockResolvedValue([]),
  fetchAgents: vi.fn().mockResolvedValue([]),
  fetchPipelineTrust: vi.fn().mockResolvedValue(null),
  fetchPipelineHealth: vi.fn().mockResolvedValue(null),
  fetchMarketCatalysts: vi.fn().mockRejectedValue(new Error("offline")),
  fetchMarketQuotes: vi.fn().mockRejectedValue(new Error("offline")),
  fetchMarketRegime: vi.fn().mockRejectedValue(new Error("offline")),
  fetchMarketFx: vi.fn().mockRejectedValue(new Error("offline")),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

/**
 * Reactive store observer verifying all 6 `useSyncExternalStore` hooks update
 * live in the same render cycle without reloading the page.
 */
function ReactiveStoresProbe() {
  const demoActive = useGuidedDemoActive();
  const portfolio = usePortfolioState();
  const trades = useTradeJournal();
  const history = useDisciplineHistory();
  const riskProfile = usePersonalRiskProfile();
  const alerts = useLevelAlerts();
  const pinnedTickers = usePinnedTickers();
  const tickerNotes = useTickerNotes();
  const noteTickers = Object.keys(tickerNotes).sort();
  const streak = computeDisciplineStreak(history);

  return (
    <div data-testid="reactive-stores-probe">
      <span data-testid="probe-demo-active">{String(demoActive)}</span>
      <span data-testid="probe-holdings">{portfolio.holdings.length}</span>
      <span data-testid="probe-cash-usd">{portfolio.idleCashUsd}</span>
      <span data-testid="probe-cash-hkd">{portfolio.idleCashHkd}</span>
      <span data-testid="probe-trades">{trades.length}</span>
      <span data-testid="probe-streak">{streak.currentStreakDays}</span>
      <span data-testid="probe-risk-customized">{String(riskProfile.customized)}</span>
      <span data-testid="probe-risk-us">{riskProfile.usAccountUsd}</span>
      <span data-testid="probe-risk-hk">{riskProfile.hkAccountHkd}</span>
      <span data-testid="probe-risk-cap">{riskProfile.maxSingleNameCapPct}</span>
      <span data-testid="probe-alerts">{alerts.length}</span>
      <span data-testid="probe-pinned-count">{pinnedTickers.length}</span>
      <span data-testid="probe-pinned-list">{pinnedTickers.join(",")}</span>
      <span data-testid="probe-notes-count">{noteTickers.length}</span>
      <span data-testid="probe-notes-tickers">{noteTickers.join(",")}</span>
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetGuidedDemoWorkspace();
  vi.mocked(deskAudio.playDeskSound).mockClear();
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearDisciplineHistory();
  resetPersonalRiskProfile();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("Guided HK/US Demo Mode (demo-workspace-seed + GuidedDemoLauncher)", () => {
  it("NEVER auto-seeds any store on fresh mount and keeps clean default empty state", () => {
    render(
      <>
        <GuidedDemoLauncher variant="inline" />
        <ReactiveStoresProbe />
      </>,
    );

    expect(isGuidedDemoActive()).toBe(false);
    expect(window.localStorage.getItem(GUIDED_DEMO_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(DISCIPLINE_STREAK_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(RISK_PROFILE_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(PINNED_TICKERS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(TICKER_NOTES_STORAGE_KEY)).toBeNull();

    expect(getPortfolioState().holdings).toHaveLength(0);
    expect(readTradeJournal()).toHaveLength(0);
    expect(Object.keys(getDisciplineHistory())).toHaveLength(0);
    expect(readPersonalRiskProfile()).toEqual(DEFAULT_RISK_PROFILE);
    expect(readPinnedTickers()).toEqual([]);
    expect(readTickerNotes()).toEqual({});

    expect(screen.getByTestId("probe-demo-active")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-holdings")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-trades")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-streak")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-risk-customized")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-alerts")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-pinned-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-pinned-list")).toHaveTextContent("");
    expect(screen.getByTestId("probe-notes-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-notes-tickers")).toHaveTextContent("");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-active", "false");
    expect(launcher).toHaveTextContent(
      "Want to see the full HK/US Portfolio Co-Pilot, 5-day Discipline Streak & Autopsy Coach populated in 1 click?",
    );
    expect(within(launcher).getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (HK/US)",
    );
    expect(within(launcher).queryByTestId("reset-guided-demo-btn")).not.toBeInTheDocument();
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  it("populates all 5 stores atomically on Try Guided Demo click, lights up Grade A Autopsy + R-Curve + Weekly Packet, flips UI to active with jump links, and fires playDeskSound('complete')", () => {
    const demoEvents: Event[] = [];
    const onDemoChange = (e: Event) => demoEvents.push(e);
    window.addEventListener(GUIDED_DEMO_CHANGE_EVENT, onDemoChange);

    try {
      render(
        <>
          <GuidedDemoLauncher variant="inline" />
          <ReactiveStoresProbe />
        </>,
      );

      fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

      // Audio cue & storage marker + event
      expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
      expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");
      expect(window.localStorage.getItem(GUIDED_DEMO_STORAGE_KEY)).toBe("1");
      expect(isGuidedDemoActive()).toBe(true);
      expect(demoEvents.length).toBeGreaterThanOrEqual(1);

      // Reactive hooks update instantaneously across all 5 stores
      expect(screen.getByTestId("probe-demo-active")).toHaveTextContent("true");
      expect(screen.getByTestId("probe-holdings")).toHaveTextContent("4");
      expect(screen.getByTestId("probe-cash-usd")).toHaveTextContent("12000");
      expect(screen.getByTestId("probe-cash-hkd")).toHaveTextContent("120000");
      expect(screen.getByTestId("probe-trades")).toHaveTextContent("4");
      expect(screen.getByTestId("probe-streak")).toHaveTextContent("5");
      expect(screen.getByTestId("probe-risk-customized")).toHaveTextContent("true");
      expect(screen.getByTestId("probe-risk-us")).toHaveTextContent("50000");
      expect(screen.getByTestId("probe-risk-hk")).toHaveTextContent("350000");
      expect(screen.getByTestId("probe-risk-cap")).toHaveTextContent("25");
      expect(screen.getByTestId("probe-alerts")).toHaveTextContent("2");
      expect(screen.getByTestId("probe-pinned-count")).toHaveTextContent("2");
      expect(screen.getByTestId("probe-pinned-list")).toHaveTextContent("LLY,9988.HK");
      expect(screen.getByTestId("probe-notes-count")).toHaveTextContent("3");
      expect(screen.getByTestId("probe-notes-tickers")).toHaveTextContent(
        "0700.HK,9988.HK,LLY",
      );

      // 1. Portfolio holdings
      const portfolio = getPortfolioState();
      expect(portfolio.holdings.map((h) => h.ticker)).toEqual([
        "0700.HK",
        "NVDA",
        "MSFT",
        "1299.HK",
      ]);

      // 2. Trade Journal + KPIs + Cumulative R-Curve + Mistake Autopsy Grade A
      const trades = readTradeJournal();
      expect(trades).toHaveLength(4);
      const byTicker = new Map(trades.map((t) => [t.ticker, t]));
      expect(byTicker.get("0700.HK")?.status).toBe("hit_target");
      expect(byTicker.get("0700.HK")?.plannedRr).toBe(2.4);
      expect(byTicker.get("NVDA")?.status).toBe("hit_target");
      expect(byTicker.get("NVDA")?.plannedRr).toBe(2.1);
      expect(byTicker.get("9988.HK")?.status).toBe("stopped");
      expect(byTicker.get("MSFT")?.status).toBe("open");

      const stats = computeJournalDisciplineStats(trades);
      expect(stats.total).toBe(4);
      expect(stats.openCount).toBe(1);
      expect(stats.closedCount).toBe(3);
      expect(stats.winRatePct).toBe(66.7);
      expect(stats.withDefinedStopPct).toBe(100);
      expect(stats.totalRealizedR).toBe(3.5);
      expect(stats.expectancyR).toBe(1.17);

      const rCurve = buildJournalCumulativeRSeries(trades);
      expect(rCurve.closedCount).toBe(3);
      expect(rCurve.netR).toBe(3.5);

      const autopsy = computeJournalEdgeAutopsy(trades);
      expect(autopsy).not.toBeNull();
      expect(autopsy?.edgeGrade).toBe("A");

      // 3. 5-Day HKT Sleep-Well Streak
      const history = getDisciplineHistory();
      const streak = computeDisciplineStreak(history);
      expect(streak.currentStreakDays).toBe(5);
      expect(streak.bestStreakDays).toBe(5);
      expect(streak.completedLast30Days).toBe(5);
      expect(streak.todayCompleted).toBe(true);

      // 4. Risk Profile
      const riskProfile = readPersonalRiskProfile();
      expect(riskProfile).toEqual({
        ...GUIDED_DEMO_RISK_PROFILE,
        customized: true,
      });

      // 5. Armed Protective Stop Alerts
      const storedAlerts = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
      ) as Array<{ ticker: string; kind: string; direction: string }>;
      expect(storedAlerts).toHaveLength(2);
      expect(storedAlerts.map((a) => a.ticker).sort()).toEqual(["0700.HK", "NVDA"]);
      expect(storedAlerts.every((a) => a.kind === "stop" && a.direction === "below")).toBe(
        true,
      );

      // 6. Stalking Pinned Stock Ideas (LLY & 9988.HK, strictly distinct from the 4 owned holdings)
      const pinned = readPinnedTickers();
      expect(pinned).toEqual(["LLY", "9988.HK"]);
      const ownedSet = new Set(portfolio.holdings.map((h) => h.ticker));
      for (const sym of pinned) {
        expect(ownedSet.has(sym)).toBe(false);
      }
      expect(window.localStorage.getItem(PINNED_TICKERS_STORAGE_KEY)).toBe(
        JSON.stringify(["LLY", "9988.HK"]),
      );

      // 7. Private Per-Ticker Thesis Notes (LLY & 9988.HK for Home PinnedIdeasRibbon + 0700.HK for Decision Desk)
      const seededNotes = readTickerNotes();
      expect(Object.keys(seededNotes).sort()).toEqual([
        "0700.HK",
        "9988.HK",
        "LLY",
      ]);
      expect(seededNotes.LLY?.note).toMatch(/pullback/i);
      expect(seededNotes["9988.HK"]?.note).toMatch(/earnings/i);
      expect(seededNotes["0700.HK"]?.note).toMatch(/compounder/i);

      // Weekly Review Packet lights up cleanly
      const weekly = computeWeeklyReviewSummary({
        riskProfile,
        streakSummary: streak,
        journalEntries: trades,
        portfolioState: portfolio,
      });
      expect(weekly.processScore).toBeGreaterThanOrEqual(80);
      expect(weekly.portfolio.holdingsCount).toBe(4);
      expect(weekly.discipline.currentStreakDays).toBe(5);
      expect(weekly.journal.total).toBe(4);

      // Launcher active banner UI & 3 jump links
      const launcher = screen.getByTestId("guided-demo-launcher");
      expect(launcher).toHaveAttribute("data-demo-active", "true");
      expect(within(launcher).getByTestId("guided-demo-status-dot")).toBeInTheDocument();
      expect(launcher).toHaveTextContent("Guided HK/US Demo Active");
      expect(within(launcher).queryByTestId("load-guided-demo-btn")).not.toBeInTheDocument();

      expect(
        within(launcher).getByRole("link", { name: /Portfolio Co-Pilot/i }),
      ).toHaveAttribute("href", "/portfolio");
      expect(
        within(launcher).getByRole("link", { name: /Discipline & Autopsy/i }),
      ).toHaveAttribute("href", "/profile");
      expect(
        within(launcher).getByRole("link", { name: /Decision Desk/i }),
      ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
      expect(within(launcher).getByTestId("reset-guided-demo-btn")).toHaveTextContent(
        "Reset Demo",
      );
    } finally {
      window.removeEventListener(GUIDED_DEMO_CHANGE_EVENT, onDemoChange);
    }
  });

  it("wipes all 5 stores cleanly back to empty/default state on Reset Demo click, hides active banner, and fires playDeskSound('tick')", () => {
    render(
      <>
        <GuidedDemoLauncher variant="banner" />
        <ReactiveStoresProbe />
      </>,
    );

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    expect(screen.getByTestId("probe-demo-active")).toHaveTextContent("true");
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("reset-guided-demo-btn"));

    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

    expect(isGuidedDemoActive()).toBe(false);
    expect(window.localStorage.getItem(GUIDED_DEMO_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(DISCIPLINE_STREAK_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(RISK_PROFILE_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(PINNED_TICKERS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(TICKER_NOTES_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY)).toBeNull();

    expect(getPortfolioState()).toEqual({
      holdings: [],
      idleCashUsd: 0,
      idleCashHkd: 0,
    });
    expect(readTradeJournal()).toHaveLength(0);
    expect(Object.keys(getDisciplineHistory())).toHaveLength(0);
    expect(readPersonalRiskProfile()).toEqual(DEFAULT_RISK_PROFILE);
    expect(readPinnedTickers()).toEqual([]);
    expect(readTickerNotes()).toEqual({});

    expect(screen.getByTestId("probe-demo-active")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-holdings")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-cash-usd")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-cash-hkd")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-trades")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-streak")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-risk-customized")).toHaveTextContent("false");
    expect(screen.getByTestId("probe-alerts")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-pinned-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-pinned-list")).toHaveTextContent("");
    expect(screen.getByTestId("probe-notes-count")).toHaveTextContent("0");
    expect(screen.getByTestId("probe-notes-tickers")).toHaveTextContent("");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-active", "false");
    expect(launcher).not.toHaveTextContent("Guided HK/US Demo Active");
    expect(within(launcher).getByTestId("load-guided-demo-btn")).toBeInTheDocument();
    expect(within(launcher).queryByTestId("reset-guided-demo-btn")).not.toBeInTheDocument();
  });

  it("seeds exact 5 consecutive HKT date keys for a deterministic Date and remains idempotent on repeated calls", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z"); // 2026-06-15 14:00 HKT
    const expectedTodayKey = getDisciplineHktDateKey(fixedNow);
    expect(expectedTodayKey).toBe("2026-06-15");

    const first = seedGuidedHkUsDemoWorkspace(fixedNow);
    expect(first.streakDateKeys).toEqual([
      "2026-06-11",
      "2026-06-12",
      "2026-06-13",
      "2026-06-14",
      "2026-06-15",
    ]);
    expect(first.pinnedTickers).toEqual(["LLY", "9988.HK"]);

    // Calling twice must not duplicate holdings, journal trades, alerts, or pinned ideas
    const second = seedGuidedHkUsDemoWorkspace(fixedNow);
    expect(second.portfolio.holdings).toHaveLength(4);
    expect(readTradeJournal()).toHaveLength(4);
    expect(second.alerts).toHaveLength(2);
    expect(second.pinnedTickers).toEqual(["LLY", "9988.HK"]);
    expect(readPinnedTickers()).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(second.tickerNotes).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
    expect(computeDisciplineStreak(getDisciplineHistory(), expectedTodayKey).currentStreakDays).toBe(
      5,
    );
  });

  it("snapshots pre-existing user tickerNotes when activating Guided Demo and restores them cleanly on Reset Demo (even across repeated seeds)", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z");
    saveTickerNote("AAPL", "My personal AAPL thesis before demo", fixedNow);

    seedGuidedHkUsDemoWorkspace(fixedNow);
    // Demo notes are active now
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
    expect(readTickerNotes().AAPL).toBeUndefined();

    // Repeated seed must NOT clobber the saved pre-demo snapshot
    seedGuidedHkUsDemoWorkspace(fixedNow);
    expect(Object.keys(readTickerNotes()).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);

    // Reset Demo restores the user's pre-existing AAPL note and removes demo notes + backup key
    resetGuidedDemoWorkspace();
    expect(Object.keys(readTickerNotes())).toEqual(["AAPL"]);
    expect(readTickerNotes().AAPL?.note).toBe(
      "My personal AAPL thesis before demo",
    );
    expect(window.localStorage.getItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY)).toBeNull();
  });

  it("uses solid opaque surface classes with zero .al-glass, print:hidden, and min-w-0 max-w-full in both inline and banner variants", () => {
    const { rerender } = render(<GuidedDemoLauncher variant="inline" />);
    const inlineEl = screen.getByTestId("guided-demo-launcher");
    expect(inlineEl.className).toContain("bg-white");
    expect(inlineEl.className).toContain("dark:bg-[#161e2e]");
    expect(inlineEl.className).toContain("print:hidden");
    expect(inlineEl.className).toContain("min-w-0");
    expect(inlineEl.className).toContain("max-w-full");
    expect(inlineEl.className).not.toContain("al-glass");
    expect(inlineEl.className).not.toContain("backdrop-blur");
    expect(inlineEl.querySelector(".al-glass")).toBeNull();

    rerender(<GuidedDemoLauncher variant="banner" />);
    const bannerEl = screen.getByTestId("guided-demo-launcher");
    expect(bannerEl).toHaveAttribute("data-variant", "banner");
    expect(bannerEl.className).toContain("bg-white");
    expect(bannerEl.className).toContain("dark:bg-[#161e2e]");
    expect(bannerEl.className).toContain("print:hidden");
    expect(bannerEl.className).not.toContain("al-glass");
    expect(bannerEl.querySelector(".al-glass")).toBeNull();
  });

  it("mounts GuidedDemoLauncher cleanly on / and /plans without auto-seeding and preserves strict default-only Next.js 16 exports", async () => {
    const HomeModule = await import("@/app/page");
    const PlansModule = await import("@/app/plans/page");

    expect(Object.keys(HomeModule)).toEqual(["default"]);
    expect(typeof HomeModule.default).toBe("function");
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const HomePage = HomeModule.default;
    const PlansPage = PlansModule.default;

    // Home mount keeps Daily Desk & Tools collapsed by default and stores empty until clicked
    const homeView = renderWithProviders(<HomePage />);
    expect(screen.queryByTestId("guided-demo-launcher")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("home-workspace-tools-toggle"));
    const homeLauncher = screen.getByTestId("guided-demo-launcher");
    expect(homeLauncher).toHaveAttribute("data-variant", "inline");
    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings).toHaveLength(0);
    homeView.unmount();

    // Plans mount keeps stores empty, mounts launcher with zero .al-glass anywhere on /plans
    const { container } = renderWithProviders(<PlansPage />);
    const plansLauncher = screen.getByTestId("guided-demo-launcher");
    expect(plansLauncher).toHaveAttribute("data-variant", "banner");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings).toHaveLength(0);
  });
});

function ReactivePersonaProbe() {
  const active = useGuidedDemoActive();
  const persona = useGuidedDemoPersona();
  const risk = usePersonalRiskProfile();
  const portfolio = usePortfolioState();
  return (
    <div data-testid="reactive-persona-probe">
      <span data-testid="persona-probe-active">{String(active)}</span>
      <span data-testid="persona-probe-id">{persona}</span>
      <span data-testid="persona-probe-broker">{risk.preferredBroker}</span>
      <span data-testid="persona-probe-tickers">
        {portfolio.holdings.map((h) => h.ticker).join(",")}
      </span>
    </div>
  );
}

describe("Track 144A — 3 Interactive Demo Personas & Tailored Compare Flagship Link", () => {
  it("exports all 3 GUIDED_DEMO_PERSONAS with exact labels, subtitles, deskHrefs, and tailored compare links", () => {
    expect(GUIDED_DEMO_PERSONAS).toHaveLength(3);
    expect(GUIDED_DEMO_PERSONAS.map((p) => p.id)).toEqual([
      "hk-commuter",
      "dividend-income",
      "us-growth",
    ]);

    const commuter = getGuidedDemoPersonaMeta("hk-commuter");
    expect(commuter).toEqual({
      id: "hk-commuter",
      label: "HK Office Commuter",
      shortLabel: "HK/US Balanced",
      subtitle: "4 holdings · 4 trades · 5d streak · 2 stops",
      compareHref: "/tickers?ticker=0700.HK&compare=NVDA",
      compareLabel: "Compare 0700.HK vs NVDA →",
      deskHref: "/tickers?ticker=0700.HK",
    });

    const dividend = getGuidedDemoPersonaMeta("dividend-income");
    expect(dividend).toEqual({
      id: "dividend-income",
      label: "HKEX Dividend Builder",
      shortLabel: "HKEX Income",
      subtitle: "4 HKEX holdings · 4 trades · 5d streak · 2 stops",
      compareHref: "/tickers?ticker=0005.HK&compare=1299.HK",
      compareLabel: "Compare 0005.HK vs 1299.HK →",
      deskHref: "/tickers?ticker=0005.HK",
    });

    const usGrowth = getGuidedDemoPersonaMeta("us-growth");
    expect(usGrowth).toEqual({
      id: "us-growth",
      label: "US AI & Growth Swing",
      shortLabel: "US Swing",
      subtitle: "4 US holdings · 4 trades · 5d streak · 2 stops",
      compareHref: "/tickers?ticker=NVDA&compare=MSFT",
      compareLabel: "Compare NVDA vs MSFT →",
      deskHref: "/tickers?ticker=NVDA",
    });
  });

  it("defaults getGuidedDemoPersona() to 'hk-commuter' without writing storage and recovers from corrupt storage values", () => {
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBeNull();
    expect(getGuidedDemoPersona()).toBe("hk-commuter");
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBeNull();

    window.localStorage.setItem(GUIDED_DEMO_PERSONA_STORAGE_KEY, "unknown-persona");
    expect(getGuidedDemoPersona()).toBe("hk-commuter");
  });

  it("preserves exact hk-commuter seed across no-arg, Date-only, string-id, and options-object call signatures", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z");

    const fromDate = seedGuidedHkUsDemoWorkspace(fixedNow);
    const fromOptions = seedGuidedHkUsDemoWorkspace({
      now: fixedNow,
      persona: "hk-commuter",
    });
    const fromString = seedGuidedHkUsDemoWorkspace("hk-commuter");

    expect(fromDate.persona).toBe("hk-commuter");
    expect(fromOptions.persona).toBe("hk-commuter");
    expect(fromString.persona).toBe("hk-commuter");
    expect(getGuidedDemoPersona()).toBe("hk-commuter");
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBe(
      "hk-commuter",
    );

    expect(fromOptions.portfolio).toEqual(fromDate.portfolio);
    expect(fromOptions.riskProfile).toEqual(fromDate.riskProfile);
    expect(fromOptions.pinnedTickers).toEqual(["LLY", "9988.HK"]);
    expect(Object.keys(fromOptions.tickerNotes).sort()).toEqual([
      "0700.HK",
      "9988.HK",
      "LLY",
    ]);
    expect(fromOptions.alerts.map((a) => a.ticker).sort()).toEqual([
      "0700.HK",
      "NVDA",
    ]);
    expect(fromOptions.trades.map((t) => t.ticker)).toEqual(
      fromDate.trades.map((t) => t.ticker),
    );
  });

  it("seeds 'dividend-income' persona with 4 HKEX holdings, HK$500k/$20k 0.5% risk profile, 4 disciplined HKEX trades (Grade A), 5d streak, 2 stops, pinned 0388.HK & 0941.HK, and dividend notes", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z");
    const summary = seedGuidedHkUsDemoWorkspace({
      now: fixedNow,
      persona: "dividend-income",
    });

    expect(summary.active).toBe(true);
    expect(summary.persona).toBe("dividend-income");
    expect(getGuidedDemoPersona()).toBe("dividend-income");
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBe(
      "dividend-income",
    );

    // 4 HKEX income holdings
    const portfolio = getPortfolioState();
    expect(portfolio.holdings.map((h) => h.ticker)).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "0700.HK",
    ]);
    expect(portfolio.holdings.every((h) => h.currency === "HKD")).toBe(true);
    expect(portfolio.idleCashHkd).toBe(155_000);
    expect(portfolio.idleCashUsd).toBe(5_000);

    // Risk profile & broker
    expect(readPersonalRiskProfile()).toEqual({
      usAccountUsd: 20_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 0.5,
      maxSingleNameCapPct: 25,
      preferredBroker: "Futu / Moomoo",
      customized: true,
    });

    // 4 disciplined trades -> Grade A Autopsy + positive R-Curve + Weekly Review
    const trades = readTradeJournal();
    expect(trades).toHaveLength(4);
    expect(trades.every((t) => t.currencyPrefix === "HK$")).toBe(true);
    const stats = computeJournalDisciplineStats(trades);
    expect(stats.closedCount).toBe(3);
    expect(stats.openCount).toBe(1);
    expect(stats.withDefinedStopPct).toBe(100);
    expect(stats.totalRealizedR).toBe(3.5);
    expect(computeJournalEdgeAutopsy(trades)?.edgeGrade).toBe("A");
    expect(buildJournalCumulativeRSeries(trades).netR).toBe(3.5);

    // 5-day streak
    const streak = computeDisciplineStreak(getDisciplineHistory(), "2026-06-15");
    expect(streak.currentStreakDays).toBe(5);

    // Weekly Review Packet
    const weekly = computeWeeklyReviewSummary({
      riskProfile: summary.riskProfile,
      streakSummary: streak,
      journalEntries: trades,
      portfolioState: portfolio,
    });
    expect(weekly.processScore).toBeGreaterThanOrEqual(80);

    // 2 stops
    expect(summary.alerts).toHaveLength(2);
    expect(summary.alerts.map((a) => a.ticker).sort()).toEqual([
      "0005.HK",
      "1299.HK",
    ]);

    // Pinned tickers & dividend notes
    expect(readPinnedTickers()).toEqual(["0388.HK", "0941.HK"]);
    const notes = readTickerNotes();
    expect(Object.keys(notes).sort()).toEqual(["0005.HK", "0388.HK", "0941.HK"]);
    expect(notes["0005.HK"]?.note).toMatch(/dividend/i);
    expect(notes["0941.HK"]?.note).toMatch(/dividend|yield/i);
  });

  it("seeds 'us-growth' persona with 4 US holdings, $50k/HK$150k 1.5% IBKR risk profile, 4 disciplined US trades (Grade A), 5d streak, 2 stops, pinned AVGO & TSM, and swing notes", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z");
    const summary = seedGuidedHkUsDemoWorkspace({
      now: fixedNow,
      persona: "us-growth",
    });

    expect(summary.active).toBe(true);
    expect(summary.persona).toBe("us-growth");
    expect(getGuidedDemoPersona()).toBe("us-growth");
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBe(
      "us-growth",
    );

    // 4 US holdings
    const portfolio = getPortfolioState();
    expect(portfolio.holdings.map((h) => h.ticker)).toEqual([
      "NVDA",
      "MSFT",
      "LLY",
      "AMD",
    ]);
    expect(portfolio.holdings.every((h) => h.currency === "USD")).toBe(true);
    expect(portfolio.idleCashUsd).toBe(18_000);
    expect(portfolio.idleCashHkd).toBe(30_000);

    // Risk profile & IBKR broker
    expect(readPersonalRiskProfile()).toEqual({
      usAccountUsd: 50_000,
      hkAccountHkd: 150_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 25,
      preferredBroker: "IBKR",
      customized: true,
    });

    // 4 disciplined US trades -> Grade A Autopsy + positive R-Curve
    const trades = readTradeJournal();
    expect(trades).toHaveLength(4);
    expect(trades.every((t) => t.currencyPrefix === "$")).toBe(true);
    const stats = computeJournalDisciplineStats(trades);
    expect(stats.closedCount).toBe(3);
    expect(stats.openCount).toBe(1);
    expect(stats.withDefinedStopPct).toBe(100);
    expect(stats.totalRealizedR).toBe(3.6);
    expect(computeJournalEdgeAutopsy(trades)?.edgeGrade).toBe("A");
    expect(buildJournalCumulativeRSeries(trades).netR).toBe(3.6);

    // 5-day streak & 2 stops
    expect(
      computeDisciplineStreak(getDisciplineHistory(), "2026-06-15")
        .currentStreakDays,
    ).toBe(5);
    expect(summary.alerts).toHaveLength(2);
    expect(summary.alerts.map((a) => a.ticker).sort()).toEqual(["MSFT", "NVDA"]);

    // Pinned tickers distinct from holdings & swing notes
    const pinned = readPinnedTickers();
    expect(pinned).toEqual(["AVGO", "TSM"]);
    const ownedSet = new Set(portfolio.holdings.map((h) => h.ticker));
    for (const sym of pinned) {
      expect(ownedSet.has(sym)).toBe(false);
    }

    const notes = readTickerNotes();
    expect(Object.keys(notes).sort()).toEqual(["AVGO", "NVDA", "TSM"]);
    expect(notes.AVGO?.note).toMatch(/swing/i);
    expect(notes.TSM?.note).toMatch(/swing/i);
    expect(notes.NVDA?.note).toMatch(/swing/i);
  });

  it("clears GUIDED_DEMO_PERSONA_STORAGE_KEY back to 'hk-commuter' and restores pre-demo user notes on reset after alternate persona", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z");
    saveTickerNote("0388.HK", "My personal pre-demo HKEX thesis", fixedNow);

    seedGuidedHkUsDemoWorkspace({ now: fixedNow, persona: "dividend-income" });
    expect(getGuidedDemoPersona()).toBe("dividend-income");
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBe(
      "dividend-income",
    );

    resetGuidedDemoWorkspace();
    expect(isGuidedDemoActive()).toBe(false);
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBeNull();
    expect(getGuidedDemoPersona()).toBe("hk-commuter");
    expect(Object.keys(readTickerNotes())).toEqual(["0388.HK"]);
    expect(readTickerNotes()["0388.HK"]?.note).toBe(
      "My personal pre-demo HKEX thesis",
    );
    expect(window.localStorage.getItem(GUIDED_DEMO_PRE_NOTES_BACKUP_KEY)).toBeNull();
  });

  it("preserves original pre-demo notes when switching directly between personas before resetting", () => {
    const fixedNow = new Date("2026-06-15T06:00:00Z");
    saveTickerNote("META", "Original pre-demo META note", fixedNow);

    seedGuidedHkUsDemoWorkspace({ now: fixedNow, persona: "dividend-income" });
    expect(readTickerNotes().META).toBeUndefined();

    // Re-seed with a second persona while demo is already active
    seedGuidedHkUsDemoWorkspace({ now: fixedNow, persona: "us-growth" });
    expect(getGuidedDemoPersona()).toBe("us-growth");
    expect(Object.keys(readTickerNotes()).sort()).toEqual(["AVGO", "NVDA", "TSM"]);

    // Reset must restore META (NOT dividend-income notes)
    resetGuidedDemoWorkspace();
    expect(Object.keys(readTickerNotes())).toEqual(["META"]);
    expect(readTickerNotes().META?.note).toBe("Original pre-demo META note");
  });

  it("reactively updates useGuidedDemoPersona() across persona seeds, resets, and cross-tab storage events", () => {
    render(<ReactivePersonaProbe />);
    expect(screen.getByTestId("persona-probe-active")).toHaveTextContent("false");
    expect(screen.getByTestId("persona-probe-id")).toHaveTextContent("hk-commuter");

    act(() => {
      seedGuidedHkUsDemoWorkspace({ persona: "us-growth" });
    });
    expect(screen.getByTestId("persona-probe-active")).toHaveTextContent("true");
    expect(screen.getByTestId("persona-probe-id")).toHaveTextContent("us-growth");
    expect(screen.getByTestId("persona-probe-broker")).toHaveTextContent("IBKR");
    expect(screen.getByTestId("persona-probe-tickers")).toHaveTextContent(
      "NVDA,MSFT,LLY,AMD",
    );

    // Simulate cross-tab storage update to dividend-income
    act(() => {
      window.localStorage.setItem(
        GUIDED_DEMO_PERSONA_STORAGE_KEY,
        "dividend-income",
      );
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: GUIDED_DEMO_PERSONA_STORAGE_KEY,
          newValue: "dividend-income",
        }),
      );
    });
    expect(screen.getByTestId("persona-probe-id")).toHaveTextContent(
      "dividend-income",
    );

    act(() => {
      resetGuidedDemoWorkspace();
    });
    expect(screen.getByTestId("persona-probe-active")).toHaveTextContent("false");
    expect(screen.getByTestId("persona-probe-id")).toHaveTextContent("hk-commuter");
  });

  it("renders interactive persona pill group when inactive with aria-pressed, high-contrast brushed-gold styling, and playDeskSound('tick')", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    const group = screen.getByTestId("guided-demo-persona-group");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Choose demo investor persona");

    const commuterBtn = screen.getByTestId("guided-demo-persona-hk-commuter");
    const dividendBtn = screen.getByTestId("guided-demo-persona-dividend-income");
    const usGrowthBtn = screen.getByTestId("guided-demo-persona-us-growth");

    expect(commuterBtn).toHaveAttribute("aria-pressed", "true");
    expect(dividendBtn).toHaveAttribute("aria-pressed", "false");
    expect(usGrowthBtn).toHaveAttribute("aria-pressed", "false");
    expect(commuterBtn.className).toContain("border-[var(--al-gold)]");
    expect(commuterBtn.className).toContain("bg-[#fef9eb]");
    expect(commuterBtn.className).toContain("text-[#7c5a00]");
    expect(commuterBtn.className).toContain("dark:bg-[#241d0c]");
    expect(commuterBtn.className).toContain("dark:text-[#f5d57a]");
    expect(commuterBtn.className).not.toContain("al-chip-btn");

    // Clicking HKEX Income pill switches selection and plays tick sound
    fireEvent.click(dividendBtn);
    expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
    expect(dividendBtn).toHaveAttribute("aria-pressed", "true");
    expect(commuterBtn).toHaveAttribute("aria-pressed", "false");
    expect(dividendBtn.className).toContain("border-[var(--al-gold)]");
    expect(dividendBtn.className).toContain("bg-[#fef9eb]");
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (HKEX Income)",
    );
    expect(screen.getByTestId("guided-demo-selected-preview")).toHaveTextContent(
      "HKEX Dividend Builder · 4 HKEX holdings · 4 trades · 5d streak · 2 stops",
    );

    // Still has not auto-seeded any store until Load CTA is clicked
    expect(isGuidedDemoActive()).toBe(false);
    expect(getPortfolioState().holdings).toHaveLength(0);
  });

  it("loads HKEX Dividend Builder via UI click with active persona badge, tailored Decision Desk & Compare jump links", () => {
    render(<GuidedDemoLauncher variant="banner" />);

    fireEvent.click(screen.getByTestId("guided-demo-persona-dividend-income"));
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-active", "true");
    expect(launcher).toHaveAttribute("data-demo-persona", "dividend-income");
    expect(within(launcher).getByTestId("guided-demo-active-persona")).toHaveTextContent(
      "HKEX Dividend Builder",
    );
    expect(within(launcher).getByTestId("guided-demo-active-subtitle")).toHaveTextContent(
      "4 HKEX holdings · 4 trades · 5d streak · 2 stops",
    );

    expect(
      within(launcher).getByRole("link", { name: /Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0005.HK");

    const compareLink = within(launcher).getByTestId("guided-demo-compare-link");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0005.HK&compare=1299.HK",
    );
    expect(compareLink).toHaveTextContent("Compare 0005.HK vs 1299.HK →");
    expect(compareLink.className).toContain("border-[var(--al-gold)]");
    expect(compareLink.className).toContain("bg-[#fef9eb]");
    expect(compareLink.className).toContain("dark:bg-[#241d0c]");

    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
      "0005.HK",
      "0941.HK",
      "1299.HK",
      "0700.HK",
    ]);
    expect(readPersonalRiskProfile().defaultRiskPct).toBe(0.5);
  });

  it("loads US AI & Growth Swing via UI click with IBKR profile, active persona badge, and tailored NVDA vs MSFT compare link", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    fireEvent.click(screen.getByTestId("guided-demo-persona-us-growth"));
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (US Swing)",
    );
    vi.mocked(deskAudio.playDeskSound).mockClear();

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("complete");

    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(launcher).toHaveAttribute("data-demo-persona", "us-growth");
    expect(within(launcher).getByTestId("guided-demo-active-persona")).toHaveTextContent(
      "US AI & Growth Swing",
    );
    expect(within(launcher).getByTestId("guided-demo-active-subtitle")).toHaveTextContent(
      "4 US holdings · 4 trades · 5d streak · 2 stops",
    );
    expect(
      within(launcher).getByRole("link", { name: /Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");

    const compareLink = within(launcher).getByTestId("guided-demo-compare-link");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=MSFT",
    );
    expect(compareLink).toHaveTextContent("Compare NVDA vs MSFT →");

    expect(getPortfolioState().holdings.map((h) => h.ticker)).toEqual([
      "NVDA",
      "MSFT",
      "LLY",
      "AMD",
    ]);
    expect(readPersonalRiskProfile().preferredBroker).toBe("IBKR");
    expect(readPinnedTickers()).toEqual(["AVGO", "TSM"]);
  });

  it("shows HK Office Commuter active badge & 0700.HK vs NVDA compare link on default load, and resets cleanly back to default persona selector", () => {
    render(<GuidedDemoLauncher variant="inline" />);

    fireEvent.click(screen.getByTestId("load-guided-demo-btn"));
    const launcher = screen.getByTestId("guided-demo-launcher");
    expect(within(launcher).getByTestId("guided-demo-active-persona")).toHaveTextContent(
      "HK Office Commuter",
    );
    const compareLink = within(launcher).getByTestId("guided-demo-compare-link");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink).toHaveTextContent("Compare 0700.HK vs NVDA →");

    // Reset returns to inactive selector with default hk-commuter selected & persona key cleared
    fireEvent.click(within(launcher).getByTestId("reset-guided-demo-btn"));
    expect(window.localStorage.getItem(GUIDED_DEMO_PERSONA_STORAGE_KEY)).toBeNull();
    expect(screen.getByTestId("guided-demo-persona-hk-commuter")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("load-guided-demo-btn")).toHaveTextContent(
      "Try Guided Demo (HK/US)",
    );
    expect(within(launcher).queryByTestId("guided-demo-compare-link")).not.toBeInTheDocument();
  });

  it("enforces zero .al-glass, zero backdrop-blur, and zero .al-chip-btn invariants across all rendered states and source code", () => {
    const personas: GuidedDemoPersonaId[] = [
      "hk-commuter",
      "dividend-income",
      "us-growth",
    ];

    for (const persona of personas) {
      cleanup();
      resetGuidedDemoWorkspace();
      const { container } = render(<GuidedDemoLauncher variant="banner" />);

      // Inactive state check
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.querySelector(".al-chip-btn")).toBeNull();
      expect(container.innerHTML).not.toContain("al-glass");
      expect(container.innerHTML).not.toContain("backdrop-blur");
      expect(container.innerHTML).not.toContain("al-chip-btn");

      // Select & activate persona
      fireEvent.click(screen.getByTestId(`guided-demo-persona-${persona}`));
      fireEvent.click(screen.getByTestId("load-guided-demo-btn"));

      // Active state check
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(container.querySelector(".al-chip-btn")).toBeNull();
      expect(container.innerHTML).not.toContain("al-glass");
      expect(container.innerHTML).not.toContain("backdrop-blur");
      expect(container.innerHTML).not.toContain("al-chip-btn");
    }

    // Source-file CI guard on GuidedDemoLauncher.tsx
    const launcherPath = path.resolve(
      process.cwd(),
      "src/components/GuidedDemoLauncher.tsx",
    );
    const launcherSource = fs.readFileSync(launcherPath, "utf8");
    expect(launcherSource).not.toMatch(/al-glass/);
    expect(launcherSource).not.toMatch(/backdrop-blur/);
    expect(launcherSource).not.toMatch(/al-chip-btn/);
  });
});
