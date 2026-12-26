import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  THESIS_DRIFT_CHANGE_EVENT,
  THESIS_DRIFT_STORAGE_KEY,
  clearLastSeenSnapshots,
  computeTickerVisitDeltas,
  readLastSeenSnapshots,
  saveLastSeenSnapshots,
  type TickerVisitSnapshot,
} from "@/lib/thesis-drift-store";
import {
  CommuteBriefPanel,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
} from "@/components/CommuteBriefPanel";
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
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  createBatch: vi.fn(),
}));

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
    run_id: `run-drift-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} upcoming demand watchpoint.`,
    key_risk: `${ticker} downside risk.`,
    confidence: 0.85,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-23T00:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function makeSnapshot(
  ticker: string,
  overrides: Partial<TickerVisitSnapshot> = {},
): TickerVisitSnapshot {
  return {
    ticker,
    signal: "BULLISH",
    evidencePct: 84,
    spot: 190,
    daysToEarnings: 25,
    seenAt: "2026-12-22T00:15:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
});

afterEach(() => {
  cleanup();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  vi.clearAllMocks();
});

describe("thesis-drift-store pure diff engine & persistence", () => {
  it("flags signal flips, >=3% evidence delta, >=2.0% spot delta, and earnings entering <=14d window", () => {
    const previousMap: Record<string, TickerVisitSnapshot> = {
      NVDA: makeSnapshot("NVDA", {
        signal: "BULLISH",
        evidencePct: 84,
        spot: 190,
        daysToEarnings: 22,
      }),
      MSFT: makeSnapshot("MSFT", {
        signal: "BULLISH",
        evidencePct: 78,
        spot: 400,
        daysToEarnings: 30,
      }),
      "0700.HK": makeSnapshot("0700.HK", {
        signal: "NEUTRAL",
        evidencePct: 80,
        spot: 100,
        daysToEarnings: 15,
      }),
      LLY: makeSnapshot("LLY", {
        signal: "BULLISH",
        evidencePct: 82,
        spot: 10.0, // IEEE-754 +2.0% boundary check (10.0 -> 10.2)
        daysToEarnings: null,
      }),
    };

    const currentSnapshots: TickerVisitSnapshot[] = [
      // Signal flip only
      makeSnapshot("NVDA", {
        signal: "NEUTRAL",
        evidencePct: 84,
        spot: 191, // +0.5% sub-threshold
        daysToEarnings: 21,
      }),
      // Evidence >= +3% AND spot <= -2.0%
      makeSnapshot("MSFT", {
        signal: "BULLISH",
        evidencePct: 84, // +6%
        spot: 388.8, // -2.8%
        daysToEarnings: 29,
      }),
      // Earnings entered <= 14d window (15 -> 14) + negative evidence delta (-3% exact boundary)
      makeSnapshot("0700.HK", {
        signal: "NEUTRAL",
        evidencePct: 77, // -3%
        spot: 100.5, // +0.5% ignored
        daysToEarnings: 14,
      }),
      // IEEE-754 exact +2.0% boundary (10.0 -> 10.2) + null -> 0d earnings today
      makeSnapshot("LLY", {
        signal: "BULLISH",
        evidencePct: 82,
        spot: 10.2,
        daysToEarnings: 0,
      }),
    ];

    const deltas = computeTickerVisitDeltas(currentSnapshots, previousMap);
    expect(deltas.size).toBe(4);

    const nvda = deltas.get("NVDA");
    expect(nvda).toEqual({
      ticker: "NVDA",
      signalFlipped: true,
      prevSignal: "BULLISH",
      nextSignal: "NEUTRAL",
      evidenceDeltaPct: null,
      spotDeltaPct: null,
      earningsEnteredWindow: false,
      chips: ["BULLISH → NEUTRAL"],
      summary: "BULLISH → NEUTRAL",
    });

    const msft = deltas.get("MSFT");
    expect(msft).toEqual({
      ticker: "MSFT",
      signalFlipped: false,
      prevSignal: "BULLISH",
      nextSignal: "BULLISH",
      evidenceDeltaPct: 6,
      spotDeltaPct: -2.8,
      earningsEnteredWindow: false,
      chips: ["Evid +6%", "-2.8%"],
      summary: "Evid +6% · -2.8%",
    });

    const tencent = deltas.get("0700.HK");
    expect(tencent).toEqual({
      ticker: "0700.HK",
      signalFlipped: false,
      prevSignal: "NEUTRAL",
      nextSignal: "NEUTRAL",
      evidenceDeltaPct: -3,
      spotDeltaPct: null,
      earningsEnteredWindow: true,
      chips: ["Evid -3%", "Earn 14d"],
      summary: "Evid -3% · Earn 14d",
    });

    const lly = deltas.get("LLY");
    expect(lly).toEqual({
      ticker: "LLY",
      signalFlipped: false,
      prevSignal: "BULLISH",
      nextSignal: "BULLISH",
      evidenceDeltaPct: null,
      spotDeltaPct: 2,
      earningsEnteredWindow: true,
      chips: ["+2.0%", "Earn 0d"],
      summary: "+2.0% · Earn 0d",
    });
  });

  it("ignores sub-threshold noise, already-in-window earnings, missing baselines, and unseen tickers", () => {
    const previousMap: Record<string, TickerVisitSnapshot> = {
      NVDA: makeSnapshot("NVDA", {
        signal: "BULLISH",
        evidencePct: 84,
        spot: 100,
        daysToEarnings: 14, // already inside <=14d window
      }),
      AMD: makeSnapshot("AMD", {
        signal: "BEARISH",
        evidencePct: 75,
        spot: 150,
        daysToEarnings: 20,
      }),
      AAPL: makeSnapshot("AAPL", {
        signal: "NEUTRAL",
        evidencePct: null,
        spot: null,
        daysToEarnings: null,
      }),
    };

    const currentSnapshots: TickerVisitSnapshot[] = [
      // +2% evidence (<3), +1.9% spot (<2.0%), earnings 14 -> 10 (already in window)
      makeSnapshot("NVDA", {
        signal: "BULLISH",
        evidencePct: 86,
        spot: 101.9,
        daysToEarnings: 10,
      }),
      // -2% evidence (<3), -1.99% spot (<2.0%), earnings 20 -> 15 (still >14d)
      makeSnapshot("AMD", {
        signal: "BEARISH",
        evidencePct: 73,
        spot: 147.015,
        daysToEarnings: 15,
      }),
      // Nulls + negative past earnings days
      makeSnapshot("AAPL", {
        signal: "NEUTRAL",
        evidencePct: 80,
        spot: 220,
        daysToEarnings: -1,
      }),
      // Brand-new ticker not in previousMap -> zero fake diff
      makeSnapshot("9988.HK", {
        signal: "BEARISH",
        evidencePct: 90,
        spot: 88,
        daysToEarnings: 3,
      }),
    ];

    const deltas = computeTickerVisitDeltas(currentSnapshots, previousMap);
    expect(deltas.size).toBe(0);

    // Empty previousMap (brand-new visitor) always produces 0 diffs
    expect(computeTickerVisitDeltas(currentSnapshots, {}).size).toBe(0);
    expect(computeTickerVisitDeltas(currentSnapshots, null).size).toBe(0);
  });

  it("persists, reads, normalizes, dispatches change events, and clears snapshots safely in localStorage", () => {
    const eventSpy = vi.fn();
    window.addEventListener(THESIS_DRIFT_CHANGE_EVENT, eventSpy);

    try {
      expect(readLastSeenSnapshots()).toEqual({});

      saveLastSeenSnapshots({
        " nvda ": makeSnapshot("nvda", {
          signal: "BULLISH",
          evidencePct: 88,
          spot: 196.4,
          daysToEarnings: 12,
        }),
      });

      expect(eventSpy).toHaveBeenCalledTimes(1);
      const raw = window.localStorage.getItem(THESIS_DRIFT_STORAGE_KEY);
      expect(raw).toBeTruthy();

      const loaded = readLastSeenSnapshots();
      expect(Object.keys(loaded)).toEqual(["NVDA"]);
      expect(loaded.NVDA).toMatchObject({
        ticker: "NVDA",
        signal: "BULLISH",
        evidencePct: 88,
        spot: 196.4,
        daysToEarnings: 12,
      });

      clearLastSeenSnapshots();
      expect(eventSpy).toHaveBeenCalledTimes(2);
      expect(window.localStorage.getItem(THESIS_DRIFT_STORAGE_KEY)).toBeNull();
      expect(readLastSeenSnapshots()).toEqual({});

      // Corrupt JSON in localStorage falls back safely to empty object
      window.localStorage.setItem(THESIS_DRIFT_STORAGE_KEY, "{broken-json");
      expect(readLastSeenSnapshots()).toEqual({});
    } finally {
      window.removeEventListener(THESIS_DRIFT_CHANGE_EVENT, eventSpy);
    }
  });
});

describe("CommuteBriefPanel Thesis Drift integration", () => {
  it("auto-seeds baseline silently on first visit with zero fake diffs, then lights up diffs on the next visit", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766450000,
      count: 0,
      rows: [],
    });
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:15:00Z",
      items: [],
    });

    const firstVisitCards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
    ];

    const fixedNow = new Date("2026-12-22T00:15:00Z");
    const firstView = render(
      <CommuteBriefPanel
        cards={firstVisitCards}
        activeMarket="us"
        now={fixedNow}
      />,
    );

    // Zero fake diffs on first visit
    expect(screen.queryByTestId("commute-drift-banner")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-drift-badge-NVDA"),
    ).not.toBeInTheDocument();

    // Baseline was silently auto-seeded to localStorage
    await waitFor(() => {
      const seeded = readLastSeenSnapshots();
      expect(seeded.NVDA).toBeDefined();
      expect(seeded.NVDA.signal).toBe("BULLISH");
      expect(seeded.NVDA.evidencePct).toBe(87);
    });

    firstView.unmount();

    // Second visit: NVDA flipped to NEUTRAL and evidence dropped from 87% -> 79% (-8%)
    const secondVisitCards: SignalCard[] = [
      makeCard("NVDA", 1, "NEUTRAL", 3, { confidence: 0.8 }),
      makeCard("NVDA", 2, "NEUTRAL", 3, { confidence: 0.78 }),
    ];

    render(
      <CommuteBriefPanel
        cards={secondVisitCards}
        activeMarket="us"
        now={new Date("2026-12-23T00:15:00Z")}
      />,
    );

    const banner = await screen.findByTestId("commute-drift-banner");
    expect(banner).toHaveTextContent("Changed since last visit (1)");
    expect(within(banner).getByText("NVDA")).toBeInTheDocument();

    const badge = screen.getByTestId("commute-drift-badge-NVDA");
    expect(badge).toHaveTextContent("Δ BULLISH → NEUTRAL · Evid -8%");
  });

  it("renders conditional drift banner below readiness strip + compact row badges, respects market scope, and clears cleanly on Mark Seen", async () => {
    const api = await import("@/lib/api");

    // Pre-seed prior visit baseline in localStorage
    saveLastSeenSnapshots({
      NVDA: makeSnapshot("NVDA", {
        signal: "BULLISH",
        evidencePct: 86,
        spot: 195.0,
        daysToEarnings: 24,
      }),
      "0700.HK": makeSnapshot("0700.HK", {
        signal: "BULLISH",
        evidencePct: 80,
        spot: 400.0,
        daysToEarnings: 18,
      }),
      MSFT: makeSnapshot("MSFT", {
        signal: "BULLISH",
        evidencePct: 84,
        spot: 425.0,
        daysToEarnings: 35,
      }),
    });

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) =>
      market === "hk"
        ? {
            market: { id: "hk", name: "Hong Kong (HKEX)", currency: "HKD" },
            scanned_at: 1766450000,
            count: 1,
            rows: [
              {
                ticker: "0700.HK",
                sectors: ["internet"],
                price: 388.8, // -2.8% vs 400.0
                change_1d_pct: -2.8,
                change_1w_pct: -1.4,
                volume: 18_000_000,
                error: null,
              },
            ],
          }
        : {
            market: { id: "us", name: "US Equities", currency: "USD" },
            scanned_at: 1766450000,
            count: 2,
            rows: [
              {
                ticker: "NVDA",
                sectors: ["ai"],
                price: 196.0, // +0.5% sub-threshold
                change_1d_pct: 0.5,
                change_1w_pct: 1.2,
                volume: 42_000_000,
                error: null,
              },
              {
                ticker: "MSFT",
                sectors: ["ai"],
                price: 427.0, // +0.5% sub-threshold
                change_1d_pct: 0.5,
                change_1w_pct: 1.0,
                volume: 20_000_000,
                error: null,
              },
            ],
          },
    );

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:15:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2026-12-28",
          days_to_earnings: 5, // entered <=14d window from 18d
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });

    const cards: SignalCard[] = [
      // NVDA: signal flipped BULLISH -> NEUTRAL (evidence stays 86%)
      makeCard("NVDA", 1, "NEUTRAL", 3, { confidence: 0.86 }),
      makeCard("NVDA", 2, "NEUTRAL", 3, { confidence: 0.86 }),
      // 0700.HK: signal stays BULLISH, evidence 80% -> 86% (+6%), spot 400 -> 388.8 (-2.8%), earnings 18 -> 5d
      makeCard("0700.HK", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.86 }),
      // MSFT: unchanged signal, sub-threshold evidence (84% -> 85%) & spot (+0.5%) -> NO drift
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.85 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.85 }),
    ];

    const fixedNow = new Date("2026-12-23T00:15:00Z");
    const view = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" now={fixedNow} />,
    );

    // Wait for quotes & catalysts to resolve so 0700.HK full delta is populated
    await screen.findByTestId("commute-catalyst-chip-0700.HK");
    await screen.findByTestId("commute-move-1d-0700.HK");

    const readinessStrip = screen.getByTestId("commute-readiness-strip");
    const driftBanner = screen.getByTestId("commute-drift-banner");

    // Banner sits directly after readiness strip in DOM order, is print-hidden, and uses zero al-glass
    expect(
      Boolean(
        readinessStrip.compareDocumentPosition(driftBanner) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(driftBanner).toHaveClass("al-print-hide");
    expect(driftBanner).toHaveClass("print:hidden");
    expect(driftBanner).not.toHaveClass("al-glass");

    // Banner displays count & ticker chips for both changed rows
    expect(driftBanner).toHaveTextContent("Changed since last visit (2)");
    expect(
      within(driftBanner).getByTestId("commute-drift-chip-NVDA"),
    ).toHaveTextContent("NVDA");
    expect(
      within(driftBanner).getByTestId("commute-drift-chip-0700.HK"),
    ).toHaveTextContent("0700.HK");
    expect(
      within(driftBanner).queryByTestId("commute-drift-chip-MSFT"),
    ).not.toBeInTheDocument();

    // Row badges render on changed rows only, with truncate + max-w-full
    const nvdaBadge = screen.getByTestId("commute-drift-badge-NVDA");
    expect(nvdaBadge).toHaveTextContent("Δ BULLISH → NEUTRAL");
    expect(nvdaBadge).toHaveClass("max-w-full");
    expect(nvdaBadge).toHaveClass("truncate");

    const tencentBadge = screen.getByTestId("commute-drift-badge-0700.HK");
    expect(tencentBadge).toHaveTextContent("Δ Evid +6% · -2.8% · Earn 5d");
    expect(tencentBadge).toHaveClass("max-w-full");
    expect(tencentBadge).toHaveClass("truncate");

    expect(
      screen.queryByTestId("commute-drift-badge-MSFT"),
    ).not.toBeInTheDocument();

    // Prior localStorage baseline remains untouched until Mark Seen is clicked
    expect(readLastSeenSnapshots().NVDA.signal).toBe("BULLISH");

    // Switching scope to US Only updates banner count to (1) and hides 0700.HK chip
    fireEvent.click(screen.getByTestId("commute-scope-active"));
    expect(screen.getByTestId("commute-drift-banner")).toHaveTextContent(
      "Changed since last visit (1)",
    );
    expect(
      within(screen.getByTestId("commute-drift-banner")).getByTestId(
        "commute-drift-chip-NVDA",
      ),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId("commute-drift-banner")).queryByTestId(
        "commute-drift-chip-0700.HK",
      ),
    ).not.toBeInTheDocument();

    // Return to US + HKEX combined scope and click 1-click Mark Seen
    fireEvent.click(screen.getByTestId("commute-scope-combined"));
    expect(screen.getByTestId("commute-drift-banner")).toHaveTextContent(
      "Changed since last visit (2)",
    );

    const markSeenBtn = screen.getByTestId("commute-drift-catchup-btn");
    expect(markSeenBtn).toHaveTextContent("Mark Seen");
    fireEvent.click(markSeenBtn);

    // Banner and all delta badges dismiss immediately
    expect(screen.queryByTestId("commute-drift-banner")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-drift-badge-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-drift-badge-0700.HK"),
    ).not.toBeInTheDocument();

    // Live snapshots are persisted to localStorage
    const saved = readLastSeenSnapshots();
    expect(saved.NVDA).toMatchObject({
      ticker: "NVDA",
      signal: "NEUTRAL",
      evidencePct: 86,
      spot: 196,
      seenAt: fixedNow.toISOString(),
    });
    expect(saved["0700.HK"]).toMatchObject({
      ticker: "0700.HK",
      signal: "BULLISH",
      evidencePct: 86,
      spot: 388.8,
      daysToEarnings: 5,
      seenAt: fixedNow.toISOString(),
    });

    // Remount with same cards shows zero banner / zero badges
    view.unmount();
    render(
      <CommuteBriefPanel cards={cards} activeMarket="us" now={fixedNow} />,
    );
    await screen.findByTestId("commute-row-NVDA");
    expect(screen.queryByTestId("commute-drift-banner")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-drift-badge-NVDA"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("commute-drift-badge-0700.HK"),
    ).not.toBeInTheDocument();
  });
});
