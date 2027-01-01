/**
 * Unit + integration tests for Cycle 84 Track 84C:
 * Pinned Stock Ideas (`★ Pin` / `★ Pinned`) across:
 * - SSR-safe `pinned-tickers-store.ts`
 * - Sticky `TickerDeskJumpBar.tsx` (`jump-bar-pin-btn`)
 * - `CommandPalette.tsx` (`PINNED IDEAS (N)` + bilingual queries + portfolio/ticker dedupe + Clear)
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  MAX_PINNED_TICKERS,
  PINNED_TICKERS_CHANGE_EVENT,
  PINNED_TICKERS_STORAGE_KEY,
  clearPinnedTickers,
  isTickerPinned,
  readPinnedTickers,
  removePinnedTicker,
  togglePinnedTicker,
  usePinnedTickers,
} from "@/lib/pinned-tickers-store";
import { TickerDeskJumpBar } from "@/components/TickerDeskJumpBar";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
}));

import * as api from "@/lib/api";
import { CommandPalette } from "@/components/CommandPalette";

function MarketObserver() {
  const { market } = useMarket();
  return <span data-testid="active-market">{market}</span>;
}

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <MarketObserver />
        {ui}
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler rack demand stays elevated.",
    key_catalyst: "CoWoS expansion",
    key_risk: "Export controls",
    confidence: 0.87,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-20T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPinnedTickers();
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. pinned-tickers-store Unit & Sync Tests ────────────────────────────────

describe("pinned-tickers-store", () => {
  it("normalizes uppercase/trimmed symbols, deduplicates, orders newest-first, and enforces the max-12 cap", () => {
    expect(MAX_PINNED_TICKERS).toBe(12);
    expect(readPinnedTickers()).toEqual([]);

    // Blank strings are ignored
    expect(togglePinnedTicker("   ")).toBe(false);
    expect(readPinnedTickers()).toEqual([]);

    // Normalization + newest-first ordering
    expect(togglePinnedTicker("  nvda ")).toBe(true);
    expect(togglePinnedTicker(" 0700.hk ")).toBe(true);
    expect(togglePinnedTicker("msft")).toBe(true);

    expect(readPinnedTickers()).toEqual(["MSFT", "0700.HK", "NVDA"]);
    expect(isTickerPinned("nvda")).toBe(true);
    expect(isTickerPinned(" 0700.HK ")).toBe(true);
    expect(isTickerPinned("AAPL")).toBe(false);

    // Toggle off existing ticker
    expect(togglePinnedTicker("NVDA")).toBe(false);
    expect(isTickerPinned("NVDA")).toBe(false);
    expect(readPinnedTickers()).toEqual(["MSFT", "0700.HK"]);

    // Remove single ticker + no-op on unknown ticker
    removePinnedTicker(" 0700.hk ");
    expect(readPinnedTickers()).toEqual(["MSFT"]);
    removePinnedTicker("UNKNOWN");
    expect(readPinnedTickers()).toEqual(["MSFT"]);

    // Max-12 cap: pin 13 more tickers -> newest 12 retained, oldest evicted
    clearPinnedTickers();
    for (let i = 1; i <= 14; i += 1) {
      expect(togglePinnedTicker(`T${i}`)).toBe(true);
    }
    const capped = readPinnedTickers();
    expect(capped).toHaveLength(12);
    expect(capped[0]).toBe("T14");
    expect(capped[11]).toBe("T3");
    expect(capped).not.toContain("T1");
    expect(capped).not.toContain("T2");

    // Dirty / duplicate / corrupt localStorage payloads are sanitized safely
    window.localStorage.setItem(
      PINNED_TICKERS_STORAGE_KEY,
      JSON.stringify([
        " nvda ",
        "NVDA",
        "",
        123,
        null,
        "0700.hk",
        "0700.HK",
        "tsla",
      ]),
    );
    expect(readPinnedTickers()).toEqual(["NVDA", "0700.HK", "TSLA"]);

    window.localStorage.setItem(PINNED_TICKERS_STORAGE_KEY, "{invalid-json");
    expect(readPinnedTickers()).toEqual([]);

    // Clear removes storage key cleanly
    togglePinnedTicker("NVDA");
    expect(window.localStorage.getItem(PINNED_TICKERS_STORAGE_KEY)).not.toBeNull();
    clearPinnedTickers();
    expect(readPinnedTickers()).toEqual([]);
    expect(window.localStorage.getItem(PINNED_TICKERS_STORAGE_KEY)).toBeNull();
  });

  it("syncs usePinnedTickers across custom events and cross-tab storage events with a memoized snapshot reference", () => {
    const customEvents: number[] = [];
    const onCustom = () => customEvents.push(1);
    window.addEventListener(PINNED_TICKERS_CHANGE_EVENT, onCustom);

    try {
      const { result, rerender } = renderHook(() => usePinnedTickers());
      expect(result.current).toEqual([]);
      const firstRef = result.current;

      // Re-rendering without store changes returns the exact same cached array reference
      rerender();
      expect(result.current).toBe(firstRef);

      // Same-tab toggle dispatches mp-pinned-tickers-change and updates hook
      act(() => {
        togglePinnedTicker("NVDA");
      });
      expect(customEvents.length).toBeGreaterThanOrEqual(1);
      expect(result.current).toEqual(["NVDA"]);
      const nvdaRef = result.current;
      rerender();
      expect(result.current).toBe(nvdaRef);

      // Cross-tab storage event for an unrelated key keeps exact cached reference
      act(() => {
        window.dispatchEvent(
          new StorageEvent("storage", { key: "unrelated-storage-key" }),
        );
      });
      expect(result.current).toBe(nvdaRef);

      // Cross-tab storage event for PINNED_TICKERS_STORAGE_KEY updates hook immediately
      act(() => {
        window.localStorage.setItem(
          PINNED_TICKERS_STORAGE_KEY,
          JSON.stringify(["0700.HK", "LLY"]),
        );
        window.dispatchEvent(
          new StorageEvent("storage", { key: PINNED_TICKERS_STORAGE_KEY }),
        );
      });
      expect(result.current).toEqual(["0700.HK", "LLY"]);

      // Clear updates hook back to empty
      act(() => {
        clearPinnedTickers();
      });
      expect(result.current).toEqual([]);
    } finally {
      window.removeEventListener(PINNED_TICKERS_CHANGE_EVENT, onCustom);
    }
  });
});

// ── 2. TickerDeskJumpBar Pin Toggle Tests ────────────────────────────────────

describe("TickerDeskJumpBar ★ Pin / ★ Pinned toggle", () => {
  it("toggles aria-pressed, Pin ↔ Pinned, brushed-gold style, tick audio, print:hidden, and zero al-glass", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <TickerDeskJumpBar ticker="0700.HK" onOpenBuyCheck={vi.fn()} />,
    );

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    expect(bar.className).not.toContain("al-glass");
    expect(bar.innerHTML).not.toContain("al-glass");
    expect(bar.innerHTML).not.toContain("backdrop-blur");

    const pinBtn = screen.getByTestId("jump-bar-pin-btn");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("title", "Pin ticker for quick Cmd+K access");
    expect(pinBtn.className).toContain("print:hidden");
    expect(pinBtn.className).not.toContain("al-glass");

    const starSvg = pinBtn.querySelector("svg");
    expect(starSvg).not.toBeNull();
    expect(starSvg).toHaveAttribute("fill", "none");

    // Click -> pins 0700.HK with brushed-gold filled star and plays tick
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("title", "Unpin ticker");
    expect(pinBtn.style.color).toBe("var(--al-gold)");
    expect(pinBtn.querySelector("svg")).toHaveAttribute("fill", "currentColor");
    expect(isTickerPinned("0700.HK")).toBe(true);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Switching to another unpinned ticker updates button state cleanly
    rerender(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");

    // Switching back to 0700.HK preserves pinned state, and clicking unpins cleanly
    rerender(<TickerDeskJumpBar ticker="0700.HK" onOpenBuyCheck={vi.fn()} />);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");

    soundSpy.mockClear();
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("title", "Pin ticker for quick Cmd+K access");
    expect(pinBtn.style.color).toBe("");
    expect(isTickerPinned("0700.HK")).toBe(false);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });
});

// ── 3. CommandPalette PINNED IDEAS (N) Tests ─────────────────────────────────

describe("CommandPalette PINNED IDEAS (N) section", () => {
  it("stays completely hidden when 0 tickers are pinned and never spawns bogus Analyze rows on bilingual pinned queries", () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    const dialog = screen.getByRole("dialog", { name: /command palette/i });
    const input = within(dialog).getByLabelText(/search commands and tickers/i);

    // Empty query with 0 pinned -> completely hidden, zero clutter
    expect(within(dialog).queryByTestId("cmdk-pinned-group")).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/PINNED IDEAS/i)).not.toBeInTheDocument();

    // Bilingual pinned queries with 0 pinned still never spawn bogus Analyze rows
    for (const term of ["pinned", "PINNED", "pin", "bookmark", "stalk", "書籤", "收藏"]) {
      fireEvent.change(input, { target: { value: term } });
      expect(within(dialog).queryByTestId("cmdk-pinned-group")).not.toBeInTheDocument();
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
    }
  });

  it("shows up to 6 pinned US & HKEX tickers with live signals, switches market on click, matches bilingual queries, deduplicates against YOUR PORTFOLIO & Quick Tickers, and clears via cmdk-pinned-clear-btn", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({ id: 501, ticker: "NVDA", signal: "BULLISH", conviction: 5, confidence: 0.91 }),
        makeSignalCard({ id: 502, ticker: "0700.HK", signal: "BULLISH", conviction: 4, confidence: 0.85 }),
        makeSignalCard({ id: 503, ticker: "TSLA", signal: "BEARISH", conviction: 3, confidence: 0.78 }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Pin 7 tickers -> newest 6 displayed in cmdk-pinned-group (PINNED IDEAS (7))
    for (const sym of ["AMD", "META", "AVGO", "LLY", "TSLA", "0700.HK", "NVDA"]) {
      togglePinnedTicker(sym);
    }

    renderWithProviders(<CommandPalette />);

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    let dialog = screen.getByRole("dialog", { name: /command palette/i });
    let input = within(dialog).getByLabelText(/search commands and tickers/i);

    // 1. Empty query renders PINNED IDEAS (7) capped at 6 rows, newest first, zero duplicate hrefs
    const pinnedGroup = within(dialog).getByTestId("cmdk-pinned-group");
    expect(pinnedGroup).toHaveTextContent("PINNED IDEAS (7)");

    const pinnedOptions = within(pinnedGroup).getAllByRole("option");
    expect(pinnedOptions).toHaveLength(6);
    expect(pinnedOptions[0]).toHaveTextContent("★ NVDA");
    expect(pinnedOptions[0]).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(pinnedOptions[1]).toHaveTextContent("★ 0700.HK");
    expect(pinnedOptions[1]).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(pinnedOptions[2]).toHaveTextContent("★ TSLA");
    expect(within(pinnedGroup).queryByText("★ AMD")).not.toBeInTheDocument();

    // Live signal pills hydrate inside PINNED IDEAS
    await waitFor(() => {
      expect(
        within(pinnedOptions[0]).getByTestId("cmd-ticker-signal-NVDA"),
      ).toHaveTextContent(/BULLISH/i);
      expect(
        within(pinnedOptions[1]).getByTestId("cmd-ticker-signal-0700.HK"),
      ).toHaveTextContent(/BULLISH/i);
    });

    // Zero duplicate hrefs across the entire idle palette (pinned tickers deduped from Quick Tickers)
    const allIdleHrefs = within(dialog)
      .getAllByRole("option")
      .map((opt) => opt.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    expect(new Set(allIdleHrefs).size).toBe(allIdleHrefs.length);

    // 2. Bilingual queries surface PINNED IDEAS without bogus Analyze rows or duplicate routes
    for (const term of ["pinned", "pin", "bookmark", "stalk", "書籤", "收藏"]) {
      fireEvent.change(input, { target: { value: term } });
      const group = within(dialog).getByTestId("cmdk-pinned-group");
      expect(group).toHaveTextContent("PINNED IDEAS (7)");
      const opts = within(group).getAllByRole("option");
      expect(opts).toHaveLength(6);
      expect(opts[0]).toHaveTextContent("★ NVDA");
      expect(opts[0]).toHaveAttribute("aria-selected", "true");
      expect(
        within(dialog).queryByText(new RegExp(`Analyze ${term.toUpperCase()}`, "i")),
      ).not.toBeInTheDocument();
      const queryHrefs = within(dialog)
        .getAllByRole("option")
        .map((opt) => opt.getAttribute("href"))
        .filter((href): href is string => Boolean(href));
      expect(new Set(queryHrefs).size).toBe(queryHrefs.length);
    }

    // 3. Clicking ★ 0700.HK switches active market to hk, plays tick, and closes palette
    fireEvent.change(input, { target: { value: "書籤" } });
    const hkOption = within(within(dialog).getByTestId("cmdk-pinned-group")).getByRole(
      "option",
      { name: /★ 0700\.HK/i },
    );
    soundSpy.mockClear();
    expect(screen.getByTestId("active-market")).toHaveTextContent("us");
    fireEvent.click(hkOption);
    expect(screen.getByTestId("active-market")).toHaveTextContent("hk");
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByRole("dialog", { name: /command palette/i })).not.toBeInTheDocument();

    // 4. Deduplication against YOUR PORTFOLIO: NVDA & 0700.HK held -> omitted from PINNED IDEAS on empty query
    act(() => {
      clearPinnedTickers();
      togglePinnedTicker("TSLA");
      togglePinnedTicker("0700.HK");
      togglePinnedTicker("NVDA");

      window.localStorage.setItem(
        "marketpulse-portfolio-holdings-v1",
        JSON.stringify({
          holdings: [
            { id: "h1", ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD", addedAt: "2026-01-15T00:00:00Z" },
            { id: "h2", ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD", addedAt: "2026-01-16T00:00:00Z" },
          ],
          idleCashUsd: 5000,
          idleCashHkd: 40000,
        }),
      );
      window.dispatchEvent(new Event("mp-portfolio-change"));
    });

    fireEvent.click(screen.getByRole("button", { name: /open command palette/i }));
    dialog = screen.getByRole("dialog", { name: /command palette/i });
    input = within(dialog).getByLabelText(/search commands and tickers/i);

    const portfolioGroup = within(dialog).getByTestId("cmdk-portfolio-group");
    expect(portfolioGroup).toHaveTextContent("YOUR PORTFOLIO (2)");

    const dedupedPinnedGroup = within(dialog).getByTestId("cmdk-pinned-group");
    const dedupedPinnedOpts = within(dedupedPinnedGroup).getAllByRole("option");
    expect(dedupedPinnedOpts).toHaveLength(1);
    expect(dedupedPinnedOpts[0]).toHaveTextContent("★ TSLA");
    expect(within(dedupedPinnedGroup).queryByText(/★ NVDA/)).not.toBeInTheDocument();
    expect(within(dedupedPinnedGroup).queryByText(/★ 0700\.HK/)).not.toBeInTheDocument();

    // Zero duplicate hrefs across YOUR PORTFOLIO + PINNED IDEAS + Quick Tickers + Recent
    const combinedHrefs = within(dialog)
      .getAllByRole("option")
      .map((opt) => opt.getAttribute("href"))
      .filter((href): href is string => Boolean(href));
    expect(new Set(combinedHrefs).size).toBe(combinedHrefs.length);

    // 5. Clicking Clear (cmdk-pinned-clear-btn) clears all pinned tickers, plays tick, and hides group
    soundSpy.mockClear();
    const clearBtn = within(dedupedPinnedGroup).getByTestId("cmdk-pinned-clear-btn");
    fireEvent.click(clearBtn);

    expect(readPinnedTickers()).toEqual([]);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(within(dialog).queryByTestId("cmdk-pinned-group")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(input);
  });
});
