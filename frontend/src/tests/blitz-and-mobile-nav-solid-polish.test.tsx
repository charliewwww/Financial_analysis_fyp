/**
 * Cycle 216 — Track 216B (Historic 280th Vitest Suite Landmark · EXACTLY 20 tests):
 * `InstantThesisPulseModal` (`30s` Blitz Drawer) & `MobileNav` Solid Opaque Light/Dark
 * Editorial Polish, Zero `color-mix(...)` Sweep & Metadata-Stub Sanitization:
 *
 * - Block 1: `InstantThesisPulseModal` Behavioral RTL Tests (8 tests):
 *   1. Solid opaque drawer surface (`bg-white dark:bg-[#161e2e]`) & strictly zero `color-mix(` in DOM.
 *   2. `sanitizeThesisPreview()` metadata-stub elimination for prefixed `**Ticker:** NVDA — ...`,
 *      `**Verdict:** BUY — ...` & bare `Ticker:** NVDA` / `Verdict:** BUY` across Core Thesis,
 *      Key Catalyst, Invalidation / Risk, desk table rows, clipboard brief & `buildPulseAskChatPrompt`.
 *   3. Solid brushed-gold `Pin` (`pulse-pin-btn`) & `My Note` (`pulse-note-toggle`) active states.
 *   4. Solid emerald `Arm Stop` (`pulse-arm-stop-btn`) & brushed-gold `Arm Alerts` (`pulse-arm-alerts-btn`).
 *   5. Solid emerald `Log Plan` (`✓ Logged`) transitioning to solid brushed-gold `In Journal`.
 *   6. `Ask Chat` (`C`) sanitized dispatch & `Hide $` solid brushed-gold privacy masking (`In Book · ••••`).
 *   7. HKEX `0700.HK` parity (`HK$`, `100 sh` board lots, bilingual CJK stub stripping, emerald/gold actions).
 *   8. Mobile `390×844` wrap safety (`min-w-0 max-w-full flex-wrap`), zero nested interactives & live DOM hygiene.
 * - Block 2: `MobileNav` Behavioral RTL Tests (8 tests):
 *   9. Solid opaque drawer, brushed-gold active route links (primary & tools), solid brushed-gold
 *      `mobile-nav-portfolio-count` & `mobile-nav-alerts-badge`, and zero `color-mix(` in DOM.
 *  10. Solid brushed-gold `Desk Audio Cues` (`On`) pill & `Price Alerts` summary badge (`0 armed`,
 *      brushed-gold armed, solid amber triggered) with zero `color-mix(`.
 *  11. Live `Streak (Nd)` & `Triaged (N)` personal workspace pills alongside `Book`, `Pinned`, `Notes`.
 *  12. Dual-market (`All` / `HKEX` / `US`) solid brushed-gold active chips & zero-stale row filtering.
 *  13. Alerts search HKEX shorthand `700 → 0700.HK`, brushed-gold `Nearest ↔ A–Z` sort toggle & empty recovery.
 *  14. Solid emerald `Copy` (`✓ Copied`) feedback & solid status pills (emerald/rose/amber/slate) with zero `color-mix(`.
 *  15. `Clear Triggered (N)` preserves active resting stops/targets & transitions summary badge to brushed-gold.
 *  16. Mobile `390×844` wrap safety, zero nested interactive controls & full live dialog DOM hygiene.
 * - Block 3: Static Source Hygiene Guards on BOTH Components (4 tests):
 *  17. Strictly `0` `color-mix(` across `InstantThesisPulseModal.tsx` & `MobileNav.tsx`.
 *  18. Strictly `0` `.al-glass`, `0` `backdrop-blur`, `0` `/10`/`/15`/`/20`, `0` `dark:bg-*-950/`.
 *  19. Verified `sanitizeThesisPreview` wiring + solid Light/Dark emerald, amber & brushed-gold editorial tokens.
 *  20. Strictly `0` private host paths & `0` duplicate checkmarks across BOTH components.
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
  PORTFOLIO_HOLDINGS_CHANGE_EVENT,
  PORTFOLIO_HOLDINGS_STORAGE_KEY,
} from "@/components/AppNav";
import {
  InstantThesisPulseModal,
  buildPulseAskChatPrompt,
  clearInstantPulseCatalystCache,
  clearInstantPulseQuoteCache,
} from "@/components/InstantThesisPulseModal";
import { MobileNav } from "@/components/MobileNav";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
  upsertSingleLevelAlert,
} from "@/lib/level-alerts-store";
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
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import {
  clearTradeJournal,
  readTradeJournal,
} from "@/lib/trade-journal-store";
import type { SignalCard } from "@/types/api";

let mockedPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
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

const apiMocks = vi.hoisted(() => ({
  fetchSignalCard: vi.fn(),
  fetchMarketCatalysts: vi.fn(),
  fetchMarketQuotes: vi.fn(),
  fetchWatchlist: vi.fn(),
  addToWatchlist: vi.fn(),
  removeFromWatchlist: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  fetchSignalCard: (...args: unknown[]) => apiMocks.fetchSignalCard(...args),
  fetchMarketCatalysts: (...args: unknown[]) =>
    apiMocks.fetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) =>
    apiMocks.fetchMarketQuotes(...args),
  fetchWatchlist: (...args: unknown[]) => apiMocks.fetchWatchlist(...args),
  addToWatchlist: (...args: unknown[]) => apiMocks.addToWatchlist(...args),
  removeFromWatchlist: (...args: unknown[]) =>
    apiMocks.removeFromWatchlist(...args),
}));

// ── Static Hygiene Constants & Helpers ───────────────────────────────────────

const COMPONENTS_ROOT = path.resolve(__dirname, "../components");
const PULSE_MODAL_PATH = path.join(
  COMPONENTS_ROOT,
  "InstantThesisPulseModal.tsx",
);
const MOBILE_NAV_PATH = path.join(COMPONENTS_ROOT, "MobileNav.tsx");
const TARGET_PATHS = [PULSE_MODAL_PATH, MOBILE_NAV_PATH] as const;

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(`\\b${["backdrop", "blur"].join("-")}\\b`);
const TRANSLUCENT_SLASH_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
const DOM_TRANSLUCENT_SURFACE_RE =
  /(?:^|\s)(?:dark:)?(?:bg|border|from|to|via)-(?:\[[^\]]+\]|[a-z0-9-]+)\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

const BRUSHED_GOLD_TOKENS = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const SOLID_EMERALD_TOKENS = [
  "border-emerald-300",
  "bg-emerald-50",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
] as const;

function stripTsxCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFiles(files: readonly string[], pattern: RegExp): string[] {
  const hits: string[] = [];
  for (const filePath of files) {
    const stripped = stripTsxCommentsPreserveLines(
      fs.readFileSync(filePath, "utf8"),
    );
    const lines = stripped.split(/\r?\n/);
    const name = path.basename(filePath);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        hits.push(`${name}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return hits;
}

function assertDomSolidAndZeroColorMix(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr, "inline style must never contain color-mix").not.toMatch(
      COLOR_MIX_RE,
    );
    const cls = el.getAttribute("class") ?? "";
    expect(cls, "className must never contain color-mix").not.toMatch(
      COLOR_MIX_RE,
    );
    expect(cls, "className must never contain forbidden glass token").not.toMatch(
      AL_GLASS_RE,
    );
    expect(cls, "className must never contain forbidden blur token").not.toMatch(
      BACKDROP_BLUR_RE,
    );
    expect(cls, "className must never contain /10 /15 /20 surface wash").not.toMatch(
      DOM_TRANSLUCENT_SURFACE_RE,
    );
    expect(cls, "className must never contain dark:bg-*-950/").not.toMatch(
      DARK_950_TRANSLUCENT_RE,
    );
  }
}

function assertZeroNestedInteractives(root: HTMLElement): void {
  const selector = "a, button, input, select, textarea";
  const controls = Array.from(root.querySelectorAll<HTMLElement>(selector));
  for (const control of controls) {
    expect(
      control.querySelector(selector),
      `Nested interactive found inside <${control.tagName.toLowerCase()}>`,
    ).toBeNull();
  }
}

function assertHasTokens(el: HTMLElement, tokens: readonly string[]): void {
  for (const token of tokens) {
    expect(el.className).toContain(token);
  }
}

// ── Shared Fixtures & Render Harnesses ───────────────────────────────────────

type PulseChatEventDetail = OpenEvidenceChatDetail & { prompt?: string };

const NVDA_CARD: SignalCard = {
  id: 21601,
  ticker: "NVDA",
  run_id: "run-216b-nvda",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  one_line:
    "Blackwell rack deliveries accelerate datacenter growth [SOURCE: SEC NVDA 10-Q].",
  key_catalyst: "Hyperscaler capex revisions rose 18% YoY.",
  key_risk: "Invalidated on daily close below $182.00.",
  confidence: 0.9,
  signal_type: "FUNDAMENTAL_SHIFT",
  conviction_stated: true,
  validation_score: "PASSED",
  supply_chain_impact: [],
  price_snapshot: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
  technical_snapshot: [
    {
      ticker: "NVDA",
      current_price: 196.4,
      sma_20: 189.2,
      sma_50: 178.5,
      support_level: 184.0,
      resistance_level: 228.0,
    },
  ],
  numerical_claims: [],
  sources: [],
  sector_context: "AI Semiconductors",
  created_at: "2026-12-25T09:30:00Z",
  status: "active",
};

const HK_CARD: SignalCard = {
  ...NVDA_CARD,
  id: 21602,
  ticker: "0700.HK",
  run_id: "run-216b-0700",
  signal: "BULLISH",
  conviction: 5,
  one_line:
    "**Symbol:** 0700.HK — 微信視頻號AI廣告轉化率提升，推動毛利率穩步擴張 [SOURCE: HKEX 業績公告]。",
  key_catalyst: "**Verdict:** BUY — 小商店GMV與雲端AI推理需求同步提速。",
  key_risk: "日線跌穿 HK$334.40 失守50日線支撐。",
  confidence: 0.91,
  price_snapshot: [{ ticker: "0700.HK", price: 341.0, currency: "HKD" }],
  technical_snapshot: [
    {
      ticker: "0700.HK",
      current_price: 341.0,
      sma_20: 336.5,
      sma_50: 328.0,
      support_level: 334.4,
      resistance_level: 359.2,
    },
  ],
  sector_context: "HK Internet",
};

let activeQueryClients: QueryClient[] = [];

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeQueryClients.push(qc);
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

function setCommuteReviewedTickers(tickers: string[]): void {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify(tickers));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function mockDualMarketQuotes(options: {
  usRows?: Array<{ ticker: string; price: number }>;
  hkRows?: Array<{ ticker: string; price: number }>;
}): void {
  apiMocks.fetchMarketQuotes.mockImplementation(async (market: unknown) => {
    const isHk = market === "hk";
    const rows = (isHk ? options.hkRows : options.usRows) ?? [];
    return {
      market: isHk
        ? { id: "hk", name: "Hong Kong", currency: "HKD" }
        : { id: "us", name: "United States", currency: "USD" },
      scanned_at: 1_766_656_800,
      count: rows.length,
      rows: rows.map((row) => ({
        ticker: row.ticker,
        sectors: [isHk ? "hk_china_tech" : "us_technology"],
        price: row.price,
        change_1d_pct: -0.6,
        change_1w_pct: 1.4,
        volume: 20_000_000,
        error: null,
      })),
    };
  });
}

function openMobileDrawer(): HTMLElement {
  fireEvent.click(
    screen.getByRole("button", { name: /open navigation menu/i }),
  );
  const drawer = document.getElementById("mobile-nav-drawer");
  expect(drawer).not.toBeNull();
  return drawer!;
}

function getMobileAlertRowIds(section: HTMLElement): string[] {
  const rows = section.querySelectorAll<HTMLElement>(
    '[data-testid^="mobile-nav-alert-row-"]',
  );
  return Array.from(rows).map((el) =>
    (el.getAttribute("data-testid") ?? "").replace("mobile-nav-alert-row-", ""),
  );
}

beforeEach(() => {
  mockedPathname = "/";
  vi.useRealTimers();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  clearDisciplineHistory();
  setCommuteReviewedTickers([]);
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  deskAudio.setDeskSoundEnabled(false);
  document.body.style.overflow = "";

  apiMocks.fetchSignalCard.mockReset().mockResolvedValue(null);
  apiMocks.fetchMarketCatalysts.mockReset().mockResolvedValue({
    as_of: "2026-12-25T09:00:00Z",
    items: [],
  });
  apiMocks.fetchMarketQuotes.mockReset();
  mockDualMarketQuotes({});
  apiMocks.fetchWatchlist.mockReset().mockResolvedValue([]);
  apiMocks.addToWatchlist.mockReset().mockResolvedValue(undefined);
  apiMocks.removeFromWatchlist.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeQueryClients) {
    qc.clear();
  }
  activeQueryClients = [];
  clearAllLevelAlerts();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearTradeJournal();
  clearDisciplineHistory();
  setCommuteReviewedTickers([]);
  clearInstantPulseCatalystCache();
  clearInstantPulseQuoteCache();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
});

// ── Block 1: InstantThesisPulseModal Behavioral RTL Tests (8 tests) ──────────

describe("InstantThesisPulseModal solid opaque polish & metadata-stub sanitization", () => {
  it("1. renders solid opaque drawer surface and enforces strictly zero color-mix across the live portal DOM", async () => {
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        companyName="NVIDIA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer.className).toContain("bg-white");
    expect(drawer.className).toContain("dark:bg-[#161e2e]");
    expect(drawer.className).toContain("opacity-100");
    expect(drawer.style.opacity).toBe("1");
    expect(drawer.style.isolation).toBe("isolate");

    const portalRoot = drawer.parentElement as HTMLElement;
    expect(portalRoot).not.toBeNull();
    assertDomSolidAndZeroColorMix(portalRoot);
  });

  it("2. eliminates prefixed **Ticker:** NVDA — ... & **Verdict:** BUY — ... and bare Ticker:** NVDA stubs across synthesis, desk table, clipboard brief & Ask Chat prompt", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    const stubbedCards: SignalCard[] = [
      {
        ...NVDA_CARD,
        id: 21611,
        agent_id: 1,
        conviction: 5,
        one_line: "Ticker:** NVDA",
        key_catalyst:
          "**Verdict:** BUY — CoWoS wafer supply expands 35% into H2 [SOURCE: TSMC].",
        key_risk: "Verdict:** BUY",
      },
      {
        ...NVDA_CARD,
        id: 21612,
        agent_id: 2,
        conviction: 4,
        one_line:
          "**Ticker:** NVDA — Blackwell rack deliveries accelerate hyperscaler datacenter capex demand across Tier-1 cloud accounts [SOURCE: SEC 10-Q].",
        key_catalyst: "Hyperscaler networking attach climbs to record highs.",
        key_risk:
          "**Signal:** BEARISH — Daily close below $182.00 invalidates the breakout thesis [SOURCE: Technical Desk].",
      },
    ];

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        companyName="NVIDIA"
        cards={stubbedCards}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const synthesis = within(drawer).getByTestId("instant-brief-synthesis");

    expect(synthesis.textContent).toContain(
      "Blackwell rack deliveries accelerate hyperscaler datacenter capex demand across Tier-1 cloud accounts.",
    );
    expect(synthesis.textContent).toContain(
      "CoWoS wafer supply expands 35% into H2.",
    );
    expect(synthesis.textContent).toContain(
      "Daily close below $182.00 invalidates the breakout thesis.",
    );
    expect(synthesis.textContent).not.toContain("Ticker:");
    expect(synthesis.textContent).not.toContain("Verdict:");
    expect(synthesis.textContent).not.toContain("Signal:");
    expect(synthesis.textContent).not.toContain("**");
    expect(synthesis.textContent).not.toContain("[SOURCE:");

    const deskTable = within(drawer).getByTestId("instant-brief-desk-table");
    expect(deskTable.textContent).toContain(
      "CoWoS wafer supply expands 35% into H2.",
    );
    expect(deskTable.textContent).toContain(
      "Blackwell rack deliveries accelerate hyperscaler datacenter capex demand across Tier-1 cloud accounts.",
    );
    expect(deskTable.textContent).not.toContain("Ticker:");
    expect(deskTable.textContent).not.toContain("Verdict:");

    // Clipboard 30s brief also emits strictly sanitized prose
    await act(async () => {
      fireEvent.click(within(drawer).getByTestId("instant-brief-copy"));
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedBrief = String(writeText.mock.calls[0]?.[0] ?? "");
    expect(copiedBrief).toContain(
      "Blackwell rack deliveries accelerate hyperscaler datacenter capex demand across Tier-1 cloud accounts.",
    );
    expect(copiedBrief).not.toContain("Ticker:");
    expect(copiedBrief).not.toContain("Verdict:");

    // Pure Ask Chat prompt helper strips both bare and prefixed stubs
    expect(
      buildPulseAskChatPrompt({
        ticker: "NVDA",
        consensusSignal: "BULLISH",
        headline: "Ticker:** NVDA",
      }),
    ).toBe(
      "Challenge the BULLISH thesis on NVDA: what single catalyst validates entry today and what invalidation level kills the setup?",
    );
    expect(
      buildPulseAskChatPrompt({
        ticker: "NVDA",
        consensusSignal: "BULLISH",
        headline:
          "**Ticker:** NVDA — Blackwell rack ramp beats guidance [SOURCE: 10-Q].",
      }),
    ).toContain("Context: Blackwell rack ramp beats guidance.");
  });

  it("3. applies solid brushed-gold Light/Dark active styling on Pin (pulse-pin-btn) and My Note (pulse-note-toggle) with zero color-mix", async () => {
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
    const noteToggle = within(drawer).getByTestId("pulse-note-toggle");

    // Click Pin -> solid brushed-gold active pill
    fireEvent.click(pinBtn);
    expect(isTickerPinned("NVDA")).toBe(true);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    assertHasTokens(pinBtn, BRUSHED_GOLD_TOKENS);

    // Open & save a private note -> Note ✓ switches to solid brushed-gold
    fireEvent.click(noteToggle);
    assertHasTokens(noteToggle, BRUSHED_GOLD_TOKENS);
    fireEvent.change(within(drawer).getByTestId("pulse-note-input"), {
      target: { value: "Respect $182 hard stop" },
    });
    fireEvent.click(within(drawer).getByTestId("pulse-note-save-btn"));
    expect(noteToggle).toHaveTextContent("Note ✓");
    assertHasTokens(noteToggle, BRUSHED_GOLD_TOKENS);

    assertDomSolidAndZeroColorMix(drawer.parentElement as HTMLElement);
  });

  it("4. applies solid emerald border/surface classes on Arm Stop (pulse-arm-stop-btn) and brushed-gold on Arm Alerts (pulse-arm-alerts-btn) with zero color-mix", async () => {
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const armStopBtn = within(drawer).getByTestId("pulse-arm-stop-btn");
    const armAlertsBtn = within(drawer).getByTestId("pulse-arm-alerts-btn");

    // Arm protective stop -> solid emerald state with zero color-mix borderColor
    fireEvent.click(armStopBtn);
    expect(armStopBtn).toHaveAttribute("aria-pressed", "true");
    expect(armStopBtn).toHaveAttribute("data-armed", "true");
    expect(armStopBtn).toHaveTextContent("✓ Stop Armed");
    assertHasTokens(armStopBtn, SOLID_EMERALD_TOKENS);
    expect(armStopBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(armStopBtn.style.color).toBe("var(--al-green-fg)");
    expect(armStopBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    // Arm Alerts reflects armed state with brushed-gold Light/Dark classes and zero color-mix
    expect(armAlertsBtn).toHaveAttribute("data-armed", "true");
    assertHasTokens(armAlertsBtn, BRUSHED_GOLD_TOKENS);
    expect(armAlertsBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    assertDomSolidAndZeroColorMix(drawer.parentElement as HTMLElement);
  });

  it("5. transitions Log Plan (pulse-log-journal-btn) from solid emerald ✓ Logged to solid brushed-gold In Journal with zero color-mix", async () => {
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        cards={[NVDA_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const logBtn = within(drawer).getByTestId("pulse-log-journal-btn");
    expect(logBtn).toHaveTextContent("Log Plan");

    vi.useFakeTimers();
    fireEvent.click(logBtn);

    // Solid emerald confirmation state (zero color-mix border)
    expect(logBtn).toHaveAttribute("data-logged", "true");
    expect(logBtn).toHaveTextContent("✓ Logged");
    assertHasTokens(logBtn, SOLID_EMERALD_TOKENS);
    expect(logBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(logBtn.style.color).toBe("var(--al-green-fg)");
    expect(logBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);
    expect(readTradeJournal()).toHaveLength(1);

    // After 2.5s transitions to solid brushed-gold In Journal (zero color-mix border)
    act(() => {
      vi.advanceTimersByTime(2600);
    });
    expect(logBtn).toHaveAttribute("data-logged", "false");
    expect(logBtn).toHaveAttribute("data-in-journal", "true");
    expect(logBtn).toHaveTextContent("In Journal");
    assertHasTokens(logBtn, BRUSHED_GOLD_TOKENS);
    expect(logBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    assertDomSolidAndZeroColorMix(drawer.parentElement as HTMLElement);
  });

  it("6. combines solid brushed-gold Hide $ privacy mask with sanitized Ask Chat (C) dispatch without leaking personal holdings", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 250,
      avgCost: 162.5,
      currency: "USD",
    });

    const onClose = vi.fn();
    const dispatched: PulseChatEventDetail[] = [];
    const onChat = (e: Event) => {
      dispatched.push((e as CustomEvent<PulseChatEventDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);

    try {
      renderWithQuery(
        <InstantThesisPulseModal
          ticker="NVDA"
          cards={[
            {
              ...NVDA_CARD,
              one_line:
                "**Ticker:** NVDA — Blackwell rack shipments accelerate [SOURCE: SEC 10-Q].",
            },
          ]}
          onClose={onClose}
        />,
      );

      const drawer = await screen.findByTestId("instant-brief-drawer");
      const privacyBtn = within(drawer).getByTestId("pulse-privacy-toggle-btn");
      const inBookPill = within(drawer).getByTestId("pulse-in-book-pill");

      fireEvent.click(privacyBtn);
      expect(privacyBtn).toHaveTextContent("Show $");
      assertHasTokens(privacyBtn, BRUSHED_GOLD_TOKENS);
      expect(inBookPill).toHaveTextContent("In Book · ••••");
      expect(inBookPill.textContent).not.toContain("250");
      expect(inBookPill.getAttribute("title") ?? "").not.toContain("162.50");

      assertDomSolidAndZeroColorMix(drawer.parentElement as HTMLElement);

      // Click Ask Chat -> dispatches sanitized prompt without Ticker: stub or portfolio shares
      fireEvent.click(within(drawer).getByTestId("pulse-ask-chat-btn"));
      expect(dispatched).toHaveLength(1);
      expect(dispatched[0]?.ticker).toBe("NVDA");
      expect(dispatched[0]?.prompt).toContain(
        "Context: Blackwell rack shipments accelerate.",
      );
      expect(dispatched[0]?.prompt).not.toContain("Ticker:");
      expect(dispatched[0]?.prompt).not.toContain("250");
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, onChat);
    }
  });

  it("7. delivers full HKEX 0700.HK parity with bilingual stub stripping, HK$ board-lot ticket, solid emerald Arm Stop & Log Plan, and zero color-mix", async () => {
    renderWithQuery(
      <InstantThesisPulseModal
        ticker="0700.HK"
        companyName="Tencent Holdings"
        cards={[HK_CARD]}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    const synthesis = within(drawer).getByTestId("instant-brief-synthesis");

    // Bilingual CJK thesis & catalyst preserved with **Symbol:** 0700.HK & **Verdict:** BUY stripped
    expect(synthesis.textContent).toContain(
      "微信視頻號AI廣告轉化率提升，推動毛利率穩步擴張。",
    );
    expect(synthesis.textContent).toContain(
      "小商店GMV與雲端AI推理需求同步提速。",
    );
    expect(synthesis.textContent).not.toContain("Symbol:");
    expect(synthesis.textContent).not.toContain("Verdict:");
    expect(synthesis.textContent).not.toContain("[SOURCE:");

    // HK$ levels & 100-share board-lot minimum ticket
    expect(within(drawer).getByTestId("pulse-min-ticket-pill")).toHaveTextContent(
      "HK$34,100",
    );

    // Arm Stop & Log Plan in solid emerald with zero color-mix
    const armStopBtn = within(drawer).getByTestId("pulse-arm-stop-btn");
    fireEvent.click(armStopBtn);
    assertHasTokens(armStopBtn, SOLID_EMERALD_TOKENS);

    vi.useFakeTimers();
    const logBtn = within(drawer).getByTestId("pulse-log-journal-btn");
    fireEvent.click(logBtn);
    assertHasTokens(logBtn, SOLID_EMERALD_TOKENS);
    expect(readTradeJournal()[0]).toMatchObject({
      ticker: "0700.HK",
      currencyPrefix: "HK$",
      lotSize: 100,
    });

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    assertHasTokens(logBtn, BRUSHED_GOLD_TOKENS);
    assertDomSolidAndZeroColorMix(drawer.parentElement as HTMLElement);
  });

  it("8. enforces 390×844 mobile wrapping safety, zero nested interactives, and full live DOM hygiene across InstantThesisPulseModal", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 100,
      avgCost: 170,
      currency: "USD",
    });

    renderWithQuery(
      <InstantThesisPulseModal
        ticker="NVDA"
        companyName="NVIDIA"
        cards={[NVDA_CARD, HK_CARD]}
        tickerQueue={["NVDA", "0700.HK"]}
        reviewedTickers={new Set()}
        onToggleReviewed={vi.fn()}
        onNavigateTicker={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const drawer = await screen.findByTestId("instant-brief-drawer");
    expect(drawer.className).toContain("max-w-full");
    expect(drawer.className).toContain("overflow-x-hidden");

    const pinBtn = within(drawer).getByTestId("pulse-pin-btn");
    const askBtn = within(drawer).getByTestId("pulse-ask-chat-btn");
    const headerRow = pinBtn.parentElement as HTMLElement;
    const footerRow = askBtn.parentElement as HTMLElement;

    expect(headerRow.className).toContain("min-w-0");
    expect(headerRow.className).toContain("flex-wrap");
    expect(footerRow.className).toContain("min-w-0");
    expect(footerRow.className).toContain("max-w-full");
    expect(footerRow.className).toContain("flex-wrap");

    // Activate states so every conditional branch is verified in live DOM
    fireEvent.click(pinBtn);
    fireEvent.click(within(drawer).getByTestId("pulse-privacy-toggle-btn"));
    fireEvent.click(within(drawer).getByTestId("pulse-arm-stop-btn"));
    fireEvent.click(within(drawer).getByTestId("pulse-log-journal-btn"));

    const portalRoot = drawer.parentElement as HTMLElement;
    assertDomSolidAndZeroColorMix(portalRoot);
    assertZeroNestedInteractives(portalRoot);
  });
});

// ── Block 2: MobileNav Behavioral RTL Tests (8 tests) ────────────────────────

describe("MobileNav solid opaque polish, brushed-gold active states & commuter alerts", () => {
  it("9. renders solid opaque drawer, brushed-gold active route links (primary & workspace tools), solid portfolio/alerts badges, and zero color-mix in DOM", () => {
    mockedPathname = "/portfolio";
    upsertPortfolioHolding({ ticker: "NVDA", shares: 25, avgCost: 150 });
    upsertPortfolioHolding({ ticker: "0700.HK", shares: 200, avgCost: 340 });
    window.localStorage.setItem(
      PORTFOLIO_HOLDINGS_STORAGE_KEY,
      JSON.stringify([
        { ticker: "NVDA", shares: 25 },
        { ticker: "0700.HK", shares: 200 },
      ]),
    );
    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 190,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 196,
    });

    const view = render(<MobileNav />);
    act(() => {
      window.dispatchEvent(new Event(PORTFOLIO_HOLDINGS_CHANGE_EVENT));
    });

    // Trigger badge uses crisp solid brushed-gold with zero color-mix
    const triggerBadge = screen.getByTestId("mobile-nav-alerts-badge");
    expect(triggerBadge).toHaveTextContent("1");
    assertHasTokens(triggerBadge, BRUSHED_GOLD_TOKENS);
    expect(triggerBadge.getAttribute("style") ?? "").toBe("");

    const drawer = openMobileDrawer();
    expect(drawer.className).toContain("bg-white");
    expect(drawer.className).toContain("dark:bg-[#161e2e]");

    // Active primary destination link (/portfolio) uses solid brushed-gold + min-w-0 max-w-full
    const activePrimary = drawer.querySelector<HTMLElement>(
      'a[aria-current="page"]',
    );
    expect(activePrimary).not.toBeNull();
    expect(activePrimary).toHaveAttribute("href", "/portfolio");
    assertHasTokens(activePrimary!, BRUSHED_GOLD_TOKENS);
    expect(activePrimary!.className).toContain("min-w-0");
    expect(activePrimary!.className).toContain("max-w-full");

    // Solid brushed-gold portfolio count badge with zero inline color-mix
    const portfolioCountBadge = within(drawer).getByTestId(
      "mobile-nav-portfolio-count",
    );
    expect(portfolioCountBadge).toHaveTextContent("2");
    assertHasTokens(portfolioCountBadge, BRUSHED_GOLD_TOKENS);
    expect(portfolioCountBadge.getAttribute("style") ?? "").toBe("");

    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );

    // Switch route to workspace tool /agents -> tool link renders brushed-gold active state
    fireEvent.keyDown(document, { key: "Escape" });
    mockedPathname = "/agents";
    view.rerender(<MobileNav />);
    const drawer2 = openMobileDrawer();
    const activeTool = drawer2.querySelector<HTMLElement>(
      'a[aria-current="page"]',
    );
    expect(activeTool).not.toBeNull();
    expect(activeTool).toHaveAttribute("href", "/agents");
    assertHasTokens(activeTool!, BRUSHED_GOLD_TOKENS);
    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );
  });

  it("10. renders Desk Audio Cues On badge in solid brushed-gold and Price Alerts summary badge across 0 armed, armed gold & triggered solid amber with zero color-mix", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 185 }],
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();

    // 1. Toggle Desk Audio Cues On -> solid brushed-gold status badge
    const soundBtn = within(drawer).getByTestId("mobile-nav-sound-toggle");
    fireEvent.click(soundBtn);
    expect(soundBtn).toHaveAttribute("aria-pressed", "true");
    const onPill = within(soundBtn).getByText("On");
    assertHasTokens(onPill, BRUSHED_GOLD_TOKENS);
    expect(onPill.getAttribute("style") ?? "").toBe("");

    // 2. Price Alerts summary pill transitions: 0 armed (neutral) -> armed (brushed-gold) -> triggered (solid amber)
    const summaryCount = within(drawer).getByTestId(
      "mobile-nav-alerts-summary-count",
    );
    expect(summaryCount).toHaveTextContent("0 armed");
    expect(summaryCount.getAttribute("style") ?? "").toBe("");

    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:target",
        ticker: "NVDA",
        kind: "target",
        label: "Base Target",
        price: 230,
        direction: "above",
        currencyPrefix: "$",
        armedSpot: 196,
      });
    });

    await waitFor(() => {
      expect(summaryCount).toHaveTextContent("1 armed");
    });
    assertHasTokens(summaryCount, BRUSHED_GOLD_TOKENS);
    expect(summaryCount.getAttribute("style") ?? "").toBe("");

    act(() => {
      upsertSingleLevelAlert({
        id: "NVDA:entry",
        ticker: "NVDA",
        kind: "entry",
        label: "Limit Entry",
        price: 190,
        direction: "below",
        currencyPrefix: "$",
        armedSpot: 196,
      });
    });

    await waitFor(() => {
      expect(summaryCount).toHaveTextContent("2 armed · 1 triggered");
    });
    assertHasTokens(summaryCount, [
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    ]);
    expect(summaryCount.getAttribute("style") ?? "").toBe("");

    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );
  });

  it("11. renders Streak (4d) and Triaged (2) workspace pills alongside Book, Pinned, Notes in solid brushed-gold and closes cleanly on tap", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    upsertPortfolioHolding({ ticker: "NVDA", shares: 10, avgCost: 140 });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Blackwell margin floor");
    seedSampleDisciplineHistory();
    setCommuteReviewedTickers(["NVDA", "0700.HK"]);

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const pillsRow = within(drawer).getByTestId("mobile-nav-personal-pills");

    const streakPill = within(pillsRow).getByTestId("mobile-nav-pill-streak");
    const triagedPill = within(pillsRow).getByTestId("mobile-nav-pill-triaged");

    expect(streakPill).toHaveTextContent("Streak (4d)");
    expect(streakPill).toHaveAttribute("href", "/profile#discipline-heatmap");
    expect(triagedPill).toHaveTextContent("Triaged (2)");
    expect(triagedPill).toHaveAttribute("href", "/");
    expect(triagedPill.textContent).not.toContain("✓");

    for (const pill of [
      within(pillsRow).getByTestId("mobile-nav-pill-portfolio"),
      within(pillsRow).getByTestId("mobile-nav-pill-pinned"),
      within(pillsRow).getByTestId("mobile-nav-pill-notes"),
      streakPill,
      triagedPill,
    ]) {
      expect(pill.className).toContain("bg-[#fef9eb]");
      expect(pill.className).toContain("dark:bg-[#241d0c]");
      expect(pill.className).toContain("text-[#7c5a00]");
      expect(pill.className).toContain("dark:text-[#f5d57a]");
    }

    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );

    fireEvent.click(streakPill);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(document.getElementById("mobile-nav-drawer")).toBeNull();
  });

  it("12. switches dual-market All / HKEX / US alert filter pills with solid brushed-gold active state and zero color-mix", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 200 }],
      hkRows: [{ ticker: "0700.HK", price: 520 }],
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Core HK Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      expect(
        within(section).getByTestId("mobile-nav-alerts-market-filter"),
      ).toBeInTheDocument();
    });

    const allChip = within(section).getByTestId("mobile-nav-alerts-market-all");
    const hkChip = within(section).getByTestId("mobile-nav-alerts-market-hk");
    const usChip = within(section).getByTestId("mobile-nav-alerts-market-us");

    assertHasTokens(allChip, BRUSHED_GOLD_TOKENS);

    fireEvent.click(hkChip);
    assertHasTokens(hkChip, BRUSHED_GOLD_TOKENS);
    expect(getMobileAlertRowIds(section)).toEqual(["0700.HK:entry"]);

    fireEvent.click(usChip);
    assertHasTokens(usChip, BRUSHED_GOLD_TOKENS);
    expect(getMobileAlertRowIds(section)).toHaveLength(3);

    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );
  });

  it("13. supports HKEX shorthand search 700 → 0700.HK, brushed-gold Nearest ↔ A–Z sort toggle, and dashed empty-search recovery", async () => {
    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 193 },
        { ticker: "AAPL", price: 203 },
      ],
      hkRows: [{ ticker: "0700.HK", price: 505 }],
    });

    upsertSingleLevelAlert({
      id: "NVDA:entry",
      ticker: "NVDA",
      kind: "entry",
      label: "Limit Entry",
      price: 195,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "Pullback Watch",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 205,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Core HK Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(getMobileAlertRowIds(section)).toHaveLength(3);
    });

    // Sort A–Z -> brushed-gold active state + canonical order
    const sortToggle = within(section).getByTestId(
      "mobile-nav-alerts-sort-toggle",
    );
    fireEvent.click(sortToggle);
    expect(sortToggle).toHaveTextContent("A–Z");
    assertHasTokens(sortToggle, BRUSHED_GOLD_TOKENS);
    expect(getMobileAlertRowIds(section)).toEqual([
      "0700.HK:entry",
      "AAPL:entry",
      "NVDA:entry",
    ]);

    // HKEX shorthand "700" resolves cleanly to 0700.HK
    const searchInput = within(section).getByTestId("mobile-nav-alerts-search");
    fireEvent.change(searchInput, { target: { value: "700" } });
    expect(getMobileAlertRowIds(section)).toEqual(["0700.HK:entry"]);

    // No-match empty state renders solid brushed-gold Clear search button
    fireEvent.change(searchInput, { target: { value: "TSLA" } });
    const clearSearchBtn = within(section).getByTestId(
      "mobile-nav-alerts-clear-search",
    );
    assertHasTokens(clearSearchBtn, BRUSHED_GOLD_TOKENS);
    fireEvent.click(clearSearchBtn);
    expect(getMobileAlertRowIds(section)).toHaveLength(3);

    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );
  });

  it("14. renders solid emerald Copy confirmation and solid status badges (emerald entry, rose stop, amber near, slate watching) with zero color-mix in DOM", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    mockDualMarketQuotes({
      usRows: [
        { ticker: "NVDA", price: 189 }, // entry 195 triggered (emerald), stop 190 triggered (rose), target 220 watching (slate)
        { ticker: "AAPL", price: 202 }, // entry 200 approaching (amber)
      ],
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "AAPL:entry",
      ticker: "AAPL",
      kind: "entry",
      label: "Limit Entry",
      price: 200,
      direction: "below",
      currencyPrefix: "$",
      armedSpot: 206,
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");

    await waitFor(() => {
      expect(
        within(
          within(section).getByTestId("mobile-nav-alert-row-NVDA:entry"),
        ).getByText("Triggered"),
      ).toBeInTheDocument();
    });

    const entryBadge = within(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:entry"),
    ).getByText("Triggered");
    const stopBadge = within(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:stop"),
    ).getByText("Triggered");
    const nearBadge = within(
      within(section).getByTestId("mobile-nav-alert-row-AAPL:entry"),
    ).getByText("≤2% Near");
    const watchBadge = within(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:target"),
    ).getByText("Watching");

    assertHasTokens(entryBadge, SOLID_EMERALD_TOKENS);
    assertHasTokens(stopBadge, [
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    ]);
    assertHasTokens(nearBadge, [
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    ]);
    expect(watchBadge.className).toContain("bg-[var(--al-gray-bg)]");

    // Click Copy -> solid emerald confirmation with zero color-mix borderColor
    const copyBtn = within(section).getByTestId("mobile-nav-alerts-copy-btn");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copyBtn).toHaveTextContent("✓ Copied");
    });
    assertHasTokens(copyBtn, SOLID_EMERALD_TOKENS);
    expect(copyBtn.style.backgroundColor).toBe("var(--al-green-bg)");
    expect(copyBtn.style.color).toBe("var(--al-green-fg)");
    expect(copyBtn.getAttribute("style") ?? "").not.toMatch(COLOR_MIX_RE);

    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );
  });

  it("15. clears triggered alerts while preserving active resting levels and flips summary badge from solid amber back to solid brushed-gold", async () => {
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 193 }], // entry 195 triggered, stop 185 watching, target 225 watching
    });

    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 185,
      targetPrice: 225,
      armedSpot: 200,
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");
    const summaryCount = within(drawer).getByTestId(
      "mobile-nav-alerts-summary-count",
    );

    await waitFor(() => {
      expect(summaryCount).toHaveTextContent("3 armed · 1 triggered");
    });
    expect(summaryCount.className).toContain("border-amber-300");

    await act(async () => {
      fireEvent.click(
        within(section).getByTestId("mobile-nav-alerts-clear-triggered-btn"),
      );
      await Promise.resolve();
    });

    expect(summaryCount).toHaveTextContent("2 armed");
    assertHasTokens(summaryCount, BRUSHED_GOLD_TOKENS);
    expect(screen.getByTestId("mobile-nav-alerts-badge")).toHaveTextContent(
      "2",
    );
    expect(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:stop"),
    ).toBeInTheDocument();
    expect(
      within(section).getByTestId("mobile-nav-alert-row-NVDA:target"),
    ).toBeInTheDocument();

    assertDomSolidAndZeroColorMix(
      screen.getByRole("dialog", { name: "Navigation" }),
    );
  });

  it("16. enforces 390×844 mobile wrap safety, solid zero-blur backdrop, zero nested interactives, and full live dialog hygiene on MobileNav", async () => {
    upsertPortfolioHolding({ ticker: "NVDA", shares: 15, avgCost: 145 });
    togglePinnedTicker("0700.HK");
    saveTickerNote("NVDA", "Hold core position");
    seedSampleDisciplineHistory();
    setCommuteReviewedTickers(["NVDA", "0700.HK"]);
    mockDualMarketQuotes({
      usRows: [{ ticker: "NVDA", price: 193 }],
      hkRows: [{ ticker: "0700.HK", price: 505 }],
    });
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 195,
      stopPrice: 190,
      targetPrice: 220,
      armedSpot: 200,
    });
    upsertSingleLevelAlert({
      id: "0700.HK:entry",
      ticker: "0700.HK",
      kind: "entry",
      label: "Core HK Entry",
      price: 510,
      direction: "below",
      currencyPrefix: "HK$",
      armedSpot: 520,
    });

    render(<MobileNav />);
    const drawer = openMobileDrawer();
    const section = within(drawer).getByTestId("mobile-nav-alerts-section");
    await waitFor(() => {
      expect(getMobileAlertRowIds(section)).toHaveLength(4);
    });

    expect(drawer.className).toContain("overflow-x-hidden");
    expect(
      within(drawer).getByTestId("mobile-nav-personal-pills").className,
    ).toContain("flex-wrap");
    expect(
      within(section).getByTestId("mobile-nav-alerts-market-filter").className,
    ).toContain("min-w-0");
    expect(
      within(section).getByTestId("mobile-nav-alerts-search-sort").className,
    ).toContain("max-w-full");

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    assertDomSolidAndZeroColorMix(dialog);
    assertZeroNestedInteractives(dialog);
  });
});

// ── Block 3: Static Source Hygiene Guards on BOTH Components (4 tests) ───────

describe("Static source hygiene guards on InstantThesisPulseModal.tsx & MobileNav.tsx", () => {
  it("17. enforces strictly ZERO color-mix( occurrences across both InstantThesisPulseModal.tsx and MobileNav.tsx", () => {
    expect(scanFiles(TARGET_PATHS, COLOR_MIX_RE)).toEqual([]);
  });

  it("18. enforces strictly ZERO .al-glass, ZERO backdrop-blur, ZERO /10 /15 /20 opacity utilities, and ZERO dark:bg-*-950/ across both components", () => {
    expect(scanFiles(TARGET_PATHS, AL_GLASS_RE)).toEqual([]);
    expect(scanFiles(TARGET_PATHS, BACKDROP_BLUR_RE)).toEqual([]);
    expect(scanFiles(TARGET_PATHS, TRANSLUCENT_SLASH_RE)).toEqual([]);
    expect(scanFiles(TARGET_PATHS, DARK_950_TRANSLUCENT_RE)).toEqual([]);
  });

  it("19. verifies sanitizeThesisPreview wiring in InstantThesisPulseModal.tsx and solid Light/Dark editorial tokens in both components", () => {
    const pulseSrc = stripTsxCommentsPreserveLines(
      fs.readFileSync(PULSE_MODAL_PATH, "utf8"),
    );
    const mobileSrc = stripTsxCommentsPreserveLines(
      fs.readFileSync(MOBILE_NAV_PATH, "utf8"),
    );

    expect(pulseSrc).toMatch(
      /import\s*\{[^}]*\bsanitizeThesisPreview\b[^}]*\}\s*from\s*["']@\/lib\/citations["']/,
    );
    expect(pulseSrc).toContain("sanitizeThesisPreview(");

    for (const [label, src] of [
      ["InstantThesisPulseModal.tsx", pulseSrc],
      ["MobileNav.tsx", mobileSrc],
    ] as const) {
      for (const token of [
        ...BRUSHED_GOLD_TOKENS,
        ...SOLID_EMERALD_TOKENS,
      ]) {
        expect(src, `${label} must include solid token ${token}`).toContain(
          token,
        );
      }
    }

    expect(mobileSrc).toContain("border-amber-300");
    expect(mobileSrc).toContain("dark:border-amber-800");
  });

  it("20. enforces strictly ZERO private host paths and ZERO duplicate checkmarks across both components", () => {
    for (const filePath of TARGET_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} must not leak Windows user path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} must not leak macOS user path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} must not leak Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} must not leak private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} must not contain duplicate checkmarks`).not.toContain(
        DOUBLE_CHECK,
      );
    }
  });
});
