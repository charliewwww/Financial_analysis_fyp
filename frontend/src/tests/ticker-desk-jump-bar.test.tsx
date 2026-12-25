/**
 * Unit + integration tests for Cycle 74 Track 74B:
 * Sticky Single-Stock Section Quick-Jump Ribbon (`TickerDeskJumpBar`)
 * + Power-User Shortcuts (`B` Buy Check / `P` Trade Plan) on `/tickers`
 * + `KeyboardShortcuts` `?` documentation.
 */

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
  resolveNextCycledTicker,
  selectDeskJumpComparePeer,
  TickerDeskJumpBar,
} from "@/components/TickerDeskJumpBar";
import { KeyboardShortcuts } from "@/components/KeyboardShortcuts";
import { OPEN_EVIDENCE_CHAT_EVENT, type OpenEvidenceChatDetail } from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  removePortfolioHolding,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import type { AgentSummary, SignalCard } from "@/types/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/tickers",
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchRuns: vi.fn(),
  fetchRun: vi.fn(),
  fetchMe: vi.fn(),
  fetchMarkets: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketSectorCatalog: vi.fn(),
  fetchModelCatalog: vi.fn(),
  fetchVectorDbStats: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
  createBatch: vi.fn(),
  fetchChiefVerdict: vi.fn(),
  triggerBoardRun: vi.fn(),
  triggerSectorSynthesis: vi.fn(),
}));

const CORE_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Momentum lens",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

const HYDRATED_NVDA_CARD: SignalCard = {
  id: 901,
  ticker: "NVDA",
  run_id: "run-901",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 4,
  one_line: "Blackwell rack demand remains resilient.",
  key_catalyst: "Data center backlog extending through FY27.",
  key_risk: "Break below $130 invalidates trend.",
  confidence: 0.86,
  signal_type: "supply_chain",
  conviction_stated: true,
  validation_score: "9/10",
  supply_chain_impact: [],
  sources: [
    {
      url: "https://reuters.com/nvda",
      title: "Reuters",
      domain: "reuters.com",
    },
  ],
  numerical_claims: [],
  price_snapshot: [
    {
      ticker: "NVDA",
      currency: "USD",
      price: 150,
      change_1d_pct: 2.4,
    },
  ],
  technical_snapshot: [
    {
      ticker: "NVDA",
      sma_20: 139.31,
      sma_50: 130,
      support_level: 130,
      resistance_level: 178,
      rsi_14: 64,
    },
  ],
  sector_context: null,
  created_at: "2026-06-12T10:00:00Z",
  status: "active",
};

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

async function setupTickerBoardMocks() {
  const api = await import("@/lib/api");
  vi.mocked(api.fetchMe).mockResolvedValue({
    id: 1,
    email: "pm@fund.io",
    username: "PM",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue(CORE_AGENTS);
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [HYDRATED_NVDA_CARD],
    total: 1,
    page: 1,
    page_size: 50,
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(HYDRATED_NVDA_CARD);
  vi.mocked(api.fetchRuns).mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 8,
  });
  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchMarkets).mockResolvedValue([]);
  vi.mocked(api.fetchMarketSectorCatalog).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    sectors: [],
  });
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-06-12T10:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1749722400,
    count: 0,
    rows: [],
  });
}

const originalIntersectionObserver = window.IntersectionObserver;
const originalMatchMedia = window.matchMedia;

beforeEach(async () => {
  window.localStorage.clear();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  mockPush.mockReset();
  const { clearTickerHeroCatalystCache, clearTickerHeroQuoteCache } =
    await import("@/components/TickerBoard");
  clearTickerHeroCatalystCache();
  clearTickerHeroQuoteCache();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  window.localStorage.clear();
  document.body.style.overflow = "";
  Object.defineProperty(window, "IntersectionObserver", {
    value: originalIntersectionObserver,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(window, "matchMedia", {
    value: originalMatchMedia,
    configurable: true,
    writable: true,
  });
});

// ── 1. TickerDeskJumpBar Unit Tests ───────────────────────────────────────────

describe("TickerDeskJumpBar", () => {
  it("renders solid-opaque sticky surface (zero al-glass/backdrop-blur, print:hidden), ticker badge, all 4 jump pills, and Buy Check + Ask Chat utilities", () => {
    const onOpenBuyCheck = vi.fn();
    render(
      <TickerDeskJumpBar
        ticker="0700.HK"
        leadCardId={42}
        onOpenBuyCheck={onOpenBuyCheck}
      />,
    );

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    expect(bar).toBeInTheDocument();
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("top-[60px]");
    expect(bar.className).toContain("z-30");
    expect(bar.className).toContain("print:hidden");
    expect(bar.className).toContain("bg-white");
    expect(bar.className).toContain("dark:bg-[#161e2e]");
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(bar.style.isolation).toBe("isolate");
    expect(bar.className).not.toContain("al-glass");
    expect(bar.innerHTML).not.toContain("al-glass");
    expect(bar.className).not.toContain("backdrop-blur");
    expect(bar.innerHTML).not.toContain("backdrop-blur");

    // Ticker badge
    expect(screen.getByTestId("jump-bar-ticker-badge")).toHaveTextContent("0700.HK");

    // All 4 section jump pills with first pill highlighted active by default
    const expectedPills = [
      { id: "desk-verdict-hero", label: "Verdict" },
      { id: "desk-specialist-cards", label: "4 Desks" },
      { id: "trade-discipline-planner", label: "Trade Plan" },
      { id: "full-research-dossier", label: "Full Dossier" },
    ] as const;

    for (const [idx, pill] of expectedPills.entries()) {
      const btn = within(bar).getByTestId(`jump-bar-pill-${pill.id}`);
      expect(btn).toHaveTextContent(pill.label);
      expect(btn).toHaveAttribute("data-active", idx === 0 ? "true" : "false");
    }

    // Buy Check micro-button with desktop-only B <kbd> hint
    const buyBtn = screen.getByTestId("jump-bar-buy-check-btn");
    expect(buyBtn).toHaveTextContent("Buy Check");
    const kbd = buyBtn.querySelector("kbd");
    expect(kbd).not.toBeNull();
    expect(kbd).toHaveTextContent("B");
    expect(kbd?.className).toContain("hidden");
    expect(kbd?.className).toContain("sm:inline-flex");

    // Ask Chat micro-button
    expect(screen.getByTestId("jump-bar-ask-chat-btn")).toHaveTextContent("Ask Chat");
  });

  it("smooth-scrolls to each anchor on click, highlights active pill with gold ring, respects reduced motion, and plays tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const targets = [
      "desk-verdict-hero",
      "desk-specialist-cards",
      "trade-discipline-planner",
      "full-research-dossier",
    ] as const;
    const spies = new Map<string, ReturnType<typeof vi.fn>>();
    const created: HTMLElement[] = [];

    for (const id of targets) {
      const section = document.createElement("section");
      section.id = id;
      const spy = vi.fn();
      section.scrollIntoView = spy;
      document.body.appendChild(section);
      spies.set(id, spy);
      created.push(section);
    }

    try {
      // Standard motion -> smooth scroll
      Object.defineProperty(window, "matchMedia", {
        value: vi.fn().mockReturnValue({ matches: false }),
        configurable: true,
        writable: true,
      });

      render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);

      const tradePlanPill = screen.getByTestId(
        "jump-bar-pill-trade-discipline-planner",
      );
      fireEvent.click(tradePlanPill);

      expect(spies.get("trade-discipline-planner")).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
      expect(tradePlanPill).toHaveAttribute("data-active", "true");
      expect(tradePlanPill).toHaveAttribute("aria-current", "location");
      expect(tradePlanPill.className).toContain("ring-1");
      expect(
        screen.getByTestId("jump-bar-pill-desk-verdict-hero"),
      ).toHaveAttribute("data-active", "false");
      expect(soundSpy).toHaveBeenCalledWith("tick");

      // Reduced motion -> auto scroll
      Object.defineProperty(window, "matchMedia", {
        value: vi.fn().mockReturnValue({ matches: true }),
        configurable: true,
        writable: true,
      });

      const dossierPill = screen.getByTestId(
        "jump-bar-pill-full-research-dossier",
      );
      fireEvent.click(dossierPill);
      expect(spies.get("full-research-dossier")).toHaveBeenCalledWith({
        behavior: "auto",
        block: "start",
      });
      expect(dossierPill).toHaveAttribute("data-active", "true");
    } finally {
      for (const el of created) document.body.removeChild(el);
    }
  });

  it("tracks active section via IntersectionObserver and falls back gracefully when IntersectionObserver is unavailable", async () => {
    const verdictEl = document.createElement("section");
    verdictEl.id = "desk-verdict-hero";
    const desksEl = document.createElement("section");
    desksEl.id = "desk-specialist-cards";
    const plannerEl = document.createElement("section");
    plannerEl.id = "trade-discipline-planner";
    document.body.append(verdictEl, desksEl, plannerEl);

    let observerCallback: IntersectionObserverCallback | null = null;
    const observeMock = vi.fn();
    const disconnectMock = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe = observeMock;
      unobserve = vi.fn();
      disconnect = disconnectMock;
      takeRecords = vi.fn(() => []);
      root = null;
      rootMargin = "";
      thresholds = [];
    }

    Object.defineProperty(window, "IntersectionObserver", {
      value: MockIntersectionObserver,
      configurable: true,
      writable: true,
    });

    try {
      const { unmount } = render(<TickerDeskJumpBar ticker="NVDA" />);

      // Only the 3 DOM-present sections render (#full-research-dossier was omitted)
      await waitFor(() => {
        expect(
          screen.queryByTestId("jump-bar-pill-full-research-dossier"),
        ).not.toBeInTheDocument();
      });
      expect(observeMock).toHaveBeenCalledWith(verdictEl);
      expect(observeMock).toHaveBeenCalledWith(desksEl);
      expect(observeMock).toHaveBeenCalledWith(plannerEl);

      // Simulate scrolling to #trade-discipline-planner
      act(() => {
        observerCallback?.(
          [
            {
              target: verdictEl,
              isIntersecting: false,
              intersectionRatio: 0,
            } as unknown as IntersectionObserverEntry,
            {
              target: plannerEl,
              isIntersecting: true,
              intersectionRatio: 0.75,
            } as unknown as IntersectionObserverEntry,
          ],
          {} as IntersectionObserver,
        );
      });

      expect(
        screen.getByTestId("jump-bar-pill-trade-discipline-planner"),
      ).toHaveAttribute("data-active", "true");
      expect(
        screen.getByTestId("jump-bar-pill-desk-verdict-hero"),
      ).toHaveAttribute("data-active", "false");

      unmount();
      expect(disconnectMock).toHaveBeenCalled();

      // Graceful no-op fallback when IntersectionObserver is undefined
      Object.defineProperty(window, "IntersectionObserver", {
        value: undefined,
        configurable: true,
        writable: true,
      });
      expect(() => render(<TickerDeskJumpBar ticker="NVDA" />)).not.toThrow();
      await waitFor(() => {
        expect(
          screen.queryByTestId("jump-bar-pill-full-research-dossier"),
        ).not.toBeInTheDocument();
      });
    } finally {
      verdictEl.remove();
      desksEl.remove();
      plannerEl.remove();
    }
  });

  it("omits Trade Plan pill when hasTradePlan is false", () => {
    render(
      <TickerDeskJumpBar
        ticker="NVDA"
        hasTradePlan={false}
        onOpenBuyCheck={vi.fn()}
      />,
    );

    expect(
      screen.getByTestId("jump-bar-pill-desk-verdict-hero"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("jump-bar-pill-desk-specialist-cards"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("jump-bar-pill-trade-discipline-planner"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("jump-bar-pill-full-research-dossier"),
    ).toBeInTheDocument();
  });

  it("wires Buy Check callback and dispatches openEvidenceChat on Ask Chat click with tick audio", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onOpenBuyCheck = vi.fn();
    const chatEvents: OpenEvidenceChatDetail[] = [];

    const listener = (event: Event) => {
      chatEvents.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      render(
        <TickerDeskJumpBar
          ticker="NVDA"
          leadCardId={901}
          onOpenBuyCheck={onOpenBuyCheck}
        />,
      );

      fireEvent.click(screen.getByTestId("jump-bar-buy-check-btn"));
      expect(onOpenBuyCheck).toHaveBeenCalledTimes(1);
      expect(soundSpy).toHaveBeenCalledWith("tick");

      fireEvent.click(screen.getByTestId("jump-bar-ask-chat-btn"));
      expect(chatEvents).toEqual([{ ticker: "NVDA", cardId: 901 }]);
      expect(soundSpy).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("stacks section pills and action utilities into two zero-overlap rows on mobile (< md) and merges into a single row on desktop (md:flex-row)", () => {
    render(
      <TickerDeskJumpBar
        ticker="0700.HK"
        leadCardId={42}
        onOpenBuyCheck={vi.fn()}
      />,
    );

    const layout = screen.getByTestId("jump-bar-layout");
    expect(layout.className).toContain("flex");
    expect(layout.className).toContain("flex-col");
    expect(layout.className).toContain("items-stretch");
    expect(layout.className).toContain("gap-2");
    expect(layout.className).toContain("md:flex-row");
    expect(layout.className).toContain("md:items-center");
    expect(layout.className).toContain("md:justify-between");
    expect(layout.className).toContain("min-w-0");
    expect(layout.className).toContain("max-w-full");

    const sectionsRow = screen.getByTestId("jump-bar-sections-row");
    expect(sectionsRow.className).toContain("w-full");
    expect(sectionsRow.className).toContain("md:w-auto");
    expect(sectionsRow.className).toContain("flex-wrap");
    expect(sectionsRow.className).toContain("min-w-0");
    expect(sectionsRow.className).toContain("max-w-full");
    expect(
      within(sectionsRow).getByTestId("jump-bar-pill-desk-specialist-cards"),
    ).toHaveTextContent("4 Desks");

    const actionsRow = screen.getByTestId("jump-bar-actions-row");
    expect(actionsRow.className).toContain("w-full");
    expect(actionsRow.className).toContain("md:w-auto");
    expect(actionsRow.className).toContain("flex-wrap");
    expect(actionsRow.className).toContain("items-center");
    expect(actionsRow.className).toContain("justify-start");
    expect(actionsRow.className).toContain("md:justify-end");
    expect(actionsRow.className).toContain("gap-1.5");
    expect(actionsRow.className).toContain("border-t");
    expect(actionsRow.className).toContain("pt-2");
    expect(actionsRow.className).toContain("md:border-t-0");
    expect(actionsRow.className).toContain("md:pt-0");
    expect(within(actionsRow).getByTestId("jump-bar-buy-check-btn")).toBeInTheDocument();
    expect(within(actionsRow).getByTestId("jump-bar-ask-chat-btn")).toBeInTheDocument();
    expect(within(actionsRow).getByTestId("jump-bar-pin-btn")).toBeInTheDocument();
  });
});

// ── 1B. Cycle 106A: Live `In Book` Holding Pill & Armed Alerts Counter Badge ─

describe("TickerDeskJumpBar live In Book holding pill and Armed Alerts counter badge", () => {
  it("hides both jumpbar-in-book-badge and jumpbar-alerts-badge when the active ticker is unowned and has 0 armed alerts", () => {
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 430 });
    armTickerPlanAlerts({
      ticker: "MSFT",
      currencyPrefix: "$",
      entryPrice: 410,
      stopPrice: 390,
      targetPrice: 480,
    });

    render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);

    expect(screen.queryByTestId("jumpbar-in-book-badge")).not.toBeInTheDocument();
    expect(screen.queryByTestId("jumpbar-alerts-badge")).not.toBeInTheDocument();
  });

  it("renders jumpbar-in-book-badge with emerald Light/Dark styling linking to /portfolio and reacts live to US portfolio changes", () => {
    render(<TickerDeskJumpBar ticker="nvda" onOpenBuyCheck={vi.fn()} />);
    expect(screen.queryByTestId("jumpbar-in-book-badge")).not.toBeInTheDocument();

    let savedId = "";
    act(() => {
      const saved = upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 25,
        avgCost: 138.5,
      });
      savedId = saved?.id ?? "";
    });

    const badge = screen.getByTestId("jumpbar-in-book-badge");
    expect(badge.tagName).toBe("A");
    expect(badge).toHaveAttribute("href", "/portfolio");
    expect(badge).toHaveTextContent("In Book · 25 sh");
    expect(badge.className).toContain("border-emerald-500/35");
    expect(badge.className).toContain("bg-emerald-50");
    expect(badge.className).toContain("text-emerald-800");
    expect(badge.className).toContain("dark:border-emerald-400/35");
    expect(badge.className).toContain("dark:bg-[#0f2922]");
    expect(badge.className).toContain("dark:text-emerald-200");
    expect(badge.className).toContain("whitespace-nowrap");
    expect(badge.className).not.toContain("al-glass");
    expect(badge.className).not.toContain("al-chip-btn");

    act(() => {
      removePortfolioHolding(savedId);
    });
    expect(screen.queryByTestId("jumpbar-in-book-badge")).not.toBeInTheDocument();
  });

  it("matches HKEX holdings across numeric normalization variants (700, 700.HK, 0700.HK, 00700.HK, 5.HK -> 0005.HK)", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });

    const { rerender } = render(<TickerDeskJumpBar ticker="700.HK" />);
    const badge = screen.getByTestId("jumpbar-in-book-badge");
    expect(badge).toHaveAttribute("href", "/portfolio");
    expect(badge).toHaveTextContent("In Book · 200 sh");

    rerender(<TickerDeskJumpBar ticker="700" />);
    expect(screen.getByTestId("jumpbar-in-book-badge")).toHaveTextContent(
      "In Book · 200 sh",
    );

    rerender(<TickerDeskJumpBar ticker="00700.HK" />);
    expect(screen.getByTestId("jumpbar-in-book-badge")).toHaveTextContent(
      "In Book · 200 sh",
    );

    // Reverse direction: unpadded holding in store, canonical 4-digit HKEX prop on JumpBar
    act(() => {
      clearPortfolioState();
      upsertPortfolioHolding({
        ticker: "5.HK",
        shares: 1000,
        avgCost: 68.5,
        currency: "HKD",
      });
    });

    rerender(<TickerDeskJumpBar ticker="0005.HK" />);
    const hsbcBadge = screen.getByTestId("jumpbar-in-book-badge");
    expect(hsbcBadge).toHaveAttribute("href", "/portfolio");
    expect(hsbcBadge).toHaveTextContent("In Book · 1,000 sh");
  });

  it("renders jumpbar-alerts-badge for singular 1 Alert and plural 3 Alerts with high-contrast brushed-gold styling and per-ticker HKEX matching", () => {
    render(<TickerDeskJumpBar ticker="0700.HK" />);
    expect(screen.queryByTestId("jumpbar-alerts-badge")).not.toBeInTheDocument();

    // Unrelated ticker alerts stay filtered out
    act(() => {
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 138,
        stopPrice: 128,
        targetPrice: 175,
      });
    });
    expect(screen.queryByTestId("jumpbar-alerts-badge")).not.toBeInTheDocument();

    // Arm 1 alert using unpadded HKEX symbol -> matches 0700.HK and shows singular "1 Alert"
    act(() => {
      upsertSingleLevelAlert({
        id: "700.HK:stop",
        ticker: "700.HK",
        kind: "stop",
        label: "Hard Stop",
        price: 334,
        direction: "below",
        currencyPrefix: "HK$",
      });
    });

    const singleBadge = screen.getByTestId("jumpbar-alerts-badge");
    expect(singleBadge.tagName).toBe("BUTTON");
    expect(singleBadge).toHaveAttribute("type", "button");
    expect(singleBadge).toHaveTextContent("1 Alert");
    expect(singleBadge.querySelector("svg")).not.toBeNull();
    expect(singleBadge.className).toContain("border-[var(--al-gold)]");
    expect(singleBadge.className).toContain("bg-[#fef9eb]");
    expect(singleBadge.className).toContain("text-[#7c5a00]");
    expect(singleBadge.className).toContain("dark:bg-[#241d0c]");
    expect(singleBadge.className).toContain("dark:text-[#f5d57a]");
    expect(singleBadge.className).toContain("whitespace-nowrap");
    expect(singleBadge.className).not.toContain("al-chip-btn");
    expect(singleBadge.className).not.toContain("al-glass");

    // Replace with 3 armed alerts (entry + stop + target) -> plural "3 Alerts"
    act(() => {
      clearAllLevelAlerts();
      armTickerPlanAlerts({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 358,
        stopPrice: 334,
        targetPrice: 430,
      });
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 138,
        stopPrice: 128,
        targetPrice: 175,
      });
    });
    expect(screen.getByTestId("jumpbar-alerts-badge")).toHaveTextContent("3 Alerts");

    // Clearing alerts hides badge immediately
    act(() => {
      clearAllLevelAlerts();
    });
    expect(screen.queryByTestId("jumpbar-alerts-badge")).not.toBeInTheDocument();
  });

  it("plays tick audio and smoothly scrolls to #trade-discipline-planner when clicking jumpbar-alerts-badge (respecting reduced motion)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const verdictEl = document.createElement("section");
    verdictEl.id = "desk-verdict-hero";
    const plannerEl = document.createElement("section");
    plannerEl.id = "trade-discipline-planner";
    const plannerScrollSpy = vi.fn();
    plannerEl.scrollIntoView = plannerScrollSpy;
    document.body.append(verdictEl, plannerEl);

    try {
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 139,
        stopPrice: 130,
        targetPrice: 178,
      });

      Object.defineProperty(window, "matchMedia", {
        value: vi.fn().mockReturnValue({ matches: false }),
        configurable: true,
        writable: true,
      });

      render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);

      const alertsBadge = screen.getByTestId("jumpbar-alerts-badge");
      expect(alertsBadge).toHaveTextContent("3 Alerts");

      fireEvent.click(alertsBadge);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(plannerScrollSpy).toHaveBeenCalledWith({
        behavior: "smooth",
        block: "start",
      });
      expect(
        screen.getByTestId("jump-bar-pill-trade-discipline-planner"),
      ).toHaveAttribute("data-active", "true");

      // Reduced motion -> auto scroll
      Object.defineProperty(window, "matchMedia", {
        value: vi.fn().mockReturnValue({ matches: true }),
        configurable: true,
        writable: true,
      });
      soundSpy.mockClear();
      plannerScrollSpy.mockClear();

      fireEvent.click(alertsBadge);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(plannerScrollSpy).toHaveBeenCalledWith({
        behavior: "auto",
        block: "start",
      });
    } finally {
      verdictEl.remove();
      plannerEl.remove();
    }
  });

  it("keeps zero .al-glass, zero backdrop-blur, zero nested interactive controls, and mobile flex-wrap containment when both badges are active", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 400,
      avgCost: 350,
      currency: "HKD",
    });
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 358,
      stopPrice: 334,
      targetPrice: 430,
    });

    render(
      <TickerDeskJumpBar
        ticker="0700.HK"
        leadCardId={42}
        onOpenBuyCheck={vi.fn()}
      />,
    );

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    const sectionsRow = screen.getByTestId("jump-bar-sections-row");

    expect(within(sectionsRow).getByTestId("jumpbar-in-book-badge")).toHaveTextContent(
      "In Book · 400 sh",
    );
    expect(within(sectionsRow).getByTestId("jumpbar-alerts-badge")).toHaveTextContent(
      "3 Alerts",
    );

    // Zero .al-glass / backdrop-blur / .al-chip-btn anywhere in the rendered ribbon
    expect(bar.className).not.toContain("al-glass");
    expect(bar.innerHTML).not.toContain("al-glass");
    expect(bar.innerHTML).not.toContain("backdrop-blur");
    expect(bar.innerHTML).not.toContain("al-chip-btn");

    // Zero nested anchors or buttons
    expect(bar.querySelectorAll("a a")).toHaveLength(0);
    expect(bar.querySelectorAll("a button")).toHaveLength(0);
    expect(bar.querySelectorAll("button a")).toHaveLength(0);
    expect(bar.querySelectorAll("button button")).toHaveLength(0);

    // Mobile 390x844 overflow guards remain intact
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(sectionsRow.className).toContain("min-w-0");
    expect(sectionsRow.className).toContain("max-w-full");
    expect(sectionsRow.className).toContain("flex-wrap");
  });
});

// ── 1C. Cycle 128A: Pure resolveNextCycledTicker & 1-Click Stock Cycler ──────

describe("resolveNextCycledTicker", () => {
  it("returns null for an empty list, whitespace-only list, or when only the current ticker is present (including HKEX variants)", () => {
    expect(resolveNextCycledTicker("NVDA", [])).toBeNull();
    expect(resolveNextCycledTicker("NVDA", ["", "   "])).toBeNull();
    expect(resolveNextCycledTicker("NVDA", ["NVDA"])).toBeNull();
    expect(resolveNextCycledTicker("nvda", [" NVDA ", "nvda"])).toBeNull();
    expect(
      resolveNextCycledTicker("0700.HK", ["700.HK", "700", "00700.HK"]),
    ).toBeNull();
  });

  it("cycles sequentially through owned tickers and wraps around from the last ticker to the first", () => {
    const holdings = ["NVDA", "MSFT", "0700.HK"] as const;

    expect(resolveNextCycledTicker("NVDA", holdings)).toEqual({
      nextTicker: "MSFT",
      currentIndex: 1,
      total: 3,
    });
    expect(resolveNextCycledTicker("MSFT", holdings)).toEqual({
      nextTicker: "0700.HK",
      currentIndex: 2,
      total: 3,
    });
    expect(resolveNextCycledTicker("0700.HK", holdings)).toEqual({
      nextTicker: "NVDA",
      currentIndex: 3,
      total: 3,
    });
  });

  it("jumps to the first unique ticker with currentIndex 0 when currentTicker is not in the list", () => {
    expect(resolveNextCycledTicker("AAPL", ["NVDA", "MSFT"])).toEqual({
      nextTicker: "NVDA",
      currentIndex: 0,
      total: 2,
    });
    expect(resolveNextCycledTicker("AAPL", ["700.HK"])).toEqual({
      nextTicker: "0700.HK",
      currentIndex: 0,
      total: 1,
    });
  });

  it("canonically deduplicates HKEX variants (700.HK <-> 0700.HK) and case/whitespace duplicates while preserving first-seen order", () => {
    const mixed = ["700.HK", "0700.HK", " nvda ", "00700.HK", "NVDA", "5.HK"];

    expect(resolveNextCycledTicker("700.HK", mixed)).toEqual({
      nextTicker: "NVDA",
      currentIndex: 1,
      total: 3,
    });
    expect(resolveNextCycledTicker("NVDA", mixed)).toEqual({
      nextTicker: "0005.HK",
      currentIndex: 2,
      total: 3,
    });
    expect(resolveNextCycledTicker("0005.HK", mixed)).toEqual({
      nextTicker: "0700.HK",
      currentIndex: 3,
      total: 3,
    });
  });
});

describe("TickerDeskJumpBar 1-click portfolio and pinned stock cycler", () => {
  it("renders jumpbar-next-held-link with exact href, (idx/total) progress counter, and wrap-around when viewing owned holdings", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 130 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 8, avgCost: 420 });
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });

    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);
    const link1 = screen.getByTestId("jumpbar-next-held-link");
    expect(link1.tagName).toBe("A");
    expect(link1).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(link1).toHaveTextContent("Next Held: MSFT (1/3)");
    expect(link1.querySelector("svg")).not.toBeNull();
    expect(
      screen.queryByTestId("jumpbar-next-pinned-link"),
    ).not.toBeInTheDocument();

    // Viewing last holding (canonical HKEX) wraps around to first holding
    rerender(<TickerDeskJumpBar ticker="0700.HK" />);
    const link3 = screen.getByTestId("jumpbar-next-held-link");
    expect(link3).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(link3).toHaveTextContent("Next Held: NVDA (3/3)");
  });

  it("omits (idx/total) counter when viewing an unowned stock and links directly to the first holding", () => {
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 300,
      avgCost: 355,
      currency: "HKD",
    });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 410 });

    render(<TickerDeskJumpBar ticker="AAPL" />);
    const link = screen.getByTestId("jumpbar-next-held-link");
    expect(link).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(link).toHaveTextContent("Next Held: 0700.HK");
    expect(link.textContent).not.toContain("(");
  });

  it("hides both cycler links when current ticker is the sole holding (including HKEX alias) and no other pins exist", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });

    render(<TickerDeskJumpBar ticker="700.HK" />);
    expect(
      screen.queryByTestId("jumpbar-next-held-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("jumpbar-next-pinned-link"),
    ).not.toBeInTheDocument();
  });

  it("plays tick audio when clicking jumpbar-next-held-link or jumpbar-next-pinned-link", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 135 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 5, avgCost: 425 });

    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);
    fireEvent.click(screen.getByTestId("jumpbar-next-held-link"));
    expect(soundSpy).toHaveBeenCalledWith("tick");

    soundSpy.mockClear();
    act(() => {
      clearPortfolioState();
      togglePinnedTicker("9988.HK");
      togglePinnedTicker("NVDA");
    });

    rerender(<TickerDeskJumpBar ticker="NVDA" />);
    fireEvent.click(screen.getByTestId("jumpbar-next-pinned-link"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("falls back to jumpbar-next-pinned-link when no other holdings exist, showing (idx/total) when current ticker is pinned and omitting it when unpinned", () => {
    // togglePinnedTicker prepends newest first -> ["MSFT", "9988.HK"]
    togglePinnedTicker("9988.HK");
    togglePinnedTicker("MSFT");

    const { rerender } = render(<TickerDeskJumpBar ticker="MSFT" />);
    const pinnedLink = screen.getByTestId("jumpbar-next-pinned-link");
    expect(pinnedLink.tagName).toBe("A");
    expect(pinnedLink).toHaveAttribute("href", "/tickers?ticker=9988.HK");
    expect(pinnedLink).toHaveTextContent("Next Pin: 9988.HK (1/2)");
    expect(pinnedLink.querySelector("svg")).not.toBeNull();
    expect(
      screen.queryByTestId("jumpbar-next-held-link"),
    ).not.toBeInTheDocument();

    // Wrap-around on last pinned ticker
    rerender(<TickerDeskJumpBar ticker="9988.HK" />);
    expect(screen.getByTestId("jumpbar-next-pinned-link")).toHaveTextContent(
      "Next Pin: MSFT (2/2)",
    );

    // Viewing an unpinned stock omits (idx/total) and jumps to first pin
    rerender(<TickerDeskJumpBar ticker="NVDA" />);
    const unpinnedLink = screen.getByTestId("jumpbar-next-pinned-link");
    expect(unpinnedLink).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(unpinnedLink).toHaveTextContent("Next Pin: MSFT");
    expect(unpinnedLink.textContent).not.toContain("(");
  });

  it("prioritizes Next Held over Next Pin when both exist and enforces solid non-glass editorial styling with mobile-safe classes", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 132 });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 12, avgCost: 418 });
    togglePinnedTicker("AAPL");
    togglePinnedTicker("NVDA");

    render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    const sectionsRow = screen.getByTestId("jump-bar-sections-row");
    const heldLink = within(sectionsRow).getByTestId("jumpbar-next-held-link");

    expect(heldLink).toHaveTextContent("Next Held: MSFT (1/2)");
    expect(heldLink).toHaveAttribute("href", "/tickers?ticker=MSFT");
    expect(
      screen.queryByTestId("jumpbar-next-pinned-link"),
    ).not.toBeInTheDocument();

    // Solid non-glass editorial palette + print hide + mobile-safe classes
    expect(heldLink.className).toContain("al-print-hide");
    expect(heldLink.className).toContain("print:hidden");
    expect(heldLink.className).toContain("bg-slate-50");
    expect(heldLink.className).toContain("dark:bg-[#0f172a]");
    expect(heldLink.className).toContain("border-slate-200");
    expect(heldLink.className).toContain("dark:border-slate-700");
    expect(heldLink.className).toContain("min-w-0");
    expect(heldLink.className).toContain("max-w-full");
    expect(heldLink.className).toContain("whitespace-nowrap");
    expect(heldLink.className).toContain("tabular-nums");
    expect(heldLink.className).not.toContain("al-glass");
    expect(heldLink.className).not.toContain("backdrop-blur");
    expect(heldLink.className).not.toContain("al-chip-btn");

    // Zero .al-glass / backdrop-blur / nested interactive elements across the entire bar
    expect(bar.innerHTML).not.toContain("al-glass");
    expect(bar.innerHTML).not.toContain("backdrop-blur");
    expect(bar.querySelectorAll("a a")).toHaveLength(0);
    expect(bar.querySelectorAll("a button")).toHaveLength(0);
    expect(bar.querySelectorAll("button a")).toHaveLength(0);
    expect(bar.querySelectorAll("button button")).toHaveLength(0);
  });
});

// ── 2. TickerBoard Integration & Power-User Shortcuts (`B` & `P`) ─────────────

describe("TickerBoard sticky jump bar and B / P keyboard shortcuts", () => {
  it("mounts TickerDeskJumpBar with stable scroll-mt-28 anchors, handles B (Buy Check) and P (Trade Plan), and ignores inputs, modifiers, and open dialogs", async () => {
    await setupTickerBoardMocks();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { TickerBoard } = await import("@/components/TickerBoard");
    renderWithProviders(<TickerBoard initialTicker="NVDA" />);

    // Wait for jump bar and Trade Plan anchor to render
    const jumpBar = await screen.findByTestId("ticker-desk-jump-bar");
    expect(jumpBar).toBeInTheDocument();

    // Verify all 4 stable section anchors exist in the DOM with scroll-mt-28 on wrapped sections
    const verdictAnchor = document.getElementById("desk-verdict-hero");
    const desksAnchor = document.getElementById("desk-specialist-cards");
    const plannerAnchor = document.getElementById("trade-discipline-planner");
    const dossierAnchor = document.getElementById("full-research-dossier");

    expect(verdictAnchor).not.toBeNull();
    expect(verdictAnchor?.className).toContain("scroll-mt-28");
    expect(desksAnchor).not.toBeNull();
    expect(desksAnchor?.className).toContain("scroll-mt-28");
    expect(plannerAnchor).not.toBeNull();
    expect(dossierAnchor).not.toBeNull();
    expect(dossierAnchor?.className).toContain("scroll-mt-28");

    const plannerScrollSpy = vi.fn();
    plannerAnchor!.scrollIntoView = plannerScrollSpy;

    // 1. Typing `b` or `p` inside the ticker search <input> is strictly ignored
    const tickerInput = screen.getByLabelText(/search any ticker/i);
    tickerInput.focus();
    fireEvent.keyDown(tickerInput, { key: "b" });
    fireEvent.keyDown(tickerInput, { key: "B", shiftKey: true });
    fireEvent.keyDown(tickerInput, { key: "p" });
    fireEvent.keyDown(tickerInput, { key: "P", shiftKey: true });
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
    expect(plannerScrollSpy).not.toHaveBeenCalled();
    tickerInput.blur();

    // 2. Typing inside <select>, <textarea>, or contentEditable is strictly ignored
    const selectEl = screen.getByLabelText(/model for next run/i);
    selectEl.focus();
    fireEvent.keyDown(selectEl, { key: "b" });
    fireEvent.keyDown(selectEl, { key: "p" });
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
    expect(plannerScrollSpy).not.toHaveBeenCalled();
    selectEl.blur();

    const editableDiv = document.createElement("div");
    editableDiv.setAttribute("contenteditable", "true");
    document.body.appendChild(editableDiv);
    try {
      fireEvent.keyDown(editableDiv, { key: "b" });
      fireEvent.keyDown(editableDiv, { key: "p" });
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(plannerScrollSpy).not.toHaveBeenCalled();
    } finally {
      editableDiv.remove();
    }

    // 3. Holding Ctrl / Meta / Alt is strictly ignored
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    fireEvent.keyDown(window, { key: "b", metaKey: true });
    fireEvent.keyDown(window, { key: "b", altKey: true });
    fireEvent.keyDown(window, { key: "p", ctrlKey: true });
    fireEvent.keyDown(window, { key: "p", metaKey: true });
    fireEvent.keyDown(window, { key: "p", altKey: true });
    expect(
      screen.queryByTestId("buy-reality-check-modal"),
    ).not.toBeInTheDocument();
    expect(plannerScrollSpy).not.toHaveBeenCalled();

    // 4. When another [role="dialog"] is already open, both `b` and `p` are ignored
    const existingDialog = document.createElement("div");
    existingDialog.setAttribute("role", "dialog");
    document.body.appendChild(existingDialog);
    try {
      fireEvent.keyDown(window, { key: "b" });
      fireEvent.keyDown(window, { key: "p" });
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
      expect(plannerScrollSpy).not.toHaveBeenCalled();
    } finally {
      existingDialog.remove();
    }

    // 5. Pressing `g` then `p` (navigation chord) does NOT hijack Trade Plan scroll
    fireEvent.keyDown(window, { key: "g" });
    fireEvent.keyDown(window, { key: "p" });
    expect(plannerScrollSpy).not.toHaveBeenCalled();

    // 6. Pressing `p` switches to Trade Plan & Factors tab, mounts TradeDisciplinePlanner & plays tick
    soundSpy.mockClear();
    fireEvent.keyDown(window, { key: "p" });
    const mountedPlanner = await screen.findByTestId("trade-discipline-planner");
    expect(screen.getByTestId("desk-tab-plan")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // 7. Pressing `P` (uppercase) while on Trade Plan smoothly scrolls #trade-discipline-planner & plays tick
    const mountedPlannerScrollSpy = vi.fn();
    mountedPlanner.scrollIntoView = mountedPlannerScrollSpy;
    soundSpy.mockClear();
    fireEvent.keyDown(window, { key: "P", shiftKey: true });
    expect(mountedPlannerScrollSpy).toHaveBeenCalledTimes(1);
    expect(mountedPlannerScrollSpy).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
    });
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // 8. Pressing `b` opens BuyRealityCheckModal & plays tick
    soundSpy.mockClear();
    fireEvent.keyDown(window, { key: "b" });
    const modal = await screen.findByTestId("buy-reality-check-modal");
    expect(modal).toBeInTheDocument();
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // While BuyRealityCheckModal is open, pressing `p` must NOT scroll behind the modal
    mountedPlannerScrollSpy.mockClear();
    fireEvent.keyDown(window, { key: "p" });
    expect(mountedPlannerScrollSpy).not.toHaveBeenCalled();

    // Close modal via Escape, then reopen via uppercase `B`
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });

    fireEvent.keyDown(window, { key: "B", shiftKey: true });
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // Close again, then verify jump bar Ask Chat dispatches evidence chat for NVDA
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });

    const chatDetails: OpenEvidenceChatDetail[] = [];
    const onChat = (e: Event) => {
      chatDetails.push((e as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    try {
      fireEvent.click(within(jumpBar).getByTestId("jump-bar-ask-chat-btn"));
      expect(chatDetails).toEqual([{ ticker: "NVDA", cardId: 901 }]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });
});

// ── 3. KeyboardShortcuts (?) Decision Desk Documentation ──────────────────────

describe("KeyboardShortcuts Decision Desk (/tickers) group", () => {
  it("documents B (Should I Buy Now? Anti-FOMO check) and P (Jump to Sleep-Well Trade Plan) inside the ? modal", () => {
    render(<KeyboardShortcuts />);

    fireEvent.keyDown(document, { key: "?" });
    const modal = screen.getByTestId("keyboard-shortcuts-modal");
    const deskSection = within(modal).getByTestId(
      "keyboard-shortcuts-decision-desk",
    );

    expect(deskSection).toHaveTextContent("Decision Desk (/tickers)");
    const deskList = within(deskSection).getByRole("list", {
      name: /decision desk shortcuts/i,
    });
    expect(within(deskList).getAllByRole("listitem")).toHaveLength(2);
    expect(within(deskList).getByText("B")).toBeInTheDocument();
    expect(
      within(deskList).getByText('Open "Should I Buy Now?" Anti-FOMO check'),
    ).toBeInTheDocument();
    expect(within(deskList).getByText("P")).toBeInTheDocument();
    expect(
      within(deskList).getByText("Jump to Sleep-Well Trade Plan"),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByTestId("keyboard-shortcuts-modal"),
    ).not.toBeInTheDocument();
  });
});

// ── 4. Cycle 146C: selectDeskJumpComparePeer, Mark Reviewed & Compare vs Peer ─

describe("selectDeskJumpComparePeer", () => {
  it("returns null when holdings and pinned lists are empty, whitespace-only, or contain only self", () => {
    expect(selectDeskJumpComparePeer("NVDA", [], [])).toBeNull();
    expect(selectDeskJumpComparePeer("NVDA", ["", "   "], ["  "])).toBeNull();
    expect(selectDeskJumpComparePeer("NVDA", ["NVDA"], [" nvda "])).toBeNull();
    expect(selectDeskJumpComparePeer("nvda", ["NVDA", "nvda"], [])).toBeNull();
  });

  it("excludes canonical HKEX aliases of currentTicker across both holdings and pinned lists", () => {
    expect(
      selectDeskJumpComparePeer("0700.HK", ["700.HK", "700", "00700.HK"], ["700.HK"]),
    ).toBeNull();
    expect(
      selectDeskJumpComparePeer("700.HK", ["0700.HK"], ["00700.HK", "700"]),
    ).toBeNull();
    expect(selectDeskJumpComparePeer("0005.HK", ["5.HK"], ["5"])).toBeNull();
  });

  it("prefers the first distinct canonical held portfolio ticker over pinned tickers", () => {
    expect(
      selectDeskJumpComparePeer("NVDA", ["0700.HK", "MSFT"], ["AAPL", "LLY"]),
    ).toBe("0700.HK");
    expect(
      selectDeskJumpComparePeer("NVDA", ["NVDA", "700.HK", "MSFT"], ["AAPL"]),
    ).toBe("0700.HK");
    expect(
      selectDeskJumpComparePeer("0700.HK", ["700.HK", "5.HK"], ["9988.HK"]),
    ).toBe("0005.HK");
  });

  it("falls back to the first distinct canonical pinned ticker when holdings have no distinct peer", () => {
    expect(selectDeskJumpComparePeer("NVDA", [], ["700.HK", "MSFT"])).toBe(
      "0700.HK",
    );
    expect(
      selectDeskJumpComparePeer("0700.HK", ["700.HK", "00700.HK"], ["0700.HK", "9988.HK"]),
    ).toBe("9988.HK");
    expect(selectDeskJumpComparePeer("NVDA", ["NVDA"], ["5.HK"])).toBe("0005.HK");
  });
});

describe("TickerDeskJumpBar 1-click Mark Reviewed daily triage sync", () => {
  it("renders initial unreviewed neutral editorial pill with CheckCircle2 icon, aria-pressed=false, print:hidden, and zero duplicate checkmarks", () => {
    render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);

    const actionsRow = screen.getByTestId("jump-bar-actions-row");
    const btn = within(actionsRow).getByTestId("desk-jump-reviewed-btn");

    expect(btn.tagName).toBe("BUTTON");
    expect(btn).toHaveAttribute("type", "button");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.textContent).not.toContain("✔");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(btn.className).toContain("print:hidden");
    expect(btn.className).toContain("rounded-full");
    expect(btn.className).toContain("bg-slate-50");
    expect(btn.className).toContain("dark:bg-[#0f172a]");
    expect(btn.className).not.toContain("al-glass");
    expect(btn.className).not.toContain("backdrop-blur");
  });

  it("marks ticker reviewed in commute-review-store on click, plays complete cue, and flips to solid emerald single-SVG Reviewed without duplicate checkmarks", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TickerDeskJumpBar ticker="nvda" onOpenBuyCheck={vi.fn()} />);
    const btn = screen.getByTestId("desk-jump-reviewed-btn");

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn).not.toHaveTextContent("Mark Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.textContent).not.toContain("✔");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);

    // Solid emerald Light & Dark classes, zero glass/blur
    expect(btn.className).toContain("bg-emerald-50");
    expect(btn.className).toContain("text-emerald-800");
    expect(btn.className).toContain("dark:bg-[#0f2922]");
    expect(btn.className).toContain("dark:text-emerald-200");
    expect(btn.className).not.toContain("al-glass");
    expect(btn.className).not.toContain("backdrop-blur");

    // Persisted in today's HKT localStorage key
    const stored = JSON.parse(
      window.localStorage.getItem(getCommuteReviewedStorageKey()) ?? "[]",
    ) as string[];
    expect(stored).toContain("NVDA");
  });

  it("toggles back to unreviewed on second click, removes ticker from commute-review-store, and plays tick cue", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<TickerDeskJumpBar ticker="NVDA" />);
    const btn = screen.getByTestId("desk-jump-reviewed-btn");

    // Mark reviewed
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(soundSpy).toHaveBeenCalledWith("complete");

    // Unmark reviewed
    soundSpy.mockClear();
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("syncs live with external commute-review-store custom events and cross-tab storage events", () => {
    render(<TickerDeskJumpBar ticker="MSFT" />);
    const btn = screen.getByTestId("desk-jump-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Same-tab external update via COMMUTE_REVIEWED_CHANGED_EVENT
    act(() => {
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["MSFT"]),
      );
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn.textContent).not.toContain("✓");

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
    expect(btn).toHaveTextContent("Mark Reviewed");
  });

  it("matches canonical HKEX variants bidirectionally (700.HK === 0700.HK) and cleanly unmarks externally stored unpadded keys", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Externally stored unpadded HKEX key "700.HK" -> recognized on canonical "0700.HK" JumpBar
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["700.HK"]),
    );

    const { rerender } = render(<TickerDeskJumpBar ticker="0700.HK" />);
    const btn = screen.getByTestId("desk-jump-reviewed-btn");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn.textContent).not.toContain("✓");

    // Clicking unmarks the externally stored "700.HK" cleanly and plays "tick"
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();

    // Marking from unpadded "700.HK" prop stores canonical "0700.HK" and stays reviewed on "0700.HK"
    soundSpy.mockClear();
    rerender(<TickerDeskJumpBar ticker="700.HK" />);
    fireEvent.click(screen.getByTestId("desk-jump-reviewed-btn"));
    expect(soundSpy).toHaveBeenCalledWith("complete");
    const stored = JSON.parse(
      window.localStorage.getItem(getCommuteReviewedStorageKey()) ?? "[]",
    ) as string[];
    expect(stored).toEqual(["0700.HK"]);

    rerender(<TickerDeskJumpBar ticker="0700.HK" />);
    expect(screen.getByTestId("desk-jump-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("updates reviewed pill state accurately when switching ticker prop without leaking prior ticker state", () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["NVDA"]),
    );

    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);
    expect(screen.getByTestId("desk-jump-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    rerender(<TickerDeskJumpBar ticker="AAPL" />);
    expect(screen.getByTestId("desk-jump-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("desk-jump-reviewed-btn")).toHaveTextContent(
      "Mark Reviewed",
    );
  });
});

describe("TickerDeskJumpBar contextual Compare vs Peer quick-link", () => {
  it("hides desk-jump-compare-peer-link when user has no holdings/pins or only holds/pins the active ticker (including HKEX aliases)", () => {
    const { rerender } = render(<TickerDeskJumpBar ticker="NVDA" />);
    expect(
      screen.queryByTestId("desk-jump-compare-peer-link"),
    ).not.toBeInTheDocument();

    // Only holding/pinning self (HKEX alias 700.HK vs 0700.HK) -> still hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "700.HK",
        shares: 200,
        avgCost: 350,
        currency: "HKD",
      });
      togglePinnedTicker("0700.HK");
    });

    rerender(<TickerDeskJumpBar ticker="0700.HK" />);
    expect(
      screen.queryByTestId("desk-jump-compare-peer-link"),
    ).not.toBeInTheDocument();
  });

  it("renders desk-jump-compare-peer-link with exact compare URL, ArrowLeftRight icon, brushed-gold hover border, print:hidden, tick audio, and portfolio priority over pins", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 300,
      avgCost: 355,
      currency: "HKD",
    });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 10, avgCost: 420 });
    togglePinnedTicker("AAPL");

    render(<TickerDeskJumpBar ticker="NVDA" onOpenBuyCheck={vi.fn()} />);

    const actionsRow = screen.getByTestId("jump-bar-actions-row");
    const link = within(actionsRow).getByTestId("desk-jump-compare-peer-link");
    expect(link.tagName).toBe("A");
    expect(link).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );
    expect(link).toHaveTextContent("vs 0700.HK");
    expect(link).toHaveAttribute(
      "title",
      "Compare NVDA vs 0700.HK head-to-head",
    );
    expect(link.querySelectorAll("svg")).toHaveLength(1);
    expect(link.className).toContain("print:hidden");
    expect(link.className).toContain("hover:border-[var(--al-gold)]");
    expect(link.className).not.toContain("al-glass");
    expect(link.className).not.toContain("backdrop-blur");

    fireEvent.click(link);
    expect(soundSpy).toHaveBeenCalledWith("tick");
  });

  it("falls back to the first distinct canonical pinned peer when holdings have no distinct peer and reacts live to store changes", () => {
    render(<TickerDeskJumpBar ticker="NVDA" />);
    expect(
      screen.queryByTestId("desk-jump-compare-peer-link"),
    ).not.toBeInTheDocument();

    act(() => {
      togglePinnedTicker("9988.HK");
      togglePinnedTicker("NVDA");
    });

    const pinnedCompare = screen.getByTestId("desk-jump-compare-peer-link");
    expect(pinnedCompare).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=9988.HK",
    );
    expect(pinnedCompare).toHaveTextContent("vs 9988.HK");
    expect(pinnedCompare).toHaveAttribute(
      "title",
      "Compare NVDA vs 9988.HK head-to-head",
    );

    // Adding a distinct portfolio holding immediately upgrades peer priority to the holding
    act(() => {
      upsertPortfolioHolding({ ticker: "MSFT", shares: 15, avgCost: 410 });
    });
    const heldCompare = screen.getByTestId("desk-jump-compare-peer-link");
    expect(heldCompare).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=MSFT",
    );
    expect(heldCompare).toHaveTextContent("vs MSFT");
  });

  it("preserves zero .al-glass, zero backdrop-blur, zero nested interactive elements, and mobile flex-wrap containment when Reviewed, Compare Peer, In Book, Alerts, and Cycler are all active", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 400,
      avgCost: 350,
      currency: "HKD",
    });
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 135 });
    togglePinnedTicker("9988.HK");
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 358,
      stopPrice: 334,
      targetPrice: 430,
    });
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["0700.HK"]),
    );

    render(
      <TickerDeskJumpBar
        ticker="0700.HK"
        leadCardId={42}
        onOpenBuyCheck={vi.fn()}
      />,
    );

    const bar = screen.getByTestId("ticker-desk-jump-bar");
    const actionsRow = screen.getByTestId("jump-bar-actions-row");
    const reviewedBtn = within(actionsRow).getByTestId("desk-jump-reviewed-btn");
    const compareLink = within(actionsRow).getByTestId(
      "desk-jump-compare-peer-link",
    );

    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn).toHaveTextContent("Reviewed");
    expect(reviewedBtn.textContent).not.toContain("✓");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=0700.HK&compare=NVDA",
    );
    expect(compareLink).toHaveTextContent("vs NVDA");

    // Zero .al-glass / backdrop-blur / .al-chip-btn anywhere in the rendered ribbon
    expect(bar.className).not.toContain("al-glass");
    expect(bar.innerHTML).not.toContain("al-glass");
    expect(bar.className).not.toContain("backdrop-blur");
    expect(bar.innerHTML).not.toContain("backdrop-blur");
    expect(bar.innerHTML).not.toContain("al-chip-btn");

    // Zero nested anchors or buttons
    expect(bar.querySelectorAll("a a")).toHaveLength(0);
    expect(bar.querySelectorAll("a button")).toHaveLength(0);
    expect(bar.querySelectorAll("button a")).toHaveLength(0);
    expect(bar.querySelectorAll("button button")).toHaveLength(0);

    // Mobile containment guards intact
    expect(bar.className).toContain("min-w-0");
    expect(bar.className).toContain("max-w-full");
    expect(actionsRow.className).toContain("min-w-0");
    expect(actionsRow.className).toContain("max-w-full");
    expect(actionsRow.className).toContain("flex-wrap");
  });
});
