/**
 * MarketPulse Cycle 246 — Track 246C (`368th` Vitest Suite, EXACTLY `20` tests):
 * `FullResearchDossierPanel` 1-Click `Copy Summary` Structured Tear-Sheet Export
 * (`buildDossierSummaryMarkdown`, `dossier-copy-summary-btn`, solid emerald 2s
 * single-SVG `Copied Summary` confirmation, `playDeskSound("tick")`, clipboard
 * rejection/`false` safety, unmount cleanup, isolation from `Copy Scenarios`,
 * mobile `390×844` wrap safety, and Full 13-Layer CI Fortress static + rendered
 * DOM audits).
 *
 * - Block 1 — Pure `buildDossierSummaryMarkdown(dossier)` Unit & Redaction Tests (8 tests)
 * - Block 2 — Rendered `<FullResearchDossierPanel />` `Copy Summary` Behavioral Tests (9 tests)
 * - Block 3 — Full 13-Layer CI Fortress Static + Rendered DOM & Privacy Audits (3 tests)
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
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildDossierSummaryMarkdown,
  FullResearchDossierPanel,
  type TickerDossierResponse,
} from "@/components/FullResearchDossierPanel";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";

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
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

vi.mock("@/lib/desk-audio", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/desk-audio")>("@/lib/desk-audio");
  return {
    ...actual,
    playDeskSound: vi.fn(() => true),
  };
});

vi.mock("@/lib/tear-sheet", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/tear-sheet")>("@/lib/tear-sheet");
  return {
    ...actual,
    copyTextToClipboard: vi.fn(async () => true),
  };
});

// ── Paths & Permanent 13-Layer CI Fortress Regexes ───────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const DOSSIER_PATH = path.join(
  SRC_ROOT,
  "components",
  "FullResearchDossierPanel.tsx",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "dossier-copy-summary-and-structured-proof.test.tsx",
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
const LAYER_12A_BRACKET_ALPHA_RE =
  /(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const LAYER_12B_ANY_ALPHA_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const HOME_SEG = ["Us", "ers"].join("");
const LINUX_SEG = ["ho", "me"].join("");
const FORBIDDEN_WIN_PATH = ["C:", HOME_SEG].join("\\");
const FORBIDDEN_MAC_PATH = ["", HOME_SEG, ""].join("/");
const FORBIDDEN_HOME_PATH = ["", LINUX_SEG, ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const SINGLE_CHECK_GLYPH = "\u2713";
const DOUBLE_CHECK_GLYPH = [SINGLE_CHECK_GLYPH, SINGLE_CHECK_GLYPH].join("");

function stripTsxComments(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\b(?:React\.)?useEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    let idx = match.index + match[0].length;
    let depth = 1;
    let body = "";
    while (idx < code.length && depth > 0) {
      const ch = code[idx];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      if (depth > 0) body += ch;
      idx += 1;
    }
    bodies.push(body);
  }
  return bodies;
}

function assertDomThirteenLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK_GLYPH);

  const html = root.innerHTML;
  expect(html).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
  expect(html).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  expect(html).not.toMatch(COLOR_MIX_RE);
  expect(html).not.toMatch(AL_GLASS_RE);
  expect(html).not.toMatch(BACKDROP_BLUR_RE);
  expect(html).not.toMatch(BACKDROP_FILTER_RE);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    for (const value of [cls, styleAttr]) {
      expect(value).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(value).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(value).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
      expect(value).not.toMatch(COLOR_MIX_RE);
      expect(value).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);

    for (const match of ` ${cls} `.matchAll(LAYER_12B_ANY_ALPHA_GLOBAL_RE)) {
      throw new Error(
        `Unexpected non-scrim /NN alpha token "${match[1]}" on <${el.tagName.toLowerCase()}> (class="${cls}")`,
      );
    }
  }
}

// ── Shared Realistic US & HKEX Fixtures ──────────────────────────────────────

function makeUsDossier(
  overrides: Partial<TickerDossierResponse> = {},
): TickerDossierResponse {
  return {
    id: 2461,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 3.75,
    evidence_score_pct: 92,
    executive_summary:
      "NVIDIA Corporation (NVDA) carries a **BULLISH** consensus across 4 desks with 92% audited evidence [1].",
    full_markdown:
      "# NVIDIA Corporation (NVDA) — Institutional Research Dossier\n\nFull dossier markdown.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Consensus balance and cross-horizon stance.",
        markdown:
          "Hyperscaler CoWoS-L allocation checks confirm durable GPU demand [1].",
        word_count: 260,
        key_takeaway:
          "NVIDIA Corporation (NVDA) screens BULLISH with a BUY house stance and $206.94 EV.",
        metrics: [
          {
            label: "Desk Consensus",
            value: "BULLISH",
            sub: "3 Bull / 1 Bear",
            tone: "bull",
          },
          {
            label: "House Verdict",
            value: "BUY",
            sub: "4/5 · aligned",
            tone: "bull",
          },
          {
            label: "Prob-Weighted EV",
            value: "$206.94",
            sub: "+5.37% vs spot",
            tone: "bull",
          },
        ],
        tables: [
          {
            title: "Multi-Desk Verdict Ledger",
            columns: ["Desk", "Signal", "Key Catalyst"],
            rows: [
              [
                "Supply Chain Analyst",
                "BULLISH",
                "Blackwell rack shipments accelerate into Q4 [1]",
              ],
            ],
          },
        ],
        columns: [
          {
            title: "Bull Case Drivers",
            tone: "bull",
            items: [
              "Hyperscaler capex revisions up 14% YoY [1]",
              "Gross margins remain resilient above 70% [1]",
            ],
          },
          {
            title: "Key Bear / Invalidation Risks",
            tone: "bear",
            items: [
              "Export-control headlines and top-4 cloud concentration [2]",
              "Close below $190.00 invalidates short-term breakout [2]",
            ],
          },
        ],
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem, Adversarial Risks & Catalyst Watchlist",
        summary: "Failure modes and desk invalidation triggers.",
        markdown: "Export licensing curbs could compress multiples [2].",
        word_count: 220,
        key_takeaway:
          "Thesis fails if NVDA loses $190.00 support alongside gross-margin compression.",
        tables: [
          {
            title: "Pre-Mortem Failure Modes",
            columns: ["Risk Vector", "Early Warning Signal"],
            rows: [
              [
                "Macro Rates Headwind",
                "Elevated 10Y Treasury yields tighten growth multiples",
              ],
            ],
          },
        ],
      },
    ],
    scenarios: [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 222.74,
        expected_return_pct: 13.41,
        trigger: "Sustained breakout above $207.20 resistance on CoWoS upside.",
        invalidation: "Failed breakout back below $192.10 SMA50.",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 207.2,
        expected_return_pct: 5.5,
        trigger: "In-line quarterly delivery within 31.4x P/E regime.",
        invalidation: "Weekly close below $190.00 support.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 178.72,
        expected_return_pct: -9.0,
        trigger: "Breakdown beneath $186.34 support on export curbs.",
        invalidation: "High-volume reclaim above $207.20 resistance.",
      },
    ],
    audit_claims: [
      {
        claim: "NVDA Spot Price",
        claimed_value: "$196.40",
        observed_value: "$196.40",
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: "Yahoo Finance OHLCV",
        status: "VERIFIED",
      },
      {
        claim: "NVDA 50-day SMA",
        claimed_value: "$192.10",
        observed_value: "$192.10",
        delta: "0.00%",
        tolerance_rule: "±1.0% SMA",
        source: "Yahoo Finance Technicals",
        status: "VERIFIED",
      },
      {
        claim: "NVDA RSI(14)",
        claimed_value: "54.2",
        observed_value: "54.2",
        delta: "0.0 pts",
        tolerance_rule: "±0.5 RSI",
        source: "Technical Snapshot",
        status: "VERIFIED",
      },
    ],
    evidence_math: [
      {
        key: "price_data",
        label: "Price Data Quality",
        earned: 2.0,
        max: 2.0,
        note: "Live OHLCV verified",
      },
    ],
    raw_data_locker: {
      prices: [
        {
          ticker: "NVDA",
          company_name: "NVIDIA Corporation",
          price: 196.4,
          currency: "USD",
        },
      ],
      technicals: [{ ticker: "NVDA", current_price: 196.4, sma_50: 192.1 }],
      filings: [],
      news_macro: [],
    },
    outcome_receipt: null,
    sources: [],
    source_card_ids: [101, 102, 103, 104],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-25T10:30:00Z",
    ...overrides,
  };
}

function makeHkDossier(
  overrides: Partial<TickerDossierResponse> = {},
): TickerDossierResponse {
  return makeUsDossier({
    id: 2462,
    ticker: " 0700.hk ",
    consensus_signal: "BULLISH",
    conviction: 4.2,
    evidence_score_pct: 89,
    executive_summary:
      "Tencent Holdings (0700.HK) sustains HK$100B+ buyback pacing above HK$374.20 [1].",
    full_markdown:
      "# Tencent Holdings (0700.HK) — Institutional Research Dossier\n\nHKEX markdown.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "WeChat ad yield & buyback floor.",
        markdown: "Video Accounts monetization expands operating margin [1].",
        word_count: 230,
        key_takeaway:
          "Tencent Holdings (0700.HK) screens BULLISH with a BUY house verdict.",
        metrics: [
          {
            label: "House Verdict",
            value: "BUY",
            sub: "4.2/5 · aligned",
            tone: "bull",
          },
        ],
        columns: [
          {
            title: "Bull Case Drivers",
            tone: "bull",
            items: [
              "WeChat Video Accounts AI ad load lifts gross margin [1]",
              "HK$100B annual buyback provides consistent bid floor [1]",
            ],
          },
          {
            title: "Bear / Invalidation Risks",
            tone: "bear",
            items: [
              "Domestic gaming release seasonality pressures bookings [2]",
              "Weekly close below HK$372.00 invalidates uptrend [2]",
            ],
          },
        ],
      },
    ],
    scenarios: [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 440.8,
        expected_return_pct: 13.49,
        trigger: "Breakout above HK$410.00 on Video Accounts beat.",
        invalidation: "Close below HK$374.20 SMA50.",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 409.76,
        expected_return_pct: 5.5,
        trigger: "Steady HK$100B buyback pace and resilient gaming.",
        invalidation: "Close below HK$372.00 support.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 350.2,
        expected_return_pct: -9.84,
        trigger: "Macro consumer softness compresses ad demand.",
        invalidation: "Reclaim HK$410.00 resistance.",
      },
    ],
    audit_claims: [
      {
        claim: "0700.HK Spot Price",
        claimed_value: "HK$388.40",
        observed_value: "HK$388.40",
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: "HKEX Live OHLCV",
        status: "VERIFIED",
      },
      {
        claim: "0700.HK RSI(14)",
        claimed_value: "62.0",
        observed_value: "56.4",
        delta: "+5.6 pts",
        tolerance_rule: "±0.5 RSI",
        source: "HKEX Technicals",
        status: "WARNING",
      },
    ],
    raw_data_locker: {
      prices: [
        {
          ticker: "0700.HK",
          company_name: "Tencent Holdings",
          price: 388.4,
          currency: "HKD",
        },
      ],
      technicals: [],
      filings: [],
      news_macro: [],
    },
    ...overrides,
  });
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let activeClients: QueryClient[] = [];

function renderPanel(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(qc);
  return {
    queryClient: qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.mocked(deskAudio.playDeskSound).mockReturnValue(true);
  vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  window.localStorage.clear();
  clearAllLevelAlerts();
  clearPinnedTickers();
  clearTickerNotes();
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Pure buildDossierSummaryMarkdown(dossier) Unit & Redaction (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — buildDossierSummaryMarkdown pure unit & redaction tests (8 tests)", () => {
  // 1
  it("1. formats a complete US (NVDA, $) structured executive summary with metrics strip, 6-column scenario table, catalysts, and risks", () => {
    const md = buildDossierSummaryMarkdown(makeUsDossier());

    expect(md).toContain("# NVDA — NVIDIA Corporation Executive Summary");
    expect(md).toContain("- **Consensus Stance:** BULLISH");
    expect(md).toContain("- **House Verdict & Conviction:** BUY · 3.8/5");
    expect(md).toContain("- **Audited Evidence:** 92% (3/3 verified)");
    expect(md).toContain(
      "- **Spot Price & Currency:** $196.40 (USD) · Prob-Weighted EV: $206.94 (+5.37%)",
    );

    expect(md).toContain("## Valuation & Outcome Distribution");
    expect(md).toContain(
      "| Case | Prob. | Target | Expected Return | Trigger | Invalidation |",
    );
    expect(md).toContain("| --- | --- | --- | --- | --- | --- |");
    expect(md).toContain(
      "| Bull | 35% | $222.74 | +13.41% | Sustained breakout above $207.20 resistance on CoWoS upside. | Failed breakout back below $192.10 SMA50. |",
    );
    expect(md).toContain(
      "| Base | 45% | $207.20 | +5.50% | In-line quarterly delivery within 31.4x P/E regime. | Weekly close below $190.00 support. |",
    );
    expect(md).toContain(
      "| Bear | 20% | $178.72 | -9.00% | Breakdown beneath $186.34 support on export curbs. | High-volume reclaim above $207.20 resistance. |",
    );

    expect(md).toContain("## Top Catalysts");
    expect(md).toContain("- Hyperscaler capex revisions up 14% YoY");
    expect(md).toContain("- Gross margins remain resilient above 70%");
    expect(md).toContain("- Blackwell rack shipments accelerate into Q4");

    expect(md).toContain("## Key Risks");
    expect(md).toContain(
      "- Export-control headlines and top-4 cloud concentration",
    );
    expect(md).toContain(
      "- Close below $190.00 invalidates short-term breakout",
    );
    expect(md).toContain(
      "- Thesis fails if NVDA loses $190.00 support alongside gross-margin compression.",
    );

    expect(md).toContain(
      "_Generated by MarketPulse (2026-12-25) · Research & educational use only._",
    );
    expect(md).not.toMatch(/\[SOURCE:/i);
    expect(md).not.toContain("[1]");
    expect(md).not.toContain("[2]");
  });

  // 2
  it("2. formats HKEX (0700.HK, HK$) structured executive summary with normalized ticker, HK$ prices, and mixed verified claims ratio", () => {
    const md = buildDossierSummaryMarkdown(makeHkDossier());

    expect(md).toContain("# 0700.HK — Tencent Holdings Executive Summary");
    expect(md).toContain("- **Consensus Stance:** BULLISH");
    expect(md).toContain("- **House Verdict & Conviction:** BUY · 4.2/5");
    expect(md).toContain("- **Audited Evidence:** 89% (1/2 verified)");
    expect(md).toContain(
      "- **Spot Price & Currency:** HK$388.40 (HKD) · Prob-Weighted EV: HK$408.71 (+5.23%)",
    );
    expect(md).toContain(
      "| Bull | 35% | HK$440.80 | +13.49% | Breakout above HK$410.00 on Video Accounts beat. | Close below HK$374.20 SMA50. |",
    );
    expect(md).toContain(
      "| Base | 45% | HK$409.76 | +5.50% | Steady HK$100B buyback pace and resilient gaming. | Close below HK$372.00 support. |",
    );
    expect(md).toContain(
      "| Bear | 20% | HK$350.20 | -9.84% | Macro consumer softness compresses ad demand. | Reclaim HK$410.00 resistance. |",
    );
    expect(md).toContain(
      "- WeChat Video Accounts AI ad load lifts gross margin",
    );
    expect(md).toContain(
      "- Domestic gaming release seasonality pressures bookings",
    );
  });

  // 3
  it("3. escapes pipes, collapses multiline text, and strips inline citations/markdown so Markdown table rows never break", () => {
    const dirty = makeHkDossier({
      scenarios: [
        {
          case: "Bull",
          probability_pct: 50,
          target_price: 440.8,
          expected_return_pct: 13.49,
          trigger:
            "**Gaming | WeChat Ads** beat [SOURCE: HKEX Filing]\nwith margin lift [1]...",
          invalidation:
            "Close below HK$374.20 | SMA50 break\r\non volume [2]..",
        },
        {
          case: "Bear",
          probability_pct: 50,
          target_price: 350.2,
          expected_return_pct: -9.84,
          trigger: "Ad spend pause | macro headwind.",
          invalidation: "Reclaim HK$410.00 [SOURCE: Desk].",
        },
      ],
    });

    const md = buildDossierSummaryMarkdown(dirty);
    const tableLines = md.split("\n").filter((line) => line.startsWith("|"));
    expect(tableLines).toHaveLength(4); // header + separator + 2 scenarios
    for (const line of tableLines) {
      const unescapedPipes = line.match(/(?<!\\)\|/g) ?? [];
      expect(unescapedPipes).toHaveLength(7);
    }

    expect(md).toContain("Gaming \\| WeChat Ads beat with margin lift…");
    expect(md).toContain("Close below HK$374.20 \\| SMA50 break on volume.");
    expect(md).not.toMatch(/\[SOURCE:/i);
    expect(md).not.toContain("[1]");
    expect(md).not.toContain("[2]");
    expect(md).not.toContain("**Gaming");
  });

  // 4
  it("4. omits Valuation & Outcome Distribution table cleanly when scenarios is empty while keeping catalysts and risks", () => {
    const noScenarios = makeUsDossier({ scenarios: [] });
    const md = buildDossierSummaryMarkdown(noScenarios);

    expect(md).toContain("# NVDA — NVIDIA Corporation Executive Summary");
    expect(md).toContain("- **Spot Price & Currency:** $196.40 (USD)");
    expect(md).not.toContain("Prob-Weighted EV");
    expect(md).not.toContain("## Valuation & Outcome Distribution");
    expect(md).not.toContain("| Case | Prob.");
    expect(md).toContain("## Top Catalysts");
    expect(md).toContain("## Key Risks");
  });

  // 5
  it("5. omits blank Catalysts, Risks, and Scenarios sections cleanly for minimal unknown-company dossiers and derives House Verdict honestly", () => {
    const minimalBear = makeUsDossier({
      ticker: "zzz",
      consensus_signal: "BEARISH",
      conviction: 2.5,
      evidence_score_pct: 64,
      executive_summary: "",
      full_markdown: "",
      sections: [],
      scenarios: [],
      audit_claims: [],
      raw_data_locker: { prices: [], technicals: [], filings: [], news_macro: [] },
    });

    const bearMd = buildDossierSummaryMarkdown(minimalBear);
    expect(bearMd.split("\n")[0]).toBe("# ZZZ — Executive Summary");
    expect(bearMd).toContain("- **Consensus Stance:** BEARISH");
    expect(bearMd).toContain("- **House Verdict & Conviction:** SELL · 2.5/5");
    expect(bearMd).toContain("- **Audited Evidence:** 64% (0/0 verified)");
    expect(bearMd).toContain("- **Spot Price & Currency:** — (USD)");
    expect(bearMd).not.toContain("## Valuation & Outcome Distribution");
    expect(bearMd).not.toContain("## Top Catalysts");
    expect(bearMd).not.toContain("## Key Risks");

    const minimalNeutral = { ...minimalBear, consensus_signal: "NEUTRAL" };
    expect(buildDossierSummaryMarkdown(minimalNeutral)).toContain(
      "- **House Verdict & Conviction:** HOLD · 2.5/5",
    );
  });

  // 6
  it("6. never emits NaN, undefined, or null when numeric fields, locker, or generated_at are malformed", () => {
    const malformed = {
      ...makeUsDossier(),
      ticker: "  ",
      consensus_signal: "undefined",
      conviction: Number.NaN,
      evidence_score_pct: Number.NaN,
      executive_summary: "null",
      full_markdown: undefined as unknown as string,
      sections: undefined as unknown as TickerDossierResponse["sections"],
      audit_claims: undefined as unknown as TickerDossierResponse["audit_claims"],
      raw_data_locker:
        undefined as unknown as TickerDossierResponse["raw_data_locker"],
      scenarios: [
        {
          case: "Bull" as const,
          probability_pct: Number.NaN,
          target_price: Number.NaN,
          expected_return_pct: Number.NaN,
          trigger: "undefined",
          invalidation: "null",
        },
      ],
      generated_at: "not-a-valid-date",
    };

    const md = buildDossierSummaryMarkdown(malformed);
    expect(md).toContain("# TICKER — Executive Summary");
    expect(md).toContain("- **Consensus Stance:** NEUTRAL");
    expect(md).toContain("- **House Verdict & Conviction:** HOLD");
    expect(md).toContain("- **Audited Evidence:** — (0/0 verified)");
    expect(md).toContain("- **Spot Price & Currency:** — (USD)");
    expect(md).toContain("| Bull | — | — | — | — | — |");
    expect(md).toContain(
      "_Generated by MarketPulse · Research & educational use only._",
    );
    expect(md).not.toMatch(/\b(?:NaN|undefined|null)\b/i);
  });

  // 7
  it("7. redacts accidental Windows/macOS/Linux local paths and API tokens/secrets across every emitted summary field", () => {
    const winLeak = `${FORBIDDEN_WIN_PATH}\\analyst\\Desktop\\keys.env`;
    const macLeak = `${FORBIDDEN_MAC_PATH}analyst/private/dossier.json`;
    const linuxLeak = `${FORBIDDEN_HOME_PATH}runner/.config/secrets.txt`;
    const openAiKey = ["sk", "proj", "AlphaBetaGamma12345678"].join("-");
    const googleKey = ["AIza", "SyAbCdEfGhIjKlMnOpQrStUvWxYz"].join("");
    const groqKey = ["gsk", "SecretToken987654321"].join("_");
    const bearerSecret = `Bearer ${["eyJhbGciOiJIUzI1NiJ9", "payload"].join(".")}`;

    const tainted = makeUsDossier({
      sections: [
        {
          id: "executive-summary",
          title: "Executive Summary",
          summary: "Summary",
          markdown: "Body",
          word_count: 100,
          columns: [
            {
              title: "Bull Case Drivers",
              tone: "bull",
              items: [
                `Filing cached at ${winLeak} with key ${openAiKey}`,
                `Export token ${googleKey} attached to ${macLeak}`,
              ],
            },
            {
              title: "Key Bear Risks",
              tone: "bear",
              items: [
                `Auth header ${bearerSecret} read from ${linuxLeak}`,
                `Provider fallback api_key=SuperSecretKey998877 and ${groqKey}`,
              ],
            },
          ],
        },
      ],
      scenarios: [
        {
          case: "Bull",
          probability_pct: 60,
          target_price: 220,
          expected_return_pct: 12,
          trigger: `Breakout verified at ${winLeak} using ${openAiKey}`,
          invalidation: `Stop trace ${macLeak} with ${bearerSecret}`,
        },
      ],
    });

    const md = buildDossierSummaryMarkdown(tainted);
    expect(md).toContain("[redacted-path]");
    expect(md).toContain("[redacted-secret]");
    expect(md).not.toContain(FORBIDDEN_WIN_PATH);
    expect(md).not.toContain(FORBIDDEN_MAC_PATH);
    expect(md).not.toContain(FORBIDDEN_HOME_PATH);
    expect(md).not.toContain(openAiKey);
    expect(md).not.toContain(googleKey);
    expect(md).not.toContain(groqKey);
    expect(md).not.toContain(bearerSecret);
    expect(md).not.toContain("SuperSecretKey998877");
  });

  // 8
  it("8. never mutates frozen dossier inputs and falls back to technical current_price & narrative House Verdict", () => {
    const frozen = Object.freeze({
      ...makeUsDossier({
        sections: [
          {
            id: "executive-summary",
            title: "Executive Summary",
            summary: "Summary",
            markdown: "Body",
            word_count: 150,
            key_takeaway: "NVDA screens BULLISH with a HOLD house call.",
          },
        ],
        raw_data_locker: {
          prices: [],
          technicals: [{ ticker: "NVDA", current_price: 198.25 }],
          filings: [],
          news_macro: [],
        },
      }),
    });

    const md = buildDossierSummaryMarkdown(frozen);
    expect(md).toContain("- **House Verdict & Conviction:** HOLD · 3.8/5");
    expect(md).toContain("- **Spot Price & Currency:** $198.25 (USD)");
    expect(frozen.ticker).toBe("NVDA");
    expect(frozen.scenarios).toHaveLength(3);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Rendered <FullResearchDossierPanel /> Copy Summary Behavior (9 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Rendered <FullResearchDossierPanel /> dossier-copy-summary-btn behavior (9 tests)", () => {
  // 9
  it("9. mounts dossier-copy-summary-btn in the header action bar with calm solid editorial & print-hidden styling", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeUsDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");
    const execMemoBtn = screen.getByTestId("dossier-copy-exec-memo");
    const saveNoteBtn = screen.getByTestId("dossier-save-note-btn");
    const pinBtn = screen.getByTestId("dossier-pin-btn");

    // Shares the header action bar container with existing actions
    expect(summaryBtn.parentElement).toBe(execMemoBtn.parentElement);
    expect(summaryBtn.parentElement).toBe(saveNoteBtn.parentElement);
    expect(summaryBtn.parentElement).toBe(pinBtn.parentElement);

    expect(summaryBtn).toHaveAttribute("data-copied", "false");
    expect(summaryBtn.textContent).toBe("Copy Summary");
    expect(summaryBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(summaryBtn.className).toContain("al-print-hide");
    expect(summaryBtn.className).toContain("print:hidden");
    expect(summaryBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(summaryBtn.className).toContain("hover:bg-[#fef9eb]");
    expect(summaryBtn.className).toContain("dark:hover:bg-[#241d0c]");
    expect(summaryBtn.className).toContain("min-w-0");
    expect(summaryBtn.className).toContain("max-w-full");
    expect(summaryBtn.className).toContain("whitespace-nowrap");
  });

  // 10
  it("10. clicking Copy Summary copies buildDossierSummaryMarkdown payload, plays tick, shows single-SVG solid emerald Copied Summary for 2000ms, then resets", async () => {
    const sample = makeUsDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(sample);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");

    vi.useFakeTimers();
    try {
      fireEvent.click(summaryBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      const expectedPayload = buildDossierSummaryMarkdown(sample);
      expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
      expect(tearSheet.copyTextToClipboard).toHaveBeenCalledWith(
        expectedPayload,
      );
      expect(deskAudio.playDeskSound).toHaveBeenCalledTimes(1);
      expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");

      expect(summaryBtn).toHaveAttribute("data-copied", "true");
      expect(summaryBtn.textContent).toBe("Copied Summary");
      expect(summaryBtn.textContent).not.toContain(SINGLE_CHECK_GLYPH);
      expect(summaryBtn.querySelectorAll("svg")).toHaveLength(1);
      expect(summaryBtn.className).toContain("border-emerald-600");
      expect(summaryBtn.className).toContain("bg-emerald-50");
      expect(summaryBtn.className).toContain("text-emerald-800");
      expect(summaryBtn.className).toContain("dark:border-emerald-500");
      expect(summaryBtn.className).toContain("dark:bg-emerald-950");
      expect(summaryBtn.className).toContain("dark:text-emerald-200");

      // Still confirmed at 1999ms, resets cleanly at 2000ms
      act(() => {
        vi.advanceTimersByTime(1999);
      });
      expect(summaryBtn).toHaveAttribute("data-copied", "true");
      expect(summaryBtn.textContent).toBe("Copied Summary");

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(summaryBtn).toHaveAttribute("data-copied", "false");
      expect(summaryBtn.textContent).toBe("Copy Summary");
    } finally {
      vi.useRealTimers();
    }
  });

  // 11
  it("11. copies HKEX (0700.HK) structured summary with HK$ prices & verified claim ratio when clicked", async () => {
    const hkSample = makeHkDossier();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(hkSample);

    renderPanel(<FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />);

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");
    fireEvent.click(summaryBtn);

    await waitFor(() => {
      expect(summaryBtn).toHaveAttribute("data-copied", "true");
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    const copied = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );
    expect(copied).toContain("# 0700.HK — Tencent Holdings Executive Summary");
    expect(copied).toContain("HK$388.40 (HKD)");
    expect(copied).toContain("89% (1/2 verified)");
    expect(copied).toContain("| Bull | 35% | HK$440.80 | +13.49% |");
    expect(deskAudio.playDeskSound).toHaveBeenCalledWith("tick");
  });

  // 12
  it("12. stays in Copy Summary state and skips tick audio when copyTextToClipboard resolves to false", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeUsDossier());
    vi.mocked(tearSheet.copyTextToClipboard).mockResolvedValueOnce(false);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");
    fireEvent.click(summaryBtn);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(summaryBtn).toHaveAttribute("data-copied", "false");
    expect(summaryBtn.textContent).toBe("Copy Summary");
    expect(summaryBtn.className).not.toContain("bg-emerald-50");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  // 13
  it("13. handles copyTextToClipboard rejection safely without throwing or flipping to Copied Summary", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeUsDossier());
    vi.mocked(tearSheet.copyTextToClipboard).mockRejectedValueOnce(
      new Error("ClipboardPermissionDenied"),
    );

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");
    fireEvent.click(summaryBtn);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(tearSheet.copyTextToClipboard).toHaveBeenCalledTimes(1);
    expect(summaryBtn).toHaveAttribute("data-copied", "false");
    expect(summaryBtn.textContent).toBe("Copy Summary");
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  // 14
  it("14. cleans up pending 2000ms timer on unmount and ignores late clipboard resolution after unmount", async () => {
    vi.mocked(api.fetchTickerDossier)
      .mockResolvedValueOnce(makeUsDossier())
      .mockResolvedValueOnce(makeUsDossier());

    // Part A: unmount while 2000ms timer is active -> clearTimeout fires
    const firstRender = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    const btnA = await screen.findByTestId("dossier-copy-summary-btn");
    fireEvent.click(btnA);
    await waitFor(() => {
      expect(btnA).toHaveAttribute("data-copied", "true");
    });

    const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
    clearTimeoutSpy.mockClear();
    firstRender.unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
    clearTimeoutSpy.mockRestore();

    // Part B: unmount before clipboard promise settles -> skips audio/state update
    const deferred = createDeferred<boolean>();
    vi.mocked(tearSheet.copyTextToClipboard).mockReturnValueOnce(
      deferred.promise,
    );
    vi.mocked(deskAudio.playDeskSound).mockClear();

    const secondRender = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    const btnB = await screen.findByTestId("dossier-copy-summary-btn");
    fireEvent.click(btnB);
    secondRender.unmount();

    await act(async () => {
      deferred.resolve(true);
      await Promise.resolve();
    });
    expect(deskAudio.playDeskSound).not.toHaveBeenCalled();
  });

  // 15
  it("15. isolates Copy Summary confirmation state completely from Copy Scenarios state and timers", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeUsDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");
    const scenariosBtn = screen.getByTestId("dossier-copy-scenarios-btn");

    vi.useFakeTimers();
    try {
      // Trigger Copy Summary first -> Copy Scenarios remains untouched
      fireEvent.click(summaryBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(summaryBtn).toHaveAttribute("data-copied", "true");
      expect(summaryBtn.textContent).toBe("Copied Summary");
      expect(scenariosBtn).toHaveAttribute("data-copied", "false");
      expect(scenariosBtn.textContent).toBe("Copy Scenarios");

      // Advance 1000ms then click Copy Scenarios -> both active independently
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      fireEvent.click(scenariosBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(summaryBtn).toHaveAttribute("data-copied", "true");
      expect(scenariosBtn).toHaveAttribute("data-copied", "true");

      // After another 1000ms (t=2000ms), Copy Summary resets while Copy Scenarios stays Copied
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(summaryBtn).toHaveAttribute("data-copied", "false");
      expect(summaryBtn.textContent).toBe("Copy Summary");
      expect(scenariosBtn).toHaveAttribute("data-copied", "true");
      expect(scenariosBtn.textContent).toBe("Copied");

      // After final 1000ms (t=3000ms), Copy Scenarios resets cleanly
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(scenariosBtn).toHaveAttribute("data-copied", "false");
      expect(scenariosBtn.textContent).toBe("Copy Scenarios");
    } finally {
      vi.useRealTimers();
    }
  });

  // 16
  it("16. auto-resets Copy Summary state on ticker switch (NVDA -> 0700.HK) without useEffect setState and extends timer on rapid re-click", async () => {
    vi.mocked(api.fetchTickerDossier)
      .mockResolvedValueOnce(makeUsDossier())
      .mockResolvedValueOnce(makeHkDossier());

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    activeClients.push(qc);

    const { rerender } = render(
      <QueryClientProvider client={qc}>
        <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />
      </QueryClientProvider>,
    );

    const nvdaBtn = await screen.findByTestId("dossier-copy-summary-btn");

    // Verify rapid double-click clears previous timer and restarts full 2000ms window
    vi.useFakeTimers();
    try {
      fireEvent.click(nvdaBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      expect(nvdaBtn).toHaveAttribute("data-copied", "true");

      act(() => {
        vi.advanceTimersByTime(1500);
      });
      fireEvent.click(nvdaBtn);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      // At t=2500ms (1000ms after second click), still Copied Summary
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(nvdaBtn).toHaveAttribute("data-copied", "true");
    } finally {
      vi.useRealTimers();
    }

    // Switch ticker while NVDA Copied Summary is active -> 0700.HK renders uncopied immediately
    rerender(
      <QueryClientProvider client={qc}>
        <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/0700\.hk Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    const hkBtn = screen.getByTestId("dossier-copy-summary-btn");
    expect(hkBtn).toHaveAttribute("data-copied", "false");
    expect(hkBtn.textContent).toBe("Copy Summary");
  });

  // 17
  it("17. keeps Copy Summary mounted and functional when dossier.scenarios is empty (even though Copy Scenarios is hidden)", async () => {
    const emptyScenarioDossier = makeUsDossier({ scenarios: [] });
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      emptyScenarioDossier,
    );

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");
    expect(screen.queryByTestId("dossier-copy-scenarios-btn")).toBeNull();

    fireEvent.click(summaryBtn);
    await waitFor(() => {
      expect(summaryBtn).toHaveAttribute("data-copied", "true");
    });

    const copied = String(
      vi.mocked(tearSheet.copyTextToClipboard).mock.calls[0]?.[0] ?? "",
    );
    expect(copied).toContain("# NVDA — NVIDIA Corporation Executive Summary");
    expect(copied).not.toContain("## Valuation & Outcome Distribution");
    expect(copied).toContain("## Top Catalysts");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Full 13-Layer CI Fortress Static + Rendered DOM & Privacy (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Full 13-Layer CI Fortress static + rendered DOM & privacy audits (3 tests)", () => {
  // 18
  it("18. enforces all 13 CI Fortress layers and 0 sync setState in useEffect on FullResearchDossierPanel.tsx with non-vacuous regex proofs", () => {
    // Non-vacuous positive regex proofs
    expect(AL_GLASS_RE.test(`panel ${["al", "glass"].join("-")}`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(
      COLOR_MIX_RE.test(`${["color", "mix"].join("-")}(in srgb, gold 20%, white)`),
    ).toBe(true);
    expect(LAYER_12A_BRACKET_ALPHA_RE.test("bg-[var(--al-gold)]/15")).toBe(
      true,
    );
    expect(
      Array.from(" border-emerald-500/30 ".matchAll(LAYER_12B_ANY_ALPHA_GLOBAL_RE)),
    ).toHaveLength(1);
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgba(15, 23, 42, 0.5)")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);

    const raw = fs.readFileSync(DOSSIER_PATH, "utf8");
    const stripped = stripTsxComments(raw);

    expect(stripped).not.toMatch(AL_GLASS_RE);
    expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(stripped).not.toMatch(BACKDROP_FILTER_RE);
    expect(stripped).not.toMatch(COLOR_MIX_RE);
    expect(stripped).not.toMatch(LAYER_12A_BRACKET_ALPHA_RE);
    expect(stripped).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(stripped).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(stripped).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    expect(
      Array.from(stripped.matchAll(LAYER_12B_ANY_ALPHA_GLOBAL_RE)),
    ).toEqual([]);

    // Zero synchronous setState inside useEffect
    const effectBodies = extractUseEffectBodies(stripped);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      expect(body).not.toMatch(
        /\bset(?!(?:Timeout|Interval)\b)[A-Z][A-Za-z0-9_]*\s*\(/,
      );
    }
  });

  // 19
  it("19. passes full 13-Layer rendered DOM audit, zero nested interactives, and mobile 390x844 wrap safety across resting, Copied Summary, and Audit tab states", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeUsDossier());

    const { container } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    const summaryBtn = await screen.findByTestId("dossier-copy-summary-btn");
    const actionBar = summaryBtn.parentElement as HTMLElement;
    expect(actionBar.className).toContain("flex-wrap");
    expect(actionBar.className).toContain("al-print-hide");
    expect(actionBar.className).toContain("print:hidden");

    // Resting state DOM audit
    assertDomThirteenLayerClean(container);

    // Active Copied Summary emerald state DOM audit
    fireEvent.click(summaryBtn);
    await waitFor(() => {
      expect(summaryBtn).toHaveAttribute("data-copied", "true");
    });
    expect(summaryBtn.textContent).not.toContain(SINGLE_CHECK_GLYPH);
    expect(summaryBtn.querySelectorAll("svg")).toHaveLength(1);
    assertDomThirteenLayerClean(container);

    // Audit Proof & Raw Data tab DOM audit
    fireEvent.click(
      screen.getByRole("tab", { name: /Audit Proof & Raw Data/i }),
    );
    await screen.findByText("Claim-by-Claim Verification Table");
    assertDomThirteenLayerClean(container);
  });

  // 20
  it("20. enforces privacy hygiene (0 local host paths, 0 personal handles, 0 double checkmarks) across FullResearchDossierPanel.tsx and this 368th suite", () => {
    // Non-vacuous positive checks
    expect(`path ${FORBIDDEN_WIN_PATH}\\workspace`).toContain(
      FORBIDDEN_WIN_PATH,
    );
    expect(`path ${FORBIDDEN_MAC_PATH}workspace`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}workspace`).toContain(
      FORBIDDEN_HOME_PATH,
    );
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`double ${DOUBLE_CHECK_GLYPH}`).toContain(DOUBLE_CHECK_GLYPH);

    for (const [label, filePath] of [
      ["FullResearchDossierPanel.tsx", DOSSIER_PATH],
      ["dossier-copy-summary-and-structured-proof.test.tsx", SELF_SUITE_PATH],
    ] as const) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${label}: Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${label}: macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${label}: Linux path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${label}: personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${label}: double checkmark`).not.toContain(
        DOUBLE_CHECK_GLYPH,
      );
    }
  });
});
