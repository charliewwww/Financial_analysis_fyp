/**
 * Unit tests for Cycle 26B — Multi-Market Signals Desk Triage:
 * - Specialist desk attribution badges (`Momentum`, `Risk`, `Supply Chain`, `Value`)
 *   rendered on both Card View (`SignalCardItem`) and Compact Table View (`SignalRow`),
 *   stripping redundant `" Analyst"` suffix and falling back cleanly when agents are empty.
 * - `Latest per ticker` de-dupe toggle (`signals-dedupe-toggle`) collapsing duplicate
 *   `MSFT` specialist cards down to 1 lead card while preserving other tickers (`NVDA`).
 * - Local `All / US / HKEX` scope toggle (`signals-market-scope`) passing exact `market`
 *   params (`"us"` -> `undefined` -> `"hk"`) and resetting pagination to page 1.
 * - Sibling `30s` Commuter Blitz buttons (`signal-card-30s-btn` / `signal-row-30s-btn`,
 *   never nested inside `<a>`) opening `InstantThesisPulseModal` in-place, syncing `R`
 *   review checkmarks (`✓`, `aria-label="Reviewed today"`) via `commute-review-store`,
 *   and closing cleanly on `Escape`.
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

import { MarketProvider } from "@/lib/market-context";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  removeTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";
import { SignalCardItem } from "@/components/SignalCard";
import SignalsPage from "@/app/signals/page";
import type { AgentSummary, SignalCard } from "@/types/api";

const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();
const mockFetchSignalCard = vi.fn();
const mockFetchPerformance = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchMarketRegime = vi.fn();
const mockFetchMarketFx = vi.fn();
const mockFetchMe = vi.fn();
const mockFetchAuthConfig = vi.fn();
const mockUpdateMe = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/signals",
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchPerformance: (...args: unknown[]) => mockFetchPerformance(...args),
  fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
  fetchMarketCatalysts: (...args: unknown[]) => mockFetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
  fetchMarketRegime: (...args: unknown[]) => mockFetchMarketRegime(...args),
  fetchMarketFx: (...args: unknown[]) => mockFetchMarketFx(...args),
  fetchMe: (...args: unknown[]) => mockFetchMe(...args),
  fetchAuthConfig: (...args: unknown[]) => mockFetchAuthConfig(...args),
  updateMe: (...args: unknown[]) => mockUpdateMe(...args),
}));

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Fundamental valuation checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Momentum Analyst",
    description: "Trend & technical momentum checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside & concentration checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard>): SignalCard {
  return {
    id: 500,
    ticker: "MSFT",
    run_id: "run-500",
    agent_id: 3,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Azure AI workloads drive breakout above 20-day moving average.",
    key_catalyst: "Enterprise Copilot seat expansion accelerates in Q3.",
    key_risk: "Capex depreciation drag if cloud utilization slows.",
    confidence: 0.84,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: "Cloud & Enterprise",
    created_at: "2026-06-15T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

const MSFT_MOMENTUM = makeCard({
  id: 501,
  ticker: "MSFT",
  agent_id: 3,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.84,
  one_line: "Momentum breakout confirms institutional accumulation above $450.",
  created_at: "2026-06-15T12:00:00Z",
});

const MSFT_RISK = makeCard({
  id: 502,
  ticker: "MSFT",
  agent_id: 4,
  signal: "BEARISH",
  conviction: 3,
  confidence: 0.79,
  one_line: "Elevated AI infrastructure capex pressures free cash flow margin.",
  created_at: "2026-06-15T11:30:00Z",
});

const MSFT_VALUE = makeCard({
  id: 503,
  ticker: "MSFT",
  agent_id: 2,
  signal: "NEUTRAL",
  conviction: 5,
  confidence: 0.88,
  one_line: "Forward multiple prices in steady Azure acceleration with limited margin of safety.",
  created_at: "2026-06-15T11:00:00Z",
});

const NVDA_SUPPLY_CHAIN = makeCard({
  id: 504,
  ticker: "NVDA",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  confidence: 0.91,
  one_line: "TSMC CoWoS packaging ramp underpins Blackwell rack shipment beat.",
  key_catalyst: "Hyperscaler rack deliveries accelerate into Q4.",
  key_risk: "Export-control tightening below $180 support.",
  created_at: "2026-06-15T10:00:00Z",
});

const HK_TENCENT = makeCard({
  id: 505,
  ticker: "0700.HK",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.87,
  one_line: "WeChat Video Accounts AI ad targeting lifts monetization run-rate.",
  created_at: "2026-06-15T09:00:00Z",
});

function renderSignalsPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SignalsPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function clearCommuteReviewed(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function markTickerReviewed(ticker: string): void {
  const sym = ticker.trim().toUpperCase();
  if (!sym) return;
  const key = getCommuteReviewedStorageKey();
  let existing: string[] = [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    if (Array.isArray(parsed)) {
      existing = parsed.filter((value): value is string => typeof value === "string");
    }
  } catch {
    existing = [];
  }
  const next = Array.from(
    new Set([...existing.map((item) => item.trim().toUpperCase()), sym]),
  );
  window.localStorage.setItem(key, JSON.stringify(next));
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  window.localStorage.clear();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignalCard.mockResolvedValue(null);
  mockFetchPerformance.mockResolvedValue(null);
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketCatalysts.mockResolvedValue({ as_of: "2026-06-15T12:00:00Z", items: [] });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1750000000,
    count: 0,
    rows: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-06-15T12:00:00Z",
    source: "yfinance",
    cached: true,
  });
  mockFetchSignals.mockResolvedValue({
    items: [MSFT_MOMENTUM, MSFT_RISK, MSFT_VALUE, NVDA_SUPPLY_CHAIN],
    total: 4,
    page: 1,
    page_size: 12,
  });
});

afterEach(() => {
  cleanup();
  clearCommuteReviewed();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  vi.clearAllMocks();
});

describe("SignalsPage specialist desk attribution & multi-market triage (Track 26B)", () => {
  it("renders specialist desk badges (Momentum, Risk, Value, Supply Chain) on both Card View and Compact View", async () => {
    renderSignalsPage();

    const cardDeskBadges = await screen.findAllByTestId("signal-card-desk-badge");
    expect(cardDeskBadges).toHaveLength(4);
    expect(cardDeskBadges.map((el) => el.textContent?.trim())).toEqual([
      "Momentum",
      "Risk",
      "Value",
      "Supply Chain",
    ]);

    // Switch to Compact View and verify desk column renders all four specialist desks cleanly
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));

    const rowDeskBadges = await screen.findAllByTestId("signal-row-desk-badge");
    expect(rowDeskBadges).toHaveLength(4);
    expect(rowDeskBadges.map((el) => el.textContent?.trim())).toEqual([
      "Momentum",
      "Risk",
      "Value",
      "Supply Chain",
    ]);
  });

  it("falls back cleanly to built-in desk labels when fetchAgents resolves empty", async () => {
    mockFetchAgents.mockResolvedValue([]);
    renderSignalsPage();

    const badges = await screen.findAllByTestId("signal-card-desk-badge");
    expect(badges.map((el) => el.textContent?.trim())).toEqual([
      "Momentum",
      "Risk",
      "Value",
      "Supply Chain",
    ]);
  });

  it("collapses 3 duplicate MSFT cards down to 1 MSFT card while preserving NVDA when 'Latest per ticker' is toggled", async () => {
    renderSignalsPage();

    await screen.findAllByTestId("signal-card-desk-badge");

    const dedupeBtn = screen.getByTestId("signals-dedupe-toggle");
    expect(dedupeBtn).toHaveAttribute("aria-pressed", "false");
    expect(dedupeBtn).toHaveTextContent("Latest per ticker (2)");
    expect(screen.getAllByTestId("signal-card-30s-btn")).toHaveLength(4);

    // Enable Latest per ticker -> collapses 3 MSFT cards to 1 newest MSFT (Momentum #501) + NVDA (#504)
    fireEvent.click(dedupeBtn);
    expect(dedupeBtn).toHaveAttribute("aria-pressed", "true");

    const collapsedBadges = screen.getAllByTestId("signal-card-desk-badge");
    expect(collapsedBadges).toHaveLength(2);
    expect(collapsedBadges.map((el) => el.textContent?.trim())).toEqual([
      "Momentum",
      "Supply Chain",
    ]);
    expect(
      screen.getByRole("button", { name: "Quick inspect MSFT signal #501" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Quick inspect MSFT signal #502" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Quick inspect MSFT signal #503" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Quick inspect NVDA signal #504" }),
    ).toBeInTheDocument();

    // Respects active sort mode: sorting by Highest Conviction selects MSFT Value (#503, conv 5)
    fireEvent.click(screen.getByRole("button", { name: /highest conviction/i }));
    expect(
      screen.getByRole("button", { name: "Quick inspect MSFT signal #503" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Quick inspect MSFT signal #501" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Quick inspect NVDA signal #504" }),
    ).toBeInTheDocument();

    // Turning off restores all 4 cards
    fireEvent.click(dedupeBtn);
    expect(dedupeBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(4);
  });

  it("switches All / US / HKEX local archive scope with exact market params ('us' -> undefined -> 'hk') and resets page to 1", async () => {
    mockFetchSignals.mockImplementation(
      (params?: { market?: string; page?: number; page_size?: number }) => {
        if (params?.market === "hk") {
          return Promise.resolve({
            items: [HK_TENCENT],
            total: 1,
            page: params.page ?? 1,
            page_size: params.page_size ?? 12,
          });
        }
        if (params?.market === undefined) {
          return Promise.resolve({
            items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN, HK_TENCENT],
            total: 3,
            page: params?.page ?? 1,
            page_size: params?.page_size ?? 12,
          });
        }
        return Promise.resolve({
          items: [MSFT_MOMENTUM, MSFT_RISK, MSFT_VALUE, NVDA_SUPPLY_CHAIN],
          total: 24,
          page: params?.page ?? 1,
          page_size: params?.page_size ?? 12,
        });
      },
    );

    renderSignalsPage();

    await screen.findAllByTestId("signal-card-desk-badge");

    const scopeGroup = screen.getByTestId("signals-market-scope");
    const allBtn = within(scopeGroup).getByTestId("signals-scope-all");
    const usBtn = within(scopeGroup).getByTestId("signals-scope-us");
    const hkBtn = within(scopeGroup).getByTestId("signals-scope-hk");

    // Initial render matches global market ("us")
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");

    const paginatedCalls = () =>
      mockFetchSignals.mock.calls
        .map((args) => args[0] as { market?: string; page?: number; page_size?: number })
        .filter((p) => p?.page_size === 12);

    expect(paginatedCalls()[0]).toMatchObject({ market: "us", page: 1, page_size: 12 });

    // Move to page 2 first so we can verify scope change resets page back to 1
    fireEvent.click(screen.getByRole("button", { name: /next →/i }));
    await waitFor(() => {
      expect(paginatedCalls().some((p) => p.market === "us" && p.page === 2)).toBe(true);
    });

    // Click All -> market: undefined, page resets to 1
    fireEvent.click(allBtn);
    await waitFor(() => {
      expect(allBtn).toHaveAttribute("aria-pressed", "true");
      expect(
        paginatedCalls().some(
          (p) => Object.prototype.hasOwnProperty.call(p, "market") && p.market === undefined && p.page === 1,
        ),
      ).toBe(true);
    });
    expect(await screen.findByText("0700.HK")).toBeInTheDocument();

    // Click HKEX -> market: "hk", page: 1
    fireEvent.click(hkBtn);
    await waitFor(() => {
      expect(hkBtn).toHaveAttribute("aria-pressed", "true");
      expect(paginatedCalls().some((p) => p.market === "hk" && p.page === 1)).toBe(true);
    });

    // Verify ordered unique market transitions across paginated queries: "us" -> undefined -> "hk"
    const distinctMarkets: Array<string | undefined> = [];
    for (const call of paginatedCalls()) {
      if (distinctMarkets.length === 0 || distinctMarkets[distinctMarkets.length - 1] !== call.market) {
        distinctMarkets.push(call.market);
      }
    }
    expect(distinctMarkets).toEqual(["us", undefined, "hk"]);
  });

  it("opens InstantThesisPulseModal in-place from sibling 30s buttons (not nested in <a>), syncs R review checkmark via commute-review-store, and closes on Escape", async () => {
    renderSignalsPage();

    const briefButtons = await screen.findAllByTestId("signal-card-30s-btn");
    expect(briefButtons).toHaveLength(4);

    // Every 30s button MUST be a valid sibling — NEVER nested inside an <a>
    for (const btn of briefButtons) {
      expect(btn.closest("a")).toBeNull();
    }

    // No reviewed badges before pressing R
    expect(screen.queryByTestId("signal-card-reviewed-badge")).not.toBeInTheDocument();

    // Click 30s on the first MSFT card -> opens InstantThesisPulseModal in-place
    fireEvent.click(briefButtons[0]);

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(drawer).getByRole("heading", { name: "MSFT" })).toBeInTheDocument();
    expect(within(drawer).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "1 / 2",
    );
    // Unified 4-desk votes table surfaces all 3 MSFT specialist desks
    const deskTable = within(drawer).getByTestId("instant-brief-desk-table");
    expect(within(deskTable).getByText("Momentum")).toBeInTheDocument();
    expect(within(deskTable).getByText("Risk")).toBeInTheDocument();
    expect(within(deskTable).getByText("Value")).toBeInTheDocument();

    // Press R -> marks MSFT reviewed in commute-review-store, auto-advances to NVDA, and syncs ✓ onto all 3 MSFT cards
    fireEvent.keyDown(document, { key: "r" });

    await waitFor(() => {
      expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
    });
    expect(within(drawer).getByTestId("instant-brief-stepper-position")).toHaveTextContent(
      "2 / 2",
    );

    const storedRaw = window.localStorage.getItem(getCommuteReviewedStorageKey());
    expect(storedRaw).toBeTruthy();
    expect(JSON.parse(storedRaw as string)).toContain("MSFT");

    const reviewedBadges = screen.getAllByTestId("signal-card-reviewed-badge");
    expect(reviewedBadges).toHaveLength(3);
    for (const badge of reviewedBadges) {
      expect(badge).toHaveAttribute("aria-label", "Reviewed today");
      expect(badge).toHaveTextContent("✓");
    }

    // Press Escape -> closes modal cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });

    // Switch to Compact View: sibling 30s buttons are not nested in <a>, MSFT rows carry ✓, and clicking 30s opens modal
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));

    const compactBriefBtns = await screen.findAllByTestId("signal-row-30s-btn");
    expect(compactBriefBtns).toHaveLength(4);
    for (const btn of compactBriefBtns) {
      expect(btn.closest("a")).toBeNull();
    }

    const rowReviewedBadges = screen.getAllByTestId("signal-row-reviewed-badge");
    expect(rowReviewedBadges).toHaveLength(3);
    expect(rowReviewedBadges[0]).toHaveAttribute("aria-label", "Reviewed today");

    // Open 30s brief for NVDA from compact row (4th row) and close cleanly on Escape
    fireEvent.click(compactBriefBtns[3]);
    const compactDrawer = await screen.findByTestId("instant-brief-drawer");
    expect(within(compactDrawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();
    });
  });

  it("hides noisy non-ticker supply-chain chips (◆ NY, ◆ AI) on SignalCardItem while keeping real equity tickers", () => {
    const historicalMsft = makeCard({
      id: 610,
      ticker: "MSFT",
      supply_chain_impact: [
        { ticker: "NY", direction: "◆", reason: "Datacenter permitting constraints" },
        { ticker: "AI", direction: "◆", reason: "Enterprise AI capex cycle" },
        { ticker: "GPU", direction: "◆", reason: "Accelerator allocation" },
        { ticker: "SEC", direction: "◆", reason: "Filing disclosure" },
        { ticker: "USD", direction: "◆", reason: "FX headwind" },
        { ticker: "TSM", direction: "▲", reason: "CoWoS advanced packaging ramp" },
        { ticker: "NVDA", direction: "◆", reason: "Blackwell rack deliveries" },
        { ticker: "AVGO", direction: "◆", reason: "Custom silicon networking" },
      ],
    });

    const { rerender } = render(<SignalCardItem card={historicalMsft} />);

    expect(screen.queryByText("◆ NY")).not.toBeInTheDocument();
    expect(screen.queryByText("◆ AI")).not.toBeInTheDocument();
    expect(screen.queryByText("◆ GPU")).not.toBeInTheDocument();
    expect(screen.queryByText("◆ SEC")).not.toBeInTheDocument();
    expect(screen.queryByText("◆ USD")).not.toBeInTheDocument();

    expect(screen.getByText("▲ TSM")).toBeInTheDocument();
    expect(screen.getByText("◆ NVDA")).toBeInTheDocument();
    expect(screen.getByText("◆ AVGO")).toBeInTheDocument();

    // Short real tickers (MU) and HKEX tickers (0700.HK) are preserved as well
    rerender(
      <SignalCardItem
        card={makeCard({
          id: 611,
          ticker: "NVDA",
          supply_chain_impact: [
            { ticker: "NY", direction: "◆", reason: "Noise" },
            { ticker: "MU", direction: "▲", reason: "HBM3E memory orders" },
            { ticker: "0700.HK", direction: "▲", reason: "Cloud AI inference demand" },
          ],
        })}
      />,
    );

    expect(screen.queryByText("◆ NY")).not.toBeInTheDocument();
    expect(screen.getByText("▲ MU")).toBeInTheDocument();
    expect(screen.getByText("▲ 0700.HK")).toBeInTheDocument();
  });

  it("displays accurate 'latest tickers' (and singular '1 latest ticker') summary count when 'Latest per ticker' is enabled", async () => {
    mockFetchSignals.mockImplementation(
      (params?: { market?: string; ticker?: string; page?: number; page_size?: number }) => {
        if (params?.market === "hk") {
          return Promise.resolve({
            items: [HK_TENCENT],
            total: 1,
            page: params.page ?? 1,
            page_size: params.page_size ?? 12,
          });
        }
        return Promise.resolve({
          items: [MSFT_MOMENTUM, MSFT_RISK, MSFT_VALUE, NVDA_SUPPLY_CHAIN],
          total: 4,
          page: params?.page ?? 1,
          page_size: params?.page_size ?? 12,
        });
      },
    );

    renderSignalsPage();

    await screen.findAllByTestId("signal-card-desk-badge");

    const summary = screen.getByTestId("signals-summary-caption");
    expect(summary).toHaveTextContent("US · 4 cards");
    expect(summary).not.toHaveTextContent("latest ticker");

    // Enable Latest per ticker -> 3 MSFT + 1 NVDA collapses to 2 latest tickers
    const dedupeBtn = screen.getByTestId("signals-dedupe-toggle");
    fireEvent.click(dedupeBtn);

    expect(summary).toHaveTextContent("US · 2 latest tickers");
    expect(summary).not.toHaveTextContent("4 cards");

    // Switch to HKEX (1 unique ticker) -> singular "HK · 1 latest ticker"
    const hkBtn = screen.getByTestId("signals-scope-hk");
    fireEvent.click(hkBtn);

    await waitFor(() => {
      expect(summary).toHaveTextContent("HK · 1 latest ticker");
    });
    expect(summary).not.toHaveTextContent("1 latest tickers");
    expect(summary).not.toHaveTextContent("1 card");

    // Switch back to US and disable Latest per ticker -> restores "US · 4 cards"
    fireEvent.click(screen.getByTestId("signals-scope-us"));
    await waitFor(() => {
      expect(summary).toHaveTextContent("US · 2 latest tickers");
    });

    fireEvent.click(dedupeBtn);
    expect(summary).toHaveTextContent("US · 4 cards");
  });

  it("renders sibling Ask Desk buttons (signal-card-ask-{id}, never nested inside <a>) and dispatches marketpulse-open-chat with { ticker, cardId }", async () => {
    renderSignalsPage();

    const askMsft = await screen.findByTestId("signal-card-ask-501");
    const askMsftRisk = screen.getByTestId("signal-card-ask-502");
    const askMsftValue = screen.getByTestId("signal-card-ask-503");
    const askNvda = screen.getByTestId("signal-card-ask-504");

    // Every Ask Desk button MUST be a valid sibling — NEVER nested inside an <a>
    for (const btn of [askMsft, askMsftRisk, askMsftValue, askNvda]) {
      expect(btn.closest("a")).toBeNull();
      expect(btn).toHaveTextContent("Ask Desk");
    }

    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(askMsft);
      fireEvent.click(askNvda);

      expect(chatListener).toHaveBeenCalledTimes(2);
      const firstEvent = chatListener.mock
        .calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      const secondEvent = chatListener.mock
        .calls[1][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(firstEvent.detail).toEqual({ ticker: "MSFT", cardId: 501 });
      expect(secondEvent.detail).toEqual({ ticker: "NVDA", cardId: 504 });

      // Standalone SignalCardItem (without onQuickInspect/onQuickBrief) also renders Ask Desk as a valid sibling
      cleanup();
      render(<SignalCardItem card={HK_TENCENT} />);
      const askHk = screen.getByTestId("signal-card-ask-505");
      expect(askHk.closest("a")).toBeNull();
      fireEvent.click(askHk);

      expect(chatListener).toHaveBeenCalledTimes(3);
      const thirdEvent = chatListener.mock
        .calls[2][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(thirdEvent.detail).toEqual({ ticker: "0700.HK", cardId: 505 });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }
  });

  it("copies a sanitized Markdown signals ledger reflecting active Latest per ticker dedupe with zero [SOURCE:/bold leaks and 2s emerald 'Copied ledger' confirmation", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const taggedMsftMomentum = makeCard({
      id: 701,
      ticker: "MSFT",
      agent_id: 3,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.84,
      key_catalyst:
        "**Enterprise Copilot** seat expansion accelerates in Q3 [SOURCE: MSFT 10-Q p.12].",
      key_risk:
        "**Capex drag** if Azure utilization slows [SOURCE: Q3 Call].",
      created_at: "2026-06-15T12:00:00Z",
    });

    const taggedMsftRisk = makeCard({
      id: 702,
      ticker: "MSFT",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
      confidence: 0.79,
      key_catalyst: "AI cloud demand stays resilient [SOURCE: Reuters].",
      key_risk:
        "Margin compression if GPU depreciation spikes [SOURCE: SEC 10-K].",
      created_at: "2026-06-15T11:30:00Z",
    });

    const taggedNvdaSupply = makeCard({
      id: 703,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.91,
      key_catalyst:
        "**Blackwell** rack deliveries beat | CoWoS ramp [SOURCE: TSMC Filing p.8].",
      key_risk:
        "Export-control tightening **below $180** [SOURCE: BIS Notice",
      created_at: "2026-06-15T10:00:00Z",
    });

    mockFetchSignals.mockResolvedValue({
      items: [taggedMsftMomentum, taggedMsftRisk, taggedNvdaSupply],
      total: 3,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const copyBtn = screen.getByTestId("signals-copy-ledger-btn");
    expect(copyBtn).toBeEnabled();
    expect(copyBtn.className).toContain("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Signals Ledger");

    vi.useFakeTimers();
    try {
      // 1) Copy full visible signals list (3 cards)
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      const mdAll = writeText.mock.calls[0][0] as string;
      expect(mdAll).toMatch(
        /^# MarketPulse Signals Ledger \(US · 3 cards · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(mdAll).toContain(
        "| Ticker | Desk | Stance | Conv. | Evidence | Catalyst | Invalidation |",
      );
      expect(mdAll).toContain(
        "| MSFT | Momentum | BULLISH | 4/5 | 84% | Enterprise Copilot seat expansion accelerates in Q3. | Capex drag if Azure utilization slows. |",
      );
      expect(mdAll).toContain(
        "| MSFT | Risk | BEARISH | 3/5 | 79% | AI cloud demand stays resilient. | Margin compression if GPU depreciation spikes. |",
      );
      expect(mdAll).toContain(
        "| NVDA | Supply Chain | BULLISH | 5/5 | 91% | Blackwell rack deliveries beat \\| CoWoS ramp. | Export-control tightening below $180 |",
      );
      expect(mdAll).toContain(
        "> Generated by MarketPulse · Multi-desk citation-audited signals · Not financial advice.",
      );
      expect(mdAll).not.toContain("[SOURCE:");
      expect(mdAll).not.toContain("**");

      // Emerald confirmation holds for 2s then reverts cleanly
      expect(copyBtn).toHaveTextContent("✓ Copied ledger");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      act(() => {
        vi.advanceTimersByTime(1900);
      });
      expect(copyBtn).toHaveTextContent("✓ Copied ledger");

      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(copyBtn).toHaveTextContent("Copy Signals Ledger");

      // 2) Enable Latest per ticker -> collapses duplicate MSFT cards to lead Momentum card + NVDA
      fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(2);
      const mdDeduped = writeText.mock.calls[1][0] as string;
      expect(mdDeduped).toMatch(
        /^# MarketPulse Signals Ledger \(US · 2 cards · \d{4}-\d{2}-\d{2}\)/,
      );
      expect(mdDeduped).toContain("| MSFT | Momentum | BULLISH |");
      expect(mdDeduped).toContain("| NVDA | Supply Chain | BULLISH |");
      expect(mdDeduped).not.toContain("| MSFT | Risk | BEARISH |");
      expect(mdDeduped).not.toContain("[SOURCE:");
      expect(mdDeduped).not.toContain("**");
    } finally {
      vi.useRealTimers();
    }

    // 3) Empty state disables copy button cleanly
    cleanup();
    mockFetchSignals.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 12,
    });
    renderSignalsPage();
    expect(await screen.findByText(/no signal cards match this filter/i)).toBeInTheDocument();
    expect(screen.getByTestId("signals-copy-ledger-btn")).toBeDisabled();
  });

  it("renders Print / PDF beside Copy Signals Ledger, triggers window.print(), and keeps the <section> print masthead synced with scope, filters, and visible card count", async () => {
    const signalsModule = await import("@/app/signals/page");
    expect(Object.keys(signalsModule)).toEqual(["default"]);

    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    mockFetchSignals.mockImplementation(
      (params?: { market?: string; signal?: string; ticker?: string; page?: number; page_size?: number }) => {
        if (params?.market === "hk") {
          return Promise.resolve({
            items: [HK_TENCENT],
            total: 1,
            page: params.page ?? 1,
            page_size: params.page_size ?? 12,
          });
        }
        if (params?.market === undefined) {
          return Promise.resolve({
            items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN, HK_TENCENT],
            total: 3,
            page: params?.page ?? 1,
            page_size: params?.page_size ?? 12,
          });
        }
        const base = [MSFT_MOMENTUM, MSFT_RISK, MSFT_VALUE, NVDA_SUPPLY_CHAIN];
        const filtered = base.filter((card) => {
          if (params?.signal && card.signal !== params.signal) return false;
          if (params?.ticker && !card.ticker.includes(params.ticker)) return false;
          return true;
        });
        return Promise.resolve({
          items: filtered,
          total: filtered.length,
          page: params?.page ?? 1,
          page_size: params?.page_size ?? 12,
        });
      },
    );

    try {
      renderSignalsPage();

      await screen.findAllByTestId("signal-card-desk-badge");

      const copyBtn = screen.getByTestId("signals-copy-ledger-btn");
      const printBtn = screen.getByTestId("signals-print-btn");

      expect(copyBtn.nextElementSibling).toBe(printBtn);
      expect(printBtn).toBeEnabled();
      expect(printBtn).toHaveClass("al-chip-btn", "print:hidden");
      expect(printBtn).toHaveTextContent("Print / PDF");

      // Clicking Print / PDF invokes window.print()
      fireEvent.click(printBtn);
      expect(printSpy).toHaveBeenCalledTimes(1);

      // Print-only masthead uses <section> (never <header> which @media print hides)
      const masthead = screen.getByTestId("signals-print-masthead");
      expect(masthead.tagName).toBe("SECTION");
      expect(masthead).toHaveClass("al-print-block", "hidden", "print:block");
      expect(masthead).toHaveTextContent("MarketPulse · Multi-Desk Signals Ledger");
      expect(masthead.textContent).toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(masthead).toHaveTextContent("Market: US Equities");
      expect(masthead).toHaveTextContent("Filters: All signals");
      expect(masthead).toHaveTextContent("Visible: 4 cards");

      // Signal card containers carry al-print-block for clean PDF breaks
      const askMsft = screen.getByTestId("signal-card-ask-501");
      expect(askMsft.closest(".al-print-block")).not.toBeNull();

      // Switch to Compact View and confirm SignalRow containers also carry al-print-block
      fireEvent.click(screen.getByRole("button", { name: /compact/i }));
      const compactBriefBtns = await screen.findAllByTestId("signal-row-30s-btn");
      expect(compactBriefBtns[0].closest(".al-print-block")).not.toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /cards/i }));

      // Toggle Latest per ticker -> reflects filter + collapsed visible count (2 cards)
      fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
      expect(masthead).toHaveTextContent("Filters: Latest per ticker");
      expect(masthead).toHaveTextContent("Visible: 2 cards");

      // Apply Bullish direction + MSFT ticker filter -> updates masthead live
      const directionGroup = screen.getByRole("group", {
        name: /filter signals by direction/i,
      });
      fireEvent.click(within(directionGroup).getByRole("button", { name: /bullish/i }));
      fireEvent.change(screen.getByLabelText("Filter signals by ticker"), {
        target: { value: "msft" },
      });

      await waitFor(() => {
        expect(masthead).toHaveTextContent(
          "Filters: Bullish · Ticker MSFT · Latest per ticker",
        );
        expect(masthead).toHaveTextContent("Visible: 1 card");
      });

      // Reset filters and switch scope: US Equities -> All Markets -> Hong Kong (HKEX)
      fireEvent.click(screen.getByRole("button", { name: /^reset$/i }));
      fireEvent.click(screen.getByTestId("signals-scope-all"));
      await waitFor(() => {
        expect(masthead).toHaveTextContent("Market: All Markets");
        expect(masthead).toHaveTextContent("Visible: 3 cards");
      });

      fireEvent.click(screen.getByTestId("signals-scope-hk"));
      await waitFor(() => {
        expect(masthead).toHaveTextContent("Market: Hong Kong (HKEX)");
        expect(masthead).toHaveTextContent("Visible: 1 card");
      });

      // Empty state disables Print / PDF button cleanly
      cleanup();
      mockFetchSignals.mockResolvedValue({
        items: [],
        total: 0,
        page: 1,
        page_size: 12,
      });
      renderSignalsPage();
      expect(await screen.findByText(/no signal cards match this filter/i)).toBeInTheDocument();
      expect(screen.getByTestId("signals-print-btn")).toBeDisabled();
      expect(screen.getByTestId("signals-print-masthead")).toHaveTextContent(
        "Visible: 0 cards",
      );
    } finally {
      printSpy.mockRestore();
    }
  });

  it("applies .al-magnetic-card specular craft on SignalCardItem cards, caps .al-stagger-in --stagger-idx at 8 across views, and fires opt-in playDeskSound('tick') on view/filter/copy controls", async () => {
    const tickers = [
      "AAPL",
      "AMD",
      "AMZN",
      "AVGO",
      "GOOGL",
      "JPM",
      "LLY",
      "META",
      "MSFT",
      "NVDA",
    ];
    const tenCards = tickers.map((sym, idx) =>
      makeCard({
        id: 801 + idx,
        ticker: sym,
        agent_id: (idx % 4) + 1,
        created_at: `2026-06-15T12:${String(59 - idx).padStart(2, "0")}:00Z`,
      }),
    );

    mockFetchSignals.mockResolvedValue({
      items: tenCards,
      total: tenCards.length,
      page: 1,
      page_size: 12,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    let reduceMotion = false;
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === "(prefers-reduced-motion: reduce)" ? reduceMotion : false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    const origRaf = window.requestAnimationFrame;
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(16);
        return 1;
      });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      const { container } = renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      // Expand default 6-card slice to all 10 cards so --stagger-idx cap at 8 (idx 9 -> 8) is verified
      fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));

      // Every SignalCardItem card carries .al-magnetic-card, solid bg-card, and zero .al-glass
      const cardEls = Array.from(container.querySelectorAll<HTMLElement>('[data-slot="card"]'));
      expect(cardEls).toHaveLength(10);
      for (const cardEl of cardEls) {
        expect(cardEl).toHaveClass("al-magnetic-card");
        expect(cardEl).not.toHaveClass("al-glass");
      }

      // Pointer tracking writes --mx / --my when motion is allowed, and suppresses under reduced motion
      const firstCard = cardEls[0];
      vi.spyOn(firstCard, "getBoundingClientRect").mockReturnValue({
        left: 20,
        top: 40,
        right: 320,
        bottom: 240,
        width: 300,
        height: 200,
        x: 20,
        y: 40,
        toJSON: () => ({}),
      });
      fireEvent.mouseMove(firstCard, { clientX: 110, clientY: 95 });
      expect(firstCard.style.getPropertyValue("--mx")).toBe("90px");
      expect(firstCard.style.getPropertyValue("--my")).toBe("55px");

      reduceMotion = true;
      fireEvent.mouseMove(firstCard, { clientX: 200, clientY: 160 });
      expect(firstCard.style.getPropertyValue("--mx")).toBe("90px");
      expect(firstCard.style.getPropertyValue("--my")).toBe("55px");

      // Card View slots carry .al-stagger-in with --stagger-idx capped at 8 (10th card idx 9 -> 8)
      tenCards.forEach((card, idx) => {
        const slot = screen.getByTestId(`signal-card-slot-${card.id}`);
        expect(slot).toHaveClass("al-stagger-in");
        expect(slot.style.getPropertyValue("--stagger-idx")).toBe(
          String(Math.min(idx, 8)),
        );
      });
      expect(
        screen.getByTestId("signal-card-slot-810").style.getPropertyValue("--stagger-idx"),
      ).toBe("8");

      // Toggle Latest per ticker -> fires subtle tick
      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Switch to Compact View -> fires subtle tick and caps --stagger-idx at 8 on rows
      soundSpy.mockClear();
      fireEvent.click(screen.getByRole("button", { name: /compact/i }));
      await screen.findAllByTestId("signal-row-desk-badge");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Expand default 6-row slice after Latest per ticker reset so 10th row stagger cap is verified
      fireEvent.click(screen.getByTestId("signals-toggle-all-cards"));

      tenCards.forEach((card, idx) => {
        const row = screen.getByTestId(`signal-row-${card.id}`);
        expect(row).toHaveClass("al-stagger-in");
        expect(row.style.getPropertyValue("--stagger-idx")).toBe(
          String(Math.min(idx, 8)),
        );
      });
      expect(
        screen.getByTestId("signal-row-810").style.getPropertyValue("--stagger-idx"),
      ).toBe("8");

      // Copy Signals Ledger -> fires subtle tick upon copy
      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(screen.getByTestId("signals-copy-ledger-btn"));
      });
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");
    } finally {
      soundSpy.mockRestore();
      rafSpy.mockRestore();
      window.requestAnimationFrame = origRaf;
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });

  it("opens <TickerHoverPeek> after 250ms hover on /signals Compact View ticker links with 'Open Desk →', zero nested <a>, untouched sibling 30s button, and zero extra API calls", async () => {
    const origMatchMedia = window.matchMedia;
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      writable: true,
      value: 1280,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      writable: true,
      value: 800,
    });
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      fireEvent.click(screen.getByRole("button", { name: /compact/i }));
      await screen.findAllByTestId("signal-row-desk-badge");

      // Zero nested <a> inside any Compact View row, and sibling 30s button stays untouched outside <a>
      const msftRow = screen.getByTestId("signal-row-501");
      for (const anchor of msftRow.querySelectorAll("a")) {
        expect(anchor.querySelector("a")).toBeNull();
      }
      const sibling30sBtn = within(msftRow).getByTestId("signal-row-30s-btn");
      expect(sibling30sBtn.closest("a")).toBeNull();

      const callsBeforeHover = {
        signals: mockFetchSignals.mock.calls.length,
        signalCard: mockFetchSignalCard.mock.calls.length,
      };

      const rowLink = screen.getByTestId("signal-row-link-501");
      expect(rowLink.tagName).toBe("A");
      expect(rowLink).toHaveAttribute("href", "/signals/501");

      const triggerSpan = rowLink.parentElement as HTMLElement;
      vi.spyOn(triggerSpan, "getBoundingClientRect").mockReturnValue({
        x: 64,
        y: 180,
        top: 180,
        bottom: 224,
        left: 64,
        right: 980,
        width: 916,
        height: 44,
        toJSON: () => ({}),
      } as DOMRect);

      vi.useFakeTimers();
      try {
        fireEvent.mouseEnter(rowLink);

        // Enforces 250ms hover intent delay
        act(() => {
          vi.advanceTimersByTime(100);
        });
        expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

        // Opens after 250ms with hydrated SignalCard data & "Open Desk →"
        act(() => {
          vi.advanceTimersByTime(160);
        });

        const peek = screen.getByTestId("ticker-hover-peek");
        expect(peek).toHaveAttribute("data-ticker", "MSFT");
        expect(within(peek).getByTestId("ticker-hover-peek-signal")).toHaveTextContent(
          "BULLISH",
        );
        expect(within(peek).getByTestId("ticker-hover-peek-conviction")).toHaveTextContent(
          "4/5",
        );
        expect(within(peek).getByTestId("ticker-hover-peek-evidence")).toHaveTextContent(
          "Evid 84%",
        );
        expect(within(peek).getByTestId("ticker-hover-peek-thesis")).toHaveTextContent(
          "Momentum breakout confirms institutional accumulation above $450.",
        );
        expect(
          within(peek).getByTestId("ticker-hover-peek-desk-summary"),
        ).toHaveTextContent("Momentum · 1 Bull · 1 Hold · 1 Bear");
        expect(
          within(peek).getByTestId("ticker-hover-peek-footer-hint"),
        ).toHaveTextContent("Open Desk →");

        // Zero extra API calls on hover
        expect(mockFetchSignals.mock.calls.length).toBe(callsBeforeHover.signals);
        expect(mockFetchSignalCard.mock.calls.length).toBe(callsBeforeHover.signalCard);

        // Dismisses cleanly on mouseLeave
        fireEvent.mouseLeave(rowLink);
        expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        writable: true,
        value: origMatchMedia,
      });
    }
  });

  it("enforces strictly default-only exports on signals/page.tsx and page.tsx and verifies Home Live Market Insights .al-magnetic-card craft & opt-in audio cues", async () => {
    const signalsModule = await import("@/app/signals/page");
    const homeModule = await import("@/app/page");
    expect(Object.keys(signalsModule)).toEqual(["default"]);
    expect(Object.keys(homeModule)).toEqual(["default"]);

    mockFetchSignals.mockResolvedValue({
      items: [NVDA_SUPPLY_CHAIN, MSFT_MOMENTUM, HK_TENCENT],
      total: 3,
      page: 1,
      page_size: 80,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      const HomePage = homeModule.default;
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={qc}>
          <MarketProvider>
            <HomePage />
          </MarketProvider>
        </QueryClientProvider>,
      );

      const nvdaPulseCard = await screen.findByTestId("pulse-card-NVDA");
      const msftPulseCard = screen.getByTestId("pulse-card-MSFT");

      // Both Live Market Insights pulse cards use .al-magnetic-card with zero .al-glass & intact 3-action footer
      for (const card of [nvdaPulseCard, msftPulseCard]) {
        expect(card).toHaveClass("al-magnetic-card");
        expect(card).not.toHaveClass("al-glass");
      }
      expect(
        within(nvdaPulseCard).getByRole("link", { name: "Open insight for NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(nvdaPulseCard).getByRole("button", { name: "30s Read for NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(nvdaPulseCard).getByRole("link", { name: /Compare NVDA/i }),
      ).toBeInTheDocument();

      // US/HKEX pulse switch pill fires subtle opt-in tick
      soundSpy.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "HKEX · 1 covered" }));
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const hkPulseCard = await screen.findByTestId("pulse-card-0700.HK");
      expect(hkPulseCard).toHaveClass("al-magnetic-card");
      expect(hkPulseCard).not.toHaveClass("al-glass");

      // 30s Read trigger fires subtle opt-in tick and opens InstantThesisPulseModal
      soundSpy.mockClear();
      fireEvent.click(
        within(hkPulseCard).getByRole("button", { name: "30s Read for 0700.HK" }),
      );
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(await screen.findByTestId("instant-brief-drawer")).toBeInTheDocument();
    } finally {
      soundSpy.mockRestore();
    }
  });
});

describe("SignalsPage portfolio, pin & private-note awareness & Profile mobile polish (Track 94B)", () => {
  it("hides signals-filter-in-book, signals-filter-pinned, and all personal micro-badges when portfolio, pins, and notes are empty", async () => {
    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    expect(screen.queryByTestId("signals-filter-in-book")).not.toBeInTheDocument();
    expect(screen.queryByTestId("signals-filter-pinned")).not.toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid^="signals-in-book-badge-"]'),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll('[data-testid^="signals-note-badge-"]'),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll('[data-testid^="signals-card-personal-strip-"]'),
    ).toHaveLength(0);

    // Switch to Compact View -> still zero personal filters or micro-badges
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");

    expect(screen.queryByTestId("signals-filter-in-book")).not.toBeInTheDocument();
    expect(screen.queryByTestId("signals-filter-pinned")).not.toBeInTheDocument();
    expect(
      container.querySelectorAll('[data-testid^="signals-in-book-badge-"]'),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll('[data-testid^="signals-note-badge-"]'),
    ).toHaveLength(0);
  });

  it("surfaces In Book (N) & Pinned (N) brushed-gold quick filters (canonicalizing 700.HK <-> 0700.HK), filters Card & Compact views, syncs Copy/Print/J-K-I, fires opt-in tick audio, and auto-recovers when stores clear", async () => {
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 136.5,
      currency: "USD",
    });
    togglePinnedTicker("msft");

    mockFetchSignals.mockImplementation(
      (params?: { ticker?: string; signal?: string; page?: number; page_size?: number }) => {
        const pool = [MSFT_MOMENTUM, MSFT_RISK, NVDA_SUPPLY_CHAIN, HK_TENCENT];
        const filtered = pool.filter((card) => {
          if (params?.signal && card.signal !== params.signal) return false;
          if (params?.ticker && !card.ticker.includes(params.ticker)) return false;
          return true;
        });
        return Promise.resolve({
          items: filtered,
          total: filtered.length,
          page: params?.page ?? 1,
          page_size: params?.page_size ?? 12,
        });
      },
    );

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      const inBookFilter = screen.getByTestId("signals-filter-in-book");
      const pinnedFilter = screen.getByTestId("signals-filter-pinned");

      expect(inBookFilter).toHaveTextContent("In Book (2)");
      expect(inBookFilter).toHaveClass("print:hidden", "shrink-0", "whitespace-nowrap");
      expect(inBookFilter).toHaveAttribute("aria-pressed", "false");

      expect(pinnedFilter).toHaveTextContent("Pinned (2)");
      expect(pinnedFilter).toHaveClass("print:hidden", "shrink-0", "whitespace-nowrap");
      expect(pinnedFilter).toHaveAttribute("aria-pressed", "false");

      // In Book badges appear on owned NVDA (#504) & canonicalized 0700.HK (#505), never on unowned MSFT
      const nvdaInBook = screen.getByTestId("signals-in-book-badge-504");
      const hkInBook = screen.getByTestId("signals-in-book-badge-505");
      expect(nvdaInBook).toHaveTextContent("In Book");
      expect(nvdaInBook).toHaveClass("shrink-0", "whitespace-nowrap");
      expect(hkInBook).toHaveTextContent("In Book");
      expect(hkInBook).toHaveClass("shrink-0", "whitespace-nowrap");
      expect(screen.queryByTestId("signals-in-book-badge-501")).not.toBeInTheDocument();
      expect(screen.queryByTestId("signals-in-book-badge-502")).not.toBeInTheDocument();

      // Activate In Book filter -> fires tick, filters Card View to 2 cards, syncs Print Masthead & Copy Ledger
      soundSpy.mockClear();
      fireEvent.click(inBookFilter);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(inBookFilter).toHaveAttribute("aria-pressed", "true");
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);
      expect(screen.getByTestId("signal-card-slot-504")).toBeInTheDocument();
      expect(screen.getByTestId("signal-card-slot-505")).toBeInTheDocument();
      expect(screen.queryByTestId("signal-card-slot-501")).not.toBeInTheDocument();

      const masthead = screen.getByTestId("signals-print-masthead");
      expect(masthead).toHaveTextContent("Filters: In Book");
      expect(masthead).toHaveTextContent("Visible: 2 cards");

      await act(async () => {
        fireEvent.click(screen.getByTestId("signals-copy-ledger-btn"));
      });
      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain("| NVDA |");
      expect(copiedMd).toContain("| 0700.HK |");
      expect(copiedMd).not.toContain("| MSFT |");

      // J/K/I keyboard triage operates strictly on the 2 filtered cards
      fireEvent.keyDown(document, { key: "j" });
      fireEvent.keyDown(document, { key: "i" });
      const drawer = await screen.findByRole("dialog", { name: /signal quick inspect/i });
      expect(within(drawer).getByTestId("quick-inspect-position")).toHaveTextContent("1 / 2");
      expect(within(drawer).getByRole("heading", { name: "NVDA" })).toBeInTheDocument();
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: /signal quick inspect/i })).not.toBeInTheDocument();
      });

      // Switch to Compact View -> filtered In Book rows carry non-truncating In Book badges
      fireEvent.click(screen.getByRole("button", { name: /compact/i }));
      expect(await screen.findAllByTestId("signal-row-desk-badge")).toHaveLength(2);
      expect(screen.getByTestId("signals-in-book-badge-504")).toHaveTextContent("In Book");
      expect(screen.getByTestId("signals-in-book-badge-505")).toHaveTextContent("In Book");

      // Switch to Pinned filter -> fires tick, shows 2 MSFT rows; Latest per ticker updates count to Pinned (1)
      soundSpy.mockClear();
      fireEvent.click(pinnedFilter);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(pinnedFilter).toHaveAttribute("aria-pressed", "true");
      expect(screen.getAllByTestId("signal-row-desk-badge")).toHaveLength(2);
      expect(screen.getByTestId("signal-row-501")).toBeInTheDocument();
      expect(screen.getByTestId("signal-row-502")).toBeInTheDocument();
      expect(screen.queryByTestId("signal-row-504")).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
      expect(pinnedFilter).toHaveTextContent("Pinned (1)");
      expect(screen.getAllByTestId("signal-row-desk-badge")).toHaveLength(1);

      // Clearing pins auto-resets derived effectivePersonalFilter to "all" with zero useEffect setState
      act(() => {
        clearPinnedTickers();
      });
      expect(screen.queryByTestId("signals-filter-pinned")).not.toBeInTheDocument();
      expect(screen.getAllByTestId("signal-row-desk-badge")).toHaveLength(3);

      // Clearing portfolio hides In Book pill and all In Book badges live
      act(() => {
        clearPortfolioState();
      });
      expect(screen.queryByTestId("signals-filter-in-book")).not.toBeInTheDocument();
      expect(screen.queryByTestId("signals-in-book-badge-504")).not.toBeInTheDocument();
      expect(screen.queryByTestId("signals-in-book-badge-505")).not.toBeInTheDocument();

      // Combined filters producing 0 cards expose 1-click Clear filters recovery
      fireEvent.change(screen.getByLabelText("Filter signals by ticker"), {
        target: { value: "ZZZZ" },
      });
      expect(await screen.findByText(/no signal cards match this filter/i)).toBeInTheDocument();
      const clearFiltersBtn = screen.getByTestId("signals-clear-filters-btn");
      soundSpy.mockClear();
      fireEvent.click(clearFiltersBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(await screen.findAllByTestId("signal-row-desk-badge")).toHaveLength(4);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("renders signals-note-badge-${card.id} with NotebookPen icon and exact title in both Card & Compact views including HKEX 700.hk -> 0700.HK normalization", async () => {
    saveTickerNote("700.hk", "Core HKEX compounder — hold through ad-tech ramp.");
    saveTickerNote("nvda", "Wait for 20d SMA pullback below $188.");

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 3,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Card View: NVDA (#504) & HKEX 0700.HK (#505 matched via 700.hk) show Note micro-badges
    const nvdaCardNote = screen.getByTestId("signals-note-badge-504");
    const hkCardNote = screen.getByTestId("signals-note-badge-505");

    expect(nvdaCardNote).toHaveTextContent("Note");
    expect(nvdaCardNote).toHaveAttribute("title", "Wait for 20d SMA pullback below $188.");
    expect(nvdaCardNote).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(nvdaCardNote.querySelector("svg")).not.toBeNull();
    expect(nvdaCardNote.closest("a")).toBeNull();

    expect(hkCardNote).toHaveTextContent("Note");
    expect(hkCardNote).toHaveAttribute(
      "title",
      "Core HKEX compounder — hold through ad-tech ramp.",
    );
    expect(hkCardNote).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(hkCardNote.querySelector("svg")).not.toBeNull();
    expect(hkCardNote.closest("a")).toBeNull();

    expect(screen.queryByTestId("signals-note-badge-501")).not.toBeInTheDocument();

    // Compact View: both Note badges preserve exact title & non-truncating classes and react live to deletion
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");

    const nvdaRowNote = screen.getByTestId("signals-note-badge-504");
    const hkRowNote = screen.getByTestId("signals-note-badge-505");
    expect(nvdaRowNote).toHaveTextContent("Note");
    expect(nvdaRowNote).toHaveAttribute("title", "Wait for 20d SMA pullback below $188.");
    expect(nvdaRowNote).toHaveClass("shrink-0", "whitespace-nowrap");
    expect(nvdaRowNote.querySelector("svg")).not.toBeNull();

    expect(hkRowNote).toHaveTextContent("Note");
    expect(hkRowNote).toHaveAttribute(
      "title",
      "Core HKEX compounder — hold through ad-tech ramp.",
    );
    expect(hkRowNote).toHaveClass("shrink-0", "whitespace-nowrap");

    act(() => {
      removeTickerNote("NVDA");
    });
    expect(screen.queryByTestId("signals-note-badge-504")).not.toBeInTheDocument();
    expect(screen.getByTestId("signals-note-badge-505")).toBeInTheDocument();
  });

  it("enforces strictly default-only Next.js 16 exports, zero .al-glass, zero nested interactive controls, and crisp /profile Not set + Add display name mobile spacing", async () => {
    const signalsSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/page.tsx"),
      "utf8",
    );
    const profileSource = fs.readFileSync(
      path.resolve(__dirname, "../app/profile/page.tsx"),
      "utf8",
    );
    expect(signalsSource).not.toMatch(/\bal-glass\b/);
    expect(profileSource).not.toMatch(/\bal-glass\b/);

    const [signalsModule, profileModule] = await Promise.all([
      import("@/app/signals/page"),
      import("@/app/profile/page"),
    ]);
    expect(Object.keys(signalsModule)).toEqual(["default"]);
    expect(Object.keys(profileModule)).toEqual(["default"]);

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    togglePinnedTicker("0700.HK");
    saveTickerNote("700.hk", "Core Tencent conviction note");

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, HK_TENCENT],
      total: 2,
      page: 1,
      page_size: 12,
    });

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Card View: zero .al-glass, zero nested <a> inside <a>, and personal controls/strips never inside <a>
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll("a a")).toHaveLength(0);
    expect(screen.getByTestId("signals-filter-in-book").closest("a")).toBeNull();
    expect(screen.getByTestId("signals-filter-pinned").closest("a")).toBeNull();
    expect(screen.getByTestId("signals-card-personal-strip-505").closest("a")).toBeNull();
    expect(screen.getByTestId("signals-in-book-badge-505").closest("a")).toBeNull();
    expect(screen.getByTestId("signals-note-badge-505").closest("a")).toBeNull();

    // Compact View: zero .al-glass, zero nested <a> inside <a>, AND zero <button> inside <a>
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelectorAll("a a")).toHaveLength(0);
    expect(container.querySelectorAll("a button")).toHaveLength(0);

    // /profile Identity Display Name row: crisp mobile wrap separation between italicized "Not set" and "Add display name"
    cleanup();
    mockFetchMe.mockResolvedValue({
      id: 1,
      email: "mobile@marketpulse.io",
      username: null,
      saved_sectors: [],
      preferences: {},
      role: "user",
      status: "active",
      picture: null,
      last_login_at: "2026-06-15T12:00:00Z",
      created_at: "2026-01-10T00:00:00Z",
      updated_at: "2026-06-15T12:00:00Z",
    });
    mockFetchAuthConfig.mockResolvedValue({
      google_configured: false,
      dev_login_available: true,
    });
    mockFetchWatchlist.mockResolvedValue([]);
    mockFetchAgents.mockResolvedValue([]);
    mockFetchPerformance.mockResolvedValue({
      counts: { scored: 0, correct: 0, pending: 0 },
      hit_rate: null,
      directional_hit_rate: null,
    });
    mockFetchSignals.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const ProfilePage = profileModule.default;
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const profileRender = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ProfilePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const displayNameRow = await screen.findByTestId("profile-display-name-row");
    expect(profileRender.container.querySelector(".al-glass")).toBeNull();
    expect(profileRender.container.querySelectorAll("a a")).toHaveLength(0);
    expect(profileRender.container.querySelectorAll("a button")).toHaveLength(0);
    expect(displayNameRow).toHaveClass(
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "gap-x-3",
      "gap-y-2",
    );
    const notSetHeading = within(displayNameRow).getByRole("heading", { level: 2 });
    expect(notSetHeading).toHaveTextContent("Not set");
    expect(notSetHeading).toHaveClass("shrink-0", "pr-1.5", "italic");
    const addBtn = within(displayNameRow).getByRole("button", {
      name: /add display name/i,
    });
    expect(addBtn).toHaveClass("shrink-0", "whitespace-nowrap");
  });
});

describe("SignalsPage Noted (N) personal filter & 1-click Copy Digest (Track 113B)", () => {
  it("hides signals-filter-noted when 0 notes exist and shows exact Noted (N) count including HKEX 700.hk -> 0700.HK normalization", async () => {
    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, MSFT_RISK, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 4,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // 0 notes -> completely hidden in both Card View and Compact View
    expect(screen.queryByTestId("signals-filter-noted")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));
    await screen.findAllByTestId("signal-row-desk-badge");
    expect(screen.queryByTestId("signals-filter-noted")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /cards/i }));

    // Add notes for NVDA + HKEX 700.hk (canonicalizes to 0700.HK) -> exact count 2
    act(() => {
      saveTickerNote("nvda", "Watch CoWoS supply allocation update.");
      saveTickerNote("700.hk", "Tencent WeChat AI ad-tech inflection.");
    });

    const notedBtn = screen.getByTestId("signals-filter-noted");
    expect(notedBtn).toHaveTextContent("Noted (2)");
    expect(notedBtn).toHaveAttribute("aria-pressed", "false");
    expect(notedBtn).toHaveClass("print:hidden", "shrink-0", "whitespace-nowrap");
    expect(notedBtn.querySelector("svg")).not.toBeNull();
    expect(notedBtn.className).not.toContain("bg-[#fef9eb]");

    // Adding note on MSFT matches both MSFT cards (4 total) and collapses to 3 under Latest per ticker
    act(() => {
      saveTickerNote("msft", "Monitor Azure capex vs cloud growth.");
    });
    expect(notedBtn).toHaveTextContent("Noted (4)");

    fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
    expect(notedBtn).toHaveTextContent("Noted (3)");
  });

  it("filters cards strictly to noted tickers with brushed-gold active styling, aria-pressed='true', playDeskSound('tick'), toggles back to all, and auto-recovers on note clear", async () => {
    saveTickerNote("700.hk", "Core HKEX compounder thesis note.");
    saveTickerNote("nvda", "Blackwell margin expansion check.");

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, MSFT_RISK, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 4,
      page: 1,
      page_size: 12,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      const notedBtn = screen.getByTestId("signals-filter-noted");
      expect(notedBtn).toHaveTextContent("Noted (2)");
      expect(notedBtn).toHaveAttribute("aria-pressed", "false");

      // Activate Noted filter -> brushed-gold active styling, tick audio, strictly NVDA + 0700.HK
      soundSpy.mockClear();
      fireEvent.click(notedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(notedBtn).toHaveAttribute("aria-pressed", "true");
      expect(notedBtn.className).toContain("border-[var(--al-gold)]");
      expect(notedBtn.className).toContain("bg-[#fef9eb]");
      expect(notedBtn.className).toContain("text-[#7c5a00]");
      expect(notedBtn.className).toContain("dark:bg-[#241d0c]");
      expect(notedBtn.className).toContain("dark:text-[#f5d57a]");

      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);
      expect(screen.getByTestId("signal-card-slot-504")).toBeInTheDocument();
      expect(screen.getByTestId("signal-card-slot-505")).toBeInTheDocument();
      expect(screen.queryByTestId("signal-card-slot-501")).not.toBeInTheDocument();
      expect(screen.queryByTestId("signal-card-slot-502")).not.toBeInTheDocument();

      // Print masthead reflects Noted filter and filtered count
      const masthead = screen.getByTestId("signals-print-masthead");
      expect(masthead).toHaveTextContent("Filters: Noted");
      expect(masthead).toHaveTextContent("Visible: 2 cards");

      // Toggle off -> fires tick, removes active brushed-gold classes, restores all 4 cards
      soundSpy.mockClear();
      fireEvent.click(notedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(notedBtn).toHaveAttribute("aria-pressed", "false");
      expect(notedBtn.className).not.toContain("bg-[#fef9eb]");
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(4);

      // Re-activate Noted filter and clear all notes -> pill hides & all 4 cards auto-recover
      fireEvent.click(notedBtn);
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);
      act(() => {
        clearTickerNotes();
      });
      expect(screen.queryByTestId("signals-filter-noted")).not.toBeInTheDocument();
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(4);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("copies a structured Markdown Signal Archive Digest with [SOURCE:...] stripped via stripCitationTags, plays 'tick', and renders 'Copied digest' with zero duplicate '✓ ' prefix", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const citedMsftBull = makeCard({
      id: 901,
      ticker: "MSFT",
      agent_id: 3,
      signal: "BULLISH",
      conviction: 4,
      confidence: 0.84,
      one_line:
        "Azure AI workloads accelerate above 20d SMA [SOURCE: MSFT 10-Q p.14].",
      created_at: "2026-06-15T12:00:00Z",
    });
    const citedMsftNeutral = makeCard({
      id: 902,
      ticker: "MSFT",
      agent_id: 2,
      signal: "NEUTRAL",
      conviction: 3,
      confidence: 0.78,
      one_line: "Valuation prices in steady cloud cadence | watch margins [SOURCE: Q3 Call].",
      created_at: "2026-06-15T11:30:00Z",
    });
    const citedMsftBear = makeCard({
      id: 903,
      ticker: "MSFT",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 2,
      confidence: 0.72,
      one_line: "Capex ramp pressures near-term FCF [SOURCE: SEC 10-K p.22].",
      created_at: "2026-06-15T11:00:00Z",
    });
    const citedNvdaBull = makeCard({
      id: 904,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 5,
      confidence: 0.91,
      one_line: "CoWoS wafer ramp underpins Blackwell rack beat [SOURCE: TSMC Filing].",
      created_at: "2026-06-15T10:00:00Z",
    });

    mockFetchSignals.mockResolvedValue({
      items: [citedMsftBull, citedMsftNeutral, citedMsftBear, citedNvdaBull],
      total: 4,
      page: 1,
      page_size: 12,
    });

    try {
      renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      const digestBtn = screen.getByTestId("signals-copy-digest-btn");
      expect(digestBtn).toBeEnabled();
      expect(digestBtn).toHaveClass("print:hidden");
      expect(digestBtn).toHaveTextContent("Copy Digest");

      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(digestBtn);
      });

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const md = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("# MarketPulse Signal Archive Digest (US)");
      expect(md).toContain("4 cards · 2 Bullish / 1 Neutral / 1 Bearish");
      expect(md).toContain(
        "| Ticker | Desk | Signal | Conviction | Evidence | Thesis |",
      );
      expect(md).toContain(
        "| MSFT | Momentum | BULLISH | 4/5 | 84% | Azure AI workloads accelerate above 20d SMA. |",
      );
      expect(md).toContain(
        "| MSFT | Value | NEUTRAL | 3/5 | 78% | Valuation prices in steady cloud cadence \\| watch margins. |",
      );
      expect(md).toContain(
        "| MSFT | Risk | BEARISH | 2/5 | 72% | Capex ramp pressures near-term FCF. |",
      );
      expect(md).toContain(
        "| NVDA | Supply Chain | BULLISH | 5/5 | 91% | CoWoS wafer ramp underpins Blackwell rack beat. |",
      );
      expect(md).not.toContain("[SOURCE:");

      // Confirmation uses <Check /> icon + "Copied digest" with strictly ZERO duplicate "✓" text prefix
      expect(digestBtn).toHaveTextContent("Copied digest");
      expect(digestBtn.textContent?.trim()).toBe("Copied digest");
      expect(digestBtn.textContent).not.toContain("✓");
      expect(digestBtn.querySelector("svg")).not.toBeNull();
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("matches copied digest strictly to currently filtered cards (including Noted filter) and disables Copy Digest when list is empty", async () => {
    saveTickerNote("700.hk", "Tencent ad ramp conviction");
    saveTickerNote("nvda", "Blackwell supply thesis");

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 3,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    fireEvent.click(screen.getByTestId("signals-filter-noted"));
    expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);

    await act(async () => {
      fireEvent.click(screen.getByTestId("signals-copy-digest-btn"));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const filteredMd = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(filteredMd).toContain("# MarketPulse Signal Archive Digest (US) — Noted");
    expect(filteredMd).toContain("2 cards · 2 Bullish / 0 Neutral / 0 Bearish");
    expect(filteredMd).toContain("| NVDA | Supply Chain | BULLISH | 5/5 | 91% |");
    expect(filteredMd).toContain("| 0700.HK | Supply Chain | BULLISH | 4/5 | 87% |");
    expect(filteredMd).not.toContain("| MSFT |");

    // Empty state disables Copy Digest cleanly
    cleanup();
    mockFetchSignals.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 12,
    });
    renderSignalsPage();
    expect(
      await screen.findByText(/no signal cards match this filter/i),
    ).toBeInTheDocument();
    expect(screen.getByTestId("signals-copy-digest-btn")).toBeDisabled();
  });

  it("resets Copy Digest confirmation after 1800ms and cleans up pending timeout on unmount", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const { unmount } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const digestBtn = screen.getByTestId("signals-copy-digest-btn");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    try {
      await act(async () => {
        fireEvent.click(digestBtn);
      });
      expect(digestBtn.textContent?.trim()).toBe("Copied digest");
      expect(digestBtn.textContent).not.toContain("✓");

      // Still showing confirmation at 1700ms
      act(() => {
        vi.advanceTimersByTime(1700);
      });
      expect(digestBtn.textContent?.trim()).toBe("Copied digest");

      // Resets cleanly after 1800ms
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(digestBtn.textContent?.trim()).toBe("Copy Digest");

      // Trigger another copy and unmount before 1800ms expires -> cleanup clears pending timer
      await act(async () => {
        fireEvent.click(digestBtn);
      });
      expect(digestBtn.textContent?.trim()).toBe("Copied digest");

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();
    } finally {
      clearTimeoutSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it("enforces strictly default-only Next.js 16 export invariant, zero .al-glass tokens, internal-only digest helper, and mobile-safe non-nested controls", async () => {
    const signalsSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/page.tsx"),
      "utf8",
    );
    expect(signalsSource).not.toMatch(/\bal-glass\b/);
    expect(signalsSource).toContain("function buildSignalsDigestMarkdown(");
    expect(signalsSource).not.toMatch(
      /export\s+(?:async\s+)?(?:function|const|let|var|type|interface|class)\s+/,
    );

    const signalsModule = await import("@/app/signals/page");
    expect(Object.keys(signalsModule)).toEqual(["default"]);

    saveTickerNote("nvda", "Track hyperscaler capex guidance.");
    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const notedBtn = screen.getByTestId("signals-filter-noted");
    const digestBtn = screen.getByTestId("signals-copy-digest-btn");

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(notedBtn.closest("a")).toBeNull();
    expect(digestBtn.closest("a")).toBeNull();
    expect(notedBtn).toHaveClass(
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
      "print:hidden",
    );
    expect(digestBtn).toHaveClass(
      "max-w-full",
      "shrink-0",
      "whitespace-nowrap",
      "print:hidden",
    );
  });
});

describe("SignalsPage Unreviewed (N) triage filter & 1-click Blitz Filtered (N) launcher (Track 133B)", () => {
  it("shows Unreviewed (N), filters out reviewed tickers (including HKEX 700.hk -> 0700.HK) across Card & Compact views, and fires playDeskSound('tick')", async () => {
    markTickerReviewed("MSFT");
    markTickerReviewed("700.hk");

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, MSFT_RISK, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 4,
      page: 1,
      page_size: 12,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      const unreviewedBtn = screen.getByTestId("signals-filter-unreviewed");
      expect(unreviewedBtn).toHaveTextContent("Unreviewed (1)");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
      expect(unreviewedBtn).toHaveAttribute("data-active", "false");
      expect(unreviewedBtn.className).toContain("bg-slate-50");
      expect(unreviewedBtn.className).toContain("dark:bg-[#1e293b]");
      expect(unreviewedBtn.className).not.toContain("bg-[#fef9eb]");

      // Activate Unreviewed -> fires tick, switches to brushed-gold active pill, keeps only NVDA (#504)
      soundSpy.mockClear();
      fireEvent.click(unreviewedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "true");
      expect(unreviewedBtn).toHaveAttribute("data-active", "true");
      expect(unreviewedBtn.className).toContain("border-[var(--al-gold)]");
      expect(unreviewedBtn.className).toContain("bg-[#fef9eb]");
      expect(unreviewedBtn.className).toContain("text-[#7c5a00]");
      expect(unreviewedBtn.className).toContain("dark:bg-[#241d0c]");
      expect(unreviewedBtn.className).toContain("dark:text-[#f5d57a]");

      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(1);
      expect(screen.getByTestId("signal-card-slot-504")).toBeInTheDocument();
      expect(screen.queryByTestId("signal-card-slot-501")).not.toBeInTheDocument();
      expect(screen.queryByTestId("signal-card-slot-502")).not.toBeInTheDocument();
      expect(screen.queryByTestId("signal-card-slot-505")).not.toBeInTheDocument();

      const masthead = screen.getByTestId("signals-print-masthead");
      expect(masthead).toHaveTextContent("Filters: Unreviewed");
      expect(masthead).toHaveTextContent("Visible: 1 card");

      // Switch to Compact View -> still strictly NVDA row
      fireEvent.click(screen.getByRole("button", { name: /compact/i }));
      expect(await screen.findAllByTestId("signal-row-desk-badge")).toHaveLength(1);
      expect(screen.getByTestId("signal-row-504")).toBeInTheDocument();

      // Toggle off -> fires tick, restores all 4 rows
      soundSpy.mockClear();
      fireEvent.click(unreviewedBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
      expect(unreviewedBtn).toHaveAttribute("data-active", "false");
      expect(screen.getAllByTestId("signal-row-desk-badge")).toHaveLength(4);
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("composes Unreviewed (N) cleanly with In Book, direction filters, and Latest per ticker", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 150,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    markTickerReviewed("NVDA");

    const pool = [MSFT_MOMENTUM, MSFT_RISK, NVDA_SUPPLY_CHAIN, HK_TENCENT];
    mockFetchSignals.mockImplementation(
      (params?: { signal?: string; page?: number; page_size?: number }) => {
        const filtered = params?.signal
          ? pool.filter((card) => card.signal === params.signal)
          : pool;
        return Promise.resolve({
          items: filtered,
          total: filtered.length,
          page: params?.page ?? 1,
          page_size: params?.page_size ?? 12,
        });
      },
    );

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const unreviewedBtn = screen.getByTestId("signals-filter-unreviewed");
    const inBookBtn = screen.getByTestId("signals-filter-in-book");
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (3)");
    expect(inBookBtn).toHaveTextContent("In Book (2)");

    // Latest per ticker collapses duplicate MSFT cards so Unreviewed updates 3 -> 2
    fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (2)");
    fireEvent.click(screen.getByTestId("signals-dedupe-toggle"));
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (3)");

    // Compose In Book + Unreviewed -> strictly 0700.HK (#505), excluding reviewed NVDA (#504) & unowned MSFT
    fireEvent.click(inBookBtn);
    fireEvent.click(unreviewedBtn);
    expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(1);
    expect(screen.getByTestId("signal-card-slot-505")).toBeInTheDocument();
    expect(screen.queryByTestId("signal-card-slot-504")).not.toBeInTheDocument();
    expect(screen.getByTestId("signals-print-masthead")).toHaveTextContent(
      "Filters: In Book · Unreviewed",
    );

    // Clear In Book and compose Bullish + Unreviewed -> MSFT_MOMENTUM (#501) + HK_TENCENT (#505)
    fireEvent.click(inBookBtn);
    const directionGroup = screen.getByRole("group", {
      name: /filter signals by direction/i,
    });
    fireEvent.click(within(directionGroup).getByRole("button", { name: /bullish/i }));

    await waitFor(() => {
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);
    });
    expect(screen.getByTestId("signal-card-slot-501")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-slot-505")).toBeInTheDocument();
    expect(screen.queryByTestId("signal-card-slot-504")).not.toBeInTheDocument();
    expect(screen.queryByTestId("signal-card-slot-502")).not.toBeInTheDocument();
  });

  it("auto-clears Unreviewed filter cleanly when all visible tickers are marked reviewed", async () => {
    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN],
      total: 2,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const unreviewedBtn = screen.getByTestId("signals-filter-unreviewed");
    expect(unreviewedBtn).toHaveTextContent("Unreviewed (2)");
    fireEvent.click(unreviewedBtn);
    expect(unreviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);

    // Mark first ticker reviewed -> count drops to 1 and only NVDA stays visible
    act(() => {
      markTickerReviewed("MSFT");
    });
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (1)",
    );
    expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(1);
    expect(screen.getByTestId("signal-card-slot-504")).toBeInTheDocument();

    // Mark last unreviewed ticker reviewed -> pill hides and all cards auto-recover cleanly
    act(() => {
      markTickerReviewed("NVDA");
    });
    expect(screen.queryByTestId("signals-filter-unreviewed")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);
    expect(screen.getByTestId("signal-card-slot-501")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-slot-504")).toBeInTheDocument();
  });

  it("clears Unreviewed filter via both toolbar Reset and empty-state Clear filters", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 150,
      currency: "USD",
    });
    markTickerReviewed("NVDA");

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN],
      total: 2,
      page: 1,
      page_size: 12,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      const unreviewedBtn = screen.getByTestId("signals-filter-unreviewed");
      fireEvent.click(unreviewedBtn);
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "true");
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(1);

      // Toolbar Reset clears Unreviewed and plays tick
      soundSpy.mockClear();
      fireEvent.click(screen.getByRole("button", { name: /^reset$/i }));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);

      // Compose In Book (NVDA, reviewed) + Unreviewed (MSFT) -> 0 cards -> empty-state Clear filters recovers all
      fireEvent.click(screen.getByTestId("signals-filter-in-book"));
      fireEvent.click(unreviewedBtn);
      expect(
        screen.getByText(/no signal cards match this filter/i),
      ).toBeInTheDocument();
      expect(
        screen.queryByTestId("signals-blitz-filtered-btn"),
      ).not.toBeInTheDocument();

      soundSpy.mockClear();
      fireEvent.click(screen.getByTestId("signals-clear-filters-btn"));
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(unreviewedBtn).toHaveAttribute("aria-pressed", "false");
      expect(screen.getAllByTestId("signal-card-desk-badge")).toHaveLength(2);
      expect(screen.getByTestId("signals-blitz-filtered-btn")).toHaveTextContent(
        "Blitz Filtered (2)",
      );
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("updates Blitz Filtered (N) unique ticker count dynamically across filters and hides during loading or at 0 results", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 150,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    saveTickerNote("msft", "Watch Azure AI capex cadence.");
    markTickerReviewed("NVDA");

    const pool = [
      MSFT_MOMENTUM,
      MSFT_RISK,
      MSFT_VALUE,
      NVDA_SUPPLY_CHAIN,
      HK_TENCENT,
    ];
    mockFetchSignals.mockImplementation(
      (params?: { ticker?: string; signal?: string; page?: number; page_size?: number }) => {
        const filtered = pool.filter((card) => {
          if (params?.signal && card.signal !== params.signal) return false;
          if (params?.ticker && !card.ticker.includes(params.ticker)) return false;
          return true;
        });
        return Promise.resolve({
          items: filtered,
          total: filtered.length,
          page: params?.page ?? 1,
          page_size: params?.page_size ?? 12,
        });
      },
    );

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // 5 cards across 3 unique tickers (MSFT x3, NVDA, 0700.HK) -> Blitz Filtered (3)
    expect(screen.getByTestId("signals-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (3)",
    );

    // In Book (NVDA + 0700.HK) -> Blitz Filtered (2)
    fireEvent.click(screen.getByTestId("signals-filter-in-book"));
    expect(screen.getByTestId("signals-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (2)",
    );

    // In Book + Unreviewed (0700.HK only since NVDA is reviewed) -> Blitz Filtered (1)
    fireEvent.click(screen.getByTestId("signals-filter-unreviewed"));
    expect(screen.getByTestId("signals-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (1)",
    );

    // Noted (3 MSFT cards -> 1 unique ticker) -> Blitz Filtered (1)
    fireEvent.click(screen.getByTestId("signals-filter-noted"));
    expect(screen.getByTestId("signals-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (1)",
    );

    // Search non-matching ticker -> 0 results -> button hides cleanly
    fireEvent.change(screen.getByLabelText("Filter signals by ticker"), {
      target: { value: "ZZZZ" },
    });
    expect(
      await screen.findByText(/no signal cards match this filter/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("signals-blitz-filtered-btn"),
    ).not.toBeInTheDocument();

    // While loading, Blitz Filtered button stays hidden
    cleanup();
    mockFetchSignals.mockReturnValue(new Promise(() => {}));
    renderSignalsPage();
    expect(
      screen.queryByTestId("signals-blitz-filtered-btn"),
    ).not.toBeInTheDocument();
  });

  it("launches InstantThesisPulseModal from Blitz Filtered (N) on first filtered ticker, steps strictly through filtered tickerQueue, and plays playDeskSound('tick')", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 150,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "700.hk",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, MSFT_RISK, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 4,
      page: 1,
      page_size: 12,
    });

    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    try {
      renderSignalsPage();
      await screen.findAllByTestId("signal-card-desk-badge");

      // Filter strictly to In Book (NVDA, 0700.HK — excludes MSFT)
      fireEvent.click(screen.getByTestId("signals-filter-in-book"));
      const blitzBtn = screen.getByTestId("signals-blitz-filtered-btn");
      expect(blitzBtn).toHaveTextContent("Blitz Filtered (2)");

      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(blitzBtn);
        await Promise.resolve();
      });
      expect(soundSpy).toHaveBeenCalledWith("tick");

      const drawer = screen.getByTestId("instant-brief-drawer");
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 2");

      const dots = within(
        within(drawer).getByTestId("instant-brief-dots"),
      ).getAllByRole("button");
      expect(dots.map((btn) => btn.getAttribute("data-ticker"))).toEqual([
        "NVDA",
        "0700.HK",
      ]);

      // Step to 0700.HK (2 / 2)
      await act(async () => {
        fireEvent.click(
          within(drawer).getByRole("button", { name: "Next stock in brief" }),
        );
        await Promise.resolve();
      });
      expect(
        within(drawer).getByRole("heading", { name: "0700.HK" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("2 / 2");

      // Stepping again wraps to NVDA (never visits excluded MSFT)
      await act(async () => {
        fireEvent.click(
          within(drawer).getByRole("button", { name: "Next stock in brief" }),
        );
        await Promise.resolve();
      });
      expect(
        within(drawer).getByRole("heading", { name: "NVDA" }),
      ).toBeInTheDocument();
      expect(
        within(drawer).getByTestId("instant-brief-stepper-position"),
      ).toHaveTextContent("1 / 2");
    } finally {
      soundSpy.mockRestore();
    }
  });

  it("preserves active sort order (Newest vs Highest Evidence) in the Blitz Filtered (N) ticker queue", async () => {
    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 3,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Default Newest sort: MSFT (12:00) -> NVDA (10:00) -> 0700.HK (09:00)
    await act(async () => {
      fireEvent.click(screen.getByTestId("signals-blitz-filtered-btn"));
      await Promise.resolve();
    });
    let drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "MSFT" }),
    ).toBeInTheDocument();
    expect(
      within(within(drawer).getByTestId("instant-brief-dots"))
        .getAllByRole("button")
        .map((btn) => btn.getAttribute("data-ticker")),
    ).toEqual(["MSFT", "NVDA", "0700.HK"]);

    fireEvent.click(
      within(drawer).getByRole("button", { name: "Close instant brief" }),
    );
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // Switch to Highest Evidence sort: NVDA (91%) -> 0700.HK (87%) -> MSFT (84%)
    fireEvent.click(screen.getByRole("button", { name: /highest evidence/i }));
    await act(async () => {
      fireEvent.click(screen.getByTestId("signals-blitz-filtered-btn"));
      await Promise.resolve();
    });
    drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(within(drawer).getByTestId("instant-brief-dots"))
        .getAllByRole("button")
        .map((btn) => btn.getAttribute("data-ticker")),
    ).toEqual(["NVDA", "0700.HK", "MSFT"]);
  });

  it("snapshots Blitz Filtered queue mid-blitz under Unreviewed filter and resets queue override on modal close for card 30s clicks", async () => {
    markTickerReviewed("0700.HK");

    mockFetchSignals.mockResolvedValue({
      items: [MSFT_MOMENTUM, NVDA_SUPPLY_CHAIN, HK_TENCENT],
      total: 3,
      page: 1,
      page_size: 12,
    });

    renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    // Activate Unreviewed (2) -> MSFT, NVDA -> launch Blitz Filtered (2)
    fireEvent.click(screen.getByTestId("signals-filter-unreviewed"));
    expect(screen.getByTestId("signals-blitz-filtered-btn")).toHaveTextContent(
      "Blitz Filtered (2)",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("signals-blitz-filtered-btn"));
      await Promise.resolve();
    });

    const drawer = screen.getByTestId("instant-brief-drawer");
    expect(
      within(drawer).getByRole("heading", { name: "MSFT" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");

    // Mark MSFT reviewed inside drawer: snapshotted queue stays 2 items so Next steps smoothly to NVDA
    fireEvent.click(within(drawer).getByTestId("instant-brief-mark-reviewed"));
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 2");

    await act(async () => {
      fireEvent.click(
        within(drawer).getByRole("button", { name: "Next stock in brief" }),
      );
      await Promise.resolve();
    });
    expect(
      within(drawer).getByRole("heading", { name: "NVDA" }),
    ).toBeInTheDocument();
    expect(
      within(drawer).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("2 / 2");

    // Close modal -> resets blitzQueueOverride cleanly
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Close instant brief" }),
    );
    expect(screen.queryByTestId("instant-brief-drawer")).not.toBeInTheDocument();

    // Clear Unreviewed filter (all 3 tickers visible) and click card-level 30s -> uses full 3-ticker queue
    fireEvent.click(screen.getByTestId("signals-filter-unreviewed"));
    const card30sButtons = screen.getAllByTestId("signal-card-30s-btn");
    await act(async () => {
      fireEvent.click(card30sButtons[0]);
      await Promise.resolve();
    });

    const reopened = screen.getByTestId("instant-brief-drawer");
    expect(
      within(reopened).getByTestId("instant-brief-stepper-position"),
    ).toHaveTextContent("1 / 3");
    expect(
      within(within(reopened).getByTestId("instant-brief-dots"))
        .getAllByRole("button")
        .map((btn) => btn.getAttribute("data-ticker")),
    ).toEqual(["MSFT", "NVDA", "0700.HK"]);
  });

  it("enforces strictly default-only export, zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, print:hidden, and mobile-safe layout on Unreviewed & Blitz Filtered controls", async () => {
    const signalsModule = await import("@/app/signals/page");
    expect(Object.keys(signalsModule)).toEqual(["default"]);

    const signalsSource = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/page.tsx"),
      "utf8",
    );
    expect(signalsSource).not.toMatch(/\bal-glass\b/);
    expect(signalsSource).not.toMatch(/\bbackdrop-blur\b/);
    expect(signalsSource).not.toMatch(
      /export\s+(?:async\s+)?(?:function|const|let|var|type|interface|class)\s+/,
    );

    const { container } = renderSignalsPage();
    await screen.findAllByTestId("signal-card-desk-badge");

    const unreviewedBtn = screen.getByTestId("signals-filter-unreviewed");
    fireEvent.click(unreviewedBtn);
    const blitzBtn = screen.getByTestId("signals-blitz-filtered-btn");

    // Zero .al-glass or backdrop-blur anywhere in rendered DOM
    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Print hiding, mobile wrapping, solid brushed-gold highlight, icon presence, and zero duplicate ✓
    for (const control of [unreviewedBtn, blitzBtn]) {
      expect(control.closest("a")).toBeNull();
      expect(control).toHaveClass(
        "al-print-hide",
        "print:hidden",
        "whitespace-nowrap",
        "shrink-0",
        "max-w-full",
      );
      expect(control.className).toContain("border-[var(--al-gold)]");
      expect(control.className).toContain("bg-[#fef9eb]");
      expect(control.className).toContain("text-[#7c5a00]");
      expect(control.className).toContain("dark:bg-[#241d0c]");
      expect(control.className).toContain("dark:text-[#f5d57a]");
      expect(control.textContent).not.toContain("✓");
      expect(control.querySelector("svg")).not.toBeNull();
    }

    const primaryRow = unreviewedBtn.parentElement as HTMLElement;
    const secondaryActionGroup = blitzBtn.parentElement as HTMLElement;
    for (const row of [primaryRow, secondaryActionGroup]) {
      expect(row.className).toContain("flex-wrap");
      expect(row.className).toContain("min-w-0");
      expect(row.className).toContain("max-w-full");
    }
  });
});
