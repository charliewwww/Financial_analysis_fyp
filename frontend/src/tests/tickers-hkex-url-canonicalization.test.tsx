/**
 * Cycle 229 — Track 229A (`316th` Vitest suite, EXACTLY `20` tests):
 * HKEX URL Query Canonicalization on `/tickers` Server Component (`app/tickers/page.tsx`):
 *
 * - Block 1 (4 static hygiene & Next.js 16 Server Component guard tests):
 *   1. Strict Next.js 16 Server Component exports (`metadata` + `default` only,
 *      zero unexpected named exports, no `"use client"` directive, internal helper unexported).
 *   2. Full 9-layer CI Hygiene Fortress audit on `app/tickers/page.tsx` with non-vacuous
 *      positive & negative fixture assertions.
 *   3. Mobile-safe `min-w-0 max-w-full space-y-5` root wrapper and canonical query wiring
 *      for both `ticker` and `compare` plus `DESK_SUB_NAV`.
 *   4. Zero private host paths, zero personal handles, and zero duplicate checkmarks
 *      across both owned files (`app/tickers/page.tsx` & this suite).
 *
 * - Block 2 (16 behavioral RTL tests — 14 mocked-children prop-forwarding tests +
 *   2 full end-to-end live `<HubSubNav />` integration tests):
 *   5. `700.hk` -> `"0700.HK"` inside mobile-safe wrapper.
 *   6. `5.HK` & `5.hk` -> `"0005.HK"`.
 *   7. `1.hk` -> `"0001.HK"` & `0005.hk` -> `"0005.HK"`.
 *   8. `0700.HK` -> `"0700.HK"` & `9988.hk` -> `"9988.HK"`.
 *   9. Whitespace trimming & internal collapse: `" 0700.hk "` -> `"0700.HK"`, `"700 . hk"` -> `"0700.HK"`.
 *  10. US symbols: `"nvda"` -> `"NVDA"` & `"brk.b"` -> `"BRK.B"`.
 *  11. 5+ digit HKEX code preservation: `"12345.hk"` -> `"12345.HK"`.
 *  12. Paired HKEX compare: `ticker=700.hk&compare=9988.hk` -> `"0700.HK"` & `"9988.HK"`.
 *  13. Cross-market compare: `ticker=nvda&compare=5.hk` -> `"NVDA"` & `"0005.HK"`.
 *  14. Array query extraction: `["700.hk", "nvda"]` -> `"0700.HK"`, `["5.hk", "9988.hk"]` -> `"0005.HK"`.
 *  15. Empty string, whitespace-only, and `undefined` params -> `undefined`.
 *  16. Empty array (`[]`) and whitespace-first array (`["   ", "700.hk"]`) -> `undefined`.
 *  17. Compare-only query (`compare="700 . hk"`) + `HubSubNav` `DESK_SUB_NAV` & `"Desk navigation"` props.
 *  18. Mixed-case whitespace-padded array pair + exact `HubSubNav` props verification.
 *  19. Full E2E integration #1: live `<HubSubNav />` + HKEX `ticker=700.hk&compare=5.hk`,
 *      active brushed-gold `Single Stock` tab, `0` nested interactives, 9-layer DOM clean.
 *  20. Full E2E integration #2: live `<HubSubNav />` + US/HKEX `ticker=nvda&compare=700.hk`,
 *      interactive desk tick audio on inactive tab click, `0` nested interactives, 9-layer DOM clean.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import TickersPage, { metadata } from "@/app/tickers/page";
import type { HubSubNavProps } from "@/components/HubSubNav";
import * as deskAudio from "@/lib/desk-audio";
import { DESK_SUB_NAV } from "@/lib/hub-nav";

// ── Mocks for Server Component Child Prop Inspection & Live HubSubNav E2E ───

let mockedPathname = "/tickers";
let useRealHubSubNav = false;

const tickerBoardSpy = vi.fn();
const hubSubNavSpy = vi.fn();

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

vi.mock("@/components/TickerBoard", () => ({
  TickerBoard: (props: {
    initialTicker?: string;
    initialCompare?: string;
  }) => {
    tickerBoardSpy(props);
    return (
      <section
        data-testid="mock-ticker-board"
        data-initial-ticker={props.initialTicker ?? ""}
        data-initial-compare={props.initialCompare ?? ""}
      >
        <h1>{props.initialTicker ?? "Decision Desk"}</h1>
        {props.initialCompare ? (
          <span data-testid="mock-compare-pill">{props.initialCompare}</span>
        ) : null}
      </section>
    );
  },
}));

vi.mock("@/components/HubSubNav", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/HubSubNav")>();
  return {
    ...actual,
    HubSubNav: (props: HubSubNavProps) => {
      hubSubNavSpy(props);
      if (useRealHubSubNav) {
        return <actual.HubSubNav {...props} />;
      }
      return (
        <div
          data-testid="mock-hub-sub-nav"
          data-aria-label={props.ariaLabel ?? ""}
          data-item-count={String(props.items.length)}
        />
      );
    },
  };
});

// ── Static 9-Layer CI Hygiene Fortress Constants & Scanners ─────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const TICKERS_PAGE_PATH = path.join(SRC_ROOT, "app", "tickers", "page.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "tickers-hkex-url-canonicalization.test.tsx",
);

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function assertDomNineLayerClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
  }
}

async function renderTickersPage(searchParams: {
  ticker?: string | string[];
  compare?: string | string[];
}) {
  const ui = await TickersPage({
    searchParams: Promise.resolve(searchParams),
  });
  return render(ui);
}

beforeEach(() => {
  mockedPathname = "/tickers";
  useRealHubSubNav = false;
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  useRealHubSubNav = false;
  vi.restoreAllMocks();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Hygiene & Next.js 16 Server Component Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Hygiene & Next.js 16 Server Component Guards (4 tests)", () => {
  it("1. exports ONLY metadata and default async TickersPage (Next.js 16 Server Component with zero unexpected named exports)", async () => {
    const mod = await import("@/app/tickers/page");
    expect(Object.keys(mod).sort()).toEqual(["default", "metadata"]);
    expect(mod.metadata).toEqual({ title: "Decision Desk — MarketPulse" });
    expect(metadata).toEqual({ title: "Decision Desk — MarketPulse" });
    expect(typeof mod.default).toBe("function");

    const source = stripCommentsPreserveLines(
      fs.readFileSync(TICKERS_PAGE_PATH, "utf8"),
    );
    expect(source).not.toMatch(/["']use client["']/);
    expect(source).toMatch(/^\s*export\s+const\s+metadata\s*=/m);
    expect(source).toMatch(
      /^\s*export\s+default\s+async\s+function\s+TickersPage\b/m,
    );
    expect(source).toMatch(/^\s*function\s+canonicalizeUrlTicker\b/m);
    expect(source).not.toMatch(/\bexport\s+function\s+canonicalizeUrlTicker\b/);

    const exportLines = source
      .split(/\r?\n/)
      .filter((line) => /^\s*export\b/.test(line));
    expect(exportLines).toHaveLength(2);
  });

  it("2. enforces ALL 9 CI Hygiene Fortress layers with 0 violations on app/tickers/page.tsx (with non-vacuous fixtures)", () => {
    const cm = ["color", "mix"].join("-");
    const glass = ["al", "glass"].join("-");
    const blur = ["backdrop", "blur"].join("-");
    const filter = ["backdrop", "filter"].join("-");

    // Non-vacuous positive & negative fixtures across all 9 layers
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(COLOR_MIX_RE.test("bg-white")).toBe(false);
    expect(AL_GLASS_RE.test(`className="${glass}"`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${blur}-md`)).toBe(true);
    expect(BACKDROP_FILTER_RE.test(`${filter}: blur(8px)`)).toBe(true);
    expect(TRANSLUCENT_10_15_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("ring-foreground/10")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("bg-background/50")).toBe(true);
    expect(SEMANTIC_TRANSLUCENT_BG_RE.test("min-w-0 max-w-full space-y-5")).toBe(false);

    const raw = fs.readFileSync(TICKERS_PAGE_PATH, "utf8");
    const stripped = stripCommentsPreserveLines(raw);

    for (const content of [raw, stripped]) {
      expect(content).not.toMatch(COLOR_MIX_RE);
      expect(content).not.toMatch(AL_GLASS_RE);
      expect(content).not.toMatch(BACKDROP_BLUR_RE);
      expect(content).not.toMatch(BACKDROP_FILTER_RE);
      expect(content).not.toMatch(TRANSLUCENT_10_15_20_RE);
      expect(content).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(content).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
      expect(content).not.toMatch(RING_FOREGROUND_ALPHA_RE);
      expect(content).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
      expect(content).not.toContain(DOUBLE_CHECK);
      expect(content).not.toMatch(/\buseEffect\s*\(/);
    }
  });

  it("3. enforces mobile-safe min-w-0 max-w-full wrapper and canonicalized TickerBoard + HubSubNav wiring in app/tickers/page.tsx", () => {
    const source = fs.readFileSync(TICKERS_PAGE_PATH, "utf8");
    expect(source).toContain('className="min-w-0 max-w-full space-y-5"');
    expect(source).toContain(
      '<HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />',
    );
    expect(source).toContain("initialTicker={canonicalizeUrlTicker(params.ticker)}");
    expect(source).toContain("initialCompare={canonicalizeUrlTicker(params.compare)}");
  });

  it("4. enforces 0 private host paths, 0 personal handles, and 0 duplicate checkmarks across app/tickers/page.tsx and this suite", () => {
    expect(`sample ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`sample ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`sample ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`sample ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [TICKERS_PAGE_PATH, SELF_SUITE_PATH]) {
      const content = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(content, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase(), `${base} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(content, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Verification & Live HubSubNav Integration (16 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Behavioral RTL Verification on TickersPage & Live HubSubNav Integration (16 tests)", () => {
  it("5. canonicalizes 3-digit lowercase HKEX query ticker=700.hk to 0700.HK inside mobile-safe wrapper", async () => {
    const { container } = await renderTickersPage({ ticker: "700.hk" });

    expect(tickerBoardSpy).toHaveBeenCalledTimes(1);
    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "0700.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0700.HK");
    expect(screen.getByTestId("mock-ticker-board")).toHaveAttribute(
      "data-initial-ticker",
      "0700.HK",
    );

    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv.tagName).toBe("DIV");
    expect(rootDiv).toHaveClass("min-w-0", "max-w-full", "space-y-5");
  });

  it("6. canonicalizes 1-digit HKEX queries 5.HK and 5.hk to 0005.HK", async () => {
    const { unmount } = await renderTickersPage({ ticker: "5.HK" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "0005.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0005.HK");
    unmount();

    await renderTickersPage({ ticker: "5.hk" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "0005.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0005.HK");
  });

  it("7. canonicalizes 1.hk to 0001.HK and already-padded lowercase 0005.hk to 0005.HK", async () => {
    const { unmount } = await renderTickersPage({ ticker: "1.hk" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "0001.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0001.HK");
    unmount();

    await renderTickersPage({ ticker: "0005.hk" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "0005.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0005.HK");
  });

  it("8. preserves already-canonical 4-digit HKEX codes 0700.HK and 9988.hk cleanly uppercased", async () => {
    const { unmount } = await renderTickersPage({ ticker: "0700.HK" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "0700.HK",
      initialCompare: undefined,
    });
    unmount();

    await renderTickersPage({ ticker: "9988.hk" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "9988.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("9988.HK");
  });

  it("9. trims surrounding whitespace on ' 0700.hk ' and removes internal whitespace on '700 . hk'", async () => {
    const { unmount } = await renderTickersPage({ ticker: " 0700.hk " });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "0700.HK",
      initialCompare: undefined,
    });
    unmount();

    await renderTickersPage({ ticker: "700 . hk" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "0700.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0700.HK");
  });

  it("10. preserves US tickers cleanly uppercased: nvda -> NVDA and brk.b -> BRK.B", async () => {
    const { unmount } = await renderTickersPage({ ticker: "nvda" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "NVDA",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("NVDA");
    unmount();

    await renderTickersPage({ ticker: "brk.b" });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: "BRK.B",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("BRK.B");
  });

  it("11. preserves 5+ digit HKEX code 12345.hk cleanly uppercased without truncation", async () => {
    await renderTickersPage({ ticker: "12345.hk" });

    expect(tickerBoardSpy).toHaveBeenCalledTimes(1);
    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "12345.HK",
      initialCompare: undefined,
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("12345.HK");
  });

  it("12. canonicalizes paired HKEX query ticker=700.hk&compare=9988.hk to 0700.HK and 9988.HK", async () => {
    await renderTickersPage({ ticker: "700.hk", compare: "9988.hk" });

    expect(tickerBoardSpy).toHaveBeenCalledTimes(1);
    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "0700.HK",
      initialCompare: "9988.HK",
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0700.HK");
    expect(screen.getByTestId("mock-compare-pill")).toHaveTextContent("9988.HK");
  });

  it("13. canonicalizes cross-market query ticker=nvda&compare=5.hk to NVDA and 0005.HK", async () => {
    await renderTickersPage({ ticker: "nvda", compare: "5.hk" });

    expect(tickerBoardSpy).toHaveBeenCalledTimes(1);
    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "NVDA",
      initialCompare: "0005.HK",
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("NVDA");
    expect(screen.getByTestId("mock-compare-pill")).toHaveTextContent("0005.HK");
  });

  it("14. extracts and canonicalizes the first element of array query params (['700.hk', 'nvda'] -> 0700.HK)", async () => {
    await renderTickersPage({
      ticker: ["700.hk", "nvda"],
      compare: ["5.hk", "9988.hk"],
    });

    expect(tickerBoardSpy).toHaveBeenCalledTimes(1);
    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "0700.HK",
      initialCompare: "0005.HK",
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0700.HK");
    expect(screen.getByTestId("mock-compare-pill")).toHaveTextContent("0005.HK");
  });

  it("15. converts empty string, whitespace-only, and undefined query params cleanly to undefined", async () => {
    const { unmount: unmount1 } = await renderTickersPage({
      ticker: "",
      compare: "   \t\n  ",
    });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: undefined,
      initialCompare: undefined,
    });
    expect(screen.queryByTestId("mock-compare-pill")).not.toBeInTheDocument();
    unmount1();

    await renderTickersPage({});
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: undefined,
      initialCompare: undefined,
    });
    expect(screen.getByTestId("mock-ticker-board")).toHaveAttribute(
      "data-initial-ticker",
      "",
    );
    expect(screen.getByTestId("mock-ticker-board")).toHaveAttribute(
      "data-initial-compare",
      "",
    );
  });

  it("16. converts empty array ([]) and whitespace-first array params cleanly to undefined", async () => {
    const { unmount } = await renderTickersPage({
      ticker: [],
      compare: [],
    });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: undefined,
      initialCompare: undefined,
    });
    unmount();

    await renderTickersPage({
      ticker: ["   ", "700.hk"],
      compare: ["\t", "5.hk"],
    });
    expect(tickerBoardSpy).toHaveBeenLastCalledWith({
      initialTicker: undefined,
      initialCompare: undefined,
    });
  });

  it("17. handles compare-only query (compare='700 . hk') and passes DESK_SUB_NAV + 'Desk navigation' to HubSubNav", async () => {
    await renderTickersPage({ compare: "700 . hk" });

    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: undefined,
      initialCompare: "0700.HK",
    });
    expect(hubSubNavSpy).toHaveBeenCalledTimes(1);
    expect(hubSubNavSpy).toHaveBeenCalledWith({
      items: DESK_SUB_NAV,
      ariaLabel: "Desk navigation",
    });
    expect(screen.getByTestId("mock-hub-sub-nav")).toHaveAttribute(
      "data-aria-label",
      "Desk navigation",
    );
    expect(screen.getByTestId("mock-hub-sub-nav")).toHaveAttribute(
      "data-item-count",
      String(DESK_SUB_NAV.length),
    );
  });

  it("18. handles whitespace-padded mixed array pair and forwards exact DESK_SUB_NAV items to HubSubNav", async () => {
    await renderTickersPage({
      ticker: ["  1 . hk  ", "MSFT"],
      compare: [" brk.b ", "0700.hk"],
    });

    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "0001.HK",
      initialCompare: "BRK.B",
    });
    expect(hubSubNavSpy).toHaveBeenCalledTimes(1);
    const navCall = hubSubNavSpy.mock.calls[0]?.[0] as HubSubNavProps;
    expect(navCall.items).toBe(DESK_SUB_NAV);
    expect(navCall.ariaLabel).toBe("Desk navigation");
  });

  it("19. E2E integration: renders live HubSubNav with active Single Stock brushed-gold tab, canonical HKEX props (700.hk & 5.hk), 0 nested interactives, and 9-layer DOM clean", async () => {
    useRealHubSubNav = true;
    mockedPathname = "/tickers";

    const { container } = await renderTickersPage({
      ticker: "700.hk",
      compare: "5.hk",
    });

    const nav = screen.getByRole("navigation", { name: "Desk navigation" });
    expect(nav).toBe(screen.getByTestId("hub-sub-nav"));
    expect(nav).toHaveClass("min-w-0", "max-w-full");

    const singleStockLink = within(nav).getByRole("link", {
      name: "Single Stock",
    });
    const watchlistLink = within(nav).getByRole("link", { name: "Watchlist" });
    const sectorsLink = within(nav).getByRole("link", { name: "Sectors" });

    expect(singleStockLink).toHaveAttribute("href", "/tickers");
    expect(singleStockLink).toHaveAttribute("aria-current", "page");
    expect(singleStockLink).toHaveAttribute("data-active", "true");
    expect(singleStockLink.className).toContain("border-[var(--al-gold)]");
    expect(singleStockLink.className).toContain("bg-[#fef9eb]");
    expect(singleStockLink.className).toContain("dark:bg-[#241d0c]");

    expect(watchlistLink).toHaveAttribute("href", "/list");
    expect(watchlistLink).toHaveAttribute("data-active", "false");
    expect(watchlistLink).not.toHaveAttribute("aria-current");
    expect(sectorsLink).toHaveAttribute("href", "/sectors");
    expect(sectorsLink).toHaveAttribute("data-active", "false");
    expect(sectorsLink).not.toHaveAttribute("aria-current");

    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "0700.HK",
      initialCompare: "0005.HK",
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("0700.HK");
    expect(screen.getByTestId("mock-compare-pill")).toHaveTextContent("0005.HK");

    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv).toHaveClass("min-w-0", "max-w-full", "space-y-5");
    assertDomNineLayerClean(container);
  });

  it("20. E2E integration: live HubSubNav tab click plays tactile tick only for inactive tabs alongside canonical cross-market nvda + 700.hk with 0 nested interactives and 0 forbidden DOM tokens", async () => {
    useRealHubSubNav = true;
    mockedPathname = "/tickers";
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = await renderTickersPage({
      ticker: "nvda",
      compare: "700.hk",
    });

    const nav = screen.getByRole("navigation", { name: "Desk navigation" });
    const singleStockLink = within(nav).getByRole("link", {
      name: "Single Stock",
    });
    const watchlistLink = within(nav).getByRole("link", { name: "Watchlist" });

    // Active tab stays silent; inactive tab fires tactile tick cue
    fireEvent.click(singleStockLink);
    expect(playSpy).not.toHaveBeenCalled();

    fireEvent.click(watchlistLink);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    expect(tickerBoardSpy).toHaveBeenCalledWith({
      initialTicker: "NVDA",
      initialCompare: "0700.HK",
    });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("NVDA");
    expect(screen.getByTestId("mock-compare-pill")).toHaveTextContent("0700.HK");

    assertDomNineLayerClean(container);
  });
});
