/**
 * Cycle 173 (Track 173C — 162nd Vitest Suite):
 * Unit, integration & static-guard tests for SignalQuickInspectDrawer
 * 1-Click `Mark Reviewed` / `Reviewed` (HKT daily triage sync) & `Open Desk →`.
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
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { SignalCard } from "@/types/api";

vi.mock("@/lib/api", () => ({
  fetchSignalCard: vi.fn(),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
}));

import * as api from "@/lib/api";
import {
  canonicalizeInspectTicker,
  SignalQuickInspectDrawer,
} from "@/components/SignalQuickInspectDrawer";

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 501,
    ticker: "NVDA",
    run_id: "run-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Hyperscaler rack orders expand CoWoS utilization into 2H.",
    key_catalyst: "Advanced packaging capacity ramp exceeds Q3 guidance.",
    key_risk: "Export licensing delays slow regional data-center shipments.",
    confidence: 0.86,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        id: "src-1",
        title: "NVIDIA FY26 Form 10-K",
        domain: "sec.gov",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/10k.htm",
        page_number: 42,
        section_path: "Item 7 > Data Center Revenue",
        quote: "Data center compute revenue grew 94% year-over-year.",
      },
    ],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    analysis_text:
      "## THESIS\nHyperscaler rack orders expand CoWoS utilization into 2H.",
    created_at: "2026-12-12T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function renderDrawer(
  props: React.ComponentProps<typeof SignalQuickInspectDrawer>,
  qc: QueryClient = createQueryClient(),
) {
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer {...props} />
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
  clearTickerNotes();
  document.body.style.overflow = "";
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  document.body.style.overflow = "";
});

// ── 1. canonicalizeInspectTicker ─────────────────────────────────────────────

describe("canonicalizeInspectTicker", () => {
  it("normalizes US tickers by trimming, stripping whitespace, and uppercasing", () => {
    expect(canonicalizeInspectTicker("nvda")).toBe("NVDA");
    expect(canonicalizeInspectTicker("  aapl  ")).toBe("AAPL");
    expect(canonicalizeInspectTicker("brk.b")).toBe("BRK.B");
    expect(canonicalizeInspectTicker(" ms ft ")).toBe("MSFT");
  });

  it("zero-pads 1–4 digit HKEX tickers and collapses leading-zero aliases to 4-digit .HK", () => {
    expect(canonicalizeInspectTicker("700.HK")).toBe("0700.HK");
    expect(canonicalizeInspectTicker("0700.HK")).toBe("0700.HK");
    expect(canonicalizeInspectTicker("00700.HK")).toBe("0700.HK");
    expect(canonicalizeInspectTicker(" 00700.hk ")).toBe("0700.HK");
    expect(canonicalizeInspectTicker("700")).toBe("0700.HK");
    expect(canonicalizeInspectTicker("5.hk")).toBe("0005.HK");
    expect(canonicalizeInspectTicker(" 09 41 . hk ")).toBe("0941.HK");
  });

  it("preserves 5-digit HKEX codes and returns empty string for blank or whitespace input", () => {
    expect(canonicalizeInspectTicker("12345.HK")).toBe("12345.HK");
    expect(canonicalizeInspectTicker("12345")).toBe("12345.HK");
    expect(canonicalizeInspectTicker(" 12345.hk ")).toBe("12345.HK");
    expect(canonicalizeInspectTicker("")).toBe("");
    expect(canonicalizeInspectTicker("   \t\n  ")).toBe("");
  });
});

// ── 2. Mark Reviewed / Reviewed & Open Desk → Footer Actions ─────────────────

describe("SignalQuickInspectDrawer Mark Reviewed & Open Desk actions", () => {
  it("renders unreviewed Mark Reviewed button and Open Desk link inside signal-quick-inspect-footer alongside Open Full Memo", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 501, ticker: "NVDA" }),
    );

    renderDrawer({ cardId: 501, onClose: vi.fn() });

    const footer = await screen.findByTestId("signal-quick-inspect-footer");
    await waitFor(() => {
      expect(
        within(footer).getByTestId("signal-inspect-reviewed-btn"),
      ).toBeEnabled();
    });

    const reviewedBtn = within(footer).getByTestId("signal-inspect-reviewed-btn");
    expect(reviewedBtn.tagName).toBe("BUTTON");
    expect(reviewedBtn).toHaveAttribute("type", "button");
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");
    expect(reviewedBtn.textContent).not.toContain("✓");
    expect(reviewedBtn.textContent).not.toContain("✔");
    expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);

    const deskLink = within(footer).getByTestId("signal-inspect-open-desk-link");
    expect(deskLink.tagName).toBe("A");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(deskLink).toHaveTextContent("Open Desk →");

    const memoLink = within(footer).getByRole("link", {
      name: /Open Full Memo/i,
    });
    expect(memoLink).toHaveAttribute("href", "/signals/501");
  });

  it("marks ticker reviewed in commute-review-store, flips to solid emerald Reviewed with single SVG and zero duplicate checkmarks, and plays complete sound", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 501, ticker: "nvda" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ cardId: 501, onClose: vi.fn() });

    const btn = await screen.findByTestId("signal-inspect-reviewed-btn");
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

    // Solid emerald editorial surface in Light & Dark modes
    expect(btn.className).toContain("border-emerald-500/45");
    expect(btn.className).toContain("bg-emerald-50");
    expect(btn.className).toContain("text-emerald-800");
    expect(btn.className).toContain("dark:border-emerald-400/45");
    expect(btn.className).toContain("dark:bg-[#0f2922]");
    expect(btn.className).toContain("dark:text-emerald-200");

    expect(readStoredReviewed()).toEqual(["NVDA"]);
  });

  it("unmarks an already-reviewed ticker back to Mark Reviewed and plays tick sound", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 501, ticker: "NVDA" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ cardId: 501, onClose: vi.fn() });

    const btn = await screen.findByTestId("signal-inspect-reviewed-btn");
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
    expect(btn.querySelectorAll("svg")).toHaveLength(1);
    expect(
      window.localStorage.getItem(getCommuteReviewedStorageKey()),
    ).toBeNull();
  });

  it("recognizes pre-reviewed HKEX alias 700.HK on a 0700.HK card and clears it cleanly on toggle", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["700.HK"]),
    );
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 700, ticker: "0700.HK" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ cardId: 700, onClose: vi.fn() });

    const btn = await screen.findByTestId("signal-inspect-reviewed-btn");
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

  it("clears all duplicate HKEX alias keys on unmark and writes canonical 0700.HK when marking unpadded 700.HK", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["700.HK", "00700.HK", "0700.HK", "MSFT"]),
    );
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 701, ticker: "700.HK" }),
    );
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ cardId: 701, onClose: vi.fn() });

    const btn = await screen.findByTestId("signal-inspect-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());
    expect(btn).toHaveAttribute("aria-pressed", "true");

    // Unmark removes all three Tencent alias variants while preserving MSFT
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(readStoredReviewed()).toEqual(["MSFT"]);

    // Re-marking unpadded 700.HK persists canonical 0700.HK
    soundSpy.mockClear();
    fireEvent.click(btn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["MSFT", "0700.HK"]);
  });

  it("live-syncs Reviewed state with external commute-review-store custom events and cross-tab storage events", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 502, ticker: "MSFT" }),
    );

    renderDrawer({ cardId: 502, onClose: vi.fn() });

    const btn = await screen.findByTestId("signal-inspect-reviewed-btn");
    await waitFor(() => expect(btn).toBeEnabled());
    expect(btn).toHaveAttribute("aria-pressed", "false");

    // Same-tab external store mutation
    act(() => {
      window.localStorage.setItem(
        getCommuteReviewedStorageKey(),
        JSON.stringify(["MSFT"]),
      );
      window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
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

  it("invokes onClose and plays tick desk audio when clicking Open Desk link", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 501, ticker: "NVDA" }),
    );
    const onClose = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderDrawer({ cardId: 501, onClose });

    const deskLink = await screen.findByTestId("signal-inspect-open-desk-link");
    expect(deskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");

    fireEvent.click(deskLink);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("builds properly encoded Open Desk hrefs for HKEX 0700.HK and special-character symbols", async () => {
    const cardsById: Record<number, SignalCard> = {
      700: makeCard({ id: 700, ticker: " 0700.hk " }),
      701: makeCard({ id: 701, ticker: "BRK/B" }),
      702: makeCard({ id: 702, ticker: "^HSI" }),
    };
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => cardsById[id]);

    const onClose = vi.fn();
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const qc = createQueryClient();

    const { rerender } = renderDrawer({ cardId: 700, onClose }, qc);

    const hkLink = await screen.findByTestId("signal-inspect-open-desk-link");
    expect(hkLink).toHaveAttribute("href", "/tickers?ticker=0700.HK");
    fireEvent.click(hkLink);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(onClose).toHaveBeenCalledTimes(1);

    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={701} onClose={onClose} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
        "href",
        "/tickers?ticker=BRK%2FB",
      );
    });

    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={702} onClose={onClose} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
        "href",
        "/tickers?ticker=%5EHSI",
      );
    });
  });

  it("updates Reviewed state and Open Desk href live when stepping across cardIds", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["NVDA", "MSFT"]),
    );

    const cardsById: Record<number, SignalCard> = {
      501: makeCard({ id: 501, ticker: "NVDA" }),
      700: makeCard({ id: 700, ticker: "0700.HK" }),
      502: makeCard({ id: 502, ticker: "MSFT" }),
    };
    const cardIds = [501, 700, 502] as const;

    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => cardsById[id]);
    const qc = createQueryClient();
    const onClose = vi.fn();

    const renderStep = (cid: number) => (
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={cid} onClose={onClose} />
        </MarketProvider>
      </QueryClientProvider>
    );

    // Step 0: NVDA (reviewed)
    const { rerender } = render(renderStep(cardIds[0]));
    await waitFor(() => {
      expect(screen.getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
        "href",
        "/tickers?ticker=NVDA",
      );
    });
    expect(screen.getByTestId("signal-inspect-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("signal-inspect-reviewed-btn")).toHaveTextContent(
      "Reviewed",
    );

    // Step 1: 0700.HK (unreviewed)
    rerender(renderStep(cardIds[1]));
    await waitFor(() => {
      expect(screen.getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
        "href",
        "/tickers?ticker=0700.HK",
      );
    });
    expect(screen.getByTestId("signal-inspect-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(screen.getByTestId("signal-inspect-reviewed-btn")).toHaveTextContent(
      "Mark Reviewed",
    );

    // Step 2: MSFT (reviewed)
    rerender(renderStep(cardIds[2]));
    await waitFor(() => {
      expect(screen.getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
        "href",
        "/tickers?ticker=MSFT",
      );
    });
    expect(screen.getByTestId("signal-inspect-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("signal-inspect-reviewed-btn")).toHaveTextContent(
      "Reviewed",
    );
  });

  it("disables Mark Reviewed and hides Open Desk cleanly while loading", async () => {
    vi.mocked(api.fetchSignalCard).mockReturnValue(new Promise<SignalCard>(() => {}));

    renderDrawer({ cardId: 801, onClose: vi.fn() });

    await screen.findByTestId("quick-inspect-skeleton");
    const footer = screen.getByTestId("signal-quick-inspect-footer");
    const reviewedBtn = within(footer).getByTestId("signal-inspect-reviewed-btn");

    expect(reviewedBtn).toBeDisabled();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");
    expect(
      within(footer).queryByTestId("signal-inspect-open-desk-link"),
    ).not.toBeInTheDocument();
    expect(
      within(footer).getByRole("link", { name: /Open Full Memo/i }),
    ).toHaveAttribute("href", "/signals/801");
  });

  it("disables Mark Reviewed and hides Open Desk cleanly on fetch error without crashing", async () => {
    vi.mocked(api.fetchSignalCard).mockRejectedValue(
      new Error("Signal lookup unavailable"),
    );

    renderDrawer({ cardId: 802, onClose: vi.fn() });

    await screen.findByTestId("quick-inspect-error");
    const footer = screen.getByTestId("signal-quick-inspect-footer");
    const reviewedBtn = within(footer).getByTestId("signal-inspect-reviewed-btn");

    expect(reviewedBtn).toBeDisabled();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveAttribute("data-reviewed", "false");
    expect(
      within(footer).queryByTestId("signal-inspect-open-desk-link"),
    ).not.toBeInTheDocument();
    expect(
      within(footer).getByRole("link", { name: /Open Full Memo/i }),
    ).toHaveAttribute("href", "/signals/802");
  });

  it("disables Mark Reviewed and hides Open Desk when card ticker is blank whitespace", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 803, ticker: "   " }),
    );

    renderDrawer({ cardId: 803, onClose: vi.fn() });

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    await within(drawer).findByTestId("quick-inspect-evidence-score");

    const footer = within(drawer).getByTestId("signal-quick-inspect-footer");
    const reviewedBtn = within(footer).getByTestId("signal-inspect-reviewed-btn");
    expect(reviewedBtn).toBeDisabled();
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(
      within(footer).queryByTestId("signal-inspect-open-desk-link"),
    ).not.toBeInTheDocument();
  });

  it("preserves layered Escape isolation with BuyRealityCheckModal while Reviewed and Open Desk are active", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({
        id: 515,
        ticker: "NVDA",
        price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
        technical_snapshot: [
          {
            ticker: "NVDA",
            sma_20: 188.0,
            support_level: 182.0,
            resistance_level: 224.0,
          },
        ],
      }),
    );
    const onClose = vi.fn();

    renderDrawer({ cardId: 515, onClose });

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const reviewedBtn = await within(drawer).findByTestId(
      "signal-inspect-reviewed-btn",
    );
    await waitFor(() => expect(reviewedBtn).toBeEnabled());

    // Mark reviewed first, then launch BuyRealityCheckModal
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(within(drawer).getByTestId("signal-inspect-buy-check-btn"));
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    // First Escape closes only BuyRealityCheckModal; drawer + Reviewed + Open Desk remain open
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("signal-quick-inspect-drawer")).toBeInTheDocument();
    expect(screen.getByTestId("signal-inspect-reviewed-btn")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByTestId("signal-inspect-open-desk-link")).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA",
    );

    // Second Escape closes SignalQuickInspectDrawer
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("enforces mobile-safe flex-wrap pill layout with zero .al-glass and zero backdrop-blur in rendered DOM", async () => {
    window.localStorage.setItem(
      getCommuteReviewedStorageKey(),
      JSON.stringify(["0700.HK"]),
    );
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeCard({ id: 710, ticker: "0700.HK" }),
    );

    renderDrawer({ cardId: 710, onClose: vi.fn() });

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    const drawer = screen.getByTestId("signal-quick-inspect-drawer");
    const footer = within(drawer).getByTestId("signal-quick-inspect-footer");
    const reviewedBtn = await within(footer).findByTestId(
      "signal-inspect-reviewed-btn",
    );
    const deskLink = await within(footer).findByTestId(
      "signal-inspect-open-desk-link",
    );

    expect(footer.className).toContain("min-w-0");
    expect(footer.className).toContain("max-w-full");
    expect(footer.className).toContain("flex-wrap");

    for (const pill of [reviewedBtn, deskLink]) {
      expect(pill.className).toContain("min-w-0");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");
    }

    for (const root of [backdrop, drawer]) {
      expect(root.className).not.toContain("al-glass");
      expect(root.className).not.toContain("backdrop-blur");
      expect(root.querySelector(".al-glass")).toBeNull();
      const blurred = Array.from(root.querySelectorAll("*")).filter((el) =>
        (el.getAttribute("class") ?? "").includes("backdrop-blur"),
      );
      expect(blurred).toHaveLength(0);
    }
  });

  it("static source guard enforces zero .al-glass, zero backdrop-blur, and zero duplicate checkmarks in SignalQuickInspectDrawer.tsx", () => {
    const sourcePath = path.resolve(
      __dirname,
      "../components/SignalQuickInspectDrawer.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(/\bal-glass\b/);
    expect(source).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?/i);
    expect(source).not.toContain("Reviewed ✓");
    expect(source).not.toContain("Reviewed ✔");
    expect(source).toContain("export function canonicalizeInspectTicker");
    expect(source).toContain("useCommuteReviewed");
    expect(source).toContain('data-testid="signal-inspect-reviewed-btn"');
    expect(source).toContain('data-testid="signal-inspect-open-desk-link"');
  });
});
