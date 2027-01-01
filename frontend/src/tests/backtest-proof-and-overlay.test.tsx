/**
 * Comprehensive Vitest suite for BacktestProofStrip, RiskOverlayGatePill,
 * fetchBacktestProof API helper, and live mounting in HouseVerdictInspectDrawer,
 * PerformancePage, and AccuracyPage.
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

import * as api from "@/lib/api";
import type {
  BacktestProofResponse,
  ChiefVerdictRiskOverlay,
  PerformanceReport,
} from "@/lib/api";
import * as proofCardPng from "@/lib/proof-card-png";
import {
  auditedProofCardFilename,
  buildAuditedProofShareText,
  downloadAuditedProofCardPng,
  PROOF_CARD_COMPLIANCE_FOOTER,
  PROOF_CARD_HEIGHT,
  PROOF_CARD_RETINA_SCALE,
  PROOF_CARD_WIDTH,
  renderAuditedProofCardCanvas,
  type AuditedProofPayload,
} from "@/lib/proof-card-png";
import {
  BacktestProofStrip,
  RiskOverlayGatePill,
  formatRiskGateReason,
} from "@/components/BacktestProofStrip";
import { HouseVerdictInspectDrawer } from "@/components/HouseVerdictInspectDrawer";
import { MarketProvider } from "@/lib/market-context";

vi.mock("next/navigation", () => ({
  usePathname: () => "/performance",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const AUDITED_40_TICKER_PROOF: BacktestProofResponse = {
  available: true,
  source_file: "grand_40_ticker_4year_master_results.json",
  model_id: "gemini-helium-medium",
  universe_stocks: 40,
  years_covered: 4,
  total_evaluations: 1172,
  judgement_completion_pct: 100.0,
  validator_real_hallucinations: 0,
  overlay_20d: {
    hit_rate: 0.5311,
    net_excess_1x_pct: 0.4156,
    net_excess_2x_pct: 0.1591,
    lo_sharpe: 1.086,
    ls_return_pct: 19.1736,
    ls_sharpe: 0.659,
    loto_passes: true,
    blinding_verdict: "NO_MEMORIZATION_ADVANTAGE_DETECTED",
    blinding_unblinded_hit: 0.5,
    blinding_blinded_hit: 0.5238,
  },
  pre_registered_20d: {
    n: 220,
    hit_rate: 0.5672,
    net_excess_1x_pct: 0.85,
    ls_return_pct: 11.1988,
    loto_passes: true,
  },
  short_5d_note:
    "5d horizon is noise after frictions (overlay abstains on 95.7% of setups); 20d is the primary horizon.",
  prospective_ledger: {
    ok: true,
    predictions_checked: 16,
    settlements_checked: 0,
    ledger_head_hash_short: "52d4a4b7156e",
  },
  caveats: [
    "Backtest (2023–2026) is not statistically significant at p < 0.05 (20d net excess L1 p=0.22); research proof, not guaranteed alpha.",
    "US equities (15 bps) drive positive 20d edge; HKEX carries 40 bps friction and negative pooled 20d net excess.",
    "Live SHA-256 prospective ledger has 0/16 settled calls; sign-off requires >= 30 settled 20d cohorts.",
  ],
};

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("BacktestProofStrip", () => {
  it("renders 4 concise KPI tiles collapsed by default and reveals pre-registered stats & caveats on expand", () => {
    renderWithQuery(<BacktestProofStrip proof={AUDITED_40_TICKER_PROOF} />);

    const strip = screen.getByTestId("backtest-proof-strip");
    expect(strip).toHaveTextContent("40 stocks · 4Y · 1,172 evals");

    const tiles = within(strip).getAllByTestId("backtest-proof-tile");
    expect(tiles).toHaveLength(4);
    expect(tiles[0]).toHaveTextContent("Judgement Rate");
    expect(tiles[0]).toHaveTextContent("100%");
    expect(tiles[0]).toHaveTextContent("0 hallucinations");

    expect(tiles[1]).toHaveTextContent("20d Overlay");
    expect(tiles[1]).toHaveTextContent("53.1% / 1.09 Sh");
    expect(tiles[1]).toHaveTextContent("1x +0.42% · L/S +19.2%");

    expect(tiles[2]).toHaveTextContent("Blinding");
    expect(tiles[2]).toHaveTextContent("0 Memorization");
    expect(tiles[2]).toHaveTextContent("U 50.0% vs B 52.4%");

    expect(tiles[3]).toHaveTextContent("Prospective Ledger");
    expect(tiles[3]).toHaveTextContent("SHA-256 Verified");
    expect(tiles[3]).toHaveTextContent("16 sealed · 0 settled · #52d4a4b7156e");

    // Collapsed by default -> concise word budget, details panel not in DOM
    expect(screen.queryByTestId("backtest-proof-details")).not.toBeInTheDocument();
    const collapsedWords = (strip.textContent ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    expect(collapsedWords.length).toBeLessThan(60);

    // Expand details
    const toggle = screen.getByTestId("backtest-proof-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    const details = screen.getByTestId("backtest-proof-details");
    expect(details).toHaveTextContent("Pre-registered 20d (N=220)");
    expect(details).toHaveTextContent("56.7% hit");
    expect(details).toHaveTextContent("1x +0.85%");
    expect(details).toHaveTextContent("+11.2% L/S");
    expect(details).toHaveTextContent("LOTO Pass");
    expect(screen.getByTestId("backtest-proof-5d-note")).toHaveTextContent(
      "5d horizon is noise after frictions",
    );
    const caveats = within(screen.getByTestId("backtest-proof-caveats")).getAllByRole(
      "listitem",
    );
    expect(caveats).toHaveLength(3);

    // Collapse back cleanly
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("backtest-proof-details")).not.toBeInTheDocument();
  });

  it("fetches dynamic proof from fetchBacktestProof() with zero hardcoded metrics", async () => {
    const dynamicProof: BacktestProofResponse = {
      ...AUDITED_40_TICKER_PROOF,
      universe_stocks: 50,
      years_covered: 5,
      total_evaluations: 1520,
      overlay_20d: {
        ...AUDITED_40_TICKER_PROOF.overlay_20d!,
        hit_rate: 0.554,
        lo_sharpe: 1.24,
        net_excess_1x_pct: 0.61,
        ls_return_pct: 25.4,
      },
      prospective_ledger: {
        ok: false,
        predictions_checked: 0,
        settlements_checked: 0,
        ledger_head_hash_short: null,
      },
    };
    const spy = vi
      .spyOn(api, "fetchBacktestProof")
      .mockResolvedValueOnce(dynamicProof);

    renderWithQuery(<BacktestProofStrip />);

    const strip = await screen.findByTestId("backtest-proof-strip");
    expect(spy).toHaveBeenCalledTimes(1);
    expect(strip).toHaveTextContent("50 stocks · 5Y · 1,520 evals");
    expect(strip).toHaveTextContent("55.4% / 1.24 Sh");
    expect(strip).toHaveTextContent("Unverified");
  });

  it("gracefully renders nothing when available is false or fetch fails", async () => {
    const { container: unavailableContainer } = renderWithQuery(
      <BacktestProofStrip
        proof={{ ...AUDITED_40_TICKER_PROOF, available: false, overlay_20d: null }}
      />,
    );
    expect(unavailableContainer).toBeEmptyDOMElement();

    vi.spyOn(api, "fetchBacktestProof").mockRejectedValueOnce(
      new api.ApiError(503, "Unavailable"),
    );
    const { container: errorContainer } = renderWithQuery(<BacktestProofStrip />);
    await waitFor(() => {
      expect(api.fetchBacktestProof).toHaveBeenCalledTimes(1);
    });
    expect(errorContainer).toBeEmptyDOMElement();
  });
});

describe("RiskOverlayGatePill", () => {
  it("omits itself cleanly when risk_overlay is absent", () => {
    const { container } = render(<RiskOverlayGatePill overlay={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders Clear pill with concise VIX, bps, and calibrated probability tooltip", () => {
    const clearOverlay: ChiefVerdictRiskOverlay = {
      policy: "alpha_risk_overlay",
      action: "BUY",
      gating_passed: true,
      risk_gate_reason: null,
      vix_level: 16.5,
      round_trip_cost_bps: 15,
      deciding_reason: "2/3 Alpha Panel BUY consensus cleared risk overlay.",
      overlay_metadata: { calibrated_probability_up: 0.542 },
    };

    render(<RiskOverlayGatePill overlay={clearOverlay} />);
    const pill = screen.getByTestId("risk-overlay-gate-pill");
    expect(pill).toHaveTextContent("Risk Overlay · Clear");
    expect(pill).toHaveAttribute("data-overlay-status", "clear");
    expect(pill).toHaveAttribute("data-gate-reason", "none");
    expect(pill.getAttribute("title")).toContain("VIX 16.5");
    expect(pill.getAttribute("title")).toContain("15 bps");
    expect(pill.getAttribute("title")).toContain("Cal P(up) 54.2%");
  });

  it("renders Gated pills for High VIX, Cost Hurdle, Risk Veto, and quorum reasons", () => {
    const cases: Array<{ reason: string; expected: string }> = [
      { reason: "high_vix_gate", expected: "Risk Overlay · Gated (High VIX)" },
      { reason: "cost_hurdle_gate", expected: "Risk Overlay · Gated (Cost Hurdle)" },
      { reason: "risk_officer_veto", expected: "Risk Overlay · Gated (Risk Veto)" },
      { reason: "insufficient_alpha_quorum", expected: "Risk Overlay · Gated (Low Quorum)" },
    ];

    for (const tc of cases) {
      const { unmount } = render(
        <RiskOverlayGatePill
          overlay={{
            action: "NO_EDGE",
            gating_passed: false,
            risk_gate_reason: tc.reason,
            vix_level: 27.4,
            round_trip_cost_bps: 40,
            deciding_reason: `Blocked by ${tc.reason}.`,
          }}
        />,
      );
      const pill = screen.getByTestId("risk-overlay-gate-pill");
      expect(pill).toHaveTextContent(tc.expected);
      expect(pill).toHaveAttribute("data-overlay-status", "gated");
      expect(pill).toHaveAttribute("data-gate-reason", tc.reason);
      unmount();
    }

    expect(formatRiskGateReason("alpha_opposition")).toBe("Alpha Split");
    expect(formatRiskGateReason(null)).toBe("No Edge");
  });
});

describe("API helper & mounted integration", () => {
  it("fetchBacktestProof calls /api/v1/performance/backtest-proof", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => AUDITED_40_TICKER_PROOF,
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await api.fetchBacktestProof();
    expect(res.available).toBe(true);
    expect(res.universe_stocks).toBe(40);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:8000/api/v1/performance/backtest-proof",
    );
  });

  it("mounts RiskOverlayGatePill inside HouseVerdictInspectDrawer when risk_overlay is present", async () => {
    vi.spyOn(api, "fetchStoredChiefVerdict").mockResolvedValueOnce({
      ticker: "NVDA",
      action: "BUY",
      conviction: 4,
      deciding_reason: "Supply chain and momentum confirm AI datacenter acceleration.",
      summary: "Constructive consensus across specialists.",
      agreement: "aligned",
      dissent: "",
      risk_assessment: "Elevated valuation sensitivity.",
      analysts: [
        {
          agent_id: 1,
          agent_name: "Supply Chain Analyst",
          signal: "BULLISH",
          conviction: 4,
          one_line: "CoWoS allocation expanded.",
        },
      ],
      generated_at: "2026-06-26T00:00:00Z",
      risk_overlay: {
        action: "NO_EDGE",
        gating_passed: false,
        risk_gate_reason: "high_vix_gate",
        vix_level: 26.8,
        round_trip_cost_bps: 15,
        deciding_reason: "VIX 26.8 exceeds 25.0 crisis threshold.",
      },
    } as api.ChiefVerdictWithOverlay);

    renderWithQuery(
      <HouseVerdictInspectDrawer ticker="NVDA" onClose={vi.fn()} />,
    );

    const pill = await screen.findByTestId("risk-overlay-gate-pill");
    expect(pill).toHaveTextContent("Risk Overlay · Gated (High VIX)");
  });

  it("mounts BacktestProofStrip cleanly inside PerformancePage without disturbing existing 6 KPI tiles", async () => {
    const emptyPerf: PerformanceReport = {
      horizon_trading_days: 5,
      meaningful_min: 30,
      meaningful: false,
      counts: {
        calls: 10,
        scored: 8,
        pending: 2,
        correct: 5,
        directional_scored: 8,
        directional_correct: 5,
      },
      hit_rate: 0.625,
      directional_hit_rate: 0.625,
      coverage_rate: 0.8,
      wilson_low: 0.3,
      wilson_high: 0.86,
      p_value_vs_coin: 0.72,
      significant: false,
      avg_followed_return_pct: 1.4,
      median_followed_return_pct: 1.1,
      avg_excess_followed_pct: 0.6,
      baselines: {
        coin_flip: 0.5,
        always_up: 0.55,
        momentum: 0.5,
        benchmark_avg_pct: 0.8,
      },
      brier_score: 0.24,
      information_coefficient: 0.08,
      calibration: [],
      by_agent: [],
      by_source: [],
      by_market: [],
      equity_curve: [],
      max_drawdown_pct: 3.1,
      sharpe: 1.1,
      turnover: 0.4,
      cost_per_correct_usd: 0.05,
      estimated_cost_usd: 0.25,
      alerts: [],
      latest: {},
      calls: [],
    };
    vi.spyOn(api, "fetchPerformance").mockResolvedValueOnce(emptyPerf);
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(AUDITED_40_TICKER_PROOF);

    const { default: PerformancePage } = await import("@/app/performance/page");
    renderWithQuery(<PerformancePage />);

    const strip = await screen.findByTestId("backtest-proof-strip");
    expect(strip).toHaveTextContent("SHA-256 Verified");
    expect(screen.getAllByTestId("performance-kpi-tile")).toHaveLength(6);
  });

  it("mounts BacktestProofStrip cleanly inside AccuracyPage without disturbing existing 4 KPI cards", async () => {
    vi.spyOn(api, "fetchAccuracyStats").mockResolvedValueOnce({
      total: 40,
      checked: 32,
      unchecked: 8,
      direction_correct: 20,
      direction_incorrect: 12,
      direction_accuracy_pct: 62.5,
      avg_absolute_error_pct: 1.4,
      by_signal_type: {},
      pending_predictions: 8,
      scored_rate_pct: 80.0,
      directional_share_pct: 75.0,
    });
    vi.spyOn(api, "fetchChiefVerdictAccuracy").mockResolvedValueOnce({
      total: 10,
      checked: 8,
      correct: 5,
      hit_rate: 0.625,
      buy_calls: 6,
      sell_calls: 2,
      hold_calls: 2,
      recent: [],
    });
    vi.spyOn(api, "fetchReports").mockResolvedValueOnce({
      items: [],
      total: 0,
      page: 1,
      page_size: 20,
    });
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(AUDITED_40_TICKER_PROOF);

    const { default: AccuracyPage } = await import("@/app/accuracy/page");
    renderWithQuery(<AccuracyPage />);

    const strip = await screen.findByTestId("backtest-proof-strip");
    expect(strip).toHaveTextContent("53.1% / 1.09 Sh");
    expect(screen.getAllByTestId("accuracy-kpi-card")).toHaveLength(4);
  });

  it("enforces solid museum-editorial hygiene (0 translucent alpha, 0 color-mix, 0 nested interactives, 0 host paths)", () => {
    const filePath = path.resolve(
      __dirname,
      "..",
      "components",
      "BacktestProofStrip.tsx",
    );
    const src = fs.readFileSync(filePath, "utf8");
    expect(src).not.toMatch(/color-mix\s*\(/i);
    expect(src).not.toMatch(/\bal-glass\b/);
    expect(src).not.toMatch(/\bbackdrop-blur/);
    expect(src).not.toMatch(
      /\b(?:bg|border|ring|divide)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/,
    );
    expect(src).not.toContain(["C:", "Users"].join("\\"));
    expect(src).not.toContain(["", "Users", ""].join("/"));
    expect(src).not.toContain(["", "home", ""].join("/"));

    const { container } = renderWithQuery(
      <div>
        <BacktestProofStrip proof={AUDITED_40_TICKER_PROOF} />
        <RiskOverlayGatePill
          overlay={{
            action: "BUY",
            gating_passed: true,
            risk_gate_reason: null,
          }}
        />
      </div>,
    );
    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
  });
});

const AUDITED_60_TICKER_PROOF: AuditedProofPayload = {
  available: true,
  source_file: "grand_60_ticker_5year_master_results.json",
  model_id: "gemini-helium-medium",
  universe_stocks: 60,
  years_covered: 5,
  total_evaluations: 1538,
  judgement_completion_pct: 100.0,
  validator_real_hallucinations: 0,
  overlay_20d: {
    hit_rate: 0.5217,
    net_excess_1x_pct: 0.71,
    net_excess_2x_pct: 0.4543,
    lo_sharpe: 0.97,
    ls_return_pct: 33.2447,
    ls_sharpe: 0.712,
    loto_passes: true,
    blinding_verdict: "NO_MEMORIZATION_ADVANTAGE_DETECTED",
    blinding_unblinded_hit: 0.5,
    blinding_blinded_hit: 0.5192,
  },
  pre_registered_20d: {
    n: 440,
    hit_rate: 0.5315,
    net_excess_1x_pct: 1.3489,
    ls_return_pct: 26.4552,
    loto_passes: true,
  },
  short_5d_note:
    "5d horizon is noise after frictions (overlay abstains on 94.9% of setups); 20d is the primary horizon.",
  prospective_ledger: {
    ok: true,
    predictions_checked: 16,
    settlements_checked: 0,
    ledger_head_hash_short: "52d4a4b7156e",
  },
  caveats: [
    "Backtest (2022–2026) is not statistically significant at p < 0.05 (20d net excess L1 p=0.16); research proof, not guaranteed alpha.",
    "US equities (15 bps) drive consistent 20d edge; HKEX (40 bps) shows +0.94% pooled 20d net excess driven by 0992.HK concentration (-0.26% ex-0992.HK).",
    "Live SHA-256 prospective ledger has 0/16 settled calls; sign-off requires >= 30 settled 20d cohorts.",
  ],
  yearly_ls_20d: [
    { year: "2022", ls_return_pct: 3.5714, ls_sharpe: 0.791 },
    { year: "2023", ls_return_pct: 0.5116, ls_sharpe: 0.18 },
    { year: "2024", ls_return_pct: 10.3558, ls_sharpe: 1.326 },
    { year: "2025", ls_return_pct: 10.6923, ls_sharpe: 1.896 },
    { year: "2026", ls_return_pct: 4.7807, ls_sharpe: 0.394 },
  ],
};

function createMockCanvas2dContext() {
  const fillTexts: string[] = [];
  const gradientMock = { addColorStop: vi.fn() };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn((text: string) => {
      fillTexts.push(String(text));
    }),
    measureText: vi.fn((text: string) => ({ width: String(text).length * 7 })),
    createLinearGradient: vi.fn(() => gradientMock),
    createRadialGradient: vi.fn(() => gradientMock),
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    font: "",
    textAlign: "left" as CanvasTextAlign,
    textBaseline: "alphabetic" as CanvasTextBaseline,
    globalAlpha: 1,
  };
  return { ctx, fillTexts };
}

describe("Viral Proof-Card Sharing (proof-card-png & BacktestProofStrip actions)", () => {
  it("buildAuditedProofShareText formats exact live metrics, honest p-value, and research-only caveat without inventing numbers", () => {
    const text60 = buildAuditedProofShareText(AUDITED_60_TICKER_PROOF);
    expect(text60).toContain("60 Stocks · 5Y (2022–2026) · 1,538 Evals");
    expect(text60).toContain("+0.71%");
    expect(text60).toContain("+0.45%");
    expect(text60).toContain("52.2% hit");
    expect(text60).toContain("L/S +33.2%");
    expect(text60).toContain("L/S Sharpe 0.71");
    expect(text60).toContain("L/O Sharpe 0.97");
    expect(text60).toContain("5/5 positive L/S years");
    expect(text60).toContain("2022 +3.6%");
    expect(text60).toContain("2026 +4.8%");
    expect(text60).toContain("0 Memorization");
    expect(text60).toContain("0 real hallucinations (Validator audited)");
    expect(text60).not.toContain("validator hard flags");
    expect(text60).toContain("SHA-256 Verified");
    expect(text60).toContain("#52d4a4b7156e");
    expect(text60).toContain("p=0.16");
    expect(text60).toContain(PROOF_CARD_COMPLIANCE_FOOTER);

    // Non-60 payload without yearly_ls_20d must NEVER invent hardcoded 5/5 calendar years
    const text40 = buildAuditedProofShareText(AUDITED_40_TICKER_PROOF);
    expect(text40).toContain("40 Stocks · 4Y (2023–2026) · 1,172 Evals");
    expect(text40).toContain("+0.42%");
    expect(text40).toContain("L/S +19.2%");
    expect(text40).toContain("p=0.22");
    expect(text40).not.toContain("5/5 positive L/S years");
    expect(text40).not.toContain("2022 +3.6%");
    expect(text40).toContain(PROOF_CARD_COMPLIANCE_FOOTER);
  });

  it("renderAuditedProofCardCanvas & downloadAuditedProofCardPng render 2x Retina 2400x1260 canvas and download PNG cleanly", async () => {
    expect(auditedProofCardFilename(AUDITED_60_TICKER_PROOF)).toBe(
      "marketpulse-audited-proof-60stocks-5y.png",
    );
    expect(auditedProofCardFilename(AUDITED_40_TICKER_PROOF)).toBe(
      "marketpulse-audited-proof-40stocks-4y.png",
    );

    const { ctx, fillTexts } = createMockCanvas2dContext();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:marketpulse-proof-png");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});

    const origCreateElement = document.createElement.bind(document);
    let createdCanvas: HTMLCanvasElement | null = null;
    vi.spyOn(document, "createElement").mockImplementation(((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName.toLowerCase() === "canvas") {
        createdCanvas = el as HTMLCanvasElement;
        vi.spyOn(createdCanvas, "getContext").mockReturnValue(
          ctx as unknown as CanvasRenderingContext2D,
        );
        vi.spyOn(createdCanvas, "toBlob").mockImplementation((cb) => {
          cb(new Blob(["png-bytes"], { type: "image/png" }));
        });
      }
      return el;
    }) as typeof document.createElement);

    const result = await downloadAuditedProofCardPng(AUDITED_60_TICKER_PROOF);

    expect(result).toEqual({
      ok: true,
      filename: "marketpulse-audited-proof-60stocks-5y.png",
    });
    expect(createdCanvas).not.toBeNull();
    expect(createdCanvas!.width).toBe(
      PROOF_CARD_WIDTH * PROOF_CARD_RETINA_SCALE,
    );
    expect(createdCanvas!.height).toBe(
      PROOF_CARD_HEIGHT * PROOF_CARD_RETINA_SCALE,
    );
    expect(ctx.scale).toHaveBeenCalledWith(2, 2);

    const renderedText = fillTexts.join(" | ");
    expect(renderedText).toContain("MARKETPULSE");
    expect(renderedText).toContain("AUDITED RESEARCH PROOF");
    expect(renderedText).toContain("60 Stocks · 5Y (2022–2026) · 1,538 Evals");
    expect(renderedText).toContain("+0.71%");
    expect(renderedText).toContain("+33.2%");
    expect(renderedText).toContain("5/5 Yrs");
    expect(renderedText).toContain("0 Real");
    expect(renderedText).toContain("0 real hallucinations");
    expect(renderedText).not.toContain("0 Flags");
    for (const yr of ["2022", "2023", "2024", "2025", "2026"]) {
      expect(renderedText).toContain(yr);
    }
    expect(renderedText).toContain("SHA-256 Verified Ledger");
    expect(renderedText).toContain(PROOF_CARD_COMPLIANCE_FOOTER);

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).not.toHaveBeenCalled();
  });

  it("handles missing annual array and unavailable Canvas 2D context gracefully without throwing", async () => {
    // 1. Missing yearly_ls_20d on 40-ticker payload renders fallback strip cleanly
    const { ctx, fillTexts } = createMockCanvas2dContext();
    const origCreateElement = document.createElement.bind(document);
    const createSpy = vi
      .spyOn(document, "createElement")
      .mockImplementation(((tagName: string) => {
        const el = origCreateElement(tagName);
        if (tagName.toLowerCase() === "canvas") {
          vi.spyOn(el as HTMLCanvasElement, "getContext").mockReturnValue(
            ctx as unknown as CanvasRenderingContext2D,
          );
        }
        return el;
      }) as typeof document.createElement);

    const fallbackCanvas = renderAuditedProofCardCanvas(AUDITED_40_TICKER_PROOF);
    expect(fallbackCanvas).not.toBeNull();
    expect(fillTexts.join(" | ")).toContain(
      "PRE-REGISTERED & FRICTION STRESS AUDIT BREAKDOWN",
    );
    expect(fillTexts.join(" | ")).not.toContain("5/5 Yrs");

    // 2. Unavailable Canvas 2D context (null) returns { ok: false } without throwing
    createSpy.mockRestore();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    const failedResult = await downloadAuditedProofCardPng(
      AUDITED_60_TICKER_PROOF,
    );
    expect(failedResult.ok).toBe(false);
    expect(failedResult.filename).toBe(
      "marketpulse-audited-proof-60stocks-5y.png",
    );
    expect(failedResult.error).toBeTruthy();
  });

  it("Copy proof button writes live share text to clipboard, shows Copied, and reverts cleanly while keeping collapsed strip under 60 words", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    renderWithQuery(<BacktestProofStrip proof={AUDITED_60_TICKER_PROOF} />);

    const strip = screen.getByTestId("backtest-proof-strip");
    const collapsedWords = (strip.textContent ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    expect(collapsedWords.length).toBeLessThan(60);

    const copyBtn = screen.getByRole("button", {
      name: "Copy audited proof summary",
    });
    expect(copyBtn).toHaveTextContent("Copy proof");

    vi.useFakeTimers();
    try {
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(writeText).toHaveBeenCalledWith(
        buildAuditedProofShareText(AUDITED_60_TICKER_PROOF),
      );
      expect(copyBtn).toHaveTextContent("Copied");

      act(() => {
        vi.advanceTimersByTime(2100);
      });
      expect(copyBtn).toHaveTextContent("Copy proof");
    } finally {
      vi.useRealTimers();
    }
  });

  it("PNG card button invokes canvas exporter, shows Saved on success, and degrades gracefully when canvas is unavailable", async () => {
    const downloadSpy = vi
      .spyOn(proofCardPng, "downloadAuditedProofCardPng")
      .mockResolvedValueOnce({
        ok: true,
        filename: "marketpulse-audited-proof-60stocks-5y.png",
      })
      .mockResolvedValueOnce({
        ok: false,
        filename: "marketpulse-audited-proof-60stocks-5y.png",
        error: "HTML5 Canvas 2D context unavailable.",
      });

    renderWithQuery(<BacktestProofStrip proof={AUDITED_60_TICKER_PROOF} />);

    const pngBtn = screen.getByRole("button", {
      name: "Download audited proof PNG card",
    });
    expect(pngBtn).toHaveTextContent("PNG card");

    await act(async () => {
      fireEvent.click(pngBtn);
      await Promise.resolve();
    });

    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy).toHaveBeenCalledWith(AUDITED_60_TICKER_PROOF);
    expect(pngBtn).toHaveTextContent("Saved");

    // Second click simulates headless/JSDOM fallback without throwing
    await act(async () => {
      fireEvent.click(pngBtn);
      await Promise.resolve();
    });
    expect(downloadSpy).toHaveBeenCalledTimes(2);
    expect(pngBtn).toHaveTextContent("PNG failed");
    expect(pngBtn).toHaveAttribute(
      "title",
      "HTML5 Canvas 2D context unavailable.",
    );
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero rgba/hsla, and zero unsafe sinks across proof-card-png.ts and BacktestProofStrip.tsx", () => {
    const filesToAudit = [
      path.resolve(__dirname, "..", "lib", "proof-card-png.ts"),
      path.resolve(__dirname, "..", "components", "BacktestProofStrip.tsx"),
    ];

    for (const filePath of filesToAudit) {
      const src = fs.readFileSync(filePath, "utf8");
      expect(src).not.toMatch(/color-mix\s*\(/i);
      expect(src).not.toMatch(/\bal-glass\b/);
      expect(src).not.toMatch(/\bbackdrop-blur/);
      expect(src).not.toMatch(/\b(?:rgba|hsla)\s*\(/i);
      expect(src).not.toMatch(/\.innerHTML\s*=|\bdangerouslySetInnerHTML\b/);
      expect(src).not.toMatch(
        /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org|example\.)[a-z0-9.-]+/i,
      );
      expect(src).not.toContain(["C:", "Users"].join("\\"));
      expect(src).not.toContain(["", "Users", ""].join("/"));
      expect(src).not.toContain(["", "home", ""].join("/"));
    }
  });

  it("renders idiomatic Hong Kong Traditional Chinese labels when locale='zh' while preserving exact numbers and button interactions", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const downloadSpy = vi
      .spyOn(proofCardPng, "downloadAuditedProofCardPng")
      .mockResolvedValueOnce({
        ok: true,
        filename: "marketpulse-audited-proof-60stocks-5y.png",
      });

    renderWithQuery(
      <BacktestProofStrip proof={AUDITED_60_TICKER_PROOF} locale="zh" />,
    );

    const strip = screen.getByTestId("backtest-proof-strip");
    expect(strip).toHaveAttribute("aria-label", "實證回測紀錄");
    expect(strip).toHaveTextContent("實證回測");
    expect(strip).toHaveTextContent("60 股 · 5 年 · 1,538 次評估");

    const tiles = within(strip).getAllByTestId("backtest-proof-tile");
    expect(tiles).toHaveLength(4);
    expect(tiles[0]).toHaveTextContent("判斷覆蓋率");
    expect(tiles[0]).toHaveTextContent("100%");
    expect(tiles[0]).toHaveTextContent("0 宗真實幻覺");

    expect(tiles[1]).toHaveTextContent("20 日風控疊層");
    expect(tiles[1]).toHaveTextContent("52.2% / 0.97 Sh");
    expect(tiles[1]).toHaveTextContent("1x +0.71% · L/S +33.2%");

    expect(tiles[2]).toHaveTextContent("無前視盲測");
    expect(tiles[2]).toHaveTextContent("零記憶偏差");
    expect(tiles[2]).toHaveTextContent("未盲 50.0% vs 盲測 51.9%");

    expect(tiles[3]).toHaveTextContent("前瞻帳本");
    expect(tiles[3]).toHaveTextContent("SHA-256 已驗證");
    expect(tiles[3]).toHaveTextContent("16 已封存 · 16 待結算 · #52d4a4b7156e");

    const copyBtn = screen.getByTestId("backtest-proof-copy-btn");
    const pngBtn = screen.getByTestId("backtest-proof-png-btn");
    const toggleBtn = screen.getByTestId("backtest-proof-toggle");
    expect(copyBtn).toHaveTextContent("複製摘要");
    expect(pngBtn).toHaveTextContent("PNG 圖卡");
    expect(toggleBtn).toHaveTextContent("詳情");

    await act(async () => {
      fireEvent.click(copyBtn);
      fireEvent.click(pngBtn);
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("已複製");
    expect(pngBtn).toHaveTextContent("已儲存");

    // Expand details and verify zh headings + verbatim metrics
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveTextContent("收起");
    const details = screen.getByTestId("backtest-proof-details");
    expect(details).toHaveTextContent("預註冊 20 日 (N=440)");
    expect(details).toHaveTextContent("53.1% 命中");
    expect(details).toHaveTextContent("1x +1.35%");
    expect(details).toHaveTextContent("+26.5% L/S");
    expect(details).toHaveTextContent("LOTO 通過");
    expect(details).toHaveTextContent("實證限制及風險提示");
    expect(details).toHaveTextContent("模型：gemini-helium-medium");
    expect(details).toHaveTextContent("2x 淨超額：+0.45%");
    expect(details).toHaveTextContent("全組 LOTO：通過");
  });
});
