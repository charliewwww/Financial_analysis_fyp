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
import { HouseVerdictInspectDrawer } from "@/components/HouseVerdictInspectDrawer";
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
  document.body.style.overflow = "";
  mockedPathname = "/performance";
  globalThis.fetch = vi
    .fn()
    .mockResolvedValue({ ok: false }) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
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

    // Apply an active ticker cross-filter (NVDA) first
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
