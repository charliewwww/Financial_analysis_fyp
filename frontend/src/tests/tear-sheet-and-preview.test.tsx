/**
 * Unit tests for Cycle 10A:
 * - buildSignalTearSheetMarkdown & tearSheetFilename (Executive Thesis, 3-Horizon table,
 *   Price-Level Geometry & R:R ratio, Claim Ledger X/Y verified summary, PageIndex citations,
 *   HKD formatting & safe filename slugs)
 * - SignalDetailPage (/signals/[id]) export cluster: Copy Brief (2s "Copied brief"),
 *   Download .md Blob trigger, and Print / PDF (window.print())
 * - SignalsPage (/signals) non-navigating Quick-Inspect Split Drawer (Cards & Compact views,
 *   Prev/Next + ArrowLeft/ArrowRight/Escape shortcuts, Copy Brief, Ask Chat event dispatch,
 *   and Open Full Memo link)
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

import {
  buildSignalTearSheetMarkdown,
  tearSheetFilename,
} from "@/lib/tear-sheet";
import { OPEN_EVIDENCE_CHAT_EVENT, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import {
  LEVEL_ALERTS_STORAGE_KEY,
  clearAllLevelAlerts,
  type LevelAlertRule,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  isTickerPinned,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  PORTFOLIO_CHANGE_EVENT,
  PORTFOLIO_STORAGE_KEY,
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  TRADE_JOURNAL_STORAGE_KEY,
  addTradeJournalEntry,
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import { MarketProvider } from "@/lib/market-context";
import * as deskAudio from "@/lib/desk-audio";
import {
  InstantThesisPulseModal,
  buildInstantPulseMove1dPill,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
  computePulseTradePlanDraft,
  findNextUnreviewedTicker,
} from "@/components/InstantThesisPulseModal";
import { SignalCardItem } from "@/components/SignalCard";
import SignalDetailPage from "@/app/signals/[id]/page";
import SignalsPage from "@/app/signals/page";
import type { AgentSummary, SignalCard } from "@/types/api";

const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockAddToWatchlist = vi.fn();
const mockRemoveFromWatchlist = vi.fn();

let mockedPathname = "/signals/121";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "121" }),
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) => mockFetchSignalPredictions(...args),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchMarketCatalysts: (...args: unknown[]) => mockFetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
  fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
  addToWatchlist: (...args: unknown[]) => mockAddToWatchlist(...args),
  removeFromWatchlist: (...args: unknown[]) => mockRemoveFromWatchlist(...args),
}));

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & semiconductor checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Risk Analyst",
    description: "Downside & concentration checks",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  },
];

const NVDA_CARD: SignalCard = {
  id: 121,
  ticker: "NVDA",
  run_id: "run-121",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 4,
  one_line:
    "Blackwell rack deliveries accelerate datacenter growth [SOURCE: SEC NVDA 10-Q].",
  key_catalyst:
    "Hyperscaler capex revisions rose 18% YoY alongside booked CoWoS wafers [SOURCE: Reuters].",
  key_risk:
    "Invalidated on a daily close below $180.00 if export controls tighten.",
  confidence: 0.86,
  signal_type: "FUNDAMENTAL_SHIFT",
  conviction_stated: true,
  validation_score: "PASSED",
  supply_chain_impact: [
    { ticker: "TSM", direction: "▲", reason: "CoWoS advanced packaging capacity expansion" },
  ],
  horizons: {
    short: {
      stance: "BUY",
      conviction: 4,
      why: "Momentum holds above 20d SMA ahead of datacenter shipment checks [SOURCE: Technicals].",
      invalidated_if: "Daily close below $180.00",
    },
    medium: {
      stance: "BUY",
      conviction: 5,
      why: "Blackwell gross-margin ramp expands earnings power through Q3.",
    },
    long: {
      stance: "HOLD",
      conviction: 3,
      why: "Custom ASIC competition moderates multiple expansion over 12m.",
    },
  },
  price_snapshot: [
    { ticker: "NVDA", price: 196.4, currency: "USD" },
  ],
  technical_snapshot: [
    {
      ticker: "NVDA",
      current_price: 196.4,
      sma_20: 188.2,
      sma_50: 176.5,
      support_level: 182.0,
      resistance_level: 229.2,
    },
  ],
  numerical_claims: [
    {
      claim: "Data Center revenue increased 42% YoY in Q1 FY2027.",
      verified: true,
      source: "NVIDIA Form 10-Q p. 14",
    },
    {
      claim: "NVDA spot price $196.40 sits above 50-day SMA $176.50.",
      verified: true,
      source: "Market Snapshot",
    },
    {
      claim: "Channel whisper estimates 80k racks shipped in May.",
      verified: false,
      source: "Unverified blog",
    },
  ],
  sources: [
    {
      id: "src-1",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      title: "NVIDIA Q1 FY2027 Form 10-Q",
      domain: "sec.gov",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 — MD&A > Data Center Revenue",
      page_number: 14,
      quote: "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand.",
      retrieval_method: "page_index",
      published: "2026-05-28",
      verified: true,
    },
    {
      id: "src-2",
      url: "https://www.reuters.com/technology/nvda-cowos-2026",
      title: "TSMC expands CoWoS packaging capacity",
      domain: "reuters.com",
      source_type: "web_news",
      quote: "Foundry utilization remains fully booked through Q4.",
      retrieval_method: "hybrid_rrf",
      published: "2026-06-10",
      verified: true,
    },
  ],
  sector_context: "AI Semiconductors",
  analysis_text: [
    "## THESIS",
    "Blackwell rack deliveries accelerate datacenter growth [SOURCE: SEC NVDA 10-Q].",
    "",
    "## EVIDENCE",
    "Form 10-Q confirms 42% YoY Data Center expansion [1].",
  ].join("\n"),
  rag_metadata: {
    total_results: 2,
    page_index_hits: 1,
    hybrid_hits: 1,
    memory_hits: 0,
  },
  created_at: "2026-06-12T10:00:00Z",
  status: "published",
};

const NVDA_RISK_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 122,
  agent_id: 2,
  signal: "BEARISH",
  conviction: 3,
  one_line: "Customer concentration and export rules create pullback risk.",
  key_catalyst: "Sovereign AI delays could pause order momentum.",
  key_risk: "Breakout above $220.00 invalidates near-term caution.",
  analysis_text: undefined,
  confidence: 0.78,
  created_at: "2026-06-12T09:30:00Z",
};

const HK_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 125,
  ticker: "0700.HK",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  one_line: "WeChat AI monetization lifts ad take-rate across Video Accounts.",
  key_catalyst: "Mini-shop GMV and cloud AI inference expansion accelerate.",
  key_risk: "Breakdown below HK$490.00 breaks 50d trend structure.",
  analysis_text: undefined,
  confidence: 0.91,
  price_snapshot: [{ ticker: "0700.HK", price: 520.0, currency: "HKD" }],
  technical_snapshot: [
    {
      ticker: "0700.HK",
      current_price: 520.0,
      sma_20: 508.5,
      sma_50: 495.0,
      support_level: 492.0,
      resistance_level: 580.0,
    },
  ],
  sources: [
    {
      id: "hk-1",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0520/doc.pdf",
      title: "Tencent 0700.HK Q1 2026 Interim Report",
      domain: "www1.hkexnews.hk",
      source_type: "hkex_filing",
      section_path: "Management Discussion > AI Cloud",
      page_number: 8,
      quote: "Marketing services revenue expanded 20% YoY on AI-assisted targeting.",
      retrieval_method: "page_index",
      verified: true,
    },
  ],
  created_at: "2026-06-12T08:00:00Z",
};

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTradeJournal();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  mockedPathname = "/signals/121";
  mockFetchSignalCard.mockResolvedValue(NVDA_CARD);
  mockFetchSignalPredictions.mockResolvedValue([]);
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-20T12:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766232000,
    count: 0,
    rows: [],
  });
  mockFetchWatchlist.mockResolvedValue([]);
  mockAddToWatchlist.mockImplementation(async (body: { ticker: string }) => ({
    id: 900,
    ticker: body.ticker,
    notes: null,
    sector_id: null,
    added_at: "2026-12-21T00:00:00Z",
  }));
  mockRemoveFromWatchlist.mockResolvedValue(undefined);
  mockFetchSignals.mockResolvedValue({
    items: [NVDA_CARD, NVDA_RISK_CARD, HK_CARD],
    total: 3,
    page: 1,
    page_size: 12,
  });
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTradeJournal();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  vi.useRealTimers();
  vi.clearAllMocks();
});

// ── 1. Pure Tear-Sheet Markdown & Filename Helpers ────────────────────────────

describe("tear-sheet helpers", () => {
  it("generates filesystem-safe Markdown filenames including HKEX tickers", () => {
    expect(tearSheetFilename({ ticker: "NVDA", id: 121 })).toBe("NVDA-signal-121.md");
    expect(tearSheetFilename({ ticker: "0700.HK", id: 125 })).toBe("0700-HK-signal-125.md");
    expect(tearSheetFilename({ ticker: " brk.b ", id: 7 })).toBe("BRK-B-signal-7.md");
  });

  it("builds a complete institutional tear sheet with thesis, 3 horizons, price levels & R:R, claim ledger, and PageIndex citations", () => {
    const md = buildSignalTearSheetMarkdown(NVDA_CARD, {
      agentName: "Supply Chain Analyst",
    });

    // Title & metadata
    expect(md).toContain("# NVDA — BULLISH (Conviction 4/5 · Evidence 86%)");
    expect(md).toContain("**Analyst Desk:** Supply Chain Analyst");
    expect(md).toContain("**Signal Date:** 2026-06-12 10:00 UTC");
    expect(md).toContain("**Validation:** Verified (PASSED)");
    expect(md).toContain("**Signal ID:** #121");

    // Executive thesis, catalyst, risk (with [SOURCE: ...] stripped cleanly)
    expect(md).toContain("## Executive Thesis");
    expect(md).toContain("Blackwell rack deliveries accelerate datacenter growth.");
    expect(md).not.toContain("[SOURCE:");
    expect(md).toContain("## Key Catalyst");
    expect(md).toContain("Hyperscaler capex revisions rose 18% YoY alongside booked CoWoS wafers.");
    expect(md).toContain("## Invalidation Risk");
    expect(md).toContain("Invalidated on a daily close below $180.00 if export controls tighten.");

    // Multi-Horizon Trajectory table
    expect(md).toContain("## Multi-Horizon Trajectory");
    expect(md).toContain("| Short (5d) | BUY | 4/5 |");
    expect(md).toContain("| Medium (1–3m) | BUY | 5/5 |");
    expect(md).toContain("| Long (6–12m) | HOLD | 3/5 |");

    // Price-Level Geometry & R:R table
    // Spot 196.40, Invalidation 180.00 (risk 16.40), Resistance 229.20 (reward 32.80) -> R:R = 2.0:1
    expect(md).toContain("## Price-Level Geometry & R:R");
    expect(md).toContain("| Spot | $196.40 |");
    expect(md).toContain("| 20d SMA | $188.20 |");
    expect(md).toContain("| 50d SMA | $176.50 |");
    expect(md).toContain("| Support | $182.00 |");
    expect(md).toContain("| Invalidation | $180.00 |");
    expect(md).toContain("| Resistance | $229.20 |");
    expect(md).toContain("| Reward/Risk Ratio | 2.0:1 |");

    // Numerical Claim Verification summary
    expect(md).toContain("## Numerical Claim Verification");
    expect(md).toContain("**2/3 verified** (67% pass rate)");

    // Grounded Citations & Provenance numbered list
    expect(md).toContain("## Grounded Citations & Provenance");
    expect(md).toContain(
      '[1] NVIDIA Q1 FY2027 Form 10-Q — Part I > Item 2 — MD&A > Data Center Revenue (p. 14) — "Data Center revenue increased 42% year-over-year driven by Blackwell architecture demand." — https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm',
    );
    expect(md).toContain(
      '[2] TSMC expands CoWoS packaging capacity — "Foundry utilization remains fully booked through Q4." — https://www.reuters.com/technology/nvda-cowos-2026',
    );

    // Disclaimer footer
    expect(md).toContain(
      "> Not financial advice. Generated by MarketPulse for research & educational use.",
    );
  });

  it("formats HKD price geometry accurately for HKEX tickers", () => {
    const md = buildSignalTearSheetMarkdown(HK_CARD);
    expect(md).toContain("# 0700.HK — BULLISH (Conviction 5/5 · Evidence 91%)");
    expect(md).toContain("| Spot | HK$520.00 |");
    expect(md).toContain("| Invalidation | HK$490.00 |");
    expect(md).toContain("| Resistance | HK$580.00 |");
    // (580 - 520) / (520 - 490) = 60 / 30 = 2.0:1
    expect(md).toContain("| Reward/Risk Ratio | 2.0:1 |");
    expect(md).toContain("(p. 8)");
  });
});

// ── 2. SignalDetailPage (/signals/[id]) Export Cluster ────────────────────────

describe("SignalDetailPage institutional tear-sheet export cluster", () => {
  it("copies Markdown brief to clipboard with 2s emerald 'Copied brief' confirmation and triggers window.print()", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    renderWithQuery(<SignalDetailPage />);

    const exportGroup = await screen.findByRole("group", { name: /export tear sheet/i });
    expect(exportGroup.className).toContain("print:hidden");

    // Wait for agents lookup to settle so Supply Chain Analyst appears in metadata
    await screen.findByText("Supply Chain Analyst");

    const copyBtn = within(exportGroup).getByRole("button", { name: /copy brief/i });
    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedMd = writeText.mock.calls[0][0] as string;
    expect(copiedMd).toContain("# NVDA — BULLISH (Conviction 4/5 · Evidence 86%)");
    expect(copiedMd).toContain("**Analyst Desk:** Supply Chain Analyst");
    expect(copiedMd).toContain("## Price-Level Geometry & R:R");
    expect(copiedMd).toContain("| Reward/Risk Ratio | 2.0:1 |");
    expect(copiedMd).toContain("**2/3 verified**");

    expect(
      within(exportGroup).getByRole("button", { name: /copied brief/i }),
    ).toHaveTextContent("Copied brief");

    // Still showing "Copied brief" at 1.9s, then reverts at 2.0s
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(
      within(exportGroup).getByRole("button", { name: /copied brief/i }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      within(exportGroup).getByRole("button", { name: /copy brief/i }),
    ).toBeInTheDocument();

    // Print / PDF button triggers window.print()
    const printBtn = within(exportGroup).getByRole("button", { name: /print \/ pdf/i });
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Download .md button creates a Blob URL and clicks an anchor with safe filename
    const createObjectUrlSpy = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:mock-tear-sheet");
    const revokeObjectUrlSpy = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const anchorClickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      const downloadBtn = within(exportGroup).getByRole("button", {
        name: /download \.md/i,
      });
      fireEvent.click(downloadBtn);
      expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
      expect(anchorClickSpy).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(1100);
      });
      expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:mock-tear-sheet");
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      anchorClickSpy.mockRestore();
      printSpy.mockRestore();
    }
  });
});

// ── 3. SignalsPage (/signals) Non-Navigating Quick-Inspect Split Drawer ───────

describe("SignalsPage Quick-Inspect Split Drawer", () => {
  it("opens preview drawer without navigating, steps Prev/Next & keyboard arrows, copies brief, and dispatches marketpulse-open-chat", async () => {
    mockedPathname = "/signals";
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderWithQuery(<SignalsPage />);

    // Wait for NVDA card #121 to appear
    const inspectBtn = await screen.findByRole("button", {
      name: "Quick inspect NVDA signal #121",
    });

    // Quick Inspect lives in the non-link sibling footer (zero nested a > button) so clicking never triggers anchor navigation
    expect(inspectBtn.closest("a")).toBeNull();
    const cardSlot = screen.getByTestId("signal-card-slot-121");
    const siblingLink = cardSlot.querySelector('a[href="/signals/121"]') as HTMLAnchorElement | null;
    expect(siblingLink).toBeTruthy();
    const anchorClickSpy = vi.fn();
    siblingLink?.addEventListener("click", anchorClickSpy);

    fireEvent.click(inspectBtn);
    expect(anchorClickSpy).not.toHaveBeenCalled();

    // Right-side Quick-Inspect dialog opens cleanly via portal
    const dialog = await screen.findByRole("dialog", { name: /signal quick inspect/i });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent("1 / 3");
    expect(within(dialog).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(dialog).getByText("86% evidence")).toBeInTheDocument();
    expect(within(dialog).getByTestId("desk-consensus-strip")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Blackwell rack deliveries accelerate datacenter growth."),
    ).toBeInTheDocument();
    expect(within(dialog).getByText("Key Catalyst")).toBeInTheDocument();
    expect(within(dialog).getByText("Invalidation Risk")).toBeInTheDocument();
    expect(within(dialog).getByText("Multi-Horizon Trajectory")).toBeInTheDocument();
    expect(within(dialog).getByText("p. 14")).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/121");

    // Copy Brief inside drawer writes Markdown and displays "Copied brief"
    await act(async () => {
      fireEvent.click(within(dialog).getByRole("button", { name: /copy brief/i }));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain("# NVDA — BULLISH");
    expect(
      within(dialog).getByRole("button", { name: /copied brief/i }),
    ).toBeInTheDocument();

    // Step Next (1/3 -> 2/3): updates card and resets "Copied brief" back to "Copy Brief"
    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent("2 / 3");
    expect(
      within(dialog).getByText("Customer concentration and export rules create pullback risk."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/122");
    expect(
      within(dialog).getByRole("button", { name: /copy brief/i }),
    ).toBeInTheDocument();

    // Keyboard ArrowRight steps 2/3 -> 3/3 (0700.HK)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent("3 / 3");
    expect(within(dialog).getByRole("heading", { name: "0700.HK" })).toBeInTheDocument();
    expect(within(dialog).getByText("p. 8")).toBeInTheDocument();

    // Keyboard ArrowLeft steps back 3/3 -> 2/3
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent("2 / 3");

    // Step Prev button returns 2/3 -> 1/3 (NVDA #121)
    fireEvent.click(within(dialog).getByRole("button", { name: /previous signal/i }));
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent("1 / 3");

    // Ask Chat dispatches marketpulse-open-chat with { ticker: "NVDA", cardId: 121 }
    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(dialog).getByRole("button", { name: /ask chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const event = chatListener.mock.calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(event.detail).toEqual({ ticker: "NVDA", cardId: 121 });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }

    // Drawer closes cleanly after launching chat; reopen from Compact view and close with Escape
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    const compactInspectBtn = await screen.findByRole("button", {
      name: "Quick inspect 0700.HK signal #125",
    });
    const compactClickEvent = new MouseEvent("click", { bubbles: true, cancelable: true });
    const compactDefaultAllowed = fireEvent(compactInspectBtn, compactClickEvent);
    expect(compactDefaultAllowed).toBe(false);
    expect(compactClickEvent.defaultPrevented).toBe(true);

    const compactDialog = await screen.findByRole("dialog", { name: /signal quick inspect/i });
    expect(within(compactDialog).getByRole("heading", { name: "0700.HK" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
  });
});

// ── 4. Card #32 Legacy Defensive Sanitization (Cycle 36A) ─────────────────────

describe("Card #32 legacy defensive sanitization (Supply-Chain Ripple & Verified Source Pack)", () => {
  const LEGACY_DIRTY_CARD_32: SignalCard = {
    ...HK_CARD,
    id: 32,
    ticker: "0700.HK",
    signal: "BEARISH",
    conviction: 3,
    one_line:
      "**Momentum check:** 0700.HK stays below the 50-day SMA [SOURCE: Yahoo Finance].",
    key_catalyst: "**Product Launch:** Super AI Office rollout [SOURCE: 香港文匯報].",
    key_risk: "Daily close above **HK$376.66** invalidates caution [SOURCE: Technicals].",
    supply_chain_impact: [
      {
        ticker: "SK",
        direction: "▼",
        reason: "Hynix ▼ order cuts [SOURCE: TIKR]",
      },
      {
        ticker: "TSM",
        direction: "▲",
        reason: "**CoWoS** ▲ capacity allocation [SOURCE: Reuters]",
      },
    ],
    sources: [
      {
        id: "src-wenweipo",
        url: "https://www.wenweipo.com/a/202606/12/tencent-super-ai.html",
        title: "Tencent launches Super AI Office",
        domain: "wenweipo.com",
        source_type: "web_news",
        summary: "**Product Launch:** Super AI Office [SOURCE: 香港文匯報].",
        quote: "**Product Launch:** Super AI Office [SOURCE: 香港文匯報].",
        retrieval_method: "hybrid_rrf",
        verified: true,
      },
    ],
    article_evidence: [
      {
        link: "https://www.tikr.com/news/sk-hynix-memory-orders",
        title: "Memory supplier channel check",
        source: "TIKR",
        condensed_summary: "* **Supply Check:** DRAM orders slowed __sharply__ [SOURCE: TIKR].",
      },
    ],
  };

  it("renders SignalCardItem and SignalDetailPage cleanly with SK Hynix, plain excerpts, and zero [SOURCE: or **", async () => {
    // 1. SignalCardItem normalizes legacy SK + Hynix chip and strips raw markdown/tags
    const { unmount } = render(<SignalCardItem card={LEGACY_DIRTY_CARD_32} />);
    const skChip = screen.getByText("▼ SK Hynix");
    expect(skChip).toBeInTheDocument();
    expect(skChip).toHaveAttribute("title", "▼ SK Hynix — order cuts");
    expect(screen.queryByText("▼ SK")).not.toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toContain("[SOURCE:");
    expect(document.body.textContent ?? "").not.toContain("**");
    unmount();

    // 2. SignalDetailPage (/signals/32) cleans Supply-Chain Ripple & Verified Source Pack
    mockFetchSignalCard.mockResolvedValue(LEGACY_DIRTY_CARD_32);
    renderWithQuery(<SignalDetailPage />);

    await screen.findByRole("heading", { name: "Supply-Chain Ripple" });

    const supplyChainSection = document.getElementById("supply-chain") as HTMLElement;
    expect(supplyChainSection).toBeTruthy();
    expect(within(supplyChainSection).getByText("▼ SK Hynix")).toBeInTheDocument();
    expect(within(supplyChainSection).getByText("order cuts")).toBeInTheDocument();
    expect(within(supplyChainSection).getByText("▲ TSM")).toBeInTheDocument();
    expect(within(supplyChainSection).getByText("CoWoS capacity allocation")).toBeInTheDocument();
    expect(within(supplyChainSection).queryByText("▼ SK")).not.toBeInTheDocument();
    expect(supplyChainSection.textContent ?? "").not.toContain("Hynix ▼");
    expect(supplyChainSection.textContent ?? "").not.toContain("[SOURCE:");
    expect(supplyChainSection.textContent ?? "").not.toContain("**");

    const sourcePackSection = document.getElementById("source-pack") as HTMLElement;
    expect(sourcePackSection).toBeTruthy();
    expect(
      within(sourcePackSection).getByText("Product Launch: Super AI Office."),
    ).toBeInTheDocument();
    expect(
      within(sourcePackSection).getByText("Supply Check: DRAM orders slowed sharply."),
    ).toBeInTheDocument();
    expect(sourcePackSection.textContent ?? "").not.toContain("[SOURCE:");
    expect(sourcePackSection.textContent ?? "").not.toContain("**");
    expect(sourcePackSection.textContent ?? "").not.toContain("__");
  });
});

// ── 5. InstantThesisPulseModal Pre-Trade Event-Risk & HKEX Min-Lot Pills (Cycle 51C) ──

describe("InstantThesisPulseModal event-risk countdown & HKEX min-lot affordability pills", () => {
  const HK_341_CARD: SignalCard = {
    ...HK_CARD,
    id: 5101,
    ticker: "0700.HK",
    price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
    technical_snapshot: [
      {
        ticker: "0700.HK",
        current_price: 341.0,
        sma_20: 334.0,
        sma_50: 325.0,
        support_level: 325.0,
        resistance_level: 380.0,
      },
    ],
  };

  it("renders solid opaque dark-mode drawer surface, imminent amber earnings pill (with 10-min cache + Earnings Today), and US 1-share ticket pill", async () => {
    mockFetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          is_earnings_estimate: false,
          eps_estimate_avg: 0.89,
          eps_estimate_low: 0.84,
          eps_estimate_high: 0.94,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-04",
          dividend_date: "2026-12-23",
          days_to_dividend: 3,
          event_risk_level: "imminent",
        },
      ],
    });

    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, NVDA_RISK_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer).toHaveAttribute("role", "dialog");
    expect(drawer.className).toContain("bg-white");
    expect(drawer.className).toContain("dark:bg-[#161e2e]");
    expect(drawer.className).toContain("opacity-100");
    expect(drawer.className).not.toContain("al-glass");
    expect(drawer.className).not.toContain("backdrop-blur");
    expect(drawer.style.isolation).toBe("isolate");

    const pretradeStrip = within(drawer).getByTestId("instant-brief-pretrade-pills");
    expect(pretradeStrip.className).toContain("flex");
    expect(pretradeStrip.className).toContain("min-w-0");
    expect(pretradeStrip.className).toContain("max-w-full");
    expect(pretradeStrip.className).toContain("flex-wrap");

    const catalystPill = await within(drawer).findByTestId("pulse-catalyst-pill");
    expect(catalystPill).toHaveAttribute("data-catalyst-kind", "earnings");
    expect(catalystPill).toHaveAttribute("data-catalyst-tone", "imminent");
    expect(catalystPill).toHaveTextContent("Earnings in 4d · Dec 24");
    expect(catalystPill.className).toContain("bg-amber-50");
    expect(catalystPill.className).toContain("text-amber-800");
    expect(catalystPill.className).toContain("border-amber-300");
    expect(catalystPill.className).toContain("dark:bg-[#241d0c]");
    expect(catalystPill.className).toContain("dark:text-amber-200");
    expect(catalystPill.className).toContain("dark:border-amber-700");

    const minTicketPill = within(drawer).getByTestId("pulse-min-ticket-pill");
    expect(minTicketPill).toHaveTextContent("1 share: $196.40");

    // Remounting NVDA hits the 10-minute module cache with zero extra API calls
    const callsBeforeRemount = mockFetchMarketCatalysts.mock.calls.length;
    view.unmount();
    const cachedView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, NVDA_RISK_CARD]}
        onClose={vi.fn()}
      />,
    );
    const cachedPill = await screen.findByTestId("pulse-catalyst-pill");
    expect(cachedPill).toHaveTextContent("Earnings in 4d · Dec 24");
    expect(mockFetchMarketCatalysts.mock.calls.length).toBe(callsBeforeRemount);

    // Clearing cache and returning days_to_earnings: 0 renders "Earnings Today"
    cachedView.unmount();
    clearInstantPulseCatalystCache();
    mockFetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-20",
          days_to_earnings: 0,
          is_earnings_estimate: false,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );
    const todayPill = await screen.findByTestId("pulse-catalyst-pill");
    expect(todayPill).toHaveTextContent("Earnings Today");
    expect(todayPill).toHaveAttribute("data-catalyst-tone", "imminent");
  });

  it("renders HKEX Min 1 lot (100 sh): HK$34,100 for 0700.HK and upcoming Div Dec 23 · 3d (strictly ignoring past ex_dividend_date) plus Ex-Div support", async () => {
    mockFetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2027-01-27",
          days_to_earnings: 38,
          is_earnings_estimate: true,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-04", // strictly past — must be ignored
          dividend_date: "2026-12-23",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        },
      ],
    });

    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_341_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const minTicketPill = within(drawer).getByTestId("pulse-min-ticket-pill");
    expect(minTicketPill).toHaveTextContent("Min 1 lot (100 sh): HK$34,100");

    const divPill = await within(drawer).findByTestId("pulse-catalyst-pill");
    expect(divPill).toHaveAttribute("data-catalyst-kind", "dividend");
    expect(divPill).toHaveAttribute("data-catalyst-tone", "dividend");
    expect(divPill).toHaveTextContent("Div Dec 23 · 3d");
    expect(divPill).not.toHaveTextContent("Dec 4");

    // Verify Ex-Div label when Ex-Dividend date is upcoming
    view.unmount();
    clearInstantPulseCatalystCache();
    mockFetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "0700.HK",
          earnings_date: "2027-01-27",
          days_to_earnings: 38,
          is_earnings_estimate: true,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-23",
          dividend_date: "2027-01-05",
          days_to_dividend: 3,
          event_risk_level: "dividend_soon",
        },
      ],
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_341_CARD]}
        onClose={vi.fn()}
      />,
    );

    const exDivPill = await screen.findByTestId("pulse-catalyst-pill");
    expect(exDivPill).toHaveAttribute("data-catalyst-tone", "dividend");
    expect(exDivPill).toHaveTextContent("Ex-Div Dec 23 · 3d");
  });

  it("renders muted upcoming earnings (15..90d) and omits pulse-catalyst-pill silently on API rejection without console errors", async () => {
    mockFetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2027-01-27",
          days_to_earnings: 38,
          is_earnings_estimate: true,
          eps_estimate_avg: null,
          eps_estimate_low: null,
          eps_estimate_high: null,
          revenue_estimate_avg: null,
          ex_dividend_date: "2026-12-04",
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "clear",
        },
      ],
    });

    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const upcomingPill = await screen.findByTestId("pulse-catalyst-pill");
    expect(upcomingPill).toHaveAttribute("data-catalyst-kind", "earnings");
    expect(upcomingPill).toHaveAttribute("data-catalyst-tone", "upcoming");
    expect(upcomingPill).toHaveTextContent("Earnings Jan 27 · 38d");

    // Rejection omits pulse-catalyst-pill silently while keeping pulse-min-ticket-pill intact
    view.unmount();
    clearInstantPulseCatalystCache();
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      mockFetchMarketCatalysts.mockRejectedValueOnce(
        new Error("Catalyst endpoint offline"),
      );

      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(mockFetchMarketCatalysts).toHaveBeenCalledWith(["NVDA"]);
      });

      const drawer = screen.getByTestId("instant-brief-drawer");
      expect(within(drawer).getByTestId("pulse-min-ticket-pill")).toHaveTextContent(
        "1 share: $196.40",
      );
      expect(
        within(drawer).queryByTestId("pulse-catalyst-pill"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("enforces newest-card snapshot precedence for 0700.HK across hydration and embedded snapshots so Spot/Stop/Target and Min 1 lot match HK$341.00 (never stale HK$388.40)", async () => {
    const olderSeededCard: SignalCard = {
      ...HK_CARD,
      id: 13,
      agent_id: 2,
      ticker: "0700.HK",
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.91,
      created_at: "2026-06-10T10:00:00Z",
      numerical_claims: [
        {
          claim: "0700.HK spot price HK$388.40 sits above 50-day SMA HK$374.20.",
          verified: true,
          source: "Seeded Snapshot",
        },
      ],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    };

    const newerLiveCard: SignalCard = {
      ...HK_CARD,
      id: 34,
      agent_id: 1,
      ticker: "0700.HK",
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.88,
      created_at: "2026-06-15T10:00:00Z",
      numerical_claims: [],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    };

    const hydratedOlder388: SignalCard = {
      ...olderSeededCard,
      price_snapshot: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 388.4,
          support_level: 368.0,
          resistance_level: 439.4,
        },
      ],
    };

    const hydratedNewer341: SignalCard = {
      ...newerLiveCard,
      price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          support_level: 334.4,
          resistance_level: 359.2,
        },
      ],
    };

    mockFetchSignalCard.mockImplementation(async (id: number) => {
      if (id === 34) return hydratedNewer341;
      if (id === 13) return hydratedOlder388;
      return null;
    });

    // 1. Lightweight list cards (null snapshots): hydrates newest card #34 (NOT older conv-5 #13)
    const hydratedView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[olderSeededCard, newerLiveCard]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(mockFetchSignalCard).toHaveBeenCalledWith(34);
    });
    expect(mockFetchSignalCard).not.toHaveBeenCalledWith(13);

    const levelsStrip = await within(drawer).findByTestId(
      "instant-brief-price-levels",
    );
    expect(levelsStrip).toHaveTextContent("HK$341.00");
    expect(levelsStrip).toHaveTextContent("HK$334.40");
    expect(levelsStrip).toHaveTextContent("HK$359.20");
    expect(levelsStrip).toHaveTextContent("2.8:1");
    expect(levelsStrip).not.toHaveTextContent("388.40");

    const minTicketPill = within(drawer).getByTestId("pulse-min-ticket-pill");
    expect(minTicketPill).toHaveTextContent("Min 1 lot (100 sh): HK$34,100");
    expect(minTicketPill).not.toHaveTextContent("38,840");
    hydratedView.unmount();

    // 2. Both cards have embedded snapshots: newest card #34 wins over older conv-5 #13 with 0 extra fetches
    mockFetchSignalCard.mockClear();
    const embeddedView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[hydratedOlder388, hydratedNewer341]}
        onClose={vi.fn()}
      />,
    );

    const embeddedDrawer = await screen.findByTestId("instant-brief-drawer");
    const embeddedLevels = within(embeddedDrawer).getByTestId(
      "instant-brief-price-levels",
    );
    expect(embeddedLevels).toHaveTextContent("HK$341.00");
    expect(embeddedLevels).toHaveTextContent("HK$334.40");
    expect(embeddedLevels).toHaveTextContent("HK$359.20");
    expect(embeddedLevels).toHaveTextContent("2.8:1");
    expect(embeddedLevels).not.toHaveTextContent("388.40");

    const embeddedMinTicket = within(embeddedDrawer).getByTestId(
      "pulse-min-ticket-pill",
    );
    expect(embeddedMinTicket).toHaveTextContent("Min 1 lot (100 sh): HK$34,100");
    expect(embeddedMinTicket).not.toHaveTextContent("38,840");
    expect(mockFetchSignalCard).not.toHaveBeenCalled();
    embeddedView.unmount();

    // 3. Older card has embedded stale HK$388.40 while newer card #34 has null snapshots: hydrates #34 cleanly
    mockFetchSignalCard.mockClear();
    const mixedView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[hydratedOlder388, newerLiveCard]}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(mockFetchSignalCard).toHaveBeenCalledWith(34);
    });
    const mixedDrawer = screen.getByTestId("instant-brief-drawer");
    const mixedLevels = await within(mixedDrawer).findByTestId(
      "instant-brief-price-levels",
    );
    expect(mixedLevels).toHaveTextContent("HK$341.00");
    expect(mixedLevels).toHaveTextContent("HK$334.40");
    expect(mixedLevels).toHaveTextContent("HK$359.20");
    expect(mixedLevels).not.toHaveTextContent("388.40");
    expect(
      within(mixedDrawer).getByTestId("pulse-min-ticket-pill"),
    ).toHaveTextContent("Min 1 lot (100 sh): HK$34,100");
    mixedView.unmount();
  });

  it("toggles 1-click Arm Alerts in InstantThesisPulseModal for coherent 0700.HK levels (HK$341.00 / HK$334.40 / HK$359.20), respects 20d SMA entry when present, and hides cleanly when no levels exist", async () => {
    const hk341CoherentCard: SignalCard = {
      ...HK_CARD,
      id: 5801,
      ticker: "0700.HK",
      price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          support_level: 334.4,
          resistance_level: 359.2,
        },
      ],
    };

    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[hk341CoherentCard]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const armBtn = within(drawer).getByTestId("pulse-arm-alerts-btn");
    expect(armBtn).toHaveAttribute("type", "button");
    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(armBtn).toHaveTextContent("Arm Alerts");
    expect(armBtn.className).toContain("al-chip-btn");
    expect(armBtn.parentElement?.className).toContain("flex-wrap");
    expect(armBtn.parentElement?.className).toContain("min-w-0");
    expect(armBtn.parentElement?.className).toContain("max-w-full");

    // 1. Click to arm 0700.HK Entry (-1% pullback), Stop, and Target alerts with HK$ prefix
    fireEvent.click(armBtn);

    expect(armBtn).toHaveAttribute("aria-pressed", "true");
    expect(armBtn).toHaveTextContent("✓ Alerts Armed (3)");
    expect(armBtn.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(armBtn.style.color).toBe("var(--al-gold)");

    const storedRaw = window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY);
    expect(storedRaw).not.toBeNull();
    const stored = JSON.parse(storedRaw ?? "[]") as LevelAlertRule[];
    expect(stored).toHaveLength(3);
    expect(stored.find((r) => r.kind === "entry")).toMatchObject({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Pullback -1%",
      price: 337.59,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 341,
    });
    expect(stored.find((r) => r.kind === "stop")).toMatchObject({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      price: 334.4,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 341,
    });
    expect(stored.find((r) => r.kind === "target")).toMatchObject({
      id: "0700.HK:target",
      ticker: "0700.HK",
      kind: "target",
      price: 359.2,
      direction: "above",
      currencyPrefix: "HK$",
      armedSpot: 341,
    });

    // 2. Click again to disarm cleanly back to Arm Alerts
    fireEvent.click(armBtn);

    expect(armBtn).toHaveAttribute("aria-pressed", "false");
    expect(armBtn).toHaveTextContent("Arm Alerts");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    view.unmount();

    // 3. When 20d SMA is strictly below spot (NVDA: 188.20 < 196.40), entry uses 20d SMA with $ prefix
    const nvdaView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );
    const nvdaDrawer = await screen.findByTestId("instant-brief-drawer");
    const nvdaArmBtn = within(nvdaDrawer).getByTestId("pulse-arm-alerts-btn");
    fireEvent.click(nvdaArmBtn);
    expect(nvdaArmBtn).toHaveTextContent("✓ Alerts Armed (3)");

    const nvdaStored = JSON.parse(
      window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY) ?? "[]",
    ) as LevelAlertRule[];
    expect(nvdaStored.find((r) => r.kind === "entry")).toMatchObject({
      id: "NVDA:entry",
      ticker: "NVDA",
      label: "20d SMA",
      price: 188.2,
      currencyPrefix: "$",
      armedSpot: 196.4,
    });
    fireEvent.click(nvdaArmBtn);
    expect(nvdaArmBtn).toHaveTextContent("Arm Alerts");
    expect(window.localStorage.getItem(LEVEL_ALERTS_STORAGE_KEY)).toBeNull();
    nvdaView.unmount();

    // 4. Hides cleanly when no coherent price levels exist
    const noLevelsCard: SignalCard = {
      ...HK_CARD,
      id: 5802,
      ticker: "0700.HK",
      key_risk: "Regulatory uncertainty.",
      numerical_claims: [],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    };
    mockFetchSignalCard.mockResolvedValueOnce(null);

    const noLevelsView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[noLevelsCard]}
        onClose={vi.fn()}
      />,
    );
    const noLevelsDrawer = await screen.findByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(mockFetchSignalCard).toHaveBeenCalledWith(5802);
    });
    expect(
      within(noLevelsDrawer).queryByTestId("pulse-arm-alerts-btn"),
    ).not.toBeInTheDocument();
    noLevelsView.unmount();
  });
});

// ── 6. InstantThesisPulseModal 1-Click Log Plan to Trade Journal (Cycle 59A) ──

describe("InstantThesisPulseModal 1-click Log Plan to Trade Journal", () => {
  it("computes authentic HKEX board-lot multiples (0700.HK → 100, 1299.HK → 200), US integer shares (NVDA), SHORT geometry, and saved localStorage sizer prefs", () => {
    // 1. 0700.HK default HKD prefs (HK$250k, 1% risk = HK$2,500) -> multiple of 100
    const hk0700 = computePulseTradePlanDraft({
      ticker: "0700.HK",
      companyName: "Tencent 騰訊",
      consensusSignal: "BULLISH",
      priceLevels: { spot: 341.0, stop: 334.4, resistance: 359.2 },
    });
    expect(hk0700).not.toBeNull();
    expect(hk0700).toMatchObject({
      ticker: "0700.HK",
      companyName: "Tencent 騰訊",
      direction: "LONG",
      stance: "BULLISH",
      currency: "HKD",
      currencyPrefix: "HK$",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      plannedRr: 2.76,
      riskPerShare: 6.6,
      accountSize: 250_000,
      riskPct: 1,
      boardLotSize: 100,
      lots: 3,
      shares: 300,
      notional: 102_300,
      riskAmount: 1_980,
      sizeLabel: "300 sh (3 lots)",
    });
    expect(hk0700!.shares % 100).toBe(0);

    // 2. 0700.HK wider stop (HK$341 -> HK$318) with no resistance -> 1 board lot (100 sh)
    const hk0700OneLot = computePulseTradePlanDraft({
      ticker: "0700.HK",
      consensusSignal: "BULLISH",
      priceLevels: { spot: 341.0, stop: 318.0, resistance: null },
    });
    expect(hk0700OneLot).toMatchObject({
      boardLotSize: 100,
      lots: 1,
      shares: 100,
      targetPrice: null,
      plannedRr: null,
      sizeLabel: "100 sh (1 lot)",
    });

    // 3. 1299.HK (AIA: 200 sh/lot) -> exact multiple of 200 + 1-lot floor on small account
    const hk1299 = computePulseTradePlanDraft({
      ticker: "1299.HK",
      consensusSignal: "BULLISH",
      priceLevels: { spot: 60.0, stop: 55.0, resistance: 70.0 },
    });
    expect(hk1299).toMatchObject({
      ticker: "1299.HK",
      currency: "HKD",
      boardLotSize: 200,
      lots: 2,
      shares: 400,
      plannedRr: 2,
      sizeLabel: "400 sh (2 lots)",
    });
    expect(hk1299!.shares % 200).toBe(0);

    const hk1299SmallAcct = computePulseTradePlanDraft({
      ticker: "1299.HK",
      consensusSignal: "BULLISH",
      priceLevels: { spot: 60.0, stop: 55.0, resistance: 70.0 },
      savedPrefs: { accountHkd: 100_000, riskPct: 0.5 },
    });
    expect(hk1299SmallAcct).toMatchObject({
      boardLotSize: 200,
      lots: 1,
      shares: 200,
      sizeLabel: "200 sh (1 lot)",
    });
    expect(hk1299SmallAcct!.shares % 200).toBe(0);

    // 4. US stock NVDA default USD prefs ($25k, 1% = $250) -> integer shares
    const nvdaDefault = computePulseTradePlanDraft({
      ticker: "nvda",
      consensusSignal: "BULLISH",
      priceLevels: { spot: 196.4, stop: 182.0, resistance: 229.2 },
    });
    expect(nvdaDefault).toMatchObject({
      ticker: "NVDA",
      direction: "LONG",
      currency: "USD",
      currencyPrefix: "$",
      boardLotSize: null,
      lots: null,
      shares: 17,
      notional: 3_338.8,
      riskAmount: 244.8,
      riskPct: 1,
      plannedRr: 2.28,
      sizeLabel: "17 shares",
    });

    // 5. Respects persisted sizer prefs in localStorage ("marketpulse-trade-sizer")
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 100_000, accountHkd: 500_000, riskPct: 2 }),
    );
    const nvdaSaved = computePulseTradePlanDraft({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      priceLevels: { spot: 196.4, stop: 182.0, resistance: 229.2 },
    });
    expect(nvdaSaved).toMatchObject({
      accountSize: 100_000,
      riskPct: 2,
      maxRiskAmount: 2_000,
      shares: 138,
      sizeLabel: "138 shares",
    });

    const hk0700Saved = computePulseTradePlanDraft({
      ticker: "0700.HK",
      consensusSignal: "BULLISH",
      priceLevels: { spot: 341.0, stop: 318.0, resistance: 380.0 },
    });
    expect(hk0700Saved).toMatchObject({
      accountSize: 500_000,
      riskPct: 2,
      maxRiskAmount: 10_000,
      boardLotSize: 100,
      lots: 4,
      shares: 400,
      sizeLabel: "400 sh (4 lots)",
    });

    // 6. SHORT setup when stop > entry
    const shortDraft = computePulseTradePlanDraft({
      ticker: "NVDA",
      consensusSignal: "BEARISH",
      priceLevels: { spot: 196.4, stop: 210.0, resistance: 170.0 },
      savedPrefs: { accountUsd: 25_000, riskPct: 1 },
    });
    expect(shortDraft).toMatchObject({
      direction: "SHORT",
      stance: "BEARISH",
      targetPrice: 170,
      plannedRr: 1.94,
    });

    // 7. Invalid / incomplete levels return null
    expect(
      computePulseTradePlanDraft({
        ticker: "NVDA",
        consensusSignal: "BULLISH",
        priceLevels: null,
      }),
    ).toBeNull();
    expect(
      computePulseTradePlanDraft({
        ticker: "NVDA",
        consensusSignal: "BULLISH",
        priceLevels: { spot: 196.4, stop: null, resistance: 229.2 },
      }),
    ).toBeNull();
    expect(
      computePulseTradePlanDraft({
        ticker: "NVDA",
        consensusSignal: "BULLISH",
        priceLevels: { spot: 196.4, stop: 196.4, resistance: 229.2 },
      }),
    ).toBeNull();
  });

  it("logs a sized HKEX plan from InstantThesisPulseModal with 2.5s emerald confirmation, prevents double-click spam, and reflects existing active plans", async () => {
    const hk341Card: SignalCard = {
      ...HK_CARD,
      id: 5901,
      ticker: "0700.HK",
      price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          support_level: 334.4,
          resistance_level: 359.2,
        },
      ],
    };

    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[hk341Card]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const logBtn = within(drawer).getByTestId("pulse-log-journal-btn");
    const armBtn = within(drawer).getByTestId("pulse-arm-alerts-btn");

    // Placed in the same wrapping footer row right beside Arm Alerts
    expect(logBtn.parentElement).toBe(armBtn.parentElement);
    expect(logBtn).toHaveAttribute("type", "button");
    expect(logBtn).toHaveAttribute("data-logged", "false");
    expect(logBtn).toHaveAttribute("data-in-journal", "false");
    expect(logBtn).toHaveTextContent("Log Plan");
    expect(logBtn).toHaveAttribute(
      "title",
      "Log 300 sh (3 lots) · Entry HK$341.00 · Stop HK$334.40 to Trade Journal",
    );
    expect(logBtn).toHaveAttribute(
      "aria-label",
      "Log 0700.HK trade plan (300 sh (3 lots)) to journal",
    );
    expect(logBtn.className).toContain("al-chip-btn");
    expect(logBtn.className).toContain("min-w-0");
    expect(logBtn.className).toContain("max-w-full");
    expect(logBtn.className).toContain("whitespace-nowrap");

    vi.useFakeTimers();

    // Click to log plan -> persists to trade-journal-store and flips to emerald ✓ Logged
    fireEvent.click(logBtn);

    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(logBtn).toHaveAttribute("data-in-journal", "true");
    expect(logBtn).toBeDisabled();
    expect(logBtn).toHaveTextContent("✓ Logged");
    expect(logBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(logBtn.style.color).toBe("var(--al-green-fg)");

    const entriesAfterFirstClick = readTradeJournal();
    expect(entriesAfterFirstClick).toHaveLength(1);
    expect(entriesAfterFirstClick[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 359.2,
      plannedRr: 2.76,
      shares: 300,
      lots: 3,
      lotSize: 100,
      notional: 102_300,
      riskAmount: 1_980,
      riskPct: 1,
      status: "planned",
    });
    expect(entriesAfterFirstClick[0].note).toContain("30s Brief");
    expect(window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY)).not.toBeNull();

    // Guard against double-click spam during the 2.5s confirmation window
    fireEvent.click(logBtn);
    expect(readTradeJournal()).toHaveLength(1);

    // Still confirming at 2.4s, then transitions cleanly to "In Journal" at 2.5s
    act(() => {
      vi.advanceTimersByTime(2400);
    });
    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(logBtn).toHaveTextContent("✓ Logged");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(logBtn).toHaveAttribute("data-logged", "false");
    expect(logBtn).toHaveAttribute("data-in-journal", "true");
    expect(logBtn).not.toBeDisabled();
    expect(logBtn).toHaveTextContent("In Journal");
    expect(logBtn.getAttribute("title")).toContain("In Journal (1 active)");

    vi.useRealTimers();
    view.unmount();

    // Pre-existing active US plan + saved localStorage prefs
    window.localStorage.setItem(
      "marketpulse-trade-sizer",
      JSON.stringify({ accountUsd: 100_000, accountHkd: 250_000, riskPct: 2 }),
    );
    addTradeJournalEntry({
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 190,
      stopPrice: 178,
      targetPrice: 220,
      plannedRr: 2.5,
      shares: 20,
      notional: 3800,
      riskAmount: 240,
      riskPct: 1,
      status: "open",
    });

    const nvdaView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );
    const nvdaDrawer = await screen.findByTestId("instant-brief-drawer");
    const nvdaLogBtn = within(nvdaDrawer).getByTestId("pulse-log-journal-btn");
    expect(nvdaLogBtn).toHaveAttribute("data-in-journal", "true");
    expect(nvdaLogBtn).toHaveAttribute("data-logged", "false");
    expect(nvdaLogBtn).toHaveTextContent("In Journal");
    expect(nvdaLogBtn.getAttribute("title")).toContain("138 shares");

    vi.useFakeTimers();
    fireEvent.click(nvdaLogBtn);
    expect(nvdaLogBtn).toHaveAttribute("data-logged", "true");
    expect(nvdaLogBtn).toHaveTextContent("✓ Logged");
    const allEntries = readTradeJournal();
    expect(allEntries[0]).toMatchObject({
      ticker: "NVDA",
      currencyPrefix: "$",
      shares: 138,
      lots: null,
      lotSize: null,
      riskPct: 2,
      status: "planned",
    });
    // Unmounting mid-confirmation cleans up timeout safely
    nvdaView.unmount();
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    vi.useRealTimers();
  });

  it("omits pulse-log-journal-btn gracefully when valid spot/stop levels are absent", async () => {
    // 1. No price levels at all
    const noLevelsCard: SignalCard = {
      ...HK_CARD,
      id: 5902,
      ticker: "0700.HK",
      key_risk: "Macro slowdown.",
      numerical_claims: [],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    };
    mockFetchSignalCard.mockResolvedValueOnce(null);

    const noLevelsView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[noLevelsCard]}
        onClose={vi.fn()}
      />,
    );
    const noLevelsDrawer = await screen.findByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(mockFetchSignalCard).toHaveBeenCalledWith(5902);
    });
    expect(
      within(noLevelsDrawer).queryByTestId("pulse-log-journal-btn"),
    ).not.toBeInTheDocument();
    noLevelsView.unmount();

    // 2. Spot + resistance only (no stop level) -> Arm Alerts shows, Log Plan omits cleanly
    const resistanceOnlyCard: SignalCard = {
      ...HK_CARD,
      id: 5903,
      ticker: "0700.HK",
      key_risk: "Regulatory headline risk.",
      numerical_claims: [],
      price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "0700.HK",
          current_price: 341.0,
          resistance_level: 380.0,
        },
      ],
    };

    const resOnlyView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[resistanceOnlyCard]}
        onClose={vi.fn()}
      />,
    );
    const resOnlyDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(resOnlyDrawer).getByTestId("pulse-arm-alerts-btn"),
    ).toBeInTheDocument();
    expect(
      within(resOnlyDrawer).queryByTestId("pulse-log-journal-btn"),
    ).not.toBeInTheDocument();
    resOnlyView.unmount();
  });
});

// ── 7. InstantThesisPulseModal 1-Click Watchlist Star Toggle (Cycle 61B) ──────

describe("InstantThesisPulseModal 1-click Watchlist Star Toggle", () => {
  it("toggles unstarred NVDA to Watchlisted optimistically via addToWatchlist, invalidates ['watchlist'], and unstars via removeFromWatchlist on second click", async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    let watchlistRows: Array<{
      id: number;
      ticker: string;
      notes: string | null;
      sector_id: string | null;
      added_at: string;
    }> = [];
    mockFetchWatchlist.mockImplementation(async () => watchlistRows);

    let resolveAdd!: () => void;
    mockAddToWatchlist.mockImplementationOnce(
      (body: { ticker: string }) =>
        new Promise((resolve) => {
          resolveAdd = () => {
            const added = {
              id: 701,
              ticker: body.ticker,
              notes: null,
              sector_id: null,
              added_at: "2026-12-21T00:00:00Z",
            };
            watchlistRows = [added];
            resolve(added);
          };
        }),
    );

    let resolveRemove!: () => void;
    mockRemoveFromWatchlist.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveRemove = () => {
            watchlistRows = [];
            resolve();
          };
        }),
    );

    const view = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <InstantThesisPulseModal
            ticker="NVDA"
            cards={[NVDA_CARD, NVDA_RISK_CARD]}
            onClose={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(mockFetchWatchlist).toHaveBeenCalledTimes(1);
    });

    const watchBtn = within(drawer).getByTestId("pulse-watchlist-btn");
    const copyBtn = within(drawer).getByTestId("instant-brief-copy");

    // Header placement right alongside Copy brief / Close controls
    expect(watchBtn.parentElement).toBe(copyBtn.parentElement);
    expect(watchBtn).toHaveAttribute("type", "button");
    expect(watchBtn).toHaveAttribute("aria-pressed", "false");
    expect(watchBtn).toHaveAttribute("data-starred", "false");
    expect(watchBtn).toHaveAttribute("title", "Add NVDA to Watchlist");
    expect(watchBtn).toHaveAttribute("aria-label", "Add NVDA to Watchlist");
    expect(watchBtn.className).toContain("al-chip-btn");
    expect(watchBtn.className).toContain("shrink-0");
    expect(watchBtn.className).toContain("whitespace-nowrap");
    expect(watchBtn.querySelector("svg")).toHaveAttribute("fill", "none");

    // 1. Click to star -> instant optimistic warm-gold fill BEFORE API resolves
    fireEvent.click(watchBtn);

    expect(mockAddToWatchlist).toHaveBeenCalledTimes(1);
    expect(mockAddToWatchlist).toHaveBeenCalledWith({ ticker: "NVDA" });
    expect(watchBtn).toHaveAttribute("aria-pressed", "true");
    expect(watchBtn).toHaveAttribute("data-starred", "true");
    expect(watchBtn).toHaveAttribute("title", "Remove NVDA from Watchlist");
    expect(watchBtn.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(watchBtn.style.color).toBe("var(--al-gold)");
    expect(watchBtn.querySelector("svg")).toHaveAttribute("fill", "currentColor");

    // Resolve add mutation -> invalidates ["watchlist"] and stays starred
    await act(async () => {
      resolveAdd();
    });
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["watchlist"] });
    });
    expect(watchBtn).toHaveAttribute("aria-pressed", "true");
    expect(watchBtn).toHaveAttribute("data-starred", "true");

    // 2. Click again to unstar -> instant optimistic clear & calls removeFromWatchlist("NVDA")
    fireEvent.click(watchBtn);

    expect(mockRemoveFromWatchlist).toHaveBeenCalledTimes(1);
    expect(mockRemoveFromWatchlist).toHaveBeenCalledWith("NVDA");
    expect(watchBtn).toHaveAttribute("aria-pressed", "false");
    expect(watchBtn).toHaveAttribute("data-starred", "false");
    expect(watchBtn).toHaveAttribute("title", "Add NVDA to Watchlist");
    expect(watchBtn.querySelector("svg")).toHaveAttribute("fill", "none");

    await act(async () => {
      resolveRemove();
    });
    await waitFor(() => {
      expect(
        invalidateSpy.mock.calls.filter(
          (call) =>
            Array.isArray(call[0]?.queryKey) &&
            call[0].queryKey.length === 1 &&
            call[0].queryKey[0] === "watchlist",
        ).length,
      ).toBeGreaterThanOrEqual(2);
    });
    expect(watchBtn).toHaveAttribute("aria-pressed", "false");
    expect(watchBtn).toHaveAttribute("data-starred", "false");

    view.unmount();
  });

  it("initializes pre-starred tickers case-insensitively from fetchWatchlist and degrades cleanly without QueryClientProvider", async () => {
    const aiaCard: SignalCard = {
      ...HK_CARD,
      id: 6102,
      ticker: "1299.HK",
      price_snapshot: [{ ticker: "1299.HK", price: 60.0, currency: "HKD" }],
      technical_snapshot: [
        {
          ticker: "1299.HK",
          current_price: 60.0,
          support_level: 55.0,
          resistance_level: 70.0,
        },
      ],
    };

    mockFetchWatchlist.mockResolvedValue([
      {
        id: 42,
        ticker: " 1299.hk ",
        notes: null,
        sector_id: "hk_fin",
        added_at: "2026-12-20T09:00:00Z",
      },
    ]);

    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="1299.HK"
        cards={[aiaCard]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const watchBtn = within(drawer).getByTestId("pulse-watchlist-btn");

    await waitFor(() => {
      expect(watchBtn).toHaveAttribute("data-starred", "true");
      expect(watchBtn).toHaveAttribute("aria-pressed", "true");
    });
    expect(watchBtn).toHaveAttribute("title", "Remove 1299.HK from Watchlist");
    expect(watchBtn.querySelector("svg")).toHaveAttribute("fill", "currentColor");
    expect(watchBtn.style.backgroundColor).toBe("var(--al-gold-container)");
    expect(watchBtn.style.color).toBe("var(--al-gold)");
    view.unmount();

    // Renders safely without an outer QueryClientProvider (fallback QueryClient)
    const standaloneView = render(
      <MarketProvider>
        <InstantThesisPulseModal
          ticker="1299.HK"
          cards={[aiaCard]}
          onClose={vi.fn()}
        />
      </MarketProvider>,
    );
    const standaloneDrawer = await screen.findByTestId("instant-brief-drawer");
    const standaloneBtn = within(standaloneDrawer).getByTestId(
      "pulse-watchlist-btn",
    );
    await waitFor(() => {
      expect(standaloneBtn).toHaveAttribute("data-starred", "true");
    });
    standaloneView.unmount();
  });

  it("rolls back optimistic watchlist state cleanly on API rejection without unhandled rejections or console errors", async () => {
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      // 1. Add rejection rolls back from starred -> unstarred
      mockFetchWatchlist.mockResolvedValue([]);
      let rejectAdd!: (err: Error) => void;
      mockAddToWatchlist.mockImplementationOnce(
        () =>
          new Promise((_, reject) => {
            rejectAdd = reject;
          }),
      );

      const addView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );
      const addDrawer = await screen.findByTestId("instant-brief-drawer");
      await waitFor(() => {
        expect(mockFetchWatchlist).toHaveBeenCalled();
      });

      const addBtn = within(addDrawer).getByTestId("pulse-watchlist-btn");
      expect(addBtn).toHaveAttribute("data-starred", "false");

      fireEvent.click(addBtn);
      expect(addBtn).toHaveAttribute("data-starred", "true");
      expect(addBtn).toHaveAttribute("aria-pressed", "true");

      await act(async () => {
        rejectAdd(new Error("Watchlist POST 500"));
      });

      await waitFor(() => {
        expect(addBtn).toHaveAttribute("data-starred", "false");
        expect(addBtn).toHaveAttribute("aria-pressed", "false");
      });
      addView.unmount();

      // 2. Remove rejection rolls back from unstarred -> starred
      mockFetchWatchlist.mockResolvedValue([
        {
          id: 99,
          ticker: "NVDA",
          notes: null,
          sector_id: null,
          added_at: "2026-12-20T00:00:00Z",
        },
      ]);
      let rejectRemove!: (err: Error) => void;
      mockRemoveFromWatchlist.mockImplementationOnce(
        () =>
          new Promise<void>((_, reject) => {
            rejectRemove = reject;
          }),
      );

      const removeView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );
      const removeDrawer = await screen.findByTestId("instant-brief-drawer");
      const removeBtn = within(removeDrawer).getByTestId("pulse-watchlist-btn");

      await waitFor(() => {
        expect(removeBtn).toHaveAttribute("data-starred", "true");
      });

      fireEvent.click(removeBtn);
      expect(removeBtn).toHaveAttribute("data-starred", "false");
      expect(removeBtn).toHaveAttribute("aria-pressed", "false");

      await act(async () => {
        rejectRemove(new Error("Watchlist DELETE 500"));
      });

      await waitFor(() => {
        expect(removeBtn).toHaveAttribute("data-starred", "true");
        expect(removeBtn).toHaveAttribute("aria-pressed", "true");
      });
      removeView.unmount();

      expect(consoleErrorSpy).not.toHaveBeenCalled();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});

// ── 8. InstantThesisPulseModal Live 1D % / Gap ±3.0% Pill (Cycle 67C) ─────────

describe("InstantThesisPulseModal live 1D % / Gap ±3.0% pre-trade pill", () => {
  const MSFT_CARD: SignalCard = {
    ...NVDA_CARD,
    id: 6701,
    ticker: "MSFT",
    one_line: "Azure AI workloads accelerate cloud operating leverage.",
    price_snapshot: [{ ticker: "MSFT", price: 432.1, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "MSFT",
        current_price: 432.1,
        sma_20: 420.0,
        sma_50: 408.0,
        support_level: 412.0,
        resistance_level: 472.0,
      },
    ],
  };

  it("buildInstantPulseMove1dPill enforces exact symmetric ±3.0% 1-decimal half-away-from-zero rounding and neutralizes -0.0 / non-finite values", () => {
    expect(buildInstantPulseMove1dPill(2.96)).toEqual({
      roundedPct: 3,
      isGap: true,
      tone: "gap",
      label: "Gap +3.0%",
      title: "Overnight gap +3.0% (>=3.0% threshold)",
    });

    expect(buildInstantPulseMove1dPill(2.95)).toEqual({
      roundedPct: 3,
      isGap: true,
      tone: "gap",
      label: "Gap +3.0%",
      title: "Overnight gap +3.0% (>=3.0% threshold)",
    });

    expect(buildInstantPulseMove1dPill(-2.95)).toEqual({
      roundedPct: -3,
      isGap: true,
      tone: "gap",
      label: "Gap -3.0%",
      title: "Overnight gap -3.0% (>=3.0% threshold)",
    });

    expect(buildInstantPulseMove1dPill(2.94)).toEqual({
      roundedPct: 2.9,
      isGap: false,
      tone: "up",
      label: "1D +2.9%",
      title: "1-day move +2.9%",
    });

    expect(buildInstantPulseMove1dPill(-2.94)).toEqual({
      roundedPct: -2.9,
      isGap: false,
      tone: "down",
      label: "1D -2.9%",
      title: "1-day move -2.9%",
    });

    expect(buildInstantPulseMove1dPill(-0.3)).toEqual({
      roundedPct: -0.3,
      isGap: false,
      tone: "down",
      label: "1D -0.3%",
      title: "1-day move -0.3%",
    });

    const zeroPill = buildInstantPulseMove1dPill(0);
    expect(zeroPill).toEqual({
      roundedPct: 0,
      isGap: false,
      tone: "flat",
      label: "1D 0.0%",
      title: "1-day move 0.0%",
    });
    expect(Object.is(zeroPill?.roundedPct, 0)).toBe(true);

    const negTinyPill = buildInstantPulseMove1dPill(-0.01);
    expect(negTinyPill).toEqual({
      roundedPct: 0,
      isGap: false,
      tone: "flat",
      label: "1D 0.0%",
      title: "1-day move 0.0%",
    });
    expect(Object.is(negTinyPill?.roundedPct, 0)).toBe(true);

    expect(buildInstantPulseMove1dPill(null)).toBeNull();
    expect(buildInstantPulseMove1dPill(undefined)).toBeNull();
    expect(buildInstantPulseMove1dPill(Number.NaN)).toBeNull();
    expect(buildInstantPulseMove1dPill(Number.POSITIVE_INFINITY)).toBeNull();
    expect(buildInstantPulseMove1dPill(Number.NEGATIVE_INFINITY)).toBeNull();
  });

  it("renders amber Gap +3.0% on MSFT and calm 1D -0.3% on 0700.HK inside instant-brief-pretrade-pills, caches per market, and renders wrapper when only pulseMove1dPill is present", async () => {
    mockFetchMarketCatalysts.mockImplementation(async (tickers: string[]) => {
      if (tickers.includes("MSFT")) {
        return {
          as_of: "2026-12-20T12:00:00Z",
          items: [
            {
              ticker: "MSFT",
              earnings_date: "2026-12-24",
              days_to_earnings: 4,
              is_earnings_estimate: false,
              eps_estimate_avg: null,
              eps_estimate_low: null,
              eps_estimate_high: null,
              revenue_estimate_avg: null,
              ex_dividend_date: null,
              dividend_date: null,
              days_to_dividend: null,
              event_risk_level: "imminent",
            },
          ],
        };
      }
      return { as_of: "2026-12-20T12:00:00Z", items: [] };
    });

    mockFetchMarketQuotes.mockImplementation(async (market: string) => {
      if (market === "hk") {
        return {
          market: { id: "hk", name: "Hong Kong", currency: "HKD" },
          scanned_at: 1766232000,
          count: 1,
          rows: [
            {
              ticker: "0700.HK",
              sectors: ["hk_tech"],
              price: 520.0,
              change_1d_pct: -0.3,
              change_1w_pct: 1.1,
              volume: 14000000,
              error: null,
            },
          ],
        };
      }
      return {
        market: { id: "us", name: "United States", currency: "USD" },
        scanned_at: 1766232000,
        count: 3,
        rows: [
          {
            ticker: "MSFT",
            sectors: ["us_technology"],
            price: 432.1,
            change_1d_pct: 2.96,
            change_1w_pct: 4.1,
            volume: 21000000,
            error: null,
          },
          {
            ticker: "NVDA",
            sectors: ["us_technology"],
            price: 196.4,
            change_1d_pct: 1.4,
            change_1w_pct: 2.2,
            volume: 42000000,
            error: null,
          },
          {
            ticker: "AMD",
            sectors: ["us_technology"],
            price: 158.0,
            change_1d_pct: -0.01,
            change_1w_pct: 0.2,
            volume: 19000000,
            error: null,
          },
        ],
      };
    });

    // 1. MSFT (+2.96% -> amber Gap +3.0%) inside instant-brief-pretrade-pills beside catalyst & min-ticket pills
    const msftView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="MSFT"
        cards={[MSFT_CARD]}
        onClose={vi.fn()}
      />,
    );

    const msftDrawer = await screen.findByTestId("instant-brief-drawer");
    const pretradeStrip = within(msftDrawer).getByTestId(
      "instant-brief-pretrade-pills",
    );
    const msftPill = await within(pretradeStrip).findByTestId(
      "pulse-move-1d-pill",
    );
    const catalystPill = await within(pretradeStrip).findByTestId(
      "pulse-catalyst-pill",
    );
    const minTicketPill = within(pretradeStrip).getByTestId(
      "pulse-min-ticket-pill",
    );

    expect(msftPill.parentElement).toBe(pretradeStrip);
    expect(catalystPill.parentElement).toBe(pretradeStrip);
    expect(minTicketPill.parentElement).toBe(pretradeStrip);
    expect(msftPill).toHaveTextContent("Gap +3.0%");
    expect(msftPill).toHaveAttribute("data-gap", "true");
    expect(msftPill).toHaveAttribute("data-move-tone", "gap");
    expect(msftPill).toHaveAttribute(
      "title",
      "Overnight gap +3.0% (>=3.0% threshold)",
    );
    expect(msftPill.className).toContain("border-amber-300");
    expect(msftPill.className).toContain("bg-amber-50");
    expect(msftPill.className).toContain("text-amber-800");
    expect(msftPill.className).toContain("dark:border-amber-700");
    expect(msftPill.className).toContain("dark:bg-[#241d0c]");
    expect(msftPill.className).toContain("dark:text-amber-200");
    expect(msftPill.className).toContain("min-w-0");
    expect(msftPill.className).toContain("max-w-full");
    expect(msftPill.className).toContain("shrink-0");
    expect(msftPill.className).toContain("whitespace-nowrap");
    expect(msftPill.className).toContain("tabular-nums");
    expect(mockFetchMarketQuotes).toHaveBeenCalledTimes(1);
    expect(mockFetchMarketQuotes).toHaveBeenNthCalledWith(1, "us");
    msftView.unmount();

    // 2. NVDA (+1.4% -> calm 1D +1.4% emerald text) reuses cached "us" quote board with 0 extra fetches
    const nvdaView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );
    const nvdaDrawer = await screen.findByTestId("instant-brief-drawer");
    const nvdaPill = within(nvdaDrawer).getByTestId("pulse-move-1d-pill");
    expect(nvdaPill).toHaveTextContent("1D +1.4%");
    expect(nvdaPill).toHaveAttribute("data-gap", "false");
    expect(nvdaPill).toHaveAttribute("data-move-tone", "up");
    expect(nvdaPill.className).toContain("border-[var(--al-outline)]");
    expect(nvdaPill.className).toContain("bg-[var(--al-surface-card)]");
    expect(nvdaPill.style.color).toBe("var(--al-green-fg)");
    expect(mockFetchMarketQuotes).toHaveBeenCalledTimes(1);
    nvdaView.unmount();

    // 3. AMD (-0.01% -> calm 1D 0.0% muted text) renders pretrade wrapper even when ONLY pulseMove1dPill is present
    const amdBareCard: SignalCard = {
      ...NVDA_CARD,
      id: 6702,
      ticker: "AMD",
      key_risk: "Margin pressure.",
      numerical_claims: [],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    };
    mockFetchSignalCard.mockResolvedValueOnce(null);

    const amdView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="AMD"
        cards={[amdBareCard]}
        onClose={vi.fn()}
      />,
    );
    const amdDrawer = await screen.findByTestId("instant-brief-drawer");
    const amdStrip = within(amdDrawer).getByTestId("instant-brief-pretrade-pills");
    const amdPill = within(amdStrip).getByTestId("pulse-move-1d-pill");
    expect(amdPill).toHaveTextContent("1D 0.0%");
    expect(amdPill).toHaveAttribute("data-gap", "false");
    expect(amdPill).toHaveAttribute("data-move-tone", "flat");
    expect(amdPill.style.color).toBe("var(--al-on-surface-muted)");
    expect(
      within(amdStrip).queryByTestId("pulse-catalyst-pill"),
    ).not.toBeInTheDocument();
    expect(
      within(amdStrip).queryByTestId("pulse-min-ticket-pill"),
    ).not.toBeInTheDocument();
    expect(mockFetchMarketQuotes).toHaveBeenCalledTimes(1);
    amdView.unmount();

    // 4. HKEX 0700.HK (-0.3% -> calm 1D -0.3% crimson text) fetches "hk" separately and caches it
    const hkView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );
    const hkDrawer = await screen.findByTestId("instant-brief-drawer");
    const hkStrip = within(hkDrawer).getByTestId("instant-brief-pretrade-pills");
    const hkPill = await within(hkStrip).findByTestId("pulse-move-1d-pill");
    expect(hkPill).toHaveTextContent("1D -0.3%");
    expect(hkPill).toHaveAttribute("data-gap", "false");
    expect(hkPill).toHaveAttribute("data-move-tone", "down");
    expect(hkPill.className).toContain("border-[var(--al-outline)]");
    expect(hkPill.className).toContain("bg-[var(--al-surface-card)]");
    expect(hkPill.style.color).toBe("var(--al-red-fg)");
    expect(within(hkStrip).getByTestId("pulse-min-ticket-pill")).toBeInTheDocument();
    expect(mockFetchMarketQuotes).toHaveBeenCalledTimes(2);
    expect(mockFetchMarketQuotes).toHaveBeenNthCalledWith(2, "hk");
    hkView.unmount();

    // Remounting 0700.HK hits the 2-minute "hk" cache with 0 extra fetches
    const hkCachedView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );
    const hkCachedPill = within(
      await screen.findByTestId("instant-brief-drawer"),
    ).getByTestId("pulse-move-1d-pill");
    expect(hkCachedPill).toHaveTextContent("1D -0.3%");
    expect(mockFetchMarketQuotes).toHaveBeenCalledTimes(2);
    hkCachedView.unmount();
  });

  it("falls back to newest coherent card price_snapshot only when live quote board lacks ticker, and omits cleanly without errors when quote API rejects", async () => {
    const olderPltrCard: SignalCard = {
      ...NVDA_CARD,
      id: 6710,
      ticker: "PLTR",
      agent_id: 1,
      created_at: "2026-06-10T10:00:00Z",
      price_snapshot: [
        { ticker: "PLTR", price: 40.0, currency: "USD", change_1d_pct: 0.4 },
      ],
    };
    const newerPltrCard: SignalCard = {
      ...NVDA_CARD,
      id: 6711,
      ticker: "PLTR",
      agent_id: 2,
      created_at: "2026-06-15T10:00:00Z",
      price_snapshot: [
        { ticker: "PLTR", price: 42.5, currency: "USD", change_1d_pct: -2.95 },
      ],
    };
    const msftWithStaleSnapshot: SignalCard = {
      ...MSFT_CARD,
      id: 6712,
      price_snapshot: [
        { ticker: "MSFT", price: 410.0, currency: "USD", change_1d_pct: 0.5 },
      ],
    };

    mockFetchMarketQuotes.mockResolvedValue({
      market: { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1766232000,
      count: 1,
      rows: [
        {
          ticker: "MSFT",
          sectors: ["us_technology"],
          price: 432.1,
          change_1d_pct: 2.96,
          change_1w_pct: 4.1,
          volume: 21000000,
          error: null,
        },
      ],
    });

    // 1. Non-universe ticker PLTR falls back to newest coherent card snapshot (-2.95% -> Gap -3.0%)
    const pltrView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="PLTR"
        cards={[olderPltrCard, newerPltrCard]}
        onClose={vi.fn()}
      />,
    );
    const pltrDrawer = await screen.findByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(mockFetchMarketQuotes).toHaveBeenCalledWith("us");
    });
    const pltrPill = within(pltrDrawer).getByTestId("pulse-move-1d-pill");
    expect(pltrPill).toHaveTextContent("Gap -3.0%");
    expect(pltrPill).toHaveAttribute("data-gap", "true");
    expect(pltrPill).toHaveAttribute("data-move-tone", "gap");
    pltrView.unmount();

    // 2. Universe ticker MSFT prefers live quote (+2.96% -> Gap +3.0%) over stale card snapshot (0.5%)
    const msftView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="MSFT"
        cards={[msftWithStaleSnapshot]}
        onClose={vi.fn()}
      />,
    );
    const msftDrawer = await screen.findByTestId("instant-brief-drawer");
    const msftLivePill = within(msftDrawer).getByTestId("pulse-move-1d-pill");
    expect(msftLivePill).toHaveTextContent("Gap +3.0%");
    expect(msftLivePill).toHaveAttribute("data-gap", "true");
    msftView.unmount();

    // 3. Clearing cache + rejecting fetchMarketQuotes omits pulse-move-1d-pill cleanly with zero console errors
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      clearInstantPulseQuoteCache();
      mockFetchMarketQuotes.mockClear();
      mockFetchMarketQuotes.mockRejectedValueOnce(
        new Error("Market quotes endpoint offline"),
      );

      const rejectView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="MSFT"
          cards={[MSFT_CARD]}
          onClose={vi.fn()}
        />,
      );
      const rejectDrawer = await screen.findByTestId("instant-brief-drawer");
      await waitFor(() => {
        expect(mockFetchMarketQuotes).toHaveBeenCalledWith("us");
      });
      expect(
        within(rejectDrawer).getByTestId("pulse-min-ticket-pill"),
      ).toHaveTextContent("1 share: $432.10");
      expect(
        within(rejectDrawer).queryByTestId("pulse-move-1d-pill"),
      ).not.toBeInTheDocument();
      expect(consoleErrorSpy).not.toHaveBeenCalled();
      rejectView.unmount();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});

// ── 9. InstantThesisPulseModal 1-Click Buy Check Integration (Cycle 69C) ──────

describe("InstantThesisPulseModal 1-click Buy Check modal integration", () => {
  it("opens buy-reality-check-modal hydrated with coherent drawer levels + earnings catalyst, and Escape closes ONLY buy-reality-check-modal first while keeping instant-brief-drawer open", async () => {
    const extendedNvdaCard: SignalCard = {
      ...NVDA_CARD,
      id: 6901,
      ticker: "NVDA",
      signal: "BULLISH",
      confidence: 0.86,
      price_snapshot: [{ ticker: "NVDA", price: 150.0, currency: "USD" }],
      technical_snapshot: [
        {
          ticker: "NVDA",
          current_price: 150.0,
          sma_20: 139.31,
          sma_50: 130.0,
          support_level: 130.0,
          resistance_level: 178.0,
        },
      ],
    };

    mockFetchMarketCatalysts.mockResolvedValueOnce({
      as_of: "2026-12-20T12:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-12-24",
          days_to_earnings: 4,
          is_earnings_estimate: false,
          eps_estimate_avg: 0.89,
          eps_estimate_low: 0.84,
          eps_estimate_high: 0.94,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });

    const onClose = vi.fn();
    const onNavigateTicker = vi.fn();

    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[extendedNvdaCard]}
        tickerQueue={["NVDA", "0700.HK"]}
        onNavigateTicker={onNavigateTicker}
        onClose={onClose}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    // Wait for live earnings catalyst to hydrate before launching Buy Check
    await within(drawer).findByTestId("pulse-catalyst-pill");

    const buyCheckBtn = within(drawer).getByTestId("pulse-buy-check-btn");
    const armBtn = within(drawer).getByTestId("pulse-arm-alerts-btn");
    const logBtn = within(drawer).getByTestId("pulse-log-journal-btn");

    expect(buyCheckBtn.parentElement).toBe(armBtn.parentElement);
    expect(buyCheckBtn.parentElement).toBe(logBtn.parentElement);
    expect(buyCheckBtn).toHaveTextContent("Buy Check");
    expect(buyCheckBtn.className).toContain("al-chip-btn");
    expect(buyCheckBtn.className).toContain("min-w-0");
    expect(buyCheckBtn.className).toContain("max-w-full");
    expect(buyCheckBtn.className).toContain("shrink-0");
    expect(buyCheckBtn.className).toContain("whitespace-nowrap");

    // Click Buy Check -> opens BuyRealityCheckModal hydrated with coherent drawer levels + catalyst
    fireEvent.click(buyCheckBtn);

    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(modal).toBeInTheDocument();
    expect(within(modal).getByTestId("buy-check-verdict")).toHaveAttribute(
      "data-verdict",
      "DO_NOT_CHASE",
    );
    expect(within(modal).getByTestId("buy-check-pullback-strip")).toHaveTextContent(
      "Spot $150.00",
    );
    expect(within(modal).getByTestId("buy-check-pullback-strip")).toHaveTextContent(
      "Limit $139.31",
    );
    expect(within(modal).getByTestId("buy-check-pullback-strip")).toHaveTextContent(
      "Stop $130.00 · Target $178.00",
    );
    expect(within(modal).getByTestId("buy-check-row-chase")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(within(modal).getByTestId("buy-check-row-rr")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(within(modal).getByTestId("buy-check-row-event")).toHaveAttribute(
      "data-status",
      "fail",
    );
    expect(within(modal).getByTestId("buy-check-row-event")).toHaveTextContent(
      "Earnings in 4d — binary gap trap",
    );
    expect(within(modal).getByTestId("buy-check-row-desk")).toHaveTextContent(
      "BULLISH · 86% ev",
    );

    // ArrowRight while BuyRealityCheckModal is on top must NOT step the underlying drawer
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(onNavigateTicker).not.toHaveBeenCalled();

    // First Escape closes ONLY buy-reality-check-modal while keeping instant-brief-drawer open
    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("instant-brief-drawer")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();

    // Second Escape closes the underlying instant-brief-drawer cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    view.unmount();

    // Omits pulse-buy-check-btn cleanly when priceLevels?.spot is absent
    const bareCard: SignalCard = {
      ...HK_CARD,
      id: 6902,
      ticker: "0700.HK",
      key_risk: "Macro slowdown.",
      numerical_claims: [],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    };
    mockFetchSignalCard.mockResolvedValueOnce(null);

    const bareView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[bareCard]}
        onClose={vi.fn()}
      />,
    );
    const bareDrawer = await screen.findByTestId("instant-brief-drawer");
    await waitFor(() => {
      expect(mockFetchSignalCard).toHaveBeenCalledWith(6902);
    });
    expect(
      within(bareDrawer).queryByTestId("pulse-buy-check-btn"),
    ).not.toBeInTheDocument();
    bareView.unmount();
  });
});

// ── 10. InstantThesisPulseModal Next Unreviewed Queue Accelerator (Cycle 108B) ──

describe("InstantThesisPulseModal Next Unreviewed queue accelerator & hotkey U", () => {
  const MSFT_QUEUE_CARD: SignalCard = {
    ...NVDA_CARD,
    id: 10801,
    ticker: "MSFT",
    one_line: "Azure AI capacity expansion drives durable cloud backlog.",
    price_snapshot: [{ ticker: "MSFT", price: 432.1, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "MSFT",
        current_price: 432.1,
        sma_20: 420.0,
        sma_50: 408.0,
        support_level: 410.0,
        resistance_level: 470.0,
      },
    ],
  };

  const LLY_QUEUE_CARD: SignalCard = {
    ...NVDA_CARD,
    id: 10802,
    ticker: "LLY",
    one_line: "GLP-1 supply ramp sustains margin leadership.",
    price_snapshot: [{ ticker: "LLY", price: 890.0, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "LLY",
        current_price: 890.0,
        sma_20: 870.0,
        sma_50: 840.0,
        support_level: 835.0,
        resistance_level: 980.0,
      },
    ],
  };

  it("findNextUnreviewedTicker normalizes symbols, wraps around skipping reviewed stocks, and returns null when all or only current remain", () => {
    // Wrap-around skipping reviewed tail & reviewed head
    expect(
      findNextUnreviewedTicker(
        [" nvda ", "0700.hk", "MSFT", "LLY", "NVDA"],
        " msft ",
        new Set([" lly", "nvda "]),
      ),
    ).toEqual({
      nextTicker: "0700.HK",
      remainingUnreviewedCount: 2,
    });

    // Forward skip over reviewed neighbor
    expect(
      findNextUnreviewedTicker(
        ["NVDA", "0700.HK", "MSFT"],
        "NVDA",
        new Set(["0700.HK"]),
      ),
    ).toEqual({
      nextTicker: "MSFT",
      remainingUnreviewedCount: 2,
    });

    // Only current ticker remains unreviewed -> nextTicker null, count 1
    expect(
      findNextUnreviewedTicker(
        ["NVDA", "0700.HK", "MSFT"],
        "NVDA",
        new Set(["0700.HK", "MSFT"]),
      ),
    ).toEqual({
      nextTicker: null,
      remainingUnreviewedCount: 1,
    });

    // All tickers reviewed -> nextTicker null, count 0
    expect(
      findNextUnreviewedTicker(
        ["NVDA", "0700.HK", "MSFT"],
        "0700.HK",
        new Set(["nvda", "0700.hk", "msft"]),
      ),
    ).toEqual({
      nextTicker: null,
      remainingUnreviewedCount: 0,
    });

    // Undefined reviewed set -> full count & immediate next ticker
    expect(
      findNextUnreviewedTicker(["NVDA", "0700.HK"], "NVDA", undefined),
    ).toEqual({
      nextTicker: "0700.HK",
      remainingUnreviewedCount: 2,
    });

    // Empty queue -> null & 0
    expect(findNextUnreviewedTicker([], "NVDA", undefined)).toEqual({
      nextTicker: null,
      remainingUnreviewedCount: 0,
    });
  });

  it("clicks Next Unreviewed -> marks current reviewed, plays tick, jumps circularly past reviewed tickers, and avoids unmarking already-reviewed current ticker", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onToggleReviewed = vi.fn();
    const onNavigateTicker = vi.fn();
    const allCards = [NVDA_CARD, HK_CARD, MSFT_QUEUE_CARD, LLY_QUEUE_CARD];

    try {
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const wrap = (ui: React.ReactElement) => (
        <QueryClientProvider client={qc}>
          <MarketProvider>{ui}</MarketProvider>
        </QueryClientProvider>
      );

      const { rerender } = render(
        wrap(
          <InstantThesisPulseModal
            ticker="MSFT"
            cards={allCards}
            tickerQueue={["NVDA", "0700.HK", "MSFT", "LLY"]}
            reviewedTickers={new Set(["LLY"])}
            onToggleReviewed={onToggleReviewed}
            onNavigateTicker={onNavigateTicker}
            onClose={vi.fn()}
          />,
        ),
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      expect(drawer.className).not.toContain("al-glass");
      expect(drawer.innerHTML).not.toContain("al-glass");

      const remainingPill = within(drawer).getByTestId("pulse-unreviewed-count");
      expect(remainingPill).toHaveTextContent("3 unreviewed");
      expect(remainingPill.className).toContain("font-mono");

      const nextBtn = within(drawer).getByTestId("pulse-next-unreviewed-btn");
      expect(nextBtn).toHaveTextContent("Next Unreviewed →");
      expect(nextBtn.className).toContain("print:hidden");
      expect(nextBtn.className).toContain("border-[var(--al-gold)]");
      expect(nextBtn.className).toContain("bg-[#fef9eb]");
      expect(nextBtn.className).toContain("text-[#7c5a00]");
      expect(nextBtn.className).toContain("hover:bg-[#fdf3d7]");
      expect(nextBtn.className).toContain("dark:bg-[#241d0c]");
      expect(nextBtn.className).toContain("dark:text-[#f5d57a]");
      expect(nextBtn.className).toContain("dark:hover:bg-[#2e2510]");
      expect(nextBtn.className).not.toContain("al-chip-btn");
      expect(nextBtn.className).not.toContain("al-glass");

      // Click Next Unreviewed on unreviewed MSFT -> marks MSFT reviewed, plays tick, wraps around LLY to NVDA
      fireEvent.click(nextBtn);
      expect(onToggleReviewed).toHaveBeenCalledTimes(1);
      expect(onToggleReviewed).toHaveBeenCalledWith("MSFT");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onNavigateTicker).toHaveBeenCalledTimes(1);
      expect(onNavigateTicker).toHaveBeenCalledWith("NVDA");

      // When current ticker is ALREADY reviewed, clicking Next Unreviewed must NOT call onToggleReviewed again
      onToggleReviewed.mockClear();
      onNavigateTicker.mockClear();
      soundSpy.mockClear();

      rerender(
        wrap(
          <InstantThesisPulseModal
            ticker="LLY"
            cards={allCards}
            tickerQueue={["NVDA", "0700.HK", "MSFT", "LLY"]}
            reviewedTickers={new Set(["LLY", "MSFT"])}
            onToggleReviewed={onToggleReviewed}
            onNavigateTicker={onNavigateTicker}
            onClose={vi.fn()}
          />,
        ),
      );

      expect(within(drawer).getByTestId("pulse-unreviewed-count")).toHaveTextContent(
        "2 unreviewed",
      );
      fireEvent.click(within(drawer).getByTestId("pulse-next-unreviewed-btn"));
      expect(onToggleReviewed).not.toHaveBeenCalled();
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onNavigateTicker).toHaveBeenCalledTimes(1);
      expect(onNavigateTicker).toHaveBeenCalledWith("NVDA");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("supports keyboard U shortcut while isolating pulse-note-input typing, modifiers, and open BuyRealityCheckModal", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onToggleReviewed = vi.fn();
    const onNavigateTicker = vi.fn();
    const allCards = [NVDA_CARD, HK_CARD, MSFT_QUEUE_CARD];

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={allCards}
          tickerQueue={["NVDA", "0700.HK", "MSFT"]}
          reviewedTickers={new Set(["0700.HK"])}
          onToggleReviewed={onToggleReviewed}
          onNavigateTicker={onNavigateTicker}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");

      // 1. Focus inline private note input -> typing u / U (even dispatched on document) must NOT trigger navigation
      fireEvent.click(within(drawer).getByTestId("pulse-note-toggle"));
      const noteInput = within(drawer).getByTestId("pulse-note-input");
      noteInput.focus();

      fireEvent.keyDown(noteInput, { key: "u" });
      fireEvent.keyDown(noteInput, { key: "U" });
      fireEvent.keyDown(document, { key: "u" });
      fireEvent.keyDown(document, { key: "U" });

      expect(onToggleReviewed).not.toHaveBeenCalled();
      expect(onNavigateTicker).not.toHaveBeenCalled();

      // Close note editor via Escape (returns focus out of input)
      fireEvent.keyDown(noteInput, { key: "Escape" });
      expect(
        within(drawer).queryByTestId("pulse-note-editor"),
      ).not.toBeInTheDocument();

      // 2. Modifier keys (Ctrl+U / Meta+U / Alt+U) must be ignored
      fireEvent.keyDown(document, { key: "u", ctrlKey: true });
      fireEvent.keyDown(document, { key: "U", metaKey: true });
      fireEvent.keyDown(document, { key: "u", altKey: true });
      expect(onToggleReviewed).not.toHaveBeenCalled();
      expect(onNavigateTicker).not.toHaveBeenCalled();

      // 3. When nested BuyRealityCheckModal is open, U shortcut must pause completely
      fireEvent.click(within(drawer).getByTestId("pulse-buy-check-btn"));
      expect(
        await screen.findByTestId("buy-reality-check-modal"),
      ).toBeInTheDocument();
      fireEvent.keyDown(document, { key: "u" });
      fireEvent.keyDown(document, { key: "U" });
      expect(onToggleReviewed).not.toHaveBeenCalled();
      expect(onNavigateTicker).not.toHaveBeenCalled();

      // Close nested BuyRealityCheckModal with Escape
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() => {
        expect(
          screen.queryByTestId("buy-reality-check-modal"),
        ).not.toBeInTheDocument();
      });

      // 4. Plain keyboard U marks NVDA reviewed, plays tick, and jumps past reviewed 0700.HK -> MSFT
      soundSpy.mockClear();
      fireEvent.keyDown(document, { key: "u" });
      expect(onToggleReviewed).toHaveBeenCalledTimes(1);
      expect(onToggleReviewed).toHaveBeenCalledWith("NVDA");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onNavigateTicker).toHaveBeenCalledTimes(1);
      expect(onNavigateTicker).toHaveBeenCalledWith("MSFT");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders emerald 'All N triaged' completion badge and hides Next Unreviewed button when 0 unreviewed remain", async () => {
    const allCards = [NVDA_CARD, HK_CARD, MSFT_QUEUE_CARD];
    const onNavigateTicker = vi.fn();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrap = (ui: React.ReactElement) => (
      <QueryClientProvider client={qc}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(
      wrap(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={allCards}
          tickerQueue={["NVDA", "0700.HK", "MSFT"]}
          reviewedTickers={new Set(["NVDA", "0700.HK", "MSFT"])}
          onToggleReviewed={vi.fn()}
          onNavigateTicker={onNavigateTicker}
          onClose={vi.fn()}
        />,
      ),
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const pill = within(drawer).getByTestId("pulse-unreviewed-count");
    expect(pill).toHaveTextContent("All 3 triaged");
    expect(pill).toHaveAttribute("data-remaining", "0");
    expect(pill).toHaveAttribute("data-complete", "true");
    expect(pill.className).toContain("font-mono");
    expect(pill.className).toContain("text-emerald-800");
    expect(pill.className).toContain("border-emerald-300");
    expect(pill.className).toContain("bg-emerald-50");
    expect(pill.className).toContain("dark:border-emerald-700");
    expect(pill.className).toContain("dark:bg-[#0f2922]");
    expect(pill.className).toContain("dark:text-emerald-200");
    expect(pill.innerHTML).not.toContain("✓");
    expect(
      within(drawer).queryByTestId("pulse-next-unreviewed-btn"),
    ).not.toBeInTheDocument();

    // Pressing U when all tickers are triaged is a safe no-op
    fireEvent.keyDown(document, { key: "U" });
    expect(onNavigateTicker).not.toHaveBeenCalled();

    // When only the current ticker is unreviewed, shows "1 unreviewed" and hides Next Unreviewed button
    rerender(
      wrap(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={allCards}
          tickerQueue={["NVDA", "0700.HK", "MSFT"]}
          reviewedTickers={new Set(["0700.HK", "MSFT"])}
          onToggleReviewed={vi.fn()}
          onNavigateTicker={onNavigateTicker}
          onClose={vi.fn()}
        />,
      ),
    );

    expect(within(drawer).getByTestId("pulse-unreviewed-count")).toHaveTextContent(
      "1 unreviewed",
    );
    expect(
      within(drawer).queryByTestId("pulse-next-unreviewed-btn"),
    ).not.toBeInTheDocument();
  });

  it("stays 100% uncluttered on single-ticker launches or when onNavigateTicker is absent, and works cleanly without onToggleReviewed", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      // 1. Single-ticker launch (no tickerQueue)
      const singleView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );
      const singleDrawer = await screen.findByTestId("instant-brief-drawer");
      expect(
        within(singleDrawer).queryByTestId("pulse-unreviewed-count"),
      ).not.toBeInTheDocument();
      expect(
        within(singleDrawer).queryByTestId("pulse-next-unreviewed-btn"),
      ).not.toBeInTheDocument();
      singleView.unmount();

      // 2. Queue length 1
      const lenOneView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          tickerQueue={["NVDA"]}
          onNavigateTicker={vi.fn()}
          onClose={vi.fn()}
        />,
      );
      const lenOneDrawer = await screen.findByTestId("instant-brief-drawer");
      expect(
        within(lenOneDrawer).queryByTestId("pulse-unreviewed-count"),
      ).not.toBeInTheDocument();
      expect(
        within(lenOneDrawer).queryByTestId("pulse-next-unreviewed-btn"),
      ).not.toBeInTheDocument();
      lenOneView.unmount();

      // 3. Multi-ticker queue WITHOUT onNavigateTicker
      const noNavView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD, HK_CARD]}
          tickerQueue={["NVDA", "0700.HK"]}
          onClose={vi.fn()}
        />,
      );
      const noNavDrawer = await screen.findByTestId("instant-brief-drawer");
      expect(
        within(noNavDrawer).queryByTestId("pulse-unreviewed-count"),
      ).not.toBeInTheDocument();
      expect(
        within(noNavDrawer).queryByTestId("pulse-next-unreviewed-btn"),
      ).not.toBeInTheDocument();
      noNavView.unmount();

      // 4. Multi-ticker queue with onNavigateTicker but WITHOUT onToggleReviewed -> still jumps & plays tick
      const onNavigateTicker = vi.fn();
      const noToggleView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD, HK_CARD]}
          tickerQueue={["NVDA", "0700.HK"]}
          onNavigateTicker={onNavigateTicker}
          onClose={vi.fn()}
        />,
      );
      const noToggleDrawer = await screen.findByTestId("instant-brief-drawer");
      expect(
        within(noToggleDrawer).getByTestId("pulse-unreviewed-count"),
      ).toHaveTextContent("2 unreviewed");
      fireEvent.click(
        within(noToggleDrawer).getByTestId("pulse-next-unreviewed-btn"),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onNavigateTicker).toHaveBeenCalledWith("0700.HK");
      expect(noToggleDrawer.innerHTML).not.toContain("al-glass");
      noToggleView.unmount();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("completes a full end-to-end 3-stock commute blitz with Next Unreviewed + U from 3 unreviewed down to All 3 triaged with zero .al-glass and mobile-safe flex-wrap classes", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const allCards = [NVDA_CARD, HK_CARD, MSFT_QUEUE_CARD];

    function StatefulBlitzHarness() {
      const [activeTicker, setActiveTicker] = React.useState<string>("NVDA");
      const [reviewed, setReviewed] = React.useState<Set<string>>(
        () => new Set(),
      );
      const toggleReviewed = React.useCallback((sym: string) => {
        setReviewed((prev) => {
          const next = new Set(prev);
          if (next.has(sym)) next.delete(sym);
          else next.add(sym);
          return next;
        });
      }, []);

      return (
        <InstantThesisPulseModal
          ticker={activeTicker}
          cards={allCards}
          tickerQueue={["NVDA", "0700.HK", "MSFT"]}
          reviewedTickers={reviewed}
          onToggleReviewed={toggleReviewed}
          onNavigateTicker={setActiveTicker}
          onClose={vi.fn()}
        />
      );
    }

    try {
      renderWithQuery(<StatefulBlitzHarness />);
      const drawer = await screen.findByTestId("instant-brief-drawer");
      expect(drawer.innerHTML).not.toContain("al-glass");
      expect(drawer.className).toContain("overflow-x-hidden");

      // Step 1: NVDA (3 unreviewed) -> click Next Unreviewed -> marks NVDA, jumps to 0700.HK (2 unreviewed)
      expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
      expect(within(drawer).getByTestId("pulse-unreviewed-count")).toHaveTextContent(
        "3 unreviewed",
      );
      const acceleratorRow = within(drawer).getByTestId("pulse-next-unreviewed-btn")
        .parentElement as HTMLElement;
      expect(acceleratorRow.className).toContain("flex-wrap");
      expect(acceleratorRow.className).toContain("min-w-0");
      expect(acceleratorRow.className).toContain("max-w-full");

      fireEvent.click(within(drawer).getByTestId("pulse-next-unreviewed-btn"));
      expect(within(drawer).getByRole("heading", { name: "0700.HK" })).toBeInTheDocument();
      expect(within(drawer).getByTestId("pulse-unreviewed-count")).toHaveTextContent(
        "2 unreviewed",
      );

      // Step 2: 0700.HK -> press U -> marks 0700.HK, jumps to MSFT (1 unreviewed, no other unreviewed left)
      fireEvent.keyDown(document, { key: "U" });
      expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
      expect(within(drawer).getByTestId("pulse-unreviewed-count")).toHaveTextContent(
        "1 unreviewed",
      );
      expect(
        within(drawer).queryByTestId("pulse-next-unreviewed-btn"),
      ).not.toBeInTheDocument();

      // Step 3: Mark final stock MSFT reviewed -> flips to emerald All 3 triaged
      fireEvent.click(within(drawer).getByTestId("instant-brief-mark-reviewed"));
      const donePill = within(drawer).getByTestId("pulse-unreviewed-count");
      expect(donePill).toHaveTextContent("All 3 triaged");
      expect(donePill).toHaveAttribute("data-complete", "true");
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });
});

// ── 11. InstantThesisPulseModal P (Pin) & B (Buy Check) Accelerators (Cycle 130B) ──

describe("InstantThesisPulseModal P (Pin) & B (Buy Check) keyboard accelerators & desktop keycap hints", () => {
  it("toggles pinned-tickers-store for active US ticker NVDA on p / P, updates pulse-pin-btn aria-pressed & tooltip, prevents default, and fires tick audio", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD, NVDA_RISK_CARD]}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("title", "Pin NVDA to Stalk (P)");
      expect(isTickerPinned("NVDA")).toBe(false);

      // Lowercase 'p' pins NVDA
      const pinEvent = new KeyboardEvent("keydown", {
        key: "p",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.dispatchEvent(pinEvent);
      });
      expect(pinEvent.defaultPrevented).toBe(true);
      expect(isTickerPinned("NVDA")).toBe(true);
      expect(readPinnedTickers()).toEqual(["NVDA"]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveTextContent("Pinned");
      expect(pinBtn).toHaveAttribute("title", "Unpin NVDA from Stalk (P)");
      expect(soundSpy).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Uppercase 'P' unpins NVDA
      const unpinEvent = new KeyboardEvent("keydown", {
        key: "P",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.dispatchEvent(unpinEvent);
      });
      expect(unpinEvent.defaultPrevented).toBe(true);
      expect(isTickerPinned("NVDA")).toBe(false);
      expect(readPinnedTickers()).toEqual([]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveTextContent("Pin");
      expect(pinBtn).toHaveAttribute("title", "Pin NVDA to Stalk (P)");
      expect(soundSpy).toHaveBeenCalledTimes(2);
      expect(soundSpy).toHaveBeenLastCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("toggles pinned-tickers-store cleanly for active HKEX ticker 0700.HK on p / P and fires tick audio", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="0700.HK"
          cards={[HK_CARD]}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(pinBtn).toHaveAttribute("title", "Pin 0700.HK to Stalk (P)");

      fireEvent.keyDown(document, { key: "P" });
      expect(isTickerPinned("0700.HK")).toBe(true);
      expect(readPinnedTickers()).toEqual(["0700.HK"]);
      expect(pinBtn).toHaveAttribute("aria-pressed", "true");
      expect(pinBtn).toHaveAttribute("title", "Unpin 0700.HK from Stalk (P)");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      soundSpy.mockClear();
      fireEvent.keyDown(document, { key: "p" });
      expect(isTickerPinned("0700.HK")).toBe(false);
      expect(pinBtn).toHaveAttribute("aria-pressed", "false");
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("opens BuyRealityCheckModal on b / B when spot is available, prevents default, and fires tick audio for both US & HKEX", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const nvdaView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );

      await screen.findByTestId("instant-brief-drawer");
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();

      // Lowercase 'b' opens BuyRealityCheckModal for US ticker NVDA
      const openEvent = new KeyboardEvent("keydown", {
        key: "b",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.dispatchEvent(openEvent);
      });
      expect(openEvent.defaultPrevented).toBe(true);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const nvdaModal = await screen.findByTestId("buy-reality-check-modal");
      expect(nvdaModal).toBeInTheDocument();
      expect(
        within(nvdaModal).getByTestId("buy-check-pullback-strip"),
      ).toHaveTextContent("Spot $196.40");
      nvdaView.unmount();

      // Uppercase 'B' opens BuyRealityCheckModal for HKEX ticker 0700.HK
      soundSpy.mockClear();
      const hkView = renderWithQuery(
        <InstantThesisPulseModal
          ticker="0700.HK"
          cards={[HK_CARD]}
          onClose={vi.fn()}
        />,
      );

      await screen.findByTestId("instant-brief-drawer");
      fireEvent.keyDown(document, { key: "B" });
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const hkModal = await screen.findByTestId("buy-reality-check-modal");
      expect(hkModal).toBeInTheDocument();
      expect(
        within(hkModal).getByTestId("buy-check-pullback-strip"),
      ).toHaveTextContent("Spot HK$520.00");
      hkView.unmount();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("safely no-ops on b / B when spot is missing (null) without opening BuyRealityCheckModal or firing audio", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const bareCard: SignalCard = {
      ...HK_CARD,
      id: 13001,
      ticker: "0700.HK",
      key_risk: "Regulatory overhang.",
      numerical_claims: [],
      price_snapshot: undefined,
      technical_snapshot: undefined,
    };
    mockFetchSignalCard.mockResolvedValueOnce(null);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="0700.HK"
          cards={[bareCard]}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      await waitFor(() => {
        expect(mockFetchSignalCard).toHaveBeenCalledWith(13001);
      });
      expect(
        within(drawer).queryByTestId("pulse-buy-check-btn"),
      ).not.toBeInTheDocument();

      const lowerEvent = new KeyboardEvent("keydown", {
        key: "b",
        bubbles: true,
        cancelable: true,
      });
      const upperEvent = new KeyboardEvent("keydown", {
        key: "B",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.dispatchEvent(lowerEvent);
        document.dispatchEvent(upperEvent);
      });

      expect(lowerEvent.defaultPrevented).toBe(false);
      expect(upperEvent.defaultPrevented).toBe(false);
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(soundSpy).not.toHaveBeenCalled();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("never hijacks P, B, R, or U while noteEditorOpen is true (both focused in pulse-note-input and with focus on Save button)", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onToggleReviewed = vi.fn();
    const onNavigateTicker = vi.fn();

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD, HK_CARD]}
          tickerQueue={["NVDA", "0700.HK"]}
          reviewedTickers={new Set()}
          onToggleReviewed={onToggleReviewed}
          onNavigateTicker={onNavigateTicker}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      fireEvent.click(within(drawer).getByTestId("pulse-note-toggle"));
      const noteInput = within(drawer).getByTestId("pulse-note-input");
      noteInput.focus();
      soundSpy.mockClear();

      // Typing p, P, b, B, r, R, u, U inside pulse-note-input must NEVER hijack typing
      for (const key of ["p", "P", "b", "B", "r", "R", "u", "U"]) {
        fireEvent.keyDown(noteInput, { key });
      }
      expect(isTickerPinned("NVDA")).toBe(false);
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(onToggleReviewed).not.toHaveBeenCalled();
      expect(onNavigateTicker).not.toHaveBeenCalled();
      expect(soundSpy).not.toHaveBeenCalled();

      // Even if focus moves to the Save button while noteEditorOpen stays true, P/B/R/U remain paused
      const saveBtn = within(drawer).getByTestId("pulse-note-save-btn");
      saveBtn.focus();
      for (const key of ["p", "P", "b", "B", "r", "R", "u", "U"]) {
        fireEvent.keyDown(document, { key });
      }
      expect(isTickerPinned("NVDA")).toBe(false);
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(onToggleReviewed).not.toHaveBeenCalled();
      expect(onNavigateTicker).not.toHaveBeenCalled();
      expect(soundSpy).not.toHaveBeenCalled();

      // Escape closes ONLY the inline note editor first, restoring P/B afterward
      fireEvent.keyDown(document, { key: "Escape" });
      expect(
        within(drawer).queryByTestId("pulse-note-editor"),
      ).not.toBeInTheDocument();

      fireEvent.keyDown(document, { key: "p" });
      expect(isTickerPinned("NVDA")).toBe(true);
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("ignores P and B when focus or event target is a textarea, input, select, or contentEditable element", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQuery(
        <div>
          <textarea data-testid="ext-textarea" aria-label="External notes" />
          <input data-testid="ext-input" aria-label="External search" />
          <select data-testid="ext-select" aria-label="External filter">
            <option value="us">US</option>
          </select>
          <div
            data-testid="ext-contenteditable"
            contentEditable="true"
            suppressContentEditableWarning
          >
            Editable
          </div>
          <InstantThesisPulseModal
            ticker="NVDA"
            cards={[NVDA_CARD]}
            onClose={vi.fn()}
          />
        </div>,
      );

      await screen.findByTestId("instant-brief-drawer");

      const editableTargets = [
        screen.getByTestId("ext-textarea"),
        screen.getByTestId("ext-input"),
        screen.getByTestId("ext-select"),
        screen.getByTestId("ext-contenteditable"),
      ];

      for (const el of editableTargets) {
        el.focus();
        fireEvent.keyDown(el, { key: "p" });
        fireEvent.keyDown(el, { key: "P" });
        fireEvent.keyDown(el, { key: "b" });
        fireEvent.keyDown(el, { key: "B" });
      }

      expect(isTickerPinned("NVDA")).toBe(false);
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(soundSpy).not.toHaveBeenCalled();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("ignores P and B when ctrlKey, metaKey, or altKey modifiers are held", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );

      await screen.findByTestId("instant-brief-drawer");

      const modifiedCombos: Array<KeyboardEventInit> = [
        { key: "p", ctrlKey: true },
        { key: "P", metaKey: true },
        { key: "p", altKey: true },
        { key: "b", ctrlKey: true },
        { key: "B", metaKey: true },
        { key: "b", altKey: true },
      ];

      for (const combo of modifiedCombos) {
        const evt = new KeyboardEvent("keydown", {
          ...combo,
          bubbles: true,
          cancelable: true,
        });
        act(() => {
          document.dispatchEvent(evt);
        });
        expect(evt.defaultPrevented).toBe(false);
      }

      expect(isTickerPinned("NVDA")).toBe(false);
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(soundSpy).not.toHaveBeenCalled();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("blocks P (and duplicate B) while BuyRealityCheckModal is open so shortcuts never fire behind the modal, then resumes after Escape", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      expect(isTickerPinned("NVDA")).toBe(false);

      // Open BuyRealityCheckModal via B
      fireEvent.keyDown(document, { key: "b" });
      expect(
        await screen.findByTestId("buy-reality-check-modal"),
      ).toBeInTheDocument();
      expect(soundSpy).toHaveBeenCalledTimes(1);
      soundSpy.mockClear();

      // Pressing p / P / b / B while BuyRealityCheckModal is open must NOT pin or fire sounds behind it
      fireEvent.keyDown(document, { key: "p" });
      fireEvent.keyDown(document, { key: "P" });
      fireEvent.keyDown(document, { key: "b" });
      fireEvent.keyDown(document, { key: "B" });

      expect(isTickerPinned("NVDA")).toBe(false);
      expect(within(drawer).getByTestId("pulse-pin-btn")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      expect(soundSpy).not.toHaveBeenCalled();

      // Escape closes ONLY BuyRealityCheckModal; afterward P pins NVDA immediately
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() => {
        expect(
          screen.queryByTestId("buy-reality-check-modal"),
        ).not.toBeInTheDocument();
      });

      fireEvent.keyDown(document, { key: "P" });
      expect(isTickerPinned("NVDA")).toBe(true);
      expect(within(drawer).getByTestId("pulse-pin-btn")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders desktop-only pulse-pin-kbd (P) and pulse-buy-check-kbd (B) with hidden sm:inline-flex, updated tooltips, mobile-safe classes, zero .al-glass/backdrop-blur on drawer/buttons, and preserves ←/→/R/U/Esc", async () => {
    const onToggleReviewed = vi.fn();
    const onNavigateTicker = vi.fn();
    const onClose = vi.fn();

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, HK_CARD]}
        tickerQueue={["NVDA", "0700.HK"]}
        reviewedTickers={new Set()}
        onToggleReviewed={onToggleReviewed}
        onNavigateTicker={onNavigateTicker}
        onClose={onClose}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer.className).not.toContain("al-glass");
    expect(drawer.className).not.toContain("backdrop-blur");
    expect(drawer.innerHTML).not.toContain("al-glass");
    expect(drawer.innerHTML).not.toContain("backdrop-blur");

    const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
    expect(pinBtn).toHaveAttribute("title", "Pin NVDA to Stalk (P)");
    expect(pinBtn.className).toContain("min-w-0");
    expect(pinBtn.className).toContain("max-w-full");
    expect(pinBtn.className).not.toContain("al-glass");
    expect(pinBtn.className).not.toContain("backdrop-blur");

    const pinKbd = within(pinBtn).getByTestId("pulse-pin-kbd");
    expect(pinKbd.tagName).toBe("KBD");
    expect(pinKbd).toHaveTextContent("P");
    expect(pinKbd.className).toContain("hidden sm:inline-flex");
    expect(pinKbd.className).not.toContain("al-glass");

    const buyCheckBtn = within(drawer).getByTestId("pulse-buy-check-btn");
    expect(buyCheckBtn).toHaveAttribute(
      "title",
      "Run 5-check Anti-FOMO Buy Check for NVDA (B)",
    );
    expect(buyCheckBtn.className).toContain("min-w-0");
    expect(buyCheckBtn.className).toContain("max-w-full");
    expect(buyCheckBtn.className).not.toContain("al-glass");
    expect(buyCheckBtn.className).not.toContain("backdrop-blur");

    const buyCheckKbd = within(buyCheckBtn).getByTestId("pulse-buy-check-kbd");
    expect(buyCheckKbd.tagName).toBe("KBD");
    expect(buyCheckKbd).toHaveTextContent("B");
    expect(buyCheckKbd.className).toContain("hidden sm:inline-flex");
    expect(buyCheckKbd.className).not.toContain("al-glass");

    // Existing ← / → / R / U / Esc shortcuts continue working cleanly
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(onNavigateTicker).toHaveBeenCalledWith("0700.HK");

    onNavigateTicker.mockClear();
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(onNavigateTicker).toHaveBeenCalledWith("0700.HK");

    onNavigateTicker.mockClear();
    fireEvent.keyDown(document, { key: "r" });
    expect(onToggleReviewed).toHaveBeenCalledWith("NVDA");
    expect(onNavigateTicker).toHaveBeenCalledWith("0700.HK");

    onToggleReviewed.mockClear();
    onNavigateTicker.mockClear();
    fireEvent.keyDown(document, { key: "u" });
    expect(onToggleReviewed).toHaveBeenCalledWith("NVDA");
    expect(onNavigateTicker).toHaveBeenCalledWith("0700.HK");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// ── 12. InstantThesisPulseModal Zero-Blur Backdrop & Personal Compare vs <PEER> (Cycle 138B) ──

describe("InstantThesisPulseModal zero-blur backdrop & conditional Compare vs <PEER> link", () => {
  const MSFT_COMPARE_CARD: SignalCard = {
    ...NVDA_CARD,
    id: 13801,
    ticker: "MSFT",
    one_line: "Azure AI workloads drive durable commercial cloud acceleration.",
    price_snapshot: [{ ticker: "MSFT", price: 432.1, currency: "USD" }],
    technical_snapshot: [
      {
        ticker: "MSFT",
        current_price: 432.1,
        sma_20: 420.0,
        sma_50: 408.0,
        support_level: 410.0,
        resistance_level: 470.0,
      },
    ],
  };

  const HK_SHORT_COMPARE_CARD: SignalCard = {
    ...HK_CARD,
    id: 13802,
    ticker: "700.HK",
  };

  beforeEach(() => {
    clearPortfolioState();
    clearPinnedTickers();
  });

  afterEach(() => {
    cleanup();
    clearPortfolioState();
    clearPinnedTickers();
  });

  it("hides pulse-compare-peer-link when user has 0 personal holdings and 0 pinned peers across US & HKEX", async () => {
    const usView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, NVDA_RISK_CARD]}
        onClose={vi.fn()}
      />,
    );

    const usDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(usDrawer).queryByTestId("pulse-compare-peer-link"),
    ).not.toBeInTheDocument();
    usView.unmount();

    const hkView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );

    const hkDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(hkDrawer).queryByTestId("pulse-compare-peer-link"),
    ).not.toBeInTheDocument();
    hkView.unmount();
  });

  it("hides pulse-compare-peer-link when only self-ticker is held or pinned, including HKEX short-code self match", async () => {
    // US self-only holding + pin
    upsertPortfolioHolding({ ticker: "nvda", shares: 25, avgCost: 140 });
    togglePinnedTicker("NVDA");

    const usView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );
    const usDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(usDrawer).queryByTestId("pulse-compare-peer-link"),
    ).not.toBeInTheDocument();
    usView.unmount();

    // HKEX short-code active ticker (700.HK) vs padded holding (0700.HK) & short pin (700.hk)
    clearPortfolioState();
    clearPinnedTickers();
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    togglePinnedTicker("700.hk");

    const hkShortView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="700.HK"
        cards={[HK_SHORT_COMPARE_CARD]}
        onClose={vi.fn()}
      />,
    );
    const hkShortDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(hkShortDrawer).queryByTestId("pulse-compare-peer-link"),
    ).not.toBeInTheDocument();
    hkShortView.unmount();

    // Padded active ticker (0700.HK) vs short-code holding (700.hk) & short-code pin (700.hk)
    clearPortfolioState();
    clearPinnedTickers();
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 100,
      avgCost: 360,
      currency: "HKD",
    });
    togglePinnedTicker("700.hk");

    const hkPaddedView = renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );
    const hkPaddedDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(hkPaddedDrawer).queryByTestId("pulse-compare-peer-link"),
    ).not.toBeInTheDocument();
    hkPaddedView.unmount();
  });

  it("prioritizes held portfolio peer over pinned peer, skips self-holding, normalizes HKEX short code (700.hk -> 0700.HK), and builds exact /tickers?ticker=NVDA&compare=0700.HK href", async () => {
    upsertPortfolioHolding({ ticker: "nvda", shares: 15, avgCost: 136.5 });
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });
    togglePinnedTicker("MSFT");

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, NVDA_RISK_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const compareLink = within(drawer).getByTestId("pulse-compare-peer-link");
    expect(compareLink.tagName).toBe("A");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );
    expect(compareLink.querySelector("svg")).toBeTruthy();
    expect(compareLink.textContent).not.toContain("✓");
    expect(compareLink.className).toContain("al-chip-btn");
    expect(compareLink.className).toContain("al-print-hide");
    expect(compareLink.className).toContain("print:hidden");
    expect(compareLink.className).toContain("min-w-0");
    expect(compareLink.className).toContain("max-w-full");
    expect(compareLink.className).toContain("shrink-0");
    expect(compareLink.className).toContain("whitespace-nowrap");
    expect(compareLink.className).not.toContain("al-glass");
    expect(compareLink.className).not.toContain("backdrop-blur");

    // No duplicate fallback compare link when personal compare pill is active
    expect(
      within(drawer).queryByTestId("instant-brief-compare-peer-link"),
    ).not.toBeInTheDocument();
  });

  it("falls back to pinned peer when no distinct positive-share holding exists, normalizing HKEX short codes (700.hk -> 0700.HK)", async () => {
    // Seed a zero-share holding record alongside self NVDA holding, plus pinned 700.hk
    window.localStorage.setItem(
      PORTFOLIO_STORAGE_KEY,
      JSON.stringify({
        holdings: [
          {
            id: "pf-zero-msft",
            ticker: "MSFT",
            shares: 0,
            avgCost: 410,
            currency: "USD",
            addedAt: "2026-06-01T00:00:00Z",
          },
          {
            id: "pf-self-nvda",
            ticker: "NVDA",
            shares: 10,
            avgCost: 140,
            currency: "USD",
            addedAt: "2026-06-01T00:00:00Z",
          },
        ],
        idleCashUsd: 0,
        idleCashHkd: 0,
      }),
    );
    window.dispatchEvent(new Event(PORTFOLIO_CHANGE_EVENT));
    togglePinnedTicker("700.hk");
    togglePinnedTicker("NVDA");

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const compareLink = within(drawer).getByTestId("pulse-compare-peer-link");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );
  });

  it("reactively switches pulse-compare-peer-link from pinned peer to newly held portfolio peer and hides cleanly when cleared", async () => {
    togglePinnedTicker("MSFT");

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveTextContent(
      "Compare vs MSFT",
    );
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=MSFT",
    );

    act(() => {
      upsertPortfolioHolding({
        ticker: "700.hk",
        shares: 100,
        avgCost: 390,
        currency: "HKD",
      });
    });

    await waitFor(() => {
      expect(
        within(drawer).getByTestId("pulse-compare-peer-link"),
      ).toHaveTextContent("Compare vs 0700.HK");
    });
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );

    act(() => {
      clearPortfolioState();
      clearPinnedTickers();
    });

    await waitFor(() => {
      expect(
        within(drawer).queryByTestId("pulse-compare-peer-link"),
      ).not.toBeInTheDocument();
    });
  });

  it("updates pulse-compare-peer-link dynamically when stepping Prev/Next (-> / <-) across tickerQueue so stepping onto 0700.HK switches away from self to next distinct peer", async () => {
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });
    togglePinnedTicker("MSFT");

    function StatefulCompareStepper() {
      const [activeTicker, setActiveTicker] = React.useState<string>("NVDA");
      return (
        <InstantThesisPulseModal
          ticker={activeTicker}
          cards={[NVDA_CARD, HK_CARD, MSFT_COMPARE_CARD]}
          tickerQueue={["NVDA", "0700.HK", "MSFT"]}
          onNavigateTicker={setActiveTicker}
          onClose={vi.fn()}
        />
      );
    }

    renderWithQuery(<StatefulCompareStepper />);

    const drawer = await screen.findByTestId("instant-brief-drawer");

    // 1. NVDA -> prioritizes held 0700.HK
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveTextContent(
      "Compare vs 0700.HK",
    );
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );

    // 2. ArrowRight -> steps onto 0700.HK -> excludes self 0700.HK and switches to pinned MSFT
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(
      within(drawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveTextContent(
      "Compare vs MSFT",
    );
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=MSFT",
    );

    // 3. ArrowRight -> steps onto MSFT -> prioritizes held 0700.HK again
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveTextContent(
      "Compare vs 0700.HK",
    );
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=MSFT&compare=0700.HK",
    );

    // 4. ArrowLeft -> steps back onto 0700.HK -> Compare vs MSFT
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(
      within(drawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveTextContent(
      "Compare vs MSFT",
    );
  });

  it("hides pulse-compare-peer-link when stepping onto the sole personal peer and restores it when stepping away", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });

    function SolePeerStepper() {
      const [activeTicker, setActiveTicker] = React.useState<string>("NVDA");
      return (
        <InstantThesisPulseModal
          ticker={activeTicker}
          cards={[NVDA_CARD, HK_CARD]}
          tickerQueue={["NVDA", "0700.HK"]}
          onNavigateTicker={setActiveTicker}
          onClose={vi.fn()}
        />
      );
    }

    renderWithQuery(<SolePeerStepper />);

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveTextContent(
      "Compare vs 0700.HK",
    );

    // Step onto 0700.HK (sole holding -> self-only -> hides link)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(
      within(drawer).getByRole("heading", { name: "0700.HK" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("pulse-compare-peer-link"),
    ).not.toBeInTheDocument();

    // Step back onto NVDA -> link reappears
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("pulse-compare-peer-link")).toHaveTextContent(
      "Compare vs 0700.HK",
    );
  });

  it("fires playDeskSound('tick') and calls onClose() when pulse-compare-peer-link is clicked", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={onClose}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      const compareLink = within(drawer).getByTestId("pulse-compare-peer-link");

      fireEvent.click(compareLink);

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("enforces strict zero .al-glass and zero backdrop-blur across the entire rendered portal (scrim + drawer panel) and component source file with mobile-safe footer wrapping", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD, NVDA_RISK_CARD]}
        tickerQueue={["NVDA", "0700.HK"]}
        onNavigateTicker={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const portalRoot = drawer.parentElement as HTMLElement;
    expect(portalRoot).toBeTruthy();

    // Backdrop scrim uses crisp translucent dark overlay with ZERO backdrop-blur
    const backdropBtn = within(portalRoot).getByRole("button", {
      name: "Close instant brief backdrop",
    });
    expect(backdropBtn.className).toContain("bg-black/45");
    expect(backdropBtn.className).toContain("dark:bg-black/65");
    expect(backdropBtn.className).not.toContain("backdrop-blur");
    expect(backdropBtn.className).not.toContain("al-glass");

    // Entire rendered portal (backdrop scrim + solid drawer + footer) has zero al-glass / backdrop-blur
    expect(portalRoot.querySelector(".al-glass")).toBeNull();
    expect(portalRoot.outerHTML).not.toMatch(/\bal-glass\b/);
    expect(portalRoot.outerHTML).not.toMatch(/backdrop-blur/);

    // Mobile-safe flex-wrap footer row containing pulse-compare-peer-link
    const compareLink = within(drawer).getByTestId("pulse-compare-peer-link");
    const footerActionRow = compareLink.parentElement as HTMLElement;
    expect(footerActionRow.className).toContain("min-w-0");
    expect(footerActionRow.className).toContain("max-w-full");
    expect(footerActionRow.className).toContain("flex-wrap");

    // Zero .al-glass and zero backdrop-blur anywhere in InstantThesisPulseModal.tsx source
    const sourcePath = path.resolve(
      __dirname,
      "../components/InstantThesisPulseModal.tsx",
    );
    const sourceCode = fs.readFileSync(sourcePath, "utf8");
    expect(sourceCode).not.toMatch(/\bal-glass\b/);
    expect(sourceCode).not.toMatch(/backdrop-blur/);
  });
});
