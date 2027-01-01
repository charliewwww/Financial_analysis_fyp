/**
 * Cycle 246 — Track 246B (`367th` Vitest Suite, EXACTLY `20` tests):
 * Backend `signal_extractor.py` Security / HKEX Canonicalization / Finite-Guard
 * Static Contracts + Frontend `<SignalCardItem />` Cited Sources Count Pill
 * (`signal-card-source-count-pill`), US/HKEX Parity, Action Coexistence, Zero
 * Nested Interactives, Mobile `390x844` Safety & 13-Layer CI Fortress Audits.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SignalCardItem } from "@/components/SignalCard";
import * as chatEvents from "@/lib/chat-events";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import {
  clearPinnedTickers,
  readPinnedTickers,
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

const REPO_ROOT = path.resolve(__dirname, "../../..");
const SIGNAL_EXTRACTOR_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "pipeline",
  "signal_extractor.py",
);
const BACKEND_TEST_PY_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_signal_extractor_security_and_hkex.py",
);
const SIGNAL_CARD_TSX_PATH = path.resolve(
  __dirname,
  "../components/SignalCard.tsx",
);
const SELF_TEST_TSX_PATH = path.resolve(
  __dirname,
  "signal-extractor-security-and-card-sources-pill.test.tsx",
);

// 13-Layer CI Fortress regexes (constructed cleanly so this test file stays 100% clean)
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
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

function findNonScrimAlphaTokens(text: string): string[] {
  const matches: string[] = [];
  ANY_ALPHA_UTILITY_GLOBAL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ANY_ALPHA_UTILITY_GLOBAL_RE.exec(text)) !== null) {
    const token = m[1] ?? "";
    if (token && !ALLOWED_SCRIM_RE.test(token)) {
      matches.push(token);
    }
  }
  return matches;
}

function assertDomThirteenLayerFortress(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  for (const el of [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))]) {
    const cls = el.getAttribute("class") ?? "";
    const styleAttr = el.getAttribute("style") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RGBA_HSLA_RE);
    expect(cls).not.toMatch(HEX_ALPHA_RE);
    expect(cls).not.toMatch(SLASH_ALPHA_RE);
    expect(findNonScrimAlphaTokens(cls)).toEqual([]);

    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_HSLA_RE);
    expect(styleAttr).not.toMatch(HEX_ALPHA_RE);
    expect(styleAttr).not.toMatch(SLASH_ALPHA_RE);
  }
}

function makeSources(count: number, prefix = "src"): SignalSource[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${prefix}-${idx + 1}`,
    url: `https://www.sec.gov/filing/${prefix}-${idx + 1}`,
    title: `Institutional Filing #${idx + 1}`,
    domain: "sec.gov",
    verified: idx !== count - 1 || count === 1,
    ...(idx === 0
      ? { section_path: "MD&A > Revenue", page_number: 12 }
      : {}),
  }));
}

function makeCard(overrides: Partial<SignalCard> = {}): SignalCard {
  return {
    id: 2461,
    ticker: "NVDA",
    run_id: "run-246b",
    agent_id: 1,
    signal: "BULLISH",
    conviction: 4,
    one_line:
      "Blackwell rack deliveries sustain hyperscaler datacenter margin expansion.",
    key_catalyst: "Hyperscaler capex rose 18% YoY alongside CoWoS wafer ramp.",
    key_risk: "Daily close below $180.00 invalidates breakout structure.",
    confidence: 0.88,
    signal_type: "FUNDAMENTAL_SHIFT",
    conviction_stated: true,
    validation_score: "PASSED",
    supply_chain_impact: [
      { ticker: "TSM", direction: "▲", reason: "CoWoS wafer expansion" },
    ],
    sources: makeSources(2),
    numerical_claims: [],
    sector_context: "AI Semiconductors",
    created_at: "2026-12-25T22:00:00Z",
    status: "published",
    ...overrides,
  };
}

function clearReviewedStore(): void {
  window.localStorage.removeItem(getCommuteReviewedStorageKey());
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  window.localStorage.clear();
  clearReviewedStore();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearReviewedStore();
  clearPinnedTickers();
  clearPortfolioState();
  clearTickerNotes();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ── Block 1: Backend signal_extractor.py Static Contracts (5 tests) ──────────

describe("Block 1 — Backend signal_extractor.py security, HKEX & numeric guard contracts", () => {
  // 1
  it("1. defines _safe_http_url allowing strictly http/https hostnames via urlparse and wires it into build_sources and build_enriched_sources", () => {
    const src = fs.readFileSync(SIGNAL_EXTRACTOR_PY_PATH, "utf8");
    expect(src).toMatch(/def _safe_http_url\(raw:\s*Any\)\s*->\s*str:/);
    expect(src).toContain('{"http", "https"}');
    expect(src).toContain("parsed.hostname");

    const buildSourcesSlice = src.slice(
      src.indexOf("def build_sources("),
      src.indexOf("def _currency_prefix_for_ticker("),
    );
    expect(buildSourcesSlice).toContain("_safe_http_url(");

    const enrichedSlice = src.slice(
      src.indexOf("def build_enriched_sources("),
      src.indexOf("_TECHNICAL_CLAIM_TYPES"),
    );
    expect(enrichedSlice).toContain("_safe_http_url(");
  });

  // 2
  it("2. imports _canonicalize_ticker from app.services.prediction_resolver and canonicalizes draft.ticker in from_pipeline_state", () => {
    const src = fs.readFileSync(SIGNAL_EXTRACTOR_PY_PATH, "utf8");
    expect(src).toContain(
      "from app.services.prediction_resolver import _canonicalize_ticker",
    );

    const fromStateSlice = src.slice(src.indexOf("def from_pipeline_state("));
    expect(fromStateSlice).toContain(
      "canonical_ticker = _canonicalize_ticker(ticker)",
    );
    expect(fromStateSlice).toContain("ticker=canonical_ticker");
  });

  // 3
  it("3. defines _safe_confidence and _safe_conviction rejecting bool/NaN/Inf via math.isfinite and wires them into from_pipeline_state and cap_confidence_for_missing_evidence", () => {
    const src = fs.readFileSync(SIGNAL_EXTRACTOR_PY_PATH, "utf8");
    expect(src).toContain("import math");
    expect(src).toMatch(/def _safe_confidence\(/);
    expect(src).toMatch(/def _safe_conviction\(/);
    expect(src).toContain("isinstance(value, bool)");
    expect(src).toContain("math.isfinite(");
    expect(src).toContain("max(0.0, min(1.0, scaled))");
    expect(src).toContain("max(1, min(5,");

    const capSlice = src.slice(
      src.indexOf("def cap_confidence_for_missing_evidence("),
      src.indexOf("def _mention_ratio("),
    );
    expect(capSlice).toContain("_safe_confidence(");

    const fromStateSlice = src.slice(src.indexOf("def from_pipeline_state("));
    expect(fromStateSlice).toContain("_safe_confidence(");
    expect(fromStateSlice).toContain("_safe_conviction(");
  });

  // 4
  it("4. guards _CONVICTION_RE for multi-digit/negative inputs, defensively handles empty extract_signal/extract_conviction, and keeps raw_pipeline_state confidence_score finite", () => {
    const src = fs.readFileSync(SIGNAL_EXTRACTOR_PY_PATH, "utf8");
    expect(src).toContain("(-?\\d+)");

    const extractSignalSlice = src.slice(
      src.indexOf("def extract_signal("),
      src.indexOf("def extract_conviction("),
    );
    expect(extractSignalSlice).toContain("if not isinstance(text, str)");

    const rawStateSlice = src.slice(
      src.indexOf("def build_raw_pipeline_state("),
      src.indexOf("def cap_confidence_for_missing_evidence("),
    );
    expect(rawStateSlice).toContain("math.isfinite(raw_conf_score)");
  });

  // 5
  it("5. pairs with backend/tests/test_signal_extractor_security_and_hkex.py containing exactly 5 pytest test functions", () => {
    const pyTestSrc = fs.readFileSync(BACKEND_TEST_PY_PATH, "utf8");
    const testDefs = pyTestSrc.match(/^def test_[a-zA-Z0-9_]+\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(pyTestSrc).toContain("_safe_http_url");
    expect(pyTestSrc).toContain("build_enriched_sources");
    expect(pyTestSrc).toContain("0700.HK");
    expect(pyTestSrc).toContain("0005.HK");
    expect(pyTestSrc).toContain("_safe_confidence");
  });
});

// ── Block 2: <SignalCardItem /> Cited Sources Count Pill RTL Tests (10 tests) ─

describe("Block 2 — SignalCardItem cited sources count pill & coexistence", () => {
  // 6
  it("6. hides signal-card-source-count-pill completely when card.sources is empty ([] — zero clutter)", () => {
    render(<SignalCardItem card={makeCard({ id: 24601, sources: [] })} />);

    expect(
      screen.queryByTestId("signal-card-source-count-pill"),
    ).not.toBeInTheDocument();
  });

  // 7
  it("7. hides signal-card-source-count-pill cleanly when card.sources is null, undefined, or non-array runtime data", () => {
    const { rerender } = render(
      <SignalCardItem card={makeCard({ id: 24602, sources: null })} />,
    );
    expect(
      screen.queryByTestId("signal-card-source-count-pill"),
    ).not.toBeInTheDocument();

    rerender(
      <SignalCardItem
        card={makeCard({
          id: 24602,
          sources: undefined as unknown as SignalCard["sources"],
        })}
      />,
    );
    expect(
      screen.queryByTestId("signal-card-source-count-pill"),
    ).not.toBeInTheDocument();

    rerender(
      <SignalCardItem
        card={makeCard({
          id: 24602,
          sources: "malformed" as unknown as SignalCard["sources"],
        })}
      />,
    );
    expect(
      screen.queryByTestId("signal-card-source-count-pill"),
    ).not.toBeInTheDocument();
  });

  // 8
  it("8. renders singular '1 source' pill with FileText SVG, tabular-nums, and solid neutral editorial classes", () => {
    render(
      <SignalCardItem
        card={makeCard({ id: 24603, sources: makeSources(1) })}
        deskLabel="Supply Chain"
      />,
    );

    const pill = screen.getByTestId("signal-card-source-count-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill.textContent?.trim()).toBe("1 source");
    expect(pill).toHaveAttribute("title", "1 cited source");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    expect(pill.className).toContain("tabular-nums");
    expect(pill.className).toContain("border-[var(--al-outline)]");
    expect(pill.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(pill.className).toContain("text-[var(--al-on-surface-muted)]");
  });

  // 9
  it("9. renders plural '4 sources' pill counting all cited sources accurately regardless of verified flag", () => {
    const fourMixed: SignalSource[] = [
      {
        id: "1",
        url: "https://www.sec.gov/nvda-10q",
        title: "Form 10-Q",
        domain: "sec.gov",
        verified: true,
      },
      {
        id: "2",
        url: "https://www.reuters.com/nvda",
        title: "Reuters Wire",
        domain: "reuters.com",
        verified: true,
      },
      {
        id: "3",
        url: "https://finance.yahoo.com/quote/NVDA",
        title: "Yahoo Finance OHLCV",
        domain: "finance.yahoo.com",
      },
      {
        id: "4",
        url: "https://blog.example/note",
        title: "Channel Note",
        domain: "blog.example",
        verified: false,
      },
    ];

    render(
      <SignalCardItem card={makeCard({ id: 24604, sources: fourMixed })} />,
    );

    const pill = screen.getByTestId("signal-card-source-count-pill");
    expect(pill.textContent?.trim()).toBe("4 sources");
    expect(pill).toHaveAttribute("title", "4 cited sources");
    expect(pill.querySelectorAll("svg")).toHaveLength(1);
    // Verified badge in provenance footer still reports 3 verified sources independently
    expect(
      screen.getByTestId("signal-card-verified-sources-24604"),
    ).toHaveTextContent("3");
  });

  // 10
  it("10. renders metadata strip and source count pill even when deskLabel, signal_type, horizons, and verifiedOutcome are all omitted", () => {
    render(
      <SignalCardItem
        card={makeCard({
          id: 24605,
          signal_type: "",
          horizons: undefined,
          sources: makeSources(2),
        })}
      />,
    );

    const pill = screen.getByTestId("signal-card-source-count-pill");
    expect(pill).toBeInTheDocument();
    expect(pill.textContent?.trim()).toBe("2 sources");
    expect(screen.queryByTestId("signal-card-desk-badge")).not.toBeInTheDocument();
  });

  // 11
  it("11. renders US (NVDA) card with source count pill alongside desk badge, verified outcome, verified proof pill, and PageIndex badge", () => {
    render(
      <SignalCardItem
        card={makeCard({
          id: 24606,
          ticker: "NVDA",
          sources: makeSources(4),
        })}
        deskLabel="Supply Chain"
        verifiedOutcome="correct"
      />,
    );

    expect(screen.getByText("NVDA")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-desk-badge")).toHaveTextContent(
      "Supply Chain",
    );
    expect(screen.getByTestId("signal-card-outcome-24606")).toHaveTextContent(
      "Correct",
    );
    const pill = screen.getByTestId("signal-card-source-count-pill");
    expect(pill.textContent?.trim()).toBe("4 sources");
    expect(pill.parentElement).toBe(
      screen.getByTestId("signal-card-desk-badge").parentElement,
    );
    expect(screen.getByTestId("signal-card-pageindex-24606")).toHaveTextContent(
      "p. 12",
    );
  });

  // 12
  it("12. renders HKEX (0700.HK) card with bilingual thesis, HKEX In Book canonicalization, and '3 sources' pill cleanly", () => {
    upsertPortfolioHolding({
      ticker: "700.HK",
      shares: 200,
      avgCost: 355,
      currency: "HKD",
    });

    const hkCard = makeCard({
      id: 24607,
      ticker: "0700.HK",
      one_line: "騰訊視頻號 AI 廣告轉化率加速提升，毛利率擴張。",
      key_catalyst: "WeChat Mini-Shop GMV ramps into Q4.",
      key_risk: "Southbound outflow break below HK$485.00.",
      sources: makeSources(3, "hkex"),
    });

    render(<SignalCardItem card={hkCard} deskLabel="Value" />);

    expect(screen.getByText("0700.HK")).toBeInTheDocument();
    expect(screen.getByTestId("signal-card-in-book-24607")).toHaveTextContent(
      "In Book",
    );
    expect(
      screen.getByTestId("signal-card-source-count-pill").textContent?.trim(),
    ).toBe("3 sources");
  });

  // 13
  it("13. coexists cleanly with 1-click Pin / Pinned toggle without disturbing the cited sources pill", () => {
    render(
      <SignalCardItem
        card={makeCard({ id: 24608, ticker: "NVDA", sources: makeSources(2) })}
      />,
    );

    const pinBtn = screen.getByTestId("signal-card-pin-24608");
    fireEvent.click(pinBtn);

    expect(pinBtn).toHaveAttribute("aria-pressed", "true");
    expect(pinBtn).toHaveTextContent("Pinned");
    expect(readPinnedTickers()).toEqual(["NVDA"]);
    expect(
      screen.getByTestId("signal-card-source-count-pill").textContent?.trim(),
    ).toBe("2 sources");
  });

  // 14
  it("14. coexists cleanly with 1-click Copy Brief and Save Note actions while keeping the sources pill intact", async () => {
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    render(
      <SignalCardItem
        card={makeCard({ id: 24609, ticker: "NVDA", sources: makeSources(4) })}
        deskLabel="Momentum"
      />,
    );

    const copyBtn = screen.getByTestId("signal-card-copy-24609");
    const noteBtn = screen.getByTestId("signal-card-note-24609");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    fireEvent.click(noteBtn);

    expect(copySpy).toHaveBeenCalledTimes(1);
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn.textContent?.trim()).toBe("Copied");
    expect(copyBtn.textContent).not.toContain("\u2713");

    expect(noteBtn).toHaveAttribute("data-saved", "true");
    expect(noteBtn.textContent?.trim()).toBe("Saved");
    expect(getTickerNote("NVDA")).not.toBeNull();
    expect(
      screen.getByTestId("signal-card-source-count-pill").textContent?.trim(),
    ).toBe("4 sources");
  });

  // 15
  it("15. coexists cleanly with Mark Reviewed, Quick Inspect, Ask Desk, and 30s instant brief actions", () => {
    const onQuickInspect = vi.fn();
    const onQuickBrief = vi.fn();
    const chatSpy = vi.spyOn(chatEvents, "openEvidenceChat");
    const card = makeCard({
      id: 24610,
      ticker: "0700.HK",
      sources: makeSources(1, "hk"),
    });

    render(
      <SignalCardItem
        card={card}
        deskLabel="Risk"
        onQuickInspect={onQuickInspect}
        onQuickBrief={onQuickBrief}
      />,
    );

    const reviewBtn = screen.getByTestId("signal-card-review-24610");
    fireEvent.click(reviewBtn);
    expect(reviewBtn).toHaveAttribute("aria-pressed", "true");
    expect(reviewBtn.textContent?.trim()).toBe("Reviewed");
    expect(screen.getByTestId("signal-card-reviewed-badge")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("signal-card-inspect-24610"));
    expect(onQuickInspect).toHaveBeenCalledWith(card);

    fireEvent.click(screen.getByTestId("signal-card-ask-24610"));
    expect(chatSpy).toHaveBeenCalledWith({ ticker: "0700.HK", cardId: 24610 });

    fireEvent.click(screen.getByTestId("signal-card-30s-btn"));
    expect(onQuickBrief).toHaveBeenCalledWith("0700.HK");

    expect(
      screen.getByTestId("signal-card-source-count-pill").textContent?.trim(),
    ).toBe("1 source");
  });
});

// ── Block 3: Zero Nested Interactives, Mobile Wrap & 13-Layer Fortress (5 tests)

describe("Block 3 — Zero nested interactives, mobile 390x844 safety & 13-Layer CI Fortress", () => {
  // 16
  it("16. enforces strict 0 nested interactives (a button, button a, a a, button button) and single card Link wrapping the non-interactive sources pill", () => {
    const { container } = render(
      <SignalCardItem
        card={makeCard({ id: 24611, sources: makeSources(4) })}
        deskLabel="Supply Chain"
        verifiedOutcome="pending"
        onQuickInspect={vi.fn()}
        onQuickBrief={vi.fn()}
      />,
    );

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/signals/24611");

    const pill = screen.getByTestId("signal-card-source-count-pill");
    expect(pill.tagName).toBe("SPAN");
    expect(pill.closest("a")).toBe(links[0]);
    expect(pill.querySelectorAll("a, button")).toHaveLength(0);
  });

  // 17
  it("17. enforces 390x844 mobile zero-overflow wrap safety on card root, metadata strip, source count pill, and action buttons", () => {
    const { container } = render(
      <SignalCardItem
        card={makeCard({ id: 24612, ticker: "0700.HK", sources: makeSources(4) })}
        deskLabel="Supply Chain"
        deskSplit={{ bullish: 3, neutral: 1, bearish: 1 }}
        verifiedOutcome="correct"
        onQuickInspect={vi.fn()}
        onQuickBrief={vi.fn()}
      />,
    );

    const cardRoot = container.querySelector<HTMLElement>('[data-slot="card"]');
    expect(cardRoot?.className).toContain("min-w-0");
    expect(cardRoot?.className).toContain("max-w-full");

    const pill = screen.getByTestId("signal-card-source-count-pill");
    expect(pill.className).toContain("min-w-0");
    expect(pill.className).toContain("max-w-full");
    expect(pill.className).toContain("shrink-0");
    expect(pill.className).toContain("whitespace-nowrap");
    expect(pill.parentElement?.className).toContain("flex-wrap");
    expect(pill.parentElement?.className).toContain("min-w-0");
    expect(pill.parentElement?.className).toContain("max-w-full");

    for (const btn of Array.from(container.querySelectorAll("button"))) {
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
    }
  });

  // 18
  it("18. passes complete static 13-Layer CI Fortress audit on SignalCard.tsx (0 glass/blur/color-mix/non-scrim alpha/rgba/hsla/hex-alpha/slash-alpha)", () => {
    const stripped = stripTsxComments(
      fs.readFileSync(SIGNAL_CARD_TSX_PATH, "utf8"),
    );

    expect(stripped).not.toMatch(AL_GLASS_RE);
    expect(stripped).not.toMatch(BACKDROP_BLUR_RE);
    expect(stripped).not.toMatch(COLOR_MIX_RE);
    expect(stripped).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(stripped).not.toMatch(RGBA_HSLA_RE);
    expect(stripped).not.toMatch(HEX_ALPHA_RE);
    expect(stripped).not.toMatch(SLASH_ALPHA_RE);
    expect(findNonScrimAlphaTokens(stripped)).toEqual([]);

    const effectBodies = extractUseEffectBodies(stripped);
    expect(effectBodies.length).toBeGreaterThan(0);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
    }
  });

  // 19
  it("19. passes complete rendered DOM 13-Layer CI Fortress audit across US (NVDA) and HKEX (0700.HK) cards in resting and active states", async () => {
    vi.spyOn(tearSheet, "copyTextToClipboard").mockResolvedValue(true);
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 100,
      avgCost: 350,
      currency: "HKD",
    });

    const { container } = render(
      <div>
        <SignalCardItem
          card={makeCard({ id: 24613, ticker: "NVDA", sources: makeSources(1) })}
          deskLabel="Supply Chain"
          deskSplit={{ bullish: 2, neutral: 1, bearish: 1 }}
          verifiedOutcome="correct"
          onQuickInspect={vi.fn()}
          onQuickBrief={vi.fn()}
        />
        <SignalCardItem
          card={makeCard({ id: 24614, ticker: "0700.HK", sources: makeSources(4, "hk") })}
          deskLabel="Value"
          verifiedOutcome="missed"
          onQuickBrief={vi.fn()}
        />
      </div>,
    );

    assertDomThirteenLayerFortress(container);

    fireEvent.click(screen.getByTestId("signal-card-pin-24613"));
    fireEvent.click(screen.getByTestId("signal-card-note-24613"));
    fireEvent.click(screen.getByTestId("signal-card-review-24613"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("signal-card-copy-24613"));
      await Promise.resolve();
    });

    assertDomThirteenLayerFortress(container);
  });

  // 20
  it("20. enforces privacy and copy hygiene (0 local host paths, 0 personal handles, 0 double checkmarks) across all Track 246B files", () => {
    const ownedFiles = [
      SIGNAL_EXTRACTOR_PY_PATH,
      BACKEND_TEST_PY_PATH,
      SIGNAL_CARD_TSX_PATH,
      SELF_TEST_TSX_PATH,
    ];

    for (const filePath of ownedFiles) {
      const raw = fs.readFileSync(filePath, "utf8");
      expect(raw, `${path.basename(filePath)} Win path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${path.basename(filePath)} macOS path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${path.basename(filePath)} Linux path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(
        raw.toLowerCase(),
        `${path.basename(filePath)} handle`,
      ).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${path.basename(filePath)} double check`).not.toContain(
        DOUBLE_CHECK,
      );
    }
  });
});
