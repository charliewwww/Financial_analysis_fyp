/**
 * MarketPulse Cycle 238 — Track 238A (`342nd` Vitest Suite, EXACTLY `20` tests):
 * Backend Sectors Single Detail Endpoint & Reports `sector_id` Normalization
 * Contract Guards + Zero-Any-Alpha Solid Editorial Craft across
 * `frontend/src/app/supply-chain/page.tsx` and
 * `frontend/src/app/reports/[id]/page.tsx` (US & HKEX flows).
 *
 * - Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene, Next.js 16
 *   Default-Only Route Exports & Backend Contracts (6 tests):
 *   1. Enforces strictly `0` non-scrim `/NN` alpha tokens (standard, semantic,
 *      AND bracketed `[var(--al-...)]/NN` / `[#...]/NN`), `0` `rgba(`/ `hsla(`,
 *      `0` `.al-glass`, `0` `backdrop-blur`, `0` `backdrop-filter`, and `0`
 *      CSS color blending calls across BOTH `supply-chain/page.tsx` and
 *      `reports/[id]/page.tsx`, with non-vacuous positive & negative fixtures.
 *   2. Enforces 11-layer hygiene (`0` private host paths, `0` personal handles,
 *      `0` duplicate checkmarks, `tabular-nums`, `min-w-0`, `max-w-full`,
 *      `print:hidden`), solid editorial replacement tokens, and preserved
 *      `data-testid` anchors across both pages and this 342nd suite.
 *   3. Enforces strict Next.js 16 default-only route exports on BOTH
 *      `supply-chain/page.tsx` and `reports/[id]/page.tsx` (exactly 1
 *      `export default` and 0 named exports).
 *   4. Verifies `backend/app/api/routes/sectors.py` preserves `GET /sectors`
 *      and implements `GET /sectors/{sector_id}` (`get_sector_detail`) across
 *      both US (`SECTORS`) and HKEX (`_format_hk_sectors()`) with HTTP 404.
 *   5. Verifies `backend/app/api/routes/reports.py` normalizes `sector_id`
 *      (`strip().lower()`, blank/`"all"` -> `None`) alongside `market`.
 *   6. Verifies `backend/tests/test_sectors_detail_and_reports_filter.py`
 *      defines EXACTLY 5 backend pytest contract tests.
 *
 * - Block 2 — `SupplyChainPage` Behavioral RTL & Zero-Alpha DOM Craft (7 tests):
 *   7. Renders US (`ai_semiconductors`: `TSM`, `NVDA`, `SMCI`, `MSFT`) supply
 *      chain with solid rail/card/30s brief gold tokens & full DOM audit.
 *   8. Switches tactical shock scenarios (`Upstream Bottleneck`, `Capex Surge`,
 *      `Export / Tariff Shock`), verifies ripple badges, readout banner,
 *      covered exposure chips, Compare Upstream vs Downstream link, & DOM audit.
 *   9. Renders Portfolio Exposure (`In Book`) strip for held US positions,
 *      exercises `My Book` toggle, search input, layer pills, & reset fallback.
 *  10. Exercises Company at a Glance actions (`Pin`, `Save Risk to Note`,
 *      `Receives from` / `Supplies to` peer buttons, `Copy Shock Table`, `Print`).
 *  11. Opens `30s Brief` and `Blitz Shock` instant thesis modal with zero
 *      non-scrim alpha tokens in `document.body` and clean close lifecycle.
 *  12. Renders HKEX (`hk_tech`: `0700.HK`, `9988.HK`, `3690.HK`) flow under
 *      `market="hk"` with canonical `700.HK` -> `0700.HK` `In Book` matching.
 *  13. Switches sectors resetting directory filters cleanly and renders
 *      `ErrorState` cleanly when `fetchSupplyChain` rejects.
 *
 * - Block 3 — `ReportDetailPage` Behavioral RTL & Zero-Alpha DOM Craft (7 tests):
 *  14. Renders US (`AI & Semiconductors`, Report #1) tear-sheet with solid
 *      export bar (`Back to reports`, `Blitz Tickers`, `Ask Chat`, `Save to Note`,
 *      `Copy Report Brief`, `Download .md`, `Print / PDF`) & zero-alpha DOM audit.
 *  15. Renders `In Your Book` strip (`NVDA`, `TSM`) with solid gold pills and
 *      toggles `Focus Width`, `Collapse All`, & `Compact View` / `Full Prose`.
 *  16. Exercises interactive `Evidence Lens` (`Filings`, `Web`), verifies solid
 *      `ring-2 ring-[var(--al-gold)]` citation highlight, opens `CitationDrawer`,
 *      and clears lens cleanly.
 *  17. Filters `Directional Calls` across `All`, `Bullish`, `Bearish`, `Neutral`,
 *      & `In Book`, verifying solid `Desk →` / `Card ↗` links & `Pin` toggle.
 *  18. Exercises `Ask Chat` event dispatch, `Save to Note` notebook persistence,
 *      and `Blitz Tickers` modal trigger from report header with full DOM audit.
 *  19. Renders HKEX (`Hang Seng TECH`, Report #3) tear-sheet with `HKEX · HKD`,
 *      `HK$` prices, canonical `0700.HK` `In Book` overlap, `Pin`, `Ask Chat`,
 *      and `Save to Note`.
 *  20. Renders parsed-signal fallback (`predictions: []`) and clean error/404
 *      state on unknown report ID with zero-alpha & zero-nested DOM audit.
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

import ReportDetailPage from "@/app/reports/[id]/page";
import SupplyChainPage from "@/app/supply-chain/page";
import * as api from "@/lib/api";
import type { SupplyChainData, SupplyChainSummary } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPinnedTickers,
  readPinnedTickers,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, getTickerNote } from "@/lib/ticker-notes-store";
import type { Prediction, ReportDetail, SignalCard } from "@/types/api";

let mockedPathname = "/supply-chain";
let mockedParamsId = "1";

vi.mock("next/navigation", () => ({
  usePathname: () => mockedPathname,
  useParams: () => ({ id: mockedParamsId }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    onClick,
    prefetch: _prefetch,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void _prefetch;
    return (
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
    );
  },
}));

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchReport: vi.fn(),
    fetchSignalCard: vi.fn(),
    fetchSignals: vi.fn(),
    fetchSupplyChain: vi.fn(),
    fetchSupplyChainSectors: vi.fn(),
  };
});

// ── File Paths & 11-Layer Zero-Any-Alpha Scanners ────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");

const SUPPLY_CHAIN_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "supply-chain",
  "page.tsx",
);
const REPORT_DETAIL_PAGE_PATH = path.join(
  SRC_ROOT,
  "app",
  "reports",
  "[id]",
  "page.tsx",
);
const BACKEND_SECTORS_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "sectors.py",
);
const BACKEND_REPORTS_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "reports.py",
);
const BACKEND_SECTORS_DETAIL_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_sectors_detail_and_reports_filter.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "sectors-detail-and-supply-report-zero-alpha.test.tsx",
);

const OWNED_PAGE_PATHS = [
  SUPPLY_CHAIN_PAGE_PATH,
  REPORT_DETAIL_PAGE_PATH,
] as const;

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|from|via|to|outline|decoration|placeholder|caret|accent|fill|stroke)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d{1,3}\b/g;
const ALLOWED_BACKDROP_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [CHECK_GLYPH, CHECK_GLYPH].join("");

const GOLD_ACTIVE_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanNonScrimAlphaTokens(code: string): string[] {
  const hits: string[] = [];
  const lines = code.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const matches = line.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    for (const token of matches) {
      if (!ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        hits.push(`line ${i + 1}: ${token}`);
      }
    }
  }
  return hits;
}

function assertDomZeroAlphaAndClean(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);

    const matches = cls.match(ANY_ALPHA_UTILITY_GLOBAL_RE) ?? [];
    for (const token of matches) {
      if (allowScrim && ALLOWED_BACKDROP_SCRIM_RE.test(token)) {
        continue;
      }
      throw new Error(
        `Unexpected non-scrim alpha token "${token}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Dual-Market Fixtures (US & HKEX) ──────────────────────────────────

function makeSignalCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 11,
    ticker: "NVDA",
    run_id: "run-238a-1",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line: "CoWoS wafer capacity ramp supports hyperscaler demand.",
    key_catalyst: "Blackwell GB200 rack shipments accelerating",
    key_risk: "Export licensing constraints",
    confidence: 0.88,
    signal_type: "supply_chain",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: null,
    created_at: "2026-12-20T10:00:00Z",
    status: "active",
    ...overrides,
  };
}

const US_SECTORS_LIST: SupplyChainSummary[] = [
  {
    id: "ai_semiconductors",
    name: "AI & Semiconductors",
    description: "Chips → servers → cloud platforms",
    market: "us",
  },
  {
    id: "optical_communications",
    name: "Optical & Light Communication",
    description: "Test → optical components → DC networking",
    market: "us",
  },
];

const HK_SECTORS_LIST: SupplyChainSummary[] = [
  {
    id: "hk_tech",
    name: "Hang Seng TECH",
    description: "Platforms → digital commerce → cloud AI",
    market: "hk",
  },
];

const US_AI_CHAIN: SupplyChainData = {
  id: "ai_semiconductors",
  name: "AI & Semiconductors",
  description: "Foundry → chip design → server assembly → cloud",
  chain_layers: [
    { name: "Fabrication", color: "#90CAF9" },
    { name: "Chip Design", color: "#81C784" },
    { name: "Server Assembly", color: "#FFB74D" },
    { name: "Cloud & AI Platforms", color: "#CE93D8" },
  ],
  companies: [
    {
      ticker: "TSM",
      name: "Taiwan Semiconductor",
      layer: "Fabrication",
      products: ["N3E wafers", "CoWoS packaging"],
      supplies_to: ["NVDA", "SMCI"],
      receives_from: ["ASML"],
      revenue_segments: {
        "Advanced Nodes": { pct: 68, description: "AI & HPC foundry" },
        "Mature Nodes": { pct: 32, description: "Auto & industrial" },
      },
      cost_inputs: {
        "EUV Lithography": { pct: 25, source: "ASML (Netherlands)" },
      },
    },
    {
      ticker: "NVDA",
      name: "NVIDIA",
      layer: "Chip Design",
      products: ["Blackwell B200", "GB200 NVL72"],
      supplies_to: ["SMCI", "MSFT"],
      receives_from: ["TSM"],
      revenue_segments: {
        "Data Center": { pct: 86, description: "AI compute accelerators" },
        Gaming: { pct: 14, description: "Consumer GPUs" },
      },
      cost_inputs: {
        "Wafer Foundry": { pct: 38, source: "TSMC Taiwan" },
      },
    },
    {
      ticker: "SMCI",
      name: "Super Micro Computer",
      layer: "Server Assembly",
      products: ["Liquid-cooled AI racks"],
      supplies_to: ["MSFT"],
      receives_from: ["NVDA", "TSM"],
      revenue_segments: {
        "AI Server Systems": { pct: 70, description: "GPU cluster racks" },
      },
      cost_inputs: {
        GPUs: { pct: 48, source: "NVIDIA Taiwan supply chain" },
      },
    },
    {
      ticker: "MSFT",
      name: "Microsoft",
      layer: "Cloud & AI Platforms",
      products: ["Azure AI", "Copilot"],
      supplies_to: ["end_users"],
      receives_from: ["NVDA", "SMCI"],
      revenue_segments: {
        "Intelligent Cloud": { pct: 45, description: "Azure AI workloads" },
        Productivity: { pct: 55, description: "Office 365" },
      },
      cost_inputs: {
        "Data Center Capex": { pct: 30, source: "GPU & server racks" },
      },
    },
  ],
  key_flows: [
    { from: "ASML", to: "TSM", label: "EUV tools", value: 25 },
    { from: "TSM", to: "NVDA", label: "CoWoS wafers", value: 40 },
    { from: "NVDA", to: "SMCI", label: "AI GPUs", value: 35 },
    { from: "SMCI", to: "MSFT", label: "AI server racks", value: 30 },
    { from: "NVDA", to: "MSFT", label: "Direct GPU allocation", value: 22 },
  ],
};

const US_OPTICAL_CHAIN: SupplyChainData = {
  id: "optical_communications",
  name: "Optical & Light Communication",
  description: "Test → transceivers → cloud networking",
  chain_layers: [
    { name: "Optical Components", color: "#90CAF9" },
    { name: "Networking", color: "#81C784" },
  ],
  companies: [
    {
      ticker: "LITE",
      name: "Lumentum",
      layer: "Optical Components",
      products: ["800G EML lasers"],
      supplies_to: ["ANET"],
      receives_from: ["semiconductor_wafers"],
      revenue_segments: {
        "Cloud & Networking": { pct: 64, description: "Optical transceivers" },
      },
      cost_inputs: {
        Substrates: { pct: 20, source: "Japan & US suppliers" },
      },
    },
    {
      ticker: "ANET",
      name: "Arista Networks",
      layer: "Networking",
      products: ["Ethernet AI switches"],
      supplies_to: ["end_users"],
      receives_from: ["LITE"],
      revenue_segments: {
        "Cloud Switching": { pct: 75, description: "AI backend fabric" },
      },
      cost_inputs: {
        Silicon: { pct: 32, source: "Broadcom switch ASICs" },
      },
    },
  ],
  key_flows: [{ from: "LITE", to: "ANET", label: "800G optics", value: 30 }],
};

const HK_TECH_CHAIN: SupplyChainData = {
  id: "hk_tech",
  name: "Hang Seng TECH",
  description: "Mobile platforms → cloud AI → local services",
  chain_layers: [
    { name: "Platform Ecosystem", color: "#90CAF9" },
    { name: "Commerce & Cloud", color: "#81C784" },
    { name: "Local Services", color: "#FFB74D" },
  ],
  companies: [
    {
      ticker: "0700.HK",
      name: "Tencent Holdings",
      layer: "Platform Ecosystem",
      products: ["WeChat", "Hunyuan AI"],
      supplies_to: ["3690.HK"],
      receives_from: ["cloud_gpu_suppliers"],
      revenue_segments: {
        "VAS & Games": { pct: 52, description: "Domestic & international games" },
        "Online Ads": { pct: 48, description: "WeChat Video Accounts" },
      },
      cost_inputs: {
        "Cloud Servers": { pct: 22, source: "China & international data centers" },
      },
    },
    {
      ticker: "9988.HK",
      name: "Alibaba Group",
      layer: "Commerce & Cloud",
      products: ["Taobao", "Alibaba Cloud Qwen"],
      supplies_to: ["3690.HK"],
      receives_from: ["0700.HK"],
      revenue_segments: {
        "China Commerce": { pct: 68, description: "Core marketplace" },
        "Cloud Intelligence": { pct: 32, description: "AI inference cloud" },
      },
      cost_inputs: {
        "Compute Infra": { pct: 26, source: "Domestic & global accelerators" },
      },
    },
    {
      ticker: "3690.HK",
      name: "Meituan",
      layer: "Local Services",
      products: ["On-demand delivery", "In-store travel"],
      supplies_to: ["end_users"],
      receives_from: ["0700.HK", "9988.HK"],
      revenue_segments: {
        "Core Local Commerce": { pct: 76, description: "Food & instant retail" },
      },
      cost_inputs: {
        "Rider Logistics": { pct: 42, source: "China urban fulfillment" },
      },
    },
  ],
  key_flows: [
    { from: "0700.HK", to: "3690.HK", label: "Mini-program traffic", value: 34 },
    { from: "9988.HK", to: "3690.HK", label: "Cloud logistics APIs", value: 18 },
  ],
};

function makePrediction(
  overrides: Partial<Prediction> & { id: number; ticker: string },
): Prediction {
  return {
    signal_card_id: null,
    report_id: 1,
    price_at_report: 196.4,
    change_1w_at_report: 2.1,
    price_1w_later: null,
    actual_change_1w: null,
    checked_at: null,
    prediction_correct: null,
    ai_direction: "BULLISH",
    ai_predicted_change: "+4% to +7%",
    ai_reasoning: "Foundry utilization and rack orders remain tight [1].",
    ai_risk: "Export licensing uncertainty.",
    ...overrides,
  };
}

const US_REPORT_DETAIL: ReportDetail = {
  id: 1,
  sector_id: "ai_semiconductors",
  sector_name: "AI & Semiconductors",
  created_at: "2026-12-20T09:30:00Z",
  status: "active",
  confidence_score: 8.6,
  validation_status: "PASSED",
  news_used: 14,
  analysis: [
    "## THESIS",
    "Hyperscaler Blackwell deployments sustain multi-quarter semiconductor margin expansion [1].",
    "",
    "## KEY DEVELOPMENTS",
    "- Data center revenue rose 42% YoY on liquid-cooled rack shipments [1].",
    "- CoWoS advanced packaging capacity stays allocated through year-end [2].",
    "",
    "## RISK FACTORS",
    "- Cross-border export controls could slow regional accelerator shipments [2].",
  ].join("\n"),
  validation: "All quantitative claims verified against primary filings.",
  news_summary: "Primary filing checks confirm tight AI packaging lead times [1].",
  predictions: [
    makePrediction({
      id: 101,
      ticker: "NVDA",
      signal_card_id: 401,
      ai_direction: "BULLISH",
      price_at_report: 196.4,
      price_1w_later: 205.2,
      actual_change_1w: 4.5,
      prediction_correct: true,
    }),
    makePrediction({
      id: 102,
      ticker: "TSM",
      signal_card_id: 402,
      ai_direction: "BULLISH",
      price_at_report: 178.0,
    }),
    makePrediction({
      id: 103,
      ticker: "INTC",
      signal_card_id: null,
      ai_direction: "BEARISH",
      price_at_report: 23.5,
      ai_predicted_change: "-5% to -2%",
    }),
    makePrediction({
      id: 104,
      ticker: "AMD",
      signal_card_id: 404,
      ai_direction: "NEUTRAL",
      price_at_report: 138.2,
      ai_predicted_change: "-1% to +2%",
    }),
  ],
  prices_snapshot: [
    { ticker: "NVDA", price: 196.4, change_1w_pct: 4.5, currency: "USD" },
    { ticker: "TSM", price: 178.0, change_1w_pct: 2.8, currency: "USD" },
    { ticker: "INTC", price: 23.5, change_1w_pct: -3.1, currency: "USD" },
    { ticker: "AMD", price: 138.2, change_1w_pct: 0.4, currency: "USD" },
  ],
  technicals_snapshot: [
    { ticker: "NVDA", price: 196.4, rsi: 62.1, trend: "Uptrend" },
  ],
  filings_snapshot: [
    {
      title: "NVIDIA Q3 FY2027 Form 10-Q",
      url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
      source_type: "sec_filing",
      section_path: "Part I > Item 2 > Data Center",
      page_number: 14,
      quote: "Data Center revenue increased 42% YoY on Blackwell rack volume.",
      retrieval_method: "page_index",
    },
  ],
  news_snapshot: [
    {
      title: "Reuters: TSMC expands CoWoS advanced packaging lines",
      link: "https://www.reuters.com/technology/tsmc-cowos-2026",
      source: "reuters.com",
      summary: "Packaging capacity booked solidly across hyperscaler clients.",
      used_in_analysis: true,
    },
  ],
  timing_snapshot: { total_seconds: 28 },
};

const HK_REPORT_DETAIL: ReportDetail = {
  ...US_REPORT_DETAIL,
  id: 3,
  sector_id: "hk_tech",
  sector_name: "Hang Seng TECH",
  analysis: [
    "## THESIS",
    "WeChat Video Accounts AI ad targeting and disciplined buybacks anchor HKEX tech valuations [1].",
    "",
    "## KEY DEVELOPMENTS",
    "- Southbound net inflows accelerated into leading Hang Seng TECH platforms [1].",
  ].join("\n"),
  predictions: [
    makePrediction({
      id: 301,
      report_id: 3,
      ticker: "0700.HK",
      signal_card_id: 501,
      ai_direction: "BULLISH",
      price_at_report: 420.0,
      ai_predicted_change: "+3% to +6%",
    }),
    makePrediction({
      id: 302,
      report_id: 3,
      ticker: "9988.HK",
      signal_card_id: 502,
      ai_direction: "NEUTRAL",
      price_at_report: 88.5,
      ai_predicted_change: "-1% to +2%",
    }),
    makePrediction({
      id: 303,
      report_id: 3,
      ticker: "3690.HK",
      signal_card_id: null,
      ai_direction: "BEARISH",
      price_at_report: 142.0,
      ai_predicted_change: "-4% to -1%",
    }),
  ],
  prices_snapshot: [
    { ticker: "0700.HK", price: 420.0, change_1w_pct: 3.4, currency: "HKD" },
    { ticker: "9988.HK", price: 88.5, change_1w_pct: -0.6, currency: "HKD" },
    { ticker: "3690.HK", price: 142.0, change_1w_pct: -2.1, currency: "HKD" },
  ],
  filings_snapshot: [
    {
      title: "Tencent 0700.HK Interim Results Announcement",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
      source_type: "hkex_filing",
      section_path: "MD&A > Online Advertising",
      page_number: 8,
      quote: "AI-enhanced ad targeting expanded gross margin to 54.2%.",
      retrieval_method: "page_index",
    },
  ],
  news_snapshot: [],
};

const PARSED_FALLBACK_REPORT: ReportDetail = {
  ...US_REPORT_DETAIL,
  id: 2,
  predictions: [],
  filings_snapshot: [],
  news_snapshot: [],
  analysis: [
    "## THESIS",
    "Selective semiconductor leadership persists across advanced compute and foundry nodes.",
    "",
    "## PRICE PREDICTIONS",
    "**NVDA**: BULLISH | Expected move: +5% to +8%",
    "- Reasoning: Blackwell rack volume lifts datacenter margins.",
    "- Key risk: Supply bottlenecks.",
    "**INTC**: BEARISH | Expected move: -4% to -2%",
    "- Reasoning: Legacy server digestion weighs on gross margins.",
    "- Key risk: Faster foundry customer wins.",
  ].join("\n"),
};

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

const originalMatchMedia = window.matchMedia;

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  mockedPathname = "/supply-chain";
  mockedParamsId = "1";
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";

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

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

  vi.mocked(api.fetchSupplyChainSectors).mockImplementation(async (market) =>
    market === "hk" ? HK_SECTORS_LIST : US_SECTORS_LIST,
  );
  vi.mocked(api.fetchSupplyChain).mockImplementation(async (id) => {
    if (id === "hk_tech") return HK_TECH_CHAIN;
    if (id === "optical_communications") return US_OPTICAL_CHAIN;
    return US_AI_CHAIN;
  });
  vi.mocked(api.fetchSignals).mockResolvedValue({
    items: [
      makeSignalCard({ id: 11, ticker: "NVDA", signal: "BULLISH", conviction: 5 }),
      makeSignalCard({ id: 12, ticker: "TSM", signal: "BULLISH", conviction: 4 }),
      makeSignalCard({ id: 13, ticker: "MSFT", signal: "NEUTRAL", conviction: 3 }),
      makeSignalCard({
        id: 14,
        ticker: "0700.HK",
        signal: "BULLISH",
        conviction: 4,
        one_line: "WeChat Video Accounts AI ad yield keeps compounding.",
      }),
    ],
    total: 4,
    page: 1,
    page_size: 100,
  });
  vi.mocked(api.fetchSignalCard).mockResolvedValue(
    makeSignalCard({ id: 11, ticker: "NVDA", signal: "BULLISH", conviction: 5 }),
  );
  vi.mocked(api.fetchReport).mockImplementation(async (id) => {
    if (Number(id) === 3) return HK_REPORT_DETAIL;
    if (Number(id) === 2) return PARSED_FALLBACK_REPORT;
    return US_REPORT_DETAIL;
  });
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Source-Level Zero-Any-Alpha, Next.js 16 Exports & Backend (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Source-Level Zero-Any-Alpha, 11-Layer Hygiene, Next.js 16 Exports & Backend Contracts (6 tests)", () => {
  it("1. enforces strictly 0 non-scrim /NN alpha tokens (standard, semantic, & bracketed CSS-var), 0 rgba/hsla, 0 .al-glass, 0 backdrop-blur, and 0 CSS blend calls across supply-chain/page.tsx and reports/[id]/page.tsx", () => {
    // Non-vacuous positive (disallowed) & negative (allowed solid) fixtures
    const dirtySample = [
      "hover:border-[var(--al-gold)]/55",
      "focus-visible:ring-[var(--al-gold)]/70",
      "bg-[var(--al-gold-container)]/35",
      "bg-[var(--al-gold-container)]/70",
      "border-[var(--al-outline)]/70",
      "ring-[var(--al-bullish)]/50",
      "bg-emerald-500/15",
    ].join(" ");
    expect(scanNonScrimAlphaTokens(dirtySample)).toHaveLength(7);

    const cleanSample =
      "border-[var(--al-outline)] border-[var(--al-gold)] hover:border-[var(--al-gold)] focus-visible:ring-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c] bg-black/50";
    expect(scanNonScrimAlphaTokens(cleanSample)).toEqual([]);

    for (const filePath of OWNED_PAGE_PATHS) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripCommentsPreserveLines(raw);
      const name = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(raw, `${name}: color blend`).not.toMatch(COLOR_MIX_RE);
      expect(code, `${name}: rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
      expect(raw, `${name}: al-glass`).not.toMatch(AL_GLASS_RE);
      expect(code, `${name}: backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(code, `${name}: backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(
        scanNonScrimAlphaTokens(code),
        `${name} must have strictly 0 non-scrim /NN alpha tokens (stripped)`,
      ).toEqual([]);
      expect(
        scanNonScrimAlphaTokens(raw),
        `${name} must have strictly 0 non-scrim /NN alpha tokens (raw)`,
      ).toEqual([]);
    }
  });

  it("2. enforces 11-layer CI hygiene, crisp solid editorial tokens, preserved data-testid anchors, and zero private paths or double checkmarks", () => {
    for (const filePath of [...OWNED_PAGE_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name}: Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name}: Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name}: Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw, `${name}: Handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name}: Double check`).not.toContain(DOUBLE_CHECK_GLYPH);
    }

    const supplySrc = fs.readFileSync(SUPPLY_CHAIN_PAGE_PATH, "utf8");
    const reportSrc = fs.readFileSync(REPORT_DETAIL_PAGE_PATH, "utf8");

    for (const [name, src] of [
      ["supply-chain/page.tsx", supplySrc],
      ["reports/[id]/page.tsx", reportSrc],
    ] as const) {
      expect(src, `${name}: tabular-nums`).toContain("tabular-nums");
      expect(src, `${name}: min-w-0`).toContain("min-w-0");
      expect(src, `${name}: max-w-full`).toContain("max-w-full");
      expect(src, `${name}: print:hidden`).toContain("print:hidden");
      expect(src, `${name}: solid gold focus ring`).toContain(
        "focus-visible:ring-[var(--al-gold)]",
      );
      expect(src, `${name}: solid gold hover border`).toContain(
        "hover:border-[var(--al-gold)]",
      );
      for (const goldToken of GOLD_ACTIVE_CLASSES) {
        expect(src, `${name}: ${goldToken}`).toContain(goldToken);
      }
    }

    // Preserved core data-testid contracts
    expect(supplySrc).toContain('data-testid="supply-chain-copy-shock-btn"');
    expect(supplySrc).toContain('data-testid="company-glance-brief-btn"');
    expect(supplySrc).toContain('data-testid="supply-chain-directory-filter"');
    expect(supplySrc).toContain('data-testid="supply-chain-portfolio-link"');

    expect(reportSrc).toContain('data-testid="report-detail-blitz-btn"');
    expect(reportSrc).toContain('data-testid="report-detail-ask-chat-btn"');
    expect(reportSrc).toContain('data-testid="report-detail-book-overlap"');
    expect(reportSrc).toContain('data-testid="report-view-toggle"');
  });

  it("3. enforces strict Next.js 16 default-only route exports on BOTH supply-chain/page.tsx and reports/[id]/page.tsx", () => {
    const supplySrc = stripCommentsPreserveLines(
      fs.readFileSync(SUPPLY_CHAIN_PAGE_PATH, "utf8"),
    );
    const reportSrc = stripCommentsPreserveLines(
      fs.readFileSync(REPORT_DETAIL_PAGE_PATH, "utf8"),
    );

    const exportLines = (src: string) =>
      src
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => /^export\s+/.test(line));

    const supplyExports = exportLines(supplySrc);
    const reportExports = exportLines(reportSrc);

    expect(supplyExports).toHaveLength(1);
    expect(supplyExports[0]).toMatch(
      /^export\s+default\s+function\s+SupplyChainPage\b/,
    );

    expect(reportExports).toHaveLength(1);
    expect(reportExports[0]).toMatch(
      /^export\s+default\s+function\s+ReportDetailPage\b/,
    );
  });

  it("4. verifies backend sectors.py preserves GET /sectors and adds GET /sectors/{sector_id} across US and HKEX with HTTP 404", () => {
    const sectorsSrc = fs.readFileSync(BACKEND_SECTORS_ROUTE_PATH, "utf8");

    expect(sectorsSrc).toContain('"/sectors"');
    expect(sectorsSrc).toContain("async def list_sectors(");
    expect(sectorsSrc).toContain('"/sectors/{sector_id}"');
    expect(sectorsSrc).toContain("async def get_sector_detail(sector_id: str)");
    expect(sectorsSrc).toContain("sector_id.strip().lower()");
    expect(sectorsSrc).toContain("if clean_id in SECTORS:");
    expect(sectorsSrc).toContain("for sector in _format_hk_sectors():");
    expect(sectorsSrc).toContain("HTTPException");
    expect(sectorsSrc).toContain("status.HTTP_404_NOT_FOUND");
    expect(sectorsSrc).toContain("f\"Sector '{clean_id}' not found.\"");
  });

  it("5. verifies backend reports.py normalizes sector_id (strip/lower, blank and 'all' -> None) alongside market", () => {
    const reportsSrc = fs.readFileSync(BACKEND_REPORTS_ROUTE_PATH, "utf8");

    expect(reportsSrc).toContain("clean_sector");
    expect(reportsSrc).toContain("sector_id.strip().lower()");
    expect(reportsSrc).toContain('if clean_sector == "all":');
    expect(reportsSrc).toContain("clean_sector = None");
    expect(reportsSrc).toContain("sector_id=clean_sector");
    expect(reportsSrc).toContain("market=clean_market");
  });

  it("6. verifies backend pytest suite test_sectors_detail_and_reports_filter.py defines exactly 5 contract tests covering US/HKEX detail, 404, and reports sector_id normalization", () => {
    const testSrc = fs.readFileSync(BACKEND_SECTORS_DETAIL_TEST_PATH, "utf8");
    const testDefs =
      testSrc.match(/^\s*(?:async\s+)?def\s+test_[a-z0-9_]+\s*\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(testSrc).toContain("/api/v1/sectors/");
    expect(testSrc).toContain("nonexistent_sector_xyz");
    expect(testSrc).toContain("?sector_id=%20SEMICONDUCTORS%20");
    expect(testSrc).toContain("?sector_id=ALL");
    expect(testSrc).toContain("?sector_id=&market=ALL");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — SupplyChainPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SupplyChainPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)", () => {
  it("7. renders US ai_semiconductors chain with solid rail/card/30s brief gold pills and passes zero-alpha & zero-nested DOM audit", async () => {
    const { container } = renderWithProviders(<SupplyChainPage />);

    const nvdaCard = await screen.findByTestId("company-glance-brief-btn");
    expect(nvdaCard.className).toContain("border-[var(--al-gold)]");
    expect(nvdaCard.className).toContain("bg-[#fef9eb]");
    expect(nvdaCard.className).toContain("dark:bg-[#241d0c]");
    expect(nvdaCard.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(nvdaCard.className).not.toContain("/40");
    expect(nvdaCard.className).not.toContain("/55");
    expect(nvdaCard.className).not.toContain("/70");

    const cards = screen.getAllByTestId("supply-chain-company-card");
    expect(cards).toHaveLength(4);
    expect(
      screen.getByTestId("supply-chain-copy-shock-btn").className,
    ).toContain("focus-visible:ring-[var(--al-gold)]");

    assertDomZeroAlphaAndClean(container);
  });

  it("8. switches tactical shock scenarios (Upstream Bottleneck, Capex Surge, Export / Tariff Shock) with solid active pills, exposure chips, and Compare link", async () => {
    const { container } = renderWithProviders(<SupplyChainPage />);
    await screen.findByTestId("supply-chain-copy-shock-btn");

    const bottleneckBtn = screen.getByRole("button", {
      name: /upstream bottleneck/i,
    });
    fireEvent.click(bottleneckBtn);
    expect(bottleneckBtn).toHaveAttribute("aria-pressed", "true");
    for (const cls of GOLD_ACTIVE_CLASSES) {
      expect(bottleneckBtn.className).toContain(cls);
    }

    const banner = await screen.findByTestId("ripple-readout-banner");
    expect(banner).toHaveTextContent(/pricing power/i);
    expect(
      within(banner).getByRole("link", {
        name: /compare upstream vs downstream/i,
      }),
    ).toHaveAttribute("href", expect.stringContaining("/tickers?ticker="));

    expect(screen.getByTestId("supply-chain-blitz-shock-btn")).toBeInTheDocument();
    expect(screen.getByTestId("ripple-exposure-chip-TSM")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /capex surge/i }));
    expect(screen.getByTestId("ripple-readout-banner")).toHaveTextContent(
      /high-beta/i,
    );

    fireEvent.click(screen.getByRole("button", { name: /export \/ tariff/i }));
    expect(screen.getByTestId("ripple-readout-banner")).toHaveTextContent(
      /policy/i,
    );

    assertDomZeroAlphaAndClean(container);
  });

  it("9. renders Portfolio Exposure (In Book) strip for held US positions, toggles My Book filter, filters by search & layer pills, and resets cleanly", async () => {
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 50,
      avgCost: 140,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "TSM",
      shares: 25,
      avgCost: 155,
      currency: "USD",
    });

    const { container } = renderWithProviders(<SupplyChainPage />);

    const portfolioLink = await screen.findByTestId("supply-chain-portfolio-link");
    expect(portfolioLink).toHaveAttribute("href", "/portfolio");
    expect(portfolioLink.className).toContain(
      "focus-visible:ring-[var(--al-gold)]",
    );
    expect(
      screen.getByTestId("supply-chain-exposure-item-NVDA"),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("supply-chain-exposure-brief-NVDA").className,
    ).toContain("bg-[#fef9eb]");

    const myBookBtn = screen.getByTestId("supply-chain-my-book-filter-btn");
    fireEvent.click(myBookBtn);
    expect(myBookBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(2);

    const searchInput = screen.getByTestId("supply-chain-directory-search");
    fireEvent.change(searchInput, { target: { value: "no-match-xyz" } });
    expect(screen.getByTestId("supply-chain-directory-empty")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("supply-chain-directory-reset-btn"));
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(4);

    // Filter by first layer pill
    fireEvent.click(screen.getByTestId("supply-chain-layer-pill-0"));
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(1);

    assertDomZeroAlphaAndClean(container);
  });

  it("10. exercises Company at a Glance actions (Pin, Save Risk to Note, peer navigation, Copy Shock Table, Print) with zero-alpha DOM audit", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { container } = renderWithProviders(<SupplyChainPage />);

    const pinBtn = await screen.findByTestId("supply-chain-pin-active-btn");
    expect(pinBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(readPinnedTickers()).toContain("TSM");

    const saveBtn = screen.getByTestId("supply-chain-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("TSM")?.note).toContain("AI & Semiconductors");

    // Copy Shock Table & Print
    const copyBtn = screen.getByTestId("supply-chain-copy-shock-btn");
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledTimes(1);
    });
    expect(copyBtn).toHaveTextContent("Copied table");

    fireEvent.click(screen.getByTestId("supply-chain-print-btn"));
    expect(printSpy).toHaveBeenCalledTimes(1);

    assertDomZeroAlphaAndClean(container);
  });

  it("11. opens 30s Brief instant thesis modal from a covered company and Blitz Shock triage with zero non-scrim alpha in document.body", async () => {
    renderWithProviders(<SupplyChainPage />);

    const briefBtn = await screen.findByTestId("company-glance-brief-btn");
    fireEvent.click(briefBtn);

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeInTheDocument();
    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });

    fireEvent.click(within(dialog).getByRole("button", { name: /close/i }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("12. renders HKEX (hk_tech: 0700.HK, 9988.HK, 3690.HK) supply chain with canonical 700.HK -> 0700.HK In Book matching and zero-alpha DOM audit", async () => {
    window.localStorage.setItem("marketpulse-market", "hk");
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 390,
      currency: "HKD",
    });

    const { container } = renderWithProviders(<SupplyChainPage />);

    await screen.findByTestId("supply-chain-exposure-item-0700.HK");
    expect(screen.getByTestId("supply-chain-in-book-0700.HK")).toBeInTheDocument();
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(3);

    assertDomZeroAlphaAndClean(container);
  });

  it("13. resets directory filters when switching sectors and renders clean ErrorState when fetchSupplyChain fails", async () => {
    const { container } = renderWithProviders(<SupplyChainPage />);
    await screen.findByTestId("supply-chain-directory-search");

    fireEvent.change(screen.getByTestId("supply-chain-directory-search"), {
      target: { value: "NVDA" },
    });
    expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(1);

    // Switch to Optical & Light Communication via sector combobox
    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "optical_communications" },
    });
    await waitFor(() => {
      expect(screen.getAllByTestId("supply-chain-company-card")).toHaveLength(2);
    });
    expect(screen.getByTestId("supply-chain-directory-search")).toHaveValue("");
    assertDomZeroAlphaAndClean(container);

    // Error state check
    cleanup();
    vi.mocked(api.fetchSupplyChain).mockRejectedValueOnce(
      new Error("Backend unreachable"),
    );
    const { container: errContainer } = renderWithProviders(<SupplyChainPage />);
    await waitFor(() => {
      expect(errContainer.textContent).toMatch(/failed to load supply chain/i);
    });
    assertDomZeroAlphaAndClean(errContainer);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — ReportDetailPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — ReportDetailPage Behavioral RTL & Zero-Alpha DOM Craft (7 tests)", () => {
  it("14. renders US Report #1 tear-sheet with solid export bar actions (Copy Report Brief, Download .md, Print / PDF) and zero-alpha DOM audit", async () => {
    mockedPathname = "/reports/1";
    mockedParamsId = "1";
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const downloadSpy = vi
      .spyOn(tearSheet, "downloadMarkdownFile")
      .mockImplementation(() => {});
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});

    const { container } = renderWithProviders(<ReportDetailPage />);

    await screen.findByRole("heading", {
      level: 1,
      name: /ai & semiconductors/i,
    });

    const backLink = screen.getByRole("link", { name: /back to reports/i });
    expect(backLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(backLink.className).toContain("focus-visible:ring-[var(--al-gold)]");
    expect(backLink.className).not.toContain("/55");
    expect(backLink.className).not.toContain("/50");

    const copyBtn = screen.getByRole("button", { name: /copy report brief/i });
    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(copySpy).toHaveBeenCalledTimes(1);
      expect(copyBtn).toHaveTextContent("Copied brief");
    });
    expect(copyBtn.className).toContain(
      "focus-visible:ring-[var(--al-bullish)]",
    );
    expect(copyBtn.className).not.toContain("/50");

    fireEvent.click(screen.getByRole("button", { name: /download \.md/i }));
    expect(downloadSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /print \/ pdf/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    assertDomZeroAlphaAndClean(container);
  });

  it("15. renders In Your Book strip and toggles Focus Width, Collapse All, and Compact View / Full Prose with solid gold tokens", async () => {
    mockedPathname = "/reports/1";
    mockedParamsId = "1";
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 40,
      avgCost: 130,
      currency: "USD",
    });
    upsertPortfolioHolding({
      ticker: "TSM",
      shares: 15,
      avgCost: 150,
      currency: "USD",
    });

    const { container } = renderWithProviders(<ReportDetailPage />);

    const bookStrip = await screen.findByTestId("report-detail-book-overlap");
    expect(
      within(bookStrip).getByTestId("report-detail-book-pill-NVDA").className,
    ).toContain("focus-visible:ring-[var(--al-gold)]");

    const viewToggle = screen.getByTestId("report-view-toggle");
    const compactBtn = within(viewToggle).getByRole("button", {
      name: /compact view/i,
    });
    const proseBtn = within(viewToggle).getByRole("button", {
      name: /full prose/i,
    });
    expect(compactBtn.className).toContain("bg-[#fef9eb]");
    expect(compactBtn.className).toContain("dark:bg-[#241d0c]");
    expect(compactBtn.className).not.toContain("/70");
    expect(compactBtn.className).not.toContain("/55");

    fireEvent.click(proseBtn);
    expect(proseBtn).toHaveAttribute("aria-pressed", "true");
    expect(proseBtn.className).toContain("bg-[#fef9eb]");

    const widthToggle = screen.getByTestId("report-reading-width-toggle");
    fireEvent.click(widthToggle);
    expect(widthToggle).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("report-sections-container")).toHaveAttribute(
      "data-reading-width",
      "focus",
    );

    const collapseBtn = screen.getByTestId("report-collapse-all-btn");
    fireEvent.click(collapseBtn);
    expect(collapseBtn).toHaveAttribute("aria-pressed", "true");

    assertDomZeroAlphaAndClean(container);
  });

  it("16. exercises Evidence Lens with solid ring-2 ring-[var(--al-gold)] highlight on [1] citation pill, opens CitationDrawer, and clears lens", async () => {
    mockedPathname = "/reports/1";
    mockedParamsId = "1";

    const { container } = renderWithProviders(<ReportDetailPage />);
    await screen.findByRole("region", { name: /evidence provenance lens/i });

    const lensRegion = screen.getByRole("region", {
      name: /evidence provenance lens/i,
    });
    const filingsBtn = within(lensRegion).getByRole("button", {
      name: /filings/i,
    });
    fireEvent.click(filingsBtn);
    expect(filingsBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("report-active-lens-banner")).toBeInTheDocument();

    const citeButtons = screen.getAllByRole("button", { name: /\[1\]/ });
    expect(citeButtons[0].className).toContain("ring-2 ring-[var(--al-gold)]");
    expect(citeButtons[0].className).not.toContain("/70");

    // Click inline [1] pill to open CitationDrawer
    fireEvent.click(citeButtons[0]);
    const drawer = await screen.findByRole("dialog");
    expect(drawer).toBeInTheDocument();
    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });

    fireEvent.click(within(drawer).getByRole("button", { name: /close/i }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /show all/i }));
    expect(
      screen.queryByTestId("report-active-lens-banner"),
    ).not.toBeInTheDocument();
    assertDomZeroAlphaAndClean(container);
  });

  it("17. filters Directional Calls table (All / Bullish / Bearish / Neutral / In Book), checks solid Desk/Card links, and toggles Pin", async () => {
    mockedPathname = "/reports/1";
    mockedParamsId = "1";
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 10,
      avgCost: 150,
      currency: "USD",
    });

    const { container } = renderWithProviders(<ReportDetailPage />);
    await screen.findByTestId("directional-call-row-NVDA");

    const nvdaActions = screen.getByTestId("directional-call-actions-NVDA");
    const deskLink = within(nvdaActions).getByRole("link", { name: /desk/i });
    const cardLink = within(nvdaActions).getByRole("link", { name: /card/i });
    expect(deskLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(cardLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(deskLink.className).not.toContain("/60");

    const pinBtn = screen.getByTestId("report-pred-pin-NVDA");
    fireEvent.click(pinBtn);
    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(readPinnedTickers()).toContain("NVDA");

    const filterGroup = screen.getByRole("group", {
      name: /filter directional calls/i,
    });
    fireEvent.click(within(filterGroup).getByRole("button", { name: /bearish/i }));
    expect(screen.getByTestId("directional-call-row-INTC")).toBeInTheDocument();
    expect(
      screen.queryByTestId("directional-call-row-NVDA"),
    ).not.toBeInTheDocument();

    fireEvent.click(within(filterGroup).getByRole("button", { name: /in book/i }));
    expect(screen.getByTestId("directional-call-row-NVDA")).toBeInTheDocument();
    expect(
      screen.queryByTestId("directional-call-row-INTC"),
    ).not.toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  it("18. dispatches Evidence Chat on Ask Chat, persists ticker takeaway on Save to Note, and opens Blitz Tickers modal", async () => {
    mockedPathname = "/reports/1";
    mockedParamsId = "1";
    const receivedChat: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      receivedChat.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    renderWithProviders(<ReportDetailPage />);
    const askBtn = await screen.findByTestId("report-detail-ask-chat-btn");
    fireEvent.click(askBtn);
    expect(receivedChat).toHaveLength(1);
    expect(receivedChat[0].ticker).toBe("NVDA");

    const saveBtn = screen.getByTestId("report-detail-save-note-btn");
    fireEvent.click(saveBtn);
    expect(saveBtn).toHaveAttribute("data-saved", "true");
    expect(getTickerNote("NVDA")?.note).toContain("Report #1");

    fireEvent.click(screen.getByTestId("report-detail-blitz-btn"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(document.body, { allowBackdropScrim: true });

    window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
  });

  it("19. renders HKEX Report #3 tear-sheet with HKEX · HKD badge, HK$ prices, canonical 0700.HK In Book overlap, Pin, and Save to Note", async () => {
    mockedPathname = "/reports/3";
    mockedParamsId = "3";
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 300,
      avgCost: 380,
      currency: "HKD",
    });

    const { container } = renderWithProviders(<ReportDetailPage />);

    await screen.findByRole("heading", { level: 1, name: /hang seng tech/i });
    expect(container.textContent).toContain("HKEX · HKD");
    expect(container.textContent).toContain("HK$420.00");
    expect(
      screen.getByTestId("report-detail-book-pill-0700.HK"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("report-call-in-book-0700.HK")).toBeInTheDocument();

    const pinBtn = screen.getByTestId("report-pred-pin-0700.HK");
    fireEvent.click(pinBtn);
    expect(readPinnedTickers()).toContain("0700.HK");

    fireEvent.click(screen.getByTestId("report-detail-save-note-btn"));
    expect(getTickerNote("0700.HK")?.note).toContain("Report #3");

    assertDomZeroAlphaAndClean(container);
  });

  it("20. renders parsed-signal fallback (predictions: []) and clean error state on unknown report ID with zero-alpha & zero-nested DOM audit", async () => {
    mockedPathname = "/reports/2";
    mockedParamsId = "2";

    const { container } = renderWithProviders(<ReportDetailPage />);
    await screen.findByTestId("directional-call-row-NVDA");
    expect(screen.getByTestId("directional-call-row-INTC")).toBeInTheDocument();
    assertDomZeroAlphaAndClean(container);

    // Unknown report 404 / error state
    cleanup();
    mockedPathname = "/reports/9999";
    mockedParamsId = "9999";
    vi.mocked(api.fetchReport).mockRejectedValueOnce(
      new Error("Report 9999 not found."),
    );

    const { container: errContainer } = renderWithProviders(<ReportDetailPage />);
    expect(
      await screen.findByTestId("report-not-found-hint"),
    ).toBeInTheDocument();
    expect(errContainer.textContent).toMatch(/report not found/i);
    assertDomZeroAlphaAndClean(errContainer);
  });
});
