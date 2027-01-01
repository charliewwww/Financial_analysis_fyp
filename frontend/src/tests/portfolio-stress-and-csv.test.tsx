/**
 * Comprehensive unit & component tests for Cycle 73 Track 73A:
 * - RFC-4180 Portfolio CSV Export & Tolerant Futu/IBKR Import (`portfolio-csv.ts`)
 * - Interactive 60fps Portfolio Stress-Test & FX Shock Simulator (`PortfolioStressSimulator.tsx`)
 * - PortfolioCopilotPanel CSV Export/Import modal & Stress Simulator integration
 */

import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  buildHoldingStressBreakdown,
  buildPortfolioStressMarkdown,
  buildPortfolioStressNoteSummary,
  computePortfolioStress,
  MACRO_STRESS_SCENARIOS,
  PortfolioStressSimulator,
  type HoldingStressBreakdownRow,
  type PortfolioStressRowInput,
} from "@/components/PortfolioStressSimulator";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { isValidHkexTick } from "@/lib/hkex-ticks";
import * as shareCardExport from "@/lib/share-card-export";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import {
  buildPortfolioCsv,
  buildPortfolioHoldingsCsv,
  buildSamplePortfolioCsvTemplate,
  downloadPortfolioHoldingsCsv,
  downloadSamplePortfolioCsvTemplate,
  normalizeCsvTicker,
  parsePortfolioCsv,
  parsePortfolioHoldingsCsv,
  PORTFOLIO_CSV_HEADER,
  PORTFOLIO_CSV_HEADER_WITH_THESIS,
  PORTFOLIO_CSV_TEMPLATE_FILENAME,
} from "@/lib/portfolio-csv";
import {
  clearPortfolioState,
  getPortfolioState,
  loadSampleHkUsPortfolio,
  PORTFOLIO_STORAGE_KEY,
} from "@/lib/portfolio-store";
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

  return {
    id: 1,
    ticker,
    run_id: "run-73a",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings momentum",
    key_risk: null,
    confidence: 0.85,
    signal_type: "equity",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot,
    technical_snapshot: Object.keys(techRow).length > 1 ? [techRow] : [],
    created_at: "2026-12-23T00:00:00Z",
    status: "published",
    ...rest,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearTickerNotes();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 201,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 360,
        sma20: 350,
        support: 335,
        resistance: 410,
      }),
      makeCard({
        id: 202,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 145,
        sma20: 140,
        support: 132,
        resistance: 175,
      }),
      makeCard({
        id: 203,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 440,
        support: 415,
        resistance: 470,
      }),
      makeCard({
        id: 204,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 70,
        support: 64,
        resistance: 82,
      }),
    ],
    total: 4,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (market) => {
    if (market === "hk") {
      return {
        market: { id: "hk", name: "Hong Kong", currency: "HKD" },
        scanned_at: 1766500000,
        count: 2,
        rows: [
          {
            ticker: "0700.HK",
            sectors: [],
            price: 360,
            change_1d_pct: 1.0,
            change_1w_pct: 2.0,
            volume: 10000000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 70,
            change_1d_pct: 0.5,
            change_1w_pct: 1.2,
            volume: 8000000,
            error: null,
          },
        ],
      };
    }
    return {
      market: { id: "us", name: "US Equities", currency: "USD" },
      scanned_at: 1766500000,
      count: 2,
      rows: [
        {
          ticker: "NVDA",
          sectors: [],
          price: 145,
          change_1d_pct: 1.5,
          change_1w_pct: 3.5,
          volume: 40000000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 440,
          change_1d_pct: 0.4,
          change_1w_pct: 1.0,
          volume: 15000000,
          error: null,
        },
      ],
    };
  });

  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-23T00:00:00Z",
    source: "yfinance",
    cached: true,
  });

  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-23T00:00:00Z",
    items: [],
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.restoreAllMocks();
});

// ── 1. RFC-4180 Portfolio CSV Export & Tolerant Futu/IBKR Import ─────────────

describe("portfolio-csv (RFC-4180 export & tolerant Futu/IBKR parser)", () => {
  it("normalizes HK numeric codes, exchange prefixes, and US tickers accurately", () => {
    expect(normalizeCsvTicker("700")).toEqual({
      ticker: "0700.HK",
      market: "hk",
      currency: "HKD",
    });
    expect(normalizeCsvTicker("00700")).toEqual({
      ticker: "0700.HK",
      market: "hk",
      currency: "HKD",
    });
    expect(normalizeCsvTicker("HK.00700")).toEqual({
      ticker: "0700.HK",
      market: "hk",
      currency: "HKD",
    });
    expect(normalizeCsvTicker("HKEX:700")).toEqual({
      ticker: "0700.HK",
      market: "hk",
      currency: "HKD",
    });
    expect(normalizeCsvTicker("9988")).toEqual({
      ticker: "9988.HK",
      market: "hk",
      currency: "HKD",
    });
    expect(normalizeCsvTicker("01299")).toEqual({
      ticker: "1299.HK",
      market: "hk",
      currency: "HKD",
    });
    expect(normalizeCsvTicker("12345")).toEqual({
      ticker: "12345.HK",
      market: "hk",
      currency: "HKD",
    });
    expect(normalizeCsvTicker("NASDAQ:NVDA")).toEqual({
      ticker: "NVDA",
      market: "us",
      currency: "USD",
    });
    expect(normalizeCsvTicker("NASDAQ:MSFT")).toEqual({
      ticker: "MSFT",
      market: "us",
      currency: "USD",
    });
    expect(normalizeCsvTicker("US.AAPL")).toEqual({
      ticker: "AAPL",
      market: "us",
      currency: "USD",
    });
  });

  it("parses Futu/IBKR header aliases, currency/comma stripping, TSV rows, and deduplication", () => {
    const futuChineseTsv = [
      "代號\t持股\t成本\t止損\t備註",
      "HK.00700\t1,200\tHK$342.50\tHK$318.00\t核心科技",
      "01299\t2,000\t$68.25\t62.00\t友邦保險",
      "NASDAQ:NVDA\t25\tUS$136.50\t$124.00\tAI compute",
      "700\t1,500\tHK$345.00\tHK$320.00\tUpdated Tencent row",
    ].join("\n");

    const parsed = parsePortfolioHoldingsCsv(futuChineseTsv);
    expect(parsed.skippedCount).toBe(0);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.holdings).toHaveLength(3);

    // Latest duplicate row for 0700.HK wins
    const tencent = parsed.holdings.find((h) => h.ticker === "0700.HK")!;
    expect(tencent).toEqual({
      ticker: "0700.HK",
      market: "hk",
      currency: "HKD",
      shares: 1500,
      avgCost: 345,
      stopPrice: 320,
      notes: "Updated Tencent row",
    });

    const aia = parsed.holdings.find((h) => h.ticker === "1299.HK")!;
    expect(aia).toMatchObject({
      ticker: "1299.HK",
      market: "hk",
      currency: "HKD",
      shares: 2000,
      avgCost: 68.25,
      stopPrice: 62,
    });

    const nvda = parsed.holdings.find((h) => h.ticker === "NVDA")!;
    expect(nvda).toEqual({
      ticker: "NVDA",
      market: "us",
      currency: "USD",
      shares: 25,
      avgCost: 136.5,
      stopPrice: 124,
      notes: "AI compute",
    });
  });

  it("handles IBKR aliases, quoted commas, blank lines, and malformed rows gracefully", () => {
    const ibkrCsv = [
      "Symbol,Position,Cost Basis,Stop Loss,Memo",
      'US.AAPL,"1,000","$215.50","$198.00","Core, ""US"" holding"',
      "",
      "HKEX:9988,500,HK$92.40,,Alibaba swing",
      "BAD_SHARES,not-a-number,100,,",
      ",50,120,,missing ticker",
      "MSFT,10,-50,,negative cost",
    ].join("\r\n");

    const parsed = parsePortfolioHoldingsCsv(ibkrCsv);
    expect(parsed.holdings).toHaveLength(2);
    expect(parsed.skippedCount).toBe(3);
    expect(parsed.errors).toHaveLength(3);

    expect(parsed.holdings[0]).toEqual({
      ticker: "AAPL",
      market: "us",
      currency: "USD",
      shares: 1000,
      avgCost: 215.5,
      stopPrice: 198,
      notes: 'Core, "US" holding',
    });
    expect(parsed.holdings[1]).toEqual({
      ticker: "9988.HK",
      market: "hk",
      currency: "HKD",
      shares: 500,
      avgCost: 92.4,
      notes: "Alibaba swing",
    });
  });

  it("builds RFC-4180 quoted CSV with UTF-8 BOM, exact header, and round-trips cleanly", () => {
    const csv = buildPortfolioHoldingsCsv(
      [
        {
          ticker: "0700.HK",
          shares: 200,
          avgCost: 352,
          currency: "HKD",
          stopPrice: 318,
          note: 'Core, "HKEX" anchor',
        },
        {
          ticker: "NVDA",
          shares: 15,
          avgCost: 136.5,
          currency: "USD",
          stopPrice: null,
          notes: "AI growth",
        },
      ],
      120000,
      12000,
    );

    // UTF-8 BOM prefix + CRLF RFC-4180 rows
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe(PORTFOLIO_CSV_HEADER);
    expect(lines[1]).toBe(
      '0700.HK,hk,HKD,200,352.00,318.00,"Core, ""HKEX"" anchor"',
    );
    expect(lines[2]).toBe("NVDA,us,USD,15,136.50,,AI growth");
    expect(lines[3]).toContain("CASH_HKD,hk,HKD,120000.00");
    expect(lines[4]).toContain("CASH_USD,us,USD,12000.00");

    // Round-trip parse restores holdings & cash cleanly without bogus cash tickers
    const roundTripped = parsePortfolioHoldingsCsv(csv);
    expect(roundTripped.skippedCount).toBe(0);
    expect(roundTripped.holdings).toHaveLength(2);
    expect(roundTripped.holdings[0].notes).toBe('Core, "HKEX" anchor');
    expect(roundTripped.holdings[0].stopPrice).toBe(318);
    expect(roundTripped.holdings[1].stopPrice).toBeUndefined();
    expect(roundTripped.idleCashHkd).toBe(120000);
    expect(roundTripped.idleCashUsd).toBe(12000);
  });

  it("triggers browser download with dated marketpulse-portfolio-YYYY-MM-DD.csv filename", () => {
    const createObjectURL = vi.fn(() => "blob:mock-csv");
    const revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    let capturedDownloadAttr: string | null = null;
    const origAppend = document.body.appendChild.bind(document.body);
    const appendSpy = vi
      .spyOn(document.body, "appendChild")
      .mockImplementation((node: Node) => {
        if (node instanceof HTMLAnchorElement) {
          capturedDownloadAttr = node.getAttribute("download");
        }
        return origAppend(node);
      });

    try {
      const csv = downloadPortfolioHoldingsCsv(
        [{ ticker: "NVDA", shares: 10, avgCost: 140, currency: "USD" }],
        0,
        5000,
        new Date("2026-12-23T09:30:00Z"),
      );
      expect(csv).toContain("NVDA,us,USD,10,140.00");
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-csv");
      expect(capturedDownloadAttr).toBe("marketpulse-portfolio-2026-12-23.csv");
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      appendSpy.mockRestore();
      clickSpy.mockRestore();
    }
  });
});

// ── 2. PortfolioStressSimulator Unit & Component Tests ───────────────────────

describe("PortfolioStressSimulator (60fps shock, split US/HKEX, FX peg, stop breaches)", () => {
  const sampleRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 340,
      spotPrice: 350, // base = HK$70,000; at -10% = 315 <= 318 -> BREACHED
      stopPrice: 318,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 100,
      avgCost: 130,
      spotPrice: 140, // base = $14,000 -> HK$108,920 @ 7.78; no stop set
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440, // base = $4,400; at -10% = 396 <= 410 -> BREACHED
      stopPrice: 410,
    },
  ];

  it("computes exact equity shock, split US/HKEX shock, FX peg impact, and stop breaches", () => {
    const stressed = computePortfolioStress({
      rows: sampleRows,
      idleCashUsd: 10000,
      idleCashHkd: 50000,
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.85,
      usShockPct: -5,
      hkShockPct: -10,
    });

    // 0700.HK at -10% -> 315 <= 318 (breached)
    // MSFT at -5% -> 418 > 410 (safe!)
    // NVDA -> no stop set
    expect(stressed.totalWithStops).toBe(2);
    expect(stressed.breachedStops.map((b) => b.ticker)).toEqual(["0700.HK"]);
    expect(stressed.noStopHoldings.map((n) => n.ticker)).toEqual(["NVDA"]);
    expect(stressed.deltaDisplay).toBeLessThan(0);
  });

  it("renders with print:hidden, zero al-glass, snaps presets, handles split mode, FX slider, and stop chips", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={sampleRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const container = screen.getByTestId("portfolio-stress-simulator");
    expect(container).toBeInTheDocument();
    expect(container.className).toContain("print:hidden");
    expect(container.className).not.toContain("al-glass");
    expect(container.querySelector(".al-glass")).toBeNull();

    // Baseline 0%: 0 / 2 stops breached + NVDA no stop chip visible
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("0 / 2 stops breached");
    expect(
      screen.getByTestId("portfolio-stress-nostop-NVDA"),
    ).toHaveTextContent("NVDA — no stop set");

    const baseEquityText =
      screen.getByTestId("portfolio-stress-equity").textContent;

    // Click "Crash -10%" preset -> snaps slider, plays tick, breaches BOTH 0700.HK and MSFT stops!
    fireEvent.click(screen.getByTestId("portfolio-shock-preset--10"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      (screen.getByTestId("portfolio-shock-slider") as HTMLInputElement).value,
    ).toBe("-10");
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("2 / 2 stops breached");
    expect(
      screen.getByTestId("portfolio-stress-breach-0700.HK"),
    ).toHaveTextContent("0700.HK breaches HK$318.00");
    expect(
      screen.getByTestId("portfolio-stress-breach-MSFT"),
    ).toHaveTextContent("MSFT breaches $410.00");
    expect(
      screen.getByTestId("portfolio-stress-delta").textContent,
    ).toMatch(/^-/);

    // Click "Rally +5%" preset -> positive delta, 0 stops breached
    fireEvent.click(screen.getByTestId("portfolio-shock-preset-5"));
    expect(
      (screen.getByTestId("portfolio-shock-slider") as HTMLInputElement).value,
    ).toBe("5");
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("0 / 2 stops breached");
    expect(
      screen.getByTestId("portfolio-stress-delta").textContent,
    ).toMatch(/^\+/);

    // Drag unified slider to -8% -> only MSFT (440 * 0.92 = 404.8 <= 410) breaches; 0700.HK (350 * 0.92 = 322 > 318) safe
    fireEvent.change(screen.getByTestId("portfolio-shock-slider"), {
      target: { value: "-8" },
    });
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("1 / 2 stops breached");
    expect(
      screen.getByTestId("portfolio-stress-breach-MSFT"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-stress-breach-0700.HK"),
    ).not.toBeInTheDocument();

    // Toggle Split US / HKEX Shock mode
    fireEvent.click(screen.getByTestId("portfolio-split-shock-toggle"));
    const usSlider = screen.getByTestId("portfolio-us-shock-slider");
    const hkSlider = screen.getByTestId("portfolio-hk-shock-slider");
    fireEvent.change(usSlider, { target: { value: "-2" } }); // MSFT safe
    fireEvent.change(hkSlider, { target: { value: "-10" } }); // 0700.HK breached
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("1 / 2 stops breached");
    expect(
      screen.getByTestId("portfolio-stress-breach-0700.HK"),
    ).toBeInTheDocument();

    // Reset to 0% restores baseline equity
    fireEvent.click(screen.getByTestId("portfolio-stress-reset-btn"));
    expect(
      screen.getByTestId("portfolio-stress-equity").textContent,
    ).toBe(baseEquityText);
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("0 / 2 stops breached");

    // Drag USD/HKD Peg slider to 7.85 (weak HKD -> USD assets worth more in HK$)
    const fxSlider = screen.getByTestId("portfolio-fx-slider");
    fireEvent.change(fxSlider, { target: { value: "7.85" } });
    expect(screen.getByTestId("portfolio-fx-readout")).toHaveTextContent(
      "7.85",
    );
    expect(
      screen.getByTestId("portfolio-stress-delta").textContent,
    ).toMatch(/^\+HK\$/);
  });
});

// ── 3. PortfolioCopilotPanel CSV Export + Import Modal + Simulator Flow ──────

describe("PortfolioCopilotPanel CSV Export/Import modal & Stress Simulator wiring", () => {
  it("exports CSV with 2s emerald feedback, imports via Merge & Replace into localStorage, and closes on Escape", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const createObjectURL = vi.fn(() => "blob:mock-export");
    const revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    try {
      loadSampleHkUsPortfolio();
      render(<PortfolioCopilotPanel />);

      fireEvent.click(screen.getByTestId("portfolio-tab-risk"));
      await waitFor(() => {
        expect(
          screen.getByTestId("portfolio-stress-simulator"),
        ).toBeInTheDocument();
      });
      fireEvent.click(screen.getByTestId("portfolio-tab-holdings"));

      // Export CSV -> downloads + flips to emerald "✓ Saved CSV" for 2s + plays tick
      vi.useFakeTimers();
      const exportBtn = screen.getByTestId("portfolio-export-csv-btn");
      expect(exportBtn).toHaveTextContent("Export CSV");
      fireEvent.click(exportBtn);

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(exportBtn).toHaveTextContent("✓ Saved CSV");

      await act(async () => {
        vi.advanceTimersByTime(2100);
      });
      expect(exportBtn).toHaveTextContent("Export CSV");
      vi.useRealTimers();

      // Open Import CSV modal -> verify solid opaque surface, isolation: isolate, role="dialog", zero al-glass
      fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
      const modal = screen.getByTestId("portfolio-import-csv-modal");
      expect(modal).toBeInTheDocument();
      expect(modal).toHaveAttribute("role", "dialog");
      expect(modal.className).toContain("bg-white");
      expect(modal.className).toContain("dark:bg-[#161e2e]");
      expect(modal.className).not.toContain("al-glass");
      expect(modal.querySelector(".al-glass")).toBeNull();
      expect(modal.style.isolation).toBe("isolate");

      // Escape key closes modal cleanly
      fireEvent.keyDown(window, { key: "Escape" });
      expect(
        screen.queryByTestId("portfolio-import-csv-modal"),
      ).not.toBeInTheDocument();

      // Re-open modal & test Merge mode paste
      fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
      const textarea = screen.getByTestId("portfolio-import-textarea");
      fireEvent.change(textarea, {
        target: {
          value: "9988, 300, 95, 86\nNASDAQ:AAPL, 20, 220, 205",
        },
      });

      expect(
        screen.getByTestId("portfolio-import-preview-count"),
      ).toHaveTextContent("Ready to import 2 holdings");

      // Merge mode is default -> keeps existing 4 sample holdings + adds 9988.HK & AAPL
      fireEvent.click(screen.getByTestId("portfolio-import-submit-btn"));
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(
        screen.queryByTestId("portfolio-import-csv-modal"),
      ).not.toBeInTheDocument();

      const mergedState = getPortfolioState();
      expect(mergedState.holdings.map((h) => h.ticker)).toEqual(
        expect.arrayContaining([
          "0700.HK",
          "NVDA",
          "MSFT",
          "1299.HK",
          "9988.HK",
          "AAPL",
        ]),
      );
      expect(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY)).toContain(
        "9988.HK",
      );

      // CSV stops persisted into level-alerts-store
      const storedAlerts = JSON.parse(
        window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
      ) as LevelAlertRule[];
      expect(
        storedAlerts.some(
          (rule) =>
            rule.ticker === "9988.HK" &&
            rule.kind === "stop" &&
            rule.price === 86,
        ),
      ).toBe(true);

      // Re-open modal & test Replace portfolio mode
      fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
      fireEvent.change(screen.getByTestId("portfolio-import-textarea"), {
        target: {
          value: "0700.HK, 200, 340, 318\nNVDA, 15, 138, 126",
        },
      });
      fireEvent.click(screen.getByTestId("portfolio-import-mode-replace"));
      fireEvent.click(screen.getByTestId("portfolio-import-submit-btn"));

      const replacedState = getPortfolioState();
      expect(replacedState.holdings.map((h) => h.ticker)).toEqual([
        "0700.HK",
        "NVDA",
      ]);
      expect(window.localStorage.getItem(PORTFOLIO_STORAGE_KEY)).not.toContain(
        "MSFT",
      );
      expect(screen.queryByTestId("portfolio-row-MSFT")).not.toBeInTheDocument();
      expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
      expect(screen.getByTestId("portfolio-row-NVDA")).toBeInTheDocument();
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it("hides stress simulator when portfolio is empty and imports via file upload", async () => {
    render(<PortfolioCopilotPanel />);
    expect(
      screen.queryByTestId("portfolio-stress-simulator"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("portfolio-export-csv-btn")).toBeDisabled();

    // Open Import CSV even from empty state and upload a .csv file
    fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
    const fileInput = screen.getByTestId(
      "portfolio-import-file-input",
    ) as HTMLInputElement;
    const csvFile = new File(
      ["Stock Code,Qty,Avg Cost\nHK.00700,400,HK$350.00"],
      "futu-holdings.csv",
      { type: "text/csv" },
    );
    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-import-preview-count"),
      ).toHaveTextContent("Ready to import 1 holding");
    });

    fireEvent.click(screen.getByTestId("portfolio-import-submit-btn"));

    fireEvent.click(await screen.findByTestId("portfolio-tab-risk"));
    await waitFor(() => {
      expect(
        screen.getByTestId("portfolio-stress-simulator"),
      ).toBeInTheDocument();
    });
    expect(getPortfolioState().holdings).toHaveLength(1);
    expect(getPortfolioState().holdings[0]).toMatchObject({
      ticker: "0700.HK",
      shares: 400,
      avgCost: 350,
      currency: "HKD",
    });
  });
});

// ── 4. Cycle 93C: Macro Crash Scenarios & Copy Stress Report (.md) ───────────

describe("Cycle 93C: Macro Crash Scenarios & Copy Stress Report (.md)", () => {
  const macroTestRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 340,
      spotPrice: 350, // -10% -> 315 <= 318 (breached); -8% -> 322 (safe); -4% -> 336 (safe)
      stopPrice: 318,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 100,
      avgCost: 130,
      spotPrice: 140, // unprotected (no stop)
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440, // -12% -> 387.2 <= 410 (breached); -8% -> 404.8 <= 410 (breached); -3% -> 426.8 (safe)
      stopPrice: 410,
    },
  ];

  it("activates Split US/HKEX mode with exact shocks, FX peg, live equity/stops, aria-pressed, and tick audio for all 3 macro crash scenarios", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={macroTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    expect(MACRO_STRESS_SCENARIOS.map((s) => s.id)).toEqual([
      "hk-tech",
      "us-ai",
      "fed-shock",
    ]);

    const presetsContainer = screen.getByTestId("stress-scenario-presets");
    expect(presetsContainer).toBeInTheDocument();
    expect(presetsContainer.className).toContain("print:hidden");

    const hkTechBtn = screen.getByTestId("stress-scenario-hk-tech");
    const usAiBtn = screen.getByTestId("stress-scenario-us-ai");
    const fedShockBtn = screen.getByTestId("stress-scenario-fed-shock");

    // Baseline: none matched
    expect(hkTechBtn).toHaveAttribute("aria-pressed", "false");
    expect(usAiBtn).toHaveAttribute("aria-pressed", "false");
    expect(fedShockBtn).toHaveAttribute("aria-pressed", "false");

    // 1. HK Tech Selloff: Split ON -> US -3%, HKEX -10%, USD/HKD 7.84 -> 0700.HK stop breached, MSFT safe
    fireEvent.click(hkTechBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.getByTestId("portfolio-split-shock-toggle"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      (screen.getByTestId("portfolio-us-shock-slider") as HTMLInputElement).value,
    ).toBe("-3");
    expect(
      (screen.getByTestId("portfolio-hk-shock-slider") as HTMLInputElement).value,
    ).toBe("-10");
    expect(
      Number(
        (screen.getByTestId("portfolio-fx-slider") as HTMLInputElement).value,
      ),
    ).toBeCloseTo(7.84, 2);
    expect(screen.getByTestId("portfolio-us-shock-readout")).toHaveTextContent(
      "-3.0%",
    );
    expect(screen.getByTestId("portfolio-hk-shock-readout")).toHaveTextContent(
      "-10.0%",
    );
    expect(screen.getByTestId("portfolio-fx-readout")).toHaveTextContent("7.84");
    expect(hkTechBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkTechBtn).toHaveAttribute("data-active", "true");
    expect(hkTechBtn.className).toContain("al-gold-gradient");
    expect(usAiBtn).toHaveAttribute("aria-pressed", "false");
    expect(fedShockBtn).toHaveAttribute("aria-pressed", "false");

    const expectedHkTech = computePortfolioStress({
      rows: macroTestRows,
      idleCashUsd: 10000,
      idleCashHkd: 50000,
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.84,
      usShockPct: -3,
      hkShockPct: -10,
    });
    expect(screen.getByTestId("portfolio-stress-equity")).toHaveTextContent(
      `HK$${Math.round(expectedHkTech.stressedEquityDisplay).toLocaleString("en-US")}`,
    );
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("1 / 2 stops breached");
    expect(
      screen.getByTestId("portfolio-stress-breach-0700.HK"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-stress-breach-MSFT"),
    ).not.toBeInTheDocument();

    // 2. US AI Correction: Split ON -> US -12%, HKEX -4%, USD/HKD 7.80 -> MSFT stop breached, 0700.HK safe
    fireEvent.click(usAiBtn);
    expect(
      (screen.getByTestId("portfolio-us-shock-slider") as HTMLInputElement).value,
    ).toBe("-12");
    expect(
      (screen.getByTestId("portfolio-hk-shock-slider") as HTMLInputElement).value,
    ).toBe("-4");
    expect(
      Number(
        (screen.getByTestId("portfolio-fx-slider") as HTMLInputElement).value,
      ),
    ).toBeCloseTo(7.8, 2);
    expect(screen.getByTestId("portfolio-fx-readout")).toHaveTextContent("7.80");
    expect(usAiBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkTechBtn).toHaveAttribute("aria-pressed", "false");
    expect(fedShockBtn).toHaveAttribute("aria-pressed", "false");

    const expectedUsAi = computePortfolioStress({
      rows: macroTestRows,
      idleCashUsd: 10000,
      idleCashHkd: 50000,
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.8,
      usShockPct: -12,
      hkShockPct: -4,
    });
    expect(screen.getByTestId("portfolio-stress-equity")).toHaveTextContent(
      `HK$${Math.round(expectedUsAi.stressedEquityDisplay).toLocaleString("en-US")}`,
    );
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("1 / 2 stops breached");
    expect(
      screen.getByTestId("portfolio-stress-breach-MSFT"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-stress-breach-0700.HK"),
    ).not.toBeInTheDocument();

    // 3. Fed Hawkish Shock: Split ON -> US -8%, HKEX -8%, USD/HKD 7.85 (weak-side peg) -> MSFT breached, 0700.HK safe
    fireEvent.click(fedShockBtn);
    expect(
      (screen.getByTestId("portfolio-us-shock-slider") as HTMLInputElement).value,
    ).toBe("-8");
    expect(
      (screen.getByTestId("portfolio-hk-shock-slider") as HTMLInputElement).value,
    ).toBe("-8");
    expect(
      Number(
        (screen.getByTestId("portfolio-fx-slider") as HTMLInputElement).value,
      ),
    ).toBeCloseTo(7.85, 2);
    expect(screen.getByTestId("portfolio-fx-readout")).toHaveTextContent("7.85");
    expect(fedShockBtn).toHaveAttribute("aria-pressed", "true");
    expect(usAiBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkTechBtn).toHaveAttribute("aria-pressed", "false");
    expect(soundSpy).toHaveBeenCalledTimes(3);

    const expectedFedShock = computePortfolioStress({
      rows: macroTestRows,
      idleCashUsd: 10000,
      idleCashHkd: 50000,
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.85,
      usShockPct: -8,
      hkShockPct: -8,
    });
    expect(screen.getByTestId("portfolio-stress-equity")).toHaveTextContent(
      `HK$${Math.round(expectedFedShock.stressedEquityDisplay).toLocaleString("en-US")}`,
    );
    expect(
      screen.getByTestId("portfolio-stress-stops-breached"),
    ).toHaveTextContent("1 / 2 stops breached");

    // Dragging a slider away un-highlights active macro scenario cleanly
    fireEvent.change(screen.getByTestId("portfolio-us-shock-slider"), {
      target: { value: "-6" },
    });
    expect(fedShockBtn).toHaveAttribute("aria-pressed", "false");
    expect(fedShockBtn).toHaveAttribute("data-active", "false");
  });

  it("buildPortfolioStressMarkdown produces accurate assumptions, stressed equity, breached stops table, and unprotected holdings warning", () => {
    const result = computePortfolioStress({
      rows: macroTestRows,
      idleCashUsd: 10000,
      idleCashHkd: 50000,
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.84,
      usShockPct: -3,
      hkShockPct: -10,
    });

    const markdown = buildPortfolioStressMarkdown({
      result,
      displayCurrency: "HKD",
      usShockPct: -3,
      hkShockPct: -10,
      liveFxRate: 7.78,
      simulatedFxRate: 7.84,
      now: new Date("2026-12-23T08:00:00Z"),
    });

    expect(markdown).toContain(
      "# MarketPulse Portfolio Stress Report (2026-12-23)",
    );
    expect(markdown).toContain("**Scenario:** HK Tech Selloff");
    expect(markdown).toContain("**US Equity Shock:** -3.0%");
    expect(markdown).toContain("**HKEX Equity Shock:** -10.0%");
    expect(markdown).toContain("**USD/HKD Rate:** 7.84 (live 7.78)");
    expect(markdown).toContain(
      `| Base Equity | HK$${Math.round(result.baseEquityDisplay).toLocaleString("en-US")} |`,
    );
    expect(markdown).toContain(
      `| Stressed Equity | HK$${Math.round(result.stressedEquityDisplay).toLocaleString("en-US")} |`,
    );
    expect(markdown).toContain("| Stops Breached | 1 / 2 |");
    expect(markdown).toContain("| 0700.HK | HK$318.00 | HK$315.00 | -10.0% |");
    expect(markdown).toContain(
      "> Warning: 1 holding has no stop-loss level configured.",
    );
    expect(markdown).toContain(
      "- **NVDA** — Stressed Spot $135.80 (no stop set)",
    );
  });

  it("buildPortfolioStressMarkdown handles all-protected zero-breach USD portfolios cleanly", () => {
    const protectedRows: PortfolioStressRowInput[] = [
      {
        ticker: "MSFT",
        currency: "USD",
        currencyPrefix: "$",
        shares: 20,
        avgCost: 400,
        spotPrice: 440,
        stopPrice: 380,
      },
    ];

    const result = computePortfolioStress({
      rows: protectedRows,
      idleCashUsd: 5000,
      idleCashHkd: 0,
      displayCurrency: "USD",
      liveFxRate: 7.8,
      simulatedFxRate: 7.8,
      usShockPct: 0,
      hkShockPct: 0,
    });

    const markdown = buildPortfolioStressMarkdown({
      result,
      displayCurrency: "USD",
      usShockPct: 0,
      hkShockPct: 0,
      liveFxRate: 7.8,
      simulatedFxRate: 7.8,
      now: new Date("2026-12-23T00:00:00Z"),
    });

    expect(markdown).toContain("**Scenario:** Baseline (0.0%)");
    expect(markdown).toContain("**USD/HKD Rate:** 7.80");
    expect(markdown).toContain("**Display Currency:** USD");
    expect(markdown).toContain(
      "_No stops breached (0 / 1 protected holdings triggered)._",
    );
    expect(markdown).toContain(
      "_All holdings are protected by configured stop-loss levels._",
    );
  });

  it("copies live Markdown reflecting active macro scenario, flips to emerald Copied report with zero duplicate checkmark text, fires tick audio, and has zero al-glass", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { container } = render(
      <PortfolioStressSimulator
        rows={macroTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Zero .al-glass invariant across entire rendered simulator subtree
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);

    const copyBtn = screen.getByTestId("stress-copy-report-btn");
    expect(copyBtn).toHaveTextContent("Copy Report");
    expect(copyBtn.className).toContain("print:hidden");

    // Select HK Tech Selloff first, then click Copy Report
    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    soundSpy.mockClear();

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
    expect(copiedMarkdown).toContain("# MarketPulse Portfolio Stress Report (");
    expect(copiedMarkdown).toContain("**Scenario:** HK Tech Selloff");
    expect(copiedMarkdown).toContain("**US Equity Shock:** -3.0%");
    expect(copiedMarkdown).toContain("**HKEX Equity Shock:** -10.0%");
    expect(copiedMarkdown).toContain("**USD/HKD Rate:** 7.84 (live 7.78)");
    expect(copiedMarkdown).toContain("0700.HK");
    expect(copiedMarkdown).toContain("NVDA");

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied report");
    // Strictly ZERO duplicate literal checkmark next to SVG <Check /> icon
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    // After 2 seconds, cleanly resets back to Copy Report
    await act(async () => {
      vi.advanceTimersByTime(2050);
    });
    expect(copyBtn).toHaveTextContent("Copy Report");
    expect(copyBtn.style.backgroundColor).toBe("");
  });

  it("cleans up pending Copy Report feedback timeout cleanly on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);

    const { unmount } = render(
      <PortfolioStressSimulator
        rows={macroTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const copyBtn = screen.getByTestId("stress-copy-report-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied report");
    expect(vi.getTimerCount()).toBe(1);

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    // Advancing past the 2s timer after unmount should never throw or warn
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
  });
});

// ── 5. Cycle 97C: Buy-Thesis Tag Round-Trip & 1-Click CSV Template ───────────

describe("Cycle 97C: Portfolio CSV thesis_tag round-trip & 1-click CSV template", () => {
  it("round-trips thesis_tag (Compounder/Dividend/Swing), gracefully ignores invalid tags, supports alias headers, and stays 100% backward-compatible with legacy 7-column CSVs", () => {
    const taggedCsv = buildPortfolioCsv(
      [
        {
          ticker: "0700.HK",
          shares: 200,
          avgCost: 352,
          currency: "HKD",
          stopPrice: 318,
          thesisTag: "Compounder",
          thesisNote: "Core HKEX gaming & cash-flow moat",
        },
        {
          ticker: "1299.HK",
          shares: 1000,
          avgCost: 68.5,
          currency: "HKD",
          stopPrice: 62,
          thesisTag: "Dividend",
          notes: "Defensive Asia insurance anchor",
        },
        {
          ticker: "NVDA",
          shares: 15,
          avgCost: 136.5,
          currency: "USD",
          stopPrice: 124,
          thesisTag: "Swing",
          notes: "Blackwell rack ramp",
        },
        {
          ticker: "MSFT",
          shares: 10,
          avgCost: 438,
          currency: "USD",
          thesisTag: "InvalidMoonshotTag",
          notes: "Enterprise cloud",
        },
      ],
      100000,
      8000,
    );

    expect(taggedCsv.startsWith("\uFEFF")).toBe(true);
    const lines = taggedCsv.slice(1).split("\r\n");
    expect(lines[0]).toBe(PORTFOLIO_CSV_HEADER_WITH_THESIS);
    expect(lines[1]).toContain(",Compounder");
    expect(lines[2]).toContain(",Dividend");
    expect(lines[3]).toContain(",Swing");
    // Invalid tag is omitted cleanly without corrupting the 8-column row
    expect(lines[4]).toBe("MSFT,us,USD,10,438.00,,Enterprise cloud,");

    const roundTripped = parsePortfolioCsv(taggedCsv);
    expect(roundTripped.skippedCount).toBe(0);
    expect(roundTripped.errors).toHaveLength(0);
    expect(roundTripped.holdings).toHaveLength(4);
    expect(roundTripped.idleCashHkd).toBe(100000);
    expect(roundTripped.idleCashUsd).toBe(8000);

    expect(roundTripped.holdings[0]).toMatchObject({
      ticker: "0700.HK",
      thesisTag: "Compounder",
      notes: "Core HKEX gaming & cash-flow moat",
    });
    expect(roundTripped.holdings[1]).toMatchObject({
      ticker: "1299.HK",
      thesisTag: "Dividend",
      notes: "Defensive Asia insurance anchor",
    });
    expect(roundTripped.holdings[2]).toMatchObject({
      ticker: "NVDA",
      thesisTag: "Swing",
      notes: "Blackwell rack ramp",
    });
    expect(roundTripped.holdings[3].thesisTag).toBeUndefined();
    expect(roundTripped.holdings[3].notes).toBe("Enterprise cloud");

    // Supports case-insensitive aliases (thesis / tag / strategy) and ignores invalid tags with zero errors
    const aliasCsv = [
      "Symbol,Qty,Cost Basis,Strategy,Memo",
      "HK.00700,200,HK$350.00,compounder,Core HKEX anchor",
      "NVDA,15,$136.50,SWING,AI swing trade",
      "1299,1000,HK$68.50,Dividend,Asia dividend",
      "AAPL,20,$215.00,NOT_A_VALID_TAG,Gracefully ignored tag",
    ].join("\n");

    const parsedAlias = parsePortfolioCsv(aliasCsv);
    expect(parsedAlias.skippedCount).toBe(0);
    expect(parsedAlias.errors).toHaveLength(0);
    expect(parsedAlias.holdings).toHaveLength(4);
    expect(parsedAlias.holdings.find((h) => h.ticker === "0700.HK")?.thesisTag).toBe("Compounder");
    expect(parsedAlias.holdings.find((h) => h.ticker === "NVDA")?.thesisTag).toBe("Swing");
    expect(parsedAlias.holdings.find((h) => h.ticker === "1299.HK")?.thesisTag).toBe("Dividend");
    expect(parsedAlias.holdings.find((h) => h.ticker === "AAPL")?.thesisTag).toBeUndefined();

    // Legacy 7-column CSV without thesis_tag parses identically with zero errors
    const legacy7ColCsv = [
      PORTFOLIO_CSV_HEADER,
      "0700.HK,hk,HKD,200,352.00,318.00,Legacy HKEX note",
      "NVDA,us,USD,15,136.50,124.00,Legacy US note",
    ].join("\r\n");

    const parsedLegacy = parsePortfolioCsv(legacy7ColCsv);
    expect(parsedLegacy.skippedCount).toBe(0);
    expect(parsedLegacy.errors).toHaveLength(0);
    expect(parsedLegacy.holdings).toEqual([
      {
        ticker: "0700.HK",
        market: "hk",
        currency: "HKD",
        shares: 200,
        avgCost: 352,
        stopPrice: 318,
        notes: "Legacy HKEX note",
      },
      {
        ticker: "NVDA",
        market: "us",
        currency: "USD",
        shares: 15,
        avgCost: 136.5,
        stopPrice: 124,
        notes: "Legacy US note",
      },
    ]);
  });

  it("buildSamplePortfolioCsvTemplate() returns valid RFC-4180 UTF-8 BOM CSV with 4 US+HKEX rows, board lots, stops, thesis tags, and zero parse errors", () => {
    const templateCsv = buildSamplePortfolioCsvTemplate();

    expect(templateCsv.startsWith("\uFEFF")).toBe(true);
    const lines = templateCsv.slice(1).split("\r\n");
    expect(lines[0]).toBe(PORTFOLIO_CSV_HEADER_WITH_THESIS);
    expect(lines).toHaveLength(5);

    const parsed = parsePortfolioCsv(templateCsv);
    expect(parsed.skippedCount).toBe(0);
    expect(parsed.errors).toHaveLength(0);
    expect(parsed.holdings).toHaveLength(4);
    expect(parsed.holdings.map((h) => h.ticker)).toEqual([
      "0700.HK",
      "1299.HK",
      "NVDA",
      "MSFT",
    ]);

    const tencent = parsed.holdings.find((h) => h.ticker === "0700.HK")!;
    expect(tencent.market).toBe("hk");
    expect(tencent.currency).toBe("HKD");
    expect(tencent.shares % 100).toBe(0);
    expect(tencent.stopPrice).toBeGreaterThan(0);
    expect(tencent.thesisTag).toBe("Compounder");
    expect(tencent.notes).toBeTruthy();

    const aia = parsed.holdings.find((h) => h.ticker === "1299.HK")!;
    expect(aia.market).toBe("hk");
    expect(aia.currency).toBe("HKD");
    expect(aia.shares % 200).toBe(0);
    expect(aia.stopPrice).toBeGreaterThan(0);
    expect(aia.thesisTag).toBe("Dividend");
    expect(aia.notes).toBeTruthy();

    const nvda = parsed.holdings.find((h) => h.ticker === "NVDA")!;
    expect(nvda.market).toBe("us");
    expect(nvda.currency).toBe("USD");
    expect(nvda.stopPrice).toBeGreaterThan(0);
    expect(nvda.thesisTag).toBe("Swing");

    const msft = parsed.holdings.find((h) => h.ticker === "MSFT")!;
    expect(msft.market).toBe("us");
    expect(msft.currency).toBe("USD");
    expect(msft.stopPrice).toBeGreaterThan(0);
    expect(msft.thesisTag).toBe("Compounder");

    // Verify downloadSamplePortfolioCsvTemplate() triggers browser download cleanly
    const createObjectURL = vi.fn(() => "blob:mock-template-csv");
    const revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    let capturedDownloadAttr: string | null = null;
    const origAppend = document.body.appendChild.bind(document.body);
    const appendSpy = vi
      .spyOn(document.body, "appendChild")
      .mockImplementation((node: Node) => {
        if (node instanceof HTMLAnchorElement) {
          capturedDownloadAttr = node.getAttribute("download");
        }
        return origAppend(node);
      });

    try {
      const ok = downloadSamplePortfolioCsvTemplate();
      expect(ok).toBe(true);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-template-csv");
      expect(capturedDownloadAttr).toBe(PORTFOLIO_CSV_TEMPLATE_FILENAME);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      appendSpy.mockRestore();
      clickSpy.mockRestore();
    }
  });

  it("clicks Download Template (.csv) in Import CSV modal -> triggers download, plays tick, flips to emerald Template saved (zero duplicate checkmark), cleans up timer on unmount, and has zero al-glass", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const createObjectURL = vi.fn(() => "blob:mock-modal-template");
    const revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    try {
      const { container, unmount } = render(<PortfolioCopilotPanel />);

      // Open Import CSV modal
      fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
      soundSpy.mockClear();

      const modal = screen.getByTestId("portfolio-import-csv-modal");
      expect(modal.querySelector(".al-glass")).toBeNull();
      expect(container.innerHTML).not.toMatch(/\bal-glass\b/);

      const templateBtn = screen.getByTestId("portfolio-csv-template-btn");
      expect(templateBtn).toBeInTheDocument();
      expect(templateBtn).toHaveTextContent("Download Template (.csv)");
      expect(templateBtn.className).toContain("print:hidden");
      expect(templateBtn.className).toContain("shrink-0");
      expect(templateBtn.className).not.toContain("al-glass");

      vi.useFakeTimers();
      fireEvent.click(templateBtn);

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-modal-template");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      expect(templateBtn).toHaveTextContent("Template saved");
      // Strictly ZERO duplicate literal checkmark beside SVG <Check /> icon
      expect(templateBtn.textContent).not.toContain("✓");
      expect(templateBtn.querySelector("svg")).not.toBeNull();
      expect(templateBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      // After 2s, reverts cleanly back to Download Template (.csv)
      await act(async () => {
        vi.advanceTimersByTime(2050);
      });
      expect(templateBtn).toHaveTextContent("Download Template (.csv)");
      expect(templateBtn.style.backgroundColor).toBe("");

      // Trigger again and unmount mid-timer to confirm unmount-safe timer cleanup
      fireEvent.click(templateBtn);
      expect(templateBtn).toHaveTextContent("Template saved");
      unmount();
      await act(async () => {
        vi.advanceTimersByTime(3000);
      });
    } finally {
      vi.useRealTimers();
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it("end-to-end CSV export & import inside PortfolioCopilotPanel preserves and restores thesisTag & thesisNote cleanly into portfolio-store", async () => {
    let capturedBlobContent = "";
    const OrigBlob = globalThis.Blob;
    const BlobSpy = vi.fn(function (
      parts?: BlobPart[],
      options?: BlobPropertyBag,
    ) {
      if (Array.isArray(parts)) {
        capturedBlobContent = parts.map((p) => String(p)).join("");
      }
      return new OrigBlob(parts, options);
    }) as unknown as typeof Blob;
    globalThis.Blob = BlobSpy;

    const createObjectURL = vi.fn(() => "blob:mock-roundtrip");
    const revokeObjectURL = vi.fn();
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;

    try {
      loadSampleHkUsPortfolio();
      render(<PortfolioCopilotPanel />);

      await waitFor(() => {
        expect(screen.getByTestId("portfolio-row-0700.HK")).toBeInTheDocument();
      });

      // 1. Export live portfolio -> verify exported CSV preserves thesisTag & thesisNote
      fireEvent.click(screen.getByTestId("portfolio-export-csv-btn"));
      expect(capturedBlobContent).toContain(PORTFOLIO_CSV_HEADER_WITH_THESIS);
      expect(capturedBlobContent).toContain("Compounder");
      expect(capturedBlobContent).toContain("Dividend");
      expect(capturedBlobContent).toContain("Core HKEX cash-flow & gaming moat");
      expect(capturedBlobContent).toContain(
        "Defensive HK/Asia insurance anchor",
      );

      // 2. Clear portfolio completely, then re-import the exported CSV via Import CSV modal
      fireEvent.click(screen.getByTestId("portfolio-clear-btn"));
      expect(getPortfolioState().holdings).toHaveLength(0);

      fireEvent.click(screen.getByTestId("portfolio-import-csv-btn"));
      fireEvent.change(screen.getByTestId("portfolio-import-textarea"), {
        target: { value: capturedBlobContent },
      });

      expect(
        screen.getByTestId("portfolio-import-preview-count"),
      ).toHaveTextContent("Ready to import 4 holdings");

      fireEvent.click(screen.getByTestId("portfolio-import-submit-btn"));

      // 3. Verify portfolio-store & UI rows restored BOTH thesisTag and note verbatim!
      const restored = getPortfolioState();
      expect(restored.holdings).toHaveLength(4);
      expect(
        restored.holdings.find((h) => h.ticker === "0700.HK"),
      ).toMatchObject({
        ticker: "0700.HK",
        shares: 200,
        avgCost: 352,
        thesisTag: "Compounder",
        note: "Core HKEX cash-flow & gaming moat",
      });
      expect(
        restored.holdings.find((h) => h.ticker === "1299.HK"),
      ).toMatchObject({
        ticker: "1299.HK",
        shares: 1000,
        avgCost: 68.5,
        thesisTag: "Dividend",
        note: "Defensive HK/Asia insurance anchor",
      });
      expect(restored.holdings.find((h) => h.ticker === "NVDA")).toMatchObject({
        ticker: "NVDA",
        thesisTag: "Compounder",
        note: "AI infrastructure capex leader",
      });
      expect(restored.holdings.find((h) => h.ticker === "MSFT")).toMatchObject({
        ticker: "MSFT",
        thesisTag: "Compounder",
        note: "Enterprise cloud & Copilot margin compounder",
      });

      await waitFor(() => {
        expect(
          screen.getByTestId("portfolio-thesis-badge-0700.HK"),
        ).toHaveTextContent("Compounder");
        expect(
          screen.getByTestId("portfolio-thesis-note-0700.HK"),
        ).toHaveTextContent("Core HKEX cash-flow & gaming moat");
        expect(
          screen.getByTestId("portfolio-thesis-badge-1299.HK"),
        ).toHaveTextContent("Dividend");
        expect(
          screen.getByTestId("portfolio-thesis-note-1299.HK"),
        ).toHaveTextContent("Defensive HK/Asia insurance anchor");
      });
    } finally {
      globalThis.Blob = OrigBlob;
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      clickSpy.mockRestore();
    }
  });

  it("Cycle 97 P2 fix: preserves both buy_thesis/thesis prose and thesis_tag across all headered CSV variants", () => {
    // 1. buy_thesis + thesis_tag header
    const variantA = parsePortfolioHoldingsCsv(
      "ticker,shares,avg_cost,stop_price,buy_thesis,thesis_tag\nAAPL,10,220.00,200.00,Services moat,Compounder",
    );
    expect(variantA.holdings).toHaveLength(1);
    expect(variantA.holdings[0]).toMatchObject({
      ticker: "AAPL",
      shares: 10,
      avgCost: 220,
      stopPrice: 200,
      notes: "Services moat",
      thesisTag: "Compounder",
    });

    // 2. thesis_tag + buy_thesis reversed header order
    const variantB = parsePortfolioHoldingsCsv(
      "ticker,shares,avg_cost,stop_price,thesis_tag,buy_thesis\n0700.HK,200,350.00,318.00,Dividend,Cash flow compounder",
    );
    expect(variantB.holdings[0]).toMatchObject({
      ticker: "0700.HK",
      thesisTag: "Dividend",
      notes: "Cash flow compounder",
    });

    // 3. thesis + thesis_tag header
    const variantC = parsePortfolioHoldingsCsv(
      "ticker,shares,avg_cost,stop_price,thesis,thesis_tag\nLLY,5,1300.00,1180.00,GLP-1 trial readout,Swing",
    );
    expect(variantC.holdings[0]).toMatchObject({
      ticker: "LLY",
      notes: "GLP-1 trial readout",
      thesisTag: "Swing",
    });

    // 4. Single buy_thesis column with free-form prose (no separate thesis_tag column)
    const variantD = parsePortfolioHoldingsCsv(
      "ticker,shares,avg_cost,stop_price,buy_thesis\nMSFT,15,430.00,400.00,Cloud margin expansion",
    );
    expect(variantD.holdings[0]).toMatchObject({
      ticker: "MSFT",
      notes: "Cloud margin expansion",
    });
    expect(variantD.holdings[0].thesisTag).toBeUndefined();

    // 5. Swapped cell values under buy_thesis + thesis_tag still recover both fields cleanly
    const variantE = parsePortfolioHoldingsCsv(
      "ticker,shares,avg_cost,stop_price,buy_thesis,thesis_tag\nNVDA,20,140.00,125.00,Compounder,Datacenter GPU moat",
    );
    expect(variantE.holdings[0]).toMatchObject({
      ticker: "NVDA",
      thesisTag: "Compounder",
      notes: "Datacenter GPU moat",
    });
  });
});

// ── 6. Cycle 99B: 10th Retina 1200×630 Stress-Test Survival Share Card UI ────

describe("Cycle 99B: Portfolio Stress-Test Survival Card (10th Retina PNG) UI controls", () => {
  const shareRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 340,
      spotPrice: 350,
      stopPrice: 318,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 100,
      avgCost: 130,
      spotPrice: 140,
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440,
      stopPrice: 410,
    },
  ];

  it("renders wrap-safe privacy mask toggle (default ON with high-contrast gold, no .al-chip-btn clash) and Share PNG button right next to Copy Report with zero .al-glass", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const exportSpy = vi
      .spyOn(shareCardExport, "downloadPortfolioStressShareCardPng")
      .mockResolvedValue(true);

    const { container } = render(
      <PortfolioStressSimulator
        rows={shareRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Zero .al-glass across entire rendered simulator
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);

    const copyBtn = screen.getByTestId("stress-copy-report-btn");
    const maskToggle = screen.getByTestId("stress-share-mask-toggle");
    const shareBtn = screen.getByTestId("stress-share-card-btn");

    // Positioned directly beside Copy Report in the print:hidden header bar
    expect(copyBtn.nextElementSibling).toBe(maskToggle);
    expect(maskToggle.nextElementSibling).toBe(shareBtn);
    expect(maskToggle.className).toContain("print:hidden");
    expect(shareBtn.className).toContain("print:hidden");

    // Privacy mask defaults to ON with explicit high-contrast brushed-gold styling & NO .al-chip-btn clash
    expect(maskToggle).toHaveAttribute("aria-pressed", "true");
    expect(maskToggle).toHaveTextContent("Hide $");
    expect(maskToggle.className).toContain("border-[var(--al-gold)]");
    expect(maskToggle.className).toContain("bg-[#fef9eb]");
    expect(maskToggle.className).toContain("text-[#7c5a00]");
    expect(maskToggle.className).toContain("dark:bg-[#241d0c]");
    expect(maskToggle.className).toContain("dark:text-[#f5d57a]");
    expect(maskToggle.className).not.toContain("al-chip-btn");

    expect(shareBtn).toHaveTextContent("Share PNG");

    // Activate US AI Correction macro scenario then click Share PNG (masked default)
    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    soundSpy.mockClear();

    vi.useFakeTimers();
    await act(async () => {
      fireEvent.click(shareBtn);
      await Promise.resolve();
    });

    expect(exportSpy).toHaveBeenCalledTimes(1);
    const maskedPayload = exportSpy.mock.calls[0]?.[0];
    expect(maskedPayload).toMatchObject({
      scenarioLabel: "US AI Correction",
      scenarioSlug: "us-ai",
      displayCurrency: "HKD",
      usShockPct: -12,
      hkShockPct: -4,
      fxRate: 7.8,
      breachedCount: 1,
      totalWithStops: 2,
      noStopCount: 1,
      maskBalances: true,
    });
    expect(maskedPayload?.holdings.map((h) => [h.ticker, h.status])).toEqual([
      ["MSFT", "breached"],
      ["NVDA", "no_stop"],
      ["0700.HK", "safe"],
    ]);

    // Plays tick, shows 2s emerald confirmation with <Check /> and ZERO duplicate literal "✓"
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(shareBtn).toHaveTextContent("Saved PNG");
    expect(shareBtn.textContent).not.toContain("✓");
    expect(shareBtn.querySelector("svg")).not.toBeNull();
    expect(shareBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    // After 2s, reverts cleanly back to Share PNG
    await act(async () => {
      vi.advanceTimersByTime(2050);
    });
    expect(shareBtn).toHaveTextContent("Share PNG");
    expect(shareBtn.style.backgroundColor).toBe("");

    // Toggle Hide $ OFF -> aria-pressed="false" and passes maskBalances: false
    fireEvent.click(maskToggle);
    expect(maskToggle).toHaveAttribute("aria-pressed", "false");
    expect(soundSpy).toHaveBeenCalledWith("tick");

    await act(async () => {
      fireEvent.click(shareBtn);
      await Promise.resolve();
    });
    expect(exportSpy).toHaveBeenCalledTimes(2);
    expect(exportSpy.mock.calls[1]?.[0]?.maskBalances).toBe(false);
  });

  it("cleans up pending Share PNG confirmation timeout cleanly on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    vi.spyOn(
      shareCardExport,
      "downloadPortfolioStressShareCardPng",
    ).mockResolvedValue(true);

    const { unmount } = render(
      <PortfolioStressSimulator
        rows={shareRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const shareBtn = screen.getByTestId("stress-share-card-btn");
    await act(async () => {
      fireEvent.click(shareBtn);
      await Promise.resolve();
    });
    expect(shareBtn).toHaveTextContent("Saved PNG");
    expect(vi.getTimerCount()).toBe(1);

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
  });
});

// ── 7. Cycle 115B: Per-Holding Stress Impact Breakdown ───────────────────────

describe("Cycle 115B: Per-Holding Stress Impact Breakdown", () => {
  const breakdownTestRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 340,
      spotPrice: 350, // -12% -> 308 <= 318 (breached); -10% -> 315 <= 318 (breached); -4% -> 336 (safe)
      stopPrice: 318,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 100,
      avgCost: 130,
      spotPrice: 140, // no stop set
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440, // -12% -> 387.2 <= 410 (breached); -4% -> 422.4 (safe)
      stopPrice: 410,
    },
  ];

  it("buildHoldingStressBreakdown computes US + HKEX split shock math, worst-hit sorting, and breached / safe / no_stop classification", () => {
    const rowsWithExtraHk: PortfolioStressRowInput[] = [
      ...breakdownTestRows,
      {
        ticker: "1299.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        shares: 500,
        avgCost: 68,
        spotPrice: 70, // -12% -> 61.60 > 58 (safe)
        stopPrice: 58,
      },
    ];

    const result: HoldingStressBreakdownRow[] = buildHoldingStressBreakdown({
      rows: rowsWithExtraHk,
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.84,
      usShockPct: -4,
      hkShockPct: -12,
    });

    // Worst-hit first (deltaDisplay ascending): 0700.HK (-8400), 1299.HK (-4200), NVDA (-3550.4), MSFT (-1115.84)
    expect(result.map((r) => r.ticker)).toEqual([
      "0700.HK",
      "1299.HK",
      "NVDA",
      "MSFT",
    ]);

    expect(result[0]).toEqual({
      ticker: "0700.HK",
      market: "hk",
      localPrefix: "HK$",
      shares: 200,
      baseSpot: 350,
      stressedSpot: 308,
      shockPct: -12,
      baseValueDisplay: 70000,
      stressedValueDisplay: 61600,
      deltaDisplay: -8400,
      stopPrice: 318,
      stopStatus: "breached",
    });

    expect(result[1]).toEqual({
      ticker: "1299.HK",
      market: "hk",
      localPrefix: "HK$",
      shares: 500,
      baseSpot: 70,
      stressedSpot: 61.6,
      shockPct: -12,
      baseValueDisplay: 35000,
      stressedValueDisplay: 30800,
      deltaDisplay: -4200,
      stopPrice: 58,
      stopStatus: "safe",
    });

    expect(result[2]).toEqual({
      ticker: "NVDA",
      market: "us",
      localPrefix: "$",
      shares: 100,
      baseSpot: 140,
      stressedSpot: 134.4,
      shockPct: -4,
      baseValueDisplay: 108920,
      stressedValueDisplay: 105369.6,
      deltaDisplay: -3550.4,
      stopPrice: null,
      stopStatus: "no_stop",
    });

    expect(result[3]).toEqual({
      ticker: "MSFT",
      market: "us",
      localPrefix: "$",
      shares: 10,
      baseSpot: 440,
      stressedSpot: 422.4,
      shockPct: -4,
      baseValueDisplay: 34232,
      stressedValueDisplay: 33116.16,
      deltaDisplay: -1115.84,
      stopPrice: 410,
      stopStatus: "safe",
    });
  });

  it("buildHoldingStressBreakdown supports USD display currency, exact stop boundary breach, invalid row filtering, and ticker tie-break", () => {
    const usdConverted = buildHoldingStressBreakdown({
      rows: [
        {
          ticker: "0700.hk ",
          currency: "HKD",
          currencyPrefix: "HK$",
          shares: 200,
          avgCost: 340,
          spotPrice: 350,
          stopPrice: 315, // exact equality at -10% -> breached
        },
        {
          ticker: "ZERO_SHARES",
          currency: "USD",
          currencyPrefix: "$",
          shares: 0,
          avgCost: 100,
          spotPrice: 120,
          stopPrice: 90,
        },
        {
          ticker: "BAD_SPOT",
          currency: "USD",
          currencyPrefix: "$",
          shares: 10,
          avgCost: 100,
          spotPrice: -5,
          stopPrice: null,
        },
      ],
      displayCurrency: "USD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.8,
      usShockPct: 0,
      hkShockPct: -10,
    });

    expect(usdConverted).toHaveLength(1);
    expect(usdConverted[0]).toEqual({
      ticker: "0700.HK",
      market: "hk",
      localPrefix: "HK$",
      shares: 200,
      baseSpot: 350,
      stressedSpot: 315,
      shockPct: -10,
      baseValueDisplay: 8997.43,
      stressedValueDisplay: 8076.92,
      deltaDisplay: -920.51,
      stopPrice: 315,
      stopStatus: "breached",
    });

    // Identical deltaDisplay (0%) tie-breaks deterministically by normalized ticker ascending
    const tied = buildHoldingStressBreakdown({
      rows: [
        {
          ticker: " nvda ",
          currency: "USD",
          currencyPrefix: "$",
          shares: 10,
          avgCost: 130,
          spotPrice: 140,
          stopPrice: null,
        },
        {
          ticker: "0700.HK",
          currency: "HKD",
          currencyPrefix: "HK$",
          shares: 100,
          avgCost: 340,
          spotPrice: 350,
          stopPrice: 318,
        },
        {
          ticker: "aapl",
          currency: "USD",
          currencyPrefix: "$",
          shares: 15,
          avgCost: 200,
          spotPrice: 220,
          stopPrice: 195,
        },
      ],
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.78,
      usShockPct: 0,
      hkShockPct: 0,
    });
    expect(tied.map((r) => r.ticker)).toEqual(["0700.HK", "AAPL", "NVDA"]);
    expect(tied.every((r) => r.deltaDisplay === 0)).toBe(true);
  });

  it("renders Per-Holding Impact toggle collapsed by default and expands with brushed-gold active styling + tick audio on click", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={breakdownTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const toggle = screen.getByTestId("stress-holding-breakdown-toggle");
    expect(toggle).toHaveTextContent("Per-Holding Impact (3)");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle.className).toContain("print:hidden");
    expect(toggle.className).not.toContain("al-chip-btn");
    expect(
      screen.queryByTestId("stress-holding-breakdown-table"),
    ).not.toBeInTheDocument();

    // Expand -> plays tick, sets aria-expanded="true", applies brushed-gold active classes
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle.className).toContain("border-[var(--al-gold)]");
    expect(toggle.className).toContain("bg-[#fef9eb]");
    expect(toggle.className).toContain("text-[#7c5a00]");
    expect(toggle.className).toContain("dark:bg-[#241d0c]");
    expect(toggle.className).toContain("dark:text-[#f5d57a]");
    expect(
      screen.getByTestId("stress-holding-breakdown-table"),
    ).toBeInTheDocument();

    // Collapse back -> plays tick, hides table
    fireEvent.click(toggle);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByTestId("stress-holding-breakdown-table"),
    ).not.toBeInTheDocument();
  });

  it("renders clickable /tickers?ticker=... links, spot-to-stressed prices, stop status badges, and worst-hit ordering", () => {
    render(
      <PortfolioStressSimulator
        rows={breakdownTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Reveal cash deltas (turn Hide $ OFF) and expand breakdown table
    fireEvent.click(screen.getByTestId("stress-share-mask-toggle"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // Apply HK Tech Selloff (US -3%, HKEX -10%, FX 7.84)
    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));

    const table = screen.getByTestId("stress-holding-breakdown-table");
    const renderedRows = Array.from(
      table.querySelectorAll<HTMLElement>('[data-testid^="stress-holding-row-"]'),
    );
    expect(renderedRows.map((el) => el.dataset.testid)).toEqual([
      "stress-holding-row-0700.HK",
      "stress-holding-row-NVDA",
      "stress-holding-row-MSFT",
    ]);

    // Clickable ticker links pointing to /tickers?ticker=<encoded>
    expect(screen.getByTestId("stress-holding-link-0700.HK")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK",
    );
    expect(screen.getByTestId("stress-holding-link-NVDA")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );
    expect(screen.getByTestId("stress-holding-link-MSFT")).toHaveAttribute(
      "href",
      "/tickers?ticker=MSFT",
    );

    // Spot -> Stressed Price & share counts
    expect(screen.getByTestId("stress-holding-row-0700.HK")).toHaveTextContent(
      "200 sh",
    );
    expect(screen.getByTestId("stress-holding-price-0700.HK")).toHaveTextContent(
      "HK$350.00 → HK$315.00",
    );
    expect(screen.getByTestId("stress-holding-price-NVDA")).toHaveTextContent(
      "$140.00 → $135.80",
    );
    expect(screen.getByTestId("stress-holding-price-MSFT")).toHaveTextContent(
      "$440.00 → $426.80",
    );

    // Unmasked Impact Deltas
    expect(screen.getByTestId("stress-holding-delta-0700.HK")).toHaveTextContent(
      "-HK$7,000 (-10.0%)",
    );
    expect(screen.getByTestId("stress-holding-delta-NVDA")).toHaveTextContent(
      "-HK$2,453 (-3.0%)",
    );
    expect(screen.getByTestId("stress-holding-delta-MSFT")).toHaveTextContent(
      "-HK$771 (-3.0%)",
    );

    // Semantic Stop Status badges
    const stop0700 = screen.getByTestId("stress-holding-stop-0700.HK");
    const stopNvda = screen.getByTestId("stress-holding-stop-NVDA");
    const stopMsft = screen.getByTestId("stress-holding-stop-MSFT");
    expect(stop0700).toHaveTextContent("Breached");
    expect(stop0700).toHaveAttribute("data-variant", "red");
    expect(stopNvda).toHaveTextContent("No Stop");
    expect(stopNvda).toHaveAttribute("data-variant", "gray");
    expect(stopMsft).toHaveTextContent("Safe");
    expect(stopMsft).toHaveAttribute("data-variant", "green");
  });

  it("live-updates breakdown ordering, stressed spots, deltas, and stop statuses across macro scenarios and slider drags", () => {
    render(
      <PortfolioStressSimulator
        rows={breakdownTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-share-mask-toggle"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    const getOrderedTickers = () =>
      Array.from(
        screen
          .getByTestId("stress-holding-breakdown-table")
          .querySelectorAll<HTMLElement>('[data-testid^="stress-holding-row-"]'),
      ).map((el) => el.dataset.testid?.replace("stress-holding-row-", ""));

    // Baseline 0%: alphabetical tie-break
    expect(getOrderedTickers()).toEqual(["0700.HK", "MSFT", "NVDA"]);

    // Switch to US AI Correction (US -12% / HKEX -4% / FX 7.80) -> NVDA worst-hit, MSFT breached, 0700.HK safe
    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    expect(getOrderedTickers()).toEqual(["NVDA", "MSFT", "0700.HK"]);
    expect(screen.getByTestId("stress-holding-delta-NVDA")).toHaveTextContent(
      "-HK$12,824 (-12.0%)",
    );
    expect(screen.getByTestId("stress-holding-stop-MSFT")).toHaveTextContent(
      "Breached",
    );
    expect(screen.getByTestId("stress-holding-stop-0700.HK")).toHaveTextContent(
      "Safe",
    );

    // Drag split sliders to HKEX -12% / US -4% -> 0700.HK flips worst-hit & Breached, MSFT recovers to Safe
    fireEvent.change(screen.getByTestId("portfolio-hk-shock-slider"), {
      target: { value: "-12" },
    });
    fireEvent.change(screen.getByTestId("portfolio-us-shock-slider"), {
      target: { value: "-4" },
    });
    expect(getOrderedTickers()).toEqual(["0700.HK", "NVDA", "MSFT"]);
    expect(screen.getByTestId("stress-holding-price-0700.HK")).toHaveTextContent(
      "HK$350.00 → HK$308.00",
    );
    expect(screen.getByTestId("stress-holding-delta-0700.HK")).toHaveTextContent(
      "-HK$8,400 (-12.0%)",
    );
    expect(screen.getByTestId("stress-holding-stop-0700.HK")).toHaveTextContent(
      "Breached",
    );
    expect(screen.getByTestId("stress-holding-stop-MSFT")).toHaveTextContent(
      "Safe",
    );

    // Reset to 0% -> restores 0.0% deltas & Safe status while keeping drawer open
    fireEvent.click(screen.getByTestId("portfolio-stress-reset-btn"));
    expect(screen.getByTestId("stress-holding-delta-0700.HK")).toHaveTextContent(
      "HK$0 (0.0%)",
    );
    expect(screen.getByTestId("stress-holding-stop-0700.HK")).toHaveTextContent(
      "Safe",
    );
  });

  it("respects Hide $ privacy mask: masks cash deltas to •••• (data-masked=true) while preserving % shock and stop status badges", () => {
    render(
      <PortfolioStressSimulator
        rows={breakdownTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const maskToggle = screen.getByTestId("stress-share-mask-toggle");
    expect(maskToggle).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // Masked default ON -> cash amounts hidden behind ••••, % shock & stop pills preserved!
    const delta0700 = screen.getByTestId("stress-holding-delta-0700.HK");
    const deltaNvda = screen.getByTestId("stress-holding-delta-NVDA");
    const deltaMsft = screen.getByTestId("stress-holding-delta-MSFT");

    expect(delta0700).toHaveAttribute("data-masked", "true");
    expect(delta0700).toHaveTextContent("•••• (-10.0%)");
    expect(delta0700.textContent).not.toContain("7,000");

    expect(deltaNvda).toHaveAttribute("data-masked", "true");
    expect(deltaNvda).toHaveTextContent("•••• (-3.0%)");
    expect(deltaNvda.textContent).not.toContain("2,453");

    expect(deltaMsft).toHaveAttribute("data-masked", "true");
    expect(deltaMsft).toHaveTextContent("•••• (-3.0%)");

    // Stop badges remain fully visible under privacy mask
    expect(screen.getByTestId("stress-holding-stop-0700.HK")).toHaveTextContent(
      "Breached",
    );
    expect(screen.getByTestId("stress-holding-stop-NVDA")).toHaveTextContent(
      "No Stop",
    );
    expect(screen.getByTestId("stress-holding-stop-MSFT")).toHaveTextContent(
      "Safe",
    );

    // Toggle Hide $ OFF -> reveals exact cash deltas with data-masked="false"
    fireEvent.click(maskToggle);
    expect(maskToggle).toHaveAttribute("aria-pressed", "false");
    expect(delta0700).toHaveAttribute("data-masked", "false");
    expect(delta0700).toHaveTextContent("-HK$7,000 (-10.0%)");
    expect(deltaNvda).toHaveAttribute("data-masked", "false");
    expect(deltaNvda).toHaveTextContent("-HK$2,453 (-3.0%)");

    // Toggle Hide $ back ON -> re-masks immediately
    fireEvent.click(maskToggle);
    expect(delta0700).toHaveAttribute("data-masked", "true");
    expect(delta0700).toHaveTextContent("•••• (-10.0%)");
  });

  it("enforces zero .al-glass tokens, solid opaque breakdown surfaces, and mobile-safe overflow classes when expanded", () => {
    const { container } = render(
      <PortfolioStressSimulator
        rows={breakdownTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-holding-breakdown-toggle"));

    // Strictly zero .al-glass anywhere in the expanded simulator
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\bal-glass\b/);

    const table = screen.getByTestId("stress-holding-breakdown-table");
    expect(table.className).toContain("bg-slate-50");
    expect(table.className).toContain("dark:bg-[#1e293b]");
    expect(table.className).toContain("min-w-0");
    expect(table.className).toContain("max-w-full");
    expect(table.className).toContain("overflow-hidden");

    // Each holding renders exactly once (no duplicate mobile/desktop testids) with mobile-safe classes
    for (const ticker of ["0700.HK", "NVDA", "MSFT"]) {
      const row = screen.getByTestId(`stress-holding-row-${ticker}`);
      expect(row.className).toContain("min-w-0");
      expect(row.className).toContain("max-w-full");
      expect(row.className).toContain("grid-cols-1");
    }
  });
});

// ── 8. Cycle 127B: 1-Click Arm Missing Stops, Save Worst-Hit Note & Privacy-Safe Markdown ─

describe("Cycle 127B: Arm Unprotected Stops, Save Worst-Hit Note & Privacy-Safe Stress Markdown", () => {
  const unprotectedMixedRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 360,
      spotPrice: 381, // -6% raw = 358.14 -> HKEX Rule 501 tick (0.20) down = 358.00
      stopPrice: null,
    },
    {
      ticker: "1299.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 500,
      avgCost: 70,
      spotPrice: 74.75, // -6% raw = 70.265 -> HKEX Rule 501 tick (0.05) down = 70.25
      stopPrice: null,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 50,
      avgCost: 130,
      spotPrice: 137.33, // -6% raw = 129.0902 -> round2 = 129.09
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440, // already protected
      stopPrice: 410,
    },
  ];

  const scenarioTestRows: PortfolioStressRowInput[] = [
    {
      ticker: "0700.HK",
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      avgCost: 350,
      spotPrice: 380, // -10% -> 342.00 <= 350 (breached); base value HK$76,000 -> delta -HK$7,600
      stopPrice: 350,
    },
    {
      ticker: "NVDA",
      currency: "USD",
      currencyPrefix: "$",
      shares: 100,
      avgCost: 130,
      spotPrice: 140, // unprotected; US AI -12% -> worst-hit in HKD
      stopPrice: null,
    },
    {
      ticker: "MSFT",
      currency: "USD",
      currencyPrefix: "$",
      shares: 10,
      avgCost: 420,
      spotPrice: 440,
      stopPrice: 410,
    },
  ];

  it("hides stress-arm-unprotected-btn when all holdings already have stops configured", () => {
    const allProtectedRows: PortfolioStressRowInput[] = [
      {
        ticker: "0700.HK",
        currency: "HKD",
        currencyPrefix: "HK$",
        shares: 200,
        avgCost: 340,
        spotPrice: 350,
        stopPrice: 318,
      },
      {
        ticker: "MSFT",
        currency: "USD",
        currencyPrefix: "$",
        shares: 10,
        avgCost: 420,
        spotPrice: 440,
        stopPrice: 410,
      },
    ];

    render(
      <PortfolioStressSimulator
        rows={allProtectedRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    expect(
      screen.queryByTestId("stress-arm-unprotected-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders singular/plural Arm Missing Stop label inside portfolio-stress-stop-chips with print:hidden and zero al-glass", () => {
    const { container, rerender } = render(
      <PortfolioStressSimulator
        rows={scenarioTestRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    const chipsBar = screen.getByTestId("portfolio-stress-stop-chips");
    const armBtn = screen.getByTestId("stress-arm-unprotected-btn");
    expect(chipsBar).toContainElement(armBtn);
    expect(armBtn).toHaveTextContent("Arm 1 Missing Stop");
    expect(armBtn.textContent).not.toContain("Stops");
    expect(armBtn.className).toContain("al-print-hide");
    expect(armBtn.className).toContain("print:hidden");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toMatch(/\bal-glass\b|backdrop-blur/);

    rerender(
      <PortfolioStressSimulator
        rows={unprotectedMixedRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    expect(screen.getByTestId("stress-arm-unprotected-btn")).toHaveTextContent(
      "Arm 3 Missing Stops",
    );
  });

  it("arms -6% stops into level-alerts-store from original baseSpot with HKEX Rule 501 tick snapping for .HK and round2 for US, plays arm audio, and shows emerald Armed N feedback", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    render(
      <PortfolioStressSimulator
        rows={unprotectedMixedRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Shock portfolio to -10% first to prove stops still compute -6% off ORIGINAL baseSpot (not crashed spot!)
    fireEvent.click(screen.getByTestId("portfolio-shock-preset--10"));
    soundSpy.mockClear();

    vi.useFakeTimers();
    const armBtn = screen.getByTestId("stress-arm-unprotected-btn");
    fireEvent.click(armBtn);

    expect(soundSpy).toHaveBeenCalledWith("arm");
    expect(armBtn).toHaveTextContent("Armed 3");
    // Solid emerald feedback with SVG <Check /> and ZERO duplicate literal "✓"
    expect(armBtn.textContent).not.toContain("✓");
    expect(armBtn.querySelector("svg")).not.toBeNull();
    expect(armBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(armBtn.style.color).toBe("var(--al-green-fg)");

    const storedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
    ) as LevelAlertRule[];

    expect(storedAlerts).toHaveLength(3);

    const tencentAlert = storedAlerts.find((r) => r.ticker === "0700.HK");
    const aiaAlert = storedAlerts.find((r) => r.ticker === "1299.HK");
    const nvdaAlert = storedAlerts.find((r) => r.ticker === "NVDA");
    const msftAlert = storedAlerts.find((r) => r.ticker === "MSFT");

    // Protected MSFT must not be touched
    expect(msftAlert).toBeUndefined();

    // 0700.HK: 381 * 0.94 = 358.14 -> HKEX tick (0.20) down = 358.00
    expect(tencentAlert).toMatchObject({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      direction: "below",
      price: 358,
      currencyPrefix: "HK$",
      armedSpot: 381,
    });
    expect(isValidHkexTick(tencentAlert!.price)).toBe(true);

    // 1299.HK: 74.75 * 0.94 = 70.265 -> HKEX tick (0.05) down = 70.25
    expect(aiaAlert).toMatchObject({
      id: "1299.HK:stop",
      ticker: "1299.HK",
      kind: "stop",
      direction: "below",
      price: 70.25,
      currencyPrefix: "HK$",
      armedSpot: 74.75,
    });
    expect(isValidHkexTick(aiaAlert!.price)).toBe(true);

    // NVDA: 137.33 * 0.94 = 129.0902 -> round2 = 129.09
    expect(nvdaAlert).toMatchObject({
      id: "NVDA:stop",
      ticker: "NVDA",
      kind: "stop",
      direction: "below",
      price: 129.09,
      currencyPrefix: "$",
      armedSpot: 137.33,
    });

    // Reverts cleanly after 2000ms
    await act(async () => {
      vi.advanceTimersByTime(2050);
    });
    expect(armBtn).toHaveTextContent("Arm 3 Missing Stops");
    expect(armBtn.style.backgroundColor).toBe("");
  });

  it("keeps emerald Armed N feedback visible for 2000ms after parent updates rows with stops and cleans up timer on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const { rerender, unmount } = render(
      <PortfolioStressSimulator
        rows={scenarioTestRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-arm-unprotected-btn"));
    expect(screen.getByTestId("stress-arm-unprotected-btn")).toHaveTextContent(
      "Armed 1",
    );

    // Simulate parent re-rendering once NVDA now has a stopPrice set
    const nowProtectedRows = scenarioTestRows.map((row) =>
      row.ticker === "NVDA" ? { ...row, stopPrice: 131.6 } : row,
    );
    rerender(
      <PortfolioStressSimulator
        rows={nowProtectedRows}
        idleCashUsd={5000}
        idleCashHkd={20000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    // Brief feedback remains mounted while timer is active
    expect(screen.getByTestId("stress-arm-unprotected-btn")).toHaveTextContent(
      "Armed 1",
    );
    // Drain any 0ms React scheduler task so only the 2000ms feedback timer remains pending
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(vi.getTimerCount()).toBe(1);

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
  });

  it("buildPortfolioStressNoteSummary formats scenario, worst-hit ticker, spot move, % shock, stop status, FX, privacy hideMoney, and <=200 char … truncation", () => {
    const worstHitHk: HoldingStressBreakdownRow = {
      ticker: "0700.HK",
      market: "hk",
      localPrefix: "HK$",
      shares: 200,
      baseSpot: 380,
      stressedSpot: 342,
      shockPct: -10,
      baseValueDisplay: 76000,
      stressedValueDisplay: 68400,
      deltaDisplay: -7600,
      stopPrice: 350,
      stopStatus: "breached",
    };

    // Privacy-safe mode (hideMoney: true) omits dollar delta while preserving market prices, %, stop & FX
    const maskedNote = buildPortfolioStressNoteSummary({
      scenarioLabel: "HK Tech Selloff",
      worstHit: worstHitHk,
      usShockPct: -3,
      hkShockPct: -10,
      simulatedFxRate: 7.84,
      hideMoney: true,
      displayPrefix: "HK$",
    });
    expect(maskedNote).toBe(
      "[Stress · HK Tech Selloff] 0700.HK · HK$380.00 → HK$342.00 (-10.0%) · Stop Breached (FX 7.84)",
    );
    expect(maskedNote).not.toContain("7,600");
    expect(maskedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // Unmasked mode (hideMoney: false + displayPrefix) includes dollar delta
    const unmaskedNote = buildPortfolioStressNoteSummary({
      scenarioLabel: "HK Tech Selloff",
      worstHit: worstHitHk,
      usShockPct: -3,
      hkShockPct: -10,
      simulatedFxRate: 7.84,
      hideMoney: false,
      displayPrefix: "HK$",
    });
    expect(unmaskedNote).toContain("[Stress · HK Tech Selloff] 0700.HK");
    expect(unmaskedNote).toContain("HK$380.00 → HK$342.00 (-10.0%)");
    expect(unmaskedNote).toContain("-HK$7,600");
    expect(unmaskedNote).toContain("Stop Breached (FX 7.84)");
    expect(unmaskedNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

    // Safe & No Stop labels
    const noStopNote = buildPortfolioStressNoteSummary({
      scenarioLabel: "US AI Correction",
      worstHit: {
        ...worstHitHk,
        ticker: "NVDA",
        market: "us",
        localPrefix: "$",
        baseSpot: 140,
        stressedSpot: 123.2,
        shockPct: -12,
        stopPrice: null,
        stopStatus: "no_stop",
      },
      usShockPct: -12,
      hkShockPct: -4,
      simulatedFxRate: 7.8,
      hideMoney: true,
    });
    expect(noStopNote).toContain("NVDA · $140.00 → $123.20 (-12.0%)");
    expect(noStopNote).toContain("No Stop (FX 7.80)");

    const safeNote = buildPortfolioStressNoteSummary({
      scenarioLabel: "Baseline (0.0%)",
      worstHit: {
        ...worstHitHk,
        stressedSpot: 380,
        shockPct: 0,
        deltaDisplay: 0,
        stopStatus: "safe",
      },
      usShockPct: 0,
      hkShockPct: 0,
      simulatedFxRate: 7.78,
      hideMoney: true,
    });
    expect(safeNote).toContain("Stop Safe (FX 7.78)");

    // Strict <= 200 char cap with clean "…" ellipsis truncation
    const overlongNote = buildPortfolioStressNoteSummary({
      scenarioLabel: "Extreme Multi-Factor Macro Contagion ".repeat(8),
      worstHit: worstHitHk,
      usShockPct: -12,
      hkShockPct: -15,
      simulatedFxRate: 7.85,
      hideMoney: false,
      displayPrefix: "HK$",
    });
    expect(overlongNote.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(overlongNote.endsWith("…")).toBe(true);
  });

  it("stress-save-note-btn persists worst-hit stress note to ticker-notes-store, reacts to scenario switches, fires complete audio, and shows emerald Saved {ticker}", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    const { container } = render(
      <PortfolioStressSimulator
        rows={scenarioTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    expect(container.querySelector(".al-glass")).toBeNull();

    const saveNoteBtn = screen.getByTestId("stress-save-note-btn");
    expect(saveNoteBtn).toBeInTheDocument();
    expect(saveNoteBtn.className).toContain("al-print-hide");
    expect(saveNoteBtn.className).toContain("print:hidden");

    // 1. Click HK Tech Selloff -> 0700.HK is worst-hit! (Hide $ is ON by default -> omits dollar impact)
    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));
    expect(saveNoteBtn).toHaveTextContent("Save 0700.HK Note");
    soundSpy.mockClear();

    vi.useFakeTimers();
    fireEvent.click(saveNoteBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveNoteBtn).toHaveTextContent("Saved 0700.HK");
    expect(saveNoteBtn.textContent).not.toContain("✓");
    expect(saveNoteBtn.querySelector("svg")).not.toBeNull();
    expect(saveNoteBtn.style.backgroundColor).toBe("var(--al-green-bg)");

    const savedHkNote = getTickerNote("0700.HK");
    expect(savedHkNote).not.toBeNull();
    expect(savedHkNote?.note).toBe(
      "[Stress · HK Tech Selloff] 0700.HK · HK$380.00 → HK$342.00 (-10.0%) · Stop Breached (FX 7.84)",
    );
    expect(savedHkNote?.note).not.toContain("7,600");

    // Reverts cleanly after 2000ms
    await act(async () => {
      vi.advanceTimersByTime(2050);
    });
    expect(saveNoteBtn).toHaveTextContent("Save 0700.HK Note");
    expect(saveNoteBtn.style.backgroundColor).toBe("");

    // 2. Switch to US AI Correction & disable Hide $ -> worst-hit flips to NVDA and includes dollar impact!
    fireEvent.click(screen.getByTestId("stress-scenario-us-ai"));
    fireEvent.click(screen.getByTestId("stress-share-mask-toggle"));
    expect(saveNoteBtn).toHaveTextContent("Save NVDA Note");
    soundSpy.mockClear();

    fireEvent.click(saveNoteBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(saveNoteBtn).toHaveTextContent("Saved NVDA");

    const savedUsNote = getTickerNote("NVDA");
    expect(savedUsNote).not.toBeNull();
    expect(savedUsNote?.note).toContain("[Stress · US AI Correction] NVDA");
    expect(savedUsNote?.note).toContain("$140.00 → $123.20 (-12.0%)");
    expect(savedUsNote?.note).toContain("-HK$12,824");
    expect(savedUsNote?.note).toContain("No Stop (FX 7.80)");
    expect(savedUsNote!.note.length).toBeLessThanOrEqual(
      TICKER_NOTE_MAX_LENGTH,
    );
  });

  it("cleans up pending Save Worst-Hit Note timeout cleanly on unmount", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    const { unmount } = render(
      <PortfolioStressSimulator
        rows={scenarioTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-save-note-btn"));
    expect(screen.getByTestId("stress-save-note-btn")).toHaveTextContent(
      "Saved 0700.HK",
    );
    // Drain any 0ms React scheduler task so only the 2000ms feedback timer remains pending
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(vi.getTimerCount()).toBe(1);

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
  });

  it("buildPortfolioStressMarkdown with hideMoney: true masks dollar equity/delta/P&L with [Hidden] while preserving %, scenario, FX, and stops, and stays backward-compatible when omitted", () => {
    const result = computePortfolioStress({
      rows: scenarioTestRows,
      idleCashUsd: 10000,
      idleCashHkd: 50000,
      displayCurrency: "HKD",
      liveFxRate: 7.78,
      simulatedFxRate: 7.84,
      usShockPct: -3,
      hkShockPct: -10,
    });

    const maskedMd = buildPortfolioStressMarkdown({
      result,
      displayCurrency: "HKD",
      usShockPct: -3,
      hkShockPct: -10,
      liveFxRate: 7.78,
      simulatedFxRate: 7.84,
      now: new Date("2026-12-24T00:00:00Z"),
      hideMoney: true,
    });

    // Dollar equity/delta/P&L replaced by [Hidden], % impacts preserved
    expect(maskedMd).toContain("| Base Equity | [Hidden] |");
    expect(maskedMd).toContain("| Stressed Equity | [Hidden] |");
    expect(maskedMd).toMatch(/\| Equity Delta \| \[Hidden\] \([-+]?\d+\.\d%\) \|/);
    expect(maskedMd).toMatch(
      /\| Stressed Unrealized P&L \| \[Hidden\] \([-+]?\d+\.\d%\) \|/,
    );
    expect(maskedMd).not.toContain(
      `HK$${Math.round(result.baseEquityDisplay).toLocaleString("en-US")}`,
    );
    expect(maskedMd).not.toContain(
      `HK$${Math.round(result.stressedEquityDisplay).toLocaleString("en-US")}`,
    );

    // Scenario, shocks, FX, and stop sections remain completely intact
    expect(maskedMd).toContain("**Scenario:** HK Tech Selloff");
    expect(maskedMd).toContain("**US Equity Shock:** -3.0%");
    expect(maskedMd).toContain("**HKEX Equity Shock:** -10.0%");
    expect(maskedMd).toContain("**USD/HKD Rate:** 7.84 (live 7.78)");
    expect(maskedMd).toContain("| Stops Breached | 1 / 2 |");
    expect(maskedMd).toContain("| 0700.HK | HK$350.00 | HK$342.00 | -10.0% |");
    expect(maskedMd).toContain("- **NVDA** — Stressed Spot $135.80 (no stop set)");

    // Backward-compatible default (hideMoney omitted -> exact dollar amounts emitted)
    const defaultMd = buildPortfolioStressMarkdown({
      result,
      displayCurrency: "HKD",
      usShockPct: -3,
      hkShockPct: -10,
      liveFxRate: 7.78,
      simulatedFxRate: 7.84,
      now: new Date("2026-12-24T00:00:00Z"),
    });
    expect(defaultMd).not.toContain("[Hidden]");
    expect(defaultMd).toContain(
      `| Base Equity | HK$${Math.round(result.baseEquityDisplay).toLocaleString("en-US")} |`,
    );
  });

  it("stress-copy-report-btn honors the Hide $ privacy mask toggle (masked default ON -> [Hidden], toggled OFF -> exact dollars)", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <PortfolioStressSimulator
        rows={scenarioTestRows}
        idleCashUsd={10000}
        idleCashHkd={50000}
        displayCurrency="HKD"
        liveFxRate={7.78}
      />,
    );

    fireEvent.click(screen.getByTestId("stress-scenario-hk-tech"));

    // Default Hide $ is ON -> copied Markdown masks dollar equity/delta/P&L with [Hidden]
    await act(async () => {
      fireEvent.click(screen.getByTestId("stress-copy-report-btn"));
      await Promise.resolve();
    });
    const maskedCopied = copySpy.mock.calls[0]?.[0] ?? "";
    expect(maskedCopied).toContain("| Base Equity | [Hidden] |");
    expect(maskedCopied).toContain("| Stressed Equity | [Hidden] |");
    expect(maskedCopied).toContain("**Scenario:** HK Tech Selloff");

    // Toggle Hide $ OFF -> copied Markdown includes exact dollar figures
    fireEvent.click(screen.getByTestId("stress-share-mask-toggle"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("stress-copy-report-btn"));
      await Promise.resolve();
    });
    const unmaskedCopied = copySpy.mock.calls[1]?.[0] ?? "";
    expect(unmaskedCopied).not.toContain("[Hidden]");
    expect(unmaskedCopied).toMatch(/\| Base Equity \| HK\$[\d,]+ \|/);
  });
});
