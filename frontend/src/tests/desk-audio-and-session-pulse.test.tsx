import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppNav } from "@/components/AppNav";
import {
  DailyActionQueuePanel,
  clearDailyActionQueueState,
  resetDailyActionQueueMarketCache,
} from "@/components/DailyActionQueuePanel";
import {
  MarketSessionPulseBar,
  computeLiveMarketSessionPulse,
} from "@/components/MarketSessionPulseBar";
import { MobileNav } from "@/components/MobileNav";
import {
  DESK_SOUND_CHANGE_EVENT,
  DESK_SOUND_STORAGE_KEY,
  isDeskSoundEnabled,
  playDeskSound,
  setDeskSoundEnabled,
  toggleDeskSound,
  useDeskSoundEnabled,
} from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

vi.mock("@/lib/api", () => ({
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
