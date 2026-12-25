/**
 * Cycle 246 — Track 246A (`366th` Vitest Suite, EXACTLY `20` tests):
 * Backend `logos.py` Security & Loop-Safety Contract Verification + `<TickerLogo />`
 * HKEX Canonicalization, `onError` Monogram Fallback, Ticker Change Recovery &
 * Permanent 13-Layer CI Hygiene Fortress Audit.
 *
 * - Block 1 — Backend `logos.py` Static Security, Loop-Safety & Privacy Contracts (4 tests):
 *   1. `_safe()` HKEX canonicalization & explicit path-traversal guard (`..`, `/`, `\`).
 *   2. `_is_safe_svg()` & `_kind()` SVG XSS sanitizer wiring (`<script`, `javascript:`,
 *      `vbscript:`, `<foreignobject`, `<iframe`, `<embed`, `<object`, `on[a-z]{2,}\s*=`).
 *   3. Loop-scoped `WeakKeyDictionary` primitives (`_get_upstream_semaphore`, `_get_key_lock`,
 *      `_MAX_LOCKS_PER_LOOP = 512`, zero module-level global `_locks`/`_upstream`).
 *   4. Privacy & hook hygiene (`0` private paths/handles, `0` double checkmarks, `0` `useEffect`
 *      in `TickerLogo.tsx`).
 *
 * - Block 2 — Permanent 13-Layer CI Fortress Static Audit on `TickerLogo.tsx` (4 tests):
 *   5. Layers 1–12 static scan on `TickerLogo.tsx` (`0` `.al-glass`, `0` `backdrop-blur`,
 *      `0` `color-mix(`, `0` non-scrim `/NN` or bracketed alpha) with non-vacuous fixtures.
 *   6. Layer 13 static scan on `TickerLogo.tsx` (`0` `rgba(`, `0` `hsla(`, `0` `#RRGGBBAA`/
 *      `#RGBA`, `0` CSS Color Level 4 slash-alpha) with non-vacuous fixtures.
 *   7. Solid Light/Dark editorial monogram & logo-tile classes + `@next/next/no-img-element`
 *      discipline.
 *   8. Component directory inventory (`>= 92` files in `src/components/`, including
 *      `TickerLogo.tsx`) with zero Layer 13 regressions alongside `app/globals.css`.
 *
 * - Block 3 — Rendered `<TickerLogo />` Behavior, HKEX Coalescing & DOM Audit (12 tests):
 *   9. Pure helpers `canonicalizeLogoTicker` & `buildCanonicalLogoUrl` across US & HKEX.
 *  10. Pure helper security rejection of path-traversal & malformed tickers.
 *  11. Renders US (`nvda` / `NVDA`) `<img>` with canonical `/api/v1/logos/NVDA` URL and
 *      decorative `alt=""` + `aria-hidden="true"`.
 *  12. Coalesces HKEX `700.hk` and `0700.HK` to the exact same `/api/v1/logos/0700.HK` URL.
 *  13. Canonicalizes `5.hk` -> `/api/v1/logos/0005.HK` and `9988.HK` -> `/api/v1/logos/9988.HK`.
 *  14. Graceful `onError` transition for US `NVDA` to solid Light/Dark slate monogram (`NV`).
 *  15. Graceful `onError` transition for HKEX `700.hk`, `5.hk`, `9988.HK` to solid brushed-gold
 *      HKEX monogram badges (`70`, `5`, `99`).
 *  16. Clean ticker-change recovery after `onError` (`NVDA` -> `700.hk` -> `5.hk`) with zero
 *      `useEffect` flicker.
 *  17. Coalesced failed-URL retention across HKEX aliases (`700.hk` error -> `0700.HK` stays
 *      on fallback monogram without re-fetching).
 *  18. Immediate fallback monogram (`?`) with zero `<img>` request on empty / traversal inputs.
 *  19. Accessible non-decorative mode (`decorative={false}`, `name`), size presets (`xs`/`sm`/
 *      `md`/`lg`), and custom `className` merging.
 *  20. Full 13-Layer rendered DOM audit + zero nested interactives + zero double checkmarks
 *      across US & HKEX image and fallback states.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import {
  buildCanonicalLogoUrl,
  canonicalizeLogoTicker,
  getTickerMonogram,
  TickerLogo,
} from "@/components/TickerLogo";
import { logoUrl } from "@/lib/api";

// ── File Paths & 13-Layer CI Fortress Patterns ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const REPO_ROOT = path.resolve(SRC_ROOT, "../..");

const TICKER_LOGO_PATH = path.join(COMPONENTS_ROOT, "TickerLogo.tsx");
const GLOBALS_CSS_PATH = path.join(SRC_ROOT, "app", "globals.css");
const BACKEND_LOGOS_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "services",
  "logos.py",
);
const BACKEND_LOGOS_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_logos_security_and_loop_safety.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "logos-security-and-ticker-logo-craft.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const ANY_ALPHA_MODIFIER_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)(?:bg|border|ring|divide|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;
const LAYER_13A_RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const LAYER_13B_HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const LAYER_13C_SLASH_ALPHA_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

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

function assertDomThirteenLayerClean(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  for (const node of Array.from(root.querySelectorAll(interactiveSelector))) {
    expect(node.querySelector(interactiveSelector)).toBeNull();
  }
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const elements = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    const style = el.getAttribute("style") ?? "";
    for (const haystack of [cls, style]) {
      expect(haystack).not.toMatch(AL_GLASS_RE);
      expect(haystack).not.toMatch(BACKDROP_BLUR_RE);
      expect(haystack).not.toMatch(COLOR_MIX_RE);
      expect(haystack).not.toMatch(ANY_ALPHA_MODIFIER_RE);
      expect(haystack).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
      expect(haystack).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
      expect(haystack).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
    }
  }
}

afterEach(() => {
  cleanup();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Backend logos.py Static Security & Loop-Safety Contracts (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend logos.py Static Security & Loop-Safety Contracts (4 tests)", () => {
  const backendLogosSrc = fs.readFileSync(BACKEND_LOGOS_PATH, "utf8");

  it("1. verifies backend/app/services/logos.py HKEX canonicalization & path-traversal guard in _safe()", () => {
    expect(backendLogosSrc).toContain(
      "from app.services.prediction_resolver import _canonicalize_ticker",
    );
    expect(backendLogosSrc).toContain("def _safe(ticker: str) -> str | None:");
    expect(backendLogosSrc).toContain('".." in raw');
    expect(backendLogosSrc).toContain('"/" in raw');
    expect(backendLogosSrc).toContain('"\\\\" in raw');
    expect(backendLogosSrc).toContain("_canonicalize_ticker(raw)");
    expect(backendLogosSrc).toContain("_SAFE.match(canonical)");
  });

  it("2. verifies backend/app/services/logos.py SVG XSS sanitizer _is_safe_svg() and _kind()/load_logo() enforcement", () => {
    expect(backendLogosSrc).toContain("def _is_safe_svg(data: bytes) -> bool:");
    expect(backendLogosSrc).toContain('errors="ignore"');
    expect(backendLogosSrc).toContain("script");
    expect(backendLogosSrc).toContain("foreignobject");
    expect(backendLogosSrc).toContain("iframe");
    expect(backendLogosSrc).toContain("embed");
    expect(backendLogosSrc).toContain("object");
    expect(backendLogosSrc).toContain("javascript");
    expect(backendLogosSrc).toContain("vbscript");
    expect(backendLogosSrc).toMatch(/on\[a-z\]\{2,\}\\s\*=/);
    expect(backendLogosSrc).toContain(
      'return "image/svg+xml" if _is_safe_svg(data) else None',
    );
    expect(backendLogosSrc).toContain(
      'if kind == "image/svg+xml" and not _is_safe_svg(data):',
    );
  });

  it("3. verifies backend/app/services/logos.py uses loop-scoped WeakKeyDictionary primitives bounded to 512 locks", () => {
    expect(backendLogosSrc).toContain("from weakref import WeakKeyDictionary");
    expect(backendLogosSrc).toContain("_MAX_LOCKS_PER_LOOP = 512");
    expect(backendLogosSrc).toContain(
      "def _get_upstream_semaphore() -> asyncio.Semaphore:",
    );
    expect(backendLogosSrc).toContain("def _get_key_lock(key: str) -> asyncio.Lock:");
    expect(backendLogosSrc).toContain("asyncio.get_running_loop()");
    expect(backendLogosSrc).toContain("not locks[candidate_key].locked()");
    // Ensure unsafe module-level primitives are permanently gone
    expect(backendLogosSrc).not.toMatch(/^_locks\s*:\s*dict\[/m);
    expect(backendLogosSrc).not.toMatch(/^_upstream\s*=\s*asyncio\.Semaphore/m);
  });

  it("4. enforces privacy hygiene and zero-useEffect purity across all Track 246A deliverables", () => {
    for (const filePath of [
      BACKEND_LOGOS_PATH,
      BACKEND_LOGOS_TEST_PATH,
      TICKER_LOGO_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} Windows host path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${name} macOS host path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${name} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${name} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${name} double checkmark`).not.toContain(DOUBLE_CHECK);
    }

    const tickerLogoSrc = fs.readFileSync(TICKER_LOGO_PATH, "utf8");
    expect(tickerLogoSrc).not.toMatch(/\buseEffect\b/);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Permanent 13-Layer CI Fortress Static Audit on TickerLogo (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Permanent 13-Layer CI Fortress Audit on TickerLogo.tsx (4 tests)", () => {
  const tickerLogoSrc = fs.readFileSync(TICKER_LOGO_PATH, "utf8");

  it("5. passes Layers 1–12 static scan on TickerLogo.tsx with non-vacuous fixtures", () => {
    const cm = ["color", "mix"].join("-");
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(true);
    expect(COLOR_MIX_RE.test(`${cm}(in srgb, white 50%, transparent)`)).toBe(true);
    expect(ANY_ALPHA_MODIFIER_RE.test("bg-slate-900/50")).toBe(true);
    expect(ANY_ALPHA_MODIFIER_RE.test("border-[var(--al-gold)]/40")).toBe(true);
    expect(ANY_ALPHA_MODIFIER_RE.test("bg-slate-100 dark:bg-[#1e293b]")).toBe(false);

    expect(tickerLogoSrc).not.toMatch(AL_GLASS_RE);
    expect(tickerLogoSrc).not.toMatch(BACKDROP_BLUR_RE);
    expect(tickerLogoSrc).not.toMatch(COLOR_MIX_RE);
    expect(tickerLogoSrc).not.toMatch(ANY_ALPHA_MODIFIER_RE);
  });

  it("6. passes Layer 13 static scan on TickerLogo.tsx (0 rgba/hsla/hex-alpha/slash-alpha) with non-vacuous fixtures", () => {
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgba(15, 23, 42, 0.5)")).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test("hsla(210, 40%, 96%, 0.8)")).toBe(true);
    expect(LAYER_13A_RGBA_HSLA_RE.test("rgb(15, 23, 42)")).toBe(false);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb80")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fff8")).toBe(true);
    expect(LAYER_13B_HEX_ALPHA_RE.test("#fef9eb")).toBe(false);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(1 0 0 / 10%)")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("rgb(15 23 42 / 0.4)")).toBe(true);
    expect(LAYER_13C_SLASH_ALPHA_RE.test("oklch(0.704 0.191 22.216)")).toBe(false);

    expect(tickerLogoSrc).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(tickerLogoSrc).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(tickerLogoSrc).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  });

  it("7. verifies solid Light/Dark editorial monogram & logo-tile classes and Next img lint directive", () => {
    expect(tickerLogoSrc).toContain("bg-[#fef9eb]");
    expect(tickerLogoSrc).toContain("text-[#7c5a00]");
    expect(tickerLogoSrc).toContain("dark:bg-[#241d0c]");
    expect(tickerLogoSrc).toContain("dark:text-[#f5d57a]");
    expect(tickerLogoSrc).toContain("bg-slate-100");
    expect(tickerLogoSrc).toContain("dark:bg-[#1e293b]");
    expect(tickerLogoSrc).toContain("tabular-nums");
    expect(tickerLogoSrc).toContain("bg-white object-contain");
    expect(tickerLogoSrc).toContain("eslint-disable-next-line @next/next/no-img-element");
  });

  it("8. verifies frontend/src/components inventory includes TickerLogo.tsx and globals.css remains Layer-13 clean", () => {
    const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
    expect(componentFiles.length).toBeGreaterThanOrEqual(92);
    expect(componentFiles).toContain(TICKER_LOGO_PATH);

    const globalsCss = fs.readFileSync(GLOBALS_CSS_PATH, "utf8");
    expect(globalsCss).not.toMatch(LAYER_13A_RGBA_HSLA_RE);
    expect(globalsCss).not.toMatch(LAYER_13B_HEX_ALPHA_RE);
    expect(globalsCss).not.toMatch(LAYER_13C_SLASH_ALPHA_RE);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Rendered <TickerLogo /> Behavior, HKEX Coalescing & DOM (12 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <TickerLogo /> Behavior, HKEX Coalescing & DOM Audit (12 tests)", () => {
  it("9. canonicalizeLogoTicker & buildCanonicalLogoUrl normalize US and HKEX tickers accurately", () => {
    expect(canonicalizeLogoTicker("nvda")).toBe("NVDA");
    expect(canonicalizeLogoTicker(" brk.b ")).toBe("BRK.B");
    expect(canonicalizeLogoTicker("700.hk")).toBe("0700.HK");
    expect(canonicalizeLogoTicker("0700.HK")).toBe("0700.HK");
    expect(canonicalizeLogoTicker("5.hk")).toBe("0005.HK");
    expect(canonicalizeLogoTicker("5.HK")).toBe("0005.HK");
    expect(canonicalizeLogoTicker("9988.hk")).toBe("9988.HK");

    expect(buildCanonicalLogoUrl("700.hk")).toBe(logoUrl("0700.HK"));
    expect(buildCanonicalLogoUrl("5.hk")).toBe(logoUrl("0005.HK"));
    expect(buildCanonicalLogoUrl("nvda")).toBe(logoUrl("NVDA"));
    expect(buildCanonicalLogoUrl("700.hk")).toMatch(/\/api\/v1\/logos\/0700\.HK$/);
  });

  it("10. canonicalizeLogoTicker & buildCanonicalLogoUrl reject path-traversal and malformed tickers", () => {
    for (const invalid of [
      "",
      "   ",
      "../etc",
      "A..B",
      "NVDA/foo",
      "NVDA\\bar",
      ".HK",
      "-NVDA",
      "!!!",
      "A".repeat(25),
    ]) {
      expect(canonicalizeLogoTicker(invalid)).toBe("");
      expect(buildCanonicalLogoUrl(invalid)).toBeNull();
      expect(getTickerMonogram(invalid)).toBe("?");
    }
  });

  it("11. renders US (nvda) <img> targeting canonical /api/v1/logos/NVDA with decorative accessibility defaults", () => {
    render(<TickerLogo ticker="nvda" />);
    const img = screen.getByTestId("ticker-logo-img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe(logoUrl("NVDA"));
    expect(img.getAttribute("src")).toMatch(/\/api\/v1\/logos\/NVDA$/);
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("aria-hidden")).toBe("true");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("decoding")).toBe("async");
    expect(img.getAttribute("data-canonical-ticker")).toBe("NVDA");
    expect(img.getAttribute("data-market")).toBe("us");
  });

  it("12. coalesces HKEX 700.hk and 0700.HK into the exact same canonical /api/v1/logos/0700.HK image URL", () => {
    const first = render(<TickerLogo ticker="700.hk" />);
    const shortImgSrc = screen.getByTestId("ticker-logo-img").getAttribute("src");
    first.unmount();

    render(<TickerLogo ticker="0700.HK" />);
    const canonicalImg = screen.getByTestId("ticker-logo-img");
    expect(shortImgSrc).toBe(logoUrl("0700.HK"));
    expect(canonicalImg.getAttribute("src")).toBe(shortImgSrc);
    expect(canonicalImg.getAttribute("data-canonical-ticker")).toBe("0700.HK");
    expect(canonicalImg.getAttribute("data-market")).toBe("hk");
  });

  it("13. canonicalizes HKEX single-digit 5.hk -> 0005.HK and 4-digit 9988.HK -> 9988.HK URLs", () => {
    const { rerender } = render(<TickerLogo ticker="5.hk" />);
    const hsbcImg = screen.getByTestId("ticker-logo-img");
    expect(hsbcImg.getAttribute("src")).toBe(logoUrl("0005.HK"));
    expect(hsbcImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/0005\.HK$/);
    expect(hsbcImg.getAttribute("data-canonical-ticker")).toBe("0005.HK");

    rerender(<TickerLogo ticker="9988.HK" />);
    const babaImg = screen.getByTestId("ticker-logo-img");
    expect(babaImg.getAttribute("src")).toBe(logoUrl("9988.HK"));
    expect(babaImg.getAttribute("src")).toMatch(/\/api\/v1\/logos\/9988\.HK$/);
    expect(babaImg.getAttribute("data-canonical-ticker")).toBe("9988.HK");
  });

  it("14. transitions gracefully on img onError for US NVDA to solid Light/Dark slate fallback monogram badge", () => {
    render(<TickerLogo ticker="NVDA" />);
    fireEvent.error(screen.getByTestId("ticker-logo-img"));

    expect(screen.queryByTestId("ticker-logo-img")).not.toBeInTheDocument();
    const badge = screen.getByTestId("ticker-logo-fallback");
    expect(badge).toHaveTextContent("NV");
    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(badge).toHaveAttribute("data-canonical-ticker", "NVDA");
    expect(badge).toHaveAttribute("data-market", "us");
    expect(badge.className).toContain("bg-slate-100");
    expect(badge.className).toContain("dark:bg-[#1e293b]");
    expect(badge.className).toContain("tabular-nums");
  });

  it("15. transitions gracefully on img onError for HKEX 700.hk, 5.hk, and 9988.HK to solid brushed-gold monogram badges", () => {
    const cases = [
      { input: "700.hk", canonical: "0700.HK", expectedMonogram: "70" },
      { input: "5.hk", canonical: "0005.HK", expectedMonogram: "5" },
      { input: "9988.HK", canonical: "9988.HK", expectedMonogram: "99" },
    ] as const;

    for (const item of cases) {
      const view = render(<TickerLogo ticker={item.input} />);
      fireEvent.error(screen.getByTestId("ticker-logo-img"));

      const badge = screen.getByTestId("ticker-logo-fallback");
      expect(badge).toHaveTextContent(item.expectedMonogram);
      expect(badge).toHaveAttribute("data-canonical-ticker", item.canonical);
      expect(badge).toHaveAttribute("data-market", "hk");
      expect(badge.className).toContain("bg-[#fef9eb]");
      expect(badge.className).toContain("text-[#7c5a00]");
      expect(badge.className).toContain("dark:bg-[#241d0c]");
      expect(badge.className).toContain("dark:text-[#f5d57a]");
      view.unmount();
    }
  });

  it("16. recovers cleanly when ticker changes after onError without useEffect flicker", () => {
    const { rerender } = render(<TickerLogo ticker="NVDA" />);
    fireEvent.error(screen.getByTestId("ticker-logo-img"));
    expect(screen.getByTestId("ticker-logo-fallback")).toHaveTextContent("NV");

    // Switching to 700.hk clears fallback and requests canonical 0700.HK
    rerender(<TickerLogo ticker="700.hk" />);
    const hkImg = screen.getByTestId("ticker-logo-img");
    expect(hkImg.getAttribute("src")).toBe(logoUrl("0700.HK"));

    // Erroring 700.hk then switching to 5.hk recovers again for 0005.HK
    fireEvent.error(hkImg);
    expect(screen.getByTestId("ticker-logo-fallback")).toHaveTextContent("70");

    rerender(<TickerLogo ticker="5.hk" />);
    const hsbcImg = screen.getByTestId("ticker-logo-img");
    expect(hsbcImg.getAttribute("src")).toBe(logoUrl("0005.HK"));
  });

  it("17. retains failed state when switching between HKEX alias forms of the same canonical ticker", () => {
    const { rerender } = render(<TickerLogo ticker="700.hk" />);
    fireEvent.error(screen.getByTestId("ticker-logo-img"));
    expect(screen.getByTestId("ticker-logo-fallback")).toHaveTextContent("70");

    // Re-rendering with canonical 0700.HK shares the failed canonical URL -> no redundant retry
    rerender(<TickerLogo ticker="0700.HK" />);
    expect(screen.queryByTestId("ticker-logo-img")).not.toBeInTheDocument();
    expect(screen.getByTestId("ticker-logo-fallback")).toHaveTextContent("70");
  });

  it("18. renders immediate fallback monogram (?) with zero img element for empty or traversal inputs", () => {
    for (const bad of ["", "../etc", "NVDA/foo", "A..B"]) {
      const view = render(<TickerLogo ticker={bad} />);
      expect(screen.queryByTestId("ticker-logo-img")).not.toBeInTheDocument();
      const badge = screen.getByTestId("ticker-logo-fallback");
      expect(badge).toHaveTextContent("?");
      expect(badge).toHaveAttribute("aria-hidden", "true");
      view.unmount();
    }
  });

  it("19. supports accessible non-decorative mode (decorative={false}, name), size presets (xs/sm/md/lg), and className", () => {
    const { rerender } = render(
      <TickerLogo ticker="nvda" name="NVIDIA" size="lg" decorative={false} className="shadow-xs" />,
    );
    const img = screen.getByRole("img", { name: "NVIDIA (NVDA) logo" });
    expect(img).toHaveAttribute("width", "40");
    expect(img).toHaveAttribute("height", "40");
    expect(img).not.toHaveAttribute("aria-hidden");
    expect(img.className).toContain("size-10");
    expect(img.className).toContain("shadow-xs");

    fireEvent.error(img);
    const fallback = screen.getByRole("img", { name: "NVIDIA (NVDA) logo" });
    expect(fallback).toHaveTextContent("NV");
    expect(fallback).not.toHaveAttribute("aria-hidden");
    expect(fallback.className).toContain("size-10");

    rerender(<TickerLogo ticker="700.hk" name="Tencent Holdings" size="xs" decorative={false} />);
    const xsImg = screen.getByRole("img", { name: "Tencent Holdings (0700.HK) logo" });
    expect(xsImg).toHaveAttribute("width", "20");
    expect(xsImg.className).toContain("size-5");

    rerender(<TickerLogo ticker="5.hk" size="md" decorative={false} />);
    const mdImg = screen.getByRole("img", { name: "0005.HK logo" });
    expect(mdImg).toHaveAttribute("width", "32");
    expect(mdImg.className).toContain("size-8");
  });

  it("20. passes full 13-Layer rendered DOM audit and zero nested interactives across US & HKEX img and fallback states", () => {
    const { container, rerender } = render(<TickerLogo ticker="NVDA" size="md" />);
    assertDomThirteenLayerClean(container);

    fireEvent.error(screen.getByTestId("ticker-logo-img"));
    assertDomThirteenLayerClean(container);

    rerender(<TickerLogo ticker="700.hk" name="Tencent Holdings" size="lg" decorative={false} />);
    assertDomThirteenLayerClean(container);

    fireEvent.error(screen.getByTestId("ticker-logo-img"));
    assertDomThirteenLayerClean(container);

    rerender(<TickerLogo ticker="5.hk" size="sm" />);
    assertDomThirteenLayerClean(container);

    rerender(<TickerLogo ticker="9988.HK" size="xs" />);
    fireEvent.error(screen.getByTestId("ticker-logo-img"));
    assertDomThirteenLayerClean(container);
  });
});
