/**
 * Unit + integration tests for Milestone Cycle 85 Track 85B:
 * - Home `★ Pinned Ideas` Quick-Watch Ribbon (`PinnedIdeasRibbon.tsx`)
 * - `30s` Blitz Drawer live `★ Pin` / `★ Pinned` toggle (`InstantThesisPulseModal.tsx`)
 * - Home mounting (`app/page.tsx`) + strict Next.js 16 `default`-only export invariant
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import {
  InstantThesisPulseModal,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import {
  buildPinnedIdeasMarkdown,
  PinnedIdeasRibbon,
} from "@/components/PinnedIdeasRibbon";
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
  fetchSignalCard: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
}));

let nextCardId = 1;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} near-term catalyst.`,
    key_risk: `${ticker} invalidation risk.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-12-23T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function makePerformance(): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 10,
      scored: 8,
      pending: 2,
      correct: 6,
      directional_scored: 8,
      directional_correct: 6,
    },
    hit_rate: 0.75,
    directional_hit_rate: 0.75,
    wilson_low: 0.41,
    wilson_high: 0.93,
    p_value_vs_coin: 0.25,
    significant: false,
    avg_followed_return_pct: 2.0,
    median_followed_return_pct: 1.5,
    avg_excess_followed_pct: 1.1,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 0.9,
    },
    brier_score: 0.18,
    information_coefficient: 0.14,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -2.0,
    sharpe: 1.2,
    turnover: 8,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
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
  nextCardId = 1;
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearTickerNotes();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  mockPush.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  clearPinnedTickers();
  clearTickerNotes();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. PinnedIdeasRibbon Component Tests ─────────────────────────────────────

describe("PinnedIdeasRibbon", () => {
  it("returns null with zero chrome when 0 tickers are pinned", () => {
    const { container } = render(<PinnedIdeasRibbon />);
    expect(container).toBeEmptyDOMElement();
    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();
  });

  it("renders solid-opaque ribbon for LLY & 9988.HK with zero al-glass, print:hidden, zero nested anchors, live signal dot, 30s trigger, individual unpin, Clear, and tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onOpenQuickBrief = vi.fn();

    // Pin LLY first, then 9988.HK, then uncovered AMD -> newest-first order: AMD, 9988.HK, LLY
    togglePinnedTicker("LLY");
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("AMD");

    const cardsByTicker = new Map<string, SignalCard[]>([
      [
        "LLY",
        [
          makeSignalCard("LLY", 1, "BULLISH"),
          makeSignalCard("LLY", 2, "BULLISH"),
          makeSignalCard("LLY", 3, "NEUTRAL"),
        ],
      ],
      [
        "9988.HK",
        [
          makeSignalCard("9988.HK", 1, "BEARISH"),
          makeSignalCard("9988.HK", 2, "BEARISH"),
          makeSignalCard("9988.HK", 3, "NEUTRAL"),
        ],
      ],
    ]);

    render(
      <PinnedIdeasRibbon
        cardsByTicker={cardsByTicker}
        onOpenQuickBrief={onOpenQuickBrief}
      />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(ribbon).toHaveTextContent("STALKING · PINNED IDEAS (3)");

    // Print hiding + solid-opaque surface invariant (ZERO al-glass / backdrop-blur)
    expect(ribbon.className).toContain("print:hidden");
    expect(ribbon.className).toContain("bg-white");
    expect(ribbon.className).toContain("dark:bg-[#161e2e]");
    expect(ribbon.className).not.toContain("al-glass");
    expect(ribbon.innerHTML).not.toContain("al-glass");
    expect(ribbon.innerHTML).not.toContain("backdrop-blur");

    // Mobile 390x844 safe wrapping constraints
    expect(ribbon.className).toContain("min-w-0");
    expect(ribbon.className).toContain("max-w-full");

    // Zero nested interactive anchors or buttons inside anchors
    expect(ribbon.querySelectorAll("a a")).toHaveLength(0);
    expect(ribbon.querySelectorAll("a button")).toHaveLength(0);
    expect(ribbon.querySelectorAll("button a")).toHaveLength(0);

    // LLY chip: link + BULLISH signal dot + sibling 30s trigger + sibling unpin button
    const llyChip = within(ribbon).getByTestId("home-pinned-chip-LLY");
    const llyLink = within(llyChip).getByRole("link", { name: /LLY/i });
    expect(llyLink).toHaveAttribute("href", "/tickers?ticker=LLY");
    const llyDot = within(llyChip).getByTestId("home-pinned-signal-dot-LLY");
    expect(llyDot).toHaveAttribute("data-signal", "BULLISH");

    const lly30sBtn = within(llyChip).getByTestId("home-pinned-30s-LLY");
    expect(lly30sBtn.closest("a")).toBeNull();
    fireEvent.click(lly30sBtn);
    expect(onOpenQuickBrief).toHaveBeenCalledWith("LLY", ["9988.HK", "LLY"]);

    // 9988.HK chip: link + BEARISH signal dot + sibling 30s trigger + sibling unpin button
    const hkChip = within(ribbon).getByTestId("home-pinned-chip-9988.HK");
    const hkLink = within(hkChip).getByRole("link", { name: /9988\.HK/i });
    expect(hkLink).toHaveAttribute("href", "/tickers?ticker=9988.HK");
    const hkDot = within(hkChip).getByTestId("home-pinned-signal-dot-9988.HK");
    expect(hkDot).toHaveAttribute("data-signal", "BEARISH");

    const hk30sBtn = within(hkChip).getByTestId("home-pinned-30s-9988.HK");
    expect(hk30sBtn.closest("a")).toBeNull();
    fireEvent.click(hk30sBtn);
    expect(onOpenQuickBrief).toHaveBeenCalledWith("9988.HK", ["9988.HK", "LLY"]);

    // Uncovered AMD chip: link + unpin button only (no signal dot, no 30s button)
    const amdChip = within(ribbon).getByTestId("home-pinned-chip-AMD");
    expect(
      within(amdChip).getByRole("link", { name: /AMD/i }),
    ).toHaveAttribute("href", "/tickers?ticker=AMD");
    expect(
      within(amdChip).queryByTestId("home-pinned-signal-dot-AMD"),
    ).not.toBeInTheDocument();
    expect(
      within(amdChip).queryByTestId("home-pinned-30s-AMD"),
    ).not.toBeInTheDocument();

    // Individual × unpin button removes only LLY and plays tick audio
    soundSpy.mockClear();
    const llyUnpinBtn = within(llyChip).getByTestId("home-pinned-unpin-LLY");
    expect(llyUnpinBtn).toHaveAttribute("aria-label", "Unpin LLY");
    expect(llyUnpinBtn.closest("a")).toBeNull();
    fireEvent.click(llyUnpinBtn);

    expect(isTickerPinned("LLY")).toBe(false);
    expect(readPinnedTickers()).toEqual(["AMD", "9988.HK"]);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      within(ribbon).queryByTestId("home-pinned-chip-LLY"),
    ).not.toBeInTheDocument();
    expect(ribbon).toHaveTextContent("STALKING · PINNED IDEAS (2)");

    // Clear button empties store, plays tick audio, and collapses ribbon to null
    soundSpy.mockClear();
    const clearBtn = within(ribbon).getByTestId("home-pinned-clear-btn");
    fireEvent.click(clearBtn);

    expect(readPinnedTickers()).toEqual([]);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();
  });
});

// ── 2. InstantThesisPulseModal pulse-pin-btn <-> PinnedIdeasRibbon Live Sync ─

describe("InstantThesisPulseModal ★ Pin toggle live sync with PinnedIdeasRibbon", () => {
  it("toggles pinned-tickers-store live via pulse-pin-btn, plays tick audio, and syncs immediately with PinnedIdeasRibbon", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const llyCards = [
      makeSignalCard("LLY", 1, "BULLISH"),
      makeSignalCard("LLY", 2, "BULLISH"),
    ];
    const cardsByTicker = { LLY: llyCards };

    renderWithProviders(
      <>
        <PinnedIdeasRibbon cardsByTicker={cardsByTicker} />
        <InstantThesisPulseModal
          ticker="LLY"
          companyName="Eli Lilly"
          cards={llyCards}
          onClose={vi.fn()}
        />
      </>,
    );

    // Clean start: ribbon hidden, pulse-pin-btn unpinned
    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(drawer.innerHTML).not.toContain("al-glass");

    const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn.className).toContain("print:hidden");
    expect(pinBtn.className).not.toContain("al-glass");

    // Click pulse-pin-btn -> pins LLY, plays tick, flips to Pinned, and mounts PinnedIdeasRibbon immediately
    fireEvent.click(pinBtn);

    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(isTickerPinned("LLY")).toBe(true);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(ribbon).toHaveTextContent("STALKING · PINNED IDEAS (1)");
    expect(
      within(ribbon).getByTestId("home-pinned-chip-LLY"),
    ).toBeInTheDocument();
    expect(
      within(ribbon).getByTestId("home-pinned-signal-dot-LLY"),
    ).toHaveAttribute("data-signal", "BULLISH");

    // Unpinning from PinnedIdeasRibbon syncs pulse-pin-btn back to Pin immediately
    soundSpy.mockClear();
    fireEvent.click(within(ribbon).getByTestId("home-pinned-unpin-LLY"));

    expect(isTickerPinned("LLY")).toBe(false);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");

    // Re-pin then toggle off directly from pulse-pin-btn
    soundSpy.mockClear();
    fireEvent.click(pinBtn);
    expect(isTickerPinned("LLY")).toBe(true);
    expect(screen.getByTestId("home-pinned-ideas-ribbon")).toBeInTheDocument();

    fireEvent.click(pinBtn);
    expect(isTickerPinned("LLY")).toBe(false);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByTestId("home-pinned-ideas-ribbon"),
    ).not.toBeInTheDocument();
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });
});

// ── 3. HomePage Mounting & Strict Next.js 16 Export Invariant ────────────────

describe("HomePage PinnedIdeasRibbon integration & export invariant", () => {
  it("exports strictly `default` ONLY from src/app/page.tsx", async () => {
    const pageModule = await import("@/app/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");
  });

  it("mounts PinnedIdeasRibbon on Home, stays hidden when empty, and launches 30s drawer synced with pulse-pin-btn when pinned", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      makeSignalCard("LLY", 1, "BULLISH"),
      makeSignalCard("LLY", 2, "BULLISH"),
      makeSignalCard("9988.HK", 1, "BEARISH"),
      makeSignalCard("9988.HK", 2, "BEARISH"),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 80,
    });
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);

    togglePinnedTicker("LLY");
    togglePinnedTicker("9988.HK");

    const { default: HomePage } = await import("@/app/page");
    renderWithProviders(<HomePage />);

    const ribbon = await screen.findByTestId("home-pinned-ideas-ribbon");
    expect(ribbon).toHaveTextContent("STALKING · PINNED IDEAS (2)");

    // Wait for signal cards to hydrate into ribbon 30s trigger
    const hk30sBtn = await within(ribbon).findByTestId(
      "home-pinned-30s-9988.HK",
    );
    fireEvent.click(hk30sBtn);

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "9988.HK" }),
    ).toBeInTheDocument();

    const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");

    // Unpinning from the drawer updates the mounted Home ribbon live
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(ribbon).toHaveTextContent("STALKING · PINNED IDEAS (1)");
    expect(
      within(ribbon).queryByTestId("home-pinned-chip-9988.HK"),
    ).not.toBeInTheDocument();
    expect(
      within(ribbon).getByTestId("home-pinned-chip-LLY"),
    ).toBeInTheDocument();
  });
});

// ── 4. Cycle 89C: 1-Click Top-2 Compare Bridge & Markdown Copy List ──────────

describe("Cycle 89C: PinnedIdeasRibbon compare bridge & Copy List Markdown", () => {
  it("hides pinned-ribbon-compare-top2 when only 1 ticker is pinned, renders exact compare URL when >= 2 are pinned, and hides again after unpinning to 1", () => {
    togglePinnedTicker("LLY");

    render(<PinnedIdeasRibbon />);

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(
      within(ribbon).queryByTestId("pinned-ribbon-compare-top2"),
    ).not.toBeInTheDocument();

    // Pin a second ticker (9988.HK becomes newest -> top1 = 9988.HK, top2 = LLY)
    act(() => {
      togglePinnedTicker("9988.HK");
    });

    const compareLink = within(ribbon).getByTestId(
      "pinned-ribbon-compare-top2",
    );
    expect(compareLink).toHaveTextContent("Compare 9988.HK vs LLY");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=9988.HK&compare=LLY",
    );
    expect(compareLink.className).toContain("print:hidden");
    expect(compareLink.className).toContain("shrink-0");
    expect(compareLink.className).not.toContain("al-glass");
    expect(compareLink.closest("button")).toBeNull();
    expect(compareLink.querySelectorAll("button")).toHaveLength(0);

    // Unpin 9988.HK -> back to 1 pinned ticker -> compare link disappears cleanly
    fireEvent.click(within(ribbon).getByTestId("home-pinned-unpin-9988.HK"));
    expect(
      within(ribbon).queryByTestId("pinned-ribbon-compare-top2"),
    ).not.toBeInTheDocument();
  });

  it("builds a clean Markdown stalking brief via buildPinnedIdeasMarkdown with header date, signals, conviction, evidence%, notes, and pipe escaping", () => {
    const fixedDate = new Date("2026-12-23T18:00:00.000Z");

    const markdown = buildPinnedIdeasMarkdown(
      [
        {
          ticker: "LLY",
          signal: "BULLISH",
          conviction: 4.5,
          evidencePct: 88,
          note: "Wait for pullback | check GLP-1 supply",
        },
        {
          ticker: "9988.HK",
          signal: "BEARISH",
          conviction: 3,
          evidencePct: 74,
          note: null,
        },
        {
          ticker: "AMD",
          signal: null,
          conviction: null,
          evidencePct: null,
          note: undefined,
        },
      ],
      fixedDate,
    );

    expect(markdown).toContain("# MarketPulse Stalking Ideas (2026-12-23)");
    expect(markdown).toContain("Pinned Ideas: 3");
    expect(markdown).toContain(
      "| Ticker | Signal | Conviction | Evidence | Note |",
    );
    expect(markdown).toContain(
      "| LLY | BULLISH | 4.5/5 | 88% | Wait for pullback \\| check GLP-1 supply |",
    );
    expect(markdown).toContain("| 9988.HK | BEARISH | 3.0/5 | 74% | — |");
    expect(markdown).toContain("| AMD | — | — | — | — |");

    const emptyMarkdown = buildPinnedIdeasMarkdown([], fixedDate);
    expect(emptyMarkdown).toContain("# MarketPulse Stalking Ideas (2026-12-23)");
    expect(emptyMarkdown).toContain("_No pinned ideas._");
  });

  it("copies hydrated live signals + private notes via pinned-ribbon-copy-btn with tick audio, 2s emerald ✓ Copied confirmation, print:hidden, zero al-glass, and timer cleanup on unmount", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    togglePinnedTicker("LLY");
    togglePinnedTicker("9988.HK");
    saveTickerNote("LLY", "Core compounder — buy near 20d SMA");

    const cardsByTicker = new Map<string, SignalCard[]>([
      [
        "LLY",
        [
          makeSignalCard("LLY", 1, "BULLISH", {
            conviction: 4,
            confidence: 0.9,
          }),
          makeSignalCard("LLY", 2, "BULLISH", {
            conviction: 5,
            confidence: 0.84,
          }),
        ],
      ],
      [
        "9988.HK",
        [
          makeSignalCard("9988.HK", 1, "BEARISH", {
            conviction: 3,
            confidence: 0.76,
          }),
        ],
      ],
    ]);

    const { unmount } = render(
      <PinnedIdeasRibbon cardsByTicker={cardsByTicker} />,
    );

    const ribbon = screen.getByTestId("home-pinned-ideas-ribbon");
    expect(ribbon.innerHTML).not.toContain("al-glass");

    const copyBtn = within(ribbon).getByTestId("pinned-ribbon-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy List");
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("shrink-0");
    expect(copyBtn.className).not.toContain("al-glass");
    expect(copyBtn.closest("a")).toBeNull();

    // Click Copy List -> copies Markdown brief, plays tick, flips to emerald ✓ Copied
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedMarkdown).toContain("# MarketPulse Stalking Ideas (");
    expect(copiedMarkdown).toContain(
      "| 9988.HK | BEARISH | 3.0/5 | 76% | — |",
    );
    expect(copiedMarkdown).toContain(
      "| LLY | BULLISH | 4.5/5 | 87% | Core compounder — buy near 20d SMA |",
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("✓ Copied");
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");

    // Still emerald before 2000ms, reverts cleanly at 2000ms
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveTextContent("✓ Copied");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveTextContent("Copy List");
    expect(copyBtn.style.backgroundColor).toBe("");

    // Click again then unmount before 2s -> timer cleans up with zero React state warnings
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("✓ Copied");
    unmount();
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
