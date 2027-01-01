/**
 * Cycle 198 — Track 198B (231st Vitest Suite):
 * Concise Audit Ledger, Smart Top-10 Pagination & Expandable Deep Breakdowns
 * for `/accuracy` (`frontend/src/app/accuracy/page.tsx`):
 * - Strict Next.js 16 default-only route export & zero .al-glass / backdrop-blur / setState-in-useEffect
 * - Crisp concise header & banner copy diet
 * - Smart Top-10 ledger pagination (`DEFAULT_VISIBLE_AUDIT_ROWS = 10`) on report predictions & house verdicts
 * - Auto-reset pagination on filter / report / market change with zero useEffect setState
 * - Full-dataset Copy Audit Markdown & print masthead counts even while visually paginated to 10
 * - Collapsible Deep Audit & Ablation drawer (`accuracy-deep-audit-section`) collapsed by default
 *   with 100% interactive fidelity when expanded
 * - Measured word-count reduction on a 15-row initial render vs fully expanded view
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

import AccuracyPage from "@/app/accuracy/page";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type {
  AccuracyStats,
  ChiefVerdictAccuracy,
  ChiefVerdictRecord,
  Prediction,
  ReportDetail,
  SignalCard,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/accuracy",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  fetchAccuracyStats: vi.fn(),
  fetchChiefVerdictAccuracy: vi.fn(),
  fetchAblation: vi.fn(),
  fetchReports: vi.fn(),
  fetchReport: vi.fn(),
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignalPredictions: vi.fn(),
  fetchAgents: vi.fn(),
}));

const US_TICKERS_15 = [
  "NVDA",
  "MSFT",
  "AVGO",
  "AAPL",
  "AMD",
  "TSM",
  "META",
  "AMZN",
  "GOOGL",
  "LLY",
  "ORCL",
  "CRM",
  "NFLX",
  "ANET",
  "MU",
] as const;

const HK_TICKERS_12 = [
  "0700.HK",
  "9988.HK",
  "3690.HK",
  "1299.HK",
  "0005.HK",
  "1810.HK",
  "9618.HK",
  "2318.HK",
  "0941.HK",
  "0388.HK",
  "9999.HK",
  "1211.HK",
] as const;

function makePredictions(
  count: number,
  options?: {
    reportId?: number;
    market?: "us" | "hk";
    hitCount?: number;
    missCount?: number;
  },
): Prediction[] {
  const reportId = options?.reportId ?? 41;
  const market = options?.market ?? "us";
  const tickers = market === "hk" ? HK_TICKERS_12 : US_TICKERS_15;
  const hitCount = options?.hitCount ?? Math.min(count, 12);
  const missCount = options?.missCount ?? Math.max(0, count - hitCount);

  return Array.from({ length: count }, (_, idx) => {
    const ticker = tickers[idx % tickers.length];
    const outcome: boolean | null =
      idx < hitCount ? true : idx < hitCount + missCount ? false : null;
    return {
      id: reportId * 100 + idx + 1,
      signal_card_id: 5000 + reportId * 100 + idx + 1,
      report_id: reportId,
      ticker,
      price_at_report: 120 + idx * 5,
      change_1w_at_report: 1.5,
      price_1w_later: outcome === null ? null : 126 + idx * 5,
      actual_change_1w: outcome === null ? null : outcome ? 4.8 : -2.3,
      checked_at: outcome === null ? null : "2026-12-20T10:00:00Z",
      prediction_correct: outcome,
      ai_direction: outcome === false ? "BEARISH" : "BULLISH",
      ai_predicted_change: outcome === false ? "-3% to -5%" : "+4% to +6%",
      ai_reasoning: `${ticker} datacenter order visibility and margin expansion check ${idx + 1}.`,
      ai_risk: `${ticker} near-term multiple compression risk.`,
    };
  });
}

function makeHouseVerdicts(
  count: number,
  market: "us" | "hk" = "us",
): ChiefVerdictRecord[] {
  const tickers = market === "hk" ? HK_TICKERS_12 : US_TICKERS_15;
  return Array.from({ length: count }, (_, idx) => {
    const ticker = tickers[idx % tickers.length];
    const isHit = idx < Math.max(1, count - 3);
    return {
      id: 9000 + idx + 1,
      ticker,
      run_id: `run-${9000 + idx + 1}`,
      action: isHit ? "BUY" : "SELL",
      conviction: 4,
      deciding_reason: `${ticker} chief verdict thesis confirmation item ${idx + 1}.`,
      summary: `${ticker} consensus summary ${idx + 1}.`,
      agreement: "3/4 analysts aligned",
      dissent: "Risk desk valuation note",
      risk_assessment: "Bounded",
      analyst_count: 4,
      price_at_verdict: 150 + idx * 4,
      price_1w_later: 158 + idx * 4,
      actual_change_1w: isHit ? 5.2 : -1.9,
      checked_at: "2026-12-20T10:00:00Z",
      verdict_correct: isHit,
      created_at: "2026-12-13T10:00:00Z",
    };
  });
}

function makeReport(
  id: number,
  sectorName: string,
  predictions: Prediction[],
): ReportDetail {
  return {
    id,
    sector_id: sectorName.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
    sector_name: sectorName,
    created_at: "2026-12-10T10:00:00Z",
    status: "completed",
    confidence_score: 8.6,
    validation_status: "PASSED",
    news_used: 12,
    analysis: "## THESIS\nStrong compute demand.",
    validation: "All numerical claims checked.",
    news_summary: "Supply chain constructive.",
    predictions,
    prices_snapshot: [],
    technicals_snapshot: [],
    news_snapshot: [],
    filings_snapshot: [],
    timing_snapshot: {},
  };
}

function makeActiveSignal(id: number, ticker: string): SignalCard {
  return {
    id,
    ticker,
    run_id: `run-${id}`,
    agent_id: 1,
    signal: "BULLISH",
    signal_type: "fundamental_shift",
    conviction: 4,
    conviction_stated: true,
    confidence: 0.85,
    one_line: `${ticker} rack assembly checks point to upside.`,
    key_catalyst: `${ticker} hyperscaler shipments accelerating.`,
    key_risk: "Supply tightness",
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: null,
    numerical_claims: null,
    sector_context: "AI & Semiconductors",
    horizons: {
      short: { stance: "BUY" },
      medium: { stance: "BUY" },
      long: { stance: "BUY" },
    },
    status: "active",
    created_at: "2026-12-22T10:00:00Z",
  };
}

const DEFAULT_STATS: AccuracyStats = {
  total: 42,
  checked: 36,
  unchecked: 6,
  direction_correct: 27,
  direction_incorrect: 9,
  direction_accuracy_pct: 75.0,
  avg_absolute_error_pct: 2.15,
  by_signal_type: {
    media_narrative: { total: 14, correct: 7, accuracy_pct: 50.0 },
    technical_only: { total: 6, correct: 5, accuracy_pct: 83.3 },
    fundamental_shift: { total: 10, correct: 4, accuracy_pct: 40.0 },
  },
};

const DEFAULT_ABLATION = {
  total_reports_analyzed: 24,
  reports_with_pipeline_state: 24,
  retry_rate_pct: 18.5,
  avg_discrepancies_before: 2.1,
  avg_discrepancies_after: 0.6,
  discrepancy_reduction_pct: 71.4,
  intervention_rate_pct: 25.0,
  avg_citation_rate_pct: 94.2,
  summary_bullets: [
    "Numerical claim validator cut factual discrepancies by 71.4% across 24 reports.",
    "Average inline citation grounding reached 94.2% after automatic retry checks.",
  ],
};

function setupDefaultMocks(overrides?: {
  stats?: AccuracyStats;
  reports?: ReportDetail[];
  houseVerdicts?: ChiefVerdictRecord[];
  signals?: SignalCard[];
}) {
  const reports = overrides?.reports ?? [
    makeReport(41, "AI & Semiconductors", makePredictions(15, { reportId: 41 })),
  ];
  const houseRecent = overrides?.houseVerdicts ?? makeHouseVerdicts(4, "us");
  const chiefAccuracy: ChiefVerdictAccuracy = {
    total: houseRecent.length,
    checked: houseRecent.filter((r) => r.verdict_correct != null).length,
    correct: houseRecent.filter((r) => r.verdict_correct === true).length,
    hit_rate:
      houseRecent.length > 0
        ? houseRecent.filter((r) => r.verdict_correct === true).length /
          houseRecent.length
        : null,
    buy_calls: houseRecent.filter((r) => r.action === "BUY").length,
    sell_calls: houseRecent.filter((r) => r.action === "SELL").length,
    hold_calls: houseRecent.filter((r) => r.action === "HOLD").length,
    recent: houseRecent,
  };
  const signals = overrides?.signals ?? [
    makeActiveSignal(701, "NVDA"),
    makeActiveSignal(702, "MSFT"),
  ];

  vi.mocked(api.fetchAccuracyStats).mockResolvedValue(
    overrides?.stats ?? DEFAULT_STATS,
  );
  vi.mocked(api.fetchChiefVerdictAccuracy).mockResolvedValue(chiefAccuracy);
  vi.mocked(api.fetchAblation).mockResolvedValue(DEFAULT_ABLATION);
  vi.mocked(api.fetchReports).mockResolvedValue({
    items: reports.map((r) => ({
      id: r.id,
      sector_id: r.sector_id,
      sector_name: r.sector_name,
      created_at: r.created_at,
      status: r.status,
      confidence_score: r.confidence_score,
      validation_status: r.validation_status,
      news_used: r.news_used,
    })),
    total: reports.length,
    page: 1,
    page_size: 25,
  });
  vi.mocked(api.fetchReport).mockImplementation((id) => {
    const match = reports.find((r) => r.id === id) ?? reports[0];
    return Promise.resolve(match);
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: signals,
    total: signals.length,
    page: 1,
    page_size: 50,
  });
  vi.mocked(api.fetchSignalCard).mockImplementation((id) =>
    Promise.resolve(signals.find((s) => s.id === id) ?? signals[0]),
  );
  vi.mocked(api.fetchSignalPredictions).mockResolvedValue([]);
}

function renderAccuracyPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <AccuracyPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function countVisibleWords(container: HTMLElement): number {
  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelector('[data-testid="accuracy-print-masthead"]')?.remove();
  return (clone.textContent ?? "").trim().split(/\s+/).filter(Boolean).length;
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  setupDefaultMocks();
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  vi.restoreAllMocks();
});

describe("Cycle 198 Track 198B: /accuracy Concise Audit Ledger, Smart Top-10 Pagination & Deep Breakdowns", () => {
  it("1. enforces strict Next.js 16 default-only export and zero .al-glass, backdrop-blur, or setState-in-useEffect in source", async () => {
    const pageModule = await import("@/app/accuracy/page");
    expect(Object.keys(pageModule)).toEqual(["default"]);
    expect(typeof pageModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/accuracy/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|type|interface|enum|\{)/m,
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);
    expect(source).not.toMatch(/\bal-chip-btn\b/);
    expect(source).not.toContain("✓");
    expect(source).not.toMatch(/C:\\Users\\/i);

    const useEffectBlocks =
      source.match(/useEffect\s*\([\s\S]*?,\s*\[[^\]]*\]\s*,?\s*\)/g) ?? [];
    for (const block of useEffectBlocks) {
      expect(block).not.toMatch(
        /\bset(?:ExpandedLedgerForFilter|ExpandedHouseForFilter|ShowDeepAudit|OutcomeFilter|SelectedReportId|SortMode|CopiedBreakdown|CopiedAudit)\s*\(/,
      );
    }
  });

  it("2. trims header, house call, and sample-caveat copy to crisp concise labels", async () => {
    setupDefaultMocks({
      stats: { ...DEFAULT_STATS, total: 12, checked: 8, unchecked: 4 },
    });

    const first = renderAccuracyPage();
    const headerSub = await screen.findByTestId("accuracy-header-subtitle");
    expect(headerSub).toHaveTextContent(
      "Verified signal outcomes and validation audit.",
    );
    expect(headerSub.textContent!.trim().split(/\s+/).length).toBeLessThanOrEqual(8);

    const houseSub = await screen.findByTestId("accuracy-house-subtitle");
    expect(houseSub).toHaveTextContent("Chief Strategist verdicts scored at 1W.");
    expect(houseSub.textContent!.trim().split(/\s+/).length).toBeLessThanOrEqual(8);

    const caveatBanner = await screen.findByText(/Early sample/i);
    expect(caveatBanner).toHaveTextContent(
      "Early sample (8/30 matured checks) — track record still forming.",
    );
    first.unmount();

    // Zero-matured banner copy diet
    setupDefaultMocks({
      stats: {
        ...DEFAULT_STATS,
        total: 10,
        checked: 0,
        unchecked: 10,
        direction_correct: 0,
        direction_accuracy_pct: null,
      },
    });
    renderAccuracyPage();
    expect(
      await screen.findByText("Outcomes score once 7-day checks mature."),
    ).toBeInTheDocument();
  });

  it("3. keeps Core Proof immediately visible above the fold (concise header, 4 KPI cards, primary outcome ledger, house verdicts)", async () => {
    renderAccuracyPage();

    const kpiCards = await screen.findAllByTestId("accuracy-kpi-card");
    expect(kpiCards).toHaveLength(4);
    expect(screen.getByTestId("accuracy-header-subtitle")).toBeInTheDocument();
    expect(
      await screen.findByTestId("accuracy-predictions-section"),
    ).toBeInTheDocument();
    expect(
      await screen.findByTestId("accuracy-house-calls-section"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("accuracy-deep-audit-section")).toBeInTheDocument();
  });

  it("4. dramatically reduces initial visible word count on a 15-row audit ledger vs fully expanded view", async () => {
    setupDefaultMocks({
      reports: [
        makeReport(41, "AI & Semiconductors", makePredictions(15, { reportId: 41 })),
      ],
      houseVerdicts: makeHouseVerdicts(15, "us"),
      signals: [
        makeActiveSignal(701, "NVDA"),
        makeActiveSignal(702, "MSFT"),
        makeActiveSignal(703, "AVGO"),
      ],
    });

    const { container } = renderAccuracyPage();

    await screen.findByTestId("accuracy-ledger-pagination-bar");
    const initialWords = countVisibleWords(container);

    // Expand all 15 predictions, all 15 house calls, and Deep Audit breakdowns
    fireEvent.click(screen.getByTestId("accuracy-ledger-toggle-all"));
    fireEvent.click(screen.getByTestId("accuracy-house-toggle-all"));
    fireEvent.click(screen.getByTestId("accuracy-deep-audit-toggle"));
    await screen.findByTestId("accuracy-ablation-section");

    const expandedWords = countVisibleWords(container);
    expect(expandedWords - initialWords).toBeGreaterThan(200);
    expect(initialWords).toBeLessThan(Math.round(expandedWords * 0.7));
  });

  it("5. paginates primary prediction ledger to top 10 by default when 15 rows exist", async () => {
    renderAccuracyPage();

    const section = await screen.findByTestId("accuracy-predictions-section");
    const cards = section.querySelectorAll(
      '[data-testid^="accuracy-prediction-card-"]',
    );
    expect(cards).toHaveLength(10);

    const bar = within(section).getByTestId("accuracy-ledger-pagination-bar");
    expect(bar).toHaveTextContent("Showing 10 of 15");

    const toggle = within(bar).getByTestId("accuracy-ledger-toggle-all");
    expect(toggle).toHaveTextContent("Show all 15");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("6. toggles Show all 15 <-> Show top 10 with exact row counts, aria-expanded, and playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();

    const section = await screen.findByTestId("accuracy-predictions-section");
    const toggle = within(section).getByTestId("accuracy-ledger-toggle-all");

    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(15);
    expect(
      within(section).getByTestId("accuracy-ledger-pagination-bar"),
    ).toHaveTextContent("Showing 15 of 15");
    expect(toggle).toHaveTextContent("Show top 10");
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      within(section).getByTestId("accuracy-ledger-pagination-bar"),
    ).toHaveTextContent("Showing 10 of 15");
    expect(toggle).toHaveTextContent("Show all 15");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("7. hides pagination bar at <=10 rows and activates it cleanly at 11 rows", async () => {
    // 10 rows -> no pagination bar
    setupDefaultMocks({
      reports: [
        makeReport(41, "AI & Semiconductors", makePredictions(10, { reportId: 41 })),
      ],
    });
    const tenView = renderAccuracyPage();
    const sec10 = await screen.findByTestId("accuracy-predictions-section");
    expect(
      sec10.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      within(sec10).queryByTestId("accuracy-ledger-pagination-bar"),
    ).not.toBeInTheDocument();
    tenView.unmount();

    // 11 rows -> Showing 10 of 11
    setupDefaultMocks({
      reports: [
        makeReport(41, "AI & Semiconductors", makePredictions(11, { reportId: 41 })),
      ],
    });
    renderAccuracyPage();
    const sec11 = await screen.findByTestId("accuracy-predictions-section");
    expect(
      sec11.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      within(sec11).getByTestId("accuracy-ledger-pagination-bar"),
    ).toHaveTextContent("Showing 10 of 11");
    expect(
      within(sec11).getByTestId("accuracy-ledger-toggle-all"),
    ).toHaveTextContent("Show all 11");
  });

  it("8. auto-resets expanded prediction pagination back to top 10 when Outcome or My Book filters change", async () => {
    // 15 predictions: 12 Hits + 3 Misses; mark first 11 tickers as held in portfolio
    for (const ticker of US_TICKERS_15.slice(0, 11)) {
      upsertPortfolioHolding({ ticker, shares: 10, avgCost: 120 });
    }
    setupDefaultMocks({
      reports: [
        makeReport(
          41,
          "AI & Semiconductors",
          makePredictions(15, { reportId: 41, hitCount: 12, missCount: 3 }),
        ),
      ],
    });

    renderAccuracyPage();

    const section = await screen.findByTestId("accuracy-predictions-section");
    fireEvent.click(within(section).getByTestId("accuracy-ledger-toggle-all"));
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(15);

    // Switch to Hits (12 rows) -> auto-resets to top 10
    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      within(section).getByTestId("accuracy-ledger-pagination-bar"),
    ).toHaveTextContent("Showing 10 of 12");
    expect(
      within(section).getByTestId("accuracy-ledger-toggle-all"),
    ).toHaveAttribute("aria-expanded", "false");

    // Expand Hits to 12, then toggle My Book (11 held hits) -> auto-resets to top 10
    fireEvent.click(within(section).getByTestId("accuracy-ledger-toggle-all"));
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(12);

    fireEvent.click(screen.getByTestId("accuracy-my-book-filter-btn"));
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      within(section).getByTestId("accuracy-ledger-pagination-bar"),
    ).toHaveTextContent("Showing 10 of 11");
    expect(
      within(section).getByTestId("accuracy-ledger-toggle-all"),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("9. auto-resets expanded prediction pagination when switching reports or switching US -> HKEX market", async () => {
    const usReportA = makeReport(
      41,
      "AI & Semiconductors",
      makePredictions(15, { reportId: 41, market: "us" }),
    );
    const usReportB = makeReport(
      42,
      "Cloud Infrastructure",
      makePredictions(12, { reportId: 42, market: "us" }),
    );
    const hkReport = makeReport(
      43,
      "HK China Tech",
      makePredictions(12, { reportId: 43, market: "hk" }),
    );
    setupDefaultMocks({ reports: [usReportA, usReportB, hkReport] });

    function Harness() {
      const { setMarket } = useMarket();
      return (
        <>
          <button
            type="button"
            data-testid="switch-hk-btn"
            onClick={() => setMarket("hk")}
          >
            HK
          </button>
          <AccuracyPage />
        </>
      );
    }

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <Harness />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const section = await screen.findByTestId("accuracy-predictions-section");
    fireEvent.click(within(section).getByTestId("accuracy-ledger-toggle-all"));
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(15);

    // Switch to second US report via ReportSelector -> auto-resets to top 10
    const selector = screen.getByTestId("accuracy-report-selector");
    fireEvent.click(
      within(selector).getByRole("button", { name: /Cloud Infrastructure/i }),
    );
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      within(section).getByTestId("accuracy-ledger-pagination-bar"),
    ).toHaveTextContent("Showing 10 of 12");

    // Expand Cloud Infrastructure to 12, then switch market to HK -> auto-resets to top 10
    fireEvent.click(within(section).getByTestId("accuracy-ledger-toggle-all"));
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(12);

    fireEvent.click(screen.getByTestId("switch-hk-btn"));
    await waitFor(() => {
      expect(section).toHaveTextContent("HK China Tech");
    });
    expect(
      section.querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      within(section).getByTestId("accuracy-ledger-toggle-all"),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("10. paginates House Call track record to top 10 independently when >10 house verdicts exist alongside a report", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    setupDefaultMocks({
      reports: [
        makeReport(41, "AI & Semiconductors", makePredictions(15, { reportId: 41 })),
      ],
      houseVerdicts: makeHouseVerdicts(15, "us"),
    });

    renderAccuracyPage();

    await screen.findByTestId("accuracy-predictions-section");
    const houseSection = await screen.findByTestId(
      "accuracy-house-calls-section",
    );
    expect(
      houseSection.querySelectorAll('[data-testid^="accuracy-house-row-"]'),
    ).toHaveLength(10);

    const houseBar = within(houseSection).getByTestId(
      "accuracy-house-pagination-bar",
    );
    expect(houseBar).toHaveTextContent("Showing 10 of 15");

    const houseToggle = within(houseBar).getByTestId("accuracy-house-toggle-all");
    expect(houseToggle).toHaveTextContent("Show all 15");
    expect(houseToggle).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(houseToggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      houseSection.querySelectorAll('[data-testid^="accuracy-house-row-"]'),
    ).toHaveLength(15);
    expect(houseToggle).toHaveTextContent("Show top 10");
    expect(houseToggle).toHaveAttribute("aria-expanded", "true");

    // Changing outcome filter resets house pagination to top 10 automatically
    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));
    expect(
      houseSection.querySelectorAll('[data-testid^="accuracy-house-row-"]'),
    ).toHaveLength(10);
    expect(houseToggle).toHaveAttribute("aria-expanded", "false");
  });

  it("11. uses accuracy-ledger-pagination-bar on House Call ledger in House-Calls-only primary mode (no sector reports)", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    setupDefaultMocks({
      reports: [],
      houseVerdicts: makeHouseVerdicts(15, "us"),
    });

    renderAccuracyPage();

    const bar = await screen.findByTestId("accuracy-ledger-pagination-bar");
    expect(bar).toHaveTextContent("Showing 10 of 15");
    expect(
      screen
        .getByTestId("accuracy-house-calls-section")
        .querySelectorAll('[data-testid^="accuracy-house-row-"]'),
    ).toHaveLength(10);

    const toggle = within(bar).getByTestId("accuracy-ledger-toggle-all");
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen
        .getByTestId("accuracy-house-calls-section")
        .querySelectorAll('[data-testid^="accuracy-house-row-"]'),
    ).toHaveLength(15);
    expect(toggle).toHaveTextContent("Show top 10");
  });

  it("12. styles accuracy-ledger-pagination-bar with high-contrast Light/Dark brushed-gold tokens and al-print-hide print:hidden", async () => {
    renderAccuracyPage();

    const bar = await screen.findByTestId("accuracy-ledger-pagination-bar");
    expect(bar.className).toContain("al-print-hide");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("border-[var(--al-gold)]");
    expect(bar.className).toContain("bg-[#fef9eb]");
    expect(bar.className).toContain("text-[#7c5a00]");
    expect(bar.className).toContain("dark:bg-[#241d0c]");
    expect(bar.className).toContain("dark:text-[#f5d57a]");
    expect(bar.className).not.toContain("al-glass");
    expect(bar.className).not.toContain("backdrop-blur");
  });

  it("13. Copy Audit exports ALL 15 filtered predictions and ALL 15 house calls even while paginated to top 10 and Deep Audit collapsed", async () => {
    setupDefaultMocks({
      reports: [
        makeReport(41, "AI & Semiconductors", makePredictions(15, { reportId: 41 })),
      ],
      houseVerdicts: makeHouseVerdicts(15, "us"),
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    await screen.findByTestId("accuracy-ledger-pagination-bar");
    await waitFor(() => {
      expect(api.fetchAblation).toHaveBeenCalled();
    });
    // Visually truncated to 10 cards and 10 house calls; Deep Audit still collapsed
    expect(
      screen
        .getByTestId("accuracy-predictions-section")
        .querySelectorAll('[data-testid^="accuracy-prediction-card-"]'),
    ).toHaveLength(10);
    expect(
      screen.queryByTestId("accuracy-deep-audit-content"),
    ).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("Filter: All · 15 shown");
    // Tickers beyond row #10 (ORCL, CRM, NFLX, ANET, MU) MUST appear in exported Markdown
    for (const ticker of ["ORCL", "CRM", "NFLX", "ANET", "MU"]) {
      expect(md).toContain(`| ${ticker} |`);
    }
    // Deep audit sections still exported cleanly even while drawer is collapsed
    expect(md).toContain("## Signal Type Breakdown");
    expect(md).toContain("## Validation & Ablation Study");
    expect(md).toContain("**Avg Citation Rate:** 94.2%");
  });

  it("14. Copy Audit exports ALL 12 matching Hit rows (never truncated to 10) and excludes non-matching Miss rows", async () => {
    setupDefaultMocks({
      reports: [
        makeReport(
          41,
          "AI & Semiconductors",
          makePredictions(15, { reportId: 41, hitCount: 12, missCount: 3 }),
        ),
      ],
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    await screen.findByTestId("accuracy-ledger-pagination-bar");
    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));

    // Visually paginated to 10 of 12
    expect(screen.getByTestId("accuracy-ledger-pagination-bar")).toHaveTextContent(
      "Showing 10 of 12",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("accuracy-copy-audit-btn"));
      await Promise.resolve();
    });

    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("Filter: Hits · 12 shown");
    // Rows 11 & 12 (ORCL, CRM) are Hits and MUST be included; rows 13-15 (NFLX, ANET, MU) are Misses and excluded
    expect(md).toContain("| ORCL | BULLISH |");
    expect(md).toContain("| CRM | BULLISH |");
    expect(md).not.toContain("| NFLX | BEARISH |");
    expect(md).not.toContain("| MU | BEARISH |");
  });

  it("15. Print masthead reflects full filtered count (15 / 12) rather than paginated top-10 count", async () => {
    renderAccuracyPage();

    await screen.findByTestId("accuracy-ledger-pagination-bar");
    const masthead = screen.getByTestId("accuracy-print-masthead");
    expect(masthead).toHaveTextContent("Filter: All (15)");

    fireEvent.click(screen.getByTestId("accuracy-filter-hit"));
    expect(masthead).toHaveTextContent("Filter: Hits (12)");
  });

  it("16. renders Deep Audit & Ablation drawer collapsed by default, keeping secondary breakdowns unmounted", async () => {
    renderAccuracyPage();

    const section = await screen.findByTestId("accuracy-deep-audit-section");
    const toggle = within(section).getByTestId("accuracy-deep-audit-toggle");

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("data-active", "false");
    expect(toggle).toHaveTextContent("Expand");
    expect(toggle.className).toContain("al-print-hide");
    expect(toggle.className).toContain("print:hidden");

    expect(
      screen.queryByTestId("accuracy-deep-audit-content"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-page-signal-type-section"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-ablation-section"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-timeline-section"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-active-signals-section"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-methodology-details"),
    ).not.toBeInTheDocument();
  });

  it("17. expands Deep Audit drawer on click with brushed-gold active state, playDeskSound('tick'), and all secondary modules", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();

    const toggle = await screen.findByTestId("accuracy-deep-audit-toggle");
    fireEvent.click(toggle);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("data-active", "true");
    expect(toggle).toHaveTextContent("Hide");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");

    const content = screen.getByTestId("accuracy-deep-audit-content");
    expect(
      await within(content).findByTestId("accuracy-page-signal-type-section"),
    ).toBeInTheDocument();
    expect(
      await within(content).findByTestId("accuracy-ablation-section"),
    ).toHaveTextContent("94.2%");
    expect(
      await within(content).findByTestId("accuracy-timeline-section"),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("accuracy-active-signals-section"),
    ).toBeInTheDocument();
    expect(
      within(content).getByTestId("accuracy-methodology-details"),
    ).toBeInTheDocument();
  });

  it("18. collapses Deep Audit drawer cleanly on second click with playDeskSound('tick')", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderAccuracyPage();

    const toggle = await screen.findByTestId("accuracy-deep-audit-toggle");
    fireEvent.click(toggle);
    expect(screen.getByTestId("accuracy-deep-audit-content")).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("data-active", "false");
    expect(toggle).toHaveTextContent("Expand");
    expect(
      screen.queryByTestId("accuracy-deep-audit-content"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("accuracy-ablation-section"),
    ).not.toBeInTheDocument();
  });

  it("19. preserves 100% interactive fidelity inside expanded Deep Audit drawer (3-lens signal sort, Copy Breakdown, Active Signal Inspect)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderAccuracyPage();

    fireEvent.click(await screen.findByTestId("accuracy-deep-audit-toggle"));

    const typeSection = await screen.findByTestId(
      "accuracy-page-signal-type-section",
    );
    fireEvent.click(within(typeSection).getByTestId("accuracy-page-type-sort-total"));
    const rows = Array.from(
      typeSection.querySelectorAll<HTMLElement>(
        '[data-testid^="accuracy-page-signal-type-row-"]',
      ),
    ).map((el) => el.getAttribute("data-signal-type"));
    expect(rows).toEqual([
      "media_narrative",
      "fundamental_shift",
      "technical_only",
    ]);

    await act(async () => {
      fireEvent.click(
        within(typeSection).getByTestId("accuracy-page-copy-breakdown-btn"),
      );
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0] ?? "").toContain("**Sorted by:** Volume");

    // Inspect an active signal card inside the expanded Deep Audit drawer
    const activeSection = screen.getByTestId("accuracy-active-signals-section");
    fireEvent.click(
      within(activeSection).getByRole("button", { name: "Inspect NVDA signal" }),
    );
    expect(
      await screen.findByRole("dialog", { name: /Signal quick inspect/i }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(api.fetchSignalCard).toHaveBeenCalledWith(701);
    });
  });

  it("20. enforces mobile 390x844 overflow safety, zero nested interactive controls, and zero .al-glass / backdrop-blur in collapsed and expanded DOM", async () => {
    const { container } = renderAccuracyPage();

    const paginationBar = await screen.findByTestId(
      "accuracy-ledger-pagination-bar",
    );
    const ledgerToggle = screen.getByTestId("accuracy-ledger-toggle-all");
    const deepSection = screen.getByTestId("accuracy-deep-audit-section");
    const deepToggle = screen.getByTestId("accuracy-deep-audit-toggle");

    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv.className).toContain("min-w-0");
    expect(rootDiv.className).toContain("max-w-full");
    expect(rootDiv.className).toContain("overflow-x-clip");

    for (const el of [paginationBar, ledgerToggle, deepSection, deepToggle]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
    expect(paginationBar.className).toContain("flex-wrap");
    expect(deepToggle.className).toContain("flex-wrap");

    // Zero nested interactive controls inside toggle buttons
    expect(deepToggle.querySelector("button, a, input, select")).toBeNull();
    expect(ledgerToggle.querySelector("button, a, input, select")).toBeNull();

    // Zero .al-glass or backdrop-blur while collapsed
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();

    // Zero .al-glass or backdrop-blur after expanding ledger & Deep Audit drawer
    fireEvent.click(ledgerToggle);
    fireEvent.click(deepToggle);
    await screen.findByTestId("accuracy-ablation-section");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector('[class*="backdrop-blur"]')).toBeNull();
  });
});
