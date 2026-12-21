/**
 * Unit tests for Cycle 7A — zero-flash theme switching, cross-control theme
 * synchronization, and TickerBoard desk micro-polish:
 * - applyTheme() sets .dark, data-theme, style.colorScheme, and cleans up
 *   al-theme-switching via fallback timer even when rAF never fires
 * - applyTheme() cleans up immediately when rAF fires first & cancels timer
 * - toggleTheme() flips between dark and light cleanly and updates localStorage
 * - subscribeTheme() syncs data-theme & colorScheme on cross-tab storage events
 * - <ThemeToggle /> and <CommandPalette /> stay synchronized from either control
 * - <TickerBoard /> covers flagship HKEX tickers without false warnings, keeps
 *   clean spacing in out-of-coverage notices, renders —/— while agents load,
 *   and preserves mobile bottom clearance (pb-14 sm:pb-0).
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  THEME_STORAGE_KEY,
  applyTheme,
  getThemeSnapshot,
  subscribeTheme,
  toggleTheme,
} from "@/lib/theme";
import { MarketProvider } from "@/lib/market-context";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CommandPalette } from "@/components/CommandPalette";
import { TickerBoard } from "@/components/TickerBoard";
import * as api from "@/lib/api";

vi.mock("@/lib/api", () => ({
  fetchAgents: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchMe: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchRun: vi.fn(),
  fetchRuns: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

function resetDocumentTheme() {
  const root = document.documentElement;
  root.classList.remove("dark", "al-theme-switching");
  delete root.dataset.theme;
  root.style.colorScheme = "";
  window.localStorage.clear();
}

function setupDefaultApiMocks() {
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 50,
  });
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  vi.mocked(api.fetchMe).mockResolvedValue({
    id: 1,
    email: "analyst@marketpulse.test",
    username: "Desk Analyst",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-01-01T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: null,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarkets).mockResolvedValue([
    {
      id: "us",
      name: "United States",
      short_name: "US",
      currency: "USD",
      benchmarks: [],
      quick_picks: ["NVDA", "AAPL", "MSFT", "AMZN", "GOOGL", "META", "TSLA", "AVGO"],
    },
    {
      id: "hk",
      name: "Hong Kong",
      short_name: "HK",
      currency: "HKD",
      benchmarks: [],
      quick_picks: [
        "0700.HK",
        "9988.HK",
        "3690.HK",
        "9618.HK",
        "1810.HK",
        "9999.HK",
        "1398.HK",
        "1299.HK",
      ],
    },
  ]);
  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (market: string) =>
    market === "hk"
      ? {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          sectors: [
            {
              id: "hk_tech",
              name: "Hang Seng TECH",
              instrument: "3033.HK",
              instrument_name: "CSOP Hang Seng TECH ETF",
              constituents: ["0700.HK", "9988.HK", "3690.HK", "9618.HK", "1810.HK"],
            },
          ],
        }
      : {
          market: { id: "us", name: "United States", currency: "USD" },
          sectors: [
            {
              id: "us_technology",
              name: "Technology",
              instrument: "XLK",
              instrument_name: "Technology Select Sector SPDR",
              constituents: ["NVDA", "AAPL", "MSFT"],
            },
          ],
        },
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([
    {
      id: 1,
      name: "Supply Chain Analyst",
      description: "Supply chain lens",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
    {
      id: 2,
      name: "Value Analyst",
      description: "Value lens",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
  ]);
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

beforeEach(() => {
  resetDocumentTheme();
  setupDefaultApiMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetDocumentTheme();
});

describe("applyTheme & toggleTheme zero-flash hardening", () => {
  it("sets .dark, data-theme, style.colorScheme and removes al-theme-switching via fallback timer even if rAF never fires", () => {
    vi.useFakeTimers();

    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 42);
    const cancelRafSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => {});

    applyTheme("dark");

    const root = document.documentElement;
    expect(root.classList.contains("dark")).toBe(true);
    expect(root.dataset.theme).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(root.classList.contains("al-theme-switching")).toBe(true);
    expect(rafSpy).toHaveBeenCalledTimes(1);

    // Still suppressing transitions before fallback fires when rAF is throttled.
    vi.advanceTimersByTime(30);
    expect(root.classList.contains("al-theme-switching")).toBe(true);

    // Fallback timeout removes al-theme-switching and cancels stalled rAF handle.
    vi.advanceTimersByTime(40);
    expect(root.classList.contains("al-theme-switching")).toBe(false);
    expect(cancelRafSpy).toHaveBeenCalledWith(42);
  });

  it("removes al-theme-switching when rAF fires first and cancels the fallback timeout", () => {
    vi.useFakeTimers();

    let queuedRaf: FrameRequestCallback | null = null;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      queuedRaf = cb;
      return 77;
    });
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    applyTheme("light");

    const root = document.documentElement;
    expect(root.classList.contains("dark")).toBe(false);
    expect(root.dataset.theme).toBe("light");
    expect(root.style.colorScheme).toBe("light");
    expect(root.classList.contains("al-theme-switching")).toBe(true);
    expect(queuedRaf).not.toBeNull();

    queuedRaf!(16);
    expect(root.classList.contains("al-theme-switching")).toBe(false);
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("cancels both pending rAF and fallback timeout on rapid consecutive switches", () => {
    vi.useFakeTimers();

    let nextRafId = 100;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => ++nextRafId);
    const cancelRafSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => {});
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    applyTheme("dark");
    applyTheme("light");

    expect(cancelRafSpy).toHaveBeenCalledWith(101);
    expect(clearTimeoutSpy).toHaveBeenCalled();

    const root = document.documentElement;
    expect(root.classList.contains("dark")).toBe(false);
    expect(root.dataset.theme).toBe("light");
    expect(root.style.colorScheme).toBe("light");

    vi.advanceTimersByTime(70);
    expect(root.classList.contains("al-theme-switching")).toBe(false);
    expect(cancelRafSpy).toHaveBeenCalledWith(102);
  });

  it("toggleTheme() flips cleanly between dark and light and updates localStorage", () => {
    vi.useFakeTimers();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);

    expect(getThemeSnapshot()).toBe("light");

    const first = toggleTheme();
    expect(first).toBe("dark");
    expect(getThemeSnapshot()).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    const second = toggleTheme();
    expect(second).toBe("light");
    expect(getThemeSnapshot()).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

    vi.advanceTimersByTime(60);
    expect(document.documentElement.classList.contains("al-theme-switching")).toBe(false);
  });

  it("subscribeTheme() syncs .dark, data-theme, and colorScheme on storage events", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);

    try {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "dark",
        }),
      );

      expect(document.documentElement.classList.contains("dark")).toBe(true);
      expect(document.documentElement.dataset.theme).toBe("dark");
      expect(document.documentElement.style.colorScheme).toBe("dark");
      expect(listener).toHaveBeenCalled();

      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "light",
        }),
      );

      expect(document.documentElement.classList.contains("dark")).toBe(false);
      expect(document.documentElement.dataset.theme).toBe("light");
      expect(document.documentElement.style.colorScheme).toBe("light");
    } finally {
      unsubscribe();
    }
  });
});

describe("<ThemeToggle /> and <CommandPalette /> synchronization", () => {
  it("stays in sync when toggling theme from either control", () => {
    vi.useFakeTimers();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);

    render(
      <MarketProvider>
        <ThemeToggle />
        <CommandPalette />
      </MarketProvider>,
    );

    const themeBtn = screen.getByRole("button", { name: /toggle theme/i });
    const paletteTrigger = screen.getByRole("button", {
      name: /open command palette/i,
    });

    // Initially light -> ThemeToggle offers dark mode
    expect(themeBtn).toHaveAttribute("title", "Switch to dark mode");

    // 1. Toggle from ThemeToggle -> dark
    fireEvent.click(themeBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(themeBtn).toHaveAttribute("title", "Switch to light mode");

    // Open CommandPalette -> should immediately reflect dark mode (offer Switch to Light Theme)
    fireEvent.click(paletteTrigger);
    expect(screen.getByRole("dialog", { name: /command palette/i })).toBeInTheDocument();
    const switchToLight = screen.getByRole("option", {
      name: /switch to light theme/i,
    });
    expect(switchToLight).toBeInTheDocument();

    // 2. Toggle from CommandPalette -> light
    fireEvent.click(switchToLight);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

    // ThemeToggle should immediately reflect light mode (offer Switch to dark mode)
    expect(themeBtn).toHaveAttribute("title", "Switch to dark mode");

    // Re-open CommandPalette -> should now offer Switch to Dark Theme
    fireEvent.click(paletteTrigger);
    expect(
      screen.getByRole("option", { name: /switch to dark theme/i }),
    ).toBeInTheDocument();

    // Fallback cleanup should clear al-theme-switching even with stalled rAF
    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(document.documentElement.classList.contains("al-theme-switching")).toBe(false);
  });
});

describe("TickerBoard desk micro-polish", () => {
  it("does not flag flagship HKEX tickers like 0700.HK as out of coverage while transitioning from US", async () => {
    const { container } = renderWithProviders(<TickerBoard initialTicker="0700.HK" />);

    await waitFor(() => {
      expect(api.fetchMarketSectorCatalog).toHaveBeenCalledWith("hk");
    });

    expect(screen.queryByRole("note", { name: /coverage notice/i })).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass("pb-14", "sm:pb-0");
  });

  it("formats out-of-coverage notice with clean spacing for uncovered tickers", async () => {
    renderWithProviders(<TickerBoard initialTicker="ZZZZ" />);

    const notice = await screen.findByRole("note", { name: /coverage notice/i });
    expect(notice).toHaveTextContent("ZZZZ is outside MarketPulse's curated coverage.");
    expect(notice.textContent).not.toContain("ZZZZis");
  });

  it("shows —/— instead of flashing 0/0 while agents are loading", async () => {
    let resolveAgents!: (value: Awaited<ReturnType<typeof api.fetchAgents>>) => void;
    vi.mocked(api.fetchAgents).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAgents = resolve;
        }),
    );

    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    expect(screen.getByText("—/—")).toBeInTheDocument();
    expect(screen.queryByText(/^0$/)).not.toBeInTheDocument();

    resolveAgents([
      {
        id: 1,
        name: "Supply Chain Analyst",
        description: "Supply chain lens",
        is_builtin: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: null,
      },
      {
        id: 2,
        name: "Value Analyst",
        description: "Value lens",
        is_builtin: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: null,
      },
    ]);

    await waitFor(() => {
      expect(screen.queryByText("—/—")).not.toBeInTheDocument();
      expect(screen.getByText("/2")).toBeInTheDocument();
    });
  });
});
