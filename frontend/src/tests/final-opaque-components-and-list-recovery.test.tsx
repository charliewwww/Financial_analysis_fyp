/**
 * Cycle 208 — Track 208B (`258th` Vitest Suite, 20 focused tests):
 * Final Solid Opaque Surface Sweep (`MarketSessionPulseBar`, `SignalEvidenceChat`,
 * `ListBoard`) & `ListBoard` Scan Error Recovery:
 * - `MarketSessionPulseBar` (4 tests): compact live HKEX & US overnight solid opaque
 *   emerald pills (`border-emerald-600/35 bg-emerald-50 text-emerald-800 dark:bg-[#0d241b]
 *   dark:text-emerald-300`, zero `bg-emerald-500/10` / `dark:bg-emerald-500/12`),
 *   non-compact live & weekend states, popover Copy schedule confirmation, and 1-click
 *   ritual check-in solid emerald badge.
 * - `SignalEvidenceChat` (5 tests): all 4 confirmation pills (`chat-copy-answer-btn`,
 *   `chat-save-note-btn-1`, `chat-copy-thread-btn`, `chat-copy-qa-btn`) use solid opaque
 *   emerald Light/Dark tokens (`border-emerald-600/35 bg-emerald-50 text-emerald-700
 *   dark:bg-[#0d241b] dark:text-emerald-300`, zero `bg-emerald-500/10`, `print:hidden`),
 *   plus combined confirmation + solid rose error recovery check.
 * - `ListBoard` (6 tests): solid opaque Rose `list-scan-error-alert` (`role="alert"`,
 *   zero `bg-red-50/90` / `dark:bg-red-500/10`) + direct non-nested `<Link href="/settings">`
 *   (`list-scan-error-settings-link`) across bulk `Scan all` failure, non-Error fallback,
 *   single-ticker row scan failure, clean recovery on subsequent retry, HKEX (`0700.HK`)
 *   parity, and mobile `390×844` wrap classes + `al-print-hide print:hidden`.
 * - Combined Cross-Component DOM & Source Guards (5 tests): zero translucent
 *   `bg-(red|rose|amber|emerald)-500/(10|12|15)` or `bg-red-50/90` across all 3 files,
 *   zero `.al-glass` & zero `backdrop-blur`, zero nested interactive controls
 *   (`a button, button a, a a, button button`), zero synchronous `setState` in `useEffect`,
 *   and zero duplicate checkmarks / private paths.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
  ListBoard,
  clearListCatalystCache,
} from "@/components/ListBoard";
import { MarketSessionPulseBar } from "@/components/MarketSessionPulseBar";
import { clearPortfolioAllocatorCache } from "@/components/PortfolioRiskAllocator";
import { SignalEvidenceChat } from "@/components/SignalEvidenceChat";
import { clearGuardRegimeCache } from "@/components/WatchlistRiskGuard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import type {
  MarketQuotesResponse,
  PerformanceReport,
  PipelineBatchView,
  QuoteRow,
} from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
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
  addToWatchlist: vi.fn(),
  askSignalEvidence: vi.fn(),
  cancelBatch: vi.fn(),
  createBatch: vi.fn(),
  fetchAgents: vi.fn(),
  fetchBatch: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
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
}));

const COMPONENT_PATHS = [
  "../components/MarketSessionPulseBar.tsx",
  "../components/SignalEvidenceChat.tsx",
  "../components/ListBoard.tsx",
] as const;

const PULSE_SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-700",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const CHAT_SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-700",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
] as const;

const SOLID_ROSE_ALERT_TOKENS = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

const LIST_SOLID_ROSE_ALERT_TOKENS = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const FORBIDDEN_TRANSLUCENT_TOKENS = [
  "bg-emerald-500/10",
  "bg-emerald-500/12",
  "bg-emerald-500/15",
  "bg-amber-500/10",
  "bg-amber-500/15",
  "bg-red-500/10",
  "bg-red-500/15",
  "bg-rose-500/10",
  "bg-rose-500/15",
  "bg-red-50/90",
] as const;

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function findMatchingBrace(source: string, openBraceIdx: number): number {
  let depth = 0;
  for (let i = openBraceIdx; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const re = /\b(?:React\.)?useEffect\s*\(/g;
  let match: RegExpExecArray | null = re.exec(code);
  while (match !== null) {
    const startIdx = match.index + match[0].length;
    const arrowIdx = code.indexOf("=>", startIdx);
    if (arrowIdx === -1) break;
    const openBraceIdx = code.indexOf("{", arrowIdx);
    if (openBraceIdx === -1) break;
    const closeBraceIdx = findMatchingBrace(code, openBraceIdx);
    if (closeBraceIdx !== -1) {
      bodies.push(code.slice(openBraceIdx + 1, closeBraceIdx));
    }
    match = re.exec(code);
  }
  return bodies;
}

/**
 * Strips nested callback/event-handler block bodies (both arrow `=> { ... }` and
 * `function name(...) { ... }`) inside a `useEffect` body so we strictly detect
 * synchronous top-level `setState` calls inside `useEffect`.
 */
function stripNestedCallbackBodies(body: string): string {
  let out = body;
  const arrowRe = /=>\s*\{/g;
  let arrowMatch = arrowRe.exec(out);
  while (arrowMatch !== null) {
    const openBraceIdx = arrowMatch.index + arrowMatch[0].length - 1;
    const closeBraceIdx = findMatchingBrace(out, openBraceIdx);
    if (closeBraceIdx === -1) break;
    out = `${out.slice(0, openBraceIdx)}{}${out.slice(closeBraceIdx + 1)}`;
    arrowRe.lastIndex = openBraceIdx + 2;
    arrowMatch = arrowRe.exec(out);
  }

  const fnRe = /\bfunction(?:\s+\w+)?\s*\([^)]*\)\s*\{/g;
  let fnMatch = fnRe.exec(out);
  while (fnMatch !== null) {
    const openBraceIdx = fnMatch.index + fnMatch[0].length - 1;
    const closeBraceIdx = findMatchingBrace(out, openBraceIdx);
    if (closeBraceIdx === -1) break;
    out = `${out.slice(0, openBraceIdx)}{}${out.slice(closeBraceIdx + 1)}`;
    fnRe.lastIndex = openBraceIdx + 2;
    fnMatch = fnRe.exec(out);
  }

  return out;
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeUsQuotes(): MarketQuotesResponse {
  const rows: QuoteRow[] = [
    {
      ticker: "NVDA",
      sectors: ["AI & Semiconductors"],
      price: 196.4,
      change_1d_pct: 2.8,
      change_1w_pct: 5.4,
      volume: 42_000_000,
      error: null,
    },
    {
      ticker: "MSFT",
      sectors: ["Cloud & Software"],
      price: 452.1,
      change_1d_pct: 1.1,
      change_1w_pct: 2.3,
      volume: 19_500_000,
      error: null,
    },
  ];
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: rows.length,
    rows,
  };
}

function makeHkQuotes(): MarketQuotesResponse {
  const rows: QuoteRow[] = [
    {
      ticker: "0700.HK",
      sectors: ["HK Tech"],
      price: 388.4,
      change_1d_pct: 1.9,
      change_1w_pct: 4.2,
      volume: 16_200_000,
      error: null,
    },
    {
      ticker: "9988.HK",
      sectors: ["HK Tech"],
      price: 92.6,
      change_1d_pct: -0.6,
      change_1w_pct: 1.5,
      volume: 24_800_000,
      error: null,
    },
  ];
  return {
    market: { id: "hk", name: "Hong Kong", currency: "HKD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: rows.length,
    rows,
  };
}

function makeCard(
  ticker: string,
  id: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  return {
    id,
    ticker,
    run_id: `run-${id}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: `${ticker} thesis backed by verified order momentum.`,
    key_catalyst: "Capacity ramp ahead of consensus",
    key_risk: "Gross margin normalization",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [
      { ticker, price: ticker.endsWith(".HK") ? 388.4 : 196.4, currency: ticker.endsWith(".HK") ? "HKD" : "USD" },
    ],
    technical_snapshot: [
      {
        ticker,
        current_price: ticker.endsWith(".HK") ? 388.4 : 196.4,
        sma_20: ticker.endsWith(".HK") ? 380 : 190,
        sma_50: ticker.endsWith(".HK") ? 374.2 : 182,
        support_level: ticker.endsWith(".HK") ? 374.2 : 184,
        resistance_level: ticker.endsWith(".HK") ? 415 : 215,
      },
    ],
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 9_000,
    llm_completion_tokens: 1_500,
    created_at: "2026-12-25T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makePerformance(): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: { calls: 4, scored: 3, pending: 1, correct: 2 },
    hit_rate: 0.67,
    directional_hit_rate: 0.67,
    wilson_low: 0.3,
    wilson_high: 0.9,
    p_value_vs_coin: 0.5,
    significant: false,
    avg_followed_return_pct: 2.0,
    median_followed_return_pct: 1.5,
    avg_excess_followed_pct: 1.1,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.5,
      momentum: 0.5,
      benchmark_avg_pct: 0.8,
    },
    brier_score: 0.2,
    information_coefficient: 0.2,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: 1.0,
    sharpe: 1.0,
    turnover: 1,
    cost_per_correct_usd: 0,
    estimated_cost_usd: 0,
    alerts: [],
    latest: {},
    calls: [],
  };
}

function makeCreatedBatch(tickers: string[]): PipelineBatchView {
  return {
    id: "batch-208",
    status: "running",
    stock_count: tickers.length,
    running_count: tickers.length,
    done_count: 0,
    failed_count: 0,
    skipped_count: 0,
    eta_seconds: 30,
    spend_usd: 0,
    preflight: {
      stocks: tickers.length,
      analysts: 1,
      runs: tickers.length,
      eta_seconds: 30,
      estimated_cost_usd: 0,
      note: "Ready",
      exempt_from_daily_quota: false,
      exempt_from_active_cap: false,
    },
    digest: [],
    failures: [],
    items: tickers.map((ticker) => ({
      ticker,
      status: "running",
      error: null,
    })),
  };
}

function setupListApiMocks(): void {
  const cards = [
    makeCard("NVDA", 20801),
    makeCard("MSFT", 20802),
    makeCard("0700.HK", 20803),
    makeCard("9988.HK", 20804),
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
  vi.mocked(api.fetchSignalCard).mockImplementation(
    async (id) => cards.find((c) => c.id === id) ?? cards[0],
  );
  vi.mocked(api.fetchAgents).mockResolvedValue([
    makeAgent({ id: 1, name: "Supply Chain Analyst" }),
  ]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    vix_level: 14.5,
    regime_note: "Steady breadth",
    indices: [],
  });
  vi.mocked(api.previewBatch).mockResolvedValue({
    stocks: 2,
    analysts: 1,
    runs: 2,
    eta_seconds: 30,
    estimated_cost_usd: 0,
    note: "Ready",
    exempt_from_daily_quota: false,
    exempt_from_active_cap: false,
  });
  vi.mocked(api.fetchBatch).mockResolvedValue(makeCreatedBatch(["NVDA", "MSFT"]));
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

function MarketSwitchButton() {
  const { setMarket } = useMarket();
  return (
    <button
      type="button"
      data-testid="test-switch-hk"
      onClick={() => setMarket("hk")}
    >
      Switch HK
    </button>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearCommuteReviewed();
  clearDisciplineHistory();
  setDeskSoundEnabled(false);
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearListCatalystCache();
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  vi.clearAllMocks();
  setupListApiMocks();
});

afterEach(() => {
  cleanup();
  setDeskSoundEnabled(false);
  clearDisciplineHistory();
  clearCommuteReviewed();
  clearTickerNotes();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. MarketSessionPulseBar Solid Opaque Session & Confirmation Pills (4 tests) ──

describe("MarketSessionPulseBar — final solid opaque surface sweep", () => {
  it("1. renders compact live HKEX session pill with solid opaque emerald Light/Dark tokens and zero bg-emerald-500/10 or dark:bg-emerald-500/12", () => {
    render(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
      </MarketProvider>,
    );

    const pill = screen.getByTestId("live-session-pulse");
    expect(pill).toHaveAttribute("data-live", "true");
    expect(pill).toHaveTextContent("HKEX LIVE");
    for (const token of PULSE_SOLID_EMERALD_TOKENS) {
      expect(pill.className).toContain(token);
    }
    expect(pill.className).not.toContain("bg-emerald-500/10");
    expect(pill.className).not.toContain("dark:bg-emerald-500/12");
  });

  it("2. renders compact US live and non-compact full-width live pills with solid opaque emerald while closed weekend stays calm slate", () => {
    const { rerender } = render(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T14:30:00Z")}
        />
      </MarketProvider>,
    );

    const usCompact = screen.getByTestId("live-session-pulse");
    expect(usCompact).toHaveAttribute("data-live", "true");
    for (const token of PULSE_SOLID_EMERALD_TOKENS) {
      expect(usCompact.className).toContain(token);
    }
    expect(usCompact.className).not.toContain("bg-emerald-500/10");
    expect(usCompact.className).not.toContain("dark:bg-emerald-500/12");

    rerender(
      <MarketProvider>
        <MarketSessionPulseBar now={new Date("2026-06-15T02:15:00Z")} />
      </MarketProvider>,
    );
    const fullLive = screen.getByTestId("live-session-pulse");
    expect(fullLive).toHaveAttribute("data-live", "true");
    expect(fullLive.className).toContain("bg-emerald-50");
    expect(fullLive.className).toContain("dark:bg-[#10261f]");
    expect(fullLive.className).toContain("dark:text-emerald-300");
    expect(fullLive.className).not.toContain("bg-emerald-500/10");

    rerender(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-13T02:00:00Z")}
        />
      </MarketProvider>,
    );
    const weekendPill = screen.getByTestId("live-session-pulse");
    expect(weekendPill).toHaveAttribute("data-live", "false");
    expect(weekendPill.className).not.toContain("bg-emerald-500/10");
  });

  it("3. flips session clock popover Copy schedule button to solid opaque emerald Copied (single <Check /> SVG, zero literal ✓) and resets after 2s", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    render(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");
    const copyBtn = within(popover).getByTestId("session-popover-copy-btn");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("text-emerald-800");
    expect(copyBtn.className).toContain("dark:bg-[#10261f]");
    expect(copyBtn.className).toContain("dark:text-emerald-300");
    expect(copyBtn.className).not.toContain("bg-emerald-500/10");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn.textContent).not.toContain("✓");

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(copyBtn).toHaveTextContent("Copy");
  });

  it("4. renders solid opaque emerald completion badge on 1-click ritual check-in inside solid opaque session clock popover", () => {
    render(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");
    expect(popover.className).toContain("bg-white");
    expect(popover.className).toContain("dark:bg-[#161e2e]");
    expect(popover.className).not.toContain(FORBIDDEN_GLASS);
    expect(popover.className).not.toContain(FORBIDDEN_BLUR);

    fireEvent.click(within(popover).getByTestId("session-popover-checkin-btn"));
    const doneBadge = within(popover).getByTestId("session-popover-checkin-done");
    expect(doneBadge.className).toContain("bg-emerald-50");
    expect(doneBadge.className).toContain("text-emerald-800");
    expect(doneBadge.className).toContain("dark:bg-[#10261f]");
    expect(doneBadge.className).toContain("dark:text-emerald-300");
    expect(doneBadge.className).not.toContain("bg-emerald-500/10");
    expect(doneBadge.textContent).not.toContain("✓");
  });
});

// ── 2. SignalEvidenceChat Solid Opaque Copy / Note / Thread / Q&A Confirmations (5 tests) ──

describe("SignalEvidenceChat — final solid opaque confirmation sweep", () => {
  it("5. flips CopyAnswerButton (chat-copy-answer-btn) to solid opaque emerald Light/Dark surface with zero bg-emerald-500/10 and print:hidden", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Blackwell rack supply expanded 22% QoQ.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const copyBtn = await screen.findByTestId("chat-copy-answer-btn");
    expect(copyBtn.className).toContain("print:hidden");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveTextContent("✓ Copied");
    expect(copyBtn.querySelector("svg")).toBeNull();
    for (const token of CHAT_SOLID_EMERALD_TOKENS) {
      expect(copyBtn.className).toContain(token);
    }
    expect(copyBtn.className).not.toContain("bg-emerald-500/10");

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(copyBtn).toHaveTextContent("Copy");
  });

  it("6. flips SaveToNoteButton (chat-save-note-btn-1) to solid opaque emerald Saved to Note (zero bg-emerald-500/10, zero literal ✓, print:hidden) on 0700.HK", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Support sits at HK$374.20 aligned with the 50d SMA.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(<SignalEvidenceChat cardId={205} ticker="0700.HK" />);
    fireEvent.click(
      screen.getByRole("button", { name: "Key HK$ support & invalidation?" }),
    );

    const saveBtn = await screen.findByTestId("chat-save-note-btn-1");
    expect(saveBtn.className).toContain("print:hidden");

    vi.useFakeTimers();
    fireEvent.click(saveBtn);

    expect(saveBtn).toHaveTextContent("Saved to Note");
    expect(saveBtn.querySelector("svg")).not.toBeNull();
    expect(saveBtn.textContent).not.toContain("✓");
    for (const token of CHAT_SOLID_EMERALD_TOKENS) {
      expect(saveBtn.className).toContain(token);
    }
    expect(saveBtn.className).not.toContain("bg-emerald-500/10");
    expect(getTickerNote("0700.HK")?.note).toContain("HK$374.20");

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(saveBtn).toHaveTextContent("Save to Note");
  });

  it("7. flips CopyThreadButton (chat-copy-thread-btn) to solid opaque emerald Copied thread (zero bg-emerald-500/10, zero literal ✓, print:hidden)", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS wafer output remains sold out through year-end.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(
      <SignalEvidenceChat cardId={101} ticker="NVDA" title="NVDA Desk" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const threadBtn = await screen.findByTestId("chat-copy-thread-btn");
    expect(threadBtn.className).toContain("print:hidden");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(threadBtn);
      await Promise.resolve();
    });

    expect(threadBtn).toHaveTextContent("Copied thread");
    expect(threadBtn.querySelector("svg")).not.toBeNull();
    expect(threadBtn.textContent).not.toContain("✓");
    for (const token of CHAT_SOLID_EMERALD_TOKENS) {
      expect(threadBtn.className).toContain(token);
    }
    expect(threadBtn.className).not.toContain("bg-emerald-500/10");

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(threadBtn).toHaveTextContent("Copy Thread");
  });

  it("8. flips CopyTranscriptButton (chat-copy-qa-btn) to solid opaque emerald Copied Q&A (zero bg-emerald-500/10, print:hidden) and reverts cleanly", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Margin guidance held steady at 74%.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithProviders(
      <SignalEvidenceChat cardId={101} ticker="NVDA" title="NVDA Desk" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const qaBtn = await screen.findByTestId("chat-copy-qa-btn");
    expect(qaBtn.className).toContain("print:hidden");

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(qaBtn);
      await Promise.resolve();
    });

    expect(qaBtn).toHaveTextContent("✓ Copied Q&A");
    expect(qaBtn.querySelector("svg")).toBeNull();
    for (const token of CHAT_SOLID_EMERALD_TOKENS) {
      expect(qaBtn.className).toContain(token);
    }
    expect(qaBtn.className).not.toContain("bg-emerald-500/10");

    act(() => {
      vi.advanceTimersByTime(2050);
    });
    expect(qaBtn).toHaveTextContent("Copy Q&A");
  });

  it("9. keeps all 4 chat confirmation pills and follow-up error recovery alert 100% solid opaque with mobile wrap and zero nested interactives", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "Supply chain bookings rose 18% YoY.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: ["What would invalidate this?"],
      })
      .mockRejectedValueOnce(new Error("Connection refused: local Ollama stopped"));

    const { container } = renderWithProviders(
      <SignalEvidenceChat cardId={101} ticker="NVDA" title="NVDA Desk" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const copyBtn = await screen.findByTestId("chat-copy-answer-btn");
    const saveBtn = screen.getByTestId("chat-save-note-btn-1");
    const threadBtn = screen.getByTestId("chat-copy-thread-btn");
    const qaBtn = screen.getByTestId("chat-copy-qa-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(saveBtn);
      fireEvent.click(threadBtn);
      fireEvent.click(qaBtn);
      await Promise.resolve();
    });

    fireEvent.click(
      screen.getByRole("button", { name: "What would invalidate this?" }),
    );
    const errorAlert = await screen.findByTestId("evidence-chat-error-recovery");

    for (const token of SOLID_ROSE_ALERT_TOKENS) {
      expect(errorAlert.className).toContain(token);
    }
    expect(
      within(errorAlert).getByTestId("evidence-chat-settings-link"),
    ).toHaveAttribute("href", "/settings");

    for (const banned of FORBIDDEN_TRANSLUCENT_TOKENS) {
      expect(container.innerHTML).not.toContain(banned);
    }
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });
});

// ── 3. ListBoard Solid Opaque Scan Error Alert & Direct /settings Recovery (6 tests) ──

describe("ListBoard — solid opaque list-scan-error-alert & /settings recovery", () => {
  it("10. renders solid opaque Rose list-scan-error-alert (role=alert) and direct non-nested Settings → link when bulk Scan all fails", async () => {
    vi.mocked(api.createBatch).mockRejectedValueOnce(
      new Error("Connection refused: local Ollama stopped on port 11434"),
    );

    renderWithProviders(<ListBoard />);

    const scanAllBtn = await screen.findByRole("button", {
      name: /Scan all \(2\)/i,
    });
    fireEvent.click(scanAllBtn);
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));

    const alert = await screen.findByTestId("list-scan-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Connection refused: local Ollama stopped on port 11434",
    );
    for (const token of LIST_SOLID_ROSE_ALERT_TOKENS) {
      expect(alert.className).toContain(token);
    }
    expect(alert.className).not.toContain("bg-red-50/90");
    expect(alert.className).not.toContain("dark:bg-red-500/10");
    expect(alert.className).not.toContain("bg-red-500/10");

    const settingsLink = within(alert).getByTestId(
      "list-scan-error-settings-link",
    );
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();
    expect(settingsLink.querySelector("button")).toBeNull();
    expect(
      alert.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  it("11. renders fallback message inside solid opaque list-scan-error-alert when bulk createBatch rejects with a non-Error value", async () => {
    vi.mocked(api.createBatch).mockRejectedValueOnce("upstream reset");

    renderWithProviders(<ListBoard />);

    const scanAllBtn = await screen.findByRole("button", {
      name: /Scan all \(2\)/i,
    });
    fireEvent.click(scanAllBtn);
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));

    const alert = await screen.findByTestId("list-scan-error-alert");
    expect(alert).toHaveTextContent("The batch did not start.");
    expect(
      within(alert).getByTestId("list-scan-error-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  it("12. renders solid opaque list-scan-error-alert + direct Settings → link when single-ticker row Scan fails", async () => {
    vi.mocked(api.triggerBoardRun).mockRejectedValueOnce(
      new Error("Local Ollama model qwen3.5:9b not running"),
    );

    renderWithProviders(<ListBoard />);

    const rowScanBtn = await screen.findByRole("button", {
      name: "Scan NVDA",
    });
    fireEvent.click(rowScanBtn);

    const alert = await screen.findByTestId("list-scan-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent(
      "Local Ollama model qwen3.5:9b not running",
    );
    for (const token of LIST_SOLID_ROSE_ALERT_TOKENS) {
      expect(alert.className).toContain(token);
    }
    expect(
      within(alert).getByTestId("list-scan-error-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  it("13. clears list-scan-error-alert cleanly when a subsequent retry scan succeeds", async () => {
    vi.mocked(api.createBatch)
      .mockRejectedValueOnce(new Error("Ollama stopped"))
      .mockResolvedValueOnce(makeCreatedBatch(["NVDA", "MSFT"]));

    renderWithProviders(<ListBoard />);

    const scanAllBtn = await screen.findByRole("button", {
      name: /Scan all \(2\)/i,
    });
    fireEvent.click(scanAllBtn);
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));

    expect(
      await screen.findByTestId("list-scan-error-alert"),
    ).toHaveTextContent("Ollama stopped");

    // Retry scan now succeeds -> alert disappears cleanly
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));
    await waitFor(() => {
      expect(
        screen.queryByTestId("list-scan-error-alert"),
      ).not.toBeInTheDocument();
    });
  });

  it("14. preserves HKEX (0700.HK / 9988.HK) bulk scan error recovery with solid opaque Rose alert and Settings → link", async () => {
    vi.mocked(api.createBatch).mockRejectedValueOnce(
      new Error("HKEX scan halted: Ollama daemon offline"),
    );

    renderWithProviders(
      <>
        <MarketSwitchButton />
        <ListBoard />
      </>,
    );

    await screen.findByRole("button", { name: /Scan all \(2\)/i });
    fireEvent.click(screen.getByTestId("test-switch-hk"));

    await screen.findByRole("button", { name: "Scan 0700.HK" });
    fireEvent.click(screen.getByRole("button", { name: /Scan all \(2\)/i }));
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));

    const alert = await screen.findByTestId("list-scan-error-alert");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("HKEX scan halted: Ollama daemon offline");
    for (const token of LIST_SOLID_ROSE_ALERT_TOKENS) {
      expect(alert.className).toContain(token);
    }
    expect(alert.className).not.toContain("bg-red-50/90");
    expect(
      within(alert).getByTestId("list-scan-error-settings-link"),
    ).toHaveAttribute("href", "/settings");
  });

  it("15. enforces mobile 390×844 wrap classes and al-print-hide print:hidden on list-scan-error-alert and Settings → link", async () => {
    vi.mocked(api.createBatch).mockRejectedValueOnce(
      new Error(
        "ECONNREFUSED https://very-long-local-ollama-gateway-host.internal:11434/api/chat/completions",
      ),
    );

    renderWithProviders(<ListBoard />);

    const scanAllBtn = await screen.findByRole("button", {
      name: /Scan all \(2\)/i,
    });
    fireEvent.click(scanAllBtn);
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));

    const alert = await screen.findByTestId("list-scan-error-alert");
    expect(alert.className).toContain("al-print-hide");
    expect(alert.className).toContain("print:hidden");
    expect(alert.className).toContain("flex");
    expect(alert.className).toContain("min-w-0");
    expect(alert.className).toContain("max-w-full");
    expect(alert.className).toContain("flex-wrap");
    expect(alert.className).toContain("items-center");
    expect(alert.className).toContain("justify-between");
    expect(alert.className).toContain("gap-2");

    const messageEl = alert.querySelector("span");
    expect(messageEl).not.toBeNull();
    expect(messageEl?.className).toContain("min-w-0");
    expect(messageEl?.className).toContain("break-words");

    const settingsLink = within(alert).getByTestId(
      "list-scan-error-settings-link",
    );
    expect(settingsLink.className).toContain("al-print-hide");
    expect(settingsLink.className).toContain("print:hidden");
    expect(settingsLink.className).toContain("shrink-0");
    expect(settingsLink.className).toContain("whitespace-nowrap");
    expect(alert.textContent).not.toContain("✓");
  });
});

// ── 4. Combined Cross-Component DOM & Static Source Guards (5 tests) ──

describe("Combined DOM & static source guardrails across MarketSessionPulseBar, SignalEvidenceChat & ListBoard", () => {
  it("16. enforces ZERO translucent bg-(red|rose|amber|emerald)-500/(10|12|15) or bg-red-50/90 in all 3 component sources and rendered DOMs", async () => {
    const translucentRe =
      /\b(?:dark:)?bg-(?:red|rose|amber|emerald)-500\/(?:10|12|15)\b/;
    for (const relPath of COMPONENT_PATHS) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      for (const banned of FORBIDDEN_TRANSLUCENT_TOKENS) {
        expect(code).not.toContain(banned);
      }
      expect(code).not.toMatch(translucentRe);
    }

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Verified Blackwell demand acceleration.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });
    vi.mocked(api.createBatch).mockRejectedValueOnce(
      new Error("Local Ollama offline"),
    );

    const { container } = renderWithProviders(
      <div>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
        <SignalEvidenceChat cardId={101} ticker="NVDA" title="NVDA Desk" />
        <ListBoard />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    const copyAnswer = await screen.findByTestId("chat-copy-answer-btn");
    await act(async () => {
      fireEvent.click(copyAnswer);
      fireEvent.click(screen.getByTestId("chat-save-note-btn-1"));
      fireEvent.click(screen.getByTestId("chat-copy-thread-btn"));
      fireEvent.click(screen.getByTestId("chat-copy-qa-btn"));
      await Promise.resolve();
    });

    fireEvent.click(
      await screen.findByRole("button", { name: /Scan all \(2\)/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));
    await screen.findByTestId("list-scan-error-alert");

    for (const banned of FORBIDDEN_TRANSLUCENT_TOKENS) {
      expect(container.innerHTML).not.toContain(banned);
    }
    expect(container.innerHTML).not.toMatch(translucentRe);
  });

  it("17. enforces 100% ZERO .al-glass and ZERO backdrop-blur across all 3 component sources and rendered DOMs (including popover portal)", async () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    for (const relPath of COMPONENT_PATHS) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code).not.toMatch(glassRe);
      expect(code).not.toMatch(blurRe);
    }

    vi.mocked(api.createBatch).mockRejectedValueOnce(
      new Error("Local Ollama offline"),
    );

    const { container } = renderWithProviders(
      <div>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
        <SignalEvidenceChat cardId={101} ticker="NVDA" title="NVDA Desk" />
        <ListBoard />
      </div>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");
    fireEvent.click(
      await screen.findByRole("button", { name: /Scan all \(2\)/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));
    await screen.findByTestId("list-scan-error-alert");

    expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
    expect(popover.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
    expect(container.innerHTML).not.toMatch(glassRe);
    expect(container.innerHTML).not.toMatch(blurRe);
    expect(popover.outerHTML).not.toMatch(glassRe);
    expect(popover.outerHTML).not.toMatch(blurRe);
  });

  it("18. enforces ZERO nested interactive controls (a button, button a, a a, button button) across all 3 rendered components and portal popover", async () => {
    vi.mocked(api.createBatch).mockRejectedValueOnce(
      new Error("Local Ollama offline"),
    );

    const { container } = renderWithProviders(
      <div>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
        <SignalEvidenceChat cardId={101} ticker="NVDA" title="NVDA Desk" />
        <ListBoard />
      </div>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");
    fireEvent.click(
      await screen.findByRole("button", { name: /Scan all \(2\)/i }),
    );
    fireEvent.click(screen.getByRole("button", { name: /Start scan/i }));
    await screen.findByTestId("list-scan-error-alert");

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
    expect(
      popover.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });

  it("19. enforces ZERO synchronous setState calls inside useEffect across MarketSessionPulseBar.tsx, SignalEvidenceChat.tsx, and ListBoard.tsx", () => {
    for (const relPath of COMPONENT_PATHS) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      const effectBodies = extractUseEffectBodies(code);
      expect(effectBodies.length).toBeGreaterThanOrEqual(1);
      for (const body of effectBodies) {
        const syncBody = stripNestedCallbackBodies(body);
        expect(syncBody).not.toMatch(
          /\bset(?!Interval\b|Timeout\b)[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });

  it("20. enforces ZERO duplicate checkmarks (no ✓✓ and no <svg>+literal ✓ pairing in any button) and ZERO private paths/handles across all 3 files", async () => {
    const doubleCheck = ["✓", "✓"].join("");

    for (const relPath of COMPONENT_PATHS) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(raw).not.toContain(doubleCheck);
    }

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Order book rose sequentially.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { container } = renderWithProviders(
      <div>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
        <SignalEvidenceChat cardId={101} ticker="NVDA" title="NVDA Desk" />
      </div>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    const copyAnswer = await screen.findByTestId("chat-copy-answer-btn");

    await act(async () => {
      fireEvent.click(within(popover).getByTestId("session-popover-copy-btn"));
      fireEvent.click(copyAnswer);
      fireEvent.click(screen.getByTestId("chat-save-note-btn-1"));
      fireEvent.click(screen.getByTestId("chat-copy-thread-btn"));
      fireEvent.click(screen.getByTestId("chat-copy-qa-btn"));
      await Promise.resolve();
    });

    const buttons = [
      ...Array.from(container.querySelectorAll("button")),
      ...Array.from(popover.querySelectorAll("button")),
    ];
    for (const btn of buttons) {
      const text = btn.textContent ?? "";
      expect(text).not.toContain(doubleCheck);
      if (btn.querySelector("svg") !== null) {
        expect(text).not.toContain("✓");
      }
    }
  });
});
