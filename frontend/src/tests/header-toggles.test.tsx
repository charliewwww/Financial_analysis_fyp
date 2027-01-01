/**
 * Unit & component tests for Track 147C — Header Toggles (`MarketToggle` & `ThemeToggle`):
 * - `countHoldingsByMarket` pure helper (mixed US + HKEX, canonical `700.HK` / `0700.HK`,
 *   zero/negative/non-finite share exclusion, empty array = `{ us: 0, hk: 0 }`)
 * - `<MarketToggle />` US <-> HK switching, `aria-pressed`, `playDeskSound("tick")` ONLY on
 *   actual market change (silent no-op when clicking already-active market)
 * - Zero-API held market count micro-badges (`market-toggle-count-us`, `market-toggle-count-hk`)
 *   hidden when empty, updating live with `portfolio-store`, strictly zero dollar/currency leaks
 * - `<ThemeToggle />` Light <-> Dark switching, `aria-pressed`, `title`, and `playDeskSound("tick")`
 * - Zero `.al-glass` and zero `backdrop-blur` solid museum-editorial craft invariants
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketToggle, countHoldingsByMarket } from "@/components/MarketToggle";
import { ThemeToggle } from "@/components/ThemeToggle";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  SAMPLE_HK_US_PORTFOLIO,
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  removePortfolioHolding,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { THEME_STORAGE_KEY, applyTheme } from "@/lib/theme";

const MARKET_STORAGE_KEY = "marketpulse-market";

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

function installMockAudioContext() {
  const originalAudioContext = (window as unknown as Record<string, unknown>)
    .AudioContext;
  const originalWebkitAudioContext = (
    window as unknown as Record<string, unknown>
  ).webkitAudioContext;

  const oscillators: MockOscillatorRecord[] = [];

  class MockAudioContext {
    state: AudioContextState = "running";
    currentTime = 1.0;
    destination = {} as AudioDestinationNode;
    resume = vi.fn().mockResolvedValue(undefined);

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
      oscillators.push(osc);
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

  return {
    oscillators,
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
}

function resetEnvironment() {
  const root = document.documentElement;
  root.classList.remove("dark", "al-theme-switching");
  delete root.dataset.theme;
  root.style.colorScheme = "";
  clearPortfolioState();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
}

function assertDomZeroGlassOrBlur(container: HTMLElement) {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

beforeEach(() => {
  resetEnvironment();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  resetEnvironment();
});

// ── 1. Pure helper: countHoldingsByMarket ────────────────────────────────────

describe("countHoldingsByMarket", () => {
  it("returns { us: 0, hk: 0 } for an empty holdings array", () => {
    expect(countHoldingsByMarket([])).toEqual({ us: 0, hk: 0 });
  });

  it("splits mixed US and HKEX holdings into strictly integer counts", () => {
    expect(countHoldingsByMarket(SAMPLE_HK_US_PORTFOLIO.holdings)).toEqual({
      us: 2,
      hk: 2,
    });

    const mixed = [
      { ticker: "NVDA", shares: 15 },
      { ticker: "MSFT", shares: 10 },
      { ticker: "AAPL", shares: 25 },
      { ticker: "0700.HK", shares: 200 },
    ];
    expect(countHoldingsByMarket(mixed)).toEqual({ us: 3, hk: 1 });
  });

  it("classifies both unpadded 700.HK and canonical 0700.HK (including mixed case & whitespace) as HKEX", () => {
    expect(
      countHoldingsByMarket([
        { ticker: "700.HK", shares: 100 },
        { ticker: "0700.HK", shares: 200 },
        { ticker: " 9988.hk ", shares: 50 },
        { ticker: "BRK.B", shares: 4 },
        { ticker: " nvda ", shares: 12 },
      ]),
    ).toEqual({ us: 2, hk: 3 });
  });

  it("ignores zero-share, negative-share, non-finite, and blank-ticker holdings", () => {
    expect(
      countHoldingsByMarket([
        { ticker: "NVDA", shares: 0 },
        { ticker: "0700.HK", shares: 0 },
        { ticker: "MSFT", shares: -10 },
        { ticker: "1299.HK", shares: Number.NaN },
        { ticker: "AAPL", shares: Number.POSITIVE_INFINITY },
        { ticker: "   ", shares: 50 },
        { ticker: "AVGO", shares: 0.5 },
        { ticker: "3690.HK", shares: 100 },
      ]),
    ).toEqual({ us: 1, hk: 1 });
  });
});

// ── 2. <MarketToggle /> ──────────────────────────────────────────────────────

describe("<MarketToggle />", () => {
  it("renders group semantics, stable test IDs, default US active state, and hides count micro-badges on empty workspace", () => {
    render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    const group = screen.getByRole("group", { name: "Market" });
    const usBtn = within(group).getByTestId("market-toggle-us");
    const hkBtn = within(group).getByTestId("market-toggle-hk");

    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn).toHaveAttribute("title", "United States");
    expect(hkBtn).toHaveAttribute("title", "Hong Kong");
    expect(usBtn).toHaveTextContent("US");
    expect(hkBtn).toHaveTextContent("HK");

    expect(screen.queryByTestId("market-toggle-count-us")).not.toBeInTheDocument();
    expect(screen.queryByTestId("market-toggle-count-hk")).not.toBeInTheDocument();
  });

  it("switches US <-> HK, updates aria-pressed & localStorage, and plays tick audio ONLY when market actually changes", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    const usBtn = screen.getByTestId("market-toggle-us");
    const hkBtn = screen.getByTestId("market-toggle-hk");

    // Clicking already-active US is a silent no-op
    fireEvent.click(usBtn);
    expect(playSpy).not.toHaveBeenCalled();
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");

    // Switching US -> HK fires playDeskSound("tick") once and updates state
    fireEvent.click(hkBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(MARKET_STORAGE_KEY)).toBe("hk");

    // Clicking already-active HK is a silent no-op
    playSpy.mockClear();
    fireEvent.click(hkBtn);
    expect(playSpy).not.toHaveBeenCalled();
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");

    // Switching HK -> US fires playDeskSound("tick") once and updates state
    fireEvent.click(usBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(MARKET_STORAGE_KEY)).toBe("us");
  });

  it("hydrates persisted HK market from localStorage and stays silent until switching to US", () => {
    window.localStorage.setItem(MARKET_STORAGE_KEY, "hk");
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    const usBtn = screen.getByTestId("market-toggle-us");
    const hkBtn = screen.getByTestId("market-toggle-hk");

    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");

    // Clicking already-active HK -> silent
    fireEvent.click(hkBtn);
    expect(playSpy).not.toHaveBeenCalled();

    // Switching to US -> plays tick
    fireEvent.click(usBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
  });

  it("dynamically renders & updates held count micro-badges live when holdings are added, removed, or cleared via portfolio-store", () => {
    render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    const usBtn = screen.getByTestId("market-toggle-us");
    const hkBtn = screen.getByTestId("market-toggle-hk");

    // Initially empty -> badges hidden
    expect(screen.queryByTestId("market-toggle-count-us")).not.toBeInTheDocument();
    expect(screen.queryByTestId("market-toggle-count-hk")).not.toBeInTheDocument();

    // Load sample HK + US portfolio (2 US, 2 HK)
    act(() => {
      loadSampleHkUsPortfolio();
    });

    const usCount = screen.getByTestId("market-toggle-count-us");
    const hkCount = screen.getByTestId("market-toggle-count-hk");
    expect(usCount).toHaveTextContent("2");
    expect(hkCount).toHaveTextContent("2");
    expect(usCount.className).toContain("tabular-nums");
    expect(hkCount.className).toContain("tabular-nums");
    expect(usBtn).toHaveTextContent("US 2");
    expect(hkBtn).toHaveTextContent("HK 2");
    expect(usBtn).toHaveAttribute("title", "United States (2 held)");
    expect(hkBtn).toHaveAttribute("title", "Hong Kong (2 held)");
    expect(usBtn).toHaveAttribute("aria-label", "United States (2 held)");
    expect(hkBtn).toHaveAttribute("aria-label", "Hong Kong (2 held)");

    // Add one unpadded HKEX holding (700.HK -> 3 HK) and remove one US holding (sample-nvda -> 1 US)
    act(() => {
      upsertPortfolioHolding({
        ticker: "9988.HK",
        shares: 100,
        avgCost: 92,
      });
      removePortfolioHolding("sample-nvda");
    });

    expect(screen.getByTestId("market-toggle-count-us")).toHaveTextContent("1");
    expect(screen.getByTestId("market-toggle-count-hk")).toHaveTextContent("3");
    expect(usBtn).toHaveAttribute("title", "United States (1 held)");
    expect(hkBtn).toHaveAttribute("title", "Hong Kong (3 held)");

    // Clear portfolio -> badges disappear cleanly and base titles return
    act(() => {
      clearPortfolioState();
    });

    expect(screen.queryByTestId("market-toggle-count-us")).not.toBeInTheDocument();
    expect(screen.queryByTestId("market-toggle-count-hk")).not.toBeInTheDocument();
    expect(usBtn).toHaveAttribute("title", "United States");
    expect(hkBtn).toHaveAttribute("title", "Hong Kong");
  });

  it("shows only the populated market micro-badge when holdings exist in a single market", () => {
    render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    // HKEX-only holding -> HK badge visible, US badge hidden
    let hkHoldingId = "";
    act(() => {
      const saved = upsertPortfolioHolding({
        ticker: "700.HK",
        shares: 200,
        avgCost: 360,
      });
      hkHoldingId = saved?.id ?? "";
    });

    expect(screen.queryByTestId("market-toggle-count-us")).not.toBeInTheDocument();
    expect(screen.getByTestId("market-toggle-count-hk")).toHaveTextContent("1");
    expect(screen.getByTestId("market-toggle-us")).toHaveAttribute(
      "title",
      "United States",
    );
    expect(screen.getByTestId("market-toggle-hk")).toHaveAttribute(
      "title",
      "Hong Kong (1 held)",
    );

    // Remove HK holding and add US-only holding -> US badge visible, HK badge hidden
    act(() => {
      removePortfolioHolding(hkHoldingId);
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 20,
        avgCost: 138,
      });
    });

    expect(screen.getByTestId("market-toggle-count-us")).toHaveTextContent("1");
    expect(screen.queryByTestId("market-toggle-count-hk")).not.toBeInTheDocument();
  });

  it("enforces strict privacy with zero dollar, currency, cash, ticker, or note leaks in DOM text and attributes", () => {
    loadSampleHkUsPortfolio();
    setPortfolioIdleCash({ idleCashUsd: 95432, idleCashHkd: 781200 });
    upsertPortfolioHolding({
      ticker: "AAPL",
      shares: 45,
      avgCost: 229.75,
      note: "PRIVATE_THESIS_SECRET buy below $215",
    });

    const { container } = render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    const text = container.textContent ?? "";
    const html = container.innerHTML;

    expect(screen.getByTestId("market-toggle-count-us")).toHaveTextContent("3");
    expect(screen.getByTestId("market-toggle-count-hk")).toHaveTextContent("2");

    // Strictly zero $, HK$, USD, HKD, cost basis, cash balances, ticker names, or private notes
    expect(text).not.toMatch(/\$|HK\$|USD|HKD/i);
    expect(html).not.toMatch(/\$|HK\$|USD|HKD/i);
    expect(html).not.toContain("95432");
    expect(html).not.toContain("781200");
    expect(html).not.toContain("229.75");
    expect(html).not.toContain("352");
    expect(html).not.toContain("NVDA");
    expect(html).not.toContain("0700.HK");
    expect(html).not.toContain("PRIVATE_THESIS_SECRET");
  });
});

// ── 3. <ThemeToggle /> ───────────────────────────────────────────────────────

describe("<ThemeToggle />", () => {
  it("toggles Light <-> Dark cleanly with stable test ID, aria-label, aria-pressed, title, and document theme sync", () => {
    vi.useFakeTimers();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);

    render(<ThemeToggle />);

    const btn = screen.getByTestId("theme-toggle-btn");
    expect(btn).toHaveAttribute("aria-label", "Toggle theme");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    // Light -> Dark
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("title", "Switch to light mode");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    // Dark -> Light
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(document.documentElement.classList.contains("al-theme-switching")).toBe(
      false,
    );
  });

  it("plays tactile tick cue via playDeskSound('tick') on click and respects opt-in mute default end-to-end", () => {
    const audio = installMockAudioContext();
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      render(<ThemeToggle />);
      const btn = screen.getByTestId("theme-toggle-btn");

      // 1. Muted by default -> calls playDeskSound("tick"), synthesizes 0 oscillators
      fireEvent.click(btn);
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(audio.oscillators).toHaveLength(0);

      // 2. Opt-in enabled -> calls playDeskSound("tick") and triggers 880Hz tactile click
      act(() => {
        setDeskSoundEnabled(true);
      });
      fireEvent.click(btn);
      expect(playSpy).toHaveBeenCalledTimes(2);
      expect(playSpy).toHaveBeenLastCalledWith("tick");
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.0,
      );
    } finally {
      audio.restore();
    }
  });

  it("syncs aria-pressed and title reactively when theme changes externally via applyTheme or cross-tab storage", () => {
    render(<ThemeToggle />);
    const btn = screen.getByTestId("theme-toggle-btn");

    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");

    act(() => {
      applyTheme("dark");
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("title", "Switch to light mode");

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "light",
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
  });
});

// ── 4. Zero .al-glass & zero backdrop-blur invariants ────────────────────────

describe("Solid museum-editorial craft invariants across MarketToggle & ThemeToggle", () => {
  it("renders zero .al-glass and zero backdrop-blur across empty/populated and light/dark DOM states", () => {
    const { container } = render(
      <MarketProvider>
        <MarketToggle />
        <ThemeToggle />
      </MarketProvider>,
    );

    // Empty workspace, US active, light theme
    assertDomZeroGlassOrBlur(container);

    // Populate mixed portfolio, switch to HK & dark theme
    act(() => {
      loadSampleHkUsPortfolio();
    });
    fireEvent.click(screen.getByTestId("market-toggle-hk"));
    fireEvent.click(screen.getByTestId("theme-toggle-btn"));

    expect(screen.getByTestId("market-toggle-hk")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("theme-toggle-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    assertDomZeroGlassOrBlur(container);
  });

  it("enforces zero .al-glass and zero backdrop-blur tokens statically in MarketToggle.tsx and ThemeToggle.tsx", () => {
    const files = [
      path.resolve(__dirname, "../components/MarketToggle.tsx"),
      path.resolve(__dirname, "../components/ThemeToggle.tsx"),
    ];

    for (const filePath of files) {
      const source = fs.readFileSync(filePath, "utf8");
      expect(source).not.toMatch(/\bal-glass\b/);
      expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    }
  });
});
