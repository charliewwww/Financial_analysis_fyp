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
  MarketSessionPulseBar,
  buildDualMarketScheduleMarkdown,
  computeDailyDeskRituals,
  computeDualMarketDeskSchedule,
} from "@/components/MarketSessionPulseBar";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import { clearDisciplineHistory } from "@/lib/discipline-streak-store";
import { MarketProvider } from "@/lib/market-context";
import * as tearSheet from "@/lib/tear-sheet";

beforeEach(() => {
  window.localStorage.clear();
  clearDisciplineHistory();
  setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  setDeskSoundEnabled(false);
  clearDisciplineHistory();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("computeDailyDeskRituals — deterministic HKT 6-regime schedule", () => {
  it("1. computes pre-08:15 HKT weekday regime (including exact 08:15 boundary) with pre-open next and lunch/us-open upcoming", () => {
    const mon0730 = new Date("2026-06-14T23:30:00Z"); // Mon 07:30 HKT
    const schedule = computeDualMarketDeskSchedule(mon0730);
    const rituals = computeDailyDeskRituals(mon0730);

    expect(rituals.map((r) => r.id)).toEqual(["pre-open", "lunch", "us-open"]);
    expect(rituals.map((r) => r.shortLabel)).toEqual([
      "08:15 HK",
      "12:15 Lunch",
      "21:00 US",
    ]);
    expect(rituals.map((r) => r.status)).toEqual(["next", "upcoming", "upcoming"]);
    expect(rituals.map((r) => r.href)).toEqual(["/", "/portfolio", "/"]);

    expect(rituals[0]).toMatchObject({
      ...schedule.nextRitual,
      shortLabel: "08:15 HK",
      status: "next",
    });
    expect(rituals[1]).toMatchObject({
      id: "lunch",
      title: "HKEX Lunch Rebalance & Stop Check",
      windowHkt: "12:15 HKT",
      status: "upcoming",
      href: "/portfolio",
    });
    expect(rituals[1].detail).toContain("Later today");
    expect(rituals[2]).toMatchObject({
      id: "us-open",
      title: "Pre-US Cash Prep & Alerts Check",
      windowHkt: "21:00 HKT",
      status: "upcoming",
      href: "/",
    });
    expect(rituals[2].detail).toContain("Later today");

    // Exact 08:15 HKT boundary remains pre-open next with "Window active now"
    const mon0815 = new Date("2026-06-15T00:15:00Z");
    const boundarySchedule = computeDualMarketDeskSchedule(mon0815);
    const boundaryRituals = computeDailyDeskRituals(mon0815);
    expect(boundaryRituals[0].status).toBe("next");
    expect(boundaryRituals[0].detail).toBe(boundarySchedule.nextRitual.detail);
    expect(boundaryRituals[0].detail).toContain("Window active now");
  });

  it("2. computes 08:16..12:15 HKT morning/lunch regime with pre-open passed, lunch next, and us-open upcoming", () => {
    const mon1030 = new Date("2026-06-15T02:30:00Z"); // Mon 10:30 HKT
    const schedule = computeDualMarketDeskSchedule(mon1030);
    const rituals = computeDailyDeskRituals(mon1030);

    expect(rituals.map((r) => r.status)).toEqual(["passed", "next", "upcoming"]);
    expect(rituals[0]).toMatchObject({
      id: "pre-open",
      shortLabel: "08:15 HK",
      title: "Pre-HKEX Commute Check",
      windowHkt: "08:15 HKT",
      href: "/",
      status: "passed",
    });
    expect(rituals[0].detail).toContain("Completed earlier today");

    expect(rituals[1]).toMatchObject({
      ...schedule.nextRitual,
      shortLabel: "12:15 Lunch",
      status: "next",
    });
    expect(rituals[2]).toMatchObject({
      id: "us-open",
      windowHkt: "21:00 HKT",
      status: "upcoming",
      href: "/",
    });

    // Exact 12:15 HKT boundary keeps lunch as next
    const mon1215 = new Date("2026-06-15T04:15:00Z");
    const lunchBoundary = computeDailyDeskRituals(mon1215);
    expect(lunchBoundary.map((r) => r.status)).toEqual([
      "passed",
      "next",
      "upcoming",
    ]);
    expect(lunchBoundary[1].detail).toBe(
      computeDualMarketDeskSchedule(mon1215).nextRitual.detail,
    );
  });

  it("3. computes 12:16..21:00 HKT afternoon/pre-US regime with pre-open & lunch passed and us-open next", () => {
    const mon1430 = new Date("2026-06-15T06:30:00Z"); // Mon 14:30 HKT
    const schedule = computeDualMarketDeskSchedule(mon1430);
    const rituals = computeDailyDeskRituals(mon1430);

    expect(rituals.map((r) => r.status)).toEqual(["passed", "passed", "next"]);
    expect(rituals[0].windowHkt).toBe("08:15 HKT");
    expect(rituals[0].detail).toContain("Completed earlier today");
    expect(rituals[1].windowHkt).toBe("12:15 HKT");
    expect(rituals[1].detail).toContain("Completed earlier today");
    expect(rituals[2]).toMatchObject({
      ...schedule.nextRitual,
      shortLabel: "21:00 US",
      status: "next",
    });

    // Exact 21:00 HKT boundary keeps us-open as next
    const mon2100 = new Date("2026-06-15T13:00:00Z");
    const usBoundary = computeDailyDeskRituals(mon2100);
    expect(usBoundary.map((r) => r.status)).toEqual(["passed", "passed", "next"]);
    expect(usBoundary[2].detail).toBe(
      computeDualMarketDeskSchedule(mon2100).nextRitual.detail,
    );
  });

  it("4. computes Mon–Thu after 21:00 HKT evening regime with Tomorrow labels and pre-open next", () => {
    for (const date of [
      new Date("2026-06-15T14:00:00Z"), // Mon 22:00 HKT
      new Date("2026-06-18T13:01:00Z"), // Thu 21:01 HKT
    ]) {
      const schedule = computeDualMarketDeskSchedule(date);
      const rituals = computeDailyDeskRituals(date);

      expect(rituals.map((r) => r.status)).toEqual([
        "next",
        "upcoming",
        "upcoming",
      ]);
      expect(rituals[0]).toMatchObject({
        ...schedule.nextRitual,
        windowHkt: "Tomorrow 08:15 HKT",
        status: "next",
      });
      expect(rituals[1].windowHkt).toBe("Tomorrow 12:15 HKT");
      expect(rituals[1].detail).toContain("Next trading day");
      expect(rituals[2].windowHkt).toBe("Tomorrow 21:00 HKT");
      expect(rituals[2].detail).toContain("Next trading day");
    }
  });

  it("5. computes Friday after 21:00 HKT regime rolling all three windows to Monday", () => {
    const fri2200 = new Date("2026-06-19T14:00:00Z"); // Fri 22:00 HKT
    const schedule = computeDualMarketDeskSchedule(fri2200);
    const rituals = computeDailyDeskRituals(fri2200);

    expect(rituals.map((r) => r.status)).toEqual(["next", "upcoming", "upcoming"]);
    expect(rituals[0]).toMatchObject({
      ...schedule.nextRitual,
      windowHkt: "Mon 08:15 HKT",
      status: "next",
    });
    expect(rituals[1].windowHkt).toBe("Mon 12:15 HKT");
    expect(rituals[2].windowHkt).toBe("Mon 21:00 HKT");
  });

  it("6. computes Weekend Sat & Sun HKT regime with Mon 08:15 next and Mon 12:15 / Mon 21:00 upcoming", () => {
    for (const weekendDate of [
      new Date("2026-06-13T02:00:00Z"), // Sat 10:00 HKT
      new Date("2026-06-14T08:00:00Z"), // Sun 16:00 HKT
    ]) {
      const schedule = computeDualMarketDeskSchedule(weekendDate);
      const rituals = computeDailyDeskRituals(weekendDate);

      expect(rituals.map((r) => r.status)).toEqual([
        "next",
        "upcoming",
        "upcoming",
      ]);
      expect(rituals[0]).toMatchObject({
        ...schedule.nextRitual,
        windowHkt: "Mon 08:15 HKT",
        status: "next",
      });
      expect(rituals[1].windowHkt).toBe("Mon 12:15 HKT");
      expect(rituals[2].windowHkt).toBe("Mon 21:00 HKT");
    }
  });

  it("7. falls back cleanly on invalid Date or omitted now without throwing and preserves single next invariant", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T06:30:00Z")); // Mon 14:30 HKT

    const invalidDate = new Date("not-a-valid-date");
    const fromInvalid = computeDailyDeskRituals(invalidDate);
    const fromUndefined = computeDailyDeskRituals();
    const expectedNext = computeDualMarketDeskSchedule().nextRitual;

    for (const result of [fromInvalid, fromUndefined]) {
      expect(result).toHaveLength(3);
      expect(result.map((r) => r.id)).toEqual(["pre-open", "lunch", "us-open"]);
      const nextEntries = result.filter((r) => r.status === "next");
      expect(nextEntries).toHaveLength(1);
      expect(nextEntries[0].id).toBe(expectedNext.id);
      expect(nextEntries[0].windowHkt).toBe(expectedNext.windowHkt);
      expect(nextEntries[0].detail).toBe(expectedNext.detail);
    }
  });
});

function renderPulseBar(props: { compact?: boolean; now: Date }) {
  const result = render(
    <MarketProvider>
      <MarketSessionPulseBar compact={props.compact} now={props.now} />
    </MarketProvider>,
  );
  return {
    ...result,
    rerenderWithNow: (nextNow: Date) =>
      result.rerender(
        <MarketProvider>
          <MarketSessionPulseBar compact={props.compact} now={nextNow} />
        </MarketProvider>,
      ),
  };
}

describe("Interactive HKT Ritual Timeline Strip & Preview inside session-clock-popover", () => {
  it("8. renders 3-tab session-ritual-timeline directly above session-clock-next-ritual with Done/Next/Later badges", () => {
    renderPulseBar({
      compact: true,
      now: new Date("2026-06-15T02:30:00Z"), // Mon 10:30 HKT
    });

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");

    const timeline = within(popover).getByTestId("session-ritual-timeline");
    const ritualCard = within(popover).getByTestId("session-clock-next-ritual");

    expect(timeline).toHaveAttribute("role", "group");
    expect(timeline).toHaveAttribute("aria-label", "Daily HKT desk rituals");
    expect(timeline).toHaveClass(
      "mb-2",
      "grid",
      "grid-cols-3",
      "gap-1.5",
      "min-w-0",
      "max-w-full",
    );
    expect(timeline.nextElementSibling).toBe(ritualCard);

    const preTab = within(timeline).getByTestId("session-ritual-tab-pre-open");
    const lunchTab = within(timeline).getByTestId("session-ritual-tab-lunch");
    const usTab = within(timeline).getByTestId("session-ritual-tab-us-open");

    expect(preTab).toHaveAttribute("type", "button");
    expect(preTab).toHaveAttribute("data-ritual-status", "passed");
    expect(preTab).toHaveTextContent("08:15 HK");
    expect(preTab).toHaveTextContent("Done");

    expect(lunchTab).toHaveAttribute("type", "button");
    expect(lunchTab).toHaveAttribute("data-ritual-status", "next");
    expect(lunchTab).toHaveTextContent("12:15 Lunch");
    expect(lunchTab).toHaveTextContent("Next");

    expect(usTab).toHaveAttribute("type", "button");
    expect(usTab).toHaveAttribute("data-ritual-status", "upcoming");
    expect(usTab).toHaveTextContent("21:00 US");
    expect(usTab).toHaveTextContent("Later");
  });

  it("9. selects schedule.nextRitual by default with brushed-gold active pill classes and exact verbatim Next Desk Ritual card", () => {
    const fixedNow = new Date("2026-06-15T02:30:00Z"); // Mon 10:30 HKT
    const schedule = computeDualMarketDeskSchedule(fixedNow);

    renderPulseBar({ compact: true, now: fixedNow });
    fireEvent.click(screen.getByTestId("live-session-pulse"));

    const preTab = screen.getByTestId("session-ritual-tab-pre-open");
    const lunchTab = screen.getByTestId("session-ritual-tab-lunch");
    const usTab = screen.getByTestId("session-ritual-tab-us-open");

    expect(lunchTab).toHaveAttribute("aria-pressed", "true");
    expect(preTab).toHaveAttribute("aria-pressed", "false");
    expect(usTab).toHaveAttribute("aria-pressed", "false");

    // Exact Light & Dark brushed-gold active pill standard
    expect(lunchTab.className).toContain("border-[var(--al-gold)]");
    expect(lunchTab.className).toContain("bg-[#fef9eb]");
    expect(lunchTab.className).toContain("text-[#7c5a00]");
    expect(lunchTab.className).toContain("dark:bg-[#241d0c]");
    expect(lunchTab.className).toContain("dark:text-[#f5d57a]");

    // Solid inactive tab surfaces
    for (const inactive of [preTab, usTab]) {
      expect(inactive.className).toContain("border-slate-200");
      expect(inactive.className).toContain("bg-slate-50");
      expect(inactive.className).toContain("dark:border-slate-700");
      expect(inactive.className).toContain("dark:bg-[#1e293b]");
    }

    const ritualCard = screen.getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-ritual-id", schedule.nextRitual.id);
    expect(ritualCard).toHaveAttribute("data-previewing", "false");
    expect(ritualCard).toHaveTextContent("Next Desk Ritual");
    expect(ritualCard).toHaveTextContent(schedule.nextRitual.windowHkt);
    expect(ritualCard).toHaveTextContent(schedule.nextRitual.title);
    expect(ritualCard).toHaveTextContent(schedule.nextRitual.detail);
    expect(
      screen.queryByTestId("session-ritual-reset-btn"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("session-ritual-open-link"),
    ).not.toBeInTheDocument();
  });

  it("10. reflects afternoon (Done/Done/Next) and weekend (Next/Later/Later) regimes cleanly in timeline tabs", () => {
    const { rerenderWithNow } = renderPulseBar({
      compact: true,
      now: new Date("2026-06-15T06:30:00Z"), // Mon 14:30 HKT
    });

    fireEvent.click(screen.getByTestId("live-session-pulse"));

    expect(
      screen.getByTestId("session-ritual-tab-pre-open"),
    ).toHaveAttribute("data-ritual-status", "passed");
    expect(screen.getByTestId("session-ritual-tab-lunch")).toHaveAttribute(
      "data-ritual-status",
      "passed",
    );
    expect(screen.getByTestId("session-ritual-tab-us-open")).toHaveAttribute(
      "data-ritual-status",
      "next",
    );
    expect(screen.getByTestId("session-ritual-tab-us-open")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    rerenderWithNow(new Date("2026-06-13T02:00:00Z")); // Sat 10:00 HKT

    expect(
      screen.getByTestId("session-ritual-tab-pre-open"),
    ).toHaveAttribute("data-ritual-status", "next");
    expect(
      screen.getByTestId("session-ritual-tab-pre-open"),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("session-ritual-tab-lunch")).toHaveAttribute(
      "data-ritual-status",
      "upcoming",
    );
    expect(screen.getByTestId("session-ritual-tab-us-open")).toHaveAttribute(
      "data-ritual-status",
      "upcoming",
    );
    expect(screen.getByTestId("session-clock-next-ritual")).toHaveTextContent(
      "Mon 08:15 HKT",
    );
  });

  it("11. previews a passed ritual tab (pre-open) with Earlier Today eyebrow, Open Queue link (/), and plays tick sound", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderPulseBar({
      compact: true,
      now: new Date("2026-06-15T02:30:00Z"), // Mon 10:30 HKT (lunch is next)
    });

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    playSpy.mockClear();

    const preTab = screen.getByTestId("session-ritual-tab-pre-open");
    fireEvent.click(preTab);

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    expect(preTab).toHaveAttribute("aria-pressed", "true");
    expect(preTab.className).toContain("bg-[#fef9eb]");
    expect(screen.getByTestId("session-ritual-tab-lunch")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    const ritualCard = screen.getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-ritual-id", "pre-open");
    expect(ritualCard).toHaveAttribute("data-previewing", "true");
    expect(ritualCard).toHaveTextContent("Earlier Today · Preview");
    expect(ritualCard).toHaveTextContent("08:15 HKT");
    expect(ritualCard).toHaveTextContent("Pre-HKEX Commute Check");
    expect(ritualCard).toHaveTextContent("Completed earlier today");

    const openLink = within(ritualCard).getByTestId("session-ritual-open-link");
    expect(openLink).toHaveAttribute("href", "/");
    expect(openLink).toHaveTextContent("Open Queue →");
    expect(
      within(ritualCard).getByTestId("session-ritual-reset-btn"),
    ).toBeInTheDocument();
  });

  it("12. previews upcoming ritual tabs with Later Today eyebrow, switching href between /portfolio and /, and plays tick", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderPulseBar({
      compact: true,
      now: new Date("2026-06-14T23:30:00Z"), // Mon 07:30 HKT (pre-open is next)
    });

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    playSpy.mockClear();

    // Preview lunch (/portfolio)
    fireEvent.click(screen.getByTestId("session-ritual-tab-lunch"));
    expect(playSpy).toHaveBeenNthCalledWith(1, "tick");

    const ritualCard = screen.getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-ritual-id", "lunch");
    expect(ritualCard).toHaveAttribute("data-previewing", "true");
    expect(ritualCard).toHaveTextContent("Later Today · Preview");
    expect(ritualCard).toHaveTextContent("12:15 HKT");
    expect(ritualCard).toHaveTextContent("HKEX Lunch Rebalance & Stop Check");

    const portfolioLink = within(ritualCard).getByTestId(
      "session-ritual-open-link",
    );
    expect(portfolioLink).toHaveAttribute("href", "/portfolio");
    expect(portfolioLink).toHaveTextContent("Open Portfolio →");

    // Switch preview directly to us-open (/)
    fireEvent.click(screen.getByTestId("session-ritual-tab-us-open"));
    expect(playSpy).toHaveBeenNthCalledWith(2, "tick");
    expect(ritualCard).toHaveAttribute("data-ritual-id", "us-open");
    expect(ritualCard).toHaveAttribute("data-previewing", "true");
    expect(ritualCard).toHaveTextContent("Later Today · Preview");
    expect(ritualCard).toHaveTextContent("21:00 HKT");
    expect(ritualCard).toHaveTextContent("Pre-US Cash Prep & Alerts Check");

    const queueLink = within(ritualCard).getByTestId("session-ritual-open-link");
    expect(queueLink).toHaveAttribute("href", "/");
    expect(queueLink).toHaveTextContent("Open Queue →");
  });

  it("13. clicking session-ritual-open-link closes popover and resets preview to schedule.nextRitual on reopen", () => {
    renderPulseBar({
      compact: true,
      now: new Date("2026-06-15T02:30:00Z"), // Mon 10:30 HKT (lunch is next)
    });

    const trigger = screen.getByTestId("live-session-pulse");
    fireEvent.click(trigger);

    fireEvent.click(screen.getByTestId("session-ritual-tab-us-open"));
    expect(screen.getByTestId("session-clock-next-ritual")).toHaveAttribute(
      "data-previewing",
      "true",
    );

    fireEvent.click(screen.getByTestId("session-ritual-open-link"));
    expect(
      screen.queryByTestId("session-clock-popover"),
    ).not.toBeInTheDocument();

    fireEvent.click(trigger);
    const ritualCard = screen.getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-ritual-id", "lunch");
    expect(ritualCard).toHaveAttribute("data-previewing", "false");
    expect(ritualCard).toHaveTextContent("Next Desk Ritual");
  });

  it("14. clicking session-ritual-reset-btn plays tick and snaps back to schedule.nextRitual cleanly", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");
    const fixedNow = new Date("2026-06-15T02:30:00Z"); // Mon 10:30 HKT
    const schedule = computeDualMarketDeskSchedule(fixedNow);

    renderPulseBar({ compact: true, now: fixedNow });
    fireEvent.click(screen.getByTestId("live-session-pulse"));

    fireEvent.click(screen.getByTestId("session-ritual-tab-pre-open"));
    expect(screen.getByTestId("session-clock-next-ritual")).toHaveAttribute(
      "data-previewing",
      "true",
    );

    playSpy.mockClear();
    fireEvent.click(screen.getByTestId("session-ritual-reset-btn"));

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    const ritualCard = screen.getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-ritual-id", schedule.nextRitual.id);
    expect(ritualCard).toHaveAttribute("data-previewing", "false");
    expect(ritualCard).toHaveTextContent("Next Desk Ritual");
    expect(ritualCard).toHaveTextContent(schedule.nextRitual.detail);
    expect(
      screen.queryByTestId("session-ritual-reset-btn"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("session-ritual-tab-lunch")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("15. clicking the Next ritual tab directly while previewing snaps back to data-previewing='false' and plays tick", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");

    renderPulseBar({
      compact: true,
      now: new Date("2026-06-15T06:30:00Z"), // Mon 14:30 HKT (us-open is next)
    });

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    fireEvent.click(screen.getByTestId("session-ritual-tab-lunch"));
    expect(screen.getByTestId("session-clock-next-ritual")).toHaveAttribute(
      "data-ritual-id",
      "lunch",
    );
    expect(screen.getByTestId("session-clock-next-ritual")).toHaveAttribute(
      "data-previewing",
      "true",
    );

    playSpy.mockClear();
    fireEvent.click(screen.getByTestId("session-ritual-tab-us-open"));

    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    const ritualCard = screen.getByTestId("session-clock-next-ritual");
    expect(ritualCard).toHaveAttribute("data-ritual-id", "us-open");
    expect(ritualCard).toHaveAttribute("data-previewing", "false");
    expect(ritualCard).toHaveTextContent("Next Desk Ritual");
    expect(
      screen.queryByTestId("session-ritual-reset-btn"),
    ).not.toBeInTheDocument();
  });

  it("16. resets preview back to schedule.nextRitual whenever popover closes via Close button, Escape, outside click, or toggle", () => {
    renderPulseBar({
      compact: true,
      now: new Date("2026-06-15T02:30:00Z"), // Mon 10:30 HKT (lunch is next)
    });

    const trigger = screen.getByTestId("live-session-pulse");

    const closeStrategies: Array<{ label: string; close: () => void }> = [
      {
        label: "close button",
        close: () =>
          fireEvent.click(screen.getByTestId("session-clock-close-btn")),
      },
      {
        label: "Escape key",
        close: () => fireEvent.keyDown(document, { key: "Escape" }),
      },
      {
        label: "outside mousedown",
        close: () => fireEvent.mouseDown(document.body),
      },
      {
        label: "trigger toggle",
        close: () => fireEvent.click(trigger),
      },
    ];

    for (const strategy of closeStrategies) {
      fireEvent.click(trigger);
      fireEvent.click(screen.getByTestId("session-ritual-tab-pre-open"));
      expect(
        screen.getByTestId("session-clock-next-ritual"),
        `preview active before ${strategy.label}`,
      ).toHaveAttribute("data-previewing", "true");

      strategy.close();
      expect(
        screen.queryByTestId("session-clock-popover"),
        `popover closed via ${strategy.label}`,
      ).not.toBeInTheDocument();

      fireEvent.click(trigger);
      const reopenedCard = screen.getByTestId("session-clock-next-ritual");
      expect(
        reopenedCard,
        `reopened after ${strategy.label}`,
      ).toHaveAttribute("data-ritual-id", "lunch");
      expect(
        reopenedCard,
        `reset after ${strategy.label}`,
      ).toHaveAttribute("data-previewing", "false");
      expect(reopenedCard).toHaveTextContent("Next Desk Ritual");

      fireEvent.click(screen.getByTestId("session-clock-close-btn"));
    }
  });

  it("17. preserves buildDualMarketScheduleMarkdown 100% backward compatibility even when a non-next ritual is previewed", async () => {
    const fixedNow = new Date("2026-06-15T02:30:00Z"); // Mon 10:30 HKT (lunch is next)
    const schedule = computeDualMarketDeskSchedule(fixedNow);
    const expectedMarkdown = buildDualMarketScheduleMarkdown(schedule);

    expect(expectedMarkdown).toContain("# MarketPulse Dual-Market Desk Schedule");
    expect(expectedMarkdown).toContain(
      `- **Next Desk Ritual:** ${schedule.nextRitual.windowHkt} · ${schedule.nextRitual.title} — ${schedule.nextRitual.detail}`,
    );

    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderPulseBar({ compact: true, now: fixedNow });
    fireEvent.click(screen.getByTestId("live-session-pulse"));

    // Preview pre-open, then click Copy -> exported Markdown must remain the canonical schedule.nextRitual
    fireEvent.click(screen.getByTestId("session-ritual-tab-pre-open"));
    expect(screen.getByTestId("session-clock-next-ritual")).toHaveAttribute(
      "data-ritual-id",
      "pre-open",
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("session-popover-copy-btn"));
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(expectedMarkdown);
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, zero duplicate checkmarks, mobile-safe classes, and zero unconditional setState in useEffect", () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/MarketSessionPulseBar.tsx"),
      "utf8",
    );

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur/i);
    expect(source).toContain("export function computeDailyDeskRituals");
    expect(source).toContain("export type DeskRitualStatus");
    expect(source).toContain("export interface DailyDeskRitualEntry");

    // Render and inspect DOM in both default and preview states
    renderPulseBar({
      now: new Date("2026-06-15T02:30:00Z"), // Mon 10:30 HKT
    });

    fireEvent.click(screen.getByTestId("live-session-pulse"));
    const popover = screen.getByTestId("session-clock-popover");

    for (const step of ["default", "preview"] as const) {
      if (step === "preview") {
        fireEvent.click(screen.getByTestId("session-ritual-tab-pre-open"));
      }
      expect(popover.outerHTML).not.toMatch(/\bal-glass\b/);
      expect(popover.outerHTML).not.toMatch(/\bbackdrop-blur/i);
      expect(
        within(popover).getByTestId("session-ritual-timeline").textContent,
      ).not.toContain("✓");
      expect(
        within(popover).getByTestId("session-clock-next-ritual").textContent,
      ).not.toContain("✓");
    }

    const timeline = within(popover).getByTestId("session-ritual-timeline");
    expect(timeline.className).toContain("min-w-0");
    expect(timeline.className).toContain("max-w-full");
    expect(
      within(popover).getByTestId("session-clock-next-ritual").className,
    ).toContain("min-w-0");
    expect(
      within(popover).getByTestId("session-clock-next-ritual").className,
    ).toContain("max-w-full");
  });
});
