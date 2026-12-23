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

import { PersonalRiskDefaultsCard } from "@/components/PersonalRiskDefaultsCard";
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

vi.mock("next/navigation", () => ({
  usePathname: () => "/profile",
}));

vi.mock("@/lib/api", () => ({
  fetchAgents: vi.fn(),
  fetchAuthConfig: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketFx: vi.fn(),
  fetchMarketRegime: vi.fn(),
  fetchMe: vi.fn(),
  fetchPerformance: vi.fn(),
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
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  resetPersonalRiskProfile();
  clearAllLevelAlerts();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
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
