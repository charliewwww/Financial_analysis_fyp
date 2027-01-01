import type * as React from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { isAdminRole } from "@/lib/admin";
import { sortAgents } from "@/lib/agent-catalog";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  openEvidenceChat,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  isMagneticHoverSuppressed,
  useMagneticPointerProps,
} from "@/lib/magnetic-hover";
import {
  RUN_FAILED_EVENT,
  RUN_STARTED_EVENT,
  emitRunProgressFailed,
  emitRunProgressStart,
  type RunProgressFailedDetail,
  type RunProgressStartDetail,
} from "@/lib/run-dock-events";
import type { AgentSummary } from "@/types/api";

const originalMatchMedia = window.matchMedia;
const originalRequestAnimationFrame = window.requestAnimationFrame;
const originalCancelAnimationFrame = window.cancelAnimationFrame;

function mockMatchMedia(matchesByQuery: Record<string, boolean>) {
  const impl = vi.fn((query: string) => ({
    matches: Boolean(matchesByQuery[query]),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: impl,
  });
  return impl;
}

function createManualRafController() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();

  const requestSpy = vi
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((cb: FrameRequestCallback) => {
      const id = nextId++;
      callbacks.set(id, cb);
      return id;
    });

  const cancelSpy = vi
    .spyOn(window, "cancelAnimationFrame")
    .mockImplementation((id: number) => {
      callbacks.delete(id);
    });

  const flushFrame = (timestamp = 16) => {
    const entries = Array.from(callbacks.entries());
    callbacks.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
  };

  return { requestSpy, cancelSpy, callbacks, flushFrame };
}

function makeAgent(id: number, name: string): AgentSummary {
  return {
    id,
    name,
    description: `${name} desk`,
    is_builtin: id <= 4,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  };
}

function makeCardElement(rect: { left: number; top: number }): HTMLDivElement {
  const el = document.createElement("div");
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    left: rect.left,
    top: rect.top,
    right: rect.left + 300,
    bottom: rect.top + 150,
    width: 300,
    height: 150,
    x: rect.left,
    y: rect.top,
    toJSON: () => ({}),
  });
  return el;
}

function makeMouseEvent(
  currentTarget: HTMLDivElement,
  coords: { clientX?: number; clientY?: number } = {},
): React.MouseEvent<HTMLDivElement> {
  return {
    currentTarget,
    clientX: coords.clientX ?? 0,
    clientY: coords.clientY ?? 0,
  } as unknown as React.MouseEvent<HTMLDivElement>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
  Object.defineProperty(window, "requestAnimationFrame", {
    configurable: true,
    writable: true,
    value: originalRequestAnimationFrame,
  });
  Object.defineProperty(window, "cancelAnimationFrame", {
    configurable: true,
    writable: true,
    value: originalCancelAnimationFrame,
  });
});

// ── 1. run-dock-events ──────────────────────────────────────────────────────

describe("run-dock-events", () => {
  it("uppercases, trims, and deduplicates tickers while dispatching RUN_STARTED_EVENT", () => {
    const received: RunProgressStartDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<RunProgressStartDetail>).detail);
    };
    window.addEventListener(RUN_STARTED_EVENT, listener);

    try {
      const token = emitRunProgressStart({
        tickers: [" nvda ", "NVDA", "0700.hk", "", "   ", "0700.HK", "aapl"],
      });

      expect(received).toHaveLength(1);
      expect(received[0].token).toBe(token);
      expect(received[0].tickers).toEqual(["NVDA", "0700.HK", "AAPL"]);
      expect(received[0].analystCount).toBe(4);
      expect(Number.isFinite(received[0].startedAt)).toBe(true);
    } finally {
      window.removeEventListener(RUN_STARTED_EVENT, listener);
    }
  });

  it("generates unique monotonically increasing launch tokens within the same millisecond", () => {
    vi.spyOn(Date, "now").mockReturnValue(1766500000000);
    const received: RunProgressStartDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<RunProgressStartDetail>).detail);
    };
    window.addEventListener(RUN_STARTED_EVENT, listener);

    try {
      const t1 = emitRunProgressStart({ tickers: ["NVDA"] });
      const t2 = emitRunProgressStart({ tickers: ["MSFT"] });
      const t3 = emitRunProgressStart({ tickers: ["0700.HK"] });

      expect(new Set([t1, t2, t3]).size).toBe(3);
      const parseSeq = (token: string) => {
        const match = token.match(/^launch-1766500000000-(\d+)$/);
        expect(match).not.toBeNull();
        return Number(match?.[1]);
      };
      const s1 = parseSeq(t1);
      const s2 = parseSeq(t2);
      const s3 = parseSeq(t3);
      expect(s1).toBeLessThan(s2);
      expect(s2).toBeLessThan(s3);
      expect(received.map((item) => item.token)).toEqual([t1, t2, t3]);
    } finally {
      window.removeEventListener(RUN_STARTED_EVENT, listener);
    }
  });

  it("defaults analystCount to 4 when undefined or non-finite (NaN, Infinity, -Infinity)", () => {
    const received: RunProgressStartDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<RunProgressStartDetail>).detail);
    };
    window.addEventListener(RUN_STARTED_EVENT, listener);

    try {
      emitRunProgressStart({ tickers: ["NVDA"] });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: undefined });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: Number.NaN });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: Number.POSITIVE_INFINITY });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: Number.NEGATIVE_INFINITY });

      expect(received).toHaveLength(5);
      for (const detail of received) {
        expect(Number.isFinite(detail.analystCount)).toBe(true);
        expect(detail.analystCount).toBe(4);
      }
    } finally {
      window.removeEventListener(RUN_STARTED_EVENT, listener);
    }
  });

  it("rounds fractional analystCount and clamps zero or negative values to at least 1", () => {
    const received: RunProgressStartDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<RunProgressStartDetail>).detail);
    };
    window.addEventListener(RUN_STARTED_EVENT, listener);

    try {
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: 0 });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: -3 });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: 0.2 });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: 2.4 });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: 3.6 });
      emitRunProgressStart({ tickers: ["NVDA"], analystCount: 5 });

      expect(received.map((d) => d.analystCount)).toEqual([1, 1, 1, 2, 4, 5]);
    } finally {
      window.removeEventListener(RUN_STARTED_EVENT, listener);
    }
  });

  it("skips dispatching RUN_STARTED_EVENT when tickers are empty or all blank/whitespace", () => {
    const listener = vi.fn();
    window.addEventListener(RUN_STARTED_EVENT, listener);

    try {
      const tokenEmpty = emitRunProgressStart({ tickers: [] });
      const tokenBlank = emitRunProgressStart({ tickers: ["", "   ", "\t\n"] });

      expect(tokenEmpty).toMatch(/^launch-\d+-\d+$/);
      expect(tokenBlank).toMatch(/^launch-\d+-\d+$/);
      expect(tokenBlank).not.toBe(tokenEmpty);
      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(RUN_STARTED_EVENT, listener);
    }
  });

  it("dispatches RUN_FAILED_EVENT with the exact launch token", () => {
    const received: RunProgressFailedDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<RunProgressFailedDetail>).detail);
    };
    window.addEventListener(RUN_FAILED_EVENT, listener);

    try {
      emitRunProgressFailed("launch-1766500000000-42");

      expect(received).toEqual([{ token: "launch-1766500000000-42" }]);
    } finally {
      window.removeEventListener(RUN_FAILED_EVENT, listener);
    }
  });

  it("skips dispatching RUN_FAILED_EVENT when token is empty or whitespace-only", () => {
    const listener = vi.fn();
    window.addEventListener(RUN_FAILED_EVENT, listener);

    try {
      emitRunProgressFailed("");
      emitRunProgressFailed("   ");

      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(RUN_FAILED_EVENT, listener);
    }
  });
});

// ── 2. chat-events ──────────────────────────────────────────────────────────

describe("chat-events", () => {
  it("dispatches OPEN_EVIDENCE_CHAT_EVENT with normalized ticker and preserves optional cardId", () => {
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      openEvidenceChat({ ticker: "  0700.hk ", cardId: 206 });
      openEvidenceChat({ ticker: " nvda " });
      openEvidenceChat({ ticker: "msft", cardId: null });

      expect(received).toEqual([
        { ticker: "0700.HK", cardId: 206 },
        { ticker: "NVDA" },
        { ticker: "MSFT", cardId: null },
      ]);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("ignores empty or whitespace-only tickers cleanly without dispatching", () => {
    const listener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      openEvidenceChat({ ticker: "" });
      openEvidenceChat({ ticker: "   " });
      openEvidenceChat({ ticker: "\t\n", cardId: 101 });

      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  it("guards against runtime non-string tickers without throwing or dispatching", () => {
    const listener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      expect(() =>
        openEvidenceChat({ ticker: undefined as unknown as string }),
      ).not.toThrow();
      expect(() =>
        openEvidenceChat({ ticker: 700 as unknown as string }),
      ).not.toThrow();

      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });
});

// ── 3. agent-catalog ────────────────────────────────────────────────────────

describe("agent-catalog", () => {
  it("orders the 4 canonical desks deterministically regardless of input order", () => {
    const reversed = [
      makeAgent(4, "Risk Analyst"),
      makeAgent(3, "Supply Chain Analyst"),
      makeAgent(2, "Momentum Analyst"),
      makeAgent(1, "Value Analyst"),
    ];
    const scrambled = [
      makeAgent(3, "Supply Chain Analyst"),
      makeAgent(1, "Value Analyst"),
      makeAgent(4, "Risk Analyst"),
      makeAgent(2, "Momentum Analyst"),
    ];

    const expected = [
      "Value Analyst",
      "Momentum Analyst",
      "Supply Chain Analyst",
      "Risk Analyst",
    ];
    expect(sortAgents(reversed).map((a) => a.name)).toEqual(expected);
    expect(sortAgents(scrambled).map((a) => a.name)).toEqual(expected);
  });

  it("appends unknown and custom desks alphabetically after the canonical 4 desks", () => {
    const mixed = [
      makeAgent(10, "Macro Analyst"),
      makeAgent(4, "Risk Analyst"),
      makeAgent(11, "Credit Desk"),
      makeAgent(1, "Value Analyst"),
      makeAgent(12, "ESG Specialist"),
      makeAgent(3, "Supply Chain Analyst"),
      makeAgent(2, "Momentum Analyst"),
    ];

    expect(sortAgents(mixed).map((a) => a.name)).toEqual([
      "Value Analyst",
      "Momentum Analyst",
      "Supply Chain Analyst",
      "Risk Analyst",
      "Credit Desk",
      "ESG Specialist",
      "Macro Analyst",
    ]);
  });

  it("never mutates the input array and returns a new array instance", () => {
    const input = [
      makeAgent(4, "Risk Analyst"),
      makeAgent(1, "Value Analyst"),
      makeAgent(10, "Credit Desk"),
    ];
    const frozenInput = Object.freeze([...input]) as AgentSummary[];
    const snapshot = input.map((a) => a.name);

    const sorted = sortAgents(frozenInput);

    expect(sorted).not.toBe(frozenInput);
    expect(frozenInput.map((a) => a.name)).toEqual(snapshot);
    expect(sorted.map((a) => a.name)).toEqual([
      "Value Analyst",
      "Risk Analyst",
      "Credit Desk",
    ]);
  });

  it("handles empty arrays and single-agent arrays cleanly", () => {
    const empty: AgentSummary[] = [];
    const sortedEmpty = sortAgents(empty);
    expect(sortedEmpty).toEqual([]);
    expect(sortedEmpty).not.toBe(empty);

    const single = [makeAgent(9, "Quantitative Desk")];
    const sortedSingle = sortAgents(single);
    expect(sortedSingle).toEqual(single);
    expect(sortedSingle).not.toBe(single);
  });
});

// ── 4. admin ────────────────────────────────────────────────────────────────

describe("admin", () => {
  it("returns true strictly for exact lowercase 'admin'", () => {
    expect(isAdminRole("admin")).toBe(true);
  });

  it("returns false for wrong case, padded whitespace, other roles, empty strings, and nullish values", () => {
    const nonAdminValues: Array<string | null | undefined> = [
      "ADMIN",
      "Admin",
      " admin ",
      "admin ",
      " user ",
      "user",
      "operator",
      "superuser",
      "",
      null,
      undefined,
    ];

    for (const value of nonAdminValues) {
      expect(isAdminRole(value)).toBe(false);
    }

    expect(isAdminRole(true as unknown as string)).toBe(false);
    expect(isAdminRole(1 as unknown as string)).toBe(false);
  });
});

// ── 5. magnetic-hover ───────────────────────────────────────────────────────

describe("magnetic-hover", () => {
  it("isMagneticHoverSuppressed returns false for normal fine-pointer desktop environments", () => {
    const matchMediaSpy = mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });

    expect(isMagneticHoverSuppressed()).toBe(false);
    expect(matchMediaSpy).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
    expect(matchMediaSpy).toHaveBeenCalledWith("(pointer: coarse)");
  });

  it("isMagneticHoverSuppressed returns true under prefers-reduced-motion: reduce or coarse pointer", () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": true,
      "(pointer: coarse)": false,
    });
    expect(isMagneticHoverSuppressed()).toBe(true);

    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": true,
    });
    expect(isMagneticHoverSuppressed()).toBe(true);

    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": true,
      "(pointer: coarse)": true,
    });
    expect(isMagneticHoverSuppressed()).toBe(true);
  });

  it("isMagneticHoverSuppressed returns false gracefully when matchMedia is missing or throws", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(isMagneticHoverSuppressed()).toBe(false);

    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: () => {
        throw new Error("matchMedia unavailable");
      },
    });
    expect(isMagneticHoverSuppressed()).toBe(false);
  });

  it("batches rapid onMouseMove events into a single rAF frame and sets 0.1px-rounded --mx/--my", () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });
    const raf = createManualRafController();
    const card = makeCardElement({ left: 100.25, top: 50.15 });

    const { result } = renderHook(() =>
      useMagneticPointerProps<HTMLDivElement>(),
    );

    act(() => {
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 110, clientY: 60 }));
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 120, clientY: 70 }));
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 142.34, clientY: 88.72 }));
    });

    // All 3 rapid pointer moves coalesced into 1 rAF call; styles not written until flush
    expect(raf.requestSpy).toHaveBeenCalledTimes(1);
    expect(card.style.getPropertyValue("--mx")).toBe("");
    expect(card.style.getPropertyValue("--my")).toBe("");

    act(() => {
      raf.flushFrame(16);
    });

    // 142.34 - 100.25 = 42.09 -> 42.1px; 88.72 - 50.15 = 38.57 -> 38.6px
    expect(card.style.getPropertyValue("--mx")).toBe("42.1px");
    expect(card.style.getPropertyValue("--my")).toBe("38.6px");

    // Next frame schedules a fresh rAF
    act(() => {
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 150.25, clientY: 75.15 }));
    });
    expect(raf.requestSpy).toHaveBeenCalledTimes(2);

    act(() => {
      raf.flushFrame(32);
    });
    expect(card.style.getPropertyValue("--mx")).toBe("50px");
    expect(card.style.getPropertyValue("--my")).toBe("25px");
  });

  it("cancels pending rAF on onMouseLeave for the active target and on unmount", () => {
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });
    const raf = createManualRafController();
    const card = makeCardElement({ left: 20, top: 10 });
    const otherCard = makeCardElement({ left: 0, top: 0 });

    const { result, unmount } = renderHook(() =>
      useMagneticPointerProps<HTMLDivElement>(),
    );

    // Queue move, leave a different element -> does NOT cancel active card's rAF
    act(() => {
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 80, clientY: 40 }));
      result.current.onMouseLeave(makeMouseEvent(otherCard));
    });
    expect(raf.callbacks.size).toBe(1);
    expect(raf.cancelSpy).not.toHaveBeenCalled();

    // Leaving the active target cancels pending rAF cleanly without writing styles
    act(() => {
      result.current.onMouseLeave(makeMouseEvent(card));
    });
    expect(raf.cancelSpy).toHaveBeenCalledTimes(1);
    expect(raf.callbacks.size).toBe(0);
    act(() => {
      raf.flushFrame(16);
    });
    expect(card.style.getPropertyValue("--mx")).toBe("");
    expect(card.style.getPropertyValue("--my")).toBe("");

    // Queue another move then unmount -> cancels pending rAF cleanly
    act(() => {
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 120, clientY: 60 }));
    });
    expect(raf.callbacks.size).toBe(1);

    unmount();
    expect(raf.cancelSpy).toHaveBeenCalledTimes(2);
    expect(raf.callbacks.size).toBe(0);
  });

  it("no-ops when suppressed and falls back synchronously when requestAnimationFrame is unavailable", () => {
    const raf = createManualRafController();
    const card = makeCardElement({ left: 10, top: 20 });

    const { result } = renderHook(() =>
      useMagneticPointerProps<HTMLDivElement>(),
    );

    // Suppressed via prefers-reduced-motion: reduce
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": true,
      "(pointer: coarse)": false,
    });
    act(() => {
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 60, clientY: 70 }));
    });
    expect(raf.requestSpy).not.toHaveBeenCalled();
    expect(card.style.getPropertyValue("--mx")).toBe("");
    expect(card.style.getPropertyValue("--my")).toBe("");

    // Suppressed via coarse pointer
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": true,
    });
    act(() => {
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 60, clientY: 70 }));
    });
    expect(raf.requestSpy).not.toHaveBeenCalled();
    expect(card.style.getPropertyValue("--mx")).toBe("");
    expect(card.style.getPropertyValue("--my")).toBe("");

    // Unsuppressed with missing requestAnimationFrame -> synchronous flush fallback
    mockMatchMedia({
      "(prefers-reduced-motion: reduce)": false,
      "(pointer: coarse)": false,
    });
    Object.defineProperty(window, "requestAnimationFrame", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    act(() => {
      result.current.onMouseMove(makeMouseEvent(card, { clientX: 55.44, clientY: 82.66 }));
    });
    expect(card.style.getPropertyValue("--mx")).toBe("45.4px");
    expect(card.style.getPropertyValue("--my")).toBe("62.7px");
  });
});
