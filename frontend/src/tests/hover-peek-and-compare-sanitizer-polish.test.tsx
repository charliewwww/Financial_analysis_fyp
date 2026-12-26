/**
 * Cycle 209 — Track 209C (`262nd` Vitest Suite, 20 focused tests):
 * `TickerHoverPeek` & `TickerComparePanel` Universal Metadata-Stub Sanitizer
 * (`sanitizeThesisPreview`) & Solid Opaque Semantic Dark Token Polish:
 * - Group A (8 tests): `sanitizePeekThesis` & `TickerHoverPeek` unit + RTL tests
 *   verifying `**Ticker:** NVDA — Strong data-center growth [1]` stripping,
 *   stub-only `"Ticker:** NVDA"` / `"**Verdict:** BUY"` / `"Action:** HOLD"` /
 *   `"Signal: BULLISH"` collapse, multiline & HKEX CJK preservation, markdown link
 *   & backtick unwrapping, `deskSummary` stub protection, and solid opaque alert
 *   status dark tokens (`dark:bg-[#2a1219]`, `dark:bg-[#0d241b]`, `dark:bg-[#241d0c]`).
 * - Group B (8 tests): `sanitizeComparePreview` & `TickerComparePanel` RTL + export
 *   tests verifying side-by-side NVDA vs `0700.HK` catalyst/risk/invalidation
 *   sanitization, sibling promotion over stub-only lead cards, clean fallback when
 *   all cards are stub-only, Markdown brief & PNG share export sanitization, solid
 *   opaque emerald `Both Reviewed` toggle, and brushed-gold active pills.
 * - Group C (4 tests): Source hygiene & DOM guardrails across BOTH components:
 *   `sanitizeThesisPreview` wiring, zero `.al-glass`, zero `backdrop-blur`, zero
 *   `bg-(red|rose|amber|emerald)-500/(10|15|20)`, zero `dark:bg-(emerald|rose|red|amber)-950/`,
 *   zero nested interactive controls, and zero private paths.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
  TickerComparePanel,
  buildCompareBriefMarkdown,
  clearCompareCatalystCache,
  clearCompareQuoteCache,
  sanitizeComparePreview,
  type ColumnMetrics,
} from "@/components/TickerComparePanel";
import {
  TickerHoverPeek,
  sanitizePeekThesis,
} from "@/components/TickerHoverPeek";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import { clearAllLevelAlerts, upsertSingleLevelAlert } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as shareCardExport from "@/lib/share-card-export";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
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
  fetchSignalCard: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Value Analyst",
    description: "Value lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Risk lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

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
  const width = rect.width ?? 120;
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

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 20901,
    ticker: "NVDA",
    run_id: "run-209c",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS checks confirm hyperscaler accelerator demand.",
    key_catalyst: "Blackwell rack shipments accelerating into Q3.",
    key_risk: "Export control tightening on flagship data-center GPUs.",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    horizons: {
      short: { stance: "BUY", conviction: 4 },
      medium: { stance: "BUY", conviction: 5 },
      long: { stance: "BUY", conviction: 5 },
    },
    price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "NVDA",
        sma_20: 190.0,
        sma_50: 182.0,
        support_level: 185.0,
        resistance_level: 224.0,
      },
    ],
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeColumnMetrics(overrides: Partial<ColumnMetrics> = {}): ColumnMetrics {
  const lead = makeCard({
    ticker: overrides.ticker ?? "NVDA",
  });
  return {
    ticker: "NVDA",
    subtitle: "NVIDIA",
    cards: [lead],
    leadCard: lead,
    posture: "BULLISH",
    avgConviction: 4.3,
    avgEvidenceScore: 88,
    bullishCount: 3,
    bearishCount: 0,
    neutralCount: 1,
    specialistVotes: [
      { key: "Supply Chain", label: "Supply Chain", signal: "BULLISH", conviction: 5 },
      { key: "Momentum", label: "Momentum", signal: "BULLISH", conviction: 4 },
      { key: "Value", label: "Value", signal: "BULLISH", conviction: 4 },
      { key: "Risk", label: "Risk", signal: "NEUTRAL", conviction: 3 },
    ],
    leadHorizons: lead.horizons ?? null,
    topCatalyst: "Blackwell rack ramp.",
    invalidationRisk: "Export controls.",
    spot: 196.4,
    sma20: 190.0,
    sma50: 182.0,
    support: 185.0,
    resistance: 224.0,
    spotRr: 2.42,
    currencyPrefix: "$",
    anchorCardId: lead.id,
    ...overrides,
  };
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function assertZeroNestedInteractiveControls(container: HTMLElement) {
  expect(container.querySelector("a button")).toBeNull();
  expect(container.querySelector("button a")).toBeNull();
  expect(container.querySelector("a a")).toBeNull();
  expect(container.querySelector("button button")).toBeNull();
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTradeJournal();
  clearCompareCatalystCache();
  clearCompareQuoteCache();
  mockViewport(1280, 800);
  mockCoarsePointer(false);
  vi.clearAllMocks();

  vi.mocked(api.fetchSignalCard).mockResolvedValue(null as unknown as SignalCard);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── Group A: sanitizePeekThesis & TickerHoverPeek (8 tests) ──────────────────

describe("Group A: sanitizePeekThesis & TickerHoverPeek sanitizer + opaque polish", () => {
  it("1. strips **Ticker:** NVDA — Strong data-center growth [1] and chained metadata prefixes cleanly", () => {
    expect(
      sanitizePeekThesis("**Ticker:** NVDA — Strong data-center growth [1]"),
    ).toBe("Strong data-center growth");

    expect(
      sanitizePeekThesis(
        "**Ticker:** NVDA | **Verdict:** BUY — Blackwell backlog expands 35% QoQ [1][2]",
      ),
    ).toBe("Blackwell backlog expands 35% QoQ");

    expect(
      sanitizePeekThesis("Action:** HOLD — Wait for 20-day SMA pullback [S1]"),
    ).toBe("Wait for 20-day SMA pullback");

    expect(
      sanitizePeekThesis(
        "Analysis: Hyperscaler AI capex upgrades support H2 margins [SOURCE: Reuters].",
      ),
    ).toBe("Hyperscaler AI capex upgrades support H2 margins.");
  });

  it("2. collapses stub-only metadata strings (Ticker:** NVDA, **Verdict:** BUY, Action:** HOLD, Signal: BULLISH) to empty string", () => {
    for (const stub of [
      "Ticker:** NVDA",
      "**Ticker:** NVDA",
      "**Verdict:** BUY",
      "Verdict:** BUY",
      "Action:** HOLD",
      "**Action:** SELL",
      "Signal: BULLISH",
      "**Signal:** BEARISH",
      "**Symbol:** 0700.HK",
      "**Analysis:**",
      "Analysis: HOLD",
      "NVDA",
      "0700.HK",
      null,
      undefined,
      "   ",
    ]) {
      expect(sanitizePeekThesis(stub), `expected empty for ${String(stub)}`).toBe(
        "",
      );
    }
  });

  it("3. strips multiline leading metadata stub lines while preserving US and HKEX bilingual CJK theses", () => {
    expect(
      sanitizePeekThesis(
        "## **Ticker:** NVDA\n**Verdict:** BUY\n**Action:** BUY\nStrong data-center growth [1]",
      ),
    ).toBe("Strong data-center growth");

    expect(
      sanitizePeekThesis(
        "**Ticker:** 0700.HK — 微信視頻號AI廣告轉化率提升，毛利率擴張 [1]",
      ),
    ).toBe("微信視頻號AI廣告轉化率提升，毛利率擴張");
  });

  it("4. preserves valid thesis text, unwraps markdown links & inline code, and keeps finance-prefixed sentences intact", () => {
    expect(
      sanitizePeekThesis(
        "Check [SEC 10-K](https://sec.gov/10k) and `H200` **guidance** [SOURCE: Filing #2].",
      ),
    ).toBe("Check SEC 10-K and H200 guidance.");

    expect(
      sanitizePeekThesis("Price action remains trapped below the 50-day SMA."),
    ).toBe("Price action remains trapped below the 50-day SMA.");

    expect(
      sanitizePeekThesis("NVDA: Blackwell rack orders accelerated 35% QoQ."),
    ).toBe("NVDA: Blackwell rack orders accelerated 35% QoQ.");

    expect(
      sanitizePeekThesis("-3.5% pullback on macro jitters creates entry window."),
    ).toBe("-3.5% pullback on macro jitters creates entry window.");
  });

  it("5. RTL TickerHoverPeek renders stripped clean thesis from **Ticker:** NVDA — Strong data-center growth [1]", () => {
    vi.useFakeTimers();

    render(
      <TickerHoverPeek
        ticker="NVDA"
        displayName="NVIDIA"
        signal="BULLISH"
        conviction={4}
        spotPrice={196.4}
        thesis="**Ticker:** NVDA — Strong data-center growth [1]"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    const thesisEl = within(card).getByTestId("ticker-hover-peek-thesis");
    expect(thesisEl).toHaveTextContent("Strong data-center growth");
    expect(card.textContent).not.toContain("Ticker:**");
    expect(card.textContent).not.toContain("Ticker:");
    expect(card.textContent).not.toContain("[1]");
  });

  it("6. RTL TickerHoverPeek omits thesis paragraph on stub-only input and suppresses empty stub-only hover entirely", () => {
    vi.useFakeTimers();

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="Ticker:** NVDA"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(within(card).queryByTestId("ticker-hover-peek-thesis")).toBeNull();
    expect(card.textContent).not.toContain("Ticker:**");
    expect(card.textContent).not.toContain("Ticker: NVDA");

    // Re-render with **Verdict:** BUY stub -> still omits thesis paragraph
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="**Verdict:** BUY"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    expect(
      within(screen.getByTestId("ticker-hover-peek")).queryByTestId(
        "ticker-hover-peek-thesis",
      ),
    ).toBeNull();
    expect(screen.getByTestId("ticker-hover-peek").textContent).not.toContain(
      "Verdict:",
    );

    cleanup();

    // Stub-only thesis with no signal and no spotPrice -> renders bare child with zero peek wrapper
    const { container } = render(
      <TickerHoverPeek ticker="NVDA" thesis="Ticker:** NVDA">
        <a href="/tickers?ticker=NVDA" data-testid="bare-stub-only-link">
          NVDA
        </a>
      </TickerHoverPeek>,
    );
    expect(container.firstElementChild).toBe(
      screen.getByTestId("bare-stub-only-link"),
    );
  });

  it("7. RTL TickerHoverPeek strips stub deskSummary while preserving legitimate 3 Bull · 1 Hold summary", () => {
    vi.useFakeTimers();

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="Blackwell rack shipments accelerate into Q3."
        deskSummary="Ticker:** NVDA"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(
      within(card).queryByTestId("ticker-hover-peek-desk-summary"),
    ).toBeNull();
    expect(card.textContent).not.toContain("Ticker:");

    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="Blackwell rack shipments accelerate into Q3."
        deskSummary="3 Bull · 1 Hold"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    expect(
      within(screen.getByTestId("ticker-hover-peek")).getByTestId(
        "ticker-hover-peek-desk-summary",
      ),
    ).toHaveTextContent("3 Bull · 1 Hold");
  });

  it("8. RTL TickerHoverPeek alert status pills use solid opaque dark tokens (#2a1219 / #0d241b / #241d0c) with zero translucent dark classes", () => {
    vi.useFakeTimers();

    upsertSingleLevelAlert({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      label: "Hard Stop",
      price: 185,
      direction: "below",
    });
    upsertSingleLevelAlert({
      id: "NVDA:target",
      ticker: "NVDA",
      kind: "target",
      label: "Base Target",
      price: 220,
      direction: "above",
    });

    const { rerender } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BEARISH"
        spotPrice={184}
        thesis="Testing stop zone."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    // stop_hit -> solid rose dark:bg-[#2a1219]
    let statusBadge = screen.getByTestId("hover-peek-alert-status");
    expect(statusBadge).toHaveAttribute("data-status", "stop_hit");
    expect(statusBadge.className).toContain("bg-rose-50");
    expect(statusBadge.className).toContain("dark:bg-[#2a1219]");

    // target_hit -> solid emerald dark:bg-[#0d241b]
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={222}
        thesis="Cleared base target."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    statusBadge = screen.getByTestId("hover-peek-alert-status");
    expect(statusBadge).toHaveAttribute("data-status", "target_hit");
    expect(statusBadge.className).toContain("bg-emerald-50");
    expect(statusBadge.className).toContain("dark:bg-[#0d241b]");

    // near_stop -> solid amber dark:bg-[#241d0c]
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="NEUTRAL"
        spotPrice={188}
        thesis="Near hard stop."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    statusBadge = screen.getByTestId("hover-peek-alert-status");
    expect(statusBadge).toHaveAttribute("data-status", "near_stop");
    expect(statusBadge.className).toContain("bg-amber-50");
    expect(statusBadge.className).toContain("dark:bg-[#241d0c]");

    // near_target -> solid brushed gold
    rerender(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={216.5}
        thesis="Approaching target."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );
    statusBadge = screen.getByTestId("hover-peek-alert-status");
    expect(statusBadge).toHaveAttribute("data-status", "near_target");
    expect(statusBadge).toHaveClass(...GOLD_ACTIVE_CLASSES);
  });
});

// ── Group B: sanitizeComparePreview & TickerComparePanel (8 tests) ───────────

describe("Group B: sanitizeComparePreview & TickerComparePanel sanitizer + opaque polish", () => {
  it("9. sanitizeComparePreview strips metadata prefixes/stubs and preserves pipe-delimited & HKEX CJK catalysts", () => {
    expect(
      sanitizeComparePreview("**Ticker:** NVDA — Strong data-center growth [1]"),
    ).toBe("Strong data-center growth");
    expect(sanitizeComparePreview("Ticker:** NVDA")).toBe("");
    expect(sanitizeComparePreview("**Verdict:** BUY")).toBe("");
    expect(sanitizeComparePreview("Action:** HOLD")).toBe("");
    expect(sanitizeComparePreview("Signal: BULLISH")).toBe("");
    expect(
      sanitizeComparePreview("CoWoS | Blackwell ramp [SOURCE: Reuters]."),
    ).toBe("CoWoS | Blackwell ramp.");
    expect(
      sanitizeComparePreview(
        "**Ticker:** 0700.HK — 騰訊視頻號AI廣告毛利率擴張 [1]",
      ),
    ).toBe("騰訊視頻號AI廣告毛利率擴張");
  });

  it("10. RTL TickerComparePanel strips Ticker:** NVDA & **Verdict:** BUY prefixes on both primary and peer cards while rendering real catalyst & risk prose cleanly", async () => {
    const primaryCards: SignalCard[] = [
      makeCard({
        id: 20911,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        one_line: "Ticker:** NVDA",
        key_catalyst: "**Ticker:** NVDA — Strong data-center growth [1]",
        key_risk: "**Verdict:** BUY — Export licensing cap on China GPUs [2]",
      }),
    ];

    const peerCards: SignalCard[] = [
      makeCard({
        id: 20912,
        ticker: "0700.HK",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        one_line: "**Verdict:** BUY",
        key_catalyst:
          "**Ticker:** 0700.HK — WeChat Video Accounts ad monetization accelerates [1]",
        key_risk:
          "Action:** HOLD — Domestic gaming regulatory cadence watchpoint [SOURCE: HKEX]",
        price_snapshot: [{ ticker: "0700.HK", price: 412.6, currency: "HKD" }],
        technical_snapshot: [
          {
            ticker: "0700.HK",
            support_level: 390.0,
            resistance_level: 455.0,
          },
        ],
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: peerCards,
      total: peerCards.length,
      page: 1,
      page_size: 20,
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={primaryCards}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const primaryCol = screen.getByTestId("compare-col-primary");
    const peerCol = screen.getByTestId("compare-col-peer");

    await waitFor(() => {
      expect(peerCol).toHaveTextContent(
        "WeChat Video Accounts ad monetization accelerates",
      );
    });

    expect(primaryCol).toHaveTextContent("Strong data-center growth");
    expect(primaryCol).toHaveTextContent("Export licensing cap on China GPUs");
    expect(peerCol).toHaveTextContent(
      "Domestic gaming regulatory cadence watchpoint",
    );

    const panel = screen.getByTestId("ticker-compare-panel");
    expect(panel.textContent).not.toContain("Ticker:**");
    expect(panel.textContent).not.toContain("Verdict:**");
    expect(panel.textContent).not.toContain("Action:**");
    expect(panel.textContent).not.toContain("[1]");
    expect(panel.textContent).not.toContain("[2]");
    expect(panel.textContent).not.toContain("[SOURCE:");
  });

  it("11. RTL TickerComparePanel skips stub-only lead cards and promotes clean sibling desk catalyst & risk on both legs", async () => {
    const primaryCards: SignalCard[] = [
      makeCard({
        id: 20921,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        key_catalyst: "Ticker:** NVDA",
        key_risk: "**Verdict:** BUY",
      }),
      makeCard({
        id: 20922,
        ticker: "NVDA",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        key_catalyst: "CoWoS-L packaging ramp doubles 2H rack throughput [1].",
        key_risk: "Gross margin dip during early Blackwell rack transition.",
      }),
    ];

    const peerCards: SignalCard[] = [
      makeCard({
        id: 20923,
        ticker: "MSFT",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        key_catalyst: "Action:** HOLD",
        key_risk: "Signal: BULLISH",
        price_snapshot: [{ ticker: "MSFT", price: 448.2, currency: "USD" }],
        technical_snapshot: [
          { ticker: "MSFT", support_level: 430.0, resistance_level: 485.0 },
        ],
      }),
      makeCard({
        id: 20924,
        ticker: "MSFT",
        agent_id: 2,
        signal: "BULLISH",
        conviction: 4,
        key_catalyst: "Azure AI capacity expansion lifts cloud revenue visibility.",
        key_risk: "Enterprise IT seat budgets tighten into fiscal year-end.",
        price_snapshot: [{ ticker: "MSFT", price: 448.2, currency: "USD" }],
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: peerCards,
      total: peerCards.length,
      page: 1,
      page_size: 20,
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={primaryCards}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const primaryCol = screen.getByTestId("compare-col-primary");
    const peerCol = screen.getByTestId("compare-col-peer");

    await waitFor(() => {
      expect(peerCol).toHaveTextContent(
        "Azure AI capacity expansion lifts cloud revenue visibility.",
      );
    });

    expect(primaryCol).toHaveTextContent(
      "CoWoS-L packaging ramp doubles 2H rack throughput.",
    );
    expect(primaryCol).toHaveTextContent(
      "Gross margin dip during early Blackwell rack transition.",
    );
    expect(peerCol).toHaveTextContent(
      "Enterprise IT seat budgets tighten into fiscal year-end.",
    );

    const panel = screen.getByTestId("ticker-compare-panel");
    expect(panel.textContent).not.toContain("Ticker:**");
    expect(panel.textContent).not.toContain("Verdict:**");
    expect(panel.textContent).not.toContain("Action:**");
    expect(panel.textContent).not.toContain("Signal: BULLISH");
  });

  it("12. RTL TickerComparePanel collapses stub-only primary and peer cards cleanly to fallback labels with zero stub leakage", async () => {
    const stubPrimary: SignalCard[] = [
      makeCard({
        id: 20931,
        ticker: "NVDA",
        agent_id: 1,
        key_catalyst: "**Ticker:** NVDA",
        key_risk: "**Verdict:** BUY",
        horizons: {
          short: {
            stance: "BUY",
            conviction: 4,
            invalidated_if: "Action:** HOLD",
          },
        },
      }),
    ];

    const stubPeer: SignalCard[] = [
      makeCard({
        id: 20932,
        ticker: "0700.HK",
        agent_id: 1,
        key_catalyst: "Signal: BULLISH",
        key_risk: "Ticker:** 0700.HK",
        horizons: {
          short: {
            stance: "HOLD",
            conviction: 3,
            invalidated_if: "**Verdict:** HOLD",
          },
        },
        price_snapshot: [{ ticker: "0700.HK", price: 412.6, currency: "HKD" }],
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: stubPeer,
      total: stubPeer.length,
      page: 1,
      page_size: 20,
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={stubPrimary}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const primaryCol = screen.getByTestId("compare-col-primary");
    const peerCol = screen.getByTestId("compare-col-peer");

    await waitFor(() => {
      expect(peerCol).toHaveTextContent("No primary catalyst stated.");
    });

    expect(primaryCol).toHaveTextContent("No primary catalyst stated.");
    expect(primaryCol).toHaveTextContent("No invalidation risk stated.");
    expect(peerCol).toHaveTextContent("No invalidation risk stated.");

    const panel = screen.getByTestId("ticker-compare-panel");
    expect(panel.textContent).not.toContain("Ticker:**");
    expect(panel.textContent).not.toContain("Ticker:");
    expect(panel.textContent).not.toContain("Verdict:");
    expect(panel.textContent).not.toContain("Action:");
    expect(panel.textContent).not.toContain("Signal: BULLISH");
  });

  it("13. RTL TickerComparePanel sanitizes horizons.short.invalidated_if fallback when key_risk is a metadata stub", async () => {
    const primaryCards: SignalCard[] = [
      makeCard({
        id: 20941,
        ticker: "NVDA",
        agent_id: 1,
        key_catalyst: "Analysis: Hyperscaler rack orders expand into Q4 [1].",
        key_risk: "Ticker:** NVDA",
        horizons: {
          short: {
            stance: "BUY",
            conviction: 4,
            invalidated_if:
              "**Verdict:** BUY — Close below $185.00 support invalidates breakout [1].",
          },
        },
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 20,
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={primaryCards}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const primaryCol = screen.getByTestId("compare-col-primary");
    await waitFor(() => {
      expect(screen.getByTestId("compare-col-peer")).toHaveTextContent(
        "No specialist runs for MSFT yet",
      );
    });
    expect(primaryCol).toHaveTextContent(
      "Hyperscaler rack orders expand into Q4.",
    );
    expect(primaryCol).toHaveTextContent(
      "Close below $185.00 support invalidates breakout.",
    );
    expect(primaryCol.textContent).not.toContain("Ticker:**");
    expect(primaryCol.textContent).not.toContain("Verdict:**");
    expect(primaryCol.textContent).not.toContain("Analysis:");
  });

  it("14. buildCompareBriefMarkdown sanitizes stub-only and prefixed catalyst/risk cells while preserving ticker headers and pipe escaping", () => {
    const primary = makeColumnMetrics({
      ticker: "NVDA",
      topCatalyst: "**Ticker:** NVDA",
      invalidationRisk: "**Verdict:** BUY — Export licensing delays [1]",
    });
    const peer = makeColumnMetrics({
      ticker: "0700.HK",
      subtitle: "Tencent 騰訊",
      currencyPrefix: "HK$",
      topCatalyst: "CoWoS | Video Accounts ad load [SOURCE: HKEX].",
      invalidationRisk: "Action:** HOLD",
    });

    const md = buildCompareBriefMarkdown(primary, peer);
    expect(md).toContain("| Metric | NVDA | 0700.HK |");
    expect(md).toContain(
      "| Key Catalyst | — | CoWoS \\| Video Accounts ad load. |",
    );
    expect(md).toContain("| Primary Risk | Export licensing delays | — |");
    expect(md).not.toContain("Ticker:**");
    expect(md).not.toContain("Verdict:**");
    expect(md).not.toContain("Action:**");
    expect(md).not.toContain("[1]");
  });

  it("15. Share Compare PNG export passes sanitized keyCatalyst (clean prose or null, zero raw stubs)", async () => {
    const shareSpy = vi
      .spyOn(shareCardExport, "downloadCompareShareCardPng")
      .mockResolvedValue(true);

    const primaryCards: SignalCard[] = [
      makeCard({
        id: 20951,
        ticker: "NVDA",
        agent_id: 1,
        key_catalyst: "**Ticker:** NVDA — Strong data-center growth [1]",
      }),
    ];
    const peerCards: SignalCard[] = [
      makeCard({
        id: 20952,
        ticker: "0700.HK",
        agent_id: 1,
        key_catalyst: "**Verdict:** BUY",
        price_snapshot: [{ ticker: "0700.HK", price: 412.6, currency: "HKD" }],
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: peerCards,
      total: peerCards.length,
      page: 1,
      page_size: 20,
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={primaryCards}
        agents={CORE_AGENTS}
        initialPeerTicker="0700.HK"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const shareBtn = await screen.findByTestId("compare-share-card-btn");
    fireEvent.click(shareBtn);

    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledTimes(1);
    });

    const payload = shareSpy.mock.calls[0][0];
    expect(payload.legA.keyCatalyst).toBe("Strong data-center growth");
    expect(payload.legB.keyCatalyst).toBeNull();
  });

  it("16. TickerComparePanel uses solid opaque emerald dark:bg-[#0d241b] on Both Reviewed and brushed-gold active pills", async () => {
    const primaryCards: SignalCard[] = [
      makeCard({
        id: 20961,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 5,
        confidence: 0.92,
      }),
    ];
    const peerCards: SignalCard[] = [
      makeCard({
        id: 20962,
        ticker: "MSFT",
        agent_id: 1,
        signal: "NEUTRAL",
        conviction: 3,
        confidence: 0.78,
        price_snapshot: [{ ticker: "MSFT", price: 448.2, currency: "USD" }],
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: peerCards,
      total: peerCards.length,
      page: 1,
      page_size: 20,
    });

    renderWithProviders(
      <TickerComparePanel
        primaryTicker="NVDA"
        primaryCards={primaryCards}
        agents={CORE_AGENTS}
        initialPeerTicker="MSFT"
        onSwapPrimary={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const reviewBtn = await screen.findByTestId("compare-mark-both-reviewed-btn");
    fireEvent.click(reviewBtn);

    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn.className).toContain("bg-emerald-50");
    expect(reviewBtn.className).toContain("text-emerald-800");
    expect(reviewBtn.className).toContain("dark:bg-[#0d241b]");
    expect(reviewBtn.className).toContain("dark:text-emerald-300");
    expect(reviewBtn.className).not.toMatch(/dark:bg-emerald-950\//);

    // Active peer chip uses brushed-gold active tokens
    const activePeerChip = screen.getByRole("button", { name: "MSFT" });
    expect(activePeerChip).toHaveAttribute("aria-pressed", "true");
    expect(activePeerChip).toHaveClass(...GOLD_ACTIVE_CLASSES);

    // Column Ask Chat & Size Winner link use solid brushed-gold tokens
    const askChatBtn = screen.getByRole("button", { name: /ask chat about NVDA/i });
    expect(askChatBtn).toHaveClass(...GOLD_ACTIVE_CLASSES);

    const sizeWinnerLink = screen.getByTestId("compare-size-winner-link");
    expect(sizeWinnerLink).toHaveClass(...GOLD_ACTIVE_CLASSES);
  });
});

// ── Group C: Source Hygiene & DOM Guardrails (4 tests) ───────────────────────

describe("Group C: Source hygiene & DOM guardrails across TickerHoverPeek and TickerComparePanel", () => {
  const hoverPeekPath = path.resolve(
    __dirname,
    "../components/TickerHoverPeek.tsx",
  );
  const comparePanelPath = path.resolve(
    __dirname,
    "../components/TickerComparePanel.tsx",
  );

  it("17. both TickerHoverPeek.tsx and TickerComparePanel.tsx import and delegate to sanitizeThesisPreview from @/lib/citations", () => {
    for (const filePath of [hoverPeekPath, comparePanelPath]) {
      const source = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      expect(source, `${path.basename(filePath)} must import sanitizeThesisPreview`).toMatch(
        /import\s*\{[^}]*\bsanitizeThesisPreview\b[^}]*\}\s*from\s*["']@\/lib\/citations["']/,
      );
      expect(source, `${path.basename(filePath)} must call sanitizeThesisPreview`).toMatch(
        /\bsanitizeThesisPreview\s*\(/,
      );
    }
  });

  it("18. zero .al-glass, zero backdrop-blur, zero bg-(red|rose|amber|emerald)-500/(10|15|20), and zero dark:bg-(emerald|rose|red|amber)-950/ in both components", () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
    const translucent500Re = /\bbg-(?:red|rose|amber|emerald)-500\/(?:10|15|20)\b/;
    const translucent950Re = /\bdark:(?:hover:)?bg-(?:emerald|rose|red|amber)-950\//;

    for (const filePath of [hoverPeekPath, comparePanelPath]) {
      const source = stripTsxComments(fs.readFileSync(filePath, "utf8"));
      const label = path.basename(filePath);
      expect(source, `${label} must not contain .${FORBIDDEN_GLASS}`).not.toMatch(glassRe);
      expect(source, `${label} must not contain ${FORBIDDEN_BLUR}`).not.toMatch(blurRe);
      expect(
        source,
        `${label} must not contain translucent bg-(red|rose|amber|emerald)-500/(10|15|20)`,
      ).not.toMatch(translucent500Re);
      expect(
        source,
        `${label} must not contain translucent dark:bg-(emerald|rose|red|amber)-950/`,
      ).not.toMatch(translucent950Re);
    }
  });

  it("19. enforces zero nested interactive controls (a button, button a, a a, button button) across rendered TickerHoverPeek and TickerComparePanel", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({
          id: 20992,
          ticker: "MSFT",
          agent_id: 1,
          price_snapshot: [{ ticker: "MSFT", price: 448.2, currency: "USD" }],
        }),
      ],
      total: 1,
      page: 1,
      page_size: 20,
    });

    const { container } = renderWithProviders(
      <>
        <TickerHoverPeek
          ticker="NVDA"
          signal="BULLISH"
          spotPrice={196.4}
          thesis="Blackwell demand remains strong."
        >
          <a href="/tickers?ticker=NVDA">NVDA</a>
        </TickerHoverPeek>
        <TickerComparePanel
          primaryTicker="NVDA"
          primaryCards={[makeCard({ id: 20991 })]}
          agents={CORE_AGENTS}
          initialPeerTicker="MSFT"
          onSwapPrimary={vi.fn()}
          onClose={vi.fn()}
        />
      </>,
    );

    await screen.findByTestId("compare-mark-both-reviewed-btn");
    assertZeroNestedInteractiveControls(container);
  });

  it("20. enforces zero private local paths across TickerHoverPeek.tsx, TickerComparePanel.tsx, and this test file", () => {
    const files = [hoverPeekPath, comparePanelPath, __filename];
    for (const filePath of files) {
      const source = fs.readFileSync(filePath, "utf8");
      const label = path.basename(filePath);
      expect(source, `${label} must not leak Windows user paths`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(source, `${label} must not leak macOS user paths`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(source, `${label} must not leak Linux home paths`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
    }
  });
});
