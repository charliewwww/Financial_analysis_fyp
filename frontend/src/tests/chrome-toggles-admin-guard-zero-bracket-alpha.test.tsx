/**
 * MarketPulse Cycle 237 — Track 237B (`340th` Vitest Suite, EXACTLY `20` tests):
 * Zero Bracketed `[var(...)]/NN` & Zero `/NN` Alpha Sweep Across All 5 Chrome,
 * Admin Guard & Header Toggle Components (`RequireAdmin.tsx`, `AppChrome.tsx`,
 * `MarketToggle.tsx`, `HubSubNav.tsx`, `ThemeToggle.tsx` — 13 -> 0 alpha hits)
 * + 11-Layer Hygiene Fortress & Behavioral RTL Verification:
 *
 * - Block 1 — Static Zero-Any-Alpha & 11-Layer Hygiene Fortress (4 tests):
 *   1. Enforces 0 bracketed `[var(...)]/NN` AND 0 `/NN` alpha modifiers of ANY kind
 *      across all 5 components (raw & comment-stripped) with non-vacuous fixtures.
 *   2. Enforces full 11-layer hygiene (`color-mix(`, `.al-glass`, `backdrop-blur`,
 *      `backdrop-filter`, `rgba(`, `/10|/15|/20`, `dark:bg-<color>-950/`, `ring-foreground/`,
 *      semantic translucent `bg-<semantic>/NN`, Layer 11 border/ring/divide alpha) across all 5 files.
 *   3. Verifies solid Light/Dark editorial replacement tokens (`focus-visible:ring-[var(--al-gold)]`,
 *      `border-[var(--al-gold)]`, `hover:border-[var(--al-gold)]`, `border-[var(--al-outline)]`,
 *      `bg-[var(--al-surface-elevated)]`) & preserved `data-testid` anchors across all 5 files.
 *   4. Enforces 0 private host paths, 0 personal handles, 0 duplicate checkmarks, and
 *      0 synchronous `setState` in `useEffect` across all 5 files and this 340th suite.
 *
 * - Block 2 — `RequireAdmin` Behavioral RTL & Zero-Alpha DOM Audit (3 tests):
 *   5. Pending skeleton (`require-admin-skeleton`, `aria-busy="true"`) & admin pass-through.
 *   6. Non-admin calm-luxury 403 gate (`require-admin-forbidden`, solid brushed-gold
 *      `<ShieldAlert />` medallion, `require-admin-identity` + blank-role `"member"` fallback,
 *      solid gold focus/hover links).
 *   7. Query-error 403 gate without identity pill, solid DOM & zero nested interactives.
 *
 * - Block 3 — `AppChrome` Behavioral RTL & Zero-Alpha DOM Audit (3 tests):
 *   8. `isBareRoute` normalization & bare auth routes (`/login`, `/signup/step-2`) shell omission.
 *   9. Normal routes (`/`, `/tickers`) WCAG-AA `skip-to-main-link`, solid sticky `<header>`,
 *      `<main id="main-content" tabIndex={-1}>` wrapping `AuthGate`, and floating docks.
 *  10. Footer `footer-quick-links` (`/plans`, `/settings`) & `footer-shortcuts-btn` solid
 *      gold focus/hover tokens, `playDeskSound("tick")` ordering, & zero nested interactives.
 *
 * - Block 4 — `MarketToggle` Behavioral RTL, US <-> HKEX & Held Badges Audit (4 tests):
 *  11. `countHoldingsByMarket` mixed US/HKEX (`700.HK` / `0700.HK`) & invalid-share exclusion.
 *  12. US <-> HKEX toggle, `aria-pressed`, `localStorage`, audio strictly on change, solid focus rings.
 *  13. Live reactive held-position micro-badges (`market-toggle-count-us` / `-hk`) with solid fills.
 *  14. Strict zero-currency/zero-note privacy guard, zero `/NN` alpha & zero nested interactives.
 *
 * - Block 5 — `HubSubNav` Behavioral RTL & Zero-Alpha DOM Audit (3 tests):
 *  15. `findActiveHubSubNavHref` exact, trailing-slash, longest-prefix & root `"/"` isolation + empty render.
 *  16. Solid pill container, exclusive `aria-current="page"` brushed-gold active tab, solid
 *      hover/focus gold borders/rings, and numeric `0` / count / string badge parity.
 *  17. Tactile `playDeskSound("tick")` strictly on inactive tab clicks, reactive route switch,
 *      and zero `/NN` alpha / zero nested interactives.
 *
 * - Block 6 — `ThemeToggle` Behavioral RTL, Solid Focus Rings & Zero-Alpha Audit (3 tests):
 *  18. Light <-> Dark toggle (`theme-toggle-btn`), `aria-pressed`, `title`, document/storage sync,
 *      solid `focus-visible:ring-[var(--al-gold)]`, and `print:hidden`.
 *  19. Tactile `playDeskSound("tick")` with opt-in mute default end-to-end & single decorative SVG.
 *  20. External `applyTheme` & cross-tab `StorageEvent` sync + full zero-alpha & zero nested DOM audit.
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
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AppChrome, isBareRoute } from "@/components/AppChrome";
import {
  HubSubNav,
  findActiveHubSubNavHref,
  type HubSubNavItem,
} from "@/components/HubSubNav";
import {
  MarketToggle,
  countHoldingsByMarket,
} from "@/components/MarketToggle";
import { RequireAdmin } from "@/components/RequireAdmin";
import { ThemeToggle } from "@/components/ThemeToggle";
import * as deskAudio from "@/lib/desk-audio";
import { setDeskSoundEnabled } from "@/lib/desk-audio";
import { DESK_SUB_NAV } from "@/lib/hub-nav";
import { MarketProvider } from "@/lib/market-context";
import {
  clearPortfolioState,
  loadSampleHkUsPortfolio,
  removePortfolioHolding,
  setPortfolioIdleCash,
  upsertPortfolioHolding,
} from "@/lib/portfolio-store";
import { THEME_STORAGE_KEY, applyTheme } from "@/lib/theme";
import type { UserDetail } from "@/types/api";

const {
  mockUsePathname,
  mockTriggerKeyboardShortcutsModal,
  mockFetchMe,
} = vi.hoisted(() => ({
  mockUsePathname: vi.fn<() => string | null>(() => "/"),
  mockTriggerKeyboardShortcutsModal: vi.fn(),
  mockFetchMe: vi.fn<() => Promise<UserDetail>>(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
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

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    fetchMe: () => mockFetchMe(),
  };
});

vi.mock("@/components/AppNav", () => ({
  AppNav: () => <div data-testid="mock-app-nav">AppNav</div>,
}));
vi.mock("@/components/CommandPalette", () => ({
  CommandPalette: () => (
    <div data-testid="mock-command-palette">CommandPalette</div>
  ),
}));
vi.mock("@/components/MobileNav", () => ({
  MobileNav: () => <div data-testid="mock-mobile-nav">MobileNav</div>,
}));
vi.mock("@/components/FloatingEvidenceChat", () => ({
  FloatingEvidenceChat: () => (
    <div data-testid="mock-floating-evidence-chat">FloatingEvidenceChat</div>
  ),
}));
vi.mock("@/components/UserMenu", () => ({
  UserMenu: () => <div data-testid="mock-user-menu">UserMenu</div>,
}));
vi.mock("@/components/RunProgressDock", () => ({
  RunProgressDock: () => (
    <div data-testid="mock-run-progress-dock">RunProgressDock</div>
  ),
}));
vi.mock("@/components/overnight/OvernightDock", () => ({
  OvernightDock: () => (
    <div data-testid="mock-overnight-dock">OvernightDock</div>
  ),
}));
vi.mock("@/components/AuthGate", () => ({
  AuthGate: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="mock-auth-gate">{children}</div>
  ),
}));
vi.mock("@/components/KeyboardShortcuts", () => ({
  KeyboardShortcuts: () => (
    <div data-testid="mock-keyboard-shortcuts">KeyboardShortcuts</div>
  ),
  triggerKeyboardShortcutsModal: () => mockTriggerKeyboardShortcutsModal(),
}));

// ── File Paths & 11-Layer Hygiene Fortress Scanners ──────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");

const REQUIRE_ADMIN_PATH = path.join(COMPONENTS_ROOT, "RequireAdmin.tsx");
const APP_CHROME_PATH = path.join(COMPONENTS_ROOT, "AppChrome.tsx");
const MARKET_TOGGLE_PATH = path.join(COMPONENTS_ROOT, "MarketToggle.tsx");
const HUB_SUB_NAV_PATH = path.join(COMPONENTS_ROOT, "HubSubNav.tsx");
const THEME_TOGGLE_PATH = path.join(COMPONENTS_ROOT, "ThemeToggle.tsx");

const OWNED_COMPONENT_PATHS = [
  REQUIRE_ADMIN_PATH,
  APP_CHROME_PATH,
  MARKET_TOGGLE_PATH,
  HUB_SUB_NAV_PATH,
  THEME_TOGGLE_PATH,
] as const;

const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "chrome-toggles-admin-guard-zero-bracket-alpha.test.tsx",
);

const MARKET_STORAGE_KEY = "marketpulse-market";

// Matches ANY Tailwind color/surface/border/ring/divide/text/shadow/gradient opacity modifier
// (standard palettes, semantic tokens, AND bracketed `[var(...)]/NN` or `[#...]/NN`).
const ANY_ALPHA_UTILITY_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|from|via|to|outline|fill|stroke|placeholder|decoration|accent|caret)-(?:\[[^\]]+\]|[a-z0-9-]+)\/[0-9]{1,3}\b/;
const ANY_BRACKET_ALPHA_RE = /\]\/[0-9]{1,3}\b/;
const RAW_SLASH_ALPHA_CLASS_RE = /(?<![a-z0-9])\/[0-9]{1,2}\b/;

// Complete 11-Layer Solid Editorial Hygiene Patterns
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
const RGBA_RE = /\brgba\s*\(/i;
const TRANSLUCENT_10_15_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE = /\bdark:bg-[a-z]+-950\/\d+\b/;
const RING_FOREGROUND_ALPHA_RE = /\bring-foreground\/\d+\b/;
const SEMANTIC_TRANSLUCENT_BG_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*bg-(?:background|muted|card|popover|secondary|accent|primary|destructive|input)\/\d+\b/;
const LAYER_11_BORDER_RING_DIVIDE_RE =
  /(?:border|ring|divide)-[a-z0-9\-\[\]#()]+\/[0-9]{1,3}\b/;

const SYNC_SET_STATE_IN_EFFECT_RE =
  /useEffect\s*\(\s*\(\)\s*=>\s*\{\s*set[A-Z][A-Za-z0-9_]*\s*\(/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanLines(
  filePath: string,
  pattern: RegExp,
  options?: { stripComments?: boolean },
): string[] {
  const raw = fs.readFileSync(filePath, "utf8");
  const content =
    options?.stripComments === false ? raw : stripCommentsPreserveLines(raw);
  const lines = content.split(/\r?\n/);
  const name = path.basename(filePath);
  const hits: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (pattern.test(line)) {
      hits.push(`${name}:${i + 1}: ${line.trim()}`);
    }
  }
  return hits;
}

function assertDomZeroAlphaAndClean(root: HTMLElement): void {
  // Strictly zero nested interactive controls (`a button, button a, a a, button button`)
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);
  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);
    expect(styleAttr).not.toMatch(RGBA_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(ANY_ALPHA_UTILITY_RE);
    expect(cls).not.toMatch(ANY_BRACKET_ALPHA_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(BACKDROP_FILTER_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(TRANSLUCENT_10_15_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(RING_FOREGROUND_ALPHA_RE);
    expect(cls).not.toMatch(SEMANTIC_TRANSLUCENT_BG_RE);
    expect(cls).not.toMatch(LAYER_11_BORDER_RING_DIVIDE_RE);
  }
}

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

interface MockOscillatorRecord {
  frequency: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
    linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  onended: (() => void) | null;
}

function installMockAudioContext() {
  const originalAudioContext = (window as unknown as Record<string, unknown>)
    .AudioContext;
  const originalWebkitAudioContext = (
    window as unknown as Record<string, unknown>
  ).webkitAudioContext;

  const oscillators: MockOscillatorRecord[] = [];

  class MockAudioContext {
    state: AudioContextState = "running";
    currentTime = 1.5;
    destination = {} as AudioDestinationNode;
    resume = vi.fn().mockResolvedValue(undefined);

    createOscillator(): OscillatorNode {
      const osc: MockOscillatorRecord = {
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        onended: null,
      };
      oscillators.push(osc);
      return osc as unknown as OscillatorNode;
    }

    createGain(): GainNode {
      return {
        gain: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      } as unknown as GainNode;
    }
  }

  (window as unknown as Record<string, unknown>).AudioContext = MockAudioContext;
  delete (window as unknown as Record<string, unknown>).webkitAudioContext;

  return {
    oscillators,
    restore: () => {
      if (originalAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).AudioContext;
      } else {
        (window as unknown as Record<string, unknown>).AudioContext =
          originalAudioContext;
      }
      if (originalWebkitAudioContext === undefined) {
        delete (window as unknown as Record<string, unknown>).webkitAudioContext;
      } else {
        (window as unknown as Record<string, unknown>).webkitAudioContext =
          originalWebkitAudioContext;
      }
    },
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

function makeUser(overrides: Partial<UserDetail> = {}): UserDetail {
  return {
    id: 237,
    email: "analyst@marketpulse.test",
    username: "Desk Analyst",
    saved_sectors: ["ai_infra"],
    preferences: {},
    role: "user",
    status: "active",
    picture: null,
    last_login_at: "2026-12-25T10:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-12-25T10:00:00Z",
    ...overrides,
  };
}

const activeQueryClients: QueryClient[] = [];

function renderRequireAdmin(
  children: React.ReactNode = (
    <div data-testid="admin-console">Operator Console</div>
  ),
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  activeQueryClients.push(queryClient);
  return render(
    <QueryClientProvider client={queryClient}>
      <RequireAdmin>{children}</RequireAdmin>
    </QueryClientProvider>,
  );
}

function resetEnvironment() {
  const root = document.documentElement;
  root.classList.remove("dark", "al-theme-switching");
  delete root.dataset.theme;
  root.style.colorScheme = "";
  clearPortfolioState();
  setDeskSoundEnabled(false);
  window.localStorage.clear();
  window.sessionStorage.clear();
}

const SAMPLE_HUB_ITEMS: readonly HubSubNavItem[] = [
  {
    href: "/signals",
    label: "Signal History",
    description: "Past analyst signal cards",
  },
  {
    href: "/reports",
    label: "Sector Reports",
    description: "Archived multi-stock sector memos",
  },
  {
    href: "/performance",
    label: "Overview",
    description: "Verified 5-day hit rates",
  },
];

beforeEach(() => {
  vi.useRealTimers();
  mockUsePathname.mockReset();
  mockUsePathname.mockReturnValue("/");
  mockTriggerKeyboardShortcutsModal.mockReset();
  mockFetchMe.mockReset();
  resetEnvironment();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  while (activeQueryClients.length > 0) {
    activeQueryClients.pop()?.clear();
  }
  vi.restoreAllMocks();
  resetEnvironment();
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — Static Zero-Any-Alpha & 11-Layer Hygiene Fortress (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Static Zero-Any-Alpha & 11-Layer Hygiene Fortress (4 tests)", () => {
  it("1. enforces ZERO bracketed [var(...)]/NN and ZERO /NN alpha modifiers of ANY kind across all 5 components", () => {
    const disallowedSamples = [
      "border-[var(--al-gold)]/40",
      "hover:border-[var(--al-gold)]/45",
      "hover:border-[var(--al-gold)]/50",
      "focus-visible:ring-[var(--al-gold)]/50",
      "focus-visible:ring-[var(--al-gold)]/40",
      "bg-[var(--al-surface-elevated)]/80",
      "border-emerald-500/40",
      "bg-muted/45",
      "bg-black/50",
    ];
    for (const sample of disallowedSamples) {
      expect(
        ANY_ALPHA_UTILITY_RE.test(sample),
        `Expected alpha scanner to reject "${sample}"`,
      ).toBe(true);
    }

    const allowedSamples = [
      "border-[var(--al-gold)]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
      "bg-white dark:bg-[#161e2e]",
    ];
    for (const sample of allowedSamples) {
      expect(
        ANY_ALPHA_UTILITY_RE.test(sample),
        `Expected alpha scanner to permit "${sample}"`,
      ).toBe(false);
      expect(
        ANY_BRACKET_ALPHA_RE.test(sample),
        `Expected bracket-alpha scanner to permit "${sample}"`,
      ).toBe(false);
    }

    for (const filePath of OWNED_COMPONENT_PATHS) {
      expect(scanLines(filePath, ANY_ALPHA_UTILITY_RE)).toEqual([]);
      expect(
        scanLines(filePath, ANY_ALPHA_UTILITY_RE, { stripComments: false }),
      ).toEqual([]);
      expect(scanLines(filePath, ANY_BRACKET_ALPHA_RE)).toEqual([]);
      expect(
        scanLines(filePath, ANY_BRACKET_ALPHA_RE, { stripComments: false }),
      ).toEqual([]);
      // Also guard against any standalone class `/NN` token in TSX code
      expect(scanLines(filePath, RAW_SLASH_ALPHA_CLASS_RE)).toEqual([]);
    }
  });

  it("2. enforces full 11-layer solid editorial hygiene across RequireAdmin, AppChrome, MarketToggle, HubSubNav, and ThemeToggle", () => {
    const forbiddenLayers: ReadonlyArray<[string, RegExp]> = [
      ["color-mix(", COLOR_MIX_RE],
      [".al-glass", AL_GLASS_RE],
      ["backdrop-blur", BACKDROP_BLUR_RE],
      ["backdrop-filter", BACKDROP_FILTER_RE],
      ["rgba(", RGBA_RE],
      ["/10|/15|/20 translucent palette", TRANSLUCENT_10_15_20_RE],
      ["dark:bg-*-950/", DARK_950_TRANSLUCENT_RE],
      ["ring-foreground/", RING_FOREGROUND_ALPHA_RE],
      ["semantic bg-*/NN", SEMANTIC_TRANSLUCENT_BG_RE],
      ["Layer 11 border/ring/divide alpha", LAYER_11_BORDER_RING_DIVIDE_RE],
    ];

    for (const filePath of OWNED_COMPONENT_PATHS) {
      for (const [label, pattern] of forbiddenLayers) {
        expect(
          scanLines(filePath, pattern),
          `${path.basename(filePath)} must contain 0 ${label}`,
        ).toEqual([]);
        expect(
          scanLines(filePath, pattern, { stripComments: false }),
          `${path.basename(filePath)} raw source must contain 0 ${label}`,
        ).toEqual([]);
      }
    }
  });

  it("3. verifies crisp solid Light/Dark editorial replacement tokens and preserved core data-testid anchors across all 5 files", () => {
    const perFileContracts: ReadonlyArray<{
      filePath: string;
      requiredTokens: readonly string[];
    }> = [
      {
        filePath: REQUIRE_ADMIN_PATH,
        requiredTokens: [
          "border-[var(--al-outline)]",
          "border-[var(--al-gold)]",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
          "bg-white",
          "dark:bg-[#161e2e]",
          'data-testid="require-admin-skeleton"',
          'data-testid="require-admin-forbidden"',
          'data-testid="require-admin-identity"',
          'data-testid="require-admin-settings-link"',
        ],
      },
      {
        filePath: APP_CHROME_PATH,
        requiredTokens: [
          "border-[var(--al-outline)]",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
          "bg-[var(--al-surface-elevated)]",
          "bg-white",
          "dark:bg-[#0f172a]",
          'data-testid="skip-to-main-link"',
          'data-testid="footer-quick-links"',
          'data-testid="footer-shortcuts-btn"',
        ],
      },
      {
        filePath: MARKET_TOGGLE_PATH,
        requiredTokens: [
          "focus-visible:ring-[var(--al-gold)]",
          "bg-white",
          "dark:bg-[#161e2e]",
          "bg-[#fef9eb]",
          "data-testid={`market-toggle-${m}`}",
          "data-testid={`market-toggle-count-${m}`}",
        ],
      },
      {
        filePath: HUB_SUB_NAV_PATH,
        requiredTokens: [
          "border-[var(--al-outline)]",
          "border-[var(--al-gold)]",
          "hover:border-[var(--al-gold)]",
          "focus-visible:ring-[var(--al-gold)]",
          "bg-white",
          "dark:bg-[#161e2e]",
          'data-testid="hub-sub-nav"',
        ],
      },
      {
        filePath: THEME_TOGGLE_PATH,
        requiredTokens: [
          "focus-visible:ring-[var(--al-gold)]",
          "bg-white",
          "dark:bg-[#161e2e]",
          "print:hidden",
          'data-testid="theme-toggle-btn"',
        ],
      },
    ];

    for (const { filePath, requiredTokens } of perFileContracts) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      const name = path.basename(filePath);
      for (const token of requiredTokens) {
        expect(stripped, `${name} must contain "${token}"`).toContain(token);
      }
    }
  });

  it("4. enforces 0 private host paths, 0 personal handles, 0 duplicate checkmarks, and 0 sync setState in useEffect", () => {
    for (const filePath of [...OWNED_COMPONENT_PATHS, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const name = path.basename(filePath);
      expect(raw, `${name} zero Windows host path`).not.toContain(
        FORBIDDEN_WIN_PATH,
      );
      expect(raw, `${name} zero macOS host path`).not.toContain(
        FORBIDDEN_MAC_PATH,
      );
      expect(raw, `${name} zero Linux home path`).not.toContain(
        FORBIDDEN_HOME_PATH,
      );
      expect(raw, `${name} zero private handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${name} zero double checkmarks`).not.toContain(DOUBLE_CHECK);
    }

    for (const filePath of OWNED_COMPONENT_PATHS) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(filePath, "utf8"),
      );
      expect(
        stripped,
        `${path.basename(filePath)} zero sync setState in useEffect`,
      ).not.toMatch(SYNC_SET_STATE_IN_EFFECT_RE);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — RequireAdmin Behavioral RTL & Zero-Alpha DOM Audit (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — RequireAdmin Behavioral RTL & Zero-Alpha DOM Audit (3 tests)", () => {
  it("5. renders solid editorial loading skeleton while pending and passes through children for verified admin users", async () => {
    const deferred = createDeferred<UserDetail>();
    mockFetchMe.mockReturnValueOnce(deferred.promise);

    const loadingView = renderRequireAdmin();
    const skeleton = screen.getByTestId("require-admin-skeleton");
    expect(skeleton).toHaveAttribute("aria-busy", "true");
    expect(skeleton).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );
    expect(screen.queryByTestId("admin-console")).not.toBeInTheDocument();
    assertDomZeroAlphaAndClean(loadingView.container);
    loadingView.unmount();

    mockFetchMe.mockResolvedValueOnce(
      makeUser({ role: "admin", email: "ops@marketpulse.test" }),
    );
    const adminView = renderRequireAdmin();
    expect(await screen.findByTestId("admin-console")).toHaveTextContent(
      "Operator Console",
    );
    expect(
      screen.queryByTestId("require-admin-forbidden"),
    ).not.toBeInTheDocument();
    assertDomZeroAlphaAndClean(adminView.container);
  });

  it("6. renders calm-luxury 403 gate with solid brushed-gold medallion, identity pill, blank-role fallback, and solid gold focus/hover links", async () => {
    mockFetchMe.mockResolvedValueOnce(
      makeUser({ email: "member@marketpulse.test", role: "user" }),
    );

    const nonAdminView = renderRequireAdmin();
    const card = await screen.findByTestId("require-admin-forbidden");
    expect(card).toHaveAttribute("role", "alert");
    expect(card).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );

    const medallion = card.querySelector("svg")?.parentElement as HTMLElement;
    expect(medallion).toBeTruthy();
    expect(medallion).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );

    expect(screen.getByTestId("require-admin-identity")).toHaveTextContent(
      "Signed in as member@marketpulse.test · user",
    );

    const backLink = screen.getByRole("link", { name: "← Back to Today" });
    expect(backLink).toHaveAttribute("href", "/");
    expect(backLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    const settingsLink = screen.getByTestId("require-admin-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveClass(
      "border-[var(--al-outline)]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    assertDomZeroAlphaAndClean(nonAdminView.container);
    nonAdminView.unmount();

    mockFetchMe.mockResolvedValueOnce(
      makeUser({ email: "guest@marketpulse.test", role: "   " }),
    );
    const blankRoleView = renderRequireAdmin();
    expect(
      await screen.findByTestId("require-admin-identity"),
    ).toHaveTextContent("Signed in as guest@marketpulse.test · member");
    assertDomZeroAlphaAndClean(blankRoleView.container);
  });

  it("7. renders solid 403 gate without identity pill when /users/me fails and passes zero-alpha DOM audit", async () => {
    mockFetchMe.mockRejectedValueOnce(new Error("401 Unauthorized"));

    const { container } = renderRequireAdmin();
    const card = await screen.findByTestId("require-admin-forbidden");
    expect(card).toHaveAttribute("role", "alert");
    expect(
      screen.queryByTestId("require-admin-identity"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "← Back to Today" }),
    ).toHaveAttribute("href", "/");
    expect(screen.getByTestId("require-admin-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    assertDomZeroAlphaAndClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — AppChrome Behavioral RTL & Zero-Alpha DOM Audit (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — AppChrome Behavioral RTL & Zero-Alpha DOM Audit (3 tests)", () => {
  it("8. classifies bare auth routes accurately via isBareRoute and omits shell chrome on /login and /signup/step-2", () => {
    expect(isBareRoute("/login")).toBe(true);
    expect(isBareRoute("/login/")).toBe(true);
    expect(isBareRoute("/login/callback")).toBe(true);
    expect(isBareRoute("/signup")).toBe(true);
    expect(isBareRoute("/signup/step-2")).toBe(true);
    expect(isBareRoute(null)).toBe(false);
    expect(isBareRoute("")).toBe(false);
    expect(isBareRoute("/")).toBe(false);
    expect(isBareRoute("/login-help")).toBe(false);
    expect(isBareRoute("/tickers")).toBe(false);

    for (const barePath of ["/login", "/signup/step-2"]) {
      mockUsePathname.mockReturnValue(barePath);
      const { container, unmount } = render(
        <MarketProvider>
          <AppChrome>
            <section data-testid="bare-auth-body">Auth {barePath}</section>
          </AppChrome>
        </MarketProvider>,
      );

      expect(screen.getByTestId("bare-auth-body")).toHaveTextContent(barePath);
      expect(screen.queryByRole("banner")).not.toBeInTheDocument();
      expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
      expect(screen.queryByTestId("mock-auth-gate")).not.toBeInTheDocument();
      assertDomZeroAlphaAndClean(container);
      unmount();
    }
  });

  it("9. renders WCAG-AA skip link, solid sticky header, main AuthGate wrapper, and docks on normal routes with zero alpha", () => {
    mockUsePathname.mockReturnValue("/tickers");

    const { container } = render(
      <MarketProvider>
        <AppChrome>
          <article data-testid="desk-content">NVDA Decision Desk</article>
        </AppChrome>
      </MarketProvider>,
    );

    const skipLink = screen.getByTestId("skip-to-main-link");
    const header = screen.getByRole("banner");
    expect(skipLink).toHaveAttribute("href", "#main-content");
    expect(skipLink).toHaveClass(
      "sr-only",
      "focus:not-sr-only",
      "focus:border-[var(--al-gold)]",
      "print:hidden",
    );
    expect(skipLink.nextElementSibling).toBe(header);

    expect(header).toHaveClass(
      "sticky",
      "top-0",
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#0f172a]",
      "print:hidden",
    );

    // Real MarketToggle mounts cleanly inside header
    expect(within(header).getByTestId("market-toggle-us")).toBeInTheDocument();
    expect(within(header).getByTestId("market-toggle-hk")).toBeInTheDocument();

    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(within(main).getByTestId("mock-auth-gate")).toContainElement(
      screen.getByTestId("desk-content"),
    );

    for (const dockId of [
      "mock-keyboard-shortcuts",
      "mock-floating-evidence-chat",
      "mock-run-progress-dock",
      "mock-overnight-dock",
    ]) {
      expect(screen.getByTestId(dockId)).toBeInTheDocument();
    }

    assertDomZeroAlphaAndClean(container);
  });

  it("10. renders solid footer quick links & shortcuts trigger, plays tick before opening shortcuts modal, and passes DOM audit", () => {
    mockUsePathname.mockReturnValue("/");
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");

    const { container } = render(
      <MarketProvider>
        <AppChrome>
          <div>Today Desk</div>
        </AppChrome>
      </MarketProvider>,
    );

    const quickLinks = screen.getByTestId("footer-quick-links");
    const plansLink = within(quickLinks).getByRole("link", {
      name: "Plans & Proof",
    });
    const settingsLink = within(quickLinks).getByRole("link", {
      name: "Settings",
    });
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(plansLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    expect(settingsLink).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    const shortcutsBtn = screen.getByTestId("footer-shortcuts-btn");
    expect(shortcutsBtn).toHaveClass(
      "border-[var(--al-outline)]",
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
      "print:hidden",
    );
    const kbd = shortcutsBtn.querySelector("kbd");
    expect(kbd).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-[var(--al-surface-elevated)]",
    );

    fireEvent.click(shortcutsBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(mockTriggerKeyboardShortcutsModal).toHaveBeenCalledTimes(1);
    expect(playSpy.mock.invocationCallOrder[0]).toBeLessThan(
      mockTriggerKeyboardShortcutsModal.mock.invocationCallOrder[0],
    );

    assertDomZeroAlphaAndClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — MarketToggle Behavioral RTL, US <-> HKEX & Badges Audit (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — MarketToggle Behavioral RTL, US <-> HKEX & Held Badges Audit (4 tests)", () => {
  it("11. countHoldingsByMarket splits US and HKEX tickers (700.HK / 0700.HK) into integer counts and skips invalid rows", () => {
    expect(countHoldingsByMarket([])).toEqual({ us: 0, hk: 0 });
    expect(
      countHoldingsByMarket([
        { ticker: "NVDA", shares: 25 },
        { ticker: "BRK.B", shares: 4 },
        { ticker: "700.HK", shares: 100 },
        { ticker: "0700.HK", shares: 200 },
        { ticker: " 9988.hk ", shares: 50 },
        { ticker: "MSFT", shares: 0 },
        { ticker: "1299.HK", shares: -5 },
        { ticker: "AAPL", shares: Number.NaN },
        { ticker: "AVGO", shares: Number.POSITIVE_INFINITY },
        { ticker: "   ", shares: 10 },
      ]),
    ).toEqual({ us: 2, hk: 3 });
  });

  it("12. switches US <-> HKEX with localStorage sync, plays tick strictly on change, and carries solid gold focus rings", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const { container } = render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    const group = screen.getByRole("group", { name: "Market" });
    expect(group).toHaveClass("bg-white", "dark:bg-[#161e2e]", "print:hidden");

    const usBtn = within(group).getByTestId("market-toggle-us");
    const hkBtn = within(group).getByTestId("market-toggle-hk");

    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(hkBtn).toHaveAttribute("aria-pressed", "false");
    expect(usBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    expect(hkBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    // Clicking already-active US is silent
    fireEvent.click(usBtn);
    expect(playSpy).not.toHaveBeenCalled();

    // Switching US -> HKEX fires tick and persists
    fireEvent.click(hkBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "false");
    expect(hkBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(MARKET_STORAGE_KEY)).toBe("hk");
    expect(hkBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    expect(usBtn).toHaveClass("focus-visible:ring-[var(--al-gold)]");

    // Clicking already-active HKEX is silent
    playSpy.mockClear();
    fireEvent.click(hkBtn);
    expect(playSpy).not.toHaveBeenCalled();

    // Switching HKEX -> US fires tick and persists
    fireEvent.click(usBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(usBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(MARKET_STORAGE_KEY)).toBe("us");

    assertDomZeroAlphaAndClean(container);
  });

  it("13. renders and updates solid held-position micro-badges live across mixed US/HKEX and single-market portfolios", () => {
    const { container } = render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    expect(
      screen.queryByTestId("market-toggle-count-us"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("market-toggle-count-hk"),
    ).not.toBeInTheDocument();

    act(() => {
      loadSampleHkUsPortfolio();
    });

    const usBadge = screen.getByTestId("market-toggle-count-us");
    const hkBadge = screen.getByTestId("market-toggle-count-hk");
    expect(usBadge).toHaveTextContent("2");
    expect(hkBadge).toHaveTextContent("2");
    expect(usBadge).toHaveClass("bg-[#fef9eb]", "text-[#1a1206]", "tabular-nums");
    expect(hkBadge).toHaveClass("bg-slate-100", "dark:bg-slate-800", "tabular-nums");

    // Flip to HKEX active -> ivory active fill moves to HKEX badge
    fireEvent.click(screen.getByTestId("market-toggle-hk"));
    expect(screen.getByTestId("market-toggle-count-hk")).toHaveClass(
      "bg-[#fef9eb]",
      "text-[#1a1206]",
    );
    expect(screen.getByTestId("market-toggle-count-us")).toHaveClass(
      "bg-slate-100",
      "dark:bg-slate-800",
    );

    // Mutate to single-market HKEX holding
    act(() => {
      clearPortfolioState();
      upsertPortfolioHolding({ ticker: "700.HK", shares: 200, avgCost: 380 });
    });
    expect(
      screen.queryByTestId("market-toggle-count-us"),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("market-toggle-count-hk")).toHaveTextContent("1");

    // Remove and clear -> both badges disappear
    let usId = "";
    act(() => {
      clearPortfolioState();
      const saved = upsertPortfolioHolding({
        ticker: "NVDA",
        shares: 15,
        avgCost: 195,
      });
      usId = saved?.id ?? "";
    });
    expect(screen.getByTestId("market-toggle-count-us")).toHaveTextContent("1");
    expect(
      screen.queryByTestId("market-toggle-count-hk"),
    ).not.toBeInTheDocument();

    act(() => {
      removePortfolioHolding(usId);
    });
    expect(
      screen.queryByTestId("market-toggle-count-us"),
    ).not.toBeInTheDocument();

    assertDomZeroAlphaAndClean(container);
  });

  it("14. enforces zero currency/cash/ticker/note privacy leaks and passes zero-alpha DOM audit across US & HKEX states", () => {
    loadSampleHkUsPortfolio();
    setPortfolioIdleCash({ idleCashUsd: 88210, idleCashHkd: 642900 });
    upsertPortfolioHolding({
      ticker: "0700.HK",
      shares: 300,
      avgCost: 392.5,
      note: "CONFIDENTIAL_DESK_MEMO HK$400",
    });

    const { container } = render(
      <MarketProvider>
        <MarketToggle />
      </MarketProvider>,
    );

    const html = container.innerHTML;
    expect(html).not.toMatch(/\$|HK\$|USD|HKD/i);
    expect(html).not.toContain("88210");
    expect(html).not.toContain("642900");
    expect(html).not.toContain("392.5");
    expect(html).not.toContain("0700.HK");
    expect(html).not.toContain("NVDA");
    expect(html).not.toContain("CONFIDENTIAL_DESK_MEMO");
    assertDomZeroAlphaAndClean(container);

    fireEvent.click(screen.getByTestId("market-toggle-hk"));
    assertDomZeroAlphaAndClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 5 — HubSubNav Behavioral RTL & Zero-Alpha DOM Audit (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 5 — HubSubNav Behavioral RTL & Zero-Alpha DOM Audit (3 tests)", () => {
  it("15. findActiveHubSubNavHref resolves exact, trailing-slash, longest-prefix & root isolation, and empty items returns null", () => {
    const nestedItems: readonly HubSubNavItem[] = [
      { href: "/", label: "Today" },
      { href: "/performance", label: "Overview" },
      { href: "/performance/history", label: "History" },
    ];

    expect(findActiveHubSubNavHref("/", nestedItems)).toBe("/");
    expect(findActiveHubSubNavHref("///", nestedItems)).toBe("/");
    expect(findActiveHubSubNavHref("/performance/", nestedItems)).toBe(
      "/performance",
    );
    expect(
      findActiveHubSubNavHref("/performance/history/2026", nestedItems),
    ).toBe("/performance/history");
    expect(findActiveHubSubNavHref("/performance-archive", nestedItems)).toBeNull();
    expect(findActiveHubSubNavHref(null, nestedItems)).toBeNull();
    expect(findActiveHubSubNavHref("/signals", [])).toBeNull();

    const { container } = render(<HubSubNav items={[]} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId("hub-sub-nav")).not.toBeInTheDocument();
  });

  it("16. renders solid pill container, exclusive brushed-gold active link, solid hover/focus borders & rings, and 0/count/string badges", () => {
    mockUsePathname.mockReturnValue("/signals");

    const { container } = render(
      <HubSubNav
        ariaLabel="Research navigation"
        items={[
          { href: "/signals", label: "Signals", badge: 0 },
          { href: "/reports", label: "Reports", badge: 12 },
          { href: "/performance", label: "Track Record", badge: "LIVE" },
          { href: "/empty", label: "Empty", badge: "" },
          { href: "/none", label: "Plain" },
        ]}
      />,
    );

    const nav = screen.getByTestId("hub-sub-nav");
    expect(nav).toHaveAttribute("aria-label", "Research navigation");
    expect(nav).toHaveClass("print:hidden", "min-w-0", "max-w-full");

    const pill = nav.firstElementChild as HTMLElement;
    expect(pill).toHaveClass(
      "border-[var(--al-outline)]",
      "bg-white",
      "dark:bg-[#161e2e]",
    );

    const activeLink = screen.getByRole("link", { name: /Signals/i });
    const inactiveLink = screen.getByRole("link", { name: /Reports/i });

    expect(activeLink).toHaveAttribute("aria-current", "page");
    expect(activeLink).toHaveAttribute("data-active", "true");
    expect(activeLink).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    expect(inactiveLink).not.toHaveAttribute("aria-current");
    expect(inactiveLink).toHaveAttribute("data-active", "false");
    expect(inactiveLink).toHaveClass(
      "hover:border-[var(--al-gold)]",
      "focus-visible:ring-[var(--al-gold)]",
    );

    expect(activeLink.querySelector("span.tabular-nums")).toHaveTextContent("0");
    expect(inactiveLink.querySelector("span.tabular-nums")).toHaveTextContent(
      "12",
    );
    expect(
      screen
        .getByRole("link", { name: /Track Record/i })
        .querySelector("span.tabular-nums"),
    ).toHaveTextContent("LIVE");
    expect(
      screen
        .getByRole("link", { name: "Empty" })
        .querySelector("span.tabular-nums"),
    ).toBeNull();
    expect(
      screen
        .getByRole("link", { name: "Plain" })
        .querySelector("span.tabular-nums"),
    ).toBeNull();

    assertDomZeroAlphaAndClean(container);
  });

  it("17. plays tick strictly on inactive tab click, updates active tab across route transitions, and passes zero-alpha DOM audit", () => {
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    mockUsePathname.mockReturnValue("/signals");

    const { container, rerender } = render(
      <HubSubNav items={SAMPLE_HUB_ITEMS} />,
    );

    // Clicking active tab is silent
    fireEvent.click(screen.getByRole("link", { name: "Signal History" }));
    expect(playSpy).not.toHaveBeenCalled();

    // Clicking inactive tab fires tick
    fireEvent.click(screen.getByRole("link", { name: "Sector Reports" }));
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    assertDomZeroAlphaAndClean(container);

    // Reactive Desk route switch
    mockUsePathname.mockReturnValue("/tickers");
    rerender(<HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />);
    expect(screen.getByRole("link", { name: "Single Stock" })).toHaveAttribute(
      "data-active",
      "true",
    );

    mockUsePathname.mockReturnValue("/sectors");
    rerender(<HubSubNav items={DESK_SUB_NAV} ariaLabel="Desk navigation" />);
    expect(screen.getByRole("link", { name: "Sectors" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Single Stock" })).toHaveAttribute(
      "data-active",
      "false",
    );
    assertDomZeroAlphaAndClean(container);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 6 — ThemeToggle Behavioral RTL & Solid Focus Ring Audit (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 6 — ThemeToggle Behavioral RTL, Solid Focus Rings & Zero-Alpha Audit (3 tests)", () => {
  it("18. toggles Light <-> Dark with solid gold focus ring, document/localStorage sync, and print:hidden", () => {
    vi.useFakeTimers();
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);

    const { container } = render(<ThemeToggle />);

    const btn = screen.getByTestId("theme-toggle-btn");
    expect(btn).toHaveAttribute("aria-label", "Toggle theme");
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
    expect(btn).toHaveClass(
      "bg-white",
      "dark:bg-[#161e2e]",
      "focus-visible:ring-[var(--al-gold)]",
      "print:hidden",
    );
    assertDomZeroAlphaAndClean(container);

    // Light -> Dark
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("title", "Switch to light mode");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    assertDomZeroAlphaAndClean(container);

    // Dark -> Light
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");

    act(() => {
      vi.advanceTimersByTime(60);
    });
    expect(
      document.documentElement.classList.contains("al-theme-switching"),
    ).toBe(false);
    assertDomZeroAlphaAndClean(container);
  });

  it("19. plays tactile tick cue respecting opt-in mute default end-to-end and renders a single decorative icon", () => {
    const audio = installMockAudioContext();
    const playSpy = vi.spyOn(deskAudio, "playDeskSound");

    try {
      const { container } = render(<ThemeToggle />);
      const btn = screen.getByTestId("theme-toggle-btn");
      expect(btn.querySelectorAll("svg")).toHaveLength(1);
      expect(btn.querySelector("svg")).toHaveAttribute("aria-hidden", "true");

      // Muted by default -> calls playDeskSound("tick") without synthesizing oscillators
      fireEvent.click(btn);
      expect(playSpy).toHaveBeenCalledTimes(1);
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(audio.oscillators).toHaveLength(0);

      // Opt-in enabled -> synthesizes 880Hz tactile tick
      act(() => {
        setDeskSoundEnabled(true);
      });
      fireEvent.click(btn);
      expect(playSpy).toHaveBeenCalledTimes(2);
      expect(audio.oscillators).toHaveLength(1);
      expect(audio.oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(
        880,
        1.5,
      );
      expect(btn.querySelectorAll("svg")).toHaveLength(1);
      assertDomZeroAlphaAndClean(container);
    } finally {
      audio.restore();
    }
  });

  it("20. syncs reactively via external applyTheme and cross-tab StorageEvent while enforcing zero alpha & zero nested interactives", () => {
    const { container } = render(<ThemeToggle />);
    const btn = screen.getByTestId("theme-toggle-btn");

    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");

    act(() => {
      applyTheme("dark");
    });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(btn).toHaveAttribute("title", "Switch to light mode");
    expect(btn).toHaveClass("focus-visible:ring-[var(--al-gold)]");
    assertDomZeroAlphaAndClean(container);

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "light",
        }),
      );
    });
    expect(btn).toHaveAttribute("aria-pressed", "false");
    expect(btn).toHaveAttribute("title", "Switch to dark mode");
    assertDomZeroAlphaAndClean(container);
  });
});
