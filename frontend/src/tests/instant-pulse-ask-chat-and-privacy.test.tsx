/**
 * Cycle 183 — Track 183C (190th Vitest Suite Landmark · 20 focused tests):
 * InstantThesisPulseModal (30s Blitz Drawer):
 * - buildPulseAskChatPrompt pure helper (US/HKEX normalization, signal mapping,
 *   citation/markdown stripping, 120-char truncation, blank-ticker guard)
 * - 1-click Ask Chat button (pulse-ask-chat-btn) + desktop <kbd>C</kbd> + hotkey C
 *   (openEvidenceChat dispatch, tick audio, handleClose, queue stepping, editable/
 *   modifier/noteEditor/BuyRealityCheckModal guards)
 * - Conditional 1-click Hide $ / Show $ privacy mask (pulse-privacy-toggle-btn)
 *   beside pulse-in-book-pill (share/cost DOM & tooltip masking, % P&L retention,
 *   Light/Dark brushed-gold active styling, HKEX HK$ support, queue persistence)
 * - Composed privacy hygiene & museum-editorial zero-glass/zero-blur invariants
 */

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

import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import {
  InstantThesisPulseModal,
  buildPulseAskChatPrompt,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import type { SignalCard } from "@/types/api";

const mockFetchSignalCard = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockAddToWatchlist = vi.fn();
const mockRemoveFromWatchlist = vi.fn();

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchMarketCatalysts: (...args: unknown[]) =>
    mockFetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
  fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
  addToWatchlist: (...args: unknown[]) => mockAddToWatchlist(...args),
  removeFromWatchlist: (...args: unknown[]) => mockRemoveFromWatchlist(...args),
}));

type PulseChatEventDetail = OpenEvidenceChatDetail & { prompt?: string };

const NVDA_CARD: SignalCard = {
  id: 18301,
  ticker: "NVDA",
  run_id: "run-18301",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 4,
  one_line:
    "Blackwell rack deliveries accelerate datacenter growth [SOURCE: SEC NVDA 10-Q].",
  key_catalyst: "Hyperscaler capex revisions rose 18% YoY.",
  key_risk: "Invalidated on daily close below $180.00.",
  confidence: 0.88,
  signal_type: "FUNDAMENTAL_SHIFT",
  conviction_stated: true,
  validation_score: "PASSED",
  supply_chain_impact: [],
  price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
  technical_snapshot: [
    {
      ticker: "NVDA",
      current_price: 196.4,
      sma_20: 188.2,
      sma_50: 176.5,
      support_level: 182.0,
      resistance_level: 229.2,
    },
  ],
  numerical_claims: [],
  sources: [],
  sector_context: "AI Semiconductors",
  created_at: "2026-12-23T10:00:00Z",
  status: "published",
};

const HK_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 18302,
  ticker: "0700.HK",
  signal: "BULLISH",
  conviction: 5,
  one_line:
    "WeChat AI monetization lifts ad take-rate across Video Accounts [SOURCE: HKEX Interim].",
  key_catalyst: "Mini-shop GMV and cloud AI inference accelerate.",
  key_risk: "Breakdown below HK$490.00 breaks 50d trend structure.",
  confidence: 0.91,
  price_snapshot: [{ ticker: "0700.HK", price: 520.0, currency: "HKD" }],
  technical_snapshot: [
    {
      ticker: "0700.HK",
      current_price: 520.0,
      sma_20: 508.5,
      sma_50: 495.0,
      support_level: 492.0,
      resistance_level: 580.0,
    },
  ],
};

const TSLA_BEAR_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 18303,
  ticker: "TSLA",
  signal: "BEARISH",
  conviction: 4,
  one_line: "Auto gross margin compression offsets energy storage beats.",
  key_catalyst: "Q4 delivery mix skews toward incentive-backed trims.",
  key_risk: "Breakout above $295.00 invalidates tactical caution.",
  confidence: 0.81,
  price_snapshot: [{ ticker: "TSLA", price: 250.0, currency: "USD" }],
  technical_snapshot: [
    {
      ticker: "TSLA",
      current_price: 250.0,
      sma_20: 262.0,
      sma_50: 271.0,
      support_level: 230.0,
      resistance_level: 295.0,
    },
  ],
};

const MSFT_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 18304,
  ticker: "MSFT",
  signal: "NEUTRAL",
  conviction: 3,
  one_line: "Azure AI growth offsets heavy datacenter depreciation ramp.",
  price_snapshot: [{ ticker: "MSFT", price: 432.1, currency: "USD" }],
  technical_snapshot: [
    {
      ticker: "MSFT",
      current_price: 432.1,
      sma_20: 424.0,
      sma_50: 412.0,
      support_level: 410.0,
      resistance_level: 468.0,
    },
  ],
};

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrap = (node: React.ReactElement) => (
    <QueryClientProvider client={qc}>
      <MarketProvider>{node}</MarketProvider>
    </QueryClientProvider>
  );
  const view = render(wrap(ui));
  return {
    ...view,
    rerender: (nextUi: React.ReactElement) => view.rerender(wrap(nextUi)),
  };
}

beforeEach(() => {
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();

  mockFetchSignalCard.mockResolvedValue(null);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-24T10:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766570400,
    count: 0,
    rows: [],
  });
  mockFetchWatchlist.mockResolvedValue([]);
  mockAddToWatchlist.mockResolvedValue(undefined);
  mockRemoveFromWatchlist.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  vi.restoreAllMocks();
});

// ── 1. Pure Helper: buildPulseAskChatPrompt (4 tests) ────────────────────────

describe("buildPulseAskChatPrompt pure helper", () => {
  it("builds a crisp 30s blitz interrogation prompt for US and HKEX tickers with canonical HKEX padding and signal normalization", () => {
    expect(
      buildPulseAskChatPrompt({
        ticker: " nvda ",
        consensusSignal: "bullish",
      }),
    ).toBe(
      "Challenge the BULLISH thesis on NVDA: what single catalyst validates entry today and what invalidation level kills the setup?",
    );

    expect(
      buildPulseAskChatPrompt({
        ticker: "700.hk",
        consensusSignal: "BUY",
      }),
    ).toBe(
      "Challenge the BULLISH thesis on 0700.HK: what single catalyst validates entry today and what invalidation level kills the setup?",
    );

    expect(
      buildPulseAskChatPrompt({
        ticker: "TSLA",
        consensusSignal: "sell",
      }),
    ).toBe(
      "Challenge the BEARISH thesis on TSLA: what single catalyst validates entry today and what invalidation level kills the setup?",
    );

    expect(
      buildPulseAskChatPrompt({
        ticker: "MSFT",
        consensusSignal: null,
      }),
    ).toBe(
      "Challenge the NEUTRAL thesis on MSFT: what single catalyst validates entry today and what invalidation level kills the setup?",
    );
  });

  it("appends sanitized headline context with [SOURCE: ...] and inline markdown stripped and newlines collapsed", () => {
    const prompt = buildPulseAskChatPrompt({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      headline:
        "**Blackwell** rack\nshipments accelerate   datacenter demand [SOURCE: SEC 10-Q p.14].",
    });

    expect(prompt).toBe(
      "Challenge the BULLISH thesis on NVDA: what single catalyst validates entry today and what invalidation level kills the setup? Context: Blackwell rack shipments accelerate datacenter demand.",
    );
    expect(prompt).not.toContain("[SOURCE:");
    expect(prompt).not.toContain("**");
    expect(prompt).not.toContain("\n");
  });

  it("truncates overly long headlines cleanly at 120 characters with an ellipsis while preserving the base prompt", () => {
    const longHeadline =
      "Blackwell rack deliveries and hyperscaler capex commitments continue expanding gross margin visibility across cloud AI clusters into next fiscal year with sustained CoWoS allocation.";
    const prompt = buildPulseAskChatPrompt({
      ticker: "NVDA",
      consensusSignal: "BULLISH",
      headline: longHeadline,
    });

    const contextPart = prompt.split("Context: ")[1] ?? "";
    expect(contextPart.endsWith("…")).toBe(true);
    expect(contextPart.length).toBeLessThanOrEqual(120);
    expect(prompt).toContain("Challenge the BULLISH thesis on NVDA:");
  });

  it("returns an empty string for blank or whitespace-only ticker inputs", () => {
    expect(
      buildPulseAskChatPrompt({
        ticker: "   ",
        consensusSignal: "BULLISH",
        headline: "Ignored headline",
      }),
    ).toBe("");
    expect(buildPulseAskChatPrompt({ ticker: "" })).toBe("");
  });
});

// ── 2. 1-Click Ask Chat Button & Hotkey C (8 tests) ──────────────────────────

describe("InstantThesisPulseModal 1-click Ask Chat (pulse-ask-chat-btn) & Hotkey C", () => {
  it("renders pulse-ask-chat-btn with MessageSquareText icon, print:hidden, mobile-safe classes, accessible label, and desktop pulse-ask-chat-kbd (C) matching pulse-pin-kbd", async () => {
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const askBtn = within(drawer).getByTestId("pulse-ask-chat-btn");

    expect(askBtn.tagName).toBe("BUTTON");
    expect(askBtn).toHaveAttribute("type", "button");
    expect(askBtn).toHaveTextContent("Ask Chat");
    expect(askBtn).toHaveAttribute("aria-label", "Ask Chat about NVDA");
    expect(askBtn).toHaveAttribute("title", "Ask Evidence Chat about NVDA (C)");
    expect(askBtn.className).toContain("print:hidden");
    expect(askBtn.className).toContain("min-w-0");
    expect(askBtn.className).toContain("max-w-full");
    expect(askBtn.className).toContain("shrink-0");
    expect(askBtn.querySelector("svg")).toBeTruthy();

    const kbd = within(askBtn).getByTestId("pulse-ask-chat-kbd");
    expect(kbd.tagName).toBe("KBD");
    expect(kbd).toHaveTextContent("C");
    expect(kbd).toHaveAttribute("aria-hidden", "true");
    expect(kbd.className).toContain("hidden sm:inline-flex");
    expect(kbd.className).toContain("min-w-[1.0625rem]");
    expect(kbd.className).toContain("text-[9.5px]");
  });

  it("dispatches openEvidenceChat({ ticker, prompt }) with buildPulseAskChatPrompt output, plays tick audio, and calls onClose on button click", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={onClose}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      fireEvent.click(within(drawer).getByTestId("pulse-ask-chat-btn"));

      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]).toEqual({
        ticker: "NVDA",
        prompt: buildPulseAskChatPrompt({
          ticker: "NVDA",
          consensusSignal: "BULLISH",
          headline:
            "Blackwell rack deliveries accelerate datacenter growth.",
        }),
      });
      expect(dispatched[0]?.prompt).not.toContain("[SOURCE:");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("dispatches canonical HKEX 0700.HK prompt and omits boilerplate headline when cards is empty", async () => {
    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      const view = renderWithQuery(
        <InstantThesisPulseModal
          ticker="0700.HK"
          cards={[HK_CARD]}
          onClose={onClose}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      fireEvent.click(within(drawer).getByTestId("pulse-ask-chat-btn"));

      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("0700.HK");
      expect(dispatched[0]?.prompt).toContain("Challenge the BULLISH thesis on 0700.HK:");
      expect(dispatched[0]?.prompt).toContain(
        "WeChat AI monetization lifts ad take-rate across Video Accounts.",
      );
      expect(onClose).toHaveBeenCalledTimes(1);

      // Re-render with zero cards -> clean base prompt with no UI fallback placeholder
      view.rerender(
        <InstantThesisPulseModal
          ticker="0700.HK"
          cards={[]}
          onClose={onClose}
        />,
      );
      fireEvent.click(within(drawer).getByTestId("pulse-ask-chat-btn"));

      expect(dispatched).toHaveLength(2);
      expect(dispatched[1]?.prompt).toBe(
        buildPulseAskChatPrompt({
          ticker: "0700.HK",
          consensusSignal: "NEUTRAL",
          headline: null,
        }),
      );
      expect(dispatched[1]?.prompt).not.toContain("Decision Desk");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("triggers Ask Chat on lowercase 'c' and uppercase 'C' keyboard shortcuts, plays tick audio, and calls onClose", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      const view = renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={onClose}
        />,
      );

      await screen.findByTestId("instant-brief-drawer");

      const lowerEvt = new KeyboardEvent("keydown", {
        key: "c",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.dispatchEvent(lowerEvt);
      });

      expect(lowerEvt.defaultPrevented).toBe(true);
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onClose).toHaveBeenCalledTimes(1);

      // Verify uppercase 'C' on HKEX ticker
      view.rerender(
        <InstantThesisPulseModal
          ticker="0700.HK"
          cards={[HK_CARD]}
          onClose={onClose}
        />,
      );
      const upperEvt = new KeyboardEvent("keydown", {
        key: "C",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.dispatchEvent(upperEvt);
      });

      expect(upperEvt.defaultPrevented).toBe(true);
      expect(dispatched).toHaveLength(2);
      expect(dispatched[1]?.ticker).toBe("0700.HK");
      expect(soundSpy).toHaveBeenCalledTimes(2);
      expect(onClose).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("updates dispatched ticker, consensus signal, and prompt dynamically when stepping across tickerQueue before pressing C", async () => {
    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    function StepperHarness() {
      const [active, setActive] = React.useState("NVDA");
      return (
        <InstantThesisPulseModal
          ticker={active}
          cards={[NVDA_CARD, HK_CARD, TSLA_BEAR_CARD]}
          tickerQueue={["NVDA", "0700.HK", "TSLA"]}
          onNavigateTicker={setActive}
          onClose={onClose}
        />
      );
    }

    try {
      renderWithQuery(<StepperHarness />);
      const drawer = await screen.findByTestId("instant-brief-drawer");

      // Step twice via ArrowRight: NVDA -> 0700.HK -> TSLA (BEARISH)
      fireEvent.keyDown(document, { key: "ArrowRight" });
      expect(within(drawer).getByTestId("pulse-ask-chat-btn")).toHaveAttribute(
        "aria-label",
        "Ask Chat about 0700.HK",
      );

      fireEvent.keyDown(document, { key: "ArrowRight" });
      expect(within(drawer).getByTestId("pulse-ask-chat-btn")).toHaveAttribute(
        "aria-label",
        "Ask Chat about TSLA",
      );

      fireEvent.keyDown(document, { key: "c" });

      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("TSLA");
      expect(dispatched[0]?.prompt).toContain(
        "Challenge the BEARISH thesis on TSLA:",
      );
      expect(dispatched[0]?.prompt).toContain(
        "Auto gross margin compression offsets energy storage beats.",
      );
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("never hijacks 'c' or 'C' while noteEditorOpen is true (both focused in pulse-note-input and on Save button), then restores C after Escape", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={onClose}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      fireEvent.click(within(drawer).getByTestId("pulse-note-toggle"));
      const noteInput = within(drawer).getByTestId("pulse-note-input");
      noteInput.focus();
      soundSpy.mockClear();

      fireEvent.keyDown(noteInput, { key: "c" });
      fireEvent.keyDown(noteInput, { key: "C" });
      expect(dispatched).toHaveLength(0);
      expect(onClose).not.toHaveBeenCalled();
      expect(soundSpy).not.toHaveBeenCalled();

      // Move focus to Save button while noteEditorOpen stays true -> C still paused
      const saveBtn = within(drawer).getByTestId("pulse-note-save-btn");
      saveBtn.focus();
      fireEvent.keyDown(document, { key: "c" });
      fireEvent.keyDown(document, { key: "C" });
      expect(dispatched).toHaveLength(0);
      expect(onClose).not.toHaveBeenCalled();
      expect(soundSpy).not.toHaveBeenCalled();

      // Escape closes ONLY note editor; pressing C afterwards triggers Ask Chat
      fireEvent.keyDown(document, { key: "Escape" });
      expect(
        within(drawer).queryByTestId("pulse-note-editor"),
      ).not.toBeInTheDocument();

      fireEvent.keyDown(document, { key: "c" });
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("ignores 'c' and 'C' inside input/textarea/select/contentEditable and when ctrlKey/metaKey/altKey modifiers are held (preserving Ctrl+C / Cmd+C)", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      renderWithQuery(
        <div>
          <input data-testid="ext-input" aria-label="External input" />
          <textarea data-testid="ext-textarea" aria-label="External textarea" />
          <select data-testid="ext-select" aria-label="External select">
            <option value="us">US</option>
          </select>
          <div
            data-testid="ext-ce"
            contentEditable="true"
            suppressContentEditableWarning
          >
            Editable
          </div>
          <InstantThesisPulseModal
            ticker="NVDA"
            cards={[NVDA_CARD]}
            onClose={onClose}
          />
        </div>,
      );

      await screen.findByTestId("instant-brief-drawer");

      for (const el of [
        screen.getByTestId("ext-input"),
        screen.getByTestId("ext-textarea"),
        screen.getByTestId("ext-select"),
        screen.getByTestId("ext-ce"),
      ]) {
        el.focus();
        fireEvent.keyDown(el, { key: "c" });
        fireEvent.keyDown(el, { key: "C" });
      }

      // Blur external inputs and verify Ctrl+C / Cmd+C / Alt+C are never intercepted
      (document.activeElement as HTMLElement | null)?.blur?.();
      for (const combo of [
        { key: "c", ctrlKey: true },
        { key: "C", metaKey: true },
        { key: "c", altKey: true },
        { key: "C", ctrlKey: true },
      ]) {
        const evt = new KeyboardEvent("keydown", {
          ...combo,
          bubbles: true,
          cancelable: true,
        });
        act(() => {
          document.dispatchEvent(evt);
        });
        expect(evt.defaultPrevented).toBe(false);
      }

      expect(dispatched).toHaveLength(0);
      expect(onClose).not.toHaveBeenCalled();
      expect(soundSpy).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("blocks 'c' and 'C' while nested BuyRealityCheckModal is open, then resumes C cleanly after Escape closes BuyRealityCheckModal", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={onClose}
        />,
      );

      await screen.findByTestId("instant-brief-drawer");

      // Open BuyRealityCheckModal via B
      fireEvent.keyDown(document, { key: "b" });
      expect(
        await screen.findByTestId("buy-reality-check-modal"),
      ).toBeInTheDocument();
      soundSpy.mockClear();

      // Pressing c / C behind BuyRealityCheckModal must NOT open chat or close pulse drawer
      fireEvent.keyDown(document, { key: "c" });
      fireEvent.keyDown(document, { key: "C" });
      expect(dispatched).toHaveLength(0);
      expect(onClose).not.toHaveBeenCalled();
      expect(soundSpy).not.toHaveBeenCalled();

      // Escape closes ONLY BuyRealityCheckModal; afterward C launches Ask Chat
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() => {
        expect(
          screen.queryByTestId("buy-reality-check-modal"),
        ).not.toBeInTheDocument();
      });

      fireEvent.keyDown(document, { key: "C" });
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });
});

// ── 3. Conditional 1-Click Hide $ / Show $ Privacy Mask (6 tests) ────────────

describe("InstantThesisPulseModal conditional Hide $ / Show $ privacy mask", () => {
  it("omits pulse-privacy-toggle-btn when active ticker is not held in personal portfolio (US & HKEX)", async () => {
    const view = renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(
      within(drawer).queryByTestId("pulse-in-book-pill"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("pulse-privacy-toggle-btn"),
    ).not.toBeInTheDocument();

    // Holding a different ticker still keeps MSFT's toggle hidden
    act(() => {
      upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 200,
        avgCost: 150,
        currency: "USD",
      });
    });

    view.rerender(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );
    expect(
      within(drawer).queryByTestId("pulse-in-book-pill"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("pulse-privacy-toggle-btn"),
    ).not.toBeInTheDocument();
  });

  it("renders pulse-privacy-toggle-btn beside pulse-in-book-pill when held, defaulting to unmasked Hide $ state with accessible attributes", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 200,
      avgCost: 174.73,
      currency: "USD",
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const inBookPill = within(drawer).getByTestId("pulse-in-book-pill");
    const privacyBtn = within(drawer).getByTestId("pulse-privacy-toggle-btn");

    // Placed immediately beside pulse-in-book-pill in the Blitz header
    expect(inBookPill.nextElementSibling).toBe(privacyBtn);
    expect(inBookPill).toHaveTextContent("In Book · 200 sh");
    expect(inBookPill).toHaveAttribute("data-masked", "false");
    expect(inBookPill.getAttribute("title")).toContain("200 sh");
    expect(inBookPill.getAttribute("title")).toContain("$174.73");
    expect(within(inBookPill).getByTestId("pulse-in-book-pnl")).toHaveTextContent(
      "+12.4%",
    );

    expect(privacyBtn.tagName).toBe("BUTTON");
    expect(privacyBtn).toHaveAttribute("type", "button");
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-active", "false");
    expect(privacyBtn).toHaveAttribute(
      "aria-label",
      "Hide portfolio shares and cost",
    );
    expect(privacyBtn.className).toContain("print:hidden");
    expect(privacyBtn.className).toContain("min-w-0");
    expect(privacyBtn.className).toContain("max-w-full");
    expect(privacyBtn.querySelector("svg")).toBeTruthy();
  });

  it("masks share count (In Book · 200 sh -> In Book · ••••) and tooltip without leaking shares/avgCost while keeping pulse-in-book-pnl visible, plays tick audio, and applies brushed-gold Light/Dark active classes", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 200,
      avgCost: 174.73,
      currency: "USD",
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const inBookPill = within(drawer).getByTestId("pulse-in-book-pill");
    const privacyBtn = within(drawer).getByTestId("pulse-privacy-toggle-btn");

    fireEvent.click(privacyBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(privacyBtn).toHaveTextContent("Show $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(privacyBtn).toHaveAttribute("data-active", "true");
    expect(privacyBtn).toHaveAttribute(
      "aria-label",
      "Show portfolio shares and cost",
    );
    expect(privacyBtn.className).toContain("border-[var(--al-gold)]");
    expect(privacyBtn.className).toContain("bg-[#fef9eb]");
    expect(privacyBtn.className).toContain("text-[#7c5a00]");
    expect(privacyBtn.className).toContain("dark:bg-[#241d0c]");
    expect(privacyBtn.className).toContain("dark:text-[#f5d57a]");

    // Share count & avg cost dollar figure completely masked in DOM text and tooltip
    expect(inBookPill).toHaveAttribute("data-masked", "true");
    expect(inBookPill).toHaveTextContent("In Book · ••••");
    expect(inBookPill.textContent).not.toContain("200 sh");
    expect(inBookPill.textContent).not.toContain("174.73");
    const maskedTitle = inBookPill.getAttribute("title") ?? "";
    expect(maskedTitle).not.toContain("200");
    expect(maskedTitle).not.toContain("174.73");
    expect(maskedTitle).not.toContain("$");
    expect(maskedTitle).toContain("hidden");

    // Percentage P&L remains visible!
    const pnl = within(inBookPill).getByTestId("pulse-in-book-pnl");
    expect(pnl).toHaveTextContent("+12.4%");
    expect(pnl).toHaveAttribute("data-pnl-polarity", "positive");
  });

  it("masks HKEX HK$ holdings (In Book · 1,000 sh -> In Book · ••••, zero HK$ avgCost in title) while preserving negative % P&L, and toggles cleanly back to unmasked state", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 1000,
      avgCost: 535.5,
      currency: "HKD",
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const inBookPill = within(drawer).getByTestId("pulse-in-book-pill");
    const privacyBtn = within(drawer).getByTestId("pulse-privacy-toggle-btn");

    expect(inBookPill).toHaveTextContent("In Book · 1,000 sh");
    expect(within(inBookPill).getByTestId("pulse-in-book-pnl")).toHaveTextContent(
      "-2.9%",
    );

    // Mask HKEX holding
    fireEvent.click(privacyBtn);
    expect(inBookPill).toHaveTextContent("In Book · ••••");
    expect(inBookPill.textContent).not.toContain("1,000");
    expect(inBookPill.getAttribute("title") ?? "").not.toContain("1,000");
    expect(inBookPill.getAttribute("title") ?? "").not.toContain("535.50");
    expect(inBookPill.getAttribute("title") ?? "").not.toContain("HK$");
    expect(within(inBookPill).getByTestId("pulse-in-book-pnl")).toHaveTextContent(
      "-2.9%",
    );
    expect(within(inBookPill).getByTestId("pulse-in-book-pnl")).toHaveAttribute(
      "data-pnl-polarity",
      "negative",
    );

    // Toggle back to Show $ -> restores unmasked shares & HK$ avgCost tooltip
    fireEvent.click(privacyBtn);
    expect(soundSpy).toHaveBeenCalledTimes(2);
    expect(privacyBtn).toHaveTextContent("Hide $");
    expect(privacyBtn).toHaveAttribute("aria-pressed", "false");
    expect(privacyBtn).toHaveAttribute("data-active", "false");
    expect(inBookPill).toHaveTextContent("In Book · 1,000 sh");
    expect(inBookPill.getAttribute("title") ?? "").toContain("HK$535.50");
  });

  it("masks tooltip cleanly when spot price is unavailable (no pulse-in-book-pnl) without leaking share count or avgCost", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 350,
      avgCost: 142.25,
      currency: "USD",
    });
    const noPriceCard: SignalCard = {
      ...NVDA_CARD,
      id: 18399,
      price_snapshot: undefined,
      technical_snapshot: undefined,
      key_risk: "Regulatory export pressure.",
    };

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[noPriceCard]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const inBookPill = within(drawer).getByTestId("pulse-in-book-pill");
    const privacyBtn = within(drawer).getByTestId("pulse-privacy-toggle-btn");

    expect(
      within(inBookPill).queryByTestId("pulse-in-book-pnl"),
    ).not.toBeInTheDocument();
    expect(inBookPill.getAttribute("title") ?? "").toContain("$142.25");

    fireEvent.click(privacyBtn);

    expect(inBookPill).toHaveTextContent("In Book · ••••");
    const maskedTitle = inBookPill.getAttribute("title") ?? "";
    expect(maskedTitle).toBe("NVDA in Personal Portfolio (hidden) — Open Portfolio");
    expect(maskedTitle).not.toContain("350");
    expect(maskedTitle).not.toContain("142.25");
    expect(maskedTitle).not.toContain("$");
  });

  it("preserves Hide $ mask while stepping across held tickers in tickerQueue and hides the toggle cleanly on unheld stops", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 200,
      avgCost: 174.73,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 1000,
      avgCost: 535.5,
      currency: "HKD",
    });

    function PrivacyStepperHarness() {
      const [active, setActive] = React.useState("NVDA");
      return (
        <InstantThesisPulseModal
          ticker={active}
          cards={[NVDA_CARD, HK_CARD, MSFT_CARD]}
          tickerQueue={["NVDA", "0700.HK", "MSFT"]}
          onNavigateTicker={setActive}
          onClose={vi.fn()}
        />
      );
    }

    renderWithQuery(<PrivacyStepperHarness />);
    const drawer = await screen.findByTestId("instant-brief-drawer");

    // Mask on NVDA
    fireEvent.click(within(drawer).getByTestId("pulse-privacy-toggle-btn"));
    expect(within(drawer).getByTestId("pulse-in-book-pill")).toHaveTextContent(
      "In Book · ••••",
    );

    // Step to held 0700.HK -> stays masked automatically!
    fireEvent.keyDown(document, { key: "ArrowRight" });
    const hkPill = within(drawer).getByTestId("pulse-in-book-pill");
    expect(hkPill).toHaveTextContent("In Book · ••••");
    expect(hkPill.textContent).not.toContain("1,000");
    expect(
      within(drawer).getByTestId("pulse-privacy-toggle-btn"),
    ).toHaveAttribute("aria-pressed", "true");

    // Step to unheld MSFT -> both In Book pill and Hide $/Show $ toggle disappear
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(
      within(drawer).queryByTestId("pulse-in-book-pill"),
    ).not.toBeInTheDocument();
    expect(
      within(drawer).queryByTestId("pulse-privacy-toggle-btn"),
    ).not.toBeInTheDocument();

    // Wrap back to NVDA -> mask state still active
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(drawer).getByTestId("pulse-in-book-pill")).toHaveTextContent(
      "In Book · ••••",
    );
  });
});

// ── 4. Composed Privacy Hygiene & Craft Invariants (2 tests) ─────────────────

describe("InstantThesisPulseModal composed privacy hygiene & editorial craft invariants", () => {
  it("composes Hide $ privacy mask, private ticker note, and Ask Chat (C) with zero personal shares, avgCost, or note leakage into Ask Chat prompt or clipboard brief", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 777,
      avgCost: 131.42,
      currency: "USD",
    });
    saveTickerNote("NVDA", "Secret desk sizing: trim 300 sh above 225");

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (event: Event) => {
      dispatched.push((event as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[NVDA_CARD]}
          onClose={vi.fn()}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");

      // Enable Hide $ mask
      fireEvent.click(within(drawer).getByTestId("pulse-privacy-toggle-btn"));
      expect(within(drawer).getByTestId("pulse-in-book-pill")).toHaveTextContent(
        "In Book · ••••",
      );

      // Copy 30s brief must never leak personal holding shares, avgCost, or private note
      await act(async () => {
        fireEvent.click(within(drawer).getByTestId("instant-brief-copy"));
      });
      expect(writeText).toHaveBeenCalledTimes(1);
      const copiedBrief = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(copiedBrief).not.toContain("777");
      expect(copiedBrief).not.toContain("131.42");
      expect(copiedBrief).not.toContain("Secret desk sizing");

      // Trigger Ask Chat via C -> zero personal shares, avgCost, or private note leakage
      fireEvent.keyDown(document, { key: "c" });
      expect(dispatched).toHaveLength(1);
      const chatPrompt = dispatched[0]?.prompt ?? "";
      expect(chatPrompt).toContain("NVDA");
      expect(chatPrompt).not.toContain("777");
      expect(chatPrompt).not.toContain("131.42");
      expect(chatPrompt).not.toContain("Secret desk sizing");
      expect(chatPrompt).not.toContain("$");
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("enforces zero forbidden legacy glass/blur tokens across rendered portal & InstantThesisPulseModal.tsx source, zero duplicate checkmarks, zero effect setState for hideMoney, and mobile-safe flex-wrap containers", async () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");

    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 200,
      avgCost: 174.73,
      currency: "USD",
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const privacyBtn = within(drawer).getByTestId("pulse-privacy-toggle-btn");
    const askBtn = within(drawer).getByTestId("pulse-ask-chat-btn");

    // Toggle mask on so active styling is also inspected
    fireEvent.click(privacyBtn);

    const portalRoot = drawer.parentElement as HTMLElement;
    expect(portalRoot).toBeTruthy();
    expect(portalRoot.outerHTML).not.toContain(forbiddenGlass);
    expect(portalRoot.outerHTML).not.toContain(forbiddenBlur);
    expect(privacyBtn.textContent ?? "").not.toContain("✓");
    expect(askBtn.textContent ?? "").not.toContain("✓");

    // Mobile-safe wrapping on both header chip row and footer action row
    const headerRow = privacyBtn.parentElement as HTMLElement;
    expect(headerRow.className).toContain("min-w-0");
    expect(headerRow.className).toContain("flex-wrap");

    const footerRow = askBtn.parentElement as HTMLElement;
    expect(footerRow.className).toContain("min-w-0");
    expect(footerRow.className).toContain("max-w-full");
    expect(footerRow.className).toContain("flex-wrap");

    // Source audit on InstantThesisPulseModal.tsx
    const sourcePath = path.resolve(
      __dirname,
      "../components/InstantThesisPulseModal.tsx",
    );
    const sourceCode = fs.readFileSync(sourcePath, "utf8");
    expect(sourceCode).not.toContain(forbiddenGlass);
    expect(sourceCode).not.toContain(forbiddenBlur);
    expect(sourceCode).not.toMatch(/useEffect\([\s\S]{0,600}setHideMoney/);
  });
});
