/**
 * Cycle 248 — Track 248C (`374th` Vitest Suite, EXACTLY `20` tests — 8,000th+ Frontend UI Landmark):
 * Defense-in-Depth Safe Citation URL Guards (`isSafeHttpCitationUrl`) & Scannable Header
 * Evidence/Desk Count Pills across BOTH `<SignalQuickInspectDrawer />` (`quick-inspect-sources-pill`)
 * and `<HouseVerdictInspectDrawer />` (`house-verdict-analysts-pill`), US (`NVDA`) & HKEX (`0700.HK`)
 * parity, full interactive action coexistence, and 13-Layer CI Fortress static + rendered DOM audits.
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
  HouseVerdictInspectDrawer,
  type ChiefVerdictWithSnapshot,
} from "@/components/HouseVerdictInspectDrawer";
import { SignalQuickInspectDrawer } from "@/components/SignalQuickInspectDrawer";
import * as api from "@/lib/api";
import { getCommuteReviewedStorageKey } from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  isTickerPinned,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import {
  clearTickerNotes,
  getTickerNote,
} from "@/lib/ticker-notes-store";
import type { SignalCard, SignalSource } from "@/types/api";

// ── Next & API Mocks ─────────────────────────────────────────────────────────

vi.mock("next/navigation", () => ({
  usePathname: () => "/signals",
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchChiefVerdict: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchStoredChiefVerdict: vi.fn(),
  };
});

// ── Paths & 13-Layer CI Fortress Patterns ────────────────────────────────────

const QUICK_DRAWER_PATH = path.resolve(
  __dirname,
  "../components/SignalQuickInspectDrawer.tsx",
);
const HOUSE_DRAWER_PATH = path.resolve(
  __dirname,
  "../components/HouseVerdictInspectDrawer.tsx",
);
const SELF_SUITE_PATH = path.resolve(
  __dirname,
  "inspect-drawers-safe-links-and-8000th-ui-landmark.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectTopLevelBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let topLevel = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      else if (depth === 1) topLevel += ch;
      idx += 1;
    }
    bodies.push(topLevel);
  }
  return bodies;
}

function findNonScrimAlphaTokens(text: string): string[] {
  const matches: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text)) !== null) {
    const token = match[1] ?? "";
    if (token && !ALLOWED_SCRIM_RE.test(token)) {
      matches.push(token);
    }
  }
  return matches;
}

function assertDomThirteenLayerFortress(
  root: HTMLElement,
  options: { requirePreservedScrim?: boolean } = {},
): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  if (options.requirePreservedScrim) {
    expect(root.className).toContain("bg-black/45");
    expect(root.className).toContain("dark:bg-black/65");
  }

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(HEX_ALPHA_RE);
    expect(cls).not.toMatch(SLASH_ALPHA_RE);
    expect(findNonScrimAlphaTokens(cls)).toEqual([]);

    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(BACKDROP_FILTER_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);
    expect(styleAttr).not.toMatch(HEX_ALPHA_RE);
    expect(styleAttr).not.toMatch(SLASH_ALPHA_RE);
  }
}

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function renderWithProviders(
  ui: React.ReactElement,
  qc: QueryClient = createQueryClient(),
) {
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MarketProvider>{ui}</MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

// ── Shared Realistic US & HKEX Fixtures ──────────────────────────────────────

function makeUsSources(count: number): SignalSource[] {
  const pool: SignalSource[] = [
    {
      id: "us-1",
      title: "NVIDIA FY27 Form 10-Q (SEC EDGAR)",
      domain: "sec.gov",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      page_number: 14,
      section_path: "Part I > Item 2 — Data Center",
      quote: "Data center compute revenue expanded 42% YoY on Blackwell shipments.",
    },
    {
      id: "us-2",
      title: "TSMC CoWoS-L Packaging Capacity Update",
      domain: "reuters.com",
      url: "https://www.reuters.com/technology/tsmc-cowos-ramp",
      page_number: 4,
      section_path: "Foundry > Packaging",
      quote: "Advanced packaging capacity remains fully allocated through 2H.",
    },
    {
      id: "us-3",
      title: "Cloud Capex Guidance Tracker",
      domain: "bloomberg.com",
      url: "https://www.bloomberg.com/news/cloud-ai-capex",
      quote: "Top four hyperscalers lifted annual AI capex budgets by 26%.",
    },
    {
      id: "us-4",
      title: "Hyperscaler Networking Optical Check",
      domain: "wsj.com",
      url: "https://www.wsj.com/tech/optical-rack-interconnects",
      quote: "800G optical transceiver shipments doubled quarter-over-quarter.",
    },
    {
      id: "us-5",
      title: "FRED 10Y Treasury Yield Benchmark",
      domain: "fred.stlouisfed.org",
      url: "https://fred.stlouisfed.org/series/DGS10",
      quote: "Long-duration discount rates remained range-bound across the quarter.",
    },
  ];
  return pool.slice(0, count);
}

function makeHkSources(count: number): SignalSource[] {
  const pool: SignalSource[] = [
    {
      id: "hk-1",
      title: "Tencent Holdings (0700.HK) Interim Results",
      domain: "hkexnews.hk",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0814/0700.pdf",
      page_number: 8,
      section_path: "Interim Results > AI Advertising",
      quote: "Video Accounts AI ad ranking lifted gross margin to 54.1%.",
    },
    {
      id: "hk-2",
      title: "HKEX Share Buyback Daily Return",
      domain: "hkexnews.hk",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0820/nextday.pdf",
      page_number: 2,
      section_path: "Next Day Disclosure Return",
      quote: "Repurchased shares cancelled ahead of Q3 blackout window.",
    },
    {
      id: "hk-3",
      title: "Southbound Stock Connect Flow Monitor",
      domain: "reuters.com",
      url: "https://www.reuters.com/markets/asia/southbound-flows-hkex",
      quote: "Net southbound inflows supported mega-cap Hong Kong internet names.",
    },
    {
      id: "hk-4",
      title: "Domestic Gaming Approval Cadence Note",
      domain: "scmp.com",
      url: "https://www.scmp.com/tech/gaming-approvals-update",
      quote: "Monthly publishing approvals stayed steady across flagship titles.",
    },
    {
      id: "hk-5",
      title: "Cloud Infrastructure Margin Read-Through",
      domain: "bloomberg.com",
      url: "https://www.bloomberg.com/news/hk-cloud-ai-spend",
      quote: "Enterprise AI inference adoption supported cloud unit economics.",
    },
  ];
  return pool.slice(0, count);
}

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return {
    id: overrides.id ?? (isHk ? 8700 : 8501),
    ticker,
    run_id: `run-248c-${ticker}`,
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    conviction_stated: true,
    confidence: 0.89,
    signal_type: "supply_chain",
    one_line: isHk
      ? "WeChat Video Accounts AI ad yield lifts 0700.HK gross margin."
      : "Blackwell rack orders expand CoWoS utilization into 2H.",
    analysis_text: isHk
      ? "## THESIS\nWeChat Video Accounts AI ad yield lifts 0700.HK gross margin."
      : "## THESIS\nBlackwell rack orders expand CoWoS utilization into 2H.",
    key_catalyst: isHk
      ? "Daily buybacks and AI ad targeting lift operating leverage."
      : "CoWoS-L packaging output expands 22% QoQ.",
    key_risk: isHk
      ? "Domestic gaming seasonality moderates quarterly bookings."
      : "Export licensing delays tighten regional data-center shipments.",
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: isHk ? makeHkSources(1) : makeUsSources(1),
    numerical_claims: [],
    sector_context: isHk ? "HKEX Hang Seng TECH" : "AI & Semiconductors",
    price_snapshot: [
      {
        ticker,
        price: isHk ? 486.0 : 196.4,
        currency: isHk ? "HKD" : "USD",
      },
    ],
    technical_snapshot: [
      {
        ticker,
        sma_20: isHk ? 470.0 : 188.0,
        sma_50: isHk ? 454.0 : 176.0,
        support_level: isHk ? 462.0 : 182.0,
        resistance_level: isHk ? 530.0 : 224.0,
      },
    ],
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Near-term earnings revision momentum remains constructive.",
        window: "5d",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Core margin expansion sustains 1–3m upside.",
        window: "1–3m",
      },
    },
    created_at: "2026-12-25T09:00:00Z",
    status: "active",
    ...overrides,
  };
}

const FOUR_ANALYSTS: ChiefVerdictWithSnapshot["analysts"] = [
  {
    agent_id: 1,
    agent_name: "Supply Chain Analyst",
    signal: "BULLISH",
    conviction: 5,
    one_line: "CoWoS-L packaging ramp accelerates into Q4.",
  },
  {
    agent_id: 2,
    agent_name: "Momentum Analyst",
    signal: "BULLISH",
    conviction: 4,
    one_line: "Relative strength leads semiconductors on rising volume.",
  },
  {
    agent_id: 3,
    agent_name: "Value Analyst",
    signal: "NEUTRAL",
    conviction: 3,
    one_line: "Forward multiple prices in near-term beat-and-raise.",
  },
  {
    agent_id: 4,
    agent_name: "Risk Analyst",
    signal: "BEARISH",
    conviction: 2,
    one_line: "Sovereign export licensing review remains an overhang.",
  },
];

function makeChiefVerdict(
  overrides: Partial<ChiefVerdictWithSnapshot> = {},
): ChiefVerdictWithSnapshot {
  const ticker = overrides.ticker ?? "NVDA";
  const isHk = ticker.toUpperCase().endsWith(".HK");
  return {
    ticker,
    action: "BUY",
    conviction: 4,
    deciding_reason: isHk
      ? "Video Accounts AI ad margin and HKEX buyback pace outweigh gaming seasonality."
      : "Hyperscaler GB200 rack demand and CoWoS-L expansion outweigh near-term export noise.",
    summary: isHk
      ? "Multi-desk Hong Kong synthesis leans constructive on cash flow quality."
      : "Three of four desks align constructively on compute demand with bounded downside.",
    agreement: "mixed",
    dissent: isHk
      ? "Risk desk monitors macro retail consumption softness."
      : "Risk Analyst flags sovereign export licensing timing risk.",
    risk_assessment: isHk
      ? "Buyback floor buffers drawdowns near 50-day moving average."
      : "Multi-quarter cloud backlog caps transient drawdown depth.",
    analysts: FOUR_ANALYSTS,
    horizons: {
      short: {
        stance: "BUY",
        conviction: 4,
        why: "Near-term momentum remains supported above 20d SMA.",
        window: "5d",
      },
      medium: {
        stance: "BUY",
        conviction: 4,
        why: "Operating leverage continues expanding across 1–3m.",
        window: "1–3m",
      },
    },
    generated_at: "2026-12-25T09:00:00Z",
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — <SignalQuickInspectDrawer /> Cited Sources Pill (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — SignalQuickInspectDrawer quick-inspect-sources-pill (0 / 1 / 5 sources, US & HKEX)", () => {
  // 1
  it("1. omits quick-inspect-sources-pill cleanly for 0 sources ([] or null), during loading skeleton, and on fetch error", async () => {
    const qc = createQueryClient();

    // 1a. Loading state -> omitted
    vi.mocked(api.fetchSignalCard).mockReturnValueOnce(
      new Promise<SignalCard>(() => {}),
    );
    const { rerender } = renderWithProviders(
      <SignalQuickInspectDrawer cardId={8100} onClose={vi.fn()} />,
      qc,
    );
    await screen.findByTestId("quick-inspect-skeleton");
    expect(screen.queryByTestId("quick-inspect-sources-pill")).toBeNull();

    // 1b. Loaded card with sources: [] -> omitted
    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeSignalCard({ id: 8101, ticker: "NVDA", sources: [] }),
    );
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={8101} onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await screen.findByTestId("quick-inspect-evidence-score");
    expect(screen.queryByTestId("quick-inspect-sources-pill")).toBeNull();

    // 1c. Loaded card with sources: null -> omitted
    vi.mocked(api.fetchSignalCard).mockResolvedValueOnce(
      makeSignalCard({ id: 8102, ticker: "0700.HK", sources: null }),
    );
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={8102} onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("signal-quick-inspect-drawer")).toHaveTextContent(
        "0700.HK",
      );
    });
    expect(screen.queryByTestId("quick-inspect-sources-pill")).toBeNull();

    // 1d. Error state -> omitted
    vi.mocked(api.fetchSignalCard).mockRejectedValueOnce(
      new Error("Signal lookup unavailable"),
    );
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={8103} onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await screen.findByTestId("quick-inspect-error");
    expect(screen.queryByTestId("quick-inspect-sources-pill")).toBeNull();
  });

  // 2
  it("2. renders non-interactive quick-inspect-sources-pill with '1 source', FileText SVG, tabular-nums, and solid neutral Light/Dark editorial classes for US NVDA", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 8201, ticker: "NVDA", sources: makeUsSources(1) }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={8201} onClose={vi.fn()} />,
    );

    const pill = await screen.findByTestId("quick-inspect-sources-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("1 source");
    expect(pill).not.toHaveTextContent("1 sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    expect(pill.className).toContain("tabular-nums");
    expect(pill.className).toContain("border-[var(--al-outline)]");
    expect(pill.className).toContain("bg-slate-100");
    expect(pill.className).toContain("text-slate-700");
    expect(pill.className).toContain("dark:bg-[#1e293b]");
    expect(pill.className).toContain("dark:text-slate-200");
    expect(pill.className).toContain("min-w-0");
    expect(pill.className).toContain("max-w-full");
    expect(pill.className).toContain("shrink-0");
    expect(pill.className).toContain("whitespace-nowrap");
  });

  // 3
  it("3. renders '5 sources' on quick-inspect-sources-pill for a 5-source US NVDA card while keeping citation list capped at Top 3 of 5", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 8205, ticker: "NVDA", sources: makeUsSources(5) }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={8205} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const pill = await within(drawer).findByTestId("quick-inspect-sources-pill");
    expect(pill).toHaveTextContent("5 sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);

    expect(within(drawer).getByText("Top 3 of 5")).toBeInTheDocument();
    expect(
      within(drawer).getByText("NVIDIA FY27 Form 10-Q (SEC EDGAR)"),
    ).toBeInTheDocument();
    expect(
      within(drawer).queryByText("FRED 10Y Treasury Yield Benchmark"),
    ).not.toBeInTheDocument();
  });

  // 4
  it("4. supports HKEX 0700.HK parity and transitions quick-inspect-sources-pill cleanly across 0 -> 1 -> 5 sources", async () => {
    const cardsById: Record<number, SignalCard> = {
      8700: makeSignalCard({ id: 8700, ticker: "0700.HK", sources: [] }),
      8701: makeSignalCard({
        id: 8701,
        ticker: "0700.HK",
        sources: makeHkSources(1),
      }),
      8705: makeSignalCard({
        id: 8705,
        ticker: "0700.HK",
        sources: makeHkSources(5),
      }),
    };
    vi.mocked(api.fetchSignalCard).mockImplementation(async (id) => cardsById[id]);

    const qc = createQueryClient();
    const { rerender } = renderWithProviders(
      <SignalQuickInspectDrawer cardId={8700} onClose={vi.fn()} />,
      qc,
    );

    // 0 sources
    await screen.findByTestId("quick-inspect-evidence-score");
    expect(screen.queryByTestId("quick-inspect-sources-pill")).toBeNull();

    // 1 source
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={8701} onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByTestId("quick-inspect-sources-pill"),
    ).toHaveTextContent("1 source");

    // 5 sources
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <SignalQuickInspectDrawer cardId={8705} onClose={vi.fn()} />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("quick-inspect-sources-pill")).toHaveTextContent(
        "5 sources",
      );
    });
    expect(screen.getByText("Top 3 of 5")).toBeInTheDocument();
  });

  // 5
  it("5. omits quick-inspect-sources-pill when card.sources is empty even with article_evidence fallback, and guards article_evidence URLs safely", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 8210,
        ticker: "NVDA",
        sources: [],
        article_evidence: [
          {
            title: "Safe Reuters Packaging Wire",
            source: "reuters.com",
            link: "https://www.reuters.com/technology/nvda-rack-supply",
            condensed_summary: "Rack shipments stayed ahead of plan.",
          },
          {
            title: "Hostile Script Article Wire",
            source: "javascript:alert(1)",
            link: "javascript:alert(1)",
            condensed_summary: "Must not become an anchor.",
          },
        ],
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={8210} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    await within(drawer).findByText("Safe Reuters Packaging Wire");

    expect(screen.queryByTestId("quick-inspect-sources-pill")).toBeNull();

    const citationsSection = within(drawer).getByRole("region", {
      name: /Grounded citations/i,
    });
    const safeLink = within(citationsSection).getByRole("link", {
      name: /Safe Reuters Packaging Wire/i,
    });
    expect(safeLink).toHaveAttribute(
      "href",
      "https://www.reuters.com/technology/nvda-rack-supply",
    );
    expect(within(citationsSection).getAllByRole("link")).toHaveLength(1);
    expect(
      within(citationsSection).getByText("Hostile Script Article Wire"),
    ).toBeInTheDocument();
    expect(citationsSection.textContent?.toLowerCase()).not.toContain(
      "javascript:",
    );
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — <SignalQuickInspectDrawer /> Defense-in-Depth Safe URLs (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SignalQuickInspectDrawer defense-in-depth safe citation URL guards & coexistence", () => {
  // 6
  it("6. renders clickable external <a> anchors (target=_blank, rel=noopener noreferrer) for trimmed safe https:// & http:// SEC and HKEXnews URLs", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 8301,
        ticker: "NVDA",
        sources: [
          {
            id: "s-sec",
            title: "SEC Form 10-Q Filing",
            domain: "sec.gov",
            url: "  https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm  ",
            quote: "Data center demand remained strong.",
          },
          {
            id: "s-hkex",
            title: "HKEXnews Tencent Interim Filing",
            domain: "hkexnews.hk",
            url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
            quote: "AI advertising drove margin gains.",
          },
          {
            id: "s-http",
            title: "Reuters HTTP Wire Feed",
            domain: "reuters.com",
            url: "http://feeds.reuters.com/markets/ai-capex",
            quote: "Capex trajectory remained elevated.",
          },
        ],
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={8301} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const citationsSection = await within(drawer).findByRole("region", {
      name: /Grounded citations/i,
    });
    const links = within(citationsSection).getAllByRole("link");
    expect(links).toHaveLength(3);

    expect(links[0]).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(links[1]).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
    );
    expect(links[2]).toHaveAttribute(
      "href",
      "http://feeds.reuters.com/markets/ai-capex",
    );

    for (const link of links) {
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  // 7
  it("7. blocks javascript:alert(1), uppercase JAVASCRIPT:void(0), and data:text/html,<script>alert(1)</script> from rendering as clickable <a> anchors", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 8302,
        ticker: "NVDA",
        sources: [
          {
            id: "bad-js",
            title: "Injected JavaScript Citation",
            domain: "example.com",
            url: "javascript:alert(1)",
            quote: "Must render as plain non-clickable text.",
          },
          {
            id: "bad-js-upper",
            title: "Uppercase JavaScript Citation",
            domain: "example.com",
            url: "  JAVASCRIPT:void(document.cookie)  ",
            quote: "Must also omit anchor tag.",
          },
          {
            id: "bad-data",
            title: "Injected Data URI Citation",
            domain: "example.com",
            url: "data:text/html,<script>alert(1)</script>",
            quote: "Data URL must never become clickable.",
          },
        ],
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={8302} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    expect(
      await within(drawer).findByTestId("quick-inspect-sources-pill"),
    ).toHaveTextContent("3 sources");

    const citationsSection = within(drawer).getByRole("region", {
      name: /Grounded citations/i,
    });
    expect(citationsSection.querySelectorAll("a")).toHaveLength(0);
    expect(
      within(citationsSection).getByText("Injected JavaScript Citation").tagName,
    ).toBe("SPAN");
    expect(
      within(citationsSection).getByText("Uppercase JavaScript Citation").tagName,
    ).toBe("SPAN");
    expect(
      within(citationsSection).getByText("Injected Data URI Citation").tagName,
    ).toBe("SPAN");
    expect(citationsSection.innerHTML.toLowerCase()).not.toContain("javascript:");
    expect(citationsSection.innerHTML.toLowerCase()).not.toContain(
      "data:text/html",
    );
  });

  // 8
  it("8. blocks vbscript:, file:///, and malformed empty-host/newline-injected https:// URLs from rendering as clickable <a> anchors", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 8303,
        ticker: "0700.HK",
        sources: [
          {
            id: "bad-vbs",
            title: "VBScript Citation Payload",
            domain: "legacy.example",
            url: "vbscript:msgbox(1)",
            quote: "VBScript must be blocked.",
          },
          {
            id: "bad-file",
            title: "Local File Citation Payload",
            domain: "local.example",
            url: "file:///etc/passwd",
            quote: "File scheme must be blocked.",
          },
          {
            id: "bad-malformed",
            title: "Malformed Newline HTTPS Citation",
            domain: "malformed.example",
            url: "https://sec.gov\njavascript:alert(1)",
            quote: "Control-character URL must be blocked.",
          },
        ],
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={8303} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const citationsSection = await within(drawer).findByRole("region", {
      name: /Grounded citations/i,
    });
    expect(citationsSection.querySelectorAll("a")).toHaveLength(0);
    expect(
      within(citationsSection).getByText("VBScript Citation Payload").tagName,
    ).toBe("SPAN");
    expect(
      within(citationsSection).getByText("Local File Citation Payload").tagName,
    ).toBe("SPAN");
    expect(
      within(citationsSection).getByText("Malformed Newline HTTPS Citation")
        .tagName,
    ).toBe("SPAN");
  });

  // 9
  it("9. keeps safe SEC/HKEXnews links clickable alongside blocked hostile siblings and strips unsafe scheme domains", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 8304,
        ticker: "NVDA",
        sources: [
          {
            id: "safe-1",
            title: "NVIDIA FY27 Form 10-Q",
            domain: "sec.gov",
            url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
            page_number: 14,
            quote: "Verified SEC filing excerpt.",
          },
          {
            id: "hostile-js",
            title: "Hostile Script Sibling",
            domain: "javascript:alert(1)",
            url: "javascript:alert(1)",
            quote: "Blocked script link.",
          },
          {
            id: "hostile-data",
            title: "Hostile Data Sibling",
            domain: "data:text/html,bad",
            url: "data:text/html,<script>alert(1)</script>",
            quote: "Blocked data link.",
          },
        ],
      }),
    );

    renderWithProviders(
      <SignalQuickInspectDrawer cardId={8304} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const citationsSection = await within(drawer).findByRole("region", {
      name: /Grounded citations/i,
    });

    const links = within(citationsSection).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
    );
    expect(links[0]).toHaveTextContent("NVIDIA FY27 Form 10-Q");

    expect(
      within(citationsSection).getByText("Hostile Script Sibling").tagName,
    ).toBe("SPAN");
    expect(
      within(citationsSection).getByText("Hostile Data Sibling").tagName,
    ).toBe("SPAN");
    expect(citationsSection.textContent?.toLowerCase()).not.toContain(
      "javascript:",
    );
    expect(citationsSection.textContent?.toLowerCase()).not.toContain(
      "data:text/html",
    );
  });

  // 10
  it("10. preserves coexistence in SignalQuickInspectDrawer: Mark Reviewed, Pin, Save to Note, Copy Brief, Buy Check modal, and layered Escape dismissal", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 8305, ticker: "NVDA", sources: makeUsSources(5) }),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();

    renderWithProviders(
      <SignalQuickInspectDrawer
        cardId={8305}
        onClose={onClose}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 5.4,
          benchmarkTicker: "SPY",
          excessPct: 2.8,
        }}
      />,
    );

    const drawer = await screen.findByTestId("signal-quick-inspect-drawer");
    const sourcesPill = await within(drawer).findByTestId(
      "quick-inspect-sources-pill",
    );
    expect(sourcesPill).toHaveTextContent("5 sources");

    // Copy Brief
    const copyBtn = within(drawer).getByTestId("signal-inspect-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    // Save to Note
    const saveBtn = within(drawer).getByTestId("signal-inspect-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")?.note).toContain("[Signal · BULLISH · 4/5");

    // Mark Reviewed
    const reviewedBtn = within(drawer).getByTestId("signal-inspect-reviewed-btn");
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    // Pin
    const pinBtn = within(drawer).getByTestId("signal-inspect-pin-btn");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("NVDA")).toBe(true);

    // Buy Check modal opens cleanly and intercepts first Escape
    fireEvent.click(within(drawer).getByTestId("signal-inspect-buy-check-btn"));
    expect(
      await screen.findByTestId("buy-reality-check-modal"),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByTestId("buy-reality-check-modal"),
      ).not.toBeInTheDocument();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(
      screen.getByTestId("quick-inspect-sources-pill"),
    ).toHaveTextContent("5 sources");

    // Second Escape closes SignalQuickInspectDrawer
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — <HouseVerdictInspectDrawer /> Analyst Bench Pill (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — HouseVerdictInspectDrawer house-verdict-analysts-pill (0 / 1 / 4 views, US & HKEX) & coexistence", () => {
  // 11
  it("11. omits house-verdict-analysts-pill cleanly when 0 analysts/analyst_views exist, during loading skeleton, and on fetch fallback", async () => {
    const qc = createQueryClient();

    // 11a. Loading skeleton -> omitted
    vi.mocked(api.fetchStoredChiefVerdict).mockReturnValueOnce(
      new Promise<ChiefVerdictWithSnapshot>(() => {}),
    );
    const { rerender } = renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={9100} onClose={vi.fn()} />,
      qc,
    );
    await screen.findByTestId("house-verdict-skeleton");
    expect(screen.queryByTestId("house-verdict-analysts-pill")).toBeNull();

    // 11b. Loaded verdict with 0 analysts -> omitted
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValueOnce(
      makeChiefVerdict({
        ticker: "NVDA",
        analysts: [],
        analyst_snapshot: [],
        analyst_views: [],
      }),
    );
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer
            ticker="NVDA"
            verdictId={9101}
            onClose={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await screen.findByTestId("house-verdict-action-pill");
    expect(screen.queryByTestId("house-verdict-analysts-pill")).toBeNull();

    // 11c. Error fallback -> omitted
    vi.mocked(api.fetchStoredChiefVerdict).mockRejectedValueOnce(
      new Error("No stored verdict"),
    );
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer
            ticker="MSFT"
            verdictId={9102}
            onClose={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await screen.findByTestId("house-verdict-fallback");
    expect(screen.queryByTestId("house-verdict-analysts-pill")).toBeNull();
  });

  // 12
  it("12. renders non-interactive house-verdict-analysts-pill with '1 desk weighed', Layers SVG, tabular-nums, and brushed-gold Light/Dark editorial classes for US NVDA", async () => {
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({
        ticker: "NVDA",
        analysts: [FOUR_ANALYSTS[0]],
      }),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={9201} onClose={vi.fn()} />,
    );

    const pill = await screen.findByTestId("house-verdict-analysts-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill).toHaveTextContent("1 desk weighed");
    expect(pill).not.toHaveTextContent("1 desks weighed");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    expect(pill.className).toContain("tabular-nums");
    expect(pill.className).toContain("border-[var(--al-gold)]");
    expect(pill.className).toContain("bg-[#fef9eb]");
    expect(pill.className).toContain("text-[#7c5a00]");
    expect(pill.className).toContain("dark:bg-[#241d0c]");
    expect(pill.className).toContain("dark:text-[#f5d57a]");
    expect(pill.className).toContain("min-w-0");
    expect(pill.className).toContain("max-w-full");
    expect(pill.className).toContain("shrink-0");
    expect(pill.className).toContain("whitespace-nowrap");
  });

  // 13
  it("13. renders '4 desks weighed' for both standard analysts[] and analyst_views[] payloads on US NVDA", async () => {
    const qc = createQueryClient();

    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValueOnce(
      makeChiefVerdict({
        ticker: "NVDA",
        analysts: FOUR_ANALYSTS,
      }),
    );
    const { rerender } = renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={9204} onClose={vi.fn()} />,
      qc,
    );

    expect(
      await screen.findByTestId("house-verdict-analysts-pill"),
    ).toHaveTextContent("4 desks weighed");

    // analyst_views fallback payload when analysts[] is empty
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValueOnce(
      makeChiefVerdict({
        ticker: "NVDA",
        analysts: [],
        analyst_views: FOUR_ANALYSTS,
      }),
    );
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer
            ticker="NVDA"
            verdictId={9205}
            onClose={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-analysts-pill")).toHaveTextContent(
        "4 desks weighed",
      );
    });
    const snapshot = screen.getByTestId("house-verdict-analyst-snapshot");
    expect(within(snapshot).getByText("Supply Chain Analyst")).toBeInTheDocument();
    expect(within(snapshot).getByText("Risk Analyst")).toBeInTheDocument();
  });

  // 14
  it("14. supports HKEX 0700.HK (Tencent 騰訊) parity and updates house-verdict-analysts-pill across 0 -> 1 -> 4 analyst views", async () => {
    const byId: Record<number, ChiefVerdictWithSnapshot> = {
      9700: makeChiefVerdict({ ticker: "0700.HK", analysts: [] }),
      9701: makeChiefVerdict({
        ticker: "0700.HK",
        analysts: [],
        analyst_views: [FOUR_ANALYSTS[0]],
      }),
      9704: makeChiefVerdict({
        ticker: "0700.HK",
        analysts: FOUR_ANALYSTS,
      }),
    };
    vi.mocked(api.fetchStoredChiefVerdict).mockImplementation(
      async (_ticker, id) => byId[id ?? 9700],
    );

    const qc = createQueryClient();
    const { rerender } = renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="0700.HK"
        verdictId={9700}
        onClose={vi.fn()}
      />,
      qc,
    );

    // 0 desks
    await screen.findByTestId("house-verdict-action-pill");
    expect(screen.getByText("Tencent 騰訊")).toBeInTheDocument();
    expect(screen.queryByTestId("house-verdict-analysts-pill")).toBeNull();

    // 1 desk (via analyst_views)
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer
            ticker="0700.HK"
            verdictId={9701}
            onClose={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );
    expect(
      await screen.findByTestId("house-verdict-analysts-pill"),
    ).toHaveTextContent("1 desk weighed");

    // 4 desks
    rerender(
      <QueryClientProvider client={qc}>
        <MarketProvider>
          <HouseVerdictInspectDrawer
            ticker="0700.HK"
            verdictId={9704}
            onClose={vi.fn()}
          />
        </MarketProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("house-verdict-analysts-pill")).toHaveTextContent(
        "4 desks weighed",
      );
    });
  });

  // 15
  it("15. preserves coexistence in HouseVerdictInspectDrawer: Copy Audit, Save to Note, Mark Reviewed, Pin, Compare vs 0700.HK, and Escape dismissal", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 200,
      avgCost: 380,
    });
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({ ticker: "NVDA", analysts: FOUR_ANALYSTS }),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const onClose = vi.fn();

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={9301}
        onClose={onClose}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 4.3,
          benchmarkTicker: "SPY",
          excessPct: 2.15,
        }}
      />,
    );

    const drawer = await screen.findByTestId("house-verdict-inspect-drawer");
    const analystsPill = await within(drawer).findByTestId(
      "house-verdict-analysts-pill",
    );
    expect(analystsPill).toHaveTextContent("4 desks weighed");

    // Copy Audit
    const copyBtn = within(drawer).getByTestId("house-verdict-copy-btn");
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copySpy.mock.calls[0]?.[0]).toContain(
      "# NVDA — House Verdict Audit (BUY · 4/5)",
    );
    expect(copyBtn).toHaveAttribute("data-copied", "true");

    // Save to Note
    const saveBtn = within(drawer).getByTestId("house-verdict-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")?.note).toContain("[House Call · BUY · 4/5");

    // Mark Reviewed
    const reviewedBtn = within(drawer).getByTestId("house-verdict-reviewed-btn");
    fireEvent.click(reviewedBtn);
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["NVDA"]);

    // Pin
    const pinBtn = within(drawer).getByTestId("house-verdict-pin-btn");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(isTickerPinned("NVDA")).toBe(true);

    // Compare link points to peer 0700.HK
    const compareLink = within(drawer).getByTestId("house-verdict-compare-link");
    expect(compareLink).toHaveTextContent("Compare vs 0700.HK");
    expect(compareLink).toHaveAttribute(
      "href",
      "/tickers?ticker=NVDA&compare=0700.HK",
    );

    // Escape closes cleanly while analysts pill stayed mounted
    expect(analystsPill).toHaveTextContent("4 desks weighed");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  // 16
  it("16. renders strictly internal Next.js /tickers links inside HouseVerdictInspectDrawer with zero untrusted external anchors", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 400,
    });
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({
        ticker: "NVDA",
        deciding_reason:
          "Backlog remains strong despite noisy javascript:alert(1) rumor text.",
        analysts: [
          {
            agent_id: 1,
            agent_name: "Supply Chain Analyst",
            signal: "BULLISH",
            conviction: 5,
            one_line: "Check data:text/html,ignored stays plain prose.",
          },
        ],
      }),
    );

    renderWithProviders(
      <HouseVerdictInspectDrawer ticker="NVDA" verdictId={9302} onClose={vi.fn()} />,
    );

    const drawer = await screen.findByTestId("house-verdict-inspect-drawer");
    await within(drawer).findByTestId("house-verdict-analysts-pill");

    const anchors = Array.from(drawer.querySelectorAll("a"));
    expect(anchors.length).toBeGreaterThanOrEqual(2);
    for (const anchor of anchors) {
      const href = anchor.getAttribute("href") ?? "";
      expect(href.startsWith("/tickers?ticker=")).toBe(true);
      expect(href.toLowerCase()).not.toContain("javascript:");
      expect(href.toLowerCase()).not.toContain("data:");
      expect(href.toLowerCase()).not.toContain("vbscript:");
      expect(href.toLowerCase()).not.toContain("file:");
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — 13-Layer CI Fortress Static + Rendered DOM Audits (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — 13-Layer CI Fortress static + rendered DOM audits, mobile wrap & privacy hygiene", () => {
  // 17
  it("17. passes full static 13-Layer CI Fortress audit on both drawer sources with isSafeHttpCitationUrl guard & preserved backdrop scrim ONLY", () => {
    const quickRaw = fs.readFileSync(QUICK_DRAWER_PATH, "utf8");
    const houseRaw = fs.readFileSync(HOUSE_DRAWER_PATH, "utf8");
    const quickStripped = stripTsxComments(quickRaw);
    const houseStripped = stripTsxComments(houseRaw);

    // Safe citation URL import & defense-in-depth guard in SignalQuickInspectDrawer
    expect(quickStripped).toContain(
      'import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";',
    );
    expect(quickStripped).not.toContain("function isValidHttpUrl");
    expect(quickStripped).toContain('data-testid="quick-inspect-sources-pill"');
    expect(houseStripped).toContain('data-testid="house-verdict-analysts-pill"');

    for (const [label, stripped] of [
      ["SignalQuickInspectDrawer.tsx", quickStripped],
      ["HouseVerdictInspectDrawer.tsx", houseStripped],
    ] as const) {
      // Intentional dark drawer backdrop scrim preserved
      expect(stripped, `${label} scrim`).toContain(
        "bg-black/45 dark:bg-black/65",
      );

      // Zero violations across all 13 CI Fortress layers
      expect(stripped, `${label} glass`).not.toMatch(AL_GLASS_RE);
      expect(stripped, `${label} blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(stripped, `${label} backdrop-filter`).not.toMatch(
        BACKDROP_FILTER_RE,
      );
      expect(stripped, `${label} color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(stripped, `${label} dark 950 alpha`).not.toMatch(
        DARK_950_TRANSLUCENT_RE,
      );
      expect(stripped, `${label} rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
      expect(stripped, `${label} hex-alpha`).not.toMatch(HEX_ALPHA_RE);
      expect(stripped, `${label} slash-alpha`).not.toMatch(SLASH_ALPHA_RE);
      expect(findNonScrimAlphaTokens(stripped), `${label} non-scrim /NN`).toEqual(
        [],
      );

      // Zero synchronous setState inside useEffect top-level bodies
      const effects = extractUseEffectTopLevelBodies(stripped);
      expect(effects.length).toBeGreaterThanOrEqual(2);
      for (const body of effects) {
        expect(body, `${label} sync setState in useEffect`).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });

  // 18
  it("18. passes full rendered DOM 13-Layer CI Fortress audit on SignalQuickInspectDrawer (sources pill + safe/blocked URLs + active controls)", async () => {
    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({
        id: 8401,
        ticker: "NVDA",
        sources: [
          makeUsSources(1)[0],
          {
            id: "dom-js",
            title: "Blocked Script Source",
            domain: "example.com",
            url: "javascript:alert(1)",
            quote: "Safe quote.",
          },
          ...makeUsSources(5).slice(2),
        ],
      }),
    );
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(
      <SignalQuickInspectDrawer
        cardId={8401}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 4.9,
          benchmarkTicker: "SPY",
          excessPct: 2.3,
        }}
      />,
    );

    const backdrop = await screen.findByTestId("signal-quick-inspect-backdrop");
    await screen.findByTestId("quick-inspect-sources-pill");

    await act(async () => {
      fireEvent.click(screen.getByTestId("signal-inspect-copy-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-save-note-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-reviewed-btn"));
      fireEvent.click(screen.getByTestId("signal-inspect-pin-btn"));
      await Promise.resolve();
    });

    assertDomThirteenLayerFortress(backdrop, { requirePreservedScrim: true });
  });

  // 19
  it("19. passes full rendered DOM 13-Layer CI Fortress audit on HouseVerdictInspectDrawer (analysts pill + 4 desks + active controls)", async () => {
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 150,
      avgCost: 390,
    });
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({ ticker: "NVDA", analysts: FOUR_ANALYSTS }),
    );
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderWithProviders(
      <HouseVerdictInspectDrawer
        ticker="NVDA"
        verdictId={9401}
        onClose={vi.fn()}
        outcomeContext={{
          label: "HIT",
          variant: "green",
          returnPct: 4.3,
          benchmarkTicker: "SPY",
          excessPct: 2.15,
        }}
      />,
    );

    const backdrop = await screen.findByTestId("house-verdict-backdrop");
    await screen.findByTestId("house-verdict-analysts-pill");

    await act(async () => {
      fireEvent.click(screen.getByTestId("house-verdict-copy-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-save-note-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-reviewed-btn"));
      fireEvent.click(screen.getByTestId("house-verdict-pin-btn"));
      await Promise.resolve();
    });

    assertDomThirteenLayerFortress(backdrop, { requirePreservedScrim: true });
  });

  // 20
  it("20. enforces mobile-safe zero-overflow header/pill wrapping and strict privacy hygiene across both drawers and this 374th landmark suite", async () => {
    // Non-vacuous positive checks for privacy & duplicate-checkmark guards
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`mark ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [
      QUICK_DRAWER_PATH,
      HOUSE_DRAWER_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${name} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} double check`).not.toContain(DOUBLE_CHECK);
    }

    vi.mocked(api.fetchSignalCard).mockResolvedValue(
      makeSignalCard({ id: 8500, ticker: "0700.HK", sources: makeHkSources(5) }),
    );
    vi.mocked(api.fetchStoredChiefVerdict).mockResolvedValue(
      makeChiefVerdict({ ticker: "0700.HK", analysts: FOUR_ANALYSTS }),
    );

    renderWithProviders(
      <div>
        <SignalQuickInspectDrawer cardId={8500} onClose={vi.fn()} />
        <HouseVerdictInspectDrawer
          ticker="0700.HK"
          verdictId={9500}
          onClose={vi.fn()}
        />
      </div>,
    );

    const sourcesPill = await screen.findByTestId("quick-inspect-sources-pill");
    const analystsPill = await screen.findByTestId("house-verdict-analysts-pill");

    for (const pill of [sourcesPill, analystsPill]) {
      expect(pill.className).toContain("min-w-0");
      expect(pill.className).toContain("max-w-full");
      expect(pill.className).toContain("shrink-0");
      expect(pill.className).toContain("whitespace-nowrap");
      expect(pill.parentElement?.className).toContain("flex-wrap");
    }

    const quickDrawer = screen.getByTestId("signal-quick-inspect-drawer");
    const houseDrawer = screen.getByTestId("house-verdict-inspect-drawer");
    expect(quickDrawer.className).toContain("overflow-x-hidden");
    expect(houseDrawer.className).toContain("overflow-x-hidden");
  });
});
