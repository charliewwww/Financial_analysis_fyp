/**
 * Cycle 202 — Track 202C (243rd Vitest Suite · 20 focused tests):
 * `ListBoard` Hover-Peek Thesis Sanitizer (`sanitizeThesisPreview`) &
 * `/admin` + `/admin/access` Concise Editorial Copy Diet, Brushed-Gold
 * Active Pill Polish, Strict Next.js 16 Default-Only Exports, and Guardrails.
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

import AdminHome from "@/app/admin/page";
import AdminAccessPage from "@/app/admin/access/page";
import { ListBoard, clearListCatalystCache } from "@/components/ListBoard";
import { clearPortfolioAllocatorCache } from "@/components/PortfolioRiskAllocator";
import { clearGuardRegimeCache } from "@/components/WatchlistRiskGuard";
import { OvernightProvider } from "@/components/overnight/OvernightContext";
import * as api from "@/lib/api";
import type {
  AccessRequest,
  AllowlistEntry,
  MarketQuotesResponse,
  PerformanceReport,
} from "@/lib/api";
import { ApiError } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider, useMarket } from "@/lib/market-context";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type {
  AgentSummary,
  SignalCard,
  UserDetail,
  WatchlistItem,
} from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/list",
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
    // ListBoard APIs
    addToWatchlist: vi.fn(),
    cancelBatch: vi.fn(),
    createBatch: vi.fn(),
    fetchAgents: vi.fn(),
    fetchBatch: vi.fn(),
    fetchMarketCatalysts: vi.fn(),
    fetchMarketQuotes: vi.fn(),
    fetchMarketRegime: vi.fn(),
    fetchPerformance: vi.fn(),
    fetchRun: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchWatchlist: vi.fn(),
    logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
    previewBatch: vi.fn(),
    removeFromWatchlist: vi.fn(),
    retryBatch: vi.fn(),
    triggerBoardRun: vi.fn(),
    // Admin access APIs
    fetchAccessRequests: vi.fn(),
    fetchAllowlist: vi.fn(),
    fetchUsers: vi.fn(),
    approveAccessRequest: vi.fn(),
    denyAccessRequest: vi.fn(),
    addAllowlist: vi.fn(),
    removeAllowlist: vi.fn(),
    setUserRole: vi.fn(),
    suspendUser: vi.fn(),
    reactivateUser: vi.fn(),
  };
});

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_USER_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_POSIX_USER_PATH = ["/", "Users", "/"].join("");
const FORBIDDEN_HOME_PATH = ["/", "home", "/"].join("");

const GOLD_ACTIVE_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SAMPLE_WAITLIST: AccessRequest[] = [
  {
    email: "alice.chan@fund.hk",
    name: "Alice Chan",
    status: "pending",
    requested_at: "2026-12-20T08:00:00Z",
    decided_at: null,
    decided_by: null,
  },
];

const SAMPLE_ALLOWLIST: AllowlistEntry[] = [
  {
    email: "invited.analyst@desk.io",
    role: "user",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-19T12:00:00Z",
  },
];

const SAMPLE_USERS: UserDetail[] = [
  {
    id: 1,
    email: "lead@desk.io",
    username: "Desk Lead",
    saved_sectors: ["ai"],
    preferences: {},
    role: "admin",
    status: "active",
    picture: null,
    last_login_at: "2026-12-23T07:00:00Z",
    created_at: "2026-01-10T00:00:00Z",
    updated_at: "2026-12-23T07:00:00Z",
  },
  {
    id: 2,
    email: "researcher@desk.io",
    username: "Equity Researcher",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-22T15:00:00Z",
    created_at: "2026-02-15T00:00:00Z",
    updated_at: "2026-12-22T15:00:00Z",
  },
  {
    id: 3,
    email: "former.intern@desk.io",
    username: "Former Intern",
    saved_sectors: [],
    preferences: {},
    role: "user",
    status: "suspended",
    picture: null,
    last_login_at: "2026-11-01T10:00:00Z",
    created_at: "2026-03-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
  },
];

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function wordCount(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0).length;
}

function assertZeroNestedInteractiveControls(container: HTMLElement) {
  expect(container.querySelector("a button")).toBeNull();
  expect(container.querySelector("button a")).toBeNull();
  expect(container.querySelector("a a")).toBeNull();
  expect(container.querySelector("button button")).toBeNull();
}

function assertDomZeroGlassOrBlur(container: HTMLElement) {
  expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
  const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
  const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");
  const all = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of all) {
    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(glassRe);
    expect(cls).not.toMatch(blurRe);
  }
}

function makeAgent(overrides: Partial<AgentSummary> = {}): AgentSummary {
  return {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain specialist",
    is_builtin: true,
    created_at: "2026-05-01T00:00:00Z",
    updated_at: null,
    ...overrides,
  };
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 20201,
    ticker: "NVDA",
    run_id: "run-202",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "Blackwell rack shipments lift datacenter margin visibility.",
    key_catalyst: "CoWoS wafer capacity ramp into Q4",
    key_risk: "Export licensing friction",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
    technical_snapshot: [],
    llm_model: "ollama/qwen3.5:9b",
    llm_prompt_tokens: 9_500,
    llm_completion_tokens: 1_800,
    created_at: "2026-12-25T08:00:00Z",
    status: "active",
    ...overrides,
  };
}

function makeUsQuotes(): MarketQuotesResponse {
  return {
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 3,
    rows: [
      {
        ticker: "NVDA",
        sectors: ["AI & Semiconductors"],
        price: 196.4,
        change_1d_pct: 3.4,
        change_1w_pct: 4.1,
        volume: 42_000_000,
        error: null,
      },
      {
        ticker: "MSFT",
        sectors: ["Cloud & AI"],
        price: 448.2,
        change_1d_pct: 1.5,
        change_1w_pct: 2.3,
        volume: 22_000_000,
        error: null,
      },
      {
        ticker: "AMD",
        sectors: ["AI & Semiconductors"],
        price: 162.8,
        change_1d_pct: 2.1,
        change_1w_pct: 1.8,
        volume: 31_000_000,
        error: null,
      },
    ],
  };
}

function makeHkQuotes(): MarketQuotesResponse {
  return {
    market: { id: "hk", name: "Hong Kong", currency: "HKD" },
    scanned_at: Math.floor(Date.now() / 1000),
    count: 1,
    rows: [
      {
        ticker: "0700.HK",
        sectors: ["HK Tech"],
        price: 412.6,
        change_1d_pct: 2.4,
        change_1w_pct: 3.1,
        volume: 18_500_000,
        error: null,
      },
    ],
  };
}

function MarketSwitchControls() {
  const { setMarket } = useMarket();
  return (
    <div>
      <button
        type="button"
        data-testid="test-switch-us"
        onClick={() => setMarket("us")}
      >
        US
      </button>
      <button
        type="button"
        data-testid="test-switch-hk"
        onClick={() => setMarket("hk")}
      >
        HK
      </button>
    </div>
  );
}

function renderWithQueryClient(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

function renderListBoard(ui: React.ReactElement = <ListBoard />) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <OvernightProvider>{ui}</OvernightProvider>
      </MarketProvider>
    </QueryClientProvider>,
  );
}

async function openRowHoverPeek(ticker: string) {
  const row = await waitFor(() => {
    const match = document.querySelector<HTMLElement>(
      `[data-testid="list-quote-row"][data-ticker="${ticker}"]`,
    );
    expect(match).not.toBeNull();
    return match as HTMLElement;
  });

  const triggerLink = within(row).getByRole("link");
  const triggerSpan = triggerLink.parentElement as HTMLElement;
  expect(triggerSpan).not.toBeNull();

  vi.useFakeTimers();
  fireEvent.mouseEnter(triggerSpan);
  act(() => {
    vi.advanceTimersByTime(280);
  });

  const peek = screen.getByTestId("ticker-hover-peek");
  expect(peek).toHaveAttribute("data-ticker", ticker);
  return peek;
}

function setupListBoardMocks(cards: SignalCard[], quotes?: MarketQuotesResponse) {
  const activeQuotes = quotes ?? makeUsQuotes();
  const marketId = activeQuotes.market.id;

  vi.mocked(api.fetchMarketQuotes).mockImplementation(async (mkt?: string) => {
    if (mkt === "hk") return makeHkQuotes();
    return activeQuotes;
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: cards,
    total: cards.length,
    page: 1,
    page_size: 200,
  });
  vi.mocked(api.fetchAgents).mockResolvedValue([makeAgent()]);
  vi.mocked(api.fetchWatchlist).mockResolvedValue([] as WatchlistItem[]);
  vi.mocked(api.fetchPerformance).mockResolvedValue({
    total_checked: 0,
    accuracy_pct: 0,
    by_ticker: {},
  } as unknown as PerformanceReport);
  vi.mocked(api.fetchMarketCatalysts).mockResolvedValue({
    as_of: "2026-12-25T00:00:00Z",
    items: [],
  });
  vi.mocked(api.fetchMarketRegime).mockResolvedValue({
    market: marketId,
    regime: "neutral",
    confidence: 0.72,
    summary: "Balanced breadth.",
    vix: 15.2,
    spy_trend: "flat",
    updated_at: "2026-12-25T00:00:00Z",
  } as unknown as Awaited<ReturnType<typeof api.fetchMarketRegime>>);
}

beforeEach(() => {
  vi.resetAllMocks();
  clearListCatalystCache();
  clearPortfolioAllocatorCache();
  clearGuardRegimeCache();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  window.localStorage.clear();

  vi.mocked(api.fetchAccessRequests).mockResolvedValue(SAMPLE_WAITLIST);
  vi.mocked(api.fetchAllowlist).mockResolvedValue(SAMPLE_ALLOWLIST);
  vi.mocked(api.fetchUsers).mockResolvedValue(SAMPLE_USERS);
  vi.mocked(api.approveAccessRequest).mockResolvedValue(SAMPLE_ALLOWLIST[0]);
  vi.mocked(api.denyAccessRequest).mockResolvedValue({ ok: true });
  vi.mocked(api.addAllowlist).mockResolvedValue({
    email: "new.operator@desk.io",
    role: "admin",
    note: null,
    invited_by: "lead@desk.io",
    created_at: "2026-12-25T00:00:00Z",
  });
  vi.mocked(api.removeAllowlist).mockResolvedValue(undefined);
  vi.mocked(api.setUserRole).mockResolvedValue(SAMPLE_USERS[0]);
  vi.mocked(api.suspendUser).mockResolvedValue({
    ...SAMPLE_USERS[1],
    status: "suspended",
  });
  vi.mocked(api.reactivateUser).mockResolvedValue({
    ...SAMPLE_USERS[2],
    status: "active",
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
});

// ── Group A: ListBoard <TickerHoverPeek> Thesis Sanitizer (7 tests) ─────────

describe("ListBoard <TickerHoverPeek> thesis sanitizer", () => {
  it("1. sanitizes 'Ticker:** NVDA' stub on /list hover-peek and falls back to key_catalyst", async () => {
    setupListBoardMocks([
      makeCard({
        id: 20211,
        ticker: "NVDA",
        one_line: "Ticker:** NVDA",
        key_catalyst: "CoWoS wafer capacity ramp into Q4",
      }),
    ]);

    renderListBoard();
    const peek = await openRowHoverPeek("NVDA");
    const thesisEl = within(peek).getByTestId("ticker-hover-peek-thesis");

    expect(thesisEl).toHaveTextContent("CoWoS wafer capacity ramp into Q4");
    expect(peek.textContent).not.toMatch(/Ticker:\*?\*?\s*NVDA/i);
  });

  it("2. sanitizes '**Ticker:** MSFT' stub on /list hover-peek and falls back to key_catalyst", async () => {
    setupListBoardMocks([
      makeCard({
        id: 20212,
        ticker: "MSFT",
        one_line: "**Ticker:** MSFT",
        key_catalyst: "Azure AI capacity backlog acceleration",
      }),
    ]);

    renderListBoard();
    const peek = await openRowHoverPeek("MSFT");
    const thesisEl = within(peek).getByTestId("ticker-hover-peek-thesis");

    expect(thesisEl).toHaveTextContent("Azure AI capacity backlog acceleration");
    expect(peek.textContent).not.toMatch(/Ticker:\s*MSFT/i);
  });

  it("3. sanitizes '**Stock:** 0700.HK' stub on HKEX /list hover-peek and falls back to key_catalyst", async () => {
    setupListBoardMocks(
      [
        makeCard({
          id: 20213,
          ticker: "0700.HK",
          one_line: "**Stock:** 0700.HK",
          key_catalyst: "Video Accounts ad-load monetization",
          price_snapshot: [{ ticker: "0700.HK", price: 412.6, currency: "HKD" }],
        }),
      ],
      makeHkQuotes(),
    );

    renderListBoard(
      <>
        <MarketSwitchControls />
        <ListBoard />
      </>,
    );
    fireEvent.click(screen.getByTestId("test-switch-hk"));

    const peek = await openRowHoverPeek("0700.HK");
    const thesisEl = within(peek).getByTestId("ticker-hover-peek-thesis");

    expect(thesisEl).toHaveTextContent("Video Accounts ad-load monetization");
    expect(peek.textContent).not.toMatch(/Stock:\s*0700\.HK/i);
  });

  it("4. sanitizes 'Signal: BULLISH' stub on /list hover-peek and falls back to key_catalyst", async () => {
    setupListBoardMocks([
      makeCard({
        id: 20214,
        ticker: "AMD",
        one_line: "Signal: BULLISH",
        key_catalyst: "MI355X hyperscaler rack deployment wins",
      }),
    ]);

    renderListBoard();
    const peek = await openRowHoverPeek("AMD");
    const thesisEl = within(peek).getByTestId("ticker-hover-peek-thesis");

    expect(thesisEl).toHaveTextContent("MI355X hyperscaler rack deployment wins");
    expect(peek.textContent).not.toMatch(/Signal:\s*BULLISH/i);
  });

  it("5. omits hover-peek thesis paragraph cleanly when both one_line and key_catalyst are degenerate stubs", async () => {
    setupListBoardMocks([
      makeCard({
        id: 20215,
        ticker: "NVDA",
        one_line: "Ticker:** NVDA",
        key_catalyst: "Signal: BULLISH",
      }),
    ]);

    renderListBoard();
    const peek = await openRowHoverPeek("NVDA");

    expect(within(peek).queryByTestId("ticker-hover-peek-thesis")).toBeNull();
    expect(peek.textContent).not.toMatch(/Ticker:/i);
    expect(peek.textContent).not.toMatch(/Signal:\s*BULLISH/i);
  });

  it("6. preserves clean real one_line thesis verbatim on /list hover-peek instead of overriding with key_catalyst", async () => {
    const cleanOneLine =
      "Blackwell rack shipments lift datacenter margin visibility.";
    setupListBoardMocks([
      makeCard({
        id: 20216,
        ticker: "NVDA",
        one_line: cleanOneLine,
        key_catalyst: "CoWoS wafer capacity ramp into Q4",
      }),
    ]);

    renderListBoard();
    const peek = await openRowHoverPeek("NVDA");
    const thesisEl = within(peek).getByTestId("ticker-hover-peek-thesis");

    expect(thesisEl).toHaveTextContent(cleanOneLine);
  });

  it("7. static guard: ListBoard.tsx imports sanitizeThesisPreview from @/lib/citations and never passes raw desk?.latestCard?.one_line directly", () => {
    const listBoardSrc = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/ListBoard.tsx"),
        "utf8",
      ),
    );
    expect(listBoardSrc).toMatch(
      /import\s*\{[^}]*\bsanitizeThesisPreview\b[^}]*\}\s*from\s*["']@\/lib\/citations["']/,
    );
    expect(listBoardSrc).toMatch(
      /sanitizeThesisPreview\(\s*desk\?\.latestCard\?\.one_line,\s*desk\?\.latestCard\?\.key_catalyst,?\s*\)\s*\|\|\s*null/,
    );
    expect(listBoardSrc).not.toMatch(
      /desk\?\.latestCard\?\.one_line\s*\|\|\s*desk\?\.latestCard\?\.key_catalyst/,
    );
  });
});

// ── Group B: /admin (AdminHome) Concise Editorial Copy & Layout (4 tests) ───

describe("/admin (AdminHome) concise polish & layout", () => {
  it("8. renders crisp 7-word operator subtitle and omits legacy 22-word paragraph", () => {
    render(<AdminHome />);

    const expectedSubtitle = "Operator console for access, pipeline, and health.";
    const subtitle = screen.getByText(expectedSubtitle);
    expect(subtitle).toBeInTheDocument();
    expect(wordCount(expectedSubtitle)).toBe(7);

    expect(
      screen.queryByText(/intentionally hidden from normal users/i),
    ).toBeNull();
    expect(screen.queryByText(/read-mostly/i)).toBeNull();
  });

  it("9. renders all 3 navigation cards with concise 5–8 word blurbs, brushed-gold medallions, and solid editorial cards", () => {
    render(<AdminHome />);

    const expectedCards = [
      {
        name: /Access management/i,
        href: "/admin/access",
        blurb: "Approve waitlists, invites, and user accounts.",
      },
      {
        name: /Pipeline/i,
        href: "/admin/pipeline",
        blurb: "Trigger sector runs and watch live streams.",
      },
      {
        name: /System health/i,
        href: "/admin/system",
        blurb: "LLM provider, vector store, and API status.",
      },
    ];

    for (const card of expectedCards) {
      const link = screen.getByRole("link", { name: card.name });
      expect(link).toHaveAttribute("href", card.href);
      expect(link).toHaveTextContent(card.blurb);
      expect(wordCount(card.blurb)).toBeGreaterThanOrEqual(5);
      expect(wordCount(card.blurb)).toBeLessThanOrEqual(8);
      expect(link).toHaveClass(
        "bg-white",
        "dark:bg-[#161e2e]",
        "border-[var(--al-outline)]",
      );
    }
  });

  it("10. renders Related operator tools links for Telemetry (/observability) and Model Settings (/settings)", () => {
    render(<AdminHome />);

    const related = screen.getByTestId("admin-related-links");
    const telemetry = within(related).getByRole("link", { name: /Telemetry/i });
    const modelSettings = within(related).getByRole("link", {
      name: /Model Settings/i,
    });

    expect(telemetry).toHaveAttribute("href", "/observability");
    expect(modelSettings).toHaveAttribute("href", "/settings");
  });

  it("11. enforces zero nested interactive controls and mobile 390×844 wrap/overflow safety on /admin", () => {
    const { container } = render(<AdminHome />);
    assertZeroNestedInteractiveControls(container);

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass("min-w-0", "max-w-full");

    const relatedStrip = screen.getByTestId("admin-related-links");
    expect(relatedStrip).toHaveClass("flex-wrap");

    for (const card of container.querySelectorAll("a.al-card-interactive")) {
      expect(card).toHaveClass("min-w-0", "max-w-full");
    }
  });
});

// ── Group C: /admin/access (AdminAccessPage) Polish & Filter Tabs (6 tests) ─

describe("/admin/access (AdminAccessPage) concise copy, filter tabs & actions", () => {
  it("12. renders crisp 6-word header subtitle and concise summary captions", async () => {
    renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");

    const subtitleText = "Manage waitlists, invites, and account access.";
    expect(screen.getByText(subtitleText)).toBeInTheDocument();
    expect(wordCount(subtitleText)).toBe(6);
    expect(screen.queryByText(/private beta/i)).toBeNull();
    expect(screen.queryByText(/take effect immediately/i)).toBeNull();

    const summary = screen.getByTestId("admin-access-summary");
    expect(within(summary).getByText("Awaiting review")).toBeInTheDocument();
    expect(
      within(summary).getByText("Pre-approved invite entries"),
    ).toBeInTheDocument();
    expect(
      within(summary).getByText("2 active · 1 suspended"),
    ).toBeInTheDocument();
  });

  it("13. renders Users status filter tabs with High-Contrast Solid Brushed-Gold Active Pill classes", async () => {
    renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");

    const tablist = screen.getByTestId("admin-access-user-filters");
    expect(tablist).toHaveAttribute("role", "tablist");
    expect(tablist).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const allTab = screen.getByTestId("admin-access-filter-all");
    const activeTab = screen.getByTestId("admin-access-filter-active");
    const suspendedTab = screen.getByTestId("admin-access-filter-suspended");
    const adminsTab = screen.getByTestId("admin-access-filter-admins");

    expect(allTab).toHaveAttribute("aria-selected", "true");
    expect(allTab).toHaveClass(...GOLD_ACTIVE_PILL_CLASSES);

    for (const inactive of [activeTab, suspendedTab, adminsTab]) {
      expect(inactive).toHaveAttribute("aria-selected", "false");
      expect(inactive).toHaveClass(
        "border-[var(--al-outline)]",
        "bg-slate-50",
        "dark:bg-[#0f172a]",
      );
      expect(inactive.className).not.toContain("bg-[#fef9eb]");
    }
  });

  it("14. filters users across Active, Suspended, Admins, and All tabs with 'tick' audio and active brushed-gold swap", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");

    // Suspended tab -> only Former Intern
    const suspendedTab = screen.getByTestId("admin-access-filter-suspended");
    fireEvent.click(suspendedTab);
    expect(suspendedTab).toHaveAttribute("aria-selected", "true");
    expect(suspendedTab).toHaveClass(...GOLD_ACTIVE_PILL_CLASSES);
    expect(screen.getByText("Former Intern")).toBeInTheDocument();
    expect(screen.queryByText("Desk Lead")).toBeNull();
    expect(screen.queryByText("Equity Researcher")).toBeNull();

    // Admins tab -> only Desk Lead
    const adminsTab = screen.getByTestId("admin-access-filter-admins");
    fireEvent.click(adminsTab);
    expect(adminsTab).toHaveAttribute("aria-selected", "true");
    expect(adminsTab).toHaveClass(...GOLD_ACTIVE_PILL_CLASSES);
    expect(suspendedTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByText("Desk Lead")).toBeInTheDocument();
    expect(screen.queryByText("Former Intern")).toBeNull();
    expect(screen.queryByText("Equity Researcher")).toBeNull();

    // Active tab -> Desk Lead + Equity Researcher
    const activeTab = screen.getByTestId("admin-access-filter-active");
    fireEvent.click(activeTab);
    expect(screen.getByText("Desk Lead")).toBeInTheDocument();
    expect(screen.getByText("Equity Researcher")).toBeInTheDocument();
    expect(screen.queryByText("Former Intern")).toBeNull();

    // All tab -> all 3 restored
    fireEvent.click(screen.getByTestId("admin-access-filter-all"));
    expect(screen.getByText("Desk Lead")).toBeInTheDocument();
    expect(screen.getByText("Equity Researcher")).toBeInTheDocument();
    expect(screen.getByText("Former Intern")).toBeInTheDocument();

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(soundSpy).toHaveBeenCalledTimes(4);
  });

  it("15. renders concise 5-word filtered empty copy when a tab has 0 matches and preserves zero-users empty copy", async () => {
    vi.mocked(api.fetchUsers).mockResolvedValueOnce([SAMPLE_USERS[0]]);

    const firstView = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");

    fireEvent.click(screen.getByTestId("admin-access-filter-suspended"));
    const emptyFilterMsg = "No users match this filter.";
    expect(screen.getByText(emptyFilterMsg)).toBeInTheDocument();
    expect(wordCount(emptyFilterMsg)).toBe(5);
    firstView.unmount();

    vi.mocked(api.fetchUsers).mockResolvedValueOnce([]);
    renderWithQueryClient(<AdminAccessPage />);
    expect(
      await screen.findByText("No users have signed in yet."),
    ).toBeInTheDocument();
  });

  it("16. preserves user role/status mutations while filtered and dismissible rose ApiError banner", async () => {
    vi.mocked(api.reactivateUser).mockRejectedValueOnce(
      new ApiError(500, "Account lock conflict."),
    );

    renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Former Intern");

    fireEvent.click(screen.getByTestId("admin-access-filter-suspended"));
    fireEvent.click(screen.getByRole("button", { name: "Reactivate" }));

    const alert = await screen.findByTestId("admin-access-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(alert).toHaveTextContent("Account lock conflict.");
    fireEvent.click(screen.getByTestId("admin-access-error-dismiss"));
    expect(screen.queryByTestId("admin-access-error")).toBeNull();

    fireEvent.click(screen.getByTestId("admin-access-filter-active"));
    fireEvent.click(screen.getByRole("button", { name: "Make admin" }));
    await waitFor(() => {
      expect(api.setUserRole).toHaveBeenCalledWith(
        "researcher@desk.io",
        "admin",
      );
    });
  });

  it("17. enforces zero nested interactive controls, zero duplicate checkmarks, and mobile 390×844 wrap safety on /admin/access", async () => {
    const { container } = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");

    assertZeroNestedInteractiveControls(container);

    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveClass("min-w-0", "max-w-full");
    expect(container.textContent ?? "").not.toMatch(/✓\s*✓/);

    const tablist = screen.getByTestId("admin-access-user-filters");
    expect(tablist).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    for (const sec of container.querySelectorAll("section")) {
      expect(sec).toHaveClass("min-w-0", "max-w-full");
    }
    for (const li of container.querySelectorAll("ul > li")) {
      expect(li).toHaveClass("flex-wrap");
    }
  });
});

// ── Group D: Next.js 16 Exports, Zero-Glass/Blur, Hooks & Privacy (3 tests) ─

describe("Strict Next.js 16 export, zero-glass/blur, hooks & privacy guards", () => {
  it("18. enforces strict Next.js 16 default-only exports on BOTH admin/page.tsx and admin/access/page.tsx", async () => {
    const [adminMod, accessMod] = await Promise.all([
      import("@/app/admin/page"),
      import("@/app/admin/access/page"),
    ]);

    expect(Object.keys(adminMod)).toEqual(["default"]);
    expect(typeof adminMod.default).toBe("function");
    expect(Object.keys(accessMod)).toEqual(["default"]);
    expect(typeof accessMod.default).toBe("function");

    const routeFiles = [
      "../app/admin/page.tsx",
      "../app/admin/access/page.tsx",
    ] as const;

    for (const relPath of routeFiles) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code).not.toMatch(
        /^\s*export\s+(?:const|let|var|function|class|type|interface|\{)/m,
      );
    }
  });

  it("19. enforces zero .al-glass, zero backdrop-blur (static + DOM), and zero setState in useEffect on admin pages", async () => {
    const glassRe = new RegExp(`\\b${FORBIDDEN_GLASS}\\b`);
    const blurRe = new RegExp(`\\b${FORBIDDEN_BLUR}(?:-[a-z0-9[\\]().]+)?`, "i");

    const routeFiles = [
      "../app/admin/page.tsx",
      "../app/admin/access/page.tsx",
    ] as const;

    for (const relPath of routeFiles) {
      const code = stripTsxComments(
        fs.readFileSync(path.resolve(__dirname, relPath), "utf8"),
      );
      expect(code, `${relPath} must contain zero legacy glass class`).not.toMatch(
        glassRe,
      );
      expect(code, `${relPath} must contain zero backdrop blur`).not.toMatch(
        blurRe,
      );
      expect(
        code,
        `${relPath} must not invoke useEffect for state synchronization`,
      ).not.toMatch(/\buseEffect\s*\(/);
    }

    const adminView = render(<AdminHome />);
    assertDomZeroGlassOrBlur(adminView.container);
    adminView.unmount();

    const accessView = renderWithQueryClient(<AdminAccessPage />);
    await screen.findByText("Desk Lead");
    assertDomZeroGlassOrBlur(accessView.container);
    accessView.unmount();
  });

  it("20. enforces zero private local filesystem paths across all 3 owned production files and this test suite", () => {
    const ownedPaths = [
      "../components/ListBoard.tsx",
      "../app/admin/page.tsx",
      "../app/admin/access/page.tsx",
      "./admin-pages-and-list-peek-sanitizer.test.tsx",
    ] as const;

    for (const relPath of ownedPaths) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      expect(raw, `${relPath} must not leak Windows user paths`).not.toContain(
        FORBIDDEN_WIN_USER_PATH,
      );
      expect(raw, `${relPath} must not leak macOS user paths`).not.toContain(
        FORBIDDEN_POSIX_USER_PATH,
      );
      expect(raw, `${relPath} must not leak Linux home paths`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
    }
  });
});
