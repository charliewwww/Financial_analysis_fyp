/**
 * Cycle 197 — Track 197A (227th Vitest Suite · 20 focused tests):
 * Universal Thesis Sanitizer Fixing Degenerate Raw-Markdown Metadata Stubs
 * (`Ticker:** NVDA`, `**Symbol:** 0700.HK`, `**Signal:** BULLISH`) Across
 * `citations.ts`, `HomePage`, `SignalCardItem`, and `InstantThesisPulseModal`.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as api from "@/lib/api";
import {
  isDegenerateThesisStub,
  sanitizeThesisPreview,
} from "@/lib/citations";
import { MarketProvider } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import * as HomePageModule from "@/app/page";
import HomePage from "@/app/page";
import {
  SignalCardItem,
  buildSignalCardBriefMarkdown,
  buildSignalCardNoteText,
} from "@/components/SignalCard";
import {
  InstantThesisPulseModal,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import type {
  PipelineHealthResponse,
  PipelineTrustSummary,
  Signal,
  SignalCard,
} from "@/types/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  usePathname: () => "/",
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

vi.mock("@/lib/api", () => ({
  fetchSignals: vi.fn(),
  fetchSignalCard: vi.fn(),
  fetchWatchlist: vi.fn(),
  fetchAgents: vi.fn(),
  fetchPerformance: vi.fn(),
  fetchPipelineTrust: vi.fn(),
  fetchPipelineHealth: vi.fn(),
  retryFailedPipelineRuns: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchMarketRegime: vi.fn(),
  createBatch: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
}));

vi.mock("@/lib/desk-audio", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/desk-audio")>();
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>{ui}</MarketProvider>
    </QueryClientProvider>,
  );
}

let seq = 19700;

function makeCard(
  ticker: string,
  agentId: number,
  signal: Signal,
  overrides: Partial<SignalCard> = {},
): SignalCard {
  const id = overrides.id ?? ++seq;
  return {
    id,
    ticker,
    run_id: `run-197a-${ticker}-${agentId}-${id}`,
    agent_id: agentId,
    signal,
    conviction: 4,
    one_line: `${ticker} specialist thesis confirms sustained datacenter demand.`,
    key_catalyst: `${ticker} hyperscaler orders accelerated 30% QoQ.`,
    key_risk: `${ticker} export control expansion risk.`,
    confidence: 0.86,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [
      {
        title: "Form 10-Q",
        url: "https://www.sec.gov/filing",
        domain: "sec.gov",
        verified: true,
      },
    ],
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: `2026-12-25T10:${String(id % 60).padStart(2, "0")}:00Z`,
    status: "active",
    ...overrides,
  };
}

const TRUST_SUMMARY: PipelineTrustSummary = {
  judgement_rate_pct: 96,
  judged_runs: 24,
  completed_runs: 25,
  directional_rate_pct: 84,
  directional_cards: 21,
  total_cards: 25,
  reliability_pct: 100,
  terminal_runs: 25,
  failed_runs: 0,
  active_runs: 0,
  accuracy_pct: 78.2,
  accuracy_correct: 18,
  accuracy_scored: 23,
  accuracy_pending: 2,
  avg_excess_return_pct: 2.8,
  top_failures: [],
  recent_failed_run_ids: [],
  provider_name: "ollama",
  provider_model: "qwen2.5:14b",
};

const HEALTH_SUMMARY: PipelineHealthResponse = {
  ok: true,
  provider: "ollama",
  model: "qwen2.5:14b",
  latency_ms: 35,
  category: null,
  label: "Engine Ready",
  hint: "",
};

beforeEach(() => {
  window.localStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  vi.clearAllMocks();

  vi.mocked(api.fetchWatchlist).mockResolvedValue([]);
  vi.mocked(api.fetchAgents).mockResolvedValue([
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
      name: "Value Analyst",
      description: "Valuation",
      is_builtin: true,
      created_at: "2026-06-01T00:00:00Z",
      updated_at: null,
    },
    {
      id: 3,
      name: "Momentum Analyst",
      description: "Trend",
      is_builtin: true,
      created_at: "2026-06-01T00:00:00Z",
      updated_at: null,
    },
    {
      id: 4,
      name: "Risk Analyst",
      description: "Downside",
      is_builtin: true,
      created_at: "2026-06-01T00:00:00Z",
      updated_at: null,
    },
  ]);
  vi.mocked(api.fetchPipelineTrust).mockResolvedValue(TRUST_SUMMARY);
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(HEALTH_SUMMARY);
  vi.mocked(api.fetchSignalCard).mockResolvedValue(null as unknown as SignalCard);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T10:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketQuotes).mockResolvedValue({
    market: { id: "us", name: "United States", currency: "USD" },
    scanned_at: 1766656800,
    count: 0,
    rows: [],
  });
});

afterEach(() => {
  cleanup();
});

// ── Group A: isDegenerateThesisStub (6 tests) ─────────────────────────────────

describe("isDegenerateThesisStub", () => {
  it("1. rejects nullish, blank, whitespace-only, and punctuation-only strings", () => {
    expect(isDegenerateThesisStub(null)).toBe(true);
    expect(isDegenerateThesisStub(undefined)).toBe(true);
    expect(isDegenerateThesisStub("")).toBe(true);
    expect(isDegenerateThesisStub("   \n\t  ")).toBe(true);
    expect(isDegenerateThesisStub("---")).toBe(true);
    expect(isDegenerateThesisStub("***")).toBe(true);
  });

  it("2. rejects raw and broken-Markdown ticker and symbol header stubs", () => {
    for (const stub of [
      "Ticker:** NVDA",
      "**Ticker:** NVDA",
      "**Ticker**: NVDA",
      "**Symbol:** 0700.HK",
      "Symbol: 0700.HK",
      "- **Ticker:** NVDA",
      "# Ticker: MSFT",
      "Ticker:* NVDA",
      "__Ticker:__ NVDA",
      "Ticker - NVDA",
    ]) {
      expect(isDegenerateThesisStub(stub), `expected stub: ${stub}`).toBe(true);
    }
  });

  it("3. rejects signal, conviction, price, verdict, rating, date, and market metadata stubs", () => {
    for (const stub of [
      "**Signal:** BULLISH",
      "Signal: BEARISH",
      "**Conviction:** 4/5",
      "Price: $196.40",
      "Price: HK$341.00",
      "**Date:** May 6, 2026",
      "**Analyst:** Risk Analyst",
      "Verdict: NEUTRAL",
      "Posture: Long",
      "Rating: Outperform",
      "Horizon: 3-6 months",
      "Company: NVIDIA Corp.",
      "Market: HKEX",
      "Exchange: NASDAQ",
      "Currency: HKD",
      "Confidence: 8/10",
    ]) {
      expect(isDegenerateThesisStub(stub), `expected stub: ${stub}`).toBe(true);
    }
  });

  it("4. rejects bare ticker symbols, bare stance words, and placeholder labels", () => {
    for (const stub of [
      "NVDA",
      "0700.HK",
      "$MSFT",
      "BRK.B",
      "BULLISH",
      "bearish",
      "NEUTRAL",
      "HOLD",
      "Strong Buy",
      "none verified",
      "N/A",
      "Ticker:",
    ]) {
      expect(isDegenerateThesisStub(stub), `expected bare stub: ${stub}`).toBe(true);
    }
  });

  it("5. preserves real concise investor theses including finance-prefixed prose", () => {
    for (const valid of [
      "Margins expanding on Blackwell ramp.",
      "Bullish on 42% YoY data center growth.",
      "TSMC CoWoS checks confirm hyperscaler demand.",
      "Price action remains trapped below the 50-day SMA.",
      "Stock-based compensation declined 14% YoY.",
      "Market share gains accelerate across AI cloud workloads.",
      "NVDA: Blackwell rack orders accelerated 35% QoQ.",
    ]) {
      expect(isDegenerateThesisStub(valid), `expected valid thesis: ${valid}`).toBe(false);
    }
  });

  it("6. preserves bilingual CJK theses and strips [SOURCE: ...] markers before stub checks", () => {
    expect(isDegenerateThesisStub("騰訊雲端AI變現加速，廣告毛利率持續擴張。")).toBe(false);
    expect(isDegenerateThesisStub("0700.HK 遊戲與廣告雙引擎驅動利潤率改善 [SOURCE: HKEX]。")).toBe(
      false,
    );
    expect(isDegenerateThesisStub("Ticker:** NVDA [SOURCE: Yahoo Finance]")).toBe(true);
    expect(isDegenerateThesisStub("Margins expanding on Blackwell ramp [SOURCE: SEC 10-Q].")).toBe(
      false,
    );
  });
});

// ── Group B: sanitizeThesisPreview (6 tests) ──────────────────────────────────

describe("sanitizeThesisPreview", () => {
  it("7. strips stray ** / __, leading headings/bullets, and [SOURCE: ...] tags while collapsing whitespace", () => {
    const raw =
      "- **Blackwell** rack deliveries\n  surged **35% QoQ** across __Tier-1__ cloud buyers [SOURCE: SEC 10-Q p.14";
    expect(sanitizeThesisPreview(raw)).toBe(
      "Blackwell rack deliveries surged 35% QoQ across Tier-1 cloud buyers",
    );
  });

  it("8. skips Ticker:** NVDA and **Signal:** BULLISH to select the first clean fallback in priority order", () => {
    expect(
      sanitizeThesisPreview(
        "Ticker:** NVDA",
        "**Signal:** BULLISH",
        "   ",
        "Hyperscaler capex revisions lift Blackwell visibility [SOURCE: Reuters].",
        "Secondary lower-priority catalyst.",
      ),
    ).toBe("Hyperscaler capex revisions lift Blackwell visibility.");
  });

  it("9. skips **Symbol:** 0700.HK and bare 0700.HK to return a clean bilingual CJK fallback", () => {
    expect(
      sanitizeThesisPreview(
        "**Symbol:** 0700.HK",
        "0700.HK",
        "**騰訊** 雲端AI變現加速，廣告毛利率穩步提升 [SOURCE: HKEX 業績公告] 。",
      ),
    ).toBe("騰訊 雲端AI變現加速，廣告毛利率穩步提升。");
  });

  it("10. returns empty string when primary and all fallbacks are nullish, blank, or degenerate stubs", () => {
    expect(
      sanitizeThesisPreview(
        "Ticker:** NVDA",
        "**Symbol:** 0700.HK",
        "**Signal:** BULLISH",
        "NVDA",
        "none verified",
        null,
        undefined,
        "   ",
      ),
    ).toBe("");
  });

  it("11. preserves leading negative percentages and snake_case identifiers without mangling text", () => {
    expect(
      sanitizeThesisPreview(
        "-3.5% pullback on macro jitters creates entry window while gross_margin_pct holds at 74%.",
      ),
    ).toBe(
      "-3.5% pullback on macro jitters creates entry window while gross_margin_pct holds at 74%.",
    );
  });

  it("12. supports multi-desk fallback priority from lead stub to next desk thesis and finally catalyst", () => {
    const leadOneLine = "Ticker:** NVDA";
    const desk2OneLine = "**Conviction:** 4/5";
    const desk3OneLine = "TSMC CoWoS checks confirm hyperscaler demand [SOURCE: Digitimes].";
    const leadCatalyst = "Q4 datacenter revenue beat guidance.";

    expect(
      sanitizeThesisPreview(leadOneLine, desk2OneLine, desk3OneLine, leadCatalyst),
    ).toBe("TSMC CoWoS checks confirm hyperscaler demand.");

    expect(
      sanitizeThesisPreview(leadOneLine, desk2OneLine, "**Signal:** BULLISH", leadCatalyst),
    ).toBe("Q4 datacenter revenue beat guidance.");
  });
});

// ── Group C: Live Component Rendering (6 tests) ───────────────────────────────

describe("Live UI preview surfaces reject degenerate metadata stubs", () => {
  it("13. HomePage NVDA pulse card skips lead Ticker:** NVDA and renders the next real analyst desk thesis", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard("NVDA", 1, "BULLISH", {
          conviction: 5,
          confidence: 0.92,
          one_line: "Ticker:** NVDA",
          key_catalyst: "Blackwell Ultra rack shipments double into Q2.",
        }),
        makeCard("NVDA", 2, "BULLISH", {
          conviction: 4,
          confidence: 0.88,
          one_line:
            "Blackwell rack deliveries sustain **74% gross margin** [SOURCE: SEC 10-Q].",
          key_catalyst: "Hyperscaler capex raised 18%.",
        }),
      ],
      total: 2,
      page: 1,
      page_size: 80,
    });

    renderWithProviders(<HomePage />);

    const thesisEl = await screen.findByTestId("pulse-thesis-NVDA");
    expect(thesisEl.textContent).toBe(
      "Blackwell rack deliveries sustain 74% gross margin.",
    );
    expect(thesisEl.textContent).not.toContain("Ticker:");
    expect(thesisEl.textContent).not.toContain("**");
  });

  it("14. HomePage NVDA pulse card and Quick Preview fall back to key_catalyst when all desks have stubs", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard("NVDA", 1, "BULLISH", {
          conviction: 5,
          one_line: "Ticker:** NVDA",
          key_catalyst: "TSMC CoWoS checks confirm hyperscaler demand [SOURCE: Reuters].",
          key_risk: "Export license delays weigh on China SKU mix.",
        }),
        makeCard("NVDA", 2, "BULLISH", {
          conviction: 4,
          one_line: "**Signal:** BULLISH",
          key_catalyst: "Secondary catalyst.",
        }),
      ],
      total: 2,
      page: 1,
      page_size: 80,
    });

    renderWithProviders(<HomePage />);

    const thesisEl = await screen.findByTestId("pulse-thesis-NVDA");
    expect(thesisEl.textContent).toBe(
      "TSMC CoWoS checks confirm hyperscaler demand.",
    );
    expect(thesisEl.textContent).not.toContain("Ticker:");

    const card = screen.getByTestId("pulse-card-NVDA");
    fireEvent.click(within(card).getByRole("button", { name: /Preview NVDA insight/i }));

    const preview = await screen.findByTestId("home-ticker-preview");
    expect(preview.textContent).toContain(
      "TSMC CoWoS checks confirm hyperscaler demand.",
    );
    expect(preview.textContent).not.toContain("Ticker:**");
  });

  it("15. HomePage HKEX 0700.HK pulse card skips **Symbol:** 0700.HK and renders clean bilingual thesis", async () => {
    vi.mocked(api.fetchSignals).mockResolvedValue({
      items: [
        makeCard("0700.HK", 1, "BULLISH", {
          conviction: 5,
          one_line: "**Symbol:** 0700.HK",
          key_catalyst: "微信視頻號AI廣告轉化率提升，毛利率擴張 [SOURCE: HKEX 公告]。",
        }),
      ],
      total: 1,
      page: 1,
      page_size: 80,
    });

    renderWithProviders(<HomePage />);

    const hkToggle = await screen.findByRole("button", { name: /HKEX · 1 covered/i });
    fireEvent.click(hkToggle);

    const hkThesis = await screen.findByTestId("pulse-thesis-0700.HK");
    expect(hkThesis.textContent).toBe("微信視頻號AI廣告轉化率提升，毛利率擴張。");
    expect(hkThesis.textContent).not.toContain("Symbol:");
    expect(hkThesis.textContent).not.toContain("**");
  });

  it("16. SignalCardItem replaces Ticker:** NVDA with sanitized key_catalyst and never renders raw Markdown", () => {
    const stubCard = makeCard("NVDA", 1, "BULLISH", {
      id: 41,
      one_line: "Ticker:** NVDA",
      key_catalyst: "Blackwell rack deliveries expand datacenter backlog [SOURCE: SEC 10-Q].",
      key_risk: "Gross margin pressure during rack transition.",
    });

    const { container } = renderWithProviders(
      <SignalCardItem card={stubCard} deskLabel="Supply Chain" />,
    );

    expect(container.textContent).toContain(
      "Blackwell rack deliveries expand datacenter backlog.",
    );
    expect(container.textContent).not.toContain("Ticker:**");
    expect(container.textContent).not.toContain("Ticker: NVDA");
  });

  it("17. SignalCardItem copy brief and private note helpers never leak Ticker:** NVDA", () => {
    const stubCard = makeCard("NVDA", 1, "BULLISH", {
      id: 42,
      one_line: "Ticker:** NVDA",
      key_catalyst: "Hyperscaler orders rise 24% QoQ [SOURCE: Channel Check].",
      key_risk: "Valuation multiple compression.",
    });

    const briefMd = buildSignalCardBriefMarkdown(stubCard, "Supply Chain");
    expect(briefMd).not.toContain("Ticker:");
    expect(briefMd).not.toContain("**");
    expect(briefMd).toContain("- Catalyst: Hyperscaler orders rise 24% QoQ.");

    const noteText = buildSignalCardNoteText(stubCard, "Supply Chain");
    expect(noteText).not.toContain("Ticker:");
    expect(noteText).not.toContain("**");
    expect(noteText).toContain("Hyperscaler orders rise 24% QoQ.");
  });

  it("18. InstantThesisPulseModal sanitizes Core Thesis and per-desk 1-Line Read rows on stubbed NVDA cards", async () => {
    const stubCards: SignalCard[] = [
      makeCard("NVDA", 1, "BULLISH", {
        id: 41,
        conviction: 5,
        confidence: 0.92,
        one_line: "Ticker:** NVDA",
        key_catalyst: "CoWoS wafer supply expands 35% in H2 [SOURCE: TSMC].",
        key_risk: "China export curbs widen.",
      }),
      makeCard("NVDA", 2, "BULLISH", {
        id: 42,
        conviction: 4,
        confidence: 0.86,
        one_line: "**Signal:** BULLISH",
        key_catalyst: "Data center gross margin stabilizes above 73%.",
      }),
      makeCard("NVDA", 3, "NEUTRAL", {
        id: 43,
        conviction: 3,
        confidence: 0.81,
        one_line: "Margins expanding on Blackwell ramp [SOURCE: SEC 10-Q].",
        key_catalyst: "Networking attach rate accelerates.",
      }),
    ];

    renderWithProviders(
      <InstantThesisPulseModal
        ticker="NVDA"
        companyName="NVIDIA"
        cards={stubCards}
        onClose={vi.fn()}
      />,
    );

    const synthesis = await screen.findByTestId("instant-brief-synthesis");
    await waitFor(() => {
      expect(synthesis.textContent).toContain("Margins expanding on Blackwell ramp.");
    });
    expect(synthesis.textContent).not.toContain("Ticker:**");
    expect(synthesis.textContent).not.toContain("Signal:");

    const deskTable = screen.getByTestId("instant-brief-desk-table");
    expect(deskTable.textContent).toContain("CoWoS wafer supply expands 35% in H2.");
    expect(deskTable.textContent).toContain("Data center gross margin stabilizes above 73%.");
    expect(deskTable.textContent).toContain("Margins expanding on Blackwell ramp.");
    expect(deskTable.textContent).not.toContain("Ticker:**");
    expect(deskTable.textContent).not.toContain("**Signal:**");
  });
});

// ── Group D: Guardrails & Next.js 16 Compliance (2 tests) ─────────────────────

describe("Guardrails & Next.js 16 export compliance", () => {
  it("19. src/app/page.tsx strictly exports default only and wires sanitizeThesisPreview", () => {
    expect(Object.keys(HomePageModule)).toEqual(["default"]);
    const pageSrc = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/page.tsx"),
      "utf8",
    );
    expect(pageSrc).toContain("sanitizeThesisPreview");
  });

  it("20. touched frontend files maintain zero .al-glass, zero backdrop-blur, and zero private paths", () => {
    const files = [
      "src/lib/citations.ts",
      "src/app/page.tsx",
      "src/components/SignalCard.tsx",
      "src/components/InstantThesisPulseModal.tsx",
    ];
    for (const rel of files) {
      const source = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      expect(source, `${rel} must not use .al-glass`).not.toMatch(/al-glass/);
      expect(source, `${rel} must not use backdrop-blur`).not.toMatch(/backdrop-blur/);
      expect(source, `${rel} must not contain private paths`).not.toMatch(
        /C:\\Users\\|\/Users\/|\/home\//i,
      );
    }
  });
});
