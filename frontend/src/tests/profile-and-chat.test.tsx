/**
 * Unit tests for Cycle 7B:
 * - /profile Researcher Profile & Workspace Hub (identity, inline edit, snapshot KPIs,
 *   saved watchlist quick-jump chips with signal dots & bilingual HKEX labels,
 *   market & appearance toggles, BYO model routing status).
 * - FloatingEvidenceChat (URL ?ticker=... auto-sync without useSearchParams,
 *   4-specialist quick-switch pills, deduplication, subtitle + Open memo link,
 *   and switching active cardId for askSignalEvidence).
 */

import React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import { MarketProvider } from "@/lib/market-context";
import { LLM_CREDS_STORAGE_KEY } from "@/lib/llm-creds";
import { THEME_STORAGE_KEY } from "@/lib/theme";
import type {
  AgentSummary,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";
import type { PerformanceReport } from "@/lib/api";

let mockedPathname = "/profile";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
}));

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
  fetchAgents: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchLatestSignal: vi.fn(),
  fetchMe: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  updateMe: vi.fn(),
}));

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

function makeProfile(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 1,
    email: "alice@fund.io",
    username: "Alice Chen",
    saved_sectors: ["ai_semiconductors"],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: "2026-06-09T12:00:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-06-09T12:00:00Z",
    ...overrides,
  };
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain lens",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 101,
    ticker: "NVDA",
    run_id: "run-101",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS checks confirm hyperscaler demand.",
    key_catalyst: "Blackwell rack shipments accelerating",
    key_risk: "Export control tightening",
    confidence: 0.84,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "9/10",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-06-10T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makePerformance(overrides: Partial<PerformanceReport> = {}): PerformanceReport {
  return {
    horizon_trading_days: 5,
    meaningful_min: 30,
    meaningful: false,
    counts: {
      calls: 18,
      scored: 12,
      pending: 6,
      correct: 8,
      directional_scored: 10,
      directional_correct: 7,
      neutral_scored: 2,
      neutral_correct: 1,
      abstained: 0,
    },
    hit_rate: 8 / 12,
    directional_hit_rate: 0.7,
    wilson_low: 0.4,
    wilson_high: 0.89,
    p_value_vs_coin: 0.17,
    significant: false,
    avg_followed_return_pct: 2.1,
    median_followed_return_pct: 1.8,
    avg_excess_followed_pct: 1.2,
    baselines: {
      coin_flip: 0.5,
      always_up: 0.55,
      momentum: 0.52,
      benchmark_avg_pct: 0.9,
    },
    brier_score: 0.21,
    information_coefficient: 0.14,
    calibration: [],
    by_agent: [],
    by_source: [],
    by_market: [],
    equity_curve: [],
    max_drawdown_pct: -3.2,
    sharpe: 1.1,
    turnover: 10,
    cost_per_correct_usd: null,
    estimated_cost_usd: null,
    alerts: [],
    latest: {},
    calls: [],
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  window.history.replaceState({}, "", "/");
  mockedPathname = "/profile";
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

// ── ProfilePage (Researcher Profile & Workspace Hub) ─────────────────────────

describe("ProfilePage (Researcher Profile & Workspace Hub)", () => {
  it("renders identity, live KPI snapshot, watchlist chips with signal dots & HKEX labels, toggles, and Server Default routing", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue(makeProfile());
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    const watchlist: WatchlistItem[] = [
      { id: 1, ticker: "NVDA", notes: null, sector_id: "ai", added_at: "2026-06-01T00:00:00Z" },
      { id: 2, ticker: "0700.HK", notes: null, sector_id: "hk_tech", added_at: "2026-06-02T00:00:00Z" },
      { id: 3, ticker: "9988.HK", notes: null, sector_id: "hk_tech", added_at: "2026-06-03T00:00:00Z" },
    ];
    vi.mocked(api.fetchWatchlist).mockResolvedValue(watchlist);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst", is_builtin: true }),
      makeAgent({ id: 2, name: "Momentum Analyst", is_builtin: true }),
      makeAgent({ id: 3, name: "Value Analyst", is_builtin: true }),
      makeAgent({ id: 4, name: "Risk Analyst", is_builtin: true }),
      makeAgent({ id: 5, name: "HK Flows Desk", is_builtin: false }),
    ]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH" }),
        makeCard({ id: 2, ticker: "0700.HK", signal: "BEARISH" }),
        makeCard({ id: 3, ticker: "9988.HK", signal: "NEUTRAL" }),
      ],
      total: 3,
      page: 1,
      page_size: 40,
    });
    vi.mocked(api.updateMe).mockResolvedValue(makeProfile({ username: "Alice C." }));

    const { default: ProfilePage } = await import("@/app/profile/page");
    renderWithProviders(<ProfilePage />);

    // Identity hero card
    expect(await screen.findByText("Alice Chen")).toBeInTheDocument();
    expect(screen.getByText("alice@fund.io")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Cloudflare Access")).toBeInTheDocument();

    // Workspace Snapshot KPIs + routes
    const watchlistKpi = screen.getByRole("link", { name: /saved watchlist/i });
    expect(watchlistKpi).toHaveAttribute("href", "/list");
    expect(watchlistKpi).toHaveTextContent("3");

    const desksKpi = screen.getByRole("link", { name: /specialist desks/i });
    expect(desksKpi).toHaveAttribute("href", "/agents");
    expect(desksKpi).toHaveTextContent("5");
    expect(desksKpi).toHaveTextContent("4 core · 1 custom");

    const trackRecordKpi = screen.getByRole("link", { name: /5d track record/i });
    expect(trackRecordKpi).toHaveAttribute("href", "/performance");
    expect(trackRecordKpi).toHaveTextContent("70.0%");
    expect(trackRecordKpi).toHaveTextContent("12 scored calls");

    // Saved Watchlist Quick-Jump Strip with live colored dots + bilingual HKEX labels
    const nvdaChip = screen.getByRole("link", { name: /NVDA/i });
    expect(nvdaChip).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaChip.querySelector('[data-signal="BULLISH"]')).toBeInTheDocument();

    const tencentChip = screen.getByRole("link", { name: /0700\.HK/i });
    expect(tencentChip).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(tencentChip).toHaveTextContent("Tencent 騰訊");
    expect(tencentChip.querySelector('[data-signal="BEARISH"]')).toBeInTheDocument();

    const babaChip = screen.getByRole("link", { name: /9988\.HK/i });
    expect(babaChip).toHaveTextContent("Alibaba 阿里巴巴");
    expect(babaChip.querySelector('[data-signal="NEUTRAL"]')).toBeInTheDocument();

    // Default Market toggle
    const hkBtn = screen.getByRole("button", { name: "HK · HKEX" });
    const usBtn = screen.getByRole("button", { name: "US · USD" });
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(hkBtn);
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");

    // Appearance toggle wired to @/lib/theme
    const darkBtn = screen.getByRole("button", { name: "Dark" });
    const lightBtn = screen.getByRole("button", { name: "Light" });
    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(darkBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");

    // Active Model Routing: Server Default + link to /settings
    expect(screen.getByText("Server Default")).toBeInTheDocument();
    const configLink = screen.getByRole("link", { name: /configure model routing/i });
    expect(configLink).toHaveAttribute("href", "/settings");

    // Inline display name Edit / Save
    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    const nameInput = screen.getByLabelText("Display name");
    fireEvent.change(nameInput, { target: { value: "Alice C." } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => {
      expect(api.updateMe).toHaveBeenCalledWith({ username: "Alice C." });
    });
  });

  it("displays BYO Model Routing pill, Local Dev auth badge, and empty watchlist CTA", async () => {
    window.localStorage.setItem(
      LLM_CREDS_STORAGE_KEY,
      JSON.stringify({
        apiKey: "sk-or-test-123",
        baseUrl: "https://openrouter.ai/api/v1",
        model: "google/gemini-2.5-flash",
      }),
    );

    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue(
      makeProfile({ email: "test@example.com", username: null, role: "user" }),
    );
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: false,
      dev_login_available: true,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(
      makePerformance({
        hit_rate: null,
        directional_hit_rate: null,
        counts: { calls: 0, scored: 0, pending: 0, correct: 0 },
      }),
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: ProfilePage } = await import("@/app/profile/page");
    renderWithProviders(<ProfilePage />);

    expect(await screen.findByText("Not set")).toBeInTheDocument();
    expect(screen.getByText("Local Dev")).toBeInTheDocument();
    expect(screen.getByText("Researcher")).toBeInTheDocument();
    expect(screen.getByText("openrouter.ai · google/gemini-2.5-flash")).toBeInTheDocument();
    expect(screen.queryByText("Server Default")).not.toBeInTheDocument();

    // Empty watchlist CTA to /tickers
    const exploreLink = screen.getByRole("link", { name: /explore decision desk/i });
    expect(exploreLink).toHaveAttribute("href", "/tickers");

    // Empty 5d track record gracefully renders em-dash
    const trackRecordKpi = screen.getByRole("link", { name: /5d track record/i });
    expect(trackRecordKpi).toHaveTextContent("—");

    // Keyboard Escape cancels inline display name editing cleanly
    fireEvent.click(screen.getByRole("button", { name: /edit/i }));
    const editInput = screen.getByLabelText("Display name");
    fireEvent.change(editInput, { target: { value: "Temporary Name" } });
    fireEvent.keyDown(editInput, { key: "Escape" });
    expect(screen.queryByLabelText("Display name")).not.toBeInTheDocument();
    expect(screen.getByText("Not set")).toBeInTheDocument();
  });

  it("syncs US/HK account sizes and risk preset to both trade-sizer and overnight heat budget with live preview", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue(makeProfile());
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: ProfilePage } = await import("@/app/profile/page");
    renderWithProviders(<ProfilePage />);

    const defaultsCard = await screen.findByTestId("profile-commuter-defaults");
    expect(defaultsCard).toBeInTheDocument();

    // Default live preview ($25k US, HK$250k HK, 1% risk -> $250 / HK$2,500 / 5 trades)
    const preview = screen.getByTestId("profile-risk-preview");
    expect(preview).toHaveTextContent(
      "Max risk per trade: $250 (US) · HK$2,500 (HKEX) · 5% Sleep-Well cap = 5 concurrent trades",
    );
    expect(screen.getByTestId("profile-us-account-25000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("profile-hk-account-250000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("profile-risk-pct-1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Click US $100k, HK$1M, and 2.0% Active risk preset
    fireEvent.click(screen.getByTestId("profile-us-account-100000"));
    fireEvent.click(screen.getByTestId("profile-hk-account-1000000"));
    fireEvent.click(screen.getByTestId("profile-risk-pct-2"));

    // Verify BOTH localStorage keys synced cleanly
    const storedSizer = JSON.parse(
      window.localStorage.getItem("marketpulse-trade-sizer") ?? "{}",
    );
    expect(storedSizer).toEqual({
      accountUsd: 100_000,
      accountHkd: 1_000_000,
      riskPct: 2,
    });
    expect(
      window.localStorage.getItem("mp_watchlist_risk_per_trade_pct_v1"),
    ).toBe("2");

    // Verify live max-risk preview updated
    expect(preview).toHaveTextContent(
      "Max risk per trade: $2,000 (US) · HK$20,000 (HKEX) · 5% Sleep-Well cap = 2 concurrent trades",
    );
    expect(screen.getByTestId("profile-us-account-100000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("profile-hk-account-1000000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("profile-risk-pct-2")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("toggles HKT Auto-Brief Routine pre_us_open and dispatches sync event", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue(makeProfile());
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const onRoutineEvent = vi.fn();
    window.addEventListener("marketpulse-commute-routine-change", onRoutineEvent);

    try {
      const { default: ProfilePage } = await import("@/app/profile/page");
      renderWithProviders(<ProfilePage />);

      await screen.findByTestId("profile-commuter-defaults");

      const postUsClose = screen.getByTestId("profile-routine-post_us_close");
      const hkexLunch = screen.getByTestId("profile-routine-hkex_lunch");
      const preUsOpen = screen.getByTestId("profile-routine-pre_us_open");

      expect(postUsClose).toHaveAttribute("aria-checked", "true");
      expect(hkexLunch).toHaveAttribute("aria-checked", "true");
      expect(preUsOpen).toHaveAttribute("aria-checked", "false");

      fireEvent.click(preUsOpen);

      expect(preUsOpen).toHaveAttribute("aria-checked", "true");
      const storedRoutine = JSON.parse(
        window.localStorage.getItem("marketpulse-commute-routine") ?? "{}",
      );
      expect(storedRoutine).toEqual({
        post_us_close: true,
        hkex_lunch: true,
        pre_us_open: true,
      });
      expect(onRoutineEvent).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(
        "marketpulse-commute-routine-change",
        onRoutineEvent,
      );
    }
  });

  it("reads today's commute reviewed count from commute-review-store and resets cleanly", async () => {
    const reviewedKey = getCommuteReviewedStorageKey();
    window.localStorage.setItem(reviewedKey, JSON.stringify(["NVDA", "0700.HK"]));

    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue(
      makeProfile({ username: null }),
    );
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const { default: ProfilePage } = await import("@/app/profile/page");
    renderWithProviders(<ProfilePage />);

    await screen.findByTestId("profile-commuter-defaults");

    // Unset username displays calm inline "Add display name" cue alongside "Not set"
    expect(screen.getByText("Not set")).toBeInTheDocument();
    expect(screen.getByText("Add display name")).toBeInTheDocument();

    // Commute Brief link points to /
    expect(
      screen.getByRole("link", { name: /open commute brief/i }),
    ).toHaveAttribute("href", "/");

    // Today's reviewed count reflects commute-review-store
    expect(screen.getByTestId("profile-reviewed-count")).toHaveTextContent(
      "2 reviewed today",
    );
    const resetBtn = screen.getByTestId("profile-reset-reviewed-btn");
    expect(resetBtn).not.toBeDisabled();

    // Clicking reset clears today's reviewed tickers in store & UI
    fireEvent.click(resetBtn);

    expect(window.localStorage.getItem(reviewedKey)).toBeNull();
    expect(screen.getByTestId("profile-reviewed-count")).toHaveTextContent(
      "0 reviewed today",
    );
    expect(resetBtn).toBeDisabled();
  });
});

// ── FloatingEvidenceChat (4-Specialist Quick-Switch & URL Auto-Sync) ─────────

describe("FloatingEvidenceChat (specialist switcher & URL ticker sync)", () => {
  it("renders deduplicated specialist switcher pills and switches active cardId from Supply Chain to Risk", async () => {
    mockedPathname = "/tickers";
    const api = await import("@/lib/api");

    const agents: AgentSummary[] = [
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
      makeAgent({ id: 2, name: "Momentum Analyst" }),
      makeAgent({ id: 3, name: "Value Analyst" }),
      makeAgent({ id: 4, name: "Risk Analyst" }),
    ];

    const supplyOlder = makeCard({
      id: 95,
      ticker: "NVDA",
      agent_id: 1,
      signal: "NEUTRAL",
      conviction: 2,
      created_at: "2026-06-08T10:00:00Z",
    });
    const supplyLatest = makeCard({
      id: 101,
      ticker: "NVDA",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
      created_at: "2026-06-10T10:00:00Z",
    });
    const momentumCard = makeCard({
      id: 102,
      ticker: "NVDA",
      agent_id: 2,
      signal: "BULLISH",
      conviction: 5,
      created_at: "2026-06-10T10:01:00Z",
    });
    const valueCard = makeCard({
      id: 103,
      ticker: "NVDA",
      agent_id: 3,
      signal: "NEUTRAL",
      conviction: 3,
      created_at: "2026-06-10T10:02:00Z",
    });
    const riskCard = makeCard({
      id: 104,
      ticker: "NVDA",
      agent_id: 4,
      signal: "BEARISH",
      conviction: 3,
      created_at: "2026-06-10T10:03:00Z",
    });

    vi.mocked(api.fetchAgents).mockResolvedValue(agents);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(supplyLatest);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [supplyOlder, supplyLatest, momentumCard, valueCard, riskCard],
      total: 5,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockResolvedValue({
      answer: "Customer concentration and export limits are the primary downside risks.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { FloatingEvidenceChat } = await import("@/components/FloatingEvidenceChat");
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByRole("button", { name: /open evidence chat/i }));

    // All 4 specialist pills rendered in desk order (older Supply Chain card deduplicated)
    const supplyPill = await screen.findByRole("button", { name: /Supply Chain 4\/5/i });
    const momentumPill = screen.getByRole("button", { name: /Momentum 5\/5/i });
    const valuePill = screen.getByRole("button", { name: /Value 3\/5/i });
    const riskPill = screen.getByRole("button", { name: /Risk 3\/5/i });

    expect(supplyPill).toHaveAttribute("aria-pressed", "true");
    expect(momentumPill).toHaveAttribute("aria-pressed", "false");
    expect(valuePill).toHaveAttribute("aria-pressed", "false");
    expect(riskPill).toHaveAttribute("aria-pressed", "false");

    // Subtitle & Open memo link reflect Supply Chain (#101)
    expect(screen.getByText("Supply Chain · NVDA · BULLISH 4/5")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open memo/i })).toHaveAttribute(
      "href",
      "/signals/101",
    );

    // Switch to Risk specialist (#104)
    fireEvent.click(riskPill);

    expect(riskPill).toHaveAttribute("aria-pressed", "true");
    expect(supplyPill).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("Risk · NVDA · BEARISH 3/5")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open memo/i })).toHaveAttribute(
      "href",
      "/signals/104",
    );

    // Asking a question posts against cardId 104 (Risk)
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        104,
        expect.objectContaining({ question: "What changed?" }),
      );
    });
    expect(
      await screen.findByText(
        "Customer concentration and export limits are the primary downside risks.",
      ),
    ).toBeInTheDocument();
  });

  it("auto-syncs active ticker from window.location.search ?ticker=0700.HK without useSearchParams", async () => {
    mockedPathname = "/tickers";
    window.history.replaceState({}, "", "/tickers?ticker=0700.HK");

    const api = await import("@/lib/api");
    const hkCard = makeCard({
      id: 205,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [hkCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import("@/components/FloatingEvidenceChat");
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByRole("button", { name: /open evidence chat/i }));

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
      expect(api.fetchSignals).toHaveBeenCalledWith({
        ticker: "0700.HK",
        page: 1,
        page_size: 12,
      });
    });
    expect(await screen.findByText("Latest 0700.HK card")).toBeInTheDocument();
    expect(screen.getByLabelText("Chat ticker")).toHaveValue("0700.HK");
  });

  it("uses compact 40x40 icon-only mobile FAB classes with hidden sm:inline label and solid expanded surface", async () => {
    const { FloatingEvidenceChat } = await import("@/components/FloatingEvidenceChat");
    renderWithProviders(<FloatingEvidenceChat />);

    const launcher = screen.getByTestId("floating-chat-launcher");
    expect(launcher).toHaveAttribute("aria-label", "Open Evidence Chat");
    expect(launcher.className).toContain("h-10");
    expect(launcher.className).toContain("w-10");
    expect(launcher.className).toContain("justify-center");
    expect(launcher.className).toContain("rounded-full");
    expect(launcher.className).toContain("p-0");
    expect(launcher.className).toContain("bottom-4");
    expect(launcher.className).toContain("right-3");
    expect(launcher.className).toContain("sm:bottom-5");
    expect(launcher.className).toContain("sm:right-5");
    expect(launcher.className).toContain("sm:h-auto");
    expect(launcher.className).toContain("sm:w-auto");
    expect(launcher.className).toContain("sm:px-3.5");
    expect(launcher.className).toContain("sm:py-2");

    const labelSpan = within(launcher).getByText("Chat");
    expect(labelSpan.className).toContain("hidden");
    expect(labelSpan.className).toContain("sm:inline");

    fireEvent.click(launcher);
    const dialog = await screen.findByRole("dialog", {
      name: /marketpulse evidence chat/i,
    });
    expect(dialog.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(dialog.className).not.toContain("backdrop-blur");
  });
});

// ── SignalEvidenceChat (HKEX Commuter Co-Pilot, Formatting & Cited Copy) ─────

describe("SignalEvidenceChat (HKEX commuter quick-asks & copy cited answer)", () => {
  it("renders HKEX-tailored quick-ask chips when ticker ends with .HK", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.askSignalEvidence).mockResolvedValue({
      answer: "Support sits near HK$374.20 with invalidation below HK$365.00.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { SignalEvidenceChat } = await import("@/components/SignalEvidenceChat");
    renderWithProviders(<SignalEvidenceChat cardId={205} ticker="0700.HK" />);

    const supportChip = screen.getByRole("button", {
      name: "Key HK$ support & invalidation?",
    });
    const southboundChip = screen.getByRole("button", {
      name: "Southbound & China macro risks?",
    });
    expect(supportChip).toBeInTheDocument();
    expect(southboundChip).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Where do the 4 desks disagree?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Which claims are verified?" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "What changed?" }),
    ).not.toBeInTheDocument();

    fireEvent.click(supportChip);
    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        205,
        expect.objectContaining({
          question: "Key HK$ support & invalidation?",
        }),
      );
    });
  });

  it("strips raw ** markers, renders bullet list items cleanly, and copies answer + citations to clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    try {
      const api = await import("@/lib/api");
      const rawAnswer =
        "**Tencent (0700.HK) key levels:**\n- **Support:** HK$374.20 aligns with 50d SMA\n• **Invalidation:** Daily close below HK$365.00";
      vi.mocked(api.askSignalEvidence).mockResolvedValue({
        answer: rawAnswer,
        citations: [
          {
            label: "HKEX Filing",
            source_type: "source",
            source: "hkexnews.hk",
            url: "https://hkexnews.hk/0700",
            quote: "Buyback pace maintained.",
          },
          {
            label: "Market Snapshot",
            source_type: "snapshot",
            source: "Yahoo Finance",
            url: null,
            quote: "Spot HK$388.40",
          },
        ],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

      const { SignalEvidenceChat } = await import("@/components/SignalEvidenceChat");
      renderWithProviders(<SignalEvidenceChat cardId={205} ticker="0700.HK" />);

      fireEvent.click(
        screen.getByRole("button", { name: "Key HK$ support & invalidation?" }),
      );

      const copyBtn = await screen.findByTestId("chat-copy-answer-btn");
      expect(copyBtn).toHaveAttribute("aria-label", "Copy cited answer");
      expect(copyBtn).toHaveTextContent("Copy");

      // Raw markdown ** markers stripped and bullets rendered as clean list items
      const log = screen.getByRole("log", { name: /evidence chat messages/i });
      expect(log.textContent).not.toContain("**");
      expect(
        within(log).getByText("Tencent (0700.HK) key levels:"),
      ).toBeInTheDocument();
      const listItems = within(log).getAllByRole("listitem");
      expect(listItems).toHaveLength(2);
      expect(listItems[0]).toHaveTextContent("Support: HK$374.20 aligns with 50d SMA");
      expect(listItems[1]).toHaveTextContent(
        "Invalidation: Daily close below HK$365.00",
      );

      // Clicking Copy copies ticker-prefixed digest + citations and shows Copied confirmation
      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      const copiedDigest = writeText.mock.calls[0][0] as string;
      expect(copiedDigest).toContain("[0700.HK] ");
      expect(copiedDigest).toContain(rawAnswer);
      expect(copiedDigest).toContain("Sources:");
      expect(copiedDigest).toContain(
        "- HKEX Filing: hkexnews.hk https://hkexnews.hk/0700",
      );
      expect(copiedDigest).toContain("- Market Snapshot: Yahoo Finance");

      expect(await screen.findByTestId("chat-copy-answer-btn")).toHaveTextContent(
        "✓ Copied",
      );
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });
});
