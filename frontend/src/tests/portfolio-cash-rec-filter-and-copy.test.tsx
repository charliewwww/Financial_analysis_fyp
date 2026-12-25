/**
 * Unit & component tests for Cycle 186 — Track 186C:
 * PortfolioCopilotPanel Idle-Cash Deployment Dual-Market Filter (All / HKEX / US)
 * and 1-Click Privacy-Safe Copy Cash Plan (`portfolio-rec-market-filter`,
 * `portfolio-rec-copy-btn`, `filterCashDeploymentRecsByMarket`,
 * `buildCashDeploymentMarkdown`).
 */

import fs from "node:fs";
import path from "node:path";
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildCashDeploymentMarkdown,
  filterCashDeploymentRecsByMarket,
  PortfolioCopilotPanel,
  type CashDeploymentRecommendation,
  type CashRecMarketFilter,
} from "@/components/PortfolioCopilotPanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import * as tearSheet from "@/lib/tear-sheet";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/portfolio",
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
}));

const FORBIDDEN_SURFACE_TOKEN = ["al", "glass"].join("-");
const FORBIDDEN_FILTER_TOKEN = ["backdrop", "blur"].join("-");

const BRUSHED_GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_COPIED_CLASSES = [
  "border-emerald-600",
  "bg-emerald-600",
  "text-white",
  "dark:border-emerald-500",
  "dark:bg-emerald-500",
  "dark:text-slate-950",
] as const;

function makeRec(
  overrides: Partial<CashDeploymentRecommendation> & { ticker: string },
): CashDeploymentRecommendation {
  const isHk = overrides.ticker.trim().toUpperCase().endsWith(".HK");
  return {
    currency: isHk ? "HKD" : "USD",
    currencyPrefix: isHk ? "HK$" : "$",
    consensusSignal: "BULLISH",
    evidencePct: isHk ? 90 : 87,
    spotPrice: isHk ? 98 : 196,
    pullbackEntry: isHk ? 93 : 188,
    stopPrice: isHk ? 86 : 174,
    targetPrice: isHk ? 112 : 230,
    riskReward: isHk ? 2.7 : 3.0,
    boardLotSize: isHk ? 100 : null,
    boardLots: isHk ? 4 : null,
    suggestedShares: isHk ? 400 : 22,
    estimatedCost: isHk ? 37200 : 4136,
    existingWeightPct: 0,
    daysToEarnings: 42,
    diversificationTag: isHk ? "Diversifies HKEX" : "New US Exposure",
    reason: isHk
      ? "Bullish · 90% evid · 2.7:1 R:R — stage 4 lots (400 sh) near HK$93.00."
      : "Bullish · 87% evid · 3.0:1 R:R — stage 22 sh near $188.00.",
    score: isHk ? 96 : 93,
    ...overrides,
  };
}

function makeCard(
  overrides: Partial<SignalCard> & {
    ticker: string;
    signal: Signal;
    spot?: number;
    support?: number;
    resistance?: number;
    sma20?: number;
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, sma20, ...rest } =
    overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;
  if (sma20 != null) techRow.sma_20 = sma20;
  const technical_snapshot = Object.keys(techRow).length > 1 ? [techRow] : [];

  return {
    id: 1,
    ticker,
    run_id: "run-186c",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
    key_risk: rest.key_risk ?? null,
    confidence: 0.88,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot,
    created_at: "2026-12-24T00:00:00Z",
    status: "published",
    ...rest,
  };
}

function getVisibleRecTickers(section: HTMLElement): string[] {
  return Array.from(
    section.querySelectorAll<HTMLElement>('[data-testid^="portfolio-rec-card-"]'),
  ).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("portfolio-rec-card-", ""),
  );
}

function installDefaultDualMarketMocks() {
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 101,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 390,
        sma20: 382,
        support: 365,
        resistance: 445,
        confidence: 0.88,
      }),
      makeCard({
        id: 102,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 148,
        sma20: 142,
        support: 134,
        resistance: 175,
        confidence: 0.86,
      }),
      makeCard({
        id: 103,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 442,
        sma20: 438,
        support: 420,
        resistance: 470,
        confidence: 0.78,
      }),
      makeCard({
        id: 104,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 71,
        sma20: 69,
        support: 65,
        resistance: 82,
        confidence: 0.82,
      }),
      makeCard({
        id: 105,
        ticker: "9988.HK",
        signal: "BULLISH",
        spot: 96,
        sma20: 93,
        support: 86,
        resistance: 112,
        confidence: 0.9,
      }),
      makeCard({
        id: 106,
        ticker: "AVGO",
        signal: "BULLISH",
        spot: 195,
        sma20: 188,
        support: 174,
        resistance: 230,
        confidence: 0.87,
      }),
      makeCard({
        id: 107,
        ticker: "3690.HK",
        signal: "BULLISH",
        spot: 158,
        sma20: 152,
        support: 140,
        resistance: 188,
        confidence: 0.89,
      }),
    ],
    total: 7,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 4,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 395,
            change_1d_pct: 1.4,
            change_1w_pct: 3.1,
            volume: 12000000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 72,
            change_1d_pct: 0.8,
            change_1w_pct: 1.9,
            volume: 9000000,
            error: null,
          },
          {
            ticker: "9988.HK",
            sectors: [],
            price: 98,
            change_1d_pct: 2.1,
            change_1w_pct: 4.0,
            volume: 18000000,
            error: null,
          },
          {
            ticker: "3690.HK",
            sectors: [],
            price: 160,
            change_1d_pct: 1.6,
            change_1w_pct: 3.5,
            volume: 15000000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 3,
      rows: [
        {
          ticker: "NVDA",
          sectors: [],
          price: 150,
          change_1d_pct: 1.8,
          change_1w_pct: 4.5,
          volume: 45000000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 445,
          change_1d_pct: 0.5,
          change_1w_pct: 1.2,
          volume: 18000000,
          error: null,
        },
        {
          ticker: "AVGO",
          sectors: [],
          price: 196,
          change_1d_pct: 1.2,
          change_1w_pct: 2.8,
          volume: 14000000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-24T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-24T00:00:00Z",
    items: [],
  });
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  deskAudio.setDeskSoundEnabled(false);
  installDefaultDualMarketMocks();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  resetPersonalRiskProfile();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── 1. Pure Helper: filterCashDeploymentRecsByMarket ─────────────────────────

describe("filterCashDeploymentRecsByMarket (pure helper)", () => {
  it("1. returns a fresh non-mutated shallow copy for default and explicit 'all', including empty arrays", () => {
    const sample = [
      makeRec({ ticker: "9988.HK" }),
      makeRec({ ticker: "AVGO" }),
    ];

    const defaultRes = filterCashDeploymentRecsByMarket(sample);
    const allRes = filterCashDeploymentRecsByMarket(sample, "all");
    const emptyInput: CashDeploymentRecommendation[] = [];
    const emptyRes = filterCashDeploymentRecsByMarket(emptyInput, "all");

    expect(defaultRes).toEqual(sample);
    expect(defaultRes).not.toBe(sample);
    expect(allRes).toEqual(sample);
    expect(allRes).not.toBe(sample);
    expect(emptyRes).toEqual([]);
    expect(emptyRes).not.toBe(emptyInput);
  });

  it("2. detects HKEX recommendations canonically via *.HK suffix, currency === 'HKD', or market === 'HKEX'", () => {
    const recs: Array<{ ticker: string; currency?: string; market?: string }> = [
      { ticker: " 0700.hk " },
      { ticker: "CUSTOM_HK1", currency: "HKD" },
      { ticker: "CUSTOM_HK2", market: "HKEX" },
      { ticker: "NVDA", currency: "USD", market: "US" },
      { ticker: "AVGO" },
    ];

    const hkOnly = filterCashDeploymentRecsByMarket(recs, "hkex");
    expect(hkOnly.map((r) => r.ticker)).toEqual([
      " 0700.hk ",
      "CUSTOM_HK1",
      "CUSTOM_HK2",
    ]);
  });

  it("3. filters 'us' to retain strictly non-HKEX items in original order without mutating the source array", () => {
    const sample = [
      makeRec({ ticker: "9988.HK" }),
      makeRec({ ticker: "AVGO" }),
      makeRec({ ticker: "3690.HK" }),
      makeRec({ ticker: "MSFT", currency: "USD" }),
    ];
    const snapshot = sample.map((r) => r.ticker);

    const usFilter: CashRecMarketFilter = "us";
    const usOnly = filterCashDeploymentRecsByMarket(sample, usFilter);

    expect(usOnly.map((r) => r.ticker)).toEqual(["AVGO", "MSFT"]);
    expect(sample.map((r) => r.ticker)).toEqual(snapshot);
  });

  it("4. handles case-insensitive currency/market fields and repeated filter passes deterministically", () => {
    const mixed = [
      { ticker: "1299.hk", currency: "usd", market: "us" },
      { ticker: "AIA_PROXY", currency: "hkd" },
      { ticker: "TENCENT_PROXY", market: "hkex" },
      { ticker: "aapl", currency: "usd", market: "us" },
    ];

    expect(
      filterCashDeploymentRecsByMarket(mixed, "hkex").map((r) => r.ticker),
    ).toEqual(["1299.hk", "AIA_PROXY", "TENCENT_PROXY"]);
    expect(
      filterCashDeploymentRecsByMarket(mixed, "us").map((r) => r.ticker),
    ).toEqual(["aapl"]);
  });
});

// ── 2. Pure Helper: buildCashDeploymentMarkdown ──────────────────────────────

describe("buildCashDeploymentMarkdown (pure helper)", () => {
  it("5. builds the institutional Markdown table with exact heading, 6 columns, HKEX board lots, US shares, and ticket levels", () => {
    const recs = [
      makeRec({ ticker: "9988.HK" }),
      makeRec({ ticker: "AVGO" }),
    ];
    const md = buildCashDeploymentMarkdown({
      recs,
      marketFilter: "all",
      hideMoney: false,
      now: new Date("2026-12-24T09:15:00Z"),
    });

    expect(md).toContain("# MarketPulse Idle-Cash Deployment Plan (2026-12-24)");
    expect(md).toContain("> Scope: All Markets (HKEX + US) · 2 ideas");
    expect(md).toContain(
      "| Ticker | Market | Signal | Conviction | Suggested Ticket | Action |",
    );
    expect(md).toContain("| --- | --- | --- | --- | --- | --- |");
    expect(md).toContain(
      "| 9988.HK | HKEX | BULLISH | 90% evid · 2.7:1 R:R | 4 lots (400 sh) · Est. HK$37,200 | Diversifies HKEX · Entry HK$93.00 / Stop HK$86.00 (+20.4% upside) |",
    );
    expect(md).toContain(
      "| AVGO | US | BULLISH | 87% evid · 3.0:1 R:R | 22 sh · Est. $4,136 | New US Exposure · Entry $188.00 / Stop $174.00 (+22.3% upside) |",
    );
  });

  it("6. scopes output rows and scope header cleanly for 'hkex' and 'us' filters without mutating recs", () => {
    const recs = [
      makeRec({ ticker: "9988.HK" }),
      makeRec({ ticker: "AVGO" }),
    ];
    const snapshot = recs.map((r) => r.ticker);

    const hkMd = buildCashDeploymentMarkdown({
      recs,
      marketFilter: "hkex",
      now: new Date("2026-12-24T09:15:00Z"),
    });
    expect(hkMd).toContain("> Scope: HKEX Only · 1 idea");
    expect(hkMd).toContain("| 9988.HK | HKEX |");
    expect(hkMd).not.toContain("| AVGO |");

    const usMd = buildCashDeploymentMarkdown({
      recs,
      marketFilter: "us",
      now: new Date("2026-12-24T09:15:00Z"),
    });
    expect(usMd).toContain("> Scope: US Only · 1 idea");
    expect(usMd).toContain("| AVGO | US |");
    expect(usMd).not.toContain("| 9988.HK |");
    expect(recs.map((r) => r.ticker)).toEqual(snapshot);
  });

  it("7. masks ALL dollar/HK$ ticket costs, levels, and share/lot counts to •••• with ZERO $ or HK$ leaks when hideMoney is true", () => {
    const recs = [
      makeRec({
        ticker: "9988.HK",
        diversificationTag: "Diversifies HKEX ($50k cap)",
      }),
      makeRec({
        ticker: "AVGO",
        diversificationTag: "New US Exposure (HK$300k desk)",
      }),
    ];

    const md = buildCashDeploymentMarkdown({
      recs,
      marketFilter: "all",
      hideMoney: true,
      now: new Date("2026-12-24T09:15:00Z"),
    });

    expect(md).toContain("Privacy mask active");
    expect(md).toContain("| 9988.HK | HKEX | BULLISH | 90% evid · 2.7:1 R:R | •••• |");
    expect(md).toContain("| AVGO | US | BULLISH | 87% evid · 3.0:1 R:R | •••• |");
    expect(md).toContain("Entry •••• / Stop •••• (+20.4% upside)");
    expect(md).toContain("Entry •••• / Stop •••• (+22.3% upside)");

    // Zero $ or HK$ leaks anywhere in the Markdown
    expect(md).not.toContain("$");
    expect(md).not.toContain("HK$");
    // Zero share/lot or ticket cost leaks
    expect(md).not.toContain("400");
    expect(md).not.toContain("4 lots");
    expect(md).not.toContain("22 sh");
    expect(md).not.toContain("37,200");
    expect(md).not.toContain("4,136");
    expect(md).not.toContain("93.00");
    expect(md).not.toContain("188.00");
  });

  it("8. handles omitted/invalid Date, null optional metrics, non-finite numbers, and pipe/newline escaping cleanly", () => {
    const edgeRec = makeRec({
      ticker: "MSFT",
      consensusSignal: null,
      evidencePct: null,
      riskReward: null,
      stopPrice: null,
      targetPrice: null,
      suggestedShares: Number.NaN,
      estimatedCost: Number.POSITIVE_INFINITY,
      daysToEarnings: 6,
      diversificationTag: "Core | Cloud\nAnchor",
    });

    const md = buildCashDeploymentMarkdown({
      recs: [edgeRec],
      marketFilter: "us",
      now: new Date("invalid-date-value"),
    });

    expect(md).toMatch(
      /^# MarketPulse Idle-Cash Deployment Plan \(\d{4}-\d{2}-\d{2}\)/,
    );
    expect(md).not.toContain("Invalid");
    expect(md).not.toContain("NaN");
    expect(md).not.toContain("Infinity");
    expect(md).toContain("| MSFT | US | — | — | 0 sh · Est. $0 |");
    expect(md).toContain("Core \\| Cloud Anchor");
    expect(md).toContain("Earnings 6d");
  });

  it("9. emits a valid empty-state Markdown table with zero crashes when no recommendations match", () => {
    const md = buildCashDeploymentMarkdown({
      recs: [makeRec({ ticker: "AVGO" })],
      marketFilter: "hkex",
      hideMoney: true,
      now: new Date("2026-12-24T10:00:00Z"),
    });

    expect(md).toContain("# MarketPulse Idle-Cash Deployment Plan (2026-12-24)");
    expect(md).toContain("> Scope: HKEX Only · 0 ideas · Privacy mask active");
    expect(md).toContain(
      "| Ticker | Market | Signal | Conviction | Suggested Ticket | Action |",
    );
    expect(md).toContain("| — | — | — | — | — | No matching deployment ideas |");
    expect(md).not.toContain("$");
  });
});

// ── 3. Conditional Dual-Market Filter UI ─────────────────────────────────────

describe("PortfolioCopilotPanel conditional dual-market filter (portfolio-rec-market-filter)", () => {
  it("10. hides both portfolio-rec-market-filter and portfolio-rec-copy-btn when no idle-cash recommendations qualify", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 136,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 0, idleCashHkd: 0 });

    render(<PortfolioCopilotPanel />);

    await waitFor(() => {
      expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    expect(
      within(section).queryByTestId("portfolio-rec-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(section).queryByTestId("portfolio-rec-copy-btn"),
    ).not.toBeInTheDocument();
  });

  it("11. hides portfolio-rec-market-filter when recommendations are single-market only while keeping portfolio-rec-copy-btn visible", async () => {
    // Only HKD idle cash -> only HKEX recommendations qualify
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    setPortfolioIdleCash({ idleCashUsd: 0, idleCashHkd: 120000 });

    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-card-9988.HK"),
      ).toBeInTheDocument();
    });

    expect(
      within(section).queryByTestId("portfolio-rec-market-filter"),
    ).not.toBeInTheDocument();
    expect(
      within(section).getByTestId("portfolio-rec-copy-btn"),
    ).toBeInTheDocument();
  });

  it("12. renders portfolio-rec-market-filter with accurate All/HKEX/US counts, ARIA role/label, and solid brushed-gold active styling when both markets qualify", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-market-filter"),
      ).toBeInTheDocument();
    });

    const filterGroup = within(section).getByTestId(
      "portfolio-rec-market-filter",
    );
    expect(filterGroup).toHaveAttribute("role", "group");
    expect(filterGroup).toHaveAttribute(
      "aria-label",
      "Filter cash deployment ideas by market",
    );
    expect(filterGroup).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "gap-1",
    );

    const allBtn = within(filterGroup).getByTestId("portfolio-rec-market-all");
    const hkBtn = within(filterGroup).getByTestId("portfolio-rec-market-hkex");
    const usBtn = within(filterGroup).getByTestId("portfolio-rec-market-us");

    // 3 total recs: 2 HKEX (9988.HK, 3690.HK) + 1 US (AVGO)
    const visibleTickers = getVisibleRecTickers(section);
    const hkCount = visibleTickers.filter((t) => t.endsWith(".HK")).length;
    const usCount = visibleTickers.length - hkCount;
    expect(hkCount).toBeGreaterThan(0);
    expect(usCount).toBeGreaterThan(0);

    expect(allBtn).toHaveTextContent(`All (${visibleTickers.length})`);
    expect(hkBtn).toHaveTextContent(`HKEX (${hkCount})`);
    expect(usBtn).toHaveTextContent(`US (${usCount})`);

    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("data-active", "false");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn).toHaveAttribute("data-active", "false");

    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(allBtn.className).toContain(cls);
    }
  });

  it("13. filters cards live across All -> HKEX -> US -> All and fires playDeskSound('tick') strictly on filter change", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => true);

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-market-filter"),
      ).toBeInTheDocument();
    });

    const allBtn = within(section).getByTestId("portfolio-rec-market-all");
    const hkBtn = within(section).getByTestId("portfolio-rec-market-hkex");
    const usBtn = within(section).getByTestId("portfolio-rec-market-us");

    // Clicking already-active All pill does NOT fire tick
    soundSpy.mockClear();
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to HKEX
    fireEvent.click(hkBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("data-active", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(allBtn).toHaveAttribute("data-active", "false");
    for (const cls of BRUSHED_GOLD_ACTIVE_CLASSES) {
      expect(hkBtn.className).toContain(cls);
    }
    const hkVisible = getVisibleRecTickers(section);
    expect(hkVisible.length).toBeGreaterThan(0);
    expect(hkVisible.every((t) => t.endsWith(".HK"))).toBe(true);

    // Clicking already-active HKEX pill stays silent
    soundSpy.mockClear();
    fireEvent.click(hkBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to US
    fireEvent.click(usBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(usBtn).toHaveAttribute("data-active", "true");
    const usVisible = getVisibleRecTickers(section);
    expect(usVisible.length).toBeGreaterThan(0);
    expect(usVisible.every((t) => !t.endsWith(".HK"))).toBe(true);

    // Switch back to All
    soundSpy.mockClear();
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getVisibleRecTickers(section).length).toBe(
      hkVisible.length + usVisible.length,
    );
  });

  it("14. derives effectiveRecMarketFilter back to 'all' automatically when HK cash drops to 0 so US cards never get stuck hidden", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-market-filter"),
      ).toBeInTheDocument();
    });

    // User filters to HKEX only
    fireEvent.click(within(section).getByTestId("portfolio-rec-market-hkex"));
    expect(
      getVisibleRecTickers(section).every((t) => t.endsWith(".HK")),
    ).toBe(true);

    // Zero out HKD idle cash -> only US recommendations remain
    const hkdCashInput = screen.getByTestId("portfolio-cash-hkd-input");
    fireEvent.change(hkdCashInput, { target: { value: "0" } });

    await waitFor(() => {
      expect(
        within(section).queryByTestId("portfolio-rec-market-filter"),
      ).not.toBeInTheDocument();
    });

    // US recommendation immediately renders cleanly without empty-filter trap
    const remaining = getVisibleRecTickers(section);
    expect(remaining).toContain("AVGO");
    expect(remaining.every((t) => !t.endsWith(".HK"))).toBe(true);
  });
});

// ── 4. 1-Click Privacy-Safe Copy Cash Plan & Craft Guards ────────────────────

describe("PortfolioCopilotPanel Copy Cash Plan & craft invariants", () => {
  it("15. copies scoped Markdown via copyTextToClipboard, fires 'complete', flips to solid emerald single-Check 'Copied Plan', and resets after 2s", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => true);

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-market-filter"),
      ).toBeInTheDocument();
    });

    // Filter to HKEX before copying so copied Markdown reflects active scope
    fireEvent.click(within(section).getByTestId("portfolio-rec-market-hkex"));
    const hkTickers = getVisibleRecTickers(section);
    expect(hkTickers.length).toBeGreaterThan(0);
    expect(hkTickers.every((t) => t.endsWith(".HK"))).toBe(true);
    soundSpy.mockClear();

    vi.useFakeTimers();
    const copyBtn = within(section).getByTestId("portfolio-rec-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Cash Plan");
    expect(copyBtn).toHaveAttribute("aria-label", "Copy cash deployment plan");
    expect(copyBtn).toHaveAttribute("data-copied", "false");

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMd = copySpy.mock.calls[0][0];
    expect(copiedMd).toContain("# MarketPulse Idle-Cash Deployment Plan (");
    expect(copiedMd).toContain("> Scope: HKEX Only ·");
    for (const hkTicker of hkTickers) {
      expect(copiedMd).toContain(`| ${hkTicker} | HKEX |`);
    }
    expect(copiedMd).not.toContain("| AVGO | US |");

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    // Solid emerald confirmation with single <Check /> SVG + "Copied Plan" (zero duplicate literal checkmarks)
    expect(copyBtn).toHaveAttribute("aria-label", "Copied cash deployment plan");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied Plan");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    for (const cls of SOLID_EMERALD_COPIED_CLASSES) {
      expect(copyBtn.className).toContain(cls);
    }

    // Reverts cleanly after 2000ms
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Cash Plan");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveAttribute("aria-label", "Copy cash deployment plan");
  });

  it("16. respects Hide $ privacy mask when copying Cash Plan (zero $ or HK$ leaks) and restores unmasked Markdown after Show $", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-copy-btn"),
      ).toBeInTheDocument();
    });

    // Enable Hide $ privacy mask
    fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));

    await act(async () => {
      fireEvent.click(within(section).getByTestId("portfolio-rec-copy-btn"));
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const maskedMd = copySpy.mock.calls[0][0];
    expect(maskedMd).toContain("Privacy mask active");
    expect(maskedMd).toContain("••••");
    expect(maskedMd).not.toContain("$");
    expect(maskedMd).not.toContain("HK$");
    expect(maskedMd).not.toContain("400 sh");
    expect(maskedMd).not.toContain("22 sh");

    // Toggle Show $ back on and copy again -> monetary figures return
    copySpy.mockClear();
    fireEvent.click(screen.getByTestId("portfolio-privacy-toggle-btn"));

    await act(async () => {
      fireEvent.click(within(section).getByTestId("portfolio-rec-copy-btn"));
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const unmaskedMd = copySpy.mock.calls[0][0];
    expect(unmaskedMd).not.toContain("••••");
    expect(unmaskedMd).toContain("HK$");
    expect(unmaskedMd).toContain("$");
  });

  it("17. falls back gracefully on clipboard failure (false return or rejection) without throwing, flipping state, or firing 'complete'", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard permission denied"));
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockImplementation(() => true);

    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-copy-btn"),
      ).toBeInTheDocument();
    });

    const copyBtn = within(section).getByTestId("portfolio-rec-copy-btn");

    // Case A: resolves false
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveTextContent("Copy Cash Plan");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(soundSpy).not.toHaveBeenCalledWith("complete");

    // Case B: rejects with Error
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(copyBtn).toHaveTextContent("Copy Cash Plan");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(soundSpy).not.toHaveBeenCalledWith("complete");
  });

  it("18. cleans up the 2-second Copy Cash Plan reset timer safely on unmount", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    loadSampleHkUsPortfolio();
    const { unmount } = render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-copy-btn"),
      ).toBeInTheDocument();
    });

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(within(section).getByTestId("portfolio-rec-copy-btn"));
    });
    expect(within(section).getByTestId("portfolio-rec-copy-btn")).toHaveTextContent(
      "Copied Plan",
    );
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advancing timers after unmount does not throw or leak
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
  });

  it("19. preserves Arm Pullback alert syncing on filtered cards and resets recMarketFilter on Clear + Load Sample", async () => {
    loadSampleHkUsPortfolio();
    render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-market-filter"),
      ).toBeInTheDocument();
    });

    // Filter to US only and arm AVGO pullback alert
    fireEvent.click(within(section).getByTestId("portfolio-rec-market-us"));
    const avgoArmBtn = within(section).getByTestId("portfolio-rec-arm-AVGO");
    fireEvent.click(avgoArmBtn);
    expect(avgoArmBtn).toHaveTextContent("Pullback Armed");

    const alerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
    ) as LevelAlertRule[];
    expect(
      alerts.some((rule) => rule.ticker === "AVGO" && rule.kind === "entry"),
    ).toBe(true);

    // Clear portfolio -> reload sample -> reopen Rebalance & DCA tab -> filter resets cleanly to All
    fireEvent.click(screen.getByTestId("portfolio-clear-btn"));
    fireEvent.click(screen.getByTestId("portfolio-load-sample-btn"));
    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));

    const reloadedSection = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(reloadedSection).getByTestId("portfolio-rec-market-all"),
      ).toHaveAttribute("aria-pressed", "true");
    });
  });

  it("20. enforces print-hide, mobile-safe classes, zero forbidden surface/filter tokens, and zero useEffect setState for recMarketFilter", async () => {
    loadSampleHkUsPortfolio();
    const { container } = render(<PortfolioCopilotPanel />);

    fireEvent.click(screen.getByTestId("portfolio-tab-rebalance"));
    const section = screen.getByTestId("portfolio-cash-recommendations");
    await waitFor(() => {
      expect(
        within(section).getByTestId("portfolio-rec-market-filter"),
      ).toBeInTheDocument();
    });

    const copyBtn = within(section).getByTestId("portfolio-rec-copy-btn");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");

    // Zero forbidden tokens in rendered DOM
    expect(container.innerHTML).not.toContain(FORBIDDEN_SURFACE_TOKEN);
    expect(container.innerHTML).not.toContain(FORBIDDEN_FILTER_TOKEN);

    // Zero forbidden tokens in PortfolioCopilotPanel.tsx source & zero setRecMarketFilter inside any useEffect
    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/PortfolioCopilotPanel.tsx",
    );
    const sourceText = fs.readFileSync(sourcePath, "utf8");
    expect(sourceText).not.toContain(FORBIDDEN_SURFACE_TOKEN);
    expect(sourceText).not.toContain(FORBIDDEN_FILTER_TOKEN);

    const effectBodies: string[] = [];
    let searchIdx = 0;
    while (true) {
      const idx = sourceText.indexOf("useEffect(", searchIdx);
      if (idx === -1) break;
      let depth = 0;
      let endIdx = idx;
      for (let i = idx + "useEffect".length; i < sourceText.length; i += 1) {
        const ch = sourceText[i];
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) {
            endIdx = i + 1;
            break;
          }
        }
      }
      effectBodies.push(sourceText.slice(idx, endIdx));
      searchIdx = Math.max(endIdx, idx + 10);
    }
    expect(effectBodies.length).toBeGreaterThan(0);
    for (const body of effectBodies) {
      expect(body).not.toContain("setRecMarketFilter");
    }
  });
});
