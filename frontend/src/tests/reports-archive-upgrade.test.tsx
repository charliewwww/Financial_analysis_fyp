/**
 * Unit tests for Track 25C (/reports Institutional Memo Library upgrade):
 * - Local Archive Scope Toggle (`All / US / HKEX`): switches query `market`
 *   parameter cleanly ("us" -> undefined -> "hk") and resets pagination to page 1.
 * - Valid non-nested sibling covered-ticker stance pills (`report-row-brief-{id}-{ticker}`)
 *   with directional stance dots (BULLISH / BEARISH / NEUTRAL), up to 3 per row,
 *   plus 1-line desk thesis excerpt stripped of `[SOURCE: ...]` tags.
 * - Clicking any covered-ticker pill opens `InstantThesisPulseModal` in-place,
 *   pressing `R` marks reviewed via `commute-review-store` and displays `✓` live
 *   on the archived memo row.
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
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MarketProvider } from "@/lib/market-context";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearTickerNotes,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import type { MarketSectorCatalogResponse } from "@/lib/api";
import type { ReportSummary, Signal, SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/reports",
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
  fetchAgents: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchReports: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
}));

function renderReportsPage(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

let nextCardId = 500;

function makeSignalCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? nextCardId++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} call.`,
    key_catalyst: `${ticker} quarterly beat catalyst.`,
    key_risk: `${ticker} margin compression risk.`,
    confidence: 0.85,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-06-18T09:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function makeReport(overrides: Partial<ReportSummary> = {}): ReportSummary {
  return {
    id: 101,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    created_at: "2026-06-18T08:00:00Z",
    confidence_score: 9,
    validation_status: "PASSED",
    news_used: 14,
    status: "active",
    ...overrides,
  };
}

const US_REPORTS: ReportSummary[] = [
  makeReport({
    id: 101,
    sector_id: "ai_semiconductors",
    sector_name: "AI & Semiconductors",
    confidence_score: 9,
    validation_status: "PASSED",
  }),
  makeReport({
    id: 102,
    sector_id: "cloud_software",
    sector_name: "Cloud & Software",
    confidence_score: 8,
    validation_status: "PASSED",
  }),
];

const HK_REPORTS: ReportSummary[] = [
  makeReport({
    id: 201,
    sector_id: "hk_tech",
    sector_name: "HK Internet & Hang Seng TECH",
    confidence_score: 8,
    validation_status: "PASSED",
  }),
];

const ALL_REPORTS: ReportSummary[] = [...US_REPORTS, ...HK_REPORTS];

const US_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "us", name: "United States", currency: "USD" },
  sectors: [
    {
      id: "us_semiconductors",
      name: "Semiconductors",
      instrument: "SOXX",
      instrument_name: "iShares Semiconductor ETF",
      constituents: ["NVDA", "TSM", "AMD", "INTC"],
    },
    {
      id: "us_technology",
      name: "Technology",
      instrument: "XLK",
      instrument_name: "Technology Select Sector SPDR",
      constituents: ["MSFT", "ORCL"],
    },
  ],
};

const HK_CATALOG: MarketSectorCatalogResponse = {
  market: { id: "hk", name: "Hong Kong", currency: "HKD" },
  sectors: [
    {
      id: "hk_tech",
      name: "Hang Seng TECH",
      instrument: "3033.HK",
      instrument_name: "CSOP Hang Seng TECH ETF",
      constituents: ["0700.HK", "9988.HK"],
    },
  ],
};

const SEEDED_SIGNALS: SignalCard[] = [
  // AI & Semiconductors (4 covered tickers -> top 3 shown: NVDA (3 desks, conv 5), TSM (2 desks, NEUTRAL), INTC (2 desks, BEARISH); AMD (1 desk) omitted from row pills)
  makeSignalCard("NVDA", 1, "BULLISH", {
    conviction: 5,
    confidence: 0.92,
    one_line:
      "Blackwell rack shipments accelerate on CoWoS expansion [SOURCE: SEC 10-Q p.14].",
  }),
  makeSignalCard("NVDA", 2, "BULLISH", {
    conviction: 4,
    confidence: 0.86,
    one_line: "Hyperscaler capex trajectory remains intact.",
  }),
  makeSignalCard("NVDA", 3, "BULLISH", {
    conviction: 4,
    confidence: 0.84,
  }),
  makeSignalCard("TSM", 1, "NEUTRAL", {
    conviction: 3,
    confidence: 0.8,
    one_line: "2nm yield ramp steady while FX headwinds cap upside [SOURCE: Reuters].",
  }),
  makeSignalCard("TSM", 2, "NEUTRAL", { conviction: 3, confidence: 0.78 }),
  makeSignalCard("INTC", 1, "BEARISH", {
    conviction: 4,
    confidence: 0.82,
    one_line: "Foundry margin pressure lingers into H2.",
  }),
  makeSignalCard("INTC", 2, "BEARISH", { conviction: 3, confidence: 0.79 }),
  makeSignalCard("AMD", 1, "BULLISH", { conviction: 3, confidence: 0.75 }),

  // Cloud & Software
  makeSignalCard("MSFT", 1, "BULLISH", {
    conviction: 4,
    confidence: 0.88,
    one_line: "Azure AI workloads drive commercial bookings acceleration [SOURCE: Q3 10-Q].",
  }),

  // HK Internet
  makeSignalCard("0700.HK", 1, "BULLISH", {
    conviction: 5,
    confidence: 0.89,
    one_line: "WeChat ad load expansion lifts gross margin [SOURCE: HKEX Filing].",
  }),
  makeSignalCard("9988.HK", 1, "NEUTRAL", {
    conviction: 3,
    confidence: 0.76,
    one_line: "Cloud margin recovery offsets competitive e-commerce spend.",
  }),
];

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  nextCardId = 500;

  const api = await import("@/lib/api");
  vi.mocked(api.fetchReports).mockImplementation(async (params) => {
    if (params?.market === "us") {
      return {
        items: US_REPORTS,
        total: 30, // 2 pages to verify page reset on scope change
        page: params.page ?? 1,
        page_size: params.page_size ?? 15,
      };
    }
    if (params?.market === "hk") {
      return {
        items: HK_REPORTS,
        total: HK_REPORTS.length,
        page: params.page ?? 1,
        page_size: params.page_size ?? 15,
      };
    }
    return {
      items: ALL_REPORTS,
      total: ALL_REPORTS.length,
      page: params?.page ?? 1,
      page_size: params?.page_size ?? 15,
    };
  });

  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: SEEDED_SIGNALS,
    total: SEEDED_SIGNALS.length,
    page: 1,
    page_size: 100,
  });

  vi.mocked(api.fetchMarketSectorCatalog).mockImplementation(async (mkt) =>
    mkt === "hk" ? HK_CATALOG : US_CATALOG,
  );

  vi.mocked(api.fetchAgents).mockResolvedValue([
    {
      id: 1,
      name: "Supply Chain Analyst",
      description: "Supply chain",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
    {
      id: 2,
      name: "Value Analyst",
      description: "Valuation",
      is_builtin: true,
      created_at: "2026-01-01T00:00:00Z",
      updated_at: null,
    },
  ]);

  vi.mocked(api.fetchSignalCard).mockResolvedValue(SEEDED_SIGNALS[0]);
});

afterEach(() => {
  cleanup();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.clearAllMocks();
});

describe("ReportsPage Institutional Memo Library Upgrade", () => {
  it("switches archive market scope (US -> All -> HKEX), passes exact market params, and resets page to 1", async () => {
    const api = await import("@/lib/api");
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    // Initialized from global market ("us")
    const scopeGroup = await screen.findByTestId("reports-market-scope");
    const allBtn = within(scopeGroup).getByTestId("reports-scope-all");
    const usBtn = within(scopeGroup).getByTestId("reports-scope-us");
    const hkBtn = within(scopeGroup).getByTestId("reports-scope-hk");

    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");

    expect(api.fetchReports).toHaveBeenCalledWith({
      page: 1,
      page_size: 15,
      market: "us",
    });

    // Advance to page 2 in US scope
    const nextPageBtn = screen.getByRole("button", { name: /next/i });
    fireEvent.click(nextPageBtn);
    await waitFor(() => {
      expect(api.fetchReports).toHaveBeenCalledWith({
        page: 2,
        page_size: 15,
        market: "us",
      });
    });
    expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();

    // Switch to All -> resets page to 1 and passes market: undefined
    fireEvent.click(screen.getByTestId("reports-scope-all"));
    await waitFor(() => {
      expect(api.fetchReports).toHaveBeenCalledWith({
        page: 1,
        page_size: 15,
        market: undefined,
      });
    });
    expect(
      await screen.findByRole("link", { name: /HK Internet & Hang Seng TECH/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("reports-scope-all")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("link", { name: /AI & Semiconductors/i }),
    ).toBeInTheDocument();

    // Switch to HKEX -> passes market: "hk" and resets page to 1
    fireEvent.click(screen.getByTestId("reports-scope-hk"));
    await waitFor(() => {
      expect(api.fetchReports).toHaveBeenCalledWith({
        page: 1,
        page_size: 15,
        market: "hk",
      });
    });
    expect(
      await screen.findByRole("link", { name: /HK Internet & Hang Seng TECH/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("reports-scope-hk")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.queryByRole("link", { name: /AI & Semiconductors/i }),
    ).not.toBeInTheDocument();
  });

  it("renders valid non-nested sibling covered-ticker stance pills (up to 3) and cleaned 1-line desk thesis excerpts", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    // Wait for covered pills on report 101 (AI & Semiconductors)
    const nvdaPill = await screen.findByTestId("report-row-brief-101-NVDA");
    const tsmPill = screen.getByTestId("report-row-brief-101-TSM");
    const intcPill = screen.getByTestId("report-row-brief-101-INTC");

    // HTML validity: buttons must NEVER be nested inside an <a>
    expect(nvdaPill.tagName).toBe("BUTTON");
    expect(nvdaPill.closest("a")).toBeNull();
    expect(tsmPill.closest("a")).toBeNull();
    expect(intcPill.closest("a")).toBeNull();

    const aiRow = nvdaPill.closest(
      '[data-testid="report-archive-row"]',
    ) as HTMLElement;
    expect(aiRow).toBeTruthy();

    const primaryLink = aiRow.querySelector(
      'a[href="/reports/101"]',
    ) as HTMLAnchorElement;
    expect(primaryLink).toBeTruthy();
    expect(primaryLink.querySelector("button")).toBeNull();

    // Capped at top 3 covered tickers per report (AMD 4th ticker excluded)
    expect(
      within(aiRow).queryByTestId("report-row-brief-101-AMD"),
    ).not.toBeInTheDocument();

    // Directional stance markers: BULLISH / NEUTRAL / BEARISH
    expect(nvdaPill).toHaveAttribute("data-signal", "BULLISH");
    expect(tsmPill).toHaveAttribute("data-signal", "NEUTRAL");
    expect(intcPill).toHaveAttribute("data-signal", "BEARISH");
    expect(nvdaPill).toHaveTextContent("30s");

    // 1-line desk thesis excerpt comes from highest-conviction card and strips [SOURCE: ...]
    const excerpt101 = screen.getByTestId("report-row-excerpt-101");
    expect(excerpt101).toHaveTextContent(
      "NVDA: Blackwell rack shipments accelerate on CoWoS expansion.",
    );
    expect(excerpt101.textContent).not.toContain("[SOURCE:");

    const excerpt102 = screen.getByTestId("report-row-excerpt-102");
    expect(excerpt102).toHaveTextContent(
      "MSFT: Azure AI workloads drive commercial bookings acceleration.",
    );
    expect(excerpt102.textContent).not.toContain("[SOURCE:");

    // Switch to All scope and verify HK report isolates .HK tickers cleanly
    fireEvent.click(screen.getByTestId("reports-scope-all"));
    const tencentPill = await screen.findByTestId("report-row-brief-201-0700.HK");
    expect(tencentPill.closest("a")).toBeNull();
    expect(screen.getByTestId("report-row-excerpt-201")).toHaveTextContent(
      "0700.HK: WeChat ad load expansion lifts gross margin.",
    );
  });

  it("opens InstantThesisPulseModal in-place on pill click and syncs R review checkmark live via commute-review-store", async () => {
    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    const nvdaPill = await screen.findByTestId("report-row-brief-101-NVDA");
    expect(nvdaPill).toHaveAttribute("data-reviewed", "false");
    expect(
      screen.queryByTestId("report-row-reviewed-101-NVDA"),
    ).not.toBeInTheDocument();

    // Clicking covered-ticker pill opens InstantThesisPulseModal in-place
    fireEvent.click(nvdaPill);

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer).toBeInTheDocument();
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(within(drawer).getByTestId("instant-brief-synthesis")).getByText(
        /Blackwell rack shipments accelerate on CoWoS expansion/i,
      ),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent(/^1 \//);

    // Press R -> marks NVDA reviewed via commute-review-store and shows ✓ on the archive row
    fireEvent.keyDown(document, { key: "r" });

    await waitFor(() => {
      expect(
        screen.getByTestId("report-row-brief-101-NVDA"),
      ).toHaveAttribute("data-reviewed", "true");
    });
    expect(
      screen.getByTestId("report-row-reviewed-101-NVDA"),
    ).toHaveTextContent("✓");

    // Verify persistence in shared commute-review-store localStorage key
    const storedRaw = window.localStorage.getItem(
      getCommuteReviewedStorageKey(),
    );
    expect(storedRaw).toBeTruthy();
    expect(JSON.parse(storedRaw as string)).toContain("NVDA");

    // Blitz mode advanced to next unreviewed ticker (INTC: 2 desks, conv 4 > TSM: 2 desks, conv 3)
    await waitFor(() => {
      expect(
        within(drawer).getByRole("heading", { name: "INTC" }),
      ).toBeInTheDocument();
    });

    // Stepping back via ArrowLeft confirms NVDA is marked Reviewed
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    await waitFor(() => {
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
    });
    expect(
      within(drawer).getByTestId("instant-brief-mark-reviewed"),
    ).toHaveAttribute("aria-pressed", "true");

    // Escape closes the drawer cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("instant-brief-drawer"),
      ).not.toBeInTheDocument();
    });
  });

  it("copies a structured Markdown archive digest matching active filtered reports with 2s emerald 'Copied digest' confirmation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const api = await import("@/lib/api");
    const mixedUsReports: ReportSummary[] = [
      makeReport({
        id: 101,
        sector_id: "ai_semiconductors",
        sector_name: "**AI & Semiconductors** [SOURCE: Sector Feed]",
        created_at: "2026-06-18T08:00:00Z",
        confidence_score: 9,
        validation_status: "PASSED",
      }),
      makeReport({
        id: 102,
        sector_id: "cloud_software",
        sector_name: "Cloud & Software",
        created_at: "2026-06-17T08:00:00Z",
        confidence_score: 7,
        validation_status: "PASSED (1 warning)",
      }),
    ];

    vi.mocked(api.fetchReports).mockResolvedValue({
      items: mixedUsReports,
      total: mixedUsReports.length,
      page: 1,
      page_size: 15,
    });

    const { default: ReportsPage } = await import("@/app/reports/page");
    renderReportsPage(<ReportsPage />);

    // Wait for covered-ticker pills to hydrate before enabling fake timers
    await screen.findByTestId("report-row-brief-101-NVDA");
    const copyBtn = screen.getByTestId("reports-copy-digest-btn");
    expect(copyBtn).toBeEnabled();
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Archive Digest");

    vi.useFakeTimers();
    try {
      // 1) Copy full US filtered list (2 reports: 1 passed, 1 with warnings)
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const mdAll = writeText.mock.calls[0][0] as string;
      expect(mdAll).toMatch(
        /^# MarketPulse Research Archive Digest \(US · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(mdAll).toContain("2 reports · 1 passed · 1 with warnings");
      expect(mdAll).toContain(
        "| Date | Market | Sector / Title | Validation | Covered Tickers |",
      );
      expect(mdAll).toContain(
        "| 2026-06-18 | US | AI & Semiconductors | PASSED · 9/10 | NVDA (BULLISH), INTC (BEARISH), TSM (NEUTRAL) |",
      );
      expect(mdAll).toContain(
        "| 2026-06-17 | US | Cloud & Software | PASSED (1 warning) · 7/10 | MSFT (BULLISH) |",
      );
      expect(mdAll).toContain(
        "> Generated by MarketPulse · Citation-audited research archive · Not financial advice.",
      );
      expect(mdAll).not.toContain("[SOURCE:");
      expect(mdAll).not.toContain("**");

      // Emerald confirmation holds for 2s then reverts cleanly
      expect(copyBtn).toHaveTextContent("✓ Copied digest");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied digest");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Archive Digest");

      // 2) Filter to Warnings -> copied digest reflects only the warning report
      const filterGroup = screen.getByRole("group", {
        name: /filter reports by validation status/i,
      });
      fireEvent.click(within(filterGroup).getByRole("button", { name: /warnings/i }));

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(2);
      const mdWarnings = writeText.mock.calls[1][0] as string;
      expect(mdWarnings).toContain("1 report · 0 passed · 1 with warnings");
      expect(mdWarnings).toContain("Cloud & Software");
      expect(mdWarnings).not.toContain("AI & Semiconductors");

      // 3) Search with 0 visible matches -> copy button disables cleanly
      const searchInput = screen.getByPlaceholderText(
        "Search archived memos by sector...",
      );
      fireEvent.change(searchInput, { target: { value: "NonExistentSector" } });
      expect(copyBtn).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders Print / PDF beside Copy Archive Digest, triggers window.print(), and keeps the <section> archive print masthead synced with scope, validation filter, and visible count", async () => {
    const reportsModule = await import("@/app/reports/page");
    expect(Object.keys(reportsModule)).toEqual(["default"]);
    const ReportsPage = reportsModule.default;

    const api = await import("@/lib/api");
    const mixedUsReports: ReportSummary[] = [
      makeReport({
        id: 101,
        sector_id: "ai_semiconductors",
        sector_name: "AI & Semiconductors",
        created_at: "2026-06-18T08:00:00Z",
        confidence_score: 9,
        validation_status: "PASSED",
      }),
      makeReport({
        id: 102,
        sector_id: "cloud_software",
        sector_name: "Cloud & Software",
        created_at: "2026-06-17T08:00:00Z",
        confidence_score: 7,
        validation_status: "PASSED (1 warning)",
      }),
    ];

    vi.mocked(api.fetchReports).mockImplementation(async (params) => {
      if (params?.market === "hk") {
        return {
          items: HK_REPORTS,
          total: HK_REPORTS.length,
          page: params.page ?? 1,
          page_size: params.page_size ?? 15,
        };
      }
      if (params?.market === undefined) {
        const allItems = [...mixedUsReports, ...HK_REPORTS];
        return {
          items: allItems,
          total: allItems.length,
          page: params?.page ?? 1,
          page_size: params?.page_size ?? 15,
        };
      }
      return {
        items: mixedUsReports,
        total: mixedUsReports.length,
        page: params?.page ?? 1,
        page_size: params?.page_size ?? 15,
      };
    });

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    try {
      renderReportsPage(<ReportsPage />);

      await screen.findByTestId("report-row-brief-101-NVDA");

      const copyBtn = screen.getByTestId("reports-copy-digest-btn");
      const printBtn = screen.getByTestId("reports-print-btn");

      expect(copyBtn.nextElementSibling).toBe(printBtn);
      expect(printBtn).toBeEnabled();
      expect(printBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(printBtn).toHaveTextContent("Print / PDF");

      // Clicking Print / PDF triggers window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Print-only masthead uses <section> (never <header> which @media print hides)
      const masthead = screen.getByTestId("reports-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead).toHaveClass("al-print-block", "hidden", "print:block");
      expect(masthead).toHaveTextContent("MarketPulse · Research Reports Archive");
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("Market: US Equities");
      expect(masthead).toHaveTextContent("Validation: All statuses");
      expect(masthead).toHaveTextContent("Visible: 2 reports");

      // Report archive rows carry al-print-block for clean PDF breaks
      const archiveRows = screen.getAllByTestId("report-archive-row");
      expect(archiveRows.length).toBeGreaterThan(0);
      for (const row of archiveRows) {
        expect(row).toHaveClass("al-print-block");
      }

      // Filtering by validation status updates masthead dynamically
      const filterGroup = screen.getByRole("group", {
        name: /filter reports by validation status/i,
      });
      fireEvent.click(within(filterGroup).getByRole("button", { name: /warnings/i }));
      expect(masthead).toHaveTextContent("Validation: Warnings");
      expect(masthead).toHaveTextContent("Visible: 1 report");

      // Reset validation filter and switch market scopes: All Markets -> Hong Kong (HKEX)
      fireEvent.click(within(filterGroup).getByRole("button", { name: /^all/i }));
      fireEvent.click(screen.getByTestId("reports-scope-all"));
      await waitFor(() => {
        expect(masthead).toHaveTextContent("Market: All Markets");
        expect(masthead).toHaveTextContent("Visible: 3 reports");
      });

      fireEvent.click(screen.getByTestId("reports-scope-hk"));
      await waitFor(() => {
        expect(masthead).toHaveTextContent("Market: Hong Kong (HKEX)");
        expect(masthead).toHaveTextContent("Visible: 1 report");
      });

      // Zero visible matches disables Print / PDF button and updates count to 0 reports
      const searchInput = screen.getByPlaceholderText(
        "Search archived memos by sector...",
      );
      fireEvent.change(searchInput, { target: { value: "NonExistentSector" } });
      expect(screen.getByTestId("reports-print-btn")).toBeDisabled();
      expect(masthead).toHaveTextContent("Visible: 0 reports");
    } finally {
      printSpy.mockRestore();
    }
  });

  it("hides personal filter pills when no loaded report tickers are owned or pinned, and toggles sibling ★ Pin buttons with zero nested <a><button> and live brushed-gold sync", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      const { container } = renderReportsPage(<ReportsPage />);

      await screen.findByTestId("report-row-brief-101-NVDA");

      // No holdings or pins -> personal filter bar stays hidden cleanly
      expect(
        screen.queryByTestId("reports-personal-filters"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("reports-filter-in-book"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("reports-filter-pinned"),
      ).not.toBeInTheDocument();

      // Sibling ★ Pin button renders outside any <a>, starts unpinned with solid neutral styling
      const nvdaPinBtn = screen.getByTestId("report-pin-btn-NVDA");
      expect(nvdaPinBtn.tagName).toBe("BUTTON");
      expect(nvdaPinBtn.closest("a")).toBeNull();
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "false");
      expect(nvdaPinBtn).toHaveTextContent("★ Pin");
      expect(nvdaPinBtn.className).toContain("print:hidden");
      expect(nvdaPinBtn.className).toContain("bg-slate-50");
      expect(nvdaPinBtn.className).toContain("text-slate-700");
      expect(nvdaPinBtn.className).toContain("dark:bg-[#1e293b]");
      expect(nvdaPinBtn.className).toContain("dark:text-slate-200");
      expect(nvdaPinBtn.className).not.toContain("al-chip-btn");

      // Every report link must contain zero nested <button> elements
      for (const anchor of Array.from(container.querySelectorAll("a"))) {
        expect(anchor.querySelector("button")).toBeNull();
      }

      // Clicking ★ Pin pins NVDA, plays tick, switches to high-contrast brushed-gold styling, and reveals ★ Pinned (1) filter pill
      soundSpy.mockClear();
      fireEvent.click(nvdaPinBtn);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual(["NVDA"]);
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(nvdaPinBtn).toHaveTextContent("★ Pinned");
      expect(nvdaPinBtn.className).toContain("border-[var(--al-gold)]");
      expect(nvdaPinBtn.className).toContain("bg-[#fef9eb]");
      expect(nvdaPinBtn.className).toContain("text-[#7c5a00]");
      expect(nvdaPinBtn.className).toContain("dark:bg-[#241d0c]");
      expect(nvdaPinBtn.className).toContain("dark:text-[#f5d57a]");

      const personalFilters = screen.getByTestId("reports-personal-filters");
      expect(personalFilters.className).toContain("print:hidden");
      const pinnedFilterBtn = within(personalFilters).getByTestId(
        "reports-filter-pinned",
      );
      expect(pinnedFilterBtn).toHaveTextContent("★ Pinned (1)");
      expect(pinnedFilterBtn).toHaveAttribute("aria-pressed", "false");
      expect(
        within(personalFilters).queryByTestId("reports-filter-in-book"),
      ).not.toBeInTheDocument();

      // Clicking ★ Pinned unpins NVDA cleanly and hides personal filter bar again
      soundSpy.mockClear();
      fireEvent.click(nvdaPinBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(readPinnedTickers()).toEqual([]);
      expect(nvdaPinBtn).toHaveAttribute("aria-pressed", "false");
      expect(nvdaPinBtn).toHaveTextContent("★ Pin");
      expect(
        screen.queryByTestId("reports-personal-filters"),
      ).not.toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders In Book · N sh emerald badges, brushed-gold Note micro-badges with tooltips, conditional In Book (N) / ★ Pinned (N) high-contrast filtering, and Reset Filters on empty intersections (US + HKEX)", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Seed personal workspace across US & HKEX:
    // - Own NVDA (15 sh) & 0700.HK (200 sh)
    // - Pin MSFT (disjoint from NVDA in US scope to test combined empty intersection!)
    // - Private thesis notes on NVDA and 0700.HK
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    togglePinnedTicker("MSFT");
    saveTickerNote("NVDA", "Hold through CoWoS ramp; add on 50d SMA pullbacks.");
    saveTickerNote("0700.HK", "Core HKEX cash-flow compounder with buyback floor.");

    try {
      const { default: ReportsPage } = await import("@/app/reports/page");
      const { container } = renderReportsPage(<ReportsPage />);

      await screen.findByTestId("report-row-brief-101-NVDA");

      // 1. Verify In Book · 15 sh compact emerald badge & Note badge + tooltip on NVDA
      const nvdaInBook = screen.getByTestId("report-in-book-NVDA");
      expect(nvdaInBook).toHaveTextContent("In Book · 15 sh");
      expect(nvdaInBook.className).toContain("bg-emerald-50");
      expect(nvdaInBook.className).toContain("text-emerald-800");
      expect(nvdaInBook.className).toContain("dark:bg-[#10261f]");
      expect(nvdaInBook.className).toContain("dark:text-emerald-300");
      expect(nvdaInBook.closest("a")).toBeNull();

      const nvdaNote = screen.getByTestId("report-note-badge-NVDA");
      expect(nvdaNote).toHaveTextContent("Note");
      expect(nvdaNote).toHaveAttribute(
        "title",
        "Hold through CoWoS ramp; add on 50d SMA pullbacks.",
      );
      expect(nvdaNote.className).toContain("border-[var(--al-gold)]");
      expect(nvdaNote.className).toContain("bg-[#fef9eb]");
      expect(nvdaNote.className).toContain("text-[#7c5a00]");
      expect(nvdaNote.className).toContain("dark:bg-[#241d0c]");
      expect(nvdaNote.className).toContain("dark:text-[#f5d57a]");
      expect(nvdaNote.closest("a")).toBeNull();

      // Unowned/unnoted MSFT has no In Book / Note badge, but shows pinned sibling button
      expect(screen.queryByTestId("report-in-book-MSFT")).not.toBeInTheDocument();
      expect(screen.queryByTestId("report-note-badge-MSFT")).not.toBeInTheDocument();
      const msftPinBtn = screen.getByTestId("report-pin-btn-MSFT");
      expect(msftPinBtn.closest("a")).toBeNull();
      expect(msftPinBtn).toHaveAttribute("aria-pressed", "true");
      expect(msftPinBtn).toHaveTextContent("★ Pinned");

      // 2. Verify conditional personal filter pills & explicit Light/Dark high-contrast classes (never .al-chip-btn)
      const personalFilters = screen.getByTestId("reports-personal-filters");
      expect(personalFilters.className).toContain("print:hidden");

      const inBookFilter = within(personalFilters).getByTestId(
        "reports-filter-in-book",
      );
      const pinnedFilter = within(personalFilters).getByTestId(
        "reports-filter-pinned",
      );

      expect(inBookFilter).toHaveTextContent("In Book (1)");
      expect(inBookFilter).toHaveAttribute("aria-pressed", "false");
      expect(inBookFilter.className).toContain("bg-slate-50");
      expect(inBookFilter.className).toContain("text-slate-700");
      expect(inBookFilter.className).toContain("dark:bg-[#1e293b]");
      expect(inBookFilter.className).toContain("dark:text-slate-200");
      expect(inBookFilter.className).not.toContain("al-chip-btn");

      expect(pinnedFilter).toHaveTextContent("★ Pinned (1)");
      expect(pinnedFilter).toHaveAttribute("aria-pressed", "false");
      expect(pinnedFilter.className).toContain("bg-slate-50");
      expect(pinnedFilter.className).toContain("dark:bg-[#1e293b]");
      expect(pinnedFilter.className).not.toContain("al-chip-btn");

      // 3. Toggle In Book (1) -> active high-contrast brushed-gold styling + filters archive to AI & Semiconductors
      soundSpy.mockClear();
      fireEvent.click(inBookFilter);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookFilter).toHaveAttribute("aria-pressed", "true");
      expect(inBookFilter.className).toContain("border-[var(--al-gold)]");
      expect(inBookFilter.className).toContain("bg-[#fef9eb]");
      expect(inBookFilter.className).toContain("text-[#7c5a00]");
      expect(inBookFilter.className).toContain("dark:bg-[#241d0c]");
      expect(inBookFilter.className).toContain("dark:text-[#f5d57a]");

      expect(
        screen.getByRole("link", { name: /AI & Semiconductors/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /Cloud & Software/i }),
      ).not.toBeInTheDocument();

      // 4. Also toggle ★ Pinned (1) -> disjoint intersection (NVDA owned vs MSFT pinned) yields 0 reports + Reset Filters CTA
      soundSpy.mockClear();
      fireEvent.click(pinnedFilter);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(pinnedFilter).toHaveAttribute("aria-pressed", "true");
      expect(pinnedFilter.className).toContain("border-[var(--al-gold)]");
      expect(pinnedFilter.className).toContain("bg-[#fef9eb]");
      expect(pinnedFilter.className).toContain("text-[#7c5a00]");
      expect(pinnedFilter.className).toContain("dark:bg-[#241d0c]");
      expect(pinnedFilter.className).toContain("dark:text-[#f5d57a]");

      expect(
        screen.queryByRole("link", { name: /AI & Semiconductors/i }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /Cloud & Software/i }),
      ).not.toBeInTheDocument();

      const resetBtn = screen.getByTestId("reports-reset-filters-btn");
      expect(resetBtn).toHaveTextContent("Reset Filters");

      soundSpy.mockClear();
      fireEvent.click(resetBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookFilter).toHaveAttribute("aria-pressed", "false");
      expect(pinnedFilter).toHaveAttribute("aria-pressed", "false");
      expect(
        screen.getByRole("link", { name: /AI & Semiconductors/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: /Cloud & Software/i }),
      ).toBeInTheDocument();

      // 5. Filter by ★ Pinned (1) alone -> isolates Cloud & Software
      fireEvent.click(pinnedFilter);
      expect(
        screen.getByRole("link", { name: /Cloud & Software/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: /AI & Semiconductors/i }),
      ).not.toBeInTheDocument();

      // Toggle off and switch to All scope -> verifies HKEX 0700.HK In Book · 200 sh + Note + In Book (2)
      fireEvent.click(pinnedFilter);
      fireEvent.click(screen.getByTestId("reports-scope-all"));

      const hkInBook = await screen.findByTestId("report-in-book-0700.HK");
      expect(hkInBook).toHaveTextContent("In Book · 200 sh");
      expect(hkInBook.closest("a")).toBeNull();

      const hkNote = screen.getByTestId("report-note-badge-0700.HK");
      expect(hkNote).toHaveTextContent("Note");
      expect(hkNote).toHaveAttribute(
        "title",
        "Core HKEX cash-flow compounder with buyback floor.",
      );
      expect(screen.getByTestId("reports-filter-in-book")).toHaveTextContent(
        "In Book (2)",
      );

      // Zero .al-glass anywhere in rendered DOM
      expect(container.querySelector(".al-glass")).toBeNull();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces Next.js 16 default-only export guard and zero .al-glass in src/app/reports/page.tsx", async () => {
    const reportsModule = await import("@/app/reports/page");
    expect(Object.keys(reportsModule)).toEqual(["default"]);
    expect(typeof reportsModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/reports/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
  });
});
