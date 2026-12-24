/**
 * Dedicated Vitest suite for MobileNav drawer (Cycle 128 Track 128C):
 * - Drawer open/close, solid opaque zero-glass surface, and portfolio count badge
 * - 1-click Search Stocks & Commands button (mobile-nav-search-btn) -> tick audio, close drawer, Cmd+K dispatch & CommandPalette integration
 * - Conditional dual-market alerts filter (All / HKEX / US) with brushed-gold active chips, row filtering, scoped Markdown copy, and zero-stale auto-reset
 * - Clear Triggered (N) preserving active resting stops/targets intact
 * - Desk audio toggle cue wiring and mobile width-safety checks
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
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  PORTFOLIO_HOLDINGS_CHANGE_EVENT,
  PORTFOLIO_HOLDINGS_STORAGE_KEY,
} from "@/components/AppNav";
import { CommandPalette } from "@/components/CommandPalette";
import { MobileNav } from "@/components/MobileNav";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  DESK_SOUND_STORAGE_KEY,
  isDeskSoundEnabled,
  setDeskSoundEnabled,
} from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  removeLevelAlert,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  removePinnedTicker,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  PORTFOLIO_CHANGE_EVENT,
  PORTFOLIO_STORAGE_KEY,
  clearPortfolioState,
  removePortfolioHolding,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  removeTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";

let mockedPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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
  fetchMarketQuotes: vi.fn(),
  fetchSignals: vi.fn().mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 100,
  }),
}));

const BRUSHED_GOLD_ACTIVE_CLASS =
  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]";

interface MockOscillatorRecord {
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

interface MockAudioHarness {
  ctorCalls: number;
  oscillators: MockOscillatorRecord[];
  restore: () => void;
}

function installMockAudioContext(): MockAudioHarness {
  const originalAudioContext = (window as unknown as Record<string, unknown>)
    .AudioContext;
  const originalWebkitAudioContext = (
    window as unknown as Record<string, unknown>
  ).webkitAudioContext;

  const harness: MockAudioHarness = {
    ctorCalls: 0,
    oscillators: [],
    restore: () => {
      if (originalAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).AudioContext;
      } else {
        (window as unknown as Record<string, unknown>).AudioContext =
          originalAudioContext;
      }
      if (originalWebkitAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).webkitAudioContext;
      } else {
        (window as unknown as Record<string, unknown>).webkitAudioContext =
          originalWebkitAudioContext;
      }
    },
  };

  class MockAudioContext {
    state: AudioContextState = "running";
    currentTime = 1.0;
    destination = {} as AudioDestinationNode;
    resume = vi.fn().mockResolvedValue(undefined);

    constructor() {
      harness.ctorCalls += 1;
    }

    createOscillator(): OscillatorNode {
      const osc: MockOscillatorRecord = {
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      harness.oscillators.push(osc);
      return osc as unknown as OscillatorNode;
    }

    createGain(): GainNode {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode;
    }
  }

  (window as unknown as Record<string, unknown>).AudioContext = MockAudioContext;
  delete (window as unknown as Record<string, unknown>).webkitAudioContext;

  return harness;
}

function mockDualMarketQuotes(options: {
  usRows?: Array<{ ticker: string; price: number }>;
  hkRows?: Array<{ ticker: string; price: number }>;
}) {
  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    const isHk = market === "hk";
    const rows = (isHk ? options.hkRows : options.usRows) ?? [];
    return {
      market: isHk
        ? { id: "hk", name: "Hong Kong", currency: "HKD" }
        : { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_700_000_000,
      count: rows.length,
      rows: rows.map((row) => ({
        ticker: row.ticker,
        sectors: [isHk ? "hk_china_tech" : "us_technology"],
        price: row.price,
        change_1d_pct: -0.6,
        change_1w_pct: 1.1,
        volume: 20_000_000,
        error: null,
      })),
    };
  });
}

function openMobileDrawer(): HTMLElement {
  fireEvent.click(
    screen.getByRole("button", { name: /open navigation menu/i }),
  );
  const drawer = document.getElementById("mobile-nav-drawer");
  expect(drawer).not.toBeNull();
  return drawer!;
}

beforeEach(() => {
  mockedPathname = "/";
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  setDeskSoundEnabled(false);
  document.body.style.overflow = "";
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1_700_000_000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 100,
  });
});

afterEach(() => {
  cleanup();
  setDeskSoundEnabled(false);
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.clearAllMocks();
});

describe("MobileNav drawer (Cycle 128 Track 128C)", () => {
  it("opens and closes via trigger, close button, backdrop, and Escape, enforces solid opaque zero-glass craft, and reflects reactive mobile-nav-portfolio-count badge", () => {
    render(<MobileNav />);

    const trigger = screen.getByRole("button", { name: /open navigation menu/i });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();

    // 1. Open drawer -> solid opaque surface, zero .al-glass / backdrop-blur inside drawer, body scroll locked
    const drawer = openMobileDrawer();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(document.body.style.overflow).toBe("hidden");
    expect(drawer.className).toContain("bg-white");
    expect(drawer.className).toContain("dark:bg-[#161e2e]");
    expect(drawer.className).toContain("opacity-100");
    expect(drawer.style.opacity).toBe("1");
    expect(drawer.style.isolation).toBe("isolate");
    expect(drawer.outerHTML).not.toMatch(/\bal-glass\b/);
    expect(drawer.innerHTML).not.toContain("backdrop-blur");
    expect(drawer.innerHTML).not.toContain("al-surface-card");

    // 2. Portfolio holdings count badge updates reactively (0 -> 3 -> 99+)
    expect(
      within(drawer).queryByTestId("mobile-nav-portfolio-count"),
    ).not.toBeInTheDocument();

    act(() => {
      window.localStorage.setItem(
        PORTFOLIO_HOLDINGS_STORAGE_KEY,
        JSON.stringify([
          { ticker: "NVDA", shares: 10 },
          { ticker: "0700.HK", shares: 200 },
          { ticker: "MSFT", shares: 5 },
        ]),
      );
      window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));
    });
    expect(
      within(drawer).getByTestId("mobile-nav-portfolio-count"),
    ).toHaveTextContent("3");

    act(() => {
      const manyHoldings = Array.from({ length: 105 }, (_, i) => ({
        ticker: `STK${i}`,
        shares: 1,
      }));
      window.localStorage.setItem(
        PORTFOLIO_HOLDINGS_STORAGE_KEY,
        JSON.stringify(manyHoldings),
      );
      window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));
    });
    expect(
      within(drawer).getByTestId("mobile-nav-portfolio-count"),
    ).toHaveTextContent("99+");

    // 3. Close via Escape -> restores body overflow
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(document.body.style.overflow).toBe("");

    // 4. Close via header close X button inside drawer
    const drawer2 = openMobileDrawer();
    const closeBtn = within(drawer2).getByRole("button", {
      name: /close navigation menu/i,
    });
    fireEvent.click(closeBtn);
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("clicks mobile-nav-search-btn to play desk tick audio, close the drawer, and dispatch the exact Cmd+K / Ctrl+K keydown event", () => {
    const audio = installMockAudioContext();
    const capturedEvents: KeyboardEvent[] = [];
    const onKeyDown = (event: KeyboardEvent) => {
      capturedEvents.push(event);
    };
    document.addEventListener("keydown", onKeyDown);

    try {
      // 1. Muted by default -> silent, closes drawer, dispatches Cmd+K/Ctrl+K
      render(<MobileNav />);
      const drawer1 = openMobileDrawer();
      const searchBtn1 = within(drawer1).getByTestId("mobile-nav-search-btn");
      expect(searchBtn1).toHaveTextContent("Search stocks, notes, alerts…");
      expect(searchBtn1).toHaveTextContent("⌘K");
      expect(searchBtn1.className).toContain("min-w-0");
      expect(searchBtn1.className).toContain("max-w-full");
      expect(searchBtn1.querySelector("svg")).not.toBeNull();

      fireEvent.click(searchBtn1);

      expect(document.getElementById("mobile-nav-drawer")).toBeNull();
      expect(audio.oscillators).toHaveLength(0);
      expect(capturedEvents).toHaveLength(1);
      expect(capturedEvents[0].key).toBe("k");
      expect(capturedEvents[0].ctrlKey).toBe(true);
      expect(capturedEvents[0].metaKey).toBe(true);
      expect(capturedEvents[0].bubbles).toBe(true);

      // 2. With desk audio enabled -> plays 880Hz tick cue, closes drawer, dispatches open event
      act(() => {
        setDeskSoundEnabled(true);
      });
      const drawer2 = openMobileDrawer();
      fireEvent.click(within(drawer2).getByTestId("mobile-nav-search-btn"));

      expect(document.getElementById("mobile-nav-drawer")).toBeNull();
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );
      expect(capturedEvents).toHaveLength(2);
      expect(capturedEvents[1].key).toBe("k");
      expect(capturedEvents[1].ctrlKey).toBe(true);
      expect(capturedEvents[1].metaKey).toBe(true);
    } finally {
      document.removeEventListener("keydown", onKeyDown);
      audio.restore();
    }
  });

  it("opens the live CommandPalette dialog end-to-end when clicking mobile-nav-search-btn alongside CommandPalette", () => {
    render(
      <MarketProvider>
        <CommandPalette />
        <MobileNav />
      </MarketProvider>,
    );

    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();

    const drawer = openMobileDrawer();
    fireEvent.click(within(drawer).getByTestId("mobile-nav-search-btn"));

    // Mobile drawer closes and live CommandPalette dialog opens immediately
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    const paletteDialog = screen.getByRole("dialog", {
      name: /command palette/i,
    });
    expect(paletteDialog).toBeInTheDocument();
    expect(
      within(paletteDialog).getByRole("textbox", {
        name: /search commands and tickers/i,
      }),
    ).toBeInTheDocument();

    // Closing CommandPalette via Escape restores body scroll cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: /command palette/i }),
    ).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe("");
  });

  it("hides mobile-nav-alerts-market-filter on single-market (US-only or HKEX-only) alerts", async () => {
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 200 },
        { ticker: "MSFT", price: 420 },
      ],
      hkRows: [
        { ticker: "0700.HK", price: 520 },
        { ticker: "9988.HK", price: 98 },
      ],
    });

    // 1. US-only multi-ticker alerts -> filter bar hidden
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    armTickerPlanAlerts({
      ticker: "MSFT",
      currencyPrefix: "$",
      entryPrice: 410,
      stopPrice: 395,
      targetPrice: 450,
      armedSpot: 420,
    });

    const { unmount } = render(<MobileNav />);
    const usDrawer = openMobileDrawer();
    const usSection = within(usDrawer).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
    });
    expect(
      within(usSection).queryByTestId("mobile-nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
    unmount();

    // 2. HKEX-only multi-ticker alerts -> filter bar hidden
    clearAllLevelAlerts();
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 510,
      stopPrice: 495,
      targetPrice: 570,
      armedSpot: 520,
    });
    armTickerPlanAlerts({
      ticker: "9988.HK",
      currencyPrefix: "HK$",
      entryPrice: 95,
      stopPrice: 88,
      targetPrice: 112,
      armedSpot: 98,
    });

    render(<MobileNav />);
    const hkDrawer = openMobileDrawer();
    const hkSection = within(hkDrawer).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
    });
    expect(
      within(hkSection).queryByTestId("mobile-nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
  });

  it("renders mobile-nav-alerts-market-filter with accurate All/HKEX/US counts when dual-market alerts coexist, switches rows with brushed-gold active chips, and fires tick audio", async () => {
    const audio = installMockAudioContext();
    try {
      setDeskSoundEnabled(true);
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 200 }],
        hkRows: [{ ticker: "0700.HK", price: 520 }],
      });

      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 195,
        stopPrice: 190,
        targetPrice: 220,
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 510,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
        label: "Base Target",
        price: 560,
        direction: "above",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });

      render(<MobileNav />);
      const drawer = openMobileDrawer();
      const section = within(drawer).getByTestId("mobile-nav-alerts-section");

      await waitFor(() => {
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("us");
        expect(api.fetchMarketQuotes).toHaveBeenCalledWith("hk");
      });

      const marketBar = within(section).getByTestId(
        "mobile-nav-alerts-market-filter",
      );
      expect(marketBar.className).toContain("min-w-0");
      expect(marketBar.className).toContain("max-w-full");
      expect(marketBar.className).toContain("flex-wrap");

      const allChip = within(marketBar).getByTestId(
        "mobile-nav-alerts-market-all",
      );
      const hkChip = within(marketBar).getByTestId(
        "mobile-nav-alerts-market-hk",
      );
      const usChip = within(marketBar).getByTestId(
        "mobile-nav-alerts-market-us",
      );

      expect(allChip).toHaveTextContent("All (5)");
      expect(hkChip).toHaveTextContent("HKEX (2)");
      expect(usChip).toHaveTextContent("US (3)");

      // Default active chip is All with brushed-gold active styling
      expect(allChip).toHaveAttribute("aria-pressed", "true");
      expect(allChip.className).toContain(BRUSHED_GOLD_ACTIVE_CLASS);
      expect(hkChip).toHaveAttribute("aria-pressed", "false");
      expect(usChip).toHaveAttribute("aria-pressed", "false");

      // Re-clicking already active All does not fire extra tick audio
      fireEvent.click(allChip);
      expect(audio.oscillators).toHaveLength(0);

      // Switch to HKEX -> ONLY .HK rows, brushed-gold active class, tick cue
      fireEvent.click(hkChip);
      expect(hkChip).toHaveAttribute("aria-pressed", "true");
      expect(hkChip.className).toContain(BRUSHED_GOLD_ACTIVE_CLASS);
      expect(allChip).toHaveAttribute("aria-pressed", "false");
      expect(allChip.className).not.toContain("bg-[#fef9eb]");
      expect(
        within(section).getByTestId("mobile-nav-alert-row-0700.HK:entry"),
      ).toBeInTheDocument();
      expect(
        within(section).getByTestId("mobile-nav-alert-row-0700.HK:target"),
      ).toBeInTheDocument();
      expect(
        within(section).queryByTestId("mobile-nav-alert-row-NVDA:entry"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // Switch to US -> ONLY US rows, brushed-gold active class, tick cue
      fireEvent.click(usChip);
      expect(usChip).toHaveAttribute("aria-pressed", "true");
      expect(usChip.className).toContain(BRUSHED_GOLD_ACTIVE_CLASS);
      expect(hkChip).toHaveAttribute("aria-pressed", "false");
      expect(
        within(section).getByTestId("mobile-nav-alert-row-NVDA:entry"),
      ).toBeInTheDocument();
      expect(
        within(section).getByTestId("mobile-nav-alert-row-NVDA:stop"),
      ).toBeInTheDocument();
      expect(
        within(section).getByTestId("mobile-nav-alert-row-NVDA:target"),
      ).toBeInTheDocument();
      expect(
        within(section).queryByTestId("mobile-nav-alert-row-0700.HK:entry"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(2);

      // Switch back to All -> shows all 5 rows and fires tick cue
      fireEvent.click(allChip);
      expect(allChip).toHaveAttribute("aria-pressed", "true");
      expect(
        within(section).getByTestId("mobile-nav-alert-row-NVDA:entry"),
      ).toBeInTheDocument();
      expect(
        within(section).getByTestId("mobile-nav-alert-row-0700.HK:entry"),
      ).toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(3);
    } finally {
      audio.restore();
    }
  });

  it("scopes mobile-nav-alerts-copy-btn Markdown cleanly to the active market filter while keeping default All behavior intact", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      mockDualMarketQuotes({
        usRows: [{ ticker: "NVDA", price: 193 }], // entry 195 triggered, target 220 watching
        hkRows: [{ ticker: "0700.HK", price: 505 }], // entry 510 triggered, target 570 watching
      });

      upsertSingleLevelAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 195,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "NVDA:target",
        ticker: "NVDA",
        kind: "target",
        label: "Base Target",
        price: 220,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 510,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:target",
        ticker: "0700.HK",
        kind: "target",
        label: "Base Target",
        price: 570,
        direction: "above",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });

      render(<MobileNav />);
      const drawer = openMobileDrawer();
      const section = within(drawer).getByTestId("mobile-nav-alerts-section");

      await waitFor(() => {
        expect(
          within(section).getByTestId("mobile-nav-alerts-clear-triggered-btn"),
        ).toHaveTextContent("Clear Triggered (2)");
      });

      const copyBtn = within(section).getByTestId("mobile-nav-alerts-copy-btn");

      // 1. Default All -> copies all 4 alerts across US and HKEX
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      const allMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(allMd).toContain("(4 active · 2 triggered)");
      expect(allMd).toContain("| NVDA |");
      expect(allMd).toContain("| 0700.HK |");

      // 2. Switch to HKEX -> resets ✓ Copied and copies ONLY HKEX alerts
      fireEvent.click(
        within(section).getByTestId("mobile-nav-alerts-market-hk"),
      );
      expect(copyBtn).toHaveTextContent("Copy");

      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
        expect(copyBtn).toHaveTextContent("✓ Copied");
      });
      const hkMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(hkMd).toContain("(2 active · 1 triggered)");
      expect(hkMd).toContain(
        "| 0700.HK | Limit Entry | <= HK$510.00 | HK$505.00 | TRIGGERED |",
      );
      expect(hkMd).toContain("| 0700.HK | Base Target | >= HK$570.00 |");
      expect(hkMd).not.toContain("| NVDA |");

      // 3. Switch to US -> resets ✓ Copied and copies ONLY US alerts
      fireEvent.click(
        within(section).getByTestId("mobile-nav-alerts-market-us"),
      );
      expect(copyBtn).toHaveTextContent("Copy");

      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(3);
      });
      const usMd = String(writeText.mock.calls[2]?.[0] ?? "");
      expect(usMd).toContain("(2 active · 1 triggered)");
      expect(usMd).toContain(
        "| NVDA | Limit Entry | <= $195.00 | $193.00 | TRIGGERED |",
      );
      expect(usMd).toContain("| NVDA | Base Target | >= $220.00 |");
      expect(usMd).not.toContain("| 0700.HK |");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("auto-resets market filter cleanly with zero stale state when dismissing all HKEX or US alerts in the drawer or externally", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 200 }],
      hkRows: [{ ticker: "0700.HK", price: 520 }],
    });

    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      expect(
        within(section).getByTestId("mobile-nav-alerts-market-filter"),
      ).toBeInTheDocument();
      expect(within(section).getByText(/Spot \$200\.00/i)).toBeInTheDocument();
    });

    // 1. Select HKEX, dismiss the only HKEX alert inside drawer -> filter hides & NVDA reappears immediately
    fireEvent.click(within(section).getByTestId("mobile-nav-alerts-market-hk"));
    expect(
      within(section).queryByTestId("mobile-nav-alert-row-NVDA:entry"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(section).getByTestId("mobile-nav-alert-dismiss-0700.HK:entry"),
    );
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      within(section).queryByTestId("mobile-nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:entry"),
    ).toBeInTheDocument();

    // Re-adding a HKEX alert starts cleanly on All (zero stale HKEX selection)
    act(() => {
      upsertSingleLevelAlert({
        id: "9988.HK:entry",
        ticker: "9988.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 92,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 98,
      });
    });
    await act(async () => {
      await Promise.resolve();
    });

    const marketBarAgain = within(section).getByTestId(
      "mobile-nav-alerts-market-filter",
    );
    expect(
      within(marketBarAgain).getByTestId("mobile-nav-alerts-market-all"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:entry"),
    ).toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-9988.HK:entry"),
    ).toBeInTheDocument();

    // 2. Select US, remove NVDA externally via store -> filter hides & 9988.HK immediately appears via derived effectiveMarketFilter
    fireEvent.click(
      within(marketBarAgain).getByTestId("mobile-nav-alerts-market-us"),
    );
    expect(
      within(section).queryByTestId("mobile-nav-alert-row-9988.HK:entry"),
    ).not.toBeInTheDocument();

    act(() => {
      removeLevelAlert("NVDA:entry");
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      within(section).queryByTestId("mobile-nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-9988.HK:entry"),
    ).toBeInTheDocument();
  });

  it("resets market filter back to All when closing and reopening the drawer or clicking Clear all", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 200 }],
      hkRows: [{ ticker: "0700.HK", price: 520 }],
    });

    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<MobileNav />);
    const drawer1 = openMobileDrawer();
    const section1 = within(drawer1).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(
        within(section1).getByTestId("mobile-nav-alerts-market-filter"),
      ).toBeInTheDocument();
    });

    fireEvent.click(within(section1).getByTestId("mobile-nav-alerts-market-hk"));
    expect(
      within(section1).getByTestId("mobile-nav-alerts-market-hk"),
    ).toHaveAttribute("aria-pressed", "true");

    // 1. Close via Escape and reopen -> resets cleanly to All
    fireEvent.keyDown(document, { key: "Escape" });
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();

    const drawer2 = openMobileDrawer();
    const section2 = within(drawer2).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(
        within(section2).getByTestId("mobile-nav-alerts-market-all"),
      ).toHaveAttribute("aria-pressed", "true");
    });
    expect(
      within(section2).getByTestId("mobile-nav-alert-row-NVDA:entry"),
    ).toBeInTheDocument();
    expect(
      within(section2).getByTestId("mobile-nav-alert-row-0700.HK:entry"),
    ).toBeInTheDocument();

    // 2. Select US, click Clear all, re-arm both markets -> resets cleanly to All
    fireEvent.click(within(section2).getByTestId("mobile-nav-alerts-market-us"));
    fireEvent.click(within(section2).getByTestId("mobile-nav-alerts-clear-all"));
    expect(
      within(drawer2).queryByTestId("mobile-nav-alerts-section"),
    ).not.toBeInTheDocument();

    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 195,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 200,
      });
      upsertSingleLevelAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 510,
        direction: "below",
        currencyPrefix: "HK$",
        armedSpot: 520,
      });
    });

    const section3 = within(drawer2).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(within(section3).getByText(/Spot \$200\.00/i)).toBeInTheDocument();
    });
    expect(
      within(section3).getByTestId("mobile-nav-alerts-market-all"),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("clears ONLY triggered alerts via mobile-nav-alerts-clear-triggered-btn while preserving active resting stops and auto-resetting market filter when one market empties", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 193 }], // entry 195 triggered, stop 190 approaching, target 220 watching
      hkRows: [{ ticker: "0700.HK", price: 505 }], // entry 510 triggered (sole HKEX alert)
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      expect(
        within(section).getByTestId("mobile-nav-alerts-clear-triggered-btn"),
      ).toHaveTextContent("Clear Triggered (2)");
    });

    // Scope to HKEX first, then click Clear Triggered (2)
    fireEvent.click(within(section).getByTestId("mobile-nav-alerts-market-hk"));
    expect(
      within(section).queryByTestId("mobile-nav-alert-row-NVDA:stop"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      within(section).getByTestId("mobile-nav-alerts-clear-triggered-btn"),
    );
    await act(async () => {
      await Promise.resolve();
    });

    // Triggered alerts removed, filter bar auto-hides, and resting NVDA stop & target remain intact
    expect(
      within(section).queryByTestId("mobile-nav-alert-row-NVDA:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByTestId("mobile-nav-alert-row-0700.HK:entry"),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByTestId("mobile-nav-alerts-clear-triggered-btn"),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByTestId("mobile-nav-alerts-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:stop"),
    ).toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:target"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("mobile-nav-alerts-badge")).toHaveTextContent("2");
  });

  it("toggles opt-in desk audio cues via mobile-nav-sound-toggle, plays tick on enable, and stays silent on mute", () => {
    const audio = installMockAudioContext();
    try {
      expect(isDeskSoundEnabled()).toBe(false);

      render(<MobileNav />);
      const drawer = openMobileDrawer();
      const soundBtn = within(drawer).getByTestId("mobile-nav-sound-toggle");

      expect(soundBtn).toHaveAttribute("aria-pressed", "false");
      expect(soundBtn).toHaveAttribute(
        "aria-label",
        "Enable subtle desk audio cues",
      );
      expect(soundBtn).toHaveTextContent("Muted");
      expect(audio.oscillators).toHaveLength(0);

      // Enable audio cues -> plays 880Hz tick and persists to localStorage
      fireEvent.click(soundBtn);
      expect(soundBtn).toHaveAttribute("aria-pressed", "true");
      expect(soundBtn).toHaveAttribute("aria-label", "Mute desk audio cues");
      expect(soundBtn).toHaveTextContent("On");
      expect(isDeskSoundEnabled()).toBe(true);
      expect(window.localStorage.getItem(DESK_SOUND_STORAGE_KEY)).toBe("true");
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );

      // Mute audio cues -> updates aria-pressed & storage with zero extra oscillator
      fireEvent.click(soundBtn);
      expect(soundBtn).toHaveAttribute("aria-pressed", "false");
      expect(soundBtn).toHaveTextContent("Muted");
      expect(isDeskSoundEnabled()).toBe(false);
      expect(window.localStorage.getItem(DESK_SOUND_STORAGE_KEY)).toBe("false");
      expect(audio.oscillators).toHaveLength(1);
    } finally {
      audio.restore();
    }
  });
});

describe("MobileNav personal workspace quick-pills & zero-blur overlay (Cycle 139 Track 139C)", () => {
  it("hides mobile-nav-personal-pills completely when holdings, pins, and notes are all 0 (including idle-cash-only portfolios)", () => {
    render(<MobileNav />);
    const drawer = openMobileDrawer();

    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("mobile-nav-pill-portfolio"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("mobile-nav-pill-pinned"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("mobile-nav-pill-notes"),
    ).not.toBeInTheDocument();

    // Idle cash alone (0 holdings) keeps personal pills completely hidden
    act(() => {
      setPortfolioIdleCash({ idleCashUsd: 15_000, idleCashHkd: 80_000 });
    });

    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();
  });

  it("renders all three personal pills with exact live counts (Book (2), Pinned (1), Notes (3)) directly below mobile-nav-search-btn", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 135 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350 });
    togglePinnedTicker("MSFT");
    saveTickerNote("NVDA", "Watch next earnings gross margin guide");
    saveTickerNote("0700.HK", "Core HKEX gaming + WeChat compounder");
    saveTickerNote("MSFT", "Cloud + Copilot renewal cadence");

    render(<MobileNav />);
    const drawer = openMobileDrawer();

    const searchBtn = within(drawer).getByTestId("mobile-nav-search-btn");
    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");

    // Directly follows mobile-nav-search-btn in the top drawer utility stack
    expect(searchBtn.nextElementSibling).toBe(pillsRow);
    expect(pillsRow.className).toContain("min-w-0");
    expect(pillsRow.className).toContain("max-w-full");
    expect(pillsRow.className).toContain("flex-wrap");

    const portfolioPill = within(pillsRow).getByTestId(
      "mobile-nav-pill-portfolio",
    );
    const pinnedPill = within(pillsRow).getByTestId("mobile-nav-pill-pinned");
    const notesPill = within(pillsRow).getByTestId("mobile-nav-pill-notes");

    expect(portfolioPill).toHaveTextContent("Book (2)");
    expect(portfolioPill).toHaveAttribute("href", "/portfolio");
    expect(pinnedPill).toHaveTextContent("Pinned (1)");
    expect(pinnedPill).toHaveAttribute("href", "/list");
    expect(notesPill).toHaveTextContent("Notes (3)");
    expect(notesPill).toHaveAttribute("href", "/profile#private-notebook");

    // Solid non-glass brushed-gold pill styling & gold SVG icons
    for (const pill of [portfolioPill, pinnedPill, notesPill]) {
      expect(pill.className).toContain("border-[var(--al-gold)]/45");
      expect(pill.className).toContain("bg-[#fef9eb]");
      expect(pill.className).toContain("dark:bg-[#241d0c]");
      expect(pill.className).toContain("tabular-nums");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("whitespace-nowrap");
      const icon = pill.querySelector("svg");
      expect(icon).not.toBeNull();
      expect(icon?.getAttribute("aria-hidden")).toBe("true");
      expect((icon as SVGElement).style.color).toBe("var(--al-gold)");
    }
    expect(pinnedPill.querySelector("svg")?.getAttribute("class")).toContain(
      "fill-current",
    );
  });

  it("renders only non-zero pills for partial personal workspace combinations", () => {
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("9988.HK");

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");

    expect(
      within(pillsRow).queryByTestId("mobile-nav-pill-portfolio"),
    ).not.toBeInTheDocument();
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-pinned"),
    ).toHaveTextContent("Pinned (2)");
    expect(
      within(pillsRow).queryByTestId("mobile-nav-pill-notes"),
    ).not.toBeInTheDocument();

    // Add a note only -> Pinned + Notes show, Book remains hidden
    act(() => {
      saveTickerNote("0700.HK", "Hold through dividend ex-date");
    });

    expect(
      within(pillsRow).queryByTestId("mobile-nav-pill-portfolio"),
    ).not.toBeInTheDocument();
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-pinned"),
    ).toHaveTextContent("Pinned (2)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-notes"),
    ).toHaveTextContent("Notes (1)");
  });

  it("updates personal pill counts reactively on live store mutations and hides the row cleanly when all return to 0", () => {
    render(<MobileNav />);
    const drawer = openMobileDrawer();

    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();

    let holdingId = "";
    act(() => {
      const saved = upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 10,
        avgCost: 140,
      });
      holdingId = saved?.id ?? "";
      togglePinnedTicker("AAPL");
      saveTickerNote("AAPL", "Services margin floor");
    });

    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-portfolio"),
    ).toHaveTextContent("Book (1)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-pinned"),
    ).toHaveTextContent("Pinned (1)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-notes"),
    ).toHaveTextContent("Notes (1)");

    // Mutate counts upward
    act(() => {
      upsertPortfolioHolding({ ticker: "MSFT", shares: 4, avgCost: 420 });
      togglePinnedTicker("0700.HK");
      saveTickerNote("NVDA", "Rack scale ramp");
    });

    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-portfolio"),
    ).toHaveTextContent("Book (2)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-pinned"),
    ).toHaveTextContent("Pinned (2)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-notes"),
    ).toHaveTextContent("Notes (2)");

    // Remove items incrementally down to 0
    act(() => {
      removePortfolioHolding(holdingId);
      removePinnedTicker("AAPL");
      removeTickerNote("AAPL");
    });

    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-portfolio"),
    ).toHaveTextContent("Book (1)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-pinned"),
    ).toHaveTextContent("Pinned (1)");
    expect(
      within(pillsRow).getByTestId("mobile-nav-pill-notes"),
    ).toHaveTextContent("Notes (1)");

    act(() => {
      clearPortfolioState();
      clearPinnedTickers();
      clearTickerNotes();
    });

    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();
  });

  it("ignores holdings with shares <= 0 across store helpers and raw localStorage payloads", () => {
    // 1. Store upsert ignores 0 / negative shares
    upsertPortfolioHolding({ ticker: "NVDA", shares: 12, avgCost: 130 });
    upsertPortfolioHolding({ ticker: "ZERO", shares: 0, avgCost: 50 });
    upsertPortfolioHolding({ ticker: "NEGA", shares: -5, avgCost: 90 });

    render(<MobileNav />);
    const drawer = openMobileDrawer();

    expect(
      within(drawer).getByTestId("mobile-nav-pill-portfolio"),
    ).toHaveTextContent("Book (1)");

    // 2. Raw localStorage containing positive + zero + negative shares counts ONLY shares > 0
    act(() => {
      window.localStorage.setItem(
        PORTFOLIO_STORAGE_KEY,
        JSON.stringify({
          holdings: [
            {
              id: "h-nvda",
              ticker: "NVDA",
              shares: 8,
              avgCost: 130,
              currency: "USD",
              addedAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "h-0700",
              ticker: "0700.HK",
              shares: 100,
              avgCost: 360,
              currency: "HKD",
              addedAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "h-zero",
              ticker: "AAPL",
              shares: 0,
              avgCost: 185,
              currency: "USD",
              addedAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "h-neg",
              ticker: "TSLA",
              shares: -3,
              avgCost: 220,
              currency: "USD",
              addedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          idleCashUsd: 5000,
          idleCashHkd: 0,
        }),
      );
      window.dispatchEvent(new Event(PORTFOLIO_CHANGE_EVENT));
    });

    expect(
      within(drawer).getByTestId("mobile-nav-pill-portfolio"),
    ).toHaveTextContent("Book (2)");

    // 3. Raw localStorage with ONLY shares <= 0 hides the portfolio pill completely
    act(() => {
      window.localStorage.setItem(
        PORTFOLIO_STORAGE_KEY,
        JSON.stringify({
          holdings: [
            {
              id: "h-zero-only",
              ticker: "AAPL",
              shares: 0,
              avgCost: 185,
              currency: "USD",
              addedAt: "2026-01-01T00:00:00.000Z",
            },
            {
              id: "h-neg-only",
              ticker: "TSLA",
              shares: -10,
              avgCost: 220,
              currency: "USD",
              addedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          idleCashUsd: 0,
          idleCashHkd: 0,
        }),
      );
      window.dispatchEvent(new Event(PORTFOLIO_CHANGE_EVENT));
    });

    expect(
      within(drawer).queryByTestId("mobile-nav-pill-portfolio"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("mobile-nav-personal-pills"),
    ).not.toBeInTheDocument();
  });

  it("clicks mobile-nav-pill-portfolio to target /portfolio, fire playDeskSound('tick'), and close the mobile drawer cleanly", () => {
    const audio = installMockAudioContext();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      setDeskSoundEnabled(true);
      upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });
      upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 350 });

      render(<MobileNav />);
      const drawer = openMobileDrawer();
      const pill = within(drawer).getByTestId("mobile-nav-pill-portfolio");

      expect(pill).toHaveAttribute("href", "/portfolio");
      expect(pill).toHaveTextContent("Book (2)");

      fireEvent.click(pill);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );
      expect(document.getElementById("mobile-nav-drawer")).toBeNull();
      expect(document.body.style.overflow).toBe("");
    } finally {
      soundSpy.mockRestore();
      audio.restore();
    }
  });

  it("clicks mobile-nav-pill-pinned to target /list, fire playDeskSound('tick'), and close the mobile drawer cleanly", () => {
    const audio = installMockAudioContext();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      setDeskSoundEnabled(true);
      togglePinnedTicker("0700.HK");

      render(<MobileNav />);
      const drawer = openMobileDrawer();
      const pill = within(drawer).getByTestId("mobile-nav-pill-pinned");

      expect(pill).toHaveAttribute("href", "/list");
      expect(pill).toHaveTextContent("Pinned (1)");

      fireEvent.click(pill);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );
      expect(document.getElementById("mobile-nav-drawer")).toBeNull();
      expect(document.body.style.overflow).toBe("");
    } finally {
      soundSpy.mockRestore();
      audio.restore();
    }
  });

  it("clicks mobile-nav-pill-notes to target /profile#private-notebook, fire playDeskSound('tick'), and close the mobile drawer cleanly", () => {
    const audio = installMockAudioContext();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      setDeskSoundEnabled(true);
      saveTickerNote("NVDA", "Check hyperscaler capex");
      saveTickerNote("MSFT", "Azure AI seat expansion");
      saveTickerNote("0700.HK", "Buyback pace");

      render(<MobileNav />);
      const drawer = openMobileDrawer();
      const pill = within(drawer).getByTestId("mobile-nav-pill-notes");

      expect(pill).toHaveAttribute("href", "/profile#private-notebook");
      expect(pill).toHaveTextContent("Notes (3)");

      fireEvent.click(pill);

      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );
      expect(document.getElementById("mobile-nav-drawer")).toBeNull();
      expect(document.body.style.overflow).toBe("");
    } finally {
      soundSpy.mockRestore();
      audio.restore();
    }
  });

  it("enforces strict zero .al-glass and zero backdrop-blur across rendered drawer + backdrop overlay and MobileNav.tsx source, with mobile-safe wrapping", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 5, avgCost: 130 });
    togglePinnedTicker("0700.HK");
    saveTickerNote("MSFT", "Core cloud thesis");

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    const backdrop = dialog.firstElementChild as HTMLButtonElement | null;

    expect(backdrop).not.toBeNull();
    expect(backdrop?.tagName).toBe("BUTTON");
    expect(backdrop?.className).toContain("bg-black/50");
    expect(backdrop?.className).toContain("dark:bg-black/65");
    expect(backdrop?.className).not.toContain("backdrop-blur");

    // Zero .al-glass and zero backdrop-blur across the ENTIRE dialog (backdrop + drawer + personal pills)
    expect(dialog.outerHTML).not.toMatch(/\bal-glass\b/);
    expect(dialog.outerHTML).not.toContain("backdrop-blur");

    // Mobile-safe layout classes on personal pills row (0px horizontal overflow at 390x844)
    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");
    expect(pillsRow.className).toContain("min-w-0");
    expect(pillsRow.className).toContain("max-w-full");
    expect(pillsRow.className).toContain("flex-wrap");

    // Clicking backdrop closes the drawer cleanly
    fireEvent.click(backdrop!);
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
    expect(document.body.style.overflow).toBe("");

    // Source-level audit: ZERO .al-glass and ZERO backdrop-blur anywhere in MobileNav.tsx
    const mobileNavPath = path.resolve(__dirname, "../components/MobileNav.tsx");
    const mobileNavSource = fs.readFileSync(mobileNavPath, "utf8");
    expect(mobileNavSource).not.toMatch(/\bal-glass\b/);
    expect(mobileNavSource).not.toContain("backdrop-blur");
  });
});
