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

import { AppNav } from "@/components/AppNav";
import { BuyRealityCheckModal } from "@/components/BuyRealityCheckModal";
import {
  DailyActionQueuePanel,
  clearDailyActionQueueState,
  resetDailyActionQueueMarketCache,
} from "@/components/DailyActionQueuePanel";
import {
  MarketSessionPulseBar,
  buildDualMarketScheduleMarkdown,
  computeDualMarketDeskSchedule,
  computeLiveMarketSessionPulse,
  computeMarketSessionCountdowns,
} from "@/components/MarketSessionPulseBar";
import { MobileNav } from "@/components/MobileNav";
import { PortfolioCopilotPanel } from "@/components/PortfolioCopilotPanel";
import {
  PortfolioRiskAllocator,
  clearPortfolioAllocatorCache,
  type AllocatorWatchlistRow,
} from "@/components/PortfolioRiskAllocator";
import {
  TradeDisciplinePlanner,
  clearPlannerCatalystCache,
  clearPlannerRegimeCache,
  clearTradePlannerFxCache,
} from "@/components/TradeDisciplinePlanner";
import { UserMenu } from "@/components/UserMenu";
import {
  DESK_SOUND_CHANGE_EVENT,
  DESK_SOUND_STORAGE_KEY,
  isDeskSoundEnabled,
  playDeskSound,
  setDeskSoundEnabled,
  toggleDeskSound,
  useDeskSoundEnabled,
} from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  getDisciplineHistory,
  recordDailyDisciplineProgress,
} from "@/lib/discipline-streak-store";
import { MarketProvider, useMarket } from "@/lib/market-context";
import * as tearSheet from "@/lib/tear-sheet";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
} from "@/lib/portfolio-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/lib/api", () => ({
  fetchMe: vi.fn().mockResolvedValue({
    id: 1,
    email: "dev@local",
    username: "Dev",
    saved_sectors: [],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: null,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  }),
  logout: vi.fn().mockResolvedValue(undefined),
  fetchSignals: vi.fn().mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    page_size: 100,
  }),
  fetchSignalCard: vi.fn().mockResolvedValue(null),
  fetchMarketQuotes: vi.fn().mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1_700_000_000,
    count: 0,
    rows: [],
  }),
  fetchMarketFx: vi.fn().mockResolvedValue({
    pair: "USD/HKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-06-15T00:00:00Z",
    source: "fallback",
    cached: true,
  }),
  fetchMarketCatalysts: vi.fn().mockResolvedValue({
    as_of: "2026-06-15T00:00:00Z",
    items: [],
  }),
  fetchMarketRegime: vi.fn().mockResolvedValue({
    as_of: "2026-06-15T00:00:00Z",
    regime: "risk_on",
    regime_label: "Risk-On",
    regime_note: "Constructive breadth.",
    vix_level: 16.5,
    indices: [],
  }),
}));

interface MockOscillatorRecord {
  type: OscillatorType;
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

interface MockGainRecord {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

interface MockAudioHarness {
  ctorCalls: number;
  oscillators: MockOscillatorRecord[];
  gains: MockGainRecord[];
  resumeMock: ReturnType<typeof vi.fn>;
  restore: () => void;
}

function installMockAudioContext(options?: {
  initialState?: AudioContextState;
  asWebkitOnly?: boolean;
}): MockAudioHarness {
  const originalAudioContext = (window as unknown as Record<string, unknown>)
    .AudioContext;
  const originalWebkitAudioContext = (
    window as unknown as Record<string, unknown>
  ).webkitAudioContext;

  const harness: MockAudioHarness = {
    ctorCalls: 0,
    oscillators: [],
    gains: [],
    resumeMock: vi.fn().mockResolvedValue(undefined),
    restore: () => {
      if (originalAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).AudioContext;
      } else {
        (window as unknown as Record<string, unknown>).AudioContext =
          originalAudioContext;
      }
      if (originalWebkitAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).webkitAudioContext;
      } else {
        (window as unknown as Record<string, unknown>).webkitAudioContext =
          originalWebkitAudioContext;
      }
    },
  };

  class MockAudioContext {
    state: AudioContextState = options?.initialState ?? "running";
    currentTime = 1.25;
    destination = { mockDestination: true } as unknown as AudioDestinationNode;
    resume = harness.resumeMock;

    constructor() {
      harness.ctorCalls += 1;
    }

    createOscillator(): OscillatorNode {
      const osc: MockOscillatorRecord = {
        type: "sine",
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      harness.oscillators.push(osc);
      return osc as unknown as OscillatorNode;
    }

    createGain(): GainNode {
      const gain: MockGainRecord = {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      harness.gains.push(gain);
      return gain as unknown as GainNode;
    }
  }

  if (options?.asWebkitOnly) {
    delete (window as unknown as Record<string, unknown>).AudioContext;
    (window as unknown as Record<string, unknown>).webkitAudioContext =
      MockAudioContext;
  } else {
    (window as unknown as Record<string, unknown>).AudioContext =
      MockAudioContext;
    delete (window as unknown as Record<string, unknown>).webkitAudioContext;
  }

  return harness;
}

function SoundObserverProbe() {
  const enabled = useDeskSoundEnabled();
  return <span data-testid="sound-probe">{enabled ? "ON" : "MUTED"}</span>;
}

beforeEach(() => {
  window.localStorage.clear();
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioAllocatorCache();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearPortfolioState();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearPortfolioAllocatorCache();
  clearPlannerCatalystCache();
  clearPlannerRegimeCache();
  clearTradePlannerFxCache();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("desk-audio.ts (Opt-In Tactile Desk Audio Engine)", () => {
  it("defaults strictly to MUTED, persists toggles to localStorage, and syncs useDeskSoundEnabled via events", () => {
    const onChange = vi.fn();
    window.addEventListener(DESK_SOUND_CHANGE_EVENT, onChange);

    try {
      expect(isDeskSoundEnabled()).toBe(false);
      expect(window.localStorage.getItem(DESK_SOUND_STORAGE_KEY)).toBeNull();

      render(<SoundObserverProbe />);
      expect(screen.getByTestId("sound-probe")).toHaveTextContent("MUTED");

      act(() => {
        expect(toggleDeskSound()).toBe(true);
      });
      expect(isDeskSoundEnabled()).toBe(true);
      expect(window.localStorage.getItem(DESK_SOUND_STORAGE_KEY)).toBe("true");
      expect(screen.getByTestId("sound-probe")).toHaveTextContent("ON");
      expect(onChange).toHaveBeenCalledTimes(1);

      act(() => {
        expect(toggleDeskSound()).toBe(false);
      });
      expect(isDeskSoundEnabled()).toBe(false);
      expect(window.localStorage.getItem(DESK_SOUND_STORAGE_KEY)).toBe("false");
      expect(screen.getByTestId("sound-probe")).toHaveTextContent("MUTED");

      // Cross-tab storage event updates hook cleanly
      act(() => {
        window.localStorage.setItem(DESK_SOUND_STORAGE_KEY, "true");
        window.dispatchEvent(
          new StorageEvent("storage", { key: DESK_SOUND_STORAGE_KEY }),
        );
      });
      expect(screen.getByTestId("sound-probe")).toHaveTextContent("ON");
    } finally {
      window.removeEventListener(DESK_SOUND_CHANGE_EVENT, onChange);
    }
  });

  it("silently no-ops when muted and invokes Web Audio oscillators for tick, arm, complete, and pass when enabled", () => {
    const audio = installMockAudioContext({ initialState: "suspended" });

    try {
      // Muted by default -> zero AudioContext instantiation or oscillators
      expect(playDeskSound("tick")).toBe(false);
      expect(playDeskSound("arm")).toBe(false);
      expect(playDeskSound("complete")).toBe(false);
      expect(playDeskSound("pass")).toBe(false);
      expect(audio.ctorCalls).toBe(0);
      expect(audio.oscillators).toHaveLength(0);

      // Enable sound explicitly -> synthesize all 4 restrained cues
      setDeskSoundEnabled(true);

      // 1. "tick": 880Hz -> 640Hz, 28ms, gain 0.04
      expect(playDeskSound("tick")).toBe(true);
      expect(audio.ctorCalls).toBe(1);
      expect(audio.resumeMock).toHaveBeenCalledTimes(1);
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.25,
      );
      expect(
        audio.oscillators[0].frequency.exponentialRampToValueAtTime,
      ).toHaveBeenCalledWith(640, expect.closeTo(1.278, 5));
      expect(audio.gains[0].gain.linearRampToValueAtTime).toHaveBeenCalledWith(
        0.04,
        expect.any(Number),
      );
      expect(audio.oscillators[0].start).toHaveBeenCalledTimes(1);
      expect(audio.oscillators[0].stop).toHaveBeenCalledTimes(1);

      // 2. "arm": 660Hz -> 990Hz two-note ping, gain 0.045
      expect(playDeskSound("arm")).toBe(true);
      expect(audio.oscillators).toHaveLength(3);
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        660,
        1.25,
      );
      expect(audio.oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(
        990,
        expect.closeTo(1.28, 5),
      );

      // 3. "complete": C5 -> E5 -> G5 triad chord with master gain 0.05
      expect(playDeskSound("complete")).toBe(true);
      expect(audio.oscillators).toHaveLength(6);
      expect(audio.oscillators[3].frequency.setValueAtTime).toHaveBeenCalledWith(
        523.25,
        1.25,
      );
      expect(audio.oscillators[4].frequency.setValueAtTime).toHaveBeenCalledWith(
        659.25,
        expect.closeTo(1.272, 5),
      );
      expect(audio.oscillators[5].frequency.setValueAtTime).toHaveBeenCalledWith(
        783.99,
        expect.closeTo(1.294, 5),
      );
      expect(
        audio.gains.some((g) =>
          g.gain.setValueAtTime.mock.calls.some(([val]) => val === 0.05),
        ),
      ).toBe(true);

      // 4. "pass": 440Hz -> 360Hz, 35ms, gain 0.035
      expect(playDeskSound("pass")).toBe(true);
      expect(audio.oscillators).toHaveLength(7);
      expect(audio.oscillators[6].frequency.setValueAtTime).toHaveBeenCalledWith(
        440,
        1.25,
      );
      expect(
        audio.oscillators[6].frequency.exponentialRampToValueAtTime,
      ).toHaveBeenCalledWith(360, expect.closeTo(1.285, 5));
    } finally {
      audio.restore();
    }
  });

  it("supports webkitAudioContext fallback and gracefully no-ops without throwing when AudioContext is absent", () => {
    const webkitAudio = installMockAudioContext({ asWebkitOnly: true });
    try {
      setDeskSoundEnabled(true);
      expect(playDeskSound("tick")).toBe(true);
      expect(webkitAudio.ctorCalls).toBe(1);
      expect(webkitAudio.oscillators).toHaveLength(1);
    } finally {
      webkitAudio.restore();
    }

    // Remove both AudioContext and webkitAudioContext completely -> must NEVER throw
    const origAC = (window as unknown as Record<string, unknown>).AudioContext;
    const origWebkit = (window as unknown as Record<string, unknown>)
      .webkitAudioContext;
    delete (window as unknown as Record<string, unknown>).AudioContext;
    delete (window as unknown as Record<string, unknown>).webkitAudioContext;

    try {
      setDeskSoundEnabled(true);
      expect(() => playDeskSound("tick")).not.toThrow();
      expect(playDeskSound("tick")).toBe(false);
      expect(playDeskSound("complete")).toBe(false);
    } finally {
      if (origAC !== undefined) {
        (window as unknown as Record<string, unknown>).AudioContext = origAC;
      }
      if (origWebkit !== undefined) {
        (window as unknown as Record<string, unknown>).webkitAudioContext =
          origWebkit;
      }
    }
  });
});

describe("computeLiveMarketSessionPulse & MarketSessionPulseBar (HKT Market Pulse)", () => {
  it("computes accurate HKT market sessions across HKEX Live, HKEX Lunch, Pre-HKEX, Pre-US, US Live, and Weekend", () => {
    // 1. HKEX Morning Live: Mon 2026-06-15 10:15 HKT (02:15 UTC)
    const hkexMorning = computeLiveMarketSessionPulse(
      new Date("2026-06-15T02:15:00Z"),
    );
    expect(hkexMorning.label).toBe("HKEX LIVE");
    expect(hkexMorning.isLive).toBe(true);
    expect(hkexMorning.sessionTone).toBe("live");
    expect(hkexMorning.hktClock).toBe("10:15 HKT");
    expect(hkexMorning.detail).toContain("09:30–12:00 HKT");

    // 2. HKEX Afternoon Live: Mon 2026-06-15 14:30 HKT (06:30 UTC)
    const hkexAfternoon = computeLiveMarketSessionPulse(
      new Date("2026-06-15T06:30:00Z"),
    );
    expect(hkexAfternoon.label).toBe("HKEX LIVE");
    expect(hkexAfternoon.isLive).toBe(true);
    expect(hkexAfternoon.sessionTone).toBe("live");
    expect(hkexAfternoon.hktClock).toBe("14:30 HKT");

    // 3. HKEX Lunch: Mon 2026-06-15 12:30 HKT (04:30 UTC)
    const hkexLunch = computeLiveMarketSessionPulse(
      new Date("2026-06-15T04:30:00Z"),
    );
    expect(hkexLunch.label).toBe("HKEX Lunch · Reopens in 30m");
    expect(hkexLunch.isLive).toBe(false);
    expect(hkexLunch.sessionTone).toBe("upcoming");
    expect(hkexLunch.hktClock).toBe("12:30 HKT");

    // 4. Pre-HKEX: Mon 2026-06-15 08:15 HKT (00:15 UTC)
    const preHkex = computeLiveMarketSessionPulse(
      new Date("2026-06-15T00:15:00Z"),
    );
    expect(preHkex.label).toBe("HKEX Open in 1h 15m");
    expect(preHkex.isLive).toBe(false);
    expect(preHkex.sessionTone).toBe("upcoming");
    expect(preHkex.hktClock).toBe("08:15 HKT");

    // 5. Pre-US: Mon 2026-06-15 20:00 HKT (12:00 UTC)
    const preUs = computeLiveMarketSessionPulse(
      new Date("2026-06-15T12:00:00Z"),
    );
    expect(preUs.label).toBe("US Open in 1h 30m");
    expect(preUs.isLive).toBe(false);
    expect(preUs.sessionTone).toBe("upcoming");
    expect(preUs.hktClock).toBe("20:00 HKT");

    // 6. US Cash Live (Evening): Mon 2026-06-15 22:15 HKT (14:15 UTC)
    const usLiveEvening = computeLiveMarketSessionPulse(
      new Date("2026-06-15T14:15:00Z"),
    );
    expect(usLiveEvening.label).toBe("US Cash LIVE");
    expect(usLiveEvening.isLive).toBe(true);
    expect(usLiveEvening.sessionTone).toBe("live");
    expect(usLiveEvening.hktClock).toBe("22:15 HKT");

    // 7. US Cash Live (Overnight Tue): Tue 2026-06-16 02:00 HKT (2026-06-15T18:00:00Z)
    const usLiveOvernight = computeLiveMarketSessionPulse(
      new Date("2026-06-15T18:00:00Z"),
    );
    expect(usLiveOvernight.label).toBe("US Cash LIVE");
    expect(usLiveOvernight.isLive).toBe(true);
    expect(usLiveOvernight.sessionTone).toBe("live");

    // 8. Weekend: Sat 2026-06-13 10:00 HKT (02:00 UTC)
    const weekend = computeLiveMarketSessionPulse(
      new Date("2026-06-13T02:00:00Z"),
    );
    expect(weekend.label).toBe("Weekend Review · HKEX Mon 09:30");
    expect(weekend.isLive).toBe(false);
    expect(weekend.sessionTone).toBe("weekend");
    expect(weekend.hktClock).toBe("10:00 HKT");
  });

  it("renders breathing emerald dot ONLY when live, uses calm slate otherwise, and refreshes on 30s client interval", () => {
    const { rerender } = render(
      <MarketSessionPulseBar compact now={new Date("2026-06-15T02:15:00Z")} />,
    );

    const livePill = screen.getByTestId("live-session-pulse");
    expect(livePill).toHaveTextContent("HKEX LIVE");
    expect(livePill).toHaveAttribute("data-live", "true");
    expect(livePill).toHaveAttribute("data-session-tone", "live");
    expect(livePill).toHaveAttribute("title", expect.stringContaining("10:15 HKT"));
    const liveDot = screen.getByTestId("live-session-pulse-dot");
    expect(liveDot.innerHTML).toContain("motion-safe:animate-pulse");

    // Non-live session -> NO breathing live dot
    rerender(
      <MarketSessionPulseBar compact now={new Date("2026-06-13T02:00:00Z")} />,
    );
    expect(screen.getByTestId("live-session-pulse")).toHaveTextContent(
      "Weekend Review · HKEX Mon 09:30",
    );
    expect(screen.getByTestId("live-session-pulse")).toHaveAttribute(
      "data-live",
      "false",
    );
    expect(
      screen.queryByTestId("live-session-pulse-dot"),
    ).not.toBeInTheDocument();

    // Live 30s clock refresh when `now` prop is omitted
    cleanup();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T04:30:00Z")); // 12:30 HKT -> Reopens in 30m

    render(<MarketSessionPulseBar />);
    expect(screen.getByTestId("live-session-pulse")).toHaveTextContent(
      "HKEX Lunch · Reopens in 30m",
    );

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByTestId("live-session-pulse")).toHaveTextContent(
      "HKEX Lunch · Reopens in 29m",
    );
  });
});

describe("AppNav, MobileNav & DailyActionQueuePanel integration", () => {
  it("wires nav-sound-toggle + live-session-pulse in AppNav and mirrors them cleanly in MobileNav solid drawer", () => {
    const audio = installMockAudioContext();
    try {
      render(
        <div>
          <AppNav />
          <MobileNav />
        </div>,
      );

      // Desktop AppNav controls
      const desktopSoundBtn = screen.getByTestId("nav-sound-toggle");
      expect(desktopSoundBtn).toHaveAttribute("aria-pressed", "false");
      expect(desktopSoundBtn).toHaveAttribute(
        "aria-label",
        "Enable subtle desk audio cues",
      );

      const desktopPulse = screen.getByTestId("live-session-pulse");
      expect(desktopPulse.className).toContain("hidden");
      expect(desktopPulse.className).toContain("xl:inline-flex");

      // Turning ON plays subtle "tick" cue
      fireEvent.click(desktopSoundBtn);
      expect(desktopSoundBtn).toHaveAttribute("aria-pressed", "true");
      expect(desktopSoundBtn).toHaveAttribute(
        "aria-label",
        "Mute desk audio cues",
      );
      expect(audio.oscillators).toHaveLength(1);

      // Open MobileNav drawer -> verify mirrored sound toggle & session pulse on solid opaque surface
      fireEvent.click(
        screen.getByRole("button", { name: /open navigation menu/i }),
      );
      const drawer = document.getElementById("mobile-nav-drawer");
      expect(drawer).not.toBeNull();
      expect(drawer!.innerHTML).not.toContain("al-glass");
      expect(drawer!.innerHTML).not.toContain("backdrop-blur");

      const mobileSoundBtn = within(drawer!).getByTestId(
        "mobile-nav-sound-toggle",
      );
      expect(mobileSoundBtn).toHaveAttribute("aria-pressed", "true");
      expect(mobileSoundBtn).toHaveAttribute(
        "aria-label",
        "Mute desk audio cues",
      );
      expect(
        within(drawer!).getByTestId("live-session-pulse"),
      ).toBeInTheDocument();

      // Turning OFF from MobileNav syncs back to AppNav without playing another chime
      fireEvent.click(mobileSoundBtn);
      expect(mobileSoundBtn).toHaveAttribute("aria-pressed", "false");
      expect(desktopSoundBtn).toHaveAttribute("aria-pressed", "false");
      expect(audio.oscillators).toHaveLength(1);
    } finally {
      audio.restore();
    }
  });

  it("triggers tick chimes on step toggles, complete triad chime on 3/3 Sleep-Well completion, and adds al-celebrate-shimmer to action-queue-complete-badge", () => {
    const audio = installMockAudioContext();
    try {
      setDeskSoundEnabled(true);

      render(
        <DailyActionQueuePanel
          cards={[]}
          now={new Date("2026-06-15T13:00:00Z")}
        />,
      );

      // Step 1 -> "tick" (1 oscillator)
      fireEvent.click(screen.getByTestId("action-queue-step1-btn"));
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.25,
      );

      // Step 2 -> "tick" (1 oscillator -> 2 total)
      fireEvent.click(screen.getByTestId("action-queue-step2-btn"));
      expect(audio.oscillators).toHaveLength(2);

      // Step 3 -> reaches 3/3 -> "complete" brushed-brass triad (3 oscillators -> 5 total)
      fireEvent.click(screen.getByTestId("action-queue-step3-btn"));
      expect(audio.oscillators).toHaveLength(5);
      expect(audio.oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(
        523.25,
        1.25,
      );
      expect(audio.oscillators[3].frequency.setValueAtTime).toHaveBeenCalledWith(
        659.25,
        expect.closeTo(1.272, 5),
      );
      expect(audio.oscillators[4].frequency.setValueAtTime).toHaveBeenCalledWith(
        783.99,
        expect.closeTo(1.294, 5),
      );

      const completeBadge = screen.getByTestId("action-queue-complete-badge");
      expect(completeBadge).toHaveClass("al-celebrate-shimmer");
      expect(completeBadge).toHaveTextContent("✓ Session Complete · Sleep Well");
    } finally {
      audio.restore();
    }
  });
});

function makeAllocatorTestRow(
  ticker: string,
  price: number,
  support: number,
): AllocatorWatchlistRow {
  const card: SignalCard = {
    id: ticker === "NVDA" ? 701 : 702,
    ticker,
    run_id: `run-${ticker}`,
    agent_id: 1,
    signal: "BULLISH",
    signal_type: "equity",
    confidence: 0.85,
    conviction: 4,
    conviction_stated: true,
    one_line: `${ticker} trend intact`,
    key_catalyst: "Momentum",
    key_risk: "Support break",
    validation_score: "verified",
    supply_chain_impact: null,
    sources: null,
    numerical_claims: null,
    sector_context: null,
    created_at: "2026-06-15T08:00:00Z",
    status: "active",
    price_snapshot: [{ ticker, price, currency: "USD" }],
    technical_snapshot: [{ ticker, support, sma50: support - 4 }],
  };
  return {
    ticker,
    name: ticker,
    signal: "BULLISH",
    conviction: 4,
    confidencePct: 85,
    leadCardId: card.id,
    cards: [card],
  };
}

describe("Cycle 72 Track 72B — 1440px AppNav Width-Budget Guard & Core Surface Tactile Audio", () => {
  it("enforces compact responsive classes on UserMenu (2xl:inline email), AppNav pills, and MarketSessionPulseBar so 1440×900 never overflows", async () => {
    loadSampleHkUsPortfolio();
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <div>
          <AppNav />
          <UserMenu />
        </div>
      </QueryClientProvider>,
    );

    // UserMenu: compact circular avatar at 1280–1535px (including 1440×900) with email hidden until 2xl:inline
    const userTrigger = screen.getByTestId("user-menu-trigger");
    await waitFor(() => {
      expect(userTrigger).toHaveAttribute("title", "dev@local");
    });
    expect(userTrigger).toHaveAttribute("aria-label", "Account menu (dev@local)");
    expect(userTrigger.className).toContain("p-1");
    expect(userTrigger.className).toContain("2xl:px-2");

    const userEmail = screen.getByTestId("user-menu-email");
    expect(userEmail).toHaveTextContent("dev@local");
    expect(userEmail.className.split(/\s+/)).toContain("hidden");
    expect(userEmail.className.split(/\s+/)).toContain("2xl:inline");
    expect(userEmail.className.split(/\s+/)).not.toContain("xl:inline");

    // AppNav desktop links & Tools trigger use tight gap-1 / px-2.5 / text-[13px]
    const portfolioLink = screen.getByTestId("nav-portfolio-link");
    expect(portfolioLink.className).toContain("px-2.5");
    expect(portfolioLink.className).toContain("gap-1");
    expect(portfolioLink.className).toContain("text-[13px]");

    const toolsBtn = screen.getByRole("button", { name: /tools/i });
    expect(toolsBtn.className).toContain("px-2.5");
    expect(toolsBtn.className).toContain("gap-1");
    expect(toolsBtn.className).toContain("text-[13px]");

    // Bell & Sound buttons stay compact
    const bellBtn = screen.getByTestId("nav-alerts-bell");
    expect(bellBtn.className).toContain("px-2");
    expect(bellBtn.className).toContain("gap-1");

    const soundBtn = screen.getByTestId("nav-sound-toggle");
    expect(soundBtn.className).toContain("px-1.5");

    // Compact MarketSessionPulseBar remains visible on xl+ and ultra-trim
    const pulsePill = screen.getByTestId("live-session-pulse");
    expect(pulsePill.className).toContain("hidden");
    expect(pulsePill.className).toContain("xl:inline-flex");
    expect(pulsePill.className).toContain("px-2");
    expect(pulsePill.className).toContain("py-0.5");
    expect(pulsePill.className).toContain("text-[10px]");
    expect(pulsePill.className).toContain("gap-1");
    expect(pulsePill.className).toContain("shrink-0");
  });

  it("stays 100% silent on Arm Stop and Log Plan when desk audio is muted by default", async () => {
    const audio = installMockAudioContext();
    try {
      expect(isDeskSoundEnabled()).toBe(false);
      loadSampleHkUsPortfolio();

      render(
        <div>
          <PortfolioCopilotPanel />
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
            evidencePct={86}
            daysToEarnings={35}
          />
          <PortfolioRiskAllocator
            rows={[makeAllocatorTestRow("NVDA", 200, 190)]}
            market="us"
          />
        </div>,
      );

      await act(async () => {
        await Promise.resolve();
      });

      fireEvent.click(screen.getByTestId("portfolio-arm-stop-NVDA"));
      fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
      fireEvent.click(screen.getByTestId("planner-log-journal-btn"));
      fireEvent.click(screen.getByTestId("buy-check-arm-trap-btn"));
      fireEvent.click(screen.getByTestId("buy-check-log-plan-btn"));
      fireEvent.click(screen.getByTestId("allocator-log-journal-btn"));

      expect(audio.ctorCalls).toBe(0);
      expect(audio.oscillators).toHaveLength(0);
    } finally {
      audio.restore();
    }
  });

  it("fires distinct arm (660/990Hz), complete (C-E-G triad), and tick (880Hz) cues across PortfolioCopilotPanel, TradeDisciplinePlanner, BuyRealityCheckModal, and PortfolioRiskAllocator when enabled", async () => {
    const api = await import("@/lib/api");
    vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
      as_of: "2026-06-15T00:00:00Z",
      items: [
        {
          ticker: "NVDA",
          earnings_date: "2026-06-20",
          days_to_earnings: 5,
          is_earnings_estimate: false,
          eps_estimate_avg: 1.05,
          eps_estimate_low: 0.98,
          eps_estimate_high: 1.12,
          revenue_estimate_avg: null,
          ex_dividend_date: null,
          dividend_date: null,
          days_to_dividend: null,
          event_risk_level: "imminent",
        },
      ],
    });

    const audio = installMockAudioContext();
    try {
      setDeskSoundEnabled(true);

      // 1. PortfolioCopilotPanel: Load Sample (complete) -> Currency toggle (tick) -> Arm Stop (arm)
      const view1 = render(<PortfolioCopilotPanel />);

      fireEvent.click(screen.getByTestId("portfolio-load-sample-btn"));
      expect(audio.oscillators).toHaveLength(3);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        523.25,
        1.25,
      );

      fireEvent.click(screen.getByTestId("portfolio-currency-toggle"));
      expect(audio.oscillators).toHaveLength(4);
      expect(audio.oscillators[3].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.25,
      );

      fireEvent.click(screen.getByTestId("portfolio-arm-stop-NVDA"));
      expect(audio.oscillators).toHaveLength(6);
      expect(audio.oscillators[4].frequency.setValueAtTime).toHaveBeenCalledWith(
        660,
        1.25,
      );
      expect(audio.oscillators[5].frequency.setValueAtTime).toHaveBeenCalledWith(
        990,
        expect.closeTo(1.28, 5),
      );
      view1.unmount();

      // 2. TradeDisciplinePlanner: Risk % (tick) -> Anchor (tick) -> Arm Level Alerts (arm) -> Arm All 1R-3R (arm) -> Log Plan (complete)
      const view2 = render(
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
        />,
      );
      await act(async () => {
        await Promise.resolve();
      });
      clearAllLevelAlerts();
      const countBeforePlanner = audio.oscillators.length;

      const riskGroup = screen.getByRole("group", { name: /max risk per trade/i });
      fireEvent.click(within(riskGroup).getByRole("button", { name: /2\.0%/i }));
      expect(audio.oscillators).toHaveLength(countBeforePlanner + 1);
      expect(
        audio.oscillators[countBeforePlanner].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(880, 1.25);

      const anchorGroup = screen.getByRole("group", { name: /entry anchor/i });
      fireEvent.click(within(anchorGroup).getByRole("button", { name: "20d SMA" }));
      expect(audio.oscillators).toHaveLength(countBeforePlanner + 2);

      fireEvent.click(screen.getByTestId("trade-planner-arm-alerts-btn"));
      expect(audio.oscillators).toHaveLength(countBeforePlanner + 4);
      expect(
        audio.oscillators[countBeforePlanner + 2].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(660, 1.25);

      fireEvent.click(screen.getByTestId("planner-r-ladder-arm-all-btn"));
      expect(audio.oscillators).toHaveLength(countBeforePlanner + 6);
      expect(
        audio.oscillators[countBeforePlanner + 4].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(660, 1.25);

      fireEvent.click(screen.getByTestId("planner-log-journal-btn"));
      expect(audio.oscillators).toHaveLength(countBeforePlanner + 9);
      expect(
        audio.oscillators[countBeforePlanner + 6].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(523.25, 1.25);
      view2.unmount();

      // 3. BuyRealityCheckModal: Set Pullback Alert (arm) -> Log Plan (complete)
      clearAllLevelAlerts();
      const countBeforeModal = audio.oscillators.length;
      const view3 = render(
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
          evidencePct={86}
          daysToEarnings={35}
        />,
      );

      fireEvent.click(screen.getByTestId("buy-check-arm-trap-btn"));
      expect(audio.oscillators).toHaveLength(countBeforeModal + 2);
      expect(
        audio.oscillators[countBeforeModal].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(660, 1.25);

      fireEvent.click(screen.getByTestId("buy-check-log-plan-btn"));
      expect(audio.oscillators).toHaveLength(countBeforeModal + 5);
      expect(
        audio.oscillators[countBeforeModal + 2].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(523.25, 1.25);
      view3.unmount();

      // 4. PortfolioRiskAllocator: Skip Earnings <=14d (tick) -> Log Sized Plans (complete)
      const countBeforeAllocator = audio.oscillators.length;
      render(
        <PortfolioRiskAllocator
          rows={[
            makeAllocatorTestRow("NVDA", 200, 190),
            makeAllocatorTestRow("MSFT", 450, 425),
          ]}
          market="us"
        />,
      );

      const skipBtn = await screen.findByTestId("allocator-skip-earnings-btn");
      fireEvent.click(skipBtn);
      expect(audio.oscillators).toHaveLength(countBeforeAllocator + 1);
      expect(
        audio.oscillators[countBeforeAllocator].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(880, 1.25);

      fireEvent.click(screen.getByTestId("allocator-log-journal-btn"));
      expect(audio.oscillators).toHaveLength(countBeforeAllocator + 4);
      expect(
        audio.oscillators[countBeforeAllocator + 1].frequency.setValueAtTime,
      ).toHaveBeenCalledWith(523.25, 1.25);
    } finally {
      audio.restore();
    }
  });
});

describe("Cycle 98 Track 98A — computeDualMarketDeskSchedule & Interactive Desk Session Clock Popover", () => {
  it("computes deterministic HKT + US ET (EDT/EST) dual-market sessions and office-worker rituals across live, lunch, US cash, and weekend windows", () => {
    // 1. HKEX Morning Live: Mon 2026-06-15 10:15 HKT (02:15 UTC = Sun 22:15 EDT)
    const hkexMorning = computeDualMarketDeskSchedule(
      new Date("2026-06-15T02:15:00Z"),
    );
    expect(hkexMorning.hktClock).toBe("10:15 HKT");
    expect(hkexMorning.usEtClock).toBe("22:15 EDT");
    expect(hkexMorning.hkexSession).toMatchObject({
      status: "live",
      badge: "LIVE",
      windows: "09:30–12:00 · 13:00–16:00 HKT",
    });
    expect(hkexMorning.hkexSession.detail).toContain("1h 45m");
    expect(hkexMorning.usSession).toMatchObject({
      status: "weekend",
      badge: "CLOSED",
      windows: "09:30–16:00 ET",
    });
    expect(hkexMorning.nextRitual).toMatchObject({
      id: "lunch",
      windowHkt: "12:15 HKT",
      href: "/portfolio",
    });

    // 2. HKEX Midday Lunch Recess: Mon 2026-06-15 12:30 HKT (04:30 UTC = Mon 00:30 EDT)
    const hkexLunch = computeDualMarketDeskSchedule(
      new Date("2026-06-15T04:30:00Z"),
    );
    expect(hkexLunch.hktClock).toBe("12:30 HKT");
    expect(hkexLunch.usEtClock).toBe("00:30 EDT");
    expect(hkexLunch.hkexSession).toMatchObject({
      status: "lunch",
      badge: "LUNCH",
      windows: "09:30–12:00 · 13:00–16:00 HKT",
    });
    expect(hkexLunch.hkexSession.detail).toContain("30m");
    expect(hkexLunch.usSession.status).toBe("closed");
    expect(hkexLunch.nextRitual).toMatchObject({
      id: "us-open",
      windowHkt: "21:00 HKT",
      href: "/",
    });

    // 3. Pre-HKEX Commute Window: Mon 2026-06-15 08:15 HKT (00:15 UTC)
    const preHkex = computeDualMarketDeskSchedule(
      new Date("2026-06-15T00:15:00Z"),
    );
    expect(preHkex.hkexSession).toMatchObject({
      status: "pre",
      badge: "PRE-OPEN",
    });
    expect(preHkex.nextRitual).toMatchObject({
      id: "pre-open",
      windowHkt: "08:15 HKT",
      href: "/",
    });

    // 4. US Cash Live (Summer EDT): Mon 2026-06-15 22:15 HKT (14:15 UTC = Mon 10:15 EDT)
    const usCashSummer = computeDualMarketDeskSchedule(
      new Date("2026-06-15T14:15:00Z"),
    );
    expect(usCashSummer.hktClock).toBe("22:15 HKT");
    expect(usCashSummer.usEtClock).toBe("10:15 EDT");
    expect(usCashSummer.hkexSession).toMatchObject({
      status: "closed",
      badge: "CLOSED",
    });
    expect(usCashSummer.usSession).toMatchObject({
      status: "live",
      badge: "LIVE",
      windows: "09:30–16:00 ET",
    });
    expect(usCashSummer.usSession.detail).toContain("5h 45m");
    expect(usCashSummer.nextRitual).toMatchObject({
      id: "pre-open",
      windowHkt: "Tomorrow 08:15 HKT",
      href: "/",
    });

    // 5. US Cash Live (Winter EST): Mon 2026-12-14 23:00 HKT (15:00 UTC = Mon 10:00 EST)
    const usCashWinter = computeDualMarketDeskSchedule(
      new Date("2026-12-14T15:00:00Z"),
    );
    expect(usCashWinter.hktClock).toBe("23:00 HKT");
    expect(usCashWinter.usEtClock).toBe("10:00 EST");
    expect(usCashWinter.usSession).toMatchObject({
      status: "live",
      badge: "LIVE",
    });

    // 6. US Pre-Market & After-Hours transitions
    const usPreMarket = computeDualMarketDeskSchedule(
      new Date("2026-06-15T12:00:00Z"), // 20:00 HKT = 08:00 EDT
    );
    expect(usPreMarket.usSession).toMatchObject({
      status: "pre",
      badge: "PRE-OPEN",
    });
    expect(usPreMarket.nextRitual.id).toBe("us-open");

    const usAfterHours = computeDualMarketDeskSchedule(
      new Date("2026-06-15T21:30:00Z"), // Tue 05:30 HKT = Mon 17:30 EDT
    );
    expect(usAfterHours.usSession).toMatchObject({
      status: "after",
      badge: "AFTER-HRS",
    });
    expect(usAfterHours.nextRitual.id).toBe("pre-open");

    // 7. Weekend: Sun 2026-06-14 15:00 HKT (07:00 UTC = Sun 03:00 EDT)
    const weekend = computeDualMarketDeskSchedule(
      new Date("2026-06-14T07:00:00Z"),
    );
    expect(weekend.hktClock).toBe("15:00 HKT");
    expect(weekend.usEtClock).toBe("03:00 EDT");
    expect(weekend.hkexSession).toMatchObject({
      status: "weekend",
      badge: "CLOSED",
    });
    expect(weekend.usSession).toMatchObject({
      status: "weekend",
      badge: "CLOSED",
    });
    expect(weekend.nextRitual).toMatchObject({
      id: "pre-open",
      windowHkt: "Mon 08:15 HKT",
      href: "/",
    });
  });

  it("opens a portaled 100% solid opaque dual-market clock popover on click, plays tactile tick when enabled, renders dual clocks & ritual card, and closes via Escape, close button, outside click, and quick-jump links", () => {
    const audio = installMockAudioContext();
    try {
      setDeskSoundEnabled(true);

      render(
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />,
      );

      const trigger = screen.getByTestId("live-session-pulse");
      expect(trigger.tagName).toBe("BUTTON");
      expect(trigger).toHaveAttribute("type", "button");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
      expect(trigger).toHaveAttribute("aria-controls");
      expect(trigger.className).toContain("max-w-[136px]");
      expect(trigger.className).toContain("xl:min-w-max");
      expect(trigger.className).toContain("xl:max-w-none");
      expect(trigger.className).toContain("2xl:max-w-[215px]");
      expect(trigger.className).toContain("shrink-0");
      const labelSpan = trigger.lastElementChild;
      expect(labelSpan?.tagName).toBe("SPAN");
      expect(labelSpan?.className).toContain("xl:shrink-0");
      expect(labelSpan?.className).toContain("xl:overflow-visible");
      expect(labelSpan?.className).toContain("xl:text-clip");
      expect(
        screen.queryByTestId("session-clock-popover"),
      ).not.toBeInTheDocument();

      // Open popover -> plays subtle "tick" cue & renders portaled dialog inside document.body
      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.25,
      );

      const popover = screen.getByTestId("session-clock-popover");
      expect(popover.parentElement).toBe(document.body);
      expect(popover).toHaveAttribute("role", "dialog");
      expect(popover).toHaveAttribute(
        "aria-label",
        "HKEX and US market desk clock",
      );
      expect(popover.id).toBe(trigger.getAttribute("aria-controls"));

      // Solid museum-editorial surface guard: zero .al-glass & zero backdrop-blur
      expect(popover.className).toContain("bg-white");
      expect(popover.className).toContain("dark:bg-[#161e2e]");
      expect(popover.className).toContain("z-[90]");
      expect(popover.outerHTML).not.toContain("al-glass");
      expect(popover.outerHTML).not.toContain("backdrop-blur");

      // Dual clocks row
      const dualClocks = within(popover).getByTestId(
        "session-clock-dual-clocks",
      );
      expect(dualClocks).toHaveTextContent("10:15 HKT");
      expect(dualClocks).toHaveTextContent("22:15 EDT");

      // Exchange status rows
      const hkexRow = within(popover).getByTestId("session-clock-hkex-row");
      expect(hkexRow).toHaveAttribute("data-status", "live");
      expect(hkexRow).toHaveTextContent("HKEX (Cash)");
      expect(hkexRow).toHaveTextContent("LIVE");
      expect(hkexRow).toHaveTextContent("09:30–12:00 · 13:00–16:00 HKT");

      const usRow = within(popover).getByTestId("session-clock-us-row");
      expect(usRow).toHaveAttribute("data-status", "weekend");
      expect(usRow).toHaveTextContent("NYSE / NASDAQ");
      expect(usRow).toHaveTextContent("CLOSED");
      expect(usRow).toHaveTextContent("09:30–16:00 ET");

      // Next office-worker ritual card with explicit high-contrast brushed-gold styling
      const ritualCard = within(popover).getByTestId(
        "session-clock-next-ritual",
      );
      expect(ritualCard).toHaveAttribute("data-ritual-id", "lunch");
      expect(ritualCard).toHaveTextContent("12:15 HKT");
      expect(ritualCard).toHaveTextContent("HKEX Lunch Rebalance & Stop Check");
      expect(ritualCard.className).toContain("bg-[#fef9eb]");
      expect(ritualCard.className).toContain("text-[#7c5a00]");
      expect(ritualCard.className).toContain("dark:bg-[#241d0c]");
      expect(ritualCard.className).toContain("dark:text-[#f5d57a]");

      // Footer quick-jump links
      const queueLink = within(popover).getByRole("link", {
        name: /Daily Queue/i,
      });
      const portfolioLink = within(popover).getByRole("link", {
        name: /Portfolio Co-Pilot/i,
      });
      expect(queueLink).toHaveAttribute("href", "/");
      expect(portfolioLink).toHaveAttribute("href", "/portfolio");

      // 1. Escape closes popover and returns focus to trigger
      fireEvent.keyDown(document, { key: "Escape" });
      expect(
        screen.queryByTestId("session-clock-popover"),
      ).not.toBeInTheDocument();
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(document.activeElement).toBe(trigger);

      // 2. Close button closes popover
      fireEvent.click(trigger);
      expect(screen.getByTestId("session-clock-popover")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("session-clock-close-btn"));
      expect(
        screen.queryByTestId("session-clock-popover"),
      ).not.toBeInTheDocument();

      // 3. Outside pointerdown / mousedown closes popover
      fireEvent.click(trigger);
      expect(screen.getByTestId("session-clock-popover")).toBeInTheDocument();
      fireEvent.mouseDown(document.body);
      expect(
        screen.queryByTestId("session-clock-popover"),
      ).not.toBeInTheDocument();

      // 4. Clicking a footer quick-jump link closes popover
      fireEvent.click(trigger);
      const jumpPortfolio = screen.getByRole("link", {
        name: /Portfolio Co-Pilot/i,
      });
      fireEvent.click(jumpPortfolio);
      expect(
        screen.queryByTestId("session-clock-popover"),
      ).not.toBeInTheDocument();
    } finally {
      audio.restore();
    }
  });

  it("contains zero legacy .al-glass or backdrop-blur rules in MarketSessionPulseBar.tsx source", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/MarketSessionPulseBar.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toContain("backdrop-blur");
  });
});

describe("Cycle 117 Track 117C — Global Ritual Check-In & Copy Desk Schedule Popover", () => {
  it("marks today complete in discipline-streak-store via session-popover-checkin-btn, plays complete triad, and transitions live to session-popover-checkin-done with zero duplicate checkmark", () => {
    const audio = installMockAudioContext();
    try {
      setDeskSoundEnabled(true);

      render(
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />,
      );

      // Open popover (plays 1 "tick" oscillator)
      fireEvent.click(screen.getByTestId("live-session-pulse"));
      expect(audio.oscillators).toHaveLength(1);

      const popover = screen.getByTestId("session-clock-popover");
      const checkInBtn = within(popover).getByTestId(
        "session-popover-checkin-btn",
      );
      expect(checkInBtn).toHaveTextContent("Check In Today's Ritual");
      expect(checkInBtn.className).toContain("border-[var(--al-gold)]");
      expect(checkInBtn.className).toContain("bg-white");
      expect(checkInBtn.className).toContain("text-[#7c5a00]");
      expect(checkInBtn.className).toContain("dark:bg-[#161e2e]");
      expect(checkInBtn.className).toContain("dark:text-[#f5d57a]");
      expect(
        within(popover).queryByTestId("session-popover-checkin-done"),
      ).not.toBeInTheDocument();

      // Click Check In -> persists today (2026-06-15 HKT), plays "complete" C5-E5-G5 triad, transitions live
      fireEvent.click(checkInBtn);

      const history = getDisciplineHistory();
      expect(history["2026-06-15"]).toMatchObject({
        stepsDone: 3,
        completed: true,
      });

      expect(audio.oscillators).toHaveLength(4);
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        523.25,
        1.25,
      );
      expect(audio.oscillators[2].frequency.setValueAtTime).toHaveBeenCalledWith(
        659.25,
        expect.closeTo(1.272, 5),
      );
      expect(audio.oscillators[3].frequency.setValueAtTime).toHaveBeenCalledWith(
        783.99,
        expect.closeTo(1.294, 5),
      );

      expect(
        within(popover).queryByTestId("session-popover-checkin-btn"),
      ).not.toBeInTheDocument();
      const donePill = within(popover).getByTestId(
        "session-popover-checkin-done",
      );
      expect(donePill).toHaveTextContent("Today's Ritual Complete · 1d streak");
      expect(donePill.textContent).not.toContain("✓");
      expect(donePill.querySelector("svg")).not.toBeNull();
    } finally {
      audio.restore();
    }
  });

  it("renders session-popover-checkin-done immediately for a pre-completed streak without showing the check-in button", () => {
    recordDailyDisciplineProgress("2026-06-13", 3);
    recordDailyDisciplineProgress("2026-06-14", 3);
    recordDailyDisciplineProgress("2026-06-15", 3);

    render(
      <MarketSessionPulseBar compact now={new Date("2026-06-15T02:15:00Z")} />,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");

    expect(
      within(popover).queryByTestId("session-popover-checkin-btn"),
    ).not.toBeInTheDocument();

    const donePill = within(popover).getByTestId("session-popover-checkin-done");
    expect(donePill).toHaveTextContent("Today's Ritual Complete · 3d streak");
    expect(donePill.textContent).not.toContain("✓");
    expect(donePill.querySelector("svg")).not.toBeNull();
  });

  it("extends an active multi-day streak live on check-in using the deterministic now prop HKT date", () => {
    recordDailyDisciplineProgress("2026-06-12", 3);
    recordDailyDisciplineProgress("2026-06-13", 3);
    recordDailyDisciplineProgress("2026-06-14", 3);

    render(
      <MarketSessionPulseBar compact now={new Date("2026-06-15T14:15:00Z")} />,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");

    const checkInBtn = within(popover).getByTestId(
      "session-popover-checkin-btn",
    );
    fireEvent.click(checkInBtn);

    const donePill = within(popover).getByTestId("session-popover-checkin-done");
    expect(donePill).toHaveTextContent("Today's Ritual Complete · 4d streak");
    expect(donePill.textContent).not.toContain("✓");
    expect(getDisciplineHistory()["2026-06-15"]?.completed).toBe(true);
  });

  it("formats deterministic dual-market schedule Markdown via buildDualMarketScheduleMarkdown", () => {
    const hkexMorning = computeDualMarketDeskSchedule(
      new Date("2026-06-15T02:15:00Z"),
    );
    const md = buildDualMarketScheduleMarkdown(hkexMorning);

    expect(md).toContain("# MarketPulse Dual-Market Desk Schedule");
    expect(md).toContain(
      `Hong Kong: ${hkexMorning.hktClock} · New York: ${hkexMorning.usEtClock}`,
    );
    expect(md).toContain(
      `${hkexMorning.hkexSession.badge} (${hkexMorning.hkexSession.windows}) — ${hkexMorning.hkexSession.detail}`,
    );
    expect(md).toContain(
      `${hkexMorning.usSession.badge} (${hkexMorning.usSession.windows}) — ${hkexMorning.usSession.detail}`,
    );
    expect(md).toContain(
      `${hkexMorning.nextRitual.windowHkt} · ${hkexMorning.nextRitual.title} — ${hkexMorning.nextRitual.detail}`,
    );

    // Also verify US Cash Live evening schedule formatting
    const usEvening = computeDualMarketDeskSchedule(
      new Date("2026-06-15T14:15:00Z"),
    );
    const usMd = buildDualMarketScheduleMarkdown(usEvening);
    expect(usMd).toContain("Hong Kong: 22:15 HKT · New York: 10:15 EDT");
    expect(usMd).toContain("LIVE (09:30–16:00 ET)");
    expect(usMd).toContain("Tomorrow 08:15 HKT · Pre-HKEX Commute Check");
  });

  it("copies dual-market schedule Markdown via session-popover-copy-btn, renders single-icon Copied with zero duplicate checkmark, plays tick, and resets after 1800ms", async () => {
    const audio = installMockAudioContext();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    vi.useFakeTimers();
    try {
      setDeskSoundEnabled(true);
      const fixedNow = new Date("2026-06-15T02:15:00Z");

      render(<MarketSessionPulseBar compact now={fixedNow} />);

      fireEvent.click(screen.getByTestId("live-session-pulse"));
      expect(audio.oscillators).toHaveLength(1);

      const copyBtn = screen.getByTestId("session-popover-copy-btn");
      expect(copyBtn).toHaveAttribute(
        "aria-label",
        "Copy dual-market desk schedule",
      );
      expect(copyBtn).toHaveTextContent("Copy");

      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });

      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copySpy).toHaveBeenCalledWith(
        buildDualMarketScheduleMarkdown(
          computeDualMarketDeskSchedule(fixedNow),
        ),
      );
      expect(audio.oscillators).toHaveLength(2);
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.25,
      );

      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("✓");
      expect(copyBtn.querySelector("svg")).not.toBeNull();

      // Still "Copied" right before 1800ms
      act(() => {
        vi.advanceTimersByTime(1750);
      });
      expect(copyBtn).toHaveTextContent("Copied");

      // Resets cleanly back to "Copy" past 1800ms
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(copyBtn).toHaveTextContent("Copy");
    } finally {
      vi.useRealTimers();
      copySpy.mockRestore();
      audio.restore();
    }
  });

  it("cleans up pending 1800ms copy timeout via window.clearTimeout on unmount and avoids false confirmation on clipboard failure", async () => {
    const audio = installMockAudioContext();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    try {
      setDeskSoundEnabled(true);

      const { unmount } = render(
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />,
      );

      fireEvent.click(screen.getByTestId("live-session-pulse"));
      const oscCountAfterOpen = audio.oscillators.length;
      const copyBtn = screen.getByTestId("session-popover-copy-btn");

      // 1. Clipboard failure -> stays "Copy", plays no tick, schedules no timeout
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copyBtn).toHaveTextContent("Copy");
      expect(audio.oscillators).toHaveLength(oscCountAfterOpen);

      // 2. Clipboard success -> flips to "Copied", schedules 1800ms timer; unmount clears it
      await act(async () => {
        fireEvent.click(copyBtn);
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(2);
      expect(copyBtn).toHaveTextContent("Copied");
      expect(audio.oscillators).toHaveLength(oscCountAfterOpen + 1);

      clearTimeoutSpy.mockClear();
      unmount();
      expect(clearTimeoutSpy).toHaveBeenCalled();

      act(() => {
        vi.advanceTimersByTime(2500);
      });
    } finally {
      clearTimeoutSpy.mockRestore();
      vi.useRealTimers();
      copySpy.mockRestore();
      audio.restore();
    }
  });

  it("enforces zero .al-glass tokens and preserves mobile 390x844 popover width clamp across pending and completed check-in states", () => {
    render(<MarketSessionPulseBar now={new Date("2026-06-15T02:15:00Z")} />);

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");

    expect(popover.className).toContain("z-[90]");
    expect(popover.className).toContain("w-[320px]");
    expect(popover.className).toContain("max-w-[calc(100vw-24px)]");
    expect(popover.outerHTML).not.toMatch(/\bal-glass\b/);
    expect(popover.outerHTML).not.toContain("backdrop-blur");

    // Transition to completed state and re-verify zero glass tokens
    fireEvent.click(within(popover).getByTestId("session-popover-checkin-btn"));
    expect(
      within(popover).getByTestId("session-popover-checkin-done"),
    ).toBeInTheDocument();
    expect(popover.outerHTML).not.toMatch(/\bal-glass\b/);
    expect(popover.outerHTML).not.toContain("backdrop-blur");
  });
});

function ActiveMarketProbe() {
  const { market } = useMarket();
  return <span data-testid="active-market-probe">{market}</span>;
}

describe("Cycle 141 Track 141A — Dual-Market Session Countdowns & 1-Click Workspace Switcher", () => {
  it("computes deterministic HKEX countdowns across pre-open, morning open, lunch break, and afternoon close", () => {
    // Pre-open > 60m: Mon 2026-06-15 08:15 HKT (00:15 UTC)
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T00:15:00Z"))
        .hkexCountdown,
    ).toBe("Opens in 1h 15m");

    // Pre-open < 60m: Mon 2026-06-15 09:05 HKT (01:05 UTC)
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T01:05:00Z"))
        .hkexCountdown,
    ).toBe("Opens in 25m");

    // Morning cash > 60m to lunch: Mon 2026-06-15 10:15 HKT (02:15 UTC)
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T02:15:00Z"))
        .hkexCountdown,
    ).toBe("Lunch in 1h 45m");

    // Morning cash < 60m to lunch: Mon 2026-06-15 11:20 HKT (03:20 UTC)
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T03:20:00Z"))
        .hkexCountdown,
    ).toBe("Lunch in 40m");

    // Midday lunch break boundary (12:00 HKT) & mid-lunch (12:30 HKT)
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T04:00:00Z"))
        .hkexCountdown,
    ).toBe("Resumes in 60m");
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T04:30:00Z"))
        .hkexCountdown,
    ).toBe("Resumes in 30m");

    // Afternoon cash > 60m & < 60m to close
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T06:30:00Z"))
        .hkexCountdown,
    ).toBe("Closes in 1h 30m");
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T07:25:00Z"))
        .hkexCountdown,
    ).toBe("Closes in 35m");
  });

  it("computes deterministic HKEX post-close (Mon–Thu vs Friday) and weekend countdowns", () => {
    // Mon 16:00 HKT -> Next open 09:30 HKT
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T08:00:00Z"))
        .hkexCountdown,
    ).toBe("Next open 09:30 HKT");

    // Thu 19:30 HKT -> Next open 09:30 HKT
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-18T11:30:00Z"))
        .hkexCountdown,
    ).toBe("Next open 09:30 HKT");

    // Fri 16:00 HKT -> Opens Mon 09:30 HKT
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-19T08:00:00Z"))
        .hkexCountdown,
    ).toBe("Opens Mon 09:30 HKT");

    // Sat & Sun HKT -> Opens Mon 09:30 HKT
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-13T02:00:00Z"))
        .hkexCountdown,
    ).toBe("Opens Mon 09:30 HKT");
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-14T07:00:00Z"))
        .hkexCountdown,
    ).toBe("Opens Mon 09:30 HKT");
  });

  it("computes deterministic US ET countdowns across pre-market, cash open (EDT & EST), Mon–Thu post-close, Friday close, and weekend", () => {
    // Pre-market > 60m & < 60m: Mon 08:00 EDT & 09:00 EDT
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T12:00:00Z"))
        .usCountdown,
    ).toBe("Cash open in 1h 30m");
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T13:00:00Z"))
        .usCountdown,
    ).toBe("Cash open in 30m");

    // Cash open EDT (> 60m & < 60m) and EST winter
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T14:15:00Z"))
        .usCountdown,
    ).toBe("Closes in 5h 45m");
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-15T19:20:00Z"))
        .usCountdown,
    ).toBe("Closes in 40m");
    expect(
      computeMarketSessionCountdowns(new Date("2026-12-14T15:00:00Z"))
        .usCountdown,
    ).toBe("Closes in 6h");

    // Mon–Thu post-close vs Friday post-close
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-18T21:00:00Z"))
        .usCountdown,
    ).toBe("Next open 09:30 ET");
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-19T20:00:00Z"))
        .usCountdown,
    ).toBe("Opens Mon 09:30 ET");

    // Weekend Sat & Sun ET
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-13T16:00:00Z"))
        .usCountdown,
    ).toBe("Opens Mon 09:30 ET");
    expect(
      computeMarketSessionCountdowns(new Date("2026-06-14T14:00:00Z"))
        .usCountdown,
    ).toBe("Opens Mon 09:30 ET");
  });

  it("renders session-pulse-hkex-countdown and session-pulse-us-countdown pills cleanly inside their respective popover session cards", () => {
    const { rerender } = render(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T02:15:00Z")}
        />
      </MarketProvider>,
    );

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");

    const hkexRow = within(popover).getByTestId("session-clock-hkex-row");
    const usRow = within(popover).getByTestId("session-clock-us-row");

    expect(
      within(hkexRow).getByTestId("session-pulse-hkex-countdown"),
    ).toHaveTextContent("Lunch in 1h 45m");
    expect(
      within(usRow).getByTestId("session-pulse-us-countdown"),
    ).toHaveTextContent("Opens Mon 09:30 ET");

    // Advance to US cash live evening (22:15 HKT / 10:15 EDT)
    rerender(
      <MarketProvider>
        <MarketSessionPulseBar
          compact
          now={new Date("2026-06-15T14:15:00Z")}
        />
      </MarketProvider>,
    );

    expect(
      within(hkexRow).getByTestId("session-pulse-hkex-countdown"),
    ).toHaveTextContent("Next open 09:30 HKT");
    expect(
      within(usRow).getByTestId("session-pulse-us-countdown"),
    ).toHaveTextContent("Closes in 5h 45m");
  });

  it("switches MarketProvider live from us to hk via session-pulse-switch-hk, applies brushed-gold Active Desk styling, fires tick chime, and closes popover", () => {
    const audio = installMockAudioContext();
    try {
      setDeskSoundEnabled(true);

      render(
        <MarketProvider>
          <ActiveMarketProbe />
          <MarketSessionPulseBar
            compact
            now={new Date("2026-06-15T02:15:00Z")}
          />
        </MarketProvider>,
      );

      expect(screen.getByTestId("active-market-probe")).toHaveTextContent("us");

      // Open popover (plays 1 "tick" oscillator)
      fireEvent.click(screen.getByTestId("live-session-pulse"));
      expect(audio.oscillators).toHaveLength(1);

      const popover = screen.getByTestId("session-clock-popover");
      const usBtn = within(popover).getByTestId("session-pulse-switch-us");
      const hkBtn = within(popover).getByTestId("session-pulse-switch-hk");

      // US starts active with brushed-gold Active Desk badge
      expect(usBtn).toHaveAttribute("aria-pressed", "true");
      expect(usBtn).toHaveTextContent("Active Desk");
      expect(usBtn.className).toContain("border-[var(--al-gold)]");
      expect(usBtn.className).toContain("bg-[#fef9eb]");
      expect(usBtn.className).toContain("text-[#7c5a00]");
      expect(usBtn.className).toContain("dark:bg-[#241d0c]");
      expect(usBtn.className).toContain("dark:text-[#f5d57a]");
      expect(usBtn.textContent).not.toContain("✓");

      // HK starts inactive with clickable Switch -> pill
      expect(hkBtn).toHaveAttribute("aria-pressed", "false");
      expect(hkBtn).toHaveTextContent("Switch →");

      // 1-click switch to HK -> updates MarketProvider + localStorage, fires tick, closes popover
      fireEvent.click(hkBtn);

      expect(screen.getByTestId("active-market-probe")).toHaveTextContent("hk");
      expect(window.localStorage.getItem("marketpulse-market")).toBe("hk");
      expect(
        screen.queryByTestId("session-clock-popover"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(2);
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.25,
      );

      // Reopen popover -> HK now carries brushed-gold Active Desk badge, US flips to Switch ->
      fireEvent.click(screen.getByTestId("live-session-pulse"));
      const reopened = screen.getByTestId("session-clock-popover");
      const hkBtnAfter = within(reopened).getByTestId("session-pulse-switch-hk");
      const usBtnAfter = within(reopened).getByTestId("session-pulse-switch-us");

      expect(hkBtnAfter).toHaveAttribute("aria-pressed", "true");
      expect(hkBtnAfter).toHaveTextContent("Active Desk");
      expect(hkBtnAfter.className).toContain("border-[var(--al-gold)]");
      expect(hkBtnAfter.className).toContain("bg-[#fef9eb]");
      expect(hkBtnAfter.className).toContain("text-[#7c5a00]");
      expect(hkBtnAfter.className).toContain("dark:bg-[#241d0c]");
      expect(hkBtnAfter.className).toContain("dark:text-[#f5d57a]");
      expect(usBtnAfter).toHaveAttribute("aria-pressed", "false");
      expect(usBtnAfter).toHaveTextContent("Switch →");
    } finally {
      audio.restore();
    }
  });

  it("switches MarketProvider live from hydrated hk back to us via session-pulse-switch-us, fires tick chime, and closes popover", async () => {
    const audio = installMockAudioContext();
    try {
      window.localStorage.setItem("marketpulse-market", "hk");
      setDeskSoundEnabled(true);

      render(
        <MarketProvider>
          <ActiveMarketProbe />
          <MarketSessionPulseBar
            compact
            now={new Date("2026-06-15T14:15:00Z")}
          />
        </MarketProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId("active-market-probe")).toHaveTextContent(
          "hk",
        );
      });

      fireEvent.click(screen.getByTestId("live-session-pulse"));
      expect(audio.oscillators).toHaveLength(1);

      const popover = screen.getByTestId("session-clock-popover");
      const hkBtn = within(popover).getByTestId("session-pulse-switch-hk");
      const usBtn = within(popover).getByTestId("session-pulse-switch-us");

      expect(hkBtn).toHaveAttribute("aria-pressed", "true");
      expect(hkBtn).toHaveTextContent("Active Desk");
      expect(usBtn).toHaveAttribute("aria-pressed", "false");
      expect(usBtn).toHaveTextContent("Switch →");

      fireEvent.click(usBtn);

      expect(screen.getByTestId("active-market-probe")).toHaveTextContent("us");
      expect(window.localStorage.getItem("marketpulse-market")).toBe("us");
      expect(
        screen.queryByTestId("session-clock-popover"),
      ).not.toBeInTheDocument();
      expect(audio.oscillators).toHaveLength(2);
      expect(audio.oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.25,
      );
    } finally {
      audio.restore();
    }
  });

  it("treats clicking the already-active Active Desk pill as a clean no-op without closing the popover or playing an extra chime", () => {
    const audio = installMockAudioContext();
    try {
      setDeskSoundEnabled(true);

      render(
        <MarketProvider>
          <ActiveMarketProbe />
          <MarketSessionPulseBar
            compact
            now={new Date("2026-06-15T02:15:00Z")}
          />
        </MarketProvider>,
      );

      fireEvent.click(screen.getByTestId("live-session-pulse"));
      expect(audio.oscillators).toHaveLength(1);

      const usBtn = screen.getByTestId("session-pulse-switch-us");
      expect(usBtn).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(usBtn);

      expect(screen.getByTestId("session-clock-popover")).toBeInTheDocument();
      expect(screen.getByTestId("active-market-probe")).toHaveTextContent("us");
      expect(audio.oscillators).toHaveLength(1);
    } finally {
      audio.restore();
    }
  });

  it("stays silent on market switch when desk audio is muted and degrades safely when rendered outside MarketProvider", () => {
    const audio = installMockAudioContext();
    try {
      expect(isDeskSoundEnabled()).toBe(false);

      const providerView = render(
        <MarketProvider>
          <ActiveMarketProbe />
          <MarketSessionPulseBar
            compact
            now={new Date("2026-06-15T02:15:00Z")}
          />
        </MarketProvider>,
      );

      fireEvent.click(screen.getByTestId("live-session-pulse"));
      fireEvent.click(screen.getByTestId("session-pulse-switch-hk"));

      expect(screen.getByTestId("active-market-probe")).toHaveTextContent("hk");
      expect(audio.ctorCalls).toBe(0);
      expect(audio.oscillators).toHaveLength(0);
      providerView.unmount();

      // Standalone render without MarketProvider must never throw and supports fallback toggling
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});
      try {
        render(
          <MarketSessionPulseBar
            compact
            now={new Date("2026-06-15T02:15:00Z")}
          />,
        );

        fireEvent.click(screen.getByTestId("live-session-pulse"));
        expect(
          screen.getByTestId("session-pulse-hkex-countdown"),
        ).toHaveTextContent("Lunch in 1h 45m");
        expect(
          screen.getByTestId("session-pulse-switch-us"),
        ).toHaveAttribute("aria-pressed", "true");

        fireEvent.click(screen.getByTestId("session-pulse-switch-hk"));
        expect(
          screen.queryByTestId("session-clock-popover"),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId("live-session-pulse"));
        expect(
          screen.getByTestId("session-pulse-switch-hk"),
        ).toHaveAttribute("aria-pressed", "true");
        expect(
          screen.getByTestId("session-pulse-switch-hk"),
        ).toHaveTextContent("Active Desk");
      } finally {
        consoleErrorSpy.mockRestore();
      }
    } finally {
      audio.restore();
    }
  });

  it("enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, and mobile-safe flex-wrap tokens across countdowns and market switchers", () => {
    render(
      <MarketProvider>
        <MarketSessionPulseBar now={new Date("2026-06-15T02:15:00Z")} />
      </MarketProvider>,
    );

    // Inspect popover while US is active
    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popoverUs = screen.getByTestId("session-clock-popover");
    expect(popoverUs.outerHTML).not.toMatch(/\bal-glass\b/);
    expect(popoverUs.outerHTML).not.toContain("backdrop-blur");

    const hkexRow = within(popoverUs).getByTestId("session-clock-hkex-row");
    const usRow = within(popoverUs).getByTestId("session-clock-us-row");
    expect(hkexRow.className).toContain("min-w-0");
    expect(hkexRow.className).toContain("max-w-full");
    expect(usRow.className).toContain("min-w-0");
    expect(usRow.className).toContain("max-w-full");
    expect(hkexRow.innerHTML).toContain("flex-wrap");
    expect(usRow.innerHTML).toContain("flex-wrap");
    expect(
      within(popoverUs).getByTestId("session-pulse-switch-us").textContent,
    ).not.toContain("✓");
    expect(
      within(popoverUs).getByTestId("session-pulse-switch-hk").textContent,
    ).not.toContain("✓");

    // Switch to HK and re-verify zero glass/blur in HK active state
    fireEvent.click(within(popoverUs).getByTestId("session-pulse-switch-hk"));
    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popoverHk = screen.getByTestId("session-clock-popover");
    expect(popoverHk.outerHTML).not.toMatch(/\bal-glass\b/);
    expect(popoverHk.outerHTML).not.toContain("backdrop-blur");
    expect(
      within(popoverHk).getByTestId("session-pulse-switch-hk"),
    ).toHaveAttribute("aria-pressed", "true");
  });
});
