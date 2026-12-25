import fs from "node:fs";
import path from "node:path";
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

import {
  DailyActionQueuePanel,
  buildStep2AskChatPrompt,
  clearDailyActionQueueState,
  resetDailyActionQueueMarketCache,
  resolveStep2ComparePair,
} from "@/components/DailyActionQueuePanel";
import * as api from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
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

type Step2ChatEventDetail = OpenEvidenceChatDetail & { prompt?: string };

const FIXED_NOW = new Date("2026-06-15T13:00:00Z"); // Mon 21:00 HKT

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
    confidence: 0.86,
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

function buildThreeSetupCards(): SignalCard[] {
  return [
    // #1: 0700.HK — BULLISH (3B / 1H, avg conviction 4.25, avg evidence 88%)
    makeCard("0700.HK", 1, "BULLISH", 5, {
      confidence: 0.9,
      one_line:
        "Evergreen games and Video Accounts expand gross margin [SOURCE: HKEX 1Q26].",
    }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 4, "NEUTRAL", 4, { confidence: 0.86 }),

    // #2: NVDA — BULLISH (2B / 1H / 1S, avg conviction 3.5, avg evidence 84%)
    makeCard("NVDA", 1, "BULLISH", 4, {
      confidence: 0.86,
      one_line: "Hyperscaler Blackwell rack orders stay supply-constrained.",
    }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.84 }),
    makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.84 }),
    makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.82 }),

    // #3: AAPL — NEUTRAL (2H, avg conviction 2.0, avg evidence 80%)
    makeCard("AAPL", 1, "NEUTRAL", 2, {
      confidence: 0.82,
      one_line: "Services resilience offsets soft China handset sell-through.",
    }),
    makeCard("AAPL", 2, "NEUTRAL", 2, { confidence: 0.78 }),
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

describe("resolveStep2ComparePair pure helper", () => {
  it("returns null for empty, single-item, blank-only, or duplicate-only setup lists", () => {
    expect(resolveStep2ComparePair([], 0)).toBeNull();
    expect(resolveStep2ComparePair([{ ticker: "0700.HK" }], 0)).toBeNull();
    expect(
      resolveStep2ComparePair([{ ticker: "nvda" }, { ticker: "  NVDA  " }], 0),
    ).toBeNull();
    expect(
      resolveStep2ComparePair([{ ticker: "700.HK" }, { ticker: "0700.hk" }], 0),
    ).toBeNull();
    expect(
      resolveStep2ComparePair([{ ticker: "   " }, { ticker: "" }], 0),
    ).toBeNull();
  });

  it("resolves primary vs next peer cleanly across 3 setups with circular wrap from index 2 to 0", () => {
    const setups = [
      { ticker: "0700.HK" },
      { ticker: "NVDA" },
      { ticker: "AAPL" },
    ];

    expect(resolveStep2ComparePair(setups, 0)).toEqual({
      primary: "0700.HK",
      peer: "NVDA",
      href: "/tickers?ticker=0700.HK&compare=NVDA",
      label: "vs NVDA",
    });

    expect(resolveStep2ComparePair(setups, 1)).toEqual({
      primary: "NVDA",
      peer: "AAPL",
      href: "/tickers?ticker=NVDA&compare=AAPL",
      label: "vs AAPL",
    });

    expect(resolveStep2ComparePair(setups, 2)).toEqual({
      primary: "AAPL",
      peer: "0700.HK",
      href: "/tickers?ticker=AAPL&compare=0700.HK",
      label: "vs 0700.HK",
    });
  });

  it("skips adjacent duplicate normalized tickers to pick the first distinct peer", () => {
    const setups = [
      { ticker: "0700.HK" },
      { ticker: "700.hk" },
      { ticker: "MSFT" },
    ];

    expect(resolveStep2ComparePair(setups, 0)).toEqual({
      primary: "0700.HK",
      peer: "MSFT",
      href: "/tickers?ticker=0700.HK&compare=MSFT",
      label: "vs MSFT",
    });
  });

  it("handles out-of-bounds positive, negative, fractional, and NaN activeIndex deterministically", () => {
    const setups = [
      { ticker: "0700.HK" },
      { ticker: "NVDA" },
      { ticker: "AAPL" },
    ];

    expect(resolveStep2ComparePair(setups, 4)).toEqual({
      primary: "NVDA",
      peer: "AAPL",
      href: "/tickers?ticker=NVDA&compare=AAPL",
      label: "vs AAPL",
    });

    expect(resolveStep2ComparePair(setups, -1)).toEqual({
      primary: "AAPL",
      peer: "0700.HK",
      href: "/tickers?ticker=AAPL&compare=0700.HK",
      label: "vs 0700.HK",
    });

    expect(resolveStep2ComparePair(setups, 1.9)).toEqual({
      primary: "NVDA",
      peer: "AAPL",
      href: "/tickers?ticker=NVDA&compare=AAPL",
      label: "vs AAPL",
    });

    expect(resolveStep2ComparePair(setups, Number.NaN)).toEqual({
      primary: "0700.HK",
      peer: "NVDA",
      href: "/tickers?ticker=0700.HK&compare=NVDA",
      label: "vs NVDA",
    });
  });

  it("normalizes lowercase/whitespace/HK alias tickers and URL-encodes special ticker characters in href", () => {
    const setups = [{ ticker: "  700.hk " }, { ticker: " brk/b " }];

    expect(resolveStep2ComparePair(setups, 0)).toEqual({
      primary: "0700.HK",
      peer: "BRK/B",
      href: "/tickers?ticker=0700.HK&compare=BRK%2FB",
      label: "vs BRK/B",
    });
  });

  it("skips blank ticker slots gracefully without returning an empty primary or peer", () => {
    expect(
      resolveStep2ComparePair([{ ticker: "   " }, { ticker: "NVDA" }], 0),
    ).toBeNull();

    expect(
      resolveStep2ComparePair(
        [{ ticker: "   " }, { ticker: "NVDA" }, { ticker: "MSFT" }],
        0,
      ),
    ).toEqual({
      primary: "NVDA",
      peer: "MSFT",
      href: "/tickers?ticker=NVDA&compare=MSFT",
      label: "vs MSFT",
    });
  });
});

describe("buildStep2AskChatPrompt pure helper", () => {
  it("builds a crisp institutional interrogation prompt without Context when thesisPreview is omitted or null", () => {
    expect(
      buildStep2AskChatPrompt({
        ticker: "NVDA",
        consensusSignal: "BULLISH",
      }),
    ).toBe(
      "Challenge the BULLISH setup on NVDA: what is the cleanest entry trigger, primary invalidation risk, and position-sizing caveat today?",
    );

    expect(
      buildStep2AskChatPrompt({
        ticker: "0700.HK",
        consensusSignal: "BEARISH",
        thesisPreview: null,
      }),
    ).toBe(
      "Challenge the BEARISH setup on 0700.HK: what is the cleanest entry trigger, primary invalidation risk, and position-sizing caveat today?",
    );
  });

  it("normalizes ticker aliases and lowercase signals, defaults blank signal to NEUTRAL, and returns empty string for blank ticker", () => {
    expect(
      buildStep2AskChatPrompt({
        ticker: " 700.hk ",
        consensusSignal: "bullish",
      }),
    ).toBe(
      "Challenge the BULLISH setup on 0700.HK: what is the cleanest entry trigger, primary invalidation risk, and position-sizing caveat today?",
    );

    expect(
      buildStep2AskChatPrompt({
        ticker: "AAPL",
        consensusSignal: "   ",
      }),
    ).toBe(
      "Challenge the NEUTRAL setup on AAPL: what is the cleanest entry trigger, primary invalidation risk, and position-sizing caveat today?",
    );

    expect(
      buildStep2AskChatPrompt({
        ticker: "   ",
        consensusSignal: "BULLISH",
      }),
    ).toBe("");
  });

  it("strips [SOURCE: ...] citation tags and collapses newlines when appending thesisPreview context", () => {
    const prompt = buildStep2AskChatPrompt({
      ticker: "0700.HK",
      consensusSignal: "BULLISH",
      thesisPreview:
        "Evergreen games\nand Video Accounts expand gross margin [SOURCE: HKEX 1Q26].",
    });

    expect(prompt).toBe(
      "Challenge the BULLISH setup on 0700.HK: what is the cleanest entry trigger, primary invalidation risk, and position-sizing caveat today? Context: Evergreen games and Video Accounts expand gross margin.",
    );
    expect(prompt).not.toContain("[SOURCE:");
    expect(prompt).not.toMatch(/[\r\n]/);
  });

  it("truncates overly long thesisPreview cleanly with an ellipsis while preserving the core question", () => {
    const longThesis =
      "Hyperscaler sovereign AI infrastructure budgets expand sharply across US and Asia data centers while custom ASIC competition and export-control license revisions remain key quarterly gross-margin watch items for institutional desks.";

    const prompt = buildStep2AskChatPrompt({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      thesisPreview: longThesis,
    });

    expect(prompt).toContain(
      "Challenge the BULLISH setup on NVDA: what is the cleanest entry trigger, primary invalidation risk, and position-sizing caveat today? Context: ",
    );
    expect(prompt.endsWith("…")).toBe(true);
    const contextPart = prompt.split("Context: ")[1] ?? "";
    expect(contextPart.length).toBeLessThanOrEqual(120);
    expect(prompt).not.toMatch(/[\r\n]/);
  });
});

describe("DailyActionQueuePanel Step 2 dynamic Compare vs <PEER> link", () => {
  it("renders daily-queue-compare-top2-link in Step 2 with Scale icon, vs <PEER> label, editorial border, and accessible attributes", () => {
    render(
      <DailyActionQueuePanel cards={buildThreeSetupCards()} now={FIXED_NOW} />,
    );

    const step2 = screen.getByTestId("action-queue-step-2");
    const pinBtn = within(step2).getByTestId("action-queue-pin-top-btn");
    const compareLink = within(step2).getByTestId(
      "daily-queue-compare-top2-link",
    );

    expect(compareLink.tagName).toBe("A");
    expect(compareLink.parentElement).toBe(pinBtn.parentElement);
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink).toHaveTextContent("vs NVDA");
    expect(compareLink).toHaveAttribute(
      "aria-label",
      "Compare 0700.HK vs NVDA on Decision Desk",
    );
    expect(compareLink).toHaveAttribute(
      "title",
      "Compare 0700.HK vs NVDA on Decision Desk",
    );
    expect(compareLink).toHaveClass("al-print-hide", "print:hidden");
    expect(compareLink.className).toContain("border-[var(--al-outline)]");
    expect(compareLink.className).toContain("bg-white");
    expect(compareLink.className).toContain("text-[var(--al-on-surface)]");
    expect(compareLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(compareLink.className).not.toContain("hover:border-[var(--al-gold)]/60");
    expect(compareLink.className).toContain("hover:text-[var(--al-gold)]");
    expect(compareLink.className).toContain("dark:bg-[#161e2e]");
    expect(compareLink.querySelectorAll("svg")).toHaveLength(1);
  });

  it("updates both primary and peer dynamically across every 1/3 Next setup cycle including wrap-around", () => {
    render(
      <DailyActionQueuePanel cards={buildThreeSetupCards()} now={FIXED_NOW} />,
    );

    const nextBtn = screen.getByTestId("action-queue-next-setup-btn");
    const compareLink = screen.getByTestId("daily-queue-compare-top2-link");

    // #1: 0700.HK vs NVDA
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink).toHaveTextContent("vs NVDA");
    expect(compareLink).toHaveAttribute(
      "aria-label",
      "Compare 0700.HK vs NVDA on Decision Desk",
    );

    // #2: NVDA vs AAPL
    fireEvent.click(nextBtn);
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=AAPL",
    );
    expect(compareLink).toHaveTextContent("vs AAPL");
    expect(compareLink).toHaveAttribute(
      "aria-label",
      "Compare NVDA vs AAPL on Decision Desk",
    );

    // #3: AAPL vs 0700.HK
    fireEvent.click(nextBtn);
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=AAPL&compare=0700.HK",
    );
    expect(compareLink).toHaveTextContent("vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "aria-label",
      "Compare AAPL vs 0700.HK on Decision Desk",
    );

    // Wrap back to #1: 0700.HK vs NVDA
    fireEvent.click(nextBtn);
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink).toHaveTextContent("vs NVDA");
  });

  it("hides daily-queue-compare-top2-link when fewer than 2 distinct setups exist and adapts across card rerenders", () => {
    const oneTickerCards = [
      makeCard("0700.HK", 1, "BULLISH", 5, { confidence: 0.9 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    ];
    const twoTickerCards = [
      ...oneTickerCards,
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.86 }),
    ];

    // 0 cards -> hidden
    const { rerender } = render(
      <DailyActionQueuePanel cards={[]} activeMarket="us" now={FIXED_NOW} />,
    );
    expect(
      screen.queryByTestId("daily-queue-compare-top2-link"),
    ).not.toBeInTheDocument();

    // 1 ticker -> hidden
    rerender(
      <DailyActionQueuePanel cards={oneTickerCards} now={FIXED_NOW} />,
    );
    expect(
      screen.queryByTestId("daily-queue-compare-top2-link"),
    ).not.toBeInTheDocument();

    // 2 tickers -> visible
    rerender(
      <DailyActionQueuePanel cards={twoTickerCards} now={FIXED_NOW} />,
    );
    const compareLink = screen.getByTestId("daily-queue-compare-top2-link");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );

    // Shrink back to 1 ticker -> hidden cleanly
    rerender(
      <DailyActionQueuePanel cards={oneTickerCards} now={FIXED_NOW} />,
    );
    expect(
      screen.queryByTestId("daily-queue-compare-top2-link"),
    ).not.toBeInTheDocument();
  });

  it("fires playDeskSound('tick') on compare link click without mutating Step 2 completion state", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(
      <DailyActionQueuePanel cards={buildThreeSetupCards()} now={FIXED_NOW} />,
    );

    const compareLink = screen.getByTestId("daily-queue-compare-top2-link");
    const step2DoneBtn = screen.getByTestId("action-queue-step2-btn");

    expect(step2DoneBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(compareLink);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(step2DoneBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("swaps primary and peer cleanly on a 2-setup queue (0700.HK vs NVDA <-> NVDA vs 0700.HK)", () => {
    const twoTickerCards = buildThreeSetupCards().filter(
      (card) => card.ticker !== "AAPL",
    );

    render(<DailyActionQueuePanel cards={twoTickerCards} now={FIXED_NOW} />);

    const nextBtn = screen.getByTestId("action-queue-next-setup-btn");
    const compareLink = screen.getByTestId("daily-queue-compare-top2-link");

    expect(nextBtn).toHaveTextContent("1/2 · Next");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink).toHaveTextContent("vs NVDA");

    fireEvent.click(nextBtn);
    expect(nextBtn).toHaveTextContent("2/2 · Next");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );
    expect(compareLink).toHaveTextContent("vs 0700.HK");
  });
});

describe("DailyActionQueuePanel Step 2 1-Click Ask Chat & craft invariants", () => {
  it("renders daily-queue-step2-ask-btn with MessageSquareText icon and dispatches openEvidenceChat({ ticker, prompt }) + tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    const dispatched: Step2ChatEventDetail[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<Step2ChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <DailyActionQueuePanel
          cards={buildThreeSetupCards()}
          now={FIXED_NOW}
        />,
      );

      const step2 = screen.getByTestId("action-queue-step-2");
      const askBtn = within(step2).getByTestId("daily-queue-step2-ask-btn");

      expect(askBtn.tagName).toBe("BUTTON");
      expect(askBtn).toHaveAttribute("type", "button");
      expect(askBtn).toHaveTextContent("Ask Chat");
      expect(askBtn).toHaveAttribute(
        "aria-label",
        "Ask Evidence Chat about 0700.HK",
      );
      expect(askBtn).toHaveClass("al-print-hide", "print:hidden");
      expect(askBtn.querySelectorAll("svg")).toHaveLength(1);

      fireEvent.click(askBtn);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("0700.HK");
      expect(dispatched[0]?.prompt).toBe(
        buildStep2AskChatPrompt({
          ticker: "0700.HK",
          consensusSignal: "BULLISH",
          thesisPreview:
            "Evergreen games and Video Accounts expand gross margin.",
        }),
      );
      expect(dispatched[0]?.prompt).not.toContain("[SOURCE:");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("updates Ask Chat aria-label and dispatched ticker/signal/prompt as the user cycles setups via Next", () => {
    const dispatched: Step2ChatEventDetail[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<Step2ChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <DailyActionQueuePanel
          cards={buildThreeSetupCards()}
          now={FIXED_NOW}
        />,
      );

      const nextBtn = screen.getByTestId("action-queue-next-setup-btn");
      const askBtn = screen.getByTestId("daily-queue-step2-ask-btn");

      // Cycle to #2 (NVDA — BULLISH)
      fireEvent.click(nextBtn);
      expect(askBtn).toHaveAttribute(
        "aria-label",
        "Ask Evidence Chat about NVDA",
      );
      fireEvent.click(askBtn);

      // Cycle to #3 (AAPL — NEUTRAL)
      fireEvent.click(nextBtn);
      expect(askBtn).toHaveAttribute(
        "aria-label",
        "Ask Evidence Chat about AAPL",
      );
      fireEvent.click(askBtn);

      expect(dispatched).toHaveLength(2);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toContain("Challenge the BULLISH setup on NVDA");
      expect(dispatched[0]?.prompt).toContain(
        "Hyperscaler Blackwell rack orders stay supply-constrained.",
      );

      expect(dispatched[1]?.ticker).toBe("AAPL");
      expect(dispatched[1]?.prompt).toContain("Challenge the NEUTRAL setup on AAPL");
      expect(dispatched[1]?.prompt).toContain(
        "Services resilience offsets soft China handset sell-through.",
      );
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("keeps Ask Chat available on fallback flagship setups when cards is empty (US NVDA & HK 0700.HK) while hiding Compare", () => {
    const dispatched: Step2ChatEventDetail[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<Step2ChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      const { rerender } = render(
        <DailyActionQueuePanel cards={[]} activeMarket="us" now={FIXED_NOW} />,
      );

      expect(
        screen.queryByTestId("daily-queue-compare-top2-link"),
      ).not.toBeInTheDocument();
      const usAskBtn = screen.getByTestId("daily-queue-step2-ask-btn");
      expect(usAskBtn).toHaveAttribute(
        "aria-label",
        "Ask Evidence Chat about NVDA",
      );
      fireEvent.click(usAskBtn);

      rerender(
        <DailyActionQueuePanel cards={[]} activeMarket="hk" now={FIXED_NOW} />,
      );
      expect(
        screen.queryByTestId("daily-queue-compare-top2-link"),
      ).not.toBeInTheDocument();
      const hkAskBtn = screen.getByTestId("daily-queue-step2-ask-btn");
      expect(hkAskBtn).toHaveAttribute(
        "aria-label",
        "Ask Evidence Chat about 0700.HK",
      );
      fireEvent.click(hkAskBtn);

      expect(dispatched).toHaveLength(2);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toContain("Challenge the NEUTRAL setup on NVDA");
      expect(dispatched[1]?.ticker).toBe("0700.HK");
      expect(dispatched[1]?.prompt).toContain(
        "Challenge the NEUTRAL setup on 0700.HK",
      );
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("composes cleanly with Hide $ privacy mask, Pin, Save Note, and HKT session switcher with zero personal balance leakage into Ask Chat prompt", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 120,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 9_500, idleCashHkd: 0 });

    const dispatched: Step2ChatEventDetail[] = [];
    const listener = (event: Event) => {
      dispatched.push((event as CustomEvent<Step2ChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      await act(async () => {
        render(
          <DailyActionQueuePanel
            cards={buildThreeSetupCards()}
            activeMarket="us"
            now={FIXED_NOW}
          />,
        );
      });

      // Enable Hide $ mask and preview 12:15 Lunch session
      fireEvent.click(screen.getByTestId("daily-queue-privacy-btn"));
      fireEvent.click(screen.getByTestId("daily-queue-session-hkex_lunch"));

      // Pin, Save Note, and Ask Chat all compose smoothly
      fireEvent.click(screen.getByTestId("action-queue-pin-top-btn"));
      fireEvent.click(screen.getByTestId("daily-queue-save-setup-note-btn"));
      fireEvent.click(screen.getByTestId("daily-queue-step2-ask-btn"));

      expect(readPinnedTickers()).toEqual(["0700.HK"]);
      expect(getTickerNote("0700.HK")?.note).toContain(
        "[Daily Queue · 0700.HK · 12:15 HKT]",
      );
      expect(screen.getByTestId("daily-queue-step1-equity")).toHaveTextContent(
        "••••",
      );
      expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent(
        "••••",
      );

      expect(dispatched).toHaveLength(1);
      const prompt = dispatched[0]?.prompt ?? "";
      expect(prompt).toContain("0700.HK");
      expect(prompt).not.toContain("21,500");
      expect(prompt).not.toContain("12,000");
      expect(prompt).not.toContain("9,500");
      expect(prompt).not.toContain("$");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("enforces zero legacy glass or blur classes, zero effect setState for Step 2 bridges, zero duplicate checkmarks, zero nested buttons, and mobile wrap safety", () => {
    const glassToken = ["al", "glass"].join("-");
    const chipToken = ["al", "chip", "btn"].join("-");
    const blurToken = ["backdrop", "blur"].join("-");
    const glassRe = new RegExp(`\\b${glassToken}\\b`);
    const chipRe = new RegExp(`\\b${chipToken}\\b`);

    const sourcePath = path.resolve(
      __dirname,
      "../components/DailyActionQueuePanel.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");

    expect(codeOnly).not.toMatch(glassRe);
    expect(codeOnly).not.toMatch(chipRe);
    expect(codeOnly).not.toContain(blurToken);

    // Ensure no useEffect calls openEvidenceChat or mutates Step 2 cycling state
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
      expect(effectBody).not.toContain("openEvidenceChat");
      expect(effectBody).not.toContain("setSetupIndex");
    }

    const { container } = render(
      <DailyActionQueuePanel cards={buildThreeSetupCards()} now={FIXED_NOW} />,
    );

    expect(container.querySelector(`.${glassToken}`)).toBeNull();
    expect(container.querySelector(`.${chipToken}`)).toBeNull();
    expect(container.innerHTML).not.toContain(blurToken);

    const compareLink = screen.getByTestId("daily-queue-compare-top2-link");
    const askBtn = screen.getByTestId("daily-queue-step2-ask-btn");

    for (const control of [compareLink, askBtn]) {
      expect(control).toHaveClass("al-print-hide", "print:hidden");
      expect(control.className).toContain("max-w-full");
      expect(control.className).toContain("whitespace-nowrap");
      expect(control.className).not.toContain(glassToken);
      expect(control.className).not.toContain(blurToken);
      expect(control.querySelector("button, a")).toBeNull();
      expect(control.textContent ?? "").not.toContain("✓");
      expect(control.parentElement?.className).toContain("min-w-0");
      expect(control.parentElement?.className).toContain("max-w-full");
      expect(control.parentElement?.className).toContain("flex-wrap");
    }
  });
});
