import fs from "node:fs";
import path from "node:path";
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

import {
  DailyActionQueuePanel,
  clearDailyActionQueueState,
  getActiveHktSessionWindow,
  getHktSessionWindowById,
  resetDailyActionQueueMarketCache,
  type HktSessionWindowId,
  type HktSessionWindowOverride,
} from "@/components/DailyActionQueuePanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  resetPersonalRiskProfile,
  savePersonalRiskProfile,
} from "@/lib/risk-profile-store";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import {
  addTradeJournalEntry,
  clearTradeJournal,
} from "@/lib/trade-journal-store";
import type { Signal, SignalCard } from "@/types/api";

vi.mock("@/lib/api", () => ({
  fetchMarketQuotes: vi.fn(),
  fetchMarketFx: vi.fn(),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a
      href={href}
      onClick={(event) => {
        event.preventDefault();
        onClick?.(event);
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

const ACTIVE_PILL_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const INACTIVE_PILL_TOKENS = [
  "border-[var(--al-outline)]",
  "bg-white",
  "text-[var(--al-on-surface-muted)]",
  "dark:bg-[#161e2e]",
] as const;

let cardSeq = 1;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  conviction: number,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? cardSeq++;
  return {
    id,
    ticker,
    run_id: `run-${ticker}-${agentId}`,
    agent_id: agentId,
    signal,
    conviction,
    one_line: `${ticker} desk ${agentId} ${signal.toLowerCase()} thesis.`,
    key_catalyst: `${ticker} demand catalyst.`,
    key_risk: `${ticker} downside risk.`,
    confidence: 0.86,
    signal_type: "fundamental",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: `2026-06-15T08:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

function buildSampleCards(): SignalCard[] {
  return [
    makeCard("0700.HK", 1, "BULLISH", 5, {
      confidence: 0.9,
      one_line: "Evergreen games and Video Accounts expand gross margin.",
    }),
    makeCard("0700.HK", 2, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("0700.HK", 3, "BULLISH", 4, { confidence: 0.88 }),
    makeCard("NVDA", 1, "BULLISH", 4, { confidence: 0.86 }),
    makeCard("NVDA", 2, "NEUTRAL", 3, { confidence: 0.84 }),
  ];
}

beforeEach(() => {
  cardSeq = 1;
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearPortfolioState();
  clearPinnedTickers();
  resetPersonalRiskProfile();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1700000000,
    count: 0,
    rows: [],
  });
  vi.mocked(api.fetchMarketFx).mockResolvedValue({
    pair: "USD/HKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-06-15T00:00:00Z",
    source: "fallback",
    cached: true,
  });
});

afterEach(() => {
  cleanup();
  deskAudio.setDeskSoundEnabled(false);
  clearDailyActionQueueState();
  resetDailyActionQueueMarketCache();
  clearDisciplineHistory();
  clearPortfolioState();
  clearPinnedTickers();
  resetPersonalRiskProfile();
  clearTradeJournal();
  clearAllLevelAlerts();
  clearTickerNotes();
  vi.useRealTimers();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("getHktSessionWindowById pure helper", () => {
  it("returns canonical post_us_close window matching 08:15 HKT live resolution", () => {
    const byId = getHktSessionWindowById("post_us_close");
    const live = getActiveHktSessionWindow(new Date("2026-06-15T00:15:00Z")); // Mon 08:15 HKT

    expect(byId).toEqual(live);
    expect(byId).toEqual({
      id: "post_us_close",
      label: "08:15 HKT · Post-US Close Queue",
      subtitle:
        "Morning commute check · protect holdings and triage overnight moves before HKEX open.",
    });
  });

  it("returns canonical hkex_lunch window matching 12:15 HKT live resolution", () => {
    const byId = getHktSessionWindowById("hkex_lunch");
    const live = getActiveHktSessionWindow(new Date("2026-06-15T04:15:00Z")); // Mon 12:15 HKT

    expect(byId).toEqual(live);
    expect(byId).toEqual({
      id: "hkex_lunch",
      label: "12:15 HKT · HKEX Midday Queue",
      subtitle:
        "Midday break check · verify HKEX stops, act or pass on #1 setup, and stage orders.",
    });
  });

  it("returns canonical pre_us_open window matching 21:00 HKT live resolution", () => {
    const byId = getHktSessionWindowById("pre_us_open");
    const live = getActiveHktSessionWindow(new Date("2026-06-15T13:00:00Z")); // Mon 21:00 HKT

    expect(byId).toEqual(live);
    expect(byId).toEqual({
      id: "pre_us_open",
      label: "21:00 HKT · Pre-US Open & Sleep-Well Queue",
      subtitle:
        "Pre-sleep routine · check stops and stage Futu/IBKR GTC limit orders before US open.",
    });
  });

  it("returns canonical weekend_review window matching Saturday & Sunday HKT live resolution", () => {
    const byId = getHktSessionWindowById("weekend_review");
    const sat = getActiveHktSessionWindow(new Date("2026-06-13T02:00:00Z")); // Sat 10:00 HKT
    const sun = getActiveHktSessionWindow(new Date("2026-06-14T13:00:00Z")); // Sun 21:00 HKT

    expect(byId).toEqual(sat);
    expect(byId).toEqual(sun);
    expect(byId).toEqual({
      id: "weekend_review",
      label: "Weekend Review",
      subtitle:
        "Markets closed · audit stops, review top idea, and stage Monday GTC orders.",
    });
  });

  it("returns fresh defensive copies so mutating a returned window never corrupts subsequent lookups", () => {
    const first = getHktSessionWindowById("post_us_close");
    first.label = "Mutated Label";
    first.subtitle = "Mutated Subtitle";

    const second = getHktSessionWindowById("post_us_close");
    expect(second.label).toBe("08:15 HKT · Post-US Close Queue");
    expect(second.subtitle).toBe(
      "Morning commute check · protect holdings and triage overnight moves before HKEX open.",
    );
  });

  it("satisfies HktSessionWindowOverride union typing across auto and all four canonical HKT window IDs", () => {
    const canonicalIds: readonly HktSessionWindowId[] = [
      "post_us_close",
      "hkex_lunch",
      "pre_us_open",
      "weekend_review",
    ];
    const overrides: readonly HktSessionWindowOverride[] = [
      "auto",
      ...canonicalIds,
    ];

    expect(overrides).toHaveLength(5);
    const uniqueLabels = new Set(
      canonicalIds.map((id) => getHktSessionWindowById(id).label),
    );
    expect(uniqueLabels.size).toBe(4);
  });
});

describe("DailyActionQueuePanel interactive HKT session window switcher", () => {
  it("defaults to Auto with aria-pressed='true', solid brushed-gold active styling, editorial inactive pills, and hidden Preview badge", () => {
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")} // Mon 21:00 HKT
      />,
    );

    const switcher = screen.getByTestId("daily-queue-session-switcher");
    const autoPill = within(switcher).getByTestId("daily-queue-session-auto");
    const morningPill = within(switcher).getByTestId(
      "daily-queue-session-post_us_close",
    );
    const lunchPill = within(switcher).getByTestId(
      "daily-queue-session-hkex_lunch",
    );
    const eveningPill = within(switcher).getByTestId(
      "daily-queue-session-pre_us_open",
    );
    const weekendPill = within(switcher).getByTestId(
      "daily-queue-session-weekend_review",
    );

    expect(autoPill).toHaveTextContent("Auto");
    expect(autoPill).toHaveAttribute("aria-pressed", "true");
    for (const token of ACTIVE_PILL_TOKENS) {
      expect(autoPill.className).toContain(token);
    }

    for (const inactive of [morningPill, lunchPill, eveningPill, weekendPill]) {
      expect(inactive).toHaveAttribute("aria-pressed", "false");
      for (const token of INACTIVE_PILL_TOKENS) {
        expect(inactive.className).toContain(token);
      }
    }

    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "21:00 HKT · Pre-US Open & Sleep-Well Queue",
    );
    expect(
      screen.queryByTestId("daily-queue-session-preview-badge"),
    ).not.toBeInTheDocument();
  });

  it("switches to 08:15 HK (post_us_close), updates label and subtitle, shows Preview badge, and fires playDeskSound('tick')", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")} // live: 21:00 HKT
      />,
    );

    const autoPill = screen.getByTestId("daily-queue-session-auto");
    const morningPill = screen.getByTestId("daily-queue-session-post_us_close");

    fireEvent.click(morningPill);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(morningPill).toHaveAttribute("aria-pressed", "true");
    expect(autoPill).toHaveAttribute("aria-pressed", "false");
    for (const token of ACTIVE_PILL_TOKENS) {
      expect(morningPill.className).toContain(token);
    }

    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "08:15 HKT · Post-US Close Queue",
    );
    expect(
      screen.getByTestId("action-queue-session-subtitle"),
    ).toHaveTextContent(
      "Morning commute check · protect holdings and triage overnight moves before HKEX open.",
    );

    const previewBadge = screen.getByTestId(
      "daily-queue-session-preview-badge",
    );
    expect(previewBadge).toHaveTextContent("Preview");
  });

  it("switches to 12:15 Lunch (hkex_lunch) and Weekend (weekend_review), updating label, subtitle, active pill classes, and Preview badge", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T00:15:00Z")} // live: 08:15 HKT
      />,
    );

    const lunchPill = screen.getByTestId("daily-queue-session-hkex_lunch");
    const weekendPill = screen.getByTestId(
      "daily-queue-session-weekend_review",
    );

    fireEvent.click(lunchPill);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(lunchPill).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "12:15 HKT · HKEX Midday Queue",
    );
    expect(
      screen.getByTestId("action-queue-session-subtitle"),
    ).toHaveTextContent(
      "Midday break check · verify HKEX stops, act or pass on #1 setup, and stage orders.",
    );
    expect(
      screen.getByTestId("daily-queue-session-preview-badge"),
    ).toHaveTextContent("Preview");

    fireEvent.click(weekendPill);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(weekendPill).toHaveAttribute("aria-pressed", "true");
    expect(lunchPill).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "Weekend Review",
    );
    expect(
      screen.getByTestId("action-queue-session-subtitle"),
    ).toHaveTextContent(
      "Markets closed · audit stops, review top idea, and stage Monday GTC orders.",
    );
    expect(
      screen.getByTestId("daily-queue-session-preview-badge"),
    ).toHaveTextContent("Preview");
  });

  it("updates broker-aware pre_us_open subtitle for customized IBKR / Futu profiles when previewing 21:00 US", () => {
    savePersonalRiskProfile({ preferredBroker: "IBKR" });

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T00:15:00Z")} // live: 08:15 HKT
      />,
    );

    expect(
      screen.getByTestId("action-queue-session-subtitle"),
    ).toHaveTextContent(
      "Morning commute check · protect holdings and triage overnight moves before HKEX open.",
    );

    fireEvent.click(screen.getByTestId("daily-queue-session-pre_us_open"));

    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "21:00 HKT · Pre-US Open & Sleep-Well Queue",
    );
    expect(
      screen.getByTestId("action-queue-session-subtitle"),
    ).toHaveTextContent(
      "Pre-sleep routine · check stops and stage IBKR GTC limit orders before US open.",
    );

    // Switching preferred broker live while previewing 21:00 US updates subtitle immediately
    act(() => {
      savePersonalRiskProfile({ preferredBroker: "Futu / Moomoo" });
    });
    expect(
      screen.getByTestId("action-queue-session-subtitle"),
    ).toHaveTextContent(
      "Pre-sleep routine · check stops and stage Futu / Moomoo GTC limit orders before US open.",
    );
  });

  it("stays completely silent (zero tick sound) when re-clicking an already active pill (Auto or preview window)", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const autoPill = screen.getByTestId("daily-queue-session-auto");
    const lunchPill = screen.getByTestId("daily-queue-session-hkex_lunch");

    // Re-click default active Auto pill -> silent
    fireEvent.click(autoPill);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to 12:15 Lunch -> fires 1 tick
    fireEvent.click(lunchPill);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");

    // Re-click active 12:15 Lunch pill repeatedly -> remains silent
    fireEvent.click(lunchPill);
    fireEvent.click(lunchPill);
    expect(soundSpy).toHaveBeenCalledTimes(1);
  });

  it("restores the live clock window from prop now and hides Preview badge when clicking back to Auto", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound");
    deskAudio.setDeskSoundEnabled(true);

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T04:15:00Z")} // live: Mon 12:15 HKT
      />,
    );

    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "12:15 HKT · HKEX Midday Queue",
    );

    // Switch to Weekend preview
    fireEvent.click(screen.getByTestId("daily-queue-session-weekend_review"));
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "Weekend Review",
    );
    expect(
      screen.getByTestId("daily-queue-session-preview-badge"),
    ).toBeInTheDocument();

    // Return to Auto -> restores live 12:15 HKT window, hides Preview badge, fires tick
    fireEvent.click(screen.getByTestId("daily-queue-session-auto"));
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenLastCalledWith("tick");
    expect(screen.getByTestId("daily-queue-session-auto")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "12:15 HKT · HKEX Midday Queue",
    );
    expect(
      screen.getByTestId("action-queue-session-subtitle"),
    ).toHaveTextContent(
      "Midday break check · verify HKEX stops, act or pass on #1 setup, and stage orders.",
    );
    expect(
      screen.queryByTestId("daily-queue-session-preview-badge"),
    ).not.toBeInTheDocument();
  });
});

describe("DailyActionQueuePanel session switcher composition & craft invariants", () => {
  it("reflects the active preview window label inside Copy Daily Brief (.md) clipboard output and restores live label on Auto", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        activeMarket="hk"
        now={new Date("2026-06-15T13:00:00Z")} // live: 21:00 HKT
      />,
    );

    // Preview 08:15 HK window and copy brief
    fireEvent.click(screen.getByTestId("daily-queue-session-post_us_close"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("daily-queue-copy-brief-btn"));
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const previewMarkdown = writeTextMock.mock.calls[0]?.[0] as string;
    expect(previewMarkdown).toContain(
      "- **Session:** 08:15 HKT · Post-US Close Queue",
    );

    // Return to Auto and copy brief -> reflects live 21:00 HKT session
    fireEvent.click(screen.getByTestId("daily-queue-session-auto"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("daily-queue-copy-brief-btn"));
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledTimes(2);
    const liveMarkdown = writeTextMock.mock.calls[1]?.[0] as string;
    expect(liveMarkdown).toContain(
      "- **Session:** 21:00 HKT · Pre-US Open & Sleep-Well Queue",
    );
  });

  it("composes cleanly with Hide $ privacy mask while switching session windows and exporting masked Daily Brief", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 120,
      currency: "USD",
    });
    setPortfolioIdleCash({ idleCashUsd: 8_000, idleCashHkd: 0 });

    await act(async () => {
      render(
        <DailyActionQueuePanel
          cards={buildSampleCards()}
          activeMarket="us"
          now={new Date("2026-06-15T00:15:00Z")}
        />,
      );
    });

    // Enable Hide $ mask first, then switch session window to Weekend Review
    fireEvent.click(screen.getByTestId("daily-queue-privacy-btn"));
    fireEvent.click(screen.getByTestId("daily-queue-session-weekend_review"));

    // Privacy mask stays active while session label and Preview badge reflect Weekend Review
    expect(screen.getByTestId("daily-queue-privacy-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("daily-queue-step1-equity")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("daily-queue-step1-cash")).toHaveTextContent(
      "••••",
    );
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "Weekend Review",
    );
    expect(
      screen.getByTestId("daily-queue-session-preview-badge"),
    ).toHaveTextContent("Preview");

    // Copy Daily Brief carries BOTH Weekend Review session label AND [Hidden] redactions
    await act(async () => {
      fireEvent.click(screen.getByTestId("daily-queue-copy-brief-btn"));
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledTimes(1);
    const markdown = writeTextMock.mock.calls[0]?.[0] as string;
    expect(markdown).toContain("- **Session:** Weekend Review");
    expect(markdown).toContain("- **Total Equity:** [Hidden]");
    expect(markdown).toContain("- **Idle Cash:** [Hidden]");
    expect(markdown).not.toContain("20,000");
    expect(markdown).not.toContain("8,000");
  });

  it("propagates previewed session window label into Copy Broker Order Sheet and Save Setup to Note summaries", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    addTradeJournalEntry({
      id: "tj-158b-0700",
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      direction: "LONG",
      stance: "BULLISH",
      entryPrice: 341,
      stopPrice: 334.4,
      targetPrice: 368,
      plannedRr: 4.09,
      shares: 100,
      lots: 1,
      lotSize: 100,
      notional: 34_100,
      riskAmount: 660,
      riskPct: 1,
      status: "planned",
    });

    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")} // live: 21:00 HKT
      />,
    );

    // Switch preview to 12:15 Lunch
    fireEvent.click(screen.getByTestId("daily-queue-session-hkex_lunch"));

    // Broker order sheet uses previewed 12:15 HKT session label
    await act(async () => {
      fireEvent.click(screen.getByTestId("action-queue-copy-broker-btn"));
      await Promise.resolve();
    });
    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(writeTextMock.mock.calls[0]?.[0]).toContain(
      "Session: 12:15 HKT · HKEX Midday Queue · 2026-06-15 HKT",
    );

    // Save Setup to Note uses previewed 12:15 HKT concise window tag
    fireEvent.click(screen.getByTestId("daily-queue-save-setup-note-btn"));
    expect(getTickerNote("0700.HK")?.note).toContain(
      "[Daily Queue · 0700.HK · 12:15 HKT]",
    );
  });

  it("preserves completed ritual steps and collapsed/expanded state cleanly across session window switches", () => {
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    // Complete Step 1 -> 1 / 3 Steps
    fireEvent.click(screen.getByTestId("action-queue-step1-btn"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "1 / 3 Steps",
    );

    // Switch across preview windows -> progress remains intact
    fireEvent.click(screen.getByTestId("daily-queue-session-post_us_close"));
    fireEvent.click(screen.getByTestId("daily-queue-session-hkex_lunch"));
    expect(screen.getByTestId("action-queue-progress")).toHaveTextContent(
      "1 / 3 Steps",
    );

    // Collapse panel -> header switcher still works while keeping panel collapsed
    fireEvent.click(
      screen.getByRole("button", {
        name: /collapse 3-step daily action queue/i,
      }),
    );
    expect(screen.queryByTestId("action-queue-step-1")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("daily-queue-session-weekend_review"));
    expect(screen.getByTestId("action-queue-session-label")).toHaveTextContent(
      "Weekend Review",
    );
    expect(screen.queryByTestId("action-queue-step-1")).not.toBeInTheDocument();
  });

  it("applies al-print-hide, print:hidden, mobile-safe min-w-0 max-w-full flex-wrap, and accessible group semantics on switcher", () => {
    render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    const switcher = screen.getByTestId("daily-queue-session-switcher");
    expect(switcher).toHaveAttribute("role", "group");
    expect(switcher).toHaveAttribute(
      "aria-label",
      "HKT session window switcher",
    );
    expect(switcher).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "gap-1.5",
    );

    const pills = within(switcher).getAllByRole("button");
    expect(pills).toHaveLength(5);
    for (const pill of pills) {
      expect(pill).toHaveAttribute("type", "button");
      expect(pill).toHaveAttribute("aria-pressed");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("whitespace-nowrap");
      expect(pill.querySelector("button, a")).toBeNull();
    }
  });

  it("enforces zero .al-glass, zero .al-chip-btn, zero backdrop-blur, and zero setSessionOverride inside useEffect", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/DailyActionQueuePanel.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");
    const codeOnly = source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");

    expect(codeOnly).not.toMatch(/\bal-glass\b/);
    expect(codeOnly).not.toMatch(/\bal-chip-btn\b/);
    expect(codeOnly).not.toContain("backdrop-blur");

    // Ensure no useEffect body calls setSessionOverride
    const effectMatches = Array.from(codeOnly.matchAll(/\buseEffect\s*\(/g));
    for (const match of effectMatches) {
      const start = match.index ?? 0;
      let depth = 0;
      let end = start;
      for (let i = start; i < codeOnly.length; i += 1) {
        const ch = codeOnly[i];
        if (ch === "(") depth += 1;
        else if (ch === ")") {
          depth -= 1;
          if (depth === 0) {
            end = i + 1;
            break;
          }
        }
      }
      expect(codeOnly.slice(start, end)).not.toContain("setSessionOverride");
    }

    const { container } = render(
      <DailyActionQueuePanel
        cards={buildSampleCards()}
        now={new Date("2026-06-15T13:00:00Z")}
      />,
    );

    // Check DOM in both default Auto state and Preview state
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-chip-btn")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");

    fireEvent.click(screen.getByTestId("daily-queue-session-post_us_close"));
    const previewBadge = screen.getByTestId(
      "daily-queue-session-preview-badge",
    );
    expect(previewBadge.className).not.toContain("al-glass");
    expect(previewBadge.className).not.toContain("backdrop-blur");
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.querySelector(".al-chip-btn")).toBeNull();
    expect(container.innerHTML).not.toContain("backdrop-blur");
  });
});
