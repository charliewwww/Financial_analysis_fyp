/**
 * MarketPulse Cycle 249 — Track 249C (`377th` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT 14th LAYER REPO-WIDE ZERO-UNSAFE-EXTERNAL-HREF CI FORTRESS Across ALL
 * `159+` Frontend Files (`>= 29` `src/app/` + `>= 92` `src/components/` + `>= 38`
 * `src/lib/`) + End-to-End 5-File Frontend/Backend Citation URL Allow-Listing +
 * Rendered `<SignalsPage />` Inline Quick-Inspect Safe Links & Solid Sources Pill.
 *
 * - Block 1 — Permanent 14th Layer Repo-Wide Zero-Unsafe-External-Href CI Fortress (10 tests):
 *   1. Complete recursive audited file inventory (`>= 29` `app/`, `>= 92` `components/`,
 *      `>= 38` `lib/` = `>= 159` TS/TSX files) & membership of all 5 citation-pipeline files.
 *   2. LAYER 14A (Repo-Wide Zero Literal Unsafe Href & XSS Sink Audit): enforces strictly `0`
 *      literal `javascript:` / `data:` / `vbscript:` / `file:` `href` sinks across ALL `>= 159`
 *      TS/TSX files (stripped & raw) and strictly `0` unauthorized `dangerouslySetInnerHTML`
 *      (allowing strictly ONLY the static anti-FOUC theme bootstrap script in `app/layout.tsx`).
 *   3. LAYER 14A non-vacuous regex proof: catches literal unsafe `href` schemes & XSS sinks
 *      while allowing valid `https://`, internal `/signals/...`, and `#anchor` hrefs.
 *   4. LAYER 14B (Repo-Wide Zero Unguarded Dynamic External Citation Anchors): enforces strictly
 *      `0` unguarded `<a href={(src|source|article|c|item|entry|link).(url|href)}>` or
 *      `<a href={url}>` anchors lacking an HTTP(S) allow-list guard across ALL `>= 159` files,
 *      plus `rel="noopener noreferrer"` verification on `target="_blank"` citation links.
 *   5. LAYER 14B non-vacuous regex proof: proves unguarded `<a href={src.url}>`,
 *      `<a href={article.href}>`, and `<a href={url}>` fixtures ARE caught while guarded
 *      `isSafeHttpCitationUrl(src.url)` anchors and Next.js `<Link href={item.href}>` pass.
 *   6. LAYER 14C (5-File End-to-End Defense-in-Depth Allow-Listing): verifies ALL 5 files
 *      (`CitationDrawer.tsx`, `SignalQuickInspectDrawer.tsx`, `app/signals/page.tsx`,
 *      `backend/app/pipeline/signal_extractor.py`, `backend/app/services/dossier_service.py`)
 *      enforce strict `http://`/`https://` allow-listing + `signals-drawer-sources-pill` craft.
 *   7. Direct runtime verification of `isSafeHttpCitationUrl` across US/HKEX valid URLs and
 *      malicious (`javascript:`, `JAVASCRIPT:`, `data:`, `vbscript:`, `file:`, whitespace/null).
 *   8. Strict Next.js 16 default-only export check on `app/signals/page.tsx` (runtime & AST).
 *   9. Unified Layers 1–13 CI Hygiene Fortress check on `app/signals/page.tsx` simultaneously.
 *  10. Privacy & copy hygiene (`0` local paths, `0` personal handles, `0` double checkmarks)
 *      across all 5 citation-rendering files and this 377th suite.
 *
 * - Block 2 — Rendered `<SignalsPage />` Inline Drawer Safe Links & Sources Pill (10 tests):
 *  11. US (`NVDA`) mixed valid (`https://www.sec.gov/...`) + malicious (`javascript:`,
 *      `JAVASCRIPT:`, `data:`, `vbscript:`) citations: valid clickable `<a>`, `0` unsafe `<a>`,
 *      safe `<span>` titles, and solid `[data-testid="signals-drawer-sources-pill"]` (`5 sources`).
 *  12. HKEX (`0700.HK`) mixed valid (`https://www1.hkexnews.hk/...` + `p. 8`) + `file:///etc/passwd`
 *      + blank URL + embedded-space URL: valid HKEX link, `0` `file:`/unsafe `<a>`, `4 sources`.
 *  13. Singular `1 source` and empty `0 sources` grammar on `signals-drawer-sources-pill`.
 *  14. Prev/Next button & `ArrowRight`/`ArrowLeft` keyboard stepping across US `NVDA` <-> HKEX
 *      `0700.HK` <-> `MSFT` syncing sources pill counts, safe links, and `0` unsafe anchors.
 *  15. `Mark Reviewed` / `Reviewed` HKT triage toggle inside the drawer with HKEX alias sync
 *      (`700.HK` <-> `0700.HK`), solid emerald classes, single SVG, and `Unreviewed` count sync.
 *  16. `Ask Chat` button dispatches `OPEN_EVIDENCE_CHAT_EVENT` with `{ ticker, cardId }` and
 *      dismisses the drawer cleanly across US & HKEX cards.
 *  17. `Escape` key & backdrop click dismissal + body scroll-lock restoration (`overflow`).
 *  18. `Copy Brief` solid emerald feedback with zero unsafe URLs leaked in exported Markdown,
 *      alongside preserved `Open Desk →` and `Open Full Memo` navigation links.
 *  19. Compact View (`SignalRow`) -> inline Quick-Inspect drawer safe links, `signals-drawer-sources-pill`,
 *      `0` malicious `<a>` anchors, and `Escape` dismissal.
 *  20. Full multi-card rendered DOM 14-Layer CI Fortress audit (preserved `bg-black/45 dark:bg-black/65`
 *      scrim, `0` non-scrim `/NN`, `0` `rgba`/`hsla`/hex-alpha/slash-alpha, `0` nested interactives,
 *      `0` unsafe `a[href]` schemes, and `0` privacy leaks).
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

import * as SignalsPageModule from "@/app/signals/page";
import SignalsPage from "@/app/signals/page";
import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";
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
import { clearPinnedTickers } from "@/lib/pinned-tickers-store";
import { clearPortfolioState } from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes } from "@/lib/ticker-notes-store";
import type { AgentSummary, SignalCard } from "@/types/api";

// ── Navigation, Link & API Mocks ─────────────────────────────────────────────

const mockFetchSignals = vi.fn();
const mockFetchAgents = vi.fn();
const mockFetchSignalCard = vi.fn();
const mockFetchPerformance = vi.fn();
const mockFetchWatchlist = vi.fn();
const mockFetchMarketCatalysts = vi.fn();
const mockFetchMarketQuotes = vi.fn();
const mockFetchMarketRegime = vi.fn();
const mockFetchMarketFx = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/signals",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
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

vi.mock("@/lib/api", () => ({
  fetchSignals: (...args: unknown[]) => mockFetchSignals(...args),
  fetchAgents: (...args: unknown[]) => mockFetchAgents(...args),
  fetchSignalCard: (...args: unknown[]) => mockFetchSignalCard(...args),
  fetchPerformance: (...args: unknown[]) => mockFetchPerformance(...args),
  fetchWatchlist: (...args: unknown[]) => mockFetchWatchlist(...args),
  fetchMarketCatalysts: (...args: unknown[]) => mockFetchMarketCatalysts(...args),
  fetchMarketQuotes: (...args: unknown[]) => mockFetchMarketQuotes(...args),
  fetchMarketRegime: (...args: unknown[]) => mockFetchMarketRegime(...args),
  fetchMarketFx: (...args: unknown[]) => mockFetchMarketFx(...args),
  logoUrl: (ticker: string) => `/api/logo/${encodeURIComponent(ticker)}`,
}));

// ── Paths & Permanent 14-Layer CI Fortress Patterns ──────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const LIB_ROOT = path.join(SRC_ROOT, "lib");

const SIGNALS_PAGE_PATH = path.join(APP_ROOT, "signals", "page.tsx");
const LAYOUT_PAGE_PATH = path.join(APP_ROOT, "layout.tsx");
const CITATION_DRAWER_PATH = path.join(COMPONENTS_ROOT, "CitationDrawer.tsx");
const QUICK_INSPECT_DRAWER_PATH = path.join(
  COMPONENTS_ROOT,
  "SignalQuickInspectDrawer.tsx",
);
const BACKEND_SIGNAL_EXTRACTOR_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "pipeline",
  "signal_extractor.py",
);
const BACKEND_DOSSIER_SERVICE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "dossier_service.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "repo-global-14th-layer-zero-unsafe-external-href-ci-fortress.test.tsx",
);

// PERMANENT LAYER 14A: literal unsafe href URI schemes & XSS sinks
const UNSAFE_SCHEME_PATTERN = "(?:javascript|data|vbscript|file)";
const LAYER_14A_LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*${UNSAFE_SCHEME_PATTERN}:|\\{\\s*["'\`]\\s*${UNSAFE_SCHEME_PATTERN}:)`,
  "i",
);
const LAYER_14A_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;

// PERMANENT LAYER 14B: dynamic external citation href expressions on raw <a> tags
const LAYER_14B_DYNAMIC_CITATION_HREF_EXPR_RE =
  /^(?:(?:[A-Za-z_$][\w$]*\.)*(?:src|source|article|c|item|entry|link)\.(?:url|href)(?:\.trim\(\))?|url(?:\.trim\(\))?(?:\s*\|\|\s*["'`][^"'`]*["'`])?)$/;
const LAYER_14B_HTTP_GUARD_RE =
  /\bisSafeHttpCitationUrl\s*\(|\^https\?:\\\/\\\/[^/\s]*\/i\.test\s*\(/;

// Unified Layers 1–13 Fortress Patterns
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
const RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const BRACKET_ALPHA_RE =
  /(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|from|via|to|fill|stroke)-\[[^\]]+\]\/[0-9]{1,2}\b/;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const UNSAFE_DOM_HREF_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;

// Privacy & Copy Hygiene Tokens (constructed dynamically so suite stays 100% clean)
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

// ── Static Scanner Helpers ───────────────────────────────────────────────────

function collectFilesRecursive(dir: string, extPattern: RegExp): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, extPattern));
    } else if (entry.isFile() && extPattern.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

interface ExtractedAnchorTag {
  tag: string;
  line: number;
  startIndex: number;
}

/**
 * Extracts raw JSX `<a ...>` opening tags while respecting `{ ... }` expression
 * nesting and quoted strings (so arrow callbacks like `onClick={(e) => ...}`
 * inside an anchor tag do not prematurely terminate tag parsing).
 */
function extractJsxAnchorTags(source: string): ExtractedAnchorTag[] {
  const tags: ExtractedAnchorTag[] = [];
  const len = source.length;
  let i = 0;
  let line = 1;

  while (i < len) {
    const ch = source[i];
    if (ch === "\n") {
      line += 1;
      i += 1;
      continue;
    }

    if (
      ch === "<" &&
      source[i + 1] === "a" &&
      /[\s/>]/.test(source[i + 2] ?? "")
    ) {
      const startIndex = i;
      const startLine = line;
      let j = i + 2;
      let braceDepth = 0;
      let quote: string | null = null;

      while (j < len) {
        const c = source[j];
        if (c === "\n") line += 1;

        if (quote) {
          if (c === "\\" && j + 1 < len) {
            j += 2;
            continue;
          }
          if (c === quote) quote = null;
          j += 1;
          continue;
        }

        if (c === '"' || c === "'" || c === "`") {
          quote = c;
          j += 1;
          continue;
        }
        if (c === "{") {
          braceDepth += 1;
          j += 1;
          continue;
        }
        if (c === "}" && braceDepth > 0) {
          braceDepth -= 1;
          j += 1;
          continue;
        }
        if (c === ">" && braceDepth === 0) {
          tags.push({
            tag: source.slice(startIndex, j + 1),
            line: startLine,
            startIndex,
          });
          j += 1;
          break;
        }
        j += 1;
      }
      i = j;
      continue;
    }

    i += 1;
  }

  return tags;
}

function extractDynamicHrefExpr(anchorTag: string): string | null {
  const match = /\bhref\s*=\s*\{/.exec(anchorTag);
  if (!match) return null;
  let idx = match.index + match[0].length;
  let depth = 1;
  let expr = "";
  while (idx < anchorTag.length && depth > 0) {
    const ch = anchorTag[idx];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    if (depth > 0) expr += ch;
    idx += 1;
  }
  return expr.trim();
}

/**
 * Permanent Layer 14b audit: flags any `<a href={(src|source|article|c|item|entry|link).(url|href)}>`
 * or `<a href={url}>` anchor in a source string when the file does not enforce an HTTP(S)
 * allow-list URL guard (`isSafeHttpCitationUrl(...)` or `/^https?:\/\//i.test(...)`).
 */
function findUnguardedDynamicCitationAnchors(
  source: string,
  fileLabel: string,
): string[] {
  const stripped = stripCommentsPreserveLines(source);
  const anchors = extractJsxAnchorTags(stripped);
  const violations: string[] = [];

  for (const anchor of anchors) {
    const hrefExpr = extractDynamicHrefExpr(anchor.tag);
    if (!hrefExpr) continue;
    if (!LAYER_14B_DYNAMIC_CITATION_HREF_EXPR_RE.test(hrefExpr)) continue;

    // Check file-level & local window HTTP(S) allow-list guard presence
    const localPrefix = stripped.slice(
      Math.max(0, anchor.startIndex - 2500),
      anchor.startIndex,
    );
    const hasGuard =
      LAYER_14B_HTTP_GUARD_RE.test(localPrefix) ||
      LAYER_14B_HTTP_GUARD_RE.test(stripped);

    if (!hasGuard) {
      violations.push(
        `${fileLabel}:${anchor.line}: unguarded dynamic external citation anchor href={${hrefExpr}}`,
      );
    }
  }

  return violations;
}

function findNonScrimAlphaTokens(text: string): {
  nonScrim: string[];
  scrims: string[];
} {
  const nonScrim: string[] = [];
  const scrims: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  while (match !== null) {
    const token = match[1] ?? "";
    if (token) {
      if (ALLOWED_SCRIM_RE.test(token)) {
        scrims.push(token);
      } else {
        nonScrim.push(token);
      }
    }
    match = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text);
  }
  return { nonScrim, scrims };
}

function assertDomFourteenLayerClean(
  root: HTMLElement,
  options?: { allowBackdropScrim?: boolean },
): void {
  const allowScrim = options?.allowBackdropScrim ?? false;

  // Zero nested interactives
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);

  // Zero double checkmarks & zero privacy leaks in visible DOM text
  const text = root.textContent ?? "";
  expect(text).not.toContain(DOUBLE_CHECK);
  expect(text).not.toContain(FORBIDDEN_WIN_PATH);
  expect(text).not.toContain(FORBIDDEN_MAC_PATH);
  expect(text).not.toContain(FORBIDDEN_HOME_PATH);
  expect(text.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

  // Layer 14: strictly 0 unsafe anchor href schemes in live DOM
  for (const anchor of Array.from(root.querySelectorAll<HTMLAnchorElement>("a"))) {
    const hrefAttr = anchor.getAttribute("href") ?? "";
    expect(
      UNSAFE_DOM_HREF_SCHEME_RE.test(hrefAttr),
      `Unsafe anchor href="${hrefAttr}" rendered in DOM`,
    ).toBe(false);
    if (anchor.getAttribute("target") === "_blank") {
      expect(anchor.getAttribute("rel")).toContain("noopener");
      expect(anchor.getAttribute("rel")).toContain("noreferrer");
    }
  }

  // Layers 1–13 across every element's class and style attributes
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";

    for (const attr of [cls, styleAttr]) {
      expect(attr).not.toMatch(RGBA_HSLA_RE);
      expect(attr).not.toMatch(HEX_ALPHA_RE);
      expect(attr).not.toMatch(SLASH_ALPHA_RE);
      expect(attr).not.toMatch(COLOR_MIX_RE);
      expect(attr).not.toMatch(BACKDROP_FILTER_RE);
    }

    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(BRACKET_ALPHA_RE);

    const { nonScrim, scrims } = findNonScrimAlphaTokens(` ${cls} `);
    expect(nonScrim).toEqual([]);
    if (!allowScrim) {
      expect(scrims).toEqual([]);
    }
  }
}

// ── Shared Realistic US & HKEX Signal Fixtures ───────────────────────────────

const MOCK_AGENTS: AgentSummary[] = [
  {
    id: 1,
    name: "Supply Chain Analyst",
    description: "Supply chain & semiconductor checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 2,
    name: "Value Analyst",
    description: "Valuation & margin-of-safety checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 3,
    name: "Momentum Analyst",
    description: "Trend & technical breakout checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
  {
    id: 4,
    name: "Risk Analyst",
    description: "Downside & concentration checks",
    is_builtin: true,
    created_at: "2026-06-01T00:00:00Z",
    updated_at: null,
  },
];

function makeCard(overrides: Partial<SignalCard>): SignalCard {
  return {
    id: 501,
    ticker: "NVDA",
    run_id: "run-501",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 5,
    one_line: "Blackwell rack deliveries expand datacenter gross margin into 2H.",
    key_catalyst: "CoWoS wafer capacity ramp beats Q3 supply checks.",
    key_risk: "Daily close below $180.00 invalidates near-term breakout.",
    confidence: 0.91,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [],
    sources: [],
    numerical_claims: [],
    sector_context: "AI & Semiconductors",
    analysis_text:
      "## THESIS\nBlackwell rack deliveries expand datacenter gross margin into 2H.",
    created_at: "2026-12-25T12:00:00Z",
    status: "published",
    ...overrides,
  };
}

const NVDA_MIXED_CARD = makeCard({
  id: 501,
  ticker: "NVDA",
  agent_id: 1,
  signal: "BULLISH",
  conviction: 5,
  confidence: 0.91,
  sources: [
    {
      id: "nvda-valid-1",
      title: "NVIDIA FY26 Form 10-K",
      domain: "sec.gov",
      url: "  https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm  ",
      page_number: 42,
      section_path: "Item 7 > Data Center Revenue",
      quote: "Data center compute revenue rose 94% year-over-year.",
      verified: true,
    },
    {
      id: "nvda-xss-1",
      title: "Malicious Lowercase Script Citation",
      domain: "malicious.example",
      url: "javascript:alert(1)",
      quote: "Attempted lowercase script injection payload.",
      verified: false,
    },
    {
      id: "nvda-xss-2",
      title: "Malicious Uppercase Script Citation",
      domain: "malicious.example",
      url: "JAVASCRIPT:void(0)",
      quote: "Attempted uppercase script injection payload.",
      verified: false,
    },
    {
      id: "nvda-xss-3",
      title: "Malicious Data HTML Citation",
      domain: "malicious.example",
      url: "data:text/html,<script>alert(1)</script>",
      quote: "Attempted data URI payload.",
      verified: false,
    },
    {
      id: "nvda-xss-4",
      title: "Malicious VBScript Citation",
      domain: "malicious.example",
      url: "vbscript:msgbox('xss')",
      quote: "Attempted vbscript URI payload.",
      verified: false,
    },
  ],
  created_at: "2026-12-25T12:00:00Z",
});

const HKEX_MIXED_CARD = makeCard({
  id: 502,
  ticker: "0700.HK",
  agent_id: 2,
  signal: "BULLISH",
  conviction: 4,
  confidence: 0.88,
  one_line: "WeChat Video Accounts AI ad load lifts gross margin to 54.2%.",
  analysis_text:
    "## THESIS\nWeChat Video Accounts AI ad load lifts gross margin to 54.2%.",
  sources: [
    {
      id: "hk-valid-1",
      title: "Tencent Holdings 0700.HK Interim Results Filing",
      domain: "hkexnews.hk",
      url: "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
      page_number: 8,
      section_path: "MD&A > Online Advertising",
      quote: "AI-enhanced ad targeting expanded high-margin mix.",
      verified: true,
    },
    {
      id: "hk-file-1",
      title: "Malicious Local File Citation",
      domain: "local.example",
      url: "file:///etc/passwd",
      quote: "Attempted local file scheme link.",
      verified: false,
    },
    {
      id: "hk-blank-1",
      title: "Unlinked Desk Note Citation",
      domain: "desk-note",
      url: "",
      quote: "Internal analyst transcript without external URL.",
      verified: true,
    },
    {
      id: "hk-space-1",
      title: "Malformed Whitespace URL Citation",
      domain: "hkexnews.hk",
      url: "https://www1.hkexnews.hk/bad path/0700.pdf",
      quote: "URL containing embedded space must be neutralized.",
      verified: false,
    },
  ],
  created_at: "2026-12-25T11:30:00Z",
});

const MSFT_SINGLE_SOURCE_CARD = makeCard({
  id: 503,
  ticker: "MSFT",
  agent_id: 3,
  signal: "NEUTRAL",
  conviction: 3,
  confidence: 0.82,
  one_line: "Azure AI workloads balance elevated datacenter depreciation.",
  analysis_text:
    "## THESIS\nAzure AI workloads balance elevated datacenter depreciation.",
  sources: [
    {
      id: "msft-valid-1",
      title: "Microsoft FY26 Form 10-Q",
      domain: "sec.gov",
      url: "https://www.sec.gov/Archives/edgar/data/789019/msft-10q.htm",
      page_number: 19,
      section_path: "Item 2 > Intelligent Cloud",
      quote: "Azure and other cloud services revenue grew 33%.",
      verified: true,
    },
  ],
  created_at: "2026-12-25T11:00:00Z",
});

const EMPTY_SOURCES_CARD = makeCard({
  id: 504,
  ticker: "AAPL",
  agent_id: 4,
  signal: "NEUTRAL",
  conviction: 3,
  confidence: 0.74,
  sources: [],
  article_evidence: [],
  created_at: "2026-12-25T10:30:00Z",
});

let activeClients: QueryClient[] = [];
const originalScrollIntoView = Element.prototype.scrollIntoView;

function renderSignalsPage() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  activeClients.push(qc);
  return render(
    <QueryClientProvider client={qc}>
      <MarketProvider>
        <SignalsPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

function mockCards(items: SignalCard[]): void {
  mockFetchSignals.mockResolvedValue({
    items,
    total: items.length,
    page: 1,
    page_size: 12,
  });
}

function readStoredReviewed(): string[] {
  const raw = window.localStorage.getItem(getCommuteReviewedStorageKey());
  if (!raw) return [];
  return JSON.parse(raw) as string[];
}

function seedReviewed(tickers: string[]): void {
  window.localStorage.setItem(
    getCommuteReviewedStorageKey(),
    JSON.stringify(tickers),
  );
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  Element.prototype.scrollIntoView = vi.fn();

  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

  mockFetchAgents.mockResolvedValue(MOCK_AGENTS);
  mockFetchSignalCard.mockResolvedValue(null);
  mockFetchPerformance.mockResolvedValue(null);
  mockFetchWatchlist.mockResolvedValue([]);
  mockFetchMarketCatalysts.mockResolvedValue({
    as_of: "2026-12-25T12:00:00Z",
    items: [],
  });
  mockFetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US", currency: "USD" },
    scanned_at: 1766664000,
    count: 0,
    rows: [],
  });
  mockFetchMarketRegime.mockResolvedValue(null);
  mockFetchMarketFx.mockResolvedValue({
    pair: "USDHKD",
    rate: 7.78,
    inverse_rate: 1 / 7.78,
    as_of: "2026-12-25T12:00:00Z",
    source: "yfinance",
    cached: true,
  });
  mockCards([NVDA_MIXED_CARD, HKEX_MIXED_CARD, MSFT_SINGLE_SOURCE_CARD]);
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const qc of activeClients) {
    qc.clear();
  }
  activeClients = [];
  window.localStorage.clear();
  window.sessionStorage.clear();
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  document.body.style.overflow = "";
  vi.restoreAllMocks();
  Element.prototype.scrollIntoView = originalScrollIntoView;
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — PERMANENT 14TH LAYER ZERO-UNSAFE-EXTERNAL-HREF FORTRESS (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Permanent 14th Layer Repo-Wide Zero-Unsafe-External-Href CI Fortress (10 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const libFiles = collectFilesRecursive(LIB_ROOT, /\.(?:ts|tsx)$/);
  const allFrontendFiles = [...appFiles, ...componentFiles, ...libFiles];

  // 1
  it("1. verifies complete recursive audited file inventory (>= 29 app, >= 92 components, >= 38 lib) and all 5 citation-pipeline files", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(92);
    expect(libFiles.length).toBeGreaterThanOrEqual(38);
    expect(allFrontendFiles.length).toBeGreaterThanOrEqual(159);

    expect(appFiles).toContain(SIGNALS_PAGE_PATH);
    expect(componentFiles).toContain(CITATION_DRAWER_PATH);
    expect(componentFiles).toContain(QUICK_INSPECT_DRAWER_PATH);
    expect(fs.existsSync(BACKEND_SIGNAL_EXTRACTOR_PATH)).toBe(true);
    expect(fs.existsSync(BACKEND_DOSSIER_SERVICE_PATH)).toBe(true);
  });

  // 2
  it("2. LAYER 14A: enforces strictly 0 literal unsafe href schemes (javascript:/data:/vbscript:/file:) across ALL >= 159 TS/TSX files and locks dangerouslySetInnerHTML strictly to static theme FOUC script", () => {
    const strippedHrefViolations = scanFilesLineByLine(
      allFrontendFiles,
      LAYER_14A_LITERAL_UNSAFE_HREF_RE,
      { stripComments: true },
    );
    const rawHrefViolations = scanFilesLineByLine(
      allFrontendFiles,
      LAYER_14A_LITERAL_UNSAFE_HREF_RE,
      { stripComments: false },
    );
    expect(strippedHrefViolations).toEqual([]);
    expect(rawHrefViolations).toEqual([]);

    // Audit dangerouslySetInnerHTML repo-wide: strictly 0 in components/ & lib/,
    // and ONLY the single static anti-FOUC theme bootstrap script in app/layout.tsx.
    const dangerousHits = scanFilesLineByLine(
      allFrontendFiles,
      LAYER_14A_DANGEROUS_HTML_RE,
      { stripComments: true },
    );
    expect(dangerousHits).toHaveLength(1);
    expect(dangerousHits[0]).toMatch(/^app\/layout\.tsx:\d+:/);

    const layoutSrc = fs.readFileSync(LAYOUT_PAGE_PATH, "utf8");
    const htmlScriptMatch =
      /dangerouslySetInnerHTML\s*=\s*\{\{\s*__html:\s*`([\s\S]*?)`\s*,?\s*\}\}/.exec(
        layoutSrc,
      );
    expect(htmlScriptMatch).not.toBeNull();
    const htmlScriptPayload = htmlScriptMatch?.[1] ?? "";
    expect(htmlScriptPayload).toContain("marketpulse-theme");
    expect(htmlScriptPayload).not.toMatch(/\$\{[^}]*\}/);
  });

  // 3
  it("3. LAYER 14A non-vacuous regex proof: catches literal unsafe href schemes & XSS sinks while allowing safe https/relative/hash hrefs", () => {
    const disallowed = [
      '<a href="javascript:alert(1)">click</a>',
      "<a href='JAVASCRIPT:void(0)'>click</a>",
      '<a href="data:text/html,<script>alert(1)</script>">click</a>',
      '<a href="vbscript:msgbox(1)">click</a>',
      '<a href="file:///etc/passwd">click</a>',
      "<a href={'javascript:alert(1)'}>click</a>",
      '<a href={"data:text/html,hi"}>click</a>',
      "<a href={`vbscript:run()`}>click</a>",
      '<a href="   javascript:alert(1)">click</a>',
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_14A_LITERAL_UNSAFE_HREF_RE.test(sample),
        `Expected Layer 14A regex to reject "${sample}"`,
      ).toBe(true);
    }
    expect(
      LAYER_14A_DANGEROUS_HTML_RE.test(
        '<div dangerouslySetInnerHTML={{ __html: userInput }} />',
      ),
    ).toBe(true);

    const allowed = [
      '<a href="https://www.sec.gov/Archives/edgar/data/1045810/10k.htm">10-K</a>',
      '<a href="https://www1.hkexnews.hk/0700.pdf">HKEX</a>',
      '<Link href="/signals/501">Open Memo</Link>',
      '<a href="#main-content">Skip</a>',
      "<a href={src.url.trim()}>Citation</a>",
    ];
    for (const sample of allowed) {
      expect(
        LAYER_14A_LITERAL_UNSAFE_HREF_RE.test(sample),
        `Expected Layer 14A regex to allow "${sample}"`,
      ).toBe(false);
    }
  });

  // 4
  it("4. LAYER 14B: enforces strictly 0 unguarded dynamic external citation anchors across ALL >= 159 TS/TSX files and verifies rel=noopener noreferrer on target=_blank citation anchors", () => {
    const violations: string[] = [];
    for (const filePath of allFrontendFiles) {
      const source = fs.readFileSync(filePath, "utf8");
      const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      violations.push(...findUnguardedDynamicCitationAnchors(source, relPath));
    }
    expect(violations).toEqual([]);

    // Every target="_blank" anchor across all 3 frontend citation drawer surfaces
    // MUST enforce rel="noopener noreferrer" AND use isSafeHttpCitationUrl(...)
    for (const citationFilePath of [
      SIGNALS_PAGE_PATH,
      CITATION_DRAWER_PATH,
      QUICK_INSPECT_DRAWER_PATH,
    ]) {
      const rel = path.relative(SRC_ROOT, citationFilePath).replace(/\\/g, "/");
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(citationFilePath, "utf8"),
      );
      expect(stripped, `${rel} must guard via isSafeHttpCitationUrl`).toContain(
        "isSafeHttpCitationUrl(",
      );

      const blankAnchors = extractJsxAnchorTags(stripped).filter((a) =>
        /target\s*=\s*["']_blank["']/.test(a.tag),
      );
      expect(blankAnchors.length, `${rel} blank anchor count`).toBeGreaterThanOrEqual(
        1,
      );
      for (const anchor of blankAnchors) {
        expect(
          anchor.tag,
          `${rel}:${anchor.line} missing rel="noopener noreferrer"`,
        ).toMatch(/rel\s*=\s*["'][^"']*noopener[^"']*noreferrer[^"']*["']/);
      }
    }
  });

  // 5
  it("5. LAYER 14B non-vacuous regex proof: catches unguarded <a href={src.url}> / <a href={url}> fixtures while passing guarded isSafeHttpCitationUrl blocks and Next.js <Link>", () => {
    const unguardedFixtures = [
      {
        label: "unguarded-src-url.tsx",
        code: `
          export function Bad({ src }: { src: { url: string; title: string } }) {
            return <a href={src.url} target="_blank" rel="noopener noreferrer">{src.title}</a>;
          }
        `,
      },
      {
        label: "unguarded-article-href.tsx",
        code: `
          export function Bad({ article }: { article: { href: string; title: string } }) {
            return <a href={article.href}>{article.title}</a>;
          }
        `,
      },
      {
        label: "unguarded-url-ident.tsx",
        code: `
          export function Bad({ url, title }: { url: string; title: string }) {
            return <a href={url} target="_blank" rel="noopener noreferrer">{title}</a>;
          }
        `,
      },
      {
        label: "unguarded-source-url-trimmed.tsx",
        code: `
          export function Bad({ source }: { source: { url: string; title: string } }) {
            return <a href={source.url.trim()}>{source.title}</a>;
          }
        `,
      },
    ];

    for (const fixture of unguardedFixtures) {
      const hits = findUnguardedDynamicCitationAnchors(
        fixture.code,
        fixture.label,
      );
      expect(
        hits.length,
        `Expected Layer 14B scanner to catch ${fixture.label}`,
      ).toBe(1);
    }

    const guardedFixture = `
      import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";
      export function Good({ src }: { src: { url: string; title: string } }) {
        return isSafeHttpCitationUrl(src.url) ? (
          <a href={src.url.trim()} target="_blank" rel="noopener noreferrer">{src.title}</a>
        ) : (
          <span>{src.title}</span>
        );
      }
    `;
    expect(
      findUnguardedDynamicCitationAnchors(guardedFixture, "guarded-src.tsx"),
    ).toEqual([]);

    const internalNextLinkFixture = `
      import Link from "next/link";
      export function Nav({ item }: { item: { href: string; label: string } }) {
        return <Link href={item.href}>{item.label}</Link>;
      }
    `;
    expect(
      findUnguardedDynamicCitationAnchors(
        internalNextLinkFixture,
        "internal-link.tsx",
      ),
    ).toEqual([]);
  });

  // 6
  it("6. LAYER 14C: verifies ALL 5 frontend + backend citation files enforce strict http:// / https:// URL allow-listing end-to-end plus solid signals-drawer-sources-pill", () => {
    // 1. Frontend CitationDrawer.tsx
    const citationDrawerSrc = stripCommentsPreserveLines(
      fs.readFileSync(CITATION_DRAWER_PATH, "utf8"),
    );
    expect(citationDrawerSrc).toContain(
      "export function isSafeHttpCitationUrl(",
    );
    expect(citationDrawerSrc).toContain(
      'parsed.protocol !== "http:" && parsed.protocol !== "https:"',
    );
    expect(citationDrawerSrc).toContain(
      "isSafeHttpCitationUrl(activeEntry.src.url)",
    );

    // 2. Frontend SignalQuickInspectDrawer.tsx
    const quickInspectSrc = stripCommentsPreserveLines(
      fs.readFileSync(QUICK_INSPECT_DRAWER_PATH, "utf8"),
    );
    expect(quickInspectSrc).toContain(
      'import { isSafeHttpCitationUrl } from "@/components/CitationDrawer"',
    );
    expect(quickInspectSrc).toContain("isSafeHttpCitationUrl(urlRaw)");
    expect(quickInspectSrc).toContain("isSafeHttpCitationUrl(citation.url)");

    // 3. Frontend app/signals/page.tsx
    const signalsPageSrc = stripCommentsPreserveLines(
      fs.readFileSync(SIGNALS_PAGE_PATH, "utf8"),
    );
    expect(signalsPageSrc).toContain(
      'import { isSafeHttpCitationUrl } from "@/components/CitationDrawer"',
    );
    expect(signalsPageSrc).toContain("isSafeHttpCitationUrl(src.url)");
    expect(signalsPageSrc).toContain("href={src.url.trim()}");
    expect(signalsPageSrc).not.toContain("/^https?:\\/\\//i.test(src.url)");
    expect(signalsPageSrc).toContain('data-testid="signals-drawer-sources-pill"');
    expect(signalsPageSrc).toContain("<FileText");
    expect(signalsPageSrc).toContain(
      "border-[var(--al-outline)] bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-[#1e293b] dark:text-slate-200",
    );

    // 4. Backend signal_extractor.py
    const extractorSrc = fs.readFileSync(BACKEND_SIGNAL_EXTRACTOR_PATH, "utf8");
    expect(extractorSrc).toContain("def _safe_http_url(raw: Any) -> str:");
    expect(extractorSrc).toContain('{"http", "https"}');
    expect(extractorSrc).toContain("urlparse(trimmed)");
    expect(extractorSrc).toContain("_safe_http_url(");

    // 5. Backend dossier_service.py
    const dossierSrc = fs.readFileSync(BACKEND_DOSSIER_SERVICE_PATH, "utf8");
    expect(dossierSrc).toContain(
      "from app.pipeline.signal_extractor import _safe_http_url",
    );
    expect(dossierSrc).toContain("_safe_http_url(src.url)");
    expect(dossierSrc).toContain("_safe_http_url(art.get(");
  });

  // 7
  it("7. validates runtime isSafeHttpCitationUrl allow-list against valid US/HKEX HTTP(S) URLs and malicious URI schemes", () => {
    const validUrls = [
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
      "http://example.com/filing?id=42",
      "  https://www.reuters.com/markets/us/nvda-blackwell  ",
    ];
    for (const url of validUrls) {
      expect(isSafeHttpCitationUrl(url), `Expected valid URL: ${url}`).toBe(
        true,
      );
    }

    const unsafeUrls: Array<string | null | undefined> = [
      "javascript:alert(1)",
      "JAVASCRIPT:void(0)",
      "  javascript:alert(1)  ",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox('xss')",
      "file:///etc/passwd",
      "blob:https://example.com/1234",
      "https://www1.hkexnews.hk/bad path/0700.pdf",
      "https://www.sec.gov/10k\nmalicious",
      "https:///missing-host",
      "/relative/internal/path",
      "ftp://files.example.com/report.pdf",
      "",
      "   ",
      null,
      undefined,
    ];
    for (const url of unsafeUrls) {
      expect(
        isSafeHttpCitationUrl(url),
        `Expected unsafe URL rejected: ${String(url)}`,
      ).toBe(false);
    }
  });

  // 8
  it("8. enforces strict Next.js 16 default-only route export on app/signals/page.tsx (runtime module keys & static syntax)", () => {
    expect(Object.keys(SignalsPageModule)).toEqual(["default"]);
    expect(typeof SignalsPageModule.default).toBe("function");

    const stripped = stripCommentsPreserveLines(
      fs.readFileSync(SIGNALS_PAGE_PATH, "utf8"),
    );
    const namedExports =
      stripped.match(
        /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|\{)/gm,
      ) ?? [];
    expect(namedExports).toEqual([]);
    expect(stripped).toMatch(/export\s+default\s+function\s+SignalsPage\s*\(/);
  });

  // 9
  it("9. enforces unified Layers 1–13 CI Hygiene Fortress on app/signals/page.tsx simultaneously while preserving the dark drawer scrim", () => {
    const raw = fs.readFileSync(SIGNALS_PAGE_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const target of [stripped, raw]) {
      expect(target).not.toMatch(AL_GLASS_RE);
      expect(target).not.toMatch(BACKDROP_BLUR_RE);
      expect(target).not.toMatch(BACKDROP_FILTER_RE);
      expect(target).not.toMatch(COLOR_MIX_RE);
      expect(target).not.toMatch(RGBA_HSLA_RE);
      expect(target).not.toMatch(HEX_ALPHA_RE);
      expect(target).not.toMatch(SLASH_ALPHA_RE);
      expect(target).not.toMatch(TRANSLUCENT_10_15_20_RE);
      expect(target).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(target).not.toMatch(BRACKET_ALPHA_RE);
    }

    const { nonScrim, scrims } = findNonScrimAlphaTokens(stripped);
    expect(nonScrim).toEqual([]);
    expect(scrims).toContain("bg-black/45");
    expect(scrims).toContain("dark:bg-black/65");
  });

  // 10
  it("10. enforces privacy & copy hygiene (0 local host paths, 0 personal handles, 0 duplicate checkmarks) across all 5 citation files and this 377th suite", () => {
    // Non-vacuous positive checks
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`check ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [
      SIGNALS_PAGE_PATH,
      CITATION_DRAWER_PATH,
      QUICK_INSPECT_DRAWER_PATH,
      BACKEND_SIGNAL_EXTRACTOR_PATH,
      BACKEND_DOSSIER_SERVICE_PATH,
      SELF_SUITE_PATH,
    ]) {
      const content = fs.readFileSync(filePath, "utf8");
      const label = path.relative(REPO_ROOT, filePath).replace(/\\/g, "/");
      expect(content, `${label} Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content, `${label} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content, `${label} Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(content.toLowerCase(), `${label} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(content, `${label} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — RENDERED <SignalsPage /> INLINE DRAWER SAFE LINKS & PILL (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Rendered <SignalsPage /> Inline Drawer Safe Links & Sources Pill (10 tests)", () => {
  // 11
  it("11. US (NVDA): renders solid signals-drawer-sources-pill (5 sources), clickable https:// SEC link, and neutralizes javascript:/JAVASCRIPT:/data:/vbscript: citations as non-clickable text", async () => {
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });

    const pill = within(dialog).getByTestId("signals-drawer-sources-pill");
    expect(pill).toHaveTextContent("5 sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    expect(pill.className).toContain("tabular-nums");
    expect(pill.className).toContain("border-[var(--al-outline)]");
    expect(pill.className).toContain("bg-slate-100");
    expect(pill.className).toContain("text-slate-700");
    expect(pill.className).toContain("dark:bg-[#1e293b]");
    expect(pill.className).toContain("dark:text-slate-200");

    const citationsSection = within(dialog).getByRole("region", {
      name: "Grounded citations",
    });

    // Valid https:// SEC citation renders clickable <a> with trimmed href & tabnabbing guard
    const validLink = within(citationsSection).getByRole("link", {
      name: "Open external source NVIDIA FY26 Form 10-K",
    });
    expect(validLink).toHaveAttribute(
      "href",
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
    );
    expect(validLink).toHaveAttribute("target", "_blank");
    expect(validLink).toHaveAttribute("rel", "noopener noreferrer");

    // Strictly ONLY 1 anchor inside citations section (the 1 valid SEC filing)
    expect(citationsSection.querySelectorAll("a")).toHaveLength(1);
    expect(
      citationsSection.querySelectorAll(
        'a[href^="javascript:"], a[href^="JAVASCRIPT:"], a[href^="data:"], a[href^="vbscript:"], a[href^="file:"]',
      ),
    ).toHaveLength(0);

    // Every malicious citation title renders safely as a non-clickable <span>
    for (const maliciousTitle of [
      "Malicious Lowercase Script Citation",
      "Malicious Uppercase Script Citation",
      "Malicious Data HTML Citation",
      "Malicious VBScript Citation",
    ]) {
      const titleNode = within(citationsSection).getByText(maliciousTitle);
      expect(titleNode.tagName).toBe("SPAN");
      expect(titleNode.closest("a")).toBeNull();
    }
  });

  // 12
  it("12. HKEX (0700.HK): renders valid https://www1.hkexnews.hk link + p. 8 pill, neutralizes file:///etc/passwd, blank, and whitespace URLs, and shows 4 sources pill", async () => {
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect 0700.HK signal #502",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });

    const pill = within(dialog).getByTestId("signals-drawer-sources-pill");
    expect(pill).toHaveTextContent("4 sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);

    const pagePill = within(dialog).getByTestId("signals-drawer-citation-page");
    expect(pagePill).toHaveTextContent("p. 8");

    const citationsSection = within(dialog).getByRole("region", {
      name: "Grounded citations",
    });

    const hkexLink = within(citationsSection).getByRole("link", {
      name: "Open external source Tencent Holdings 0700.HK Interim Results Filing",
    });
    expect(hkexLink).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
    );
    expect(hkexLink).toHaveAttribute("target", "_blank");
    expect(hkexLink).toHaveAttribute("rel", "noopener noreferrer");

    // Strictly 1 anchor in the citations list — file:, blank, and space-corrupted URLs emit 0 <a>
    expect(citationsSection.querySelectorAll("a")).toHaveLength(1);
    expect(citationsSection.querySelectorAll('a[href^="file:"]')).toHaveLength(
      0,
    );

    for (const blockedTitle of [
      "Malicious Local File Citation",
      "Unlinked Desk Note Citation",
      "Malformed Whitespace URL Citation",
    ]) {
      const titleNode = within(citationsSection).getByText(blockedTitle);
      expect(titleNode.tagName).toBe("SPAN");
      expect(titleNode.closest("a")).toBeNull();
    }
  });

  // 13
  it("13. renders exact singular '1 source' and empty '0 sources' grammar on signals-drawer-sources-pill", async () => {
    mockCards([MSFT_SINGLE_SOURCE_CARD, EMPTY_SOURCES_CARD]);
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect MSFT signal #503",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const pill = within(dialog).getByTestId("signals-drawer-sources-pill");
    expect(pill.textContent?.trim()).toBe("1 source");
    expect(pill.textContent).not.toContain("1 sources");

    // Step to AAPL (0 sources) -> exact "0 sources" + calm empty fallback
    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(
      within(dialog).getByTestId("signals-drawer-sources-pill").textContent?.trim(),
    ).toBe("0 sources");
    expect(
      within(dialog).getByText(
        "No grounded citations attached to this signal card.",
      ),
    ).toBeInTheDocument();
  });

  // 14
  it("14. updates sources pill count, safe links, and zero-unsafe-anchor guarantee smoothly across Prev/Next buttons and ArrowLeft/ArrowRight stepping", async () => {
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const getCitationsSection = () =>
      within(dialog).getByRole("region", { name: "Grounded citations" });

    // 1 / 3: NVDA (5 sources, 1 safe link)
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "1 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-sources-pill"),
    ).toHaveTextContent("5 sources");
    expect(getCitationsSection().querySelectorAll("a")).toHaveLength(1);

    // Next button -> 2 / 3: 0700.HK (4 sources, 1 safe HKEX link)
    fireEvent.click(within(dialog).getByRole("button", { name: /next signal/i }));
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-sources-pill"),
    ).toHaveTextContent("4 sources");
    expect(
      within(getCitationsSection()).getByRole("link", {
        name: /Tencent Holdings 0700\.HK/i,
      }),
    ).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
    );
    expect(getCitationsSection().querySelectorAll("a")).toHaveLength(1);

    // ArrowRight -> 3 / 3: MSFT (1 source, 1 safe SEC link)
    fireEvent.keyDown(document, { key: "ArrowRight" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "3 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-sources-pill"),
    ).toHaveTextContent("1 source");
    expect(getCitationsSection().querySelectorAll("a")).toHaveLength(1);

    // Previous button -> back to 2 / 3: 0700.HK
    fireEvent.click(
      within(dialog).getByRole("button", { name: /previous signal/i }),
    );
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "2 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-sources-pill"),
    ).toHaveTextContent("4 sources");

    // ArrowLeft -> back to 1 / 3: NVDA
    fireEvent.keyDown(document, { key: "ArrowLeft" });
    expect(within(dialog).getByTestId("quick-inspect-position")).toHaveTextContent(
      "1 / 3",
    );
    expect(
      within(dialog).getByTestId("signals-drawer-sources-pill"),
    ).toHaveTextContent("5 sources");
    expect(getCitationsSection().querySelectorAll("a")).toHaveLength(1);
  });

  // 15
  it("15. preserves Mark Reviewed / Reviewed HKT triage toggle with HKEX alias sync (700.HK <-> 0700.HK) and solid emerald feedback", async () => {
    seedReviewed(["700.HK"]);
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderSignalsPage();

    expect(
      await screen.findByTestId("signals-filter-unreviewed"),
    ).toHaveTextContent("Unreviewed (2)");

    fireEvent.click(
      screen.getByRole("button", { name: "Quick inspect 0700.HK signal #502" }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const reviewedBtn = within(dialog).getByTestId("signals-drawer-reviewed-btn");

    // 700.HK alias matches 0700.HK card
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewedBtn).toHaveTextContent("Reviewed");
    expect(reviewedBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(reviewedBtn.className).toContain("border-emerald-300");
    expect(reviewedBtn.className).toContain("dark:bg-[#0f2922]");

    // Unmark -> clears alias & updates Unreviewed 2 -> 3
    fireEvent.click(reviewedBtn);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "false");
    expect(reviewedBtn).toHaveTextContent("Mark Reviewed");
    expect(readStoredReviewed()).toEqual([]);
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (3)",
    );

    // Re-mark -> persists canonical 0700.HK & plays complete cue
    soundSpy.mockClear();
    fireEvent.click(reviewedBtn);
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(reviewedBtn).toHaveAttribute("aria-pressed", "true");
    expect(readStoredReviewed()).toEqual(["0700.HK"]);
    expect(screen.getByTestId("signals-filter-unreviewed")).toHaveTextContent(
      "Unreviewed (2)",
    );
  });

  // 16
  it("16. dispatches OPEN_EVIDENCE_CHAT_EVENT on Ask Chat and closes the inline drawer cleanly", async () => {
    const received: OpenEvidenceChatDetail[] = [];
    const listener = (event: Event) => {
      received.push((event as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    try {
      renderSignalsPage();

      fireEvent.click(
        await screen.findByRole("button", {
          name: "Quick inspect NVDA signal #501",
        }),
      );

      const dialog = await screen.findByRole("dialog", {
        name: /signal quick inspect/i,
      });
      fireEvent.click(within(dialog).getByRole("button", { name: /ask chat/i }));

      expect(received).toEqual([{ ticker: "NVDA", cardId: 501 }]);
      await waitFor(() => {
        expect(
          screen.queryByRole("dialog", { name: /signal quick inspect/i }),
        ).not.toBeInTheDocument();
      });
    } finally {
      window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    }
  });

  // 17
  it("17. dismisses cleanly via Escape key and backdrop scrim click while restoring document.body overflow", async () => {
    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(document.body.style.overflow).toBe("hidden");

    // Clicking inside dialog keeps it open
    fireEvent.mouseDown(dialog);
    expect(
      screen.getByRole("dialog", { name: /signal quick inspect/i }),
    ).toBeInTheDocument();

    // Pressing Escape dismisses drawer and restores scroll lock
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe("");

    // Re-open and dismiss via backdrop click
    fireEvent.click(
      screen.getByRole("button", { name: "Quick inspect 0700.HK signal #502" }),
    );
    const secondDialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const backdrop = secondDialog.parentElement as HTMLElement;
    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");

    fireEvent.mouseDown(backdrop);
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe("");
  });

  // 18
  it("18. copies sanitized Markdown brief with zero unsafe URI schemes leaked and preserves Open Desk and Open Full Memo links", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    renderSignalsPage();

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const footer = within(dialog).getByTestId("signals-drawer-footer");

    const copyBtn = within(footer).getByRole("button", { name: /copy brief/i });
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const markdown = copySpy.mock.calls[0]?.[0] ?? "";
    expect(markdown).toContain(
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
    );
    expect(markdown).not.toMatch(/javascript:/i);
    expect(markdown).not.toMatch(/data:text\/html/i);
    expect(markdown).not.toMatch(/vbscript:/i);
    expect(markdown).not.toMatch(/file:\/\/\//i);

    expect(copyBtn).toHaveTextContent("Copied brief");
    expect(copyBtn.className).toContain("border-emerald-300");
    expect(copyBtn.className).toContain("bg-emerald-50");
    expect(copyBtn.className).toContain("dark:bg-[#0d241b]");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    expect(
      within(footer).getByTestId("signals-drawer-open-desk-link"),
    ).toHaveAttribute("href", "/tickers?ticker=NVDA");
    expect(
      within(footer).getByRole("link", { name: /open full memo/i }),
    ).toHaveAttribute("href", "/signals/501");
  });

  // 19
  it("19. works end-to-end from Compact View, displaying safe HKEX links, 0 malicious anchors, and solid sources pill", async () => {
    renderSignalsPage();

    await screen.findByRole("button", {
      name: "Quick inspect NVDA signal #501",
    });
    fireEvent.click(screen.getByRole("button", { name: /compact/i }));

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect 0700.HK signal #502",
      }),
    );

    const dialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    expect(
      within(dialog).getByTestId("signals-drawer-sources-pill"),
    ).toHaveTextContent("4 sources");

    const citationsSection = within(dialog).getByRole("region", {
      name: "Grounded citations",
    });
    expect(citationsSection.querySelectorAll("a")).toHaveLength(1);
    expect(
      within(citationsSection).getByRole("link", {
        name: /Tencent Holdings 0700\.HK/i,
      }),
    ).toHaveAttribute(
      "href",
      "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
    );
    expect(
      within(citationsSection).getByText("Malicious Local File Citation").closest("a"),
    ).toBeNull();

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: /signal quick inspect/i }),
      ).not.toBeInTheDocument();
    });
  });

  // 20
  it("20. passes exhaustive 14-Layer live DOM fortress audit across US & HKEX drawers (preserved scrim, 0 non-scrim /NN, 0 rgba/hsla/slash-alpha, 0 nested interactives, 0 unsafe hrefs)", async () => {
    renderSignalsPage();

    // 1. Audit US NVDA inline drawer + backdrop scrim
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Quick inspect NVDA signal #501",
      }),
    );

    const nvdaDialog = await screen.findByRole("dialog", {
      name: /signal quick inspect/i,
    });
    const backdrop = nvdaDialog.parentElement as HTMLElement;
    expect(backdrop.className).toContain("bg-black/45");
    expect(backdrop.className).toContain("dark:bg-black/65");
    assertDomFourteenLayerClean(backdrop, { allowBackdropScrim: true });
    assertDomFourteenLayerClean(document.body, { allowBackdropScrim: true });

    // 2. Step to HKEX 0700.HK & toggle Mark Reviewed -> re-audit full body
    fireEvent.click(
      within(nvdaDialog).getByRole("button", { name: /next signal/i }),
    );
    fireEvent.click(
      within(nvdaDialog).getByTestId("signals-drawer-reviewed-btn"),
    );
    expect(
      within(nvdaDialog).getByTestId("signals-drawer-sources-pill"),
    ).toHaveTextContent("4 sources");

    assertDomFourteenLayerClean(backdrop, { allowBackdropScrim: true });
    assertDomFourteenLayerClean(document.body, { allowBackdropScrim: true });
  });
});
