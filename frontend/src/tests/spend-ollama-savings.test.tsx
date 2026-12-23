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
  buildOllamaSavingsRoiMarkdown,
  CLOUD_BENCHMARK_RATES,
  computeLocalOllamaSavings,
  SAVINGS_MONTHLY_PACE_PRESETS,
  SpendBoard,
  type CloudBenchmarkId,
  type SavingsMonthlyPace,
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

// ── 3. Cycle 117 Track 117B: Pace Presets, Annualized Run-Rate & Copy ROI (.md) ──

describe("Cycle 117 Track 117B: Monthly Desk Pace Presets, Annualized Run-Rate & Copy ROI", () => {
  const sampleLocalLines: SpendLine[] = [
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
  ];

  it("exports SAVINGS_MONTHLY_PACE_PRESETS [10, 30, 100] and linearly scales monthly and 12-month annualized savings", () => {
    expect(SAVINGS_MONTHLY_PACE_PRESETS).toEqual([10, 30, 100]);

    const pace10 = computeLocalOllamaSavings(sampleLocalLines, "gpt-4o", 7.8, 10);
    const pace30Default = computeLocalOllamaSavings(sampleLocalLines, "gpt-4o");
    const pace30Explicit = computeLocalOllamaSavings(sampleLocalLines, "gpt-4o", 7.8, 30);
    const pace100 = computeLocalOllamaSavings(sampleLocalLines, "gpt-4o", 7.8, 100);

    // Default 30 tickers/mo matches explicit 30 tickers/mo
    expect(pace30Default.tickersPerMonth).toBe(30);
    expect(pace30Default.projectedMonthlyDeskUsd).toBeCloseTo(
      pace30Explicit.projectedMonthlyDeskUsd,
      6,
    );
    expect(pace30Default.projectedAnnualDeskUsd).toBeCloseTo(
      pace30Explicit.projectedAnnualDeskUsd,
      6,
    );

    // Linear scaling across 10 / 30 / 100 presets (avgSavedPerRunUsd = $2.25)
    expect(pace10.projectedMonthlyDeskUsd).toBeCloseTo(90.0, 6);
    expect(pace10.projectedMonthlyDeskHkd).toBeCloseTo(702.0, 6);
    expect(pace10.projectedAnnualDeskUsd).toBeCloseTo(1080.0, 6);
    expect(pace10.projectedAnnualDeskHkd).toBeCloseTo(8424.0, 6);

    expect(pace30Explicit.projectedMonthlyDeskUsd).toBeCloseTo(270.0, 6);
    expect(pace30Explicit.projectedMonthlyDeskHkd).toBeCloseTo(2106.0, 6);
    expect(pace30Explicit.projectedAnnualDeskUsd).toBeCloseTo(3240.0, 6);
    expect(pace30Explicit.projectedAnnualDeskHkd).toBeCloseTo(25272.0, 6);

    expect(pace100.projectedMonthlyDeskUsd).toBeCloseTo(900.0, 6);
    expect(pace100.projectedMonthlyDeskHkd).toBeCloseTo(7020.0, 6);
    expect(pace100.projectedAnnualDeskUsd).toBeCloseTo(10800.0, 6);
    expect(pace100.projectedAnnualDeskHkd).toBeCloseTo(84240.0, 6);

    // Exact 12x annualized invariant
    for (const summary of [pace10, pace30Explicit, pace100]) {
      expect(summary.projectedAnnualDeskUsd).toBeCloseTo(
        summary.projectedMonthlyDeskUsd * 12,
        6,
      );
      expect(summary.projectedAnnualDeskHkd).toBeCloseTo(
        summary.projectedMonthlyDeskHkd * 12,
        6,
      );
    }
  });

  it("formats buildOllamaSavingsRoiMarkdown cleanly across GPT-4o, Claude Sonnet, and Gemini Pro", () => {
    const cases: Array<{
      id: CloudBenchmarkId;
      expectedRates: string;
      expectedAvoided: string;
      expectedMonthly: string;
      expectedAnnual: string;
    }> = [
      {
        id: "gpt-4o",
        expectedRates: "$2.50/1M in · $10.00/1M out",
        expectedAvoided: "$4.50 (~HK$35.10, $0.00 paid locally)",
        expectedMonthly: "$270.00/mo (~HK$2,106.00/mo)",
        expectedAnnual: "$3,240.00/yr (~HK$25,272.00/yr)",
      },
      {
        id: "claude-sonnet",
        expectedRates: "$3.00/1M in · $15.00/1M out",
        expectedAvoided: "$6.00 (~HK$46.80, $0.00 paid locally)",
        expectedMonthly: "$360.00/mo (~HK$2,808.00/mo)",
        expectedAnnual: "$4,320.00/yr (~HK$33,696.00/yr)",
      },
      {
        id: "gemini-pro",
        expectedRates: "$1.25/1M in · $10.00/1M out",
        expectedAvoided: "$3.25 (~HK$25.35, $0.00 paid locally)",
        expectedMonthly: "$195.00/mo (~HK$1,521.00/mo)",
        expectedAnnual: "$2,340.00/yr (~HK$18,252.00/yr)",
      },
    ];

    for (const c of cases) {
      const rate = CLOUD_BENCHMARK_RATES[c.id];
      const savings = computeLocalOllamaSavings(sampleLocalLines, c.id);
      const md = buildOllamaSavingsRoiMarkdown({
        savings,
        benchmarkLabel: rate.label,
        tickersPerMonth: 30,
        usdPer1MIn: rate.inputPer1M,
        usdPer1MOut: rate.outputPer1M,
      });

      expect(md).toContain(
        `# Local Ollama $0.00 Cloud-API Savings ROI (vs ${rate.label})`,
      );
      expect(md).toContain(c.expectedRates);
      expect(md).toContain("| Actual Local Runs | 2 |");
      expect(md).toContain(
        "| Local Tokens Processed | 1.20M (1.00M in / 200,000 out) |",
      );
      expect(md).toContain(`| Actual Cloud Cost Avoided | ${c.expectedAvoided} |`);
      expect(md).toContain("30 tickers × 4 analysts");
      expect(md).toContain(`| 30-Day Projected Savings | ${c.expectedMonthly} |`);
      expect(md).toContain(`| 12-Month Annualized Savings | ${c.expectedAnnual} |`);
    }
  });

  it("scales 30-day and 12-month projections in buildOllamaSavingsRoiMarkdown for custom 10/mo and 100/mo paces", () => {
    const rate = CLOUD_BENCHMARK_RATES["claude-sonnet"];
    const baseline30 = computeLocalOllamaSavings(sampleLocalLines, "claude-sonnet");
    const precomputed100 = computeLocalOllamaSavings(
      sampleLocalLines,
      "claude-sonnet",
      7.8,
      100,
    );

    const md10 = buildOllamaSavingsRoiMarkdown({
      savings: baseline30,
      benchmarkLabel: rate.label,
      tickersPerMonth: 10,
      usdPer1MIn: rate.inputPer1M,
      usdPer1MOut: rate.outputPer1M,
    });
    expect(md10).toContain("10 tickers × 4 analysts");
    expect(md10).toContain("$120.00/mo (~HK$936.00/mo)");
    expect(md10).toContain("$1,440.00/yr (~HK$11,232.00/yr)");

    const md100FromBaseline = buildOllamaSavingsRoiMarkdown({
      savings: baseline30,
      benchmarkLabel: rate.label,
      tickersPerMonth: 100,
      usdPer1MIn: rate.inputPer1M,
      usdPer1MOut: rate.outputPer1M,
    });
    const md100Precomputed = buildOllamaSavingsRoiMarkdown({
      savings: precomputed100,
      benchmarkLabel: rate.label,
      tickersPerMonth: 100,
      usdPer1MIn: rate.inputPer1M,
      usdPer1MOut: rate.outputPer1M,
    });

    expect(md100FromBaseline).toBe(md100Precomputed);
    expect(md100FromBaseline).toContain("100 tickers × 4 analysts");
    expect(md100FromBaseline).toContain("$1,200.00/mo (~HK$9,360.00/mo)");
    expect(md100FromBaseline).toContain("$14,400.00/yr (~HK$112,320.00/yr)");
  });

  it("renders spend-pace-presets with 30/mo default brushed-gold active styling and updates 30-day + 12-month annualized readouts with tick sound", async () => {
    // 4 local runs × (10,000 in, 2,500 out) -> GPT-4o avg = $0.05/run
    // 10/mo:  $2.00/mo  (~HK$15.60/mo)  | ~$24.00/yr  (~HK$187.20/yr)
    // 30/mo:  $6.00/mo  (~HK$46.80/mo)  | ~$72.00/yr  (~HK$561.60/yr)
    // 100/mo: $20.00/mo (~HK$156.00/mo) | ~$240.00/yr (~HK$1,872.00/yr)
    const cards: SignalCard[] = [
      makeSignalCard({ id: 401, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 402, ticker: "MSFT", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 403, ticker: "0700.HK", llm_model: "ollama/qwen3.5:9b" }),
      makeSignalCard({ id: 404, ticker: "9988.HK", llm_model: "ollama/llama3.2:8b" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await screen.findByTestId("spend-ollama-savings-card");

    const paceGroup = screen.getByTestId("spend-pace-presets");
    expect(paceGroup).toHaveAttribute("role", "group");
    expect(paceGroup).toHaveAttribute("aria-label", "Monthly desk pace");

    const btn10 = screen.getByTestId("spend-pace-preset-10");
    const btn30 = screen.getByTestId("spend-pace-preset-30");
    const btn100 = screen.getByTestId("spend-pace-preset-100");
    const monthlyCell = screen.getByTestId("spend-savings-monthly");
    const annualReadout = screen.getByTestId("spend-savings-annual");

    expect(btn10).toHaveTextContent("10/mo");
    expect(btn30).toHaveTextContent("30/mo");
    expect(btn100).toHaveTextContent("100/mo");

    // Default 30/mo active with solid brushed-gold styling
    expect(btn30).toHaveAttribute("aria-pressed", "true");
    expect(btn10).toHaveAttribute("aria-pressed", "false");
    expect(btn100).toHaveAttribute("aria-pressed", "false");
    expect(btn30.className).toContain("border-[var(--al-gold)]");
    expect(btn30.className).toContain("bg-[#fef9eb]");
    expect(btn30.className).toContain("text-[#7c5a00]");
    expect(btn30.className).toContain("dark:bg-[#241d0c]");
    expect(btn30.className).toContain("dark:text-[#f5d57a]");
    for (const btn of [btn10, btn30, btn100]) {
      expect(btn.className).not.toContain("al-chip-btn");
    }

    expect(monthlyCell).toHaveTextContent("$6.00");
    expect(monthlyCell).toHaveTextContent("30 tickers × 4 analysts");
    expect(annualReadout).toHaveTextContent("~$72.00/yr (~HK$561.60/yr)");

    // Switch to 10/mo
    soundSpy.mockClear();
    fireEvent.click(btn10);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn10).toHaveAttribute("aria-pressed", "true");
    expect(btn30).toHaveAttribute("aria-pressed", "false");
    expect(btn10.className).toContain("bg-[#fef9eb]");
    expect(btn10.className).toContain("text-[#7c5a00]");
    expect(monthlyCell).toHaveTextContent("$2.00");
    expect(monthlyCell).toHaveTextContent("~HK$15.60/mo");
    expect(monthlyCell).toHaveTextContent("10 tickers × 4 analysts");
    expect(annualReadout).toHaveTextContent("~$24.00/yr (~HK$187.20/yr)");

    // Switch to 100/mo
    soundSpy.mockClear();
    fireEvent.click(btn100);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn100).toHaveAttribute("aria-pressed", "true");
    expect(btn10).toHaveAttribute("aria-pressed", "false");
    expect(btn100.className).toContain("bg-[#fef9eb]");
    expect(btn100.className).toContain("dark:bg-[#241d0c]");
    expect(btn100.className).toContain("dark:text-[#f5d57a]");
    expect(monthlyCell).toHaveTextContent("$20.00");
    expect(monthlyCell).toHaveTextContent("~HK$156.00/mo");
    expect(monthlyCell).toHaveTextContent("100 tickers × 4 analysts");
    expect(annualReadout).toHaveTextContent("~$240.00/yr (~HK$1,872.00/yr)");

    // Combine with Claude Sonnet benchmark at 100/mo ($0.0675/run × 400 = $27.00/mo -> $324.00/yr)
    fireEvent.click(screen.getByTestId("spend-savings-benchmark-claude-sonnet"));
    expect(monthlyCell).toHaveTextContent("$27.00");
    expect(annualReadout).toHaveTextContent("~$324.00/yr (~HK$2,527.20/yr)");
  });

  it("copies active benchmark and pace ROI Markdown via spend-copy-savings-btn with single Check icon, zero duplicate checkmarks, and tick sound", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 501, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 502, ticker: "MSFT", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 503, ticker: "0700.HK", llm_model: "ollama/qwen3.5:9b" }),
      makeSignalCard({ id: 504, ticker: "9988.HK", llm_model: "ollama/llama3.2:8b" }),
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

    try {
      renderSpendBoard();
      await screen.findByTestId("spend-ollama-savings-card");

      // Switch to Gemini Pro + 100/mo pace
      const targetPace: SavingsMonthlyPace = 100;
      fireEvent.click(screen.getByTestId("spend-savings-benchmark-gemini-pro"));
      fireEvent.click(screen.getByTestId(`spend-pace-preset-${targetPace}`));

      const copyRoiBtn = screen.getByTestId("spend-copy-savings-btn");
      expect(copyRoiBtn).toHaveClass("print:hidden");
      expect(copyRoiBtn).toHaveTextContent("Copy ROI");

      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyRoiBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(writeText).toHaveBeenCalledTimes(1);

      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain(
        "# Local Ollama $0.00 Cloud-API Savings ROI (vs Gemini Pro)",
      );
      expect(copiedMd).toContain("$1.25/1M in · $10.00/1M out");
      expect(copiedMd).toContain("| Actual Local Runs | 4 |");
      expect(copiedMd).toContain("$0.15 (~HK$1.17, $0.00 paid locally)");
      expect(copiedMd).toContain("100 tickers × 4 analysts");
      expect(copiedMd).toContain("$15.00/mo (~HK$117.00/mo)");
      expect(copiedMd).toContain("$180.00/yr (~HK$1,404.00/yr)");

      // Single <Check /> icon + "Copied ROI" text with ZERO duplicate "✓ "
      expect(copyRoiBtn).toHaveTextContent("Copied ROI");
      expect(copyRoiBtn.textContent).not.toContain("✓");
      expect(copyRoiBtn.querySelectorAll("svg")).toHaveLength(1);
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("resets spend-copy-savings-btn after 1800ms and clears pending timeout on unmount", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 601,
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

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderSpendBoard();
      await screen.findByTestId("spend-ollama-savings-card");

      const copyRoiBtn = screen.getByTestId("spend-copy-savings-btn");

      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyRoiBtn);
      });
      expect(copyRoiBtn).toHaveTextContent("Copied ROI");

      // Still "Copied ROI" before 1800ms elapses
      act(() => {
        vi.advanceTimersByTime(1700);
      });
      expect(copyRoiBtn).toHaveTextContent("Copied ROI");

      // Resets cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyRoiBtn).toHaveTextContent("Copy ROI");

      // Click again and unmount mid-timer -> clears timeout with zero warnings
      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyRoiBtn);
      });
      expect(copyRoiBtn).toHaveTextContent("Copied ROI");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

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

  it("enforces zero .al-glass or backdrop-blur tokens and mobile-safe flex-wrap containers across pace presets and Copy ROI controls", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 701, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    const savingsCard = await screen.findByTestId("spend-ollama-savings-card");
    const paceGroup = screen.getByTestId("spend-pace-presets");
    const annualReadout = screen.getByTestId("spend-savings-annual");
    const copyRoiBtn = screen.getByTestId("spend-copy-savings-btn");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(savingsCard.innerHTML).not.toContain("al-glass");
    expect(savingsCard.innerHTML).not.toContain("backdrop-blur");

    // Mobile-safe overflow guards (390x844)
    expect(savingsCard.className).toContain("min-w-0");
    expect(savingsCard.className).toContain("max-w-full");
    expect(paceGroup.className).toContain("flex-wrap");
    expect(paceGroup.className).toContain("min-w-0");
    expect(paceGroup.className).toContain("max-w-full");
    expect(annualReadout.className).toContain("max-w-full");
    expect(copyRoiBtn.className).toContain("max-w-full");
  });
});
