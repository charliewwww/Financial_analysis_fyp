/**
 * Unit tests for Cycle 12C / Cycle 13A:
 * - HouseVerdictInspectDrawer: fetches read-only fetchStoredChiefVerdict("NVDA", 42)
 *   (NEVER mutating fetchChiefVerdict), displays historical BUY action, realized
 *   outcome HIT +4.30% (vs SPY +2.15%), conviction 4/5, agreement pill, Deciding
 *   Factor banner, Weighted Synthesis, 4-desk votes (both analysts[] hydrated from
 *   analyst_snapshot and direct analyst_snapshot payloads), Dissent & Risk Assessment,
 *   3-Horizon S/M/L house stances, HKEX bilingual subtitle support, graceful fallback
 *   preserving outcomeContext + Open Decision Desk link, Ask Chat event dispatch, and
 *   Escape close.
 * - PerformancePage: Calls table renders distinct Inspect button on source: "house" rows
 *   (aria-label="Inspect {ticker} house verdict") and opens HouseVerdictInspectDrawer
 *   bound to call.verdict_id inline without clearing active cross-filters.
 * - AccuracyPage: House Call track record rows render Inspect button opening
 *   HouseVerdictInspectDrawer bound to record.id inline with realized outcome context.
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  isTickerPinned,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type {
  AccuracyStats,
  ChiefVerdict,
  ChiefVerdictAccuracy,
} from "@/types/api";
import type { PerformanceCall, PerformanceReport } from "@/lib/api";

let mockedPathname = "/performance";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  fetchAblation: vi.fn(),
  fetchAccuracyStats: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  fetchChiefVerdictAccuracy: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchReport: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchStoredChiefVerdict: vi.fn(),
  resolveOutcomes: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  buildHouseVerdictAuditMarkdown,
  buildHouseVerdictNoteSummary,
  HouseVerdictInspectDrawer,
} from "@/components/HouseVerdictInspectDrawer";
import PerformancePage from "@/app/performance/page";
import AccuracyPage from "@/app/accuracy/page";

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

type VerdictPayload = ChiefVerdict & {
  analyst_snapshot?: Array<{
    agent_name: string;
    signal: string;
    conviction: number;
  }>;
};

function makeChiefVerdict(
  overrides: Partial<VerdictPayload> = {},
): VerdictPayload {
  return {
    ticker: "NVDA",
    action: "BUY",
    conviction: 4,
    deciding_reason:
      "Hyperscaler GB200 rack demand and TSMC CoWoS-L expansion outweigh near-term export noise [SOURCE: 10-K].",
    summary:
      "Three of four desks align constructively on data center compute momentum while risk flags remain bounded within guidance.",
    agreement: "mixed",
    dissent:
      "Risk Analyst flags potential sovereign export licensing slippage in Q4.",
    risk_assessment:
      "Downside tail risk is capped by multi-quarter hyperscaler backlog visibility (~20% probability of a 5d drawdown >5%).",
    analysts: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "CoWoS-L packaging ramp accelerates into Q4.",
      },
      {
        agent_id: 2,
        agent_name: "Momentum Analyst",
        signal: "BULLISH",
        conviction: 4,
        one_line: "Relative strength leads semiconductors on strong volume.",
      },
      {
        agent_id: 3,
        agent_name: "Value Analyst",
        signal: "NEUTRAL",
        conviction: 3,
        one_line: "Forward multiple reflects near-term beat-and-raise.",
      },
      {
        agent_id: 4,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 2,
        one_line: "Export licensing review remains an overhang.",
      },
    ],
    generated_at: "2026-12-11T10:30:00Z",
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Positive 5d earnings revision momentum into rack ramp.",
        window: "5d",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Blackwell deliveries expand gross profit dollars over 1–3m.",
        window: "1–3m",
      },
      long: {
        stance: "HOLD",
        conviction: 3,
        why: "Custom ASIC competition moderates out-year multiple expansion.",
        window: "6–12m",
      },
    },
    ...overrides,
  };
}

function makePerformanceReport(
  overrides: Partial<PerformanceReport> = {},
): PerformanceReport {
  const calls: PerformanceCall[] = [
    {
      id: 101,
      source: "analyst",
      ticker: "NVDA",
      agent_name: "Supply Chain Analyst",
      direction: "BULLISH",
      conviction: 4,
      change_pct: 3.1,
      excess_return_pct: 1.4,
      correct: true,
      created_at: "2026-12-12",
      signal_card_id: 501,
      market: "us",
    },
    {
      id: 201,
      source: "house",
      ticker: "NVDA",
      agent_name: null,
      direction: "BUY",
      conviction: 4,
      change_pct: 4.3,
      excess_return_pct: 2.15,
      correct: true,
      created_at: "2026-12-12",
      signal_card_id: null,
      verdict_id: 201,
      market: "us",
    },
    {
      id: 202,
      source: "house",
      ticker: "MSFT",
      agent_name: null,
      direction: "HOLD",
      conviction: 3,
      change_pct: null,
      excess_return_pct: null,
      correct: null,
      created_at: "2026-12-14",
      signal_card_id: null,
      verdict_id: 202,
      market: "us",
    },
  ];

  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: calls.length,
      scored: 2,
      pending: 1,
      correct: 2,
      directional_scored: 2,
      directional_correct: 2,
      neutral_scored: 0,
      neutral_correct: 0,
      abstained: 0,
    },
    hit_rate: 1.0,
    directional_hit_rate: 1.0,
    wilson_low: 0.34,
    wilson_high: 1.0,
    p_value_vs_coin: 0.5,
    significant: false,
    avg_followed_return_pct: 3.7,
    median_followed_return_pct: 3.7,
    avg_excess_followed_pct: 1.78,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.6,
      momentum: 0.55,
      benchmark_avg_pct: 1.2,
    },
    brier_score: 0.18,
    information_coefficient: 0.32,
    calibration: [],
    by_agent: [{ key: "Supply Chain Analyst", n: 1, correct: 1, hit_rate: 1.0 }],
    by_source: [
      { key: "analyst", n: 1, correct: 1, hit_rate: 1.0 },
      { key: "house", n: 1, correct: 1, hit_rate: 1.0 },
    ],
    by_market: [{ key: "us", n: 2, correct: 2, hit_rate: 1.0 }],
    equity_curve: [
      { date: null, equity: 1.0 },
      { date: "2026-12-12", equity: 1.043 },
    ],
    max_drawdown_pct: 0.0,
    sharpe: 1.8,
    turnover: 2,
    cost_per_correct_usd: 0.012,
    estimated_cost_usd: 0.024,
    alerts: [],
    latest: {},
    calls,
    ...overrides,
  };
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();
  document.body.style.overflow = "";
  mockedPathname = "/performance";
  globalThis.fetch = vi
    .fn()
    .mockResolvedValue({ ok: false }) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  clearTickerNotes();
  clearPinnedTickers();
  clearPortfolioState();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  document.body.style.overflow = "";
  globalThis.fetch = originalFetch;
});

// ── 1. HouseVerdictInspectDrawer ─────────────────────────────────────────────

describe("HouseVerdictInspectDrawer", () => {
  it("fetches read-only fetchStoredChiefVerdict('NVDA', 42) (NOT fetchChiefVerdict), displays historical BUY action, HIT +4.30%, deciding reason, weighted synthesis, 4-desk votes, dissent/risk, 3-horizon stances, dispatches openEvidenceChat, and closes on Escape", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );
    const onClose = vi.fn();

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={onClose}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          action: "BUY",
          conviction: 4,
          returnPct: 4.3,
          benchmarkTicker: "SPY",
          excessPct: 2.15,
          createdAt: "2026-12-11",
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.body.style.overflow).toBe("hidden");

    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("NVDA", 42);
    });
    expect(api.fetchChiefVerdict).not.toHaveBeenCalled();

    // Header: HOUSE VERDICT eyebrow + NVDA NVIDIA subtitle
    expect(within(dialog).getByText("HOUSE VERDICT")).toBeInTheDocument();
    expect(within(dialog).getByText("NVDA")).toBeInTheDocument();
    expect(within(dialog).getByText("NVIDIA")).toBeInTheDocument();

    // Action pill (BUY green), Agreement pill (mixed), Realized Outcome (HIT +4.30% vs SPY +2.15%), Conviction 4/5
    const actionPill = await within(dialog).findByTestId(
      "house-verdict-action-pill",
    );
    expect(actionPill).toHaveTextContent("BUY");
    expect(actionPill).toHaveAttribute("data-variant", "green");

    expect(
      within(dialog).getByTestId("house-verdict-agreement-pill"),
    ).toHaveTextContent("mixed");

    const outcomeRibbon = within(dialog).getByTestId(
      "house-verdict-outcome-ribbon",
    );
    expect(outcomeRibbon).toHaveTextContent("HIT +4.30%");
    expect(outcomeRibbon).toHaveTextContent("vs SPY +2.15%");

    expect(
      within(dialog).getByRole("meter", { name: /Conviction 4 of 5/i }),
    ).toBeInTheDocument();

    // Deciding Factor banner (citation tags stripped) & Weighted Synthesis
    expect(
      within(dialog).getByText(
        "Hyperscaler GB200 rack demand and TSMC CoWoS-L expansion outweigh near-term export noise.",
      ),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Three of four desks align constructively on data center compute momentum while risk flags remain bounded within guidance.",
      ),
    ).toBeInTheDocument();

    // 4-Desk Vote Snapshot grid (all 4 desks + stances + X/5 conviction)
    const snapshot = within(dialog).getByTestId(
      "house-verdict-analyst-snapshot",
    );
    expect(within(snapshot).getByText("4 desks")).toBeInTheDocument();
    expect(within(snapshot).getByText("Supply Chain Analyst")).toBeInTheDocument();
    expect(within(snapshot).getByText("Momentum Analyst")).toBeInTheDocument();
    expect(within(snapshot).getByText("Value Analyst")).toBeInTheDocument();
    expect(within(snapshot).getByText("Risk Analyst")).toBeInTheDocument();
    expect(within(snapshot).getByText("5/5")).toBeInTheDocument();
    expect(within(snapshot).getByText("4/5")).toBeInTheDocument();
    expect(within(snapshot).getByText("3/5")).toBeInTheDocument();
    expect(within(snapshot).getByText("2/5")).toBeInTheDocument();
    expect(within(snapshot).getAllByText("BULLISH")).toHaveLength(2);
    expect(within(snapshot).getByText("NEUTRAL")).toBeInTheDocument();
    expect(within(snapshot).getByText("BEARISH")).toBeInTheDocument();

    // Dissent & Risk Assessment
    const dissentRisk = within(dialog).getByTestId("house-verdict-dissent-risk");
    expect(dissentRisk).toHaveTextContent(
      "Risk Analyst flags potential sovereign export licensing slippage in Q4.",
    );
    expect(dissentRisk).toHaveTextContent(
      "Downside tail risk is capped by multi-quarter hyperscaler backlog visibility",
    );

    // 3-Horizon S/M/L House Stances
    const horizons = within(dialog).getByTestId("house-verdict-horizons");
    expect(horizons).toHaveTextContent(
      "Positive 5d earnings revision momentum into rack ramp.",
    );
    expect(horizons).toHaveTextContent(
      "Blackwell deliveries expand gross profit dollars over 1–3m.",
    );
    expect(horizons).toHaveTextContent(
      "Custom ASIC competition moderates out-year multiple expansion.",
    );

    // Ask Chat dispatches OPEN_EVIDENCE_CHAT_EVENT with { ticker: "NVDA" }
    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(dialog).getByRole("button", { name: /Ask Chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock.calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(evt.detail).toEqual({ ticker: "NVDA" });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }

    // Primary warm-gold Open Decision Desk link
    const deskLink = within(dialog).getByRole("link", {
      name: /Open Decision Desk/i,
    });
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");

    // Pressing Escape calls onClose
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("supports stored latest lookup without verdictId, backend analysts[] array, and HKEX bilingual subtitle (0700.HK Tencent 騰訊)", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue({
      ticker: "0700.HK",
      action: "HOLD",
      conviction: 3,
      deciding_reason: "Gaming recovery offsets macro ad spend softness.",
      summary: "Balanced bench across four Hong Kong specialist lenses.",
      agreement: "aligned",
      dissent: "",
      risk_assessment: "Watch China regulatory announcements.",
      analysts: [
        {
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          signal: "BULLISH",
          conviction: 4,
          one_line: "WeChat mini-games monetization holds up.",
        },
        {
          agent_id: 4,
          agent_name: "Risk Analyst",
          signal: "NEUTRAL",
          conviction: 3,
          one_line: "FX headwinds remain manageable.",
        },
      ],
      generated_at: "2026-12-14T08:00:00Z",
    });

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="0700.HK"
        onClose={vi.fn()}
        outcomeContext={{
          label: "PENDING",
          variant: "gray",
          benchmarkTicker: "^HSI",
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("0700.HK", null);
    });
    expect(api.fetchChiefVerdict).not.toHaveBeenCalled();
    expect(within(dialog).getByText("0700.HK")).toBeInTheDocument();
    expect(within(dialog).getByText("Tencent 騰訊")).toBeInTheDocument();

    const actionPill = await within(dialog).findByTestId(
      "house-verdict-action-pill",
    );
    expect(actionPill).toHaveTextContent("HOLD");
    expect(actionPill).toHaveAttribute("data-variant", "amber");

    const snapshot = within(dialog).getByTestId(
      "house-verdict-analyst-snapshot",
    );
    expect(within(snapshot).getByText("Supply Chain Analyst")).toBeInTheDocument();
    expect(within(snapshot).getByText("Risk Analyst")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
  });

  it("renders a graceful fallback keeping outcomeContext and Open Decision Desk link when fetchStoredChiefVerdict fails", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockRejectedValue(
      new Error("No stored house verdict found for 'MSFT'."),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="MSFT"
        verdictId={77}
        onClose={vi.fn()}
        outcomeContext={{
          label: "MISS",
          variant: "red",
          action: "SELL",
          conviction: 3,
          returnPct: -2.25,
          benchmarkTicker: "SPY",
          excessPct: -3.1,
          createdAt: "2026-12-10",
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("MSFT", 77);
    });
    expect(api.fetchChiefVerdict).not.toHaveBeenCalled();
    const fallback = await within(dialog).findByTestId("house-verdict-fallback");
    expect(fallback).toHaveTextContent("No latest House Verdict available for MSFT");
    expect(
      within(fallback).getByTestId("house-verdict-outcome-ribbon"),
    ).toHaveTextContent("MISS -2.25%");
    expect(
      within(fallback).getByTestId("house-verdict-outcome-ribbon"),
    ).toHaveTextContent("vs SPY -3.10%");
    expect(within(fallback).getByText("SELL")).toBeInTheDocument();

    expect(
      within(dialog).getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(
      within(dialog).getByTestId("house-verdict-copy-btn"),
    ).toBeDisabled();
    expect(
      within(dialog).getByTestId("house-verdict-save-note-btn"),
    ).toBeDisabled();
  });

  it("buildHouseVerdictAuditMarkdown builds structured audit brief with stripped citations, outcome excess, 4-desk votes, dissent/risk, horizons, and omits empty optional sections", () => {
    const fullMd = buildHouseVerdictAuditMarkdown(
      makeChiefVerdict(),
      {
        label: "HIT",
        variant: "green",
        returnPct: 8.4,
        benchmarkTicker: "SPY",
        excessPct: 5.1,
      },
      "NVDA",
    );

    expect(fullMd).toContain("# NVDA — House Verdict Audit (BUY · 4/5)");
    expect(fullMd).toContain("**Agreement:** mixed");
    expect(fullMd).toContain("Outcome: HIT +8.40% (Excess +5.10% vs SPY)");
    expect(fullMd).toContain("## Deciding Factor");
    expect(fullMd).toContain(
      "Hyperscaler GB200 rack demand and TSMC CoWoS-L expansion outweigh near-term export noise.",
    );
    expect(fullMd).not.toContain("[SOURCE:");
    expect(fullMd).toContain("## Weighted Synthesis");
    expect(fullMd).toContain("## 4-Desk Vote Snapshot");
    expect(fullMd).toContain(
      "- **Supply Chain Analyst** — BULLISH (5/5): CoWoS-L packaging ramp accelerates into Q4.",
    );
    expect(fullMd).toContain("## Dissent & Risk Assessment");
    expect(fullMd).toContain("**Strongest Dissent:**");
    expect(fullMd).toContain("**Risk Assessment:**");
    expect(fullMd).toContain("## 3-Horizon House Stances");
    expect(fullMd).toContain("- **S (5d):**");
    expect(fullMd).toContain("- **M (1–3m):**");
    expect(fullMd).toContain("- **L (6–12m):**");

    const pendingMinimal = buildHouseVerdictAuditMarkdown(
      makeChiefVerdict({
        ticker: "0700.HK",
        action: "HOLD",
        conviction: 3,
        summary: "",
        dissent: "",
        risk_assessment: "",
        horizons: undefined,
      }),
      {
        label: "PENDING",
        variant: "gray",
      },
      "0700.HK",
    );
    expect(pendingMinimal).toContain("# 0700.HK — House Verdict Audit (HOLD · 3/5)");
    expect(pendingMinimal).toContain("Outcome: PENDING");
    expect(pendingMinimal).not.toContain("## Weighted Synthesis");
    expect(pendingMinimal).not.toContain("## Dissent & Risk Assessment");
    expect(pendingMinimal).not.toContain("## 3-Horizon House Stances");
  });

  it("buildHouseVerdictNoteSummary strips citations, includes outcome badge, and strictly truncates to 200 chars with ellipsis", () => {
    const shortNote = buildHouseVerdictNoteSummary(makeChiefVerdict(), {
      label: "HIT",
      variant: "green",
      returnPct: 8.4,
    });
    expect(shortNote).toBe(
      "[House Call · BUY · 4/5 · HIT +8.40%] Hyperscaler GB200 rack demand and TSMC CoWoS-L expansion outweigh near-term export noise.",
    );
    expect(shortNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(shortNote).not.toContain("[SOURCE:");

    const longReason =
      "Multi-quarter cloud capital expenditure acceleration across North America and Asia-Pacific sustains high-margin rack shipment visibility well beyond street consensus estimates while supply bottlenecks ease across advanced packaging lines [SOURCE: 10-K].";
    const truncated = buildHouseVerdictNoteSummary(
      makeChiefVerdict({ deciding_reason: longReason }),
      {
        label: "HIT",
        variant: "green",
        returnPct: 8.4,
      },
    );
    expect(truncated.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(truncated.endsWith("…")).toBe(true);
    expect(truncated).not.toContain("\n");

    const fallbackSummaryNote = buildHouseVerdictNoteSummary(
      makeChiefVerdict({ deciding_reason: "   " }),
      null,
    );
    expect(fallbackSummaryNote).toContain("[House Call · BUY · 4/5]");
    expect(fallbackSummaryNote).toContain(
      "Three of four desks align constructively",
    );
  });

  it("copies structured House Verdict audit via Copy Audit button with sound, zero duplicate checkmarks, zero al-glass, 1800ms reset, and unmount clearTimeout cleanup", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { unmount } = renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 8.4,
          benchmarkTicker: "SPY",
          excessPct: 5.1,
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    // Solid editorial surfaces only — zero .al-glass tokens
    expect(dialog.querySelector(".al-glass")).toBeNull();

    const copyBtn = within(dialog).getByTestId("house-verdict-copy-btn");
    expect(copyBtn).toBeEnabled();
    expect(copyBtn).toHaveTextContent("Copy Audit");

    try {
      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const copiedText = writeText.mock.calls[0][0] as string;
      expect(copiedText).toContain("# NVDA — House Verdict Audit (BUY · 4/5)");
      expect(copiedText).toContain(
        "Outcome: HIT +8.40% (Excess +5.10% vs SPY)",
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn).toHaveAttribute("data-copied", "true");

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(copyBtn).toHaveTextContent("Copy Audit");
      expect(copyBtn).toHaveAttribute("data-copied", "false");

      // Trigger again and unmount before timer elapses -> clearTimeout cleans up
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copied");

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves HKEX 0700.HK House Verdict summary to ticker-notes-store via Save to Note with sound, zero duplicate checkmarks, and unmount clearTimeout cleanup", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({
        ticker: "0700.HK",
        action: "BUY",
        conviction: 4,
        deciding_reason:
          "WeChat mini-games and AI ad targeting lift gross margin [SOURCE: HKEX 10-Q].",
      }),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const { unmount } = renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="0700.HK"
        verdictId={88}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 5.25,
          benchmarkTicker: "^HSI",
          excessPct: 3.1,
        }}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    const saveBtn = within(dialog).getByTestId("house-verdict-save-note-btn");
    expect(saveBtn).toBeEnabled();
    expect(saveBtn).toHaveTextContent("Save to Note");

    try {
      vi.useFakeTimers();
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      act(() => {
        fireEvent.click(saveBtn);
      });

      const stored = getTickerNote("0700.HK");
      expect(stored).not.toBeNull();
      expect(stored?.ticker).toBe("0700.HK");
      expect(stored?.note).toBe(
        "[House Call · BUY · 4/5 · HIT +5.25%] WeChat mini-games and AI ad targeting lift gross margin.",
      );
      expect(stored!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveTextContent("Saved");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn).toHaveAttribute("data-saved", "true");

      act(() => {
        vi.advanceTimersByTime(1800);
      });
      expect(saveBtn).toHaveTextContent("Save to Note");

      act(() => {
        fireEvent.click(saveBtn);
      });
      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("toggles US ticker Pin ↔ Pinned via house-verdict-pin-btn with aria-pressed, brushed-gold active classes, zero duplicate checkmarks, and playDeskSound('tick')", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    const pinBtn = within(dialog).getByTestId("house-verdict-pin-btn");
    expect(pinBtn).toBeEnabled();
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
    expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").not.toContain(
      "fill-current",
    );
    expect(isTickerPinned("NVDA")).toBe(false);

    fireEvent.click(pinBtn);

    expect(isTickerPinned("NVDA")).toBe(true);
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn.textContent).not.toContain("✓");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
    expect(pinBtn.querySelector("svg")?.getAttribute("class") ?? "").toContain(
      "fill-current",
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");

    fireEvent.click(pinBtn);

    expect(isTickerPinned("NVDA")).toBe(false);
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
    expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
  });

  it("normalizes HKEX .HK ticker when pinning from house-verdict-pin-btn", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({ ticker: "0700.HK" }),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker=" 0700.hk "
        verdictId={88}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    const pinBtn = within(dialog).getByTestId("house-verdict-pin-btn");
    fireEvent.click(pinBtn);

    expect(readPinnedTickers()).toEqual(["0700.HK"]);
    expect(isTickerPinned("0700.HK")).toBe(true);
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("syncs house-verdict-pin-btn live when pinned-tickers-store updates externally", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    const pinBtn = within(dialog).getByTestId("house-verdict-pin-btn");
    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");

    act(() => {
      togglePinnedTicker("nvda");
    });

    expect(pinBtn).toHaveTextContent("Pinned");
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("data-pinned", "true");

    act(() => {
      togglePinnedTicker("NVDA");
    });

    expect(pinBtn).toHaveTextContent("Pin");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveAttribute("data-pinned", "false");
  });

  it("disables house-verdict-pin-btn and hides house-verdict-compare-link when stored verdict fails to load", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
    });
    vi.mocked(api.fetchStoredChiefVerdict).mockRejectedValue(
      new Error("No stored house verdict found."),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="MSFT"
        verdictId={77}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-fallback");

    expect(
      within(dialog).getByTestId("house-verdict-pin-btn"),
    ).toBeDisabled();
    expect(
      within(dialog).queryByTestId("house-verdict-compare-link"),
    ).toBeNull();
  });

  it("hides house-verdict-compare-link when user has 0 personal peers", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    expect(
      within(dialog).queryByTestId("house-verdict-compare-link"),
    ).toBeNull();
  });

  it("hides house-verdict-compare-link when only normalizedTicker is held or pinned (no self-compare)", async () => {
    upsertPortfolioHolding({
      ticker: "nvda",
      shares: 15,
      avgCost: 136.5,
    });
    togglePinnedTicker("nvda");
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    expect(
      within(dialog).queryByTestId("house-verdict-compare-link"),
    ).toBeNull();
    expect(
      within(dialog).getByTestId("house-verdict-pin-btn"),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("prioritizes held portfolio peer over pinned peer, skips self-holding, and builds exact /tickers?ticker=NVDA&compare=0700.HK URL", async () => {
    upsertPortfolioHolding({
      ticker: "nvda",
      shares: 15,
      avgCost: 136.5,
    });
    upsertPortfolioHolding({
      ticker: "0700.hk",
      shares: 200,
      avgCost: 352,
    });
    togglePinnedTicker("MSFT");
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    const compareLink = within(dialog).getByTestId("house-verdict-compare-link");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );
    expect(compareLink.className).toContain("al-chip-btn");
    expect(compareLink.className).toContain("max-w-full");
    expect(compareLink.className).toContain("whitespace-nowrap");
  });

  it("falls back to pinned peer when no distinct portfolio holding exists, plays tick sound, and calls onClose on click", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 140,
    });
    togglePinnedTicker("0700.hk");
    togglePinnedTicker("NVDA");
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const onClose = vi.fn();

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={onClose}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    const compareLink = within(dialog).getByTestId("house-verdict-compare-link");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );

    fireEvent.click(compareLink);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("enforces zero .al-glass, zero backdrop-blur across backdrop and drawer, and mobile-safe flex-wrap footer", async () => {
    togglePinnedTicker("0700.HK");
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={42}
        onClose={vi.fn()}
      />,
    );

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await within(dialog).findByTestId("house-verdict-action-pill");

    const backdrop = dialog.parentElement as HTMLElement;
    expect(backdrop).not.toBeNull();
    expect(backdrop.className).not.toContain("al-glass");
    expect(backdrop.querySelector(".al-glass")).toBeNull();
    expect(backdrop.outerHTML).not.toMatch(/backdrop-blur/);

    const footer = within(dialog).getByTestId("house-verdict-footer");
    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(footer.className).toContain("flex-wrap");

    const pinBtn = within(footer).getByTestId("house-verdict-pin-btn");
    const compareLink = within(footer).getByTestId("house-verdict-compare-link");
    expect(pinBtn.className).toContain("max-w-full");
    expect(pinBtn.className).toContain("whitespace-nowrap");
    expect(compareLink.className).toContain("max-w-full");
    expect(compareLink.className).toContain("whitespace-nowrap");
  });
});

// ── 2. PerformancePage House Call Inspect Integration ────────────────────────

describe("PerformancePage House call Inspect button", () => {
  it("renders Inspect button on source: 'house' rows (distinct from specialist rows) and opens HouseVerdictInspectDrawer bound to call.verdict_id without clearing active cross-filters", async () => {
    mockedPathname = "/performance";
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformanceReport());
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(<PerformancePage />);

    // Expand Deep Analytics drawer and apply an active ticker cross-filter (NVDA) first
    fireEvent.click(await screen.findByTestId("perf-deep-analytics-toggle"));
    const attrSection = await screen.findByTestId("ticker-attribution-section");
    const nvdaAttrRow = within(attrSection).getByTestId(
      "ticker-attribution-row-NVDA",
    );
    fireEvent.click(within(nvdaAttrRow).getByRole("button"));

    expect(screen.getByTestId("active-filter-chip-ticker")).toHaveTextContent(
      "NVDA",
    );

    // Calls section shows BOTH the specialist NVDA call Inspect button and the House NVDA Inspect button
    const callsSection = screen.getByTestId("scored-calls-section");
    const specialistBtn = within(callsSection).getByRole("button", {
      name: "Inspect NVDA call",
    });
    const houseBtn = within(callsSection).getByRole("button", {
      name: "Inspect NVDA house verdict",
    });
    expect(specialistBtn).toBeInTheDocument();
    expect(houseBtn).toBeInTheDocument();

    // Click Inspect on the House call row
    fireEvent.click(houseBtn);

    // HouseVerdictInspectDrawer opens inline bound to verdict_id 201 & HIT +4.30% outcome
    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("NVDA", 201);
    });
    expect(api.fetchChiefVerdict).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByTestId("house-verdict-action-pill"),
    ).toHaveTextContent("BUY");
    expect(
      within(dialog).getByTestId("house-verdict-outcome-ribbon"),
    ).toHaveTextContent("HIT +4.30%");
    expect(
      within(dialog).getByTestId("house-verdict-outcome-ribbon"),
    ).toHaveTextContent("vs SPY +2.15%");

    // Active ticker cross-filter remains intact while drawer is open and after Escape closes it
    expect(screen.getByTestId("active-filter-chip-ticker")).toHaveTextContent(
      "NVDA",
    );
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /House verdict inspect/i }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("active-filter-chip-ticker")).toHaveTextContent(
      "NVDA",
    );
  });
});

// ── 3. AccuracyPage House Call Track Record Inspect Integration ──────────────

describe("AccuracyPage House Call Inspect button", () => {
  it("opens HouseVerdictInspectDrawer bound to record.id inline from a House Call track record row", async () => {
    mockedPathname = "/accuracy";
    const stats: AccuracyStats = {
      total: 0,
      checked: 0,
      unchecked: 0,
      direction_correct: 0,
      direction_incorrect: 0,
      direction_accuracy_pct: null,
      avg_absolute_error_pct: null,
      by_signal_type: {},
    };
    const verdictAcc: ChiefVerdictAccuracy = {
      total: 1,
      checked: 1,
      correct: 1,
      hit_rate: 1.0,
      buy_calls: 1,
      sell_calls: 0,
      hold_calls: 0,
      recent: [
        {
          id: 901,
          ticker: "NVDA",
          run_id: "run-901",
          action: "BUY",
          conviction: 4,
          deciding_reason: "Strong Blackwell ramp drives 5d upside.",
          summary: "Bench leans constructive.",
          agreement: "mixed",
          dissent: "Risk desk cautions on export curbs.",
          risk_assessment: "Bounded drawdown risk.",
          analyst_count: 4,
          price_at_verdict: 185.0,
          price_1w_later: 192.95,
          actual_change_1w: 4.3,
          checked_at: "2026-12-19T10:00:00Z",
          verdict_correct: true,
          created_at: "2026-12-12T10:00:00Z",
        },
      ],
    };

    vi.mocked(api.fetchAccuracyStats).mockResolvedValue(stats);
    vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(verdictAcc);
    vi.mocked(api.fetchReports).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 25,
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 50,
    });
    vi.mocked(api.fetchAblation).mockResolvedValue({});
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict(),
    );

    renderWithProviders(<AccuracyPage />);

    const inspectHouseBtn = await screen.findByRole("button", {
      name: "Inspect NVDA house verdict",
    });
    fireEvent.click(inspectHouseBtn);

    const dialog = await screen.findByRole("dialog", {
      name: /House verdict inspect/i,
    });
    await waitFor(() => {
      expect(api.fetchStoredChiefVerdict).toHaveBeenCalledWith("NVDA", 901);
    });
    expect(api.fetchChiefVerdict).not.toHaveBeenCalled();
    expect(
      await within(dialog).findByTestId("house-verdict-outcome-ribbon"),
    ).toHaveTextContent("HIT +4.30%");
    expect(
      within(dialog).getByTestId("house-verdict-action-pill"),
    ).toHaveTextContent("BUY");
  });
});
