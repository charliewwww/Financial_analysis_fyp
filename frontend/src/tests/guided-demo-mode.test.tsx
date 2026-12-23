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

import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
  GUIDED_DEMO_PRE_NOTES_BACKUP_KEY,
  GUIDED_DEMO_RISK_PROFILE,
  GUIDED_DEMO_STORAGE_KEY,
  isGuidedDemoActive,
  resetGuidedDemoWorkspace,
  seedGuidedHkUsDemoWorkspace,
  useGuidedDemoActive,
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

    // Home mount keeps stores empty until clicked
    const homeView = renderWithProviders(<HomePage />);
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
