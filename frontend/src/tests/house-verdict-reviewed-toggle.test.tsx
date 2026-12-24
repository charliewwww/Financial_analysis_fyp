/**
 * Cycle 174 (Track 174A — 163rd Vitest Suite):
 * Unit, integration & static-guard tests for HouseVerdictInspectDrawer
 * 1-Click `Mark Reviewed` / `Reviewed` (HKT daily triage sync) & canonical ticker matching.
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
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { ChiefVerdict } from "@/types/api";

vi.mock("@/lib/api", () => ({
  fetchChiefVerdict: vi.fn(),
  fetchStoredChiefVerdict: vi.fn(),
}));

import * as api from "@/lib/api";
import {
  canonicalizeHouseVerdictTicker,
  HouseVerdictInspectDrawer,
} from "@/components/HouseVerdictInspectDrawer";

function makeVerdict(overrides: Partial<ChiefVerdict> = {}): ChiefVerdict {
  return {
    ticker: "NVDA",
    action: "BUY",
    conviction: 4,
    deciding_reason:
      "Hyperscaler GB200 rack demand and TSMC CoWoS-L expansion outweigh near-term export noise.",
    summary:
      "Three of four desks align constructively on data center compute momentum.",
    agreement: "mixed",
    dissent:
      "Risk Analyst flags potential sovereign export licensing slippage in Q4.",
    risk_assessment:
      "Downside tail risk is capped by multi-quarter hyperscaler backlog visibility.",
    analysts: [
      {
        agent_id: 1,
        agent_name: "Supply Chain Analyst",
        signal: "BULLISH",
        conviction: 5,
        one_line: "CoWoS-L packaging ramp accelerates into Q4.",
      },
      {
        agent_id: 4,
        agent_name: "Risk Analyst",
        signal: "BEARISH",
        conviction: 2,
        one_line: "Export licensing review remains an overhang.",
      },
    ],
    generated_at: "2026-12-18T10:30:00Z",
    ...overrides,
  };
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function renderDrawer(
  props: React.ComponentProps<typeof HouseVerdictInspectDrawer>,
  qc: QueryClient = createQueryClient(),
) {
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer {...props} />
        </MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  document.body.style.overflow = "";
});

// ── 1. canonicalizeHouseVerdictTicker ────────────────────────────────────────

describe("canonicalizeHouseVerdictTicker", () => {
  it("normalizes US tickers by trimming, removing internal whitespace, and uppercasing", () => {
    expect(canonicalizeHouseVerdictTicker("nvda")).toBe("NVDA");
    expect(canonicalizeHouseVerdictTicker("  aapl  ")).toBe("AAPL");
    expect(canonicalizeHouseVerdictTicker("brk.b")).toBe("BRK.B");
    expect(canonicalizeHouseVerdictTicker(" ms ft ")).toBe("MSFT");
  });

  it("zero-pads 1–4 digit HKEX codes and collapses leading-zero aliases to 4-digit .HK", () => {
    expect(canonicalizeHouseVerdictTicker("700")).toBe("0700.HK");
    expect(canonicalizeHouseVerdictTicker("700.HK")).toBe("0700.HK");
    expect(canonicalizeHouseVerdictTicker("0700.HK")).toBe("0700.HK");
    expect(canonicalizeHouseVerdictTicker("00700.HK")).toBe("0700.HK");
    expect(canonicalizeHouseVerdictTicker(" 00700.hk ")).toBe("0700.HK");
    expect(canonicalizeHouseVerdictTicker("5.hk")).toBe("0005.HK");
    expect(canonicalizeHouseVerdictTicker(" 09 41 . hk ")).toBe("0941.HK");
  });

  it("preserves 5-digit HKEX codes and returns empty string for empty or whitespace input", () => {
    expect(canonicalizeHouseVerdictTicker("12345.HK")).toBe("12345.HK");
    expect(canonicalizeHouseVerdictTicker("12345")).toBe("12345.HK");
    expect(canonicalizeHouseVerdictTicker(" 12345.hk ")).toBe("12345.HK");
    expect(canonicalizeHouseVerdictTicker("")).toBe("");
    expect(canonicalizeHouseVerdictTicker("   \t\n  ")).toBe("");
  });
});

// ── 2. HouseVerdictInspectDrawer Mark Reviewed / Reviewed Toggle ─────────────

describe("HouseVerdictInspectDrawer Mark Reviewed / Reviewed HKT sync", () => {
  it("renders unreviewed Mark Reviewed button inside house-verdict-footer alongside existing actions", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 350,
    });
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "NVDA" }),
    );

    renderDrawer({ ticker: "NVDA", verdictId: 42, onClose: vi.fn() });

    const footer = await screen.findByTestId("house-verdict-footer");
    const reviewedBtn = within(footer).getByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(reviewedBtn).toBeEnabled());

    expect(reviewedBtn.tagName).toBe("BUTTON");
    expect(reviewedBtn).toHaveAttribute("type", "button");
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");
    expect(reviewedBtn.textContent).not.toContain("✓");
    expect(reviewedBtn.textContent).not.toContain("✔");
    expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);

    // Existing footer actions remain present alongside Mark Reviewed
    expect(within(footer).getByTestId("house-verdict-copy-btn")).toBeEnabled();
    expect(
      within(footer).getByTestId("house-verdict-save-note-btn"),
    ).toBeEnabled();
    expect(within(footer).getByTestId("house-verdict-pin-btn")).toBeEnabled();
    expect(
      within(footer).getByTestId("house-verdict-compare-link"),
    ).toHaveTextContent("Compare vs 0700.HK");
    expect(
      within(footer).getByRole("button", { name: /Ask Chat/i }),
    ).toBeInTheDocument();
    expect(
      within(footer).getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
  });

  it("clicking Mark Reviewed persists canonical US ticker to commute-review-store, flips to solid emerald Reviewed with single SVG and zero duplicate checkmarks, and plays complete sound", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "NVDA" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ ticker: "nvda", verdictId: 42, onClose: vi.fn() });

    const btn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn).not.toHaveTextContent("Mark Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.textContent).not.toContain("✔");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);

    // Solid Light & Dark emerald surface classes
    expect(btn.className).toContain("border-emerald-500/45");
    expect(btn.className).toContain("bg-emerald-50");
    expect(btn.className).toContain("text-emerald-800");
    expect(btn.className).toContain("hover:border-emerald-600/65");
    expect(btn.className).toContain("hover:bg-emerald-100");
    expect(btn.className).toContain("dark:border-emerald-400/45");
    expect(btn.className).toContain("dark:bg-[#0f2922]");
    expect(btn.className).toContain("dark:text-emerald-200");
    expect(btn.className).toContain("dark:hover:border-emerald-400/70");
    expect(btn.className).toContain("dark:hover:bg-[#14352c]");

    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  it("clicking Reviewed unmarks ticker, clears HKT storage key cleanly, reverts to Mark Reviewed, and plays tick sound", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "NVDA" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ ticker: "NVDA", verdictId: 42, onClose: vi.fn() });

    const btn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());

    // First click: mark reviewed
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(soundSpy).toHaveBeenCalledWith("complete");

    // Second click: unmark reviewed
    soundSpy.mockClear();
    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(btn.className).not.toContain("bg-emerald-50");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("persists canonical 0700.HK when marking an unpadded HKEX alias like 700.hk", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "0700.HK" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ ticker: " 700.hk ", verdictId: 70, onClose: vi.fn() });

    const btn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
  });

  it("recognizes pre-reviewed HKEX alias 700.HK immediately on a 0700.HK verdict and unmarks it cleanly with tick sound", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["700.HK"]),
    );
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "0700.HK" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ ticker: "0700.HK", verdictId: 71, onClose: vi.fn() });

    const btn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());

    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");
    expect(btn.textContent).not.toContain("✓");
    expect(btn.querySelectorAll("svg")).toHaveLength(1);

    fireEvent.click(btn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("unmarks all matching HKEX alias keys (700.HK, 00700.HK, 0700.HK) while preserving unrelated reviewed tickers", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["700.HK", "00700.HK", "0700.HK", "MSFT"]),
    );
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "0700.HK" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ ticker: "0700.HK", verdictId: 72, onClose: vi.fn() });

    const btn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());
    expect(btn).toHaveAttribute("aria-pressed", "true");

    // Unmark clears every Tencent alias while keeping MSFT intact
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(readStoredReviewed()).toEqual(["MSFT"]);

    // Re-marking writes canonical 0700.HK alongside MSFT
    soundSpy.mockClear();
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["MSFT", "0700.HK"]);
  });

  it("syncs live with external same-tab COMMUTE_REVIEWED_CHANGED_EVENT updates including HKEX alias keys", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "0700.HK" }),
    );

    renderDrawer({ ticker: "0700.HK", verdictId: 73, onClose: vi.fn() });

    const btn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // External sibling component marks alias 700.HK reviewed
    act(() => {
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["700.HK"]),
      );
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");

    // External sibling component clears reviewed list
    act(() => {
      window.localStorage.removeItem(getCommuteReviewedStorageKey());
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
  });

  it("syncs live across tabs via StorageEvent updates on HKT reviewed key and ignores unrelated keys", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "MSFT" }),
    );

    renderDrawer({ ticker: "MSFT", verdictId: 44, onClose: vi.fn() });

    const btn = await screen.findByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Unrelated localStorage key does not change Reviewed state
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "unrelated-key",
          newValue: '["MSFT"]',
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Cross-tab update on today's HKT commute-reviewed key
    act(() => {
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["MSFT"]),
      );
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: getCommuteReviewedStorageKey(),
          newValue: JSON.stringify(["MSFT"]),
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("data-reviewed", "true");
    expect(btn).toHaveTextContent("Reviewed");

    // Cross-tab clear via StorageEvent
    act(() => {
      window.localStorage.removeItem(getCommuteReviewedStorageKey());
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: getCommuteReviewedStorageKey(),
          newValue: null,
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("data-reviewed", "false");
    expect(btn).toHaveTextContent("Mark Reviewed");
  });

  it("updates Reviewed state dynamically when stepping across a tickerQueue and preserves mid-queue toggles", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["NVDA", "MSFT"]),
    );

    const tickerQueue = [
      { ticker: "NVDA", verdictId: 101 },
      { ticker: "0700.HK", verdictId: 102 },
      { ticker: "MSFT", verdictId: 103 },
    ] as const;

    vi.mocked(api.fetchStoredChiefVerdict).mockImplementation(async (sym) =>
      makeVerdict({ ticker: sym }),
    );
    const qc = createQueryClient();
    const onClose = vi.fn();

    const renderStep = (index: number) => (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer
            ticker={tickerQueue[index].ticker}
            verdictId={tickerQueue[index].verdictId}
            onClose={onClose}
          />
        </MarketProvider>
      </QueryClientProvider>
    );

    // Step 0: NVDA (pre-reviewed)
    const { rerender } = render(renderStep(0));
    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-reviewed-btn")).toBeEnabled();
    });
    expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveTextContent(
      "Reviewed",
    );

    // Step 1: 0700.HK (unreviewed)
    rerender(renderStep(1));
    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-reviewed-btn")).toBeEnabled();
      expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveTextContent(
        "Mark Reviewed",
      );
    });
    expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Mark 0700.HK reviewed while inspecting step 1
    fireEvent.click(screen.getByTestId("house-verdict-reviewed-btn"));
    expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveTextContent(
      "Reviewed",
    );

    // Step 2: MSFT (pre-reviewed)
    rerender(renderStep(2));
    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-reviewed-btn")).toBeEnabled();
    });
    expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Step back to 1: 0700.HK remains Reviewed
    rerender(renderStep(1));
    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-reviewed-btn")).toBeEnabled();
    });
    expect(screen.getByTestId("house-verdict-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(readStoredReviewed()).toEqual(["NVDA", "MSFT", "0700.HK"]);
  });

  it("disables house-verdict-reviewed-btn while the stored house verdict is loading", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockReturnValue(
      new Promise<ChiefVerdict>(() => {}),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ ticker: "NVDA", verdictId: 201, onClose: vi.fn() });

    await screen.findByTestId("house-verdict-skeleton");
    const reviewedBtn = screen.getByTestId("house-verdict-reviewed-btn");

    expect(reviewedBtn).toBeDisabled();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");

    fireEvent.click(reviewedBtn);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(readStoredReviewed()).toEqual([]);
  });

  it("disables house-verdict-reviewed-btn when stored house verdict lookup fails while preserving Open Decision Desk", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockRejectedValue(
      new Error("No stored house verdict found."),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ ticker: "MSFT", verdictId: 202, onClose: vi.fn() });

    await screen.findByTestId("house-verdict-fallback");
    const footer = screen.getByTestId("house-verdict-footer");
    const reviewedBtn = within(footer).getByTestId("house-verdict-reviewed-btn");

    expect(reviewedBtn).toBeDisabled();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");

    fireEvent.click(reviewedBtn);
    expect(soundSpy).not.toHaveBeenCalled();
    expect(readStoredReviewed()).toEqual([]);

    expect(
      within(footer).getByRole("link", { name: /Open Decision Desk/i }),
    ).toHaveAttribute("href", "/tickers?ticker=MSFT");
  });

  it("renders nothing when ticker is null or blank whitespace", () => {
    const { rerender } = renderDrawer({ ticker: null, onClose: vi.fn() });
    expect(screen.queryByTestId("house-verdict-inspect-drawer")).toBeNull();
    expect(screen.queryByTestId("house-verdict-reviewed-btn")).toBeNull();

    const qc = createQueryClient();
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer ticker="   " onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    expect(screen.queryByTestId("house-verdict-inspect-drawer")).toBeNull();
    expect(screen.queryByTestId("house-verdict-reviewed-btn")).toBeNull();
  });

  it("keeps Pin, Ask Chat, Compare vs peer, and Open Decision Desk independent from Reviewed toggle", async () => {
    togglePinnedTicker("0700.HK");
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "NVDA" }),
    );

    renderDrawer({ ticker: "NVDA", verdictId: 42, onClose: vi.fn() });

    const dialog = await screen.findByTestId("house-verdict-inspect-drawer");
    const reviewedBtn = within(dialog).getByTestId("house-verdict-reviewed-btn");
    const pinBtn = within(dialog).getByTestId("house-verdict-pin-btn");
    await waitFor(() => expect(reviewedBtn).toBeEnabled());

    // Mark Reviewed does not alter Pin state
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    expect(isTickerPinned("NVDA")).toBe(false);

    // Pinning does not clear Reviewed state
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("NVDA")).toBe(true);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");

    // Ask Chat still dispatches evidence chat event cleanly
    const chatListener = vi.fn();
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    try {
      fireEvent.click(within(dialog).getByRole("button", { name: /Ask Chat/i }));
      expect(chatListener).toHaveBeenCalledTimes(1);
      const evt = chatListener.mock.calls[0][0] as CustomEvent<OpenEvidenceChatDetail>;
      expect(evt.detail).toEqual({ ticker: "NVDA" });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, chatListener);
    }

    expect(
      within(dialog).getByTestId("house-verdict-compare-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA&compare=0700.HK");
  });

  it("preserves Escape key and backdrop dismissal after toggling Mark Reviewed while keeping reviewed state persisted", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "NVDA" }),
    );
    const onClose = vi.fn();

    renderDrawer({ ticker: "NVDA", verdictId: 42, onClose });

    const dialog = await screen.findByTestId("house-verdict-inspect-drawer");
    const reviewedBtn = within(dialog).getByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(reviewedBtn).toBeEnabled());

    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    // Escape key triggers onClose without losing persisted reviewed state
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    // Backdrop mouseDown also triggers onClose
    const backdrop = dialog.parentElement as HTMLElement;
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  it("enforces mobile-safe flex-wrap layout and static source guard with zero .al-glass, zero backdrop-blur, and zero duplicate checkmarks", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["0700.HK"]),
    );
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeVerdict({ ticker: "0700.HK" }),
    );

    renderDrawer({ ticker: "0700.HK", verdictId: 79, onClose: vi.fn() });

    const drawer = await screen.findByTestId("house-verdict-inspect-drawer");
    const backdrop = drawer.parentElement as HTMLElement;
    const footer = within(drawer).getByTestId("house-verdict-footer");
    const reviewedBtn = within(footer).getByTestId("house-verdict-reviewed-btn");
    await waitFor(() => expect(reviewedBtn).toBeEnabled());

    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(footer.className).toContain("flex-wrap");

    expect(reviewedBtn.className).toContain("min-w-0");
    expect(reviewedBtn.className).toContain("max-w-full");
    expect(reviewedBtn.className).toContain("shrink-0");
    expect(reviewedBtn.className).toContain("whitespace-nowrap");

    for (const root of [backdrop, drawer]) {
      expect(root.className).not.toContain("al-glass");
      expect(root.className).not.toContain("backdrop-blur");
      expect(root.querySelector(".al-glass")).toBeNull();
      const blurred = Array.from(root.querySelectorAll("*")).filter((el) =>
        (el.getAttribute("class") ?? "").includes("backdrop-blur"),
      );
      expect(blurred).toHaveLength(0);
    }

    const sourcePath = path.resolve(
      __dirname,
      "../components/HouseVerdictInspectDrawer.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    expect(source).not.toContain("Reviewed ✓");
    expect(source).not.toContain("Reviewed ✔");
    expect(source).not.toMatch(/C:\\Users\\/i);
    expect(source).toContain("export function canonicalizeHouseVerdictTicker");
    expect(source).toContain("useCommuteReviewed");
    expect(source).toContain('data-testid="house-verdict-reviewed-btn"');
  });
});
