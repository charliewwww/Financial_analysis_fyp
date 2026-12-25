/**
 * Unit & component tests for Cycle 179 Track 179B (178th Vitest suite):
 * Live `/spend` Recent Runs Search Input & 3-Lens Sort (`SpendBoard`).
 *
 * 20 focused tests:
 * - 8 pure unit tests for `filterAndSortSpendLines`
 * - 12 component integration tests for conditional controls, live ticker/model
 *   search, inline clear & empty-search reset, 3-lens sort (Newest / Most Tokens /
 *   Highest Cost), sound discipline, `Hide $` privacy hygiene, top-level tier
 *   interoperability, and solid museum-editorial / print / mobile-wrap invariants.
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  filterAndSortSpendLines,
  SpendBoard,
  type SpendRunSortMode,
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

function makeSpendLine(
  overrides: Partial<SpendLine> & Pick<SpendLine, "id" | "ticker">,
): SpendLine {
  return {
    createdAt: "2026-12-24T06:00:00Z",
    model: "qwen3.5:9b",
    promptTokens: 10_000,
    completionTokens: 2_500,
    totalTokens: 12_500,
    estimatedCostUsd: 0,
    recorded: true,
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
    one_line: "Verified AI server demand across Asia supply chain.",
    key_catalyst: "Next-gen rack ramp",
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

/**
 * 5-run mixed fixture spanning local ($0.00), cloud priced (high & low),
 * unpriced custom model (null cost), and unrecorded run across distinct
 * timestamps, token counts, and costs so every sort lens yields a distinct order:
 *
 * - Newest:       NVDA (10:00) -> 0700.HK (09:00) -> TSM (08:00) -> AAPL (07:00) -> MSFT (06:00)
 * - Most Tokens:  0700.HK (300k) -> MSFT (220k) -> TSM (120k) -> AAPL (60k) -> NVDA (25k)
 * - Highest Cost: TSM ($0.45) -> AAPL ($0.0135) -> 0700.HK ($0.00, 300k) -> NVDA ($0.00, 25k) -> MSFT (null, 220k)
 */
function makeFiveRunFixture(): SignalCard[] {
  return [
    makeSignalCard({
      id: 101,
      ticker: "NVDA",
      llm_model: "qwen3.5:9b",
      llm_prompt_tokens: 20_000,
      llm_completion_tokens: 5_000, // 25k tok, $0.00 local
      created_at: "2026-12-24T10:00:00Z",
    }),
    makeSignalCard({
      id: 102,
      ticker: "0700.HK",
      llm_model: "ollama/llama3.2:8b",
      llm_prompt_tokens: 240_000,
      llm_completion_tokens: 60_000, // 300k tok, $0.00 local
      created_at: "2026-12-24T09:00:00Z",
    }),
    makeSignalCard({
      id: 103,
      ticker: "TSM",
      llm_model: "gpt-4o",
      llm_prompt_tokens: 100_000,
      llm_completion_tokens: 20_000, // 120k tok, $0.45 cloud
      created_at: "2026-12-24T08:00:00Z",
    }),
    makeSignalCard({
      id: 104,
      ticker: "AAPL",
      llm_model: "google/gemini-2.5-flash",
      llm_prompt_tokens: 50_000,
      llm_completion_tokens: 10_000, // 60k tok, $0.0135 cloud
      created_at: "2026-12-24T07:00:00Z",
    }),
    makeSignalCard({
      id: 105,
      ticker: "MSFT",
      llm_model: "custom/private-finops-v1",
      llm_prompt_tokens: 200_000,
      llm_completion_tokens: 20_000, // 220k tok, null (unpriced)
      created_at: "2026-12-24T06:00:00Z",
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

function getRenderedRunTickers(): string[] {
  return screen
    .queryAllByTestId("spend-run-row")
    .map((el) => el.getAttribute("data-run-ticker") ?? "");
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

// ── 1. Pure Unit Tests: filterAndSortSpendLines (8 tests) ─────────────────────

describe("filterAndSortSpendLines (pure search & 3-lens sorter)", () => {
  const sampleLines: SpendLine[] = [
    makeSpendLine({
      id: 1,
      ticker: "AAPL",
      model: "google/gemini-2.5-flash",
      createdAt: "2026-12-24T07:00:00Z",
      totalTokens: 60_000,
      estimatedCostUsd: 0.0135,
    }),
    makeSpendLine({
      id: 2,
      ticker: "NVDA",
      model: "qwen3.5:9b",
      createdAt: "2026-12-24T10:00:00Z",
      totalTokens: 25_000,
      estimatedCostUsd: 0,
    }),
    makeSpendLine({
      id: 3,
      ticker: "MSFT",
      model: "custom/unpriced-v1",
      createdAt: "2026-12-24T06:00:00Z",
      totalTokens: 220_000,
      estimatedCostUsd: null,
    }),
    makeSpendLine({
      id: 4,
      ticker: "TSM",
      model: "gpt-4o",
      createdAt: "2026-12-24T08:00:00Z",
      totalTokens: 120_000,
      estimatedCostUsd: 0.45,
    }),
    makeSpendLine({
      id: 5,
      ticker: "0700.HK",
      model: "ollama/llama3.2:8b",
      createdAt: "2026-12-24T09:00:00Z",
      totalTokens: 300_000,
      estimatedCostUsd: 0,
    }),
  ];

  it("1. sorts by newest createdAt by default and under explicit 'newest', keeping invalid timestamps last and ties stable", () => {
    const defaultSorted = filterAndSortSpendLines(sampleLines, "");
    const explicitSorted = filterAndSortSpendLines(sampleLines, "", "newest");
    const expected = ["NVDA", "0700.HK", "TSM", "AAPL", "MSFT"];
    expect(defaultSorted.map((l) => l.ticker)).toEqual(expected);
    expect(explicitSorted.map((l) => l.ticker)).toEqual(expected);

    const tiedAndInvalid: SpendLine[] = [
      makeSpendLine({ id: 10, ticker: "BAD1", createdAt: "not-a-timestamp" }),
      makeSpendLine({ id: 11, ticker: "TIE_FIRST", createdAt: "2026-12-24T08:00:00Z" }),
      makeSpendLine({ id: 12, ticker: "NEWEST", createdAt: "2026-12-24T12:00:00Z" }),
      makeSpendLine({ id: 13, ticker: "TIE_SECOND", createdAt: "2026-12-24T08:00:00Z" }),
      makeSpendLine({ id: 14, ticker: "BAD2", createdAt: "" }),
    ];

    const sortedEdge = filterAndSortSpendLines(tiedAndInvalid, "", "newest");
    expect(sortedEdge.map((l) => l.ticker)).toEqual([
      "NEWEST",
      "TIE_FIRST",
      "TIE_SECOND",
      "BAD1",
      "BAD2",
    ]);
  });

  it("2. preserves exact summarizeSpend output order under default 'newest' even when timestamps tie", () => {
    const sameTs = "2026-12-24T09:00:00Z";
    const cards: SignalCard[] = [
      makeSignalCard({ id: 501, ticker: "NVDA", created_at: sameTs }),
      makeSignalCard({ id: 503, ticker: "AAPL", created_at: sameTs }),
      makeSignalCard({ id: 502, ticker: "0700.HK", created_at: sameTs }),
      makeSignalCard({ id: 504, ticker: "TSM", created_at: "2026-12-24T10:00:00Z" }),
    ];
    const summary = summarizeSpend(cards);
    const result = filterAndSortSpendLines(summary.lines, "", "newest");
    expect(result.map((l) => l.id)).toEqual(summary.lines.map((l) => l.id));
    expect(result.map((l) => l.id)).toEqual([504, 503, 502, 501]);
  });

  it("3. sorts by descending totalTokens under 'tokens' with newest timestamp then alphabetical ticker tie-breakers", () => {
    const sorted = filterAndSortSpendLines(sampleLines, "", "tokens");
    expect(sorted.map((l) => l.ticker)).toEqual([
      "0700.HK",
      "MSFT",
      "TSM",
      "AAPL",
      "NVDA",
    ]);

    const tieLines: SpendLine[] = [
      makeSpendLine({
        id: 21,
        ticker: "ZETA",
        totalTokens: 50_000,
        createdAt: "2026-12-24T08:00:00Z",
      }),
      makeSpendLine({
        id: 22,
        ticker: "ALPHA",
        totalTokens: 50_000,
        createdAt: "2026-12-24T08:00:00Z",
      }),
      makeSpendLine({
        id: 23,
        ticker: "MID",
        totalTokens: 50_000,
        createdAt: "2026-12-24T09:00:00Z",
      }),
    ];

    expect(
      filterAndSortSpendLines(tieLines, "", "tokens").map((l) => l.ticker),
    ).toEqual(["MID", "ALPHA", "ZETA"]);
  });

  it("4. sorts by 'cost' ranking non-null priced runs (including $0.00) strictly ahead of null unpriced runs, with tokens and timestamp tie-breakers", () => {
    const sorted = filterAndSortSpendLines(sampleLines, "", "cost");
    expect(sorted.map((l) => l.ticker)).toEqual([
      "TSM", // $0.45
      "AAPL", // $0.0135
      "0700.HK", // $0.00 (300k tokens)
      "NVDA", // $0.00 (25k tokens)
      "MSFT", // null unpriced (220k tokens — still ranked after $0.00)
    ]);

    // Tie-breakers between equal priced runs & multiple null unpriced runs
    const costTies: SpendLine[] = [
      makeSpendLine({
        id: 31,
        ticker: "UNPRICED_SMALL",
        estimatedCostUsd: null,
        totalTokens: 10_000,
        createdAt: "2026-12-24T11:00:00Z",
      }),
      makeSpendLine({
        id: 32,
        ticker: "UNPRICED_BIG",
        estimatedCostUsd: null,
        totalTokens: 90_000,
        createdAt: "2026-12-24T07:00:00Z",
      }),
      makeSpendLine({
        id: 33,
        ticker: "PRICED_OLD",
        estimatedCostUsd: 0.2,
        totalTokens: 40_000,
        createdAt: "2026-12-24T06:00:00Z",
      }),
      makeSpendLine({
        id: 34,
        ticker: "PRICED_NEW",
        estimatedCostUsd: 0.2,
        totalTokens: 40_000,
        createdAt: "2026-12-24T10:00:00Z",
      }),
    ];

    expect(
      filterAndSortSpendLines(costTies, "", "cost").map((l) => l.ticker),
    ).toEqual(["PRICED_NEW", "PRICED_OLD", "UNPRICED_BIG", "UNPRICED_SMALL"]);
  });

  it("5. filters case-insensitively with trimmed query across ticker and model and handles whitespace/empty model safely", () => {
    expect(
      filterAndSortSpendLines(sampleLines, "  nvda  ").map((l) => l.ticker),
    ).toEqual(["NVDA"]);
    expect(
      filterAndSortSpendLines(sampleLines, "0700").map((l) => l.ticker),
    ).toEqual(["0700.HK"]);
    expect(
      filterAndSortSpendLines(sampleLines, "GEMINI-2.5").map((l) => l.ticker),
    ).toEqual(["AAPL"]);
    expect(
      filterAndSortSpendLines(sampleLines, "   ").map((l) => l.ticker),
    ).toHaveLength(5);

    const withEmptyModel: SpendLine[] = [
      makeSpendLine({ id: 40, ticker: "AMD", model: "", recorded: false, totalTokens: 0 }),
    ];
    expect(filterAndSortSpendLines(withEmptyModel, "amd").map((l) => l.ticker)).toEqual([
      "AMD",
    ]);
    expect(filterAndSortSpendLines(withEmptyModel, "gpt")).toEqual([]);
  });

  it("6. combines query filtering with 'tokens' and 'cost' sort lenses accurately", () => {
    const multiLocal: SpendLine[] = [
      makeSpendLine({
        id: 51,
        ticker: "NVDA",
        model: "qwen3.5:9b",
        totalTokens: 30_000,
        estimatedCostUsd: 0,
        createdAt: "2026-12-24T10:00:00Z",
      }),
      makeSpendLine({
        id: 52,
        ticker: "0700.HK",
        model: "qwen3.5:9b",
        totalTokens: 150_000,
        estimatedCostUsd: 0,
        createdAt: "2026-12-24T08:00:00Z",
      }),
      makeSpendLine({
        id: 53,
        ticker: "AAPL",
        model: "gpt-4o",
        totalTokens: 500_000,
        estimatedCostUsd: 1.5,
        createdAt: "2026-12-24T11:00:00Z",
      }),
    ];

    expect(
      filterAndSortSpendLines(multiLocal, "qwen", "newest").map((l) => l.ticker),
    ).toEqual(["NVDA", "0700.HK"]);
    expect(
      filterAndSortSpendLines(multiLocal, "qwen", "tokens").map((l) => l.ticker),
    ).toEqual(["0700.HK", "NVDA"]);
    expect(
      filterAndSortSpendLines(multiLocal, "qwen", "cost").map((l) => l.ticker),
    ).toEqual(["0700.HK", "NVDA"]);
  });

  it("7. returns fresh non-aliased arrays for empty and singleton inputs and filters non-matching singletons to []", () => {
    const empty: SpendLine[] = [];
    const emptyRes = filterAndSortSpendLines(empty, "", "cost");
    expect(emptyRes).toEqual([]);
    expect(emptyRes).not.toBe(empty);

    const single = [makeSpendLine({ id: 61, ticker: "NVDA", model: "qwen3.5:9b" })];
    const matchedSingle = filterAndSortSpendLines(single, "nvda", "tokens");
    expect(matchedSingle).toEqual(single);
    expect(matchedSingle).not.toBe(single);

    const unmatchedSingle = filterAndSortSpendLines(single, "claude", "cost");
    expect(unmatchedSingle).toEqual([]);
  });

  it("8. never mutates deeply frozen inputs across all 3 sort modes and search queries", () => {
    const frozenLines = Object.freeze(
      sampleLines.map((line) => Object.freeze({ ...line })),
    );
    const originalIds = frozenLines.map((line) => line.id);
    const modes: readonly SpendRunSortMode[] = ["newest", "tokens", "cost"];

    for (const mode of modes) {
      const fullRes = filterAndSortSpendLines(frozenLines, "", mode);
      expect(fullRes).not.toBe(frozenLines);
      expect(fullRes).toHaveLength(frozenLines.length);

      const queryRes = filterAndSortSpendLines(frozenLines, "a", mode);
      expect(queryRes).not.toBe(frozenLines);
      expect(frozenLines.map((line) => line.id)).toEqual(originalIds);
    }
  });
});

// ── 2. Component Integration Tests (12 tests) ─────────────────────────────────

describe("SpendBoard Recent Runs Search & 3-Lens Sort UI", () => {
  it("9. hides spend-runs-controls when only 1 run exists and renders '1 total' with spend-run-row metadata", async () => {
    const singleCard: SignalCard[] = [
      makeSignalCard({ id: 901, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: singleCard,
      total: singleCard.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    const countBadge = await screen.findByTestId("spend-runs-count");
    expect(countBadge).toHaveTextContent("1 total");
    expect(screen.queryByTestId("spend-runs-controls")).not.toBeInTheDocument();

    const rows = screen.getAllByTestId("spend-run-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveAttribute("data-run-ticker", "NVDA");
  });

  it("10. renders spend-runs-controls with search input, 3-lens sort group (Newest active in brushed-gold), and '5 total' when > 1 runs exist", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    const controls = await screen.findByTestId("spend-runs-controls");
    expect(controls).toBeInTheDocument();
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("5 total");

    const searchInput = screen.getByTestId("spend-runs-search");
    expect(searchInput).toHaveAttribute("type", "search");
    expect(searchInput).toHaveAttribute("aria-label", "Filter recent runs");
    expect(screen.queryByTestId("spend-runs-search-clear")).not.toBeInTheDocument();

    const sortGroup = screen.getByTestId("spend-runs-sort-group");
    expect(sortGroup).toHaveAttribute("role", "group");
    expect(sortGroup).toHaveAttribute("aria-label", "Sort recent runs");

    const newestBtn = screen.getByTestId("spend-runs-sort-newest");
    const tokensBtn = screen.getByTestId("spend-runs-sort-tokens");
    const costBtn = screen.getByTestId("spend-runs-sort-cost");

    expect(newestBtn).toHaveTextContent("Newest");
    expect(tokensBtn).toHaveTextContent("Most Tokens");
    expect(costBtn).toHaveTextContent("Highest Cost");

    expect(newestBtn).toHaveAttribute("aria-pressed", "true");
    expect(newestBtn).toHaveAttribute("data-active", "true");
    expect(newestBtn.className).toContain("border-[var(--al-gold)]");
    expect(newestBtn.className).toContain("bg-[#fef9eb]");
    expect(newestBtn.className).toContain("text-[#7c5a00]");
    expect(newestBtn.className).toContain("dark:bg-[#241d0c]");
    expect(newestBtn.className).toContain("dark:text-[#f5d57a]");

    for (const btn of [tokensBtn, costBtn]) {
      expect(btn).toHaveAttribute("aria-pressed", "false");
      expect(btn).toHaveAttribute("data-active", "false");
    }

    expect(getRenderedRunTickers()).toEqual(["NVDA", "0700.HK", "TSM", "AAPL", "MSFT"]);
  });

  it("11. filters runs live by ticker (case-insensitive & trimmed) and updates spend-runs-count to 'X of Y shown'", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    const searchInput = await screen.findByTestId("spend-runs-search");

    fireEvent.change(searchInput, { target: { value: "  0700  " } });
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("1 of 5 shown");
    expect(getRenderedRunTickers()).toEqual(["0700.HK"]);
    expect(screen.getByTestId("spend-runs-search-clear")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "tsm" } });
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("1 of 5 shown");
    expect(getRenderedRunTickers()).toEqual(["TSM"]);
  });

  it("12. filters runs live by model name while preserving signal deep links", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    const searchInput = await screen.findByTestId("spend-runs-search");

    fireEvent.change(searchInput, { target: { value: "GEMINI" } });
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("1 of 5 shown");
    expect(getRenderedRunTickers()).toEqual(["AAPL"]);

    const row = screen.getByTestId("spend-run-row");
    const link = within(row).getByRole("link");
    expect(link).toHaveAttribute("href", "/signals/104");
  });

  it("13. inline clear button clears search, plays tick sound, hides itself, and restores '5 total'", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await openLedgerTab();
    const searchInput = (await screen.findByTestId(
      "spend-runs-search",
    )) as HTMLInputElement;

    fireEvent.change(searchInput, { target: { value: "NVDA" } });
    expect(getRenderedRunTickers()).toEqual(["NVDA"]);

    soundSpy.mockClear();
    const clearBtn = screen.getByTestId("spend-runs-search-clear");
    expect(clearBtn).toHaveAttribute("aria-label", "Clear recent runs search");
    fireEvent.click(clearBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(searchInput.value).toBe("");
    expect(screen.queryByTestId("spend-runs-search-clear")).not.toBeInTheDocument();
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("5 total");
    expect(getRenderedRunTickers()).toEqual(["NVDA", "0700.HK", "TSM", "AAPL", "MSFT"]);
  });

  it("14. renders inline empty-search state on 0 matches and resets cleanly via Clear search button", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await openLedgerTab();
    const searchInput = (await screen.findByTestId(
      "spend-runs-search",
    )) as HTMLInputElement;

    fireEvent.change(searchInput, { target: { value: "  ZZZ999  " } });

    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("0 of 5 shown");
    expect(screen.queryAllByTestId("spend-run-row")).toHaveLength(0);

    const emptyState = screen.getByTestId("spend-runs-empty-search");
    expect(emptyState).toHaveTextContent('No recent runs match "ZZZ999".');

    soundSpy.mockClear();
    const resetBtn = screen.getByTestId("spend-runs-search-reset");
    expect(resetBtn).toHaveTextContent("Clear search");
    fireEvent.click(resetBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(searchInput.value).toBe("");
    expect(screen.queryByTestId("spend-runs-empty-search")).not.toBeInTheDocument();
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("5 total");
    expect(getRenderedRunTickers()).toHaveLength(5);
  });

  it("15. clicking Most Tokens reorders spend-run-row by descending token volume and fires tick sound", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-runs-controls");

    soundSpy.mockClear();
    const tokensBtn = screen.getByTestId("spend-runs-sort-tokens");
    fireEvent.click(tokensBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(tokensBtn).toHaveAttribute("aria-pressed", "true");
    expect(tokensBtn).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("spend-runs-sort-newest")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(getRenderedRunTickers()).toEqual([
      "0700.HK",
      "MSFT",
      "TSM",
      "AAPL",
      "NVDA",
    ]);
  });

  it("16. clicking Highest Cost ranks priced runs ahead of $0.00 and unpriced runs last, and suppresses tick sound on already-active click", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-runs-controls");

    // Clicking already-active Newest must NOT play tick sound
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("spend-runs-sort-newest"));
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching to Highest Cost plays tick sound and reorders rows
    const costBtn = screen.getByTestId("spend-runs-sort-cost");
    fireEvent.click(costBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(costBtn).toHaveAttribute("aria-pressed", "true");
    expect(costBtn).toHaveAttribute("data-active", "true");
    expect(getRenderedRunTickers()).toEqual([
      "TSM",
      "AAPL",
      "0700.HK",
      "NVDA",
      "MSFT",
    ]);

    // Clicking already-active Highest Cost must NOT play tick sound
    soundSpy.mockClear();
    fireEvent.click(costBtn);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("17. composes search query and 3-lens sort seamlessly on a matching subset", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({
        id: 201,
        ticker: "0700.HK",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 15_000,
        llm_completion_tokens: 5_000, // 20k tok, $0.00
        created_at: "2026-12-24T11:00:00Z",
      }),
      makeSignalCard({
        id: 202,
        ticker: "9988.HK",
        llm_model: "gpt-4o",
        llm_prompt_tokens: 80_000,
        llm_completion_tokens: 20_000, // 100k tok, $0.40
        created_at: "2026-12-24T09:00:00Z",
      }),
      makeSignalCard({
        id: 203,
        ticker: "3690.HK",
        llm_model: "qwen3.5:9b",
        llm_prompt_tokens: 200_000,
        llm_completion_tokens: 50_000, // 250k tok, $0.00
        created_at: "2026-12-24T08:00:00Z",
      }),
      makeSignalCard({
        id: 204,
        ticker: "NVDA",
        llm_model: "gpt-4o",
        llm_prompt_tokens: 400_000,
        llm_completion_tokens: 100_000, // 500k tok, $2.00 (excluded by ".HK" filter)
        created_at: "2026-12-24T12:00:00Z",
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
    const searchInput = await screen.findByTestId("spend-runs-search");

    fireEvent.change(searchInput, { target: { value: ".hk" } });
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("3 of 4 shown");
    expect(getRenderedRunTickers()).toEqual(["0700.HK", "9988.HK", "3690.HK"]);

    fireEvent.click(screen.getByTestId("spend-runs-sort-tokens"));
    expect(getRenderedRunTickers()).toEqual(["3690.HK", "9988.HK", "0700.HK"]);

    fireEvent.click(screen.getByTestId("spend-runs-sort-cost"));
    expect(getRenderedRunTickers()).toEqual(["9988.HK", "3690.HK", "0700.HK"]);
  });

  it("18. maintains 100% Hide $ privacy redaction across filtered & Highest Cost sorted run rows", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-runs-controls");

    fireEvent.click(screen.getByTestId("spend-privacy-toggle-btn"));
    fireEvent.click(screen.getByTestId("spend-runs-sort-cost"));

    // Order still ranks Highest Cost accurately under Hide $
    expect(getRenderedRunTickers()).toEqual([
      "TSM",
      "AAPL",
      "0700.HK",
      "NVDA",
      "MSFT",
    ]);

    // Priced & $0.00 run costs are masked while unpriced shows n/a without leaking raw dollars
    const tsmCost = screen.getByTestId("spend-run-cost-103");
    const aaplCost = screen.getByTestId("spend-run-cost-104");
    const localCost = screen.getByTestId("spend-run-cost-102");
    const unpricedCost = screen.getByTestId("spend-run-cost-105");

    expect(tsmCost).toHaveTextContent("••••");
    expect(tsmCost).toHaveAttribute("data-masked", "true");
    expect(aaplCost).toHaveTextContent("••••");
    expect(aaplCost).toHaveAttribute("data-masked", "true");
    expect(localCost).toHaveTextContent("••••");
    expect(localCost).toHaveAttribute("data-masked", "true");
    expect(unpricedCost).toHaveTextContent("n/a");
    expect(unpricedCost).toHaveAttribute("data-masked", "false");
    expect(document.body.textContent).not.toContain("$0.45");
    expect(document.body.textContent).not.toContain("$0.01");

    // Search filter continues working under Hide $ without un-masking
    fireEvent.change(screen.getByTestId("spend-runs-search"), {
      target: { value: "TSM" },
    });
    expect(getRenderedRunTickers()).toEqual(["TSM"]);
    expect(screen.getByTestId("spend-run-cost-103")).toHaveTextContent("••••");
  });

  it("19. coordinates cleanly with top-level cost-tier filter when narrowing to 1 run (never trapping invisible search)", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 301, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 302, ticker: "TSM", llm_model: "gpt-4o" }),
      makeSignalCard({ id: 303, ticker: "AAPL", llm_model: "google/gemini-2.5-flash" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await openLedgerTab();
    await screen.findByTestId("spend-runs-controls");

    // Search for a cloud ticker while viewing All tiers
    fireEvent.change(screen.getByTestId("spend-runs-search"), {
      target: { value: "TSM" },
    });
    expect(getRenderedRunTickers()).toEqual(["TSM"]);
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("1 of 3 shown");

    // Narrow to Local $0.00 (only 1 local run -> controls hide and NVDA is visible, never trapped)
    fireEvent.click(screen.getByTestId("spend-tier-local"));
    expect(screen.queryByTestId("spend-runs-controls")).not.toBeInTheDocument();
    expect(screen.getByTestId("spend-runs-count")).toHaveTextContent("1 total");
    expect(getRenderedRunTickers()).toEqual(["NVDA"]);

    // Switch back to All tiers -> controls reappear cleanly
    fireEvent.click(screen.getByTestId("spend-tier-all"));
    expect(screen.getByTestId("spend-runs-controls")).toBeInTheDocument();
  });

  it("20. enforces print:hidden, mobile-safe wrapping, solid high-contrast surfaces, and zero legacy chip/glass/blur utilities", async () => {
    const cards = makeFiveRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    await openLedgerTab();
    const controls = await screen.findByTestId("spend-runs-controls");
    const searchInput = screen.getByTestId("spend-runs-search");
    const sortGroup = screen.getByTestId("spend-runs-sort-group");

    // Print hiding & solid surface
    expect(controls).toHaveClass("al-print-hide");
    expect(controls).toHaveClass("print:hidden");
    expect(controls.className).toContain("bg-[var(--al-surface-card)]");

    // Mobile-safe wrapping & overflow guards
    expect(controls.className).toContain("min-w-0");
    expect(controls.className).toContain("max-w-full");
    expect(controls.className).toContain("flex-wrap");
    expect(sortGroup.className).toContain("min-w-0");
    expect(sortGroup.className).toContain("max-w-full");
    expect(sortGroup.className).toContain("flex-wrap");
    expect(searchInput.className).toContain("min-w-0");
    expect(searchInput.className).toContain("max-w-full");

    // Zero legacy glass or blur utilities anywhere in rendered SpendBoard DOM
    const legacyGlassToken = ["al", "glass"].join("-");
    const blurUtilityToken = ["backdrop", "blur"].join("-");
    expect(container.querySelector(`.${legacyGlassToken}`)).toBeNull();
    expect(container.innerHTML).not.toContain(legacyGlassToken);
    expect(container.innerHTML).not.toContain(blurUtilityToken);

    // Zero .al-chip-btn on any of the 3 sort pills, clear button, or reset button
    const sortButtons = within(sortGroup).getAllByRole("button");
    expect(sortButtons).toHaveLength(3);
    for (const btn of sortButtons) {
      expect(btn.className).not.toContain("al-chip-btn");
    }

    fireEvent.change(searchInput, { target: { value: "NO_SUCH_TICKER" } });
    expect(screen.getByTestId("spend-runs-search-clear").className).not.toContain(
      "al-chip-btn",
    );
    expect(screen.getByTestId("spend-runs-search-reset").className).not.toContain(
      "al-chip-btn",
    );
  });
});
