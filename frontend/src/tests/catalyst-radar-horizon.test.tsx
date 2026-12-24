/**
 * Unit & component tests for Cycle 161 Track 161B (127th Vitest Suite):
 * PortfolioCatalystRadar Interactive 14d / 45d / 90d Horizon Selector
 *
 * Covers:
 * - Canonical `CATALYST_HORIZON_PRESETS` & `CatalystHorizonPreset` exports
 * - `buildHoldingsCatalystEvents` cutoff accuracy across 14d, 45d, and 90d windows (8d, 30d, 65d, 110d)
 * - Interactive `catalyst-horizon-bar` pill strip (default 45d active, brushed-gold Light/Dark active styling)
 * - Narrowing to 14d urgent window & expanding to 90d quarterly window
 * - Tactile `playDeskSound("tick")` on inactive pill click (silent on active re-click)
 * - Custom initial `horizonDays` prop & render-time prop-sync without stale state
 * - Composition with All / Earnings / Dividends / Unprotected filters, Hide $ privacy mask,
 *   Copy Brief (.md), and RFC-5545 `.ics` Calendar Export
 * - Clear-skies zero-events empty state keeping `catalyst-horizon-bar` reachable to expand back
 * - `print:hidden`, mobile-safe `min-w-0 max-w-full`, zero `.al-glass`, and zero `backdrop-blur`
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildHoldingsCatalystEvents,
  CATALYST_HORIZON_PRESETS,
  clearPortfolioCatalystCache,
  DEFAULT_CATALYST_HORIZON_DAYS,
  PortfolioCatalystRadar,
  type CatalystHorizonPreset,
  type PortfolioCatalystHoldingInput,
} from "@/components/PortfolioCatalystRadar";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

vi.mock("@/lib/api", () => ({
  fetchMarketCatalysts: vi.fn(),
}));

const FIXED_NOW = new Date("2026-12-23T01:00:00Z"); // 09:00 HKT on 2026-12-23

function makeCatalyst(
  overrides: Partial<MarketCatalystItem> & { ticker: string },
): MarketCatalystItem {
  return {
    earnings_date: null,
    days_to_earnings: null,
    is_earnings_estimate: false,
    eps_estimate_avg: null,
    eps_estimate_low: null,
    eps_estimate_high: null,
    revenue_estimate_avg: null,
    ex_dividend_date: null,
    dividend_date: null,
    days_to_dividend: null,
    event_risk_level: "clear",
    ...overrides,
  };
}

const FOUR_HORIZON_HOLDINGS: PortfolioCatalystHoldingInput[] = [
  {
    ticker: "NVDA",
    shares: 100,
    avgCost: 136,
    currency: "USD",
    hasStopArmed: false,
  },
  {
    ticker: "1299.HK",
    shares: 1000,
    avgCost: 68,
    currency: "HKD",
    hasStopArmed: false,
  },
  {
    ticker: "0700.HK",
    shares: 200,
    avgCost: 350,
    currency: "HKD",
    hasStopArmed: false,
  },
  {
    ticker: "MSFT",
    shares: 20,
    avgCost: 430,
    currency: "USD",
    hasStopArmed: true,
  },
];

const FOUR_HORIZON_QUOTES: Record<string, number> = {
  NVDA: 150, // $15,000 -> ±8% = $1,200
  "1299.HK": 72, // HK$72,000
  "0700.HK": 395, // HK$79,000 -> ±8% = HK$6,320
  MSFT: 450, // $9,000 -> ±8% = $720
};

/**
 * 4 holdings spanning all horizon buckets:
 * - NVDA: Earnings in 8d (within 14d / 45d / 90d, ambush risk, unprotected)
 * - 1299.HK: Ex-Div in 30d (within 45d / 90d, excluded at 14d)
 * - 0700.HK: Earnings in 65d (within 90d ONLY, unprotected)
 * - MSFT: Earnings in 110d (excluded across 14d / 45d / 90d)
 */
const FOUR_HORIZON_CATALYSTS: MarketCatalystItem[] = [
  makeCatalyst({
    ticker: "NVDA",
    earnings_date: "2026-12-31",
    days_to_earnings: 8,
    eps_estimate_avg: 0.94,
    event_risk_level: "imminent",
  }),
  makeCatalyst({
    ticker: "1299.HK",
    ex_dividend_date: "2027-01-22",
    days_to_dividend: 30,
    event_risk_level: "dividend_soon",
  }),
  makeCatalyst({
    ticker: "0700.HK",
    earnings_date: "2027-02-26",
    days_to_earnings: 65,
    is_earnings_estimate: true,
    event_risk_level: "approaching",
  }),
  makeCatalyst({
    ticker: "MSFT",
    earnings_date: "2027-04-12",
    days_to_earnings: 110,
    event_risk_level: "clear",
  }),
];

const ACTIVE_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const INACTIVE_EDITORIAL_CLASSES = [
  "border-[var(--al-outline)]",
  "bg-white",
  "text-[var(--al-on-surface-muted)]",
  "hover:border-[var(--al-gold)]/50",
  "dark:bg-[#161e2e]",
] as const;

function assertZeroGlassOrBackdropBlur(root: HTMLElement): void {
  expect(root.querySelector(".al-glass")).toBeNull();
  const nodes = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioCatalystCache();

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T01:00:00Z",
    items: FOUR_HORIZON_CATALYSTS,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioCatalystCache();
});

// ── 1. Pure Preset & Cutoff Tests ────────────────────────────────────────────

describe("CATALYST_HORIZON_PRESETS & buildHoldingsCatalystEvents horizon cutoffs", () => {
  it("exports canonical 14d / 45d / 90d presets with default 45d horizon", () => {
    const presetDays: readonly CatalystHorizonPreset[] =
      CATALYST_HORIZON_PRESETS.map((p) => p.days);
    expect(presetDays).toEqual([14, 45, 90]);
    expect(CATALYST_HORIZON_PRESETS).toEqual([
      { days: 14, label: "14d" },
      { days: 45, label: "45d" },
      { days: 90, label: "90d" },
    ]);
    expect(DEFAULT_CATALYST_HORIZON_DAYS).toBe(45);
  });

  it("filters strictly to <=14d events at the 14d cutoff (8d included; 30d, 65d, 110d excluded)", () => {
    const events = buildHoldingsCatalystEvents(
      FOUR_HORIZON_HOLDINGS,
      FOUR_HORIZON_QUOTES,
      FOUR_HORIZON_CATALYSTS,
      14,
      FIXED_NOW,
    );

    expect(events.map((e) => `${e.ticker}:${e.type}:${e.daysAway}d`)).toEqual([
      "NVDA:earnings:8d",
    ]);
    expect(events[0]?.isAmbushRisk).toBe(true);
  });

  it("includes 8d and 30d events at the 45d cutoff while excluding 65d and 110d", () => {
    const events = buildHoldingsCatalystEvents(
      FOUR_HORIZON_HOLDINGS,
      FOUR_HORIZON_QUOTES,
      FOUR_HORIZON_CATALYSTS,
      45,
      FIXED_NOW,
    );

    expect(events.map((e) => `${e.ticker}:${e.type}:${e.daysAway}d`)).toEqual([
      "NVDA:earnings:8d",
      "1299.HK:dividend:30d",
    ]);
  });

  it("reveals quarterly 65d events at the 90d cutoff while still excluding 110d events", () => {
    const events = buildHoldingsCatalystEvents(
      FOUR_HORIZON_HOLDINGS,
      FOUR_HORIZON_QUOTES,
      FOUR_HORIZON_CATALYSTS,
      90,
      FIXED_NOW,
    );

    expect(events.map((e) => `${e.ticker}:${e.type}:${e.daysAway}d`)).toEqual([
      "NVDA:earnings:8d",
      "1299.HK:dividend:30d",
      "0700.HK:earnings:65d",
    ]);
    expect(events.find((e) => e.ticker === "MSFT")).toBeUndefined();
    expect(events[2]?.isAmbushRisk).toBe(false);
  });

  it("enforces exact inclusive boundaries at 14d, 45d, and 90d and falls back to 45d on invalid horizon", () => {
    const holdings: PortfolioCatalystHoldingInput[] = [
      { ticker: "NVDA", shares: 10, avgCost: 140, currency: "USD" },
      { ticker: "AAPL", shares: 10, avgCost: 220, currency: "USD" },
      { ticker: "0700.HK", shares: 100, avgCost: 350, currency: "HKD" },
      { ticker: "1299.HK", shares: 500, avgCost: 70, currency: "HKD" },
    ];
    const boundaryCatalysts: MarketCatalystItem[] = [
      makeCatalyst({
        ticker: "NVDA",
        earnings_date: "2027-01-06",
        days_to_earnings: 14,
      }),
      makeCatalyst({
        ticker: "AAPL",
        earnings_date: "2027-02-06",
        days_to_earnings: 45,
      }),
      makeCatalyst({
        ticker: "0700.HK",
        ex_dividend_date: "2027-03-23",
        days_to_dividend: 90,
      }),
      makeCatalyst({
        ticker: "1299.HK",
        earnings_date: "2027-03-24",
        days_to_earnings: 91,
      }),
    ];

    expect(
      buildHoldingsCatalystEvents(holdings, null, boundaryCatalysts, 14, FIXED_NOW).map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA"]);
    expect(
      buildHoldingsCatalystEvents(holdings, null, boundaryCatalysts, 45, FIXED_NOW).map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA", "AAPL"]);
    expect(
      buildHoldingsCatalystEvents(holdings, null, boundaryCatalysts, 90, FIXED_NOW).map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA", "AAPL", "0700.HK"]);
    // Invalid horizon (NaN / negative) falls back cleanly to 45d
    expect(
      buildHoldingsCatalystEvents(holdings, null, boundaryCatalysts, Number.NaN, FIXED_NOW).map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA", "AAPL"]);
    expect(
      buildHoldingsCatalystEvents(holdings, null, boundaryCatalysts, -10, FIXED_NOW).map(
        (e) => e.ticker,
      ),
    ).toEqual(["NVDA", "AAPL"]);
  });
});

// ── 2. Interactive Horizon Selector Component Tests ──────────────────────────

describe("PortfolioCatalystRadar interactive 14d / 45d / 90d horizon selector", () => {
  it("renders catalyst-horizon-bar with Window label, default 45d active brushed-gold pill, and solid editorial inactive pills", async () => {
    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const bar = await screen.findByTestId("catalyst-horizon-bar");
    expect(bar).toHaveTextContent("Window");

    const pill14 = screen.getByTestId("catalyst-horizon-14");
    const pill45 = screen.getByTestId("catalyst-horizon-45");
    const pill90 = screen.getByTestId("catalyst-horizon-90");

    expect(pill14).toHaveTextContent("14d");
    expect(pill45).toHaveTextContent("45d");
    expect(pill90).toHaveTextContent("90d");

    expect(pill45).toHaveAttribute("aria-pressed", "true");
    expect(pill45).toHaveAttribute("data-active", "true");
    expect(pill14).toHaveAttribute("aria-pressed", "false");
    expect(pill90).toHaveAttribute("aria-pressed", "false");

    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(pill45.className).toContain(cls);
    }
    for (const cls of INACTIVE_EDITORIAL_CLASSES) {
      expect(pill14.className).toContain(cls);
      expect(pill90.className).toContain(cls);
    }

    const radar = screen.getByTestId("portfolio-catalyst-radar");
    expect(radar).toHaveTextContent("MY HOLDINGS CATALYST RADAR (45D)");
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();
  });

  it("narrows immediately to urgent <=14d catalysts when clicking 14d", async () => {
    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const pill14 = await screen.findByTestId("catalyst-horizon-14");
    fireEvent.click(pill14);

    expect(pill14).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("catalyst-horizon-45")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveTextContent(
      "MY HOLDINGS CATALYST RADAR (14D)",
    );
    expect(screen.getByTestId("catalyst-radar-ambush-pill")).toHaveTextContent(
      "1 Earnings ≤14d · Verify Stop",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();
  });

  it("expands to reveal quarterly 65d events when clicking 90d while keeping 110d excluded and updating Arm All count", async () => {
    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        onArmStop={vi.fn()}
        now={FIXED_NOW}
      />,
    );

    await screen.findByTestId("catalyst-horizon-bar");
    expect(screen.getByTestId("catalyst-radar-arm-all-btn")).toHaveTextContent(
      "Arm All (2)",
    );

    const pill90 = screen.getByTestId("catalyst-horizon-90");
    fireEvent.click(pill90);

    expect(pill90).toHaveAttribute("aria-pressed", "true");
    for (const cls of ACTIVE_GOLD_CLASSES) {
      expect(pill90.className).toContain(cls);
    }
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveTextContent(
      "MY HOLDINGS CATALYST RADAR (90D)",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-MSFT-earnings"),
    ).not.toBeInTheDocument();
    // 3 unprotected visible holdings now: NVDA, 1299.HK, 0700.HK
    expect(screen.getByTestId("catalyst-radar-arm-all-btn")).toHaveTextContent(
      "Arm All (3)",
    );
  });

  it('fires playDeskSound("tick") on inactive pill click and stays silent on active re-click', async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const pill45 = await screen.findByTestId("catalyst-horizon-45");
    const pill14 = screen.getByTestId("catalyst-horizon-14");
    const pill90 = screen.getByTestId("catalyst-horizon-90");

    // Re-clicking already-active 45d pill -> silent
    fireEvent.click(pill45);
    expect(soundSpy).not.toHaveBeenCalled();

    // Clicking inactive 14d pill -> tick
    fireEvent.click(pill14);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Re-clicking active 14d pill -> silent
    fireEvent.click(pill14);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Clicking inactive 90d pill -> tick
    fireEvent.click(pill90);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Re-clicking active 90d pill -> silent
    fireEvent.click(pill90);
    expect(soundSpy).toHaveBeenCalledTimes(2);
  });

  it("respects custom initial horizonDays props (14, 90, and custom 30)", async () => {
    // 1. Initial horizonDays={14}
    const view14 = render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        horizonDays={14}
        now={FIXED_NOW}
      />,
    );
    expect(await screen.findByTestId("catalyst-horizon-14")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveTextContent(
      "MY HOLDINGS CATALYST RADAR (14D)",
    );
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();
    view14.unmount();

    // 2. Initial horizonDays={90}
    const view90 = render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        horizonDays={90}
        now={FIXED_NOW}
      />,
    );
    expect(await screen.findByTestId("catalyst-horizon-90")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
    view90.unmount();

    // 3. Initial custom non-preset horizonDays={30}
    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        horizonDays={30}
        now={FIXED_NOW}
      />,
    );
    await screen.findByTestId("catalyst-horizon-bar");
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveTextContent(
      "MY HOLDINGS CATALYST RADAR (30D)",
    );
    expect(screen.getByTestId("catalyst-horizon-14")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("catalyst-horizon-45")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("catalyst-horizon-90")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();
  });

  it("syncs cleanly when parent horizonDays prop changes while preserving user selection across unrelated rerenders", async () => {
    const { rerender } = render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        horizonDays={45}
        now={FIXED_NOW}
      />,
    );

    await screen.findByTestId("catalyst-horizon-bar");
    // User manually selects 90d
    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    expect(screen.getByTestId("catalyst-horizon-90")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();

    // Unrelated prop update (armedStopTickers changes while horizonDays stays 45) preserves user's 90d selection
    rerender(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        armedStopTickers={["NVDA"]}
        horizonDays={45}
        now={FIXED_NOW}
      />,
    );
    expect(screen.getByTestId("catalyst-horizon-90")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();

    // Parent explicitly updates horizonDays prop 45 -> 14 -> syncs synchronously during render
    rerender(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        armedStopTickers={["NVDA"]}
        horizonDays={14}
        now={FIXED_NOW}
      />,
    );
    expect(screen.getByTestId("catalyst-horizon-14")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();
  });

  it("composes cleanly with All / Earnings / Dividends / Unprotected filters across 14d, 45d, and 90d transitions", async () => {
    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    // At default 45d: All (2), Earnings (1), Dividends (1), ≤14d Urgent (1), Unprotected (1)
    await screen.findByTestId("catalyst-radar-filter-bar");
    expect(screen.getByTestId("catalyst-filter-all")).toHaveTextContent("All (2)");
    expect(screen.getByTestId("catalyst-filter-earnings")).toHaveTextContent(
      "Earnings (1)",
    );
    expect(screen.getByTestId("catalyst-filter-dividend")).toHaveTextContent(
      "Dividends (1)",
    );
    expect(screen.getByTestId("catalyst-filter-unprotected")).toHaveTextContent(
      "Unprotected (1)",
    );

    // Select Unprotected at 45d -> shows NVDA only
    fireEvent.click(screen.getByTestId("catalyst-filter-unprotected"));
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();

    // Expand to 90d while Unprotected is active -> reveals 0700.HK unprotected earnings too (Unprotected (2))
    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    expect(screen.getByTestId("catalyst-filter-all")).toHaveTextContent("All (3)");
    expect(screen.getByTestId("catalyst-filter-earnings")).toHaveTextContent(
      "Earnings (2)",
    );
    expect(screen.getByTestId("catalyst-filter-unprotected")).toHaveTextContent(
      "Unprotected (2)",
    );
    expect(screen.getByTestId("catalyst-filter-unprotected")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();

    // Switch filter to Dividends -> shows 1299.HK only
    fireEvent.click(screen.getByTestId("catalyst-filter-dividend"));
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-NVDA-earnings"),
    ).not.toBeInTheDocument();

    // Narrow to 14d (0 dividends in 14d) -> derived filter gracefully shows NVDA (no dead-end empty list)
    fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-filter-bar"),
    ).not.toBeInTheDocument();
  });

  it("preserves Hide $ privacy mask across 14d, 45d, and 90d horizon switches", async () => {
    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const privacyBtn = await screen.findByTestId("catalyst-radar-privacy-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");

    // 45d rows masked
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toHaveTextContent("Hold 100 sh · ±8% move ≈ ••••");
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toHaveTextContent("Hold 1,000 sh · Position ••••");

    // Expand to 90d -> newly revealed 0700.HK 65d earnings row is ALSO masked!
    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    const tencentRow = screen.getByTestId(
      "catalyst-radar-row-0700.HK-earnings",
    );
    expect(tencentRow).toHaveTextContent("Hold 200 sh · ±8% move ≈ ••••");
    expect(tencentRow).not.toHaveTextContent("HK$6,320");

    // Narrow to 14d -> NVDA remains masked
    fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
    const nvdaRow = screen.getByTestId("catalyst-radar-row-NVDA-earnings");
    expect(nvdaRow).toHaveTextContent("Hold 100 sh · ±8% move ≈ ••••");
    expect(nvdaRow).not.toHaveTextContent("$1,200");
  });

  it("updates Copy Brief (.md) payload to match the active horizon and respects Hide $ redaction", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioCatalystRadar
        holdings={FOUR_HORIZON_HOLDINGS}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    await screen.findByTestId("catalyst-horizon-bar");

    // 1. Switch to 14d and copy -> ONLY NVDA (8d) included
    fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("catalyst-radar-copy-btn"));
      await Promise.resolve();
    });

    const md14 = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md14).toContain("NVDA");
    expect(md14).toContain("±$1,200");
    expect(md14).not.toContain("1299.HK");
    expect(md14).not.toContain("0700.HK");

    // 2. Switch to 90d, enable Hide $, and copy -> includes NVDA + 1299.HK + 0700.HK with [Hidden] stakes
    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    fireEvent.click(screen.getByTestId("catalyst-radar-privacy-btn"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("catalyst-radar-copy-btn"));
      await Promise.resolve();
    });

    const md90 = copySpy.mock.calls[1]?.[0] ?? "";
    expect(md90).toContain("NVDA");
    expect(md90).toContain("1299.HK");
    expect(md90).toContain("0700.HK");
    expect(md90).not.toContain("MSFT");
    expect(md90).toContain("[Hidden]");
    expect(md90).not.toContain("HK$6,320");
    expect(md90).not.toContain("$1,200");
  });

  it("updates RFC-5545 .ics Calendar Export events immediately when switching between 14d and 90d", async () => {
    const capturedBlobs: Blob[] = [];
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        if (obj instanceof Blob) {
          capturedBlobs.push(obj);
        }
        return "blob:mock-horizon-ics";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      render(
        <PortfolioCatalystRadar
          holdings={FOUR_HORIZON_HOLDINGS}
          liveQuotesByTicker={FOUR_HORIZON_QUOTES}
          now={FIXED_NOW}
        />,
      );

      await screen.findByTestId("catalyst-horizon-bar");

      // Export at 14d -> only NVDA (2026-12-31)
      fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
      fireEvent.click(screen.getByTestId("portfolio-catalyst-ics-btn"));

      // Export at 90d -> NVDA + 1299.HK (2027-01-22) + 0700.HK (2027-02-26), excluding MSFT (2027-04-12)
      fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
      fireEvent.click(screen.getByTestId("portfolio-catalyst-ics-btn"));

      expect(capturedBlobs).toHaveLength(2);
      const ics14 = await capturedBlobs[0].text();
      const ics90 = await capturedBlobs[1].text();

      expect(ics14).toContain("NVDA Earnings");
      expect(ics14).not.toContain("1299.HK");
      expect(ics14).not.toContain("0700.HK");

      expect(ics90).toContain("NVDA Earnings");
      expect(ics90).toContain("1299.HK Ex-Dividend");
      expect(ics90).toContain("0700.HK Earnings");
      expect(ics90).toContain("DTSTART;TZID=Asia/Hong_Kong:20270226T083000");
      expect(ics90).not.toContain("MSFT");
    } finally {
      clickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("handles zero-events 14d Clear-skies state cleanly while keeping catalyst-horizon-bar reachable to expand back to 45d and 90d", async () => {
    // Only 30d and 65d catalysts (ZERO events within 14d!)
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-23T01:00:00Z",
      items: [
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-22",
          days_to_dividend: 30,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-02-26",
          days_to_earnings: 65,
          event_risk_level: "approaching",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[FOUR_HORIZON_HOLDINGS[1], FOUR_HORIZON_HOLDINGS[2]]}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    // Default 45d -> active state showing 1299.HK (30d)
    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    expect(radar).toHaveAttribute("data-state", "active");
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();

    // Click 14d -> transitions cleanly into Clear-skies empty state WITH horizon bar still reachable!
    fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
    const clearRadar = screen.getByTestId("portfolio-catalyst-radar");
    expect(clearRadar).toHaveAttribute("data-state", "clear");
    expect(screen.getByTestId("catalyst-radar-clear-skies")).toHaveTextContent(
      "No holdings earnings or ex-dividend dates in the next 14 days · Clear skies",
    );
    expect(screen.getByTestId("catalyst-horizon-bar")).toBeInTheDocument();
    expect(screen.getByTestId("catalyst-horizon-14")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Click 45d from Clear-skies ribbon -> expands right back to active radar!
    fireEvent.click(screen.getByTestId("catalyst-horizon-45"));
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveAttribute(
      "data-state",
      "active",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();

    // Click 14d again -> back to Clear-skies, then jump straight to 90d -> shows both 30d & 65d!
    fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveAttribute(
      "data-state",
      "clear",
    );
    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveAttribute(
      "data-state",
      "active",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
  });

  it("allows expanding from an initial 45d Clear-skies ribbon to 90d when only quarterly catalysts exist", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-23T01:00:00Z",
      items: [
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-02-26",
          days_to_earnings: 65,
          event_risk_level: "approaching",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[FOUR_HORIZON_HOLDINGS[2]]}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    expect(radar).toHaveAttribute("data-state", "clear");
    expect(screen.getByTestId("catalyst-radar-clear-skies")).toHaveTextContent(
      "No holdings earnings or ex-dividend dates in the next 45 days · Clear skies",
    );
    expect(screen.getByTestId("catalyst-horizon-45")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    expect(screen.getByTestId("portfolio-catalyst-radar")).toHaveAttribute(
      "data-state",
      "active",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
  });

  it("carries print:hidden, mobile-safe min-w-0 max-w-full flex-wrap layout, and zero .al-glass / zero backdrop-blur across active and clear states", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-23T01:00:00Z",
      items: [
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-22",
          days_to_dividend: 30,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-02-26",
          days_to_earnings: 65,
          event_risk_level: "approaching",
        }),
      ],
    });

    const { container } = render(
      <PortfolioCatalystRadar
        holdings={[FOUR_HORIZON_HOLDINGS[1], FOUR_HORIZON_HOLDINGS[2]]}
        liveQuotesByTicker={FOUR_HORIZON_QUOTES}
        now={FIXED_NOW}
      />,
    );

    // Active state (45d)
    const activeBar = await screen.findByTestId("catalyst-horizon-bar");
    expect(activeBar.className).toContain("print:hidden");
    expect(activeBar.className).toContain("flex");
    expect(activeBar.className).toContain("min-w-0");
    expect(activeBar.className).toContain("max-w-full");
    expect(activeBar.className).toContain("flex-wrap");
    expect(activeBar.className).toContain("gap-1");
    assertZeroGlassOrBackdropBlur(container);

    // Active state (90d)
    fireEvent.click(screen.getByTestId("catalyst-horizon-90"));
    assertZeroGlassOrBackdropBlur(container);

    // Clear-skies empty state (14d)
    fireEvent.click(screen.getByTestId("catalyst-horizon-14"));
    const clearBar = screen.getByTestId("catalyst-horizon-bar");
    expect(clearBar.className).toContain("print:hidden");
    expect(clearBar.className).toContain("min-w-0");
    expect(clearBar.className).toContain("max-w-full");
    expect(clearBar.className).toContain("flex-wrap");
    assertZeroGlassOrBackdropBlur(container);
  });
});
