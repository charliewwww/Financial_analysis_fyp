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
  DailyActionQueuePanel,
  buildFutuIbkrOrderChecklistText,
  clearDailyActionQueueState,
  getActiveHktSessionWindow,
  getHktDateKey,
  resetDailyActionQueueMarketCache,
  type BrokerOrderChecklistItem,
} from "@/components/DailyActionQueuePanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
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
    expect(copyBtn).toHaveTextContent("✓ Copied sheet");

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
