/**
 * Unit & integration tests for Cycle 73 Track 73B:
 * 1. Contextual <TickerHoverPeek> wired into CommuteBriefPanel ticker links
 *    (250ms hover intent, 320px w-80 solid surface, untruncated 3-way consensus
 *    "1 Bull · 2 Hold · 1 Bear" alongside "Open Desk →", zero extra API calls,
 *    zero nested <a>, untouched sibling 30s Read & Compare controls).
 * 2. Ambient HKT Reviewed Triage Progress Hairline ([data-testid="commute-triage-progress"]):
 *    renders accurate "Reviewed X / Y setups" & fill width, updates immediately via
 *    commute-review-store, shifts from brushed gold to 100% emerald on completion,
 *    recalculates across triage filters, and hides on print / loading / empty states.
 * 3. Fluid Stagger Choreography: .al-stagger-in with --stagger-idx capped at 8 on
 *    CommuteBriefPanel rows + tokens.css keyframes & prefers-reduced-motion override.
 */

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
  CommuteBriefPanel,
  clearCommuteCatalystCache,
  clearCommuteQuotesCache,
  clearCommuteRegimeCache,
} from "@/components/CommuteBriefPanel";
import { FloatingEvidenceChat } from "@/components/FloatingEvidenceChat";
import { useCommuteReviewed } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import * as shareCardExport from "@/lib/share-card-export";
import { clearLastSeenSnapshots } from "@/lib/thesis-drift-store";
import type { Signal, SignalCard } from "@/types/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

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

function mockViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });
}

function mockCoarsePointer(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(pointer: coarse)" ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function mockElementRect(
  el: Element,
  rect: { top: number; bottom: number; left: number; width?: number; height?: number },
) {
  const width = rect.width ?? 110;
  const height = rect.height ?? rect.bottom - rect.top;
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: rect.left,
    y: rect.top,
    top: rect.top,
    bottom: rect.bottom,
    left: rect.left,
    right: rect.left + width,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect);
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
    run_id: `run-c73b-${ticker}-${agentId}`,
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

function ReviewStoreControls({ tickers }: { tickers: string[] }) {
  const { toggleReviewed, clearReviewed } = useCommuteReviewed();
  return (
    <div data-testid="test-review-controls">
      {tickers.map((ticker) => (
        <button
          key={ticker}
          type="button"
          data-testid={`toggle-review-${ticker}`}
          onClick={() => toggleReviewed(ticker)}
        >
          Toggle {ticker}
        </button>
      ))}
      <button
        type="button"
        data-testid="clear-reviews-btn"
        onClick={clearReviewed}
      >
        Clear Reviews
      </button>
    </div>
  );
}

beforeEach(() => {
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  mockViewport(1280, 800);
  mockCoarsePointer(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  clearLastSeenSnapshots();
  clearCommuteCatalystCache();
  clearCommuteQuotesCache();
  clearCommuteRegimeCache();
  vi.clearAllMocks();
});

describe("Cycle 73 Track 73B — Home Commute Brief Hover Peek, Triage Progress Hairline & Stagger Choreography", () => {
  it("triggers <TickerHoverPeek> on CommuteBriefPanel ticker links after 250ms hover with untruncated 'Open Desk →' + 3-way consensus breakdown, zero extra API calls, and zero nested anchors", async () => {
    vi.useFakeTimers();
    const api = await import("@/lib/api");
    const onQuickBrief = vi.fn();

    const cards: SignalCard[] = [
      // NVDA: 1 Bull · 2 Hold · 1 Bear (3-way consensus string!), spot $196.40, avg conv 3.5, avg evid 84%
      makeCard("NVDA", 1, "BULLISH", 4, {
        confidence: 0.88,
        price_snapshot: [
          {
            ticker: "NVDA",
            price: 196.4,
            currency: "USD",
            support: 184.0,
            resistance: 215.0,
          },
        ],
      }),
      makeCard("NVDA", 2, "NEUTRAL", 4, {
        confidence: 0.84,
        one_line:
          "Blackwell rack shipments accelerate into Q3 [SOURCE: SEC 10-Q].",
      }),
      makeCard("NVDA", 3, "NEUTRAL", 3, { confidence: 0.82 }),
      makeCard("NVDA", 4, "BEARISH", 3, { confidence: 0.82 }),

      // 0700.HK: 3 Bull · 1 Hold · 0 Bear, HK$388.20
      makeCard("0700.HK", 1, "BULLISH", 5, {
        confidence: 0.9,
        one_line: "WeChat mini-game monetization accelerates.",
        price_snapshot: [
          {
            ticker: "0700.HK",
            price: 388.2,
            currency: "HKD",
            support: 365.0,
            resistance: 420.0,
          },
        ],
      }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("0700.HK", 4, "NEUTRAL", 3, { confidence: 0.84 }),
    ];

    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        onQuickBrief={onQuickBrief}
        now={new Date("2026-12-23T00:15:00Z")}
      />,
    );

    const nvdaRow = screen.getByTestId("commute-row-NVDA");
    const hkRow = screen.getByTestId("commute-row-0700.HK");

    // Zero nested <a> elements inside any row
    for (const anchor of nvdaRow.querySelectorAll("a")) {
      expect(anchor.querySelector("a")).toBeNull();
    }
    for (const anchor of hkRow.querySelectorAll("a")) {
      expect(anchor.querySelector("a")).toBeNull();
    }

    // Sibling 30s Read & Compare controls remain untouched
    const quickReadBtn = within(nvdaRow).getByRole("button", {
      name: /30s Read for NVDA/i,
    });
    expect(quickReadBtn).toBeInTheDocument();
    expect(
      within(nvdaRow).getByRole("link", { name: /Compare NVDA/i }),
    ).toBeInTheDocument();

    const callsBeforeHover = {
      signals: vi.mocked(api.fetchSignals).mock.calls.length,
      card: vi.mocked(api.fetchSignalCard).mock.calls.length,
      quotes: vi.mocked(api.fetchMarketQuotes).mock.calls.length,
      catalysts: vi.mocked(api.fetchMarketCatalysts).mock.calls.length,
    };

    // Hover the NVDA ticker link in the Stock column
    const nvdaTickerLink = within(nvdaRow).getByTestId(
      "commute-ticker-link-NVDA",
    );
    expect(nvdaTickerLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    mockElementRect(nvdaTickerLink.parentElement!, {
      top: 140,
      bottom: 164,
      left: 96,
    });

    fireEvent.mouseEnter(nvdaTickerLink);

    // Enforces 250ms hover intent delay
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(160);
    });

    const nvdaPeek = screen.getByTestId("ticker-hover-peek");
    expect(nvdaPeek).toBeInTheDocument();
    expect(nvdaPeek).toHaveAttribute("data-ticker", "NVDA");
    expect(nvdaPeek.className).toContain("w-80");
    expect(nvdaPeek.className).not.toContain("al-glass");
    expect(within(nvdaPeek).getByTestId("ticker-hover-peek-market")).toHaveTextContent(
      "US",
    );
    expect(within(nvdaPeek).getByText("NVIDIA")).toBeInTheDocument();
    expect(within(nvdaPeek).getByTestId("ticker-hover-peek-signal")).toHaveTextContent(
      "NEUTRAL",
    );
    expect(within(nvdaPeek).getByTestId("ticker-hover-peek-spot")).toHaveTextContent(
      "$196.40",
    );
    expect(
      within(nvdaPeek).getByTestId("ticker-hover-peek-conviction"),
    ).toHaveTextContent("3.5/5");
    expect(
      within(nvdaPeek).getByTestId("ticker-hover-peek-evidence"),
    ).toHaveTextContent("Evid 84%");
    expect(
      within(nvdaPeek).getByTestId("ticker-hover-peek-thesis"),
    ).toHaveTextContent("Blackwell rack shipments accelerate into Q3.");
    expect(
      within(nvdaPeek).getByTestId("ticker-hover-peek-desk-summary"),
    ).toHaveTextContent("1 Bull · 2 Hold · 1 Bear");
    const footerHint = within(nvdaPeek).getByTestId(
      "ticker-hover-peek-footer-hint",
    );
    expect(footerHint).toHaveTextContent("Open Desk →");
    expect(footerHint.className).toContain("shrink-0");
    expect(footerHint.className).toContain("whitespace-nowrap");

    // Zero extra API calls triggered by hover
    expect(vi.mocked(api.fetchSignals).mock.calls.length).toBe(
      callsBeforeHover.signals,
    );
    expect(vi.mocked(api.fetchSignalCard).mock.calls.length).toBe(
      callsBeforeHover.card,
    );
    expect(vi.mocked(api.fetchMarketQuotes).mock.calls.length).toBe(
      callsBeforeHover.quotes,
    );
    expect(vi.mocked(api.fetchMarketCatalysts).mock.calls.length).toBe(
      callsBeforeHover.catalysts,
    );

    // Dismiss on mouseLeave
    fireEvent.mouseLeave(nvdaTickerLink);
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    // Hover the 0700.HK Open → link -> shows HKEX hover peek cleanly
    const hkOpenLink = within(hkRow).getByRole("link", {
      name: /Open 0700\.HK from commute brief/i,
    });
    mockElementRect(hkOpenLink.parentElement!, {
      top: 210,
      bottom: 234,
      left: 720,
    });

    fireEvent.mouseEnter(hkOpenLink);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const hkPeek = screen.getByTestId("ticker-hover-peek");
    expect(hkPeek).toHaveAttribute("data-ticker", "0700.HK");
    expect(within(hkPeek).getByTestId("ticker-hover-peek-market")).toHaveTextContent(
      "HKEX",
    );
    expect(within(hkPeek).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(within(hkPeek).getByTestId("ticker-hover-peek-spot")).toHaveTextContent(
      "HK$388.20",
    );
    expect(
      within(hkPeek).getByTestId("ticker-hover-peek-desk-summary"),
    ).toHaveTextContent("3 Bull · 1 Hold");
    expect(
      within(hkPeek).getByTestId("ticker-hover-peek-footer-hint"),
    ).toHaveTextContent("Open Desk →");

    // Clicking sibling 30s Read still works without interference
    fireEvent.click(quickReadBtn);
    expect(onQuickBrief).toHaveBeenCalledWith("NVDA", ["0700.HK", "NVDA"]);
  });

  it("renders [data-testid='commute-triage-progress'] with accurate Reviewed X / Y width and updates immediately via commute-review-store", () => {
    const cards: SignalCard[] = [
      // Action / Review (2 rows): NVDA, MSFT
      makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("MSFT", 1, "BULLISH", 4, { confidence: 0.84 }),
      makeCard("MSFT", 2, "BULLISH", 4, { confidence: 0.82 }),
      // Watch Levels (1 row): LLY
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.86 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.84 }),
      // Safe to Ignore (1 row): 0700.HK
      makeCard("0700.HK", 1, "NEUTRAL", 2, { confidence: 0.8 }),
      makeCard("0700.HK", 2, "NEUTRAL", 2, { confidence: 0.8 }),
    ];

    const view = render(
      <>
        <CommuteBriefPanel
          cards={cards}
          activeMarket="us"
          now={new Date("2026-12-23T00:15:00Z")}
        />
        <ReviewStoreControls tickers={["NVDA", "MSFT", "LLY", "0700.HK"]} />
      </>,
    );

    const progress = screen.getByTestId("commute-triage-progress");
    expect(progress).toHaveClass("print:hidden");
    expect(progress.className).not.toContain("al-glass");
    expect(progress).toHaveTextContent("Reviewed 0 / 4 setups");
    expect(progress).toHaveAttribute("data-complete", "false");

    const fill = within(progress).getByTestId("commute-triage-progress-fill");
    expect(fill.className).toContain("transition-[width]");
    expect(fill.className).toContain("duration-300");
    expect(fill.className).toContain("ease-out");
    expect(fill.style.width).toBe("0%");
    expect(fill).toHaveAttribute("data-tone", "gold");

    // Mark NVDA reviewed via commute-review-store -> 1 / 4 (25% gold)
    fireEvent.click(screen.getByTestId("toggle-review-NVDA"));
    expect(progress).toHaveTextContent("Reviewed 1 / 4 setups");
    expect(fill.style.width).toBe("25%");
    expect(fill).toHaveAttribute("data-tone", "gold");
    expect(progress).toHaveAttribute("data-complete", "false");

    // Mark MSFT reviewed -> 2 / 4 (50% gold)
    fireEvent.click(screen.getByTestId("toggle-review-MSFT"));
    expect(progress).toHaveTextContent("Reviewed 2 / 4 setups");
    expect(fill.style.width).toBe("50%");

    // Switch filter to Action / Review (only NVDA & MSFT visible -> both reviewed -> 2 / 2, 100% emerald!)
    const triageGroup = screen.getByRole("group", {
      name: /action triage buckets/i,
    });
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /Action \/ Review 2/i }),
    );
    expect(progress).toHaveTextContent("Reviewed 2 / 2 setups");
    expect(progress).toHaveAttribute("data-complete", "true");
    expect(fill.style.width).toBe("100%");
    expect(fill).toHaveAttribute("data-tone", "emerald");
    expect(fill.style.background).toBe("var(--al-green-bold)");

    // Return to All -> 2 / 4 (50% gold), then mark remaining 2 reviewed -> 4 / 4 (100% emerald!)
    fireEvent.click(
      within(triageGroup).getByRole("button", { name: /All 4/i }),
    );
    expect(progress).toHaveTextContent("Reviewed 2 / 4 setups");
    expect(fill.style.width).toBe("50%");
    expect(fill).toHaveAttribute("data-tone", "gold");

    fireEvent.click(screen.getByTestId("toggle-review-LLY"));
    fireEvent.click(screen.getByTestId("toggle-review-0700.HK"));
    expect(progress).toHaveTextContent("Reviewed 4 / 4 setups");
    expect(progress).toHaveAttribute("data-complete", "true");
    expect(fill.style.width).toBe("100%");
    expect(fill).toHaveAttribute("data-tone", "emerald");

    // Clear all reviewed via commute-review-store -> resets cleanly to 0 / 4
    fireEvent.click(screen.getByTestId("clear-reviews-btn"));
    expect(progress).toHaveTextContent("Reviewed 0 / 4 setups");
    expect(progress).toHaveAttribute("data-complete", "false");
    expect(fill.style.width).toBe("0%");
    expect(fill).toHaveAttribute("data-tone", "gold");

    view.unmount();

    // Hidden cleanly while loading or when 0 rows exist
    const loadingView = render(
      <CommuteBriefPanel cards={cards} activeMarket="us" isLoading />,
    );
    expect(
      screen.queryByTestId("commute-triage-progress"),
    ).not.toBeInTheDocument();
    loadingView.unmount();

    render(<CommuteBriefPanel cards={[]} activeMarket="us" />);
    expect(
      screen.queryByTestId("commute-triage-progress"),
    ).not.toBeInTheDocument();
  });

  it("applies .al-stagger-in with --stagger-idx capped at 8 on CommuteBriefPanel rows and defines prefers-reduced-motion override in tokens.css", () => {
    const tickers = [
      "AAPL",
      "AMD",
      "AMZN",
      "AVGO",
      "GOOGL",
      "JPM",
      "LLY",
      "META",
      "MSFT",
      "NVDA",
    ];
    const cards: SignalCard[] = tickers.flatMap((ticker) => [
      makeCard(ticker, 1, "BULLISH", 4, { confidence: 0.88 }),
      makeCard(ticker, 2, "BULLISH", 4, { confidence: 0.86 }),
    ]);

    render(
      <CommuteBriefPanel
        cards={cards}
        activeMarket="us"
        now={new Date("2026-12-23T00:15:00Z")}
      />,
    );

    const list = screen.getByRole("list", { name: /commute brief tickers/i });
    const rowItems = within(list).getAllByRole("listitem");
    expect(rowItems).toHaveLength(10);

    rowItems.forEach((item, idx) => {
      expect(item).toHaveClass("al-stagger-in");
      const expectedIdx = String(Math.min(idx, 8));
      expect(item.style.getPropertyValue("--stagger-idx")).toBe(expectedIdx);
    });
    // Explicitly confirm 10th row (idx 9) is capped at 8
    expect(rowItems[9].style.getPropertyValue("--stagger-idx")).toBe("8");

    // Verify tokens.css defines @keyframes al-stagger-in, .al-stagger-in, and prefers-reduced-motion override
    const tokensPath = path.resolve(
      process.cwd(),
      "src/styles/tokens.css",
    );
    const tokensCss = fs.readFileSync(tokensPath, "utf8");

    expect(tokensCss).toContain("@keyframes al-stagger-in");
    expect(tokensCss).toContain("transform: translateY(4px)");
    expect(tokensCss).toMatch(
      /\.al-stagger-in\s*\{[\s\S]*?animation:\s*al-stagger-in 220ms cubic-bezier\(0\.22, 1, 0\.36, 1\) both;[\s\S]*?animation-delay:\s*calc\(var\(--stagger-idx,\s*0\)\s*\*\s*28ms\);/,
    );

    const reducedMotionMatch = tokensCss.match(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\n\}/,
    );
    expect(reducedMotionMatch).not.toBeNull();
    const reducedMotionBlock = reducedMotionMatch![0];
    expect(reducedMotionBlock).toMatch(
      /\.al-stagger-in\s*\{[\s\S]*?animation:\s*none\s*!important;[\s\S]*?opacity:\s*1\s*!important;[\s\S]*?transform:\s*none\s*!important;/,
    );
  });
});

describe("Cycle 77 Track 77C — CommuteBrief Share Brief PNG Card & Mobile Chat FAB Clearance", () => {
  it("renders commute-share-card-btn (print:hidden) beside Copy 60s Brief, triggers PNG/SVG download + playDeskSound('tick') + 2s emerald ✓ Saved PNG, and cleans up timer on unmount", async () => {
    vi.useFakeTimers();
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketRegime).mockResolvedValue({
      as_of: "2026-12-23T00:15:00Z",
      regime: "risk_on",
      regime_label: "Risk-On",
      regime_note: "US mega-cap & HK tech aligned higher.",
      vix_level: 14.2,
      indices: [
        {
          symbol: "^GSPC",
          label: "S&P 500",
          market: "us",
          last: 6012.4,
          change_1d_pct: 0.85,
          change_5d_pct: 1.9,
        },
      ],
    });
    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => ({
      market:
        market === "hk"
          ? { id: "hk", name: "HKEX", currency: "HKD" }
          : { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766448900,
      count: 2,
      rows:
        market === "hk"
          ? [
              {
                ticker: "0700.HK",
                sectors: ["HK Tech"],
                price: 485.6,
                change_1d_pct: 3.4,
                change_1w_pct: 5.2,
                volume: 18_500_000,
                error: null,
              },
            ]
          : [
              {
                ticker: "NVDA",
                sectors: ["AI & Semiconductors"],
                price: 196.4,
                change_1d_pct: 1.4,
                change_1w_pct: 4.1,
                volume: 42_000_000,
                error: null,
              },
            ],
    }));

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const exportSpy = vi.spyOn(
      shareCardExport,
      "downloadDailyBriefShareCardPng",
    );
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-commute-brief-card");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const downloadedFiles: string[] = [];
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        downloadedFiles.push(this.download);
      });
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(null);
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const cards: SignalCard[] = [
      // Action 1: 0700.HK (HKEX, Gap +3.4%)
      makeCard("0700.HK", 1, "BULLISH", 5, {
        confidence: 0.9,
        one_line: "**WeChat** video margins accelerating [SOURCE: HKEX].",
      }),
      makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
      // Action 2: NVDA (US, +1.4%)
      makeCard("NVDA", 1, "BULLISH", 4, {
        confidence: 0.86,
        one_line: "Blackwell rack supply checks beat expectations.",
      }),
      makeCard("NVDA", 2, "BULLISH", 4, { confidence: 0.84 }),
      // Watch 1: LLY (split)
      makeCard("LLY", 1, "BULLISH", 4, { confidence: 0.82 }),
      makeCard("LLY", 2, "BEARISH", 4, { confidence: 0.8 }),
      // Ignore 1: MSFT (4th row -> must be excluded from top 3!)
      makeCard("MSFT", 1, "NEUTRAL", 2, { confidence: 0.78 }),
      makeCard("MSFT", 2, "NEUTRAL", 2, { confidence: 0.76 }),
    ];

    try {
      // Hidden while loading or when 0 rows exist
      const loadingView = render(
        <CommuteBriefPanel cards={cards} activeMarket="us" isLoading />,
      );
      expect(
        screen.queryByTestId("commute-share-card-btn"),
      ).not.toBeInTheDocument();
      loadingView.unmount();

      const emptyView = render(
        <CommuteBriefPanel cards={[]} activeMarket="us" />,
      );
      expect(
        screen.queryByTestId("commute-share-card-btn"),
      ).not.toBeInTheDocument();
      emptyView.unmount();

      // Active render with 4 rows + 1 reviewed ticker
      const view = render(
        <CommuteBriefPanel
          cards={cards}
          activeMarket="us"
          reviewedTickers={new Set(["NVDA"])}
          now={new Date("2026-12-23T00:15:00Z")}
        />,
      );

      // Flush async regime + live quote hydration microtasks
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      const copyBriefBtn = screen.getByRole("button", {
        name: /Copy 60s Brief/i,
      });
      const shareBtn = screen.getByTestId("commute-share-card-btn");
      expect(shareBtn).toBeInTheDocument();
      expect(shareBtn).toHaveTextContent("Share Brief");
      expect(shareBtn.className).toContain("print:hidden");
      expect(copyBriefBtn.nextElementSibling).toBe(shareBtn);

      await act(async () => {
        fireEvent.click(shareBtn);
      });

      // Plays tactile tick sound & passes rich scoped payload with top 3 rows (Action -> Watch -> Ignore)
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(exportSpy).toHaveBeenCalledTimes(1);
      const exportArg = exportSpy.mock.calls[0][0];
      expect(exportArg.marketScopeLabel).toBe("US + HKEX");
      expect(exportArg.sessionWindowLabel).toBe("08:15 HKT · Pre-HKEX Brief");
      expect(exportArg.macroRegimeLabel).toBe("Risk-On");
      expect(exportArg.actionCount).toBe(2);
      expect(exportArg.watchCount).toBe(1);
      expect(exportArg.gapCount).toBe(1);
      expect(exportArg.reviewedCount).toBe(1);
      expect(exportArg.totalCount).toBe(4);
      expect(exportArg.rows).toHaveLength(3);
      expect(exportArg.rows.map((r) => r.ticker)).toEqual([
        "NVDA",
        "0700.HK",
        "LLY",
      ]);

      // Blob download triggered & flips to emerald ✓ Saved PNG for 2s
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(downloadedFiles).toEqual([
        "marketpulse-daily-brief-2026-12-23.svg",
      ]);
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(shareBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(shareBtn).toHaveTextContent("Share Brief");
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith(
        "blob:mock-commute-brief-card",
      );

      // Unmount-safe timer check: click then unmount immediately before 2s expires
      await act(async () => {
        fireEvent.click(shareBtn);
      });
      expect(shareBtn).toHaveTextContent("✓ Saved PNG");
      view.unmount();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
      getContextSpy.mockRestore();
      anchorClickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
      exportSpy.mockRestore();
      soundSpy.mockRestore();
    }
  });

  it("polishes FloatingEvidenceChat launcher with print:hidden and sleeker mobile 36px corner clearance while preserving sm desktop pill classes", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <FloatingEvidenceChat />
      </QueryClientProvider>,
    );

    const launcher = screen.getByTestId("floating-chat-launcher");
    expect(launcher.className).toContain("print:hidden");
    expect(launcher.className).toContain("max-sm:bottom-3");
    expect(launcher.className).toContain("max-sm:right-2.5");
    expect(launcher.className).toContain("max-sm:h-9");
    expect(launcher.className).toContain("max-sm:w-9");
    expect(launcher.className).toContain("text-xs");
    expect(launcher.className).toContain("sm:bottom-5");
    expect(launcher.className).toContain("sm:right-5");
    expect(launcher.className).toContain("sm:text-sm");
  });
});
