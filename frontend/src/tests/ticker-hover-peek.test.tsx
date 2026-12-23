/**
 * Unit tests for Cycle 72 Track 72A — Contextual 250ms Floating Hover Peek Cards:
 * - 250ms hover intent delay (hidden at 100ms, visible at 260ms)
 * - Early mouseLeave, mouseDown, and click cancellation
 * - Escape keydown and window scroll dismissal
 * - Coarse-pointer (touch device) suppression
 * - 100% solid opaque luxury editorial surface (zero `al-glass`, `pointer-events-none`, portal to document.body)
 * - `[SOURCE: ...]` and markdown `**` sanitization on thesis previews
 * - HKEX `HK$` spot formatting, `HKEX` badge, bilingual subtitle, and amber `Gap +3.5%` threshold pill
 * - Evidence score normalization (0–1 and 0–100) + 5-segment SVG conviction bar
 * - Smart viewport clamping (right edge, left edge, and flip-above when near bottom edge)
 * - Zero wrapper overhead when disabled or when signal, thesis, and spotPrice are all absent
 */

import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  TickerHoverPeek,
  computeHoverPeekPosition,
  normalizeEvidencePct,
  sanitizePeekThesis,
} from "@/components/TickerHoverPeek";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  removeTickerAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  removePortfolioHolding,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import {
  clearTickerNotes,
  removeTickerNote,
  saveTickerNote,
} from "@/lib/ticker-notes-store";

function mockViewport(width: number, height: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });
}

function mockCoarsePointer(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(pointer: coarse)" ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function mockElementRect(
  el: Element,
  rect: { top: number; bottom: number; left: number; width?: number; height?: number },
) {
  const width = rect.width ?? 120;
  const height = rect.height ?? rect.bottom - rect.top;
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    x: rect.left,
    y: rect.top,
    top: rect.top,
    bottom: rect.bottom,
    left: rect.left,
    right: rect.left + width,
    width,
    height,
    toJSON: () => ({}),
  } as DOMRect);
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  mockViewport(1280, 800);
  mockCoarsePointer(false);
});

afterEach(() => {
  cleanup();
  clearTickerNotes();
  clearPortfolioState();
  clearAllLevelAlerts();
  clearPinnedTickers();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("TickerHoverPeek", () => {
  it("enforces the 250ms hover intent delay (not visible at 100ms, visible at 260ms) with a 100% solid opaque portal surface", () => {
    render(
      <TickerHoverPeek
        ticker="NVDA"
        displayName="NVIDIA"
        market="us"
        signal="BULLISH"
        conviction={4}
        evidenceScore={0.86}
        spotPrice={196.4}
        changePct={1.4}
        thesis="Blackwell rack shipments accelerate into Q3."
        deskSummary="3 Bull · 1 Hold"
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    fireEvent.mouseEnter(link);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(160);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(card).toBeInTheDocument();
    expect(card.parentElement).toBe(document.body);
    expect(card).toHaveAttribute("role", "tooltip");
    expect(card).toHaveAttribute("data-ticker", "NVDA");
    expect(card).toHaveAttribute("data-placement", "below");

    // 100% solid opaque surface: zero al-glass, w-80 (320px), pointer-events-none, opacity: 1, isolation: isolate
    expect(card.className).not.toContain("al-glass");
    expect(card.className).not.toContain("backdrop-blur");
    expect(card.className).toContain("w-80");
    expect(card.className).not.toContain("w-72");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("opacity-100");
    expect(card.className).toContain("pointer-events-none");
    expect(card.className).toContain("print:hidden");
    expect(card.style.opacity).toBe("1");
    expect(card.style.isolation).toBe("isolate");

    // Content assertions
    expect(within(card).getByTestId("ticker-hover-peek-market")).toHaveTextContent("US");
    expect(within(card).getByText("NVIDIA")).toBeInTheDocument();
    expect(within(card).getByTestId("ticker-hover-peek-signal")).toHaveTextContent("BULLISH");
    expect(within(card).getByTestId("ticker-hover-peek-signal")).toHaveAttribute(
      "data-signal-tone",
      "bullish",
    );
    expect(within(card).getByTestId("ticker-hover-peek-spot")).toHaveTextContent("$196.40");
    expect(within(card).getByTestId("ticker-hover-peek-change")).toHaveTextContent("+1.4%");
    expect(within(card).queryByTestId("ticker-hover-peek-gap")).not.toBeInTheDocument();

    // 5-segment inline SVG conviction bar + normalized evidence %
    const convictionEl = within(card).getByTestId("ticker-hover-peek-conviction");
    expect(convictionEl).toHaveTextContent("4/5");
    expect(convictionEl.querySelectorAll("svg rect")).toHaveLength(5);
    expect(within(card).getByTestId("ticker-hover-peek-evidence")).toHaveTextContent("Evid 86%");

    // Footer
    expect(within(card).getByText("3 Bull · 1 Hold")).toBeInTheDocument();
    const footerHint = within(card).getByText("Open Desk →");
    expect(footerHint).toBeInTheDocument();
    expect(footerHint.className).toContain("shrink-0");
    expect(footerHint.className).toContain("whitespace-nowrap");
  });

  it("renders 3-way consensus breakdown ('1 Bull · 2 Hold · 1 Bear') cleanly alongside 'Open Desk →' on the widened 320px (w-80) card", () => {
    render(
      <TickerHoverPeek
        ticker="MSFT"
        displayName="Microsoft"
        market="us"
        signal="NEUTRAL"
        conviction={3.5}
        evidenceScore={84}
        spotPrice={448.2}
        changePct={0.8}
        thesis="Azure backlog stays resilient while capex ramps."
        deskSummary="1 Bull · 2 Hold · 1 Bear"
      >
        <a href="/tickers?ticker=MSFT">MSFT</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "MSFT" });
    mockElementRect(link.parentElement!, { top: 100, bottom: 132, left: 80 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(card.className).toContain("w-80");
    const deskSummaryEl = within(card).getByTestId(
      "ticker-hover-peek-desk-summary",
    );
    expect(deskSummaryEl).toHaveTextContent("1 Bull · 2 Hold · 1 Bear");
    const footerHintEl = within(card).getByTestId(
      "ticker-hover-peek-footer-hint",
    );
    expect(footerHintEl).toHaveTextContent("Open Desk →");
    expect(footerHintEl.className).toContain("shrink-0");
    expect(footerHintEl.className).toContain("whitespace-nowrap");
    expect(card.textContent).not.toContain("Click to open Decision Desk");
  });

  it("cancels opening on early mouseLeave and dismisses immediately on mouseDown or click", () => {
    render(
      <TickerHoverPeek
        ticker="MSFT"
        signal="NEUTRAL"
        spotPrice={448.2}
        thesis="Steady cloud backlog."
      >
        <a href="/tickers?ticker=MSFT">MSFT</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "MSFT" });
    mockElementRect(link.parentElement!, { top: 100, bottom: 130, left: 80 });

    // Hover then leave before 250ms
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(150);
    });
    fireEvent.mouseLeave(link);
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    // Hover to open, then mouseDown dismisses immediately
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.getByTestId("ticker-hover-peek")).toBeInTheDocument();

    fireEvent.mouseDown(link);
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();
  });

  it("dismisses immediately on Escape keydown and window scroll", () => {
    render(
      <TickerHoverPeek
        ticker="LLY"
        signal="BEARISH"
        conviction={3}
        evidenceScore={82}
        spotPrice={785.0}
        thesis="Valuation multiple compression risk."
      >
        <a href="/tickers?ticker=LLY">LLY</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "LLY" });
    mockElementRect(link.parentElement!, { top: 140, bottom: 170, left: 120 });

    // Open and dismiss via Escape
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });
    const card = screen.getByTestId("ticker-hover-peek");
    expect(card).toBeInTheDocument();
    expect(within(card).getByTestId("ticker-hover-peek-signal")).toHaveAttribute(
      "data-signal-tone",
      "bearish",
    );
    expect(within(card).getByTestId("ticker-hover-peek-evidence")).toHaveTextContent(
      "Evid 82%",
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();

    // Re-open and dismiss via window scroll
    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(screen.getByTestId("ticker-hover-peek")).toBeInTheDocument();

    fireEvent.scroll(window);
    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();
  });

  it("suppresses hover peek completely on coarse-pointer touch devices", () => {
    mockCoarsePointer(true);

    render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="High-conviction AI compute demand."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.queryByTestId("ticker-hover-peek")).not.toBeInTheDocument();
  });

  it("sanitizes [SOURCE: ...] markers and markdown ** leaks from thesis preview", () => {
    render(
      <TickerHoverPeek
        ticker="AMD"
        signal="BULLISH"
        thesis="**MI350X** ramp offsets PC softness [SOURCE: SEC 10-Q p.14] with **gross margin** expansion [SOURCE: Reuters]."
      >
        <a href="/tickers?ticker=AMD">AMD</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "AMD" });
    mockElementRect(link.parentElement!, { top: 100, bottom: 130, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const thesisEl = screen.getByTestId("ticker-hover-peek-thesis");
    expect(thesisEl).toHaveTextContent(
      "MI350X ramp offsets PC softness with gross margin expansion.",
    );
    expect(thesisEl.textContent).not.toContain("[SOURCE:");
    expect(thesisEl.textContent).not.toContain("**");
    expect(thesisEl.className).toContain("line-clamp-2");
  });

  it("formats HKEX tickers with HK$ spot price, HKEX badge, bilingual subtitle, and amber Gap +3.5% pill", () => {
    render(
      <TickerHoverPeek
        ticker="0700.HK"
        displayName="Tencent 騰訊"
        signal="BULLISH"
        conviction={4.5}
        evidenceScore={0.91}
        spotPrice={388.2}
        changePct={3.5}
        thesis="WeChat mini-game monetization outpaces consensus."
        deskSummary="4 Bull"
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "0700.HK" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 150, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(card).toHaveAttribute("data-ticker", "0700.HK");
    expect(within(card).getByTestId("ticker-hover-peek-market")).toHaveTextContent("HKEX");
    expect(within(card).getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(within(card).getByTestId("ticker-hover-peek-spot")).toHaveTextContent("HK$388.20");

    const gapPill = within(card).getByTestId("ticker-hover-peek-gap");
    expect(gapPill).toHaveTextContent("Gap +3.5%");
    expect(gapPill.style.backgroundColor).toBe("var(--al-amber-bg)");
    expect(gapPill.style.color).toBe("var(--al-amber-fg)");

    expect(within(card).getByTestId("ticker-hover-peek-conviction")).toHaveTextContent("4.5/5");
    expect(within(card).getByTestId("ticker-hover-peek-evidence")).toHaveTextContent("Evid 91%");
  });

  it("clamps card left coordinate inside [12, innerWidth - 320 - 12] and flips above when bottom would overflow viewport", () => {
    mockViewport(1024, 600);

    // 1. Right-edge clamp + bottom-edge flip above
    render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="Near bottom-right corner."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 520, bottom: 550, left: 950 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    // maxLeft = 1024 - 320 - 12 = 692
    expect(card.style.left).toBe("692px");
    // Flip above: 520 - 180 - 8 = 332
    expect(card).toHaveAttribute("data-placement", "above");
    expect(card.style.top).toBe("332px");

    // 2. Direct helper verification for left-edge clamp & standard below placement
    expect(
      computeHoverPeekPosition(
        { top: 100, bottom: 130, left: -10, width: 100 },
        1024,
        800,
      ),
    ).toEqual({ top: 138, left: 12, placement: "below" });
  });

  it("renders children untouched with zero wrapper overhead when disabled or when signal, thesis, and spotPrice are all missing", () => {
    const { container: emptyContainer } = render(
      <TickerHoverPeek ticker="PLTR">
        <a href="/tickers?ticker=PLTR" data-testid="bare-link-empty">
          PLTR
        </a>
      </TickerHoverPeek>,
    );
    expect(emptyContainer.firstElementChild).toBe(
      screen.getByTestId("bare-link-empty"),
    );

    cleanup();

    const { container: disabledContainer } = render(
      <TickerHoverPeek
        ticker="NVDA"
        signal="BULLISH"
        spotPrice={196.4}
        thesis="Disabled peek."
        disabled
      >
        <a href="/tickers?ticker=NVDA" data-testid="bare-link-disabled">
          NVDA
        </a>
      </TickerHoverPeek>,
    );
    expect(disabledContainer.firstElementChild).toBe(
      screen.getByTestId("bare-link-disabled"),
    );
  });

  it("normalizes evidence scores across 0–1 and 0–100 scales and sanitizes markdown links", () => {
    expect(normalizeEvidencePct(0.864)).toBe(86);
    expect(normalizeEvidencePct(1)).toBe(100);
    expect(normalizeEvidencePct(88)).toBe(88);
    expect(normalizeEvidencePct(120)).toBe(100);
    expect(normalizeEvidencePct(-5)).toBeNull();
    expect(normalizeEvidencePct(null)).toBeNull();

    expect(
      sanitizePeekThesis(
        "Check [SEC 10-K](https://sec.gov/10k) and **guidance** [SOURCE: Filing #2].",
      ),
    ).toBe("Check SEC 10-K and guidance.");
  });

  it("renders a live brushed-gold hover-peek-note snippet with zero al-glass when a private ticker note exists and updates reactively", () => {
    saveTickerNote("700", "Wait for HKEX pullback near HK$360 before adding.");

    render(
      <TickerHoverPeek
        ticker="0700.HK"
        displayName="Tencent 騰訊"
        signal="BULLISH"
        conviction={4}
        evidenceScore={0.9}
        spotPrice={388.2}
        thesis="WeChat monetization accelerates."
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "0700.HK" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    const noteRow = within(card).getByTestId("hover-peek-note");
    expect(noteRow).toHaveTextContent(
      "My note: Wait for HKEX pullback near HK$360 before adding.",
    );
    expect(noteRow.querySelector("svg")).not.toBeNull();
    expect(noteRow.innerHTML).toContain("line-clamp-1");
    expect(card.className).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Live reactive update & removal while hover peek is open
    act(() => {
      saveTickerNote("0700.HK", "Trim 25% above HK$420 resistance.");
    });
    expect(within(card).getByTestId("hover-peek-note")).toHaveTextContent(
      "My note: Trim 25% above HK$420 resistance.",
    );

    act(() => {
      removeTickerNote("0700.HK");
    });
    expect(within(card).queryByTestId("hover-peek-note")).not.toBeInTheDocument();
  });

  it("omits hover-peek-note completely when the hovered ticker has no saved private note", () => {
    saveTickerNote("NVDA", "CoWoS supply check on earnings.");

    render(
      <TickerHoverPeek
        ticker="MSFT"
        displayName="Microsoft"
        signal="BULLISH"
        conviction={4}
        spotPrice={448.2}
        thesis="Azure backlog stays strong."
      >
        <a href="/tickers?ticker=MSFT">MSFT</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "MSFT" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(within(card).queryByTestId("hover-peek-note")).not.toBeInTheDocument();
    expect(card.innerHTML).not.toContain("al-glass");
  });

  // ── Cycle 108 Track 108C: Zero-API-Call Personal Context Strip ────────────

  it("hides hover-peek-personal-strip completely when the hovered ticker is unowned, unalerted, and unpinned (even if other tickers have state)", () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 20, avgCost: 140 });
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 180,
      direction: "below",
    });
    togglePinnedTicker("NVDA");

    render(
      <TickerHoverPeek
        ticker="MSFT"
        displayName="Microsoft"
        signal="BULLISH"
        conviction={4}
        spotPrice={448.2}
        thesis="Azure backlog remains resilient."
      >
        <a href="/tickers?ticker=MSFT">MSFT</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "MSFT" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(
      within(card).queryByTestId("hover-peek-personal-strip"),
    ).not.toBeInTheDocument();
    expect(
      within(card).queryByTestId("hover-peek-in-book"),
    ).not.toBeInTheDocument();
    expect(
      within(card).queryByTestId("hover-peek-alerts"),
    ).not.toBeInTheDocument();
    expect(
      within(card).queryByTestId("hover-peek-pinned"),
    ).not.toBeInTheDocument();
    expect(card.innerHTML).not.toContain("al-glass");
  });

  it("renders In Book · N sh, singular '1 Alert' -> plural '3 Alerts', and ★ Pinned directly above the thesis/note block for US tickers", () => {
    upsertPortfolioHolding({ ticker: "nvda", shares: 25, avgCost: 135.5 });
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 185,
      direction: "below",
    });
    togglePinnedTicker("NVDA");
    saveTickerNote("NVDA", "Hold through Blackwell rack ramp.");

    render(
      <TickerHoverPeek
        ticker="NVDA"
        displayName="NVIDIA"
        market="us"
        signal="BULLISH"
        conviction={4}
        evidenceScore={0.88}
        spotPrice={196.4}
        thesis="Blackwell rack shipments accelerate into Q3."
      >
        <a href="/tickers?ticker=NVDA">NVDA</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "NVDA" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 152, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    const strip = within(card).getByTestId("hover-peek-personal-strip");
    expect(strip.className).toContain("flex");
    expect(strip.className).toContain("flex-wrap");
    expect(strip.className).toContain("items-center");
    expect(strip.className).toContain("gap-1.5");

    // Placed cleanly right above the thesis and note blocks
    const thesisEl = within(card).getByTestId("ticker-hover-peek-thesis");
    const noteEl = within(card).getByTestId("hover-peek-note");
    expect(
      strip.compareDocumentPosition(thesisEl) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      strip.compareDocumentPosition(noteEl) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Emerald In Book badge
    const inBook = within(strip).getByTestId("hover-peek-in-book");
    expect(inBook).toHaveTextContent("In Book · 25 sh");
    expect(inBook.className).toContain("border-emerald-500/35");
    expect(inBook.className).toContain("bg-emerald-50");
    expect(inBook.className).toContain("text-emerald-800");
    expect(inBook.className).toContain("dark:border-emerald-400/35");
    expect(inBook.className).toContain("dark:bg-[#0f2922]");
    expect(inBook.className).toContain("dark:text-emerald-200");

    // Singular brushed-gold Alert badge with BellRing icon
    const alertsBadge = within(strip).getByTestId("hover-peek-alerts");
    expect(alertsBadge).toHaveTextContent("1 Alert");
    expect(alertsBadge.textContent).not.toContain("1 Alerts");
    expect(alertsBadge.className).toContain("border-[var(--al-gold)]");
    expect(alertsBadge.className).toContain("bg-[#fef9eb]");
    expect(alertsBadge.className).toContain("text-[#7c5a00]");
    expect(alertsBadge.className).toContain("dark:bg-[#241d0c]");
    expect(alertsBadge.className).toContain("dark:text-[#f5d57a]");
    const bellSvg = alertsBadge.querySelector("svg");
    expect(bellSvg).not.toBeNull();
    expect(bellSvg?.getAttribute("class")).toContain("size-2.5");
    expect(bellSvg?.getAttribute("class")).toContain("shrink-0");

    // Brushed-gold Pinned badge
    const pinnedBadge = within(strip).getByTestId("hover-peek-pinned");
    expect(pinnedBadge).toHaveTextContent("★ Pinned");
    expect(pinnedBadge.className).toContain("border-[var(--al-gold)]");
    expect(pinnedBadge.className).toContain("bg-[#fef9eb]");
    expect(pinnedBadge.className).toContain("text-[#7c5a00]");
    expect(pinnedBadge.className).toContain("dark:bg-[#241d0c]");
    expect(pinnedBadge.className).toContain("dark:text-[#f5d57a]");

    // Pluralizes live when 3 plan alerts are armed
    act(() => {
      armTickerPlanAlerts({
        ticker: "NVDA",
        currencyPrefix: "$",
        entryPrice: 185,
        stopPrice: 172,
        targetPrice: 230,
      });
    });
    expect(within(strip).getByTestId("hover-peek-alerts")).toHaveTextContent(
      "3 Alerts",
    );
  });

  it("matches HKEX ticker variants (700 / 700.HK / 0700.HK -> 0700.HK) cleanly across portfolio, level alerts, and pinned stores", () => {
    // Seed personal stores with unpadded HKEX variants ("700" and "700.HK")
    upsertPortfolioHolding({
      ticker: "700",
      shares: 1000,
      avgCost: 352.0,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "700-entry",
      ticker: "700.HK",
      kind: "entry",
      label: "Limit Entry",
      price: 360,
      direction: "below",
      currencyPrefix: "HK$",
    });
    upsertSingleLevelAlert({
      id: "700-target",
      ticker: "700",
      kind: "target",
      label: "Base Target",
      price: 440,
      direction: "above",
      currencyPrefix: "HK$",
    });
    togglePinnedTicker("700");

    render(
      <TickerHoverPeek
        ticker="0700.HK"
        displayName="Tencent 騰訊"
        signal="BULLISH"
        conviction={4.5}
        spotPrice={388.2}
        thesis="WeChat mini-game monetization outpaces consensus."
      >
        <a href="/tickers?ticker=0700.HK">0700.HK</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "0700.HK" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 150, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    const strip = within(card).getByTestId("hover-peek-personal-strip");
    expect(within(strip).getByTestId("hover-peek-in-book")).toHaveTextContent(
      "In Book · 1,000 sh",
    );
    expect(within(strip).getByTestId("hover-peek-alerts")).toHaveTextContent(
      "2 Alerts",
    );
    expect(within(strip).getByTestId("hover-peek-pinned")).toHaveTextContent(
      "★ Pinned",
    );
  });

  it("matches canonical 0700.HK store records when hovering bare numeric '700' or '700.HK' ticker links", () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 352.0,
      currency: "HKD",
    });
    upsertSingleLevelAlert({
      id: "0700.HK:stop",
      ticker: "0700.HK",
      kind: "stop",
      label: "Hard Stop",
      price: 340,
      direction: "below",
      currencyPrefix: "HK$",
    });
    togglePinnedTicker("0700.HK");

    render(
      <TickerHoverPeek
        ticker="700"
        displayName="Tencent 騰訊"
        market="hk"
        signal="BULLISH"
        spotPrice={388.2}
        thesis="Core HKEX compounder."
      >
        <a href="/tickers?ticker=0700.HK">700</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "700" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 150, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const strip = screen.getByTestId("hover-peek-personal-strip");
    expect(within(strip).getByTestId("hover-peek-in-book")).toHaveTextContent(
      "In Book · 200 sh",
    );
    expect(within(strip).getByTestId("hover-peek-alerts")).toHaveTextContent(
      "1 Alert",
    );
    expect(within(strip).getByTestId("hover-peek-pinned")).toHaveTextContent(
      "★ Pinned",
    );
  });

  it("renders partial personal states individually and reacts live as holdings, alerts, and pins are added or removed", () => {
    togglePinnedTicker("AAPL");

    render(
      <TickerHoverPeek
        ticker="AAPL"
        displayName="Apple"
        signal="NEUTRAL"
        spotPrice={228.5}
        thesis="Services mix keeps gross margins elevated."
      >
        <a href="/tickers?ticker=AAPL">AAPL</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "AAPL" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 150, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    expect(
      within(card).getByTestId("hover-peek-personal-strip"),
    ).toBeInTheDocument();
    expect(within(card).getByTestId("hover-peek-pinned")).toHaveTextContent(
      "★ Pinned",
    );
    expect(
      within(card).queryByTestId("hover-peek-in-book"),
    ).not.toBeInTheDocument();
    expect(
      within(card).queryByTestId("hover-peek-alerts"),
    ).not.toBeInTheDocument();

    // Unpinning when no holding/alerts exist removes the strip cleanly
    act(() => {
      togglePinnedTicker("AAPL");
    });
    expect(
      within(card).queryByTestId("hover-peek-personal-strip"),
    ).not.toBeInTheDocument();

    // Adding a holding surfaces only In Book, then removing hides strip again
    let savedHoldingId = "";
    act(() => {
      const saved = upsertPortfolioHolding({
        ticker: "AAPL",
        shares: 12,
        avgCost: 210,
      });
      savedHoldingId = saved?.id ?? "";
    });
    expect(within(card).getByTestId("hover-peek-in-book")).toHaveTextContent(
      "In Book · 12 sh",
    );
    expect(
      within(card).queryByTestId("hover-peek-alerts"),
    ).not.toBeInTheDocument();
    expect(
      within(card).queryByTestId("hover-peek-pinned"),
    ).not.toBeInTheDocument();

    act(() => {
      removePortfolioHolding(savedHoldingId);
    });
    expect(
      within(card).queryByTestId("hover-peek-personal-strip"),
    ).not.toBeInTheDocument();

    // Arming an alert surfaces only Alerts, then removing hides strip again
    act(() => {
      upsertSingleLevelAlert({
        id: "AAPL:target",
        ticker: "AAPL",
        kind: "target",
        label: "Base Target",
        price: 250,
        direction: "above",
      });
    });
    expect(within(card).getByTestId("hover-peek-alerts")).toHaveTextContent(
      "1 Alert",
    );
    expect(
      within(card).queryByTestId("hover-peek-in-book"),
    ).not.toBeInTheDocument();

    act(() => {
      removeTickerAlerts("AAPL");
    });
    expect(
      within(card).queryByTestId("hover-peek-personal-strip"),
    ).not.toBeInTheDocument();
  });

  it("keeps all personal badges pure non-interactive <span> elements with zero nested interactive controls, zero .al-glass, and zero API calls", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    upsertPortfolioHolding({ ticker: "TSM", shares: 40, avgCost: 175 });
    armTickerPlanAlerts({
      ticker: "TSM",
      currencyPrefix: "$",
      entryPrice: 180,
      stopPrice: 165,
      targetPrice: 225,
    });
    togglePinnedTicker("TSM");
    saveTickerNote("TSM", "CoWoS capacity expansion catalyst.");

    render(
      <TickerHoverPeek
        ticker="TSM"
        displayName="TSMC"
        signal="BULLISH"
        conviction={4}
        spotPrice={192.5}
        thesis="Leading-edge foundry pricing power stays intact."
      >
        <a href="/tickers?ticker=TSM">TSM</a>
      </TickerHoverPeek>,
    );

    const link = screen.getByRole("link", { name: "TSM" });
    mockElementRect(link.parentElement!, { top: 120, bottom: 150, left: 100 });

    fireEvent.mouseEnter(link);
    act(() => {
      vi.advanceTimersByTime(260);
    });

    const card = screen.getByTestId("ticker-hover-peek");
    const strip = within(card).getByTestId("hover-peek-personal-strip");
    const inBook = within(strip).getByTestId("hover-peek-in-book");
    const alerts = within(strip).getByTestId("hover-peek-alerts");
    const pinned = within(strip).getByTestId("hover-peek-pinned");

    // Pure <span> elements for every badge
    expect(inBook.tagName).toBe("SPAN");
    expect(alerts.tagName).toBe("SPAN");
    expect(pinned.tagName).toBe("SPAN");

    // Zero nested interactive controls inside the pointer-events-none tooltip card
    expect(
      card.querySelectorAll(
        'a, button, input, select, textarea, [tabindex], [role="button"], [role="link"]',
      ),
    ).toHaveLength(0);

    // Zero .al-glass / backdrop-blur anywhere
    expect(card.className).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("al-glass");
    expect(card.innerHTML).not.toContain("backdrop-blur");

    // Zero API / network calls triggered
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
