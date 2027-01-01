/**
 * Cycle 201 — Track 201B (239th Vitest Suite · 20 focused tests):
 * `/signals/[id]` Thesis Metadata Sanitizer (`sanitizeThesisPreview` / `isDegenerateThesisStub`),
 * Concise Reading Polish, High-Contrast Solid Brushed-Gold Active Pills,
 * Zero Nested Interactive Controls (`<Link className={buttonVariants(...)}>`),
 * and Strict Next.js 16 / Zero-Glass / Zero-Blur / Zero-useEffect-setState Guardrails.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as SignalDetailPageModule from "@/app/signals/[id]/page";
import SignalDetailPage from "@/app/signals/[id]/page";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import {
  TICKER_NOTE_MAX_LENGTH,
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import { clearTradeJournal } from "@/lib/trade-journal-store";
import type { AgentSummary, SignalCard } from "@/types/api";

const mockFetchSignalCard = vi.fn();
const mockFetchSignalPredictions = vi.fn();
const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "201" }),
  usePathname: () => "/signals/201",
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchSignalPredictions: (...args: unknown[]) =>
    mockFetchSignalPredictions(...args),
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

type ExtendedSignalCard = SignalCard & {
  raw_analysis?: string | null;
  raw_pipeline_state?: {
    prices?: Array<Record<string, unknown>>;
    technicals?: Array<Record<string, unknown>>;
  };
};

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Channel checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Momentum Analyst",
    description: "Price action",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<ExtendedSignalCard> = {}): ExtendedSignalCard {
  return {
    id: 201,
    ticker: "NVDA",
    run_id: "run-201b",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries accelerate datacenter growth [1] with tight CoWoS allocation [2].",
    key_catalyst:
      "Data Center revenue rose 42% YoY on hyperscaler rack deployments [1].",
    key_risk: "Daily close below $180.00 invalidates near-term breakout [2].",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS advanced packaging fully booked." },
    ],
    numerical_claims: [
      {
        claim: "Data Center revenue increased 42% YoY.",
        verified: true,
        source: "Form 10-Q p. 14",
      },
      {
        claim: "Channel estimate points to 75k racks.",
        verified: false,
        source: "Unverified channel blog",
      },
    ],
    sources: [
      {
        id: "src-1",
        url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
        title: "NVIDIA Q1 FY2027 Form 10-Q",
        domain: "sec.gov",
        source_type: "sec_filing",
        section_path: "Part I > Item 2 — MD&A",
        page_number: 14,
        quote: "Data Center revenue increased 42% year-over-year.",
        retrieval_method: "page_index",
        published: "2026-05-28",
        verified: true,
      },
      {
        id: "src-2",
        url: "https://www.reuters.com/technology/nvda-cowos-2026",
        title: "TSMC expands CoWoS packaging capacity",
        domain: "reuters.com",
        source_type: "web_news",
        quote: "Foundry utilization remains fully booked through Q4.",
        retrieval_method: "hybrid_rrf",
        published: "2026-06-10",
        verified: true,
      },
    ],
    sector_context: "AI Semiconductors",
    analysis_text: [
      "## THESIS",
      "Blackwell rack deliveries accelerate datacenter growth [1] with tight CoWoS allocation [2].",
      "",
      "## EVIDENCE",
      "Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
      "",
      "## RISK ASSESSMENT",
      "Tighter export limits remain the primary downside watch item [2].",
    ].join("\n"),
    rag_metadata: {
      total_results: 2,
      page_index_hits: 1,
      hybrid_hits: 1,
      memory_hits: 0,
    },
    created_at: "2026-12-25T10:00:00Z",
    status: "published",
    ...overrides,
  };
}

function mockCard(card: ExtendedSignalCard, siblings: ExtendedSignalCard[] = [card]) {
  mockFetchSignalCard.mockResolvedValue(card);
  mockFetchSignals.mockResolvedValue({
    items: siblings,
    total: siblings.length,
    page: 1,
    page_size: 16,
  });
}

function renderPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <SignalDetailPage />
    </QueryClientProvider>,
  );
}

const GOLD_ACTIVE_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();

  mockCard(makeCard());
  mockFetchSignalPredictions.mockResolvedValue([]);
  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearAllLevelAlerts();
  clearTradeJournal();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ── Group A: Degenerate Metadata Stub Sanitization (7 tests) ──────────────────

describe("SignalDetailPage degenerate thesis metadata sanitization", () => {
  it("1. replaces 'Ticker:** NVDA' degenerate one_line with clean parsed.thesis and keeps clickable [1] citations", async () => {
    mockCard(
      makeCard({
        one_line: "Ticker:** NVDA",
        analysis_text: [
          "## THESIS",
          "Hyperscaler capex upgrades extend Blackwell backlog into Q3 [1].",
          "",
          "## EVIDENCE",
          "Form 10-Q confirms Data Center revenue surged 42% YoY [1].",
        ].join("\n"),
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent(
      /Hyperscaler capex upgrades extend Blackwell backlog into Q3/i,
    );
    expect(coreRow.textContent).not.toContain("Ticker:");
    expect(coreRow.textContent).not.toContain("**");
    expect(within(coreRow).getByRole("button", { name: /\[1\]/ })).toBeInTheDocument();
  });

  it("2. replaces '**Ticker:** MSFT' degenerate one_line with clean key_catalyst when ## THESIS is absent", async () => {
    mockCard(
      makeCard({
        ticker: "MSFT",
        one_line: "**Ticker:** MSFT",
        key_catalyst: "Azure AI workloads lifted cloud growth 34% YoY [SOURCE: SEC 10-Q].",
        analysis_text: "",
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent(/Azure AI workloads lifted cloud growth 34% YoY/i);
    expect(coreRow.textContent).not.toContain("Ticker:");
    expect(coreRow.textContent).not.toContain("**");
  });

  it("3. replaces '**Stock:** 0700.HK' degenerate one_line with first clean substantive line from raw_analysis (bilingual HKEX)", async () => {
    mockCard(
      makeCard({
        ticker: "0700.HK",
        one_line: "**Stock:** 0700.HK",
        key_catalyst: "",
        analysis_text: "",
        raw_analysis: [
          "# Report Header",
          "**Stock:** 0700.HK",
          "Signal: BULLISH",
          "---",
          "- **微信視頻號** AI廣告轉化率提升，毛利率穩步擴張。",
        ].join("\n"),
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent("微信視頻號 AI廣告轉化率提升，毛利率穩步擴張。");
    expect(coreRow.textContent).not.toContain("Stock:");
    expect(coreRow.textContent).not.toContain("Signal:");
    expect(coreRow.textContent).not.toContain("**");
  });

  it("4. skips 'Signal: BULLISH' in one_line and line 1 of ## THESIS to recover line 2 inside ## THESIS", async () => {
    mockCard(
      makeCard({
        one_line: "Signal: BULLISH",
        key_catalyst: "Secondary catalyst fallback.",
        analysis_text: [
          "## THESIS",
          "Signal: BULLISH",
          "Blackwell gross margins stabilize above 73% as rack yields improve.",
          "",
          "## EVIDENCE",
          "Supply checks confirm rack integration cadence accelerated.",
        ].join("\n"),
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent(
      "Blackwell gross margins stabilize above 73% as rack yields improve.",
    );
    expect(coreRow.textContent).not.toContain("Signal: BULLISH");
  });

  it("5. skips stacked metadata stubs across ## THESIS, one_line, and key_catalyst to pull the first clean analysis line", async () => {
    mockCard(
      makeCard({
        one_line: "Ticker:** NVDA",
        key_catalyst: "**Ticker:** MSFT",
        analysis_text: [
          "## THESIS",
          "Signal: BULLISH",
          "",
          "## EVIDENCE",
          "```json",
          "ignored fenced line",
          "```",
          "**Stock:** 0700.HK",
          "CoWoS wafer capacity bookings climbed 35% into H2 [1].",
        ].join("\n"),
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent(
      /CoWoS wafer capacity bookings climbed 35% into H2/i,
    );
    expect(coreRow.textContent).not.toContain("Ticker:");
    expect(coreRow.textContent).not.toContain("Stock:");
    expect(coreRow.textContent).not.toContain("Signal:");
    expect(coreRow.textContent).not.toContain("ignored fenced line");
  });

  it("6. displays concise fallback when all thesis sources are degenerate stubs and never leaks stub strings", async () => {
    mockCard(
      makeCard({
        one_line: "Ticker:** NVDA",
        key_catalyst: "",
        key_risk: "",
        analysis_text: "## THESIS\n**Ticker:** NVDA\nSignal: BULLISH",
        raw_analysis: "**Stock:** 0700.HK",
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent("No executive thesis recorded.");
    expect(coreRow.textContent).not.toContain("Ticker:");
    expect(coreRow.textContent).not.toContain("Stock:");
    expect(coreRow.textContent).not.toContain("Signal:");
  });

  it("7. preserves normal substantive thesis intact with clickable [1] and [SOURCE:...] citation pills opening CitationDrawer", async () => {
    mockCard(
      makeCard({
        one_line:
          "Blackwell rack deliveries sustain 74% gross margin [1] as foundry demand holds [SOURCE: Reuters].",
        analysis_text: [
          "## THESIS",
          "Blackwell rack deliveries sustain 74% gross margin [1] as foundry demand holds [SOURCE: Reuters].",
          "",
          "## EVIDENCE",
          "Form 10-Q confirms Data Center momentum [1].",
        ].join("\n"),
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    expect(coreRow).toHaveTextContent(
      /Blackwell rack deliveries sustain 74% gross margin/i,
    );
    expect(within(coreRow).getByRole("button", { name: /reuters/i })).toBeInTheDocument();

    fireEvent.click(within(coreRow).getByRole("button", { name: /\[1\]/ }));
    const drawer = await screen.findByRole("dialog", {
      name: /evidence & source provenance/i,
    });
    const inspected = within(drawer).getByRole("region", {
      name: /inspected source/i,
    });
    expect(within(inspected).getByText("NVIDIA Q1 FY2027 Form 10-Q")).toBeInTheDocument();
  });
});

// ── Group B: Save to Note & Export Sanitization (4 tests) ─────────────────────

describe("SignalDetailPage Save to Note and brief export sanitization", () => {
  it("8. Save to Note stores sanitized parsed.thesis (never 'Ticker:** NVDA', never [SOURCE:...], <= 200 chars)", async () => {
    mockCard(
      makeCard({
        id: 201,
        ticker: "NVDA",
        one_line: "Ticker:** NVDA",
        analysis_text: [
          "## THESIS",
          "**Blackwell** rack shipments lift datacenter margin above 73% [SOURCE: SEC 10-Q p.14].",
        ].join("\n"),
      }),
    );

    renderPage();

    const saveBtn = await screen.findByTestId("signal-detail-save-note-btn");
    fireEvent.click(saveBtn);

    const saved = getTickerNote("NVDA");
    expect(saved).not.toBeNull();
    expect(saved!.note).toBe(
      "[Signal #201 · BULLISH 4/5] Blackwell rack shipments lift datacenter margin above 73%.",
    );
    expect(saved!.note).not.toContain("Ticker:");
    expect(saved!.note).not.toContain("[SOURCE:");
    expect(saved!.note).not.toContain("**");
    expect(saved!.note.length).toBeLessThanOrEqual(TICKER_NOTE_MAX_LENGTH);
  });

  it("9. Save to Note on '**Ticker:** MSFT' with no ## THESIS falls back cleanly to key_catalyst", async () => {
    mockCard(
      makeCard({
        id: 202,
        ticker: "MSFT",
        one_line: "**Ticker:** MSFT",
        key_catalyst: "Azure AI cloud bookings grew 34% YoY [SOURCE: Form 10-Q].",
        analysis_text: "",
      }),
    );

    renderPage();

    const saveBtn = await screen.findByTestId("signal-detail-save-note-btn");
    fireEvent.click(saveBtn);

    const saved = getTickerNote("MSFT");
    expect(saved).not.toBeNull();
    expect(saved!.note).toBe(
      "[Signal #202 · BULLISH 4/5] Azure AI cloud bookings grew 34% YoY.",
    );
    expect(saved!.note).not.toContain("Ticker:");
    expect(saved!.note).not.toContain("[SOURCE:");
  });

  it("10. Save to Note falls back to clean raw_analysis line on '**Stock:** 0700.HK' and saves prefix-only when all fields are stubs", async () => {
    // 1. Clean raw_analysis fallback
    mockCard(
      makeCard({
        id: 203,
        ticker: "0700.HK",
        one_line: "**Stock:** 0700.HK",
        key_catalyst: "",
        analysis_text: "",
        raw_analysis: "**Stock:** 0700.HK\nWeChat ad monetization expands gross margin to 53%.",
      }),
    );

    const firstView = renderPage();
    fireEvent.click(await screen.findByTestId("signal-detail-save-note-btn"));
    const hkSaved = getTickerNote("0700.HK");
    expect(hkSaved).not.toBeNull();
    expect(hkSaved!.note).toBe(
      "[Signal #203 · BULLISH 4/5] WeChat ad monetization expands gross margin to 53%.",
    );
    expect(hkSaved!.note).not.toContain("Stock:");
    firstView.unmount();

    // 2. All fields are degenerate stubs -> saves clean prefix only, never stub text
    clearTickerNotes();
    mockCard(
      makeCard({
        id: 204,
        ticker: "NVDA",
        one_line: "Ticker:** NVDA",
        key_catalyst: "Signal: BULLISH",
        analysis_text: "**Ticker:** NVDA",
        raw_analysis: "**Stock:** 0700.HK",
      }),
    );

    renderPage();
    fireEvent.click(await screen.findByTestId("signal-detail-save-note-btn"));
    const stubOnlySaved = getTickerNote("NVDA");
    expect(stubOnlySaved).not.toBeNull();
    expect(stubOnlySaved!.note).toBe("[Signal #204 · BULLISH 4/5]");
    expect(stubOnlySaved!.note).not.toContain("Ticker:");
    expect(stubOnlySaved!.note).not.toContain("Stock:");
  });

  it("11. Copy Brief never exports 'Ticker:** NVDA' or 'Signal: BULLISH' stubs in Markdown tear sheet", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    mockCard(
      makeCard({
        id: 205,
        ticker: "NVDA",
        one_line: "Ticker:** NVDA",
        key_catalyst: "Hyperscaler orders expanded 30% QoQ [SOURCE: Reuters].",
        analysis_text: "## THESIS\nSignal: BULLISH",
      }),
    );

    renderPage();

    const copyBtn = await screen.findByRole("button", { name: /copy brief/i });
    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const md = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(md).toContain("## Executive Thesis");
    expect(md).toContain("Hyperscaler orders expanded 30% QoQ.");
    expect(md).not.toContain("Ticker:** NVDA");
    expect(md).not.toContain("Signal: BULLISH");
  });
});

// ── Group C: Concise Copy Diet & Clean Interactive Styling (5 tests) ──────────

describe("SignalDetailPage concise copy diet, solid brushed-gold pills & clean links", () => {
  it("12. renders crisp 4-5 word empty fallbacks across Thesis Ledger and Pending 5d Outcome", async () => {
    mockCard(
      makeCard({
        one_line: "",
        key_catalyst: "",
        key_risk: "",
        analysis_text: "",
      }),
    );

    renderPage();

    const coreRow = await screen.findByTestId("thesis-row-core-thesis");
    const catalystRow = screen.getByTestId("thesis-row-key-catalyst");
    const riskRow = screen.getByTestId("thesis-row-invalidation-risk");
    const outcomeTile = screen.getByTestId("kpi-tile-outcome");

    expect(coreRow).toHaveTextContent("No executive thesis recorded.");
    expect(catalystRow).toHaveTextContent("No primary catalyst specified.");
    expect(riskRow).toHaveTextContent("No invalidation threshold specified.");
    expect(outcomeTile).toHaveTextContent("5d check awaiting market close");
  });

  it("13. renders concise 6-word compact-card empty analysis notice without verbose legacy multi-sentence copy", async () => {
    mockCard(
      makeCard({
        analysis_text: "",
        raw_analysis: null,
      }),
    );

    renderPage();

    const emptyNotice = await screen.findByTestId("signal-compact-analysis-empty");
    const paragraph = emptyNotice.querySelector("p") as HTMLElement;
    const text = paragraph.textContent?.trim() ?? "";
    expect(text).toBe("Compact card only — re-run for full memo.");
    const words = text.replace(/—/g, "").trim().split(/\s+/).filter(Boolean);
    expect(words.length).toBeGreaterThanOrEqual(4);
    expect(words.length).toBeLessThanOrEqual(8);
    expect(text).not.toContain("This older card only contains");
  });

  it("14. renders concise helper copy in supply-chain fallback, unmatched citation tooltip, and active Evidence Lens banner", async () => {
    mockCard(
      makeCard({
        one_line: "Hyperscaler orders expanded 30% QoQ [SOURCE: Unmatched Desk Note].",
        supply_chain_impact: [{ ticker: "TSM", direction: "▲", reason: "" }],
        analysis_text: [
          "## THESIS",
          "Hyperscaler orders expanded 30% QoQ [SOURCE: Unmatched Desk Note].",
          "",
          "## EVIDENCE",
          "Form 10-Q confirms Data Center momentum [1].",
        ].join("\n"),
      }),
    );

    renderPage();

    // 1. Supply-chain fallback
    const supplySection = (await screen.findByRole("heading", {
      name: "Supply-Chain Ripple",
    })).closest("section") as HTMLElement;
    expect(supplySection).toHaveTextContent("Linked supply-chain exposure.");
    expect(supplySection.textContent).not.toContain(
      "Ripple identified in analyst signal card.",
    );

    // 2. Unmatched citation tooltip fallback
    const coreRow = screen.getByTestId("thesis-row-core-thesis");
    const unmatchedPill = within(coreRow).getByRole("button", {
      name: /unmatched desk note/i,
    });
    fireEvent.mouseEnter(unmatchedPill.parentElement as HTMLElement);
    const tooltip = within(unmatchedPill.parentElement as HTMLElement).getByRole(
      "tooltip",
    );
    expect(tooltip).toHaveTextContent("Click to inspect source provenance.");
    expect(tooltip.textContent).not.toContain(
      "Click to open the Evidence Drawer and inspect source provenance.",
    );

    // 3. Active Evidence Lens memo banner
    const lensRegion = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    fireEvent.click(within(lensRegion).getByRole("button", { name: /filings/i }));
    const memoSection = screen.getByTestId("analyst-memo-breakdown");
    expect(memoSection).toHaveTextContent("· 1/2 matching citations highlighted");
  });

  it("15. uses solid high-contrast brushed-gold active pill classes across Lens, Reading-Width, Collapse-All, Section TOC, Sibling Stepper, and Claim Filters", async () => {
    const primary = makeCard({ id: 201, agent_id: 1 });
    const sibling = makeCard({ id: 202, agent_id: 2, signal: "NEUTRAL" });
    mockCard(primary, [primary, sibling]);

    renderPage();

    // 1. Sibling Desk Stepper active pill
    const currentDeskPill = await screen.findByTestId("sibling-desk-pill-201");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(currentDeskPill.className).toContain(token);
    }

    // 2. Evidence Lens active pill
    const lensRegion = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    const allLensBtn = within(lensRegion).getByRole("button", { name: /all/i });
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(allLensBtn.className).toContain(token);
    }

    // 3. Reading-Width toggle active pill
    const widthBtn = screen.getByTestId("signal-reading-width-toggle");
    fireEvent.click(widthBtn);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(widthBtn.className).toContain(token);
    }

    // 4. Collapse-All active pill
    const collapseBtn = screen.getByTestId("signal-collapse-all-btn");
    fireEvent.click(collapseBtn);
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(collapseBtn.className).toContain(token);
    }

    // 5. Section TOC active pill
    const tocBtn0 = screen.getByTestId("signal-toc-btn-0");
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(tocBtn0.className).toContain(token);
    }

    // 6. Claim Ledger active filter pill
    const claimsGroup = screen.getByRole("group", {
      name: /filter numerical claims/i,
    });
    const allClaimsBtn = within(claimsGroup).getByRole("button", { name: /all/i });
    for (const token of GOLD_ACTIVE_TOKENS) {
      expect(allClaimsBtn.className).toContain(token);
    }
  });

  it("16. renders footer Back to Library and Decision Desk via Link + buttonVariants with zero nested interactive controls (a button, button a, a a, button button)", async () => {
    const primary = makeCard({ id: 201, agent_id: 1 });
    const sibling = makeCard({ id: 202, agent_id: 2 });
    mockCard(primary, [primary, sibling]);

    const { container } = renderPage();
    await screen.findByTestId("executive-summary-matrix");

    expect(container.querySelectorAll("a button")).toHaveLength(0);
    expect(container.querySelectorAll("button a")).toHaveLength(0);
    expect(container.querySelectorAll("a a")).toHaveLength(0);
    expect(container.querySelectorAll("button button")).toHaveLength(0);

    const backLinks = screen.getAllByRole("link", { name: /back to library/i });
    expect(backLinks.length).toBeGreaterThanOrEqual(2);
    const footerBackLink = backLinks[backLinks.length - 1];
    expect(footerBackLink).toHaveAttribute("href", "/signals");
    expect(footerBackLink.className).toContain("rounded-full");
    expect(footerBackLink.querySelector("button")).toBeNull();

    const deskLinks = screen.getAllByRole("link", { name: /decision desk/i });
    expect(deskLinks.length).toBeGreaterThanOrEqual(2);
    const footerDeskLink = deskLinks[deskLinks.length - 1];
    expect(footerDeskLink).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(footerDeskLink.className).toContain("rounded-full");
    expect(footerDeskLink.querySelector("button")).toBeNull();
  });
});

// ── Group D: Architectural, Next.js 16 & Mobile Guardrails (4 tests) ──────────

describe("SignalDetailPage architectural, Next.js 16 & mobile 390x844 guardrails", () => {
  it("17. enforces strict Next.js 16 default-only export and wires sanitizeThesisPreview & isDegenerateThesisStub", () => {
    expect(Object.keys(SignalDetailPageModule)).toEqual(["default"]);
    expect(typeof SignalDetailPageModule.default).toBe("function");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
      "utf8",
    );
    const exportLines = source
      .split(/\r?\n/)
      .filter((line) => /^\s*export\b/.test(line));
    expect(exportLines).toEqual([
      "export default function SignalDetailPage() {",
    ]);
    expect(source).toContain("sanitizeThesisPreview");
    expect(source).toContain("isDegenerateThesisStub");
    expect(source).toContain("buttonVariants");
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, and zero private paths across source and rendered DOM", async () => {
    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");
    const forbiddenWinPath = ["C:", "Users", ""].join("\\");
    const forbiddenUnixPath = ["", "Users", ""].join("/");
    const forbiddenHomePath = ["", "home", ""].join("/");

    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(new RegExp(`\\b${forbiddenGlass}\\b`));
    expect(source).not.toMatch(new RegExp(`\\b${forbiddenBlur}\\b`));
    expect(source).not.toContain(forbiddenWinPath);
    expect(source).not.toContain(forbiddenUnixPath);
    expect(source).not.toContain(forbiddenHomePath);

    const { container } = renderPage();
    await screen.findByTestId("executive-summary-matrix");

    expect(container.querySelector(`.${forbiddenGlass}`)).toBeNull();
    expect(container.innerHTML).not.toContain(forbiddenGlass);
    expect(container.innerHTML).not.toContain(forbiddenBlur);
  });

  it("19. enforces zero setState calls inside useEffect blocks and zero duplicate checkmarks on Save to Note, Reviewed, and Copy Brief", async () => {
    const source = fs.readFileSync(
      path.resolve(__dirname, "../app/signals/[id]/page.tsx"),
      "utf8",
    );
    const effectMatches = Array.from(
      source.matchAll(/useEffect\s*\(\s*\(\)\s*=>\s*\{([\s\S]*?)\n  \}\s*,/g),
    );
    expect(effectMatches.length).toBeGreaterThanOrEqual(1);
    for (const match of effectMatches) {
      const body = match[1] ?? "";
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderPage();

    const saveBtn = await screen.findByTestId("signal-detail-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveTextContent("Saved");
    expect(saveBtn.textContent).not.toContain("✓");
    expect(saveBtn.querySelectorAll("svg")).toHaveLength(1);

    const reviewedBtn = screen.getByTestId("signal-detail-reviewed-btn");
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveTextContent("Reviewed");
    expect(reviewedBtn.textContent).not.toContain("✓");
    expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);

    const copyBtn = screen.getByRole("button", { name: /copy brief/i });
    await act(async () => {
      fireEvent.click(copyBtn);
    });
    const copiedBtn = screen.getByRole("button", { name: /copied brief/i });
    expect(copiedBtn.textContent).not.toContain("✓");
    expect(copiedBtn.querySelectorAll("svg")).toHaveLength(1);
  });

  it("20. enforces mobile 390x844 overflow-safe classes across root, masthead, lens, memo controls, TOC, and footer actions", async () => {
    const { container } = renderPage();
    await screen.findByTestId("executive-summary-matrix");

    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv).toHaveClass("min-w-0", "max-w-full", "overflow-x-clip");

    const lensRegion = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    expect(lensRegion).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const widthBtn = screen.getByTestId("signal-reading-width-toggle");
    expect(widthBtn.parentElement).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const sectionToc = screen.getByTestId("signal-section-toc");
    expect(sectionToc).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const backLinks = screen.getAllByRole("link", { name: /back to library/i });
    const footerWrap = backLinks[backLinks.length - 1].parentElement as HTMLElement;
    expect(footerWrap).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
  });
});
