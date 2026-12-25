/**
 * Unit tests for Cycle 8C:
 * - ListBoard: Coverage Stance Spectrum ribbon + filter toggling, average stated
 *   conviction badge, and 1-click "Ask Evidence Chat" event dispatch on covered rows.
 * - SpendBoard: Cost-vs-Quality frontier metrics (avg evidence %, validation pass rate %),
 *   stacked-bar hover summary, cost efficiency pills, and local Ollama vs cloud callout.
 * - ProfilePage: US company names (NVIDIA, Microsoft, Eli Lilly) alongside HKEX bilingual
 *   names in the balanced responsive 3x2 Watchlist grid.
 * - ObservabilityPage: Single-line non-wrapping HealthGaugeCard header for Same-ticker precision.
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type {
  AgentSummary,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";
import type { MarketQuotesResponse, ObservabilitySummary, PerformanceReport } from "@/lib/api";

let mockedPathname = "/list";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  addToWatchlist: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  downloadObservabilityCsv: vi.fn(),
  fetchAgents: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchBatch: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMe: vi.fn(),
  fetchObservability: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchRun: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
  previewBatch: vi.fn(),
  removeFromWatchlist: vi.fn(),
  retryBatch: vi.fn(),
  triggerBoardRun: vi.fn(),
  updateMe: vi.fn(),
}));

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

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Strong hyperscaler demand across Blackwell racks.",
    key_catalyst: "CoWoS allocation expansion",
    key_risk: "Export license tightening",
    confidence: 0.84,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    llm_model: "ollama/qwen2.5:14b",
    llm_prompt_tokens: 12_000,
    llm_completion_tokens: 3_000,
    created_at: "2026-06-10T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 1,
    email: "alice@fund.io",
    username: "Alice Chen",
    saved_sectors: ["ai_semiconductors"],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: "2026-06-09T12:00:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-06-09T12:00:00Z",
    ...overrides,
  };
}

function makePerformance(overrides: Partial<PerformanceReport> = {}): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: { calls: 10, scored: 8, pending: 2, correct: 6 },
    hit_rate: 0.75,
    directional_hit_rate: 0.75,
    wilson_low: 0.4,
    wilson_high: 0.93,
    p_value_vs_coin: 0.29,
    significant: false,
    avg_followed_return_pct: 1.9,
    median_followed_return_pct: 1.5,
    avg_excess_followed_pct: 1.1,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.52,
      momentum: 0.5,
      benchmark_avg_pct: 0.8,
    },
    brier_score: 0.19,
    information_coefficient: 0.12,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -2.4,
    sharpe: 1.2,
    turnover: 8,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function markTickerReviewed(ticker: string): void {
  const sym = ticker.trim().toUpperCase();
  if (!sym) return;
  const key = getCommuteReviewedStorageKey();
  let existing: string[] = [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    if (Array.isArray(parsed)) {
      existing = parsed.filter((value): value is string => typeof value === "string");
    }
  } catch {
    existing = [];
  }
  const next = Array.from(
    new Set([...existing.map((item) => item.trim().toUpperCase()), sym]),
  );
  window.localStorage.setItem(key, JSON.stringify(next));
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.documentElement.classList.remove("dark");
  document.body.style.overflow = "";
  mockedPathname = "/list";
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  clearCommuteReviewed();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.clearAllMocks();
  globalThis.fetch = originalFetch;
});

// ── SpendBoard (Cost-vs-Quality Frontier Metrics) ─────────────────────────────

describe("SpendBoard (Cost-vs-Quality Frontier Metrics)", () => {
  it("renders per-model avg evidence and pass quality metrics alongside token share, cost efficiency pills, hover summary, and Ollama callout", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      // Local zero-cost Ollama (2 recorded runs: confidence 0.84 + 88 -> 86% avg, 2/2 PASSED -> 100% pass)
      makeCard({
        id: 101,
        ticker: "NVDA",
        llm_model: "ollama/qwen2.5:14b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_000,
        confidence: 0.84,
        validation_score: "PASSED",
        created_at: "2026-06-10T10:00:00Z",
      }),
      makeCard({
        id: 102,
        ticker: "MSFT",
        llm_model: "ollama/qwen2.5:14b",
        llm_prompt_tokens: 8_000,
        llm_completion_tokens: 2_000,
        confidence: 88,
        validation_score: "PASSED",
        created_at: "2026-06-10T10:05:00Z",
      }),
      // Cloud Gemini (2 recorded runs: confidence 0.82 + 0.78 -> 80% avg, 1 PASSED + 1 WARN -> 50% pass)
      makeCard({
        id: 103,
        ticker: "LLY",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 20_000,
        llm_completion_tokens: 5_000,
        confidence: 0.82,
        validation_score: "PASSED",
        created_at: "2026-06-10T10:10:00Z",
      }),
      makeCard({
        id: 104,
        ticker: "AAPL",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 20_000,
        llm_completion_tokens: 5_000,
        confidence: 0.78,
        validation_score: "WARN",
        created_at: "2026-06-10T10:15:00Z",
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { SpendBoard } = await import("@/components/SpendBoard");
    renderWithProviders(<SpendBoard />);

    // Wait for model breakdown rows + quality readouts
    expect(await screen.findByText("86% avg evidence · 100% pass")).toBeInTheDocument();
    expect(screen.getByText("80% avg evidence · 50% pass")).toBeInTheDocument();

    // Token share & cost efficiency pills
    expect(screen.getByText("50% zero-cost local runs")).toBeInTheDocument();
    expect(screen.getByText(/Avg \$0\.0030 \/ run/i)).toBeInTheDocument();

    // Cost-vs-Quality Frontier callout note for local Ollama matching cloud quality at $0.00
    const callout = screen.getByRole("note", { name: /cost-vs-quality frontier callout/i });
    expect(callout).toHaveTextContent(
      "Local Ollama matches cloud evidence quality at $0.00 marginal cost",
    );
    expect(callout).toHaveTextContent("(86% local vs 80% cloud avg)");

    // Hovering a stacked-bar segment updates the hover summary with quality readout
    const ollamaBarSegment = screen.getByRole("button", {
      name: /ollama\/qwen2\.5:14b: 30\.6% token share/i,
    });
    fireEvent.mouseEnter(ollamaBarSegment);
    expect(screen.getByText(/· 86% avg evidence · 100% pass/)).toBeInTheDocument();
  });

  it("treats qwen3.5:9b as zero-cost local ($0.00, not Unpriced) and renders Full Board Unit Economics with /plans and /settings links", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      // 2 local qwen3.5:9b runs: 12,500 tokens each = 25,000 tokens at $0.00
      makeCard({
        id: 201,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.86,
        validation_score: "PASSED",
        created_at: "2026-06-11T10:00:00Z",
      }),
      makeCard({
        id: 202,
        ticker: "MSFT",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.84,
        validation_score: "PASSED",
        created_at: "2026-06-11T10:05:00Z",
      }),
      // 2 cloud gemini-2.5-flash runs: 10k in ($0.0015) + 2.5k out ($0.0015) = $0.0030 each ($0.0060 total)
      makeCard({
        id: 203,
        ticker: "AAPL",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.82,
        validation_score: "PASSED",
        created_at: "2026-06-11T10:10:00Z",
      }),
      makeCard({
        id: 204,
        ticker: "LLY",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.8,
        validation_score: "PASSED",
        created_at: "2026-06-11T10:15:00Z",
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { SpendBoard } = await import("@/components/SpendBoard");
    renderWithProviders(<SpendBoard />);

    const unitEconomics = await screen.findByTestId("spend-unit-economics");
    expect(unitEconomics).toHaveTextContent("Full Board Unit Economics");
    expect(unitEconomics).toHaveTextContent("Avg 1-Desk Run");
    expect(unitEconomics).toHaveTextContent("$0.0015");
    expect(unitEconomics).toHaveTextContent("Est. Full 4-Desk + Dossier Board");
    expect(unitEconomics).toHaveTextContent("~$0.0060 / board");
    expect(unitEconomics).toHaveTextContent("$24k/yr terminal");
    expect(unitEconomics).toHaveTextContent("Local Zero-Cost Routing");
    expect(unitEconomics).toHaveTextContent(/by tokens/i);
    expect(unitEconomics).toHaveTextContent("50.0%");
    expect(unitEconomics).toHaveTextContent("of tokens at $0.00");
    expect(unitEconomics).toHaveTextContent("25,000 of 50,000 tokens at $0.00");

    const plansLink = within(unitEconomics).getByRole("link", { name: /plans & roi/i });
    expect(plansLink).toHaveAttribute("href", "/plans");
    const settingsLink = within(unitEconomics).getByRole("link", { name: /tune models/i });
    expect(settingsLink).toHaveAttribute("href", "/settings");

    // qwen3.5:9b rolls into zero-cost local ($0.00 / Local), never Unpriced
    expect(screen.getByText("50% zero-cost local runs")).toBeInTheDocument();
    expect(screen.queryByText("Unpriced")).not.toBeInTheDocument();
    expect(screen.queryByText(/without a price entry/i)).not.toBeInTheDocument();
    expect(screen.getAllByText("$0.00").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Local").length).toBeGreaterThanOrEqual(1);
  });

  it("highlights $0.00 local unit economics when 100% of runs use local qwen3.5:9b", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      makeCard({
        id: 301,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 15_000,
        llm_completion_tokens: 5_000,
        confidence: 0.85,
        validation_score: "PASSED",
        created_at: "2026-06-12T10:00:00Z",
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { SpendBoard } = await import("@/components/SpendBoard");
    renderWithProviders(<SpendBoard />);

    const unitEconomics = await screen.findByTestId("spend-unit-economics");
    expect(unitEconomics).toHaveTextContent("$0.00 local");
    expect(unitEconomics).toHaveTextContent("~$0.00");
    expect(unitEconomics).toHaveTextContent("100%");
    expect(screen.queryByText("Unpriced")).not.toBeInTheDocument();
  });

  it("renders print-only <section> masthead, copies structured Markdown brief for local $0.00 + cloud runs with 2s emerald confirmation, and invokes window.print()", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      makeCard({
        id: 401,
        ticker: "NVDA",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.86,
        validation_score: "PASSED",
        created_at: "2026-06-12T10:00:00Z",
      }),
      makeCard({
        id: 402,
        ticker: "MSFT",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.84,
        validation_score: "PASSED",
        created_at: "2026-06-12T10:05:00Z",
      }),
      makeCard({
        id: 403,
        ticker: "AAPL",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.82,
        validation_score: "PASSED",
        created_at: "2026-06-12T10:10:00Z",
      }),
      makeCard({
        id: 404,
        ticker: "LLY",
        llm_model: "google/gemini-2.5-flash",
        llm_prompt_tokens: 10_000,
        llm_completion_tokens: 2_500,
        confidence: 0.8,
        validation_score: "PASSED",
        created_at: "2026-06-12T10:15:00Z",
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

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    try {
      const { SpendBoard } = await import("@/components/SpendBoard");
      renderWithProviders(<SpendBoard />);

      await screen.findByTestId("spend-unit-economics");

      const copyBtn = screen.getByTestId("spend-copy-brief-btn");
      const printBtn = screen.getByTestId("spend-print-btn");

      expect(copyBtn).toBeEnabled();
      expect(copyBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(copyBtn).toHaveTextContent("Copy Spend Brief");

      expect(copyBtn.nextElementSibling).toBe(printBtn);
      expect(printBtn).toBeEnabled();
      expect(printBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(printBtn).toHaveTextContent("Print / PDF");

      const toolbar = copyBtn.parentElement as HTMLElement;
      expect(toolbar.className).toContain("flex-wrap");
      expect(toolbar.className).toContain("min-w-0");
      expect(toolbar.className).toContain("max-w-full");

      // Print-only institutional masthead uses <section> (never <header>)
      const masthead = screen.getByTestId("spend-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead).toHaveClass("al-print-block", "hidden", "print:block");
      expect(masthead).toHaveTextContent("MarketPulse · Token Spend & Cost Accounting");
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("All Recorded Runs");
      expect(masthead).toHaveTextContent("$0.0060");
      expect(masthead).toHaveTextContent("50,000");
      expect(masthead).toHaveTextContent("2 local $0.00 · 2 cloud");

      // Print / PDF invokes window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toMatch(
        /^# MarketPulse Token Spend & Cost Accounting \(\d{4}-\d{2}-\d{2}\)/,
      );
      expect(md).toContain("| Metric | Value |");
      expect(md).toContain("| Total Estimated Spend | $0.0060 (avg $0.0015 / run) |");
      expect(md).toContain("| Total Runs / Cards | 4 recorded (4 total cards) |");
      expect(md).toContain("| Total Tokens | 50,000 (40,000 in · 10,000 out) |");
      expect(md).toContain(
        "| Local $0.00 Runs vs Priced Cloud Runs | 2 local $0.00 (50.0% of tokens) vs 2 priced cloud |",
      );
      expect(md).toContain("| Group | Calls | Tokens | Est. Cost |");
      expect(md).toContain("| qwen3.5:9b | 2 | 25,000 (50.0%) | $0.00 (local) |");
      expect(md).toContain("| google/gemini-2.5-flash | 2 | 25,000 (50.0%) | $0.0060 |");
      expect(md).toContain(
        "> Generated by MarketPulse · Real-time LLM Token & Cost Accounting.",
      );

      // Emerald confirmation holds for 2s then reverts cleanly
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied brief");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Spend Brief");
    } finally {
      vi.useRealTimers();
      printSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("handles clipboard rejection via focused-textarea fallback with emerald confirmation, cleans up timers on unmount, and caps buildSpendSummaryMarkdown breakdown at 8 rows", async () => {
    const api = await import("@/lib/api");
    const { summarizeSpend } = await import("@/lib/token-cost");
    const { SpendBoard, buildSpendSummaryMarkdown } = await import("@/components/SpendBoard");

    const cards: SignalCard[] = [
      makeCard({
        id: 501,
        ticker: "0700.HK",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 12_000,
        llm_completion_tokens: 3_000,
        created_at: "2026-06-13T09:00:00Z",
      }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const writeText = vi.fn().mockRejectedValue(new Error("Clipboard permission denied"));
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const originalExecCommand = Object.getOwnPropertyDescriptor(document, "execCommand");
    const execCommandMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderWithProviders(<SpendBoard />);

      await screen.findByTestId("spend-unit-economics");
      const copyBtn = screen.getByTestId("spend-copy-brief-btn");

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("✓ Copied brief");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Unmount mid-timer to verify clean timeout cleanup
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();

      // Pure helper caps breakdown at 8 rows and omits breakdown on empty spend
      const tenModels = Array.from({ length: 10 }, (_, idx) =>
        makeCard({
          id: 600 + idx,
          ticker: `TKR${idx}`,
          llm_model: `ollama/model-${idx}:8b`,
          llm_prompt_tokens: (10 - idx) * 1_000,
          llm_completion_tokens: 500,
        }),
      );
      const cappedMd = buildSpendSummaryMarkdown(summarizeSpend(tenModels), {
        dateStamp: "2026-12-20",
      });
      expect(cappedMd).toContain("# MarketPulse Token Spend & Cost Accounting (2026-12-20)");
      const breakdownLines = cappedMd
        .split("\n")
        .filter((line) => line.startsWith("| ollama/model-"));
      expect(breakdownLines).toHaveLength(8);
      expect(cappedMd).not.toContain("ollama/model-8:8b");
      expect(cappedMd).not.toContain("ollama/model-9:8b");

      const emptyMd = buildSpendSummaryMarkdown(summarizeSpend([]), {
        dateStamp: "2026-12-20",
      });
      expect(emptyMd).not.toContain("| Group | Calls | Tokens | Est. Cost |");
      expect(emptyMd).toContain(
        "> Generated by MarketPulse · Real-time LLM Token & Cost Accounting.",
      );
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as unknown as Record<string, unknown>).execCommand;
      }
    }
  });
});

// ── ProfilePage (US Company Names + Balanced 3x2 Watchlist Grid) ──────────────

describe("ProfilePage (US company names & balanced Watchlist grid)", () => {
  it("renders US company names (NVIDIA, Microsoft, Eli Lilly) alongside HKEX bilingual names in a balanced 3x2 responsive grid", async () => {
    mockedPathname = "/profile";
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue(makeProfile());
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    const watchlist: WatchlistItem[] = [
      { id: 1, ticker: "NVDA", notes: null, sector_id: "ai", added_at: "2026-06-01T00:00:00Z" },
      { id: 2, ticker: "MSFT", notes: null, sector_id: "ai", added_at: "2026-06-02T00:00:00Z" },
      { id: 3, ticker: "LLY", notes: null, sector_id: "pharma", added_at: "2026-06-03T00:00:00Z" },
      { id: 4, ticker: "0700.HK", notes: null, sector_id: "hk_tech", added_at: "2026-06-04T00:00:00Z" },
      { id: 5, ticker: "9988.HK", notes: null, sector_id: "hk_tech", added_at: "2026-06-05T00:00:00Z" },
      { id: 6, ticker: "1299.HK", notes: null, sector_id: "hk_fin", added_at: "2026-06-06T00:00:00Z" },
    ];
    vi.mocked(api.fetchWatchlist).mockResolvedValue(watchlist);
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH" }),
        makeCard({ id: 2, ticker: "MSFT", signal: "BULLISH" }),
        makeCard({ id: 3, ticker: "LLY", signal: "NEUTRAL" }),
        makeCard({ id: 4, ticker: "0700.HK", signal: "BULLISH" }),
        makeCard({ id: 5, ticker: "9988.HK", signal: "BEARISH" }),
        makeCard({ id: 6, ticker: "1299.HK", signal: "NEUTRAL" }),
      ],
      total: 6,
      page: 1,
      page_size: 40,
    });

    const { default: ProfilePage } = await import("@/app/profile/page");
    renderWithProviders(<ProfilePage />);

    fireEvent.click(await screen.findByTestId("profile-tab-notes"));
    const grid = await screen.findByTestId("watchlist-strip-grid");
    expect(grid.className).toContain("grid");
    expect(grid.className).toContain("grid-cols-1");
    expect(grid.className).toContain("sm:grid-cols-2");
    expect(grid.className).toContain("lg:grid-cols-3");

    const links = within(grid).getAllByRole("link");
    expect(links).toHaveLength(6);

    // US company names
    expect(within(grid).getByRole("link", { name: /NVDA/i })).toHaveTextContent("NVIDIA");
    expect(within(grid).getByRole("link", { name: /MSFT/i })).toHaveTextContent("Microsoft");
    expect(within(grid).getByRole("link", { name: /LLY/i })).toHaveTextContent("Eli Lilly");

    // HKEX bilingual names
    expect(within(grid).getByRole("link", { name: /0700\.HK/i })).toHaveTextContent("Tencent 騰訊");
    expect(within(grid).getByRole("link", { name: /9988\.HK/i })).toHaveTextContent("Alibaba 阿里巴巴");
    expect(within(grid).getByRole("link", { name: /1299\.HK/i })).toHaveTextContent("AIA 友邦");
  });
});

// ── ListBoard (Coverage Stance Spectrum, Avg Conviction & Ask Chat Dispatch) ──

describe("ListBoard (Stance Spectrum, Avg Conviction & Ask Chat dispatch)", () => {
  it("renders Coverage Stance Spectrum, avg conviction pill, and dispatches marketpulse-open-chat for covered rows", async () => {
    mockedPathname = "/list";
    const api = await import("@/lib/api");

    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 4,
      rows: [
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 2.4,
          change_1w_pct: 5.1,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: -0.6,
          change_1w_pct: 1.2,
          volume: 18_500_000,
          error: null,
        },
        {
          ticker: "TSLA",
          sectors: ["EV & Autonomy"],
          price: 230.1,
          change_1d_pct: -1.8,
          change_1w_pct: -3.2,
          volume: 55_000_000,
          error: null,
        },
        {
          ticker: "AAPL",
          sectors: ["Consumer Tech"],
          price: 212.5,
          change_1d_pct: 0.4,
          change_1w_pct: 0.8,
          volume: 31_000_000,
          error: null,
        },
      ],
    };

    const cards: SignalCard[] = [
      // NVDA: 2 BULLISH (conv 4 & 3 -> avg 3.5/5)
      makeCard({ id: 1, ticker: "NVDA", agent_id: 1, signal: "BULLISH", conviction: 4 }),
      makeCard({ id: 2, ticker: "NVDA", agent_id: 2, signal: "BULLISH", conviction: 3 }),
      // MSFT: 1 BULLISH + 1 BEARISH -> MIXED (conv 4 & 4 -> avg 4.0/5)
      makeCard({ id: 3, ticker: "MSFT", agent_id: 1, signal: "BULLISH", conviction: 4 }),
      makeCard({ id: 4, ticker: "MSFT", agent_id: 2, signal: "BEARISH", conviction: 4 }),
      // TSLA: 1 BEARISH (conv 2 -> avg 2.0/5)
      makeCard({ id: 5, ticker: "TSLA", agent_id: 1, signal: "BEARISH", conviction: 2 }),
      // AAPL: uncovered (no signal card)
    ];

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 2, name: "Momentum Analyst" }),
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(<ListBoard />);

    // Coverage Stance Spectrum ribbon renders with Bullish / Mixed / Bearish legend pills
    const spectrum = await screen.findByRole("region", { name: /coverage stance spectrum/i });
    expect(within(spectrum).getByText("Coverage Stance Spectrum")).toBeInTheDocument();
    const bullishLegend = within(spectrum).getByRole("button", { name: "Bullish 1" });
    const mixedLegend = within(spectrum).getByRole("button", { name: "Mixed 1" });
    const bearishLegend = within(spectrum).getByRole("button", { name: "Bearish 1" });
    expect(bullishLegend).toBeInTheDocument();
    expect(mixedLegend).toBeInTheDocument();
    expect(bearishLegend).toBeInTheDocument();

    // Average conviction pill renders on covered rows (NVDA = 3.5/5)
    expect(screen.getAllByLabelText("Average conviction 3.5/5").length).toBeGreaterThanOrEqual(1);

    // Covered rows have "Ask Evidence Chat" button; uncovered row (AAPL) does not
    const nvdaChatBtn = screen.getByRole("button", { name: "Ask Evidence Chat about NVDA" });
    expect(nvdaChatBtn).toHaveAttribute("title", "Ask Evidence Chat about NVDA");
    expect(
      screen.queryByRole("button", { name: "Ask Evidence Chat about AAPL" }),
    ).not.toBeInTheDocument();

    // Clicking "Ask Evidence Chat" dispatches marketpulse-open-chat with { detail: { ticker: "NVDA" } }
    const listener = vi.fn();
    window.addEventListener("marketpulse-open-chat", listener);
    try {
      fireEvent.click(nvdaChatBtn);
      expect(listener).toHaveBeenCalledTimes(1);
      const event = listener.mock.calls[0][0] as CustomEvent<{ ticker: string }>;
      expect(event.detail).toEqual({ ticker: "NVDA" });
    } finally {
      window.removeEventListener("marketpulse-open-chat", listener);
    }

    // Clicking Mixed legend pill toggles quick filter to show only MSFT, clicking again resets
    fireEvent.click(mixedLegend);
    expect(mixedLegend).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Ask Evidence Chat about MSFT" })).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Ask Evidence Chat about NVDA" }),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(mixedLegend);
    expect(mixedLegend).toHaveAttribute("aria-pressed", "false");
    expect(
      await screen.findByRole("button", { name: "Ask Evidence Chat about NVDA" }),
    ).toBeInTheDocument();
  });
});

// ── ObservabilityPage (Single-Line HealthGaugeCard Header Alignment) ──────────

describe("ObservabilityPage (HealthGaugeCard header polish)", () => {
  it("keeps Same-ticker precision label and High precision pill on a single non-wrapping row", async () => {
    mockedPathname = "/observability";
    const api = await import("@/lib/api");
    const summary: ObservabilitySummary = {
      empty: false,
      runs: 16,
      refetch_count: 1,
      refetch_rate: 0.06,
      articles_per_card: 6.4,
      avg_retrieval_hits: 9.2,
      avg_same_ticker_share: 0.92,
      stages: [],
      accuracy: [],
    };
    vi.mocked(api.fetchObservability).mockResolvedValue(summary);

    const { default: ObservabilityPage } = await import("@/app/observability/page");
    renderWithProviders(<ObservabilityPage />);

    const labelEl = await screen.findByText("Same-ticker precision");
    const pillEl = screen.getByText("High precision");
    const headerRow = labelEl.parentElement as HTMLElement;

    expect(headerRow.className).not.toContain("flex-wrap");
    expect(labelEl.className).toContain("truncate");
    expect(pillEl.className).toContain("shrink-0");
  });
});

// ── Cycle 114B: ListBoard Noted Quick-Filter & Copy Shortlist (.md) ───────────

function MarketSwitchControls() {
  const { setMarket } = useMarket();
  return (
    <div>
      <button type="button" data-testid="test-switch-us" onClick={() => setMarket("us")}>
        Switch US
      </button>
      <button type="button" data-testid="test-switch-hk" onClick={() => setMarket("hk")}>
        Switch HK
      </button>
    </div>
  );
}

function makeUsQuotes(): MarketQuotesResponse {
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 4,
    rows: [
      {
        ticker: "NVDA",
        sectors: ["AI & Semiconductors"],
        price: 196.4,
        change_1d_pct: 2.4,
        change_1w_pct: 5.1,
        volume: 42_000_000,
        error: null,
      },
      {
        ticker: "MSFT",
        sectors: ["Cloud & Software"],
        price: 448.2,
        change_1d_pct: -0.6,
        change_1w_pct: 1.2,
        volume: 18_500_000,
        error: null,
      },
      {
        ticker: "TSLA",
        sectors: ["EV & Autonomy"],
        price: 230.1,
        change_1d_pct: -1.8,
        change_1w_pct: -3.2,
        volume: 55_000_000,
        error: null,
      },
      {
        ticker: "AAPL",
        sectors: ["Consumer Tech"],
        price: 212.5,
        change_1d_pct: 0.4,
        change_1w_pct: 0.8,
        volume: 31_000_000,
        error: null,
      },
    ],
  };
}

function makeHkQuotes(): MarketQuotesResponse {
  return {
    market: { id: "hk", name: "HK", currency: "HKD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 3,
    rows: [
      {
        ticker: "0700.HK",
        sectors: ["HK China Tech"],
        price: 512.5,
        change_1d_pct: 1.6,
        change_1w_pct: 3.4,
        volume: 21_000_000,
        error: null,
      },
      {
        ticker: "9988.HK",
        sectors: ["HK China Tech"],
        price: 118.4,
        change_1d_pct: -1.1,
        change_1w_pct: -2.0,
        volume: 45_000_000,
        error: null,
      },
      {
        ticker: "1299.HK",
        sectors: ["HK Financials"],
        price: 68.2,
        change_1d_pct: 0.3,
        change_1w_pct: 0.9,
        volume: 14_000_000,
        error: null,
      },
    ],
  };
}

describe("Cycle 114B: ListBoard Noted quick-filter pill & 1-click Copy Shortlist (.md)", () => {
  it("buildListShortlistMarkdown formats empty list, US/HKEX rows, fallbacks, filter summary, and maxRows truncation cap", async () => {
    const { buildListShortlistMarkdown } = await import("@/components/ListBoard");

    // Empty rows return empty string
    expect(buildListShortlistMarkdown([])).toBe("");

    // US + HKEX rows + missing fallback fields + filter summary
    const md = buildListShortlistMarkdown(
      [
        {
          ticker: "NVDA",
          company: "NVIDIA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          currency: "USD",
          change1dPct: 2.4,
          signal: "BULLISH",
          conviction: 3.5,
          evidencePct: 84,
        },
        {
          ticker: "0700.HK",
          company: "Tencent 騰訊",
          sector: "HK China Tech",
          price: 512.5,
          currency: "HKD",
          change1dPct: -1.2,
          signal: "BULLISH",
          conviction: 4.2,
          evidencePct: 0.91,
        },
        {
          ticker: "UNCV",
          company: null,
          sectors: [],
          price: null,
          change1dPct: null,
          signal: null,
          conviction: null,
          evidencePct: null,
        },
      ],
      { market: "us", filterSummary: "Bullish · Noted" },
    );

    expect(md).toContain("# MarketPulse Screener Shortlist — US (Bullish · Noted)");
    expect(md).toContain("3 stocks shown");
    expect(md).toContain(
      "| Ticker | Company | Sector | Price / 1D | Signal | Conviction | Evidence |",
    );
    expect(md).toContain(
      "| NVDA | NVIDIA | AI & Semiconductors | $196.40 / +2.4% | BULLISH | 3.5/5 | 84% |",
    );
    expect(md).toContain(
      "| 0700.HK | Tencent 騰訊 | HK China Tech | HK$512.50 / -1.2% | BULLISH | 4.2/5 | 91% |",
    );
    expect(md).toContain("| UNCV | — | — | — | — | — | — |");

    // Default truncation cap (25) and custom maxRows cap
    const thirtyRows = Array.from({ length: 30 }, (_, idx) => ({
      ticker: `SYM${String(idx + 1).padStart(2, "0")}`,
      company: `Company ${idx + 1}`,
      sector: "Tech",
      price: 100 + idx,
      change1dPct: 1.0,
      signal: "BULLISH",
      conviction: 4,
      evidencePct: 85,
    }));

    const cappedDefault = buildListShortlistMarkdown(thirtyRows, { market: "hk" });
    expect(cappedDefault).toContain("# MarketPulse Screener Shortlist — HKEX");
    expect(cappedDefault).toContain("30 stocks shown (showing top 25 of 30)");
    const defaultDataRows = cappedDefault
      .split("\n")
      .filter((line) => line.startsWith("| SYM"));
    expect(defaultDataRows).toHaveLength(25);
    expect(cappedDefault).toContain("| SYM25 |");
    expect(cappedDefault).not.toContain("| SYM26 |");

    const cappedFive = buildListShortlistMarkdown(thirtyRows, { maxRows: 5 });
    expect(cappedFive).toContain("30 stocks shown (showing top 5 of 30)");
    const fiveDataRows = cappedFive
      .split("\n")
      .filter((line) => line.startsWith("| SYM"));
    expect(fiveDataRows).toHaveLength(5);
  });

  it("hides list-filter-noted completely when 0 notes exist in the active market (even if another market has notes)", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    expect(screen.queryByTestId("list-filter-noted")).not.toBeInTheDocument();

    // Saving an HKEX note while on US market keeps the US filter bar clean
    act(() => {
      saveTickerNote("700", "Watch HKEX gaming rebound");
    });
    expect(screen.queryByTestId("list-filter-noted")).not.toBeInTheDocument();
  });

  it("shows list-filter-noted with count, filters US rows with brushed-gold active contrast + aria-pressed + playDeskSound('tick'), and toggles off cleanly", async () => {
    const api = await import("@/lib/api");
    saveTickerNote("NVDA", "Blackwell CoWoS ramp thesis");
    saveTickerNote("TSLA", "Watch FSD robotaxi margins");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 4 })],
      total: 1,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { ListBoard } = await import("@/components/ListBoard");
      renderWithProviders(<ListBoard />);

      const notedBtn = await screen.findByTestId("list-filter-noted");
      expect(notedBtn).toHaveClass("print:hidden");
      expect(notedBtn).toHaveTextContent("Noted (2)");
      expect(notedBtn).toHaveAttribute("aria-pressed", "false");
      expect(notedBtn.querySelector("svg")).not.toBeNull();

      const visibleTickers = () =>
        screen
          .queryAllByTestId("list-quote-row")
          .map((row) => row.getAttribute("data-ticker"));
      expect(visibleTickers()).toEqual(["NVDA", "AAPL", "MSFT", "TSLA"]);

      // Activate Noted (2) filter
      soundSpy.mockClear();
      fireEvent.click(notedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(notedBtn).toHaveAttribute("aria-pressed", "true");
      expect(notedBtn.className).toContain("border-[var(--al-gold)]");
      expect(notedBtn.className).toContain("bg-[#fef9eb]");
      expect(notedBtn.className).toContain("text-[#7c5a00]");
      expect(notedBtn.className).toContain("dark:bg-[#241d0c]");
      expect(notedBtn.className).toContain("dark:text-[#f5d57a]");
      expect(visibleTickers()).toEqual(["NVDA", "TSLA"]);

      // Toggle back off cleanly
      soundSpy.mockClear();
      fireEvent.click(notedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(notedBtn).toHaveAttribute("aria-pressed", "false");
      expect(notedBtn.className).not.toContain("bg-[#fef9eb]");
      expect(visibleTickers()).toEqual(["NVDA", "AAPL", "MSFT", "TSLA"]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("normalizes HKEX notes (700 -> 0700.HK) and scopes Noted active filter by market without useEffect state resets", async () => {
    const api = await import("@/lib/api");
    saveTickerNote("NVDA", "US note");
    saveTickerNote("700", "HKEX Tencent note");

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt) =>
      mkt === "hk" ? makeHkQuotes() : makeUsQuotes(),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );

    const usNotedBtn = await screen.findByTestId("list-filter-noted");
    expect(usNotedBtn).toHaveTextContent("Noted (1)");
    fireEvent.click(usNotedBtn);
    expect(usNotedBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getAllByTestId("list-quote-row").map((r) => r.getAttribute("data-ticker")),
    ).toEqual(["NVDA"]);

    // Switch to HKEX: active state stays scoped to US, HKEX shows Noted (1) unpressed & all 3 HKEX rows
    fireEvent.click(screen.getByTestId("test-switch-hk"));

    await waitFor(() => {
      expect(
        screen.getAllByTestId("list-quote-row").map((r) => r.getAttribute("data-ticker")),
      ).toEqual(["0700.HK", "1299.HK", "9988.HK"]);
    });

    const hkNotedBtn = screen.getByTestId("list-filter-noted");
    expect(hkNotedBtn).toHaveTextContent("Noted (1)");
    expect(hkNotedBtn).toHaveAttribute("aria-pressed", "false");

    // Clicking Noted (1) in HKEX filters strictly to 0700.HK
    fireEvent.click(hkNotedBtn);
    expect(hkNotedBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getAllByTestId("list-quote-row").map((r) => r.getAttribute("data-ticker")),
    ).toEqual(["0700.HK"]);
  });

  it("copies filtered Markdown shortlist via list-copy-shortlist-btn with zero duplicate checkmarks, plays 'tick', resets after 1800ms, and disables when 0 rows match", async () => {
    const api = await import("@/lib/api");
    saveTickerNote("NVDA", "Datacenter GPU margin inflection");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", agent_id: 1, signal: "BULLISH", conviction: 4, confidence: 0.84 }),
        makeCard({ id: 2, ticker: "NVDA", agent_id: 2, signal: "BULLISH", conviction: 3, confidence: 0.84 }),
      ],
      total: 2,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 2, name: "Momentum Analyst" }),
    ]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { ListBoard } = await import("@/components/ListBoard");
      renderWithProviders(<ListBoard />);

      const notedBtn = await screen.findByTestId("list-filter-noted");
      const copyBtn = screen.getByTestId("list-copy-shortlist-btn");
      expect(copyBtn).toHaveClass("print:hidden");
      expect(copyBtn).toBeEnabled();
      expect(copyBtn).toHaveTextContent("Copy Shortlist");

      // Filter strictly to Noted (NVDA) first
      fireEvent.click(notedBtn);
      soundSpy.mockClear();

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("# MarketPulse Screener Shortlist — US (Noted)");
      expect(md).toContain("1 stock shown");
      expect(md).toContain(
        "| Ticker | Company | Sector | Price / 1D | Signal | Conviction | Evidence |",
      );
      expect(md).toContain(
        "| NVDA | NVIDIA | AI & Semiconductors | $196.40 / +2.4% | BULLISH | 3.5/5 | 84% |",
      );
      expect(md).not.toContain("| MSFT |");
      expect(md).not.toContain("| AAPL |");

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveTextContent("Copied shortlist");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();

      // Holds for 1800ms then resets cleanly
      act(() => {
        vi.advanceTimersByTime(1750);
      });
      expect(copyBtn).toHaveTextContent("Copied shortlist");

      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(copyBtn).toHaveTextContent("Copy Shortlist");

      // Filtering to 0 visible rows disables Copy Shortlist
      const searchInput = screen.getByLabelText("Filter by ticker");
      fireEvent.change(searchInput, { target: { value: "ZZZZ" } });
      expect(copyBtn).toBeDisabled();
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("clears pending 1800ms copy-shortlist reset timeout cleanly on unmount", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { ListBoard } = await import("@/components/ListBoard");
      const { unmount } = renderWithProviders(<ListBoard />);

      await screen.findAllByTestId("list-quote-row");
      const copyBtn = screen.getByTestId("list-copy-shortlist-btn");

      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copied shortlist");

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("renders zero .al-glass tokens and preserves mobile flex-wrap min-w-0 max-w-full layout across Noted pill and Copy Shortlist controls", async () => {
    const api = await import("@/lib/api");
    saveTickerNote("NVDA", "Mobile layout check");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 4 })],
      total: 1,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    const { container } = renderWithProviders(<ListBoard />);

    const notedBtn = await screen.findByTestId("list-filter-noted");
    fireEvent.click(notedBtn);

    const copyBtn = screen.getByTestId("list-copy-shortlist-btn");

    // Zero .al-glass tokens anywhere in DOM
    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.innerHTML).not.toContain("al-glass");

    // Mobile 390x844 zero-overflow wrapping classes on parent groups
    const quickFilterGroup = notedBtn.parentElement as HTMLElement;
    expect(quickFilterGroup.className).toContain("flex-wrap");
    expect(quickFilterGroup.className).toContain("min-w-0");
    expect(quickFilterGroup.className).toContain("max-w-full");

    const toolbarGroup = copyBtn.parentElement as HTMLElement;
    expect(toolbarGroup.className).toContain("flex-wrap");
    expect(toolbarGroup.className).toContain("min-w-0");
    expect(toolbarGroup.className).toContain("max-w-full");
  });
});

// ── Cycle 132B: ListBoard Unreviewed (N) Triage Filter & Blitz Filtered (N) ──

describe("Cycle 132B: ListBoard Unreviewed (N) triage filter & Blitz Filtered (N) launcher", () => {
  function makeCoveredUsCards(): SignalCard[] {
    return [
      makeCard({
        id: 13201,
        ticker: "NVDA",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.86,
        one_line: "Blackwell rack shipments accelerate data center demand.",
      }),
      makeCard({
        id: 13202,
        ticker: "MSFT",
        agent_id: 1,
        signal: "BULLISH",
        conviction: 4,
        confidence: 0.82,
        one_line: "Azure AI workloads drive commercial bookings acceleration.",
      }),
      makeCard({
        id: 13203,
        ticker: "TSLA",
        agent_id: 1,
        signal: "BEARISH",
        conviction: 3,
        confidence: 0.78,
        one_line: "Auto margin compression persists amid regional pricing pressure.",
      }),
    ];
  }

  it("hides list-filter-unreviewed and list-blitz-filtered-btn when 0 covered stocks exist, and hides list-filter-unreviewed when all covered stocks are reviewed", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    const firstRender = renderWithProviders(<ListBoard />);

    await screen.findAllByTestId("list-quote-row");
    expect(screen.queryByTestId("list-filter-unreviewed")).not.toBeInTheDocument();
    expect(screen.queryByTestId("list-blitz-filtered-btn")).not.toBeInTheDocument();
    firstRender.unmount();

    // All 3 covered tickers already reviewed -> list-filter-unreviewed stays hidden while Blitz Filtered (3) remains available
    const cards = makeCoveredUsCards();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    markTickerReviewed("NVDA");
    markTickerReviewed("MSFT");
    markTickerReviewed("TSLA");

    renderWithProviders(<ListBoard />);
    await screen.findAllByTestId("list-quote-row");
    expect(screen.queryByTestId("list-filter-unreviewed")).not.toBeInTheDocument();
    expect(screen.getByTestId("list-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (3)",
    );
  });

  it("shows Unreviewed (N), filters out reviewed and uncovered rows with brushed-gold active pill, aria-pressed, and plays playDeskSound('tick')", async () => {
    const api = await import("@/lib/api");
    const cards = makeCoveredUsCards();
    markTickerReviewed("MSFT");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { ListBoard } = await import("@/components/ListBoard");
      renderWithProviders(<ListBoard />);

      const unreviewedBtn = await screen.findByTestId("list-filter-unreviewed");
      expect(unreviewedBtn).toHaveTextContent("Unreviewed (2)");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
      expect(unreviewedBtn).toHaveClass("al-print-hide", "print:hidden", "whitespace-nowrap");

      const visibleTickers = () =>
        screen
          .queryAllByTestId("list-quote-row")
          .map((row) => row.getAttribute("data-ticker"));
      expect(visibleTickers()).toEqual(["NVDA", "AAPL", "MSFT", "TSLA"]);

      soundSpy.mockClear();
      fireEvent.click(unreviewedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "true");
      expect(unreviewedBtn.className).toContain("border-[var(--al-gold)]");
      expect(unreviewedBtn.className).toContain("bg-[#fef9eb]");
      expect(unreviewedBtn.className).toContain("text-[#7c5a00]");
      expect(unreviewedBtn.className).toContain("dark:bg-[#241d0c]");
      expect(unreviewedBtn.className).toContain("dark:text-[#f5d57a]");
      expect(visibleTickers()).toEqual(["NVDA", "TSLA"]);

      soundSpy.mockClear();
      fireEvent.click(unreviewedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
      expect(visibleTickers()).toEqual(["NVDA", "AAPL", "MSFT", "TSLA"]);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("auto-clears Unreviewed filter cleanly when the last unreviewed covered stock is marked reviewed and scopes active state by market", async () => {
    const api = await import("@/lib/api");
    const cards: SignalCard[] = [
      makeCard({ id: 13211, ticker: "NVDA", signal: "BULLISH", conviction: 4 }),
      makeCard({ id: 13212, ticker: "MSFT", signal: "BULLISH", conviction: 4 }),
      makeCard({ id: 13213, ticker: "0700.HK", signal: "BULLISH", conviction: 4 }),
    ];

    vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt) =>
      mkt === "hk" ? makeHkQuotes() : makeUsQuotes(),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );

    const visibleTickers = () =>
      screen
        .queryAllByTestId("list-quote-row")
        .map((row) => row.getAttribute("data-ticker"));

    const usUnreviewedBtn = await screen.findByTestId("list-filter-unreviewed");
    expect(usUnreviewedBtn).toHaveTextContent("Unreviewed (2)");
    fireEvent.click(usUnreviewedBtn);
    expect(usUnreviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(visibleTickers()).toEqual(["NVDA", "MSFT"]);

    // Marking first unreviewed stock leaves 1 remaining
    act(() => {
      markTickerReviewed("NVDA");
    });
    expect(screen.getByTestId("list-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (1)",
    );
    expect(visibleTickers()).toEqual(["MSFT"]);

    // Marking last unreviewed stock hides the chip and auto-clears filter back to all US rows
    act(() => {
      markTickerReviewed("MSFT");
    });
    expect(screen.queryByTestId("list-filter-unreviewed")).not.toBeInTheDocument();
    expect(visibleTickers()).toEqual(["NVDA", "AAPL", "MSFT", "TSLA"]);

    // Reset reviewed and verify active filter stays scoped to US when switching to HKEX
    act(() => {
      clearCommuteReviewed();
    });
    fireEvent.click(screen.getByTestId("list-filter-unreviewed"));
    expect(screen.getByTestId("list-filter-unreviewed")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByTestId("test-switch-hk"));
    await waitFor(() => {
      expect(visibleTickers()).toEqual(["0700.HK", "1299.HK", "9988.HK"]);
    });
    const hkUnreviewedBtn = screen.getByTestId("list-filter-unreviewed");
    expect(hkUnreviewedBtn).toHaveTextContent("Unreviewed (1)");
    expect(hkUnreviewedBtn).toHaveAttribute("aria-pressed", "false");
  });

  it("clears Unreviewed filter via All chip, empty-state list-clear-unreviewed-btn, and Reset filters", async () => {
    const api = await import("@/lib/api");
    const cards = makeCoveredUsCards();
    // TSLA is the only BEARISH covered ticker; marking it reviewed makes Unreviewed + Bearish empty
    markTickerReviewed("TSLA");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(<ListBoard />);

    const visibleTickers = () =>
      screen
        .queryAllByTestId("list-quote-row")
        .map((row) => row.getAttribute("data-ticker"));

    const unreviewedBtn = await screen.findByTestId("list-filter-unreviewed");
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (2)");

    // Clear via All chip
    fireEvent.click(unreviewedBtn);
    expect(visibleTickers()).toEqual(["NVDA", "MSFT"]);
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^All/i }));
    expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(visibleTickers()).toEqual(["NVDA", "AAPL", "MSFT", "TSLA"]);

    // Combine Unreviewed + Bearish -> 0 matches -> list-clear-unreviewed-btn appears
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bearish/i }));
    fireEvent.click(unreviewedBtn);
    expect(visibleTickers()).toEqual([]);

    const clearUnreviewedBtn = screen.getByTestId("list-clear-unreviewed-btn");
    expect(clearUnreviewedBtn).toHaveTextContent("Clear Unreviewed filter");
    fireEvent.click(clearUnreviewedBtn);
    expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(visibleTickers()).toEqual(["TSLA"]);

    // Combine again and clear everything via Reset filters
    fireEvent.click(unreviewedBtn);
    expect(visibleTickers()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(visibleTickers()).toEqual(["NVDA", "AAPL", "MSFT", "TSLA"]);
  });

  it("updates Blitz Filtered (N) dynamically across In Book, Pinned, Bullish, Unreviewed, and search filters, and hides at 0 covered matches", async () => {
    const api = await import("@/lib/api");
    const cards = makeCoveredUsCards();
    markTickerReviewed("TSLA");
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 150 });
    upsertPortfolioHolding({ ticker: "AAPL", shares: 5, avgCost: 200 });
    togglePinnedTicker("MSFT");
    togglePinnedTicker("AAPL");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(<ListBoard />);

    const blitzBtn = await screen.findByTestId("list-blitz-filtered-btn");
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });
    expect(blitzBtn).toHaveTextContent("Blitz Filtered (3)");

    // In Book holds NVDA (covered) + AAPL (uncovered) -> Blitz Filtered (1)
    fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));
    expect(screen.getByTestId("list-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (1)",
    );
    fireEvent.click(within(quickGroup).getByTestId("list-filter-in-book"));

    // Pinned holds MSFT (covered) + AAPL (uncovered) -> Blitz Filtered (1)
    fireEvent.click(within(quickGroup).getByTestId("list-filter-pinned"));
    expect(screen.getByTestId("list-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (1)",
    );
    fireEvent.click(within(quickGroup).getByTestId("list-filter-pinned"));

    // Bullish -> NVDA + MSFT -> Blitz Filtered (2)
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));
    expect(screen.getByTestId("list-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (2)",
    );

    // All + Unreviewed (NVDA, MSFT) -> Blitz Filtered (2)
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^All/i }));
    fireEvent.click(within(quickGroup).getByTestId("list-filter-unreviewed"));
    expect(screen.getByTestId("list-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (2)",
    );

    // Search strictly for uncovered AAPL -> 0 covered visible -> button hides cleanly
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^All/i }));
    const searchInput = screen.getByLabelText("Filter by ticker");
    fireEvent.change(searchInput, { target: { value: "AAPL" } });
    expect(screen.queryByTestId("list-blitz-filtered-btn")).not.toBeInTheDocument();

    // Search for non-existent ticker -> 0 rows -> button stays hidden
    fireEvent.change(searchInput, { target: { value: "ZZZZ" } });
    expect(screen.queryByTestId("list-blitz-filtered-btn")).not.toBeInTheDocument();
  });

  it("launches InstantThesisPulseModal from Blitz Filtered (N) on visibleCoveredTickers[0], steps strictly through filtered queue, and plays tick audio", async () => {
    const api = await import("@/lib/api");
    const cards = makeCoveredUsCards();

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { ListBoard } = await import("@/components/ListBoard");
      renderWithProviders(<ListBoard />);

      await screen.findByTestId("list-blitz-filtered-btn");
      const quickGroup = screen.getByRole("group", {
        name: /quick desk intuition filters/i,
      });
      // Filter to Bullish -> NVDA (+2.4%) then MSFT (-0.6%); excludes TSLA (Bearish) & AAPL (uncovered)
      fireEvent.click(within(quickGroup).getByRole("button", { name: /^Bullish/i }));

      const blitzBtn = screen.getByTestId("list-blitz-filtered-btn");
      expect(blitzBtn).toHaveTextContent("Blitz Filtered (2)");

      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(blitzBtn);
        await Promise.resolve();
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const drawer = screen.getByTestId("instant-brief-drawer");
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 2");

      const dots = within(
        within(drawer).getByTestId("instant-brief-dots"),
      ).getAllByRole("button");
      expect(dots.map((btn) => btn.getAttribute("data-ticker"))).toEqual([
        "NVDA",
        "MSFT",
      ]);

      // Step to MSFT (2 / 2)
      await act(async () => {
        fireEvent.click(
          within(drawer).getByRole("button", { name: "Next stock in brief" }),
        );
        await Promise.resolve();
      });
      expect(
        within(drawer).getByRole("heading", { name: "MSFT" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("2 / 2");

      // Stepping again wraps to NVDA (never visits TSLA or AAPL)
      await act(async () => {
        fireEvent.click(
          within(drawer).getByRole("button", { name: "Next stock in brief" }),
        );
        await Promise.resolve();
      });
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 2");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("keeps captured Blitz Filtered queue stable when reviewing mid-blitz under Unreviewed filter and resets queue on close for subsequent row 30s clicks", async () => {
    const api = await import("@/lib/api");
    const cards = makeCoveredUsCards();
    markTickerReviewed("TSLA");

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(<ListBoard />);

    const unreviewedBtn = await screen.findByTestId("list-filter-unreviewed");
    const quickGroup = screen.getByRole("group", {
      name: /quick desk intuition filters/i,
    });

    // Activate Unreviewed (2) -> NVDA, MSFT -> Launch Blitz Filtered (2)
    fireEvent.click(unreviewedBtn);
    await act(async () => {
      fireEvent.click(screen.getByTestId("list-blitz-filtered-btn"));
      await Promise.resolve();
    });

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");

    // Mark NVDA reviewed inside drawer: captured blitz queue stays 2 items so Next steps smoothly to MSFT
    fireEvent.click(within(drawer).getByTestId("instant-brief-mark-reviewed"));
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");
    await act(async () => {
      fireEvent.click(
        within(drawer).getByRole("button", { name: "Next stock in brief" }),
      );
      await Promise.resolve();
    });
    expect(
      within(drawer).getByRole("heading", { name: "MSFT" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("2 / 2");

    // Close drawer -> resets quickBriefQueueOverride
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Close instant brief" }),
    );
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // Reset filter to All (3 covered rows) and click NVDA's row 30s button -> uses full 3-ticker queue
    fireEvent.click(within(quickGroup).getByRole("button", { name: /^All/i }));
    const nvdaRow = screen
      .getAllByTestId("list-quote-row")
      .find((row) => row.getAttribute("data-ticker") === "NVDA") as HTMLElement;
    await act(async () => {
      fireEvent.click(within(nvdaRow).getByTestId("list-row-30s-btn"));
      await Promise.resolve();
    });

    const reopened = screen.getByTestId("instant-brief-drawer");
    expect(
      within(reopened).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 3");
    const fullDots = within(
      within(reopened).getByTestId("instant-brief-dots"),
    ).getAllByRole("button");
    expect(fullDots.map((btn) => btn.getAttribute("data-ticker"))).toEqual([
      "NVDA",
      "MSFT",
      "TSLA",
    ]);
  });

  it("preserves exact active sort order in Blitz Filtered (N) queue (1D vs A–Z)", async () => {
    const api = await import("@/lib/api");
    const quotes: MarketQuotesResponse = {
      market: { id: "us", name: "US", currency: "USD" },
      scanned_at: Math.floor(Date.now() / 1000),
      count: 3,
      rows: [
        {
          ticker: "TSLA",
          sectors: ["EV & Autonomy"],
          price: 230.1,
          change_1d_pct: 3.5,
          change_1w_pct: 4.1,
          volume: 55_000_000,
          error: null,
        },
        {
          ticker: "NVDA",
          sectors: ["AI & Semiconductors"],
          price: 196.4,
          change_1d_pct: 1.2,
          change_1w_pct: 2.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: ["Cloud & Software"],
          price: 448.2,
          change_1d_pct: -0.8,
          change_1w_pct: 0.4,
          volume: 18_500_000,
          error: null,
        },
      ],
    };
    const cards = makeCoveredUsCards();

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(quotes);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    renderWithProviders(<ListBoard />);

    await screen.findByTestId("list-blitz-filtered-btn");

    // Default 1D sort: TSLA (+3.5%) -> NVDA (+1.2%) -> MSFT (-0.8%)
    await act(async () => {
      fireEvent.click(screen.getByTestId("list-blitz-filtered-btn"));
      await Promise.resolve();
    });
    let drawer = screen.getByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "TSLA" })).toBeInTheDocument();
    expect(
      within(within(drawer).getByTestId("instant-brief-dots"))
        .getAllByRole("button")
        .map((btn) => btn.getAttribute("data-ticker")),
    ).toEqual(["TSLA", "NVDA", "MSFT"]);
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Close instant brief" }),
    );

    // Switch sort to A–Z: MSFT -> NVDA -> TSLA
    fireEvent.click(screen.getByTestId("list-sort-ticker"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("list-blitz-filtered-btn"));
      await Promise.resolve();
    });
    drawer = screen.getByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(
      within(within(drawer).getByTestId("instant-brief-dots"))
        .getAllByRole("button")
        .map((btn) => btn.getAttribute("data-ticker")),
    ).toEqual(["MSFT", "NVDA", "TSLA"]);
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, print:hidden, and mobile-safe classes across Unreviewed and Blitz Filtered controls", async () => {
    const api = await import("@/lib/api");
    const cards = makeCoveredUsCards();

    vi.mocked(api.fetchMarketQuotes).mockResolvedValue(makeUsQuotes());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());

    const { ListBoard } = await import("@/components/ListBoard");
    const { container } = renderWithProviders(<ListBoard />);

    const unreviewedBtn = await screen.findByTestId("list-filter-unreviewed");
    fireEvent.click(unreviewedBtn);
    const blitzBtn = screen.getByTestId("list-blitz-filtered-btn");

    // Zero .al-glass and zero backdrop-blur anywhere in ListBoard DOM
    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Print hiding, mobile wrapping, solid brushed-gold classes, and zero duplicate checkmarks
    for (const control of [unreviewedBtn, blitzBtn]) {
      expect(control).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "whitespace-nowrap",
        "shrink-0",
        "max-w-full",
      );
      expect(control.className).toContain("border-[var(--al-gold)]");
      expect(control.className).toContain("bg-[#fef9eb]");
      expect(control.className).toContain("text-[#7c5a00]");
      expect(control.className).toContain("dark:bg-[#241d0c]");
      expect(control.className).toContain("dark:text-[#f5d57a]");
      expect(control.textContent).not.toContain("✓");
      expect(control.querySelector("svg")).not.toBeNull();
    }

    const quickGroup = unreviewedBtn.parentElement as HTMLElement;
    expect(quickGroup).toBe(blitzBtn.parentElement);
    expect(quickGroup.className).toContain("flex-wrap");
    expect(quickGroup.className).toContain("min-w-0");
    expect(quickGroup.className).toContain("max-w-full");
  });
});
