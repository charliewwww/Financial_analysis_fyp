import React from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CatalystRiskBalance,
  ConvictionPips,
  PriceLevelRuler,
  ReadinessGateStrip,
  SignalCompassGauge,
  type ReadinessGateItem,
} from "@/components/IntuitionSignals";
import {
  hasHorizonCall,
  HorizonBadges,
  HorizonCard,
  stanceColor,
  stanceLabel,
} from "@/components/HorizonCalls";
import { AgentGallery } from "@/components/AgentGallery";
import { MarketProvider } from "@/lib/market-context";
import type { PerformanceReport } from "@/lib/api";

const mockFetchAgents = vi.fn();
const mockFetchPerformance = vi.fn();

vi.mock("@/lib/api", () => ({
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchPerformance: (...args: unknown[]) => mockFetchPerformance(...args),
  createAgentSkill: vi.fn(),
  deleteAgent: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// ── SignalCompassGauge ────────────────────────────────────────────────────────

describe("SignalCompassGauge", () => {
  it("renders Strong Bullish posture, +72 deg needle, and accessible aria-label", () => {
    render(<SignalCompassGauge signal="BULLISH" conviction={5} confidencePct={82} />);

    const gauge = screen.getByRole("img", {
      name: /Signal compass: Strong Bullish, Conv 5\/5 · 82% ev\./i,
    });
    expect(gauge).toBeInTheDocument();
    expect(gauge).toHaveAttribute("viewBox", "0 0 180 108");
    expect(gauge.getAttribute("class")).toContain("w-[152px]");

    const needle = screen.getByTestId("signal-compass-needle");
    expect(needle).toHaveAttribute("data-angle", "72");
    expect(needle.getAttribute("class")).toContain("al-gauge-needle");
    expect(screen.getByText("Strong Bullish")).toBeInTheDocument();
    expect(screen.getByText("Conv 5/5 · 82% ev.")).toBeInTheDocument();
  });

  it("maps directional convictions and neutral/mixed states to smooth needle angles", () => {
    const { rerender } = render(<SignalCompassGauge signal="BULLISH" conviction={1} />);
    expect(screen.getByTestId("signal-compass-needle")).toHaveAttribute("data-angle", "32");
    expect(screen.getByText("Constructive Bull")).toBeInTheDocument();

    rerender(<SignalCompassGauge signal="BEARISH" conviction={1} />);
    expect(screen.getByTestId("signal-compass-needle")).toHaveAttribute("data-angle", "-32");
    expect(screen.getByText("Cautious Bear")).toBeInTheDocument();

    rerender(<SignalCompassGauge signal="BEARISH" conviction={5} />);
    expect(screen.getByTestId("signal-compass-needle")).toHaveAttribute("data-angle", "-72");
    expect(screen.getByText("Strong Bearish")).toBeInTheDocument();

    rerender(<SignalCompassGauge signal="MIXED" conviction={3} />);
    expect(screen.getByTestId("signal-compass-needle")).toHaveAttribute("data-angle", "0");
    expect(screen.getByText("Balanced / Neutral")).toBeInTheDocument();

    rerender(<SignalCompassGauge signal="NONE" />);
    expect(screen.getByTestId("signal-compass-needle")).toHaveAttribute("data-angle", "0");
  });

  it("supports custom label and compact width", () => {
    render(
      <SignalCompassGauge
        signal="BULLISH"
        conviction={4}
        label="Desk Consensus: Buy"
        compact
      />,
    );

    const gauge = screen.getByRole("img", { name: /Desk Consensus: Buy/i });
    expect(gauge.getAttribute("class")).toContain("w-[116px]");
    expect(screen.getByText("Desk Consensus: Buy")).toBeInTheDocument();
    expect(screen.getByText("Conv 4/5")).toBeInTheDocument();
  });
});

// ── ConvictionPips ────────────────────────────────────────────────────────────

describe("ConvictionPips", () => {
  it("renders accessible meter with 5 pips tinted by signal and tabular label", () => {
    const { container } = render(<ConvictionPips conviction={4} signal="BULLISH" />);

    const meter = screen.getByRole("meter", { name: /Conviction 4 of 5/i });
    expect(meter).toHaveAttribute("aria-valuemin", "0");
    expect(meter).toHaveAttribute("aria-valuemax", "5");
    expect(meter).toHaveAttribute("aria-valuenow", "4");

    const activePips = container.querySelectorAll('[data-pip-active="true"]');
    const inactivePips = container.querySelectorAll('[data-pip-active="false"]');
    expect(activePips).toHaveLength(4);
    expect(inactivePips).toHaveLength(1);
    expect((activePips[0] as HTMLElement).style.backgroundColor).toBe("var(--al-bullish)");
    expect(screen.getByText("4/5")).toBeInTheDocument();
  });

  it("defaults pip color to gold when signal is omitted and hides label when showLabel=false", () => {
    const { container } = render(
      <ConvictionPips conviction={3} size="md" showLabel={false} />,
    );

    const activePips = container.querySelectorAll('[data-pip-active="true"]');
    expect(activePips).toHaveLength(3);
    expect((activePips[0] as HTMLElement).style.backgroundColor).toBe("var(--al-gold)");
    expect(screen.queryByText("3/5")).not.toBeInTheDocument();
  });

  it("tints BEARISH red and NEUTRAL amber", () => {
    const { container, rerender } = render(
      <ConvictionPips conviction={2} signal="BEARISH" />,
    );
    expect(
      (container.querySelector('[data-pip-active="true"]') as HTMLElement).style
        .backgroundColor,
    ).toBe("var(--al-bearish)");

    rerender(<ConvictionPips conviction={2} signal="NEUTRAL" />);
    expect(
      (container.querySelector('[data-pip-active="true"]') as HTMLElement).style
        .backgroundColor,
    ).toBe("var(--al-amber-bold)");
  });

  it("displays calm italic 'Not stated' when stated is false", () => {
    render(<ConvictionPips conviction={null} stated={false} />);
    const el = screen.getByText("Not stated");
    expect(el).toBeInTheDocument();
    expect(el.className).toContain("italic");
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
  });
});

// ── ReadinessGateStrip ────────────────────────────────────────────────────────

describe("ReadinessGateStrip", () => {
  const sampleItems: ReadinessGateItem[] = [
    { id: "fresh", label: "Fresh run", passed: true, detail: "Updated 12m ago" },
    { id: "grounded", label: "Cited claims", passed: true, detail: "4 verified sources" },
    { id: "price", label: "Price snapshot", passed: true, detail: "Live quote synced" },
    { id: "consensus", label: "Board quorum", passed: true, detail: "4/4 specialists reported" },
    { id: "risk", label: "Risk review", passed: false, detail: "Export control flag active" },
  ];

  it("renders progress summary, accessible progressbar, and tooltipped gate chips", () => {
    const { container } = render(<ReadinessGateStrip items={sampleItems} />);

    expect(screen.getByText("4/5 readiness checks passed")).toBeInTheDocument();
    expect(screen.getByText("80%")).toBeInTheDocument();

    const progressbar = screen.getByRole("progressbar", {
      name: /4\/5 readiness checks passed/i,
    });
    expect(progressbar).toHaveAttribute("aria-valuemin", "0");
    expect(progressbar).toHaveAttribute("aria-valuemax", "5");
    expect(progressbar).toHaveAttribute("aria-valuenow", "4");

    const passedChips = container.querySelectorAll('[data-gate-passed="true"]');
    const failedChips = container.querySelectorAll('[data-gate-passed="false"]');
    expect(passedChips).toHaveLength(4);
    expect(failedChips).toHaveLength(1);
    expect(screen.getByTitle("Export control flag active")).toHaveTextContent("Risk review");
    expect(screen.getByTitle("4 verified sources")).toHaveTextContent("Cited claims");
  });

  it("returns null when given an empty gate list", () => {
    const { container } = render(<ReadinessGateStrip items={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

// ── CatalystRiskBalance ───────────────────────────────────────────────────────

describe("CatalystRiskBalance", () => {
  it("strips inline [SOURCE: ...] tags and contrasts Key Catalyst vs Invalidation Risk", () => {
    render(
      <CatalystRiskBalance
        catalyst="Blackwell rack shipments accelerating into Q3 [SOURCE: SEC 10-Q p.14]."
        risk="Hyperscaler capex digestion or export rule tightening [SOURCE: Reuters]."
      />,
    );

    expect(screen.getByText("Key Catalyst")).toBeInTheDocument();
    expect(screen.getByText("Invalidation Risk")).toBeInTheDocument();
    expect(
      screen.getByText("Blackwell rack shipments accelerating into Q3."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Hyperscaler capex digestion or export rule tightening."),
    ).toBeInTheDocument();
  });

  it("uses fallbacks when inputs are missing and supports compact line-clamp-2 mode", () => {
    render(
      <CatalystRiskBalance
        catalyst={null}
        risk=""
        catalystFallback="Awaiting earnings catalyst."
        riskFallback="Monitor gross margin compression."
        compact
      />,
    );

    const catalystP = screen.getByText("Awaiting earnings catalyst.");
    const riskP = screen.getByText("Monitor gross margin compression.");
    expect(catalystP.className).toContain("line-clamp-2");
    expect(riskP.className).toContain("line-clamp-2");
  });
});

// ── HorizonCalls (Upgraded Trajectory Rail & Micro-Pills) ─────────────────────

describe("HorizonCalls", () => {
  it("maps stanceLabel and accessible CSS variable stanceColor", () => {
    expect(stanceLabel("BUY")).toBe("Buy");
    expect(stanceLabel("AVOID")).toBe("Avoid");
    expect(stanceLabel("HOLD")).toBe("Hold");
    expect(stanceLabel("NO_EDGE")).toBe("No clear call");

    expect(stanceColor("BUY")).toBe("var(--al-bullish)");
    expect(stanceColor("AVOID")).toBe("var(--al-bearish)");
    expect(stanceColor("HOLD")).toBe("var(--al-amber-bold)");
    expect(stanceColor(undefined)).toBe("var(--al-on-surface-muted)");

    expect(hasHorizonCall(null)).toBe(false);
    expect(hasHorizonCall({ short: { stance: "BUY" } })).toBe(true);
  });

  it("renders tinted S/M/L HorizonBadges with semantic hover tooltips", () => {
    render(
      <HorizonBadges
        horizons={{
          short: { stance: "AVOID", conviction: 3 },
          medium: { stance: "HOLD", conviction: 2 },
          long: { stance: "BUY", conviction: 5 },
        }}
      />,
    );

    const sBadge = screen.getByText("S");
    const mBadge = screen.getByText("M");
    const lBadge = screen.getByText("L");

    expect(sBadge).toHaveAttribute("title", "S (5 trading days): Avoid · Conv 3/5");
    expect(mBadge).toHaveAttribute("title", "M (1–3 months): Hold · Conv 2/5");
    expect(lBadge).toHaveAttribute("title", "L (6–12 months): Buy · Conv 5/5");
    expect(sBadge.style.backgroundColor).toBe("var(--al-red-bg)");
    expect(mBadge.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(lBadge.style.backgroundColor).toBe("var(--al-green-bg)");
  });

  it("renders HorizonCard trajectory summary when short vs long diverge, plus rail, pips, and invalidation callout", () => {
    render(
      <HorizonCard
        title="House call by horizon"
        horizons={{
          short: {
            stance: "AVOID",
            conviction: 3,
            why: "Stretched pre-earnings positioning [SOURCE: Desk Flow].",
            invalidated_if: "Pullback holds above 20-day moving average.",
          },
          medium: {
            stance: "HOLD",
            conviction: 2,
            why: "Awaiting cloud capex guidance updates.",
          },
          long: {
            stance: "BUY",
            conviction: 5,
            why: "Multi-year accelerator leadership remains intact.",
            invalidated_if: "Gross margins drop below 68%.",
          },
        }}
      />,
    );

    expect(screen.getByText("House call by horizon")).toBeInTheDocument();
    expect(
      screen.getByText("Near-Term Caution · Long-Term Constructive"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Horizon trajectory rail")).toBeInTheDocument();
    expect(screen.getByText("5d")).toBeInTheDocument();
    expect(screen.getByText("1–3m")).toBeInTheDocument();
    expect(screen.getByText("6–12m")).toBeInTheDocument();

    expect(screen.getAllByRole("meter")).toHaveLength(3);
    expect(screen.getByText("Stretched pre-earnings positioning.")).toBeInTheDocument();
    expect(screen.getByText(/Pullback holds above 20-day moving average\./i)).toBeInTheDocument();
    expect(screen.getByText(/Gross margins drop below 68%\./i)).toBeInTheDocument();
  });

  it("computes aligned bullish, defensive, selective, and mixed trajectory summaries", () => {
    const { rerender } = render(
      <HorizonCard
        horizons={{
          short: { stance: "BUY", conviction: 4 },
          medium: { stance: "BUY", conviction: 4 },
          long: { stance: "BUY", conviction: 5 },
        }}
      />,
    );
    expect(screen.getByText("Aligned Bullish Trajectory")).toBeInTheDocument();

    rerender(
      <HorizonCard
        horizons={{
          short: { stance: "AVOID", conviction: 4 },
          medium: { stance: "AVOID", conviction: 4 },
          long: { stance: "AVOID", conviction: 3 },
        }}
      />,
    );
    expect(screen.getByText("Defensive Across Horizons")).toBeInTheDocument();

    rerender(
      <HorizonCard
        horizons={{
          short: { stance: "HOLD", conviction: 2 },
          medium: { stance: "NO_EDGE" },
          long: { stance: "HOLD", conviction: 2 },
        }}
      />,
    );
    expect(screen.getByText("Selective / Waiting")).toBeInTheDocument();

    rerender(
      <HorizonCard
        horizons={{
          short: { stance: "BUY", conviction: 4 },
          medium: { stance: "HOLD", conviction: 2 },
          long: { stance: "AVOID", conviction: 3 },
        }}
      />,
    );
    expect(screen.getByText("Mixed Horizon Stances")).toBeInTheDocument();
  });
});

// ── PriceLevelRuler ───────────────────────────────────────────────────────────

describe("PriceLevelRuler", () => {
  it("renders US $ levels (spot + SMA50 + invalidation) with distance pills and markers", () => {
    const { container } = render(
      <PriceLevelRuler
        ticker="NVDA"
        currency="USD"
        spotPrice={196.4}
        sma50={192.17}
        invalidationPrice={192.08}
        signal="BULLISH"
      />,
    );

    const ruler = screen.getByRole("region", { name: "NVDA price level geometry" });
    expect(ruler).toBeInTheDocument();
    expect(screen.getByText("Price-level geometry")).toBeInTheDocument();
    expect(screen.getByText("NVDA")).toBeInTheDocument();
    expect(screen.getAllByText("$196.40").length).toBeGreaterThanOrEqual(1);

    const smaPill = screen.getByTestId("price-ruler-sma50-pill");
    expect(smaPill).toHaveTextContent("+2.2% vs SMA50");
    expect(smaPill.style.backgroundColor).toBe("var(--al-green-bg)");

    const invPill = screen.getByTestId("price-ruler-invalidation-pill");
    expect(invPill).toHaveTextContent("-2.2% to Invalidation");
    expect(invPill.style.backgroundColor).toBe("var(--al-red-bg)");

    expect(container.querySelector('[data-level-marker="spot"]')).not.toBeNull();
    expect(container.querySelector('[data-level-marker="sma50"]')).not.toBeNull();
    expect(container.querySelector('[data-level-marker="invalidation"]')).not.toBeNull();
    expect(screen.getByText("Stop")).toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-risk-zone")).toBeInTheDocument();
    expect(screen.getByTestId("price-ruler-trend-zone")).toBeInTheDocument();

    const legendItems = container.querySelectorAll("[data-level-legend]");
    expect(legendItems).toHaveLength(3);
    expect(within(legendItems[0] as HTMLElement).getByText("Invalidation")).toBeInTheDocument();
    expect(within(legendItems[0] as HTMLElement).getByText("$192.08")).toBeInTheDocument();
    expect(within(legendItems[1] as HTMLElement).getByText("50d SMA")).toBeInTheDocument();
    expect(within(legendItems[2] as HTMLElement).getByText("Spot")).toBeInTheDocument();
  });

  it("formats HKEX .HK tickers and HKD currency with HK$ prefix and crimson below-SMA50 pill", () => {
    const { container, rerender } = render(
      <PriceLevelRuler
        ticker="0700.HK"
        spotPrice={388.4}
        sma50={400.0}
        supportPrice={372.0}
        resistancePrice={418.5}
      />,
    );

    expect(screen.getByRole("region", { name: "0700.HK price level geometry" })).toBeInTheDocument();
    expect(screen.getAllByText("HK$388.40").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("HK$372.00")).toBeInTheDocument();
    expect(screen.getByText("HK$400.00")).toBeInTheDocument();
    expect(screen.getByText("HK$418.50")).toBeInTheDocument();

    const smaPill = screen.getByTestId("price-ruler-sma50-pill");
    expect(smaPill).toHaveTextContent("-2.9% vs SMA50");
    expect(smaPill.style.backgroundColor).toBe("var(--al-red-bg)");

    expect(container.querySelector('[data-level-marker="support"]')).not.toBeNull();
    expect(container.querySelector('[data-level-marker="resistance"]')).not.toBeNull();

    rerender(
      <PriceLevelRuler
        ticker="9988"
        currency="HKD"
        spotPrice={112.5}
        sma50={105.0}
      />,
    );
    expect(screen.getAllByText("HK$112.50").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("HK$105.00")).toBeInTheDocument();
  });

  it("returns null gracefully when spotPrice is missing or fewer than 2 valid levels exist", () => {
    const { container, rerender } = render(
      <PriceLevelRuler ticker="NVDA" spotPrice={196.4} />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <PriceLevelRuler ticker="NVDA" spotPrice={null} sma50={190} invalidationPrice={180} />,
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <PriceLevelRuler
        ticker="NVDA"
        spotPrice={196.4}
        sma50={0}
        invalidationPrice={-10}
        supportPrice={Number.NaN}
      />,
    );
    expect(container.firstChild).toBeNull();
  });
});

// ── AgentGallery Track-Record Badges ──────────────────────────────────────────

function renderAgentGalleryWithProviders() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <AgentGallery />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function makePerformanceStub(
  byAgent: PerformanceReport["by_agent"],
): Partial<PerformanceReport> {
  return {
    by_agent: byAgent,
  };
}

describe("AgentGallery Track-Record Badges", () => {
  it("matches by_agent case-insensitively, renders hit bars, awaits unscored desks, and crowns the top performer", async () => {
    mockFetchAgents.mockResolvedValue([
      { id: 1, name: "Supply Chain Analyst", description: "Supply chain lens", is_builtin: true, created_at: "2026-04-01T00:00:00Z" },
      { id: 2, name: "Value Analyst", description: "Fundamentals lens", is_builtin: true, created_at: "2026-04-01T00:00:00Z" },
      { id: 3, name: "Momentum Analyst", description: "Technical lens", is_builtin: true, created_at: "2026-04-01T00:00:00Z" },
      { id: 4, name: "Risk Analyst", description: "Governance lens", is_builtin: true, created_at: "2026-04-01T00:00:00Z" },
    ]);
    mockFetchPerformance.mockResolvedValue(
      makePerformanceStub([
        { key: "supply chain analyst", n: 4, correct: 3, hit_rate: 0.75 },
        { key: "VALUE ANALYST", n: 4, correct: 2, hit_rate: 0.5 },
        { key: "Momentum Analyst", n: 5, correct: 2, hit_rate: 0.4 },
      ]),
    );

    renderAgentGalleryWithProviders();

    expect(await screen.findByText("75.0% hit")).toBeInTheDocument();
    expect(screen.getByText("3/4 scored")).toBeInTheDocument();
    expect(screen.getByText("50.0% hit")).toBeInTheDocument();
    expect(screen.getByText("2/4 scored")).toBeInTheDocument();
    expect(screen.getByText("40.0% hit")).toBeInTheDocument();
    expect(screen.getByText("2/5 scored")).toBeInTheDocument();
    expect(screen.getByText("Awaiting 5d scored calls")).toBeInTheDocument();

    expect(mockFetchPerformance).toHaveBeenCalledWith({
      market: "us",
      source: "analyst",
      horizon: "5",
    });

    const crowns = screen.getAllByTestId("top-performing-desk-badge");
    expect(crowns).toHaveLength(1);
    expect(crowns[0]).toHaveTextContent("Top Performing Desk");

    const supplyBar = screen.getByRole("progressbar", { name: "Supply Chain Analyst 5d hit rate" });
    expect((supplyBar.firstChild as HTMLElement).style.backgroundColor).toBe("var(--al-bullish)");

    const valueBar = screen.getByRole("progressbar", { name: "Value Analyst 5d hit rate" });
    expect((valueBar.firstChild as HTMLElement).style.backgroundColor).toBe("var(--al-amber-bold)");

    const momentumBar = screen.getByRole("progressbar", { name: "Momentum Analyst 5d hit rate" });
    expect((momentumBar.firstChild as HTMLElement).style.backgroundColor).toBe("var(--al-bearish)");
  });

  it("does not display Top Performing Desk badge when no specialist reaches 50% hit rate", async () => {
    mockFetchAgents.mockResolvedValue([
      { id: 1, name: "Momentum Analyst", description: "Technical lens", is_builtin: true, created_at: "2026-04-01T00:00:00Z" },
    ]);
    mockFetchPerformance.mockResolvedValue(
      makePerformanceStub([{ key: "Momentum Analyst", n: 4, correct: 1, hit_rate: 0.25 }]),
    );

    renderAgentGalleryWithProviders();

    expect(await screen.findByText("25.0% hit")).toBeInTheDocument();
    expect(screen.queryByTestId("top-performing-desk-badge")).not.toBeInTheDocument();
  });
});
