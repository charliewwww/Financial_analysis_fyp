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
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { LLM_CREDS_STORAGE_KEY } from "@/lib/llm-creds";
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
  getTickerNote,
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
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

    // Saved Watchlist Quick-Jump Strip inside Notes & Backup tab with live colored dots + bilingual HKEX labels
    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    const nvdaChip = await screen.findByRole("link", { name: /NVDA/i });
    expect(nvdaChip).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(nvdaChip.querySelector('[data-signal="BULLISH"]')).toBeInTheDocument();

    const tencentChip = screen.getByRole("link", { name: /0700\.HK/i });
    expect(tencentChip).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    expect(tencentChip).toHaveTextContent("Tencent 騰訊");
    expect(tencentChip.querySelector('[data-signal="BEARISH"]')).toBeInTheDocument();

    const babaChip = screen.getByRole("link", { name: /9988\.HK/i });
    expect(babaChip).toHaveTextContent("Alibaba 阿里巴巴");
    expect(babaChip.querySelector('[data-signal="NEUTRAL"]')).toBeInTheDocument();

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

    // Empty watchlist CTA to /tickers inside Notes & Backup tab
    fireEvent.click(screen.getByTestId("profile-tab-notes"));
    const exploreLink = await screen.findByRole("link", { name: /explore decision desk/i });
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

  it("exports ONLY default from profile/page.tsx, copies workspace profile Markdown with fallback & timer cleanup, and wraps watchlist chips with min-w-0 max-w-full", async () => {
    const profilePageMod = await import("@/app/profile/page");
    expect(Object.keys(profilePageMod)).toEqual(["default"]);
    const ProfilePage = profilePageMod.default;

    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue(makeProfile());
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: true,
      dev_login_available: false,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([
      { id: 1, ticker: "NVDA", notes: null, sector_id: "ai", added_at: "2026-06-01T00:00:00Z" },
      { id: 2, ticker: "0700.HK", notes: null, sector_id: "hk_tech", added_at: "2026-06-02T00:00:00Z" },
      { id: 3, ticker: "9988.HK", notes: null, sector_id: "hk_tech", added_at: "2026-06-03T00:00:00Z" },
    ]);
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst", is_builtin: true }),
    ]);
    vi.mocked(api.fetchPerformance).mockResolvedValue(makePerformance());
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard({ id: 1, ticker: "NVDA", signal: "BULLISH", conviction: 4 }),
        makeCard({ id: 2, ticker: "0700.HK", signal: "BEARISH", conviction: 3 }),
      ],
      total: 2,
      page: 1,
      page_size: 40,
    });

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const execCommandMock = vi.fn().mockReturnValue(true);
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: execCommandMock,
    });

    try {
      const { unmount } = renderWithProviders(<ProfilePage />);

      const copyBtn = await screen.findByTestId("profile-copy-summary-btn");
      fireEvent.click(screen.getByTestId("profile-tab-notes"));
      const watchlistGrid = await screen.findByTestId("watchlist-strip-grid");
      await waitFor(() => {
        expect(
          watchlistGrid.querySelector('[data-signal="BULLISH"]'),
        ).toBeInTheDocument();
      });

      // Button styling, print suppression, and mobile-safe toolbar wrapper
      expect(copyBtn).toHaveTextContent("Copy Profile");
      expect(copyBtn.className).toContain("al-chip-btn");
      expect(copyBtn.className).toContain("print:hidden");
      expect(copyBtn.parentElement?.className).toContain("flex-wrap");
      expect(copyBtn.parentElement?.className).toContain("min-w-0");
      expect(copyBtn.parentElement?.className).toContain("max-w-full");

      // Every saved watchlist chip link carries min-w-0 max-w-full for 0px mobile overflow
      const watchlistLinks = within(watchlistGrid).getAllByRole("link");
      expect(watchlistLinks).toHaveLength(3);
      for (const link of watchlistLinks) {
        expect(link.className).toContain("min-w-0");
        expect(link.className).toContain("max-w-full");
      }

      // Return to Defaults & Risk tab for default controls & copy test
      fireEvent.click(screen.getByTestId("profile-tab-defaults"));

      vi.useFakeTimers();

      // 1. Primary copy path: Platform Default + default budgets/routine + live watchlist stances
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const defaultMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(defaultMd).toMatch(
        /^# MarketPulse Workspace Profile & Routine \(\d{4}-\d{2}-\d{2}\)/,
      );
      expect(defaultMd).toContain("| Setting | Value |");
      expect(defaultMd).toContain("| Default Market | US · USD |");
      expect(defaultMd).toContain(
        "| Account Sizing Budget | $25,000 (US) · HK$250,000 (HKEX) |",
      );
      expect(defaultMd).toContain(
        "| Risk Per Trade | 1.0% (Standard · $250 US / HK$2,500 HKEX max) |",
      );
      expect(defaultMd).toContain("| Model Routing | Platform Default |");
      expect(defaultMd).toContain(
        "| Active Commute Routine | 08:15 HKT · 12:15 HKT |",
      );
      expect(defaultMd).toContain(
        "| Watchlist Tickers | 3 saved — NVDA (BULLISH 4/5), 0700.HK (BEARISH 3/5), 9988.HK |",
      );
      expect(defaultMd).toContain(
        "> Generated by MarketPulse · Personal Workspace Configuration.",
      );

      expect(copyBtn).toHaveTextContent("✓ Copied profile");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // Confirmation resets cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Profile");

      // 2. Updated preferences (HKEX, $100k/HK$1M, 2.0%, 21:00 HKT, BYO routing) + clipboard rejection fallback
      fireEvent.click(screen.getByRole("button", { name: "HK · HKEX" }));
      fireEvent.click(screen.getByTestId("profile-us-account-100000"));
      fireEvent.click(screen.getByTestId("profile-hk-account-1000000"));
      fireEvent.click(screen.getByTestId("profile-risk-pct-2"));
      fireEvent.click(screen.getByTestId("profile-routine-pre_us_open"));
      window.localStorage.setItem(
        LLM_CREDS_STORAGE_KEY,
        JSON.stringify({
          apiKey: "sk-or-secret-never-export",
          baseUrl: "https://openrouter.ai/api/v1",
          model: "google/gemini-2.5-flash",
        }),
      );
      act(() => {
        window.dispatchEvent(
          new StorageEvent("storage", { key: LLM_CREDS_STORAGE_KEY }),
        );
      });

      writeTextMock.mockRejectedValueOnce(new Error("Clipboard blocked"));
      execCommandMock.mockReturnValueOnce(false).mockReturnValueOnce(true);

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(2);
      const updatedMd = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(updatedMd).toContain("| Default Market | HK · HKEX |");
      expect(updatedMd).toContain(
        "| Account Sizing Budget | $100,000 (US) · HK$1,000,000 (HKEX) |",
      );
      expect(updatedMd).toContain(
        "| Risk Per Trade | 2.0% (Active · $2,000 US / HK$20,000 HKEX max) |",
      );
      expect(updatedMd).toContain(
        "| Model Routing | BYO (openrouter.ai · google/gemini-2.5-flash) |",
      );
      expect(updatedMd).not.toContain("sk-or-secret-never-export");
      expect(updatedMd).toContain(
        "| Active Commute Routine | 08:15 HKT · 12:15 HKT · 21:00 HKT |",
      );

      expect(execCommandMock).toHaveBeenCalledTimes(2);
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("✓ Copied profile");
      expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
      expect(copyBtn.style.color).toBe("var(--al-green-fg)");

      // 3. Unmount mid-timer cleans up timeout with zero React warnings
      const clearsBeforeUnmount = clearTimeoutSpy.mock.calls.length;
      unmount();
      expect(clearTimeoutSpy.mock.calls.length).toBeGreaterThan(
        clearsBeforeUnmount,
      );
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      clearTimeoutSpy.mockRestore();
      errorSpy.mockRestore();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        Reflect.deleteProperty(document, "execCommand");
      }
    }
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

  it("formats multi-turn Q&A transcripts via buildEvidenceChatTranscriptMarkdown with ticker, grounded tag, citations, limitations, and zero raw tag leaks", async () => {
    const { buildEvidenceChatTranscriptMarkdown } = await import(
      "@/components/SignalEvidenceChat"
    );

    const md = buildEvidenceChatTranscriptMarkdown(
      [
        { role: "user", content: "Key HK$ support & invalidation?" },
        {
          role: "assistant",
          grounded: true,
          content:
            "**Tencent (0700.HK) levels [SOURCE: HKEX 2026]:**\n- **Support:** HK$374.20 aligns with 50d SMA [SOURCE: Market Snapshot]\n• **Invalidation:** Daily close below HK$365.00",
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
          limitations: ["Intraday Southbound flow lags by 15 minutes."],
        },
        { role: "user", content: "Southbound & China macro risks?" },
        {
          role: "assistant",
          grounded: false,
          content: "FX volatility and ad-spend seasonality remain secondary watch items.",
          citations: [],
          limitations: [],
        },
      ],
      "0700.hk",
      "Tencent Q2 Evidence Check",
    );

    expect(md.startsWith("## [0700.HK] Ask Desk Evidence Q&A\n")).toBe(true);
    expect(md).toContain("Context: Tencent Q2 Evidence Check");
    expect(md).toContain("2 Q&A turns · Grounded Evidence Digest");
    expect(md).toContain("### Q1: Key HK$ support & invalidation?");
    expect(md).toContain("**Answer (Grounded):**");
    expect(md).toContain("Tencent (0700.HK) levels:");
    expect(md).toContain("- Support: HK$374.20 aligns with 50d SMA");
    expect(md).toContain("- Invalidation: Daily close below HK$365.00");
    expect(md).toContain("Sources:\n- HKEX Filing: hkexnews.hk https://hkexnews.hk/0700\n- Market Snapshot: Yahoo Finance");
    expect(md).toContain("Limitations:\n- Intraday Southbound flow lags by 15 minutes.");
    expect(md).toContain("### Q2: Southbound & China macro risks?");
    expect(md).toContain("**Answer:**\nFX volatility and ad-spend seasonality remain secondary watch items.");
    expect(md).not.toContain("[SOURCE:");
    expect(md).not.toContain("**Tencent");
    expect(md).not.toContain("**Support:**");
    for (const line of md.split("\n")) {
      expect(line).toBe(line.trimEnd());
    }

    // Fallback header when ticker is omitted or "SIGNAL CARD"
    const genericMd = buildEvidenceChatTranscriptMarkdown(
      [
        { role: "user", content: "What changed?" },
        { role: "assistant", grounded: true, content: "Order backlog rose 18% YoY." },
      ],
      "signal card",
    );
    expect(genericMd.startsWith("## Ask Desk Evidence Q&A\n")).toBe(true);
    expect(genericMd).not.toContain("Context:");
    expect(genericMd).toContain("1 Q&A turn · Grounded Evidence Digest");

    // Empty message array produces empty string
    expect(buildEvidenceChatTranscriptMarkdown([], "NVDA")).toBe("");
  });

  it("hides chat-copy-qa-btn before any assistant reply, shows it after replies arrive, copies full Markdown Q&A, flips to ✓ Copied Q&A, and renders zero al-glass", async () => {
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
      vi.mocked(api.askSignalEvidence)
        .mockResolvedValueOnce({
          answer: "**CoWoS checks** confirm Blackwell ramp [SOURCE: Supply Check].",
          citations: [
            {
              label: "SEC 10-Q",
              source_type: "source",
              source: "sec.gov",
              url: "https://sec.gov/nvda-10q",
              quote: "Data center demand remains supply constrained.",
            },
          ],
          limitations: ["Check reflects Taiwan channel sample."],
          grounded: true,
          suggested_questions: ["What would invalidate this?"],
        })
        .mockResolvedValueOnce({
          answer: "- **Invalidation:** Rack yield slip beyond Q3.",
          citations: [],
          limitations: [],
          grounded: true,
          suggested_questions: [],
        });

      const { SignalEvidenceChat } = await import("@/components/SignalEvidenceChat");
      const { container } = renderWithProviders(
        <SignalEvidenceChat
          cardId={101}
          ticker="NVDA"
          title="NVDA Supply Chain Desk"
        />,
      );

      // Zero al-glass surface classes remain on SignalEvidenceChat
      expect(container.querySelector(".al-glass")).toBeNull();
      const rootSection = container.querySelector("section");
      expect(rootSection?.className).toContain("bg-[var(--al-surface-card)]");
      expect(rootSection?.className).not.toContain("al-glass");

      // Hidden while chat is empty
      expect(screen.queryByTestId("chat-copy-qa-btn")).not.toBeInTheDocument();

      // Turn 1
      fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
      const copyQaBtn = await screen.findByTestId("chat-copy-qa-btn");
      expect(copyQaBtn).toHaveAttribute("aria-label", "Copy full Q&A digest");
      expect(copyQaBtn).toHaveTextContent("Copy Q&A");

      // Turn 2
      fireEvent.click(
        screen.getByRole("button", { name: "What would invalidate this?" }),
      );
      expect(
        await screen.findByText("Invalidation: Rack yield slip beyond Q3."),
      ).toBeInTheDocument();

      // Click Copy Q&A -> copies full 2-turn Markdown transcript and flips to ✓ Copied Q&A
      fireEvent.click(copyQaBtn);
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      const copiedMd = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedMd).toContain("## [NVDA] Ask Desk Evidence Q&A");
      expect(copiedMd).toContain("Context: NVDA Supply Chain Desk");
      expect(copiedMd).toContain("2 Q&A turns · Grounded Evidence Digest");
      expect(copiedMd).toContain("### Q1: What changed?");
      expect(copiedMd).toContain("CoWoS checks confirm Blackwell ramp.");
      expect(copiedMd).not.toContain("[SOURCE:");
      expect(copiedMd).toContain("- SEC 10-Q: sec.gov https://sec.gov/nvda-10q");
      expect(copiedMd).toContain("- Check reflects Taiwan channel sample.");
      expect(copiedMd).toContain("### Q2: What would invalidate this?");
      expect(copiedMd).toContain("- Invalidation: Rack yield slip beyond Q3.");

      expect(await screen.findByTestId("chat-copy-qa-btn")).toHaveTextContent(
        "✓ Copied Q&A",
      );
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });

  it("hardens FloatingEvidenceChat dialog with data-testid, solid-opaque bg-white/dark:bg-[#161e2e], isolation: isolate, zero al-glass, and compact Copy Q&A strip", async () => {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });
    vi.mocked(api.askSignalEvidence).mockResolvedValue({
      answer: "Hyperscaler orders accelerated sequentially.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { FloatingEvidenceChat } = await import("@/components/FloatingEvidenceChat");
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));

    const dialog = await screen.findByTestId("floating-chat-dialog");
    expect(dialog).toHaveAttribute("role", "dialog");
    expect(dialog).toHaveAttribute("aria-label", "MarketPulse evidence chat");
    expect(dialog.className).toContain("bg-white");
    expect(dialog.className).toContain("dark:bg-[#161e2e]");
    expect(dialog.className).toContain("border-[var(--al-outline)]");
    expect(dialog.className).toContain("shadow-2xl");
    expect(dialog.className).toContain("min-w-0");
    expect(dialog.className).toContain("sm:max-w-[calc(100vw-2.5rem)]");
    expect(dialog.className).not.toContain("al-glass");
    expect(dialog.className).not.toContain("backdrop-blur");
    expect(dialog.style.isolation).toBe("isolate");
    expect(dialog.querySelector(".al-glass")).toBeNull();

    const body = within(dialog).getByTestId("floating-chat-body");
    expect(body.className).toContain("bg-white");
    expect(body.className).toContain("dark:bg-[#161e2e]");
    expect(body.className).toContain("min-w-0");

    // Copy Q&A button hidden before any assistant response, appears in compact strip after reply
    expect(within(dialog).queryByTestId("chat-copy-qa-btn")).not.toBeInTheDocument();
    fireEvent.click(await within(dialog).findByRole("button", { name: "What changed?" }));
    const copyQaBtn = await within(dialog).findByTestId("chat-copy-qa-btn");
    expect(copyQaBtn).toHaveTextContent("Copy Q&A");
  });

  it("pins FloatingEvidenceChat dialog inside both mobile viewport edges via left-3 right-3 w-auto with responsive desktop sm:w-[392px]/sm:w-[640px] and zero inline 100vw width", async () => {
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 101, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import("@/components/FloatingEvidenceChat");
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    // Mobile edge-pinning classes prevent 100vw vs clientWidth scrollbar-width left-edge clipping
    expect(dialog.className).toContain("left-3");
    expect(dialog.className).toContain("right-3");
    expect(dialog.className).toContain("w-auto");
    expect(dialog.className).toContain("sm:left-auto");
    expect(dialog.className).toContain("sm:right-5");
    expect(dialog.className).toContain("sm:max-w-[calc(100vw-2.5rem)]");
    expect(dialog.className).toContain("sm:w-[392px]");
    expect(dialog.className).not.toContain("sm:w-[640px]");

    // No inline width / 100vw style; solid opaque isolation retained
    expect(dialog.style.width).toBe("");
    expect(dialog.getAttribute("style") ?? "").not.toContain("100vw");
    expect(dialog.style.opacity).toBe("1");
    expect(dialog.style.isolation).toBe("isolate");
    expect(dialog.className).toContain("bg-white");
    expect(dialog.className).toContain("dark:bg-[#161e2e]");
    expect(dialog.className).not.toContain("al-glass");
    expect(dialog.className).not.toContain("backdrop-blur");

    // Expanding toggles sm:w-[392px] -> sm:w-[640px] while keeping mobile left-3 right-3 and zero inline width
    fireEvent.click(within(dialog).getByRole("button", { name: "Expand evidence chat" }));
    expect(dialog.className).toContain("sm:w-[640px]");
    expect(dialog.className).not.toContain("sm:w-[392px]");
    expect(dialog.className).toContain("left-3");
    expect(dialog.className).toContain("right-3");
    expect(dialog.style.width).toBe("");
    expect(dialog.getAttribute("style") ?? "").not.toContain("100vw");

    // Shrinking restores sm:w-[392px]
    fireEvent.click(within(dialog).getByRole("button", { name: "Shrink evidence chat" }));
    expect(dialog.className).toContain("sm:w-[392px]");
    expect(dialog.className).not.toContain("sm:w-[640px]");
  });

  it("sanitizeAssistantAnswerText cleanly unwraps valid JSON, truncated JSON with escapes, <think> blocks, code fences, and leaves plain prose untouched", async () => {
    const { sanitizeAssistantAnswerText } = await import(
      "@/components/SignalEvidenceChat"
    );

    // 1. Valid JSON payload
    expect(
      sanitizeAssistantAnswerText(
        JSON.stringify({
          answer:
            "Blackwell shipments rose 22% QoQ.\n- CoWoS capacity expanded\n- Gross margin held 74%",
          citations: [],
          grounded: true,
        }),
      ),
    ).toBe(
      "Blackwell shipments rose 22% QoQ.\n- CoWoS capacity expanded\n- Gross margin held 74%",
    );

    // 2. Truncated JSON missing closing quote & brace with escaped characters and [SOURCE:...] token
    const truncatedJson =
      '{ "answer": "The primary change is \\"Blackwell\\" demand.\\n- Margin:\\t74%\\\\verified [SOURCE: SEC 10-Q]';
    expect(sanitizeAssistantAnswerText(truncatedJson)).toBe(
      'The primary change is "Blackwell" demand.\n- Margin:\t74%\\verified',
    );

    // 3. <think>...</think> prefix + fenced JSON + [SOURCE:...]
    const thinkFencedJson =
      '<think>Cross-checking HKEX filing and channel checks.\nValidating numbers.</think>\n```json\n{\n  "answer": "Buyback pace accelerated in Q2 [SOURCE: HKEX Filing].",\n  "grounded": true\n}\n```';
    expect(sanitizeAssistantAnswerText(thinkFencedJson)).toBe(
      "Buyback pace accelerated in Q2.",
    );

    // 4. <think>...</think> prefix + truncated unclosed ```json fence
    const thinkTruncatedFenced =
      '<think>Analyzing risks</think>\n```json\n{"answer": "Export caps remain the main overhang.\\n- Hyperscaler capex pacing';
    expect(sanitizeAssistantAnswerText(thinkTruncatedFenced)).toBe(
      "Export caps remain the main overhang.\n- Hyperscaler capex pacing",
    );

    // 5. <think>...</think> prefix before plain prose
    expect(
      sanitizeAssistantAnswerText(
        "<think>Checking flows...</think>\n\nSouthbound inflows rose HK$4.2B over 5 sessions.",
      ),
    ).toBe("Southbound inflows rose HK$4.2B over 5 sessions.");

    // 6. Clean plain prose & bullet lists remain completely untouched
    const cleanProse =
      "**NVDA key takeaways:**\n- **Catalyst:** CoWoS capacity up 25%\n• **Risk:** Export control tightening";
    expect(sanitizeAssistantAnswerText(cleanProse)).toBe(cleanProse);
  });

  it("renders unwrapped prose in SignalEvidenceChat bubble, single-answer Copy, and full-thread Copy Q&A with zero raw JSON or <think> leakage", async () => {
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
      vi.mocked(api.askSignalEvidence)
        .mockResolvedValueOnce({
          answer:
            '<think>Reviewing 10-Q figures</think>\n{ "answer": "The primary change is \\"Blackwell\\" rack volume rising 25%.\\n- **CoWoS:** Supply tight through Q4 [SOURCE: SEC 10-Q]',
          citations: [
            {
              label: "SEC 10-Q",
              source_type: "source",
              source: "sec.gov",
              url: "https://sec.gov/nvda-10q",
              quote: "Rack demand remains supply constrained.",
            },
          ],
          limitations: [],
          grounded: true,
          suggested_questions: ["What would invalidate this?"],
        })
        .mockResolvedValueOnce({
          answer:
            '```json\n{"answer": "Invalidation triggers below 50d SMA.\\n- Watch hyperscaler capex guidance", "grounded": true}\n```',
          citations: [],
          limitations: [],
          grounded: true,
          suggested_questions: [],
        });

      const { SignalEvidenceChat } = await import("@/components/SignalEvidenceChat");
      renderWithProviders(
        <SignalEvidenceChat
          cardId={101}
          ticker="NVDA"
          title="NVDA Supply Chain Desk"
        />,
      );

      // Turn 1: truncated JSON + <think> + [SOURCE:...]
      fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

      const log = screen.getByRole("log", { name: /evidence chat messages/i });
      expect(
        await within(log).findByText(
          'The primary change is "Blackwell" rack volume rising 25%.',
        ),
      ).toBeInTheDocument();
      expect(
        within(log).getByText("CoWoS: Supply tight through Q4"),
      ).toBeInTheDocument();
      expect(log.textContent).not.toContain('"answer"');
      expect(log.textContent).not.toContain("{ ");
      expect(log.textContent).not.toContain("<think>");
      expect(log.textContent).not.toContain("[SOURCE:");

      // Single-answer Copy unwraps cleanly too
      fireEvent.click(screen.getByTestId("chat-copy-answer-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
      });
      const copiedSingle = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedSingle).toContain(
        '[NVDA] The primary change is "Blackwell" rack volume rising 25%.',
      );
      expect(copiedSingle).toContain("- **CoWoS:** Supply tight through Q4");
      expect(copiedSingle).not.toContain('"answer"');
      expect(copiedSingle).not.toContain("<think>");
      expect(copiedSingle).not.toContain("[SOURCE:");

      // Turn 2: fenced valid JSON
      fireEvent.click(
        screen.getByRole("button", { name: "What would invalidate this?" }),
      );
      expect(
        await within(log).findByText("Invalidation triggers below 50d SMA."),
      ).toBeInTheDocument();
      expect(
        within(log).getByText("Watch hyperscaler capex guidance"),
      ).toBeInTheDocument();

      // Full-thread Copy Q&A Markdown output unwraps both turns cleanly
      fireEvent.click(screen.getByTestId("chat-copy-qa-btn"));
      await waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(2);
      });
      const copiedMd = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(copiedMd).toContain("### Q1: What changed?");
      expect(copiedMd).toContain(
        'The primary change is "Blackwell" rack volume rising 25%.',
      );
      expect(copiedMd).toContain("- CoWoS: Supply tight through Q4");
      expect(copiedMd).toContain("### Q2: What would invalidate this?");
      expect(copiedMd).toContain("Invalidation triggers below 50d SMA.");
      expect(copiedMd).toContain("- Watch hyperscaler capex guidance");
      expect(copiedMd).not.toContain('"answer"');
      expect(copiedMd).not.toContain("<think>");
      expect(copiedMd).not.toContain("```json");
      expect(copiedMd).not.toContain("[SOURCE:");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });
});

// ── FloatingEvidenceChat (Cycle 94C: Portfolio, Pin & Private-Note Awareness) ─

describe("FloatingEvidenceChat (portfolio, pin & private-note awareness)", () => {
  afterEach(() => {
    cleanup();
    clearPortfolioState();
    clearPinnedTickers();
    clearTickerNotes();
    vi.restoreAllMocks();
  });

  it("keeps chat-portfolio-pills and chat-active-note completely hidden when portfolio, pins, and notes are empty", async () => {
    mockedPathname = "/tickers";
    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 301, ticker: "NVDA", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(nvdaCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [nvdaCard],
      total: 1,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("NVDA");
    });

    expect(
      within(dialog).queryByTestId("chat-portfolio-pills"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByTestId("chat-active-note"),
    ).not.toBeInTheDocument();
    expect(dialog.querySelector(".al-glass")).toBeNull();
  });

  it("renders deduplicated Your Book & Pins pills (holdings first then pins), switches ticker with tick audio, surfaces active saved note, and keeps zero .al-glass", async () => {
    mockedPathname = "/tickers";
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    // Seed holdings (NVDA, 0700.HK), overlapping + new pins (0700.HK duplicate, LLY), and saved note for 0700.HK
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 15,
      avgCost: 135,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 350,
      currency: "HKD",
    });
    togglePinnedTicker("0700.HK");
    togglePinnedTicker("LLY");
    const tencentNote =
      "Wait for HK$375 support retest before adding a second board lot.";
    saveTickerNote("0700.HK", tencentNote);

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 401, ticker: "NVDA", agent_id: 1 });
    const hkCard = makeCard({
      id: 402,
      ticker: "0700.HK",
      agent_id: 1,
      signal: "BULLISH",
      conviction: 4,
    });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) =>
      sym === "0700.HK" ? hkCard : nvdaCard,
    );
    vi.mocked(api.fetchSignals).mockImplementation(async (params) => {
      const card = params?.ticker === "0700.HK" ? hkCard : nvdaCard;
      return {
        items: [card],
        total: 1,
        page: 1,
        page_size: 12,
      };
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const strip = within(dialog).getByTestId("chat-portfolio-pills");
    expect(strip).toHaveTextContent("Your Book & Pins");
    expect(strip.className).toContain("bg-white");
    expect(strip.className).toContain("dark:bg-[#161e2e]");
    expect(strip.className).not.toContain("al-glass");

    const pillGroup = within(strip).getByRole("group", {
      name: /your book and pins/i,
    });
    expect(pillGroup.className).toContain("flex-wrap");
    expect(pillGroup.className).toContain("gap-1.5");

    // Deduplicated order: holdings first (NVDA, 0700.HK), then pinned (LLY)
    const buttons = within(pillGroup).getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons.map((b) => b.getAttribute("data-testid"))).toEqual([
      "chat-quick-ticker-NVDA",
      "chat-quick-ticker-0700.HK",
      "chat-quick-ticker-LLY",
    ]);
    expect(buttons.map((b) => b.getAttribute("data-source"))).toEqual([
      "book",
      "book",
      "pin",
    ]);
    for (const btn of buttons) {
      expect(btn.className).toContain("shrink-0");
      expect(btn.className).not.toContain("al-glass");
    }

    // NVDA is initially active with brushed-gold highlight; no note banner since NVDA has no saved note
    const nvdaPill = within(strip).getByTestId("chat-quick-ticker-NVDA");
    const hkPill = within(strip).getByTestId("chat-quick-ticker-0700.HK");
    expect(nvdaPill).toHaveAttribute("aria-pressed", "true");
    expect(nvdaPill.className).toContain("bg-[#fef9eb]");
    expect(nvdaPill.className).toContain("dark:bg-[#241d0c]");
    expect(hkPill).toHaveAttribute("aria-pressed", "false");
    expect(
      within(dialog).queryByTestId("chat-active-note"),
    ).not.toBeInTheDocument();

    // Clicking 0700.HK switches active ticker cleanly with playDeskSound("tick") and surfaces active saved note
    soundSpy.mockClear();
    fireEvent.click(hkPill);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
    });
    expect(await within(dialog).findByText("Latest 0700.HK card")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Chat ticker")).toHaveValue("0700.HK");
    expect(hkPill).toHaveAttribute("aria-pressed", "true");
    expect(hkPill.className).toContain("bg-[#fef9eb]");
    expect(hkPill.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaPill).toHaveAttribute("aria-pressed", "false");

    const noteBanner = within(dialog).getByTestId("chat-active-note");
    expect(noteBanner).toHaveAttribute("title", tencentNote);
    expect(noteBanner).toHaveTextContent(`My note: ${tencentNote}`);
    expect(noteBanner.className).toContain("bg-[#fef9eb]");
    expect(noteBanner.className).toContain("dark:bg-[#241d0c]");
    expect(noteBanner.className).not.toContain("al-glass");
    expect(noteBanner.querySelector(".line-clamp-2")).not.toBeNull();
    expect(dialog.querySelector(".al-glass")).toBeNull();
  });

  it("caps quick-jump strip at 6 deduplicated tickers and normalizes HKEX short/padded codes for notes & active pill state", async () => {
    mockedPathname = "/tickers";
    // 4 holdings + 4 pinned (including 700.HK duplicate of 0700.HK) -> 6 pills max (4 book + 2 newest non-dup pins)
    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 130, currency: "USD" });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 100, avgCost: 360, currency: "HKD" });
    upsertPortfolioHolding({ ticker: "MSFT", shares: 5, avgCost: 420, currency: "USD" });
    upsertPortfolioHolding({ ticker: "1299.HK", shares: 500, avgCost: 65, currency: "HKD" });
    // togglePinnedTicker prepends newest first -> order in pinnedTickers: ["META", "LLY", "AAPL", "700.HK"]
    togglePinnedTicker("700.HK");
    togglePinnedTicker("AAPL");
    togglePinnedTicker("LLY");
    togglePinnedTicker("META");

    const shortCodeNote = "HKEX short code normalized cleanly to 0700.HK.";
    saveTickerNote("700", shortCodeNote);

    const api = await import("@/lib/api");
    const nvdaCard = makeCard({ id: 501, ticker: "NVDA", agent_id: 1 });
    const hkShortCard = makeCard({ id: 502, ticker: "700.HK", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchLatestSignal).mockImplementation(async (sym) =>
      sym === "700.HK" || sym === "0700.HK" ? hkShortCard : nvdaCard,
    );
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    const strip = within(dialog).getByTestId("chat-portfolio-pills");
    const buttons = within(strip).getAllByRole("button");
    expect(buttons).toHaveLength(6);
    expect(buttons.map((b) => b.getAttribute("data-testid"))).toEqual([
      "chat-quick-ticker-NVDA",
      "chat-quick-ticker-0700.HK",
      "chat-quick-ticker-MSFT",
      "chat-quick-ticker-1299.HK",
      "chat-quick-ticker-META",
      "chat-quick-ticker-LLY",
    ]);
    expect(buttons.map((b) => b.getAttribute("data-source"))).toEqual([
      "book",
      "book",
      "book",
      "book",
      "pin",
      "pin",
    ]);

    // Manually submit unpadded "700.HK" -> matches 0700.HK saved note & highlights 0700.HK pill
    const input = within(dialog).getByLabelText("Chat ticker");
    fireEvent.change(input, { target: { value: "700.HK" } });
    fireEvent.submit(input.closest("form")!);

    const noteBanner = await within(dialog).findByTestId("chat-active-note");
    expect(noteBanner).toHaveTextContent(`My note: ${shortCodeNote}`);
    expect(
      within(strip).getByTestId("chat-quick-ticker-0700.HK"),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("shows active saved note on /signals/[id] routes and switches cleanly to a quick-jump holding ticker", async () => {
    mockedPathname = "/signals/601";
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    const nvdaNote = "Hold core NVDA unless CoWoS utilization drops below 85%.";
    const hkNote = "Tencent buyback cadence cushions dips below HK$380.";
    saveTickerNote("NVDA", nvdaNote);
    saveTickerNote("0700.HK", hkNote);

    const api = await import("@/lib/api");
    const routeCard = makeCard({ id: 601, ticker: "NVDA", agent_id: 1 });
    const hkCard = makeCard({ id: 602, ticker: "0700.HK", agent_id: 1 });
    vi.mocked(api.fetchAgents).mockResolvedValue([
      makeAgent({ id: 1, name: "Supply Chain Analyst" }),
    ]);
    vi.mocked(api.fetchSignalCard).mockResolvedValue(routeCard);
    vi.mocked(api.fetchLatestSignal).mockResolvedValue(hkCard);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 12,
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    // Signal #601 (NVDA) shows NVDA's saved note right away
    expect(await within(dialog).findByTestId("chat-active-note")).toHaveTextContent(
      `My note: ${nvdaNote}`,
    );

    // Clicking 0700.HK pill switches cleanly off signal #601 onto Latest 0700.HK card + swaps note
    fireEvent.click(within(dialog).getByTestId("chat-quick-ticker-0700.HK"));

    expect(soundSpy).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("0700.HK");
    });
    expect(await within(dialog).findByText("Latest 0700.HK card")).toBeInTheDocument();
    expect(within(dialog).getByTestId("chat-active-note")).toHaveTextContent(
      `My note: ${hkNote}`,
    );
  });
});

// ── SignalEvidenceChat (Cycle 95B: Save to Note & Copy Thread) ───────────────

describe("SignalEvidenceChat (Cycle 95B: Save to Note & Copy Thread)", () => {
  afterEach(() => {
    cleanup();
    clearPortfolioState();
    clearPinnedTickers();
    clearTickerNotes();
    vi.restoreAllMocks();
  });

  it("distillAnswerToTickerNote strips markdown & citations, prefers crisp sentences within 200 chars, and truncates mid-thought cleanly with …", async () => {
    const { distillAnswerToTickerNote } = await import(
      "@/components/SignalEvidenceChat"
    );

    // 1. Empty / tag-only input returns empty string
    expect(distillAnswerToTickerNote("")).toBe("");
    expect(distillAnswerToTickerNote("   \n  ")).toBe("");
    expect(distillAnswerToTickerNote("[1] [SOURCE: HKEX Filing]")).toBe("");

    // 2. Strips <think>, JSON wrapper, bold, bullets, numeric citations, [SOURCE: ...], and collapses newlines
    const rawMessy =
      '<think>Checking HKEX filing</think>\n{"answer": "**Tencent (0700.HK) levels [SOURCE: HKEX 2026]:**\\n- **Support:** HK$374.20 aligns with 50d SMA [1]\\n• **Invalidation:** Daily close below HK$365.00 [2]"}';
    const distilledShort = distillAnswerToTickerNote(rawMessy);
    expect(distilledShort).toBe(
      "Tencent (0700.HK) levels: Support: HK$374.20 aligns with 50d SMA · Invalidation: Daily close below HK$365.00",
    );
    expect(distilledShort.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(distilledShort).not.toContain("**");
    expect(distilledShort).not.toContain("[1]");
    expect(distilledShort).not.toContain("[SOURCE:");
    expect(distilledShort).not.toContain("\n");
    expect(distilledShort.endsWith("…")).toBe(false);

    // 3. Long multi-sentence answer (>200 chars) keeps complete sentence(s) <= 200 without adding … and preserves decimals & .HK symbols
    const longMultiSentence =
      "Tencent (0700.HK) holds key support at HK$374.20 with Southbound inflows rising 14.5% across five sessions [1]. Management maintained the HK$100B buyback pace ahead of Q2 earnings while cloud margins expanded [2]. Secondary watch items include macro ad-spend seasonality and regulatory headlines across gaming peers [SOURCE: Desk Memo].";
    const distilledSentence = distillAnswerToTickerNote(longMultiSentence);
    expect(distilledSentence.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(distilledSentence).toBe(
      "Tencent (0700.HK) holds key support at HK$374.20 with Southbound inflows rising 14.5% across five sessions.",
    );
    expect(distilledSentence.endsWith("…")).toBe(false);

    // 4. Long single-sentence run-on (>200 chars, no sentence or clause boundary) truncates at a word boundary with …
    const longRunOn =
      "NVIDIA CoWoS advanced packaging checks across Taiwan foundry partners confirm sustained hyperscaler rack allocation momentum through the fourth quarter while management reiterates gross margin durability above seventy percent despite ongoing export licensing reviews across international cloud channels";
    const distilledRunOn = distillAnswerToTickerNote(longRunOn);
    expect(distilledRunOn.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
    expect(distilledRunOn.endsWith("…")).toBe(true);
    expect(distilledRunOn).not.toMatch(/\s…$/);
    expect(distilledRunOn.startsWith("NVIDIA CoWoS advanced packaging checks")).toBe(
      true,
    );
  });

  it("buildChatThreadMarkdown formats header, You/Analyst Desk turns, citations, limitations, and Desk fallback cleanly", async () => {
    const { buildChatThreadMarkdown } = await import(
      "@/components/SignalEvidenceChat"
    );

    const fixedDate = new Date("2026-12-23T08:15:00Z");

    const md = buildChatThreadMarkdown({
      ticker: "0700.hk",
      title: "Latest 0700.HK card",
      now: fixedDate,
      messages: [
        { role: "user", content: "Key HK$ support & invalidation?" },
        {
          role: "assistant",
          grounded: true,
          content:
            "**Tencent (0700.HK) levels [SOURCE: HKEX 2026]:**\n- **Support:** HK$374.20 aligns with 50d SMA\n• **Invalidation:** Daily close below HK$365.00",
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
          limitations: ["Southbound flow lags 15 minutes."],
        },
        { role: "user", content: "What is the near-term catalyst?" },
        {
          role: "assistant",
          grounded: true,
          content: "Q2 gaming bookings and WeChat video ad load expansion.",
          citations: [],
          limitations: [],
        },
      ],
    });

    expect(
      md.startsWith("# MarketPulse Evidence Q&A — 0700.HK (2026-12-23)\n"),
    ).toBe(true);
    expect(md).toContain("Context: Latest 0700.HK card");
    expect(md).toContain("**You:** Key HK$ support & invalidation?");
    expect(md).toContain("**Analyst Desk:**\nTencent (0700.HK) levels:");
    expect(md).toContain("- Support: HK$374.20 aligns with 50d SMA");
    expect(md).toContain("- Invalidation: Daily close below HK$365.00");
    expect(md).toContain(
      "Sources:\n- HKEX Filing: hkexnews.hk https://hkexnews.hk/0700\n- Market Snapshot: Yahoo Finance",
    );
    expect(md).toContain("Limitations:\n- Southbound flow lags 15 minutes.");
    expect(md).toContain("**You:** What is the near-term catalyst?");
    expect(md).toContain(
      "**Analyst Desk:** Q2 gaming bookings and WeChat video ad load expansion.",
    );
    expect(md).not.toContain("[SOURCE:");
    expect(md).not.toContain("**Tencent");
    for (const line of md.split("\n")) {
      expect(line).toBe(line.trimEnd());
    }

    // Fallback to "Desk" when ticker is omitted or "signal card"
    const deskMd = buildChatThreadMarkdown({
      ticker: "signal card",
      now: fixedDate,
      messages: [
        { role: "user", content: "What changed?" },
        { role: "assistant", content: "Order backlog rose 18% YoY." },
      ],
    });
    expect(
      deskMd.startsWith("# MarketPulse Evidence Q&A — Desk (2026-12-23)\n"),
    ).toBe(true);
    expect(deskMd).not.toContain("Context:");

    // Empty messages yields empty string
    expect(
      buildChatThreadMarkdown({ ticker: "NVDA", messages: [], now: fixedDate }),
    ).toBe("");
  });

  it("saves assistant reply to ticker-notes-store via chat-save-note-btn-1, live-updates chat-active-note in FloatingEvidenceChat, fires complete audio without duplicate ✓, and omits when ticker is absent", async () => {
    mockedPathname = "/tickers";
    window.history.replaceState({}, "", "/tickers?ticker=700.HK");

    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    const api = await import("@/lib/api");
    const hkCard = makeCard({
      id: 701,
      ticker: "700.HK",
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
    vi.mocked(api.askSignalEvidence).mockResolvedValue({
      answer:
        "**Support sits at HK$374.20** aligned with 50d SMA [1] [SOURCE: HKEX Filing]. Daily close below HK$365.00 invalidates the setup.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { FloatingEvidenceChat } = await import(
      "@/components/FloatingEvidenceChat"
    );
    const { unmount } = renderWithProviders(<FloatingEvidenceChat />);

    fireEvent.click(screen.getByTestId("floating-chat-launcher"));
    const dialog = await screen.findByTestId("floating-chat-dialog");

    await waitFor(() => {
      expect(api.fetchLatestSignal).toHaveBeenCalledWith("700.HK");
    });

    // No active note yet before clicking Save to Note
    expect(
      within(dialog).queryByTestId("chat-active-note"),
    ).not.toBeInTheDocument();

    // Ask question and await assistant reply
    fireEvent.click(
      await within(dialog).findByRole("button", {
        name: "Key HK$ support & invalidation?",
      }),
    );

    const saveBtn = await within(dialog).findByTestId("chat-save-note-btn-1");
    expect(saveBtn).toHaveTextContent("Save to Note");
    expect(saveBtn.className).toContain("print:hidden");
    expect(saveBtn.className).toContain("shrink-0");
    expect(saveBtn.parentElement?.className).toContain("flex-wrap");
    expect(dialog.querySelector(".al-glass")).toBeNull();

    vi.useFakeTimers();
    try {
      soundSpy.mockClear();
      fireEvent.click(saveBtn);

      // Persisted into ticker-notes-store under normalized 0700.HK key
      const savedEntry = getTickerNote("0700.HK");
      expect(savedEntry).not.toBeNull();
      expect(savedEntry?.ticker).toBe("0700.HK");
      expect(savedEntry?.note).toBe(
        "Support sits at HK$374.20 aligned with 50d SMA. Daily close below HK$365.00 invalidates the setup.",
      );
      expect(savedEntry?.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);

      // Live-updates FloatingEvidenceChat's My note banner immediately
      const noteBanner = within(dialog).getByTestId("chat-active-note");
      expect(noteBanner).toHaveTextContent(`My note: ${savedEntry?.note}`);

      // Fires complete audio cue and flips to emerald <Check /> Saved to Note with zero literal ✓
      expect(soundSpy).toHaveBeenCalledWith("complete");
      expect(saveBtn).toHaveTextContent("Saved to Note");
      expect(saveBtn.textContent).not.toContain("✓");
      expect(saveBtn.querySelector("svg")).not.toBeNull();
      expect(saveBtn.className).toContain("text-emerald-700");

      // Reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(saveBtn).toHaveTextContent("Save to Note");
    } finally {
      vi.useRealTimers();
      unmount();
    }

    // Without ticker prop, Save to Note button is cleanly omitted while Copy stays rendered
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS demand remains tight through Q4.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { SignalEvidenceChat } = await import(
      "@/components/SignalEvidenceChat"
    );
    renderWithProviders(<SignalEvidenceChat cardId={702} />);

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    expect(
      await screen.findByTestId("chat-copy-answer-btn"),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("chat-save-note-btn-1"),
    ).not.toBeInTheDocument();
  });

  it("hides chat-copy-thread-btn before 2 messages, copies full Markdown thread with tick audio and no duplicate ✓, cleans up timers on unmount, and keeps zero .al-glass", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let setTimeoutSpy: ReturnType<typeof vi.spyOn> | null = null;
    let clearTimeoutSpy: ReturnType<typeof vi.spyOn> | null = null;

    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const api = await import("@/lib/api");
      let resolveReply!: (value: Awaited<ReturnType<typeof api.askSignalEvidence>>) => void;
      const pendingReply = new Promise<
        Awaited<ReturnType<typeof api.askSignalEvidence>>
      >((resolve) => {
        resolveReply = resolve;
      });
      vi.mocked(api.askSignalEvidence).mockReturnValueOnce(pendingReply);

      const { SignalEvidenceChat } = await import(
        "@/components/SignalEvidenceChat"
      );
      const { container, unmount } = renderWithProviders(
        <SignalEvidenceChat
          cardId={801}
          ticker="NVDA"
          title="NVDA Supply Chain Desk"
        />,
      );

      // Zero .al-glass & hidden when messages.length === 0
      expect(container.querySelector(".al-glass")).toBeNull();
      expect(
        screen.queryByTestId("chat-copy-thread-btn"),
      ).not.toBeInTheDocument();

      // Ask question -> messages.length === 1 (still hidden while reply pending)
      fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
      expect(
        screen.queryByTestId("chat-copy-thread-btn"),
      ).not.toBeInTheDocument();

      // Resolve assistant reply -> messages.length === 2, button appears
      await act(async () => {
        resolveReply({
          answer: "**Blackwell demand** rose 25% QoQ [SOURCE: SEC 10-Q].",
          citations: [
            {
              label: "SEC 10-Q",
              source_type: "source",
              source: "sec.gov",
              url: "https://sec.gov/nvda-10q",
              quote: "Data center demand remains supply constrained.",
            },
          ],
          limitations: [],
          grounded: true,
          suggested_questions: [],
        });
      });

      const copyThreadBtn = await screen.findByTestId("chat-copy-thread-btn");
      expect(copyThreadBtn).toHaveTextContent("Copy Thread");
      expect(copyThreadBtn.className).toContain("print:hidden");
      expect(copyThreadBtn.className).toContain("shrink-0");
      expect(copyThreadBtn.parentElement?.className).toContain("flex-wrap");
      expect(container.querySelector(".al-glass")).toBeNull();

      vi.useFakeTimers();
      setTimeoutSpy = vi.spyOn(window, "setTimeout");
      clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

      // Click Copy Thread -> copies full Markdown thread, plays tick, flips to emerald <Check /> Copied thread with zero ✓
      soundSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyThreadBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const copiedThread = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedThread).toMatch(
        /^# MarketPulse Evidence Q&A — NVDA \(\d{4}-\d{2}-\d{2}\)\n/,
      );
      expect(copiedThread).toContain("Context: NVDA Supply Chain Desk");
      expect(copiedThread).toContain("**You:** What changed?");
      expect(copiedThread).toContain(
        "**Analyst Desk:** Blackwell demand rose 25% QoQ.",
      );
      expect(copiedThread).toContain(
        "Sources:\n- SEC 10-Q: sec.gov https://sec.gov/nvda-10q",
      );
      expect(copiedThread).not.toContain("[SOURCE:");

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(copyThreadBtn).toHaveTextContent("Copied thread");
      expect(copyThreadBtn.textContent).not.toContain("✓");
      expect(copyThreadBtn.querySelector("svg")).not.toBeNull();
      expect(copyThreadBtn.className).toContain("text-emerald-700");

      // Reverts cleanly after 2000ms
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyThreadBtn).toHaveTextContent("Copy Thread");

      // Trigger again and unmount mid-timer -> clears exact 2000ms timeout cleanly with zero React warnings
      setTimeoutSpy.mockClear();
      clearTimeoutSpy.mockClear();
      await act(async () => {
        fireEvent.click(copyThreadBtn);
      });
      expect(copyThreadBtn).toHaveTextContent("Copied thread");
      expect(setTimeoutSpy).toHaveBeenCalledTimes(1);
      const scheduledTimerId = setTimeoutSpy.mock.results[0]?.value;
      expect(scheduledTimerId).toBeDefined();

      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalledWith(scheduledTimerId);
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      setTimeoutSpy?.mockRestore();
      clearTimeoutSpy?.mockRestore();
      errorSpy.mockRestore();
      vi.restoreAllMocks();
      vi.useRealTimers();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  });
});

// ── SignalEvidenceChat (Cycle 109B: Guided Angles, Clear Thread & Mobile Input) ─

describe("SignalEvidenceChat (Cycle 109B: Guided Angles, Clear Thread & Mobile Input)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("getAngleSuggestedQuestions returns curated US & HKEX prompt packs per angle and preserves custom thesis prompts", async () => {
    const { getAngleSuggestedQuestions } = await import(
      "@/components/SignalEvidenceChat"
    );

    expect(getAngleSuggestedQuestions("thesis", "NVDA")).toEqual([
      "What changed?",
      "What would invalidate this?",
      "Supply-chain ripple to peers?",
      "Which claims are verified?",
    ]);
    expect(getAngleSuggestedQuestions("thesis", "0700.hk")).toEqual([
      "Key HK$ support & invalidation?",
      "Southbound & China macro risks?",
      "Where do the 4 desks disagree?",
      "Which claims are verified?",
    ]);
    expect(
      getAngleSuggestedQuestions("thesis", "NVDA", ["Custom thesis check?"]),
    ).toEqual(["Custom thesis check?"]);

    expect(getAngleSuggestedQuestions("risk", "NVDA")).toEqual([
      "What price invalidates this?",
      "Biggest downside catalyst?",
      "Earnings or guidance gap risk?",
      "Where do desks disagree on risk?",
    ]);
    expect(getAngleSuggestedQuestions("risk", "0700.HK")).toEqual([
      "Key HK$ stop & invalidation?",
      "Southbound or policy gap risk?",
      "Earnings or guidance downside?",
      "Where do desks disagree on risk?",
    ]);

    expect(getAngleSuggestedQuestions("positioning", "NVDA")).toEqual([
      "Bull vs bear in 3 bullets?",
      "What proves the bull case next?",
      "How strong is citation grounding?",
      "How does this compare to peers?",
    ]);
    expect(getAngleSuggestedQuestions("positioning", "0700.HK")).toEqual([
      "Bull vs bear in 3 bullets?",
      "Key catalyst for re-rating?",
      "How strong is citation grounding?",
      "Compare HKEX sector peers?",
    ]);
    // Custom thesis prompts do not override risk or positioning packs
    expect(
      getAngleSuggestedQuestions("risk", "NVDA", ["Custom thesis check?"]),
    ).toEqual([
      "What price invalidates this?",
      "Biggest downside catalyst?",
      "Earnings or guidance gap risk?",
      "Where do desks disagree on risk?",
    ]);
  });

  it("switches US guided angles (Thesis -> Risk & Stop -> Positioning) with high-contrast brushed-gold active styling, aria-selected, tick audio, and submits clicked angle prompt", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const api = await import("@/lib/api");
    vi.mocked(api.askSignalEvidence).mockResolvedValue({
      answer: "Bull case rests on CoWoS expansion; bear case watches capex digestion.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { SignalEvidenceChat } = await import(
      "@/components/SignalEvidenceChat"
    );
    renderWithProviders(<SignalEvidenceChat cardId={901} ticker="NVDA" />);

    const tablist = screen.getByTestId("chat-angle-tabs");
    expect(tablist).toHaveAttribute("role", "tablist");
    expect(tablist).toHaveAttribute("aria-label", "Question angle");

    const thesisTab = screen.getByTestId("chat-angle-thesis");
    const riskTab = screen.getByTestId("chat-angle-risk");
    const positioningTab = screen.getByTestId("chat-angle-positioning");

    expect(thesisTab).toHaveAttribute("role", "tab");
    expect(thesisTab).toHaveAttribute("aria-selected", "true");
    expect(riskTab).toHaveAttribute("aria-selected", "false");
    expect(positioningTab).toHaveAttribute("aria-selected", "false");

    // High-contrast solid brushed-gold active classes (never .al-chip-btn)
    expect(thesisTab.className).toContain("border-[var(--al-gold)]");
    expect(thesisTab.className).toContain("bg-[#fef9eb]");
    expect(thesisTab.className).toContain("text-[#7c5a00]");
    expect(thesisTab.className).toContain("dark:bg-[#241d0c]");
    expect(thesisTab.className).toContain("dark:text-[#f5d57a]");
    expect(thesisTab.className).not.toContain("al-chip-btn");
    expect(riskTab.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(riskTab.className).toContain("text-[var(--al-on-surface-muted)]");

    // Switch to Risk & Stop
    soundSpy.mockClear();
    fireEvent.click(riskTab);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(riskTab).toHaveAttribute("aria-selected", "true");
    expect(thesisTab).toHaveAttribute("aria-selected", "false");
    expect(riskTab.className).toContain("bg-[#fef9eb]");
    expect(riskTab.className).toContain("text-[#7c5a00]");
    expect(riskTab.className).toContain("dark:bg-[#241d0c]");
    expect(riskTab.className).toContain("dark:text-[#f5d57a]");
    expect(
      screen.getByRole("button", { name: "What price invalidates this?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Biggest downside catalyst?" }),
    ).toBeInTheDocument();

    // Switch to Positioning & click a prompt to submit exact question
    soundSpy.mockClear();
    fireEvent.click(positioningTab);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(positioningTab).toHaveAttribute("aria-selected", "true");
    expect(riskTab).toHaveAttribute("aria-selected", "false");

    const bullBearPrompt = screen.getByRole("button", {
      name: "Bull vs bear in 3 bullets?",
    });
    expect(bullBearPrompt).toBeInTheDocument();
    fireEvent.click(bullBearPrompt);

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        901,
        expect.objectContaining({ question: "Bull vs bear in 3 bullets?" }),
      );
    });
  });

  it("switches HKEX (.HK) guided angles, clears follow-up suggestionOverride on angle switch, and submits clicked HKEX prompt", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const api = await import("@/lib/api");
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "Support sits near HK$374.20.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: ["Follow-up HKEX check?"],
      })
      .mockResolvedValueOnce({
        answer: "Daily close below HK$365.00 invalidates the HKEX setup.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    const { SignalEvidenceChat } = await import(
      "@/components/SignalEvidenceChat"
    );
    renderWithProviders(<SignalEvidenceChat cardId={902} ticker="0700.HK" />);

    // Turn 1 sets follow-up suggestionOverride while on thesis
    fireEvent.click(
      screen.getByRole("button", { name: "Key HK$ support & invalidation?" }),
    );
    expect(
      await screen.findByRole("button", { name: "Follow-up HKEX check?" }),
    ).toBeInTheDocument();

    // Switching to Risk & Stop clears suggestionOverride and shows HKEX risk pack
    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("chat-angle-risk"));
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(
      screen.queryByRole("button", { name: "Follow-up HKEX check?" }),
    ).not.toBeInTheDocument();

    const hkStopPrompt = screen.getByRole("button", {
      name: "Key HK$ stop & invalidation?",
    });
    expect(hkStopPrompt).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Southbound or policy gap risk?" }),
    ).toBeInTheDocument();

    fireEvent.click(hkStopPrompt);
    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenLastCalledWith(
        902,
        expect.objectContaining({ question: "Key HK$ stop & invalidation?" }),
      );
    });

    // Switch to Positioning for HKEX pack
    fireEvent.click(screen.getByTestId("chat-angle-positioning"));
    expect(
      screen.getByRole("button", { name: "Key catalyst for re-rating?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Compare HKEX sector peers?" }),
    ).toBeInTheDocument();
  });

  it("hides chat-clear-btn when empty, disables while pending, and clears messages, follow-ups, and active angle with tick audio on click", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const api = await import("@/lib/api");

    let resolveReply!: (
      value: Awaited<ReturnType<typeof api.askSignalEvidence>>,
    ) => void;
    const pendingReply = new Promise<
      Awaited<ReturnType<typeof api.askSignalEvidence>>
    >((resolve) => {
      resolveReply = resolve;
    });
    vi.mocked(api.askSignalEvidence).mockReturnValueOnce(pendingReply);

    const { SignalEvidenceChat } = await import(
      "@/components/SignalEvidenceChat"
    );
    renderWithProviders(<SignalEvidenceChat cardId={903} ticker="NVDA" />);

    // Hidden when empty
    expect(screen.queryByTestId("chat-clear-btn")).not.toBeInTheDocument();

    // Switch to Risk & Stop and send a prompt
    fireEvent.click(screen.getByTestId("chat-angle-risk"));
    fireEvent.click(
      screen.getByRole("button", { name: "What price invalidates this?" }),
    );

    // Visible and disabled while mutation is pending
    const pendingClearBtn = screen.getByTestId("chat-clear-btn");
    expect(pendingClearBtn).toBeDisabled();
    expect(pendingClearBtn).toHaveAttribute("aria-label", "Clear chat thread");
    expect(pendingClearBtn).toHaveTextContent("Clear");
    expect(pendingClearBtn.textContent).not.toContain("✓");
    expect(pendingClearBtn.querySelector("svg")).not.toBeNull();

    await act(async () => {
      resolveReply({
        answer: "A daily close below $118 invalidates the breakout.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: ["Check stop placement?"],
      });
    });

    const clearBtn = await screen.findByTestId("chat-clear-btn");
    expect(clearBtn).not.toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Check stop placement?" }),
    ).toBeInTheDocument();

    // Clicking Clear resets thread, restores thesis angle & default prompts, and plays tick
    soundSpy.mockClear();
    fireEvent.click(clearBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("chat-clear-btn")).not.toBeInTheDocument();
    expect(
      screen.queryByText("A daily close below $118 invalidates the breakout."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        "Ask about the catalyst, risk, sources, claims, or supply-chain ripple attached to this card.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("chat-angle-thesis")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "What changed?" }),
    ).toBeInTheDocument();
  });

  it("renders chat-clear-btn in compact/floating drawer mode (showHeader={false}) and clears thread cleanly", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    const api = await import("@/lib/api");
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "CoWoS demand remained tight.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    const { SignalEvidenceChat } = await import(
      "@/components/SignalEvidenceChat"
    );
    renderWithProviders(
      <SignalEvidenceChat
        cardId={904}
        ticker="NVDA"
        compact
        showHeader={false}
      />,
    );

    expect(screen.queryByTestId("chat-clear-btn")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    expect(
      await screen.findByText("CoWoS demand remained tight."),
    ).toBeInTheDocument();

    const clearBtn = screen.getByTestId("chat-clear-btn");
    expect(clearBtn).not.toBeDisabled();

    soundSpy.mockClear();
    fireEvent.click(clearBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.queryByTestId("chat-clear-btn")).not.toBeInTheDocument();
    expect(
      screen.queryByText("CoWoS demand remained tight."),
    ).not.toBeInTheDocument();
  });

  it("resets active angle cleanly back to thesis when cardId changes", async () => {
    const { SignalEvidenceChat } = await import(
      "@/components/SignalEvidenceChat"
    );
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalEvidenceChat cardId={905} ticker="NVDA" />
        </MarketProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByTestId("chat-angle-positioning"));
    expect(screen.getByTestId("chat-angle-positioning")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "How does this compare to peers?" }),
    ).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalEvidenceChat cardId={906} ticker="0700.HK" />
        </MarketProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("chat-angle-thesis")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("chat-angle-positioning")).toHaveAttribute(
      "aria-selected",
      "false",
    );
    expect(
      screen.getByRole("button", { name: "Key HK$ support & invalidation?" }),
    ).toBeInTheDocument();
  });

  it("uses mobile flex-column-safe min-h-10 shrink-0 sm:flex-1 sm:shrink input classes with zero bare flex-1 and zero .al-glass", async () => {
    const { SignalEvidenceChat } = await import(
      "@/components/SignalEvidenceChat"
    );
    const { container } = renderWithProviders(
      <SignalEvidenceChat cardId={907} ticker="NVDA" />,
    );

    const input = screen.getByLabelText("Evidence question");
    const classTokens = input.className.trim().split(/\s+/);
    expect(classTokens).toContain("min-h-10");
    expect(classTokens).toContain("min-w-0");
    expect(classTokens).toContain("shrink-0");
    expect(classTokens).toContain("sm:flex-1");
    expect(classTokens).toContain("sm:shrink");
    expect(classTokens).not.toContain("flex-1");
    expect(classTokens).not.toContain("h-10");
    expect(container.querySelector(".al-glass")).toBeNull();
  });
});
