/**
 * Unit & component tests for Cycle 183 — Track 183B (`UserMenu`):
 * - Pure privacy-safe Markdown builder `buildUserMenuWorkspacePulseMarkdown`
 * - Expanded 2x3 Personal Workspace Pulse grid with live `Alerts` & `Triaged` tiles
 * - 1-Click `Copy Workspace Pulse` action with solid emerald feedback, tactile
 *   `complete` audio cue, 2s reset timer + unmount cleanup, and clipboard failure resilience.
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

import {
  buildUserMenuWorkspacePulseMarkdown,
  UserMenu,
  type UserMenuWorkspacePulseInput,
} from "@/components/UserMenu";
import * as api from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  removeLevelAlert,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { UserDetail } from "@/types/api";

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

function makeUser(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 88,
    email: "private-client@familyoffice.hk",
    username: "Claire Ho",
    saved_sectors: ["Technology"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-24T08:00:00Z",
    created_at: "2026-01-15T08:00:00Z",
    updated_at: "2026-12-24T08:00:00Z",
    ...overrides,
  };
}

function renderUserMenu() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <UserMenu />
    </QueryClientProvider>,
  );
}

function setReviewedToday(tickers: readonly string[]) {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify([...tickers]));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function resetAllStores() {
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

describe("Track 183B — buildUserMenuWorkspacePulseMarkdown pure helper", () => {
  it("builds the exact Markdown heading and all 7 snapshot rows when metrics are active and Desk Audio is On", () => {
    const md = buildUserMenuWorkspacePulseMarkdown({
      streakDays: 7,
      holdingsCount: 4,
      pinnedCount: 3,
      notesCount: 5,
      alertsCount: 6,
      reviewedTodayCount: 2,
      audioEnabled: true,
      now: new Date("2026-12-24T10:30:00Z"),
    });

    expect(md).toContain("# MarketPulse Workspace Pulse (2026-12-24)");
    expect(md).toContain("| Metric | Value |");
    expect(md).toContain("| --- | --- |");
    expect(md).toContain("| Sleep-Well Streak | 7d |");
    expect(md).toContain("| Portfolio Holdings | 4 |");
    expect(md).toContain("| Pinned Ideas | 3 |");
    expect(md).toContain("| Private Notes | 5 |");
    expect(md).toContain("| Armed Price Alerts | 6 |");
    expect(md).toContain("| Triaged Today | 2 |");
    expect(md).toContain("| Desk Audio | On |");
  });

  it("renders Muted for Desk Audio and clean zero values when every metric is zero", () => {
    const md = buildUserMenuWorkspacePulseMarkdown({
      streakDays: 0,
      holdingsCount: 0,
      pinnedCount: 0,
      notesCount: 0,
      alertsCount: 0,
      reviewedTodayCount: 0,
      audioEnabled: false,
      now: new Date("2026-12-24T00:00:00Z"),
    });

    expect(md).toContain("| Sleep-Well Streak | 0d |");
    expect(md).toContain("| Portfolio Holdings | 0 |");
    expect(md).toContain("| Pinned Ideas | 0 |");
    expect(md).toContain("| Private Notes | 0 |");
    expect(md).toContain("| Armed Price Alerts | 0 |");
    expect(md).toContain("| Triaged Today | 0 |");
    expect(md).toContain("| Desk Audio | Muted |");
  });

  it("sanitizes negative, NaN, Infinity, and fractional inputs into safe non-negative integers", () => {
    const md = buildUserMenuWorkspacePulseMarkdown({
      streakDays: -5,
      holdingsCount: Number.NaN,
      pinnedCount: Number.POSITIVE_INFINITY,
      notesCount: 2.6,
      alertsCount: -0.4,
      reviewedTodayCount: 3.2,
      audioEnabled: false,
      now: new Date("2026-12-24T09:00:00Z"),
    });

    expect(md).toContain("| Sleep-Well Streak | 0d |");
    expect(md).toContain("| Portfolio Holdings | 0 |");
    expect(md).toContain("| Pinned Ideas | 0 |");
    expect(md).toContain("| Private Notes | 3 |");
    expect(md).toContain("| Armed Price Alerts | 0 |");
    expect(md).toContain("| Triaged Today | 3 |");
    expect(md).not.toContain("NaN");
    expect(md).not.toContain("Infinity");
  });

  it("falls back to a valid YYYY-MM-DD date stamp when now is omitted or invalid", () => {
    const omitted = buildUserMenuWorkspacePulseMarkdown({
      streakDays: 1,
      holdingsCount: 1,
      pinnedCount: 1,
      notesCount: 1,
      alertsCount: 1,
      reviewedTodayCount: 1,
      audioEnabled: true,
    });
    expect(omitted).toMatch(
      /^# MarketPulse Workspace Pulse \(\d{4}-\d{2}-\d{2}\)/,
    );

    const invalidDate = buildUserMenuWorkspacePulseMarkdown({
      streakDays: 2,
      holdingsCount: 0,
      pinnedCount: 0,
      notesCount: 0,
      alertsCount: 0,
      reviewedTodayCount: 0,
      audioEnabled: false,
      now: new Date("not-a-valid-date"),
    });
    expect(invalidDate).toMatch(
      /^# MarketPulse Workspace Pulse \(\d{4}-\d{2}-\d{2}\)/,
    );
    expect(invalidDate).not.toContain("Invalid");
  });

  it("enforces strict privacy hygiene by excluding emails, API keys, dollar balances, and share counts", () => {
    const augmentedInput = {
      streakDays: 4,
      holdingsCount: 2,
      pinnedCount: 1,
      notesCount: 1,
      alertsCount: 3,
      reviewedTodayCount: 2,
      audioEnabled: true,
      now: new Date("2026-12-24T08:00:00Z"),
      email: "ceo@hedgefund.com",
      apiKey: "sk-live-secret-99999",
      balanceUsd: "$482,900.00",
      shares: 1500,
    } as UserMenuWorkspacePulseInput;

    const md = buildUserMenuWorkspacePulseMarkdown(augmentedInput);

    expect(md).not.toContain("ceo@hedgefund.com");
    expect(md).not.toContain("@");
    expect(md).not.toContain("sk-live-secret-99999");
    expect(md).not.toContain("482,900");
    expect(md).not.toContain("1500");
    expect(md).not.toMatch(/\$|HK\$|USD|HKD/i);
  });

  it("is deterministic and never mutates the caller input object", () => {
    const input: UserMenuWorkspacePulseInput = {
      streakDays: 5,
      holdingsCount: 3,
      pinnedCount: 2,
      notesCount: 4,
      alertsCount: 1,
      reviewedTodayCount: 6,
      audioEnabled: true,
      now: new Date("2026-12-24T12:00:00Z"),
    };
    const snapshotBefore = { ...input, nowMs: input.now?.getTime() };

    const first = buildUserMenuWorkspacePulseMarkdown(input);
    const second = buildUserMenuWorkspacePulseMarkdown(input);

    expect(first).toBe(second);
    expect(input.streakDays).toBe(snapshotBefore.streakDays);
    expect(input.now?.getTime()).toBe(snapshotBefore.nowMs);
  });
});

describe("Track 183B — UserMenu live Alerts & Triaged pulse tiles + Copy Workspace Pulse", () => {
  beforeEach(() => {
    resetAllStores();
    vi.spyOn(api, "fetchMe").mockResolvedValue(makeUser());
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.restoreAllMocks();
    resetAllStores();
  });

  it("renders a mobile-safe 2x3 pulse grid containing all 6 tiles with 0 Alerts and 0 Triaged defaults", () => {
    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const pulse = screen.getByTestId("user-menu-workspace-pulse");
    expect(pulse.className).toContain("grid-cols-2");
    expect(pulse.className).toContain("min-w-0");
    expect(pulse.className).toContain("max-w-full");

    const tileIds = [
      "user-menu-pulse-streak",
      "user-menu-pulse-book",
      "user-menu-pulse-pins",
      "user-menu-pulse-notes",
      "user-menu-pulse-alerts",
      "user-menu-pulse-reviewed",
    ] as const;

    for (const id of tileIds) {
      expect(within(pulse).getByTestId(id)).toBeInTheDocument();
    }

    const alertsTile = within(pulse).getByTestId("user-menu-pulse-alerts");
    const reviewedTile = within(pulse).getByTestId("user-menu-pulse-reviewed");

    expect(alertsTile).toHaveTextContent("0 Alerts");
    expect(reviewedTile).toHaveTextContent("0 Triaged");
    expect(alertsTile.querySelector("svg")?.getAttribute("class")).toContain(
      "text-[var(--al-on-surface-muted)]",
    );
    expect(reviewedTile.querySelector("svg")?.getAttribute("class")).toContain(
      "text-[var(--al-on-surface-muted)]",
    );
  });

  it("wires exact routes and menuitem roles for Alerts (/portfolio) and Triaged (/)", () => {
    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const alertsTile = screen.getByTestId("user-menu-pulse-alerts");
    const reviewedTile = screen.getByTestId("user-menu-pulse-reviewed");

    expect(alertsTile).toHaveAttribute("role", "menuitem");
    expect(alertsTile).toHaveAttribute("href", "/portfolio");

    expect(reviewedTile).toHaveAttribute("role", "menuitem");
    expect(reviewedTile).toHaveAttribute("href", "/");
  });

  it("updates user-menu-pulse-alerts live as alerts are armed, removed, and cleared with brushed-gold Bell highlight", () => {
    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const alertsTile = screen.getByTestId("user-menu-pulse-alerts");
    expect(alertsTile).toHaveTextContent("0 Alerts");

    act(() => {
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 125,
        stopPrice: 112,
        targetPrice: 158,
        armedSpot: 132,
      });
    });

    expect(alertsTile).toHaveTextContent("3 Alerts");
    expect(alertsTile.querySelector("svg")?.getAttribute("class")).toContain(
      "text-[var(--al-gold)]",
    );
    expect(alertsTile.className).toContain("font-semibold");

    act(() => {
      upsertSingleLevelAlert({
        id: "0700.HK:entry",
        ticker: "0700.HK",
        kind: "entry",
        label: "Limit Entry",
        price: 380,
        direction: "below",
        currencyPrefix: "HK$",
      });
    });
    expect(alertsTile).toHaveTextContent("4 Alerts");

    act(() => {
      removeLevelAlert("NVDA:entry");
    });
    expect(alertsTile).toHaveTextContent("3 Alerts");

    act(() => {
      clearAllLevelAlerts();
    });
    expect(alertsTile).toHaveTextContent("0 Alerts");
    expect(alertsTile.querySelector("svg")?.getAttribute("class")).toContain(
      "text-[var(--al-on-surface-muted)]",
    );
  });

  it("updates user-menu-pulse-reviewed live from commute-review-store with emerald CheckCircle2 highlight when > 0", () => {
    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const reviewedTile = screen.getByTestId("user-menu-pulse-reviewed");
    expect(reviewedTile).toHaveTextContent("0 Triaged");

    act(() => {
      setReviewedToday(["NVDA", "0700.HK", "MSFT"]);
    });

    expect(reviewedTile).toHaveTextContent("3 Triaged");
    expect(reviewedTile.querySelector("svg")?.getAttribute("class")).toContain(
      "text-emerald-600",
    );
    expect(reviewedTile.className).toContain("font-semibold");

    act(() => {
      setReviewedToday([]);
    });

    expect(reviewedTile).toHaveTextContent("0 Triaged");
    expect(reviewedTile.querySelector("svg")?.getAttribute("class")).toContain(
      "text-[var(--al-on-surface-muted)]",
    );
  });

  it("preserves all 4 original pulse tiles live alongside Alerts and Triaged with zero extra API calls", () => {
    const fetchMeSpy = vi.mocked(api.fetchMe);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    act(() => {
      seedSampleDisciplineHistory();
      upsertPortfolioHolding({
        ticker: "0700.HK",
        shares: 300,
        avgCost: 360,
        currency: "HKD",
      });
      togglePinnedTicker("NVDA");
      saveTickerNote("NVDA", "Wait for pullback");
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 120,
        stopPrice: 108,
        targetPrice: 155,
      });
      setReviewedToday(["NVDA", "0700.HK"]);
    });

    expect(screen.getByTestId("user-menu-pulse-streak")).toHaveTextContent(
      "4d Streak",
    );
    expect(screen.getByTestId("user-menu-pulse-book")).toHaveTextContent(
      "1 Held",
    );
    expect(screen.getByTestId("user-menu-pulse-pins")).toHaveTextContent(
      "1 Pinned",
    );
    expect(screen.getByTestId("user-menu-pulse-notes")).toHaveTextContent(
      "1 Notes",
    );
    expect(screen.getByTestId("user-menu-pulse-alerts")).toHaveTextContent(
      "3 Alerts",
    );
    expect(screen.getByTestId("user-menu-pulse-reviewed")).toHaveTextContent(
      "2 Triaged",
    );

    expect(fetchMeSpy).toHaveBeenCalledTimes(1);
  });

  it("closes the dropdown cleanly when clicking Alerts or Triaged tiles", () => {
    renderUserMenu();

    for (const testId of [
      "user-menu-pulse-alerts",
      "user-menu-pulse-reviewed",
    ] as const) {
      fireEvent.click(screen.getByTestId("user-menu-trigger"));
      expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId(testId));
      expect(
        screen.queryByTestId("user-menu-dropdown"),
      ).not.toBeInTheDocument();
    }
  });

  it("never leaks alert prices, currency prefixes, or reviewed tickers into user-menu-workspace-pulse", () => {
    armTickerPlanAlerts({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      entryPrice: 382.5,
      stopPrice: 345,
      targetPrice: 448,
      armedSpot: 396,
    });
    setReviewedToday(["0700.HK", "TSLA"]);
    setPortfolioIdleCash({ idleCashUsd: 75000, idleCashHkd: 500000 });
    saveTickerNote("0700.HK", "PRIVATE_MEMO_XYZ");

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const pulseText =
      screen.getByTestId("user-menu-workspace-pulse").textContent ?? "";

    expect(pulseText).toContain("3 Alerts");
    expect(pulseText).toContain("2 Triaged");
    expect(pulseText).not.toMatch(/\$|HK\$|USD|HKD/i);
    expect(pulseText).not.toContain("0700.HK");
    expect(pulseText).not.toContain("TSLA");
    expect(pulseText).not.toContain("382.5");
    expect(pulseText).not.toContain("448");
    expect(pulseText).not.toContain("75000");
    expect(pulseText).not.toContain("PRIVATE_MEMO_XYZ");
  });

  it("renders user-menu-copy-pulse-btn directly below user-menu-audio-toggle with mobile-safe menuitem attributes", () => {
    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const dropdown = screen.getByTestId("user-menu-dropdown");
    const audioToggle = within(dropdown).getByTestId("user-menu-audio-toggle");
    const copyBtn = within(dropdown).getByTestId("user-menu-copy-pulse-btn");

    expect(audioToggle.nextElementSibling).toBe(copyBtn);
    expect(copyBtn).toHaveAttribute("type", "button");
    expect(copyBtn).toHaveAttribute("role", "menuitem");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveAttribute(
      "aria-label",
      "Copy workspace pulse as Markdown",
    );
    expect(copyBtn).toHaveTextContent("Copy Workspace Pulse");
    expect(copyBtn).toHaveTextContent(".md");
    expect(copyBtn.className).toContain("min-w-0");
    expect(copyBtn.className).toContain("max-w-full");
  });

  it("copies live privacy-safe workspace pulse Markdown reflecting all 7 metrics without leaking sensitive user data", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    seedSampleDisciplineHistory();
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 45,
      avgCost: 128.5,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 400,
      avgCost: 350,
      currency: "HKD",
    });
    setPortfolioIdleCash({ idleCashUsd: 92150, idleCashHkd: 410000 });
    togglePinnedTicker("NVDA");
    togglePinnedTicker("MSFT");
    togglePinnedTicker("LLY");
    saveTickerNote("NVDA", "TOP_SECRET_NOTE_777");
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 122,
      stopPrice: 110,
      targetPrice: 162,
    });
    setReviewedToday(["NVDA", "MSFT"]);
    setDeskSoundEnabled(true);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const copiedMarkdown = copySpy.mock.calls[0]?.[0] ?? "";

    expect(copiedMarkdown).toMatch(
      /^# MarketPulse Workspace Pulse \(\d{4}-\d{2}-\d{2}\)/,
    );
    expect(copiedMarkdown).toContain("| Sleep-Well Streak | 4d |");
    expect(copiedMarkdown).toContain("| Portfolio Holdings | 2 |");
    expect(copiedMarkdown).toContain("| Pinned Ideas | 3 |");
    expect(copiedMarkdown).toContain("| Private Notes | 1 |");
    expect(copiedMarkdown).toContain("| Armed Price Alerts | 3 |");
    expect(copiedMarkdown).toContain("| Triaged Today | 2 |");
    expect(copiedMarkdown).toContain("| Desk Audio | On |");

    // Strict privacy checks
    expect(copiedMarkdown).not.toContain("private-client@familyoffice.hk");
    expect(copiedMarkdown).not.toContain("@");
    expect(copiedMarkdown).not.toContain("TOP_SECRET_NOTE_777");
    expect(copiedMarkdown).not.toContain("92150");
    expect(copiedMarkdown).not.toContain("410000");
    expect(copiedMarkdown).not.toContain("128.5");
    expect(copiedMarkdown).not.toContain("NVDA");
    expect(copiedMarkdown).not.toContain("0700.HK");
    expect(copiedMarkdown).not.toMatch(/\$|HK\$|USD|HKD/i);
  });

  it("fires playDeskSound('complete'), keeps menu open, and flips to solid emerald Check + Copied Pulse with zero duplicate literal checkmark", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");
    await act(async () => {
      fireEvent.mouseDown(copyBtn);
      fireEvent.click(copyBtn);
    });

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("complete");

    // Menu remains open while showing copied confirmation
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveAttribute("aria-label", "Copied workspace pulse");
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("text-white");
    expect(copyBtn.querySelector("svg")).not.toBeNull();
    expect(copyBtn.textContent).toBe("Copied Pulse");
    expect(copyBtn.textContent).not.toContain("✓");
  });

  it("resets Copied Pulse back to Copy Workspace Pulse automatically after 2000ms", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied Pulse");

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Workspace Pulse");
    expect(copyBtn).toHaveAttribute(
      "aria-label",
      "Copy workspace pulse as Markdown",
    );
  });

  it("restarts the 2000ms copied-state timer cleanly on rapid consecutive clicks", async () => {
    vi.useFakeTimers();
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    // Advance 1200ms then click again -> timer must restart for another 2000ms
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    // At 1200ms + 1500ms = 2700ms (> original 2000ms), must STILL show Copied Pulse
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    // Final 500ms completes the restarted 2000ms window
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
  });

  it("fails gracefully without throwing or firing complete audio when clipboard returns false or rejects", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Clipboard permission denied"));
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");

    // Case 1: copyTextToClipboard resolves false
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(playSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Workspace Pulse");
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

    // Case 2: copyTextToClipboard rejects
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copySpy).toHaveBeenCalledTimes(2);
    expect(playSpy).not.toHaveBeenCalled();
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Workspace Pulse");
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();
  });

  it("clears pending 2s reset timer on unmount and maintains crisp solid surfaces across active copied state", async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 120,
      stopPrice: 108,
      targetPrice: 155,
    });
    setReviewedToday(["NVDA"]);

    const { container, unmount } = renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    // Solid opaque surface checks with zero legacy translucent/blur utility tokens
    expect(container.innerHTML).not.toMatch(/al[-]glass|backdrop[-]blur/i);
    expect(screen.getByTestId("user-menu-dropdown").className).toContain(
      "bg-white",
    );

    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();

    // Advancing timers after unmount must not throw or leak warnings
    act(() => {
      vi.advanceTimersByTime(5000);
    });
  });
});
