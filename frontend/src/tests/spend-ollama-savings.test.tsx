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
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildOllamaSavingsBriefMarkdown,
  buildOllamaSavingsRoiMarkdown,
  buildSpendSummaryMarkdown,
  CLOUD_BENCHMARK_RATES,
  CLOUD_SUBSCRIPTION_TIERS,
  computeCloudSubscriptionPayback,
  computeLocalOllamaSavings,
  SAVINGS_MONTHLY_PACE_PRESETS,
  SpendBoard,
  type CloudBenchmarkId,
  type SavingsMonthlyPace,
} from "@/components/SpendBoard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { summarizeSpend, type SpendLine } from "@/lib/token-cost";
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

async function openLedgerTab() {
  fireEvent.click(await screen.findByTestId("spend-tab-ledger"));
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
    await openLedgerTab();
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
    await openLedgerTab();
    const savingsCard = await screen.findByTestId("spend-ollama-savings-card");

    // Positioned cleanly between the 4 KPI cards / 2-tab bar and Recent Runs Ledger
    const kpiAvgCard = screen.getByTestId("spend-kpi-card-avg");
    const runsTable = screen.getByTestId("spend-runs-table");
    expect(
      Boolean(
        kpiAvgCard.compareDocumentPosition(savingsCard) & Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        savingsCard.compareDocumentPosition(runsTable) & Node.DOCUMENT_POSITION_FOLLOWING,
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
      await openLedgerTab();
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
    await openLedgerTab();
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
      await openLedgerTab();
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
      await openLedgerTab();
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
    await openLedgerTab();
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

// ── 4. Cycle 142 Track 142B: Cloud Subscription Break-Even Payback Strip & Hide $ Privacy Mask ──

describe("Cycle 142 Track 142B: computeCloudSubscriptionPayback & CLOUD_SUBSCRIPTION_TIERS", () => {
  it("exports CLOUD_SUBSCRIPTION_TIERS with Pro AI Plan ($20/mo) and Ultra AI Plan ($200/mo)", () => {
    expect(CLOUD_SUBSCRIPTION_TIERS).toEqual([
      { id: "pro-20", label: "Pro AI Plan", monthlyUsd: 20 },
      { id: "ultra-200", label: "Ultra AI Plan", monthlyUsd: 200 },
    ]);
  });

  it("computes partial subscription coverage accurately when projected monthly savings are below tier price", () => {
    const items = computeCloudSubscriptionPayback(6);
    expect(items).toHaveLength(2);

    const [pro, ultra] = items;
    expect(pro.id).toBe("pro-20");
    expect(pro.label).toBe("Pro AI Plan");
    expect(pro.monthlyUsd).toBe(20);
    expect(pro.monthlyHkd).toBeCloseTo(156, 6);
    expect(pro.coveragePct).toBeCloseTo(30, 6);
    expect(pro.isFullyCovered).toBe(false);
    expect(pro.paybackDays).toBeCloseTo(100, 6);
    expect(pro.monthlyMultiple).toBeCloseTo(0.3, 6);
    expect(pro.summaryText).toBe("Covers 30% of $20/mo");

    expect(ultra.id).toBe("ultra-200");
    expect(ultra.monthlyUsd).toBe(200);
    expect(ultra.monthlyHkd).toBeCloseTo(1560, 6);
    expect(ultra.coveragePct).toBeCloseTo(3, 6);
    expect(ultra.isFullyCovered).toBe(false);
    expect(ultra.paybackDays).toBeCloseTo(1000, 6);
    expect(ultra.monthlyMultiple).toBeCloseTo(0.03, 6);
    expect(ultra.summaryText).toBe("Covers 3% of $200/mo");
  });

  it("computes exact 100% break-even as 30.0 days (1.0×/mo) at exact tier thresholds", () => {
    const atProBreakEven = computeCloudSubscriptionPayback(20);
    expect(atProBreakEven[0]).toMatchObject({
      id: "pro-20",
      coveragePct: 100,
      isFullyCovered: true,
      paybackDays: 30,
      monthlyMultiple: 1,
      summaryText: "Covers $20/mo in 30.0 days (1.0×/mo)",
    });
    expect(atProBreakEven[1]).toMatchObject({
      id: "ultra-200",
      coveragePct: 10,
      isFullyCovered: false,
      paybackDays: 300,
      summaryText: "Covers 10% of $200/mo",
    });

    const atUltraBreakEven = computeCloudSubscriptionPayback(200);
    expect(atUltraBreakEven[1]).toMatchObject({
      id: "ultra-200",
      coveragePct: 100,
      isFullyCovered: true,
      paybackDays: 30,
      monthlyMultiple: 1,
      summaryText: "Covers $200/mo in 30.0 days (1.0×/mo)",
    });
  });

  it("computes multi-x coverage at $270/mo (2.2 days for Pro, 22.2 days for Ultra) and respects custom USD/HKD FX", () => {
    const items = computeCloudSubscriptionPayback(270, 7.75);
    const [pro, ultra] = items;

    expect(pro.monthlyHkd).toBeCloseTo(20 * 7.75, 6);
    expect(pro.coveragePct).toBeCloseTo(1350, 6);
    expect(pro.isFullyCovered).toBe(true);
    expect(pro.paybackDays).toBeCloseTo((20 / 270) * 30, 6);
    expect(pro.monthlyMultiple).toBeCloseTo(13.5, 6);
    expect(pro.summaryText).toBe("Covers $20/mo in 2.2 days (13.5×/mo)");

    expect(ultra.monthlyHkd).toBeCloseTo(200 * 7.75, 6);
    expect(ultra.coveragePct).toBeCloseTo(135, 6);
    expect(ultra.isFullyCovered).toBe(true);
    expect(ultra.paybackDays).toBeCloseTo((200 / 270) * 30, 6);
    expect(ultra.monthlyMultiple).toBeCloseTo(1.35, 6);
    expect(ultra.summaryText).toBe("Covers $200/mo in 22.2 days (1.4×/mo)");
  });

  it("formats sub-day (<1 day) payback cleanly when projected monthly savings exceed $600/mo", () => {
    const items = computeCloudSubscriptionPayback(900);
    const [pro, ultra] = items;

    expect(pro.isFullyCovered).toBe(true);
    expect(pro.paybackDays).toBeLessThan(1);
    expect(pro.monthlyMultiple).toBeCloseTo(45, 6);
    expect(pro.summaryText).toBe("Covers $20/mo in <1 day (45.0×/mo)");

    expect(ultra.isFullyCovered).toBe(true);
    expect(ultra.paybackDays).toBeCloseTo((200 / 900) * 30, 6);
    expect(ultra.summaryText).toBe("Covers $200/mo in 6.7 days (4.5×/mo)");
  });

  it("handles zero, negative, NaN, and Infinity inputs plus invalid FX safely", () => {
    for (const invalidSpend of [0, -50, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const items = computeCloudSubscriptionPayback(invalidSpend, Number.NaN);
      expect(items).toHaveLength(2);
      for (const item of items) {
        expect(item.coveragePct).toBe(0);
        expect(item.isFullyCovered).toBe(false);
        expect(item.paybackDays).toBeNull();
        expect(item.monthlyMultiple).toBe(0);
        expect(item.summaryText).toBe("Run local boards to measure");
      }
      expect(items[0].monthlyHkd).toBeCloseTo(156, 6);
      expect(items[1].monthlyHkd).toBeCloseTo(1560, 6);
    }
  });
});

describe("Cycle 142 Track 142B: Privacy Redaction in Spend & Savings Markdown Exports", () => {
  const sampleCards: SignalCard[] = [
    makeSignalCard({
      id: 801,
      ticker: "NVDA",
      llm_model: "qwen3.5:9b",
      llm_prompt_tokens: 400_000,
      llm_completion_tokens: 100_000,
    }),
    makeSignalCard({
      id: 802,
      ticker: "AAPL",
      llm_model: "gpt-4o",
      llm_prompt_tokens: 400_000,
      llm_completion_tokens: 100_000,
    }),
  ];

  it("redacts personal spend dollars in buildSpendSummaryMarkdown when redactDollars is true while preserving tokens and shares", () => {
    const summary = summarizeSpend(sampleCards);
    const fullMd = buildSpendSummaryMarkdown(summary, { dateStamp: "2026-12-24" });
    const redactedMd = buildSpendSummaryMarkdown(summary, {
      dateStamp: "2026-12-24",
      redactDollars: true,
    });

    expect(fullMd).toContain("$2.00 (avg $1.00 / run)");
    expect(fullMd).toContain("| gpt-4o | 1 | 500,000 (50.0%) | $2.00 |");

    expect(redactedMd).toContain("Privacy mask active");
    expect(redactedMd).toContain("| Total Estimated Spend | •••• (avg •••• / run) |");
    expect(redactedMd).toContain("| Total Tokens | 1.00M (800,000 in · 200,000 out) |");
    expect(redactedMd).toContain("| gpt-4o | 1 | 500,000 (50.0%) | •••• |");
    expect(redactedMd).toContain("| qwen3.5:9b | 1 | 500,000 (50.0%) | •••• (local) |");
    expect(redactedMd).not.toContain("$2.00");
    expect(redactedMd).not.toContain("$1.00");
  });

  it("redacts personal USD and HKD savings in buildOllamaSavingsBriefMarkdown and buildOllamaSavingsRoiMarkdown when redactDollars is true while keeping tokens and benchmark rates", () => {
    const summary = summarizeSpend(sampleCards);
    const savings = computeLocalOllamaSavings(summary.lines, "gpt-4o");

    const redactedProof = buildOllamaSavingsBriefMarkdown(savings, "GPT-4o", {
      redactDollars: true,
    });
    expect(redactedProof).toContain("GPT-4o ($2.50/1M in · $10.00/1M out published list rates)");
    expect(redactedProof).toContain("$0.00 paid locally");
    expect(redactedProof).toContain("| Estimated Saved vs GPT-4o | •••• (~•••• at 7.80 USD/HKD) |");
    expect(redactedProof).toContain("| Avg Saved per Local Run | •••• / run |");
    expect(redactedProof).toContain("| Est. 30-day desk pace (30 tickers × 4 analysts) | •••• / mo (~•••• / mo) |");
    expect(redactedProof).toContain("1 local run · 400,000 in / 100,000 out (500,000 total)");
    expect(redactedProof).not.toContain("$2.00");
    expect(redactedProof).not.toContain("HK$15.60");
    expect(redactedProof).not.toContain("$240.00");

    const redactedRoi = buildOllamaSavingsRoiMarkdown({
      savings,
      benchmarkLabel: "GPT-4o",
      tickersPerMonth: 30,
      usdPer1MIn: 2.5,
      usdPer1MOut: 10.0,
      redactDollars: true,
    });
    expect(redactedRoi).toContain("GPT-4o ($2.50/1M in · $10.00/1M out)");
    expect(redactedRoi).toContain("| Actual Local Runs | 1 |");
    expect(redactedRoi).toContain("| Local Tokens Processed | 500,000 (400,000 in / 100,000 out) |");
    expect(redactedRoi).toContain("| Actual Cloud Cost Avoided | •••• (~••••, $0.00 paid locally) |");
    expect(redactedRoi).toContain("| 30-Day Projected Savings | ••••/mo (~••••/mo) |");
    expect(redactedRoi).toContain("| 12-Month Annualized Savings | ••••/yr (~••••/yr) |");
    expect(redactedRoi).not.toContain("$240.00");
    expect(redactedRoi).not.toContain("$2,880.00");
    expect(redactedRoi).not.toContain("HK$");
  });
});

describe("Cycle 142 Track 142B: Payback Strip & 1-Click Hide $ Privacy Mask UI", () => {
  it("mounts spend-subscription-payback-strip below the 3 savings tiles and dynamically updates across benchmark and pace toggles", async () => {
    // 4 local runs × (10,000 in, 2,500 out)
    // GPT-4o:        avg $0.05/run -> 30/mo = $6.00/mo  (30% Pro, 3% Ultra)
    //                                 100/mo = $20.00/mo (100% Pro -> 30.0 days, 10% Ultra)
    // Claude Sonnet: avg $0.0675/run -> 100/mo = $27.00/mo (Covers $20/mo in 22.2 days (1.4×/mo), 14% Ultra)
    // Gemini Pro:    avg $0.0375/run -> 10/mo  = $1.50/mo  (8% Pro, 1% Ultra)
    const cards: SignalCard[] = [
      makeSignalCard({ id: 901, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 902, ticker: "MSFT", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 903, ticker: "0700.HK", llm_model: "ollama/qwen3.5:9b" }),
      makeSignalCard({ id: 904, ticker: "9988.HK", llm_model: "ollama/llama3.2:8b" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    const savingsCard = await screen.findByTestId("spend-ollama-savings-card");
    const monthlyTile = screen.getByTestId("spend-savings-monthly");
    const paybackStrip = screen.getByTestId("spend-subscription-payback-strip");

    // Mounted inside savings card right after the 3 KPI tiles
    expect(savingsCard).toContainElement(paybackStrip);
    expect(
      Boolean(
        monthlyTile.compareDocumentPosition(paybackStrip) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    const proCard = screen.getByTestId("spend-payback-pro-20");
    const ultraCard = screen.getByTestId("spend-payback-ultra-200");
    const proBar = screen.getByTestId("spend-payback-bar-pro-20");
    const ultraBar = screen.getByTestId("spend-payback-bar-ultra-200");

    // Initial GPT-4o at 30/mo ($6.00/mo): both partial -> brushed-gold bars
    expect(proCard).toHaveTextContent("Pro AI Plan · $20/mo");
    expect(proCard).toHaveTextContent("Covers 30% of $20/mo");
    expect(proCard).toHaveAttribute("data-covered", "false");
    expect(proBar.className).toContain("bg-[var(--al-gold)]");
    expect(proBar.style.width).toBe("30%");

    expect(ultraCard).toHaveTextContent("Ultra AI Plan · $200/mo");
    expect(ultraCard).toHaveTextContent("Covers 3% of $200/mo");
    expect(ultraBar.className).toContain("bg-[var(--al-gold)]");
    expect(ultraBar.style.width).toBe("3%");

    // Switch pace to 100/mo ($20.00/mo): Pro hits exact 100% break-even -> emerald bar!
    fireEvent.click(screen.getByTestId("spend-pace-preset-100"));
    expect(proCard).toHaveTextContent("Covers $20/mo in 30.0 days (1.0×/mo)");
    expect(proCard).toHaveAttribute("data-covered", "true");
    expect(proBar.className).toContain("bg-emerald-600");
    expect(proBar.style.width).toBe("100%");
    expect(ultraCard).toHaveTextContent("Covers 10% of $200/mo");
    expect(ultraBar.className).toContain("bg-[var(--al-gold)]");

    // Switch benchmark to Claude Sonnet at 100/mo ($27.00/mo) -> Pro 22.2 days (1.4×/mo), Ultra 14%
    fireEvent.click(screen.getByTestId("spend-savings-benchmark-claude-sonnet"));
    expect(proCard).toHaveTextContent("Covers $20/mo in 22.2 days (1.4×/mo)");
    expect(proBar.className).toContain("bg-emerald-600");
    expect(ultraCard).toHaveTextContent("Covers 14% of $200/mo");

    // Switch to Gemini Pro + 10/mo ($1.50/mo) -> drops back to brushed-gold partial coverage
    fireEvent.click(screen.getByTestId("spend-savings-benchmark-gemini-pro"));
    fireEvent.click(screen.getByTestId("spend-pace-preset-10"));
    expect(proCard).toHaveTextContent("Covers 8% of $20/mo");
    expect(proCard).toHaveAttribute("data-covered", "false");
    expect(proBar.className).toContain("bg-[var(--al-gold)]");
    expect(ultraCard).toHaveTextContent("Covers 1% of $200/mo");
  });

  it("switches both Pro and Ultra bars to emerald when high local token volume exceeds $200/mo", async () => {
    // 2 local runs with 400k/100k + 600k/100k -> GPT-4o avg $2.25/run -> 30/mo = $270.00/mo
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 911,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
      }),
      makeSignalCard({
        id: 912,
        ticker: "0700.HK",
        llm_model: "ollama/llama3.2:8b",
        llm_prompt_tokens: 600_000,
        llm_completion_tokens: 100_000,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-subscription-payback-strip");

    const proCard = screen.getByTestId("spend-payback-pro-20");
    const ultraCard = screen.getByTestId("spend-payback-ultra-200");
    const proBar = screen.getByTestId("spend-payback-bar-pro-20");
    const ultraBar = screen.getByTestId("spend-payback-bar-ultra-200");

    expect(proCard).toHaveTextContent("Covers $20/mo in 2.2 days (13.5×/mo)");
    expect(proBar.className).toContain("bg-emerald-600");
    expect(proBar.style.width).toBe("100%");

    expect(ultraCard).toHaveTextContent("Covers $200/mo in 22.2 days (1.4×/mo)");
    expect(ultraBar.className).toContain("bg-emerald-600");
    expect(ultraBar.style.width).toBe("100%");
  });

  it("renders spend-privacy-toggle-btn in header actions with brushed-gold active pill, tick sound, aria-pressed, and masks dollar figures across the board while preserving tokens, shares, and payback metrics", async () => {
    const nowIso = new Date().toISOString();
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 921,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
        created_at: nowIso,
      }),
      makeSignalCard({
        id: 922,
        ticker: "0700.HK",
        llm_model: "ollama/llama3.2:8b",
        llm_prompt_tokens: 600_000,
        llm_completion_tokens: 100_000,
        created_at: nowIso,
      }),
      makeSignalCard({
        id: 923,
        ticker: "AAPL",
        llm_model: "gpt-4o",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
        created_at: nowIso,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-ollama-savings-card");

    const privacyBtn = screen.getByTestId("spend-privacy-toggle-btn");
    expect(privacyBtn).toHaveClass("print:hidden");
    expect(privacyBtn.className).not.toContain("al-chip-btn");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");

    // Before masking: dollar amounts are visible
    expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("$2.00");
    expect(screen.getByTestId("spend-kpi-today-cost")).toHaveTextContent("$2.00");
    expect(screen.getByTestId("spend-kpi-total-tokens")).toHaveTextContent("1.70M");
    expect(screen.getByTestId("spend-kpi-avg-cost")).toHaveTextContent("$0.67");
    expect(screen.getByTestId("spend-print-total-cost")).toHaveTextContent("$2.00");
    expect(screen.getByTestId("spend-savings-usd")).toHaveTextContent("$4.50");
    expect(screen.getByTestId("spend-savings-usd")).toHaveTextContent("~HK$35.10");
    expect(screen.getByTestId("spend-savings-monthly")).toHaveTextContent("$270.00");
    expect(screen.getByTestId("spend-savings-annual")).toHaveTextContent("~$3,240.00/yr");
    expect(screen.getByTestId("spend-run-cost-923")).toHaveTextContent("$2.00");

    // Toggle Hide $ ON
    soundSpy.mockClear();
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

    // Header print masthead & dollar KPIs masked; Tokens KPI remains unmasked
    expect(screen.getByTestId("spend-print-total-cost")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-kpi-today-cost")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-kpi-avg-cost")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-kpi-total-tokens")).toHaveTextContent("1.70M");

    // Savings card masks USD/HKD/annual while keeping $0.00 paid locally, Local Tokens, and payback days
    const savingsUsd = screen.getByTestId("spend-savings-usd");
    const savingsTokens = screen.getByTestId("spend-savings-tokens");
    const savingsMonthly = screen.getByTestId("spend-savings-monthly");
    const savingsAnnual = screen.getByTestId("spend-savings-annual");
    const paybackStrip = screen.getByTestId("spend-subscription-payback-strip");

    expect(savingsUsd).toHaveTextContent("••••");
    expect(savingsUsd).toHaveTextContent("$0.00 paid locally");
    expect(savingsUsd.textContent).not.toContain("$4.50");
    expect(savingsUsd.textContent).not.toContain("HK$35.10");

    expect(savingsTokens).toHaveTextContent("1.20M");
    expect(savingsTokens).toHaveTextContent("2 local runs");

    expect(savingsMonthly).toHaveTextContent("••••");
    expect(savingsMonthly.textContent).not.toContain("$270.00");
    expect(savingsMonthly.textContent).not.toContain("HK$2,106.00");
    expect(savingsAnnual).toHaveTextContent("••••/yr");
    expect(savingsAnnual.textContent).not.toContain("$3,240.00");

    // Payback strip keeps payback days, multiples, and progress bars while hiding raw $20/$200
    expect(paybackStrip).toHaveTextContent("Pro AI Plan");
    expect(paybackStrip).toHaveTextContent("Ultra AI Plan");
    expect(paybackStrip).toHaveTextContent("Covered in 2.2 days (13.5×/mo)");
    expect(paybackStrip).toHaveTextContent("Covered in 22.2 days (1.4×/mo)");
    expect(paybackStrip.textContent).not.toContain("$");

    // Recent Runs cost column masked while preserving token counts and Local badges
    expect(screen.getByTestId("spend-run-cost-923")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-run-cost-921")).toHaveTextContent("••••");
    expect(screen.getAllByText("Local").length).toBeGreaterThanOrEqual(2);

    // Switch to Overview & Models tab -> Full Board Unit Economics stays masked while preserving Local Zero-Cost Routing %
    fireEvent.click(screen.getByTestId("spend-tab-overview"));
    const unitEconomics = screen.getByTestId("spend-unit-economics");
    expect(unitEconomics).toHaveTextContent("••••");
    expect(unitEconomics.textContent).not.toContain("$0.67");
    expect(unitEconomics).toHaveTextContent("70.6%");

    // Switch back to Run Ledger & Pace and toggle OFF -> restores all dollar figures cleanly
    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("$2.00");
    expect(screen.getByTestId("spend-savings-usd")).toHaveTextContent("$4.50");
    const restoredPaybackStrip = screen.getByTestId("spend-subscription-payback-strip");
    expect(restoredPaybackStrip).toHaveTextContent("Pro AI Plan · $20/mo");
    expect(restoredPaybackStrip).toHaveTextContent("Covers $20/mo in 2.2 days (13.5×/mo)");
  });

  it("keeps $0.00 local unit economics unmasked on 100% local boards even when Hide $ privacy mode is active", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 931,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-unit-economics");

    fireEvent.click(screen.getByTestId("spend-privacy-toggle-btn"));

    const unitEconomics = screen.getByTestId("spend-unit-economics");
    expect(unitEconomics).toHaveTextContent("$0.00 local");
    expect(unitEconomics).toHaveTextContent("~$0.00");
    expect(unitEconomics).toHaveTextContent("100%");

    // Payback strip shows percentage without leaking $20/$200 on Run Ledger & Pace tab
    await openLedgerTab();
    const paybackStrip = screen.getByTestId("spend-subscription-payback-strip");
    expect(paybackStrip).toHaveTextContent("Covers 30% of plan");
    expect(paybackStrip).toHaveTextContent("Covers 3% of plan");
    expect(paybackStrip.textContent).not.toContain("$");
  });

  it("masks personal spend and savings dollars in Copy Spend Brief, Copy ROI, and Copy Savings Proof when Hide $ is active", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 941,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
      }),
      makeSignalCard({
        id: 942,
        ticker: "AAPL",
        llm_model: "gpt-4o",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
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

    try {
      renderSpendBoard();
      await openLedgerTab();
      await screen.findByTestId("spend-ollama-savings-card");

      // Activate Hide $ privacy mode
      fireEvent.click(screen.getByTestId("spend-privacy-toggle-btn"));

      // 1. Copy Spend Brief
      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-brief-btn"));
      });
      const briefMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(briefMd).toContain("| Total Estimated Spend | •••• (avg •••• / run) |");
      expect(briefMd).toContain("| gpt-4o | 1 | 500,000 (50.0%) | •••• |");
      expect(briefMd).not.toContain("$2.00");
      expect(briefMd).not.toContain("$1.00");

      // 2. Copy ROI
      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-savings-btn"));
      });
      const roiMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(roiMd).toContain("GPT-4o ($2.50/1M in · $10.00/1M out)");
      expect(roiMd).toContain("| Actual Cloud Cost Avoided | •••• (~••••, $0.00 paid locally) |");
      expect(roiMd).toContain("| 30-Day Projected Savings | ••••/mo (~••••/mo) |");
      expect(roiMd).toContain("| 12-Month Annualized Savings | ••••/yr (~••••/yr) |");
      expect(roiMd).not.toContain("$240.00");
      expect(roiMd).not.toContain("$2,880.00");

      // 3. Copy Savings Proof
      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-savings-copy-btn"));
      });
      const proofMd = String(writeText.mock.calls[2]?.[0] ?? "");
      expect(proofMd).toContain("| Estimated Saved vs GPT-4o | •••• (~•••• at 7.80 USD/HKD) |");
      expect(proofMd).toContain("500,000 total");
      expect(proofMd).not.toContain("$2.00");
      expect(proofMd).not.toContain("$240.00");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("enforces zero .al-glass, zero backdrop-blur, mobile-safe wrapping, and accessible progressbars on payback strip and privacy toggle", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 951, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    await openLedgerTab();
    const paybackStrip = await screen.findByTestId("spend-subscription-payback-strip");
    const privacyBtn = screen.getByTestId("spend-privacy-toggle-btn");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    expect(paybackStrip.className).toContain("min-w-0");
    expect(paybackStrip.className).toContain("max-w-full");
    expect(privacyBtn.className).toContain("max-w-full");
    expect(privacyBtn.className).not.toContain("al-chip-btn");

    const bars = within(paybackStrip).getAllByRole("progressbar");
    expect(bars).toHaveLength(2);
    for (const bar of bars) {
      expect(bar).toHaveAttribute("aria-valuemin", "0");
      expect(bar).toHaveAttribute("aria-valuemax", "100");
    }
  });

  it("masks model breakdown cost columns, avg efficiency pill, and stacked-bar inspected tooltips under Hide $ while keeping token share % intact", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 961,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
      }),
      makeSignalCard({
        id: 962,
        ticker: "AAPL",
        llm_model: "gpt-4o",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000,
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-model-breakdown");

    // Toggle Hide $ ON
    fireEvent.click(screen.getByTestId("spend-privacy-toggle-btn"));

    // Avg pill masks dollar cost
    expect(screen.getByText("Avg •••• / run")).toBeInTheDocument();

    // Hovering a stacked-bar segment masks cost while preserving token count & share %
    const gptSegment = screen.getByRole("button", { name: /gpt-4o: 50\.0% token share/i });
    expect(gptSegment.getAttribute("title")).toContain("••••");
    expect(gptSegment.getAttribute("title")).not.toContain("$2.00");
    fireEvent.mouseEnter(gptSegment);
    expect(screen.getByText(/500,000 tok \(50\.0%\)/)).toBeInTheDocument();

    // All breakdown cost cells show masked state with zero raw "$2.00"
    const maskedBreakdownCells = document.querySelectorAll('[data-masked="true"]');
    expect(maskedBreakdownCells.length).toBeGreaterThanOrEqual(4);
    expect(document.body.textContent).not.toContain("$2.00");
  });
});
