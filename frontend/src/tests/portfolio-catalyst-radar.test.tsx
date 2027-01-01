/**
 * Unit & integration tests for Cycle 75 Track 75A:
 * Personal Holdings Catalyst & Earnings Ambush Radar + 1-Click Holdings `.ics` Calendar Export
 *
 * Covers:
 * - buildHoldingsCatalystEvents: chronological sorting, earnings priority on tie,
 *   <= 14d ambush detection, ±8% earnings move stakes math for both HK$ and $,
 *   live quote preference / avgCost fallback, case-insensitive matching, and filtering
 *   out non-held tickers & out-of-horizon events
 * - RFC-5545 `.ics` builder (08:30 HKT morning reminders, VTIMEZONE, VALARM, CRLF, filename)
 * - PortfolioCatalystRadar UI: ambush pill, earnings (<=14d amber & >14d muted) & ex-div rows,
 *   Clear skies peace-of-mind state, 1-click Export .ics download + 2s emerald ✓ Saved .ics +
 *   playDeskSound("tick"), Arm Stop callback & armed hiding, silent degradation on API rejection,
 *   10-minute module cache reuse + TTL expiration, and zero al-glass
 * - PortfolioCopilotPanel integration: hidden when empty, mounted right below PortfolioExposureCard
 *   when holdings exist, and live Arm Stop sync with level-alerts-store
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

import {
  buildCatalystEventNoteSummary,
  buildHoldingsCatalystEvents,
  buildHoldingsCatalystIcs,
  buildPortfolioCatalystMarkdown,
  clearPortfolioCatalystCache,
  holdingsCatalystIcsFilename,
  PORTFOLIO_CATALYST_CACHE_TTL_MS,
  PortfolioCatalystRadar,
  type CatalystRadarFilter,
  type HoldingCatalystEvent,
  type PortfolioCatalystHoldingInput,
} from "@/components/PortfolioCatalystRadar";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import * as api from "@/lib/api";
import type { MarketCatalystItem } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearAllLevelAlerts,
  LEVEL_ALERTS_STORAGE_KEY,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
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

function makeCard(
  overrides: Partial<SignalCard> & {
    ticker: string;
    signal: Signal;
    spot?: number;
    support?: number;
    resistance?: number;
  },
): SignalCard {
  const { ticker, signal, spot, support, resistance, ...rest } = overrides;
  const currency = ticker.toUpperCase().endsWith(".HK") ? "HKD" : "USD";
  const price_snapshot =
    spot != null ? [{ ticker, price: spot, currency }] : [];
  const techRow: Record<string, unknown> = { ticker };
  if (spot != null) techRow.current_price = spot;
  if (support != null) techRow.support_level = support;
  if (resistance != null) techRow.resistance_level = resistance;

  return {
    id: 1,
    ticker,
    run_id: "run-75a",
    agent_id: 1,
    signal,
    conviction: 4,
    one_line: `${ticker} thesis`,
    key_catalyst: "Earnings cycle",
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

const SAMPLE_HOLDINGS: PortfolioCatalystHoldingInput[] = [
  {
    ticker: "0700.hk",
    shares: 200,
    avgCost: 350,
    currency: "HKD",
  },
  {
    ticker: "nvda",
    shares: 15,
    avgCost: 136,
    currency: "USD",
  },
  {
    ticker: "1299.HK",
    shares: 1000,
    avgCost: 68,
    currency: "HKD",
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPortfolioCatalystCache();

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeCard({
        id: 401,
        ticker: "0700.HK",
        signal: "BULLISH",
        spot: 395,
        support: 365,
        resistance: 445,
      }),
      makeCard({
        id: 402,
        ticker: "NVDA",
        signal: "BULLISH",
        spot: 150,
        support: 135,
        resistance: 180,
      }),
      makeCard({
        id: 403,
        ticker: "MSFT",
        signal: "NEUTRAL",
        spot: 445,
        support: 420,
        resistance: 475,
      }),
      makeCard({
        id: 404,
        ticker: "1299.HK",
        signal: "BULLISH",
        spot: 72,
        support: 65,
        resistance: 84,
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
            price: 395,
            change_1d_pct: 1.1,
            change_1w_pct: 2.3,
            volume: 10_000_000,
            error: null,
          },
          {
            ticker: "1299.HK",
            sectors: [],
            price: 72,
            change_1d_pct: 0.7,
            change_1w_pct: 1.5,
            volume: 8_000_000,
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
          price: 150,
          change_1d_pct: 1.8,
          change_1w_pct: 4.0,
          volume: 42_000_000,
          error: null,
        },
        {
          ticker: "MSFT",
          sectors: [],
          price: 445,
          change_1d_pct: 0.4,
          change_1w_pct: 1.1,
          volume: 15_000_000,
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
  vi.restoreAllMocks();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearTickerNotes();
  clearPortfolioCatalystCache();
});

function isoDaysFromNow(days: number, baseMs: number = Date.now()): string {
  return new Date(baseMs + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

// ── 1. Pure Helper: buildHoldingsCatalystEvents & RFC-5545 .ics Builder ──────

describe("buildHoldingsCatalystEvents pure logic", () => {
  it("matches strictly held tickers case-insensitively, sorts chronologically (earnings prioritized on tie), flags <=14d ambush risk, and computes exact ±8% HK$ & $ stakes", () => {
    const baseMs = Date.now();
    const in3d = isoDaysFromNow(3, baseMs);
    const in8d = isoDaysFromNow(8, baseMs);
    const in14d = isoDaysFromNow(14, baseMs);
    const in22d = isoDaysFromNow(22, baseMs);
    const in50d = isoDaysFromNow(50, baseMs);

    const liveQuotes = {
      "0700.HK": 395, // 200 * 395 = HK$79,000 -> ±8% = HK$6,320
      nvda: 150, // 15 * 150 = $2,250 -> ±8% = $180
      // 1299.HK omitted -> falls back to avgCost 68 (1000 * 68 = HK$68,000)
    };

    const catalysts: MarketCatalystItem[] = [
      // Non-held ticker should be completely excluded
      makeCatalyst({
        ticker: "TSLA",
        earnings_date: in3d,
        days_to_earnings: 3,
        event_risk_level: "imminent",
      }),
      // Held HKEX ticker: Ex-Div in 8d (ties with NVDA earnings in 8d -> earnings must sort FIRST!)
      // Plus Earnings in 22d (>14d -> NOT ambush risk)
      makeCatalyst({
        ticker: "0700.HK",
        earnings_date: in22d,
        days_to_earnings: 22,
        is_earnings_estimate: true,
        eps_estimate_avg: 6.42,
        ex_dividend_date: in8d,
        days_to_dividend: 8,
        event_risk_level: "dividend_soon",
      }),
      // Held US ticker: Earnings in 8d (<=14d -> AMBUSH RISK!)
      makeCatalyst({
        ticker: "NVDA",
        earnings_date: in8d,
        days_to_earnings: 8,
        eps_estimate_avg: 0.94,
        event_risk_level: "imminent",
      }),
      // Held HKEX ticker: Ex-Div in 14d (dividend is NEVER ambush risk),
      // plus earnings in 50d (> 45d horizon -> excluded)
      makeCatalyst({
        ticker: "1299.HK",
        earnings_date: in50d,
        days_to_earnings: 50,
        ex_dividend_date: in14d,
        days_to_dividend: 14,
        event_risk_level: "dividend_soon",
      }),
    ];

    const events = buildHoldingsCatalystEvents(
      SAMPLE_HOLDINGS,
      liveQuotes,
      catalysts,
    );

    // Excludes TSLA (non-held) and 1299.HK earnings (50d > 45d)
    expect(events).toHaveLength(4);
    expect(events.map((e) => `${e.ticker}:${e.type}:${e.daysAway}d`)).toEqual([
      "NVDA:earnings:8d", // Tie on 8d: earnings prioritized over 0700.HK dividend!
      "0700.HK:dividend:8d",
      "1299.HK:dividend:14d",
      "0700.HK:earnings:22d",
    ]);

    // NVDA earnings (8d <= 14d) -> ambush risk + exact USD ±8% stakes ($2,250 * 0.08 = $180)
    expect(events[0]).toMatchObject({
      ticker: "NVDA",
      type: "earnings",
      date: in8d,
      daysAway: 8,
      isAmbushRisk: true,
      currency: "USD",
      currencyPrefix: "$",
      shares: 15,
      spotPrice: 150,
      positionValueLocal: 2250,
      estimatedMove8PctLocal: 180,
    });

    // 0700.HK dividend (8d) -> NOT ambush risk, null ±8% move
    expect(events[1]).toMatchObject({
      ticker: "0700.HK",
      type: "dividend",
      date: in8d,
      daysAway: 8,
      isAmbushRisk: false,
      currency: "HKD",
      currencyPrefix: "HK$",
      estimatedMove8PctLocal: null,
    });

    // 1299.HK dividend falls back to avgCost 68 -> HK$68,000 position value
    expect(events[2]).toMatchObject({
      ticker: "1299.HK",
      type: "dividend",
      date: in14d,
      daysAway: 14,
      isAmbushRisk: false,
      spotPrice: 68,
      positionValueLocal: 68000,
    });

    // 0700.HK earnings (22d > 14d) -> NOT ambush risk + exact HK$ ±8% stakes (HK$79,000 * 0.08 = HK$6,320)
    expect(events[3]).toMatchObject({
      ticker: "0700.HK",
      type: "earnings",
      date: in22d,
      daysAway: 22,
      isAmbushRisk: false,
      currency: "HKD",
      currencyPrefix: "HK$",
      shares: 200,
      spotPrice: 395,
      positionValueLocal: 79000,
      estimatedMove8PctLocal: 6320,
    });
  });

  it("treats exact 14d earnings as ambush risk, 15d as non-ambush, ignores negative days, and generates valid RFC-5545 .ics with 08:30 HKT morning reminders", () => {
    const holdings: PortfolioCatalystHoldingInput[] = [
      { ticker: "NVDA", shares: 10, avgCost: 140, currency: "USD" },
      { ticker: "MSFT", shares: 5, avgCost: 440, currency: "USD" },
      { ticker: "AAPL", shares: 10, avgCost: 220, currency: "USD" },
    ];

    const events = buildHoldingsCatalystEvents(
      holdings,
      { NVDA: 150, MSFT: 450, AAPL: 225 },
      [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2027-01-06",
          days_to_earnings: 14,
        }),
        makeCatalyst({
          ticker: "MSFT",
          earnings_date: "2027-01-07",
          days_to_earnings: 15,
        }),
        makeCatalyst({
          ticker: "AAPL",
          earnings_date: "2026-12-20",
          days_to_earnings: -3,
        }),
      ],
    );

    expect(events).toHaveLength(2);
    expect(events[0].ticker).toBe("NVDA");
    expect(events[0].isAmbushRisk).toBe(true);
    expect(events[1].ticker).toBe("MSFT");
    expect(events[1].isAmbushRisk).toBe(false);

    const fixedNow = new Date("2026-12-23T01:00:00Z"); // 09:00 HKT on 2026-12-23
    expect(holdingsCatalystIcsFilename(fixedNow)).toBe(
      "marketpulse-holdings-catalysts-2026-12-23.ics",
    );

    const ics = buildHoldingsCatalystIcs(events, fixedNow);
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("TZID:Asia/Hong_Kong\r\n");
    expect(ics).toContain("DTSTART;TZID=Asia/Hong_Kong:20270106T083000\r\n");
    expect(ics).toContain("DTEND;TZID=Asia/Hong_Kong:20270106T084500\r\n");
    expect(ics).toContain("DTSTART;TZID=Asia/Hong_Kong:20270107T083000\r\n");
    expect(ics).toContain("BEGIN:VALARM\r\n");
    expect(ics).toContain("TRIGGER:PT0M\r\n");
    expect(ics).toContain("NVDA Earnings (Verify Stop)");
    expect(ics).toContain("MSFT Earnings");
  });

  it("Cycle 75 QA P2 regression: selects upcoming dividend_date labeled Dividend Today when ex_dividend_date is in the past, prefers upcoming ex_dividend_date, and skips stale dividend events when both dates are past", () => {
    const now = new Date("2026-12-23T12:00:00Z");
    const holdings: PortfolioCatalystHoldingInput[] = [
      { ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" },
      { ticker: "MSFT", shares: 10, avgCost: 438, currency: "USD" },
      { ticker: "0700.HK", shares: 200, avgCost: 352, currency: "HKD" },
      { ticker: "1299.HK", shares: 1000, avgCost: 68.5, currency: "HKD" },
    ];

    const events = buildHoldingsCatalystEvents(
      holdings,
      { NVDA: 150, MSFT: 445, "0700.HK": 395, "1299.HK": 72 },
      [
        // Exact Cycle 75 Live QA bug: past ex_dividend_date + today's dividend_date
        makeCatalyst({
          ticker: "NVDA",
          ex_dividend_date: "2026-12-02",
          dividend_date: "2026-12-23",
          days_to_dividend: 0,
          event_risk_level: "dividend_soon",
        }),
        // Past ex_dividend_date + future dividend_date (+5d) -> "Dividend"
        makeCatalyst({
          ticker: "MSFT",
          ex_dividend_date: "2026-12-10",
          dividend_date: "2026-12-28",
          days_to_dividend: 5,
          event_risk_level: "dividend_soon",
        }),
        // Upcoming ex_dividend_date (>= today) -> preferred as "Ex-Div"
        makeCatalyst({
          ticker: "0700.HK",
          ex_dividend_date: "2026-12-30",
          dividend_date: "2027-01-20",
          days_to_dividend: 7,
          event_risk_level: "dividend_soon",
        }),
        // BOTH ex_dividend_date and dividend_date strictly in the past -> skipped cleanly!
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2026-12-01",
          dividend_date: "2026-12-15",
          days_to_dividend: 0,
          event_risk_level: "dividend_soon",
        }),
      ],
      45,
      now,
    );

    expect(events).toHaveLength(3);
    expect(events.find((e) => e.ticker === "1299.HK")).toBeUndefined();

    const nvdaDiv = events.find((e) => e.ticker === "NVDA");
    expect(nvdaDiv).toMatchObject({
      ticker: "NVDA",
      type: "dividend",
      dividendKind: "dividend",
      eventLabel: "Dividend",
      date: "2026-12-23",
      daysAway: 0,
    });

    const msftDiv = events.find((e) => e.ticker === "MSFT");
    expect(msftDiv).toMatchObject({
      ticker: "MSFT",
      type: "dividend",
      dividendKind: "dividend",
      eventLabel: "Dividend",
      date: "2026-12-28",
      daysAway: 5,
    });

    const tencentDiv = events.find((e) => e.ticker === "0700.HK");
    expect(tencentDiv).toMatchObject({
      ticker: "0700.HK",
      type: "dividend",
      dividendKind: "ex_dividend",
      eventLabel: "Ex-Div",
      date: "2026-12-30",
      daysAway: 7,
    });

    // ICS export reflects Dividend (not Ex-Dividend) for NVDA pay date 2026-12-23
    const ics = buildHoldingsCatalystIcs(events, now);
    expect(ics).toContain("DTSTART;TZID=Asia/Hong_Kong:20261223T083000\r\n");
    expect(ics).toContain("SUMMARY:MarketPulse Holdings Radar: NVDA Dividend\r\n");
    expect(ics).not.toContain("20261202");
  });
});

// ── 2. PortfolioCatalystRadar Component Tests ────────────────────────────────

describe("PortfolioCatalystRadar component", () => {
  it("renders ambush pill, amber <=14d & muted >14d earnings + ex-div rows, Plan link, Arm Stop callback, Export .ics 2s emerald feedback, and zero al-glass", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const onArmStop = vi.fn();

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          eps_estimate_avg: 0.94,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          is_earnings_estimate: true,
          event_risk_level: "approaching",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    let capturedBlob: Blob | null = null;
    let capturedFilename: string | null = null;
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        if (obj instanceof Blob) {
          capturedBlob = obj;
        }
        return "blob:mock-holdings-ics";
      });
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
    const origAppend = document.body.appendChild.bind(document.body);
    const appendSpy = vi
      .spyOn(document.body, "appendChild")
      .mockImplementation((node: Node) => {
        if (node instanceof HTMLAnchorElement) {
          capturedFilename = node.getAttribute("download");
        }
        return origAppend(node);
      });

    try {
      const { unmount } = render(
        <PortfolioCatalystRadar
          holdings={[
            {
              ticker: "NVDA",
              shares: 15,
              avgCost: 136,
              currency: "USD",
              hasStopArmed: false,
            },
            {
              ticker: "0700.HK",
              shares: 200,
              avgCost: 350,
              currency: "HKD",
              hasStopArmed: true,
            },
            {
              ticker: "1299.HK",
              shares: 1000,
              avgCost: 68,
              currency: "HKD",
              hasStopArmed: false,
            },
          ]}
          liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395, "1299.HK": 72 }}
          onArmStop={onArmStop}
          now={new Date("2026-12-23T01:00:00Z")}
        />,
      );

      const radar = await screen.findByTestId("portfolio-catalyst-radar");
      expect(radar).toBeInTheDocument();
      expect(radar).toHaveTextContent("MY HOLDINGS CATALYST RADAR (45D)");

      // Solid opaque Calm-Luxury surface, zero al-glass, responsive min-w-0 max-w-full
      expect(radar.className).toContain("bg-white");
      expect(radar.className).toContain("dark:bg-[#161e2e]");
      expect(radar.className).toContain("min-w-0");
      expect(radar.className).toContain("max-w-full");
      expect(radar.className).not.toContain("al-glass");
      expect(radar.className).not.toContain("backdrop-blur");
      expect(radar.querySelector(".al-glass")).toBeNull();
      expect(radar.innerHTML).not.toContain("al-glass");

      // Amber ambush pill counts ONLY earnings <= 14d (1: NVDA)
      const ambushPill = screen.getByTestId("catalyst-radar-ambush-pill");
      expect(ambushPill).toHaveTextContent("1 Earnings ≤14d · Verify Stop");
      expect(ambushPill.style.backgroundColor).toBe("var(--al-amber-bg)");

      // Row 1: NVDA earnings (7d <= 14d -> amber badge, USD ±8% = ±$180, Plan link + Arm Stop)
      const nvdaRow = screen.getByTestId("catalyst-radar-row-NVDA-earnings");
      expect(nvdaRow).toHaveTextContent("NVDA");
      expect(nvdaRow).toHaveTextContent("Earnings in 7d");
      expect(nvdaRow).toHaveTextContent("2026-12-30");
      expect(nvdaRow).toHaveTextContent("Hold 15 sh · ±8% move ≈ ±$180");
      const nvdaBadge = screen.getByTestId(
        "catalyst-radar-badge-NVDA-earnings",
      );
      expect(nvdaBadge).toHaveAttribute("data-ambush", "true");
      expect(nvdaBadge.style.backgroundColor).toBe("var(--al-amber-bg)");

      const nvdaPlanLink = screen.getByTestId(
        "catalyst-radar-plan-link-NVDA-earnings",
      );
      expect(nvdaPlanLink).toHaveAttribute(
        "href",
        "/tickers?ticker=NVDA#trade-discipline-planner",
      );
      expect(nvdaPlanLink.closest(".print\\:hidden")).not.toBeNull();

      // Arm Stop callback fires with ticker
      const nvdaArmBtn = screen.getByTestId("catalyst-radar-arm-stop-NVDA");
      fireEvent.click(nvdaArmBtn);
      expect(onArmStop).toHaveBeenCalledTimes(1);
      expect(onArmStop).toHaveBeenCalledWith("NVDA");

      // Row 2: 1299.HK ex-dividend (13d -> calm muted badge, NOT ambush)
      const aiaRow = screen.getByTestId("catalyst-radar-row-1299.HK-dividend");
      expect(aiaRow).toHaveTextContent("1299.HK");
      expect(aiaRow).toHaveTextContent("Ex-Div in 13d");
      expect(aiaRow).toHaveTextContent("2027-01-05");
      expect(aiaRow).toHaveTextContent("Hold 1,000 sh");
      const aiaBadge = screen.getByTestId(
        "catalyst-radar-badge-1299.HK-dividend",
      );
      expect(aiaBadge).toHaveAttribute("data-ambush", "false");

      // Row 3: 0700.HK earnings (28d > 14d -> muted badge, HK$ ±8% = ±HK$6,320, stop already armed -> no Arm Stop button)
      const tencentRow = screen.getByTestId(
        "catalyst-radar-row-0700.HK-earnings",
      );
      expect(tencentRow).toHaveTextContent("0700.HK");
      expect(tencentRow).toHaveTextContent("Earnings in 28d");
      expect(tencentRow).toHaveTextContent("2027-01-20");
      expect(tencentRow).toHaveTextContent(
        "Hold 200 sh · ±8% move ≈ ±HK$6,320",
      );
      const tencentBadge = screen.getByTestId(
        "catalyst-radar-badge-0700.HK-earnings",
      );
      expect(tencentBadge).toHaveAttribute("data-ambush", "false");
      expect(
        screen.queryByTestId("catalyst-radar-arm-stop-0700.HK"),
      ).not.toBeInTheDocument();

      // Export .ics button: print:hidden, downloads RFC-5545 VCALENDAR with 08:30 HKT, plays tick, flips emerald ✓ Saved .ics for 2s
      vi.useFakeTimers();
      const icsBtn = screen.getByTestId("portfolio-catalyst-ics-btn");
      expect(icsBtn).toHaveTextContent("Export .ics");
      expect(icsBtn.className).toContain("print:hidden");

      fireEvent.click(icsBtn);

      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(capturedFilename).toBe(
        "marketpulse-holdings-catalysts-2026-12-23.ics",
      );
      expect(capturedBlob).not.toBeNull();
      expect((capturedBlob as unknown as Blob).type).toContain("text/calendar");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(icsBtn).toHaveTextContent("✓ Saved .ics");
      expect(icsBtn.style.backgroundColor).toBe("var(--al-green-bg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(icsBtn).toHaveTextContent("✓ Saved .ics");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(icsBtn).toHaveTextContent("Export .ics");

      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });

      vi.useRealTimers();
      const capturedBlobContent = await (capturedBlob as unknown as Blob).text();
      expect(capturedBlobContent).toContain("BEGIN:VCALENDAR\r\n");
      expect(capturedBlobContent).toContain(
        "DTSTART;TZID=Asia/Hong_Kong:20261230T083000\r\n",
      );
      expect(capturedBlobContent).toContain(
        "DTSTART;TZID=Asia/Hong_Kong:20270105T083000\r\n",
      );
      expect(capturedBlobContent).toContain(
        "DTSTART;TZID=Asia/Hong_Kong:20270120T083000\r\n",
      );
      expect(capturedBlobContent.endsWith("END:VCALENDAR\r\n")).toBe(true);
    } finally {
      appendSpy.mockRestore();
      clickSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      createObjectUrlSpy.mockRestore();
    }
  });

  it("renders calm 1-line Clear skies ribbon when loaded cleanly with 0 upcoming catalysts within 45 days", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2027-03-01",
          days_to_earnings: 68, // > 45d horizon
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[{ ticker: "NVDA", shares: 15, avgCost: 140 }]}
        liveQuotesByTicker={{ NVDA: 150 }}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    expect(radar).toHaveAttribute("data-state", "clear");
    expect(radar).toHaveTextContent(
      "No holdings earnings or ex-dividend dates in the next 45 days · Clear skies",
    );
    expect(radar.className).toContain("bg-white");
    expect(radar.className).toContain("dark:bg-[#161e2e]");
    expect(radar.className).not.toContain("al-glass");
    expect(
      screen.queryByTestId("portfolio-catalyst-ics-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders Dividend Today with 2026-12-23 (NOT past ex_dividend_date 2026-12-02) for NVDA on 2026-12-23 and skips stale all-past dividend items", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          ex_dividend_date: "2026-12-02",
          dividend_date: "2026-12-23",
          days_to_dividend: 0,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "MSFT",
          ex_dividend_date: "2026-12-01",
          dividend_date: "2026-12-29",
          days_to_dividend: 6,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2026-11-20",
          dividend_date: "2026-12-10",
          days_to_dividend: 0,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          { ticker: "NVDA", shares: 15, avgCost: 136.5, currency: "USD" },
          { ticker: "MSFT", shares: 10, avgCost: 438, currency: "USD" },
          { ticker: "1299.HK", shares: 1000, avgCost: 68.5, currency: "HKD" },
        ]}
        liveQuotesByTicker={{ NVDA: 150, MSFT: 445, "1299.HK": 72 }}
        now={new Date("2026-12-23T12:00:00Z")}
      />,
    );

    const nvdaRow = await screen.findByTestId(
      "catalyst-radar-row-NVDA-dividend",
    );
    const nvdaBadge = screen.getByTestId(
      "catalyst-radar-badge-NVDA-dividend",
    );
    expect(nvdaBadge).toHaveTextContent("Dividend Today");
    expect(nvdaRow).toHaveTextContent("2026-12-23");
    expect(nvdaRow).not.toHaveTextContent("2026-12-02");
    expect(nvdaRow).not.toHaveTextContent("Ex-Div");

    const msftBadge = screen.getByTestId(
      "catalyst-radar-badge-MSFT-dividend",
    );
    expect(msftBadge).toHaveTextContent("Dividend in 6d");
    expect(
      screen.getByTestId("catalyst-radar-row-MSFT-dividend"),
    ).toHaveTextContent("2026-12-29");

    // 1299.HK had both dates in the past -> skipped cleanly!
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();
  });

  it("omits silently on API rejection (renders null, zero console errors, no error banner) and renders nothing when holdings is empty", async () => {
    const consoleErrSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    vi.mocked(api.fetchMarketCatalysts).mockRejectedValueOnce(
      new Error("Network down"),
    );

    const { rerender } = render(
      <PortfolioCatalystRadar
        holdings={[{ ticker: "NVDA", shares: 10, avgCost: 140 }]}
      />,
    );

    await waitFor(() => {
      expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);
    });
    // Flush microtasks
    await act(async () => {
      await Promise.resolve();
    });

    expect(
      screen.queryByTestId("portfolio-catalyst-radar"),
    ).not.toBeInTheDocument();
    expect(consoleErrSpy).not.toHaveBeenCalled();

    // Empty holdings -> returns null without fetching
    rerender(<PortfolioCatalystRadar holdings={[]} />);
    expect(
      screen.queryByTestId("portfolio-catalyst-radar"),
    ).not.toBeInTheDocument();
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);
  });

  it("reuses the 10-minute module-level catalyst cache across remounts and refetches only after TTL expires or clearPortfolioCatalystCache()", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-23T01:00:00Z"));

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T01:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
        }),
      ],
    });

    const holdings: PortfolioCatalystHoldingInput[] = [
      { ticker: "NVDA", shares: 15, avgCost: 140 },
    ];

    const first = render(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150 }}
      />,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    first.unmount();

    // Advance 5 minutes (< 10m TTL) -> remount uses cache with ZERO extra API calls!
    vi.advanceTimersByTime(5 * 60 * 1000);
    const second = render(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150 }}
      />,
    );
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(1);
    second.unmount();

    // Advance past 10m TTL -> remount refetches fresh catalysts!
    vi.advanceTimersByTime(PORTFOLIO_CATALYST_CACHE_TTL_MS + 1000);
    const third = render(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150 }}
      />,
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(2);
    third.unmount();

    // Explicit clearPortfolioCatalystCache() immediately invalidates cache
    clearPortfolioCatalystCache();
    render(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150 }}
      />,
    );
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(api.fetchMarketCatalysts).toHaveBeenCalledTimes(3);
  });
});

// ── 3. Integration inside PortfolioCopilotPanel ──────────────────────────────

describe("PortfolioCatalystRadar integration inside PortfolioCopilotPanel", () => {
  it("stays hidden when empty, mounts right below PortfolioExposureCard when holdings load, and arms stop live via radar button", async () => {
    const baseMs = Date.now();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: new Date(baseMs).toISOString(),
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: isoDaysFromNow(8, baseMs),
          days_to_earnings: 8,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          ex_dividend_date: isoDaysFromNow(18, baseMs),
          days_to_dividend: 18,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(<PortfolioCopilotPanel />);

    // Hidden when empty
    expect(
      screen.queryByTestId("portfolio-catalyst-radar"),
    ).not.toBeInTheDocument();

    // Load Sample HK/US Portfolio -> mounts exposure card on Holdings tab and catalyst radar on Income & Events tab
    act(() => {
      loadSampleHkUsPortfolio();
    });

    expect(await screen.findByTestId("portfolio-exposure-card")).toBeInTheDocument();
    expect(
      screen.queryByTestId("portfolio-catalyst-radar"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("portfolio-tab-income"));
    const incomeCard = await screen.findByTestId("portfolio-income-card");
    const radar = await screen.findByTestId("portfolio-catalyst-radar");

    // Verify DOM order inside Income & Events tab: PortfolioIncomeCard -> PortfolioCatalystRadar
    expect(
      incomeCard.compareDocumentPosition(radar) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await waitFor(() => {
      expect(
        screen.getByTestId("catalyst-radar-ambush-pill"),
      ).toHaveTextContent("1 Earnings ≤14d · Verify Stop");
    });

    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toHaveTextContent("Hold 15 sh · ±8% move ≈ ±$180");
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-dividend"),
    ).toHaveTextContent("Ex-Div in 18d");

    // Click Arm Stop inside radar -> persists stop in level-alerts-store and removes Arm Stop button live
    const radarArmBtn = screen.getByTestId("catalyst-radar-arm-stop-NVDA");
    fireEvent.click(radarArmBtn);

    await waitFor(() => {
      expect(
        screen.queryByTestId("catalyst-radar-arm-stop-NVDA"),
      ).not.toBeInTheDocument();
    });

    const storedAlerts = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) || "[]",
    ) as LevelAlertRule[];
    expect(
      storedAlerts.some(
        (rule) => rule.ticker === "NVDA" && rule.kind === "stop",
      ),
    ).toBe(true);

    // Zero al-glass anywhere in PortfolioCopilotPanel
    expect(
      screen.getByTestId("portfolio-copilot-panel").querySelector(".al-glass"),
    ).toBeNull();
  });
});

// ── 4. Cycle 97B: Catalyst Filter Chips & 1-Click Copy Brief (.md) ───────────

describe("Cycle 97B: Catalyst Filter Chips & 1-Click Copy Brief (.md)", () => {
  it("buildPortfolioCatalystMarkdown formats clean Markdown table with ±8% earnings stakes vs — for dividends, armed vs unprotected stops, and empty state", () => {
    const fixedNow = new Date("2026-12-23T01:00:00Z"); // 09:00 HKT on 2026-12-23
    const holdings: PortfolioCatalystHoldingInput[] = [
      {
        ticker: "NVDA",
        shares: 15,
        avgCost: 136,
        currency: "USD",
        hasStopArmed: false,
      },
      {
        ticker: "MSFT",
        shares: 10,
        avgCost: 438,
        currency: "USD",
        hasStopArmed: true,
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
        hasStopArmed: true,
      },
    ];

    const events = buildHoldingsCatalystEvents(
      holdings,
      { NVDA: 150, MSFT: 445, "1299.HK": 72, "0700.HK": 395 },
      [
        makeCatalyst({
          ticker: "MSFT",
          ex_dividend_date: "2026-12-01",
          dividend_date: "2026-12-23",
          days_to_dividend: 0,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          is_earnings_estimate: true,
          event_risk_level: "approaching",
        }),
      ],
      45,
      fixedNow,
    );

    const markdown = buildPortfolioCatalystMarkdown(events, fixedNow);
    const lines = markdown.split("\n");

    expect(lines[0]).toBe(
      "# MarketPulse Holdings Catalyst Calendar (2026-12-23)",
    );
    expect(markdown).toContain(
      "| Date | Countdown | Ticker | Event | Position | Est. ±8% Stakes | Stop Status |",
    );
    expect(markdown).toContain(
      "| 2026-12-23 | Today | MSFT | Dividend | 10 sh ($4,450) | — | Stop Armed |",
    );
    expect(markdown).toContain(
      "| 2026-12-30 | In 7d | NVDA | Earnings (≤14d) | 15 sh ($2,250) | ±$180 | Unprotected |",
    );
    expect(markdown).toContain(
      "| 2027-01-05 | In 13d | 1299.HK | Ex-Div | 1,000 sh (HK$72,000) | — | Unprotected |",
    );
    expect(markdown).toContain(
      "| 2027-01-20 | In 28d | 0700.HK | Earnings (Est.) | 200 sh (HK$79,000) | ±HK$6,320 | Stop Armed |",
    );

    const emptyMd = buildPortfolioCatalystMarkdown([], fixedNow);
    expect(emptyMd).toContain(
      "# MarketPulse Holdings Catalyst Calendar (2026-12-23)",
    );
    expect(emptyMd).not.toContain("| Date |");
  });

  it("renders catalyst-radar-filter-bar with high-contrast Light & Dark Mode brushed-gold active chips, filters across All / Earnings / Dividends / ≤14d Urgent, plays tick, and omits 0-count secondary buckets", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const allowedFilters: readonly CatalystRadarFilter[] = [
      "all",
      "earnings",
      "dividend",
      "urgent",
    ];
    expect(allowedFilters).toHaveLength(4);

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
      ],
    });

    const fullHoldings: PortfolioCatalystHoldingInput[] = [
      { ticker: "NVDA", shares: 15, avgCost: 136, currency: "USD" },
      { ticker: "1299.HK", shares: 1000, avgCost: 68, currency: "HKD" },
      { ticker: "0700.HK", shares: 200, avgCost: 350, currency: "HKD" },
    ];

    const { rerender } = render(
      <PortfolioCatalystRadar
        holdings={fullHoldings}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const filterBar = await screen.findByTestId("catalyst-radar-filter-bar");
    expect(filterBar.className).toContain("print:hidden");
    expect(filterBar.className).toContain("flex-wrap");
    expect(filterBar.className).toContain("gap-1.5");

    const allChip = screen.getByTestId("catalyst-filter-all");
    const earningsChip = screen.getByTestId("catalyst-filter-earnings");
    const dividendChip = screen.getByTestId("catalyst-filter-dividend");
    const urgentChip = screen.getByTestId("catalyst-filter-urgent");

    expect(allChip).toHaveTextContent("All (3)");
    expect(earningsChip).toHaveTextContent("Earnings (2)");
    expect(dividendChip).toHaveTextContent("Dividends (1)");
    expect(urgentChip).toHaveTextContent("≤14d Urgent (1)");

    // Active chip uses explicit high-contrast Light & Dark Mode brushed-gold classes
    const expectedActiveClasses = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];
    expect(allChip).toHaveAttribute("aria-pressed", "true");
    for (const cls of expectedActiveClasses) {
      expect(allChip.className).toContain(cls);
    }

    // 1. Filter by Earnings -> hides 1299.HK dividend, keeps NVDA & 0700.HK
    fireEvent.click(earningsChip);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(earningsChip).toHaveAttribute("aria-pressed", "true");
    for (const cls of expectedActiveClasses) {
      expect(earningsChip.className).toContain(cls);
    }
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();

    // 2. Filter by Dividends -> shows only 1299.HK
    fireEvent.click(dividendChip);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(dividendChip).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-NVDA-earnings"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();

    // 3. Filter by ≤14d Urgent -> shows only NVDA (7d earnings)
    fireEvent.click(urgentChip);
    expect(soundSpy).toHaveBeenCalledTimes(3);
    expect(urgentChip).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();

    // 4. Filter back to All -> restores all 3 rows
    fireEvent.click(allChip);
    expect(soundSpy).toHaveBeenCalledTimes(4);
    expect(allChip).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();

    // 5. Remove dividend holding -> 0-count Dividends chip is omitted cleanly while Earnings + Urgent stay
    rerender(
      <PortfolioCatalystRadar
        holdings={[fullHoldings[0], fullHoldings[2]]}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );
    expect(screen.getByTestId("catalyst-radar-filter-bar")).toBeInTheDocument();
    expect(screen.getByTestId("catalyst-filter-all")).toHaveTextContent(
      "All (2)",
    );
    expect(screen.getByTestId("catalyst-filter-earnings")).toHaveTextContent(
      "Earnings (2)",
    );
    expect(screen.getByTestId("catalyst-filter-urgent")).toHaveTextContent(
      "≤14d Urgent (1)",
    );
    expect(
      screen.queryByTestId("catalyst-filter-dividend"),
    ).not.toBeInTheDocument();
  });

  it("auto-resets derived effectiveFilter to All when active bucket empties and hides filter bar when < 2 events or single category", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
      ],
    });

    const holdings: PortfolioCatalystHoldingInput[] = [
      { ticker: "NVDA", shares: 15, avgCost: 136, currency: "USD" },
      { ticker: "1299.HK", shares: 1000, avgCost: 68, currency: "HKD" },
      { ticker: "0700.HK", shares: 200, avgCost: 350, currency: "HKD" },
    ];

    const { rerender, unmount } = render(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    await screen.findByTestId("catalyst-radar-filter-bar");

    // Select Dividends (1) so only 1299.HK is visible
    fireEvent.click(screen.getByTestId("catalyst-filter-dividend"));
    expect(
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-NVDA-earnings"),
    ).not.toBeInTheDocument();

    // Remove 1299.HK -> active dividend bucket empties -> derived effectiveFilter auto-resets to All!
    rerender(
      <PortfolioCatalystRadar
        holdings={[holdings[0], holdings[2]]}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );
    expect(screen.getByTestId("catalyst-filter-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).toBeInTheDocument();

    // Shrink down to < 2 events (only NVDA) -> entire filter bar hides cleanly
    rerender(
      <PortfolioCatalystRadar
        holdings={[holdings[0]]}
        liveQuotesByTicker={{ NVDA: 150 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );
    expect(
      screen.queryByTestId("catalyst-radar-filter-bar"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    unmount();

    // 2 dividend-only events (only 1 distinct secondary category) -> filter bar stays hidden
    clearPortfolioCatalystCache();
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValueOnce({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          ex_dividend_date: "2027-01-12",
          days_to_dividend: 20,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[holdings[1], holdings[2]]}
        liveQuotesByTicker={{ "1299.HK": 72, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    await screen.findByTestId("catalyst-radar-row-1299.HK-dividend");
    expect(
      screen.getByTestId("catalyst-radar-row-0700.HK-dividend"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-filter-bar"),
    ).not.toBeInTheDocument();
  });

  it("catalyst-radar-copy-btn copies currently filtered Markdown, flips to 2s emerald <Check /> Copied brief with zero duplicate checkmark, cleans up timer on unmount, is print:hidden, and preserves zero .al-glass", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          is_earnings_estimate: true,
          event_risk_level: "approaching",
        }),
      ],
    });

    const { unmount } = render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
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
            hasStopArmed: true,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    const copyBtn = screen.getByTestId("catalyst-radar-copy-btn");
    const icsBtn = screen.getByTestId("portfolio-catalyst-ics-btn");

    // Positioned right beside Export .ics, print:hidden, mobile-safe shrink-0, zero .al-glass
    expect(copyBtn.parentElement).toBe(icsBtn.parentElement);
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn.className).toContain("shrink-0");
    expect(copyBtn).toHaveTextContent("Copy Brief");
    expect(radar.querySelector(".al-glass")).toBeNull();
    expect(radar.innerHTML).not.toContain("al-glass");

    // Narrow to ≤14d Urgent so only NVDA is visible, then copy filtered brief
    fireEvent.click(screen.getByTestId("catalyst-filter-urgent"));
    soundSpy.mockClear();

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copySpy).toHaveBeenCalledTimes(1);
      const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";
      expect(copiedMarkdown).toContain(
        "# MarketPulse Holdings Catalyst Calendar (2026-12-23)",
      );
      expect(copiedMarkdown).toContain(
        "| 2026-12-30 | In 7d | NVDA | Earnings (≤14d) | 15 sh ($2,250) | ±$180 | Unprotected |",
      );
      // Filtered out rows must NOT appear in copied Markdown
      expect(copiedMarkdown).not.toContain("0700.HK");
      expect(copiedMarkdown).not.toContain("1299.HK");

      // Emerald <Check /> Copied brief feedback with ZERO duplicate literal "✓"
      expect(copyBtn).toHaveTextContent("Copied brief");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("Copied brief");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Brief");

      // Re-trigger copy and unmount before 2s timer finishes -> timer cleaned up safely
      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copyBtn).toHaveTextContent("Copied brief");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

// ── 5. Cycle 115A: 1-Click Save Catalyst to Note & Unprotected Earnings Filter ──

describe("Cycle 115A: 1-Click Save Catalyst to Note & Unprotected Earnings Filter", () => {
  it("buildCatalystEventNoteSummary formats US earnings, HKEX 0700.HK earnings, ex-dividend, and same-day dividend reminders cleanly", () => {
    const usEarnings: HoldingCatalystEvent = {
      ticker: "NVDA",
      type: "earnings",
      eventLabel: "Earnings",
      date: "2026-12-30",
      daysAway: 7,
      isAmbushRisk: true,
      shares: 15,
      spotPrice: 150,
      currency: "USD",
      currencyPrefix: "$",
      positionValueLocal: 2250,
      estimatedMove8PctLocal: 180,
      isEstimate: false,
      epsEstimateAvg: 0.94,
      hasStopArmed: false,
    };

    const hkEarnings: HoldingCatalystEvent = {
      ticker: "0700.HK",
      type: "earnings",
      eventLabel: "Earnings",
      date: "2027-01-20",
      daysAway: 28,
      isAmbushRisk: false,
      shares: 200,
      spotPrice: 395,
      currency: "HKD",
      currencyPrefix: "HK$",
      positionValueLocal: 79000,
      estimatedMove8PctLocal: 6320,
      isEstimate: true,
      epsEstimateAvg: 6.42,
      hasStopArmed: true,
    };

    const exDividend: HoldingCatalystEvent = {
      ticker: "1299.HK",
      type: "dividend",
      dividendKind: "ex_dividend",
      eventLabel: "Ex-Div",
      date: "2027-01-05",
      daysAway: 13,
      isAmbushRisk: false,
      shares: 1000,
      spotPrice: 72,
      currency: "HKD",
      currencyPrefix: "HK$",
      positionValueLocal: 72000,
      estimatedMove8PctLocal: null,
      isEstimate: false,
      epsEstimateAvg: null,
      hasStopArmed: false,
    };

    const todayDividend: HoldingCatalystEvent = {
      ...exDividend,
      ticker: "MSFT",
      dividendKind: "dividend",
      eventLabel: "Dividend",
      date: "2026-12-23",
      daysAway: 0,
      shares: 10,
      currency: "USD",
      currencyPrefix: "$",
    };

    expect(buildCatalystEventNoteSummary(usEarnings)).toBe(
      "[Catalyst · Earnings 2026-12-30 (in 7d)] NVDA · ±8% est. move $180 · Verify stop",
    );
    expect(buildCatalystEventNoteSummary(hkEarnings)).toBe(
      "[Catalyst · Earnings 2027-01-20 (in 28d)] 0700.HK · ±8% est. move HK$6,320 · Stop armed",
    );
    expect(buildCatalystEventNoteSummary(exDividend)).toBe(
      "[Catalyst · Ex-Div 2027-01-05 (in 13d)] 1299.HK · 1,000 sh position",
    );
    expect(buildCatalystEventNoteSummary(todayDividend)).toBe(
      "[Catalyst · Dividend 2026-12-23 (Today)] MSFT · 10 sh position",
    );
  });

  it("buildCatalystEventNoteSummary strictly enforces TICKER_NOTE_MAX_LENGTH (200 chars) with clean ellipsis truncation and single-line output", () => {
    const oversizedEvent: HoldingCatalystEvent = {
      ticker: `LONG\nTICKER-${"X".repeat(220)}`,
      type: "earnings",
      eventLabel: "Earnings",
      date: "2026-12-30",
      daysAway: 7,
      isAmbushRisk: true,
      shares: 500,
      spotPrice: 120,
      currency: "USD",
      currencyPrefix: "$",
      positionValueLocal: 60000,
      estimatedMove8PctLocal: 4800,
      isEstimate: false,
      epsEstimateAvg: null,
      hasStopArmed: false,
    };

    const summary = buildCatalystEventNoteSummary(oversizedEvent);
    expect(summary.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(summary.length).toBe(TICKER_NOTE_MAX_LENGTH);
    expect(summary.endsWith("…")).toBe(true);
    expect(summary).not.toContain("\n");
    expect(summary).not.toContain("\r");
  });

  it("catalyst-save-note button persists summary to ticker-notes-store, flips ONLY the clicked row to <Check /> Saved with zero duplicate checkmark, and plays complete", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
            avgCost: 136,
            currency: "USD",
            hasStopArmed: false,
          },
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 350,
            currency: "HKD",
            hasStopArmed: true,
          },
          {
            ticker: "1299.HK",
            shares: 1000,
            avgCost: 68,
            currency: "HKD",
            hasStopArmed: false,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395, "1299.HK": 72 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const nvdaSaveBtn = await screen.findByTestId(
      "catalyst-save-note-NVDA-earnings",
    );
    const tencentSaveBtn = screen.getByTestId(
      "catalyst-save-note-0700.HK-earnings",
    );
    const aiaSaveBtn = screen.getByTestId("catalyst-save-note-1299.HK-dividend");

    expect(nvdaSaveBtn.closest(".print\\:hidden")).not.toBeNull();
    expect(nvdaSaveBtn).toHaveTextContent("Save Note");
    expect(tencentSaveBtn).toHaveTextContent("Save Note");
    expect(aiaSaveBtn).toHaveTextContent("Save Note");

    // Click NVDA row Save Note -> persists to ticker-notes-store, flips ONLY NVDA row
    fireEvent.click(nvdaSaveBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(getTickerNote("NVDA")?.note).toBe(
      "[Catalyst · Earnings 2026-12-30 (in 7d)] NVDA · ±8% est. move $180 · Verify stop",
    );

    expect(nvdaSaveBtn).toHaveAttribute("data-saved", "true");
    expect(nvdaSaveBtn).toHaveTextContent("Saved");
    expect(nvdaSaveBtn.textContent).not.toContain("✓");
    expect(nvdaSaveBtn.querySelector("svg")).not.toBeNull();

    // Sibling rows remain untouched
    expect(tencentSaveBtn).toHaveAttribute("data-saved", "false");
    expect(tencentSaveBtn).toHaveTextContent("Save Note");
    expect(aiaSaveBtn).toHaveAttribute("data-saved", "false");
    expect(aiaSaveBtn).toHaveTextContent("Save Note");

    // Click HKEX 0700.HK row Save Note -> persists HK$ note and transfers active Saved pill cleanly
    fireEvent.click(tencentSaveBtn);

    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(getTickerNote("0700.HK")?.note).toBe(
      "[Catalyst · Earnings 2027-01-20 (in 28d)] 0700.HK · ±8% est. move HK$6,320 · Stop armed",
    );
    expect(tencentSaveBtn).toHaveAttribute("data-saved", "true");
    expect(tencentSaveBtn).toHaveTextContent("Saved");
    expect(tencentSaveBtn.textContent).not.toContain("✓");
    expect(nvdaSaveBtn).toHaveAttribute("data-saved", "false");
    expect(nvdaSaveBtn).toHaveTextContent("Save Note");
  });

  it("catalyst-save-note resets Saved state after 1800ms and clears pending timeout cleanly on unmount", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
      ],
    });

    const { unmount } = render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
            avgCost: 136,
            currency: "USD",
            hasStopArmed: false,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const nvdaSaveBtn = await screen.findByTestId(
      "catalyst-save-note-NVDA-earnings",
    );

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      fireEvent.click(nvdaSaveBtn);
      expect(nvdaSaveBtn).toHaveTextContent("Saved");
      expect(nvdaSaveBtn).toHaveAttribute("data-saved", "true");

      act(() => {
        vi.advanceTimersByTime(1700);
      });
      expect(nvdaSaveBtn).toHaveTextContent("Saved");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(nvdaSaveBtn).toHaveTextContent("Save Note");
      expect(nvdaSaveBtn).toHaveAttribute("data-saved", "false");

      // Re-trigger and unmount mid-timer -> pending timeout cleared cleanly
      clearTimeoutSpy.mockClear();
      fireEvent.click(nvdaSaveBtn);
      expect(nvdaSaveBtn).toHaveTextContent("Saved");

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("catalyst-filter-unprotected appears when 1+ earnings lack stops, filters strictly to unprotected earnings, applies brushed-gold active contrast, and plays tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const allFilterValues: readonly CatalystRadarFilter[] = [
      "all",
      "earnings",
      "dividend",
      "urgent",
      "unprotected",
    ];
    expect(allFilterValues).toContain("unprotected");

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
            avgCost: 136,
            currency: "USD",
            hasStopArmed: false,
          },
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 350,
            currency: "HKD",
            hasStopArmed: true,
          },
          {
            ticker: "1299.HK",
            shares: 1000,
            avgCost: 68,
            currency: "HKD",
            hasStopArmed: false,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395, "1299.HK": 72 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    // Counts strictly earnings without armed stop (1: NVDA; excludes armed 0700.HK and dividend 1299.HK)
    const unprotectedChip = await screen.findByTestId(
      "catalyst-filter-unprotected",
    );
    expect(unprotectedChip).toHaveTextContent("Unprotected (1)");
    expect(unprotectedChip).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(unprotectedChip);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(unprotectedChip).toHaveAttribute("aria-pressed", "true");
    expect(unprotectedChip).toHaveAttribute("data-active", "true");

    // Solid high-contrast Light & Dark brushed-gold active contrast tokens
    const expectedActiveClasses = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];
    for (const cls of expectedActiveClasses) {
      expect(unprotectedChip.className).toContain(cls);
    }

    // Shows ONLY unprotected earnings (NVDA); hides armed earnings (0700.HK) and ex-div (1299.HK)
    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-0700.HK-earnings"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();
  });

  it("catalyst-filter-unprotected hides when all earnings stops are armed and auto-resets effectiveFilter to All when active bucket empties", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    const holdings: PortfolioCatalystHoldingInput[] = [
      {
        ticker: "NVDA",
        shares: 15,
        avgCost: 136,
        currency: "USD",
        hasStopArmed: false,
      },
      {
        ticker: "0700.HK",
        shares: 200,
        avgCost: 350,
        currency: "HKD",
        hasStopArmed: true,
      },
      {
        ticker: "1299.HK",
        shares: 1000,
        avgCost: 68,
        currency: "HKD",
        hasStopArmed: false,
      },
    ];

    const { rerender } = render(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395, "1299.HK": 72 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const unprotectedChip = await screen.findByTestId(
      "catalyst-filter-unprotected",
    );
    fireEvent.click(unprotectedChip);

    expect(
      screen.getByTestId("catalyst-radar-row-NVDA-earnings"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).not.toBeInTheDocument();

    // Arm NVDA stop -> all earnings stops are now armed -> pill hides and filter auto-resets to All
    rerender(
      <PortfolioCatalystRadar
        holdings={holdings}
        armedStopTickers={["NVDA"]}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395, "1299.HK": 72 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    expect(
      screen.queryByTestId("catalyst-filter-unprotected"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("catalyst-filter-all")).toHaveAttribute(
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
      screen.getByTestId("catalyst-radar-row-1299.HK-dividend"),
    ).toBeInTheDocument();
  });

  it("maintains zero .al-glass tokens and mobile-safe flex-wrap / min-w-0 max-w-full layout across active Unprotected filter and Saved Note states", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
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
        ]}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72 }}
        onArmStop={vi.fn()}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    const filterBar = screen.getByTestId("catalyst-radar-filter-bar");
    const unprotectedChip = screen.getByTestId("catalyst-filter-unprotected");
    fireEvent.click(unprotectedChip);

    const saveBtn = screen.getByTestId("catalyst-save-note-NVDA-earnings");
    fireEvent.click(saveBtn);

    expect(radar.className).toContain("min-w-0");
    expect(radar.className).toContain("max-w-full");
    expect(filterBar.className).toContain("flex-wrap");
    expect(filterBar.className).toContain("min-w-0");
    expect(filterBar.className).toContain("max-w-full");
    expect(saveBtn.parentElement?.className).toContain("flex-wrap");
    expect(saveBtn.parentElement?.className).toContain("min-w-0");
    expect(saveBtn.parentElement?.className).toContain("max-w-full");
    expect(saveBtn.className).toContain("max-w-full");
    expect(radar.querySelector(".al-glass")).toBeNull();
    expect(radar.innerHTML).not.toContain("al-glass");
    expect(radar.innerHTML).not.toContain("backdrop-blur");
  });
});

// ── 6. Cycle 124A: 1-Click Hide $ Privacy Mask & Arm All Unprotected ─────────

describe("Cycle 124A: 1-Click Hide $ Privacy Mask & Arm All Unprotected", () => {
  it("buildPortfolioCatalystMarkdown masks dollar values and earnings stakes as [Hidden] with { hideMoney: true } while preserving — for dividends and backward compatibility when omitted", () => {
    const fixedNow = new Date("2026-12-23T01:00:00Z"); // 09:00 HKT on 2026-12-23
    const holdings: PortfolioCatalystHoldingInput[] = [
      {
        ticker: "NVDA",
        shares: 100,
        avgCost: 136,
        currency: "USD",
        hasStopArmed: false,
      },
      {
        ticker: "0700.HK",
        shares: 200,
        avgCost: 350,
        currency: "HKD",
        hasStopArmed: true,
      },
      {
        ticker: "1299.HK",
        shares: 1000,
        avgCost: 68,
        currency: "HKD",
        hasStopArmed: false,
      },
    ];

    const events = buildHoldingsCatalystEvents(
      holdings,
      { NVDA: 150, "0700.HK": 395, "1299.HK": 72 },
      [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          is_earnings_estimate: true,
          event_risk_level: "approaching",
        }),
      ],
      45,
      fixedNow,
    );

    // Backward-compatible default (3rd arg omitted) still shows exact currency values
    const defaultMd = buildPortfolioCatalystMarkdown(events, fixedNow);
    const explicitFalseMd = buildPortfolioCatalystMarkdown(events, fixedNow, {
      hideMoney: false,
    });
    expect(explicitFalseMd).toBe(defaultMd);
    expect(defaultMd).toContain(
      "| 2026-12-30 | In 7d | NVDA | Earnings (≤14d) | 100 sh ($15,000) | ±$1,200 | Unprotected |",
    );
    expect(defaultMd).toContain(
      "| 2027-01-05 | In 13d | 1299.HK | Ex-Div | 1,000 sh (HK$72,000) | — | Unprotected |",
    );

    // Privacy-masked output redacts dollar/HK$ values and earnings stakes as [Hidden]
    const hiddenMd = buildPortfolioCatalystMarkdown(events, fixedNow, {
      hideMoney: true,
    });
    expect(hiddenMd).toContain(
      "# MarketPulse Holdings Catalyst Calendar (2026-12-23)",
    );
    expect(hiddenMd).toContain(
      "| 2026-12-30 | In 7d | NVDA | Earnings (≤14d) | 100 sh ([Hidden]) | [Hidden] | Unprotected |",
    );
    expect(hiddenMd).toContain(
      "| 2027-01-05 | In 13d | 1299.HK | Ex-Div | 1,000 sh ([Hidden]) | — | Unprotected |",
    );
    expect(hiddenMd).toContain(
      "| 2027-01-20 | In 28d | 0700.HK | Earnings (Est.) | 200 sh ([Hidden]) | [Hidden] | Stop Armed |",
    );
    expect(hiddenMd).not.toContain("$15,000");
    expect(hiddenMd).not.toContain("$1,200");
    expect(hiddenMd).not.toContain("HK$72,000");
    expect(hiddenMd).not.toContain("HK$79,000");
    expect(hiddenMd).not.toContain("HK$6,320");
  });

  it("catalyst-radar-privacy-btn toggles Hide $ / Show $, updates aria-pressed & data-hidden, applies high-contrast brushed-gold active styling, and plays tick", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 100,
            avgCost: 136,
            currency: "USD",
            hasStopArmed: false,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const privacyBtn = await screen.findByTestId("catalyst-radar-privacy-btn");
    const copyBtn = screen.getByTestId("catalyst-radar-copy-btn");

    // Positioned alongside Copy Brief & Export .ics in the same header action bar
    expect(privacyBtn.parentElement).toBe(copyBtn.parentElement);
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
    expect(privacyBtn.className).toContain("print:hidden");
    expect(privacyBtn.className).not.toContain("bg-[#fef9eb]");

    // Toggle ON -> Show $ + brushed-gold active Light & Dark classes + tick cue
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-hidden", "true");

    const expectedActiveClasses = [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ];
    for (const cls of expectedActiveClasses) {
      expect(privacyBtn.className).toContain(cls);
    }

    // Toggle OFF -> Hide $ + plays tick again
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-hidden", "false");
  });

  it("masks on-screen dollar stakes with •••• for earnings and dividends while keeping ticker, shares, countdown, date, and Stop Armed badge readable", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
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
            hasStopArmed: true,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const privacyBtn = await screen.findByTestId("catalyst-radar-privacy-btn");
    const nvdaRow = screen.getByTestId("catalyst-radar-row-NVDA-earnings");
    const aiaRow = screen.getByTestId("catalyst-radar-row-1299.HK-dividend");
    const tencentRow = screen.getByTestId(
      "catalyst-radar-row-0700.HK-earnings",
    );

    // Unmasked initially
    expect(nvdaRow).toHaveTextContent("Hold 100 sh · ±8% move ≈ ±$1,200");
    expect(aiaRow).toHaveTextContent("Hold 1,000 sh · Position HK$72,000");
    expect(tencentRow).toHaveTextContent("Hold 200 sh · ±8% move ≈ ±HK$6,320");

    // Enable privacy mask
    fireEvent.click(privacyBtn);

    // Earnings & dividend rows mask exact dollar/HK$ values with ••••
    expect(nvdaRow).toHaveTextContent("Hold 100 sh · ±8% move ≈ ••••");
    expect(nvdaRow).not.toHaveTextContent("$1,200");
    expect(nvdaRow).toHaveTextContent("NVDA");
    expect(nvdaRow).toHaveTextContent("Earnings in 7d");
    expect(nvdaRow).toHaveTextContent("2026-12-30");

    expect(aiaRow).toHaveTextContent("Hold 1,000 sh · Position ••••");
    expect(aiaRow).not.toHaveTextContent("HK$72,000");
    expect(aiaRow).toHaveTextContent("1299.HK");
    expect(aiaRow).toHaveTextContent("Ex-Div in 13d");
    expect(aiaRow).toHaveTextContent("2027-01-05");

    expect(tencentRow).toHaveTextContent("Hold 200 sh · ±8% move ≈ ••••");
    expect(tencentRow).not.toHaveTextContent("HK$6,320");
    expect(tencentRow).toHaveTextContent("0700.HK");
    expect(tencentRow).toHaveTextContent("Earnings in 28d");
    expect(tencentRow).toHaveTextContent("2027-01-20");
    expect(tencentRow).toHaveTextContent("Stop Armed");

    // Disable privacy mask -> dollar values restore cleanly
    fireEvent.click(privacyBtn);
    expect(nvdaRow).toHaveTextContent("Hold 100 sh · ±8% move ≈ ±$1,200");
    expect(aiaRow).toHaveTextContent("Hold 1,000 sh · Position HK$72,000");
    expect(tencentRow).toHaveTextContent("Hold 200 sh · ±8% move ≈ ±HK$6,320");
  });

  it("Copy Brief respects active Hide $ privacy state by copying [Hidden] Markdown and restores dollar values when unmasked", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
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
            hasStopArmed: true,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const privacyBtn = await screen.findByTestId("catalyst-radar-privacy-btn");
    const copyBtn = screen.getByTestId("catalyst-radar-copy-btn");

    // Enable Hide $ and copy brief
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const maskedClipboard = copySpy.mock.calls[0]?.[0] ?? "";
    expect(maskedClipboard).toContain(
      "| 2026-12-30 | In 7d | NVDA | Earnings (≤14d) | 100 sh ([Hidden]) | [Hidden] | Unprotected |",
    );
    expect(maskedClipboard).toContain(
      "| 2027-01-05 | In 13d | 1299.HK | Ex-Div | 1,000 sh ([Hidden]) | — | Stop Armed |",
    );
    expect(maskedClipboard).not.toContain("$15,000");
    expect(maskedClipboard).not.toContain("$1,200");
    expect(maskedClipboard).not.toContain("HK$72,000");

    // Toggle Hide $ OFF and copy again -> exact currency values return
    fireEvent.click(privacyBtn);
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(2);
    const unmaskedClipboard = copySpy.mock.calls[1]?.[0] ?? "";
    expect(unmaskedClipboard).toContain(
      "| 2026-12-30 | In 7d | NVDA | Earnings (≤14d) | 100 sh ($15,000) | ±$1,200 | Unprotected |",
    );
    expect(unmaskedClipboard).toContain(
      "| 2027-01-05 | In 13d | 1299.HK | Ex-Div | 1,000 sh (HK$72,000) | — | Stop Armed |",
    );
  });

  it("catalyst-radar-arm-all-btn hides when onArmStop is omitted or when all visible events already have armed stops", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
      ],
    });

    const holdings: PortfolioCatalystHoldingInput[] = [
      {
        ticker: "NVDA",
        shares: 15,
        avgCost: 136,
        currency: "USD",
        hasStopArmed: false,
      },
      {
        ticker: "0700.HK",
        shares: 200,
        avgCost: 350,
        currency: "HKD",
        hasStopArmed: true,
      },
    ];

    // 1. onArmStop omitted -> hidden even though NVDA is unprotected
    const { rerender } = render(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395 }}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    await screen.findByTestId("catalyst-radar-row-NVDA-earnings");
    expect(
      screen.queryByTestId("catalyst-radar-arm-all-btn"),
    ).not.toBeInTheDocument();

    // 2. onArmStop provided with 1 unprotected visible ticker -> appears as Arm All (1)
    rerender(
      <PortfolioCatalystRadar
        holdings={holdings}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395 }}
        onArmStop={vi.fn()}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );
    expect(screen.getByTestId("catalyst-radar-arm-all-btn")).toHaveTextContent(
      "Arm All (1)",
    );

    // 3. All visible events armed via armedStopTickers -> disappears cleanly
    rerender(
      <PortfolioCatalystRadar
        holdings={holdings}
        armedStopTickers={["NVDA"]}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395 }}
        onArmStop={vi.fn()}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );
    expect(
      screen.queryByTestId("catalyst-radar-arm-all-btn"),
    ).not.toBeInTheDocument();
  });

  it("catalyst-radar-arm-all-btn deduplicates duplicate events for the same ticker, fires onArmStop in visibleEvents display order, skips armed tickers, and plays arm", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    const onArmStop = vi.fn();

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        // NVDA has BOTH earnings (5d) and ex-dividend (12d) -> must count and fire ONCE!
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-28",
          days_to_earnings: 5,
          ex_dividend_date: "2027-01-04",
          days_to_dividend: 12,
          event_risk_level: "imminent",
        }),
        // 0700.HK is already armed -> must be excluded
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2026-12-31",
          days_to_earnings: 8,
          event_risk_level: "imminent",
        }),
        // 1299.HK has ex-dividend (15d) unprotected -> 2nd unique unprotected ticker
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-07",
          days_to_dividend: 15,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
            avgCost: 136,
            currency: "USD",
            hasStopArmed: false,
          },
          {
            ticker: "0700.HK",
            shares: 200,
            avgCost: 350,
            currency: "HKD",
            hasStopArmed: true,
          },
          {
            ticker: "1299.HK",
            shares: 1000,
            avgCost: 68,
            currency: "HKD",
            hasStopArmed: false,
          },
        ]}
        liveQuotesByTicker={{ NVDA: 150, "0700.HK": 395, "1299.HK": 72 }}
        onArmStop={onArmStop}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const armAllBtn = await screen.findByTestId("catalyst-radar-arm-all-btn");

    // 4 visible events total (NVDA earnings, 0700.HK earnings [armed], NVDA div, 1299.HK div)
    // Unique unprotected tickers in display order = ["NVDA", "1299.HK"] -> count 2
    expect(armAllBtn).toHaveTextContent("Arm All (2)");
    expect(armAllBtn.className).toContain("whitespace-nowrap");

    fireEvent.click(armAllBtn);

    expect(onArmStop).toHaveBeenCalledTimes(2);
    expect(onArmStop.mock.calls.map((args) => args[0])).toEqual([
      "NVDA",
      "1299.HK",
    ]);
    expect(soundSpy).toHaveBeenCalledWith("arm");
    expect(armAllBtn).toHaveTextContent("Armed 2");
  });

  it("catalyst-radar-arm-all-btn scopes strictly to active filter (visibleEvents) and updates count dynamically", async () => {
    const onArmStop = vi.fn();

    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
        makeCatalyst({
          ticker: "0700.HK",
          earnings_date: "2027-01-20",
          days_to_earnings: 28,
          event_risk_level: "approaching",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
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
        ]}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72, "0700.HK": 395 }}
        onArmStop={onArmStop}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const armAllBtn = await screen.findByTestId("catalyst-radar-arm-all-btn");
    // All filter: 3 unprotected tickers (NVDA, 1299.HK, 0700.HK)
    expect(armAllBtn).toHaveTextContent("Arm All (3)");

    // Filter to Earnings -> 2 unprotected tickers (NVDA, 0700.HK)
    fireEvent.click(screen.getByTestId("catalyst-filter-earnings"));
    expect(armAllBtn).toHaveTextContent("Arm All (2)");

    // Filter to Dividends -> 1 unprotected ticker (1299.HK)
    fireEvent.click(screen.getByTestId("catalyst-filter-dividend"));
    expect(armAllBtn).toHaveTextContent("Arm All (1)");

    // Click Arm All under Dividends filter -> arms ONLY 1299.HK, NOT NVDA or 0700.HK
    fireEvent.click(armAllBtn);
    expect(onArmStop).toHaveBeenCalledTimes(1);
    expect(onArmStop).toHaveBeenCalledWith("1299.HK");
    expect(armAllBtn).toHaveTextContent("Armed 1");
  });

  it("catalyst-radar-arm-all-btn displays solid emerald <Check /> Armed N feedback for 2000ms with zero duplicate checkmark even after all tickers become armed, then hides cleanly and clears timers on unmount", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    function StatefulRadarHarness() {
      const [armed, setArmed] = React.useState<string[]>([]);
      return (
        <PortfolioCatalystRadar
          holdings={[
            {
              ticker: "NVDA",
              shares: 15,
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
          ]}
          armedStopTickers={armed}
          liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72 }}
          onArmStop={(ticker) =>
            setArmed((prev) => (prev.includes(ticker) ? prev : [...prev, ticker]))
          }
          now={new Date("2026-12-23T01:00:00Z")}
        />
      );
    }

    const { unmount } = render(<StatefulRadarHarness />);
    const armAllBtn = await screen.findByTestId("catalyst-radar-arm-all-btn");
    expect(armAllBtn).toHaveTextContent("Arm All (2)");

    vi.useFakeTimers();
    try {
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      fireEvent.click(armAllBtn);

      // Even though all tickers are now armed, button remains mounted for 2000ms with solid emerald <Check /> Armed 2
      expect(armAllBtn).toBeInTheDocument();
      expect(armAllBtn).toHaveAttribute("data-armed", "true");
      expect(armAllBtn).toHaveTextContent("Armed 2");
      expect(armAllBtn.textContent).not.toContain("✓");
      expect(armAllBtn.querySelector("svg")).not.toBeNull();
      expect(armAllBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(armAllBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(screen.getByTestId("catalyst-radar-arm-all-btn")).toHaveTextContent(
        "Armed 2",
      );

      // After 2000ms, feedback expires and button disappears since 0 unprotected remain
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(
        screen.queryByTestId("catalyst-radar-arm-all-btn"),
      ).not.toBeInTheDocument();

      unmount();
      // Now verify unmount mid-timer cleans up timeout cleanly
      const secondMount = render(
        <PortfolioCatalystRadar
          holdings={[
            {
              ticker: "NVDA",
              shares: 15,
              avgCost: 136,
              currency: "USD",
              hasStopArmed: false,
            },
          ]}
          liveQuotesByTicker={{ NVDA: 150 }}
          onArmStop={vi.fn()}
          now={new Date("2026-12-23T01:00:00Z")}
        />,
      );
      const btn2 = screen.getByTestId("catalyst-radar-arm-all-btn");
      clearTimeoutSpy.mockClear();
      fireEvent.click(btn2);
      expect(btn2).toHaveTextContent("Armed 1");

      secondMount.unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it("maintains zero .al-glass, zero backdrop-blur, and 390px mobile-safe flex-wrap / min-w-0 max-w-full layout with both Hide $ and Arm All active", async () => {
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-12-23T00:00:00Z",
      items: [
        makeCatalyst({
          ticker: "NVDA",
          earnings_date: "2026-12-30",
          days_to_earnings: 7,
          event_risk_level: "imminent",
        }),
        makeCatalyst({
          ticker: "1299.HK",
          ex_dividend_date: "2027-01-05",
          days_to_dividend: 13,
          event_risk_level: "dividend_soon",
        }),
      ],
    });

    render(
      <PortfolioCatalystRadar
        holdings={[
          {
            ticker: "NVDA",
            shares: 15,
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
        ]}
        liveQuotesByTicker={{ NVDA: 150, "1299.HK": 72 }}
        onArmStop={vi.fn()}
        now={new Date("2026-12-23T01:00:00Z")}
      />,
    );

    const radar = await screen.findByTestId("portfolio-catalyst-radar");
    const privacyBtn = screen.getByTestId("catalyst-radar-privacy-btn");
    const armAllBtn = screen.getByTestId("catalyst-radar-arm-all-btn");

    fireEvent.click(privacyBtn);
    fireEvent.click(armAllBtn);

    const actionBar = privacyBtn.parentElement;
    expect(actionBar).toBe(armAllBtn.parentElement);
    expect(actionBar?.className).toContain("flex-wrap");
    expect(actionBar?.className).toContain("min-w-0");
    expect(actionBar?.className).toContain("max-w-full");
    expect(privacyBtn.className).toContain("max-w-full");
    expect(privacyBtn.className).toContain("whitespace-nowrap");
    expect(armAllBtn.className).toContain("max-w-full");
    expect(armAllBtn.className).toContain("whitespace-nowrap");
    expect(radar.className).toContain("min-w-0");
    expect(radar.className).toContain("max-w-full");
    expect(radar.querySelector(".al-glass")).toBeNull();
    expect(radar.innerHTML).not.toContain("al-glass");
    expect(radar.innerHTML).not.toContain("backdrop-blur");
  });
});
