/**
 * Unit & component tests for Cycle 199 — Track 199C (235th Vitest Suite — 20 tests):
 * Clean 2-Tab Separation (`Overview & Models` | `Run Ledger & Pace`), Smart Top-10
 * Run Ledger Pagination & Concise Copy Diet for `/spend` (`SpendBoard.tsx`).
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_VISIBLE_SPEND_RUNS,
  SpendBoard,
  type SpendWorkspaceTab,
} from "@/components/SpendBoard";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import type { SignalCard } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/spend",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
}));

const BRUSHED_GOLD_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS_RE = new RegExp("\\bal-" + "glass\\b");
const FORBIDDEN_BLUR_RE = new RegExp("backdrop-" + "blur", "i");

const FIFTEEN_TICKERS = [
  "NVDA",
  "0700.HK",
  "MSFT",
  "AAPL",
  "TSM",
  "9988.HK",
  "AVGO",
  "AMD",
  "3690.HK",
  "LLY",
  "META",
  "1299.HK",
  "GOOGL",
  "AMZN",
  "0388.HK",
] as const;

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 1,
    ticker: "NVDA",
    run_id: "run-199c",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Datacenter demand remains resilient.",
    key_catalyst: "Next-gen rack ramp",
    key_risk: "Margin normalization",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [],
    technical_snapshot: [],
    created_at: new Date().toISOString(),
    status: "active",
    llm_model: "qwen3.5:9b",
    llm_prompt_tokens: 20_000,
    llm_completion_tokens: 5_000,
    ...overrides,
  };
}

/**
 * 15-run mixed fixture (12 local qwen3.5:9b + 3 cloud gpt-4o/gemini-2.5-flash)
 * with distinct recent timestamps and token counts for pagination, filter,
 * sort, privacy, and word-count reduction tests.
 */
function makeFifteenRunFixture(): SignalCard[] {
  const nowMs = Date.now();
  return FIFTEEN_TICKERS.map((ticker, idx) => {
    const isCloud = idx === 1 || idx === 4 || idx === 9;
    const model =
      idx === 1
        ? "gpt-4o"
        : idx === 4 || idx === 9
          ? "google/gemini-2.5-flash"
          : "qwen3.5:9b";
    return makeSignalCard({
      id: 19901 + idx,
      ticker,
      llm_model: model,
      llm_prompt_tokens: (15 - idx) * 10_000 + (isCloud ? 30_000 : 0),
      llm_completion_tokens: (15 - idx) * 2_000,
      confidence: isCloud ? 0.8 : 0.88,
      validation_score: "PASSED",
      created_at: new Date(nowMs - (idx + 1) * 3_600_000).toISOString(),
    });
  });
}

function renderSpendBoard() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <SpendBoard />
    </QueryClientProvider>,
  );
}

function countVisibleWords(root: HTMLElement): number {
  const clone = root.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".hidden, [aria-hidden='true']").forEach((el) => {
    if (el.classList.contains("hidden")) {
      el.remove();
    }
  });
  return (clone.textContent ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  window.localStorage.clear();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

describe("Cycle 199C — SpendBoard 2-Tab Separation, Top-10 Pagination & Copy Diet", () => {
  it("1. exports DEFAULT_VISIBLE_SPEND_RUNS = 10 and SpendWorkspaceTab union ('overview' | 'ledger')", () => {
    expect(DEFAULT_VISIBLE_SPEND_RUNS).toBe(10);
    const tabs: readonly SpendWorkspaceTab[] = ["overview", "ledger"];
    expect(tabs).toEqual(["overview", "ledger"]);
  });

  it("2. mounts on default Overview & Models tab right beneath the 4 KPI cards while keeping Run Ledger & Pace unmounted", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const tablist = await screen.findByTestId("spend-workspace-tabs");
    const kpiAvg = screen.getByTestId("spend-kpi-card-avg");
    expect(tablist).toHaveAttribute("role", "tablist");
    expect(tablist).toHaveAttribute("aria-label", "Spend workspace sections");
    expect(
      Boolean(kpiAvg.compareDocumentPosition(tablist) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);

    const overviewTab = screen.getByTestId("spend-tab-overview");
    const ledgerTab = screen.getByTestId("spend-tab-ledger");
    expect(overviewTab).toHaveTextContent("Overview & Models");
    expect(ledgerTab).toHaveTextContent("Run Ledger & Pace");
    expect(overviewTab).toHaveAttribute("role", "tab");
    expect(overviewTab).toHaveAttribute("aria-selected", "true");
    expect(overviewTab).toHaveAttribute("tabindex", "0");
    expect(ledgerTab).toHaveAttribute("role", "tab");
    expect(ledgerTab).toHaveAttribute("aria-selected", "false");
    expect(ledgerTab).toHaveAttribute("tabindex", "-1");

    const panel = screen.getByTestId("spend-tabpanel-overview");
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", "spend-tab-overview");
    expect(overviewTab).toHaveAttribute("aria-controls", "spend-tabpanel-overview");

    // Tab 1 shows Unit Economics + Model Breakdown (4-lens sort, quality pills, Ollama callout)
    expect(screen.getByTestId("spend-unit-economics")).toBeInTheDocument();
    expect(screen.getByTestId("spend-model-breakdown")).toBeInTheDocument();
    expect(screen.getByTestId("spend-model-sort-group")).toBeInTheDocument();
    expect(
      screen.getByRole("note", { name: /cost-vs-quality frontier callout/i }),
    ).toBeInTheDocument();

    // Tab 2 heavy sections remain completely unmounted on initial load
    expect(screen.queryByTestId("spend-ollama-savings-card")).not.toBeInTheDocument();
    expect(screen.queryByTestId("spend-runs-table")).not.toBeInTheDocument();
    expect(screen.queryAllByTestId("spend-run-row")).toHaveLength(0);
  });

  it("3. switches to Run Ledger & Pace with playDeskSound('tick') strictly on tab change and mounts Pace Simulator + Recent Runs Ledger", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    const overviewTab = await screen.findByTestId("spend-tab-overview");
    const ledgerTab = screen.getByTestId("spend-tab-ledger");

    // Re-clicking active tab must NOT fire tick sound
    soundSpy.mockClear();
    fireEvent.click(overviewTab);
    expect(soundSpy).not.toHaveBeenCalled();

    // Clicking Tab 2 fires tick sound once and mounts Pace + Run Ledger
    fireEvent.click(ledgerTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(ledgerTab).toHaveAttribute("aria-selected", "true");
    expect(overviewTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByTestId("spend-tabpanel-ledger")).toHaveAttribute(
      "aria-labelledby",
      "spend-tab-ledger",
    );
    expect(screen.getByTestId("spend-ollama-savings-card")).toBeInTheDocument();
    expect(screen.getByTestId("spend-pace-presets")).toBeInTheDocument();
    expect(screen.getByTestId("spend-savings-custom-pace-input")).toBeInTheDocument();
    expect(screen.getByTestId("spend-runs-table")).toBeInTheDocument();
    expect(screen.queryByTestId("spend-model-breakdown")).not.toBeInTheDocument();
    expect(screen.queryByTestId("spend-unit-economics")).not.toBeInTheDocument();

    // Re-clicking active Tab 2 suppresses tick sound
    soundSpy.mockClear();
    fireEvent.click(ledgerTab);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("4. supports WAI-ARIA ArrowRight, ArrowLeft, Home, and End keyboard navigation with wrap-around and focus sync", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    const tablist = await screen.findByTestId("spend-workspace-tabs");
    const overviewTab = screen.getByTestId("spend-tab-overview");
    const ledgerTab = screen.getByTestId("spend-tab-ledger");

    overviewTab.focus();
    soundSpy.mockClear();

    // ArrowRight -> ledger
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(ledgerTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(ledgerTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // ArrowRight wrap -> overview
    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(overviewTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(overviewTab);
    expect(soundSpy).toHaveBeenCalledTimes(2);

    // ArrowLeft wrap -> ledger
    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(ledgerTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(ledgerTab);
    expect(soundSpy).toHaveBeenCalledTimes(3);

    // Home -> overview
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(overviewTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(overviewTab);
    expect(soundSpy).toHaveBeenCalledTimes(4);

    // Pressing Home again on already-active overview must NOT play sound
    soundSpy.mockClear();
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(soundSpy).not.toHaveBeenCalled();

    // End -> ledger
    fireEvent.keyDown(tablist, { key: "End" });
    expect(ledgerTab).toHaveAttribute("aria-selected", "true");
    expect(document.activeElement).toBe(ledgerTab);
    expect(soundSpy).toHaveBeenCalledTimes(1);
  });

  it("5. paginates 15 filtered runs down to top 10 by default on Run Ledger & Pace with brushed-gold pagination footer", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    fireEvent.click(await screen.findByTestId("spend-tab-ledger"));

    const rows = screen.getAllByTestId("spend-run-row");
    expect(rows).toHaveLength(10);

    const paginationBar = screen.getByTestId("spend-runs-pagination-bar");
    expect(paginationBar).toHaveTextContent("Showing 10 of 15");

    const toggleBtn = screen.getByTestId("spend-runs-toggle-all");
    expect(toggleBtn).toHaveTextContent("Show all 15 runs");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("6. expands 10 -> 15 runs and collapses 15 -> 10 runs on spend-runs-toggle-all click with tick audio", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSpendBoard();
    fireEvent.click(await screen.findByTestId("spend-tab-ledger"));

    const toggleBtn = screen.getByTestId("spend-runs-toggle-all");
    soundSpy.mockClear();

    // Expand to all 15
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(15);
    expect(screen.getByTestId("spend-runs-pagination-bar")).toHaveTextContent(
      "Showing 15 of 15",
    );
    expect(toggleBtn).toHaveTextContent("Show top 10");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "true");

    // Collapse back to top 10
    soundSpy.mockClear();
    fireEvent.click(toggleBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);
    expect(screen.getByTestId("spend-runs-pagination-bar")).toHaveTextContent(
      "Showing 10 of 15",
    );
    expect(toggleBtn).toHaveTextContent("Show all 15 runs");
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
  });

  it("7. auto-resets expanded pagination back to top 10 when search query changes (derived filter signature, zero useEffect setState)", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    fireEvent.click(await screen.findByTestId("spend-tab-ledger"));

    // Expand to all 15
    fireEvent.click(screen.getByTestId("spend-runs-toggle-all"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(15);

    // Search for "qwen" (12 local runs) -> resets automatically to top 10
    const searchInput = screen.getByTestId("spend-runs-search");
    fireEvent.change(searchInput, { target: { value: "qwen" } });
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);
    expect(screen.getByTestId("spend-runs-pagination-bar")).toHaveTextContent(
      "Showing 10 of 12",
    );
    expect(screen.getByTestId("spend-runs-toggle-all")).toHaveTextContent(
      "Show all 12 runs",
    );

    // Expand filtered qwen results to 12, then clear search -> resets back to top 10 of 15
    fireEvent.click(screen.getByTestId("spend-runs-toggle-all"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(12);

    fireEvent.click(screen.getByTestId("spend-runs-search-clear"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);
    expect(screen.getByTestId("spend-runs-pagination-bar")).toHaveTextContent(
      "Showing 10 of 15",
    );
  });

  it("8. auto-resets expanded pagination back to top 10 on cost-tier, run-sort, and time-window changes", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    fireEvent.click(await screen.findByTestId("spend-tab-ledger"));

    // Expand to 15 -> switch cost tier to Local $0.00 (12 runs) -> resets to 10
    fireEvent.click(screen.getByTestId("spend-runs-toggle-all"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(15);

    fireEvent.click(screen.getByTestId("spend-tier-local"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);
    expect(screen.getByTestId("spend-runs-pagination-bar")).toHaveTextContent(
      "Showing 10 of 12",
    );

    // Expand to 12 -> switch sort to Most Tokens -> resets to 10
    fireEvent.click(screen.getByTestId("spend-runs-toggle-all"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(12);

    fireEvent.click(screen.getByTestId("spend-runs-sort-tokens"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);

    // Expand to 12 -> switch time window to 30d -> resets to 10
    fireEvent.click(screen.getByTestId("spend-runs-toggle-all"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(12);

    fireEvent.click(screen.getByTestId("spend-range-30d"));
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);
  });

  it("9. hides pagination bar cleanly when filtered runs are <= 10 (exact 10 or search-narrowed subset)", async () => {
    const tenCards = makeFifteenRunFixture().slice(0, 10);
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: tenCards,
      total: tenCards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    fireEvent.click(await screen.findByTestId("spend-tab-ledger"));

    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);
    expect(screen.queryByTestId("spend-runs-pagination-bar")).not.toBeInTheDocument();
    expect(screen.queryByTestId("spend-runs-toggle-all")).not.toBeInTheDocument();

    // Narrow to 4 HKEX runs -> still no pagination bar
    fireEvent.change(screen.getByTestId("spend-runs-search"), {
      target: { value: ".HK" },
    });
    expect(screen.getAllByTestId("spend-run-row")).toHaveLength(3);
    expect(screen.queryByTestId("spend-runs-pagination-bar")).not.toBeInTheDocument();
  });

  it("10. keeps Copy Spend Brief exporting full 15-run totals across both tabs even while Tab 2 is paginated to 10", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      renderSpendBoard();
      await screen.findByTestId("spend-workspace-tabs");

      // Copy from Tab 1 (Overview & Models)
      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-brief-btn"));
      });
      const mdTab1 = String(writeText.mock.calls[0]?.[0] ?? "");
      expect(mdTab1).toContain("15 recorded (15 total cards)");
      expect(mdTab1).toContain("12 local $0.00");

      // Switch to Tab 2 (paginated to top 10) and copy again -> identical full 15-run brief
      fireEvent.click(screen.getByTestId("spend-tab-ledger"));
      expect(screen.getAllByTestId("spend-run-row")).toHaveLength(10);

      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-brief-btn"));
      });
      const mdTab2 = String(writeText.mock.calls[1]?.[0] ?? "");
      expect(mdTab2).toBe(mdTab1);
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("11. preserves Hide $ privacy mask state across tab switches and through top-10 -> all-15 pagination expansion", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-workspace-tabs");

    const privacyBtn = screen.getByTestId("spend-privacy-toggle-btn");
    fireEvent.click(privacyBtn);
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("••••");

    // Switch to Tab 2 -> privacy remains active across savings card, payback strip, and all 10 visible run rows
    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    expect(privacyBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("spend-savings-usd")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-run-cost-19902")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-run-cost-19902")).toHaveAttribute(
      "data-masked",
      "true",
    );

    // Expand to all 15 rows -> rows 11..15 are also masked
    fireEvent.click(screen.getByTestId("spend-runs-toggle-all"));
    expect(screen.getByTestId("spend-run-cost-19915")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-run-cost-19915")).toHaveAttribute(
      "data-masked",
      "true",
    );

    // Switch back to Tab 1 -> Unit Economics and KPIs stay masked
    fireEvent.click(screen.getByTestId("spend-tab-overview"));
    expect(screen.getByTestId("spend-kpi-total-cost")).toHaveTextContent("••••");
    expect(screen.getByTestId("spend-unit-economics")).toHaveTextContent("••••");
  });

  it("12. enforces concise 4-8 word copy diet across header and savings card while keeping metrics and badges intact", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    await screen.findByTestId("spend-workspace-tabs");

    const headerSub = screen.getByText("Token usage and estimated cost by model.");
    expect(headerSub).toBeInTheDocument();
    expect(headerSub.textContent?.trim().split(/\s+/).length).toBeLessThanOrEqual(8);

    // Legacy multi-sentence verbose explanations are gone
    expect(container.textContent).not.toContain("provider invoices");
    expect(container.textContent).not.toContain("DeepSeek list rates");

    // Tab 2 concise savings card subtitle
    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    const savingsCard = screen.getByTestId("spend-ollama-savings-card");
    expect(savingsCard).toHaveTextContent("Avoided cloud spend at GPT-4o rates ($2.50/$10.00 per 1M).");
    expect(savingsCard.textContent).not.toContain("Counterfactual cloud spend avoided");
  });

  it("13. delivers measurable initial visible word-count reduction on Overview & Models vs full combined workspace", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    await screen.findByTestId("spend-model-breakdown");
    const tab1Words = countVisibleWords(container);

    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    fireEvent.click(screen.getByTestId("spend-runs-toggle-all"));
    const tab2ExpandedWords = countVisibleWords(container);

    // Tab 1 alone must be substantially leaner than stacking both tabs + 15 runs vertically
    expect(tab1Words).toBeLessThan(tab2ExpandedWords);
    const combinedPanelWords = tab1Words + tab2ExpandedWords;
    const reductionRatio = 1 - tab1Words / combinedPanelWords;
    expect(reductionRatio).toBeGreaterThan(0.5);
  });

  it("14. applies high-contrast solid Light & Dark brushed-gold classes to active tab and pagination bar without .al-chip-btn", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const overviewTab = await screen.findByTestId("spend-tab-overview");
    const ledgerTab = screen.getByTestId("spend-tab-ledger");

    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(overviewTab.className).toContain(cls);
    }
    expect(overviewTab.className).not.toContain("al-chip-btn");
    expect(ledgerTab.className).not.toContain("al-chip-btn");
    expect(ledgerTab.className).not.toContain("bg-[#fef9eb]");

    fireEvent.click(ledgerTab);
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(ledgerTab.className).toContain(cls);
    }

    const paginationBar = screen.getByTestId("spend-runs-pagination-bar");
    for (const cls of BRUSHED_GOLD_CLASSES) {
      expect(paginationBar.className).toContain(cls);
    }
    expect(screen.getByTestId("spend-runs-toggle-all").className).not.toContain(
      "al-chip-btn",
    );
  });

  it("15. marks tab bar and pagination bar print:hidden while keeping print masthead accurate across tabs", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const tablist = await screen.findByTestId("spend-workspace-tabs");
    expect(tablist).toHaveClass("al-print-hide", "print:hidden");

    const masthead = screen.getByTestId("spend-print-masthead");
    expect(masthead).toHaveTextContent("15 recorded (12 local $0.00 · 3 cloud)");

    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    const paginationBar = screen.getByTestId("spend-runs-pagination-bar");
    expect(paginationBar).toHaveClass("al-print-hide", "print:hidden");
    expect(screen.getByTestId("spend-runs-controls")).toHaveClass(
      "al-print-hide",
      "print:hidden",
    );
    expect(masthead).toHaveTextContent("15 recorded (12 local $0.00 · 3 cloud)");
  });

  it("16. enforces mobile 390x844 min-w-0 max-w-full flex-wrap overflow guards on tabs, panels, and pagination bar", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    const tablist = await screen.findByTestId("spend-workspace-tabs");
    const overviewTab = screen.getByTestId("spend-tab-overview");
    const ledgerTab = screen.getByTestId("spend-tab-ledger");
    const panelOverview = screen.getByTestId("spend-tabpanel-overview");

    for (const el of [tablist]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
      expect(el.className).toContain("flex-wrap");
    }
    for (const btn of [overviewTab, ledgerTab]) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("whitespace-nowrap");
    }
    expect(panelOverview.className).toContain("min-w-0");
    expect(panelOverview.className).toContain("max-w-full");

    fireEvent.click(ledgerTab);
    const panelLedger = screen.getByTestId("spend-tabpanel-ledger");
    const paginationBar = screen.getByTestId("spend-runs-pagination-bar");
    const toggleBtn = screen.getByTestId("spend-runs-toggle-all");

    expect(panelLedger.className).toContain("min-w-0");
    expect(panelLedger.className).toContain("max-w-full");
    expect(paginationBar.className).toContain("min-w-0");
    expect(paginationBar.className).toContain("max-w-full");
    expect(paginationBar.className).toContain("flex-wrap");
    expect(toggleBtn.className).toContain("min-w-0");
    expect(toggleBtn.className).toContain("max-w-full");
  });

  it("17. renders concise empty & filtered-empty states cleanly with Reset filters and non-nested Decision Desk link", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      page_size: 100,
    });

    const { unmount } = renderSpendBoard();
    expect(await screen.findByText("No analysis runs yet.")).toBeInTheDocument();
    expect(screen.getByText("Run an analyst board to track spend.")).toBeInTheDocument();
    const deskLink = screen.getByRole("link", { name: /Open Decision Desk/i });
    expect(deskLink).toHaveAttribute("href", "/tickers");
    expect(deskLink.querySelector("button")).toBeNull();
    unmount();

    // Filtered-empty state (local-only dataset filtered to Cloud)
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [makeSignalCard({ id: 9001, ticker: "NVDA", llm_model: "qwen3.5:9b" })],
      total: 1,
      page: 1,
      page_size: 100,
    });

    renderSpendBoard();
    await screen.findByTestId("spend-workspace-tabs");
    fireEvent.click(screen.getByTestId("spend-tier-cloud"));
    expect(screen.getByText("No matching runs.")).toBeInTheDocument();
    expect(screen.getByText("Widen the window or reset filters.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByTestId("spend-unit-economics")).toBeInTheDocument();
  });

  it("18. maintains zero duplicate DOM IDs and zero duplicate checkmarks across both tabs", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    try {
      const { container } = renderSpendBoard();
      await screen.findByTestId("spend-workspace-tabs");

      const assertUniqueIds = () => {
        const ids = Array.from(container.querySelectorAll("[id]")).map((el) => el.id);
        expect(new Set(ids).size).toBe(ids.length);
      };

      assertUniqueIds();

      // Copy Spend Brief uses single literal checkmark with zero SVG checkmarks
      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-brief-btn"));
      });
      const briefBtn = screen.getByTestId("spend-copy-brief-btn");
      expect(briefBtn).toHaveTextContent("✓ Copied brief");
      expect(briefBtn.querySelectorAll("svg")).toHaveLength(0);

      // Switch to Tab 2 -> unique IDs & single SVG Check without literal ✓
      fireEvent.click(screen.getByTestId("spend-tab-ledger"));
      assertUniqueIds();

      await act(async () => {
        fireEvent.click(screen.getByTestId("spend-copy-savings-btn"));
      });
      const roiBtn = screen.getByTestId("spend-copy-savings-btn");
      expect(roiBtn).toHaveTextContent("Copied ROI");
      expect(roiBtn.textContent).not.toContain("✓");
      expect(roiBtn.querySelectorAll("svg")).toHaveLength(1);
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("19. enforces zero nested interactive controls (a > button, button > a, a > a, button > button) across both tabs", async () => {
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    await screen.findByTestId("spend-workspace-tabs");

    const assertNoNestedInteractive = () => {
      expect(container.querySelector("a button")).toBeNull();
      expect(container.querySelector("button a")).toBeNull();
      expect(container.querySelector("a a")).toBeNull();
      expect(container.querySelector("button button")).toBeNull();
    };

    assertNoNestedInteractive();
    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    assertNoNestedInteractive();

    // Verify BYO Settings link renders directly as an anchor without nested button
    const byoLink = within(container).getByRole("link", { name: /Configure BYO key/i });
    expect(byoLink).toHaveAttribute("href", "/settings");
    expect(byoLink.querySelector("button")).toBeNull();
  });

  it("20. passes source-level and DOM guardrails: zero .al-glass, zero backdrop-blur, zero setState in useEffect, and zero private paths", async () => {
    const sourcePath = path.resolve(
      process.cwd(),
      "src/components/SpendBoard.tsx",
    );
    const source = fs.readFileSync(sourcePath, "utf8");

    expect(source).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(source).not.toMatch(FORBIDDEN_BLUR_RE);
    expect(source).not.toContain(["C:", "Users", ""].join("\\"));
    expect(source).not.toContain(["", "Users", ""].join("/"));

    // Inspect every useEffect body to guarantee zero setState calls inside useEffect
    const effectMatches = Array.from(
      source.matchAll(/useEffect\s*\(\s*\(\)\s*=>\s*\{([\s\S]*?)\n  \}\s*,/g),
    );
    expect(effectMatches.length).toBeGreaterThanOrEqual(1);
    for (const match of effectMatches) {
      const body = match[1] ?? "";
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    // Rendered DOM check on both tabs
    const cards = makeFifteenRunFixture();
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: cards,
      total: cards.length,
      page: 1,
      page_size: 100,
    });

    const { container } = renderSpendBoard();
    await screen.findByTestId("spend-workspace-tabs");
    expect(container.innerHTML).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(container.innerHTML).not.toMatch(FORBIDDEN_BLUR_RE);

    fireEvent.click(screen.getByTestId("spend-tab-ledger"));
    expect(container.innerHTML).not.toMatch(FORBIDDEN_GLASS_RE);
    expect(container.innerHTML).not.toMatch(FORBIDDEN_BLUR_RE);
  });
});
