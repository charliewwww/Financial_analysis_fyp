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
  DAILY_ACTION_QUEUE_STORAGE_KEY,
  DAILY_BRIEF_COPY_FEEDBACK_MS,
  DAILY_SETUP_NOTE_FEEDBACK_MS,
  DailyActionQueuePanel,
  buildDailyActionQueueMarkdown,
  buildDailyQueueSetupNoteSummary,
  buildFutuIbkrOrderChecklistText,
  clearDailyActionQueueState,
  getActiveHktSessionWindow,
  getHktDateKey,
  resetDailyActionQueueMarketCache,
  type BrokerOrderChecklistItem,
  type TopSetupCandidate,
} from "@/components/DailyActionQueuePanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  DISCIPLINE_STREAK_STORAGE_KEY,
  clearDisciplineHistory,
  recordDailyDisciplineProgress,
  type DisciplineHistoryMap,
} from "@/lib/discipline-streak-store";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  PINNED_TICKERS_STORAGE_KEY,
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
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
  removeTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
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

let cardSeq = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? cardSeq++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} demand catalyst.`,
    key_risk: `${ticker} downside risk.`,
    confidence: 0.85,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-06-15T08:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildSampleCards(): SignalCard[] {
  return [
    // 0700.HK: 3 Bull, 1 Neutral, avg conviction 4.25, avg evidence 88% -> #1 actionable setup
    makeCard("0700.HK", 1, "BULLISH", 5, {
      confidence: 0.9,
      one_line:
        "Evergreen games and Video Accounts expand gross margin [SOURCE: HKEX 1Q26].",
    }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 4, "NEUTRAL", 4, { confidence: 0.86 }),

    // NVDA: 2 Bull, 1 Neutral, 1 Bear, avg conviction 3.5, avg evidence 84%
    makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.84 }),
    makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.84 }),
    makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.82 }),

    // AAPL: 4 Neutral
    makeCard("AAPL", 1, "NEUTRAL", 2, { confidence: 0.8 }),
    makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
  ];
}

beforeEach(() => {
  cardSeq = 1;
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearPortfolioState();
  clearPinnedTickers();
  resetPersonalRiskProfile();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1700000000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USD/HKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-06-15T00:00:00Z",
    source: "fallback",
    cached: true,
  });
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearPortfolioState();
  clearPinnedTickers();
  resetPersonalRiskProfile();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("DailyActionQueuePanel pure helpers", () => {
  it("resolves all 4 HKT session windows accurately in Asia/Hong_Kong (UTC+8)", () => {
    // Mon 2026-06-15 08:15 HKT (00:15 UTC)
    const morning = getActiveHktSessionWindow(new Date("2026-06-15T00:15:00Z"));
    expect(morning.id).toBe("post_us_close");
    expect(morning.label).toBe("08:15 HKT · Post-US Close Queue");
    expect(getHktDateKey(new Date("2026-06-15T00:15:00Z"))).toBe("2026-06-15");

    // Mon 2026-06-15 11:29 HKT (03:29 UTC) -> still post_us_close
    expect(
      getActiveHktSessionWindow(new Date("2026-06-15T03:29:00Z")).id,
    ).toBe("post_us_close");

    // Mon 2026-06-15 12:15 HKT (04:15 UTC) -> hkex_lunch
    const lunch = getActiveHktSessionWindow(new Date("2026-06-15T04:15:00Z"));
    expect(lunch.id).toBe("hkex_lunch");
    expect(lunch.label).toBe("12:15 HKT · HKEX Midday Queue");

    // Mon 2026-06-15 16:29 HKT (08:29 UTC) -> still hkex_lunch
    expect(
      getActiveHktSessionWindow(new Date("2026-06-15T08:29:00Z")).id,
    ).toBe("hkex_lunch");

    // Mon 2026-06-15 21:00 HKT (13:00 UTC) -> pre_us_open
    const evening = getActiveHktSessionWindow(new Date("2026-06-15T13:00:00Z"));
    expect(evening.id).toBe("pre_us_open");
    expect(evening.label).toBe("21:00 HKT · Pre-US Open & Sleep-Well Queue");

    // Sat 2026-06-13 10:00 HKT (02:00 UTC) -> weekend_review
    const sat = getActiveHktSessionWindow(new Date("2026-06-13T02:00:00Z"));
    expect(sat.id).toBe("weekend_review");
    expect(sat.label).toBe("Weekend Review");

    // Sun 2026-06-14 21:00 HKT (13:00 UTC) -> weekend_review
    const sun = getActiveHktSessionWindow(new Date("2026-06-14T13:00:00Z"));
    expect(sun.id).toBe("weekend_review");
    expect(sun.label).toBe("Weekend Review");

    // UTC evening rolls over to next HKT calendar day (2026-06-15T16:30:00Z = Tue 2026-06-16 00:30 HKT)
    expect(getHktDateKey(new Date("2026-06-15T16:30:00Z"))).toBe("2026-06-16");
    expect(
      getActiveHktSessionWindow(new Date("2026-06-15T16:30:00Z")).id,
    ).toBe("post_us_close");
  });

  it("formats broker-ready Futu/IBKR order checklist text with authentic HKEX board lots and GTC", () => {
    const items: BrokerOrderChecklistItem[] = [
      {
        id: "tj-1",
        source: "journal",
        ticker: "0700.HK",
        action: "LIMIT BUY",
        currencyPrefix: "HK$",
        shares: 200,
        lots: 2,
        lotSize: 100,
        entryPrice: 341,
        stopPrice: 334.4,
        targetPrice: 368,
        timeInForce: "GTC",
      },
      {
        id: "tj-2",
        source: "journal",
        ticker: "NVDA",
        action: "LIMIT SELL",
        currencyPrefix: "$",
        shares: 15,
        lots: null,
        lotSize: null,
        entryPrice: 142,
        stopPrice: 149.5,
        targetPrice: 124,
        timeInForce: "GTC",
      },
    ];

    const sheet = buildFutuIbkrOrderChecklistText(
      items,
      "21:00 HKT · Pre-US Open & Sleep-Well Queue",
      new Date("2026-06-15T13:00:00Z"),
      ["tj-1"],
    );

    expect(sheet).toContain("Futu MooMoo / IBKR");
    expect(sheet).toContain(
      "Session: 21:00 HKT · Pre-US Open & Sleep-Well Queue · 2026-06-15 HKT",
    );
    expect(sheet).toContain(
      "- [x] LIMIT BUY 0700.HK · 200 sh (2 lots) @ HK$341.00 · Stop HK$334.40 · Target HK$368.00 · GTC",
    );
    expect(sheet).toContain(
      "- [ ] LIMIT SELL NVDA · 15 sh @ $142.00 · Stop $149.50 · Target $124.00 · GTC",
    );
  });
});

describe("DailyActionQueuePanel UI & persistence", () => {
  it("completes all 3 steps in Cash-Only mode, fires 30s Read callback, lights up Session Complete · Sleep Well, persists per HKT day, and resets cleanly", () => {
    const onQuickBrief = vi.fn();
    const monEveningHkt = new Date("2026-06-15T13:00:00Z"); // 21:00 HKT
    const tueMorningHkt = new Date("2026-06-16T00:15:00Z"); // 08:15 HKT next day

    const { unmount } = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
        now={monEveningHkt}
      />,
    );

    const queue = screen.getByTestId("daily-action-queue");
    expect(queue.className).not.toContain("al-glass");
    expect(queue.querySelector(".al-glass")).toBeNull();

    // Header starts at 0 / 3 Steps with active HKT session window
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "21:00 HKT · Pre-US Open & Sleep-Well Queue",
    );
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "0 / 3 Steps",
    );
    expect(
      screen.queryByTestId("action-queue-complete-badge"),
    ).not.toBeInTheDocument();

    // Step 1: 0 holdings -> shows Load Sample Portfolio + Mark Cash-Only Ready
    const step1 = screen.getByTestId("action-queue-step-1");
    expect(
      within(step1).getByTestId("action-queue-load-sample-btn"),
    ).toBeInTheDocument();
    const step1Btn = screen.getByTestId("action-queue-step1-btn");
    expect(step1Btn).toHaveTextContent("Mark Cash-Only Ready");
    fireEvent.click(step1Btn);
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "1 / 3 Steps",
    );

    // Step 2: picks highest-conviction actionable setup (0700.HK), strips citations, fires onQuickBrief
    const step2 = screen.getByTestId("action-queue-step-2");
    expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
    expect(step2).toHaveTextContent("BULLISH");
    expect(step2).toHaveTextContent("88% evid.");
    expect(step2).not.toHaveTextContent("[SOURCE:");

    fireEvent.click(within(step2).getByTestId("action-queue-step2-brief-btn"));
    expect(onQuickBrief).toHaveBeenCalledTimes(1);
    expect(onQuickBrief).toHaveBeenCalledWith("0700.HK");

    fireEvent.click(screen.getByTestId("action-queue-step2-btn"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "2 / 3 Steps",
    );

    // Step 3: 0 planned orders / alerts -> hides Copy button, completing lights up Session Complete badge
    const step3 = screen.getByTestId("action-queue-step-3");
    expect(
      within(step3).queryByTestId("action-queue-copy-broker-btn"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("action-queue-step3-btn"));

    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "3 / 3 Steps",
    );
    expect(screen.getByTestId("action-queue-complete-badge")).toHaveTextContent(
      "✓ Session Complete · Sleep Well",
    );

    // Verify localStorage persistence keyed by HKT date
    const stored = JSON.parse(
      window.localStorage.getItem(DAILY_ACTION_QUEUE_STORAGE_KEY) ?? "{}",
    ) as Record<string, { step1Done: boolean; step2Done: boolean; step3Done: boolean }>;
    expect(stored["2026-06-15"]).toEqual({
      step1Done: true,
      step2Done: true,
      step3Done: true,
      checkedBrokerIds: [],
    });

    // Remount on same HKT day -> restores 3 / 3 Steps and Sleep Well badge
    unmount();
    const remountSameDay = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        onQuickBrief={onQuickBrief}
        now={monEveningHkt}
      />,
    );
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "3 / 3 Steps",
    );
    expect(screen.getByTestId("action-queue-complete-badge")).toHaveTextContent(
      "✓ Session Complete · Sleep Well",
    );

    // Remount on next HKT day -> starts fresh at 0 / 3 Steps
    remountSameDay.unmount();
    const nextDayView = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        onQuickBrief={onQuickBrief}
        now={tueMorningHkt}
      />,
    );
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "08:15 HKT · Post-US Close Queue",
    );
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "0 / 3 Steps",
    );
    expect(
      screen.queryByTestId("action-queue-complete-badge"),
    ).not.toBeInTheDocument();

    // Return to Monday and test Reset button
    nextDayView.unmount();
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        onQuickBrief={onQuickBrief}
        now={monEveningHkt}
      />,
    );
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "3 / 3 Steps",
    );
    fireEvent.click(screen.getByTestId("action-queue-reset-btn"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "0 / 3 Steps",
    );
    expect(
      screen.queryByTestId("action-queue-complete-badge"),
    ).not.toBeInTheDocument();
  });

  it("loads Sample Portfolio in Step 1, evaluates holdings, ticks off planned Futu/IBKR orders in Step 3, and copies broker sheet with 2s emerald confirmation", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    // Stage 2 planned orders in personal Trade Journal
    const hkOrder = addTradeJournalEntry({
      id: "tj-hk-0700",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 368,
      plannedRr: 4.09,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 68200,
      riskAmount: 1320,
      riskPct: 1,
      status: "planned",
    });

    const usOrder = addTradeJournalEntry({
      id: "tj-us-nvda",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 134.5,
      stopPrice: 126,
      targetPrice: 152,
      plannedRr: 2.06,
      shares: 15,
      notional: 2017.5,
      riskAmount: 127.5,
      riskPct: 1,
      status: "planned",
    });

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T04:15:00Z")} // 12:15 HKT
      />,
    );

    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "12:15 HKT · HKEX Midday Queue",
    );

    // Step 1: click Load Sample Portfolio -> switches to live portfolio holdings summary
    fireEvent.click(screen.getByTestId("action-queue-load-sample-btn"));

    const step1 = screen.getByTestId("action-queue-step-1");
    expect(within(step1).getByText("4 HOLD")).toBeInTheDocument();
    expect(
      within(step1).getByRole("link", { name: /Open Portfolio/i }),
    ).toHaveAttribute("href", "/portfolio");

    const step1Btn = screen.getByTestId("action-queue-step1-btn");
    expect(step1Btn).toHaveTextContent("Mark Holdings Checked");
    fireEvent.click(step1Btn);

    // Step 2: without onQuickBrief prop, 30s Read renders as link to /tickers?ticker=0700.HK
    const step2BriefLink = screen.getByTestId("action-queue-step2-brief-btn");
    expect(step2BriefLink.tagName).toBe("A");
    expect(step2BriefLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    fireEvent.click(screen.getByTestId("action-queue-step2-btn"));

    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "2 / 3 Steps",
    );

    // Step 3: verify planned Futu/IBKR broker rows with authentic HKEX board lots & GTC
    const step3 = screen.getByTestId("action-queue-step-3");
    const hkRow = within(step3).getByTestId(
      `action-queue-broker-row-${hkOrder.id}`,
    );
    const usRow = within(step3).getByTestId(
      `action-queue-broker-row-${usOrder.id}`,
    );

    expect(hkRow).toHaveTextContent(
      "LIMIT BUY 0700.HK · 200 sh (2 lots) @ HK$341.00 · Stop HK$334.40 · Target HK$368.00 · GTC",
    );
    expect(usRow).toHaveTextContent(
      "LIMIT BUY NVDA · 15 sh @ $134.50 · Stop $126.00 · Target $152.00 · GTC",
    );

    // Tick first order -> 1/2 staged, not yet 3/3
    fireEvent.click(within(hkRow).getByRole("checkbox"));
    expect(step3).toHaveTextContent("1/2 staged");
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "2 / 3 Steps",
    );
    expect(
      screen.queryByTestId("action-queue-complete-badge"),
    ).not.toBeInTheDocument();

    // Tick second order -> 2/2 staged, Step 3 auto-completes and Sleep Well badge appears!
    fireEvent.click(within(usRow).getByRole("checkbox"));
    expect(step3).toHaveTextContent("2/2 staged");
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "3 / 3 Steps",
    );
    expect(screen.getByTestId("action-queue-complete-badge")).toHaveTextContent(
      "✓ Session Complete · Sleep Well",
    );

    // Click Copy Futu / IBKR Sheet -> copies formatted sheet and shows 2s emerald confirmation
    vi.useFakeTimers();
    const copyBtn = screen.getByTestId("action-queue-copy-broker-btn");
    expect(copyBtn).toHaveTextContent("Copy Futu / IBKR Sheet");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const copiedText = writeTextMock.mock.calls[0]?.[0] as string;
    expect(copiedText).toContain("LIMIT BUY 0700.HK · 200 sh (2 lots) @ HK$341.00");
    expect(copiedText).toContain("LIMIT BUY NVDA · 15 sh @ $134.50");
    expect(copyBtn).toHaveTextContent("Copied sheet");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    // Reverts after 2 seconds
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(copyBtn).toHaveTextContent("Copy Futu / IBKR Sheet");
  });

  it("surfaces STOP AT RISK / TRIM alerts in Step 1 and falls back to armed level alerts in Step 3 when journal has no planned trades", async () => {
    // Seed an overweight holding (>25% weight -> TRIM_PROTECT) and a stop-at-risk holding
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 130,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "9988.HK",
      shares: 100,
      avgCost: 120,
      currency: "HKD",
    });

    const cardsWithStopRisk: SignalCard[] = [
      ...buildSampleCards(),
      makeCard("9988.HK", 1, "BEARISH", 4, {
        confidence: 0.85,
        one_line: "Spot HK$100.00 breached support HK$105.00.",
        prices_snapshot: [{ close: 100, price: 100 }],
      } as Partial<SignalCard>),
    ];

    // Arm price-level alerts for 0700.HK with no planned journal entries
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 368,
    });

    render(
      <DailyActionQueuePanel
        cards={cardsWithStopRisk}
        now={new Date("2026-06-15T00:15:00Z")}
      />,
    );

    // Step 1 displays STOP AT RISK and TRIM attention pills
    const step1 = screen.getByTestId("action-queue-step-1");
    expect(step1).toHaveTextContent("1 STOP AT RISK");
    expect(step1).toHaveTextContent("1 TRIM");
    expect(step1).toHaveTextContent("9988.HK");
    expect(step1).toHaveTextContent("NVDA");

    // Step 3 falls back to armed price alerts and exposes Copy Futu / IBKR Sheet
    const step3 = screen.getByTestId("action-queue-step-3");
    expect(step3).toHaveTextContent("From Armed Price Alerts");
    expect(step3).toHaveTextContent(
      "LIMIT BUY 0700.HK · 100 sh/lot @ HK$341.00 · Stop HK$334.40 · Target HK$368.00 · GTC",
    );
    expect(
      within(step3).getByTestId("action-queue-copy-broker-btn"),
    ).toBeInTheDocument();

    // Verify print-hide classes on interactive controls
    expect(screen.getByTestId("action-queue-step1-btn").parentElement).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
    expect(screen.getByTestId("action-queue-step2-btn").parentElement).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
    expect(screen.getByTestId("action-queue-step3-btn").parentElement).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );

    // Collapse & expand cleanly
    const collapseBtn = screen.getByRole("button", {
      name: /collapse 3-step daily action queue/i,
    });
    fireEvent.click(collapseBtn);
    await waitFor(() => {
      expect(
        screen.queryByTestId("action-queue-step-1"),
      ).not.toBeInTheDocument();
    });
    fireEvent.click(
      screen.getByRole("button", { name: /expand 3-step daily action queue/i }),
    );
    expect(screen.getByTestId("action-queue-step-1")).toBeInTheDocument();
  });

  it("links Step 3 empty-state Open Journal to /profile#trade-journal with zero /journal 404 links (Cycle 69 P1 fix)", () => {
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const step3 = screen.getByTestId("action-queue-step-3");
    const openJournalLink = within(step3).getByRole("link", {
      name: /open journal/i,
    });
    expect(openJournalLink).toHaveAttribute("href", "/profile#trade-journal");

    const allLinks = screen
      .getByTestId("daily-action-queue")
      .querySelectorAll("a[href]");
    for (const anchor of Array.from(allLinks)) {
      expect(anchor.getAttribute("href")).not.toBe("/journal");
    }
  });

  it("lazily hydrates live US/HK quotes & FX in Step 1 to match /portfolio HOLD when live spot clears stop, and caches for 2m TTL (Cycle 69 P2 fix)", async () => {
    loadSampleHkUsPortfolio();

    // All 4 sample holdings have stops close to avgCost/card spot -> without live quotes: 4 STOP AT RISK.
    // With live quote MSFT = $456.92 (well above $432 stop), Step 1 must report 3 STOP AT RISK · 1 HOLD!
    const sampleCardsWithStops: SignalCard[] = [
      makeCard("0700.HK", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "0700.HK", price: 350, currency: "HKD" }],
        technical_snapshot: [
          { ticker: "0700.HK", current_price: 350, support_level: 348 },
        ],
      }),
      makeCard("NVDA", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "NVDA", price: 136, currency: "USD" }],
        technical_snapshot: [
          { ticker: "NVDA", current_price: 136, support_level: 135 },
        ],
      }),
      makeCard("MSFT", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "MSFT", price: 435, currency: "USD" }],
        technical_snapshot: [
          { ticker: "MSFT", current_price: 435, support_level: 432 },
        ],
      }),
      makeCard("1299.HK", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "1299.HK", price: 68, currency: "HKD" }],
        technical_snapshot: [
          { ticker: "1299.HK", current_price: 68, support_level: 67.5 },
        ],
      }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
      if (market === "us") {
        return {
          market: { id: "us", name: "US Equities", currency: "USD" },
          scanned_at: 1700000100,
          count: 2,
          rows: [
            {
              ticker: "MSFT",
              sectors: ["software"],
              price: 456.92,
              change_1d_pct: 1.4,
              change_1w_pct: 3.1,
              volume: 20_000_000,
              error: null,
            },
            {
              ticker: "NVDA",
              sectors: ["ai"],
              price: 136.0,
              change_1d_pct: -0.4,
              change_1w_pct: 1.2,
              volume: 45_000_000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
        scanned_at: 1700000100,
        count: 2,
        rows: [
          {
            ticker: "0700.HK",
            sectors: ["hk_tech"],
            price: 350.0,
            change_1d_pct: -0.2,
            change_1w_pct: 0.5,
            volume: 12_000_000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: ["hk_fin"],
            price: 68.0,
            change_1d_pct: 0.1,
            change_1w_pct: 0.4,
            volume: 9_000_000,
            error: null,
          },
        ],
      };
    });
    vi.mocked(api.fetchMarketFx).mockResolvedValue({
      pair: "USD/HKD",
      rate: 7.775,
      inverse_rate: 1 / 7.775,
      as_of: "2026-06-15T12:00:00Z",
      source: "yfinance",
      cached: true,
    });

    let unmountFn: (() => void) | undefined;
    await act(async () => {
      const rendered = render(
        <DailyActionQueuePanel
          cards={sampleCardsWithStops}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
      unmountFn = rendered.unmount;
    });

    const step1 = screen.getByTestId("action-queue-step-1");
    expect(step1).toHaveTextContent("3 STOP AT RISK");
    expect(step1).toHaveTextContent("1 HOLD");

    expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(1);

    // Remount within 2-minute TTL cache -> uses cached quotes with ZERO extra API calls
    unmountFn?.();
    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={sampleCardsWithStops}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
    });

    const remountedStep1 = screen.getByTestId("action-queue-step-1");
    expect(remountedStep1).toHaveTextContent("3 STOP AT RISK");
    expect(remountedStep1).toHaveTextContent("1 HOLD");
    expect(api.fetchMarketQuotes).toHaveBeenCalledTimes(2);
    expect(api.fetchMarketFx).toHaveBeenCalledTimes(1);
  });

  it("silently tolerates quote/FX fetch failures without crashing Step 1", async () => {
    loadSampleHkUsPortfolio();
    vi.mocked(api.fetchMarketQuotes).mockRejectedValue(
      new Error("Network offline"),
    );
    vi.mocked(api.fetchMarketFx).mockRejectedValue(new Error("FX offline"));

    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
    });

    expect(screen.getByTestId("action-queue-step-1")).toHaveTextContent(
      "4 HOLD",
    );
  });

  it("increments action-queue-streak-badge live on 3/3 completion, preserves yesterday's streak, and decrements cleanly on Reset", () => {
    const monEveningHkt = new Date("2026-06-15T13:00:00Z"); // 2026-06-15 HKT
    const tueMorningHkt = new Date("2026-06-16T00:15:00Z"); // 2026-06-16 08:15 HKT

    const { unmount } = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={monEveningHkt}
      />,
    );

    // Starts with no streak badge
    expect(
      screen.queryByTestId("action-queue-streak-badge"),
    ).not.toBeInTheDocument();

    // Complete Step 1 & Step 2 -> still 0d streak
    fireEvent.click(screen.getByTestId("action-queue-step1-btn"));
    fireEvent.click(screen.getByTestId("action-queue-step2-btn"));
    expect(
      screen.queryByTestId("action-queue-streak-badge"),
    ).not.toBeInTheDocument();

    // Complete Step 3 -> 3/3 steps -> 1d Sleep-Well Streak lights up live linking to /profile#discipline-heatmap!
    fireEvent.click(screen.getByTestId("action-queue-step3-btn"));
    const badge = screen.getByTestId("action-queue-streak-badge");
    expect(badge).toHaveTextContent("1d Sleep-Well Streak");
    expect(badge).toHaveAttribute("href", "/profile#discipline-heatmap");

    // Next morning at 08:15 HKT -> preserves 1d streak before today's steps are checked
    unmount();
    const { unmount: unmountTue } = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={tueMorningHkt}
      />,
    );
    expect(screen.getByTestId("action-queue-streak-badge")).toHaveTextContent(
      "1d Sleep-Well Streak",
    );

    // Completing all 3 steps on Tuesday increments live to 2d Sleep-Well Streak
    fireEvent.click(screen.getByTestId("action-queue-step1-btn"));
    fireEvent.click(screen.getByTestId("action-queue-step2-btn"));
    fireEvent.click(screen.getByTestId("action-queue-step3-btn"));
    expect(screen.getByTestId("action-queue-streak-badge")).toHaveTextContent(
      "2d Sleep-Well Streak",
    );

    // Clicking Reset drops today back to 0/3 while preserving yesterday's 1d streak
    fireEvent.click(screen.getByTestId("action-queue-reset-btn"));
    expect(screen.getByTestId("action-queue-streak-badge")).toHaveTextContent(
      "1d Sleep-Well Streak",
    );

    unmountTue();

    // Verify seeding prior day also works cleanly
    recordDailyDisciplineProgress("2026-06-14", 3);
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={tueMorningHkt}
      />,
    );
    expect(screen.getByTestId("action-queue-streak-badge")).toHaveTextContent(
      "2d Sleep-Well Streak",
    );
  });

  it("arms unprotected portfolio holdings straight from Step 1 via daily-queue-arm-stops-btn into level-alerts-store with arm audio and 2s emerald confirmation", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    // Seed 3 holdings: 0700.HK already has a stop alert; NVDA & MSFT are unprotected.
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 140,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 10,
      avgCost: 400,
      currency: "USD",
    });

    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 334.4,
      direction: "below",
      currencyPrefix: "HK$",
    });

    const cardsWithTechnicals: SignalCard[] = [
      ...buildSampleCards(),
      makeCard("NVDA", 1, "BULLISH", 4, {
        price_snapshot: [{ ticker: "NVDA", price: 150, currency: "USD" }],
        technical_snapshot: [
          { ticker: "NVDA", current_price: 150, support_level: 132 },
        ],
      }),
    ];

    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={cardsWithTechnicals}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
    });

    const queue = screen.getByTestId("daily-action-queue");
    expect(queue.className).not.toContain("al-glass");
    expect(queue.querySelector(".al-glass")).toBeNull();

    const armBtn = screen.getByTestId("daily-queue-arm-stops-btn");
    expect(armBtn).toHaveTextContent("Arm Missing Stops (2)");
    expect(armBtn).toHaveClass("print:hidden");
    expect(armBtn.className).not.toContain("al-glass");

    vi.useFakeTimers();
    fireEvent.click(armBtn);

    expect(soundSpy).toHaveBeenCalledWith("arm");
    expect(armBtn).toHaveTextContent("Armed (2)");
    expect(armBtn.textContent).not.toContain("✓");
    expect(armBtn.querySelector("svg")).not.toBeNull();
    expect(armBtn.className).toContain("bg-[var(--al-green-bg)]");
    expect(armBtn.className).toContain("text-[var(--al-green-fg)]");

    const storedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    const byId = new Map(storedAlerts.map((rule) => [rule.id, rule]));

    // Preserved existing 0700.HK stop + armed NVDA (from support_level 132) & MSFT (0.94 * 400 = 376)
    expect(byId.get("0700.HK:stop")).toMatchObject({
      ticker: "0700.HK",
      kind: "stop",
      direction: "below",
      price: 334.4,
      currencyPrefix: "HK$",
    });
    expect(byId.get("NVDA:stop")).toMatchObject({
      ticker: "NVDA",
      kind: "stop",
      direction: "below",
      price: 132,
      currencyPrefix: "$",
    });
    expect(byId.get("MSFT:stop")).toMatchObject({
      ticker: "MSFT",
      kind: "stop",
      direction: "below",
      price: 376,
      currencyPrefix: "$",
    });

    // After 2s confirmation window, all holdings are protected -> button hides cleanly
    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(
      screen.queryByTestId("daily-queue-arm-stops-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders Payday DCA → and live-synced Notebook (N) → quick bridges with exact deep-link hrefs and zero .al-glass", async () => {
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const queue = screen.getByTestId("daily-action-queue");
    expect(queue.querySelector(".al-glass")).toBeNull();

    // Cash-only with 0 notes -> neither quick bridge nor arm-stops button renders
    expect(
      screen.queryByTestId("daily-queue-payday-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("daily-queue-notebook-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("daily-queue-arm-stops-btn"),
    ).not.toBeInTheDocument();

    // Save 2 private ticker notes -> Notebook (2) → bridge lights up reactively
    act(() => {
      saveTickerNote("NVDA", "Wait for 20d SMA pullback below $188.");
      saveTickerNote("700", "Watch 420 HKD support and buyback cadence.");
    });

    const notebookLink = screen.getByTestId("daily-queue-notebook-link");
    expect(notebookLink).toHaveTextContent("Notebook (2) →");
    expect(notebookLink).toHaveAttribute("href", "/profile#private-notebook");
    expect(notebookLink.className).not.toContain("al-glass");
    expect(
      screen.queryByTestId("daily-queue-payday-link"),
    ).not.toBeInTheDocument();

    // Add portfolio holdings -> Payday DCA → bridge appears beside Notebook
    await act(async () => {
      loadSampleHkUsPortfolio();
    });

    const paydayLink = screen.getByTestId("daily-queue-payday-link");
    expect(paydayLink).toHaveTextContent("Payday DCA →");
    expect(paydayLink).toHaveAttribute(
      "href",
      "/portfolio#portfolio-payday-dca",
    );
    expect(paydayLink.className).not.toContain("al-glass");
    expect(screen.getByTestId("daily-queue-quick-bridges")).toHaveClass(
      "print:hidden",
    );
    expect(queue.querySelector(".al-glass")).toBeNull();

    // Removing one note updates count live; clearing hides Notebook while keeping Payday DCA
    act(() => {
      removeTickerNote("NVDA");
    });
    expect(screen.getByTestId("daily-queue-notebook-link")).toHaveTextContent(
      "Notebook (1) →",
    );

    act(() => {
      clearTickerNotes();
    });
    expect(
      screen.queryByTestId("daily-queue-notebook-link"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("daily-queue-payday-link")).toBeInTheDocument();
  });
});

describe("Cycle 103 Track 103C — Daily Ritual Brief, Complete Ritual Accelerator & Single-Check Craft", () => {
  it("builds concise Markdown ritual packets via buildDailyActionQueueMarkdown for both active portfolio and cash-only sessions", () => {
    const setups: TopSetupCandidate[] = [
      {
        ticker: "0700.HK",
        displayName: "Tencent 騰訊",
        market: "hk",
        consensusSignal: "BULLISH",
        bullish: 3,
        neutral: 1,
        bearish: 0,
        deskCount: 4,
        avgEvidencePct: 88,
        avgConviction: 4.25,
        thesisPreview: "Evergreen games and Video Accounts expand gross margin.",
        isActionable: true,
        hasCards: true,
      },
      {
        ticker: "NVDA",
        displayName: "NVIDIA",
        market: "us",
        consensusSignal: "BULLISH",
        bullish: 2,
        neutral: 1,
        bearish: 1,
        deskCount: 4,
        avgEvidencePct: 84,
        avgConviction: 3.5,
        thesisPreview: "Blackwell rack shipments accelerate data-center revenue.",
        isActionable: true,
        hasCards: true,
      },
    ];

    const brokerItems: BrokerOrderChecklistItem[] = [
      {
        id: "ord-hk-1",
        source: "journal",
        ticker: "0700.HK",
        action: "LIMIT BUY",
        currencyPrefix: "HK$",
        shares: 200,
        lots: 2,
        lotSize: 100,
        entryPrice: 341,
        stopPrice: 334.4,
        targetPrice: 368,
        timeInForce: "GTC",
      },
      {
        id: "ord-us-2",
        source: "journal",
        ticker: "NVDA",
        action: "LIMIT BUY",
        currencyPrefix: "$",
        shares: 10,
        lots: null,
        lotSize: null,
        entryPrice: 135,
        stopPrice: 126,
        targetPrice: 158,
        timeInForce: "GTC",
      },
    ];

    const fullBrief = buildDailyActionQueueMarkdown({
      isoDate: "2026-06-15",
      sessionLabel: "21:00 HKT · Pre-US Open & Sleep-Well Queue",
      activeMarket: "hk",
      streakDays: 5,
      completedSteps: 2,
      holdingsCount: 4,
      protectedCount: 2,
      stopRiskCount: 1,
      trimCount: 1,
      urgentTickers: ["9988.HK", "NVDA"],
      missingStopTickers: ["NVDA", "MSFT"],
      topSetups: setups,
      brokerLabel: "IBKR",
      brokerItems,
      checkedBrokerIds: ["ord-hk-1"],
    });

    expect(fullBrief).toContain("# MarketPulse Daily Ritual Brief (2026-06-15)");
    expect(fullBrief).toContain("- **Active Market:** HKEX");
    expect(fullBrief).toContain(
      "- **Session:** 21:00 HKT · Pre-US Open & Sleep-Well Queue",
    );
    expect(fullBrief).toContain("- **Discipline Streak:** 5 days");
    expect(fullBrief).toContain("- **Ritual Progress:** 2/3 steps");
    expect(fullBrief).toContain("## Step 1 — Portfolio Guard");
    expect(fullBrief).toContain("- **Holdings:** 4 tracked");
    expect(fullBrief).toContain("- **Stop Protection:** 2/4 protected");
    expect(fullBrief).toContain(
      "- **Urgent Review:** 1 stop at risk · 1 trim (9988.HK, NVDA)",
    );
    expect(fullBrief).toContain("- **Missing Stops:** NVDA, MSFT");
    expect(fullBrief).toContain("## Step 2 — Top Setups");
    expect(fullBrief).toContain(
      "- **0700.HK** (Tencent 騰訊) · BULLISH · 88% evid. · 3B/1H/0S · Actionable — Evergreen games and Video Accounts expand gross margin.",
    );
    expect(fullBrief).toContain(
      "- **NVDA** (NVIDIA) · BULLISH · 84% evid. · 2B/1H/1S · Actionable — Blackwell rack shipments accelerate data-center revenue.",
    );
    expect(fullBrief).toContain("## Step 3 — Staged Broker Orders");
    expect(fullBrief).toContain("- **Active Broker:** IBKR");
    expect(fullBrief).toContain("- **Staged Orders:** 1/2");
    expect(fullBrief).toContain(
      "- [x] LIMIT BUY 0700.HK · 200 sh (2 lots) @ HK$341.00 · Stop HK$334.40 · Target HK$368.00 · GTC",
    );
    expect(fullBrief).toContain(
      "- [ ] LIMIT BUY NVDA · 10 sh @ $135.00 · Stop $126.00 · Target $158.00 · GTC",
    );

    const cashOnlyBrief = buildDailyActionQueueMarkdown({
      isoDate: "2026-06-16",
      activeMarket: "us",
      streakDays: 1,
      completedSteps: 3,
      holdingsCount: 0,
      protectedCount: 0,
      topSetups: [],
      brokerLabel: "Futu / Moomoo",
      brokerItems: [],
    });

    expect(cashOnlyBrief).toContain(
      "# MarketPulse Daily Ritual Brief (2026-06-16)",
    );
    expect(cashOnlyBrief).toContain("- **Active Market:** US");
    expect(cashOnlyBrief).toContain("- **Discipline Streak:** 1 day");
    expect(cashOnlyBrief).toContain("- **Ritual Progress:** 3/3 steps");
    expect(cashOnlyBrief).toContain("- **Holdings:** 0 (Cash-only posture)");
    expect(cashOnlyBrief).toContain("- **Stop Protection:** 0/0 protected");
    expect(cashOnlyBrief).toContain("- **Active Broker:** Futu / Moomoo");
    expect(cashOnlyBrief).toContain("- **Staged Orders:** 0/0");
    expect(cashOnlyBrief).toContain("No new orders staged");
  });

  it("copies Daily Brief via daily-queue-copy-brief-btn with tick audio, single-check emerald Copied Brief confirmation, 2s revert, and clean unmount clearTimeout", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
      deskAudio.setDeskSoundEnabled(true);

      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 350,
        currency: "HKD",
      });
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 135,
        currency: "USD",
      });
      upsertSingleLevelAlert({
        id: "0700.HK:stop",
        ticker: "0700.HK",
        kind: "stop",
        label: "Hard Stop",
        price: 334.4,
        direction: "below",
        currencyPrefix: "HK$",
      });
      savePersonalRiskProfile({ preferredBroker: "IBKR" });
      recordDailyDisciplineProgress("2026-06-14", 3);

      const { unmount } = render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          activeMarket="hk"
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );

      const copyBriefBtn = screen.getByTestId("daily-queue-copy-brief-btn");
      expect(copyBriefBtn).toHaveClass("print:hidden");
      expect(copyBriefBtn).toHaveTextContent("Copy Daily Brief");
      expect(copyBriefBtn.className).not.toContain("al-glass");
      expect(copyBriefBtn.className).not.toContain("al-chip-btn");

      await act(async () => {
        fireEvent.click(copyBriefBtn);
        await Promise.resolve();
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const copiedMarkdown = writeTextMock.mock.calls[0]?.[0] as string;
      expect(copiedMarkdown).toContain(
        "# MarketPulse Daily Ritual Brief (2026-06-15)",
      );
      expect(copiedMarkdown).toContain("- **Active Market:** HKEX");
      expect(copiedMarkdown).toContain("- **Discipline Streak:** 1 day");
      expect(copiedMarkdown).toContain("- **Ritual Progress:** 0/3 steps");
      expect(copiedMarkdown).toContain("- **Stop Protection:** 1/2 protected");
      expect(copiedMarkdown).toContain("- **Missing Stops:** NVDA");
      expect(copiedMarkdown).toContain("0700.HK");
      expect(copiedMarkdown).toContain("- **Active Broker:** IBKR");

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBriefBtn).toHaveTextContent("Copied Brief");
      expect(copyBriefBtn.textContent).not.toContain("✓");
      expect(copyBriefBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(copyBriefBtn.className).toContain("bg-[var(--al-green-bg)]");
      expect(copyBriefBtn.className).toContain("text-[var(--al-green-fg)]");

      // Reverts back to Copy Daily Brief after 2 seconds
      act(() => {
        vi.advanceTimersByTime(DAILY_BRIEF_COPY_FEEDBACK_MS + 50);
      });
      expect(copyBriefBtn).toHaveTextContent("Copy Daily Brief");

      // Click again and unmount before timer expires -> clearTimeout fires cleanly
      await act(async () => {
        fireEvent.click(copyBriefBtn);
        await Promise.resolve();
      });
      expect(copyBriefBtn).toHaveTextContent("Copied Brief");

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(DAILY_BRIEF_COPY_FEEDBACK_MS + 500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders action-queue-copy-broker-btn with zero duplicate checkmark (single Check icon + Copied sheet) and cleans up timeout on unmount", async () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
      const writeTextMock = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      addTradeJournalEntry({
        id: "tj-103c-0700",
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        direction: "LONG",
        stance: "BULLISH",
        entryPrice: 341,
        stopPrice: 334.4,
        targetPrice: 368,
        plannedRr: 4.09,
        shares: 100,
        lots: 1,
        lotSize: 100,
        notional: 34_100,
        riskAmount: 660,
        riskPct: 1,
        status: "planned",
      });

      const { unmount } = render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );

      const copyBrokerBtn = screen.getByTestId("action-queue-copy-broker-btn");
      expect(copyBrokerBtn).toHaveTextContent("Copy Futu / IBKR Sheet");

      await act(async () => {
        fireEvent.click(copyBrokerBtn);
        await Promise.resolve();
      });

      expect(copyBrokerBtn).toHaveTextContent("Copied sheet");
      expect(copyBrokerBtn.textContent).not.toContain("✓");
      expect(copyBrokerBtn.querySelectorAll("svg")).toHaveLength(1);

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("accelerates full 3/3 completion via daily-queue-complete-all-btn, checks off staged orders, advances discipline streak, fires complete audio, and hides when 3/3 or collapsed", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    // Seed yesterday's completed streak so completing today advances live 1d -> 2d
    recordDailyDisciplineProgress("2026-06-14", 3);

    const plannedOrder = addTradeJournalEntry({
      id: "tj-103c-nvda",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 135,
      stopPrice: 126,
      targetPrice: 158,
      plannedRr: 2.56,
      shares: 10,
      notional: 1350,
      riskAmount: 90,
      riskPct: 0.5,
      status: "planned",
    });

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    expect(screen.getByTestId("action-queue-streak-badge")).toHaveTextContent(
      "1d Sleep-Well Streak",
    );

    const completeAllBtn = screen.getByTestId("daily-queue-complete-all-btn");
    expect(completeAllBtn).toHaveTextContent("Complete Ritual");
    expect(completeAllBtn).toHaveClass("print:hidden");
    expect(completeAllBtn.className).not.toContain("al-glass");
    expect(completeAllBtn.className).not.toContain("al-chip-btn");

    // Collapsing panel hides Complete Ritual accelerator cleanly
    fireEvent.click(
      screen.getByRole("button", { name: /collapse 3-step daily action queue/i }),
    );
    expect(
      screen.queryByTestId("daily-queue-complete-all-btn"),
    ).not.toBeInTheDocument();

    // Expanding restores it
    fireEvent.click(
      screen.getByRole("button", { name: /expand 3-step daily action queue/i }),
    );
    const restoredBtn = screen.getByTestId("daily-queue-complete-all-btn");
    expect(restoredBtn).toBeInTheDocument();

    // Click Complete Ritual -> all 3 steps + staged broker item marked done, streak advances to 2d, complete chime plays, button hides
    fireEvent.click(restoredBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "3 / 3 Steps",
    );
    expect(screen.getByTestId("action-queue-complete-badge")).toHaveTextContent(
      "✓ Session Complete · Sleep Well",
    );
    expect(screen.getByTestId("action-queue-streak-badge")).toHaveTextContent(
      "2d Sleep-Well Streak",
    );
    expect(
      screen.queryByTestId("daily-queue-complete-all-btn"),
    ).not.toBeInTheDocument();

    const storedQueue = JSON.parse(
      window.localStorage.getItem(DAILY_ACTION_QUEUE_STORAGE_KEY) ?? "{}",
    ) as Record<
      string,
      {
        step1Done: boolean;
        step2Done: boolean;
        step3Done: boolean;
        checkedBrokerIds: string[];
      }
    >;
    expect(storedQueue["2026-06-15"]).toEqual({
      step1Done: true,
      step2Done: true,
      step3Done: true,
      checkedBrokerIds: [plannedOrder.id],
    });

    const storedHistory = JSON.parse(
      window.localStorage.getItem(DISCIPLINE_STREAK_STORAGE_KEY) ?? "{}",
    ) as DisciplineHistoryMap;
    expect(storedHistory["2026-06-15"]).toMatchObject({
      stepsDone: 3,
      completed: true,
    });
  });

  it("enforces zero .al-glass, zero .al-chip-btn, zero duplicate button checkmarks, and print:hidden on header controls across DailyActionQueuePanel", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/DailyActionQueuePanel.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(/\bal-chip-btn\b/);
    expect(codeOnly).not.toContain("✓ Copied");

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-chip-btn")).toBeNull();

    // Every interactive button must avoid rendering both an SVG icon and a literal checkmark glyph
    const buttons = Array.from(container.querySelectorAll("button"));
    expect(buttons.length).toBeGreaterThan(0);
    for (const btn of buttons) {
      if (btn.querySelector("svg")) {
        expect(btn.textContent ?? "").not.toContain("✓");
      }
    }

    expect(screen.getByTestId("daily-queue-copy-brief-btn")).toHaveClass(
      "print:hidden",
    );
    expect(screen.getByTestId("daily-queue-complete-all-btn")).toHaveClass(
      "print:hidden",
    );
  });

  it("syncs Complete Ritual -> Copy Daily Brief (3/3 steps + 1 day streak) and restores Complete Ritual button cleanly after Reset", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          activeMarket="us"
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
    });

    // Complete Ritual in cash-only mode (0 staged orders)
    fireEvent.click(screen.getByTestId("daily-queue-complete-all-btn"));
    expect(
      screen.queryByTestId("daily-queue-complete-all-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "3 / 3 Steps",
    );

    // Copy Daily Brief immediately reflects 3/3 steps, 1 day streak, US market, and No new orders staged
    await act(async () => {
      fireEvent.click(screen.getByTestId("daily-queue-copy-brief-btn"));
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const brief = writeTextMock.mock.calls[0]?.[0] as string;
    expect(brief).toContain("- **Active Market:** US");
    expect(brief).toContain("- **Discipline Streak:** 1 day");
    expect(brief).toContain("- **Ritual Progress:** 3/3 steps");
    expect(brief).toContain("- **Holdings:** 0 (Cash-only posture)");
    expect(brief).toContain("No new orders staged");

    // Reset returns queue to 0/3 and restores Complete Ritual button cleanly
    fireEvent.click(screen.getByTestId("action-queue-reset-btn"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "0 / 3 Steps",
    );
    expect(
      screen.getByTestId("daily-queue-complete-all-btn"),
    ).toBeInTheDocument();
  });
});

describe("Cycle 121 Track 121A — Step 2 Top Setup Cycler & 1-Click Pin Toggle", () => {
  it("omits action-queue-next-setup-btn when fewer than 2 setups exist and displays 1/2 -> 2/2 -> 1/2 when 2 setups exist", () => {
    const fixedNow = new Date("2026-06-15T13:00:00Z");

    // 0 cards (fallback candidate only) -> cycler hidden
    const emptyView = render(
      <DailyActionQueuePanel cards={[]} activeMarket="us" now={fixedNow} />,
    );
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "NVDA",
    );
    expect(
      screen.queryByTestId("action-queue-next-setup-btn"),
    ).not.toBeInTheDocument();
    emptyView.unmount();

    // 1 ticker only -> cycler hidden
    const singleCards = [
      makeCard("0700.HK", 1, "BULLISH", 5, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    ];
    const singleView = render(
      <DailyActionQueuePanel cards={singleCards} now={fixedNow} />,
    );
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
    expect(
      screen.queryByTestId("action-queue-next-setup-btn"),
    ).not.toBeInTheDocument();
    singleView.unmount();

    // 2 tickers -> cycler appears with 1/2 -> 2/2 -> wraps to 1/2
    const twoTickerCards = [
      ...singleCards,
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("NVDA", 2, "BULLISH", 3, { confidence: 0.82 }),
    ];
    render(<DailyActionQueuePanel cards={twoTickerCards} now={fixedNow} />);

    const cyclerBtn = screen.getByTestId("action-queue-next-setup-btn");
    expect(cyclerBtn).toHaveTextContent("1/2 · Next");
    expect(cyclerBtn).toHaveAttribute("aria-label", "Cycle to next top setup");
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );

    fireEvent.click(cyclerBtn);
    expect(cyclerBtn).toHaveTextContent("2/2 · Next");
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "NVDA",
    );

    fireEvent.click(cyclerBtn);
    expect(cyclerBtn).toHaveTextContent("1/2 · Next");
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
  });

  it("cycles through 3 ranked setups (1/3 -> 2/3 -> 3/3 -> 1/3), updating ticker, consensus pill, vote split, thesis preview, and playing tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    const cards: SignalCard[] = [
      // #1: 0700.HK (BULLISH, actionable)
      makeCard("0700.HK", 1, "BULLISH", 5, {
        confidence: 0.9,
        one_line: "Tencent margin expansion thesis [SOURCE: 1Q26].",
      }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 4, "NEUTRAL", 4, { confidence: 0.86 }),

      // #2: NVDA (BEARISH, actionable)
      makeCard("NVDA", 1, "BEARISH", 4, {
        confidence: 0.86,
        one_line: "NVDA channel inventory digestion risk.",
      }),
      makeCard("NVDA", 2, "BEARISH", 4, { confidence: 0.84 }),
      makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.8 }),

      // #3: AAPL (NEUTRAL, watchlist)
      makeCard("AAPL", 1, "NEUTRAL", 3, {
        confidence: 0.8,
        one_line: "AAPL rangebound ahead of hardware cycle.",
      }),
      makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    render(
      <DailyActionQueuePanel
        cards={cards}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const step2 = screen.getByTestId("action-queue-step-2");
    const cyclerBtn = within(step2).getByTestId("action-queue-next-setup-btn");

    // #1: 0700.HK
    expect(cyclerBtn).toHaveTextContent("1/3 · Next");
    expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
    expect(step2).toHaveTextContent("BULLISH");
    expect(step2).toHaveTextContent("88% evid.");
    expect(step2).toHaveTextContent("3B · 1H · 0S · High-conviction setup");
    expect(step2).toHaveTextContent("Tencent margin expansion thesis.");

    // Cycle to #2: NVDA
    fireEvent.click(cyclerBtn);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(cyclerBtn).toHaveTextContent("2/3 · Next");
    expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "NVDA",
    );
    expect(step2).toHaveTextContent("BEARISH");
    expect(step2).toHaveTextContent("83% evid.");
    expect(step2).toHaveTextContent("0B · 1H · 2S · High-conviction setup");
    expect(step2).toHaveTextContent("NVDA channel inventory digestion risk.");

    // Cycle to #3: AAPL
    fireEvent.click(cyclerBtn);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(cyclerBtn).toHaveTextContent("3/3 · Next");
    expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "AAPL",
    );
    expect(step2).toHaveTextContent("NEUTRAL");
    expect(step2).toHaveTextContent("80% evid.");
    expect(step2).toHaveTextContent("0B · 2H · 0S · Watch or pass");
    expect(step2).toHaveTextContent("AAPL rangebound ahead of hardware cycle.");

    // Wrap back to #1: 0700.HK
    fireEvent.click(cyclerBtn);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(cyclerBtn).toHaveTextContent("1/3 · Next");
    expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
    expect(step2).toHaveTextContent("BULLISH");
  });

  it("routes Step 2 30s Read trigger (both onQuickBrief callback and Link href) to the currently cycled setup ticker", () => {
    const onQuickBrief = vi.fn();
    const fixedNow = new Date("2026-06-15T13:00:00Z");

    const callbackView = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        onQuickBrief={onQuickBrief}
        now={fixedNow}
      />,
    );

    const cyclerBtn = screen.getByTestId("action-queue-next-setup-btn");
    const briefBtn = screen.getByTestId("action-queue-step2-brief-btn");

    // #1: 0700.HK
    expect(briefBtn).toHaveAttribute("aria-label", "30s Read for 0700.HK");
    fireEvent.click(briefBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("0700.HK");

    // #2: NVDA
    fireEvent.click(cyclerBtn);
    expect(briefBtn).toHaveAttribute("aria-label", "30s Read for NVDA");
    fireEvent.click(briefBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("NVDA");

    // #3: AAPL
    fireEvent.click(cyclerBtn);
    expect(briefBtn).toHaveAttribute("aria-label", "30s Read for AAPL");
    fireEvent.click(briefBtn);
    expect(onQuickBrief).toHaveBeenLastCalledWith("AAPL");
    expect(onQuickBrief).toHaveBeenCalledTimes(3);

    callbackView.unmount();

    // Without onQuickBrief, 30s Read renders as a Link whose href tracks the cycled ticker
    render(
      <DailyActionQueuePanel cards={buildSampleCards()} now={fixedNow} />,
    );
    const linkBrief = screen.getByTestId("action-queue-step2-brief-btn");
    const linkCycler = screen.getByTestId("action-queue-next-setup-btn");

    expect(linkBrief.tagName).toBe("A");
    expect(linkBrief).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    fireEvent.click(linkCycler);
    expect(linkBrief).toHaveAttribute("href", "/tickers?ticker=NVDA");

    fireEvent.click(linkCycler);
    expect(linkBrief).toHaveAttribute("href", "/tickers?ticker=AAPL");
  });

  it("derives activeSetupIndex safely via modulo when cards shrink across rerenders without crashing", () => {
    const fixedNow = new Date("2026-06-15T13:00:00Z");
    const allCards = buildSampleCards();
    const twoTickerCards = allCards.filter((card) => card.ticker !== "AAPL");
    const oneTickerCards = allCards.filter((card) => card.ticker === "0700.HK");

    const { rerender } = render(
      <DailyActionQueuePanel cards={allCards} now={fixedNow} />,
    );

    const cyclerBtn = screen.getByTestId("action-queue-next-setup-btn");
    // Advance setupIndex to 2 (3/3: AAPL)
    fireEvent.click(cyclerBtn);
    fireEvent.click(cyclerBtn);
    expect(cyclerBtn).toHaveTextContent("3/3 · Next");
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "AAPL",
    );

    // Shrink to 2 setups -> 2 % 2 = 0 -> 1/2 (0700.HK)
    rerender(<DailyActionQueuePanel cards={twoTickerCards} now={fixedNow} />);
    expect(
      screen.getByTestId("action-queue-next-setup-btn"),
    ).toHaveTextContent("1/2 · Next");
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );

    // Clicking Next advances cleanly to 2/2 (NVDA)
    fireEvent.click(screen.getByTestId("action-queue-next-setup-btn"));
    expect(
      screen.getByTestId("action-queue-next-setup-btn"),
    ).toHaveTextContent("2/2 · Next");
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "NVDA",
    );

    // Shrink to 1 setup -> cycler hides cleanly and renders 0700.HK
    rerender(<DailyActionQueuePanel cards={oneTickerCards} now={fixedNow} />);
    expect(
      screen.queryByTestId("action-queue-next-setup-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
  });

  it("toggles 1-click Pin / Pinned on action-queue-pin-top-btn with brushed-gold active styling, pinned-tickers-store persistence, Star fill-current, and tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const pinBtn = screen.getByTestId("action-queue-pin-top-btn");
    const starIcon = pinBtn.querySelector("svg");
    expect(starIcon).not.toBeNull();

    // Unpinned default state
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("aria-label", "Pin 0700.HK");
    expect(pinBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(pinBtn.className).toContain("border-[var(--al-outline)]");
    expect(pinBtn.className).toContain("bg-white");
    expect(pinBtn.className).toContain("dark:bg-[#161e2e]");
    expect(starIcon?.getAttribute("class") ?? "").not.toContain("fill-current");
    expect(readPinnedTickers()).toEqual([]);

    // Click to pin 0700.HK
    fireEvent.click(pinBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("aria-label", "Unpin 0700.HK");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
    expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
      "fill-current",
    );
    expect(readPinnedTickers()).toEqual(["0700.HK"]);
    expect(
      JSON.parse(
        window.localStorage.getItem(PINNED_TICKERS_STORAGE_KEY) ?? "[]",
      ),
    ).toEqual(["0700.HK"]);

    // Click again to unpin 0700.HK
    fireEvent.click(pinBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("aria-label", "Pin 0700.HK");
    expect(readPinnedTickers()).toEqual([]);
  });

  it("tracks Pin / Pinned state independently across cycled setups and syncs reactively with external pinned-tickers-store changes", () => {
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const cyclerBtn = screen.getByTestId("action-queue-next-setup-btn");
    const pinBtn = screen.getByTestId("action-queue-pin-top-btn");

    // Pin #1 (0700.HK)
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");

    // Cycle to #2 (NVDA) -> unpinned independently
    fireEvent.click(cyclerBtn);
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "NVDA",
    );
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("aria-label", "Pin NVDA");

    // Pin NVDA as well -> both persisted
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(readPinnedTickers()).toEqual(["NVDA", "0700.HK"]);

    // Cycle to #3 (AAPL) -> unpinned
    fireEvent.click(cyclerBtn);
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "AAPL",
    );
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");

    // External store pin of AAPL updates button live
    act(() => {
      togglePinnedTicker("AAPL");
    });
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("aria-label", "Unpin AAPL");

    // Cycle back to #1 (0700.HK) -> still pinned
    fireEvent.click(cyclerBtn);
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("matches HKEX ticker aliases cleanly across 700.HK and 0700.HK in pinned-tickers-store", () => {
    // Pre-seed store using short HKEX alias "700.HK"
    togglePinnedTicker("700.HK");
    expect(readPinnedTickers()).toEqual(["700.HK"]);

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const pinBtn = screen.getByTestId("action-queue-pin-top-btn");
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("aria-label", "Unpin 0700.HK");

    // Clicking Pinned unpins the matched "700.HK" entry cleanly without duplicating
    fireEvent.click(pinBtn);
    expect(readPinnedTickers()).toEqual([]);
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("aria-label", "Pin 0700.HK");
  });

  it("enforces Cycle 121A craft invariants: zero .al-glass, zero backdrop-blur, zero setState-in-useEffect for cycling, zero duplicate checkmarks, zero nested buttons, print:hidden, and mobile wrap safety", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/DailyActionQueuePanel.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toContain("backdrop-blur");

    // Extract every useEffect(...) call body cleanly and ensure zero setSetupIndex calls inside effects
    const effectMatches = Array.from(codeOnly.matchAll(/\buseEffect\s*\(/g));
    for (const match of effectMatches) {
      const start = match.index ?? 0;
      let depth = 0;
      let end = start;
      for (let i = start; i < codeOnly.length; i += 1) {
        const ch = codeOnly[i];
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) {
            end = i + 1;
            break;
          }
        }
      }
      expect(codeOnly.slice(start, end)).not.toContain("setSetupIndex");
    }

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        onQuickBrief={vi.fn()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");

    const cyclerBtn = screen.getByTestId("action-queue-next-setup-btn");
    const pinBtn = screen.getByTestId("action-queue-pin-top-btn");
    const step2 = screen.getByTestId("action-queue-step-2");

    for (const control of [cyclerBtn, pinBtn]) {
      expect(control).toHaveClass("al-print-hide", "print:hidden");
      expect(control.querySelector("button, a")).toBeNull();
      expect(control.textContent ?? "").not.toContain("✓");
      expect(control.className).not.toContain("al-glass");
      expect(control.className).not.toContain("backdrop-blur");
    }

    // Mobile horizontal-overflow protection on Step 2 header and footer rows
    expect(cyclerBtn.parentElement?.className).toContain("min-w-0");
    expect(cyclerBtn.parentElement?.className).toContain("max-w-full");
    expect(cyclerBtn.parentElement?.className).toContain("flex-wrap");

    expect(pinBtn.parentElement?.className).toContain("min-w-0");
    expect(pinBtn.parentElement?.className).toContain("max-w-full");
    expect(pinBtn.parentElement?.className).toContain("flex-wrap");

    // Step 2 completion button remains direct child of print-hidden footer row
    expect(
      within(step2).getByTestId("action-queue-step2-btn").parentElement,
    ).toHaveClass("al-print-hide", "print:hidden");
  });
});

describe("Cycle 129 Track 129C — 1-Click Hide $ Privacy Mask & Save Setup to Note", () => {
  it("toggles daily-queue-privacy-btn between Hide $ and high-contrast brushed-gold Show $ while firing playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const privacyBtn = screen.getByTestId("daily-queue-privacy-btn");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
    expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(privacyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(privacyBtn.className).toContain("border-[var(--al-outline)]");

    // Toggle ON -> brushed-gold Show $ pill
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-hidden", "true");
    expect(privacyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

    // Toggle OFF -> restores Hide $
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
  });

  it("masks Step 1 personal dollar balances and overnight -5% stress with •••• while keeping holding counts, % returns, stop coverage, and Step 2/3 levels readable, then restores cleanly", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 100,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 350,
      currency: "HKD",
    });
    setPortfolioIdleCash({ idleCashUsd: 5000, idleCashHkd: 0 });
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 334.4,
      direction: "below",
      currencyPrefix: "HK$",
    });
    addTradeJournalEntry({
      id: "tj-129c-0700",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 368,
      plannedRr: 4.09,
      shares: 200,
      lots: 2,
      lotSize: 100,
      notional: 68_200,
      riskAmount: 1320,
      riskPct: 1,
      status: "planned",
    });

    const cardsWithSpots: SignalCard[] = [
      ...buildSampleCards(),
      makeCard("NVDA", 5, "BULLISH", 5, {
        confidence: 0.9,
        price_snapshot: [{ ticker: "NVDA", price: 110, currency: "USD" }],
      }),
    ];

    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={cardsWithSpots}
          activeMarket="us"
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
    });

    const step1 = screen.getByTestId("action-queue-step-1");
    const step2 = screen.getByTestId("action-queue-step-2");
    const step3 = screen.getByTestId("action-queue-step-3");
    const privacyBtn = screen.getByTestId("daily-queue-privacy-btn");

    // Default visible dollar balances
    const originalEquity = screen.getByTestId("daily-queue-step1-equity").textContent ?? "";
    const originalPnl = screen.getByTestId("daily-queue-step1-pnl").textContent ?? "";
    const originalStress = screen.getByTestId("daily-queue-step1-stress").textContent ?? "";
    const originalCash = screen.getByTestId("daily-queue-step1-cash").textContent ?? "";

    expect(originalEquity).toMatch(/^\$[\d,]+$/);
    expect(originalPnl).toContain("+$1,000");
    expect(originalPnl).toMatch(/\(\+\d+\.\d+%\)/);
    expect(originalStress).toMatch(/^-\$[\d,]+$/);
    expect(originalCash).toBe("$5,000");
    expect(screen.getByTestId("daily-queue-step1-stops")).toHaveTextContent("1/2 STOPS");

    // Enable Hide $ mask
    fireEvent.click(privacyBtn);

    expect(screen.getByTestId("daily-queue-step1-equity")).toHaveTextContent("••••");
    expect(screen.getByTestId("daily-queue-step1-pnl").textContent ?? "").toMatch(
      /^•••• \(\+\d+\.\d+%\)$/,
    );
    expect(screen.getByTestId("daily-queue-step1-stress")).toHaveTextContent("••••");
    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent("••••");

    // Zero $ or HK$ leaked anywhere inside Step 1 while holding count & stop coverage stay readable
    expect(step1.textContent ?? "").not.toContain("$");
    expect(step1).toHaveTextContent("2 holdings");
    expect(screen.getByTestId("daily-queue-step1-stops")).toHaveTextContent("1/2 STOPS");

    // Step 2 & Step 3 remain 100% readable
    expect(within(step2).getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "0700.HK",
    );
    expect(step2).toHaveTextContent("BULLISH");
    expect(step2).toHaveTextContent("88% evid.");
    expect(step3).toHaveTextContent(
      "LIMIT BUY 0700.HK · 200 sh (2 lots) @ HK$341.00 · Stop HK$334.40 · Target HK$368.00 · GTC",
    );

    // Toggle OFF -> exact dollar balances restore cleanly
    fireEvent.click(privacyBtn);
    expect(screen.getByTestId("daily-queue-step1-equity")).toHaveTextContent(originalEquity);
    expect(screen.getByTestId("daily-queue-step1-pnl")).toHaveTextContent(originalPnl);
    expect(screen.getByTestId("daily-queue-step1-stress")).toHaveTextContent(originalStress);
    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent(originalCash);
  });

  it("masks HK$ Step 1 portfolio totals when activeMarket='hk' and masks cash-only Idle Cash when no holdings exist", async () => {
    loadSampleHkUsPortfolio();

    let unmountFn: (() => void) | undefined;
    await act(async () => {
      const rendered = render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          activeMarket="hk"
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
      unmountFn = rendered.unmount;
    });

    expect(screen.getByTestId("daily-queue-step1-equity").textContent ?? "").toMatch(
      /^HK\$[\d,]+$/,
    );
    expect(screen.getByTestId("daily-queue-step1-cash").textContent ?? "").toMatch(
      /^HK\$[\d,]+$/,
    );

    fireEvent.click(screen.getByTestId("daily-queue-privacy-btn"));
    expect(screen.getByTestId("action-queue-step-1").textContent ?? "").not.toContain(
      "$",
    );
    expect(screen.getByTestId("daily-queue-step1-equity")).toHaveTextContent("••••");
    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent("••••");

    unmountFn?.();

    // Cash-only posture with idle cash set
    clearPortfolioState();
    setPortfolioIdleCash({ idleCashUsd: 8500, idleCashHkd: 0 });
    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          activeMarket="us"
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
    });

    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent("$8,500");
    fireEvent.click(screen.getByTestId("daily-queue-privacy-btn"));
    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent("••••");
    expect(screen.getByTestId("action-queue-step-1").textContent ?? "").not.toContain(
      "$",
    );
  });

  it("emits [Hidden] in buildDailyActionQueueMarkdown when hideMoney is true without leaking balances and stays backward-compatible when omitted", () => {
    const sampleSetup: TopSetupCandidate = {
      ticker: "0700.HK",
      displayName: "Tencent 騰訊",
      market: "hk",
      consensusSignal: "BULLISH",
      bullish: 3,
      neutral: 1,
      bearish: 0,
      deskCount: 4,
      avgEvidencePct: 88,
      avgConviction: 4.25,
      thesisPreview: "Evergreen games and Video Accounts expand gross margin.",
      isActionable: true,
      hasCards: true,
    };
    const brokerItems: BrokerOrderChecklistItem[] = [
      {
        id: "ord-129c",
        source: "journal",
        ticker: "0700.HK",
        action: "LIMIT BUY",
        currencyPrefix: "HK$",
        shares: 200,
        lots: 2,
        lotSize: 100,
        entryPrice: 341,
        stopPrice: 334.4,
        targetPrice: 368,
        timeInForce: "GTC",
      },
    ];

    const baseInput = {
      isoDate: "2026-06-15",
      sessionLabel: "21:00 HKT · Pre-US Open & Sleep-Well Queue",
      activeMarket: "us" as const,
      streakDays: 4,
      completedSteps: 2,
      holdingsCount: 4,
      protectedCount: 3,
      totalEquity: 54_000,
      totalUnrealizedPnl: 3_250,
      totalUnrealizedPnlPct: 6.4,
      overnightStress5: 2_100,
      idleCash: 12_000,
      topSetups: [sampleSetup],
      brokerLabel: "IBKR",
      brokerItems,
    };

    // Backward-compatible default (hideMoney omitted -> shows concrete balances)
    const visibleBrief = buildDailyActionQueueMarkdown(baseInput);
    expect(visibleBrief).toContain("- **Total Equity:** $54,000");
    expect(visibleBrief).toContain("- **Unrealized P&L:** +$3,250 (+6.4%)");
    expect(visibleBrief).toContain("- **Overnight -5% Stress:** -$2,100");
    expect(visibleBrief).toContain("- **Idle Cash:** $12,000");
    expect(visibleBrief).not.toContain("[Hidden]");

    // Privacy-masked brief (hideMoney: true -> redacts personal dollar figures, keeps % return & Step 2/3)
    const maskedBrief = buildDailyActionQueueMarkdown({
      ...baseInput,
      hideMoney: true,
    });
    expect(maskedBrief).toContain("- **Holdings:** 4 tracked");
    expect(maskedBrief).toContain("- **Stop Protection:** 3/4 protected");
    expect(maskedBrief).toContain("- **Total Equity:** [Hidden]");
    expect(maskedBrief).toContain("- **Unrealized P&L:** [Hidden] (+6.4%)");
    expect(maskedBrief).toContain("- **Overnight -5% Stress:** [Hidden]");
    expect(maskedBrief).toContain("- **Idle Cash:** [Hidden]");
    expect(maskedBrief).not.toContain("54,000");
    expect(maskedBrief).not.toContain("3,250");
    expect(maskedBrief).not.toContain("2,100");
    expect(maskedBrief).not.toContain("12,000");
    expect(maskedBrief).toContain("0700.HK");
    expect(maskedBrief).toContain("HK$341.00");

    // Privacy-masked brief when optional balance fields are omitted still emits [Hidden]
    const minimalMaskedBrief = buildDailyActionQueueMarkdown({
      isoDate: "2026-06-15",
      activeMarket: "us",
      streakDays: 2,
      completedSteps: 1,
      holdingsCount: 2,
      protectedCount: 2,
      hideMoney: true,
      topSetups: [sampleSetup],
      brokerItems: [],
    });
    expect(minimalMaskedBrief).toContain("- **Personal Balances:** [Hidden]");
  });

  it("wires active Hide $ privacy state into Copy Daily Brief clipboard output and restores live dollar balances when toggled off", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 120,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 9_500, idleCashHkd: 0 });
    addTradeJournalEntry({
      id: "tj-129c-clip",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 368,
      plannedRr: 4.09,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 34_100,
      riskAmount: 660,
      riskPct: 1,
      status: "planned",
    });

    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          activeMarket="us"
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
    });

    const privacyBtn = screen.getByTestId("daily-queue-privacy-btn");
    const copyBriefBtn = screen.getByTestId("daily-queue-copy-brief-btn");

    // Turn ON Hide $ then copy brief
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBriefBtn);
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const hiddenMarkdown = writeTextMock.mock.calls[0]?.[0] as string;
    expect(hiddenMarkdown).toContain("- **Total Equity:** [Hidden]");
    expect(hiddenMarkdown).toContain("- **Unrealized P&L:** [Hidden]");
    expect(hiddenMarkdown).toContain("- **Overnight -5% Stress:** [Hidden]");
    expect(hiddenMarkdown).toContain("- **Idle Cash:** [Hidden]");
    expect(hiddenMarkdown).not.toContain("21,500");
    expect(hiddenMarkdown).not.toContain("9,500");
    expect(hiddenMarkdown).toContain("0700.HK");
    expect(hiddenMarkdown).toContain("HK$341.00");

    // Turn OFF Hide $ then copy brief again -> dollar figures return
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBriefBtn);
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledTimes(2);
    const unmaskedMarkdown = writeTextMock.mock.calls[1]?.[0] as string;
    expect(unmaskedMarkdown).toContain("- **Total Equity:** $21,500");
    expect(unmaskedMarkdown).toContain("- **Idle Cash:** $9,500");
    expect(unmaskedMarkdown).not.toContain("[Hidden]");
  });

  it("formats buildDailyQueueSetupNoteSummary cleanly (with & without windowLabel) and strictly truncates at TICKER_NOTE_MAX_LENGTH (200) with …", () => {
    const nvdaSetup: TopSetupCandidate = {
      ticker: "NVDA",
      displayName: "NVIDIA",
      market: "us",
      consensusSignal: "BULLISH",
      bullish: 3,
      neutral: 1,
      bearish: 0,
      deskCount: 4,
      avgEvidencePct: 89,
      avgConviction: 4.5,
      thesisPreview:
        "Strong hyperscaler AI demand holds 20d SMA [SOURCE: 1Q26 Filing]",
      isActionable: true,
      hasCards: true,
    };

    expect(buildDailyQueueSetupNoteSummary(nvdaSetup)).toBe(
      "[Daily Queue · NVDA] BULLISH · 89% evid (3/4 desks) · Strong hyperscaler AI demand holds 20d SMA",
    );

    const withWindow = buildDailyQueueSetupNoteSummary(nvdaSetup, "21:00 HKT");
    expect(withWindow).toBe(
      "[Daily Queue · NVDA · 21:00 HKT] BULLISH · 89% evid (3/4 desks) · Strong hyperscaler AI demand holds 20d SMA",
    );

    const longSetup: TopSetupCandidate = {
      ...nvdaSetup,
      ticker: "700.hk",
      consensusSignal: "BEARISH",
      bullish: 0,
      neutral: 1,
      bearish: 3,
      thesisPreview:
        "Margin compression from aggressive cloud discounting plus soft macro ad spend continues across multiple quarters while competitive AI infrastructure capex ramps sharply ahead of monetization visibility and channel inventory normalization.",
    };

    const truncated = buildDailyQueueSetupNoteSummary(
      longSetup,
      "Pre-US Open & Sleep-Well Queue",
    );
    expect(truncated.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(truncated.length).toBe(TICKER_NOTE_MAX_LENGTH);
    expect(truncated.endsWith("…")).toBe(true);
    expect(truncated).toContain("[Daily Queue · 0700.HK · Pre-US Open & Sleep-Well Queue]");
    expect(truncated).toContain("BEARISH · 89% evid (3/4 desks)");
    expect(truncated).not.toMatch(/[\r\n]/);
  });

  it("persists active Step 2 setup to ticker-notes-store via daily-queue-save-setup-note-btn with complete audio, solid emerald single-check Saved state for 2000ms, live Notebook bridge sync, and unmount timer cleanup", () => {
    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
      const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
      deskAudio.setDeskSoundEnabled(true);

      const { unmount } = render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );

      const step2 = screen.getByTestId("action-queue-step-2");
      const pinBtn = within(step2).getByTestId("action-queue-pin-top-btn");
      const saveNoteBtn = within(step2).getByTestId(
        "daily-queue-save-setup-note-btn",
      );

      // Rendered right beside Pin in Step 2 with default Save Note + NotebookPen
      expect(saveNoteBtn.parentElement).toBe(pinBtn.parentElement);
      expect(saveNoteBtn).toHaveTextContent("Save Note");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");
      expect(saveNoteBtn).toHaveClass("al-print-hide", "print:hidden");
      expect(saveNoteBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(getTickerNote("0700.HK")).toBeNull();

      // Click Save Note -> persists to ticker-notes-store, fires complete audio, turns solid emerald
      fireEvent.click(saveNoteBtn);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveNoteBtn).toHaveTextContent("Saved");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
      expect(saveNoteBtn.textContent ?? "").not.toContain("✓");
      expect(saveNoteBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(saveNoteBtn.className).toContain("bg-[var(--al-green-bg)]");
      expect(saveNoteBtn.className).toContain("text-[var(--al-green-fg)]");

      const persisted = getTickerNote("0700.HK");
      expect(persisted).not.toBeNull();
      expect(persisted?.ticker).toBe("0700.HK");
      expect(persisted?.note).toContain("[Daily Queue · 0700.HK · 21:00 HKT]");
      expect(persisted?.note).toContain("BULLISH · 88% evid (3/4 desks)");
      expect(persisted?.note).toContain(
        "Evergreen games and Video Accounts expand gross margin.",
      );
      expect(persisted?.note.length ?? 0).toBeLessThanOrEqual(
        TICKER_NOTE_MAX_LENGTH,
      );

      // Quick Bridges Notebook link updates reactively
      expect(screen.getByTestId("daily-queue-notebook-link")).toHaveTextContent(
        "Notebook (1) →",
      );

      // Reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(DAILY_SETUP_NOTE_FEEDBACK_MS + 50);
      });
      expect(saveNoteBtn).toHaveTextContent("Save Note");
      expect(saveNoteBtn).toHaveAttribute("data-saved", "false");

      // Click again and unmount before timer elapses -> clears timeout cleanly
      fireEvent.click(saveNoteBtn);
      expect(saveNoteBtn).toHaveTextContent("Saved");
      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(DAILY_SETUP_NOTE_FEEDBACK_MS + 500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("resets daily-queue-save-setup-note-btn cleanly when cycling Step 2 via Next and persists each cycled ticker independently", () => {
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const cyclerBtn = screen.getByTestId("action-queue-next-setup-btn");
    const saveNoteBtn = screen.getByTestId("daily-queue-save-setup-note-btn");

    // Save #1 (0700.HK)
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveTextContent("Saved");
    expect(saveNoteBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("0700.HK")?.note).toContain("0700.HK");

    // Cycle to #2 (NVDA) immediately -> feedback resets cleanly without waiting 2000ms
    fireEvent.click(cyclerBtn);
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "NVDA",
    );
    expect(saveNoteBtn).toHaveTextContent("Save Note");
    expect(saveNoteBtn).toHaveAttribute("data-saved", "false");
    expect(saveNoteBtn).toHaveAttribute(
      "aria-label",
      "Save NVDA setup to private notebook",
    );

    // Save #2 (NVDA)
    fireEvent.click(saveNoteBtn);
    expect(saveNoteBtn).toHaveTextContent("Saved");
    expect(getTickerNote("NVDA")?.note).toContain("[Daily Queue · NVDA · 21:00 HKT]");
    expect(getTickerNote("NVDA")?.note).toContain("BULLISH · 84% evid (2/4 desks)");
    expect(screen.getByTestId("daily-queue-notebook-link")).toHaveTextContent(
      "Notebook (2) →",
    );

    // Cycle to #3 (AAPL) -> resets cleanly and saves AAPL independently
    fireEvent.click(cyclerBtn);
    expect(screen.getByTestId("action-queue-top-ticker")).toHaveTextContent(
      "AAPL",
    );
    expect(saveNoteBtn).toHaveTextContent("Save Note");
    expect(saveNoteBtn).toHaveAttribute("data-saved", "false");

    fireEvent.click(saveNoteBtn);
    expect(getTickerNote("AAPL")?.note).toContain("[Daily Queue · AAPL · 21:00 HKT]");
    expect(getTickerNote("AAPL")?.note).toContain("NEUTRAL · 80% evid (2/2 desks)");
    expect(screen.getByTestId("daily-queue-notebook-link")).toHaveTextContent(
      "Notebook (3) →",
    );
  });

  it("enforces Cycle 129C craft invariants: zero .al-glass, zero backdrop-blur, zero effect setState for hideMoney/saveNote, zero duplicate checkmarks, and mobile wrap safety", async () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/DailyActionQueuePanel.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(/\bal-chip-btn\b/);
    expect(codeOnly).not.toContain("backdrop-blur");

    // Verify no useEffect body calls setHideMoney or setSavedSetupNoteTicker
    const effectMatches = Array.from(codeOnly.matchAll(/\buseEffect\s*\(/g));
    for (const match of effectMatches) {
      const start = match.index ?? 0;
      let depth = 0;
      let end = start;
      for (let i = start; i < codeOnly.length; i += 1) {
        const ch = codeOnly[i];
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) {
            end = i + 1;
            break;
          }
        }
      }
      const effectBody = codeOnly.slice(start, end);
      expect(effectBody).not.toContain("setHideMoney");
      expect(effectBody).not.toContain("setSavedSetupNoteTicker");
    }

    loadSampleHkUsPortfolio();
    let containerEl!: HTMLElement;
    await act(async () => {
      const rendered = render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );
      containerEl = rendered.container;
    });

    const privacyBtn = screen.getByTestId("daily-queue-privacy-btn");
    const saveNoteBtn = screen.getByTestId("daily-queue-save-setup-note-btn");
    const snapshot = screen.getByTestId("daily-queue-step1-snapshot");

    // Check both default and active states
    fireEvent.click(privacyBtn);
    fireEvent.click(saveNoteBtn);

    expect(containerEl.querySelector(".al-glass")).toBeNull();
    expect(containerEl.innerHTML).not.toContain("backdrop-blur");

    for (const btn of [privacyBtn, saveNoteBtn]) {
      expect(btn).toHaveClass("al-print-hide", "print:hidden");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
      expect(btn.textContent ?? "").not.toContain("✓");
      expect(btn.parentElement?.className).toContain("min-w-0");
      expect(btn.parentElement?.className).toContain("max-w-full");
      expect(btn.parentElement?.className).toContain("flex-wrap");
    }

    expect(snapshot.className).toContain("min-w-0");
    expect(snapshot.className).toContain("max-w-full");
  });
});
