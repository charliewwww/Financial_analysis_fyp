/**
 * Unit & integration tests for Cycle 77 Track 77A:
 * Personal Risk Profile & Broker Defaults Sync
 * (`risk-profile-store.ts` + `PersonalRiskDefaultsCard.tsx` on `/profile` +
 * Live `TradeDisciplinePlanner` sync)
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import {
  DailyActionQueuePanel,
  clearDailyActionQueueState,
  resetDailyActionQueueMarketCache,
} from "@/components/DailyActionQueuePanel";
import {
  DESK_RISK_PERSONAS,
  HKEX_BENCHMARK_LOT_SPECS,
  PersonalRiskDefaultsCard,
  buildRiskRulesMarkdown,
  computeDrawdownSurvival,
  computeHkexLotAffordability,
  computeSizingCheatSheet,
  type HkexLotAffordabilityRow,
} from "@/components/PersonalRiskDefaultsCard";
import {
  PortfolioExposureCard,
  type PortfolioExposureRowInput,
} from "@/components/PortfolioExposureCard";
import {
  PortfolioRiskAllocator,
  clearPortfolioAllocatorCache,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import {
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
  TradeDisciplinePlanner,
  type TradeDisciplinePlannerProps,
} from "@/components/TradeDisciplinePlanner";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { MarketProvider } from "@/lib/market-context";
import { clearPortfolioState } from "@/lib/portfolio-store";
import {
  DEFAULT_RISK_PROFILE,
  RISK_PROFILE_CHANGE_EVENT,
  RISK_PROFILE_STORAGE_KEY,
  readPersonalRiskProfile,
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
  usePersonalRiskProfile,
  type PreferredBroker,
} from "@/lib/risk-profile-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchAgents: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMe: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchSignals: vi.fn(),
  fetchWatchlist: vi.fn(),
  updateMe: vi.fn(),
}));

function renderPlanner(overrides: Partial<TradeDisciplinePlannerProps> = {}) {
  const props: TradeDisciplinePlannerProps = {
    ticker: "NVDA",
    currencyPrefix: "$",
    spot: 200,
    sma20: 195,
    sma50: 192,
    support: 190,
    resistance: 220,
    rsi14: 54.2,
    consensusSignal: "BULLISH",
    evidenceScorePct: 88,
    ...overrides,
  };
  return render(<TradeDisciplinePlanner {...props} />);
}

function ProfileStoreProbe() {
  const profile = usePersonalRiskProfile();
  return (
    <div data-testid="risk-profile-probe">
      {`${profile.usAccountUsd}|${profile.hkAccountHkd}|${profile.defaultRiskPct}|${profile.maxSingleNameCapPct}|${profile.preferredBroker}|${profile.customized}`}
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearPortfolioAllocatorCache();
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearTradeJournal();
  clearPortfolioState();
  clearPortfolioAllocatorCache();
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  document.body.style.overflow = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── Part 1: risk-profile-store.ts ────────────────────────────────────────────

describe("risk-profile-store", () => {
  it("returns frozen DEFAULT_RISK_PROFILE with memoized snapshot identity on unchanged storage", () => {
    const first = readPersonalRiskProfile();
    const second = readPersonalRiskProfile();

    expect(first).toBe(DEFAULT_RISK_PROFILE);
    expect(Object.is(first, second)).toBe(true);
    expect(first).toEqual({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 30,
      preferredBroker: "Futu / Moomoo",
      customized: false,
    });
  });

  it("clamps all numeric bounds, ignores invalid fields, persists to localStorage, and resets cleanly", () => {
    const onCustomEvent = vi.fn();
    window.addEventListener(RISK_PROFILE_CHANGE_EVENT, onCustomEvent);

    try {
      // Lower-bound clamping
      const low = savePersonalRiskProfile({
        usAccountUsd: 200,
        hkAccountHkd: 500,
        defaultRiskPct: 0.05,
        maxSingleNameCapPct: 2,
        preferredBroker: "IBKR",
      });
      expect(low).toEqual({
        usAccountUsd: 1_000,
        hkAccountHkd: 10_000,
        defaultRiskPct: 0.25,
        maxSingleNameCapPct: 10,
        preferredBroker: "IBKR",
        customized: true,
      });

      // Memoized identity holds when storage is unchanged
      expect(readPersonalRiskProfile()).toBe(low);

      // Persisted under exact storage key
      const raw = window.localStorage.getItem(RISK_PROFILE_STORAGE_KEY);
      expect(raw).not.toBeNull();
      expect(JSON.parse(raw!)).toEqual(low);

      // Upper-bound clamping
      const high = savePersonalRiskProfile({
        usAccountUsd: 99_999_999,
        hkAccountHkd: 999_999_999,
        defaultRiskPct: 15,
        maxSingleNameCapPct: 95,
        preferredBroker: "SoFi / Saxo",
      });
      expect(high).toEqual({
        usAccountUsd: 10_000_000,
        hkAccountHkd: 100_000_000,
        defaultRiskPct: 5.0,
        maxSingleNameCapPct: 60,
        preferredBroker: "SoFi / Saxo",
        customized: true,
      });

      // Invalid values preserve previous valid values
      const afterInvalid = savePersonalRiskProfile({
        usAccountUsd: Number.NaN,
        hkAccountHkd: Number.POSITIVE_INFINITY,
        defaultRiskPct: Number.NaN,
        preferredBroker: "UnknownBroker" as PreferredBroker,
      });
      expect(afterInvalid).toEqual(high);

      // Reset clears localStorage and restores DEFAULT_RISK_PROFILE (customized: false)
      const reset = resetPersonalRiskProfile();
      expect(reset).toBe(DEFAULT_RISK_PROFILE);
      expect(reset.customized).toBe(false);
      expect(window.localStorage.getItem(RISK_PROFILE_STORAGE_KEY)).toBeNull();
      expect(readPersonalRiskProfile()).toBe(DEFAULT_RISK_PROFILE);
      expect(onCustomEvent).toHaveBeenCalledTimes(4);
    } finally {
      window.removeEventListener(RISK_PROFILE_CHANGE_EVENT, onCustomEvent);
    }
  });

  it("syncs usePersonalRiskProfile across custom events, cross-tab storage events, and corrupt JSON fallback", () => {
    render(<ProfileStoreProbe />);
    const probe = screen.getByTestId("risk-profile-probe");

    expect(probe).toHaveTextContent(
      "25000|250000|1|30|Futu / Moomoo|false",
    );

    // Same-tab custom event update
    act(() => {
      savePersonalRiskProfile({
        usAccountUsd: 50_000,
        hkAccountHkd: 500_000,
        defaultRiskPct: 1.5,
        preferredBroker: "IBKR",
      });
    });
    expect(probe).toHaveTextContent("50000|500000|1.5|30|IBKR|true");

    // Cross-tab storage event update
    act(() => {
      window.localStorage.setItem(
        RISK_PROFILE_STORAGE_KEY,
        JSON.stringify({
          usAccountUsd: 80_000,
          hkAccountHkd: 800_000,
          defaultRiskPct: 2.0,
          maxSingleNameCapPct: 25,
          preferredBroker: "Generic",
          customized: true,
        }),
      );
      window.dispatchEvent(
        new StorageEvent("storage", { key: RISK_PROFILE_STORAGE_KEY }),
      );
    });
    expect(probe).toHaveTextContent("80000|800000|2|25|Generic|true");

    // Corrupt storage payload falls back cleanly to defaults
    act(() => {
      window.localStorage.setItem(RISK_PROFILE_STORAGE_KEY, "{broken json");
      window.dispatchEvent(
        new StorageEvent("storage", { key: RISK_PROFILE_STORAGE_KEY }),
      );
    });
    expect(probe).toHaveTextContent(
      "25000|250000|1|30|Futu / Moomoo|false",
    );
  });
});

// ── Part 2: PersonalRiskDefaultsCard & /profile Mount ────────────────────────

describe("PersonalRiskDefaultsCard", () => {
  it("renders solid opaque Light/Dark magnetic card with zero al-glass, live US/HKEX max loss preview, presets, broker pills, sound tick, synced indicator, and reset", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(<PersonalRiskDefaultsCard />);

    const card = screen.getByTestId("personal-risk-defaults-card");
    expect(card).toHaveAttribute("id", "risk-defaults");
    expect(card).toHaveClass("scroll-mt-24");
    expect(card).toHaveClass("al-magnetic-card");
    expect(card).toHaveClass("bg-white");
    expect(card).toHaveClass("dark:bg-[#161e2e]");
    expect(card).toHaveClass("min-w-0", "max-w-full");
    expect(card).not.toHaveClass("al-glass");
    expect(container.querySelector(".al-glass")).toBeNull();

    // Exact eyebrow
    expect(card).toHaveTextContent(
      "PERSONAL EXECUTION DEFAULTS · SYNCED TO TRADE PLANNER",
    );

    // Default live summary strip
    const summary = screen.getByTestId("risk-profile-summary-strip");
    expect(summary).toHaveTextContent(
      "US Max Loss: $250/trade · HKEX Max Loss: HK$2,500/trade",
    );

    // Verify all 4 risk pills & 4 broker pills exist with exact testids
    expect(screen.getByTestId("risk-profile-risk-0.5")).toHaveTextContent(
      "0.5%Conservative",
    );
    expect(screen.getByTestId("risk-profile-risk-1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-profile-risk-1.5")).toHaveTextContent(
      "1.5%Moderate",
    );
    expect(screen.getByTestId("risk-profile-risk-2")).toHaveTextContent(
      "2.0%Active",
    );

    expect(
      screen.getByTestId("risk-profile-broker-Futu / Moomoo"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("risk-profile-broker-IBKR")).toBeInTheDocument();
    expect(
      screen.getByTestId("risk-profile-broker-SoFi / Saxo"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("risk-profile-broker-Generic"),
    ).toBeInTheDocument();

    // Update US Account via input ($50,000), HKEX via chip (HK$500k), Risk (0.5%), Broker (IBKR)
    const usInput = screen.getByTestId(
      "risk-profile-us-account",
    ) as HTMLInputElement;
    const hkInput = screen.getByTestId(
      "risk-profile-hk-account",
    ) as HTMLInputElement;

    fireEvent.change(usInput, { target: { value: "50000" } });
    fireEvent.blur(usInput);
    fireEvent.click(screen.getByRole("button", { name: "HK$500k" }));
    fireEvent.click(screen.getByTestId("risk-profile-risk-0.5"));
    fireEvent.click(screen.getByTestId("risk-profile-broker-IBKR"));

    expect(usInput.value).toBe("50000");
    expect(hkInput.value).toBe("500000");
    expect(summary).toHaveTextContent(
      "US Max Loss: $250/trade · HKEX Max Loss: HK$2,500/trade",
    );
    expect(summary).toHaveTextContent("IBKR");
    const syncedBadge = screen.getByTestId("risk-profile-synced-indicator");
    expect(syncedBadge).toHaveTextContent("Synced");
    expect(syncedBadge.textContent).not.toContain("✓");
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Switching to 1.5% Moderate updates live US & HKEX dollar risk preview
    fireEvent.click(screen.getByTestId("risk-profile-risk-1.5"));
    expect(summary).toHaveTextContent(
      "US Max Loss: $750/trade · HKEX Max Loss: HK$7,500/trade",
    );
    expect(readPersonalRiskProfile()).toMatchObject({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 1.5,
      preferredBroker: "IBKR",
      customized: true,
    });

    // Reset Defaults restores all controls and store state
    fireEvent.click(screen.getByTestId("risk-profile-reset-btn"));
    expect(usInput.value).toBe("25000");
    expect(hkInput.value).toBe("250000");
    expect(screen.getByTestId("risk-profile-risk-1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("risk-profile-broker-Futu / Moomoo"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(summary).toHaveTextContent(
      "US Max Loss: $250/trade · HKEX Max Loss: HK$2,500/trade",
    );
    expect(readPersonalRiskProfile()).toBe(DEFAULT_RISK_PROFILE);
  });

  it("mounts inside /profile right above DisciplineHeatmapCard while exporting ONLY default", async () => {
    const profileMod = await import("@/app/profile/page");
    expect(Object.keys(profileMod)).toEqual(["default"]);
    const ProfilePage = profileMod.default;

    const api = await import("@/lib/api");
    vi.mocked(api.fetchMe).mockResolvedValue({
      id: 1,
      email: "alice@fund.io",
      username: "Alice Chen",
      saved_sectors: [],
      preferences: {},
      role: "admin",
      status: "active",
      picture: null,
      last_login_at: "2026-06-09T12:00:00Z",
      created_at: "2026-01-15T08:00:00Z",
      updated_at: "2026-06-09T12:00:00Z",
    });
    vi.mocked(api.fetchAuthConfig).mockResolvedValue({
      google_configured: false,
      dev_login_available: true,
    });
    vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
    vi.mocked(api.fetchAgents).mockResolvedValue([]);
    vi.mocked(api.fetchPerformance).mockResolvedValue({
      horizon_trading_days: 5,
      meaningful_min: 30,
      meaningful: false,
      counts: { calls: 0, scored: 0, pending: 0, correct: 0 },
      hit_rate: null,
      directional_hit_rate: null,
      wilson_low: null,
      wilson_high: null,
      p_value_vs_coin: null,
      significant: false,
      avg_followed_return_pct: null,
      median_followed_return_pct: null,
      avg_excess_followed_pct: null,
      baselines: {
        coin_flip: 0.5,
        always_up: 0.5,
        momentum: 0.5,
        benchmark_avg_pct: 0,
      },
      brier_score: null,
      information_coefficient: null,
      calibration: [],
      by_agent: [],
      by_source: [],
      by_market: [],
      equity_curve: [],
      max_drawdown_pct: 0,
      sharpe: null,
      turnover: 0,
      cost_per_correct_usd: null,
      estimated_cost_usd: null,
      alerts: [],
      latest: {},
      calls: [],
    });
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 40,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <ProfilePage />
        </MarketProvider>
      </QueryClientProvider>,
    );

    const riskCard = await screen.findByTestId("personal-risk-defaults-card");
    expect(riskCard).toBeInTheDocument();

    // DisciplineHeatmapCard mounts inside the Journal & Streaks tab
    fireEvent.click(screen.getByTestId("profile-tab-journal"));
    const heatmapCard = await screen.findByTestId("discipline-heatmap-card");
    expect(heatmapCard).toBeInTheDocument();
  });
});

// ── Part 3: End-to-End Sync with TradeDisciplinePlanner ──────────────────────

describe("End-to-end sync between PersonalRiskDefaultsCard and TradeDisciplinePlanner", () => {
  it("hydrates TradeDisciplinePlanner for US ($50,000 & 0.5%) and HKEX 0700.HK (HK$500,000 & 0.5%) from PersonalRiskDefaultsCard and shows Profile Default pill", () => {
    const profileView = render(<PersonalRiskDefaultsCard />);

    // Save $50,000 US, HK$500,000 HKEX, 0.5% risk, IBKR on /profile card
    fireEvent.click(screen.getByRole("button", { name: "$50k" }));
    fireEvent.click(screen.getByRole("button", { name: "HK$500k" }));
    fireEvent.click(screen.getByTestId("risk-profile-risk-0.5"));
    fireEvent.click(screen.getByTestId("risk-profile-broker-IBKR"));
    profileView.unmount();

    // 1. US ticker (NVDA): $50,000 × 0.5% = $250 risk budget ÷ $10/sh = 25 shares ($5,000 = 10.0%)
    const usView = renderPlanner();
    const usEntry = screen.getByTestId("order-leg-entry");
    const usStop = screen.getByTestId("order-leg-stop");
    expect(usEntry).toHaveTextContent("25 shares (10.0%)");
    expect(usEntry).toHaveTextContent("Capital: $5,000");
    expect(usStop).toHaveTextContent("Max Loss: -$250 (-0.5%)");
    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · IBKR",
    );
    expect(
      screen.queryByTestId("planner-save-default-btn"),
    ).not.toBeInTheDocument();
    usView.unmount();

    // 2. HKEX ticker (0700.HK): HK$500,000 × 0.5% = HK$2,500 ÷ HK$25/sh = 100 sh (1 lot, HK$52,000 = 10.4%)
    const hkView = renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "100 sh (1 lot) · 10.4%",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -HK$2,500 (-0.5%)",
    );
    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · IBKR",
    );
    hkView.unmount();
  });

  it("supports live sync of 1.5% Moderate risk into TradeDisciplinePlanner when mounted alongside PersonalRiskDefaultsCard", () => {
    render(
      <>
        <PersonalRiskDefaultsCard />
        <TradeDisciplinePlanner
          ticker="NVDA"
          currencyPrefix="$"
          spot={200}
          sma20={195}
          sma50={192}
          support={190}
          resistance={220}
          rsi14={54.2}
          consensusSignal="BULLISH"
          evidenceScorePct={88}
        />
      </>,
    );

    // Initially default $25k × 1% -> 25 shares
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "25 shares (20.0%)",
    );

    // Click 1.5% Moderate on PersonalRiskDefaultsCard -> planner updates live to $25k × 1.5% = $375 -> 37 shares!
    fireEvent.click(screen.getByTestId("risk-profile-risk-1.5"));
    expect(screen.getByTestId("order-leg-entry")).toHaveTextContent(
      "37 shares (29.6%)",
    );
    expect(screen.getByTestId("order-leg-stop")).toHaveTextContent(
      "Max Loss: -$370 (-1.5%)",
    );
    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · Futu / Moomoo",
    );
  });

  it("shows Save as Default (print:hidden) when TradeDisciplinePlanner diverges from profile, persists back to risk-profile-store, plays complete sound, and flips to ✓ Saved Default for 2s", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Seed an existing HKEX customization + IBKR broker to prove US Save as Default preserves them
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 1.0,
      preferredBroker: "IBKR",
    });

    vi.useFakeTimers();

    renderPlanner();

    // Matches saved profile initially -> shows muted pill, no Save as Default button
    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · IBKR",
    );
    expect(
      screen.queryByTestId("planner-save-default-btn"),
    ).not.toBeInTheDocument();

    // Modify US account to $100k and Risk % to 2.0% locally
    const presetGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    const riskGroup = screen.getByRole("group", {
      name: /max risk per trade/i,
    });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "$100k" }));
    fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));

    // Save as Default button appears (print:hidden) while synced pill hides
    expect(
      screen.queryByTestId("planner-profile-synced-pill"),
    ).not.toBeInTheDocument();
    const saveBtn = screen.getByTestId("planner-save-default-btn");
    expect(saveBtn).toHaveTextContent("Save as Default");
    expect(saveBtn).toHaveClass("print:hidden");

    // Click Save as Default -> persists back to risk-profile-store, plays "complete", shows emerald ✓ Saved Default
    fireEvent.click(saveBtn);

    expect(playSpy).toHaveBeenCalledWith("complete");
    expect(readPersonalRiskProfile()).toEqual({
      usAccountUsd: 100_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 2.0,
      maxSingleNameCapPct: 30,
      preferredBroker: "IBKR",
      customized: true,
    });
    expect(saveBtn).toHaveTextContent("✓ Saved Default");
    expect(saveBtn).toHaveStyle({
      backgroundColor: "var(--al-green-bg)",
      color: "var(--al-green-fg)",
    });

    // Holds for 2s then hands off cleanly to Profile Default · IBKR pill
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(screen.getByTestId("planner-save-default-btn")).toHaveTextContent(
      "✓ Saved Default",
    );

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(
      screen.queryByTestId("planner-save-default-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · IBKR",
    );
  });

  it("persists HKEX hkAccountHkd via Save as Default inside TradeDisciplinePlanner while preserving saved usAccountUsd", () => {
    savePersonalRiskProfile({
      usAccountUsd: 75_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.0,
      preferredBroker: "SoFi / Saxo",
    });

    renderPlanner({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      spot: 520,
      sma20: 510,
      sma50: 495,
      support: 495,
      resistance: 570,
      rsi14: 58,
      consensusSignal: "BULLISH",
      evidenceScorePct: 90,
    });

    expect(screen.getByTestId("planner-profile-synced-pill")).toHaveTextContent(
      "Profile Default · SoFi / Saxo",
    );

    const presetGroup = screen.getByRole("group", {
      name: /account size presets/i,
    });
    fireEvent.click(within(presetGroup).getByRole("button", { name: "HK$1M" }));

    const saveBtn = screen.getByTestId("planner-save-default-btn");
    expect(saveBtn).toHaveTextContent("Save as Default");
    fireEvent.click(saveBtn);

    expect(saveBtn).toHaveTextContent("✓ Saved Default");
    expect(readPersonalRiskProfile()).toEqual({
      usAccountUsd: 75_000,
      hkAccountHkd: 1_000_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 30,
      preferredBroker: "SoFi / Saxo",
      customized: true,
    });
  });
});

// ── Part 4: Cycle 78 Track 78A — Full Cross-Surface Risk & Broker Propagation ─

function makeAllocatorSignalCard(
  overrides: Partial<SignalCard> & { id: number; ticker: string },
): SignalCard {
  return {
    run_id: `run-${overrides.id}`,
    agent_id: 1,
    signal: "BULLISH",
    signal_type: "equity",
    confidence: 0.85,
    conviction: 4,
    conviction_stated: true,
    one_line: "Clean institutional trend above support.",
    key_catalyst: "Demand acceleration.",
    key_risk: "Break below support invalidates setup.",
    validation_score: "PASSED",
    supply_chain_impact: null,
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-23T08:00:00Z",
    status: "active",
    price_snapshot: [{ ticker: overrides.ticker, price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: overrides.ticker, support: 190, sma50: 185 }],
    ...overrides,
  };
}

function makeAllocatorUsRow(): AllocatorWatchlistRow {
  const card = makeAllocatorSignalCard({
    id: 7801,
    ticker: "NVDA",
    price_snapshot: [{ ticker: "NVDA", price: 200, currency: "USD" }],
    technical_snapshot: [{ ticker: "NVDA", support: 190, sma50: 188 }],
  });
  return {
    ticker: "NVDA",
    name: "NVIDIA",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 86,
    leadCardId: card.id,
    cards: [card],
  };
}

function makeAllocatorHkRow(): AllocatorWatchlistRow {
  const card = makeAllocatorSignalCard({
    id: 7802,
    ticker: "0700.HK",
    price_snapshot: [{ ticker: "0700.HK", price: 520, currency: "HKD" }],
    technical_snapshot: [{ ticker: "0700.HK", support: 495, sma50: 490 }],
  });
  return {
    ticker: "0700.HK",
    name: "Tencent 騰訊",
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 88,
    leadCardId: card.id,
    cards: [card],
  };
}

describe("Cycle 78 Track 78A — Complete Personal Risk Profile & Preferred Broker Propagation", () => {
  it("propagates PersonalRiskDefaultsCard 20% Max Single-Name Cap live into PortfolioExposureCard (flagging a 24% holding as Above 20% single-name cap)", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Total equity = $100,000 ($24k NVDA = 24.0%, $20k MSFT = 20.0%, $16k 0700.HK = 16.0%, $40k cash = 40.0%)
    const rows24Pct: PortfolioExposureRowInput[] = [
      {
        ticker: "NVDA",
        currency: "USD",
        marketValueUsd: 24_000,
        marketValueHkd: 186_720,
        unrealizedPnlPct: 11.2,
        stopPrice: 132,
      },
      {
        ticker: "MSFT",
        currency: "USD",
        marketValueUsd: 20_000,
        marketValueHkd: 155_600,
        unrealizedPnlPct: 5.4,
        stopPrice: 415,
      },
      {
        ticker: "0700.HK",
        currency: "HKD",
        marketValueUsd: 16_000,
        marketValueHkd: 124_480,
        unrealizedPnlPct: 8.1,
        stopPrice: 360,
      },
    ];

    const { rerender } = render(
      <>
        <PersonalRiskDefaultsCard />
        <PortfolioExposureCard
          rows={rows24Pct}
          idleCashUsd={40_000}
          idleCashHkd={0}
          displayCurrency="USD"
          fxRate={7.78}
          unrealizedPnlDisplay={5_400}
          unrealizedPnlPct={9.0}
        />
      </>,
    );

    // All 4 Max Single-Name Cap pills exist; 30% is active by default
    expect(screen.getByTestId("risk-profile-cap-20")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("risk-profile-cap-25")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("risk-profile-cap-30")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-profile-cap-35")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Under default 30% cap, 24.0% holding is Balanced
    expect(
      screen.getByTestId("exposure-concentration-balanced"),
    ).toHaveTextContent("Balanced · Max single-name 24.0% (≤30% cap)");
    expect(
      screen.queryByTestId("exposure-concentration-warning"),
    ).not.toBeInTheDocument();

    // Select 20% single-name cap on PersonalRiskDefaultsCard -> plays tick + immediately flags 24% holding!
    fireEvent.click(screen.getByTestId("risk-profile-cap-20"));
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("risk-profile-cap-20")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(readPersonalRiskProfile().maxSingleNameCapPct).toBe(20);

    expect(
      screen.getByTestId("exposure-concentration-warning"),
    ).toHaveTextContent("NVDA 24.0% · Above 20% single-name cap");
    expect(
      screen.queryByTestId("exposure-concentration-balanced"),
    ).not.toBeInTheDocument();

    // When largest holding is 18.0% (<= 20%), Balanced badge shows (≤20% cap)
    const rowsUnder20Pct: PortfolioExposureRowInput[] = [
      {
        ticker: "NVDA",
        currency: "USD",
        marketValueUsd: 18_000,
        marketValueHkd: 140_040,
        unrealizedPnlPct: 7.5,
        stopPrice: 132,
      },
      {
        ticker: "MSFT",
        currency: "USD",
        marketValueUsd: 17_000,
        marketValueHkd: 132_260,
        unrealizedPnlPct: 4.0,
        stopPrice: 415,
      },
    ];
    rerender(
      <>
        <PersonalRiskDefaultsCard />
        <PortfolioExposureCard
          rows={rowsUnder20Pct}
          idleCashUsd={65_000}
          idleCashHkd={0}
          displayCurrency="USD"
          fxRate={7.78}
          unrealizedPnlDisplay={2_100}
          unrealizedPnlPct={6.0}
        />
      </>,
    );
    expect(
      screen.getByTestId("exposure-concentration-balanced"),
    ).toHaveTextContent("Balanced · Max single-name 18.0% (≤20% cap)");

    // Reset Defaults restores 30% cap cleanly
    fireEvent.click(screen.getByTestId("risk-profile-reset-btn"));
    expect(screen.getByTestId("risk-profile-cap-30")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByTestId("exposure-concentration-balanced"),
    ).toHaveTextContent("Balanced · Max single-name 18.0% (≤30% cap)");
  });

  it("propagates customized profile ($50,000, HK$500,000, 0.5%, IBKR) into PortfolioRiskAllocator with allocator-profile-synced-pill and local override support", () => {
    const profileView = render(<PersonalRiskDefaultsCard />);
    fireEvent.click(screen.getByRole("button", { name: "$50k" }));
    fireEvent.click(screen.getByRole("button", { name: "HK$500k" }));
    fireEvent.click(screen.getByTestId("risk-profile-risk-0.5"));
    fireEvent.click(screen.getByTestId("risk-profile-broker-IBKR"));
    profileView.unmount();

    // 1. US market: $50,000 × 0.5% = $250 risk budget ÷ $10/sh = 25 sh ($5,000 = 10.0% cash, 0.50% heat)
    const usView = render(
      <PortfolioRiskAllocator rows={[makeAllocatorUsRow()]} market="us" />,
    );
    expect(
      screen.getByTestId("allocator-profile-synced-pill"),
    ).toHaveTextContent("Profile Default · IBKR");
    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent(
      "$50,000",
    );
    expect(screen.getByTestId("allocator-risk-pct-0.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("allocator-kpi-deployed")).toHaveTextContent(
      "$5,000",
    );
    expect(screen.getByTestId("allocator-kpi-heat")).toHaveTextContent(
      "0.50% / 5.0% cap",
    );

    // Local override during current session works without mutating profile store
    fireEvent.click(screen.getByTestId("allocator-account-preset-100000"));
    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent(
      "$100,000",
    );
    expect(screen.getByTestId("allocator-row-NVDA")).toHaveTextContent("50 sh");
    expect(readPersonalRiskProfile().usAccountUsd).toBe(50_000);
    usView.unmount();

    // 2. HKEX market: HK$500,000 × 0.5% = HK$2,500 ÷ HK$25/sh = 100 sh (1 lot)
    const hkView = render(
      <PortfolioRiskAllocator rows={[makeAllocatorHkRow()]} market="hk" />,
    );
    expect(
      screen.getByTestId("allocator-profile-synced-pill"),
    ).toHaveTextContent("Profile Default · IBKR");
    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent(
      "HK$500,000",
    );
    expect(screen.getByTestId("allocator-row-0700.HK")).toHaveTextContent(
      "100 sh",
    );
    expect(screen.getByTestId("allocator-row-0700.HK")).toHaveTextContent(
      "1 lot",
    );
    hkView.unmount();

    // 3. Uncustomized profile omits allocator-profile-synced-pill and preserves $25k / 1% defaults
    resetPersonalRiskProfile();
    window.localStorage.clear();
    render(
      <PortfolioRiskAllocator rows={[makeAllocatorUsRow()]} market="us" />,
    );
    expect(
      screen.queryByTestId("allocator-profile-synced-pill"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("allocator-kpi-account")).toHaveTextContent(
      "$25,000",
    );
    expect(screen.getByTestId("allocator-risk-pct-1")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("propagates customized profile ($50,000, HK$500,000, 0.5%, IBKR) into BuyRealityCheckModal broker pill and initial budget scaling", () => {
    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 0.5,
      preferredBroker: "IBKR",
    });

    // US ticker: shows Limit Order · IBKR pill + scales default budget to $10,000 (20% of $50k)
    const usModal = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        companyName="NVIDIA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );

    const brokerPill = screen.getByTestId("buy-check-broker-pill");
    expect(brokerPill).toHaveTextContent("Limit Order · IBKR");
    expect(screen.getByTestId("buy-check-preset-10000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      (screen.getByTestId("buy-check-budget-input") as HTMLInputElement).value,
    ).toBe("10000");

    // Modal stays 100% solid opaque (zero al-glass, zero backdrop-blur)
    const modalEl = screen.getByTestId("buy-reality-check-modal");
    expect(modalEl.innerHTML).not.toContain("al-glass");
    expect(modalEl.innerHTML).not.toContain("backdrop-blur");

    // Local preset override takes effect immediately
    fireEvent.click(screen.getByTestId("buy-check-preset-25000"));
    expect(
      (screen.getByTestId("buy-check-budget-input") as HTMLInputElement).value,
    ).toBe("25000");
    usModal.unmount();

    // HKEX ticker: scales default budget to HK$100,000 (20% of HK$500k) + shows IBKR pill
    const hkModal = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="0700.HK"
        companyName="Tencent 騰訊"
        spot={341}
        sma20={336}
        sma50={320}
        stop={320}
        target={390}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );
    expect(screen.getByTestId("buy-check-broker-pill")).toHaveTextContent(
      "Limit Order · IBKR",
    );
    expect(screen.getByTestId("buy-check-preset-100000")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    hkModal.unmount();

    // Generic broker hides buy-check-broker-pill cleanly
    savePersonalRiskProfile({ preferredBroker: "Generic" });
    const genericModal = render(
      <BuyRealityCheckModal
        open
        onClose={vi.fn()}
        ticker="NVDA"
        spot={140}
        sma20={138}
        sma50={130}
        stop={130}
        target={165}
        consensusSignal="BULLISH"
        evidencePct={88}
        daysToEarnings={35}
      />,
    );
    expect(
      screen.queryByTestId("buy-check-broker-pill"),
    ).not.toBeInTheDocument();
    genericModal.unmount();
  });

  it("propagates preferred broker (IBKR) into DailyActionQueuePanel Step 3 heading & Copy Sheet button while keeping Futu / IBKR default for Generic/uncustomized", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    addTradeJournalEntry({
      id: "tj-78a-nvda",
      ticker: "NVDA",
      currencyPrefix: "$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 138,
      stopPrice: 130,
      targetPrice: 165,
      plannedRr: 3.38,
      shares: 30,
      notional: 4_140,
      riskAmount: 240,
      riskPct: 0.5,
      status: "planned",
    });

    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      defaultRiskPct: 0.5,
      preferredBroker: "IBKR",
    });

    const sampleCard = makeAllocatorSignalCard({
      id: 7803,
      ticker: "NVDA",
      signal: "BULLISH",
    });
    const fixedEvening = new Date("2026-06-15T13:00:00Z"); // 21:00 HKT

    render(
      <DailyActionQueuePanel cards={[sampleCard]} now={fixedEvening} />,
    );

    const step3 = screen.getByTestId("action-queue-step-3");
    expect(step3).toHaveTextContent("Pre-Sleep IBKR Orders");

    const copyBtn = within(step3).getByTestId("action-queue-copy-broker-btn");
    expect(copyBtn).toHaveTextContent("Copy IBKR Sheet");

    vi.useFakeTimers();

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock.mock.calls[0]?.[0] as string).toContain(
      "# MarketPulse Pre-Sleep Order Sheet (IBKR)",
    );
    expect(copyBtn).toHaveTextContent("Copied sheet");
    expect(copyBtn.textContent).not.toContain("✓");

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(copyBtn).toHaveTextContent("Copy IBKR Sheet");

    // Switching broker to Generic falls back cleanly to Futu / IBKR
    act(() => {
      savePersonalRiskProfile({ preferredBroker: "Generic" });
    });
    expect(step3).toHaveTextContent("Pre-Sleep Futu / IBKR Orders");
    expect(
      within(step3).getByTestId("action-queue-copy-broker-btn"),
    ).toHaveTextContent("Copy Futu / IBKR Sheet");

    // Resetting profile to uncustomized also keeps Futu / IBKR default
    act(() => {
      resetPersonalRiskProfile();
    });
    expect(step3).toHaveTextContent("Pre-Sleep Futu / IBKR Orders");
    expect(
      within(step3).getByTestId("action-queue-copy-broker-btn"),
    ).toHaveTextContent("Copy Futu / IBKR Sheet");
  });
});

// ── Part 5: Cycle 100 Track 100A — Desk Personas, Sizing Matrix & Copy Rules ─

describe("Cycle 100 Track 100A — Desk Persona Presets, Position-Sizing Cheat Sheet & Copy Risk Rules", () => {
  it("exports DESK_RISK_PERSONAS with all 3 realistic retail-desk presets and exact specs", () => {
    expect(DESK_RISK_PERSONAS).toEqual([
      {
        id: "conservative",
        label: "Office-Worker Conservative",
        defaultRiskPct: 0.5,
        maxSingleNameCapPct: 20,
        summary: "0.5% risk · 20% cap",
      },
      {
        id: "balanced",
        label: "Balanced HK/US Swing",
        defaultRiskPct: 1.0,
        maxSingleNameCapPct: 30,
        summary: "1.0% risk · 30% cap",
      },
      {
        id: "active",
        label: "Active Conviction",
        defaultRiskPct: 1.5,
        maxSingleNameCapPct: 35,
        summary: "1.5% risk · 35% cap",
      },
    ]);
  });

  it("computeSizingCheatSheet calculates exact uncapped 5% / 8% / 10% position sizes and allocations", () => {
    const sheet = computeSizingCheatSheet({
      accountSize: 25_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 30,
    });

    expect(sheet.maxRiskAmount).toBe(250);
    expect(sheet.maxPositionCapAmount).toBe(7_500);
    expect(sheet.rows).toHaveLength(3);

    expect(sheet.rows[0]).toEqual({
      stopPct: 5,
      rawPositionSize: 5_000,
      cappedPositionSize: 5_000,
      isCapClamped: false,
      allocationPct: 20,
    });
    expect(sheet.rows[1]).toEqual({
      stopPct: 8,
      rawPositionSize: 3_125,
      cappedPositionSize: 3_125,
      isCapClamped: false,
      allocationPct: 12.5,
    });
    expect(sheet.rows[2]).toEqual({
      stopPct: 10,
      rawPositionSize: 2_500,
      cappedPositionSize: 2_500,
      isCapClamped: false,
      allocationPct: 10,
    });
  });

  it("computeSizingCheatSheet clamps tight stop-loss rows when rawPositionSize exceeds maxSingleNameCapPct", () => {
    // $50,000 × 2.0% = $1,000 risk; 20% cap = $10,000
    // 5% stop -> raw $20,000 (clamped to $10,000 / 20%)
    // 8% stop -> raw $12,500 (clamped to $10,000 / 20%)
    // 10% stop -> raw $10,000 (exact cap boundary -> NOT clamped)
    const sheet = computeSizingCheatSheet({
      accountSize: 50_000,
      riskPct: 2.0,
      maxSingleNameCapPct: 20,
    });

    expect(sheet.maxRiskAmount).toBe(1_000);
    expect(sheet.maxPositionCapAmount).toBe(10_000);

    expect(sheet.rows[0]).toEqual({
      stopPct: 5,
      rawPositionSize: 20_000,
      cappedPositionSize: 10_000,
      isCapClamped: true,
      allocationPct: 20,
    });
    expect(sheet.rows[1]).toEqual({
      stopPct: 8,
      rawPositionSize: 12_500,
      cappedPositionSize: 10_000,
      isCapClamped: true,
      allocationPct: 20,
    });
    expect(sheet.rows[2]).toEqual({
      stopPct: 10,
      rawPositionSize: 10_000,
      cappedPositionSize: 10_000,
      isCapClamped: false,
      allocationPct: 20,
    });
  });

  it("computeSizingCheatSheet guards IEEE-754 exact boundaries and zero/negative/non-finite inputs cleanly", () => {
    // Exact boundary 1.4% risk / 5% stop = 28% cap (floating-point precision check)
    const boundary = computeSizingCheatSheet({
      accountSize: 100_000,
      riskPct: 1.4,
      maxSingleNameCapPct: 28,
    });
    expect(boundary.rows[0]?.isCapClamped).toBe(false);
    expect(boundary.rows[0]?.cappedPositionSize).toBeCloseTo(28_000, 6);
    expect(boundary.rows[0]?.allocationPct).toBeCloseTo(28, 6);

    // Zero account size -> zero allocation without NaN/Infinity
    const zeroAccount = computeSizingCheatSheet({
      accountSize: 0,
      riskPct: 1.0,
      maxSingleNameCapPct: 30,
    });
    expect(zeroAccount.maxRiskAmount).toBe(0);
    expect(zeroAccount.maxPositionCapAmount).toBe(0);
    for (const row of zeroAccount.rows) {
      expect(row.rawPositionSize).toBe(0);
      expect(row.cappedPositionSize).toBe(0);
      expect(row.isCapClamped).toBe(false);
      expect(row.allocationPct).toBe(0);
    }

    // Negative / NaN / Infinity inputs sanitize cleanly to 0
    const invalidInputs = computeSizingCheatSheet({
      accountSize: -5_000,
      riskPct: Number.NaN,
      maxSingleNameCapPct: Number.POSITIVE_INFINITY,
    });
    expect(invalidInputs.maxRiskAmount).toBe(0);
    expect(invalidInputs.maxPositionCapAmount).toBe(0);
    expect(invalidInputs.rows.every((r) => r.cappedPositionSize === 0 && !r.isCapClamped)).toBe(
      true,
    );
  });

  it("computeSizingCheatSheet clamps all rows to 0 when single-name cap is 0% with positive risk", () => {
    const zeroCap = computeSizingCheatSheet({
      accountSize: 25_000,
      riskPct: 1.0,
      maxSingleNameCapPct: 0,
    });

    expect(zeroCap.maxRiskAmount).toBe(250);
    expect(zeroCap.maxPositionCapAmount).toBe(0);
    for (const row of zeroCap.rows) {
      expect(row.rawPositionSize).toBeGreaterThan(0);
      expect(row.cappedPositionSize).toBe(0);
      expect(row.isCapClamped).toBe(true);
      expect(row.allocationPct).toBe(0);
    }
  });

  it("buildRiskRulesMarkdown builds Notion/Obsidian-ready Markdown with US & HKEX tables, broker, and persona", () => {
    const md = buildRiskRulesMarkdown({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 0.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    expect(md).toContain("# MarketPulse Personal Risk Rules & Sizing Matrix");
    expect(md).toContain("Office-Worker Conservative (0.5% risk · 20% cap)");
    expect(md).toContain("**Preferred Broker:** IBKR");
    expect(md).toContain("**US Account ($):** $50,000");
    expect(md).toContain("Max Risk/Trade: $250");
    expect(md).toContain("Max Single-Name Cap: $10,000");
    expect(md).toContain("**HKEX Account (HK$):** HK$500,000");
    expect(md).toContain("Max Risk/Trade: HK$2,500");
    expect(md).toContain("Max Single-Name Cap: HK$100,000");
    expect(md).toContain("## US Desk ($) Sizing Matrix");
    expect(md).toContain("| 5% Stop | $5,000 | 10.0% | Within cap |");
    expect(md).toContain("| 8% Stop | $3,125 | 6.3% | Within cap |");
    expect(md).toContain("| 10% Stop | $2,500 | 5.0% | Within cap |");
    expect(md).toContain("## HKEX Desk (HK$) Sizing Matrix");
    expect(md).toContain("| 5% Stop | HK$50,000 | 10.0% | Within cap |");
    expect(md).toContain("| 8% Stop | HK$31,250 | 6.3% | Within cap |");
    expect(md).toContain("| 10% Stop | HK$25,000 | 5.0% | Within cap |");
    expect(md).toContain("Sizing Rule:");
    expect(md).not.toContain("Cap Clamping Note:");
  });

  it("buildRiskRulesMarkdown includes cap-clamping status and note whenever stop tiers exceed single-name cap", () => {
    const md = buildRiskRulesMarkdown({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 2.0,
      maxSingleNameCapPct: 30,
      preferredBroker: "Futu / Moomoo",
    });

    expect(md).toContain("Custom (2.0% risk · 30% cap)");
    expect(md).toContain("**Preferred Broker:** Futu / Moomoo");
    // 5% stop: raw $10,000 / HK$100,000 clamped to $7,500 / HK$75,000 (30.0%)
    expect(md).toContain(
      "| 5% Stop | $7,500 | 30.0% | Cap clamped (from $10,000) |",
    );
    expect(md).toContain("| 8% Stop | $6,250 | 25.0% | Within cap |");
    expect(md).toContain("| 10% Stop | $5,000 | 20.0% | Within cap |");
    expect(md).toContain(
      "| 5% Stop | HK$75,000 | 30.0% | Cap clamped (from HK$100,000) |",
    );
    expect(md).toContain("**Cap Clamping Note:**");
    expect(md).toContain("$7,500 US / HK$75,000 HKEX");
  });

  it("renders all 3 Desk Persona buttons with explicit high-contrast Light/Dark brushed-gold active styling and zero .al-chip-btn", () => {
    render(<PersonalRiskDefaultsCard />);

    const group = screen.getByTestId("risk-persona-group");
    const conservativeBtn = within(group).getByTestId(
      "risk-persona-conservative",
    );
    const balancedBtn = within(group).getByTestId("risk-persona-balanced");
    const activeBtn = within(group).getByTestId("risk-persona-active");

    expect(conservativeBtn).toHaveTextContent("Office-Worker Conservative");
    expect(conservativeBtn).toHaveTextContent("0.5% risk · 20% cap");
    expect(balancedBtn).toHaveTextContent("Balanced HK/US Swing");
    expect(balancedBtn).toHaveTextContent("1.0% risk · 30% cap");
    expect(activeBtn).toHaveTextContent("Active Conviction");
    expect(activeBtn).toHaveTextContent("1.5% risk · 35% cap");

    // Default profile (1.0% risk · 30% cap) activates Balanced HK/US Swing
    expect(balancedBtn).toHaveAttribute("aria-pressed", "true");
    expect(conservativeBtn).toHaveAttribute("aria-pressed", "false");
    expect(activeBtn).toHaveAttribute("aria-pressed", "false");

    // Explicit high-contrast Light & Dark brushed-gold active classes (NEVER .al-chip-btn!)
    expect(balancedBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    for (const btn of [conservativeBtn, balancedBtn, activeBtn]) {
      expect(btn).not.toHaveClass("al-chip-btn");
    }
  });

  it("clicking Office-Worker Conservative persists 0.5% risk + 20% cap, plays tick, updates styling, and recalculates US & HKEX matrix live", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<PersonalRiskDefaultsCard />);

    const conservativeBtn = screen.getByTestId("risk-persona-conservative");
    fireEvent.click(conservativeBtn);

    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(readPersonalRiskProfile()).toMatchObject({
      defaultRiskPct: 0.5,
      maxSingleNameCapPct: 20,
      customized: true,
    });
    expect(conservativeBtn).toHaveAttribute("aria-pressed", "true");
    expect(conservativeBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(screen.getByTestId("risk-persona-balanced")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("risk-profile-risk-0.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-profile-cap-20")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // US ($25k × 0.5% = $125 risk; 20% cap = $5,000): 5%=$2,500 (10.0%), 8%=$1,562.50 (6.3%), 10%=$1,250 (5.0%)
    expect(screen.getByTestId("risk-matrix-us-5")).toHaveTextContent("$2,500");
    expect(screen.getByTestId("risk-matrix-us-5")).toHaveTextContent("(10.0%)");
    expect(screen.getByTestId("risk-matrix-us-8")).toHaveTextContent(
      "$1,562.50",
    );
    expect(screen.getByTestId("risk-matrix-us-10")).toHaveTextContent("$1,250");

    // HKEX (HK$250k × 0.5% = HK$1,250 risk; 20% cap = HK$50,000)
    expect(screen.getByTestId("risk-matrix-hk-5")).toHaveTextContent(
      "HK$25,000",
    );
    expect(screen.getByTestId("risk-matrix-hk-8")).toHaveTextContent(
      "HK$15,625",
    );
    expect(screen.getByTestId("risk-matrix-hk-10")).toHaveTextContent(
      "HK$12,500",
    );
  });

  it("clicking Active Conviction and Balanced HK/US Swing persists both fields and recalculates the matrix cleanly", () => {
    render(<PersonalRiskDefaultsCard />);

    // Switch to Active Conviction (1.5% risk · 35% cap)
    fireEvent.click(screen.getByTestId("risk-persona-active"));
    expect(readPersonalRiskProfile()).toMatchObject({
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 35,
      customized: true,
    });
    expect(screen.getByTestId("risk-persona-active")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-profile-risk-1.5")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-profile-cap-35")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // $25k × 1.5% = $375 risk -> 5% stop = $7,500 (30.0%, <= 35% cap)
    expect(screen.getByTestId("risk-matrix-us-5")).toHaveTextContent("$7,500");
    expect(screen.getByTestId("risk-matrix-us-5")).toHaveTextContent("(30.0%)");
    expect(screen.getByTestId("risk-matrix-us-5")).not.toHaveTextContent(
      "Cap clamped",
    );
    expect(screen.getByTestId("risk-matrix-hk-5")).toHaveTextContent(
      "HK$75,000",
    );

    // Switch back to Balanced HK/US Swing (1.0% risk · 30% cap)
    fireEvent.click(screen.getByTestId("risk-persona-balanced"));
    expect(readPersonalRiskProfile()).toMatchObject({
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 30,
    });
    expect(screen.getByTestId("risk-persona-balanced")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("risk-matrix-us-5")).toHaveTextContent("$5,000");
    expect(screen.getByTestId("risk-matrix-hk-5")).toHaveTextContent(
      "HK$50,000",
    );
  });

  it("displays compact Cap clamped badges on clamped 5% & 8% matrix rows for both US and HKEX and clears persona highlight on custom mix", () => {
    render(<PersonalRiskDefaultsCard />);

    // Custom combination: 2.0% risk + 20% cap -> clamps 5% & 8% rows, leaves 10% exact cap unclamped
    fireEvent.click(screen.getByTestId("risk-profile-risk-2"));
    fireEvent.click(screen.getByTestId("risk-profile-cap-20"));

    // None of the 3 presets match 2.0% / 20%
    expect(screen.getByTestId("risk-persona-conservative")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("risk-persona-balanced")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("risk-persona-active")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // US ($25k, 20% cap = $5,000): 5% & 8% clamped to $5,000 (20.0%); 10% = $5,000 unclamped
    const us5 = screen.getByTestId("risk-matrix-us-5");
    const us8 = screen.getByTestId("risk-matrix-us-8");
    const us10 = screen.getByTestId("risk-matrix-us-10");
    expect(us5).toHaveTextContent("Cap clamped");
    expect(us5).toHaveTextContent("$5,000");
    expect(us8).toHaveTextContent("Cap clamped");
    expect(us8).toHaveTextContent("$5,000");
    expect(us10).not.toHaveTextContent("Cap clamped");
    expect(us10).toHaveTextContent("$5,000");

    // HKEX (HK$250k, 20% cap = HK$50,000): 5% & 8% clamped to HK$50,000; 10% unclamped
    const hk5 = screen.getByTestId("risk-matrix-hk-5");
    const hk8 = screen.getByTestId("risk-matrix-hk-8");
    const hk10 = screen.getByTestId("risk-matrix-hk-10");
    expect(hk5).toHaveTextContent("Cap clamped");
    expect(hk5).toHaveTextContent("HK$50,000");
    expect(hk8).toHaveTextContent("Cap clamped");
    expect(hk8).toHaveTextContent("HK$50,000");
    expect(hk10).not.toHaveTextContent("Cap clamped");
    expect(hk10).toHaveTextContent("HK$50,000");
  });

  it("recalculates US & HKEX matrix live when account equity presets change ($100k US / HK$1M HKEX)", () => {
    render(<PersonalRiskDefaultsCard />);

    fireEvent.click(screen.getByTestId("risk-profile-us-preset-100000"));
    fireEvent.click(screen.getByTestId("risk-profile-hk-preset-1000000"));

    // $100k × 1% = $1,000 risk -> 5%=$20,000, 8%=$12,500, 10%=$10,000
    expect(screen.getByTestId("risk-matrix-us-column")).toHaveTextContent(
      "Risk $1,000 · Cap $30,000",
    );
    expect(screen.getByTestId("risk-matrix-us-5")).toHaveTextContent("$20,000");
    expect(screen.getByTestId("risk-matrix-us-8")).toHaveTextContent("$12,500");
    expect(screen.getByTestId("risk-matrix-us-10")).toHaveTextContent(
      "$10,000",
    );

    // HK$1M × 1% = HK$10,000 risk -> 5%=HK$200,000, 8%=HK$125,000, 10%=HK$100,000
    expect(screen.getByTestId("risk-matrix-hk-column")).toHaveTextContent(
      "Risk HK$10,000 · Cap HK$300,000",
    );
    expect(screen.getByTestId("risk-matrix-hk-5")).toHaveTextContent(
      "HK$200,000",
    );
    expect(screen.getByTestId("risk-matrix-hk-8")).toHaveTextContent(
      "HK$125,000",
    );
    expect(screen.getByTestId("risk-matrix-hk-10")).toHaveTextContent(
      "HK$100,000",
    );
  });

  it("Copy Risk Rules button copies Markdown via copyTextToClipboard, plays tick, shows single-check emerald Copied Rules for 2s without literal checkmark, and reverts", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 0.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    vi.useFakeTimers();

    render(<PersonalRiskDefaultsCard />);

    const copyBtn = screen.getByTestId("risk-profile-copy-btn");
    expect(copyBtn).toHaveClass("print:hidden");
    expect(copyBtn).toHaveTextContent("Copy Risk Rules");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0]?.[0] as string;
    expect(copiedMarkdown).toContain(
      "# MarketPulse Personal Risk Rules & Sizing Matrix",
    );
    expect(copiedMarkdown).toContain("**Preferred Broker:** IBKR");
    expect(copiedMarkdown).toContain("| 5% Stop | $5,000 | 10.0% | Within cap |");
    expect(copiedMarkdown).toContain(
      "| 5% Stop | HK$50,000 | 10.0% | Within cap |",
    );
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Emerald confirmation with <Check /> icon + "Copied Rules" and strictly ZERO literal "✓"
    expect(copyBtn).toHaveTextContent("Copied Rules");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn).toHaveClass(
      "bg-emerald-50",
      "text-emerald-700",
      "dark:bg-emerald-950/60",
      "dark:text-emerald-300",
    );

    // Holds through 1900ms, reverts cleanly after 2000ms
    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(copyBtn).toHaveTextContent("Copied Rules");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(copyBtn).toHaveTextContent("Copy Risk Rules");
  });

  it("cleans up pending Copy Risk Rules confirmation timer on unmount and skips confirmation when copy fails", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { unmount } = render(<PersonalRiskDefaultsCard />);
    const copyBtn = screen.getByTestId("risk-profile-copy-btn");

    // 1. Clipboard failure does not flip button, schedule timer, or play tick
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(playSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveTextContent("Copy Risk Rules");
    expect(vi.getTimerCount()).toBe(0);

    // 2. Clipboard success schedules 2s timer; unmounting clears it cleanly
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveTextContent("Copied Rules");
    expect(vi.getTimerCount()).toBe(1);

    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);

    // Advancing past 2s after unmount triggers no errors
    act(() => {
      vi.advanceTimersByTime(2500);
    });
  });

  it("enforces solid opaque sizing matrix classes, zero .al-glass, and mobile min-w-0/max-w-full overflow safety", () => {
    const { container } = render(<PersonalRiskDefaultsCard />);

    const matrix = screen.getByTestId("risk-profile-sizing-matrix");
    expect(matrix).toHaveClass(
      "bg-slate-50",
      "dark:bg-[#1e293b]",
      "border",
      "border-[var(--al-outline)]",
      "rounded-xl",
      "p-3.5",
      "min-w-0",
      "max-w-full",
    );
    expect(matrix.innerHTML).not.toContain("al-glass");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");

    // Two-column responsive desk layout
    const deskGrid = matrix.querySelector(".grid-cols-1.sm\\:grid-cols-2");
    expect(deskGrid).not.toBeNull();
    expect(within(matrix).getByText("US Desk ($)")).toBeInTheDocument();
    expect(within(matrix).getByText("HKEX Desk (HK$)")).toBeInTheDocument();
  });
});

// ── Part 6: Cycle 122 Track 122A — Drawdown Survival & Hide $ Privacy Mask ───

describe("Cycle 122 Track 122A — Consecutive-Loss Drawdown Survival & Hide $ Privacy Mask", () => {
  it("computeDrawdownSurvival computes exact compounded 3 / 5 / 10-loss survival math and tiers at 0.5%, 1.0%, 1.5%, and 2.0%", () => {
    // 0.5% risk -> resilient (10-loss drawdown = 4.9% <= 10%)
    const conservative = computeDrawdownSurvival(0.5);
    expect(conservative).toEqual({
      riskPct: 0.5,
      tier: "resilient",
      tierLabel: "Sleep-Well Resilient",
      steps: [
        {
          streak: 3,
          remainingPct: 98.5,
          drawdownPct: 1.5,
          reboundNeededPct: 1.5,
        },
        {
          streak: 5,
          remainingPct: 97.5,
          drawdownPct: 2.5,
          reboundNeededPct: 2.6,
        },
        {
          streak: 10,
          remainingPct: 95.1,
          drawdownPct: 4.9,
          reboundNeededPct: 5.2,
        },
      ],
    });

    // 1.0% risk -> resilient (10-loss drawdown = 9.6% <= 10%)
    const standard = computeDrawdownSurvival(1.0);
    expect(standard).toEqual({
      riskPct: 1.0,
      tier: "resilient",
      tierLabel: "Sleep-Well Resilient",
      steps: [
        {
          streak: 3,
          remainingPct: 97.0,
          drawdownPct: 3.0,
          reboundNeededPct: 3.1,
        },
        {
          streak: 5,
          remainingPct: 95.1,
          drawdownPct: 4.9,
          reboundNeededPct: 5.2,
        },
        {
          streak: 10,
          remainingPct: 90.4,
          drawdownPct: 9.6,
          reboundNeededPct: 10.6,
        },
      ],
    });

    // 1.5% risk -> balanced (10-loss drawdown = 14.0%, > 10% and <= 15%)
    const moderate = computeDrawdownSurvival(1.5);
    expect(moderate).toEqual({
      riskPct: 1.5,
      tier: "balanced",
      tierLabel: "Balanced Drawdown",
      steps: [
        {
          streak: 3,
          remainingPct: 95.6,
          drawdownPct: 4.4,
          reboundNeededPct: 4.6,
        },
        {
          streak: 5,
          remainingPct: 92.7,
          drawdownPct: 7.3,
          reboundNeededPct: 7.9,
        },
        {
          streak: 10,
          remainingPct: 86.0,
          drawdownPct: 14.0,
          reboundNeededPct: 16.3,
        },
      ],
    });

    // 2.0% risk -> elevated (10-loss drawdown = 18.3% > 15%)
    const active = computeDrawdownSurvival(2.0);
    expect(active).toEqual({
      riskPct: 2.0,
      tier: "elevated",
      tierLabel: "Elevated Swing",
      steps: [
        {
          streak: 3,
          remainingPct: 94.1,
          drawdownPct: 5.9,
          reboundNeededPct: 6.3,
        },
        {
          streak: 5,
          remainingPct: 90.4,
          drawdownPct: 9.6,
          reboundNeededPct: 10.6,
        },
        {
          streak: 10,
          remainingPct: 81.7,
          drawdownPct: 18.3,
          reboundNeededPct: 22.4,
        },
      ],
    });
  });

  it("computeDrawdownSurvival sanitizes zero, negative, non-finite, and >=100% risk inputs cleanly", () => {
    for (const invalid of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = computeDrawdownSurvival(invalid);
      expect(result.riskPct).toBe(0);
      expect(result.tier).toBe("resilient");
      expect(result.steps.every((s) => s.remainingPct === 100 && s.drawdownPct === 0 && s.reboundNeededPct === 0)).toBe(
        true,
      );
    }

    const totalLoss = computeDrawdownSurvival(120);
    expect(totalLoss.riskPct).toBe(100);
    expect(totalLoss.tier).toBe("elevated");
    expect(totalLoss.steps.every((s) => s.remainingPct === 0 && s.drawdownPct === 100 && s.reboundNeededPct === 0)).toBe(
      true,
    );
  });

  it("renders risk-profile-drawdown-survival directly below sizing matrix and above summary strip, updating live across Desk Personas and Risk % pills", () => {
    render(<PersonalRiskDefaultsCard />);

    const matrix = screen.getByTestId("risk-profile-sizing-matrix");
    const survival = screen.getByTestId("risk-profile-drawdown-survival");
    const summary = screen.getByTestId("risk-profile-summary-strip");

    // Exact DOM ordering: sizing matrix -> drawdown survival -> summary strip
    expect(
      Boolean(
        matrix.compareDocumentPosition(survival) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        survival.compareDocumentPosition(summary) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Default 1.0% risk -> Sleep-Well Resilient
    const tierBadge = screen.getByTestId("risk-survival-tier");
    expect(tierBadge).toHaveTextContent("Sleep-Well Resilient");
    expect(tierBadge).toHaveAttribute("data-tier", "resilient");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("3 Losses");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("97.0%");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("-3.0%");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("+3.1%");
    expect(screen.getByTestId("risk-survival-5")).toHaveTextContent("95.1%");
    expect(screen.getByTestId("risk-survival-5")).toHaveTextContent("-4.9%");
    expect(screen.getByTestId("risk-survival-5")).toHaveTextContent("+5.2%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("90.4%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("-9.6%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("+10.6%");

    // Switch Desk Persona: Conservative (0.5%) -> Resilient with 95.1% left after 10 losses
    fireEvent.click(screen.getByTestId("risk-persona-conservative"));
    expect(tierBadge).toHaveTextContent("Sleep-Well Resilient");
    expect(tierBadge).toHaveAttribute("data-tier", "resilient");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("98.5%");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("-1.5%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("95.1%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("-4.9%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("+5.2%");

    // Switch Desk Persona: Active Conviction (1.5%) -> Balanced Drawdown
    fireEvent.click(screen.getByTestId("risk-persona-active"));
    expect(tierBadge).toHaveTextContent("Balanced Drawdown");
    expect(tierBadge).toHaveAttribute("data-tier", "balanced");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("95.6%");
    expect(screen.getByTestId("risk-survival-5")).toHaveTextContent("92.7%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("86.0%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("-14.0%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("+16.3%");

    // Click Risk % pill: 2.0% Active -> Elevated Swing
    fireEvent.click(screen.getByTestId("risk-profile-risk-2"));
    expect(tierBadge).toHaveTextContent("Elevated Swing");
    expect(tierBadge).toHaveAttribute("data-tier", "elevated");
    expect(screen.getByTestId("risk-survival-3")).toHaveTextContent("94.1%");
    expect(screen.getByTestId("risk-survival-5")).toHaveTextContent("90.4%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("81.7%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("-18.3%");
    expect(screen.getByTestId("risk-survival-10")).toHaveTextContent("+22.4%");
  });

  it("Hide $ privacy toggle masks account badges, inputs, sizing matrix, and summary strip with •••• while keeping % metrics visible, brushed-gold active contrast, and sound tick", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 1.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    render(<PersonalRiskDefaultsCard />);

    const privacyBtn = screen.getByTestId("risk-profile-privacy-btn");
    const usInput = screen.getByTestId(
      "risk-profile-us-account",
    ) as HTMLInputElement;
    const hkInput = screen.getByTestId(
      "risk-profile-hk-account",
    ) as HTMLInputElement;

    // Inactive state: Hide $, neutral solid surface, print-hidden
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(screen.getByTestId("risk-profile-us-badge")).toHaveTextContent(
      "$50,000",
    );
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "HK$500,000",
    );
    expect(usInput.type).toBe("number");
    expect(usInput.value).toBe("50000");

    // Toggle Hide $ ON
    fireEvent.click(privacyBtn);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    // Account header badges & inputs masked with •••• (inputs disabled & readOnly)
    expect(screen.getByTestId("risk-profile-us-badge")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("risk-profile-hk-badge")).toHaveTextContent(
      "••••",
    );
    expect(usInput.type).toBe("text");
    expect(usInput.value).toBe("••••");
    expect(usInput.disabled).toBe(true);
    expect(usInput.readOnly).toBe(true);
    expect(hkInput.type).toBe("text");
    expect(hkInput.value).toBe("••••");
    expect(hkInput.disabled).toBe(true);
    expect(hkInput.readOnly).toBe(true);

    // Sizing matrix headers, dollar cells, and tooltips masked; % allocations & Cap clamped kept readable
    const usCol = screen.getByTestId("risk-matrix-us-column");
    const hkCol = screen.getByTestId("risk-matrix-hk-column");
    expect(usCol).toHaveTextContent("Risk •••• · Cap ••••");
    expect(hkCol).toHaveTextContent("Risk •••• · Cap ••••");

    const us5 = screen.getByTestId("risk-matrix-us-5");
    const us8 = screen.getByTestId("risk-matrix-us-8");
    const us10 = screen.getByTestId("risk-matrix-us-10");
    expect(us5).toHaveTextContent("••••");
    expect(us5).toHaveTextContent("(20.0%)");
    expect(us5).toHaveTextContent("Cap clamped");
    expect(us5).not.toHaveTextContent("$10,000");
    expect(us5.getAttribute("title")).not.toMatch(/\$\d/);
    expect(us8).toHaveTextContent("••••");
    expect(us8).toHaveTextContent("(18.8%)");
    expect(us10).toHaveTextContent("••••");
    expect(us10).toHaveTextContent("(15.0%)");

    const hk5 = screen.getByTestId("risk-matrix-hk-5");
    expect(hk5).toHaveTextContent("••••");
    expect(hk5).toHaveTextContent("(20.0%)");
    expect(hk5).toHaveTextContent("Cap clamped");
    expect(hk5).not.toHaveTextContent("HK$100,000");
    expect(hk5.getAttribute("title")).not.toMatch(/\$\d/);

    // Summary strip max-loss dollars masked while cap % & broker remain visible
    const summary = screen.getByTestId("risk-profile-summary-strip");
    expect(summary).toHaveTextContent(
      "US Max Loss: ••••/trade · HKEX Max Loss: ••••/trade",
    );
    expect(summary).toHaveTextContent("20% cap · IBKR");
    expect(summary).not.toHaveTextContent("$750");
    expect(summary).not.toHaveTextContent("HK$7,500");

    // Drawdown Survival % metrics remain 100% readable in privacy mode
    const survival = screen.getByTestId("risk-profile-drawdown-survival");
    expect(survival).toHaveTextContent("Balanced Drawdown");
    expect(survival).toHaveTextContent("95.6%");
    expect(survival).toHaveTextContent("86.0%");
    expect(survival).toHaveTextContent("+16.3%");

    // Toggle Hide $ OFF restores exact editable dollar values & fires tick again
    fireEvent.click(privacyBtn);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(usInput.type).toBe("number");
    expect(usInput.value).toBe("50000");
    expect(usInput.disabled).toBe(false);
    expect(screen.getByTestId("risk-profile-us-badge")).toHaveTextContent(
      "$50,000",
    );
    expect(summary).toHaveTextContent(
      "US Max Loss: $750/trade · HKEX Max Loss: HK$7,500/trade",
    );
  });

  it("buildRiskRulesMarkdown includes Consecutive-Loss Drawdown Survival table while staying backwards compatible", () => {
    const md = buildRiskRulesMarkdown({
      usAccountUsd: 25_000,
      hkAccountHkd: 250_000,
      defaultRiskPct: 1.0,
      maxSingleNameCapPct: 30,
      preferredBroker: "Futu / Moomoo",
    });

    expect(md).toContain("## Consecutive-Loss Drawdown Survival");
    expect(md).toContain("Sleep-Well Resilient (1.0% risk/trade)");
    expect(md).toContain("| 3 Losses (-1R) | 97.0% | -3.0% | +3.1% |");
    expect(md).toContain("| 5 Losses (-1R) | 95.1% | -4.9% | +5.2% |");
    expect(md).toContain("| 10 Losses (-1R) | 90.4% | -9.6% | +10.6% |");
    expect(md).not.toContain("[Hidden]");
  });

  it("buildRiskRulesMarkdown({ hideMoney: true }) replaces every dollar figure with [Hidden] with zero raw dollar leaks", () => {
    const md = buildRiskRulesMarkdown(
      {
        usAccountUsd: 50_000,
        hkAccountHkd: 500_000,
        defaultRiskPct: 2.0,
        maxSingleNameCapPct: 20,
        preferredBroker: "IBKR",
      },
      { hideMoney: true },
    );

    expect(md).toContain("- **Privacy Mask:** Enabled ([Hidden])");
    expect(md).toContain(
      "- **US Account ($):** [Hidden] · Max Risk/Trade: [Hidden] · Max Single-Name Cap: [Hidden]",
    );
    expect(md).toContain(
      "- **HKEX Account (HK$):** [Hidden] · Max Risk/Trade: [Hidden] · Max Single-Name Cap: [Hidden]",
    );
    expect(md).toContain("| 5% Stop | [Hidden] | 20.0% | Cap clamped |");
    expect(md).toContain("| 8% Stop | [Hidden] | 20.0% | Cap clamped |");
    expect(md).toContain("| 10% Stop | [Hidden] | 20.0% | Within cap |");
    expect(md).toContain("([Hidden] US / [Hidden] HKEX)");
    expect(md).toContain("## Consecutive-Loss Drawdown Survival");
    expect(md).toContain("Elevated Swing (2.0% risk/trade)");
    expect(md).toContain("| 10 Losses (-1R) | 81.7% | -18.3% | +22.4% |");

    // Zero raw dollar amounts anywhere in Markdown
    expect(md).not.toMatch(/\$\d/);
    for (const rawBalance of [
      "50,000",
      "500,000",
      "1,000",
      "10,000",
      "100,000",
      "20,000",
      "200,000",
      "12,500",
      "125,000",
    ]) {
      expect(md).not.toContain(rawBalance);
    }
  });

  it("Copy Risk Rules button wires active Hide $ state into copied Markdown with zero leaked dollars", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    savePersonalRiskProfile({
      usAccountUsd: 50_000,
      hkAccountHkd: 500_000,
      defaultRiskPct: 2.0,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR",
    });

    render(<PersonalRiskDefaultsCard />);

    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));

    const copyBtn = screen.getByTestId("risk-profile-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0]?.[0] as string;
    expect(copiedMarkdown).toContain("- **Privacy Mask:** Enabled ([Hidden])");
    expect(copiedMarkdown).toContain("## Consecutive-Loss Drawdown Survival");
    expect(copiedMarkdown).toContain("| 10 Losses (-1R) | 81.7% | -18.3% | +22.4% |");
    expect(copiedMarkdown).not.toMatch(/\$\d/);
    expect(copiedMarkdown).not.toContain("50,000");
    expect(copiedMarkdown).not.toContain("500,000");

    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied Rules");
    expect(copyBtn.textContent).not.toContain("✓");
  });

  it("enforces hard craft invariants: zero al-glass, zero backdrop-blur, zero duplicate checkmarks, print:hidden action controls, and mobile overflow safety", () => {
    const { container } = render(<PersonalRiskDefaultsCard />);

    // Zero .al-glass or backdrop-blur anywhere in rendered DOM
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // Solid opaque Drawdown Survival panel with responsive 3-column grid & mobile min-w-0/max-w-full safety
    const survival = screen.getByTestId("risk-profile-drawdown-survival");
    expect(survival).toHaveClass(
      "bg-slate-50",
      "dark:bg-[#1e293b]",
      "border",
      "border-[var(--al-outline)]",
      "rounded-xl",
      "min-w-0",
      "max-w-full",
    );
    expect(survival.querySelector(".grid-cols-1.sm\\:grid-cols-3")).not.toBeNull();

    // Header utility buttons hidden on print
    const privacyBtn = screen.getByTestId("risk-profile-privacy-btn");
    const copyBtn = screen.getByTestId("risk-profile-copy-btn");
    expect(privacyBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden");

    // Trigger Synced state and verify zero literal duplicate checkmark characters
    fireEvent.click(screen.getByTestId("risk-persona-conservative"));
    const syncedBadge = screen.getByTestId("risk-profile-synced-indicator");
    expect(syncedBadge).toHaveTextContent("Synced");
    expect(syncedBadge.textContent).not.toContain("✓");
    expect(container.textContent).not.toContain("✓");
  });
});

// ── Part 7: Cycle 141 Track 141B — HKEX Board-Lot Cap Check ──────────────────

describe("Cycle 141 Track 141B — HKEX Board-Lot Cap Check", () => {
  it("exports authentic HKEX_BENCHMARK_LOT_SPECS and computes exact affordability on HK$100K / 20% cap (0700.HK & 0005.HK over cap, 9988.HK 2 lots, 1299.HK 1 lot)", () => {
    expect(HKEX_BENCHMARK_LOT_SPECS).toEqual([
      { ticker: "0700.HK", name: "Tencent 騰訊", boardLot: 100, refPriceHkd: 420 },
      { ticker: "9988.HK", name: "Alibaba 阿里巴巴", boardLot: 100, refPriceHkd: 90 },
      { ticker: "1299.HK", name: "AIA 友邦", boardLot: 200, refPriceHkd: 58 },
      { ticker: "0005.HK", name: "HSBC 滙豐", boardLot: 400, refPriceHkd: 72 },
    ]);

    const rows: HkexLotAffordabilityRow[] = computeHkexLotAffordability({
      hkAccountHkd: 100_000,
      maxSingleNameCapPct: 20,
    });

    expect(rows).toEqual([
      {
        ticker: "0700.HK",
        name: "Tencent 騰訊",
        boardLot: 100,
        refPriceHkd: 420,
        oneLotCostHkd: 42_000,
        maxCapHkd: 20_000,
        oneLotWeightPct: 42,
        maxLotsWithinCap: 0,
        fitsWithinCap: false,
      },
      {
        ticker: "9988.HK",
        name: "Alibaba 阿里巴巴",
        boardLot: 100,
        refPriceHkd: 90,
        oneLotCostHkd: 9_000,
        maxCapHkd: 20_000,
        oneLotWeightPct: 9,
        maxLotsWithinCap: 2,
        fitsWithinCap: true,
      },
      {
        ticker: "1299.HK",
        name: "AIA 友邦",
        boardLot: 200,
        refPriceHkd: 58,
        oneLotCostHkd: 11_600,
        maxCapHkd: 20_000,
        oneLotWeightPct: 11.6,
        maxLotsWithinCap: 1,
        fitsWithinCap: true,
      },
      {
        ticker: "0005.HK",
        name: "HSBC 滙豐",
        boardLot: 400,
        refPriceHkd: 72,
        oneLotCostHkd: 28_800,
        maxCapHkd: 20_000,
        oneLotWeightPct: 28.8,
        maxLotsWithinCap: 0,
        fitsWithinCap: false,
      },
    ]);
  });

  it("computeHkexLotAffordability confirms all 4 HKEX blue chips fit cleanly on HK$250K / 30% cap", () => {
    const rows = computeHkexLotAffordability({
      hkAccountHkd: 250_000,
      maxSingleNameCapPct: 30,
    });

    expect(rows.every((r) => r.fitsWithinCap)).toBe(true);
    expect(rows.map((r) => ({
      ticker: r.ticker,
      maxCapHkd: r.maxCapHkd,
      oneLotWeightPct: r.oneLotWeightPct,
      maxLotsWithinCap: r.maxLotsWithinCap,
    }))).toEqual([
      { ticker: "0700.HK", maxCapHkd: 75_000, oneLotWeightPct: 16.8, maxLotsWithinCap: 1 },
      { ticker: "9988.HK", maxCapHkd: 75_000, oneLotWeightPct: 3.6, maxLotsWithinCap: 8 },
      { ticker: "1299.HK", maxCapHkd: 75_000, oneLotWeightPct: 4.6, maxLotsWithinCap: 6 },
      { ticker: "0005.HK", maxCapHkd: 75_000, oneLotWeightPct: 11.5, maxLotsWithinCap: 2 },
    ]);
  });

  it("computeHkexLotAffordability calculates exact multi-lot budgets on HK$500K / 35% cap and exact 1-lot cap boundary", () => {
    const activeRows = computeHkexLotAffordability({
      hkAccountHkd: 500_000,
      maxSingleNameCapPct: 35,
    });

    expect(activeRows.every((r) => r.fitsWithinCap)).toBe(true);
    expect(activeRows.map((r) => ({
      ticker: r.ticker,
      maxCapHkd: r.maxCapHkd,
      oneLotWeightPct: r.oneLotWeightPct,
      maxLotsWithinCap: r.maxLotsWithinCap,
    }))).toEqual([
      { ticker: "0700.HK", maxCapHkd: 175_000, oneLotWeightPct: 8.4, maxLotsWithinCap: 4 },
      { ticker: "9988.HK", maxCapHkd: 175_000, oneLotWeightPct: 1.8, maxLotsWithinCap: 19 },
      { ticker: "1299.HK", maxCapHkd: 175_000, oneLotWeightPct: 2.3, maxLotsWithinCap: 15 },
      { ticker: "0005.HK", maxCapHkd: 175_000, oneLotWeightPct: 5.8, maxLotsWithinCap: 6 },
    ]);

    // Exact boundary: HK$210K × 20% = HK$42,000 == 1 lot of 0700.HK
    const exactBoundary = computeHkexLotAffordability({
      hkAccountHkd: 210_000,
      maxSingleNameCapPct: 20,
    });
    const tencent = exactBoundary.find((r) => r.ticker === "0700.HK");
    expect(tencent?.maxCapHkd).toBe(42_000);
    expect(tencent?.maxLotsWithinCap).toBe(1);
    expect(tencent?.fitsWithinCap).toBe(true);
  });

  it("computeHkexLotAffordability safely handles 0, negative, NaN, Infinity account sizes and 0% cap", () => {
    for (const invalidAccount of [0, -100_000, Number.NaN, Number.POSITIVE_INFINITY]) {
      const rows = computeHkexLotAffordability({
        hkAccountHkd: invalidAccount,
        maxSingleNameCapPct: 20,
      });
      expect(rows).toHaveLength(4);
      for (const row of rows) {
        expect(row.maxCapHkd).toBe(0);
        expect(row.oneLotWeightPct).toBe(0);
        expect(row.maxLotsWithinCap).toBe(0);
        expect(row.fitsWithinCap).toBe(false);
        expect(Number.isFinite(row.oneLotCostHkd)).toBe(true);
      }
    }

    const zeroCapRows = computeHkexLotAffordability({
      hkAccountHkd: 250_000,
      maxSingleNameCapPct: 0,
    });
    expect(zeroCapRows.every((r) => r.maxCapHkd === 0 && r.maxLotsWithinCap === 0 && !r.fitsWithinCap)).toBe(
      true,
    );
    expect(zeroCapRows[0]?.oneLotWeightPct).toBe(16.8);
  });

  it("renders risk-defaults-hkex-lot-check below Drawdown Survival and above Summary Strip with all 4 flagship HKEX tickers", () => {
    render(<PersonalRiskDefaultsCard />);

    const survival = screen.getByTestId("risk-profile-drawdown-survival");
    const lotCheck = screen.getByTestId("risk-defaults-hkex-lot-check");
    const summary = screen.getByTestId("risk-profile-summary-strip");

    expect(
      Boolean(
        survival.compareDocumentPosition(lotCheck) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
    expect(
      Boolean(
        lotCheck.compareDocumentPosition(summary) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);

    // Default profile: HK$250K / 30% cap -> HK$75,000 max cap -> all 4 blue chips fit
    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "4/4 fit cap",
    );

    const tencent = screen.getByTestId("hkex-lot-check-0700.HK");
    expect(tencent).toHaveTextContent("0700.HK");
    expect(tencent).toHaveTextContent("Tencent 騰訊");
    expect(tencent).toHaveTextContent("100 sh/lot");
    expect(tencent).toHaveTextContent("HK$42,000");
    expect(tencent).toHaveTextContent("(16.8%)");
    expect(tencent).toHaveTextContent("Up to 1 lot");
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveAttribute(
      "data-over-cap",
      "false",
    );

    const alibaba = screen.getByTestId("hkex-lot-check-9988.HK");
    expect(alibaba).toHaveTextContent("100 sh/lot");
    expect(alibaba).toHaveTextContent("HK$9,000");
    expect(alibaba).toHaveTextContent("(3.6%)");
    expect(alibaba).toHaveTextContent("Up to 8 lots");

    const aia = screen.getByTestId("hkex-lot-check-1299.HK");
    expect(aia).toHaveTextContent("200 sh/lot");
    expect(aia).toHaveTextContent("HK$11,600");
    expect(aia).toHaveTextContent("(4.6%)");
    expect(aia).toHaveTextContent("Up to 6 lots");

    const hsbc = screen.getByTestId("hkex-lot-check-0005.HK");
    expect(hsbc).toHaveTextContent("400 sh/lot");
    expect(hsbc).toHaveTextContent("HK$28,800");
    expect(hsbc).toHaveTextContent("(11.5%)");
    expect(hsbc).toHaveTextContent("Up to 2 lots");
  });

  it("reacts live when switching Desk Personas (Office-Worker Conservative vs Active Conviction) and editing HKEX account size", () => {
    render(<PersonalRiskDefaultsCard />);

    // Set HK$100k account + Office-Worker Conservative (20% cap -> HK$20,000 max)
    fireEvent.click(screen.getByTestId("risk-profile-hk-preset-100000"));
    fireEvent.click(screen.getByTestId("risk-persona-conservative"));

    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "2/4 fit cap",
    );

    const tencentBadge = screen.getByTestId("hkex-lot-verdict-0700.HK");
    expect(tencentBadge).toHaveAttribute("data-over-cap", "true");
    expect(tencentBadge).toHaveTextContent("1 lot > 20% cap");
    expect(tencentBadge).toHaveClass("bg-amber-50", "text-amber-800");
    expect(screen.getByTestId("hkex-lot-check-0700.HK")).toHaveTextContent(
      "(42.0%)",
    );

    const hsbcBadge = screen.getByTestId("hkex-lot-verdict-0005.HK");
    expect(hsbcBadge).toHaveAttribute("data-over-cap", "true");
    expect(hsbcBadge).toHaveTextContent("1 lot > 20% cap");
    expect(screen.getByTestId("hkex-lot-check-0005.HK")).toHaveTextContent(
      "(28.8%)",
    );

    const alibabaBadge = screen.getByTestId("hkex-lot-verdict-9988.HK");
    expect(alibabaBadge).toHaveAttribute("data-over-cap", "false");
    expect(alibabaBadge).toHaveTextContent("Up to 2 lots");
    expect(alibabaBadge).toHaveClass("bg-emerald-50", "text-emerald-700");

    const aiaBadge = screen.getByTestId("hkex-lot-verdict-1299.HK");
    expect(aiaBadge).toHaveAttribute("data-over-cap", "false");
    expect(aiaBadge).toHaveTextContent("Up to 1 lot");

    // Switch persona to Active Conviction (35% cap -> HK$35,000 max on HK$100K):
    // 0005.HK (HK$28,800) now fits 1 lot, while 0700.HK (HK$42,000) remains over cap
    fireEvent.click(screen.getByTestId("risk-persona-active"));
    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "3/4 fit cap",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveAttribute(
      "data-over-cap",
      "true",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveTextContent(
      "1 lot > 35% cap",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0005.HK")).toHaveAttribute(
      "data-over-cap",
      "false",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0005.HK")).toHaveTextContent(
      "Up to 1 lot",
    );

    // Edit HKEX account input manually to HK$500,000 -> all 4 fit cleanly
    const hkInput = screen.getByTestId("risk-profile-hk-account");
    fireEvent.change(hkInput, { target: { value: "500000" } });
    fireEvent.blur(hkInput);

    expect(screen.getByTestId("hkex-lot-check-summary")).toHaveTextContent(
      "4/4 fit cap",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveAttribute(
      "data-over-cap",
      "false",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveTextContent(
      "Up to 4 lots",
    );
    expect(screen.getByTestId("hkex-lot-verdict-9988.HK")).toHaveTextContent(
      "Up to 19 lots",
    );
  });

  it("Hide $ privacy mask masks all HK$ 1-lot costs and reference prices in DOM with •••• while preserving weights and cap verdicts", () => {
    savePersonalRiskProfile({
      usAccountUsd: 25_000,
      hkAccountHkd: 100_000,
      defaultRiskPct: 0.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "Futu / Moomoo",
    });

    render(<PersonalRiskDefaultsCard />);

    const lotCheck = screen.getByTestId("risk-defaults-hkex-lot-check");
    expect(lotCheck).toHaveTextContent("HK$42,000");
    expect(lotCheck).toHaveTextContent("HK$9,000");

    // Activate Hide $
    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));

    // Zero HK$ or $digit leaks anywhere in text or title attributes
    expect(lotCheck.textContent).not.toMatch(/\$\d/);
    expect(lotCheck.textContent).not.toContain("HK$");
    for (const ticker of ["0700.HK", "9988.HK", "1299.HK", "0005.HK"]) {
      expect(screen.getByTestId(`hkex-lot-cost-${ticker}`)).toHaveTextContent(
        "••••",
      );
      expect(
        screen.getByTestId(`hkex-lot-check-${ticker}`).getAttribute("title"),
      ).not.toMatch(/\$\d/);
    }

    // Percentage weights, board lots, and verdict badges stay 100% intact
    expect(screen.getByTestId("hkex-lot-check-0700.HK")).toHaveTextContent(
      "100 sh/lot",
    );
    expect(screen.getByTestId("hkex-lot-check-0700.HK")).toHaveTextContent(
      "(42.0%)",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0700.HK")).toHaveTextContent(
      "1 lot > 20% cap",
    );
    expect(screen.getByTestId("hkex-lot-verdict-9988.HK")).toHaveTextContent(
      "Up to 2 lots",
    );
    expect(screen.getByTestId("hkex-lot-verdict-1299.HK")).toHaveTextContent(
      "Up to 1 lot",
    );
    expect(screen.getByTestId("hkex-lot-verdict-0005.HK")).toHaveTextContent(
      "1 lot > 20% cap",
    );

    // Turning Hide $ off restores exact HK$ 1-lot costs
    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));
    expect(screen.getByTestId("hkex-lot-cost-0700.HK")).toHaveTextContent(
      "HK$42,000",
    );
    expect(screen.getByTestId("hkex-lot-cost-0005.HK")).toHaveTextContent(
      "HK$28,800",
    );
  });

  it("buildRiskRulesMarkdown and Copy Risk Rules include HKEX Board-Lot Cap Check and redact every HK$ figure under Hide $", async () => {
    const profile100k = {
      usAccountUsd: 25_000,
      hkAccountHkd: 100_000,
      defaultRiskPct: 0.5,
      maxSingleNameCapPct: 20,
      preferredBroker: "IBKR" as PreferredBroker,
    };

    // 1. Open Markdown includes exact HK$ 1-lot costs, weights, and cap verdicts
    const openMd = buildRiskRulesMarkdown(profile100k);
    expect(openMd).toContain("## HKEX Board-Lot Cap Check (Reference Benchmarks)");
    expect(openMd).toContain("- **HKEX Single-Name Cap Budget:** HK$20,000 (20% cap)");
    expect(openMd).toContain(
      "| 0700.HK (Tencent 騰訊) | 100 sh/lot | HK$42,000 | 42.0% | 1 lot > 20% cap |",
    );
    expect(openMd).toContain(
      "| 9988.HK (Alibaba 阿里巴巴) | 100 sh/lot | HK$9,000 | 9.0% | Up to 2 lots |",
    );
    expect(openMd).toContain(
      "| 1299.HK (AIA 友邦) | 200 sh/lot | HK$11,600 | 11.6% | Up to 1 lot |",
    );
    expect(openMd).toContain(
      "| 0005.HK (HSBC 滙豐) | 400 sh/lot | HK$28,800 | 28.8% | 1 lot > 20% cap |",
    );

    // 2. Masked Markdown redacts all HK$ amounts with [Hidden] while preserving verdicts
    const maskedMd = buildRiskRulesMarkdown(profile100k, { hideMoney: true });
    expect(maskedMd).toContain("- **HKEX Single-Name Cap Budget:** [Hidden] (20% cap)");
    expect(maskedMd).toContain(
      "| 0700.HK (Tencent 騰訊) | 100 sh/lot | [Hidden] | 42.0% | 1 lot > 20% cap |",
    );
    expect(maskedMd).toContain(
      "| 9988.HK (Alibaba 阿里巴巴) | 100 sh/lot | [Hidden] | 9.0% | Up to 2 lots |",
    );
    expect(maskedMd).toContain(
      "| 1299.HK (AIA 友邦) | 200 sh/lot | [Hidden] | 11.6% | Up to 1 lot |",
    );
    expect(maskedMd).toContain(
      "| 0005.HK (HSBC 滙豐) | 400 sh/lot | [Hidden] | 28.8% | 1 lot > 20% cap |",
    );
    expect(maskedMd).not.toMatch(/\$\d/);
    for (const cost of ["42,000", "9,000", "11,600", "28,800", "20,000"]) {
      expect(maskedMd).not.toContain(cost);
    }

    // 3. Copy Risk Rules button respects active Hide $ state
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    savePersonalRiskProfile(profile100k);
    render(<PersonalRiskDefaultsCard />);
    fireEvent.click(screen.getByTestId("risk-profile-privacy-btn"));

    await act(async () => {
      fireEvent.click(screen.getByTestId("risk-profile-copy-btn"));
      await Promise.resolve();
    });

    const copied = copySpy.mock.calls[0]?.[0] as string;
    expect(copied).toContain("## HKEX Board-Lot Cap Check (Reference Benchmarks)");
    expect(copied).toContain("1 lot > 20% cap");
    expect(copied).toContain("Up to 2 lots");
    expect(copied).not.toMatch(/\$\d/);
    expect(copied).not.toContain("42,000");
  });

  it("enforces zero .al-glass, zero backdrop-blur, solid opaque surfaces, and mobile-safe grid/wrapping on HKEX Board-Lot Cap Check", () => {
    const { container } = render(<PersonalRiskDefaultsCard />);

    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    const lotCheck = screen.getByTestId("risk-defaults-hkex-lot-check");
    expect(lotCheck).toHaveClass(
      "bg-slate-50",
      "dark:bg-[#1e293b]",
      "border",
      "border-[var(--al-outline)]",
      "rounded-xl",
      "min-w-0",
      "max-w-full",
    );
    expect(lotCheck.querySelector(".grid-cols-1.sm\\:grid-cols-2")).not.toBeNull();

    for (const ticker of ["0700.HK", "9988.HK", "1299.HK", "0005.HK"]) {
      const tile = screen.getByTestId(`hkex-lot-check-${ticker}`);
      expect(tile).toHaveClass(
        "bg-white",
        "dark:bg-[#0f172a]",
        "min-w-0",
        "max-w-full",
      );
      expect(tile.querySelector(".flex-wrap")).not.toBeNull();
    }
    expect(lotCheck.textContent).not.toContain("✓");
  });
});
