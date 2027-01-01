/**
 * Cycle 226 — Track 226C (`309th` Vitest suite, EXACTLY `20` tests):
 * Solid Museum-Editorial Craft, Classified Zero-Jargon Recovery & Access Chrome
 * Verification for `StateMessage.tsx`, `AuthGate.tsx`, and `UserMenu.tsx`.
 *
 * - Block 1 (4 static hygiene tests across all 3 owned files):
 *   1. Zero forbidden tokens across all 8 CI Fortress layers (`color-mix(`, `.al-glass`,
 *      `backdrop-blur`, `/10|/15|/20`, `dark:bg-*-950/`, non-scrim translucent `bg-<color>/[3-9][05]`,
 *      and translucent shadcn primitive tokens `bg-background/\d+`, `bg-muted/\d+`, `ring-foreground/\d+`,
 *      `bg-input/\d+`, `bg-destructive/\d+`) with non-vacuous fixtures.
 *   2. Zero `setState` calls inside `useEffect` hooks across all 3 owned components.
 *   3. Zero private host paths, personal handles, and duplicate checkmarks across all 3 files + suite.
 *   4. Crisp solid Light/Dark editorial surfaces, `min-w-0 max-w-full` mobile safety,
 *      `al-print-hide print:hidden` controls, and zero unasserted translucent border modifiers.
 *
 * - Block 2 (6 behavioral RTL tests on `StateMessage` `<ErrorState />` & `<EmptyState />`):
 *   5. `503` / Ollama offline classification -> solid rose badge + 1-click `Settings →` & `Telemetry →`.
 *   6. `401` / API key classification -> solid rose badge + 1-click `Settings →` & `Telemetry →`.
 *   7. `429` rate-limit classification -> solid amber badge + NO spurious `Settings →` link.
 *   8. `504` / timeout classification -> solid editorial badges + 1-click `Settings →` & `Telemetry →`.
 *   9. Generic & omitted errors stay clean/uncluttered with NO spurious hint or Settings link.
 *  10. Retry callback (`playDeskSound("tick")` -> `onRetry`), `Copy Details` feedback, `<EmptyState />`
 *      CTA, mobile wrap safety (`min-w-0 max-w-full break-words`), and zero nested interactives.
 *
 * - Block 3 (5 behavioral RTL tests on `AuthGate`):
 *  11. Pending loading skeleton (`aria-busy="true"`, `min-w-0 max-w-full`) while `fetchMe` is in flight.
 *  12. Unauthenticated `401` & `403` redirect to `/login` with solid Light/Dark `auth-gate-redirect` pill.
 *  13. Public `/login` & `/signup` bypass without `fetchMe` + authenticated pass-through on desk routes.
 *  14. Admin (`role: "admin"`) vs standard member (`role: "user"`) pass-through + transient `503` solid
 *      recovery card (`auth-gate-error-card`) with print-hidden `Retry Session` recovery flow.
 *  15. Solid DOM hygiene across all `<AuthGate />` states (0 forbidden washes, 0 nested interactives).
 *
 * - Block 4 (5 behavioral RTL tests on `UserMenu`):
 *  16. Solid trigger button (0 `bg-background/60` / `hover:bg-muted/40`), `al-print-hide print:hidden`,
 *      compact `p-1 2xl:px-2` budget, ARIA wiring, and guest fallback shape.
 *  17. Solid opaque dropdown panel (`bg-white dark:bg-[#161e2e] opacity-100`, `isolation: isolate`),
 *      solid `dark:border-slate-700` pulse tray, and `tabular-nums min-w-0 max-w-full` 2×3 pulse tiles.
 *  18. Live `Alerts` & `Triaged` pulse updates + 1-click privacy-safe `Copy Workspace Pulse` (`.md`),
 *      solid emerald `Copied Pulse` single-SVG feedback, and 2000ms reset.
 *  19. Sign-out cache clear + `/login` redirect, admin Operator console vs member Profile/Analysts/
 *      Model Settings/Backup navigation, Desk Audio toggle, and Escape focus restoration.
 *  20. Print-hiding (`al-print-hide print:hidden`), mobile `390×844` safety, solid DOM hygiene, and
 *      `0` nested interactives (`a button, button a, a a, button button`).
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

import { AuthGate } from "@/components/AuthGate";
import {
  buildErrorStateMarkdown,
  EmptyState,
  ErrorState,
} from "@/components/StateMessage";
import { UserMenu } from "@/components/UserMenu";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import {
  COMMUTE_REVIEWED_CHANGED_EVENT,
  getCommuteReviewedStorageKey,
} from "@/lib/commute-review-store";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import {
  clearDisciplineHistory,
  seedSampleDisciplineHistory,
} from "@/lib/discipline-streak-store";
import {
  armTickerPlanAlerts,
  clearAllLevelAlerts,
} from "@/lib/level-alerts-store";
import {
  clearPinnedTickers,
  togglePinnedTicker,
} from "@/lib/pinned-tickers-store";
import {
  clearPortfolioState,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import * as tearSheet from "@/lib/tear-sheet";
import { clearTickerNotes, saveTickerNote } from "@/lib/ticker-notes-store";
import type { UserDetail } from "@/types/api";

const { mockUsePathname, mockRouterReplace, mockRouter } = vi.hoisted(() => {
  const replace = vi.fn();
  return {
    mockUsePathname: vi.fn<() => string | null>(() => "/portfolio"),
    mockRouterReplace: replace,
    mockRouter: { replace },
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => mockRouter,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    prefetch,
    onClick,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    prefetch?: boolean;
  }) => {
    void prefetch;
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

// ── Static Hygiene Fortress Constants & Helpers ──────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const STATE_MESSAGE_FILE = path.join(SRC_ROOT, "components", "StateMessage.tsx");
const AUTH_GATE_FILE = path.join(SRC_ROOT, "components", "AuthGate.tsx");
const USER_MENU_FILE = path.join(SRC_ROOT, "components", "UserMenu.tsx");
const SELF_SUITE_FILE = path.join(
  SRC_ROOT,
  "tests",
  "state-message-and-auth-solid-craft.test.tsx",
);

const OWNED_COMPONENT_FILES = [
  STATE_MESSAGE_FILE,
  AUTH_GATE_FILE,
  USER_MENU_FILE,
] as const;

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
const TRANSLUCENT_SHADCN_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)(?:bg-background|bg-muted|bg-input|bg-destructive|ring-foreground)\/\d+\b/;

const UPGRADED_TRANSLUCENT_BORDER_RE =
  /\b(?:dark:|hover:|focus-visible:)?(?:border-rose-500\/35|border-amber-500\/35|border-emerald-500\/30|border-\[var\(--al-gold\)\]\/(?:50|55|60|70)|border-slate-700\/80|ring-\[var\(--al-gold\)\]\/(?:50|60))\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const CHECKMARK_GLYPH = "\u2713";
const DOUBLE_CHECK = [CHECKMARK_GLYPH, CHECKMARK_GLYPH].join("");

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

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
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

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
): string[] {
  const violations: string[] = [];
  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = stripCommentsPreserveLines(raw);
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

function expectClasses(el: Element, classes: readonly string[]): void {
  const cls = el.getAttribute("class") ?? "";
  for (const token of classes) {
    expect(cls).toContain(token);
  }
}

function assertDomHygiene(
  root: HTMLElement,
  options?: { checkShadcnBgAlpha?: boolean },
): void {
  const checkShadcn = options?.checkShadcnBgAlpha ?? true;
  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];

  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(SLASH_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    if (checkShadcn) {
      expect(cls).not.toMatch(TRANSLUCENT_SHADCN_BG_RE);
    }
  }

  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

function makeUser(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 226,
    email: "desk-lead@marketpulse.test",
    username: "Rachel Tam",
    saved_sectors: ["Semiconductors"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-25T09:00:00Z",
    created_at: "2026-01-10T09:00:00Z",
    updated_at: "2026-12-25T09:00:00Z",
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
}

function renderAuthGate(
  children: React.ReactNode = (
    <section data-testid="protected-desk-view">Institutional Desk</section>
  ),
) {
  const qc = createQueryClient();
  const view = render(
    <QueryClientProvider client={qc}>
      <AuthGate>{children}</AuthGate>
    </QueryClientProvider>,
  );
  return { ...view, qc };
}

function renderUserMenu(queryClient?: QueryClient) {
  const qc = queryClient ?? createQueryClient();
  const view = render(
    <QueryClientProvider client={qc}>
      <UserMenu />
    </QueryClientProvider>,
  );
  return { ...view, qc };
}

function setReviewedToday(tickers: readonly string[]) {
  const key = getCommuteReviewedStorageKey();
  if (tickers.length === 0) {
    window.localStorage.removeItem(key);
  } else {
    window.localStorage.setItem(key, JSON.stringify([...tickers]));
  }
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

function resetAllWorkspaceStores() {
  clearPortfolioState();
  clearPinnedTickers();
  clearTickerNotes();
  clearDisciplineHistory();
  clearAllLevelAlerts();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.dispatchEvent(new Event(COMMUTE_REVIEWED_CHANGED_EVENT));
}

beforeEach(() => {
  mockUsePathname.mockReset();
  mockUsePathname.mockReturnValue("/portfolio");
  mockRouterReplace.mockReset();
  resetAllWorkspaceStores();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  vi.restoreAllMocks();
  resetAllWorkspaceStores();
});

// ── Block 1 — Static Hygiene Fortress Across All 3 Owned Files (4 tests) ─────

describe("Block 1 — 8-Layer CI Hygiene Fortress across StateMessage, AuthGate, and UserMenu", () => {
  it("1. enforces zero forbidden tokens across all 8 CI Fortress layers in StateMessage.tsx, AuthGate.tsx, and UserMenu.tsx", () => {
    // Non-vacuous positive checks proving every scanner catches real violations
    expect(COLOR_MIX_RE.test("color-mix(in srgb, white 50%, transparent)")).toBe(
      true,
    );
    expect(AL_GLASS_RE.test(`card ${["al", "glass"].join("-")}`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-md`)).toBe(
      true,
    );
    expect(SLASH_10_15_20_RE.test(" bg-rose-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-white/80")).toBe(true);
    expect(TRANSLUCENT_SHADCN_BG_RE.test("bg-background/60 hover:bg-muted/40")).toBe(
      true,
    );

    expect(scanFilesLineByLine(OWNED_COMPONENT_FILES, COLOR_MIX_RE)).toEqual([]);
    expect(scanFilesLineByLine(OWNED_COMPONENT_FILES, AL_GLASS_RE)).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, BACKDROP_BLUR_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, SLASH_10_15_20_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, DARK_950_TRANSLUCENT_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, NON_SCRIM_TRANSLUCENT_BG_RE),
    ).toEqual([]);
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, TRANSLUCENT_SHADCN_BG_RE),
    ).toEqual([]);
  });

  it("2. enforces zero setState calls inside useEffect hooks across StateMessage.tsx, AuthGate.tsx, and UserMenu.tsx", () => {
    // Non-vacuous positive fixture
    const badEffect = extractUseEffectBodies(
      "React.useEffect(() => { setCount(1); }, []);",
    );
    expect(badEffect).toHaveLength(1);
    expect(badEffect[0]).toMatch(/\bset[A-Z][A-Za-z0-9_]*\s*\(/);

    for (const filePath of OWNED_COMPONENT_FILES) {
      const code = stripCommentsPreserveLines(fs.readFileSync(filePath, "utf8"));
      const effectBodies = extractUseEffectBodies(code);
      expect(effectBodies.length).toBeGreaterThanOrEqual(1);
      for (const body of effectBodies) {
        expect(body, path.basename(filePath)).not.toMatch(
          /\bset[A-Z][A-Za-z0-9_]*\s*\(/,
        );
      }
    }
  });

  it("3. enforces zero private host paths, personal handles, and duplicate checkmarks across all 3 components and this suite", () => {
    // Non-vacuous checks
    expect(`prefix ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`bad ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    for (const filePath of [...OWNED_COMPONENT_FILES, SELF_SUITE_FILE]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} duplicate checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });

  it("4. enforces solid Light/Dark editorial surfaces, min-w-0 max-w-full mobile safety, print:hidden controls, and zero unasserted translucent border modifiers", () => {
    expect(
      scanFilesLineByLine(OWNED_COMPONENT_FILES, UPGRADED_TRANSLUCENT_BORDER_RE),
    ).toEqual([]);

    for (const filePath of OWNED_COMPONENT_FILES) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Light solid surface`).toContain("bg-white");
      expect(raw, `${base} Dark solid surface`).toContain("dark:bg-[#161e2e]");
      expect(raw, `${base} Editorial outline`).toContain(
        "border-[var(--al-outline)]",
      );
      expect(raw, `${base} Mobile min-w-0`).toContain("min-w-0");
      expect(raw, `${base} Mobile max-w-full`).toContain("max-w-full");
      expect(raw, `${base} Print hiding`).toContain("al-print-hide print:hidden");
    }
  });
});

// ── Block 2 — Behavioral RTL Verification on StateMessage (6 tests) ──────────

describe("Block 2 — StateMessage (<ErrorState /> & <EmptyState />) classified recovery & solid craft", () => {
  it("5. classifies 503 and Ollama offline errors with solid rose badge and 1-click Settings → / Telemetry → links", () => {
    const { rerender, container } = render(
      <ErrorState
        title="Model run interrupted"
        detail="Ollama unreachable on 127.0.0.1:11434 (provider_offline)"
        onRetry={() => {}}
      />,
    );

    const ollamaHint = screen.getByTestId("error-state-hint");
    expect(ollamaHint).toHaveAttribute("data-error-category", "engine_offline");
    expect(ollamaHint).toHaveTextContent(
      "Engine offline — start Ollama or switch provider in Settings.",
    );
    expectClasses(ollamaHint, SOLID_ROSE_HINT_CLASSES);
    expect(screen.getByTestId("error-state-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByTestId("error-state-telemetry-link")).toHaveAttribute(
      "href",
      "/observability",
    );
    assertDomHygiene(container);

    rerender(
      <ErrorState
        title="Backend unavailable"
        detail="HTTP 503 Service Unavailable"
        onRetry={() => {}}
      />,
    );

    const http503Hint = screen.getByTestId("error-state-hint");
    expect(http503Hint).toHaveAttribute("data-error-category", "network");
    expect(http503Hint).toHaveTextContent(
      "API unreachable — check backend status and retry.",
    );
    expectClasses(http503Hint, SOLID_ROSE_HINT_CLASSES);
    expect(screen.getByTestId("error-state-settings-link")).toHaveTextContent(
      "Settings →",
    );
    assertDomHygiene(container);
  });

  it("6. classifies 401 and API key errors with solid rose badge and actionable Settings → link", () => {
    const { container } = render(
      <ErrorState
        title="Provider rejected credentials"
        detail="HTTP 401 Unauthorized — invalid API key"
        onRetry={() => {}}
      />,
    );

    const hint = screen.getByTestId("error-state-hint");
    expect(hint).toHaveAttribute("data-error-category", "auth");
    expect(hint).toHaveTextContent("Session or API key issue — check Settings.");
    expectClasses(hint, SOLID_ROSE_HINT_CLASSES);

    const settingsLink = screen.getByTestId("error-state-settings-link");
    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.className).toContain("dark:border-slate-700");

    assertDomHygiene(container);
  });

  it("7. classifies 429 rate-limit errors with solid amber badge and omits spurious Settings → link", () => {
    const { container } = render(
      <ErrorState
        title="Provider throttled"
        detail="HTTP 429: Too many requests — rate limit hit"
        onRetry={() => {}}
      />,
    );

    const hint = screen.getByTestId("error-state-hint");
    expect(hint).toHaveAttribute("data-error-category", "rate_limit");
    expect(hint).toHaveTextContent("Rate limit hit — wait a moment and retry.");
    expectClasses(hint, SOLID_AMBER_HINT_CLASSES);

    expect(
      screen.queryByTestId("error-state-recovery-links"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-settings-link"),
    ).not.toBeInTheDocument();
    assertDomHygiene(container);
  });

  it("8. classifies 504 gateway and request timeout errors with solid badges and 1-click Settings → recovery", () => {
    const { rerender, container } = render(
      <ErrorState
        title="Synthesis stalled"
        detail="Upstream request timed out after 30s"
        onRetry={() => {}}
      />,
    );

    const timeoutHint = screen.getByTestId("error-state-hint");
    expect(timeoutHint).toHaveAttribute("data-error-category", "timeout");
    expect(timeoutHint).toHaveTextContent(
      "Request timed out — retry in a moment.",
    );
    expectClasses(timeoutHint, SOLID_AMBER_HINT_CLASSES);
    expect(screen.getByTestId("error-state-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    assertDomHygiene(container);

    rerender(
      <ErrorState
        title="Edge gateway timeout"
        detail="HTTP 504 Gateway Timeout from upstream"
        onRetry={() => {}}
      />,
    );

    const gateway504Hint = screen.getByTestId("error-state-hint");
    expect(gateway504Hint).toHaveAttribute("data-error-category", "network");
    expect(gateway504Hint).toHaveTextContent(
      "API unreachable — check backend status and retry.",
    );
    expectClasses(gateway504Hint, SOLID_ROSE_HINT_CLASSES);
    expect(screen.getByTestId("error-state-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    assertDomHygiene(container);
  });

  it("9. keeps generic and blank errors clean and uncluttered with zero spurious hint or Settings → link", () => {
    const { rerender, container } = render(
      <ErrorState
        title="Unable to parse dossier payload"
        detail="Unexpected serializer field mismatch"
        onRetry={() => {}}
      />,
    );

    expect(screen.getByTestId("error-state")).toHaveTextContent(
      "Unable to parse dossier payload",
    );
    expect(screen.getByTestId("error-state-detail")).toHaveTextContent(
      "Unexpected serializer field mismatch",
    );
    expect(screen.queryByTestId("error-state-hint")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-recovery-links"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-settings-link"),
    ).not.toBeInTheDocument();
    assertDomHygiene(container);

    rerender(<ErrorState title="Something unexpected happened" />);
    expect(screen.queryByTestId("error-state-detail")).not.toBeInTheDocument();
    expect(screen.queryByTestId("error-state-hint")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-copy-btn"),
    ).not.toBeInTheDocument();
    assertDomHygiene(container);
  });

  it("10. wires ErrorState retry/copy callbacks and EmptyState CTA with solid Light/Dark medallions, mobile wrap safety, and 0 nested interactives", async () => {
    vi.useFakeTimers();
    const order: string[] = [];
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockImplementation(() => {
      order.push("tick");
      return true;
    });
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const onRetry = vi.fn(() => {
      order.push("retry");
    });
    const onEmptyAction = vi.fn();

    const { container } = render(
      <div>
        <ErrorState
          title="LongErrorTitleWithoutSpacesForMobile390ViewportSafetyCheck"
          detail="ECONNREFUSED https://upstream-gateway-example.internal/api/v2/research/dossier/batch"
          onRetry={onRetry}
        />
        <EmptyState
          title="No positions tracked yet"
          detail="Add a ticker or import your desk ledger to begin daily discipline tracking."
          action={
            <button
              type="button"
              data-testid="empty-cta-btn"
              onClick={onEmptyAction}
            >
              Add first holding
            </button>
          }
        />
      </div>,
    );

    const retryBtn = screen.getByTestId("error-state-retry-btn");
    expect(retryBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
    );
    fireEvent.click(retryBtn);
    expect(order).toEqual(["tick", "retry"]);
    expect(onRetry).toHaveBeenCalledTimes(1);

    const copyBtn = screen.getByTestId("error-state-copy-btn");
    expect(copyBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(copyBtn.className).toContain("dark:border-slate-700");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });
    expect(copySpy).toHaveBeenCalledWith(
      buildErrorStateMarkdown(
        "LongErrorTitleWithoutSpacesForMobile390ViewportSafetyCheck",
        "ECONNREFUSED https://upstream-gateway-example.internal/api/v2/research/dossier/batch",
      ),
    );
    expect(playSpy).toHaveBeenCalledTimes(2);
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.className).toContain("dark:border-emerald-800");
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
    expect(copyBtn.textContent).not.toContain(CHECKMARK_GLYPH);

    const emptyCard = screen.getByTestId("empty-state");
    expect(emptyCard).toHaveAttribute("role", "status");
    expect(emptyCard).toHaveClass("min-w-0", "max-w-full", "bg-white");
    expect(emptyCard.className).toContain("dark:bg-[#161e2e]");
    expect(screen.getByTestId("empty-state-medallion").className).toContain(
      "dark:border-[var(--al-gold)]",
    );

    fireEvent.click(screen.getByTestId("empty-cta-btn"));
    expect(onEmptyAction).toHaveBeenCalledTimes(1);

    assertDomHygiene(container);
  });
});

// ── Block 3 — Behavioral RTL Verification on AuthGate (5 tests) ──────────────

describe("Block 3 — AuthGate solid access chrome & session recovery", () => {
  it("11. renders a mobile-safe aria-busy loading skeleton while fetchMe is pending", () => {
    const deferred = createDeferred<UserDetail>();
    vi.spyOn(api, "fetchMe").mockReturnValueOnce(deferred.promise);

    renderAuthGate();

    const skeleton = screen.getByLabelText("Loading…");
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(skeleton).toHaveClass("min-w-0", "max-w-full");
    expect(
      screen.queryByTestId("protected-desk-view"),
    ).not.toBeInTheDocument();
  });

  it("12. redirects to /login and renders the crisp solid auth-gate-redirect pill on ApiError 401 and 403", async () => {
    vi.spyOn(api, "fetchMe").mockRejectedValueOnce(
      new ApiError(401, "Session expired"),
    );

    const firstView = renderAuthGate();
    const pill401 = await screen.findByTestId("auth-gate-redirect");
    expect(pill401).toHaveAttribute("role", "status");
    expect(pill401).toHaveTextContent("Redirecting to sign in…");
    expectClasses(pill401, [
      "min-w-0",
      "max-w-full",
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:border-slate-700",
      "dark:bg-[#161e2e]",
    ]);

    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledWith("/login");
    });
    expect(
      screen.queryByTestId("protected-desk-view"),
    ).not.toBeInTheDocument();
    firstView.unmount();

    mockRouterReplace.mockReset();
    vi.spyOn(api, "fetchMe").mockRejectedValueOnce(
      new ApiError(403, "Forbidden"),
    );

    renderAuthGate();
    expect(await screen.findByTestId("auth-gate-redirect")).toHaveTextContent(
      "Redirecting to sign in…",
    );
    await waitFor(() => {
      expect(mockRouterReplace).toHaveBeenCalledWith("/login");
    });
  });

  it("13. passes public /login and /signup routes straight through without fetchMe and renders protected children once authenticated", async () => {
    const fetchMeSpy = vi.spyOn(api, "fetchMe");

    mockUsePathname.mockReturnValue("/login");
    const loginView = renderAuthGate(
      <div data-testid="public-login-form">Sign In Form</div>,
    );
    expect(screen.getByTestId("public-login-form")).toBeInTheDocument();
    expect(fetchMeSpy).not.toHaveBeenCalled();
    expect(mockRouterReplace).not.toHaveBeenCalled();
    loginView.unmount();

    mockUsePathname.mockReturnValue("/signup/verify");
    const signupView = renderAuthGate(
      <div data-testid="public-signup-form">Verify Signup</div>,
    );
    expect(screen.getByTestId("public-signup-form")).toBeInTheDocument();
    expect(fetchMeSpy).not.toHaveBeenCalled();
    signupView.unmount();

    mockUsePathname.mockReturnValue("/portfolio");
    fetchMeSpy.mockResolvedValueOnce(makeUser());
    renderAuthGate();

    expect(await screen.findByTestId("protected-desk-view")).toBeInTheDocument();
    expect(fetchMeSpy).toHaveBeenCalledTimes(1);
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it("14. passes both authenticated standard members and admins cleanly while surfacing a print-hidden retry recovery card on transient 503 failure", async () => {
    const fetchMeSpy = vi.spyOn(api, "fetchMe");
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Non-admin standard member passes AuthGate cleanly
    fetchMeSpy.mockResolvedValueOnce(makeUser({ role: "user" }));
    const memberView = renderAuthGate(
      <div data-testid="member-desk">Member Desk</div>,
    );
    expect(await screen.findByTestId("member-desk")).toBeInTheDocument();
    expect(mockRouterReplace).not.toHaveBeenCalled();
    memberView.unmount();

    // Admin user passes AuthGate cleanly
    fetchMeSpy.mockResolvedValueOnce(makeUser({ role: "admin" }));
    const adminView = renderAuthGate(
      <div data-testid="admin-desk">Admin Desk</div>,
    );
    expect(await screen.findByTestId("admin-desk")).toBeInTheDocument();
    expect(mockRouterReplace).not.toHaveBeenCalled();
    adminView.unmount();

    // Transient 503 failure -> solid editorial error card -> Retry Session recovers
    const retryDeferred = createDeferred<UserDetail>();
    fetchMeSpy
      .mockRejectedValueOnce(new ApiError(503, "Backend warming up"))
      .mockReturnValueOnce(retryDeferred.promise);

    renderAuthGate();
    const errorCard = await screen.findByTestId("auth-gate-error-card");
    expect(errorCard).toHaveAttribute("role", "alert");
    expectClasses(errorCard, [
      "min-w-0",
      "max-w-full",
      "bg-white",
      "dark:border-slate-700",
      "dark:bg-[#161e2e]",
    ]);
    expect(screen.getByTestId("auth-gate-error-detail")).toHaveTextContent(
      "Backend warming up",
    );

    const retryBtn = screen.getByTestId("auth-gate-retry-btn");
    expect(retryBtn).toHaveClass("al-print-hide", "print:hidden");
    expect(retryBtn.className).toContain("focus-visible:ring-[var(--al-gold)]");

    fireEvent.click(retryBtn);
    expect(playSpy).toHaveBeenCalledWith("tick");
    await waitFor(() => {
      expect(screen.getByTestId("auth-gate-retry-btn")).toBeDisabled();
      expect(screen.getByTestId("auth-gate-retry-btn")).toHaveTextContent(
        "Retrying…",
      );
    });

    await act(async () => {
      retryDeferred.resolve(makeUser({ role: "admin" }));
      await retryDeferred.promise;
    });

    expect(await screen.findByTestId("protected-desk-view")).toBeInTheDocument();
  });

  it("15. enforces solid DOM hygiene and zero nested interactives across all AuthGate states", async () => {
    const fetchMeSpy = vi.spyOn(api, "fetchMe");

    // 1. Loading skeleton
    const pendingDeferred = createDeferred<UserDetail>();
    fetchMeSpy.mockReturnValueOnce(pendingDeferred.promise);
    const skeletonView = renderAuthGate();
    expect(screen.getByLabelText("Loading…")).toBeInTheDocument();
    assertDomHygiene(skeletonView.container);
    skeletonView.unmount();

    // 2. Unauthenticated 401 redirect pill
    fetchMeSpy.mockRejectedValueOnce(new ApiError(401, "Unauthorized"));
    const redirectView = renderAuthGate();
    await screen.findByTestId("auth-gate-redirect");
    assertDomHygiene(redirectView.container);
    redirectView.unmount();

    // 3. Transient 502 error recovery card
    fetchMeSpy.mockRejectedValueOnce(new ApiError(502, "Bad Gateway"));
    const errorView = renderAuthGate();
    await screen.findByTestId("auth-gate-error-card");
    assertDomHygiene(errorView.container);
    errorView.unmount();
  });
});

// ── Block 4 — Behavioral RTL Verification on UserMenu (5 tests) ──────────────

describe("Block 4 — UserMenu solid dropdown, live pulse, copy brief & mobile/print craft", () => {
  it("16. renders a crisp solid trigger button (zero bg-background/60 or hover:bg-muted/40) with print:hidden, compact width budget, and guest fallback", async () => {
    vi.spyOn(api, "fetchMe").mockRejectedValueOnce(new Error("Offline guest"));

    renderUserMenu();

    const trigger = screen.getByTestId("user-menu-trigger");
    await waitFor(() => {
      expect(trigger).toHaveAttribute("title", "guest");
    });

    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveAttribute("aria-controls", "user-account-menu");
    expect(trigger).toHaveAttribute("aria-label", "Account menu (guest)");
    expect(trigger).toHaveTextContent("?");
    expect(screen.getByTestId("user-menu-email")).toHaveTextContent("guest");

    expectClasses(trigger, [
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:border-slate-700",
      "dark:bg-[#161e2e]",
      "p-1",
      "2xl:px-2",
    ]);
    expect(trigger.className).not.toMatch(TRANSLUCENT_SHADCN_BG_RE);
  });

  it("17. opens a 100% solid opaque Light/Dark dropdown with tabular-nums mobile-safe 2×3 workspace pulse tiles", () => {
    vi.spyOn(api, "fetchMe").mockResolvedValueOnce(makeUser());
    seedSampleDisciplineHistory();
    upsertPortfolioHolding({
      ticker: "NVDA",
      shares: 25,
      avgCost: 130,
      currency: "USD",
    });

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    const dropdown = screen.getByTestId("user-menu-dropdown");
    expect(dropdown).toHaveAttribute("role", "menu");
    expectClasses(dropdown, [
      "al-print-hide",
      "print:hidden",
      "w-64",
      "min-w-0",
      "max-w-[calc(100vw-1.5rem)]",
      "border-[var(--al-outline)]",
      "bg-white",
      "opacity-100",
      "dark:border-slate-700",
      "dark:bg-[#161e2e]",
    ]);
    expect(dropdown.style.opacity).toBe("1");
    expect(dropdown.style.isolation).toBe("isolate");

    const pulse = within(dropdown).getByTestId("user-menu-workspace-pulse");
    expectClasses(pulse, [
      "grid-cols-2",
      "min-w-0",
      "max-w-full",
      "bg-slate-50",
      "dark:border-slate-700",
      "dark:bg-[#0f172a]",
    ]);
    expect(pulse.className).not.toContain("dark:border-slate-700/80");

    const tileIds = [
      "user-menu-pulse-streak",
      "user-menu-pulse-book",
      "user-menu-pulse-pins",
      "user-menu-pulse-notes",
      "user-menu-pulse-alerts",
      "user-menu-pulse-reviewed",
    ] as const;

    for (const id of tileIds) {
      const tile = within(pulse).getByTestId(id);
      expect(tile).toHaveClass("tabular-nums", "min-w-0", "max-w-full");
      expect(tile.className).not.toMatch(UPGRADED_TRANSLUCENT_BORDER_RE);
    }

    const streakTile = within(pulse).getByTestId("user-menu-pulse-streak");
    expect(streakTile).toHaveTextContent("4d Streak");
    expectClasses(streakTile, [
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:border-[var(--al-gold)]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    ]);
  });

  it("18. updates live Alerts & Triaged pulse tiles and copies privacy-safe workspace pulse Markdown with solid emerald feedback", async () => {
    vi.useFakeTimers();
    vi.spyOn(api, "fetchMe").mockResolvedValueOnce(
      makeUser({ email: "private-desk@wealth.hk" }),
    );
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderUserMenu();
    fireEvent.click(screen.getByTestId("user-menu-trigger"));

    act(() => {
      togglePinnedTicker("0700.HK");
      saveTickerNote("0700.HK", "CONFIDENTIAL_MEMO_DO_NOT_COPY");
      armTickerPlanAlerts({
        ticker: "0700.HK",
        currencyPrefix: "HK$",
        entryPrice: 380,
        stopPrice: 345,
        targetPrice: 445,
      });
      setReviewedToday(["0700.HK", "NVDA"]);
    });

    expect(screen.getByTestId("user-menu-pulse-pins")).toHaveTextContent(
      "1 Pinned",
    );
    expect(screen.getByTestId("user-menu-pulse-notes")).toHaveTextContent(
      "1 Notes",
    );
    expect(screen.getByTestId("user-menu-pulse-alerts")).toHaveTextContent(
      "3 Alerts",
    );
    expect(screen.getByTestId("user-menu-pulse-reviewed")).toHaveTextContent(
      "2 Triaged",
    );

    const copyBtn = screen.getByTestId("user-menu-copy-pulse-btn");
    expect(copyBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(copyBtn.className).not.toMatch(UPGRADED_TRANSLUCENT_BORDER_RE);

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledTimes(1);
    const md = copySpy.mock.calls[0]?.[0] ?? "";
    expect(md).toContain("| Pinned Ideas | 1 |");
    expect(md).toContain("| Private Notes | 1 |");
    expect(md).toContain("| Armed Price Alerts | 3 |");
    expect(md).toContain("| Triaged Today | 2 |");
    expect(md).not.toContain("private-desk@wealth.hk");
    expect(md).not.toContain("CONFIDENTIAL_MEMO_DO_NOT_COPY");
    expect(md).not.toContain("0700.HK");

    expect(playSpy).toHaveBeenCalledWith("complete");
    expect(copyBtn).toHaveAttribute("data-copied", "true");
    expect(copyBtn).toHaveTextContent("Copied Pulse");
    expect(copyBtn.textContent).not.toContain(CHECKMARK_GLYPH);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    expect(copyBtn).toHaveTextContent("Copy Workspace Pulse");
  });

  it("19. renders admin vs member navigation, handles Profile/Backup/Desk Audio controls, Escape focus restore, and Sign out cache clear", async () => {
    const fetchMeSpy = vi.spyOn(api, "fetchMe");
    const logoutSpy = vi.spyOn(api, "logout").mockResolvedValue({ ok: true });
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    // Admin user sees Operator console link
    fetchMeSpy.mockResolvedValueOnce(makeUser({ role: "admin" }));
    const adminView = renderUserMenu();
    const trigger = screen.getByTestId("user-menu-trigger");
    await waitFor(() => {
      expect(trigger).toHaveAttribute("title", "desk-lead@marketpulse.test");
    });

    fireEvent.click(trigger);
    const dropdown = screen.getByTestId("user-menu-dropdown");
    expect(
      within(dropdown).getByRole("menuitem", { name: "Profile" }),
    ).toHaveAttribute("href", "/profile");
    expect(
      within(dropdown).getByRole("menuitem", { name: /Operator console/i }),
    ).toHaveAttribute("href", "/admin");
    expect(
      within(dropdown).getByRole("menuitem", { name: /Analysts/i }),
    ).toHaveAttribute("href", "/agents");
    expect(
      within(dropdown).getByRole("menuitem", { name: /Model Settings/i }),
    ).toHaveAttribute("href", "/settings");
    expect(within(dropdown).getByTestId("user-menu-backup-link")).toHaveAttribute(
      "href",
      "/profile#workspace-backup",
    );

    // Desk Audio inline toggle enables + plays tick without closing menu
    const audioToggle = within(dropdown).getByTestId("user-menu-audio-toggle");
    fireEvent.click(audioToggle);
    expect(audioToggle).toHaveAttribute("aria-checked", "true");
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("user-menu-dropdown")).toBeInTheDocument();

    // Escape closes menu and restores focus to trigger
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByTestId("user-menu-dropdown"),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    // Sign out clears QueryClient and redirects to /login
    const clearSpy = vi.spyOn(adminView.qc, "clear");
    const originalLocation = window.location;
    const mockLocation = { ...originalLocation, href: "http://localhost/" };
    Object.defineProperty(window, "location", {
      value: mockLocation,
      writable: true,
      configurable: true,
    });

    try {
      fireEvent.click(trigger);
      fireEvent.click(screen.getByRole("menuitem", { name: "Sign out" }));

      await waitFor(() => {
        expect(logoutSpy).toHaveBeenCalledTimes(1);
        expect(clearSpy).toHaveBeenCalledTimes(1);
        expect(mockLocation.href).toBe("/login");
      });
    } finally {
      Object.defineProperty(window, "location", {
        value: originalLocation,
        writable: true,
        configurable: true,
      });
    }
    adminView.unmount();
  });

  it("20. enforces print:hidden chrome, mobile overflow safety, solid DOM hygiene, and 0 nested interactives across opened UserMenu", () => {
    vi.spyOn(api, "fetchMe").mockResolvedValueOnce(makeUser({ role: "admin" }));
    seedSampleDisciplineHistory();
    armTickerPlanAlerts({
      ticker: "NVDA",
      currencyPrefix: "$",
      entryPrice: 120,
      stopPrice: 108,
      targetPrice: 155,
    });
    setReviewedToday(["NVDA"]);
    setDeskSoundEnabled(true);

    const { container } = renderUserMenu();
    const outerWrapper = container.firstElementChild as HTMLElement;
    expect(outerWrapper).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
    );

    const trigger = screen.getByTestId("user-menu-trigger");
    fireEvent.click(trigger);

    const dropdown = screen.getByTestId("user-menu-dropdown");
    expect(dropdown).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-[calc(100vw-1.5rem)]",
    );

    // Verify 0 nested interactives and 0 forbidden washes across entire rendered UserMenu tree
    assertDomHygiene(container, { checkShadcnBgAlpha: false });
    // Verify UserMenu's own trigger and dropdown subtree have 0 translucent shadcn bg/ring washes
    assertDomHygiene(trigger, { checkShadcnBgAlpha: true });
    assertDomHygiene(dropdown, { checkShadcnBgAlpha: true });
  });
});
