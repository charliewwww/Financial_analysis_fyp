/**
 * Unit & component tests for Cycle 166 Track 166C (142nd Vitest suite):
 * SpendBoard Model Breakdown 4-Lens Sort (Tokens / Runs / Evidence % / Cost)
 * & Local Ollama Savings Custom Monthly Ticker Pace Input (1..500).
 *
 * 18 focused tests:
 * - 7 pure unit tests for `sortModelBreakdownItems`
 * - 11 component integration tests for 4-lens sort UI, custom monthly pace input,
 *   preset synchronization, out-of-range resilience, `Hide $` privacy redaction,
 *   and solid museum-editorial / print / mobile-wrap invariants.
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  sortModelBreakdownItems,
  SpendBoard,
  type ModelBreakdownItem,
  type SpendModelSortMode,
} from "@/components/SpendBoard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/spend",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
}));

function makeBreakdownItem(
  overrides: Partial<ModelBreakdownItem> & Pick<ModelBreakdownItem, "model">,
): ModelBreakdownItem {
  return {
    runs: 1,
    promptTokens: 10_000,
    completionTokens: 2_500,
    totalTokens: 12_500,
    estimatedCostUsd: 0,
    isZeroCost: true,
    hasUnpriced: false,
    sharePct: 25,
    exactSharePct: 25,
    avgEvidencePct: 80,
    passRatePct: 100,
    color: "#b8860b",
    ...overrides,
  };
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Verified AI server ramp across Asia supply chain.",
    key_catalyst: "Next-gen GPU rack shipments",
    key_risk: "Gross margin normalization",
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
    created_at: "2026-12-24T06:00:00Z",
    status: "active",
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 10_000,
    llm_completion_tokens: 2_500,
    ...overrides,
  };
}

function makeFourModelFixture(): SignalCard[] {
  return [
    // qwen3.5:9b — 2 runs, 200,000 tokens, $0.00 local, 91% avg evidence (100% pass)
    makeSignalCard({
      id: 101,
      ticker: "NVDA",
      llm_model: "qwen3.5:9b",
      llm_prompt_tokens: 80_000,
      llm_completion_tokens: 20_000,
      confidence: 0.92,
      validation_score: "PASSED",
    }),
    makeSignalCard({
      id: 102,
      ticker: "0700.HK",
      llm_model: "qwen3.5:9b",
      llm_prompt_tokens: 80_000,
      llm_completion_tokens: 20_000,
      confidence: 0.9,
      validation_score: "PASSED",
    }),
    // google/gemini-2.5-flash — 4 runs, 50,000 tokens, $0.012 cloud, 78% avg evidence
    makeSignalCard({
      id: 201,
      ticker: "AAPL",
      llm_model: "google/gemini-2.5-flash",
      llm_prompt_tokens: 10_000,
      llm_completion_tokens: 2_500,
      confidence: 0.78,
      validation_score: "PASSED",
    }),
    makeSignalCard({
      id: 202,
      ticker: "MSFT",
      llm_model: "google/gemini-2.5-flash",
      llm_prompt_tokens: 10_000,
      llm_completion_tokens: 2_500,
      confidence: 0.78,
      validation_score: "PASSED",
    }),
    makeSignalCard({
      id: 203,
      ticker: "LLY",
      llm_model: "google/gemini-2.5-flash",
      llm_prompt_tokens: 10_000,
      llm_completion_tokens: 2_500,
      confidence: 0.78,
      validation_score: "PASSED",
    }),
    makeSignalCard({
      id: 204,
      ticker: "META",
      llm_model: "google/gemini-2.5-flash",
      llm_prompt_tokens: 10_000,
      llm_completion_tokens: 2_500,
      confidence: 0.78,
      validation_score: "PASSED",
    }),
    // gpt-4o — 1 run, 120,000 tokens, $0.45 cloud, 85% avg evidence
    makeSignalCard({
      id: 301,
      ticker: "TSM",
      llm_model: "gpt-4o",
      llm_prompt_tokens: 100_000,
      llm_completion_tokens: 20_000,
      confidence: 0.85,
      validation_score: "PASSED",
    }),
    // ollama/llama3.2:8b — 3 runs, 75,000 tokens, $0.00 local, null evidence
    makeSignalCard({
      id: 401,
      ticker: "9988.HK",
      llm_model: "ollama/llama3.2:8b",
      llm_prompt_tokens: 20_000,
      llm_completion_tokens: 5_000,
      confidence: null,
      validation_score: null,
    }),
    makeSignalCard({
      id: 402,
      ticker: "3690.HK",
      llm_model: "ollama/llama3.2:8b",
      llm_prompt_tokens: 20_000,
      llm_completion_tokens: 5_000,
      confidence: null,
      validation_score: null,
    }),
    makeSignalCard({
      id: 403,
      ticker: "1211.HK",
      llm_model: "ollama/llama3.2:8b",
      llm_prompt_tokens: 20_000,
      llm_completion_tokens: 5_000,
      confidence: null,
      validation_score: null,
    }),
  ];
}

function makePaceSavingsFixture(): SignalCard[] {
  // 2 local runs × (200k in, 50k out) -> GPT-4o saved = $2.00 ($1.00/run)
  // 30/mo = $120.00/mo ($1,440.00/yr) | Pro 5.0 days (6.0×/mo), Ultra 60%
  // 60/mo = $240.00/mo ($2,880.00/yr) | Pro 2.5 days (12.0×/mo), Ultra 25.0 days (1.2×/mo)
  return [
    makeSignalCard({
      id: 501,
      ticker: "NVDA",
      llm_model: "qwen3.5:9b",
      llm_prompt_tokens: 200_000,
      llm_completion_tokens: 50_000,
    }),
    makeSignalCard({
      id: 502,
      ticker: "0700.HK",
      llm_model: "ollama/llama3.2:8b",
      llm_prompt_tokens: 200_000,
      llm_completion_tokens: 50_000,
    }),
  ];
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

function getRenderedModelOrder(): string[] {
  return screen
    .getAllByTestId("spend-model-row")
    .map((el) => el.getAttribute("data-model") ?? "");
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
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ── 1. Pure Unit Tests: sortModelBreakdownItems (7 tests) ─────────────────────

describe("sortModelBreakdownItems (pure 4-lens sorter)", () => {
  const sampleItems: ModelBreakdownItem[] = [
    makeBreakdownItem({
      model: "google/gemini-2.5-flash",
      runs: 6,
      totalTokens: 50_000,
      estimatedCostUsd: 0.04,
      isZeroCost: false,
      avgEvidencePct: 78,
      passRatePct: 83,
    }),
    makeBreakdownItem({
      model: "qwen3.5:9b",
      runs: 2,
      totalTokens: 200_000,
      estimatedCostUsd: 0,
      isZeroCost: true,
      avgEvidencePct: 91,
      passRatePct: 100,
    }),
    makeBreakdownItem({
      model: "gpt-4o",
      runs: 1,
      totalTokens: 120_000,
      estimatedCostUsd: 0.45,
      isZeroCost: false,
      avgEvidencePct: 85,
      passRatePct: 100,
    }),
    makeBreakdownItem({
      model: "ollama/llama3.2:8b",
      runs: 4,
      totalTokens: 75_000,
      estimatedCostUsd: 0,
      isZeroCost: true,
      avgEvidencePct: null,
      passRatePct: null,
    }),
  ];

  it("1. sorts by descending totalTokens by default and under explicit 'tokens' lens", () => {
    const defaultSorted = sortModelBreakdownItems(sampleItems);
    const explicitSorted = sortModelBreakdownItems(sampleItems, "tokens");
    const expected = [
      "qwen3.5:9b",
      "gpt-4o",
      "ollama/llama3.2:8b",
      "google/gemini-2.5-flash",
    ];
    expect(defaultSorted.map((i) => i.model)).toEqual(expected);
    expect(explicitSorted.map((i) => i.model)).toEqual(expected);
  });

  it("2. sorts by descending runs under the 'runs' lens", () => {
    const sorted = sortModelBreakdownItems(sampleItems, "runs");
    expect(sorted.map((i) => i.model)).toEqual([
      "google/gemini-2.5-flash",
      "ollama/llama3.2:8b",
      "qwen3.5:9b",
      "gpt-4o",
    ]);
  });

  it("3. sorts by descending avgEvidencePct with null evidence ranked strictly last (even behind 0%)", () => {
    const itemsWithZeroAndNull: ModelBreakdownItem[] = [
      makeBreakdownItem({
        model: "unmeasured-local",
        avgEvidencePct: null,
        passRatePct: 100,
        totalTokens: 500_000,
      }),
      makeBreakdownItem({
        model: "zero-evidence",
        avgEvidencePct: 0,
        passRatePct: 0,
        totalTokens: 10_000,
      }),
      makeBreakdownItem({
        model: "high-evidence-low-pass",
        avgEvidencePct: 88,
        passRatePct: 50,
        totalTokens: 90_000,
      }),
      makeBreakdownItem({
        model: "high-evidence-full-pass",
        avgEvidencePct: 88,
        passRatePct: 100,
        totalTokens: 40_000,
      }),
    ];

    const sorted = sortModelBreakdownItems(itemsWithZeroAndNull, "evidence");
    expect(sorted.map((i) => i.model)).toEqual([
      "high-evidence-full-pass",
      "high-evidence-low-pass",
      "zero-evidence",
      "unmeasured-local",
    ]);
  });

  it("4. sorts by descending estimatedCostUsd ?? 0 placing priced cloud models ahead of $0.00 local and unpriced models", () => {
    const costItems: ModelBreakdownItem[] = [
      makeBreakdownItem({
        model: "qwen3.5:9b",
        estimatedCostUsd: 0,
        isZeroCost: true,
        totalTokens: 300_000,
      }),
      makeBreakdownItem({
        model: "custom/unpriced-model",
        estimatedCostUsd: null,
        isZeroCost: false,
        hasUnpriced: true,
        totalTokens: 200_000,
      }),
      makeBreakdownItem({
        model: "google/gemini-2.5-flash",
        estimatedCostUsd: 0.04,
        isZeroCost: false,
        totalTokens: 80_000,
      }),
      makeBreakdownItem({
        model: "gpt-4o",
        estimatedCostUsd: 0.45,
        isZeroCost: false,
        totalTokens: 50_000,
      }),
    ];

    const sorted = sortModelBreakdownItems(costItems, "cost");
    expect(sorted.map((i) => i.model)).toEqual([
      "gpt-4o",
      "google/gemini-2.5-flash",
      "qwen3.5:9b",
      "custom/unpriced-model",
    ]);
  });

  it("5. applies deterministic tie-breakers (runs / totalTokens / passRatePct / model.localeCompare) across all 4 lenses", () => {
    // Tokens tie -> runs desc -> model asc
    const tokensTie = [
      makeBreakdownItem({ model: "zeta", totalTokens: 50_000, runs: 2 }),
      makeBreakdownItem({ model: "alpha", totalTokens: 50_000, runs: 2 }),
      makeBreakdownItem({ model: "beta", totalTokens: 50_000, runs: 5 }),
    ];
    expect(sortModelBreakdownItems(tokensTie, "tokens").map((i) => i.model)).toEqual([
      "beta",
      "alpha",
      "zeta",
    ]);

    // Runs tie -> totalTokens desc -> model asc
    const runsTie = [
      makeBreakdownItem({ model: "zeta", runs: 3, totalTokens: 20_000 }),
      makeBreakdownItem({ model: "alpha", runs: 3, totalTokens: 20_000 }),
      makeBreakdownItem({ model: "gamma", runs: 3, totalTokens: 80_000 }),
    ];
    expect(sortModelBreakdownItems(runsTie, "runs").map((i) => i.model)).toEqual([
      "gamma",
      "alpha",
      "zeta",
    ]);

    // Evidence + passRate tie -> totalTokens desc -> model asc
    const evidenceTie = [
      makeBreakdownItem({
        model: "zeta",
        avgEvidencePct: 85,
        passRatePct: 100,
        totalTokens: 30_000,
      }),
      makeBreakdownItem({
        model: "alpha",
        avgEvidencePct: 85,
        passRatePct: 100,
        totalTokens: 30_000,
      }),
      makeBreakdownItem({
        model: "delta",
        avgEvidencePct: 85,
        passRatePct: 100,
        totalTokens: 90_000,
      }),
    ];
    expect(sortModelBreakdownItems(evidenceTie, "evidence").map((i) => i.model)).toEqual([
      "delta",
      "alpha",
      "zeta",
    ]);

    // Cost tie -> totalTokens desc -> model asc
    const costTie = [
      makeBreakdownItem({ model: "zeta", estimatedCostUsd: 0.1, totalTokens: 40_000 }),
      makeBreakdownItem({ model: "alpha", estimatedCostUsd: 0.1, totalTokens: 40_000 }),
      makeBreakdownItem({ model: "beta", estimatedCostUsd: 0.1, totalTokens: 95_000 }),
    ];
    expect(sortModelBreakdownItems(costTie, "cost").map((i) => i.model)).toEqual([
      "beta",
      "alpha",
      "zeta",
    ]);
  });

  it("6. returns fresh arrays for empty and singleton inputs without aliasing the input reference", () => {
    const empty: ModelBreakdownItem[] = [];
    const sortedEmpty = sortModelBreakdownItems(empty, "cost");
    expect(sortedEmpty).toEqual([]);
    expect(sortedEmpty).not.toBe(empty);

    const single = [makeBreakdownItem({ model: "qwen3.5:9b" })];
    const sortedSingle = sortModelBreakdownItems(single, "evidence");
    expect(sortedSingle).toEqual(single);
    expect(sortedSingle).not.toBe(single);
  });

  it("7. never mutates deeply frozen inputs across any of the 4 sort lenses", () => {
    const frozenItems = Object.freeze(
      sampleItems.map((item) => Object.freeze({ ...item })),
    );
    const originalOrder = frozenItems.map((item) => item.model);

    const modes: readonly SpendModelSortMode[] = ["tokens", "runs", "evidence", "cost"];
    for (const mode of modes) {
      const result = sortModelBreakdownItems(frozenItems, mode);
      expect(result).not.toBe(frozenItems);
      expect(result).toHaveLength(frozenItems.length);
      expect(frozenItems.map((item) => item.model)).toEqual(originalOrder);
    }
  });
});

// ── 2. Component Integration Tests (11 tests) ─────────────────────────────────

describe("SpendBoard Model Breakdown 4-Lens Sort & Custom Monthly Pace Input UI", () => {
  it("8. hides spend-model-sort-group when fewer than 2 models are present", async () => {
    const singleModelCards: SignalCard[] = [
      makeSignalCard({ id: 1, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 2, ticker: "MSFT", llm_model: "qwen3.5:9b" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: singleModelCards,
      total: singleModelCards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const rows = await screen.findAllByTestId("spend-model-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute("data-model", "qwen3.5:9b");
    expect(screen.queryByTestId("spend-model-sort-group")).not.toBeInTheDocument();
  });

  it("9. renders spend-model-sort-group with Tokens brushed-gold active when >= 2 models exist and orders rows by descending tokens", async () => {
    const cards = makeFourModelFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const sortGroup = await screen.findByTestId("spend-model-sort-group");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort model breakdown");
    expect(sortGroup).toHaveTextContent("Sort:");

    const tokensBtn = screen.getByTestId("spend-model-sort-tokens");
    const runsBtn = screen.getByTestId("spend-model-sort-runs");
    const evidenceBtn = screen.getByTestId("spend-model-sort-evidence");
    const costBtn = screen.getByTestId("spend-model-sort-cost");

    expect(tokensBtn).toHaveTextContent("Tokens");
    expect(runsBtn).toHaveTextContent("Runs");
    expect(evidenceBtn).toHaveTextContent("Evidence %");
    expect(costBtn).toHaveTextContent("Cost");

    expect(tokensBtn).toHaveAttribute("aria-pressed", "true");
    expect(tokensBtn).toHaveAttribute("data-active", "true");
    expect(tokensBtn.className).toContain("border-[var(--al-gold)]");
    expect(tokensBtn.className).toContain("bg-[#fef9eb]");
    expect(tokensBtn.className).toContain("text-[#7c5a00]");
    expect(tokensBtn.className).toContain("dark:bg-[#241d0c]");
    expect(tokensBtn.className).toContain("dark:text-[#f5d57a]");

    for (const inactiveBtn of [runsBtn, evidenceBtn, costBtn]) {
      expect(inactiveBtn).toHaveAttribute("aria-pressed", "false");
      expect(inactiveBtn).toHaveAttribute("data-active", "false");
    }

    expect(getRenderedModelOrder()).toEqual([
      "qwen3.5:9b",
      "gpt-4o",
      "ollama/llama3.2:8b",
      "google/gemini-2.5-flash",
    ]);
  });

  it("10. clicking Runs reorders spend-model-row by descending run count and fires tick sound", async () => {
    const cards = makeFourModelFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await screen.findByTestId("spend-model-sort-group");

    soundSpy.mockClear();
    const runsBtn = screen.getByTestId("spend-model-sort-runs");
    fireEvent.click(runsBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(runsBtn).toHaveAttribute("aria-pressed", "true");
    expect(runsBtn).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("spend-model-sort-tokens")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getRenderedModelOrder()).toEqual([
      "google/gemini-2.5-flash",
      "ollama/llama3.2:8b",
      "qwen3.5:9b",
      "gpt-4o",
    ]);
  });

  it("11. clicking Evidence % reorders spend-model-row by descending avgEvidencePct with null evidence last", async () => {
    const cards = makeFourModelFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await screen.findByTestId("spend-model-sort-group");

    soundSpy.mockClear();
    const evidenceBtn = screen.getByTestId("spend-model-sort-evidence");
    fireEvent.click(evidenceBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(evidenceBtn).toHaveAttribute("aria-pressed", "true");
    expect(evidenceBtn).toHaveAttribute("data-active", "true");
    expect(getRenderedModelOrder()).toEqual([
      "qwen3.5:9b",
      "gpt-4o",
      "google/gemini-2.5-flash",
      "ollama/llama3.2:8b",
    ]);
  });

  it("12. clicking Cost places priced cloud models ahead of $0.00 local models and suppresses tick audio on already-active click", async () => {
    const cards = makeFourModelFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await screen.findByTestId("spend-model-sort-group");

    // Clicking already-active Tokens must NOT play desk sound
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("spend-model-sort-tokens"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Cost plays tick sound and reorders priced cloud ahead of $0.00 local
    const costBtn = screen.getByTestId("spend-model-sort-cost");
    fireEvent.click(costBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(costBtn).toHaveAttribute("aria-pressed", "true");
    expect(getRenderedModelOrder()).toEqual([
      "gpt-4o",
      "google/gemini-2.5-flash",
      "qwen3.5:9b",
      "ollama/llama3.2:8b",
    ]);

    // Clicking Cost again while already active must NOT play desk sound
    soundSpy.mockClear();
    fireEvent.click(costBtn);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("13. custom monthly pace input (60 tickers/mo) scales monthly & annual USD/HKD projections and Cloud Subscription Payback immediately", async () => {
    const cards = makePaceSavingsFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-ollama-savings-card");

    const customInput = screen.getByTestId("spend-savings-custom-pace-input");
    expect(customInput).toHaveAttribute("type", "number");
    expect(customInput).toHaveAttribute("min", "1");
    expect(customInput).toHaveAttribute("max", "500");
    expect(customInput).toHaveAttribute("step", "5");
    expect(customInput).toHaveAttribute("aria-label", "Custom monthly tickers pace");
    expect(customInput).toHaveAttribute("placeholder", "Custom");

    // Baseline 30/mo: $120.00/mo, ~$1,440.00/yr, Ultra 60% (partial)
    const monthlyCell = screen.getByTestId("spend-savings-monthly");
    const annualCell = screen.getByTestId("spend-savings-annual");
    const proCard = screen.getByTestId("spend-payback-pro-20");
    const ultraCard = screen.getByTestId("spend-payback-ultra-200");

    expect(monthlyCell).toHaveTextContent("$120.00");
    expect(ultraCard).toHaveAttribute("data-covered", "false");
    expect(ultraCard).toHaveTextContent("Covers 60% of $200/mo");

    // Type custom pace 60 tickers/mo -> immediately doubles to $240.00/mo & flips Ultra to covered!
    fireEvent.change(customInput, { target: { value: "60" } });

    expect(customInput).toHaveAttribute("data-active", "true");
    expect(monthlyCell).toHaveTextContent("$240.00");
    expect(monthlyCell).toHaveTextContent("~HK$1,872.00/mo");
    expect(monthlyCell).toHaveTextContent("60 tickers × 4 analysts");
    expect(annualCell).toHaveTextContent("~$2,880.00/yr (~HK$22,464.00/yr)");

    expect(proCard).toHaveTextContent("Covers $20/mo in 2.5 days (12.0×/mo)");
    expect(ultraCard).toHaveAttribute("data-covered", "true");
    expect(ultraCard).toHaveTextContent("Covers $200/mo in 25.0 days (1.2×/mo)");
    expect(screen.getByTestId("spend-subscription-payback-strip")).toHaveTextContent(
      "60/mo pace",
    );
  });

  it("14. custom monthly pace input (60 tickers/mo) propagates cleanly into Copy ROI Markdown output", async () => {
    const cards = makePaceSavingsFixture();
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

      fireEvent.change(screen.getByTestId("spend-savings-custom-pace-input"), {
        target: { value: "60" },
      });

      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-savings-btn"));
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain("60 tickers × 4 analysts (240 specialist runs/mo)");
      expect(copiedMd).toContain("| 30-Day Projected Savings | $240.00/mo (~HK$1,872.00/mo) |");
      expect(copiedMd).toContain(
        "| 12-Month Annualized Savings | $2,880.00/yr (~HK$22,464.00/yr) |",
      );
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("15. custom monthly pace input syncs seamlessly with 10 / 30 / 100 preset pills", async () => {
    const cards = makePaceSavingsFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-ollama-savings-card");

    const btn10 = screen.getByTestId("spend-pace-preset-10");
    const btn30 = screen.getByTestId("spend-pace-preset-30");
    const btn100 = screen.getByTestId("spend-pace-preset-100");
    const customInput = screen.getByTestId(
      "spend-savings-custom-pace-input",
    ) as HTMLInputElement;

    // Entering custom 60 deactivates all preset pills
    fireEvent.change(customInput, { target: { value: "60" } });
    expect(btn10).toHaveAttribute("aria-pressed", "false");
    expect(btn30).toHaveAttribute("aria-pressed", "false");
    expect(btn100).toHaveAttribute("aria-pressed", "false");
    expect(customInput.value).toBe("60");

    // Entering a preset value (100) highlights the matching preset pill
    fireEvent.change(customInput, { target: { value: "100" } });
    expect(btn100).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("spend-savings-monthly")).toHaveTextContent("$400.00");

    // Switching back to custom 45, then clicking 10/mo preset clears custom input seamlessly
    fireEvent.change(customInput, { target: { value: "45" } });
    expect(btn100).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(btn10);

    expect(customInput.value).toBe("");
    expect(customInput).toHaveAttribute("data-active", "false");
    expect(btn10).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("spend-savings-monthly")).toHaveTextContent("$40.00");
    expect(screen.getByTestId("spend-savings-monthly")).toHaveTextContent(
      "10 tickers × 4 analysts",
    );
  });

  it("16. out-of-range (0, -15, 999) and empty custom pace inputs degrade gracefully with zero NaN", async () => {
    const cards = makePaceSavingsFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-ollama-savings-card");

    const customInput = screen.getByTestId(
      "spend-savings-custom-pace-input",
    ) as HTMLInputElement;
    const monthlyCell = screen.getByTestId("spend-savings-monthly");
    const annualCell = screen.getByTestId("spend-savings-annual");

    // Zero -> falls back gracefully to valid preset (30/mo), never $0.00 or NaN
    fireEvent.change(customInput, { target: { value: "0" } });
    expect(monthlyCell.textContent).not.toContain("NaN");
    expect(monthlyCell).toHaveTextContent("$120.00");

    // Negative -> falls back gracefully to valid preset (30/mo), never negative or NaN
    fireEvent.change(customInput, { target: { value: "-15" } });
    expect(monthlyCell.textContent).not.toContain("NaN");
    expect(monthlyCell.textContent).not.toContain("-$");
    expect(monthlyCell).toHaveTextContent("$120.00");
    fireEvent.blur(customInput);
    expect(customInput.value).toBe("");

    // Above 500 -> clamps cleanly to 500/mo ($2,000.00/mo, $24,000.00/yr)
    fireEvent.change(customInput, { target: { value: "999" } });
    expect(monthlyCell.textContent).not.toContain("NaN");
    expect(monthlyCell).toHaveTextContent("$2,000.00");
    expect(monthlyCell).toHaveTextContent("500 tickers × 4 analysts");
    expect(annualCell).toHaveTextContent("~$24,000.00/yr (~HK$187,200.00/yr)");
    fireEvent.blur(customInput);
    expect(customInput.value).toBe("500");

    // Clearing to empty -> restores preset cleanly without NaN
    fireEvent.change(customInput, { target: { value: "" } });
    expect(monthlyCell.textContent).not.toContain("NaN");
    expect(monthlyCell).toHaveTextContent("$120.00");
    expect(monthlyCell).toHaveTextContent("30 tickers × 4 analysts");
  });

  it("17. Hide $ privacy mask redacts all dollar savings and Copy ROI cleanly while custom pace (60) is active", async () => {
    const cards = makePaceSavingsFixture();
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

      // Set custom pace to 60/mo and enable Hide $ privacy mask
      fireEvent.change(screen.getByTestId("spend-savings-custom-pace-input"), {
        target: { value: "60" },
      });
      fireEvent.click(screen.getByTestId("spend-privacy-toggle-btn"));

      const monthlyCell = screen.getByTestId("spend-savings-monthly");
      const annualCell = screen.getByTestId("spend-savings-annual");
      const paybackStrip = screen.getByTestId("spend-subscription-payback-strip");

      // Custom pace text remains visible while all USD/HKD savings are masked
      expect(monthlyCell).toHaveTextContent("••••");
      expect(monthlyCell).toHaveTextContent("60 tickers × 4 analysts");
      expect(monthlyCell.textContent).not.toContain("$240.00");
      expect(monthlyCell.textContent).not.toContain("HK$1,872.00");

      expect(annualCell).toHaveTextContent("••••/yr");
      expect(annualCell.textContent).not.toContain("$2,880.00");
      expect(annualCell.textContent).not.toContain("HK$22,464.00");

      // Payback strip reflects 60/mo break-even days without leaking raw $20/$200
      expect(paybackStrip).toHaveTextContent("60/mo pace");
      expect(paybackStrip).toHaveTextContent("Covered in 2.5 days (12.0×/mo)");
      expect(paybackStrip).toHaveTextContent("Covered in 25.0 days (1.2×/mo)");
      expect(paybackStrip.textContent).not.toContain("$");

      // Copy ROI redacts personal USD/HKD savings while keeping 60 tickers × 4 analysts
      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-savings-btn"));
      });
      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain("60 tickers × 4 analysts (240 specialist runs/mo)");
      expect(copiedMd).toContain("| 30-Day Projected Savings | ••••/mo (~••••/mo) |");
      expect(copiedMd).toContain("| 12-Month Annualized Savings | ••••/yr (~••••/yr) |");
      expect(copiedMd).not.toContain("$240.00");
      expect(copiedMd).not.toContain("$2,880.00");
      expect(copiedMd).not.toContain("HK$");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("18. enforces print:hidden, mobile-safe wrapping, and zero .al-glass / backdrop-blur / .al-chip-btn on sort group & custom pace input", async () => {
    const cards = makeFourModelFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    const sortGroup = await screen.findByTestId("spend-model-sort-group");

    // Print hiding & mobile-safe wrap on Overview & Models tab
    expect(sortGroup).toHaveClass("al-print-hide");
    expect(sortGroup).toHaveClass("print:hidden");
    expect(sortGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("max-w-full");
    expect(sortGroup.className).toContain("flex-wrap");

    // Zero .al-glass, zero backdrop-blur across Overview & Models tab
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Zero .al-chip-btn on the 4 sort pills
    const sortButtons = within(sortGroup).getAllByRole("button");
    expect(sortButtons).toHaveLength(4);
    for (const btn of sortButtons) {
      expect(btn.className).not.toContain("al-chip-btn");
    }

    // Switch to Run Ledger & Pace tab and verify custom pace input & presets invariants
    await openLedgerTab();
    const customInput = await screen.findByTestId("spend-savings-custom-pace-input");
    const paceGroup = screen.getByTestId("spend-pace-presets");

    expect(customInput).toHaveClass("al-print-hide");
    expect(customInput).toHaveClass("print:hidden");
    expect(paceGroup.className).toContain("min-w-0");
    expect(paceGroup.className).toContain("max-w-full");
    expect(paceGroup.className).toContain("flex-wrap");
    expect(customInput.className).toContain("max-w-full");

    // Zero .al-glass, zero backdrop-blur across Run Ledger & Pace tab
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");
    expect(customInput.className).not.toContain("al-chip-btn");
  });
});
