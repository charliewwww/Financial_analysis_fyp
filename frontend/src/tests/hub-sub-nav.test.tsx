/**
 * Track 149B — Unit & component tests for `HubSubNav`:
 * - Pure helper `findActiveHubSubNavHref`: exact match, trailing slash normalization,
 *   longest-prefix specificity (`/performance` vs `/performance/history`), root `"/"`
 *   non-greedy matching, null/empty/unmatched pathnames, and empty items array
 * - Calm-luxury solid opaque container (`bg-white dark:bg-[#161e2e]`, mobile-safe
 *   `min-w-0 max-w-full flex-wrap`) and `data-testid="hub-sub-nav"`
 * - Brushed-gold high-contrast Light & Dark active tab token
 *   (`border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]`),
 *   `aria-current="page"`, and `data-active="true" | "false"`
 * - Opt-in tactile `playDeskSound("tick")` when clicking an inactive tab (silent on active tab)
 * - Numeric `0`, positive count, and string badges rendered cleanly (empty string / undefined omitted)
 * - Strict zero `.al-glass` and zero `backdrop-blur` DOM + source guards
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  HubSubNav,
  findActiveHubSubNavHref,
  type HubSubNavItem,
} from "@/components/HubSubNav";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import { DESK_SUB_NAV } from "@/lib/hub-nav";

let mockedPathname: string | null = "/signals";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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

interface MockOscillatorRecord {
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

function installMockAudioContext() {
  const originalAudioContext = (window as unknown as Record<string, unknown>)
    .AudioContext;
  const originalWebkitAudioContext = (
    window as unknown as Record<string, unknown>
  ).webkitAudioContext;

  const oscillators: MockOscillatorRecord[] = [];

  class MockAudioContext {
    state: AudioContextState = "running";
    currentTime = 2.5;
    destination = {} as AudioDestinationNode;
    resume = vi.fn().mockResolvedValue(undefined);

    createOscillator(): OscillatorNode {
      const osc: MockOscillatorRecord = {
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
      oscillators.push(osc);
      return osc as unknown as OscillatorNode;
    }

    createGain(): GainNode {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode;
    }
  }

  (window as unknown as Record<string, unknown>).AudioContext = MockAudioContext;
  delete (window as unknown as Record<string, unknown>).webkitAudioContext;

  return {
    oscillators,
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
}

function assertDomZeroGlassOrBlur(container: HTMLElement) {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(/\bal-glass\b/);
    expect(cls).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  }
}

const SAMPLE_ITEMS: readonly HubSubNavItem[] = [
  {
    href: "/signals",
    label: "Signal History",
    description: "Past analyst signal cards",
  },
  {
    href: "/reports",
    label: "Sector Reports",
    description: "Archived multi-stock sector memos",
  },
  {
    href: "/performance",
    label: "Overview",
    description: "Verified 5-day hit rates",
  },
];

beforeEach(() => {
  mockedPathname = "/signals";
  window.localStorage.clear();
  setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  vi.restoreAllMocks();
});

// ── 1. Pure helper: findActiveHubSubNavHref ──────────────────────────────────

describe("findActiveHubSubNavHref", () => {
  it("resolves exact matches across sibling hub tabs", () => {
    expect(findActiveHubSubNavHref("/signals", SAMPLE_ITEMS)).toBe("/signals");
    expect(findActiveHubSubNavHref("/reports", SAMPLE_ITEMS)).toBe("/reports");
    expect(findActiveHubSubNavHref("/performance", SAMPLE_ITEMS)).toBe(
      "/performance",
    );
  });

  it("normalizes trailing slashes on both pathname and item hrefs", () => {
    const itemsWithSlash: readonly HubSubNavItem[] = [
      { href: "/signals", label: "Signals" },
      { href: "/reports/", label: "Reports" },
    ];

    expect(findActiveHubSubNavHref("/signals/", itemsWithSlash)).toBe("/signals");
    expect(findActiveHubSubNavHref("/signals///", itemsWithSlash)).toBe("/signals");
    expect(findActiveHubSubNavHref("/reports", itemsWithSlash)).toBe("/reports/");
    expect(findActiveHubSubNavHref("/reports/", itemsWithSlash)).toBe("/reports/");
  });

  it("picks the longest-prefix match for nested sibling tabs regardless of order and enforces segment boundaries", () => {
    const nestedItems: readonly HubSubNavItem[] = [
      { href: "/performance", label: "Overview" },
      { href: "/performance/history", label: "History" },
      { href: "/performance/history/quarterly", label: "Quarterly" },
    ];
    const reversedNestedItems = [...nestedItems].reverse();

    // Exact nested match wins over shorter parent prefix
    expect(findActiveHubSubNavHref("/performance/history", nestedItems)).toBe(
      "/performance/history",
    );
    expect(
      findActiveHubSubNavHref("/performance/history", reversedNestedItems),
    ).toBe("/performance/history");

    // Deep nested paths resolve to the most specific prefix
    expect(
      findActiveHubSubNavHref("/performance/history/2026", nestedItems),
    ).toBe("/performance/history");
    expect(
      findActiveHubSubNavHref(
        "/performance/history/quarterly/q4",
        nestedItems,
      ),
    ).toBe("/performance/history/quarterly");
    expect(
      findActiveHubSubNavHref(
        "/performance/history/quarterly/q4",
        reversedNestedItems,
      ),
    ).toBe("/performance/history/quarterly");

    // Sibling sub-route falls back to parent prefix
    expect(findActiveHubSubNavHref("/performance/breakdown", nestedItems)).toBe(
      "/performance",
    );

    // Partial segment collision must NOT falsely match
    expect(
      findActiveHubSubNavHref("/performance-archive", nestedItems),
    ).toBeNull();
  });

  it("matches root '/' exclusively on root and never greedily matches nested routes", () => {
    const rootItems: readonly HubSubNavItem[] = [
      { href: "/", label: "Insight" },
      { href: "/signals", label: "Signals" },
    ];

    expect(findActiveHubSubNavHref("/", rootItems)).toBe("/");
    expect(findActiveHubSubNavHref("///", rootItems)).toBe("/");
    expect(findActiveHubSubNavHref("/signals", rootItems)).toBe("/signals");
    expect(findActiveHubSubNavHref("/signals/42", rootItems)).toBe("/signals");
    expect(findActiveHubSubNavHref("/unmatched", rootItems)).toBeNull();
  });

  it("returns null for null, empty, whitespace-only, or unmatched pathnames", () => {
    expect(findActiveHubSubNavHref(null, SAMPLE_ITEMS)).toBeNull();
    expect(findActiveHubSubNavHref("", SAMPLE_ITEMS)).toBeNull();
    expect(findActiveHubSubNavHref("   ", SAMPLE_ITEMS)).toBeNull();
    expect(findActiveHubSubNavHref("/settings", SAMPLE_ITEMS)).toBeNull();
  });

  it("returns null when items array is empty", () => {
    expect(findActiveHubSubNavHref("/signals", [])).toBeNull();
    expect(findActiveHubSubNavHref("/", [])).toBeNull();
    expect(findActiveHubSubNavHref(null, [])).toBeNull();
  });
});

// ── 2. <HubSubNav /> rendering, brushed-gold tokens & badges ─────────────────

describe("<HubSubNav /> rendering, brushed-gold active token & badges", () => {
  it("returns null and renders nothing when items is empty", () => {
    const { container } = render(<HubSubNav items={[]} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("hub-sub-nav")).not.toBeInTheDocument();
  });

  it("renders accessible <nav> with data-testid='hub-sub-nav', custom ariaLabel, className, and solid mobile-safe container", () => {
    const { rerender } = render(<HubSubNav items={SAMPLE_ITEMS} />);

    const defaultNav = screen.getByTestId("hub-sub-nav");
    expect(defaultNav.tagName).toBe("NAV");
    expect(defaultNav).toHaveAttribute("aria-label", "Section navigation");
    expect(defaultNav).toHaveClass("min-w-0", "max-w-full");

    const pillContainer = defaultNav.firstElementChild as HTMLElement;
    expect(pillContainer).toBeTruthy();
    expect(pillContainer.className).toContain("bg-white");
    expect(pillContainer.className).toContain("dark:bg-[#161e2e]");
    expect(pillContainer).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    rerender(
      <HubSubNav
        items={SAMPLE_ITEMS}
        ariaLabel="Research navigation"
        className="print:hidden mt-2"
      />,
    );
    const customNav = screen.getByRole("navigation", {
      name: "Research navigation",
    });
    expect(customNav).toBe(screen.getByTestId("hub-sub-nav"));
    expect(customNav).toHaveClass("print:hidden", "mt-2", "min-w-0", "max-w-full");
  });

  it("marks ONLY the active link aria-current='page' & data-active='true' with Light & Dark brushed-gold tokens", () => {
    mockedPathname = "/performance/history/2026";
    const nestedNav: readonly HubSubNavItem[] = [
      { href: "/performance", label: "Overview" },
      { href: "/performance/history", label: "History" },
      { href: "/accuracy", label: "Audit Ledger" },
    ];

    render(<HubSubNav items={nestedNav} ariaLabel="Performance navigation" />);

    const overviewLink = screen.getByRole("link", { name: "Overview" });
    const historyLink = screen.getByRole("link", { name: "History" });
    const auditLink = screen.getByRole("link", { name: "Audit Ledger" });

    // Only the longest-prefix match (/performance/history) is active
    expect(historyLink).toHaveAttribute("aria-current", "page");
    expect(historyLink).toHaveAttribute("data-active", "true");
    expect(historyLink.className).toContain("border-[var(--al-gold)]");
    expect(historyLink.className).toContain("bg-[#fef9eb]");
    expect(historyLink.className).toContain("text-[#7c5a00]");
    expect(historyLink.className).toContain("dark:bg-[#241d0c]");
    expect(historyLink.className).toContain("dark:text-[#f5d57a]");
    expect(historyLink.querySelector('span[aria-hidden="true"]')).toBeTruthy();

    // Parent & sibling links remain inactive
    for (const inactiveLink of [overviewLink, auditLink]) {
      expect(inactiveLink).not.toHaveAttribute("aria-current");
      expect(inactiveLink).toHaveAttribute("data-active", "false");
      expect(inactiveLink.className).not.toContain("bg-[#fef9eb]");
      expect(inactiveLink.className).not.toContain("dark:bg-[#241d0c]");
      expect(
        inactiveLink.querySelector('span[aria-hidden="true"]'),
      ).toBeNull();
    }
  });

  it("preserves optional title descriptions and leaves all links inactive on unmatched or null pathnames", () => {
    mockedPathname = null;
    render(
      <HubSubNav
        items={[
          {
            href: "/signals",
            label: "Signals",
            description: "Inspect verified signal cards",
          },
          { href: "/reports", label: "Reports" },
        ]}
      />,
    );

    const signalsLink = screen.getByRole("link", { name: "Signals" });
    const reportsLink = screen.getByRole("link", { name: "Reports" });

    expect(signalsLink).toHaveAttribute("title", "Inspect verified signal cards");
    expect(reportsLink).not.toHaveAttribute("title");
    expect(signalsLink).not.toHaveAttribute("aria-current");
    expect(reportsLink).not.toHaveAttribute("aria-current");
    expect(signalsLink).toHaveAttribute("data-active", "false");
    expect(reportsLink).toHaveAttribute("data-active", "false");
  });

  it("renders numeric 0, positive count, and string badges cleanly while omitting empty string and undefined badges", () => {
    mockedPathname = "/zero";
    render(
      <HubSubNav
        items={[
          { href: "/zero", label: "Zero Queue", badge: 0 },
          { href: "/count", label: "Signals", badge: 14 },
          { href: "/label", label: "Audit", badge: "NEW" },
          { href: "/empty", label: "Empty Badge", badge: "" },
          { href: "/none", label: "No Badge" },
        ]}
      />,
    );

    const zeroLink = screen.getByRole("link", { name: /Zero Queue/i });
    const countLink = screen.getByRole("link", { name: /Signals/i });
    const labelLink = screen.getByRole("link", { name: /Audit/i });
    const emptyLink = screen.getByRole("link", { name: "Empty Badge" });
    const noneLink = screen.getByRole("link", { name: "No Badge" });

    // Numeric 0 renders cleanly with tabular-nums and active brushed-gold contrast
    const zeroBadge = zeroLink.querySelector("span.tabular-nums");
    expect(zeroBadge).not.toBeNull();
    expect(zeroBadge).toHaveTextContent("0");
    expect(zeroBadge?.className).toContain("text-[#7c5a00]");
    expect(zeroBadge?.className).toContain("dark:text-[#f5d57a]");

    // Positive numeric count renders cleanly
    const countBadge = countLink.querySelector("span.tabular-nums");
    expect(countBadge).not.toBeNull();
    expect(countBadge).toHaveTextContent("14");

    // Non-empty string badge renders cleanly
    const strBadge = labelLink.querySelector("span.tabular-nums");
    expect(strBadge).not.toBeNull();
    expect(strBadge).toHaveTextContent("NEW");

    // Empty string & undefined omit badge spans completely
    expect(emptyLink.querySelector("span.tabular-nums")).toBeNull();
    expect(noneLink.querySelector("span.tabular-nums")).toBeNull();
  });

  it("updates active link state reactively when pathname transitions between tabs", () => {
    mockedPathname = "/tickers";
    const { rerender } = render(
      <HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />,
    );

    expect(screen.getByRole("link", { name: "Single Stock" })).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByRole("link", { name: "Sectors" })).toHaveAttribute(
      "data-active",
      "false",
    );

    mockedPathname = "/sectors";
    rerender(<HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />);

    expect(screen.getByRole("link", { name: "Single Stock" })).toHaveAttribute(
      "data-active",
      "false",
    );
    expect(
      screen.getByRole("link", { name: "Single Stock" }),
    ).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Sectors" })).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(screen.getByRole("link", { name: "Sectors" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

// ── 3. Tactile Desk Audio Cues ───────────────────────────────────────────────

describe("<HubSubNav /> opt-in tactile desk audio", () => {
  it("fires playDeskSound('tick') when clicking an inactive tab and stays silent on the already-active tab", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    mockedPathname = "/signals";

    render(<HubSubNav items={SAMPLE_ITEMS} />);

    const signalsLink = screen.getByRole("link", { name: "Signal History" });
    const reportsLink = screen.getByRole("link", { name: "Sector Reports" });
    const overviewLink = screen.getByRole("link", { name: "Overview" });

    // Clicking the already-active tab is a silent no-op
    fireEvent.click(signalsLink);
    expect(playSpy).not.toHaveBeenCalled();

    // Clicking inactive tabs triggers tactile "tick"
    fireEvent.click(reportsLink);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    fireEvent.click(overviewLink);
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(playSpy).toHaveBeenLastCalledWith("tick");

    // Clicking active tab again remains silent
    fireEvent.click(signalsLink);
    expect(playSpy).toHaveBeenCalledTimes(2);
  });

  it("respects opt-in desk audio mute default end-to-end and synthesizes tick cue only when enabled", () => {
    const audio = installMockAudioContext();
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");
    mockedPathname = "/signals";

    try {
      render(<HubSubNav items={SAMPLE_ITEMS} />);
      const activeLink = screen.getByRole("link", { name: "Signal History" });
      const inactiveLink = screen.getByRole("link", { name: "Sector Reports" });

      // 1. Muted by default -> calls playDeskSound("tick") on inactive click, synthesizes 0 oscillators
      fireEvent.click(inactiveLink);
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(audio.oscillators).toHaveLength(0);

      // 2. Opt-in enabled -> inactive click synthesizes 880Hz tick oscillator
      act(() => {
        setDeskSoundEnabled(true);
      });
      fireEvent.click(inactiveLink);
      expect(playSpy).toHaveBeenCalledTimes(2);
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        2.5,
      );

      // 3. Even when audio is enabled, clicking already-active tab remains completely silent
      fireEvent.click(activeLink);
      expect(playSpy).toHaveBeenCalledTimes(2);
      expect(audio.oscillators).toHaveLength(1);
    } finally {
      audio.restore();
    }
  });
});

// ── 4. Solid museum-editorial craft invariants ───────────────────────────────

describe("<HubSubNav /> zero .al-glass & zero backdrop-blur craft invariants", () => {
  it("renders zero .al-glass and zero backdrop-blur across active, badged, and unmatched DOM states", () => {
    mockedPathname = "/signals";
    const { container, rerender } = render(
      <HubSubNav
        ariaLabel="Research sections"
        items={[
          { href: "/signals", label: "Signals", badge: 12 },
          { href: "/reports", label: "Reports", badge: 0 },
          { href: "/performance", label: "Track Record", badge: "LIVE" },
        ]}
      />,
    );

    assertDomZeroGlassOrBlur(container);

    // Also verify unmatched state
    mockedPathname = "/other";
    rerender(
      <HubSubNav
        ariaLabel="Research sections"
        items={[
          { href: "/signals", label: "Signals", badge: 12 },
          { href: "/reports", label: "Reports", badge: 0 },
        ]}
      />,
    );
    assertDomZeroGlassOrBlur(container);
  });

  it("enforces zero .al-glass and zero backdrop-blur tokens statically in HubSubNav.tsx", () => {
    const sourcePath = path.resolve(__dirname, "../components/HubSubNav.tsx");
    const source = fs.readFileSync(sourcePath, "utf8");
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
  });
});
