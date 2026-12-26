/**
 * Cycle 175 (Track 175B — 167th Vitest Suite):
 * Unit, integration & static-guard tests for the LIVE `/signals` Quick-Inspect
 * Drawer (`SignalQuickInspectDrawer` inside `app/signals/page.tsx`):
 * - Strict Next.js 16 default-only export on `app/signals/page.tsx`
 * - 1-Click `Mark Reviewed` / `Reviewed` (HKT daily triage sync via `commute-review-store`
 *   and `canonicalizeInspectTicker` HKEX alias syncing `700.HK` <-> `0700.HK`)
 * - 1-Click `Open Desk →` pill (`/tickers?ticker=...`) closing drawer + audio cue
 * - Full backward compatibility with `Copy Brief`, `Ask Chat`, `Open Full Memo`,
 *   Prev/Next & `ArrowLeft`/`ArrowRight` stepping, `J`/`K`/`I`/`Escape` keyboard triage,
 *   Cards & Compact views, and solid editorial surface hygiene (zero `.al-glass` / `backdrop-blur`).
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
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import * as SignalsPageModule from "@/app/signals/page";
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
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
}));

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & semiconductor checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Valuation & margin-of-safety checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Momentum Analyst",
    description: "Trend & technical breakout checks",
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
    id: 501,
    ticker: "NVDA",
    run_id: "run-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler rack orders expand CoWoS utilization into 2H.",
    key_catalyst: "Advanced packaging capacity ramp exceeds Q3 guidance.",
    key_risk: "Export licensing delays slow regional data-center shipments.",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        id: "src-1",
        title: "NVIDIA FY26 Form 10-K",
        domain: "sec.gov",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/10k.htm",
        page_number: 42,
        section_path: "Item 7 > Data Center Revenue",
        quote: "Data center compute revenue grew 94% year-over-year.",
      },
    ],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    analysis_text:
      "## THESIS\nHyperscaler rack orders expand CoWoS utilization into 2H.",
    created_at: "2026-12-20T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

const NVDA_CARD = makeCard({
  id: 501,
  ticker: "NVDA",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  confidence: 0.91,
  created_at: "2026-12-20T12:00:00Z",
});

const MSFT_CARD = makeCard({
  id: 502,
  ticker: "MSFT",
  agent_id: 3,
  signal: "NEUTRAL",
  conviction: 3,
  confidence: 0.82,
  one_line: "Azure AI workloads offset elevated datacenter capex depreciation.",
  analysis_text:
    "## THESIS\nAzure AI workloads offset elevated datacenter capex depreciation.",
  created_at: "2026-12-20T11:00:00Z",
});

const HK_TENCENT_CARD = makeCard({
  id: 503,
  ticker: "0700.HK",
  agent_id: 2,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.87,
  one_line: "WeChat Video Accounts AI ad targeting lifts monetization run-rate.",
  analysis_text:
    "## THESIS\nWeChat Video Accounts AI ad targeting lifts monetization run-rate.",
  created_at: "2026-12-20T10:00:00Z",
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

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function seedReviewed(tickers: string[]): void {
  window.localStorage.setItem(
    getCommuteReviewedStorageKey(),
    JSON.stringify(tickers),
  );
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function mockCards(items: SignalCard[]): void {
  mockFetchSignals.mockResolvedValue({
    items,
    total: items.length,
    page: 1,
    page_size: 12,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignalCard.mockResolvedValue(null);
  mockFetchPerformance.mockResolvedValue(null);
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-20T12:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766232000,
    count: 0,
    rows: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-20T12:00:00Z",
    source: "yfinance",
    cached: true,
  });
  mockCards([NVDA_CARD, MSFT_CARD, HK_TENCENT_CARD]);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("SignalsPage Quick-Inspect Drawer Mark Reviewed & Open Desk (Cycle 175B)", () => {
  // 1
  it("enforces strict Next.js 16 default-only export on app/signals/page.tsx", () => {
    expect(Object.keys(SignalsPageModule)).toEqual(["default"]);
    expect(typeof SignalsPageModule.default).toBe("function");
  });

  // 2
  it("renders Mark Reviewed and Open Desk link alongside Copy Brief, Ask Chat, and Open Full Memo when Quick-Inspect opens", async () => {
    renderSignalsPage();

    const inspectBtn = await screen.findByRole("button", {
      name: "Quick inspect NVDA signal #501",
    });
    fireEvent.click(inspectBtn);

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const footer = within(dialog).getByTestId("signals-drawer-footer");

    const reviewedBtn = within(footer).getByTestId("signals-drawer-reviewed-btn");
    expect(reviewedBtn.tagName).toBe("BUTTON");
    expect(reviewedBtn).toHaveAttribute("type", "button");
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");
    expect(reviewedBtn.textContent).not.toContain("✓");
    expect(reviewedBtn.textContent).not.toContain("✔");
    expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(reviewedBtn.className).toContain("border-[var(--al-outline)]");
    expect(reviewedBtn.className).toContain("bg-[var(--al-surface-elevated)]");

    const deskLink = within(footer).getByTestId("signals-drawer-open-desk-link");
    expect(deskLink.tagName).toBe("A");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(deskLink).toHaveTextContent("Open Desk →");

    expect(
      within(footer).getByRole("button", { name: /copy brief/i }),
    ).toBeInTheDocument();
    expect(
      within(footer).getByRole("button", { name: /ask chat/i }),
    ).toBeInTheDocument();
    expect(
      within(footer).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/501");
  });

  // 3
  it("persists canonical ticker to commute-review-store, flips to solid Light/Dark emerald Reviewed with single SVG and zero duplicate checkmarks, and plays complete sound", async () => {
    mockCards([
      makeCard({ id: 501, ticker: "nvda" }),
      MSFT_CARD,
      HK_TENCENT_CARD,
    ]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect nvda signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const btn = within(dialog).getByTestId("signals-drawer-reviewed-btn");

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn).not.toHaveTextContent("Mark Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.textContent).not.toContain("✔");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);

    // Solid Light/Dark emerald classes
    expect(btn.className).toContain("border-emerald-300");
    expect(btn.className).toContain("bg-emerald-50");
    expect(btn.className).toContain("text-emerald-800");
    expect(btn.className).toContain("hover:border-emerald-500");
    expect(btn.className).toContain("hover:bg-emerald-100");
    expect(btn.className).toContain("focus-visible:ring-emerald-500");
    expect(btn.className).toContain("dark:border-emerald-700");
    expect(btn.className).toContain("dark:bg-[#0f2922]");
    expect(btn.className).toContain("dark:text-emerald-200");
    expect(btn.className).toContain("dark:hover:border-emerald-500");
    expect(btn.className).toContain("dark:hover:bg-[#14352c]");

    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  // 4
  it("syncs live with the /signals Unreviewed counter and card Reviewed badge when toggling inside the drawer", async () => {
    renderSignalsPage();

    const unreviewedPill = await screen.findByTestId("signals-filter-unreviewed");
    expect(unreviewedPill).toHaveTextContent("Unreviewed (3)");
    expect(
      screen.queryByTestId("signal-card-reviewed-badge"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Quick inspect NVDA signal #501" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const reviewedBtn = within(dialog).getByTestId("signals-drawer-reviewed-btn");

    // Mark NVDA reviewed -> Unreviewed drops 3 -> 2 and NVDA card displays Reviewed badge
    fireEvent.click(reviewedBtn);
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (2)",
    );
    const cardBadges = screen.getAllByTestId("signal-card-reviewed-badge");
    expect(cardBadges).toHaveLength(1);
    expect(cardBadges[0]).toHaveAttribute("aria-label", "Reviewed today");

    // Unmark NVDA -> Unreviewed restores 2 -> 3 and card badge clears
    fireEvent.click(reviewedBtn);
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (3)",
    );
    expect(
      screen.queryByTestId("signal-card-reviewed-badge"),
    ).not.toBeInTheDocument();
  });

  // 5
  it("unmarks an already-reviewed ticker back to Mark Reviewed, clears storage, and plays tick sound", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const btn = within(dialog).getByTestId("signals-drawer-reviewed-btn");

    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(soundSpy).toHaveBeenCalledWith("complete");

    soundSpy.mockClear();
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  // 6
  it("matches pre-reviewed HKEX alias 700.HK on a 0700.HK card, encodes /tickers?ticker=0700.HK, and unmarks cleanly", async () => {
    seedReviewed(["700.HK"]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSignalsPage();

    // Unreviewed pill starts at 2 (NVDA + MSFT unreviewed; 0700.HK matched via 700.HK alias)
    expect(await screen.findByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (2)",
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Quick inspect 0700.HK signal #503",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const btn = within(dialog).getByTestId("signals-drawer-reviewed-btn");
    const deskLink = within(dialog).getByTestId("signals-drawer-open-desk-link");

    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (3)",
    );
  });

  // 7
  it("clears all duplicate HKEX alias keys on unmark and writes canonical 0700.HK when re-marking an unpadded 700.HK card", async () => {
    seedReviewed(["700.HK", "00700.HK", "0700.HK", "MSFT"]);
    mockCards([
      makeCard({ id: 701, ticker: "700.HK", created_at: "2026-12-20T12:00:00Z" }),
      MSFT_CARD,
    ]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect 700.HK signal #701",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const btn = within(dialog).getByTestId("signals-drawer-reviewed-btn");
    const deskLink = within(dialog).getByTestId("signals-drawer-open-desk-link");

    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    // Unmark deletes all 3 Tencent alias variants while keeping MSFT untouched
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(readStoredReviewed()).toEqual(["MSFT"]);

    // Re-marking unpadded 700.HK persists canonical 0700.HK
    soundSpy.mockClear();
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["MSFT", "0700.HK"]);
  });

  // 8
  it("live-syncs Reviewed state inside an open drawer on external commute-review-store events and cross-tab storage events", async () => {
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect MSFT signal #502",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const btn = within(dialog).getByTestId("signals-drawer-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Same-tab external custom event
    act(() => {
      seedReviewed(["MSFT"]);
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (2)",
    );

    // Cross-tab clear via StorageEvent
    act(() => {
      window.localStorage.removeItem(getCommuteReviewedStorageKey());
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: getCommuteReviewedStorageKey(),
          newValue: null,
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (3)",
    );
  });

  // 9
  it("dynamically updates Reviewed state, Open Desk href, Open Full Memo href, and quick-inspect-position when stepping Prev/Next", async () => {
    seedReviewed(["NVDA", "700.HK"]);
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });

    // 1 / 3: NVDA (reviewed)
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "1 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(dialog).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/501");

    // Step Next -> 2 / 3: MSFT (unreviewed)
    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveTextContent("Mark Reviewed");
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(
      within(dialog).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/502");

    // Step Next -> 3 / 3: 0700.HK (reviewed via 700.HK alias)
    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "3 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveTextContent("Reviewed");
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(
      within(dialog).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/503");

    // Step Prev -> back to 2 / 3: MSFT (unreviewed)
    fireEvent.click(
      within(dialog).getByRole("button", { name: /previous signal/i }),
    );
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");
  });

  // 10
  it("preserves J/K/I/Escape keyboard triage and ArrowRight/ArrowLeft stepping with live Reviewed and Open Desk updates", async () => {
    seedReviewed(["0700.HK"]);
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      value: vi.fn(),
      configurable: true,
      writable: true,
    });

    renderSignalsPage();
    await screen.findByRole("button", { name: "Quick inspect NVDA signal #501" });

    // J moves to card 0 (NVDA), J moves to card 1 (MSFT), I opens Quick-Inspect on MSFT
    fireEvent.keyDown(document, { key: "j" });
    fireEvent.keyDown(document, { key: "j" });
    fireEvent.keyDown(document, { key: "i" });

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");

    // ArrowRight -> 3 / 3 (0700.HK, reviewed)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "3 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    // ArrowLeft -> back to 2 / 3 (MSFT, unreviewed)
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );

    // Escape closes drawer cleanly
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
  });

  // 11
  it("closes the drawer and plays tick desk audio when clicking Open Desk link", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const deskLink = within(dialog).getByTestId("signals-drawer-open-desk-link");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");

    fireEvent.click(deskLink);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
  });

  // 12
  it("encodes padded HKEX and special-character symbols cleanly on Open Desk href", async () => {
    mockCards([
      makeCard({ id: 801, ticker: " 700.hk ", created_at: "2026-12-20T12:00:00Z" }),
      makeCard({ id: 802, ticker: "BRK/B", created_at: "2026-12-20T11:00:00Z" }),
      makeCard({ id: 803, ticker: "^HSI", created_at: "2026-12-20T10:00:00Z" }),
    ]);

    renderSignalsPage();

    const firstSlot = await screen.findByTestId("signal-card-slot-801");
    fireEvent.click(
      within(firstSlot).getByRole("button", { name: /quick inspect/i }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=BRK%2FB");

    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(
      within(dialog).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=%5EHSI");
  });

  // 13
  it("works end-to-end from Compact View, syncing signal-row-reviewed-badge and Unreviewed count and closing on Open Desk", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderSignalsPage();

    await screen.findByRole("button", { name: "Quick inspect NVDA signal #501" });
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));

    const rowInspectBtn = await screen.findByRole("button", {
      name: "Quick inspect 0700.HK signal #503",
    });
    fireEvent.click(rowInspectBtn);

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const reviewedBtn = within(dialog).getByTestId("signals-drawer-reviewed-btn");
    const deskLink = within(dialog).getByTestId("signals-drawer-open-desk-link");

    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");

    soundSpy.mockClear();
    fireEvent.click(reviewedBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (2)",
    );

    const rowBadges = screen.getAllByTestId("signal-row-reviewed-badge");
    expect(rowBadges).toHaveLength(1);
    expect(rowBadges[0]).toHaveAttribute("aria-label", "Reviewed today");

    soundSpy.mockClear();
    fireEvent.click(deskLink);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
  });

  // 14
  it("preserves Copy Brief and Ask Chat behavior inside the updated drawer footer", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });

    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole("button", { name: /copy brief/i }),
      );
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain("# NVDA — BULLISH");
    expect(
      within(dialog).getByRole("button", { name: /copied brief/i }),
    ).toBeInTheDocument();

    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(dialog).getByRole("button", { name: /ask chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock
        .calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(evt.detail).toEqual({ ticker: "NVDA", cardId: 501 });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
  });

  // 15
  it("syncs Reviewed state across sibling specialist cards sharing the same ticker and updates Unreviewed count accurately", async () => {
    const msftRisk = makeCard({
      id: 602,
      ticker: "MSFT",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
      created_at: "2026-12-20T10:30:00Z",
    });
    mockCards([MSFT_CARD, msftRisk, NVDA_CARD]);

    renderSignalsPage();

    expect(await screen.findByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (3)",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Quick inspect MSFT signal #502" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });

    // Newest sort orders NVDA (12:00, 1/3) -> MSFT #502 (11:00, 2/3) -> MSFT #602 (10:30, 3/3)
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );

    // Mark MSFT reviewed from card #502 -> both MSFT cards (#502 & #602) become reviewed, leaving 1 unreviewed (NVDA)
    fireEvent.click(within(dialog).getByTestId("signals-drawer-reviewed-btn"));
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (1)",
    );
    expect(screen.getAllByTestId("signal-card-reviewed-badge")).toHaveLength(2);

    // Step Next to sibling MSFT card #602 (3 / 3) -> already reflects Reviewed
    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "3 / 3",
    );
    expect(within(dialog).getByText("#602")).toBeInTheDocument();
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(dialog).getByTestId("signals-drawer-reviewed-btn"),
    ).toHaveTextContent("Reviewed");
  });

  // 16
  it("disables Mark Reviewed and omits Open Desk link safely when a card has a blank whitespace ticker", async () => {
    mockCards([makeCard({ id: 901, ticker: "   " })]);

    renderSignalsPage();

    const slot = await screen.findByTestId("signal-card-slot-901");
    fireEvent.click(
      within(slot).getByRole("button", { name: /quick inspect/i }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const footer = within(dialog).getByTestId("signals-drawer-footer");
    const reviewedBtn = within(footer).getByTestId("signals-drawer-reviewed-btn");

    expect(reviewedBtn).toBeDisabled();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(
      within(footer).queryByTestId("signals-drawer-open-desk-link"),
    ).not.toBeInTheDocument();
    expect(
      within(footer).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/901");
  });

  // 17
  it("enforces mobile-safe min-w-0 max-w-full flex-wrap footer layout with zero .al-glass and zero backdrop-blur in rendered DOM", async () => {
    seedReviewed(["0700.HK"]);
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect 0700.HK signal #503",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const backdrop = dialog.parentElement as HTMLElement;
    const footer = within(dialog).getByTestId("signals-drawer-footer");
    const reviewedBtn = within(footer).getByTestId("signals-drawer-reviewed-btn");
    const deskLink = within(footer).getByTestId("signals-drawer-open-desk-link");
    const buttonGroup = reviewedBtn.parentElement as HTMLElement;

    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(buttonGroup.className).toContain("flex");
    expect(buttonGroup.className).toContain("min-w-0");
    expect(buttonGroup.className).toContain("max-w-full");
    expect(buttonGroup.className).toContain("flex-wrap");

    for (const pill of [reviewedBtn, deskLink]) {
      expect(pill.className).toContain("min-w-0");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");
    }

    for (const root of [backdrop, dialog]) {
      expect(root.className).not.toContain("al-glass");
      expect(root.className).not.toContain("backdrop-blur");
      expect(root.querySelector(".al-glass")).toBeNull();
      const blurred = Array.from(root.querySelectorAll("*")).filter((el) =>
        (el.getAttribute("class") ?? "").includes("backdrop-blur"),
      );
      expect(blurred).toHaveLength(0);
    }
  });

  // 18
  it("static source guard enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and default-only export in app/signals/page.tsx", () => {
    const sourcePath = path.resolve(__dirname, "../app/signals/page.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    expect(source).toContain("canonicalizeInspectTicker");
    expect(source).toContain("useCommuteReviewed");
    expect(source).toContain('data-testid="signals-drawer-reviewed-btn"');
    expect(source).toContain('data-testid="signals-drawer-open-desk-link"');

    const drawerStart = source.indexOf("function SignalQuickInspectDrawer(");
    const pageStart = source.indexOf("export default function SignalsPage()");
    expect(drawerStart).toBeGreaterThan(-1);
    expect(pageStart).toBeGreaterThan(drawerStart);
    const drawerSource = source.slice(drawerStart, pageStart);
    expect(drawerSource).not.toContain("Reviewed ✓");
    expect(drawerSource).not.toContain("Reviewed ✔");
    expect(drawerSource).not.toContain("✓");
    expect(drawerSource).not.toContain("✔");

    const exportLines = source
      .split(/\r?\n/)
      .filter((line) => /^\s*export\b/.test(line));
    expect(exportLines).toEqual(["export default function SignalsPage() {"]);
  });
});
