/**
 * Historic Milestone Cycle 225 — Track 225A (`305th` Vitest Suite, EXACTLY `20` tests):
 * 8th Permanent Repo-Wide CI Hygiene Layer: 100% Solid Museum-Editorial
 * `frontend/src/components/ui/` Primitives (`card.tsx`, `table.tsx`, `badge.tsx`,
 * `button.tsx`, `tabs.tsx`, plus `separator.tsx` & `skeleton.tsx`):
 *
 * - Block 1 — 8th Permanent CI Hygiene Layer (`6` static guard tests across ALL `>= 7`
 *   files under `frontend/src/components/ui/`):
 *   1. Recursive UI primitive inventory (`>= 7` files) + solid museum-editorial token
 *      presence across all 5 upgraded primitives (`card`, `table`, `badge`, `button`, `tabs`).
 *   2. Zero translucent shadcn primitive tokens (`bg-muted/\d+`, `ring-foreground/\d+`,
 *      `bg-input/\d+`, `bg-destructive/\d+`) with non-vacuous positive/negative fixtures.
 *   3. Zero `color-mix(`, `.al-glass`, and `backdrop-blur` across all UI primitives
 *      (comment-stripped & raw) with non-vacuous positive/negative fixtures.
 *   4. Zero `/10|/15|/20` low-opacity utilities and zero `dark:bg-*-950/` translucent
 *      dark tints across all UI primitives with non-vacuous positive/negative fixtures.
 *   5. Zero non-scrim translucent `bg-(white|slate|zinc|amber|emerald|rose|red|green)(-\d+)?/[3-9][05]`
 *      or `bg-background/\d+` washes across all UI primitives with non-vacuous fixtures.
 *   6. Zero private host paths, personal handles, duplicate checkmarks, and synchronous
 *      `setState` in `useEffect` across all UI primitives and this suite.
 *
 * - Block 2 — Behavioral RTL Verification (`14` tests across `Card`, `Table`, `Badge`,
 *   `Button`, `Tabs`, and integrated composition):
 *   7. `Card` default size: all 7 sub-slots, solid `border border-[var(--al-outline)]`,
 *      solid `CardFooter` (`bg-slate-50 dark:bg-[#0f172a]`), zero translucent DOM leaks.
 *   8. `Card` `size="sm"`: compact `data-size="sm"` layout preserving solid Light/Dark craft.
 *   9. `Card` custom `className` composition (`ring-0 bg-white dark:bg-[#161e2e]`) with
 *      action button & footer anchor link (`0` nested interactives).
 *  10. `Table` full composition (`Table`, `TableCaption`, `TableHeader`, `TableBody`,
 *      `TableFooter`, `TableRow`, `TableHead`, `TableCell`), semantic roles, solid footer.
 *  11. `TableRow` solid hover, `has-aria-expanded`, and `data-[state=selected]` states
 *      with interactive row expansion toggle.
 *  12. `Table` bilingual US (`NVDA`) & HKEX (`0700.HK` / `Tencent 騰訊`) ledger rendering
 *      with caption association and zero translucent DOM leaks.
 *  13. `Badge` all 6 variants (`default`, `secondary`, `destructive`, `outline`, `ghost`,
 *      `link`) + `aria-invalid` solid rose ring and solid destructive Light/Dark tokens.
 *  14. `Badge` polymorphic `render` anchor prop + `badgeVariants` link hover styling
 *      with zero nested interactives.
 *  15. `Button` all 6 variants (`default`, `outline`, `secondary`, `ghost`, `destructive`,
 *      `link`) enforcing solid Light/Dark editorial classes and zero translucent washes.
 *  16. `Button` all 8 sizes (`default`, `xs`, `sm`, `lg`, `icon`, `icon-xs`, `icon-sm`,
 *      `icon-lg`) + click handling, `disabled`, and `aria-invalid="true"`.
 *  17. `buttonVariants` styling direct anchor links (`<a>`) across `outline`/`destructive`/
 *      `ghost` with zero nested interactive elements.
 *  18. `Tabs` default variant: `tablist`/`tab`/`tabpanel` roles, click tab switching,
 *      solid `dark:data-active:bg-[#1e293b]`, zero `bg-input/\d+` or `text-foreground/60`.
 *  19. `Tabs` `variant="line"` & `orientation="vertical"`: keyboard navigation, disabled
 *      tab suppression, and solid editorial tokens.
 *  20. Integrated US/HKEX museum-editorial deck combining `Card`, `Table`, `Badge`,
 *      `Button`, `Tabs`, `Separator`, and `Skeleton` with zero translucent leaks & zero
 *      nested interactives across live interactions.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import Link from "next/link";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

// ── Static Source Scanner Constants & Helpers ────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const UI_ROOT = path.join(SRC_ROOT, "components", "ui");
const SELF_TEST_PATH = path.join(
  SRC_ROOT,
  "tests",
  "ui-primitives-solid-editorial-ci-guard.test.tsx",
);

const EXPECTED_UI_FILES = [
  "badge.tsx",
  "button.tsx",
  "card.tsx",
  "separator.tsx",
  "skeleton.tsx",
  "table.tsx",
  "tabs.tsx",
] as const;

const BG_MUTED_ALPHA_RE = /\bbg-muted\/\d+\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const BG_INPUT_ALPHA_RE = /\bbg-input\/\d+\b/;
const BG_DESTRUCTIVE_ALPHA_RE = /\bbg-destructive\/\d+\b/;
const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const SLASH_10_15_20_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|text|from|to|via)-(?:[a-z0-9-]+|\[[^\]]+\])\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:white|slate|zinc|amber|emerald|rose|red|green)(?:-\d+)?\/[3-9][05]\b/;
const BG_BACKGROUND_ALPHA_RE = /\bbg-background\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function collectTsFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFilesRecursive(fullPath));
    } else if (entry.isFile() && /\.(?:ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripTsxCommentsPreserveLines(source: string): string {
  return source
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
    const content = shouldStrip ? stripTsxCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(UI_ROOT, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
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

// ── DOM Hygiene Verification Helpers ─────────────────────────────────────────

function assertDomSolidPrimitivesClean(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(BG_MUTED_ALPHA_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(BG_INPUT_ALPHA_RE);
    expect(cls).not.toMatch(BG_DESTRUCTIVE_ALPHA_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(SLASH_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(BG_BACKGROUND_ALPHA_RE);
  }
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Block 1 — 8th Permanent CI Hygiene Layer (6 tests) ───────────────────────

describe("Block 1 — 8th Permanent CI Hygiene Layer across frontend/src/components/ui/", () => {
  const uiFiles = collectTsFilesRecursive(UI_ROOT);

  it("1. discovers all >= 7 UI primitive files and verifies crisp solid museum-editorial tokens across card, table, badge, button, and tabs", () => {
    expect(uiFiles.length).toBeGreaterThanOrEqual(7);

    const relNames = uiFiles.map((filePath) =>
      path.relative(UI_ROOT, filePath).replace(/\\/g, "/"),
    );
    for (const expected of EXPECTED_UI_FILES) {
      expect(relNames).toContain(expected);
    }

    const cardSrc = fs.readFileSync(path.join(UI_ROOT, "card.tsx"), "utf8");
    const tableSrc = fs.readFileSync(path.join(UI_ROOT, "table.tsx"), "utf8");
    const badgeSrc = fs.readFileSync(path.join(UI_ROOT, "badge.tsx"), "utf8");
    const buttonSrc = fs.readFileSync(path.join(UI_ROOT, "button.tsx"), "utf8");
    const tabsSrc = fs.readFileSync(path.join(UI_ROOT, "tabs.tsx"), "utf8");

    expect(cardSrc).toContain("border border-[var(--al-outline)]");
    expect(cardSrc).toContain("bg-slate-50");
    expect(cardSrc).toContain("dark:bg-[#0f172a]");

    expect(tableSrc).toContain("bg-slate-50");
    expect(tableSrc).toContain("dark:bg-[#0f172a]");
    expect(tableSrc).toContain("hover:bg-slate-50");
    expect(tableSrc).toContain("has-aria-expanded:bg-slate-50");
    expect(tableSrc).toContain("dark:hover:bg-[#1a2438]");
    expect(tableSrc).toContain("dark:has-aria-expanded:bg-[#1a2438]");

    expect(badgeSrc).toContain("bg-rose-50");
    expect(badgeSrc).toContain("text-rose-700");
    expect(badgeSrc).toContain("dark:bg-[#2a1219]");
    expect(badgeSrc).toContain("dark:text-rose-300");

    expect(buttonSrc).toContain("bg-rose-50");
    expect(buttonSrc).toContain("hover:bg-rose-100");
    expect(buttonSrc).toContain("dark:bg-[#2a1219]");
    expect(buttonSrc).toContain("dark:hover:bg-[#3a1822]");
    expect(buttonSrc).toContain("dark:bg-[#1e293b]");
    expect(buttonSrc).toContain("dark:hover:bg-[#293548]");
    expect(buttonSrc).toContain("hover:bg-slate-100");

    expect(tabsSrc).toContain("dark:data-active:bg-[#1e293b]");
  });

  it("2. enforces 0 bg-muted/<n>, 0 ring-foreground/<n>, 0 bg-input/<n>, and 0 bg-destructive/<n> across ALL >= 7 UI primitive files (with non-vacuous fixtures)", () => {
    // Non-vacuous positive & negative guard assertions
    expect(BG_MUTED_ALPHA_RE.test("hover:bg-muted/50")).toBe(true);
    expect(BG_MUTED_ALPHA_RE.test("bg-slate-50 dark:bg-[#0f172a]")).toBe(false);

    expect(RING_FOREGROUND_ALPHA_RE.test("ring-1 ring-foreground/10")).toBe(true);
    expect(RING_FOREGROUND_ALPHA_RE.test("border border-[var(--al-outline)]")).toBe(
      false,
    );

    expect(BG_INPUT_ALPHA_RE.test("dark:data-active:bg-input/30")).toBe(true);
    expect(BG_INPUT_ALPHA_RE.test("dark:data-active:bg-[#1e293b]")).toBe(false);

    expect(BG_DESTRUCTIVE_ALPHA_RE.test("dark:hover:bg-destructive/30")).toBe(
      true,
    );
    expect(BG_DESTRUCTIVE_ALPHA_RE.test("dark:hover:bg-[#3a1822]")).toBe(false);

    for (const pattern of [
      BG_MUTED_ALPHA_RE,
      RING_FOREGROUND_ALPHA_RE,
      BG_INPUT_ALPHA_RE,
      BG_DESTRUCTIVE_ALPHA_RE,
    ]) {
      expect(scanFilesLineByLine(uiFiles, pattern, { stripComments: true })).toEqual(
        [],
      );
      expect(scanFilesLineByLine(uiFiles, pattern, { stripComments: false })).toEqual(
        [],
      );
    }
  });

  it("3. enforces 0 color-mix(, 0 .al-glass, and 0 backdrop-blur across ALL >= 7 UI primitive files (with non-vacuous fixtures)", () => {
    const sampleGlass = `rounded-xl ${["al", "glass"].join("-")} ${["backdrop", "blur"].join("-")}-md`;
    const sampleMix = "background: color-mix(in srgb, var(--al-gold) 15%, transparent);";
    const sampleSolid = "rounded-xl border border-[var(--al-outline)] bg-card";

    expect(COLOR_MIX_RE.test(sampleMix)).toBe(true);
    expect(COLOR_MIX_RE.test(sampleSolid)).toBe(false);
    expect(AL_GLASS_RE.test(sampleGlass)).toBe(true);
    expect(AL_GLASS_RE.test(sampleSolid)).toBe(false);
    expect(BACKDROP_BLUR_RE.test(sampleGlass)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(sampleSolid)).toBe(false);

    for (const pattern of [COLOR_MIX_RE, AL_GLASS_RE, BACKDROP_BLUR_RE]) {
      expect(scanFilesLineByLine(uiFiles, pattern, { stripComments: true })).toEqual(
        [],
      );
      expect(scanFilesLineByLine(uiFiles, pattern, { stripComments: false })).toEqual(
        [],
      );
    }
  });

  it("4. enforces 0 /10|/15|/20 opacity tokens and 0 dark:bg-*-950/ across ALL >= 7 UI primitive files (with non-vacuous fixtures)", () => {
    expect(SLASH_10_15_20_RE.test("focus-visible:ring-destructive/20")).toBe(true);
    expect(SLASH_10_15_20_RE.test("bg-amber-500/15")).toBe(true);
    expect(SLASH_10_15_20_RE.test("ring-foreground/10")).toBe(true);
    expect(SLASH_10_15_20_RE.test("focus-visible:ring-rose-300")).toBe(false);
    expect(SLASH_10_15_20_RE.test("group/card group/tabs-list")).toBe(false);

    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-[#2a1219]")).toBe(false);

    expect(
      scanFilesLineByLine(uiFiles, SLASH_10_15_20_RE, { stripComments: true }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(uiFiles, DARK_950_TRANSLUCENT_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("5. enforces 0 non-scrim translucent bg-(white|slate|zinc|amber|emerald|rose|red|green)(-<n>)?/[3-9][05] and 0 bg-background/<n> across ALL >= 7 UI primitive files", () => {
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("dark:hover:bg-slate-900/75")).toBe(
      true,
    );
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-rose-50/90")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-slate-50 dark:bg-[#0f172a]")).toBe(
      false,
    );
    expect(BG_BACKGROUND_ALPHA_RE.test("bg-background/80")).toBe(true);
    expect(BG_BACKGROUND_ALPHA_RE.test("bg-background")).toBe(false);

    expect(
      scanFilesLineByLine(uiFiles, NON_SCRIM_TRANSLUCENT_BG_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(uiFiles, BG_BACKGROUND_ALPHA_RE, {
        stripComments: true,
      }),
    ).toEqual([]);
  });

  it("6. enforces 0 private host paths, personal handles, duplicate checkmarks, and synchronous setState in useEffect across all UI primitives and this suite", () => {
    // Non-vacuous check on path/checkmark matchers
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...uiFiles, SELF_TEST_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const code = stripTsxCommentsPreserveLines(raw);
      const base = path.basename(filePath);

      expect(raw, `${base} Windows path check`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path check`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux path check`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle check`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} double checkmark check`).not.toContain(DOUBLE_CHECK);

      for (const effectBody of extractUseEffectBodies(code)) {
        expect(effectBody, `${base} useEffect setState check`).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });
});

// ── Block 2 — Behavioral RTL Verification (14 tests) ─────────────────────────

describe("Block 2 — Behavioral RTL Verification for Card, Table, Badge, Button, and Tabs", () => {
  // 7
  it("7. renders Card default size with all 7 slots, solid hairline border, solid Light/Dark CardFooter, and zero translucent DOM leaks", () => {
    const { container } = render(
      <Card data-testid="editorial-card">
        <CardHeader>
          <CardTitle>NVDA Supply Chain Memo</CardTitle>
          <CardDescription>Blackwell rack shipments track ahead of guidance.</CardDescription>
          <CardAction>
            <Badge variant="outline">SEC 10-K</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <p>CoWoS packaging utilization stays above 95% through Q4.</p>
        </CardContent>
        <CardFooter>
          <span>Verified against primary filings</span>
        </CardFooter>
      </Card>,
    );

    const card = screen.getByTestId("editorial-card");
    expect(card).toHaveAttribute("data-slot", "card");
    expect(card).toHaveAttribute("data-size", "default");
    expect(card.className).toContain("border");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card.className).not.toContain("ring-foreground/10");

    expect(container.querySelector('[data-slot="card-header"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="card-title"]')).toHaveTextContent(
      "NVDA Supply Chain Memo",
    );
    expect(
      container.querySelector('[data-slot="card-description"]'),
    ).toHaveTextContent("Blackwell rack shipments track ahead of guidance.");
    expect(container.querySelector('[data-slot="card-action"]')).toHaveTextContent(
      "SEC 10-K",
    );
    expect(container.querySelector('[data-slot="card-content"]')).toHaveTextContent(
      "CoWoS packaging utilization stays above 95% through Q4.",
    );

    const footer = container.querySelector<HTMLElement>('[data-slot="card-footer"]');
    expect(footer).not.toBeNull();
    expect(footer?.className).toContain("bg-slate-50");
    expect(footer?.className).toContain("dark:bg-[#0f172a]");
    expect(footer?.className).not.toContain("bg-muted/50");

    assertDomSolidPrimitivesClean(container);
  });

  // 8
  it('8. renders Card size="sm" compact density with solid border and solid footer tokens', () => {
    const { container } = render(
      <Card size="sm" data-testid="compact-card" className="min-w-0 max-w-full">
        <CardHeader>
          <CardTitle>0700.HK Quick Summary</CardTitle>
          <CardDescription>Tencent 騰訊 — HKEX Core Desk</CardDescription>
        </CardHeader>
        <CardContent>Advertising AI conversion lifts gross margin.</CardContent>
        <CardFooter>Board lot 100 shares</CardFooter>
      </Card>,
    );

    const card = screen.getByTestId("compact-card");
    expect(card).toHaveAttribute("data-size", "sm");
    expect(card.className).toContain("data-[size=sm]:gap-3");
    expect(card.className).toContain("data-[size=sm]:py-3");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    const footer = container.querySelector<HTMLElement>('[data-slot="card-footer"]');
    expect(footer?.className).toContain("bg-slate-50");
    expect(footer?.className).toContain("dark:bg-[#0f172a]");
    assertDomSolidPrimitivesClean(container);
  });

  // 9
  it("9. supports Card caller surface overrides (ring-0, bg-white, dark:bg-[#161e2e]) with interactive CardAction button and CardFooter link without nested interactives", () => {
    const onInspect = vi.fn();
    const { container } = render(
      <Card
        data-testid="override-card"
        className="ring-0 bg-white dark:bg-[#161e2e]"
      >
        <CardHeader>
          <CardTitle>Calibration Snapshot</CardTitle>
          <CardAction>
            <Button variant="outline" size="xs" onClick={onInspect}>
              Inspect
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>75.0% directional hit rate across 16 scored calls.</CardContent>
        <CardFooter className="justify-between">
          <span>HKT Daily Desk</span>
          <Link
            href="/accuracy"
            className={buttonVariants({ variant: "ghost", size: "xs" })}
          >
            Open Audit
          </Link>
        </CardFooter>
      </Card>,
    );

    const card = screen.getByTestId("override-card");
    expect(card.className).toContain("ring-0");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");

    fireEvent.click(screen.getByRole("button", { name: "Inspect" }));
    expect(onInspect).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Open Audit" })).toHaveAttribute(
      "href",
      "/accuracy",
    );

    assertDomSolidPrimitivesClean(container);
  });

  // 10
  it("10. renders full Table composition with all semantic slots, overflow-x-auto container, and solid Light/Dark TableFooter", () => {
    const { container } = render(
      <Table>
        <TableCaption>Verified desk accuracy by signal family</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Signal Family</TableHead>
            <TableHead>Accuracy</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Supply Chain</TableCell>
            <TableCell>80.0%</TableCell>
          </TableRow>
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell>Total</TableCell>
            <TableCell>80.0%</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );

    const scroller = container.querySelector<HTMLElement>(
      '[data-slot="table-container"]',
    );
    expect(scroller).not.toBeNull();
    expect(scroller?.className).toContain("overflow-x-auto");

    const table = screen.getByRole("table", {
      name: "Verified desk accuracy by signal family",
    });
    expect(table).toHaveAttribute("data-slot", "table");
    expect(screen.getByRole("columnheader", { name: "Signal Family" })).toHaveAttribute(
      "data-slot",
      "table-head",
    );
    expect(screen.getByRole("cell", { name: "Supply Chain" })).toHaveAttribute(
      "data-slot",
      "table-cell",
    );

    const footer = container.querySelector<HTMLElement>('[data-slot="table-footer"]');
    expect(footer).not.toBeNull();
    expect(footer?.className).toContain("bg-slate-50");
    expect(footer?.className).toContain("dark:bg-[#0f172a]");
    expect(footer?.className).not.toContain("bg-muted/50");

    assertDomSolidPrimitivesClean(container);
  });

  // 11
  it("11. applies solid hover, has-aria-expanded, and selected classes on TableRow across interactive expansion toggles", () => {
    function ExpandableLedger() {
      const [expanded, setExpanded] = React.useState(false);
      return (
        <Table>
          <TableBody>
            <TableRow data-testid="selected-row" data-state="selected">
              <TableCell>NVDA</TableCell>
              <TableCell>Selected</TableCell>
            </TableRow>
            <TableRow data-testid="expandable-row">
              <TableCell>
                <Button
                  variant="ghost"
                  size="xs"
                  aria-expanded={expanded}
                  onClick={() => setExpanded((prev) => !prev)}
                >
                  {expanded ? "Collapse 0700.HK" : "Expand 0700.HK"}
                </Button>
              </TableCell>
              <TableCell>{expanded ? "Thesis open" : "Summary"}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      );
    }

    const { container } = render(<ExpandableLedger />);

    const selectedRow = screen.getByTestId("selected-row");
    expect(selectedRow).toHaveAttribute("data-state", "selected");
    expect(selectedRow.className).toContain("data-[state=selected]:bg-muted");

    const expandableRow = screen.getByTestId("expandable-row");
    expect(expandableRow.className).toContain("hover:bg-slate-50");
    expect(expandableRow.className).toContain("has-aria-expanded:bg-slate-50");
    expect(expandableRow.className).toContain("dark:hover:bg-[#1a2438]");
    expect(expandableRow.className).toContain("dark:has-aria-expanded:bg-[#1a2438]");
    expect(expandableRow.className).not.toContain("bg-muted/50");

    const toggleBtn = screen.getByRole("button", { name: "Expand 0700.HK" });
    expect(toggleBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggleBtn);
    expect(
      screen.getByRole("button", { name: "Collapse 0700.HK" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Thesis open")).toBeInTheDocument();

    assertDomSolidPrimitivesClean(container);
  });

  // 12
  it("12. renders bilingual US (NVDA) & HKEX (0700.HK / Tencent 騰訊) table rows with custom classes and zero translucent DOM leaks", () => {
    const { container } = render(
      <Table className="tabular-nums">
        <TableCaption>Cross-market conviction ledger</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Ticker</TableHead>
            <TableHead>Market</TableHead>
            <TableHead className="text-right">Price</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>NVDA</TableCell>
            <TableCell>US Equities</TableCell>
            <TableCell className="text-right">$196.40</TableCell>
          </TableRow>
          <TableRow>
            <TableCell>0700.HK · Tencent 騰訊</TableCell>
            <TableCell>HKEX</TableCell>
            <TableCell className="text-right">HK$518.00</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );

    const table = screen.getByRole("table", {
      name: "Cross-market conviction ledger",
    });
    expect(table.className).toContain("tabular-nums");
    expect(screen.getByText("0700.HK · Tencent 騰訊")).toBeInTheDocument();
    expect(screen.getByText("HK$518.00")).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3);

    assertDomSolidPrimitivesClean(container);
  });

  // 13
  it("13. renders Badge across all 6 variants with solid Light/Dark destructive & ghost tokens and solid aria-invalid rose ring", () => {
    const variants = [
      "default",
      "secondary",
      "destructive",
      "outline",
      "ghost",
      "link",
    ] as const;

    const { container } = render(
      <div>
        {variants.map((variant) => (
          <Badge
            key={variant}
            variant={variant}
            data-testid={`badge-${variant}`}
            aria-invalid={variant === "destructive" ? true : undefined}
          >
            {variant}
          </Badge>
        ))}
      </div>,
    );

    for (const variant of variants) {
      const badge = screen.getByTestId(`badge-${variant}`);
      expect(badge).toHaveAttribute("data-slot", "badge");
      expect(badge).toHaveAttribute("data-variant", variant);
      expect(badge.className).toContain("aria-invalid:ring-rose-300");
      expect(badge.className).toContain("dark:aria-invalid:ring-rose-800");
    }

    const destructive = screen.getByTestId("badge-destructive");
    expect(destructive).toHaveAttribute("aria-invalid", "true");
    expect(destructive.className).toContain("bg-rose-50");
    expect(destructive.className).toContain("text-rose-700");
    expect(destructive.className).toContain("dark:bg-[#2a1219]");
    expect(destructive.className).toContain("dark:text-rose-300");
    expect(destructive.className).not.toContain("bg-destructive/");

    const ghost = screen.getByTestId("badge-ghost");
    expect(ghost.className).toContain("hover:bg-slate-100");
    expect(ghost.className).toContain("dark:hover:bg-[#1e293b]");
    expect(ghost.className).not.toContain("bg-muted/");

    assertDomSolidPrimitivesClean(container);
  });

  // 14
  it("14. supports Badge polymorphic render anchor prop and badgeVariants without nested interactive elements", () => {
    const { container } = render(
      <div>
        <Badge
          variant="destructive"
          render={<Link href="/signals/99" />}
          data-testid="badge-link-render"
        >
          Risk Alert
        </Badge>
        <Link
          href="/tickers/0700.HK"
          className={badgeVariants({ variant: "outline" })}
        >
          0700.HK
        </Link>
      </div>,
    );

    const renderedLink = screen.getByTestId("badge-link-render");
    expect(renderedLink.tagName).toBe("A");
    expect(renderedLink).toHaveAttribute("href", "/signals/99");
    expect(renderedLink).toHaveAttribute("data-slot", "badge");
    expect(renderedLink.className).toContain("[a]:hover:bg-rose-100");
    expect(renderedLink.className).toContain("dark:[a]:hover:bg-[#3a1822]");

    expect(screen.getByRole("link", { name: "0700.HK" })).toHaveAttribute(
      "href",
      "/tickers/0700.HK",
    );

    assertDomSolidPrimitivesClean(container);
  });

  // 15
  it("15. renders Button across all 6 variants with solid Light/Dark editorial classes and zero translucent washes", () => {
    const variants = [
      "default",
      "outline",
      "secondary",
      "ghost",
      "destructive",
      "link",
    ] as const;

    const { container } = render(
      <div>
        {variants.map((variant) => (
          <Button
            key={variant}
            variant={variant}
            data-testid={`button-${variant}`}
          >
            Action {variant}
          </Button>
        ))}
      </div>,
    );

    for (const variant of variants) {
      const btn = screen.getByTestId(`button-${variant}`);
      expect(btn).toHaveAttribute("data-slot", "button");
      expect(btn).toHaveRole("button");
    }

    const outline = screen.getByTestId("button-outline");
    expect(outline.className).toContain("bg-background");
    expect(outline.className).toContain("hover:border-[var(--al-gold)]");
    expect(outline.className).toContain("hover:bg-slate-100");
    expect(outline.className).toContain("dark:bg-[#1e293b]");
    expect(outline.className).toContain("dark:hover:bg-[#293548]");

    const ghost = screen.getByTestId("button-ghost");
    expect(ghost.className).toContain("hover:bg-slate-100");
    expect(ghost.className).toContain("dark:hover:bg-[#1e293b]");

    const destructive = screen.getByTestId("button-destructive");
    expect(destructive.className).toContain("bg-rose-50");
    expect(destructive.className).toContain("text-rose-700");
    expect(destructive.className).toContain("hover:bg-rose-100");
    expect(destructive.className).toContain("dark:bg-[#2a1219]");
    expect(destructive.className).toContain("dark:text-rose-300");
    expect(destructive.className).toContain("dark:hover:bg-[#3a1822]");

    assertDomSolidPrimitivesClean(container);
  });

  // 16
  it("16. renders Button across all 8 sizes with click invocation, disabled suppression, and aria-invalid solid rose styling", () => {
    const onActiveClick = vi.fn();
    const onDisabledClick = vi.fn();
    const sizes = [
      "default",
      "xs",
      "sm",
      "lg",
      "icon",
      "icon-xs",
      "icon-sm",
      "icon-lg",
    ] as const;

    const { container } = render(
      <div>
        {sizes.map((size) => (
          <Button
            key={size}
            size={size}
            variant="outline"
            aria-label={size.startsWith("icon") ? `Icon ${size}` : undefined}
            data-testid={`btn-size-${size}`}
            onClick={size === "default" ? onActiveClick : undefined}
          >
            {size.startsWith("icon") ? "+" : `Size ${size}`}
          </Button>
        ))}
        <Button
          variant="destructive"
          disabled
          onClick={onDisabledClick}
          data-testid="btn-disabled"
        >
          Disabled Delete
        </Button>
        <Button
          variant="outline"
          aria-invalid="true"
          data-testid="btn-invalid"
        >
          Invalid Action
        </Button>
      </div>,
    );

    expect(screen.getByTestId("btn-size-xs").className).toContain("h-6");
    expect(screen.getByTestId("btn-size-sm").className).toContain("h-7");
    expect(screen.getByTestId("btn-size-lg").className).toContain("h-9");
    expect(screen.getByTestId("btn-size-icon").className).toContain("size-8");
    expect(screen.getByTestId("btn-size-icon-xs").className).toContain("size-6");
    expect(screen.getByTestId("btn-size-icon-sm").className).toContain("size-7");
    expect(screen.getByTestId("btn-size-icon-lg").className).toContain("size-9");

    fireEvent.click(screen.getByTestId("btn-size-default"));
    expect(onActiveClick).toHaveBeenCalledTimes(1);

    const disabledBtn = screen.getByTestId("btn-disabled");
    expect(disabledBtn).toBeDisabled();
    fireEvent.click(disabledBtn);
    expect(onDisabledClick).not.toHaveBeenCalled();

    const invalidBtn = screen.getByTestId("btn-invalid");
    expect(invalidBtn).toHaveAttribute("aria-invalid", "true");
    expect(invalidBtn.className).toContain("aria-invalid:ring-rose-300");
    expect(invalidBtn.className).toContain("dark:aria-invalid:ring-rose-800");

    assertDomSolidPrimitivesClean(container);
  });

  // 17
  it("17. styles direct anchor links via buttonVariants across outline, destructive, and ghost with zero nested interactives", () => {
    const { container } = render(
      <nav aria-label="Quick desk navigation">
        <Link
          href="/signals"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          Signal History
        </Link>
        <Link
          href="/settings"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          Settings
        </Link>
        <Link
          href="/admin/system"
          className={buttonVariants({ variant: "destructive", size: "sm" })}
        >
          Diagnostics
        </Link>
      </nav>,
    );

    const signalsLink = screen.getByRole("link", { name: "Signal History" });
    expect(signalsLink).toHaveAttribute("href", "/signals");
    expect(signalsLink.className).toContain("dark:bg-[#1e293b]");
    expect(signalsLink.className).toContain("dark:hover:bg-[#293548]");

    const diagnosticsLink = screen.getByRole("link", { name: "Diagnostics" });
    expect(diagnosticsLink.className).toContain("bg-rose-50");
    expect(diagnosticsLink.className).toContain("dark:bg-[#2a1219]");

    assertDomSolidPrimitivesClean(container);
  });

  // 18
  it("18. renders Tabs default variant with solid dark:data-active:bg-[#1e293b], ARIA roles, and interactive click switching", () => {
    const { container } = render(
      <Tabs defaultValue="thesis">
        <TabsList>
          <TabsTrigger value="thesis">Thesis</TabsTrigger>
          <TabsTrigger value="filings">Filings</TabsTrigger>
          <TabsTrigger value="risk">Risk</TabsTrigger>
        </TabsList>
        <TabsContent value="thesis">Core datacenter compute thesis.</TabsContent>
        <TabsContent value="filings">SEC Form 10-K page 42 evidence.</TabsContent>
        <TabsContent value="risk">Export licensing review overhang.</TabsContent>
      </Tabs>,
    );

    const tablist = screen.getByRole("tablist");
    expect(tablist).toHaveAttribute("data-slot", "tabs-list");
    expect(tablist).toHaveAttribute("data-variant", "default");

    const thesisTab = screen.getByRole("tab", { name: "Thesis" });
    const filingsTab = screen.getByRole("tab", { name: "Filings" });
    expect(thesisTab).toHaveAttribute("data-slot", "tabs-trigger");
    expect(thesisTab).toHaveAttribute("aria-selected", "true");
    expect(filingsTab).toHaveAttribute("aria-selected", "false");
    expect(thesisTab.className).toContain("dark:data-active:bg-[#1e293b]");
    expect(thesisTab.className).not.toContain("bg-input/");
    expect(thesisTab.className).not.toContain("text-foreground/60");

    expect(screen.getByRole("tabpanel")).toHaveTextContent(
      "Core datacenter compute thesis.",
    );

    fireEvent.click(filingsTab);
    expect(filingsTab).toHaveAttribute("aria-selected", "true");
    expect(thesisTab).toHaveAttribute("aria-selected", "false");
    expect(screen.getByRole("tabpanel")).toHaveTextContent(
      "SEC Form 10-K page 42 evidence.",
    );

    assertDomSolidPrimitivesClean(container);
  });

  // 19
  it('19. supports Tabs variant="line", vertical orientation, keyboard switching, and disabled tab suppression', async () => {
    const { container } = render(
      <Tabs defaultValue="us" orientation="vertical">
        <TabsList variant="line" activateOnFocus>
          <TabsTrigger value="us">US Desk</TabsTrigger>
          <TabsTrigger value="hk">HKEX Desk</TabsTrigger>
          <TabsTrigger value="locked" disabled>
            Archive (Locked)
          </TabsTrigger>
        </TabsList>
        <TabsContent value="us">NVDA, MSFT, TSM coverage.</TabsContent>
        <TabsContent value="hk">0700.HK, 9988.HK coverage.</TabsContent>
        <TabsContent value="locked">Archived panel.</TabsContent>
      </Tabs>,
    );

    const tabsRoot = container.querySelector<HTMLElement>('[data-slot="tabs"]');
    expect(tabsRoot).toHaveAttribute("data-orientation", "vertical");

    const tablist = screen.getByRole("tablist");
    expect(tablist).toHaveAttribute("data-variant", "line");
    expect(tablist).toHaveAttribute("aria-orientation", "vertical");

    const usTab = screen.getByRole("tab", { name: "US Desk" });
    const hkTab = screen.getByRole("tab", { name: "HKEX Desk" });
    const lockedTab = screen.getByRole("tab", { name: "Archive (Locked)" });

    expect(lockedTab).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(lockedTab);
    expect(usTab).toHaveAttribute("aria-selected", "true");

    act(() => {
      usTab.focus();
    });
    fireEvent.keyDown(usTab, { key: "ArrowDown" });
    await waitFor(() => {
      expect(hkTab).toHaveFocus();
      expect(hkTab).toHaveAttribute("aria-selected", "true");
    });
    expect(screen.getByRole("tabpanel")).toHaveTextContent(
      "0700.HK, 9988.HK coverage.",
    );

    assertDomSolidPrimitivesClean(container);
  });

  // 20
  it("20. composes Card, Table, Badge, Button, Tabs, Separator, and Skeleton into a solid museum-editorial US/HKEX deck with zero translucent leaks and zero nested interactives", () => {
    const onRefresh = vi.fn();
    const { container } = render(
      <Card data-testid="integrated-deck-card">
        <CardHeader>
          <CardTitle>Institutional Coverage Desk</CardTitle>
          <CardDescription>
            Solid Light/Dark primitives across US & HKEX markets
          </CardDescription>
          <CardAction>
            <Button variant="outline" size="xs" onClick={onRefresh}>
              Refresh Desk
            </Button>
          </CardAction>
        </CardHeader>
        <Separator />
        <CardContent className="space-y-3">
          <Tabs defaultValue="live">
            <TabsList>
              <TabsTrigger value="live">Live Ledger</TabsTrigger>
              <TabsTrigger value="loading">Syncing Slot</TabsTrigger>
            </TabsList>
            <TabsContent value="live">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ticker</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell>NVDA</TableCell>
                    <TableCell>
                      <Badge variant="default">Verified</Badge>
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell>0700.HK</TableCell>
                    <TableCell>
                      <Badge variant="destructive">Risk Watch</Badge>
                    </TableCell>
                  </TableRow>
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>2 Markets</TableCell>
                    <TableCell>100% Solid</TableCell>
                  </TableRow>
                </TableFooter>
              </Table>
            </TabsContent>
            <TabsContent value="loading">
              <Skeleton
                data-testid="deck-skeleton"
                className="h-8 w-full"
              />
            </TabsContent>
          </Tabs>
        </CardContent>
        <CardFooter className="justify-between">
          <Badge variant="secondary">8th CI Layer</Badge>
          <Link
            href="/signals"
            className={buttonVariants({ variant: "ghost", size: "xs" })}
          >
            View All Signals
          </Link>
        </CardFooter>
      </Card>,
    );

    const card = screen.getByTestId("integrated-deck-card");
    expect(within(card).getByText("NVDA")).toBeInTheDocument();
    expect(within(card).getByText("0700.HK")).toBeInTheDocument();
    expect(within(card).getByText("Risk Watch")).toHaveAttribute(
      "data-variant",
      "destructive",
    );

    fireEvent.click(within(card).getByRole("button", { name: "Refresh Desk" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    assertDomSolidPrimitivesClean(container);

    // Switch to Skeleton tab and verify clean DOM there too
    fireEvent.click(within(card).getByRole("tab", { name: "Syncing Slot" }));
    expect(within(card).getByTestId("deck-skeleton")).toHaveAttribute(
      "data-slot",
      "skeleton",
    );

    assertDomSolidPrimitivesClean(container);
  });
});
