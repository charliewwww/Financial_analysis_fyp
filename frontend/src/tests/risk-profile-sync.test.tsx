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
import { PersonalRiskDefaultsCard } from "@/components/PersonalRiskDefaultsCard";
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
    expect(screen.getByTestId("risk-profile-synced-indicator")).toHaveTextContent(
      "✓ Synced",
    );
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
    const heatmapCard = screen.getByTestId("discipline-heatmap-card");

    expect(
      Boolean(
        riskCard.compareDocumentPosition(heatmapCard) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ),
    ).toBe(true);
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
    expect(copyBtn).toHaveTextContent("✓ Copied sheet");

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
