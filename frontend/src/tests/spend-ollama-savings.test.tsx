/**
 * Unit & component tests for Cycle 99 Track 99C:
 * Zero-Key Local Ollama Cloud-API Savings Calculator on /spend (SpendBoard.tsx).
 *
 * Covers:
 * 1. Pure helper `computeLocalOllamaSavings` + `CLOUD_BENCHMARK_RATES` across GPT-4o, Claude Sonnet, and Gemini Pro
 * 2. Pure helper `buildOllamaSavingsBriefMarkdown` formatting and determinism
 * 3. Hiding `spend-ollama-savings-card` when 0 local runs exist (cloud-only or empty workspace, or cloud tier filter)
 * 4. Interactive benchmark switching (GPT-4o <-> Claude Sonnet <-> Gemini Pro) with high-contrast gold pills, desk sound tick, and live KPI updates
 * 5. 1-click `Copy Savings Proof` button with clipboard copy, desk sound tick, 2s emerald single-check confirmation (zero duplicate "✓ "), and clean unmount timer cleanup
 * 6. Solid opaque museum-editorial surface invariants: zero `.al-glass`, zero `backdrop-blur`, zero `.al-chip-btn` on benchmark switcher
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildOllamaSavingsBriefMarkdown,
  CLOUD_BENCHMARK_RATES,
  computeLocalOllamaSavings,
  SpendBoard,
  type CloudBenchmarkId,
} from "@/components/SpendBoard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type { SpendLine } from "@/lib/token-cost";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/spend",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
}));

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Strong AI server demand with verified channel checks.",
    key_catalyst: "Next-gen GPU ramp",
    key_risk: "Break below support",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [],
    technical_snapshot: [],
    created_at: "2026-12-20T10:00:00Z",
    status: "active",
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 10_000,
    llm_completion_tokens: 2_500,
    ...overrides,
  };
}

function renderSpendBoard() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <SpendBoard />
    </QueryClientProvider>,
  );
}

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  window.localStorage.clear();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ── 1. Pure helper tests ──────────────────────────────────────────────────────

describe("computeLocalOllamaSavings & CLOUD_BENCHMARK_RATES", () => {
  const mixedLines: SpendLine[] = [
    // Local Ollama run 1: 400k in, 100k out
    {
      id: 1,
      ticker: "NVDA",
      createdAt: "2026-12-20T10:00:00Z",
      model: "qwen3.5:9b",
      promptTokens: 400_000,
      completionTokens: 100_000,
      totalTokens: 500_000,
      estimatedCostUsd: 0,
      recorded: true,
    },
    // Local Ollama run 2: 600k in, 100k out
    {
      id: 2,
      ticker: "0700.HK",
      createdAt: "2026-12-20T10:05:00Z",
      model: "ollama/llama3.2:8b",
      promptTokens: 600_000,
      completionTokens: 100_000,
      totalTokens: 700_000,
      estimatedCostUsd: 0,
      recorded: true,
    },
    // Cloud run: MUST be excluded from local savings
    {
      id: 3,
      ticker: "AAPL",
      createdAt: "2026-12-20T10:10:00Z",
      model: "gpt-4o",
      promptTokens: 500_000,
      completionTokens: 100_000,
      totalTokens: 600_000,
      estimatedCostUsd: 2.25,
      recorded: true,
    },
    // Unrecorded local run: MUST be excluded
    {
      id: 4,
      ticker: "MSFT",
      createdAt: "2026-12-20T10:15:00Z",
      model: "qwen3.5:9b",
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: 0,
      recorded: false,
    },
  ];

  it("exposes exact published benchmark rates for gpt-4o, claude-sonnet, and gemini-pro", () => {
    expect(CLOUD_BENCHMARK_RATES["gpt-4o"]).toMatchObject({
      label: "GPT-4o",
      inputPer1M: 2.5,
      outputPer1M: 10.0,
    });
    expect(CLOUD_BENCHMARK_RATES["claude-sonnet"]).toMatchObject({
      label: "Claude Sonnet",
      inputPer1M: 3.0,
      outputPer1M: 15.0,
    });
    expect(CLOUD_BENCHMARK_RATES["gemini-pro"]).toMatchObject({
      label: "Gemini Pro",
      inputPer1M: 1.25,
      outputPer1M: 10.0,
    });
  });

  it.each<{
    id: CloudBenchmarkId;
    expectedSavedUsd: number;
    expectedSavedHkd: number;
    expectedAvgRunUsd: number;
    expectedMonthlyUsd: number;
  }>([
    {
      id: "gpt-4o",
      expectedSavedUsd: 4.5, // 1M * 2.5 + 0.2M * 10
      expectedSavedHkd: 35.1, // 4.5 * 7.8
      expectedAvgRunUsd: 2.25,
      expectedMonthlyUsd: 270.0, // 2.25 * 120
    },
    {
      id: "claude-sonnet",
      expectedSavedUsd: 6.0, // 1M * 3.0 + 0.2M * 15
      expectedSavedHkd: 46.8, // 6.0 * 7.8
      expectedAvgRunUsd: 3.0,
      expectedMonthlyUsd: 360.0, // 3.0 * 120
    },
    {
      id: "gemini-pro",
      expectedSavedUsd: 3.25, // 1M * 1.25 + 0.2M * 10
      expectedSavedHkd: 25.35, // 3.25 * 7.8
      expectedAvgRunUsd: 1.625,
      expectedMonthlyUsd: 195.0, // 1.625 * 120
    },
  ])(
    "computes exact local Ollama savings for $id benchmark while excluding cloud and unrecorded lines",
    ({ id, expectedSavedUsd, expectedSavedHkd, expectedAvgRunUsd, expectedMonthlyUsd }) => {
      const result = computeLocalOllamaSavings(mixedLines, id);
      expect(result.localRuns).toBe(2);
      expect(result.localPromptTokens).toBe(1_000_000);
      expect(result.localCompletionTokens).toBe(200_000);
      expect(result.localTotalTokens).toBe(1_200_000);
      expect(result.savedUsd).toBeCloseTo(expectedSavedUsd, 6);
      expect(result.savedHkd).toBeCloseTo(expectedSavedHkd, 6);
      expect(result.avgSavedPerRunUsd).toBeCloseTo(expectedAvgRunUsd, 6);
      expect(result.projectedMonthlyDeskUsd).toBeCloseTo(expectedMonthlyUsd, 6);
    },
  );

  it("supports custom USD/HKD FX override and returns zero metrics when no recorded local runs exist", () => {
    const customFx = computeLocalOllamaSavings(mixedLines, "gpt-4o", 7.75);
    expect(customFx.savedHkd).toBeCloseTo(4.5 * 7.75, 6);

    const cloudOnly = mixedLines.filter((line) => line.id === 3 || line.id === 4);
    const empty = computeLocalOllamaSavings(cloudOnly, "claude-sonnet");
    expect(empty.localRuns).toBe(0);
    expect(empty.localPromptTokens).toBe(0);
    expect(empty.localCompletionTokens).toBe(0);
    expect(empty.localTotalTokens).toBe(0);
    expect(empty.savedUsd).toBe(0);
    expect(empty.savedHkd).toBe(0);
    expect(empty.avgSavedPerRunUsd).toBe(0);
    expect(empty.projectedMonthlyDeskUsd).toBe(0);
  });

  it("builds a crisp deterministic Markdown savings proof via buildOllamaSavingsBriefMarkdown", () => {
    const savings = computeLocalOllamaSavings(mixedLines, "claude-sonnet");
    const md = buildOllamaSavingsBriefMarkdown(savings, "Claude Sonnet");

    expect(md).toContain("# MarketPulse Local Ollama Cloud-API Savings Proof");
    expect(md).toContain("Claude Sonnet ($3.00/1M in · $15.00/1M out published list rates)");
    expect(md).toContain("$0.00 paid locally");
    expect(md).toContain("$6.00 (~HK$46.80 at 7.80 USD/HKD)");
    expect(md).toContain("2 local runs · 1.00M in / 200,000 out (1.20M total)");
    expect(md).toContain("Est. 30-day desk pace (30 tickers × 4 analysts)");
    expect(md).toContain("$360.00 / mo (~HK$2,808.00 / mo)");
  });
});

// ── 2. UI Component Integration Tests ─────────────────────────────────────────

describe("SpendBoard Local Ollama Cloud-API Savings Calculator UI", () => {
  it("hides spend-ollama-savings-card when 0 local runs exist", async () => {
    const cloudOnlyCards: SignalCard[] = [
      makeSignalCard({
        id: 101,
        ticker: "NVDA",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 15_000,
        llm_completion_tokens: 3_000,
      }),
      makeSignalCard({
        id: 102,
        ticker: "MSFT",
        llm_model: "gpt-4o",
        llm_prompt_tokens: 12_000,
        llm_completion_tokens: 2_000,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cloudOnlyCards,
      total: cloudOnlyCards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-unit-economics");
    expect(screen.queryByTestId("spend-ollama-savings-card")).not.toBeInTheDocument();
  });

  it("mounts below the 4 KPI cards with solid editorial surface, zero .al-glass/backdrop-blur, switches GPT-4o <-> Claude Sonnet <-> Gemini Pro interactively, and hides on Cloud tier filter", async () => {
    // 4 local runs × (10,000 in, 2,500 out) = 40,000 in, 10,000 out = 50,000 local tokens
    // GPT-4o:        $0.20 saved (~HK$1.56), monthly $6.00 (~HK$46.80)
    // Claude Sonnet: $0.27 saved (~HK$2.11), monthly $8.10 (~HK$63.18)
    // Gemini Pro:    $0.15 saved (~HK$1.17), monthly $4.50 (~HK$35.10)
    const cards: SignalCard[] = [
      makeSignalCard({ id: 201, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 202, ticker: "MSFT", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 203, ticker: "0700.HK", llm_model: "ollama/qwen3.5:9b" }),
      makeSignalCard({ id: 204, ticker: "9988.HK", llm_model: "ollama/llama3.2:8b" }),
      makeSignalCard({
        id: 205,
        ticker: "AAPL",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 20_000,
        llm_completion_tokens: 5_000,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = renderSpendBoard();
    const savingsCard = await screen.findByTestId("spend-ollama-savings-card");

    // Positioned cleanly between the 4 KPI cards and Full Board Unit Economics
    const kpiAvgCard = screen.getByTestId("spend-kpi-card-avg");
    const unitEconomics = screen.getByTestId("spend-unit-economics");
    expect(
      Boolean(
        kpiAvgCard.compareDocumentPosition(savingsCard) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        savingsCard.compareDocumentPosition(unitEconomics) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Solid opaque museum-editorial surface: zero .al-glass, zero backdrop-blur
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(savingsCard.className).not.toContain("al-glass");
    expect(savingsCard.className).not.toContain("backdrop-blur");
    expect(savingsCard.className).toContain("bg-white");
    expect(savingsCard.className).toContain("dark:bg-[#161e2e]");
    expect(savingsCard.innerHTML).not.toContain("backdrop-blur");
    expect(savingsCard.innerHTML).not.toContain("al-glass");

    // Eyebrow & heading
    expect(savingsCard).toHaveTextContent("ZERO-KEY LOCAL INFERENCE ADVANTAGE");
    expect(savingsCard).toHaveTextContent("Local Ollama Cloud-API Savings");

    // Benchmark switcher buttons use explicit high-contrast brushed-gold pills (NEVER .al-chip-btn)
    const gptBtn = screen.getByTestId("spend-savings-benchmark-gpt-4o");
    const claudeBtn = screen.getByTestId("spend-savings-benchmark-claude-sonnet");
    const geminiBtn = screen.getByTestId("spend-savings-benchmark-gemini-pro");

    for (const btn of [gptBtn, claudeBtn, geminiBtn]) {
      expect(btn.className).not.toContain("al-chip-btn");
    }
    expect(gptBtn).toHaveAttribute("aria-pressed", "true");
    expect(gptBtn.className).toContain("bg-[#fef9eb]");
    expect(gptBtn.className).toContain("text-[#7c5a00]");
    expect(gptBtn.className).toContain("dark:bg-[#241d0c]");
    expect(gptBtn.className).toContain("dark:text-[#f5d57a]");
    expect(claudeBtn).toHaveAttribute("aria-pressed", "false");
    expect(geminiBtn).toHaveAttribute("aria-pressed", "false");

    // Default GPT-4o KPI values
    const savedCell = screen.getByTestId("spend-savings-usd");
    const tokensCell = screen.getByTestId("spend-savings-tokens");
    const monthlyCell = screen.getByTestId("spend-savings-monthly");

    expect(savedCell).toHaveTextContent("$0.20");
    expect(savedCell).toHaveTextContent("~HK$1.56");
    expect(savedCell).toHaveTextContent("$0.00 paid locally");
    expect(tokensCell).toHaveTextContent("50,000");
    expect(tokensCell).toHaveTextContent("4 local runs · 40,000 in / 10,000 out");
    expect(monthlyCell).toHaveTextContent("$6.00");
    expect(monthlyCell).toHaveTextContent("Est. 30-day desk pace (30 tickers × 4 analysts)");

    // Switch to Claude Sonnet
    soundSpy.mockClear();
    fireEvent.click(claudeBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(claudeBtn).toHaveAttribute("aria-pressed", "true");
    expect(claudeBtn.className).toContain("bg-[#fef9eb]");
    expect(claudeBtn.className).toContain("text-[#7c5a00]");
    expect(gptBtn).toHaveAttribute("aria-pressed", "false");
    expect(savedCell).toHaveTextContent("$0.27");
    expect(savedCell).toHaveTextContent("~HK$2.11");
    expect(monthlyCell).toHaveTextContent("$8.10");

    // Switch to Gemini Pro
    soundSpy.mockClear();
    fireEvent.click(geminiBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(geminiBtn).toHaveAttribute("aria-pressed", "true");
    expect(claudeBtn).toHaveAttribute("aria-pressed", "false");
    expect(savedCell).toHaveTextContent("$0.15");
    expect(savedCell).toHaveTextContent("~HK$1.17");
    expect(monthlyCell).toHaveTextContent("$4.50");

    // Switch back to GPT-4o
    fireEvent.click(gptBtn);
    expect(gptBtn).toHaveAttribute("aria-pressed", "true");
    expect(savedCell).toHaveTextContent("$0.20");

    // Switching tier filter to Cloud hides the savings card cleanly (0 local runs in filtered scope)
    fireEvent.click(screen.getByTestId("spend-tier-cloud"));
    expect(screen.queryByTestId("spend-ollama-savings-card")).not.toBeInTheDocument();

    // Switching back to Local $0.00 remounts it cleanly
    fireEvent.click(screen.getByTestId("spend-tier-local"));
    expect(screen.getByTestId("spend-ollama-savings-card")).toBeInTheDocument();
  });

  it("copies Markdown savings proof with single Check icon (zero duplicate '✓ '), plays tick sound, reverts after 2s, and cleans up timer on unmount", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 301,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 100_000,
        llm_completion_tokens: 20_000,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderSpendBoard();
      await screen.findByTestId("spend-ollama-savings-card");

      // Switch to Claude Sonnet first so clipboard proof matches active tier
      fireEvent.click(screen.getByTestId("spend-savings-benchmark-claude-sonnet"));

      const copyBtn = screen.getByTestId("spend-savings-copy-btn");
      expect(copyBtn).toHaveClass("print:hidden");
      expect(copyBtn).toHaveTextContent("Copy Savings Proof");

      vi.useFakeTimers();
      soundSpy.mockClear();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(writeText).toHaveBeenCalledTimes(1);
      const copiedMarkdown = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMarkdown).toContain("# MarketPulse Local Ollama Cloud-API Savings Proof");
      expect(copiedMarkdown).toContain("Claude Sonnet");
      expect(copiedMarkdown).toContain("$0.60"); // 0.1M * 3 + 0.02M * 15 = 0.60
      expect(copiedMarkdown).toContain("1 local run · 100,000 in / 20,000 out");
      expect(copiedMarkdown).toContain("Est. 30-day desk pace (30 tickers × 4 analysts)");

      // Single Check SVG icon + "Copied Proof" text with ZERO duplicate literal "✓"
      expect(copyBtn).toHaveTextContent("Copied Proof");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(copyBtn.className).toContain("bg-emerald-50");
      expect(copyBtn.className).toContain("text-emerald-800");

      // Holds for 2s then reverts cleanly
      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("Copied Proof");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Savings Proof");

      // Trigger once more and unmount mid-timer -> zero React state-update warnings
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      expect(copyBtn).toHaveTextContent("Copied Proof");
      unmount();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});
