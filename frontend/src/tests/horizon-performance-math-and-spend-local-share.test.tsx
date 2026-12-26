/**
 * MarketPulse Cycle 243 — Track 243B (358th Vitest Suite, EXACTLY 20 tests):
 * Horizon & Performance Math Safety Contracts + SpendBoard Local Zero-Cost
 * Run Share Pill, Privacy-Safe ROI Markdown & 13-Layer CI Fortress Audits.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildOllamaSavingsRoiMarkdown,
  CLOUD_BENCHMARK_RATES,
  computeLocalOllamaSavings,
  formatLocalZeroCostShareLabel,
  SpendBoard,
} from "@/components/SpendBoard";
import * as api from "@/lib/api";
import type { SpendLine } from "@/lib/token-cost";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/spend",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
}));

// ── Paths & 13-Layer CI Fortress Patterns ────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");
const HORIZON_PY_PATH = path.join(REPO_ROOT, "backend", "app", "services", "horizon.py");
const PERFORMANCE_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "performance.py",
);
const BACKEND_SAFETY_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_horizon_and_performance_math_safety.py",
);
const SPEND_BOARD_PATH = path.join(SRC_ROOT, "components", "SpendBoard.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "horizon-performance-math-and-spend-local-share.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = new RegExp(`\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`, "i");
const HEX_ALPHA_RE = /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const ANY_ALPHA_UTILITY_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const EMERALD_PILL_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-700",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

function stripComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function collectNonScrimAlphaTokens(text: string): string[] {
  const hits: string[] = [];
  for (const match of text.matchAll(ANY_ALPHA_UTILITY_RE)) {
    const token = match[1] ?? "";
    if (token && !ALLOWED_SCRIM_RE.test(token)) {
      hits.push(token);
    }
  }
  return hits;
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-243b",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "AI accelerator demand remains supported by datacenter orders.",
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
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 15_000,
    llm_completion_tokens: 3_500,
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
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

describe("Cycle 243B — Horizon & Performance Math Safety + SpendBoard Local Share Pill", () => {
  // ── Block 1: Backend Static Contracts (4 tests) ─────────────────────────────

  it("1. horizon.py defines _is_finite_real (excluding bool) and hardens neutral_band, is_correct, strategy_return, and wilson_interval", () => {
    const src = fs.readFileSync(HORIZON_PY_PATH, "utf8");
    expect(src).toContain("def _is_finite_real(value: Any) -> bool:");
    expect(src).toContain("not isinstance(value, bool) and math.isfinite(value)");
    expect(src).toContain("if not _is_finite_real(realized_vol_pct) or float(realized_vol_pct) <= 0:");
    expect(src).toContain("if not _is_finite_real(change_pct):");
    expect(src).toContain("max(0, min(total, int(correct)))");
  });

  it("2. performance.py preserves all 7 _PRICE_TABLE entries and recognizes local Ollama tagged models while excluding paid cloud prefixes", () => {
    const src = fs.readFileSync(PERFORMANCE_PY_PATH, "utf8");
    expect(src).toContain("_is_finite_real");
    for (const key of [
      '"ollama"',
      '"deepseek-v4-pro"',
      '"deepseek"',
      '"gpt-4o-mini"',
      '"gpt-4o"',
      '"claude"',
      '"gemini"',
    ]) {
      expect(src).toContain(key);
    }
    expect(src).toContain("def _is_local_ollama_model(ident: str) -> bool:");
    for (const paidPrefix of [
      '"openrouter/"',
      '"openai/"',
      '"anthropic/"',
      '"google/"',
      '"deepseek/"',
      '"gpt-"',
      '"claude"',
      '"gemini"',
    ]) {
      expect(src).toContain(paidPrefix);
    }
  });

  it("3. performance.py guards summarize & _equity_curve numeric fields with _is_finite_real to prevent NaN/Inf leakage", () => {
    const src = fs.readFileSync(PERFORMANCE_PY_PATH, "utf8");
    expect(src).toContain("_is_finite_real(c.get(\"change_pct\"))");
    expect(src).toContain("if _is_finite_real(prior):");
    expect(src).toContain("if _is_finite_real(bench):");
    expect(src).toContain("if _is_finite_real(probability):");
    expect(src).toContain("if _is_finite_real(expected):");
    expect(src).toContain("if not _is_finite_real(raw_change):");
  });

  it("4. backend safety pytest file exists with strictly 5 tests covering horizon and performance hardening", () => {
    const src = fs.readFileSync(BACKEND_SAFETY_TEST_PATH, "utf8");
    const testDefs = src.match(/^def test_/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(src).toContain("horizon.neutral_band");
    expect(src).toContain("horizon.wilson_interval");
    expect(src).toContain("performance._estimate_cost");
    expect(src).toContain("performance.summarize");
  });

  // ── Block 2: Pure Helpers & ROI Markdown Contracts (4 tests) ────────────────

  it("5. formatLocalZeroCostShareLabel formats 100%, mixed, singular, and extreme share rounding cleanly", () => {
    expect(formatLocalZeroCostShareLabel(18, 18)).toBe("100% local $0.00 · 18/18 runs");
    expect(formatLocalZeroCostShareLabel(3, 4)).toBe("75% local $0.00 · 3/4 runs");
    expect(formatLocalZeroCostShareLabel(1, 1)).toBe("100% local $0.00 · 1/1 run");
    expect(formatLocalZeroCostShareLabel(1, 500)).toBe("1% local $0.00 · 1/500 runs");
    expect(formatLocalZeroCostShareLabel(499, 500)).toBe("99% local $0.00 · 499/500 runs");
  });

  it("6. formatLocalZeroCostShareLabel returns null for 0 local runs, 0 total runs, and non-finite inputs", () => {
    expect(formatLocalZeroCostShareLabel(0, 10)).toBeNull();
    expect(formatLocalZeroCostShareLabel(0, 0)).toBeNull();
    expect(formatLocalZeroCostShareLabel(-2, 10)).toBeNull();
    expect(formatLocalZeroCostShareLabel(Number.NaN, 10)).toBeNull();
    expect(formatLocalZeroCostShareLabel(5, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it("7. formatLocalZeroCostShareLabel strips $0.00 completely when hideDollars is true", () => {
    const fullLocalMasked = formatLocalZeroCostShareLabel(18, 18, true);
    expect(fullLocalMasked).toBe("100% local · 18/18 runs");
    expect(fullLocalMasked).not.toContain("$");

    const mixedMasked = formatLocalZeroCostShareLabel(3, 4, true);
    expect(mixedMasked).toBe("75% local · 3/4 runs");
    expect(mixedMasked).not.toContain("$");
  });

  it("8. buildOllamaSavingsRoiMarkdown includes Local Zero-Cost Run Share row and masks $0.00 under redactDollars", () => {
    const lines: SpendLine[] = [
      {
        id: 1,
        ticker: "NVDA",
        createdAt: "2026-12-25T10:00:00Z",
        model: "qwen3.5:9b",
        promptTokens: 200_000,
        completionTokens: 50_000,
        totalTokens: 250_000,
        estimatedCostUsd: 0,
        recorded: true,
      },
      {
        id: 2,
        ticker: "0700.HK",
        createdAt: "2026-12-25T10:05:00Z",
        model: "llama3.2:latest",
        promptTokens: 200_000,
        completionTokens: 50_000,
        totalTokens: 250_000,
        estimatedCostUsd: 0,
        recorded: true,
      },
      {
        id: 3,
        ticker: "MSFT",
        createdAt: "2026-12-25T10:10:00Z",
        model: "ollama/qwen3:8b",
        promptTokens: 200_000,
        completionTokens: 50_000,
        totalTokens: 250_000,
        estimatedCostUsd: 0,
        recorded: true,
      },
      {
        id: 4,
        ticker: "AAPL",
        createdAt: "2026-12-25T10:15:00Z",
        model: "gpt-4o",
        promptTokens: 200_000,
        completionTokens: 50_000,
        totalTokens: 250_000,
        estimatedCostUsd: 1.0,
        recorded: true,
      },
    ];
    const rate = CLOUD_BENCHMARK_RATES["gpt-4o"];
    const savings = computeLocalOllamaSavings(lines, "gpt-4o");
    expect(savings.localRuns).toBe(3);
    expect(savings.totalRecordedRuns).toBe(4);

    const visibleMd = buildOllamaSavingsRoiMarkdown({
      savings,
      benchmarkLabel: rate.label,
      tickersPerMonth: 30,
      usdPer1MIn: rate.inputPer1M,
      usdPer1MOut: rate.outputPer1M,
      redactDollars: false,
    });
    expect(visibleMd).toContain("| Local Zero-Cost Run Share | 75% local $0.00 · 3/4 runs |");

    const maskedMd = buildOllamaSavingsRoiMarkdown({
      savings,
      benchmarkLabel: rate.label,
      tickersPerMonth: 30,
      usdPer1MIn: rate.inputPer1M,
      usdPer1MOut: rate.outputPer1M,
      redactDollars: true,
    });
    const shareLine = maskedMd
      .split("\n")
      .find((line) => line.startsWith("| Local Zero-Cost Run Share |"));
    expect(shareLine).toBe("| Local Zero-Cost Run Share | 75% local · 3/4 runs |");
    expect(shareLine).not.toContain("$");
  });

  // ── Block 3: Rendered <SpendBoard /> Pill & Privacy Behavior (8 tests) ─────

  it("9. renders spend-zero-cost-share-pill for 100% local Ollama workspace (18/18 runs) with solid emerald editorial classes", async () => {
    const models = ["qwen3.5:9b", "llama3.2:latest", "ollama/qwen3:8b"] as const;
    const cards: SignalCard[] = Array.from({ length: 18 }, (_, idx) =>
      makeSignalCard({
        id: 24301 + idx,
        ticker: idx % 2 === 0 ? "NVDA" : "0700.HK",
        llm_model: models[idx % models.length],
        created_at: new Date(Date.UTC(2026, 11, 25, 10, idx)).toISOString(),
      }),
    );

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const pill = await screen.findByTestId("spend-zero-cost-share-pill");
    expect(pill).toHaveTextContent("100% local $0.00 · 18/18 runs");
    expect(pill).toHaveAttribute("data-masked", "false");
    for (const cls of EMERALD_PILL_CLASSES) {
      expect(pill.className).toContain(cls);
    }
  });

  it("10. renders exact mixed local + cloud share (75% local $0.00 · 3/4 runs) across US and HKEX runs", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 301, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 302, ticker: "0700.HK", llm_model: "llama3.2:latest" }),
      makeSignalCard({ id: 303, ticker: "9988.HK", llm_model: "ollama/qwen3:8b" }),
      makeSignalCard({ id: 304, ticker: "MSFT", llm_model: "gpt-4o" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const pill = await screen.findByTestId("spend-zero-cost-share-pill");
    expect(pill).toHaveTextContent("75% local $0.00 · 3/4 runs");
    for (const cls of EMERALD_PILL_CLASSES) {
      expect(pill.className).toContain(cls);
    }
  });

  it("11. hides spend-zero-cost-share-pill cleanly (zero noise) when 0 local runs exist", async () => {
    const cloudOnlyCards: SignalCard[] = [
      makeSignalCard({ id: 401, ticker: "NVDA", llm_model: "gpt-4o" }),
      makeSignalCard({ id: 402, ticker: "0700.HK", llm_model: "google/gemini-2.5-flash" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cloudOnlyCards,
      total: cloudOnlyCards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-unit-economics");
    expect(screen.queryByTestId("spend-zero-cost-share-pill")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    expect(screen.queryByTestId("spend-zero-cost-share-pill")).not.toBeInTheDocument();
  });

  it("12. hides spend-zero-cost-share-pill cleanly on empty workspace or unrecorded zero-token runs", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });

    const { unmount } = renderSpendBoard();
    await screen.findByText("No analysis runs yet.");
    expect(screen.queryByTestId("spend-zero-cost-share-pill")).not.toBeInTheDocument();
    unmount();

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeSignalCard({
          id: 501,
          ticker: "NVDA",
          llm_model: "qwen3.5:9b",
          llm_prompt_tokens: 0,
          llm_completion_tokens: 0,
        }),
      ],
      total: 1,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-workspace-tabs");
    expect(screen.queryByTestId("spend-zero-cost-share-pill")).not.toBeInTheDocument();
  });

  it("13. updates and hides spend-zero-cost-share-pill dynamically as cost-tier filters change", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 601, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 602, ticker: "0700.HK", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 603, ticker: "MSFT", llm_model: "llama3.2:latest" }),
      makeSignalCard({ id: 604, ticker: "AAPL", llm_model: "gpt-4o" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    expect(await screen.findByTestId("spend-zero-cost-share-pill")).toHaveTextContent(
      "75% local $0.00 · 3/4 runs",
    );

    // Filter to Cloud -> 0 local runs -> pill hides cleanly
    fireEvent.click(screen.getByTestId("spend-tier-cloud"));
    expect(screen.queryByTestId("spend-zero-cost-share-pill")).not.toBeInTheDocument();

    // Filter to Local $0.00 -> 100% local $0.00 · 3/3 runs
    fireEvent.click(screen.getByTestId("spend-tier-local"));
    expect(screen.getByTestId("spend-zero-cost-share-pill")).toHaveTextContent(
      "100% local $0.00 · 3/3 runs",
    );
  });

  it("14. renders strictly one spend-zero-cost-share-pill visible across both Overview & Models and Run Ledger & Pace tabs", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 701, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 702, ticker: "0700.HK", llm_model: "gpt-4o" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-unit-economics");
    expect(screen.getAllByTestId("spend-zero-cost-share-pill")).toHaveLength(1);
    expect(screen.getByTestId("spend-zero-cost-share-pill")).toHaveTextContent(
      "50% local $0.00 · 1/2 runs",
    );

    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    expect(screen.getAllByTestId("spend-zero-cost-share-pill")).toHaveLength(1);
    expect(screen.getByTestId("spend-zero-cost-share-pill")).toHaveTextContent(
      "50% local $0.00 · 1/2 runs",
    );
  });

  it("15. Hide $ privacy mask strips $0.00 from spend-zero-cost-share-pill and restores it when Show $ is clicked", async () => {
    const cards: SignalCard[] = Array.from({ length: 18 }, (_, idx) =>
      makeSignalCard({
        id: 801 + idx,
        ticker: idx % 2 === 0 ? "NVDA" : "0700.HK",
        llm_model: "qwen3.5:9b",
      }),
    );

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const pill = await screen.findByTestId("spend-zero-cost-share-pill");
    expect(pill).toHaveTextContent("100% local $0.00 · 18/18 runs");
    expect(pill).toHaveAttribute("data-masked", "false");

    const privacyBtn = screen.getByTestId("spend-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    expect(pill).toHaveTextContent("100% local · 18/18 runs");
    expect(pill.textContent).not.toContain("$");
    expect(pill).toHaveAttribute("data-masked", "true");

    fireEvent.click(privacyBtn);
    expect(pill).toHaveTextContent("100% local $0.00 · 18/18 runs");
    expect(pill).toHaveAttribute("data-masked", "false");
  });

  it("16. Copy ROI (.md) includes Local Zero-Cost Run Share and strips $0.00 from that line under Hide $", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 901, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 902, ticker: "0700.HK", llm_model: "llama3.2:latest" }),
      makeSignalCard({ id: 903, ticker: "9988.HK", llm_model: "ollama/qwen3:8b" }),
      makeSignalCard({ id: 904, ticker: "MSFT", llm_model: "gpt-4o" }),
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
      fireEvent.click(await screen.findByTestId("spend-tab-ledger"));
      const copyRoiBtn = await screen.findByTestId("spend-copy-savings-btn");

      // Unmasked Copy ROI
      await act(async () => {
        fireEvent.click(copyRoiBtn);
      });
      const unmaskedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(unmaskedMd).toContain(
        "| Local Zero-Cost Run Share | 75% local $0.00 · 3/4 runs |",
      );
      expect(copyRoiBtn).toHaveTextContent("Copied ROI");
      expect(copyRoiBtn.textContent).not.toContain("\u2713");
      expect(copyRoiBtn.querySelectorAll("svg")).toHaveLength(1);

      // Activate Hide $ -> Copy ROI strips $0.00 from Local Zero-Cost Run Share line
      fireEvent.click(screen.getByTestId("spend-privacy-toggle-btn"));
      await act(async () => {
        fireEvent.click(copyRoiBtn);
      });
      const maskedMd = String(writeText.mock.calls[1]?.[0] ?? "");
      const shareLine = maskedMd
        .split("\n")
        .find((line) => line.startsWith("| Local Zero-Cost Run Share |"));
      expect(shareLine).toBe("| Local Zero-Cost Run Share | 75% local · 3/4 runs |");
      expect(shareLine).not.toContain("$");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  // ── Block 4: 13-Layer CI Fortress, Mobile Overflow & Hygiene Audits (4 tests)

  it("17. passes complete 13-Layer CI Fortress static audit on SpendBoard.tsx", () => {
    const raw = fs.readFileSync(SPEND_BOARD_PATH, "utf8");
    const stripped = stripComments(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(RGBA_HSLA_RE);
      expect(content).not.toMatch(HEX_ALPHA_RE);
      expect(content).not.toMatch(SLASH_ALPHA_RE);
      expect(collectNonScrimAlphaTokens(content)).toEqual([]);
    }
  });

  it("18. passes rendered DOM 13-Layer CI Fortress audit across both tabs in visible and Hide $ states", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 1001, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 1002, ticker: "0700.HK", llm_model: "gpt-4o" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    await screen.findByTestId("spend-zero-cost-share-pill");

    const auditDom = () => {
      const html = container.innerHTML;
      expect(html).not.toMatch(AL_GLASS_RE);
      expect(html).not.toMatch(BACKDROP_BLUR_RE);
      expect(html).not.toMatch(COLOR_MIX_RE);
      expect(html).not.toMatch(RGBA_HSLA_RE);
      expect(html).not.toMatch(HEX_ALPHA_RE);
      expect(html).not.toMatch(SLASH_ALPHA_RE);
      expect(collectNonScrimAlphaTokens(html)).toEqual([]);
    };

    auditDom();
    fireEvent.click(screen.getByTestId("spend-privacy-toggle-btn"));
    auditDom();
    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    auditDom();
  });

  it("19. enforces mobile-safe min-w-0/max-w-full guards, zero nested interactives, and unique DOM IDs with the new share pill", async () => {
    const cards: SignalCard[] = [
      makeSignalCard({ id: 1101, ticker: "NVDA", llm_model: "qwen3.5:9b" }),
      makeSignalCard({ id: 1102, ticker: "0700.HK", llm_model: "gpt-4o" }),
    ];

    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    const pill = await screen.findByTestId("spend-zero-cost-share-pill");

    expect(pill.tagName).toBe("SPAN");
    expect(pill.className).toContain("min-w-0");
    expect(pill.className).toContain("max-w-full");
    expect(pill.parentElement?.className).toContain("flex-wrap");
    expect(pill.closest("a, button")).toBeNull();

    const checkInvariants = () => {
      expect(container.querySelector("a button")).toBeNull();
      expect(container.querySelector("button a")).toBeNull();
      expect(container.querySelector("a a")).toBeNull();
      expect(container.querySelector("button button")).toBeNull();
      const ids = Array.from(container.querySelectorAll("[id]")).map((el) => el.id);
      expect(new Set(ids).size).toBe(ids.length);
    };

    checkInvariants();
    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    checkInvariants();
  });

  it("20. passes privacy and copy hygiene checks across all owned Cycle 243B files", () => {
    const ownedPaths = [
      HORIZON_PY_PATH,
      PERFORMANCE_PY_PATH,
      BACKEND_SAFETY_TEST_PATH,
      SPEND_BOARD_PATH,
      SELF_SUITE_PATH,
    ];

    for (const filePath of ownedPaths) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content).not.toContain(FORBIDDEN_HANDLE);
      expect(content).not.toContain(DOUBLE_CHECK);
    }

    const spendSrc = fs.readFileSync(SPEND_BOARD_PATH, "utf8");
    const effectMatches = Array.from(
      spendSrc.matchAll(/useEffect\s*\(\s*\(\)\s*=>\s*\{([\s\S]*?)\n  \}\s*,/g),
    );
    expect(effectMatches.length).toBeGreaterThanOrEqual(1);
    for (const match of effectMatches) {
      expect(match[1] ?? "").not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });
});
