/**
 * Cycle 202 — Track 202A (241st Vitest Suite · 20 focused tests):
 * Global Metadata-Stub Thesis Sanitizer Sweep across Remaining 5 Desk/Drawer Components:
 *   1. AnalystDebateStrip
 *   2. CommuteBriefPanel
 *   3. DailyActionQueuePanel
 *   4. SignalQuickInspectDrawer
 *   5. HouseVerdictInspectDrawer
 *
 * Ensures degenerate metadata stubs (`"Ticker:** NVDA"`, `"**Ticker:** MSFT"`,
 * `"**Stock:** 0700.HK"`, `"Signal: BULLISH"`) NEVER leak into DOM text or
 * export helpers, cleanly fall back to substantive alternatives, and preserve
 * normal clean US + HKEX theses verbatim.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AnalystDebateStrip,
  buildAnalystDebateMarkdown,
  buildAnalystDebateNoteSummary,
  type AnalystDebateItem,
} from "@/components/AnalystDebateStrip";
import {
  CommuteBriefPanel,
  buildCommuteBriefRows,
  buildMorningPacketMarkdown,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
  formatCommuteDigestText,
  type CommuteBriefRow,
} from "@/components/CommuteBriefPanel";
import {
  DailyActionQueuePanel,
  buildDailyQueueSetupNoteSummary,
  buildStep2AskChatPrompt,
  clearDailyActionQueueState,
  resetDailyActionQueueMarketCache,
  selectTopActionableSetup,
  type TopSetupCandidate,
} from "@/components/DailyActionQueuePanel";
import {
  SignalQuickInspectDrawer,
  buildSignalInspectNoteSummary,
} from "@/components/SignalQuickInspectDrawer";
import {
  HouseVerdictInspectDrawer,
  buildHouseVerdictAuditMarkdown,
  buildHouseVerdictNoteSummary,
  type ChiefVerdictWithSnapshot,
} from "@/components/HouseVerdictInspectDrawer";
import * as api from "@/lib/api";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { clearLastSeenSnapshots } from "@/lib/thesis-drift-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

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

vi.mock("@/lib/api", () => ({
  fetchSignalCard: vi.fn(),
  fetchStoredChiefVerdict: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketFx: vi.fn(),
  createBatch: vi.fn(),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

const FIXED_NOW = new Date("2026-12-25T00:15:00Z");

let cardSeq = 20200;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? ++cardSeq;
  return {
    id,
    ticker,
    run_id: `run-202a-${ticker}-${agentId}-${id}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} specialist thesis confirms durable demand.`,
    key_catalyst: `${ticker} channel checks validate accelerating orders.`,
    key_risk: `${ticker} valuation multiple compression risk.`,
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: "Technology",
    created_at: `2026-12-25T00:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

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

beforeEach(() => {
  cardSeq = 20200;
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.body.style.overflow = "";
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearPortfolioState();
  clearPinnedTickers();
  resetPersonalRiskProfile();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  vi.clearAllMocks();

  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USD/HKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-25T00:00:00Z",
    source: "fallback",
    cached: true,
  });
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    market: "us",
    regime: "constructive",
    headline: "Constructive breadth",
    as_of: "2026-12-25T00:00:00Z",
  } as unknown as Awaited<ReturnType<typeof api.fetchMarketRegime>>);
});

afterEach(() => {
  cleanup();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ── Group 1: AnalystDebateStrip (4 tests) ─────────────────────────────────────

describe("AnalystDebateStrip metadata-stub sanitization", () => {
  it("1. replaces Ticker:** NVDA and Signal: BULLISH stubs with clean key_catalyst in clash quotes and specialist cards", () => {
    const analysts: AnalystDebateItem[] = [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "Ticker:** NVDA",
        key_catalyst: "CoWoS-L packaging bookings expand 35% QoQ [SOURCE: Reuters].",
        card_id: 101,
      },
      {
        agent_id: 2,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 3,
        one_line: "Signal: BULLISH",
        key_catalyst: "Export licensing delays cap China data center mix.",
        card_id: 102,
      },
    ];

    render(
      <AnalystDebateStrip
        ticker="NVDA"
        agreement="split"
        analysts={analysts}
      />,
    );

    const strip = screen.getByTestId("analyst-debate-strip");
    expect(strip.textContent).not.toContain("Ticker:**");
    expect(strip.textContent).not.toContain("Ticker: NVDA");
    expect(strip.textContent).not.toContain("Signal: BULLISH");

    const clash = within(strip).getByTestId("bull-bear-clash");
    expect(clash.textContent).toContain("CoWoS-L packaging bookings expand 35% QoQ.");
    expect(clash.textContent).toContain("Export licensing delays cap China data center mix.");

    const cards = within(strip).getAllByTestId("debate-analyst-card");
    expect(cards[0].textContent).toContain("CoWoS-L packaging bookings expand 35% QoQ.");
    expect(cards[1].textContent).toContain("Export licensing delays cap China data center mix.");
  });

  it("2. prefers clean sibling one_line on tied conviction and renders calm fallback copy when stubs lack key_catalyst", () => {
    const analysts: AnalystDebateItem[] = [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 4,
        one_line: "**Ticker:** MSFT",
        card_id: 201,
      },
      {
        agent_id: 2,
        agent_name: "Momentum Analyst",
        signal: "BULLISH",
        conviction: 4,
        one_line: "Azure AI workloads accelerate enterprise seat expansion.",
        card_id: 202,
      },
      {
        agent_id: 3,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 4,
        one_line: "**Stock:** 0700.HK",
        card_id: 203,
      },
    ];

    render(
      <AnalystDebateStrip
        ticker="MSFT"
        agreement="split"
        analysts={analysts}
      />,
    );

    const strip = screen.getByTestId("analyst-debate-strip");
    expect(strip.textContent).not.toContain("Ticker:");
    expect(strip.textContent).not.toContain("Stock:");
    expect(strip.textContent).not.toContain("**");

    // Tied 4/5 bull picks Momentum (clean thesis) over stubbed Supply Chain
    const clash = within(strip).getByTestId("bull-bear-clash");
    expect(clash.textContent).toContain(
      "Azure AI workloads accelerate enterprise seat expansion.",
    );
    // Stub-only bear with no key_catalyst shows calm fallback copy
    expect(clash.textContent).toContain("No concise thesis headline provided.");
    expect(strip.textContent).toContain("No thesis summary provided for this pass.");
  });

  it("3. buildAnalystDebateMarkdown and buildAnalystDebateNoteSummary never leak stubs and select clean fallbacks", () => {
    const analysts: AnalystDebateItem[] = [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "Ticker:** NVDA",
        key_catalyst: "Blackwell Ultra rack cadence rises through Q3.",
      },
      {
        agent_id: 2,
        agent_name: "Value Analyst",
        signal: "BULLISH",
        conviction: 4,
        one_line: "**Ticker:** MSFT",
      },
      {
        agent_id: 3,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 3,
        one_line: "Signal: BULLISH",
        key_catalyst: "Gross margin pressure from initial rack ramp.",
      },
    ];

    const md = buildAnalystDebateMarkdown(analysts, {
      ticker: "NVDA",
      agreement: "split",
    });
    expect(md).not.toContain("Ticker:**");
    expect(md).not.toContain("Ticker: NVDA");
    expect(md).not.toContain("Ticker: MSFT");
    expect(md).not.toContain("Signal: BULLISH");
    expect(md).toContain("Blackwell Ultra rack cadence rises through Q3.");
    expect(md).toContain("Gross margin pressure from initial rack ramp.");
    expect(md).toContain("No thesis summary provided.");

    const note = buildAnalystDebateNoteSummary(analysts, {
      ticker: "NVDA",
      agreement: "split",
    });
    expect(note).not.toContain("Ticker:");
    expect(note).not.toContain("Signal: BULLISH");
    expect(note).toContain("Blackwell Ultra rack cadence rises through Q3.");
  });

  it("4. preserves normal clean theses verbatim including HKEX 0700.HK bilingual prose", () => {
    const hkAnalysts: AnalystDebateItem[] = [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "騰訊視頻號AI廣告轉化率提升，毛利率穩步擴張。",
        card_id: 701,
      },
      {
        agent_id: 2,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 2,
        one_line: "Macro gaming spend volatility could temper Q2 bookings.",
        card_id: 702,
      },
    ];

    render(
      <AnalystDebateStrip
        ticker="0700.HK"
        agreement="split"
        analysts={hkAnalysts}
      />,
    );

    const strip = screen.getByTestId("analyst-debate-strip");
    expect(strip.textContent).toContain("騰訊視頻號AI廣告轉化率提升，毛利率穩步擴張。");
    expect(strip.textContent).toContain(
      "Macro gaming spend volatility could temper Q2 bookings.",
    );
  });
});

// ── Group 2: CommuteBriefPanel (4 tests) ──────────────────────────────────────

describe("CommuteBriefPanel metadata-stub sanitization", () => {
  it("5. skips lead Ticker:** NVDA and Signal: BULLISH stubs in favor of sibling analyst clean one_line in DOM", async () => {
    const cards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.92,
        one_line: "Ticker:** NVDA",
        key_catalyst: "Fallback catalyst lower priority than clean sibling thesis.",
      }),
      makeCard("NVDA", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.88,
        one_line: "Signal: BULLISH",
        key_catalyst: "Secondary catalyst.",
      }),
      makeCard("NVDA", 3, "BULLISH", {
        conviction: 3,
        confidence: 0.85,
        one_line: "Hyperscaler Blackwell demand lifts datacenter visibility [SOURCE: SEC 10-Q].",
      }),
    ];

    const rows = buildCommuteBriefRows(cards, "us");
    expect(rows[0].bottomLine).toBe(
      "Hyperscaler Blackwell demand lifts datacenter visibility.",
    );

    await act(async () => {
      render(
        <CommuteBriefPanel cards={cards} activeMarket="us" now={FIXED_NOW} />,
      );
    });

    const rowEl = screen.getByTestId("commute-row-NVDA");
    expect(rowEl.textContent).toContain(
      "Hyperscaler Blackwell demand lifts datacenter visibility.",
    );
    expect(rowEl.textContent).not.toContain("Ticker:**");
    expect(rowEl.textContent).not.toContain("Signal: BULLISH");
  });

  it("6. falls back to key_catalyst when all desk one_lines are stubs, and to default copy when catalysts are also stubs", async () => {
    const stubWithCatalystCards: SignalCard[] = [
      makeCard("MSFT", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.9,
        one_line: "**Ticker:** MSFT",
        key_catalyst: "Copilot enterprise ARPU expansion beats Q2 consensus [SOURCE: Earnings].",
      }),
      makeCard("MSFT", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.86,
        one_line: "Signal: BULLISH",
        key_catalyst: "Secondary Azure cloud catalyst.",
      }),
    ];

    const allStubCards: SignalCard[] = [
      makeCard("AAPL", 1, "BULLISH", {
        conviction: 4,
        confidence: 0.85,
        one_line: "Ticker:** NVDA",
        key_catalyst: "Signal: BULLISH",
      }),
      makeCard("AAPL", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.84,
        one_line: "**Stock:** 0700.HK",
        key_catalyst: "**Ticker:** MSFT",
      }),
    ];

    await act(async () => {
      render(
        <CommuteBriefPanel
          cards={[...stubWithCatalystCards, ...allStubCards]}
          activeMarket="us"
          now={FIXED_NOW}
        />,
      );
    });

    const msftRow = screen.getByTestId("commute-row-MSFT");
    expect(msftRow.textContent).toContain(
      "Copilot enterprise ARPU expansion beats Q2 consensus.",
    );
    expect(msftRow.textContent).not.toContain("Ticker:");
    expect(msftRow.textContent).not.toContain("Signal: BULLISH");

    const aaplRow = screen.getByTestId("commute-row-AAPL");
    expect(aaplRow.textContent).toContain("4-desk consensus ready to inspect.");
    expect(aaplRow.textContent).not.toContain("Ticker:");
    expect(aaplRow.textContent).not.toContain("Stock:");
    expect(aaplRow.textContent).not.toContain("Signal: BULLISH");
  });

  it("7. sanitizes HKEX 0700.HK **Stock:** 0700.HK stub and preserves normal clean US and HKEX theses verbatim", async () => {
    const cards: SignalCard[] = [
      makeCard("0700.HK", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.91,
        one_line: "**Stock:** 0700.HK",
        key_catalyst: "微信視頻號AI廣告驅動利潤率擴張 [SOURCE: HKEX]。",
      }),
      makeCard("0700.HK", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.88,
        one_line: "Signal: BULLISH",
        key_catalyst: "Mini-game revenue stays resilient.",
      }),
      makeCard("NVDA", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.9,
        one_line: "Blackwell rack shipments sustain 74% gross margin.",
      }),
      makeCard("NVDA", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.88,
        one_line: "Data center backlog extends into FY27.",
      }),
    ];

    await act(async () => {
      render(
        <CommuteBriefPanel cards={cards} activeMarket="us" now={FIXED_NOW} />,
      );
    });

    const hkRow = screen.getByTestId("commute-row-0700.HK");
    expect(hkRow.textContent).toContain("微信視頻號AI廣告驅動利潤率擴張。");
    expect(hkRow.textContent).not.toContain("Stock:");
    expect(hkRow.textContent).not.toContain("Signal: BULLISH");

    const usRow = screen.getByTestId("commute-row-NVDA");
    expect(usRow.textContent).toContain(
      "Blackwell rack shipments sustain 74% gross margin.",
    );
  });

  it("8. formatCommuteDigestText and buildMorningPacketMarkdown never leak metadata stubs", () => {
    const stubbedRows: CommuteBriefRow[] = [
      {
        ticker: "NVDA",
        displayName: "NVIDIA",
        market: "us",
        consensusSignal: "BULLISH",
        bullish: 3,
        neutral: 1,
        bearish: 0,
        deskCount: 4,
        avgEvidencePct: 88,
        avgConviction: 4.5,
        bottomLine: "Ticker:** NVDA",
        catalyst: "CoWoS wafer capacity expands 35% in H2.",
        cards: [],
        bucket: "action",
        inWatchlist: true,
        comparePeer: "0700.HK",
      },
      {
        ticker: "0700.HK",
        displayName: "Tencent 騰訊",
        market: "hk",
        consensusSignal: "BULLISH",
        bullish: 3,
        neutral: 0,
        bearish: 0,
        deskCount: 3,
        avgEvidencePct: 86,
        avgConviction: 4.3,
        bottomLine: "**Stock:** 0700.HK",
        catalyst: "Signal: BULLISH",
        cards: [],
        bucket: "action",
        inWatchlist: false,
        comparePeer: "NVDA",
      },
    ];

    const digest = formatCommuteDigestText(stubbedRows, {
      activeFilter: "all",
      scope: "combined",
    });
    expect(digest).not.toContain("Ticker:**");
    expect(digest).not.toContain("Stock:**");
    expect(digest).not.toContain("Signal: BULLISH");
    expect(digest).toContain("CoWoS wafer capacity expands 35% in H2.");
    expect(digest).toContain("4-desk consensus ready to inspect.");

    const packet = buildMorningPacketMarkdown(
      stubbedRows,
      null,
      "combined",
      FIXED_NOW,
      "us",
    );
    expect(packet).not.toContain("Ticker:**");
    expect(packet).not.toContain("Stock:**");
    expect(packet).not.toContain("Signal: BULLISH");
    expect(packet).toContain("CoWoS wafer capacity expands 35% in H2.");
  });
});

// ── Group 3: DailyActionQueuePanel (4 tests) ──────────────────────────────────

describe("DailyActionQueuePanel metadata-stub sanitization", () => {
  it("9. Step 2 skips lead Ticker:** NVDA and **Ticker:** MSFT stubs to surface clean sibling one_line in DOM", () => {
    const cards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.92,
        one_line: "Ticker:** NVDA",
        key_catalyst: "Lower-priority catalyst.",
      }),
      makeCard("NVDA", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.89,
        one_line: "**Ticker:** MSFT",
      }),
      makeCard("NVDA", 3, "BULLISH", {
        conviction: 4,
        confidence: 0.87,
        one_line: "Hyperscaler GB200 rack orders anchor 2H revenue upside [SOURCE: Reuters].",
      }),
    ];

    const top = selectTopActionableSetup(cards, "us");
    expect(top.thesisPreview).toBe(
      "Hyperscaler GB200 rack orders anchor 2H revenue upside.",
    );

    render(
      <DailyActionQueuePanel cards={cards} activeMarket="us" now={FIXED_NOW} />,
    );

    const step2 = screen.getByTestId("action-queue-step-2");
    expect(step2.textContent).toContain(
      "Hyperscaler GB200 rack orders anchor 2H revenue upside.",
    );
    expect(step2.textContent).not.toContain("Ticker:**");
    expect(step2.textContent).not.toContain("Ticker: NVDA");
    expect(step2.textContent).not.toContain("Ticker: MSFT");
  });

  it("10. Step 2 falls back to key_catalyst when all desk one_lines are stubs, and to default copy when catalysts are stubs", () => {
    const catalystFallbackCards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.9,
        one_line: "Ticker:** NVDA",
        key_catalyst: "Foundry advanced packaging capacity jumps 40% YoY.",
      }),
      makeCard("NVDA", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.88,
        one_line: "Signal: BULLISH",
        key_catalyst: "Secondary backlog watchpoint.",
      }),
    ];

    const { rerender } = render(
      <DailyActionQueuePanel
        cards={catalystFallbackCards}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const step2 = screen.getByTestId("action-queue-step-2");
    expect(step2.textContent).toContain(
      "Foundry advanced packaging capacity jumps 40% YoY.",
    );
    expect(step2.textContent).not.toContain("Ticker:");
    expect(step2.textContent).not.toContain("Signal: BULLISH");

    const allStubCards: SignalCard[] = [
      makeCard("MSFT", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.9,
        one_line: "**Ticker:** MSFT",
        key_catalyst: "Signal: BULLISH",
      }),
      makeCard("MSFT", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.88,
        one_line: "Ticker:** NVDA",
        key_catalyst: "**Stock:** 0700.HK",
      }),
    ];

    rerender(
      <DailyActionQueuePanel
        cards={allStubCards}
        activeMarket="us"
        now={FIXED_NOW}
      />,
    );

    const step2Fallback = screen.getByTestId("action-queue-step-2");
    expect(step2Fallback.textContent).toContain(
      "4-analyst consensus read ready.",
    );
    expect(step2Fallback.textContent).not.toContain("Ticker:");
    expect(step2Fallback.textContent).not.toContain("Stock:");
    expect(step2Fallback.textContent).not.toContain("Signal: BULLISH");
  });

  it("11. sanitizes HKEX 0700.HK **Stock:** 0700.HK stub and preserves clean HKEX thesis verbatim in Step 2", () => {
    const stubHkCards: SignalCard[] = [
      makeCard("0700.HK", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.91,
        one_line: "**Stock:** 0700.HK",
        key_catalyst: "Evergreen gaming franchises and AI ad ranking lift operating margins.",
      }),
      makeCard("0700.HK", 2, "BULLISH", {
        conviction: 5,
        confidence: 0.9,
        one_line: "Signal: BULLISH",
      }),
    ];

    const { rerender } = render(
      <DailyActionQueuePanel
        cards={stubHkCards}
        activeMarket="hk"
        now={FIXED_NOW}
      />,
    );

    const step2 = screen.getByTestId("action-queue-step-2");
    expect(step2.textContent).toContain(
      "Evergreen gaming franchises and AI ad ranking lift operating margins.",
    );
    expect(step2.textContent).not.toContain("Stock:");
    expect(step2.textContent).not.toContain("Signal: BULLISH");

    const cleanHkCards: SignalCard[] = [
      makeCard("0700.HK", 1, "BULLISH", {
        conviction: 5,
        confidence: 0.92,
        one_line: "騰訊雲端AI變現加速，廣告毛利率持續擴張。",
      }),
      makeCard("0700.HK", 2, "BULLISH", {
        conviction: 4,
        confidence: 0.9,
        one_line: "Video Accounts monetization expands share.",
      }),
    ];

    rerender(
      <DailyActionQueuePanel
        cards={cleanHkCards}
        activeMarket="hk"
        now={FIXED_NOW}
      />,
    );

    expect(screen.getByTestId("action-queue-step-2").textContent).toContain(
      "騰訊雲端AI變現加速，廣告毛利率持續擴張。",
    );
  });

  it("12. buildDailyQueueSetupNoteSummary and buildStep2AskChatPrompt reject stubs and keep clean thesis text", () => {
    const stubSetup: TopSetupCandidate = {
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
      thesisPreview: "Ticker:** NVDA",
      isActionable: true,
      hasCards: true,
    };

    const stubNote = buildDailyQueueSetupNoteSummary(stubSetup, "08:15 HKT");
    expect(stubNote).toBe(
      "[Daily Queue · NVDA · 08:15 HKT] BULLISH · 89% evid (3/4 desks)",
    );
    expect(stubNote).not.toContain("Ticker:");

    for (const stub of [
      "Ticker:** NVDA",
      "**Ticker:** MSFT",
      "**Stock:** 0700.HK",
      "Signal: BULLISH",
    ]) {
      const prompt = buildStep2AskChatPrompt({
        ticker: "NVDA",
        consensusSignal: "BULLISH",
        thesisPreview: stub,
      });
      expect(prompt).not.toContain("Context:");
      expect(prompt).not.toContain("Ticker:");
      expect(prompt).not.toContain("Stock:");
      expect(prompt).not.toContain("Signal: BULLISH");
    }

    const cleanPrompt = buildStep2AskChatPrompt({
      ticker: "0700.HK",
      consensusSignal: "BULLISH",
      thesisPreview: "WeChat AI targeting expands ad take-rate.",
    });
    expect(cleanPrompt).toContain(
      "Context: WeChat AI targeting expands ad take-rate.",
    );
  });
});

// ── Group 4: SignalQuickInspectDrawer (3 tests) ───────────────────────────────

describe("SignalQuickInspectDrawer metadata-stub sanitization", () => {
  it("13. older DB card with stub one_line falls back to substantive analysis_text (even when ## THESIS opens with a stub line)", async () => {
    const legacyCard = makeCard("NVDA", 1, "BULLISH", {
      id: 901,
      one_line: "Ticker:** NVDA",
      key_catalyst: "Secondary catalyst fallback.",
      analysis_text: [
        "## THESIS",
        "**Ticker:** NVDA",
        "Blackwell rack deliveries sustain multi-quarter hyperscaler backlog [SOURCE: SEC 10-Q].",
        "",
        "## EVIDENCE",
        "Data center revenue expanded 42% YoY.",
      ].join("\n"),
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(legacyCard);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={901} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    expect(
      await within(drawer).findByText(
        "Blackwell rack deliveries sustain multi-quarter hyperscaler backlog.",
      ),
    ).toBeInTheDocument();
    expect(drawer.textContent).not.toContain("Ticker:**");
    expect(drawer.textContent).not.toContain("Ticker: NVDA");
  });

  it("14. older DB card with stub one_line and empty/stub analysis_text falls back to key_catalyst in drawer DOM and note summary", async () => {
    const stubOnlyCard = makeCard("MSFT", 2, "BULLISH", {
      id: 902,
      one_line: "**Ticker:** MSFT",
      analysis_text: "## THESIS\nSignal: BULLISH",
      key_catalyst:
        "Azure AI infrastructure utilization drives commercial bookings acceleration [SOURCE: 10-Q].",
    });
    vi.mocked(api.fetchSignalCard).mockResolvedValue(stubOnlyCard);

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={902} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const matches = await within(drawer).findAllByText(
      /Azure AI infrastructure utilization drives commercial bookings acceleration\./,
    );
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(drawer.textContent).not.toContain("Ticker:**");
    expect(drawer.textContent).not.toContain("Signal: BULLISH");

    const noteSummary = buildSignalInspectNoteSummary(stubOnlyCard, null);
    expect(noteSummary).toBe(
      "[Signal · BULLISH · 4/5] Azure AI infrastructure utilization drives commercial bookings acceleration.",
    );
    expect(noteSummary).not.toContain("Ticker:");
    expect(noteSummary).not.toContain("Signal: BULLISH");
  });

  it("15. sanitizes HKEX 0700.HK **Stock:** 0700.HK stub and renders clean HKEX thesis verbatim in drawer DOM", async () => {
    const hkStubCard = makeCard("0700.HK", 1, "BULLISH", {
      id: 903,
      one_line: "**Stock:** 0700.HK",
      analysis_text: "",
      key_catalyst: "微信小遊戲與視頻號廣告帶動毛利率擴張。",
    });
    const hkCleanCard = makeCard("0700.HK", 2, "BULLISH", {
      id: 904,
      one_line: "WeChat AI ad ranking lifts marketing margins into Q4.",
      analysis_text:
        "## THESIS\nWeChat AI ad ranking lifts marketing margins into Q4.",
    });

    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) =>
      id === 903 ? hkStubCard : hkCleanCard,
    );

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={903} onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const fallbackMatches = await within(drawer).findAllByText(
      "微信小遊戲與視頻號廣告帶動毛利率擴張。",
    );
    expect(fallbackMatches.length).toBeGreaterThanOrEqual(1);
    expect(drawer.textContent).not.toContain("Stock:");

    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={904} onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );

    expect(
      await within(drawer).findByText(
        "WeChat AI ad ranking lifts marketing margins into Q4.",
      ),
    ).toBeInTheDocument();
  });
});

// ── Group 5: HouseVerdictInspectDrawer (3 tests) ──────────────────────────────

describe("HouseVerdictInspectDrawer metadata-stub sanitization", () => {
  it("16. specialist evidence rows reject all 4 metadata stubs and fall back to key_catalyst without leaking stubs", async () => {
    const verdict: ChiefVerdictWithSnapshot = {
      ticker: "NVDA",
      action: "BUY",
      conviction: 4,
      deciding_reason:
        "Hyperscaler rack demand and CoWoS expansion outweigh export noise.",
      summary: "Three of four desks align constructively on AI compute demand.",
      agreement: "mixed",
      dissent: "Risk desk monitors sovereign export licensing timing.",
      risk_assessment: "Multi-quarter backlog limits near-term downside.",
      analysts: [],
      analyst_snapshot: [
        {
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          signal: "BULLISH",
          conviction: 5,
          one_line: "Ticker:** NVDA",
          key_catalyst: "CoWoS-L utilization hits 98% across Tier-1 packaging lines.",
        },
        {
          agent_id: 2,
          agent_name: "Value Analyst",
          signal: "BULLISH",
          conviction: 4,
          one_line: "**Ticker:** MSFT",
          key_catalyst: "Forward earnings revisions keep valuation grounded.",
        },
        {
          agent_id: 3,
          agent_name: "Momentum Analyst",
          signal: "BULLISH",
          conviction: 4,
          one_line: "Signal: BULLISH",
        },
        {
          agent_id: 4,
          agent_name: "Risk Analyst",
          signal: "BEARISH",
          conviction: 2,
          one_line: "**Stock:** 0700.HK",
          key_catalyst: "Export licensing review remains an overhang.",
        },
      ],
      generated_at: "2026-12-25T00:10:00Z",
    };

    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(verdict);

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={42} onClose={vi.fn()} />,
    );

    const snapshot = await screen.findByTestId("house-verdict-analyst-snapshot");
    expect(snapshot.textContent).toContain(
      "CoWoS-L utilization hits 98% across Tier-1 packaging lines.",
    );
    expect(snapshot.textContent).toContain(
      "Forward earnings revisions keep valuation grounded.",
    );
    expect(snapshot.textContent).toContain(
      "Export licensing review remains an overhang.",
    );
    expect(snapshot.textContent).not.toContain("Ticker:**");
    expect(snapshot.textContent).not.toContain("Ticker: NVDA");
    expect(snapshot.textContent).not.toContain("Ticker: MSFT");
    expect(snapshot.textContent).not.toContain("Stock:**");
    expect(snapshot.textContent).not.toContain("Signal: BULLISH");
  });

  it("17. buildHouseVerdictAuditMarkdown and buildHouseVerdictNoteSummary sanitize stubbed specialist rows and deciding_reason", () => {
    const verdict: ChiefVerdictWithSnapshot = {
      ticker: "NVDA",
      action: "BUY",
      conviction: 4,
      deciding_reason: "Ticker:** NVDA",
      summary: "Weighted synthesis confirms datacenter leadership through FY27.",
      agreement: "aligned",
      dissent: "",
      risk_assessment: "",
      analysts: [],
      analyst_snapshot: [
        {
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          signal: "BULLISH",
          conviction: 5,
          one_line: "Ticker:** NVDA",
          key_catalyst: "Packaging checks confirm Q4 upside.",
        },
        {
          agent_id: 2,
          agent_name: "Momentum Analyst",
          signal: "BULLISH",
          conviction: 4,
          one_line: "Signal: BULLISH",
        },
      ],
      generated_at: "2026-12-25T00:10:00Z",
    };

    const md = buildHouseVerdictAuditMarkdown(verdict, null, "NVDA");
    expect(md).not.toContain("Ticker:**");
    expect(md).not.toContain("Ticker: NVDA");
    expect(md).not.toContain("Signal: BULLISH");
    expect(md).toContain("Packaging checks confirm Q4 upside.");
    expect(md).toContain("_No deciding factor recorded on this house verdict._");

    const note = buildHouseVerdictNoteSummary(verdict, null);
    expect(note).toBe(
      "[House Call · BUY · 4/5] Weighted synthesis confirms datacenter leadership through FY27.",
    );
    expect(note).not.toContain("Ticker:");
  });

  it("18. preserves normal clean specialist one_line theses verbatim including HKEX 0700.HK bilingual text", async () => {
    const hkVerdict: ChiefVerdictWithSnapshot = {
      ticker: "0700.HK",
      action: "BUY",
      conviction: 4,
      deciding_reason: "WeChat AI monetization accelerates high-margin ad growth.",
      summary: "HKEX desks align on improving operating leverage.",
      agreement: "aligned",
      dissent: "",
      risk_assessment: "Regulatory policy pacing remains a watch item.",
      analysts: [
        {
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          signal: "BULLISH",
          conviction: 5,
          one_line: "騰訊雲端AI推論需求帶動毛利率穩健擴張。",
        },
        {
          agent_id: 2,
          agent_name: "Value Analyst",
          signal: "BULLISH",
          conviction: 4,
          one_line: "Free cash flow yield and buybacks anchor downside support.",
        },
      ],
      generated_at: "2026-12-25T00:10:00Z",
    };

    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(hkVerdict);

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="0700.HK" onClose={vi.fn()} />,
    );

    const snapshot = await screen.findByTestId("house-verdict-analyst-snapshot");
    expect(snapshot.textContent).toContain("騰訊雲端AI推論需求帶動毛利率穩健擴張。");
    expect(snapshot.textContent).toContain(
      "Free cash flow yield and buybacks anchor downside support.",
    );
  });
});

// ── Group 6: Global Sweep Wiring & Guardrails (2 tests) ───────────────────────

const SWEPT_COMPONENT_FILES = [
  "src/components/AnalystDebateStrip.tsx",
  "src/components/CommuteBriefPanel.tsx",
  "src/components/DailyActionQueuePanel.tsx",
  "src/components/SignalQuickInspectDrawer.tsx",
  "src/components/HouseVerdictInspectDrawer.tsx",
] as const;

describe("Global sweep wiring & strict craft guardrails", () => {
  it("19. all 5 components import and invoke sanitizeThesisPreview from @/lib/citations", () => {
    for (const rel of SWEPT_COMPONENT_FILES) {
      const source = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(
        source,
        `${rel} must import sanitizeThesisPreview from @/lib/citations`,
      ).toMatch(/import\s*\{[^}]*\bsanitizeThesisPreview\b[^}]*\}\s*from\s*["']@\/lib\/citations["']/);
      expect(
        source,
        `${rel} must invoke sanitizeThesisPreview(`,
      ).toContain("sanitizeThesisPreview(");
    }
  });

  it("20. enforces zero .al-glass, zero backdrop-blur, zero private paths, and zero nested interactive controls across all 5 components", async () => {
    const privatePathRe = new RegExp(
      `[A-Z]:\\\\${"Users"}\\\\|/${"Users"}/|/${"home"}/`,
      "i",
    );

    for (const rel of SWEPT_COMPONENT_FILES) {
      const source = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(source, `${rel} must not contain al-glass`).not.toMatch(/\bal-glass\b/);
      expect(source, `${rel} must not contain backdrop-blur`).not.toMatch(/backdrop-blur/);
      expect(source, `${rel} must not contain private paths`).not.toMatch(privatePathRe);
    }

    // Verify rendered DOM across Debate Strip, Commute Brief, and Daily Action Queue has zero nested interactive controls
    const sampleCards = [
      makeCard("NVDA", 1, "BULLISH", {
        conviction: 5,
        one_line: "Blackwell rack deliveries sustain datacenter growth.",
      }),
      makeCard("NVDA", 2, "BEARISH", {
        conviction: 3,
        one_line: "Export controls cap near-term upside.",
      }),
    ];

    let renderedContainer!: HTMLElement;
    await act(async () => {
      const view = render(
        <>
          <AnalystDebateStrip
            ticker="NVDA"
            agreement="split"
            analysts={[
              {
                agent_id: 1,
                agent_name: "Supply Chain Analyst",
                signal: "BULLISH",
                conviction: 5,
                one_line: "Blackwell rack deliveries sustain datacenter growth.",
                card_id: 1,
              },
              {
                agent_id: 2,
                agent_name: "Risk Analyst",
                signal: "BEARISH",
                conviction: 3,
                one_line: "Export controls cap near-term upside.",
                card_id: 2,
              },
            ]}
          />
          <CommuteBriefPanel cards={sampleCards} activeMarket="us" now={FIXED_NOW} />
          <DailyActionQueuePanel cards={sampleCards} activeMarket="us" now={FIXED_NOW} />
        </>,
      );
      renderedContainer = view.container;
    });

    expect(renderedContainer.querySelectorAll("[class*='al-glass']")).toHaveLength(0);
    expect(renderedContainer.querySelectorAll("[class*='backdrop-blur']")).toHaveLength(0);
    expect(
      renderedContainer.querySelectorAll("a a, a button, button a, button button"),
    ).toHaveLength(0);
  });
});
