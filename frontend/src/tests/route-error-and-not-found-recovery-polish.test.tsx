/**
 * Cycle 224 — Track 224B (`303rd` Vitest suite, EXACTLY 20 tests):
 * Global Fallback & Classified Recovery Polish for `src/app/error.tsx` & `src/app/not-found.tsx`.
 *
 * - Block 1 (4 static hygiene tests):
 *   1. Strict Next.js 16 default-only export on `error.tsx` & `not-found.tsx` + `"use client"` + 0 `setState` in `useEffect`.
 *   2. 0 forbidden tokens (`color-mix(`, `.al-glass`, `backdrop-blur`, `/10|/15|/20`, `dark:bg-*-950/`, non-scrim translucent `bg-<color>/[3-9][05]`).
 *   3. 0 private host paths/handles or literal checkmarks across all owned files.
 *   4. Solid Light/Dark museum-editorial classes & mobile `390×844` overflow-safe classes.
 * - Block 2 (10 behavioral RTL tests on `<RouteError />`):
 *   5. Classified `503` / Ollama / `ECONNREFUSED` offline hint (rose) + 1-click `Settings →` link.
 *   6. Classified `401` / `403` / API key auth hint (rose) + 1-click `Settings →` link.
 *   7. Classified `429` / rate-limit hint (amber) with calm wait guidance & no unnecessary Settings link.
 *   8. Classified `504` / timeout hint (amber) + 1-click `Settings →` link.
 *   9. Classified `Failed to fetch` / `NetworkError` connectivity hint (rose) + 1-click `Settings →` link.
 *  10. Long (>240-char) truncated engine error still preserves classified hint & `Settings →` link.
 *  11. Generic render error (`Cannot read properties of undefined`) stays clean with NO spurious hint or Settings link.
 *  12. `Try again` (`playDeskSound("tick")` before `reset()`), `Go to dashboard` (`/`), & quick recovery links.
 *  13. `Copy Diagnostics` Markdown (with & without digest, sanitized control chars, single-SVG `<Check />`, 2s reset & unmount cleanup).
 *  14. DOM craft invariants: 0 nested interactives, 0 inline `color-mix(`, 0 forbidden washes, mobile-safe classes.
 * - Block 3 (6 behavioral RTL tests on `<NotFound />`):
 *  15. Concise 404 heading, eyebrow, brushed-gold BrandMark medallion & solid editorial card.
 *  16. Quick recovery links to Home (`/`) & active desk destinations (`/`, `/tickers`, `/portfolio`, `/plans`).
 *  17. Search Desk `⌘K` solid brushed-gold button, `al-print-hide print:hidden`, solid `<kbd>`, & bubbling `Cmd+K`.
 *  18. Light/Dark solid editorial tokens & 0 forbidden translucent washes across rendered DOM.
 *  19. 0 inline `color-mix(`, 0 `.al-glass`/`backdrop-blur`, & mobile `390×844` wrap/clip classes.
 *  20. 0 nested interactives (`a button, button a, a a, button button`) & magnetic pointer `--mx`/`--my` tracking.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RouteError from "@/app/error";
import NotFound from "@/app/not-found";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

const SRC_ROOT = path.resolve(__dirname, "..");
const ERROR_FILE = path.join(SRC_ROOT, "app", "error.tsx");
const NOT_FOUND_FILE = path.join(SRC_ROOT, "app", "not-found.tsx");
const SUITE_FILE = path.join(
  SRC_ROOT,
  "tests",
  "route-error-and-not-found-recovery-polish.test.tsx",
);

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /dark:bg-[a-z]+-950\//;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECKMARK_GLYPH = "\u2713";

const SOLID_ROSE_HINT_CLASSES = [
  "border-rose-300",
  "bg-rose-50",
  "text-rose-800",
  "dark:border-rose-800",
  "dark:bg-[#2a1219]",
  "dark:text-rose-200",
] as const;

const SOLID_AMBER_HINT_CLASSES = [
  "border-amber-300",
  "bg-amber-50",
  "text-amber-900",
  "dark:border-amber-800",
  "dark:bg-[#2a1f0a]",
  "dark:text-amber-200",
] as const;

const SOLID_GOLD_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const originalMatchMedia = window.matchMedia;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function makeRouteError(
  message: string,
  digest?: string,
): Error & { digest?: string } {
  const err = new Error(message) as Error & { digest?: string };
  if (digest !== undefined) {
    err.digest = digest;
  }
  return err;
}

function expectClasses(el: Element, tokens: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of tokens) {
    expect(cls).toContain(token);
  }
}

function countWords(text: string | null | undefined): number {
  const cleaned = (text ?? "").replace(/[—–→]/g, " ").trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function assertDomZeroCraftViolations(root: HTMLElement): void {
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
  }
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
}

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: originalMatchMedia,
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Hygiene & Next.js 16 Contract Guards (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Hygiene & Next.js 16 Guards (4 tests)", () => {
  it("1. enforces strict Next.js 16 default-only exports, 'use client', and zero setState in useEffect on error.tsx & not-found.tsx", async () => {
    const [errorMod, notFoundMod] = await Promise.all([
      import("@/app/error"),
      import("@/app/not-found"),
    ]);

    expect(Object.keys(errorMod)).toEqual(["default"]);
    expect(typeof errorMod.default).toBe("function");
    expect(Object.keys(notFoundMod)).toEqual(["default"]);
    expect(typeof notFoundMod.default).toBe("function");

    for (const filePath of [ERROR_FILE, NOT_FOUND_FILE]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const codeOnly = stripCommentsPreserveLines(raw);
      expect(raw.trimStart().startsWith('"use client";')).toBe(true);
      expect(codeOnly).not.toMatch(
        /^\s*export\s+(?!default\b)(?:async\s+)?(?:const|let|var|function|class|interface|type|enum|\{|\*)/m,
      );

      const effectBlocks =
        codeOnly.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ?? [];
      for (const block of effectBlocks) {
        expect(block).not.toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);
      }
    }
  });

  it("2. enforces 0 forbidden translucent/glass/blur/color-mix tokens in error.tsx & not-found.tsx", () => {
    // Non-vacuity checks
    expect(COLOR_MIX_RE.test("color-mix(in srgb, #fff 40%, transparent)")).toBe(
      true,
    );
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(["backdrop", "blur", "md"].join("-"))).toBe(
      true,
    );
    expect(TRANSLUCENT_10_15_20_RE.test("bg-rose-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-amber-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);

    for (const filePath of [ERROR_FILE, NOT_FOUND_FILE]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const codeOnly = stripCommentsPreserveLines(raw);
      expect(raw).not.toMatch(COLOR_MIX_RE);
      expect(raw).not.toMatch(AL_GLASS_RE);
      expect(codeOnly).not.toMatch(BACKDROP_BLUR_RE);
      expect(codeOnly).not.toMatch(TRANSLUCENT_10_15_20_RE);
      expect(codeOnly).not.toMatch(DARK_950_TRANSLUCENT_RE);
      expect(codeOnly).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    }
  });

  it("3. enforces 0 private host paths, handles, or literal checkmarks across error.tsx, not-found.tsx, and this suite", () => {
    for (const filePath of [ERROR_FILE, NOT_FOUND_FILE, SUITE_FILE]) {
      const content = fs.readFileSync(filePath, "utf8");
      expect(content).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(content).not.toContain(CHECKMARK_GLYPH);
    }
  });

  it("4. verifies solid Light/Dark editorial classes, classifyRouteErrorRecovery helper, and mobile 390x844 overflow classes statically", () => {
    const errorCode = stripCommentsPreserveLines(
      fs.readFileSync(ERROR_FILE, "utf8"),
    );
    const notFoundCode = stripCommentsPreserveLines(
      fs.readFileSync(NOT_FOUND_FILE, "utf8"),
    );

    expect(errorCode).toContain("function classifyRouteErrorRecovery(");
    expect(errorCode).toContain("route-error-classified-hint");
    expect(errorCode).toContain("route-error-settings-link");

    for (const code of [errorCode, notFoundCode]) {
      expect(code).toContain("bg-white");
      expect(code).toContain("dark:bg-[#161e2e]");
      expect(code).toContain("border-[var(--al-outline)]");
      expect(code).toContain("min-w-0");
      expect(code).toContain("max-w-full");
      expect(code).toContain("flex-wrap");
      expect(code).toContain("overflow-x-clip");
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — Behavioral RTL Tests on <RouteError /> (10 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Behavioral RTL Tests on <RouteError /> (10 tests)", () => {
  it("5. shows solid rose offline guidance pill and 1-click Settings -> link for 503, Ollama, and ECONNREFUSED errors", () => {
    const offlineCases = [
      "503 Service Unavailable from analysis backend",
      "Ollama daemon unreachable on localhost:11434",
      "connect ECONNREFUSED 127.0.0.1:8000",
    ];

    for (const msg of offlineCases) {
      const { unmount } = render(
        <RouteError error={makeRouteError(msg)} reset={vi.fn()} />,
      );

      const hint = screen.getByTestId("route-error-classified-hint");
      expect(hint).toHaveAttribute("data-tone", "rose");
      expect(hint).toHaveTextContent(/offline/i);
      expect(hint).toHaveTextContent(/Ollama/i);
      expectClasses(hint, SOLID_ROSE_HINT_CLASSES);

      const settingsLink = screen.getByTestId("route-error-settings-link");
      expect(settingsLink.tagName).toBe("A");
      expect(settingsLink).toHaveAttribute("href", "/settings");
      expect(settingsLink).toHaveTextContent("Settings →");
      expect(settingsLink).toHaveClass("al-print-hide", "print:hidden");
      expectClasses(settingsLink, SOLID_GOLD_PILL_CLASSES);

      // Rendered alongside Try again and Go to dashboard in the same action bar
      expect(settingsLink.parentElement).toBe(
        screen.getByTestId("route-error-retry-btn").parentElement,
      );
      expect(settingsLink.parentElement).toBe(
        screen.getByTestId("route-error-home-link").parentElement,
      );

      unmount();
    }
  });

  it("6. shows solid rose auth guidance pill and 1-click Settings -> link for 401, 403, and API key failures", () => {
    const authCases = [
      "HTTP 401 Unauthorized calling upstream LLM",
      "403 Forbidden: workspace token rejected",
      "Missing or invalid API key for OpenRouter",
    ];

    for (const msg of authCases) {
      const { unmount } = render(
        <RouteError error={makeRouteError(msg)} reset={vi.fn()} />,
      );

      const hint = screen.getByTestId("route-error-classified-hint");
      expect(hint).toHaveAttribute("data-tone", "rose");
      expect(hint).toHaveTextContent(/authentication/i);
      expect(hint).toHaveTextContent(/Settings/i);
      expectClasses(hint, SOLID_ROSE_HINT_CLASSES);

      const settingsLink = screen.getByTestId("route-error-settings-link");
      expect(settingsLink).toHaveAttribute("href", "/settings");
      expect(settingsLink).toHaveTextContent("Settings →");
      expect(settingsLink).toHaveClass("al-print-hide", "print:hidden");

      unmount();
    }
  });

  it("7. shows solid amber rate-limit wait guidance for 429 errors without cluttering with an unnecessary Settings link", () => {
    const rateCases = [
      "HTTP 429 Too Many Requests from market provider",
      "Provider rate limit exceeded for current window",
    ];

    for (const msg of rateCases) {
      const { unmount } = render(
        <RouteError error={makeRouteError(msg)} reset={vi.fn()} />,
      );

      const hint = screen.getByTestId("route-error-classified-hint");
      expect(hint).toHaveAttribute("data-tone", "amber");
      expect(hint).toHaveTextContent(/rate limit/i);
      expect(hint).toHaveTextContent(/wait 30s/i);
      expectClasses(hint, SOLID_AMBER_HINT_CLASSES);

      expect(
        screen.queryByTestId("route-error-settings-link"),
      ).not.toBeInTheDocument();

      unmount();
    }
  });

  it("8. shows solid amber timeout guidance and 1-click Settings -> link for 504 and timeout errors", () => {
    const timeoutCases = [
      "504 Gateway Timeout waiting for analyst synthesis",
      "Upstream request timed out after 30000ms",
    ];

    for (const msg of timeoutCases) {
      const { unmount } = render(
        <RouteError error={makeRouteError(msg)} reset={vi.fn()} />,
      );

      const hint = screen.getByTestId("route-error-classified-hint");
      expect(hint).toHaveAttribute("data-tone", "amber");
      expect(hint).toHaveTextContent(/timed out/i);
      expect(hint).toHaveTextContent(/faster model/i);
      expectClasses(hint, SOLID_AMBER_HINT_CLASSES);

      const settingsLink = screen.getByTestId("route-error-settings-link");
      expect(settingsLink).toHaveAttribute("href", "/settings");
      expect(settingsLink).toHaveTextContent("Settings →");
      expect(settingsLink).toHaveClass("al-print-hide", "print:hidden");

      unmount();
    }
  });

  it("9. shows solid rose connectivity guidance and 1-click Settings -> link for Failed to fetch and NetworkError failures", () => {
    const networkCases = [
      "TypeError: Failed to fetch",
      "NetworkError when attempting to fetch resource.",
    ];

    for (const msg of networkCases) {
      const { unmount } = render(
        <RouteError error={makeRouteError(msg)} reset={vi.fn()} />,
      );

      const hint = screen.getByTestId("route-error-classified-hint");
      expect(hint).toHaveAttribute("data-tone", "rose");
      expect(hint).toHaveTextContent(/Cannot reach the MarketPulse API/i);
      expectClasses(hint, SOLID_ROSE_HINT_CLASSES);

      const settingsLink = screen.getByTestId("route-error-settings-link");
      expect(settingsLink).toHaveAttribute("href", "/settings");
      expect(settingsLink).toHaveTextContent("Settings →");
      expect(settingsLink).toHaveClass("al-print-hide", "print:hidden");

      unmount();
    }
  });

  it("10. still classifies long (>240-char) engine errors even when the displayed message truncates cleanly with ellipsis", () => {
    const longOfflineError = `${"Proxy gateway diagnostic header ".repeat(9)}— ECONNREFUSED 127.0.0.1:11434`;
    expect(longOfflineError.length).toBeGreaterThan(240);

    render(<RouteError error={makeRouteError(longOfflineError)} reset={vi.fn()} />);

    const displayed = screen.getByTestId("route-error-message");
    expect(displayed.textContent?.length).toBeLessThanOrEqual(240);
    expect(displayed.textContent?.endsWith("…")).toBe(true);

    const hint = screen.getByTestId("route-error-classified-hint");
    expect(hint).toHaveAttribute("data-tone", "rose");
    expect(hint).toHaveTextContent(/offline/i);
    expect(screen.getByTestId("route-error-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  it("11. keeps generic render bugs calm and uncluttered with NO spurious classified hint or Settings link", () => {
    const genericCases = [
      "Cannot read properties of undefined (reading 'tickers')",
      "ChunkLoadError: Loading chunk 18 failed",
      "",
    ];

    for (const msg of genericCases) {
      const { unmount } = render(
        <RouteError error={makeRouteError(msg)} reset={vi.fn()} />,
      );

      expect(
        screen.queryByTestId("route-error-classified-hint"),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByTestId("route-error-settings-link"),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("route-error-retry-btn")).toBeInTheDocument();
      expect(screen.getByTestId("route-error-home-link")).toHaveAttribute(
        "href",
        "/",
      );

      unmount();
    }
  });

  it("12. fires playDeskSound('tick') before reset() on Try again and keeps dashboard + quick telemetry/desk recovery routes intact", () => {
    const order: string[] = [];
    vi.spyOn(deskAudio, "playDeskSound").mockImplementation(() => {
      order.push("tick");
      return true;
    });
    const reset = vi.fn(() => {
      order.push("reset");
    });

    render(
      <RouteError
        error={makeRouteError("503 upstream offline", "REF-224B")}
        reset={reset}
      />,
    );

    fireEvent.click(screen.getByTestId("route-error-retry-btn"));
    expect(order).toEqual(["tick", "reset"]);
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("route-error-home-link")).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByTestId("route-error-observability-link")).toHaveAttribute(
      "href",
      "/observability",
    );
    expect(screen.getByTestId("route-error-tickers-link")).toHaveAttribute(
      "href",
      "/tickers",
    );
  });

  it("13. copies sanitized Markdown diagnostics (with & without digest), shows single-SVG Copied pill, and resets cleanly at 2000ms", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);

    const { rerender, unmount } = render(
      <RouteError
        error={makeRouteError(
          "504\n\tGateway\r\nTimeout\u0007 on /api/signals",
          "DIGEST-224B",
        )}
        reset={vi.fn()}
      />,
    );

    const copyBtn = screen.getByTestId("route-error-copy-btn");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenNthCalledWith(
      1,
      [
        "# MarketPulse Route Error Diagnostics",
        "",
        "- **Issue:** This view ran into a problem",
        "- **Message:** 504 Gateway Timeout on /api/signals",
        "- **Reference:** DIGEST-224B",
      ].join("\n"),
    );
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain(CHECKMARK_GLYPH);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Diagnostics");

    rerender(
      <RouteError error={makeRouteError("401 Unauthorized")} reset={vi.fn()} />,
    );
    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenNthCalledWith(
      2,
      [
        "# MarketPulse Route Error Diagnostics",
        "",
        "- **Issue:** This view ran into a problem",
        "- **Message:** 401 Unauthorized",
      ].join("\n"),
    );

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("14. enforces 0 nested interactives, 0 inline color-mix(, 0 forbidden washes, and mobile 390x844 wrap/clip classes on <RouteError />", () => {
    for (const msg of [
      "503 Ollama offline",
      "Cannot read properties of undefined",
    ]) {
      const { container, unmount } = render(
        <RouteError
          error={makeRouteError(msg, "DIGEST-CRAFT")}
          reset={vi.fn()}
        />,
      );

      assertDomZeroCraftViolations(container);

      const wrapper = container.firstElementChild as HTMLElement;
      expect(wrapper).toHaveClass("w-full", "min-w-0", "max-w-full", "overflow-x-clip");

      const card = screen.getByTestId("route-error-card");
      expect(card).toHaveClass("w-full", "max-w-md", "min-w-0");

      const actionBar = screen.getByTestId("route-error-retry-btn").parentElement;
      expect(actionBar).toHaveClass("flex-wrap", "min-w-0", "max-w-full");

      unmount();
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — Behavioral RTL Tests on <NotFound /> (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Behavioral RTL Tests on <NotFound /> (6 tests)", () => {
  it("15. renders concise 404 heading, eyebrow, brushed-gold BrandMark medallion, and solid editorial card", () => {
    render(<NotFound />);

    const card = screen.getByTestId("not-found-card");
    expect(card).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "border-[var(--al-outline)]",
      "shadow-[var(--al-shadow-premium)]",
    );
    expect(screen.getByText("404 — Desk Route Not Found")).toHaveClass(
      "al-eyebrow",
    );

    const heading = screen.getByRole("heading", {
      level: 1,
      name: "This page isn't on the desk",
    });
    expect(countWords(heading.textContent)).toBeLessThanOrEqual(8);

    const medallion = screen.getByTestId("not-found-medallion");
    expect(medallion).toHaveClass("bg-[#fef9eb]", "dark:bg-[#241d0c]");
    expect(
      within(medallion).getByRole("img", { name: "MarketPulse" }),
    ).toBeInTheDocument();
  });

  it("16. provides instant recovery navigation back to Home (/) and all 4 active desk destinations", () => {
    render(<NotFound />);

    const homeLink = screen.getByTestId("not-found-home-link");
    expect(homeLink.tagName).toBe("A");
    expect(homeLink).toHaveAttribute("href", "/");
    expect(homeLink).toHaveTextContent("Back to Today");
    expect(homeLink).toHaveClass("al-gold-gradient", "rounded-full");

    const shortcuts = within(screen.getByTestId("not-found-shortcuts")).getAllByRole(
      "link",
    );
    expect(shortcuts).toHaveLength(4);
    expect(shortcuts.map((el) => el.getAttribute("href"))).toEqual([
      "/",
      "/tickers",
      "/portfolio",
      "/plans",
    ]);
    for (const link of shortcuts) {
      expect(countWords(link.textContent)).toBeLessThanOrEqual(10);
    }
  });

  it("17. renders solid brushed-gold Search Desk button with print-hide, solid kbd border, and Cmd+K dispatch", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const events: KeyboardEvent[] = [];
    const onKeyDown = (evt: KeyboardEvent) => events.push(evt);
    document.addEventListener("keydown", onKeyDown);

    try {
      render(<NotFound />);

      const searchBtn = screen.getByTestId("not-found-search-btn");
      expect(searchBtn).toHaveClass("al-print-hide", "print:hidden", "rounded-full");
      expectClasses(searchBtn, SOLID_GOLD_PILL_CLASSES);

      const kbd = searchBtn.querySelector("kbd");
      expect(kbd).not.toBeNull();
      expect(kbd).toHaveTextContent("⌘K");
      expect(kbd?.className).toContain("border-[var(--al-gold)]");
      expect(kbd?.className).not.toContain("/45");

      fireEvent.click(searchBtn);
      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ key: "k", metaKey: true, bubbles: true });
    } finally {
      document.removeEventListener("keydown", onKeyDown);
    }
  });

  it("18. applies crisp solid Light/Dark editorial tokens across cards, shortcuts, and controls with 0 forbidden opacity washes", () => {
    const { container } = render(<NotFound />);

    assertDomZeroCraftViolations(container);

    const card = screen.getByTestId("not-found-card");
    expect(card).toHaveClass("bg-white", "dark:bg-[#161e2e]");

    const shortcutLinks = within(
      screen.getByTestId("not-found-shortcuts"),
    ).getAllByRole("link");
    for (const link of shortcutLinks) {
      expect(link).toHaveClass(
        "bg-slate-50",
        "hover:bg-[#fef9eb]",
        "dark:bg-[#0f172a]",
        "dark:hover:bg-[#241d0c]",
      );
    }
  });

  it("19. guarantees 0 inline color-mix(, 0 glass/blur, and mobile 390x844 wrap/clip classes across <NotFound />", () => {
    const { container } = render(<NotFound />);

    assertDomZeroCraftViolations(container);

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveClass(
      "w-full",
      "min-w-0",
      "max-w-full",
      "overflow-x-clip",
    );

    const card = screen.getByTestId("not-found-card");
    expect(card).toHaveClass("w-full", "max-w-xl", "min-w-0");

    const shortcutsGrid = screen.getByTestId("not-found-shortcuts");
    expect(shortcutsGrid).toHaveClass(
      "grid-cols-1",
      "sm:grid-cols-2",
      "min-w-0",
      "max-w-full",
    );

    const actionsBar = screen.getByTestId("not-found-home-link").parentElement;
    expect(actionsBar).toHaveClass("flex-wrap", "min-w-0", "max-w-full");
  });

  it("20. enforces 0 nested interactive controls and clean magnetic pointer tracking without overflow", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })) as unknown as typeof window.matchMedia,
    });

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });

    const { container } = render(<NotFound />);

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
    expect(screen.getAllByRole("link")).toHaveLength(5);
    expect(screen.getAllByRole("button")).toHaveLength(1);

    const card = screen.getByTestId("not-found-card");
    vi.spyOn(card, "getBoundingClientRect").mockReturnValue({
      left: 20,
      top: 40,
      right: 370,
      bottom: 440,
      width: 350,
      height: 400,
      x: 20,
      y: 40,
      toJSON: () => ({}),
    });

    fireEvent.mouseMove(card, { clientX: 160, clientY: 190 });
    act(() => {
      for (const cb of rafCallbacks) cb(16);
    });

    expect(card.style.getPropertyValue("--mx")).toBe("140px");
    expect(card.style.getPropertyValue("--my")).toBe("150px");
  });
});
