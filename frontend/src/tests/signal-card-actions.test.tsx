/**
 * Track 147A — SignalCard 1-Click Actions, Zero-API Personal In Book Badge &
 * Pure Citation-Stripped Markdown Digest Helper (88th Vitest Suite).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SignalCardItem,
  buildSignalCardBriefMarkdown,
} from "@/components/SignalCard";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  readPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import type { SignalCard } from "@/types/api";

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1471,
    ticker: "NVDA",
    run_id: "run-1471",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries accelerate hyperscaler datacenter revenue [SOURCE: SEC NVDA 10-Q p.14].",
    key_catalyst:
      "**Hyperscaler capex** revisions rose 18% YoY alongside booked CoWoS wafers [SOURCE: Reuters].",
    key_risk:
      "Daily close below **$180.00** invalidates breakout structure [SOURCE: Technicals].",
    confidence: 0.86,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer capacity expansion" },
    ],
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/nvda-10q",
        title: "NVIDIA Q1 Form 10-Q",
        domain: "sec.gov",
        verified: true,
      },
      {
        id: "src-2",
        url: "https://www.reuters.com/nvda-cowos",
        title: "TSMC CoWoS ramp",
        domain: "reuters.com",
      },
      {
        id: "src-3",
        url: "https://unverified.example/rumor",
        title: "Unverified blog post",
        domain: "unverified.example",
        verified: false,
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-20T10:00:00Z",
    status: "published",
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── 1. Pure buildSignalCardBriefMarkdown Helper ───────────────────────────────

describe("buildSignalCardBriefMarkdown", () => {
  it("formats a complete institutional Markdown digest with desk, conviction, evidence, thesis, catalyst, risk, and verified source count", () => {
    const md = buildSignalCardBriefMarkdown(makeCard(), "Supply Chain");

    expect(md).toBe(
      [
        "# NVDA · BULLISH Signal (#1471)",
        "Desk: Supply Chain · Conviction: 4/5 · Evidence: 86%",
        "",
        "Blackwell rack deliveries accelerate hyperscaler datacenter revenue.",
        "",
        "- Catalyst: Hyperscaler capex revisions rose 18% YoY alongside booked CoWoS wafers.",
        "- Risk: Daily close below $180.00 invalidates breakout structure.",
        "",
        "Verified sources: 2",
      ].join("\n"),
    );
  });

  it("strips [SOURCE: ...] markers, truncated trailing source tags, and inline bold/italic markdown cleanly", () => {
    const dirtyCard = makeCard({
      id: 204,
      ticker: "0700.HK",
      signal: "BEARISH",
      conviction: 3,
      confidence: 0.79,
      one_line:
        "* **WeChat Ads** face macro drag __near term__ [SOURCE: HKEX Interim Report p.8].",
      key_catalyst:
        "Mini-shop GMV accelerates in Q4 [SOURCE: Earnings Call",
      key_risk:
        "Breakout above **HK$540.00** invalidates caution [SOURCE: Chart Desk].",
    });

    const md = buildSignalCardBriefMarkdown(dirtyCard, " **Risk** [SOURCE: Desk] ");

    expect(md).toContain("# 0700.HK · BEARISH Signal (#204)");
    expect(md).toContain("Desk: Risk · Conviction: 3/5 · Evidence: 79%");
    expect(md).toContain("WeChat Ads face macro drag near term.");
    expect(md).toContain("- Catalyst: Mini-shop GMV accelerates in Q4");
    expect(md).toContain(
      "- Risk: Breakout above HK$540.00 invalidates caution.",
    );
    expect(md).not.toContain("[SOURCE:");
    expect(md).not.toContain("**");
    expect(md).not.toContain("__");
  });

  it("formats a minimal card cleanly when all optional fields are null or unstated", () => {
    const minimalCard = makeCard({
      id: 99,
      ticker: "aapl",
      signal: "NEUTRAL",
      conviction: null,
      conviction_stated: false,
      confidence: null,
      one_line: null,
      key_catalyst: null,
      key_risk: null,
      sources: null,
    });

    const md = buildSignalCardBriefMarkdown(minimalCard);

    expect(md).toBe(
      ["# AAPL · NEUTRAL Signal (#99)", "", "Verified sources: 0"].join("\n"),
    );
    expect(md).not.toContain("Desk:");
    expect(md).not.toContain("Conviction:");
    expect(md).not.toContain("Evidence:");
    expect(md).not.toContain("- Catalyst:");
    expect(md).not.toContain("- Risk:");
    expect(md).not.toContain("NaN");
  });

  it("normalizes confidence across 0-1, 0-10, and 0-100 scales and supports single-bullet cards", () => {
    const tenScale = buildSignalCardBriefMarkdown(
      makeCard({
        id: 301,
        confidence: 8.5,
        key_risk: null,
        sources: [],
      }),
    );
    expect(tenScale).toContain("Conviction: 4/5 · Evidence: 85%");
    expect(tenScale).toContain("- Catalyst:");
    expect(tenScale).not.toContain("- Risk:");
    expect(tenScale).toContain("Verified sources: 0");

    const hundredScale = buildSignalCardBriefMarkdown(
      makeCard({
        id: 302,
        confidence: 92,
        key_catalyst: null,
      }),
    );
    expect(hundredScale).toContain("Evidence: 92%");
    expect(hundredScale).not.toContain("- Catalyst:");
    expect(hundredScale).toContain("- Risk:");
  });
});

// ── 2. Zero-API Personal In Book Badge ────────────────────────────────────────

describe("SignalCardItem Zero-API personal In Book badge", () => {
  it("hides signal-card-in-book-${card.id} when ticker is not held in portfolio", () => {
    upsertPortfolioHolding({
      ticker: "MSFT",
      shares: 10,
      avgCost: 420,
      currency: "USD",
    });

    render(<SignalCardItem card={makeCard({ id: 501, ticker: "NVDA" })} />);

    expect(
      screen.queryByTestId("signal-card-in-book-501"),
    ).not.toBeInTheDocument();
  });

  it("shows compact solid emerald In Book pill beside CardTitle/reviewed badge for held US stocks and updates live on store changes", () => {
    render(
      <SignalCardItem
        card={makeCard({ id: 502, ticker: "NVDA" })}
        reviewedToday
      />,
    );

    expect(
      screen.queryByTestId("signal-card-in-book-502"),
    ).not.toBeInTheDocument();

    act(() => {
      upsertPortfolioHolding({
        ticker: "nvda",
        shares: 25,
        avgCost: 138.5,
        currency: "USD",
      });
    });

    const badge = screen.getByTestId("signal-card-in-book-502");
    expect(badge).toBeInTheDocument();
    expect(badge.textContent?.trim()).toBe("In Book");
    expect(badge).toHaveClass("bg-emerald-50", "text-emerald-800");
    expect(badge.className).toContain("dark:bg-[#0f2922]");
    expect(badge.className).not.toContain("al-glass");
    expect(badge.className).not.toContain("backdrop-blur");

    // Placed beside CardTitle and signal-card-reviewed-badge in the same header row
    const reviewed = screen.getByTestId("signal-card-reviewed-badge");
    expect(badge.parentElement).toBe(reviewed.parentElement);

    // Clearing portfolio hides the badge reactively
    act(() => {
      clearPortfolioState();
    });
    expect(
      screen.queryByTestId("signal-card-in-book-502"),
    ).not.toBeInTheDocument();
  });

  it("canonicalizes HKEX holdings bidirectionally (700.HK === 0700.HK and 5.HK === 0005.HK)", () => {
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 352,
      currency: "HKD",
    });
    upsertPortfolioHolding({
      ticker: "0005.HK",
      shares: 400,
      avgCost: 84,
      currency: "HKD",
    });

    const { rerender } = render(
      <SignalCardItem card={makeCard({ id: 503, ticker: "0700.HK" })} />,
    );
    expect(screen.getByTestId("signal-card-in-book-503")).toHaveTextContent(
      "In Book",
    );

    rerender(<SignalCardItem card={makeCard({ id: 504, ticker: "5.HK" })} />);
    expect(screen.getByTestId("signal-card-in-book-504")).toHaveTextContent(
      "In Book",
    );
  });

  it("enforces strict zero $/share leaks on In Book badge and preserves single card link semantics", () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 42,
      avgCost: 135.75,
      currency: "USD",
    });

    render(<SignalCardItem card={makeCard({ id: 505, ticker: "NVDA" })} />);

    const badge = screen.getByTestId("signal-card-in-book-505");
    expect(badge.tagName).toBe("SPAN");
    expect(badge.textContent?.trim()).toBe("In Book");
    expect(badge.textContent).not.toMatch(/\$|HK\$|42|135|sh\b/i);
    expect(badge.getAttribute("title") ?? "").not.toMatch(/\$|HK\$|42|135|sh\b/i);
    expect(badge.getAttribute("aria-label") ?? "").not.toMatch(
      /\$|HK\$|42|135|sh\b/i,
    );

    // Strictly one link on the card so existing screen.getByRole("link") contracts hold
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/signals/505");
  });
});

// ── 3. 1-Click ★ Pin / Pinned Toggle ──────────────────────────────────────────

describe("SignalCardItem 1-click Pin / Pinned toggle", () => {
  it("renders signal-card-pin-${card.id} outside <a> with print:hidden, Star icon, and aria-pressed='false' by default", () => {
    render(<SignalCardItem card={makeCard({ id: 601, ticker: "NVDA" })} />);

    const pinBtn = screen.getByTestId("signal-card-pin-601");
    expect(pinBtn.tagName).toBe("BUTTON");
    expect(pinBtn.closest("a")).toBeNull();
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn).toHaveClass("print:hidden");
    expect(pinBtn.className).not.toContain("al-chip-btn");
    expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    expect(pinBtn.textContent?.trim()).toBe("Pin");
    expect(pinBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("toggles pin state with brushed-gold active pill, plays tick sound, and persists to pinned-tickers-store", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<SignalCardItem card={makeCard({ id: 602, ticker: "NVDA" })} />);

    const pinBtn = screen.getByTestId("signal-card-pin-602");
    fireEvent.click(pinBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(readPinnedTickers()).toEqual(["NVDA"]);

    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn.textContent?.trim()).toBe("Pinned");
    expect(pinBtn.className).toContain("border-[var(--al-gold)]");
    expect(pinBtn.className).toContain("bg-[#fef9eb]");
    expect(pinBtn.className).toContain("text-[#7c5a00]");
    expect(pinBtn.className).toContain("dark:bg-[#241d0c]");
    expect(pinBtn.className).toContain("dark:text-[#f5d57a]");
    expect(pinBtn.className).not.toContain("al-chip-btn");
  });

  it("unpins cleanly on second click and stays synced with external pinned-tickers-store updates", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(<SignalCardItem card={makeCard({ id: 603, ticker: "MSFT" })} />);

    const pinBtn = screen.getByTestId("signal-card-pin-603");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(readPinnedTickers()).toEqual(["MSFT"]);

    soundSpy.mockClear();
    fireEvent.click(pinBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(pinBtn.textContent?.trim()).toBe("Pin");
    expect(pinBtn.className).not.toContain("bg-[#fef9eb]");
    expect(readPinnedTickers()).toEqual([]);

    // External store pin updates button reactively
    act(() => {
      togglePinnedTicker("MSFT");
    });
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn.textContent?.trim()).toBe("Pinned");
  });

  it("canonicalizes HKEX tickers on pin and unpins legacy unpadded HKEX entries cleanly", () => {
    render(<SignalCardItem card={makeCard({ id: 604, ticker: "700.HK" })} />);

    const pinBtn = screen.getByTestId("signal-card-pin-604");
    fireEvent.click(pinBtn);
    expect(readPinnedTickers()).toEqual(["0700.HK"]);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");

    // Simulate legacy unpadded entry already stored in pinned-tickers-store
    act(() => {
      clearPinnedTickers();
      togglePinnedTicker("700.HK");
    });
    expect(readPinnedTickers()).toEqual(["700.HK"]);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");

    // Clicking unpins the existing legacy entry without duplicating
    fireEvent.click(pinBtn);
    expect(readPinnedTickers()).toEqual([]);
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
  });
});

// ── 4. 1-Click Copy Brief Button ──────────────────────────────────────────────

describe("SignalCardItem 1-click Copy Brief button", () => {
  it("copies citation-stripped Markdown brief, plays tick, and flips to solid emerald single-SVG Copied (zero duplicate ✓) outside <a>", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const card = makeCard({ id: 701, ticker: "NVDA" });
    render(<SignalCardItem card={card} deskLabel="Supply Chain" />);

    const copyBtn = screen.getByTestId("signal-card-copy-701");
    expect(copyBtn.tagName).toBe("BUTTON");
    expect(copyBtn.closest("a")).toBeNull();
    expect(copyBtn).toHaveClass("print:hidden");
    expect(copyBtn.textContent?.trim()).toBe("Copy Brief");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy).toHaveBeenCalledWith(
      buildSignalCardBriefMarkdown(card, "Supply Chain"),
    );
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("✓");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.className).toContain("bg-emerald-600");
    expect(copyBtn.className).toContain("border-emerald-600");
    expect(copyBtn.className).toContain("text-white");
    expect(copyBtn.className).toContain("dark:bg-emerald-500");
  });

  it("holds emerald Copied state for 2000ms before reverting and clears pending timer cleanly on unmount", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { unmount } = render(
      <SignalCardItem card={makeCard({ id: 702, ticker: "NVDA" })} />,
    );

    const copyBtn = screen.getByTestId("signal-card-copy-702");

    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    act(() => {
      vi.advanceTimersByTime(1900);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copy Brief");
    expect(copyBtn).toHaveAttribute("data-copied", "false");

    // Re-trigger copy and unmount before 2000ms expires -> cleans up timeout
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    clearTimeoutSpy.mockClear();
    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  it("does not flip to Copied or play sound when clipboard copy fails, and resets Copied when card.id changes", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { rerender } = render(
      <SignalCardItem card={makeCard({ id: 703, ticker: "NVDA" })} />,
    );

    const copyBtn = screen.getByTestId("signal-card-copy-703");
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(copyBtn.textContent?.trim()).toBe("Copy Brief");
    expect(copyBtn).toHaveAttribute("data-copied", "false");

    // Succeed on second click, then swap to a different card id -> resets cleanly
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(copyBtn.textContent?.trim()).toBe("Copied");

    rerender(<SignalCardItem card={makeCard({ id: 704, ticker: "MSFT" })} />);
    const nextCopyBtn = screen.getByTestId("signal-card-copy-704");
    expect(nextCopyBtn.textContent?.trim()).toBe("Copy Brief");
    expect(nextCopyBtn).toHaveAttribute("data-copied", "false");
  });
});

// ── 5. Strict UI Craft, Backward Compatibility & CI Guards ────────────────────

describe("SignalCardItem UI craft, zero-blur & backward-compatibility guards", () => {
  it("enforces zero .al-glass and zero backdrop-blur in source and rendered DOM while preserving all legacy SignalCard controls", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../components/SignalCard.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur\b/);

    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 360,
      currency: "HKD",
    });
    togglePinnedTicker("0700.HK");

    const onQuickBrief = vi.fn();
    const { container } = render(
      <SignalCardItem
        card={makeCard({ id: 801, ticker: "0700.HK" })}
        deskLabel="Momentum"
        reviewedToday
        onQuickBrief={onQuickBrief}
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByTestId("signal-card-copy-801"));
    });

    // Zero .al-glass and zero backdrop-blur anywhere in rendered DOM
    expect(container.querySelector(".al-glass")).toBeNull();
    expect(container.innerHTML).not.toContain("al-glass");
    expect(container.innerHTML).not.toContain("backdrop-blur");

    // All new & legacy controls present and properly isolated outside <a>
    expect(screen.getByTestId("signal-card-in-book-801")).toHaveTextContent(
      "In Book",
    );
    expect(screen.getByTestId("signal-card-reviewed-badge")).toHaveTextContent(
      "✓",
    );
    expect(screen.getByTestId("signal-card-desk-badge")).toHaveTextContent(
      "Momentum",
    );

    const pinBtn = screen.getByTestId("signal-card-pin-801");
    const copyBtn = screen.getByTestId("signal-card-copy-801");
    const askBtn = screen.getByTestId("signal-card-ask-801");
    const briefBtn = screen.getByTestId("signal-card-30s-btn");

    for (const control of [pinBtn, copyBtn, askBtn, briefBtn]) {
      expect(control.closest("a")).toBeNull();
    }
    expect(pinBtn.parentElement).toBe(askBtn.parentElement);
    expect(copyBtn.parentElement).toBe(askBtn.parentElement);
    expect(briefBtn.parentElement).toBe(askBtn.parentElement);

    fireEvent.click(briefBtn);
    expect(onQuickBrief).toHaveBeenCalledWith("0700.HK");
  });
});
