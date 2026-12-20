/**
 * Unit tests for Cycle 9B:
 * - Cross-Market Morning Brief Executive Digest on `/` (`src/app/page.tsx`):
 *   1. Strongest Consensus Call (cross-market deterministic selection + market switch on click)
 *   2. Highest Debate Tension (Bull vs Bear split bar + ratio + desk link)
 *   3. Cross-Market Breadth Pulse (live US vs HKEX counts + instant 1-click market switch)
 * - Home Live Market Pulse tiles: Open Desk + One-Click Compare (`?ticker=...&compare=...`)
 */

import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import type { PerformanceReport } from "@/lib/api";
import type { Signal, SignalCard } from "@/types/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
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

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchPerformance: vi.fn(),
}));

function renderHomePage(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

let nextCardId = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} near-term demand catalyst.`,
    key_risk: `${ticker} margin compression risk.`,
    confidence: 0.85,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-06-15T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function makePerformance(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 12,
      scored: 10,
      pending: 2,
      correct: 7,
      directional_scored: 8,
      directional_correct: 6,
    },
    hit_rate: 0.7,
    directional_hit_rate: 0.75,
    wilson_low: 0.41,
    wilson_high: 0.93,
    p_value_vs_coin: 0.28,
    significant: false,
    avg_followed_return_pct: 2.1,
    median_followed_return_pct: 1.6,
    avg_excess_followed_pct: 1.25,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.52,
      momentum: 0.5,
      benchmark_avg_pct: 0.85,
    },
    brier_score: 0.18,
    information_coefficient: 0.14,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -2.1,
    sharpe: 1.3,
    turnover: 10,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

function buildCrossMarketCards(): SignalCard[] {
  return [
    // NVDA (US): 2 Bull, 1 Neutral, 1 Bear -> BULLISH (minor tension: min=1)
    makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
    makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.8 }),

    // MSFT (US): 3 Bull, 1 Neutral, 0 Bear -> BULLISH (avg conv 3.3)
    makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.84 }),
    makeCard("MSFT", 2, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
    makeCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),

    // LLY (US): 2 Bull, 0 Neutral, 2 Bear -> NEUTRAL (sharpest clash: 2 Bull vs 2 Bear)
    makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("LLY", 2, "BULLISH", 3, { confidence: 0.84 }),
    makeCard("LLY", 3, "BEARISH", 4, { confidence: 0.84 }),
    makeCard("LLY", 4, "BEARISH", 3, { confidence: 0.82 }),

    // 0700.HK (HKEX): 3 Bull, 1 Neutral, 0 Bear -> BULLISH (avg conv 3.8 -> strongest consensus)
    makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.9 }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.82 }),

    // 9988.HK (HKEX): 1 Bull, 1 Neutral, 2 Bear -> BEARISH
    makeCard("9988.HK", 1, "BEARISH", 4, { confidence: 0.82 }),
    makeCard("9988.HK", 2, "BEARISH", 3, { confidence: 0.8 }),
    makeCard("9988.HK", 3, "NEUTRAL", 2, { confidence: 0.78 }),
    makeCard("9988.HK", 4, "BULLISH", 3, { confidence: 0.78 }),

    // 1299.HK (HKEX): 2 Bull, 2 Neutral, 0 Bear -> BULLISH
    makeCard("1299.HK", 1, "BULLISH", 3, { confidence: 0.8 }),
    makeCard("1299.HK", 2, "BULLISH", 3, { confidence: 0.8 }),
    makeCard("1299.HK", 3, "NEUTRAL", 3, { confidence: 0.78 }),
    makeCard("1299.HK", 4, "NEUTRAL", 3, { confidence: 0.76 }),
  ];
}

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  mockPush.mockReset();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("HomePage Cross-Market Morning Brief Executive Digest", () => {
  it("renders Strongest Consensus, Highest Debate Tension, Cross-Market Breadth, and switches markets cleanly", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      const api = await import("@/lib/api");
      const allCards = buildCrossMarketCards();

      vi.mocked(api.fetchSignals).mockResolvedValue({
        items: allCards,
        total: allCards.length,
        page: 1,
        page_size: 80,
      });
      vi.mocked(api.fetchLatestSignal).mockResolvedValue(allCards[0]);
      vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

      const { default: HomePage } = await import("@/app/page");
      renderHomePage(<HomePage />);

      // Verify cross-market signal query fetches without market filter so US + HKEX breadth are instant
      await waitFor(() => {
        expect(api.fetchSignals).toHaveBeenCalledWith({
          page: 1,
          page_size: 80,
        });
      });

      const digest = await screen.findByRole("region", {
        name: /cross-market executive digest/i,
      });
      expect(digest).toBeInTheDocument();

      // 3-card responsive grid
      const digestGrid = digest.querySelector(".md\\:grid-cols-3");
      expect(digestGrid).not.toBeNull();
      expect(digestGrid?.className).toContain("grid-cols-1");

      // Card 1: Strongest Consensus Call (0700.HK Tencent 騰訊 · 3/4 Bullish · 3.8/5 conv)
      const consensusLink = within(digest).getByRole("link", {
        name: /strongest consensus call: 0700\.HK 3\/4 Bullish/i,
      });
      expect(consensusLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
      expect(consensusLink).toHaveTextContent("0700.HK");
      expect(consensusLink).toHaveTextContent("Tencent 騰訊");
      expect(consensusLink).toHaveTextContent("BULLISH");
      expect(consensusLink).toHaveTextContent("3/4 Bullish");
      expect(consensusLink).toHaveTextContent("3.8/5 conv");

      // Card 2: Highest Debate Tension (LLY Eli Lilly · 2 Bull vs 2 Bear · Split Debate)
      const tensionLink = within(digest).getByRole("link", {
        name: /highest debate tension: LLY 2 Bull vs 2 Bear/i,
      });
      expect(tensionLink).toHaveAttribute("href", "/tickers?ticker=LLY");
      expect(tensionLink).toHaveTextContent("LLY");
      expect(tensionLink).toHaveTextContent("Eli Lilly");
      expect(tensionLink).toHaveTextContent("Split Debate");
      expect(tensionLink).toHaveTextContent("2 Bull vs 2 Bear");
      expect(
        within(tensionLink).getByRole("img", {
          name: /bull versus bear debate bar: 2 bullish versus 2 bearish/i,
        }),
      ).toBeInTheDocument();

      // Card 3: Cross-Market Breadth Pulse showing BOTH US and HKEX counts
      expect(within(digest).getByText("US · 2/3 Bullish")).toBeInTheDocument();
      expect(
        within(digest).getByText("HKEX · 2/3 Bullish"),
      ).toBeInTheDocument();

      // US Pulse Strip active initially with Compare links (?ticker=...&compare=...)
      const usPulseSection = screen.getByRole("region", {
        name: /live market pulse for us/i,
      });
      expect(
        within(usPulseSection).getByRole("link", {
          name: "Compare NVDA with MSFT",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=MSFT");
      expect(
        within(usPulseSection).getByRole("link", {
          name: "Compare MSFT with LLY",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=MSFT&compare=LLY");
      expect(
        within(usPulseSection).getByRole("link", {
          name: "Compare LLY with NVDA",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=LLY&compare=NVDA");
      expect(
        within(usPulseSection).getByRole("link", {
          name: "Open Desk for NVDA",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=NVDA");

      // Click "Switch to HK →" inside Cross-Market Breadth card
      const switchToHkBtn = within(digest).getByRole("button", {
        name: "Switch to HK →",
      });
      fireEvent.click(switchToHkBtn);

      // Market switches cleanly to HKEX without losing digest breadth
      await waitFor(() => {
        expect(
          within(digest).getByRole("button", { name: "Switch to US →" }),
        ).toBeInTheDocument();
      });
      expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");

      const hkPulseSection = screen.getByRole("region", {
        name: /live market pulse for hkex/i,
      });
      expect(
        within(hkPulseSection).getByRole("link", {
          name: "Compare 0700.HK with 9988.HK",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=0700.HK&compare=9988.HK");
      expect(
        within(hkPulseSection).getByRole("link", {
          name: "Compare 9988.HK with 1299.HK",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=9988.HK&compare=1299.HK");
      expect(
        within(hkPulseSection).getByRole("link", {
          name: "Compare 1299.HK with 0700.HK",
        }),
      ).toHaveAttribute("href", "/tickers?ticker=1299.HK&compare=0700.HK");

      // Switch back to US cleanly
      fireEvent.click(
        within(digest).getByRole("button", { name: "Switch to US →" }),
      );
      await waitFor(() => {
        expect(
          within(digest).getByRole("button", { name: "Switch to HK →" }),
        ).toBeInTheDocument();
      });

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("selects MSFT (3/4 Bullish), falls back to cross-market Compare peer when 1 ticker is covered, and handles zero-split state", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      // Only 1 US ticker (MSFT): 3 Bull, 1 Neutral, 0 Bear -> 3/4 Bullish, 3.3/5 conv
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("MSFT", 2, "BULLISH", 3, { confidence: 0.84 }),
      makeCard("MSFT", 3, "BULLISH", 3, { confidence: 0.82 }),
      makeCard("MSFT", 4, "NEUTRAL", 3, { confidence: 0.8 }),
      // HKEX ticker with weaker 2/4 Bullish consensus and no bearish desk
      makeCard("0700.HK", 1, "BULLISH", 3, { confidence: 0.8 }),
      makeCard("0700.HK", 2, "BULLISH", 3, { confidence: 0.8 }),
      makeCard("0700.HK", 3, "NEUTRAL", 2, { confidence: 0.78 }),
      makeCard("0700.HK", 4, "NEUTRAL", 2, { confidence: 0.76 }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(cards[0]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);

    const digest = await screen.findByRole("region", {
      name: /cross-market executive digest/i,
    });

    // MSFT wins Strongest Consensus Call (3/4 Bullish · 3.3/5 conv)
    const consensusLink = within(digest).getByRole("link", {
      name: /strongest consensus call: MSFT 3\/4 Bullish/i,
    });
    expect(consensusLink).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(consensusLink).toHaveTextContent("Microsoft");
    expect(consensusLink).toHaveTextContent("3/4 Bullish");
    expect(consensusLink).toHaveTextContent("3.3/5 conv");

    // No ticker has simultaneous Bull & Bear desks -> calm aligned fallback
    expect(within(digest).getByText("No Bull vs Bear split")).toBeInTheDocument();

    // Both markets show 1/1 Bullish
    expect(within(digest).getByText("US · 1/1 Bullish")).toBeInTheDocument();
    expect(within(digest).getByText("HKEX · 1/1 Bullish")).toBeInTheDocument();

    // Single US Pulse Tile Compare link falls back to cross-market flagship 0700.HK
    const usPulseSection = screen.getByRole("region", {
      name: /live market pulse for us/i,
    });
    expect(
      within(usPulseSection).getByRole("link", {
        name: "Compare MSFT with 0700.HK",
      }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT&compare=0700.HK");
  });

  it("switches market context when clicking a cross-market Executive Digest ticker link", async () => {
    const api = await import("@/lib/api");
    const allCards = buildCrossMarketCards();

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: allCards,
      total: allCards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(allCards[0]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { default: HomePage } = await import("@/app/page");
    renderHomePage(<HomePage />);

    const digest = await screen.findByRole("region", {
      name: /cross-market executive digest/i,
    });

    // Initially on US market; Strongest Consensus is HKEX ticker 0700.HK
    expect(
      within(digest).getByRole("button", { name: "Switch to HK →" }),
    ).toBeInTheDocument();

    const consensusLink = within(digest).getByRole("link", {
      name: /strongest consensus call: 0700\.HK 3\/4 Bullish/i,
    });
    fireEvent.click(consensusLink);

    await waitFor(() => {
      expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");
      expect(
        within(digest).getByRole("button", { name: "Switch to US →" }),
      ).toBeInTheDocument();
    });
  });
});
