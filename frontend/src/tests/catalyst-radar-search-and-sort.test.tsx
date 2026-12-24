/**
 * Unit & component tests for Cycle 180 Track 180A (180th Vitest Suite Landmark):
 * PortfolioCatalystRadar Live Ticker Search & 2-Lens Sort (Soonest / Ticker A–Z)
 *
 * Covers:
 * - Pure `filterAndSortCatalystEvents` helper & `CatalystSortMode` type
 * - Conditional `catalyst-radar-search-and-sort` visibility (`events.length > 1`)
 * - Live search across US/HKEX tickers, HKEX numeric shorthand, event types/labels, and ISO dates
 * - Inline search clear button + dashed solid empty-search card with Reset search
 * - 2-Lens Sort Group (`Soonest` / `Ticker A–Z`) with high-contrast Light & Dark brushed-gold tokens
 * - Tactile `playDeskSound("tick")` discipline on lens switches & search reset/clear
 * - Clean composition with filter chips, 14d/45d/90d horizon pills, Hide $ privacy, and Copy Brief (.md)
 * - `al-print-hide print:hidden`, mobile-safe `min-w-0 max-w-full flex-wrap`, and solid editorial surfaces
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearPortfolioCatalystCache,
  filterAndSortCatalystEvents,
  PortfolioCatalystRadar,
  type CatalystSortMode,
  type HoldingCatalystEvent,
  type PortfolioCatalystHoldingInput,
} from "@/components/PortfolioCatalystRadar";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
}));

const FIXED_NOW = new Date("2026-12-23T01:00:00Z"); // 09:00 HKT on 2026-12-23

const ACTIVE_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const INACTIVE_SORT_CLASSES = [
  "border-[var(--al-outline)]",
  "bg-slate-50",
  "text-[var(--al-on-surface-muted)]",
  "hover:border-[var(--al-gold)]/55",
  "hover:text-[var(--al-on-surface)]",
  "dark:bg-[#1e293b]",
] as const;

const FORBIDDEN_GLASS_RE = new RegExp("\\bal-" + "glass\\b");
const FORBIDDEN_BLUR_RE = new RegExp("\\bbackdrop-" + "blur(?:-[a-z0-9[\\]().]+)?", "i");

function assertSolidEditorialSurface(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(cls).not.toMatch(FORBIDDEN_BLUR_RE);
  }
}

function makeCatalyst(
  overrides: Partial<MarketCatalystItem> & { ticker: string },
): MarketCatalystItem {
  return {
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
  };
}

function makeHoldingEvent(
  overrides: Partial<HoldingCatalystEvent> & {
    ticker: string;
    type: "earnings" | "dividend";
    date: string;
    daysAway: number;
  },
): HoldingCatalystEvent {
  const isHk = overrides.ticker.toUpperCase().endsWith(".HK");
  return {
    dividendKind: overrides.type === "dividend" ? "ex_dividend" : undefined,
    eventLabel: overrides.type === "earnings" ? "Earnings" : "Ex-Div",
    isAmbushRisk: overrides.type === "earnings" && overrides.daysAway <= 14,
    shares: 100,
    spotPrice: 100,
    currency: isHk ? "HKD" : "USD",
    currencyPrefix: isHk ? "HK$" : "$",
    positionValueLocal: 10_000,
    estimatedMove8PctLocal: overrides.type === "earnings" ? 800 : null,
    isEstimate: false,
    epsEstimateAvg: null,
    hasStopArmed: false,
    ...overrides,
  };
}

function getRenderedRowTestIds(container: HTMLElement): string[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(
      '[data-testid^="catalyst-radar-row-"]',
    ),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("catalyst-radar-row-", ""),
  );
}

const THREE_HOLDINGS: PortfolioCatalystHoldingInput[] = [
  {
    ticker: "NVDA",
    shares: 100,
    avgCost: 136,
    currency: "USD",
    hasStopArmed: false,
  },
  {
    ticker: "1299.HK",
    shares: 1000,
    avgCost: 68,
    currency: "HKD",
    hasStopArmed: false,
  },
  {
    ticker: "0700.HK",
    shares: 200,
    avgCost: 350,
    currency: "HKD",
    hasStopArmed: true,
  },
];

const THREE_QUOTES: Record<string, number> = {
  NVDA: 150, // $15,000 -> ±8% = $1,200
  "1299.HK": 72, // HK$72,000
  "0700.HK": 395, // HK$79,000 -> ±8% = HK$6,320
};

/**
 * Default chronological order (Soonest):
 * 1. NVDA earnings (7d, 2026-12-30, ambush, unprotected)
 * 2. 1299.HK dividend (13d, 2027-01-05, Ex-Div, unprotected)
 * 3. 0700.HK earnings (28d, 2027-01-20, stop armed)
 *
 * Ticker A–Z order:
 * 1. 0700.HK earnings
 * 2. 1299.HK dividend
 * 3. NVDA earnings
 */
const THREE_CATALYSTS: MarketCatalystItem[] = [
  makeCatalyst({
    ticker: "NVDA",
    earnings_date: "2026-12-30",
    days_to_earnings: 7,
    eps_estimate_avg: 0.94,
    event_risk_level: "imminent",
  }),
  makeCatalyst({
    ticker: "1299.HK",
    ex_dividend_date: "2027-01-05",
    days_to_dividend: 13,
    event_risk_level: "dividend_soon",
  }),
  makeCatalyst({
    ticker: "0700.HK",
    earnings_date: "2027-01-20",
    days_to_earnings: 28,
    is_earnings_estimate: true,
    event_risk_level: "approaching",
  }),
];

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioCatalystCache();

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T01:00:00Z",
    items: THREE_CATALYSTS,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioCatalystCache();
});

// ── 1. Pure filterAndSortCatalystEvents Helper (Tests 1–8) ───────────────────

describe("filterAndSortCatalystEvents pure helper", () => {
  const sampleEvents: readonly HoldingCatalystEvent[] = Object.freeze([
    makeHoldingEvent({
      ticker: "0700.HK",
      type: "earnings",
      date: "2027-01-20",
      daysAway: 28,
      hasStopArmed: true,
    }),
    makeHoldingEvent({
      ticker: "1299.HK",
      type: "dividend",
      dividendKind: "ex_dividend",
      eventLabel: "Ex-Div",
      date: "2027-01-05",
      daysAway: 8,
    }),
    makeHoldingEvent({
      ticker: "NVDA",
      type: "earnings",
      date: "2026-12-31",
      daysAway: 8,
    }),
    makeHoldingEvent({
      ticker: "AAPL",
      type: "dividend",
      dividendKind: "dividend",
      eventLabel: "Dividend",
      date: "2027-01-12",
      daysAway: 20,
    }),
  ]);

  it("1. returns all events on empty or whitespace query in default soonest urgency order (earnings before dividend on tie)", () => {
    const emptyRes = filterAndSortCatalystEvents(sampleEvents, "");
    const spaceRes = filterAndSortCatalystEvents(sampleEvents, "   \t  ", "soonest");

    expect(emptyRes.map((e) => `${e.ticker}:${e.type}:${e.daysAway}d`)).toEqual([
      "NVDA:earnings:8d",
      "1299.HK:dividend:8d",
      "AAPL:dividend:20d",
      "0700.HK:earnings:28d",
    ]);
    expect(spaceRes.map((e) => `${e.ticker}:${e.type}`)).toEqual(
      emptyRes.map((e) => `${e.ticker}:${e.type}`),
    );
  });

  it("2. matches tickers case-insensitively and resolves HKEX numeric shorthand queries", () => {
    expect(
      filterAndSortCatalystEvents(sampleEvents, "nv", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "700", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["0700.HK"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "00700", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["0700.HK"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "HKEX:700", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["0700.HK"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, ".hk", "alpha").map(
        (e) => e.ticker,
      ),
    ).toEqual(["0700.HK", "1299.HK"]);
  });

  it("3. matches event type, eventLabel, and dividendKind with trimmed case-insensitive queries", () => {
    expect(
      filterAndSortCatalystEvents(sampleEvents, "  EaRnInGs ", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA", "0700.HK"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "dividend", "alpha").map(
        (e) => e.ticker,
      ),
    ).toEqual(["1299.HK", "AAPL"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "ex-div", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["1299.HK"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "ex-dividend", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["1299.HK"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "ex_dividend", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["1299.HK"]);
  });

  it("4. matches ISO date substrings including full dates and year-month prefixes", () => {
    expect(
      filterAndSortCatalystEvents(sampleEvents, "2026-12-31", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA"]);

    expect(
      filterAndSortCatalystEvents(sampleEvents, "2027-01", "alpha").map(
        (e) => e.ticker,
      ),
    ).toEqual(["0700.HK", "1299.HK", "AAPL"]);
  });

  it("5. sorts alpha mode by ticker A–Z, then daysAway asc, then type localeCompare asc", () => {
    const multiSameTicker: HoldingCatalystEvent[] = [
      makeHoldingEvent({
        ticker: "NVDA",
        type: "earnings",
        date: "2027-01-02",
        daysAway: 10,
      }),
      makeHoldingEvent({
        ticker: "NVDA",
        type: "dividend",
        date: "2027-01-02",
        daysAway: 10,
      }),
      makeHoldingEvent({
        ticker: "NVDA",
        type: "earnings",
        date: "2026-12-28",
        daysAway: 5,
      }),
      makeHoldingEvent({
        ticker: "0700.HK",
        type: "earnings",
        date: "2027-01-20",
        daysAway: 28,
      }),
      makeHoldingEvent({
        ticker: "AAPL",
        type: "dividend",
        date: "2027-01-12",
        daysAway: 20,
      }),
    ];

    const mode: CatalystSortMode = "alpha";
    const sorted = filterAndSortCatalystEvents(multiSameTicker, "", mode);
    expect(sorted.map((e) => `${e.ticker}:${e.daysAway}d:${e.type}`)).toEqual([
      "0700.HK:28d:earnings",
      "AAPL:20d:dividend",
      "NVDA:5d:earnings",
      "NVDA:10d:dividend",
      "NVDA:10d:earnings",
    ]);
  });

  it("6. sinks non-finite daysAway cleanly and returns [] when no catalyst matches", () => {
    const edgeEvents: HoldingCatalystEvent[] = [
      makeHoldingEvent({
        ticker: "ZZZ",
        type: "earnings",
        date: "2027-01-10",
        daysAway: Number.NaN,
      }),
      makeHoldingEvent({
        ticker: "AAA",
        type: "earnings",
        date: "2026-12-30",
        daysAway: 7,
      }),
    ];

    expect(
      filterAndSortCatalystEvents(edgeEvents, "", "soonest").map(
        (e) => e.ticker,
      ),
    ).toEqual(["AAA", "ZZZ"]);
    expect(
      filterAndSortCatalystEvents(edgeEvents, "TSLA", "soonest"),
    ).toEqual([]);
  });

  it("7. never mutates the input array and preserves generic subtype fields", () => {
    interface TaggedCatalystEvent extends HoldingCatalystEvent {
      deskTag: string;
    }

    const input: TaggedCatalystEvent[] = [
      {
        ...makeHoldingEvent({
          ticker: "NVDA",
          type: "earnings",
          date: "2026-12-30",
          daysAway: 7,
        }),
        deskTag: "core-ai",
      },
      {
        ...makeHoldingEvent({
          ticker: "0700.HK",
          type: "earnings",
          date: "2027-01-20",
          daysAway: 28,
        }),
        deskTag: "hk-tech",
      },
    ];
    const originalSnapshot = input.map((e) => e.ticker);

    const sortedAlpha = filterAndSortCatalystEvents(input, "", "alpha");
    expect(sortedAlpha).not.toBe(input);
    expect(input.map((e) => e.ticker)).toEqual(originalSnapshot);
    expect(sortedAlpha.map((e) => `${e.ticker}:${e.deskTag}`)).toEqual([
      "0700.HK:hk-tech",
      "NVDA:core-ai",
    ]);
  });

  it("8. composes query filtering with both soonest and alpha sort lenses deterministically", () => {
    const soonestEarnings = filterAndSortCatalystEvents(
      sampleEvents,
      "earnings",
      "soonest",
    );
    const alphaEarnings = filterAndSortCatalystEvents(
      sampleEvents,
      "earnings",
      "alpha",
    );

    expect(soonestEarnings.map((e) => e.ticker)).toEqual(["NVDA", "0700.HK"]);
    expect(alphaEarnings.map((e) => e.ticker)).toEqual(["0700.HK", "NVDA"]);
  });
});

// ── 2. PortfolioCatalystRadar Live Search & 2-Lens Sort UI (Tests 9–20) ──────

describe("PortfolioCatalystRadar live ticker search & 2-lens sort UI", () => {
  it("9. hides catalyst-radar-search-and-sort at 0 or 1 event, renders it at >= 2 events, and keeps it visible while typing narrows rows to 1 or 0", async () => {
    // 0 events (Clear skies)
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-23T01:00:00Z",
      items: [],
    });
    const zeroView = render(
      <PortfolioCatalystRadar
        holdings={[THREE_HOLDINGS[0]]}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );
    await screen.findByTestId("catalyst-radar-clear-skies");
    expect(
      screen.queryByTestId("catalyst-radar-search-and-sort"),
    ).not.toBeInTheDocument();
    zeroView.unmount();

    // 1 event
    clearPortfolioCatalystCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-23T01:00:00Z",
      items: [THREE_CATALYSTS[0]],
    });
    const singleView = render(
      <PortfolioCatalystRadar
        holdings={[THREE_HOLDINGS[0]]}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );
    await screen.findByTestId("catalyst-radar-row-NVDA-earnings");
    expect(
      screen.queryByTestId("catalyst-radar-search-and-sort"),
    ).not.toBeInTheDocument();
    singleView.unmount();

    // >= 2 events -> bar mounts and stays mounted even when search narrows visible rows to 1 or 0
    clearPortfolioCatalystCache();
    render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );
    const searchInput = await screen.findByTestId("catalyst-radar-search");
    expect(
      screen.getByTestId("catalyst-radar-search-and-sort"),
    ).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "NVDA" } });
    expect(
      screen.getByTestId("catalyst-radar-search-and-sort"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "UNMATCHED" } });
    expect(
      screen.getByTestId("catalyst-radar-search-and-sort"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-empty-search"),
    ).toBeInTheDocument();
  });

  it("10. renders type=search input with exact aria-label, placeholder, Search icon, and inline clear button firing playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const searchInput = await screen.findByTestId("catalyst-radar-search");
    expect(searchInput).toHaveAttribute("type", "search");
    expect(searchInput).toHaveAttribute(
      "aria-label",
      "Filter catalysts by ticker or type",
    );
    expect(searchInput).toHaveAttribute(
      "placeholder",
      "Filter ticker or event…",
    );
    expect(searchInput.parentElement?.querySelector("svg")).not.toBeNull();
    expect(
      screen.queryByTestId("catalyst-radar-search-clear"),
    ).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "NVDA" } });
    const clearBtn = screen.getByTestId("catalyst-radar-search-clear");
    expect(clearBtn).toHaveAttribute("aria-label", "Clear catalyst search");

    fireEvent.click(clearBtn);
    expect(searchInput).toHaveValue("");
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("catalyst-radar-search-clear"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
  });

  it("11. filters rendered catalyst rows live by US ticker, HKEX shorthand 700, event type ex-div, and ISO date", async () => {
    const { container } = render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const searchInput = await screen.findByTestId("catalyst-radar-search");
    expect(getRenderedRowTestIds(container)).toEqual([
      "NVDA-earnings",
      "1299.HK-dividend",
      "0700.HK-earnings",
    ]);

    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(getRenderedRowTestIds(container)).toEqual(["0700.HK-earnings"]);

    fireEvent.change(searchInput, { target: { value: "ex-div" } });
    expect(getRenderedRowTestIds(container)).toEqual(["1299.HK-dividend"]);

    fireEvent.change(searchInput, { target: { value: "2027-01" } });
    expect(getRenderedRowTestIds(container)).toEqual([
      "1299.HK-dividend",
      "0700.HK-earnings",
    ]);

    fireEvent.change(searchInput, { target: { value: "nvda" } });
    expect(getRenderedRowTestIds(container)).toEqual(["NVDA-earnings"]);
  });

  it("12. renders catalyst-radar-sort-bar with Soonest / Ticker A–Z ARIA state and solid Light & Dark brushed-gold styling (never .al-chip-btn)", async () => {
    render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const sortBar = await screen.findByTestId("catalyst-radar-sort-bar");
    expect(sortBar).toHaveAttribute("role", "group");
    expect(sortBar).toHaveAttribute("aria-label", "Sort holdings catalysts");

    const soonestBtn = within(sortBar).getByTestId("catalyst-sort-soonest");
    const alphaBtn = within(sortBar).getByTestId("catalyst-sort-alpha");

    expect(soonestBtn).toHaveTextContent("Soonest");
    expect(alphaBtn).toHaveTextContent("Ticker A–Z");

    expect(soonestBtn).toHaveAttribute("aria-pressed", "true");
    expect(soonestBtn).toHaveAttribute("data-active", "true");
    expect(alphaBtn).toHaveAttribute("aria-pressed", "false");
    expect(alphaBtn).toHaveAttribute("data-active", "false");

    expect(soonestBtn.className).not.toContain("al-chip-btn");
    expect(alphaBtn.className).not.toContain("al-chip-btn");
    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(soonestBtn.className).toContain(cls);
    }
    for (const cls of INACTIVE_SORT_CLASSES) {
      expect(alphaBtn.className).toContain(cls);
    }

    fireEvent.click(alphaBtn);
    expect(alphaBtn).toHaveAttribute("aria-pressed", "true");
    expect(alphaBtn).toHaveAttribute("data-active", "true");
    expect(soonestBtn).toHaveAttribute("aria-pressed", "false");
    expect(soonestBtn).toHaveAttribute("data-active", "false");

    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(alphaBtn.className).toContain(cls);
    }
    for (const cls of INACTIVE_SORT_CLASSES) {
      expect(soonestBtn.className).toContain(cls);
    }
  });

  it("13. reorders rendered DOM rows live when toggling between Soonest and Ticker A–Z", async () => {
    const { container } = render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const alphaBtn = await screen.findByTestId("catalyst-sort-alpha");
    const soonestBtn = screen.getByTestId("catalyst-sort-soonest");

    // Default Soonest order: 7d NVDA -> 13d 1299.HK -> 28d 0700.HK
    expect(getRenderedRowTestIds(container)).toEqual([
      "NVDA-earnings",
      "1299.HK-dividend",
      "0700.HK-earnings",
    ]);

    // Switch to Ticker A–Z: 0700.HK -> 1299.HK -> NVDA
    fireEvent.click(alphaBtn);
    expect(getRenderedRowTestIds(container)).toEqual([
      "0700.HK-earnings",
      "1299.HK-dividend",
      "NVDA-earnings",
    ]);

    // Switch back to Soonest
    fireEvent.click(soonestBtn);
    expect(getRenderedRowTestIds(container)).toEqual([
      "NVDA-earnings",
      "1299.HK-dividend",
      "0700.HK-earnings",
    ]);
  });

  it("14. fires playDeskSound('tick') strictly when changing sort lens and stays silent on active lens re-click", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const soonestBtn = await screen.findByTestId("catalyst-sort-soonest");
    const alphaBtn = screen.getByTestId("catalyst-sort-alpha");

    // Re-click active Soonest -> silent
    fireEvent.click(soonestBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Ticker A–Z -> 1 tick
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Re-click active Ticker A–Z -> silent
    fireEvent.click(alphaBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Switch back to Soonest -> 2nd tick
    fireEvent.click(soonestBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
  });

  it("15. renders dashed solid catalyst-radar-empty-search card with Reset search restoring rows and playing tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    const { container } = render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const searchInput = await screen.findByTestId("catalyst-radar-search");
    fireEvent.change(searchInput, { target: { value: "  TSLA  " } });

    expect(getRenderedRowTestIds(container)).toEqual([]);
    const emptyCard = screen.getByTestId("catalyst-radar-empty-search");
    expect(emptyCard).toHaveTextContent('No catalysts match "TSLA".');
    expect(emptyCard.className).toContain("border-dashed");
    expect(emptyCard.className).toContain("bg-slate-50");
    expect(emptyCard.className).toContain("dark:bg-[#1e293b]");
    expect(screen.getByTestId("catalyst-radar-copy-btn")).toBeDisabled();

    const resetBtn = screen.getByTestId("catalyst-radar-search-reset");
    expect(resetBtn).toHaveTextContent("Reset search");

    fireEvent.click(resetBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(searchInput).toHaveValue("");
    expect(
      screen.queryByTestId("catalyst-radar-empty-search"),
    ).not.toBeInTheDocument();
    expect(getRenderedRowTestIds(container)).toEqual([
      "NVDA-earnings",
      "1299.HK-dividend",
      "0700.HK-earnings",
    ]);
  });

  it("16. composes cleanly with Earnings / Dividends / Unprotected filter chips and shows empty-search state on zero intersection", async () => {
    const { container } = render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const searchInput = await screen.findByTestId("catalyst-radar-search");

    // Select Earnings chip (NVDA, 0700.HK) + Ticker A–Z sort -> 0700.HK before NVDA
    fireEvent.click(screen.getByTestId("catalyst-filter-earnings"));
    fireEvent.click(screen.getByTestId("catalyst-sort-alpha"));
    expect(getRenderedRowTestIds(container)).toEqual([
      "0700.HK-earnings",
      "NVDA-earnings",
    ]);

    // Search "700" inside Earnings chip -> only 0700.HK
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(getRenderedRowTestIds(container)).toEqual(["0700.HK-earnings"]);

    // Switch chip to Dividends while "700" is typed -> 0 intersection -> empty-search card
    fireEvent.click(screen.getByTestId("catalyst-filter-dividend"));
    expect(
      screen.getByTestId("catalyst-radar-empty-search"),
    ).toHaveTextContent('No catalysts match "700".');

    // Reset search -> Dividends chip remains active and shows 1299.HK dividend
    fireEvent.click(screen.getByTestId("catalyst-radar-search-reset"));
    expect(screen.getByTestId("catalyst-filter-dividend")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(getRenderedRowTestIds(container)).toEqual(["1299.HK-dividend"]);
  });

  it("17. composes cleanly with 14d / 45d / 90d horizon switches without trapping hidden search filters at 1 event", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-23T01:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-31",
          days_to_earnings: 8,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-22",
          days_to_dividend: 30,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-02-26",
          days_to_earnings: 65,
          event_risk_level: "approaching",
        }),
      ],
    });

    const { container } = render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    // At 45d (2 events: NVDA 8d, 1299.HK 30d), type "1299" and pick Ticker A–Z
    const searchInput = await screen.findByTestId("catalyst-radar-search");
    fireEvent.change(searchInput, { target: { value: "1299" } });
    fireEvent.click(screen.getByTestId("catalyst-sort-alpha"));
    expect(getRenderedRowTestIds(container)).toEqual(["1299.HK-dividend"]);

    // Narrow to 14d (only 1 event: NVDA 8d) -> search bar hides and NVDA renders cleanly (not trapped empty!)
    fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
    expect(
      screen.queryByTestId("catalyst-radar-search-and-sort"),
    ).not.toBeInTheDocument();
    expect(getRenderedRowTestIds(container)).toEqual(["NVDA-earnings"]);

    // Expand to 90d (3 events) -> clear search -> Ticker A–Z order includes newly revealed 0700.HK first!
    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    fireEvent.click(screen.getByTestId("catalyst-radar-search-clear"));
    expect(getRenderedRowTestIds(container)).toEqual([
      "0700.HK-earnings",
      "1299.HK-dividend",
      "NVDA-earnings",
    ]);
  });

  it("18. syncs Copy Brief (.md) to export visibleEvents in active Ticker A–Z sort and search order", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const searchInput = await screen.findByTestId("catalyst-radar-search");
    fireEvent.click(screen.getByTestId("catalyst-sort-alpha"));
    fireEvent.change(searchInput, { target: { value: ".hk" } });

    await act(async () => {
      fireEvent.click(screen.getByTestId("catalyst-radar-copy-btn"));
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("0700.HK");
    expect(md).toContain("1299.HK");
    expect(md).not.toContain("NVDA");
    // 0700.HK must appear BEFORE 1299.HK in Ticker A–Z order (reverse of Soonest)
    expect(md.indexOf("0700.HK")).toBeLessThan(md.indexOf("1299.HK"));
  });

  it("19. preserves Hide $ privacy redaction across active sort & search in both rendered rows and Copy Brief (.md)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    await screen.findByTestId("catalyst-radar-search");
    fireEvent.click(screen.getByTestId("catalyst-radar-privacy-btn"));
    fireEvent.click(screen.getByTestId("catalyst-sort-alpha"));
    fireEvent.change(screen.getByTestId("catalyst-radar-search"), {
      target: { value: "earnings" },
    });

    const tencentRow = screen.getByTestId(
      "catalyst-radar-row-0700.HK-earnings",
    );
    const nvdaRow = screen.getByTestId("catalyst-radar-row-NVDA-earnings");
    expect(tencentRow).toHaveTextContent("Hold 200 sh · ±8% move ≈ ••••");
    expect(nvdaRow).toHaveTextContent("Hold 100 sh · ±8% move ≈ ••••");

    await act(async () => {
      fireEvent.click(screen.getByTestId("catalyst-radar-copy-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("0700.HK");
    expect(md).toContain("NVDA");
    expect(md).not.toContain("1299.HK");
    expect(md.indexOf("0700.HK")).toBeLessThan(md.indexOf("NVDA"));
    expect(md).toContain("[Hidden]");
    expect(md).not.toContain("HK$6,320");
    expect(md).not.toContain("$1,200");
  });

  it("20. enforces al-print-hide print:hidden, mobile-safe min-w-0 max-w-full flex-wrap layout, and solid editorial surfaces across all states", async () => {
    const { container } = render(
      <PortfolioCatalystRadar
        holdings={THREE_HOLDINGS}
        liveQuotesByTicker={THREE_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const bar = await screen.findByTestId("catalyst-radar-search-and-sort");
    expect(bar.className).toContain("al-print-hide");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("flex");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.className).toContain("flex-wrap");
    expect(bar.className).toContain("items-center");
    expect(bar.className).toContain("justify-between");
    expect(bar.className).toContain("gap-2");

    // Default state
    assertSolidEditorialSurface(container);

    // Ticker A–Z + non-empty search (inline clear visible)
    fireEvent.click(screen.getByTestId("catalyst-sort-alpha"));
    fireEvent.change(screen.getByTestId("catalyst-radar-search"), {
      target: { value: "NVDA" },
    });
    expect(
      screen.getByTestId("catalyst-radar-search-clear"),
    ).toBeInTheDocument();
    assertSolidEditorialSurface(container);

    // Empty-search dashed card state
    fireEvent.change(screen.getByTestId("catalyst-radar-search"), {
      target: { value: "ZZZZ" },
    });
    const emptyCard = screen.getByTestId("catalyst-radar-empty-search");
    expect(emptyCard.className).toContain("min-w-0");
    expect(emptyCard.className).toContain("max-w-full");
    expect(emptyCard.className).toContain("flex-wrap");
    assertSolidEditorialSurface(container);
  });
});
