/**
 * Cycle 231 — Track 231A (321st Vitest Suite, EXACTLY 20 tests):
 * Markets Catalysts HKEX Canonicalization, Users Profile Input Sanitization,
 * & Crisp Solid Active Gold Preset Pill / Zero-Alpha Craft on `/settings`
 * (`frontend/src/app/settings/page.tsx`).
 *
 * - Block 1 — Static Hygiene, Solid Craft & Backend Hardening Contract (6 tests):
 *   1. Strict Next.js 16 default-only export (runtime + static) & 0 sync `setState` in `useEffect`.
 *   2. 0 `bg-black/20`, 0 `bg-black/15`, 0 `border-black/15`, 0 translucent `bg-*` / `border-*` / `ring-*`
 *      alpha modifiers, 0 `.al-glass`, 0 `backdrop-blur`, & 0 CSS color-mix across `settings/page.tsx`.
 *   3. Exact crisp solid active gold preset badge classes (`#5f4300`/`#7c5a00`/`#fffbeb` light,
 *      `#9e7715`/`#2a2008`/`#fde68a` dark) + 0 private paths/handles + 0 double checkmarks.
 *   4. Backend `markets.py` static verification: HKEX 4-digit padding (`zfill(4)`) before dedup
 *      in `_parse_catalyst_tickers` and inside `_normalize_calendar_payload`.
 *   5. Backend `users.py` static verification: `@field_validator` on `username` & `saved_sectors`.
 *   6. Backend `test_markets_catalysts_and_users_hardening.py` static verification: 5 pytest tests.
 *
 * - Block 2 — Behavioral RTL: Active Gold Preset Pill & Settings Controls (8 tests):
 *   7. Default active Platform Default preset pill renders solid Light/Dark badge with 0 `bg-black/20`.
 *   8. Clicking Google Gemini preset activates solid gold badge, populates fields, & plays `"tick"`.
 *   9. Clicking OpenRouter preset activates solid gold badge & shows API key activation hint.
 *  10. Clicking Local Ollama preset activates solid emerald local badge & omits gold badge class.
 *  11. Switching back to Platform Default + Save/Clear lifecycle persists and clears local creds.
 *  12. Solid API key input & Show/Hide toggle switch password/text with solid gold focus rings.
 *  13. Workspace & Costs tab renders solid brushed-gold pace pills & Light/Dark theme controls.
 *  14. Desk Audio toggle, sound-check cues, Copy Desk Diagnostics, & Reset UI/Audio defaults.
 *
 * - Block 3 — Behavioral RTL: Live Engine Recovery Hub & Full DOM Audit (6 tests):
 *  15. `settings-live-engine-pill` renders solid emerald Engine Ready with provider & latency ms.
 *  16. `settings-live-engine-pill` renders solid rose Engine Offline & reveals quick Ollama recovery.
 *  17. Clicking `settings-live-probe-btn` probes live health & flips Offline -> Ready cleanly.
 *  18. Clicking `settings-quick-ollama-btn` routes to detected local Ollama model & confirms cleanly.
 *  19. Mobile 390x844 wrap safety (`min-w-0 max-w-full flex-wrap`) & `al-print-hide print:hidden`.
 *  20. Full DOM audit across Engine presets, Offline recovery, & Workspace tab: 0 translucent alpha
 *      bg/border/ring classes, 0 glass/blur/color-mix, 0 nested interactives, 0 duplicate IDs.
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

import SettingsPage from "@/app/settings/page";
import * as api from "@/lib/api";
import type { LocalLlmRuntimeSnapshot } from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";
import { clearLlmCreds, readLlmCreds, writeLlmCreds } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { applyTheme, getThemeSnapshot } from "@/lib/theme";
import type { PipelineHealthResponse } from "@/types/api";

vi.mock("next/navigation", () => ({
  usePathname: () => "/settings",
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
    fetchLocalLlmRuntime: vi.fn(),
    fetchPipelineHealth: vi.fn(),
  };
});

// ── Paths & Static Hygiene Scanners ──────────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "../..");
const SETTINGS_PAGE_PATH = path.join(SRC_ROOT, "app", "settings", "page.tsx");
const MARKETS_ROUTE_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "api",
  "routes",
  "markets.py",
);
const USERS_SCHEMA_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "schemas",
  "users.py",
);
const BACKEND_HARDENING_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_markets_catalysts_and_users_hardening.py",
);
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "markets-catalysts-and-settings-solid-pills.test.tsx",
);

const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_BG_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)bg-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;
const TRANSLUCENT_BORDER_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)border-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;
const TRANSLUCENT_RING_RE =
  /\b(?:(?:[a-z0-9[\]():-]+:)*)ring-(?:[a-z0-9-]+|\[[^\]]+\])\/\d+\b/;

const ACTIVE_GOLD_PILL_TOKENS = [
  "border-[#5f4300]",
  "bg-[#7c5a00]",
  "text-[#fffbeb]",
  "dark:border-[#9e7715]",
  "dark:bg-[#2a2008]",
  "dark:text-[#fde68a]",
  "tabular-nums",
] as const;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

function stripTsxCommentsPreserveLines(source: string): string {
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

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen2.5:14b",
    latency_ms: 42,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeOfflineRuntime(
  overrides: Partial<LocalLlmRuntimeSnapshot> = {},
): LocalLlmRuntimeSnapshot {
  return {
    reachable: false,
    base_url: "http://127.0.0.1:11434/v1",
    server_provider: "openrouter",
    server_model: "google/gemini-2.5-flash",
    llm_max_concurrency: 2,
    deepseek_disabled: false,
    models: [],
    ...overrides,
  };
}

function makeOnlineRuntime(
  overrides: Partial<LocalLlmRuntimeSnapshot> = {},
): LocalLlmRuntimeSnapshot {
  return {
    reachable: true,
    base_url: "http://127.0.0.1:11434/v1",
    server_provider: "ollama",
    server_model: "qwen3.5:9b",
    llm_max_concurrency: 2,
    deepseek_disabled: true,
    models: [
      { name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" },
      { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
    ],
    ...overrides,
  };
}

function renderSettingsPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MarketProvider>
          <SettingsPage />
        </MarketProvider>
      </QueryClientProvider>,
    ),
  };
}

function assertSolidGoldPresetBadge(badge: HTMLElement): void {
  const cls = badge.className;
  for (const token of ACTIVE_GOLD_PILL_TOKENS) {
    expect(cls).toContain(token);
  }
  expect(cls).not.toContain("bg-black/20");
  expect(cls).not.toContain("bg-black/15");
  expect(cls).not.toContain("border-black/15");
  expect(cls).not.toMatch(TRANSLUCENT_BG_RE);
  expect(cls).not.toMatch(TRANSLUCENT_BORDER_RE);
  expect(cls).not.toMatch(TRANSLUCENT_RING_RE);
  expect(badge.style.background).toBe("");
}

function assertFullSettingsDomHygiene(root: HTMLElement): void {
  expect(
    root.querySelectorAll("a button, button a, a a, button button"),
  ).toHaveLength(0);

  const ids = Array.from(root.querySelectorAll("[id]")).map((el) => el.id);
  expect(new Set(ids).size).toBe(ids.length);

  expect(root.textContent ?? "").not.toContain(DOUBLE_CHECK);

  const nodes = [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))];
  for (const el of nodes) {
    const styleAttr = el.getAttribute("style") ?? "";
    expect(styleAttr).not.toMatch(COLOR_MIX_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toContain("bg-black/20");
    expect(cls).not.toContain("bg-black/15");
    expect(cls).not.toContain("border-black/15");
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_BG_RE);
    // Owned SettingsPage subtree (outside shared WorkspaceSubnav <nav>) also enforces 0 border/ring alpha
    if (!el.closest("nav")) {
      expect(cls).not.toMatch(TRANSLUCENT_BORDER_RE);
      expect(cls).not.toMatch(TRANSLUCENT_RING_RE);
    }
  }
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  applyTheme("light");
  deskAudio.setDeskSoundEnabled(false);
  resetPersonalRiskProfile();
  clearLlmCreds();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.clearAllMocks();
  globalThis.fetch = vi.fn() as unknown as typeof fetch;

  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue(makeOfflineRuntime());
  vi.mocked(api.fetchPipelineHealth).mockResolvedValue(makeHealth());
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  clearLlmCreds();
  window.localStorage.clear();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  globalThis.fetch = originalFetch;
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 1 — STATIC HYGIENE, SOLID CRAFT & BACKEND HARDENING CONTRACT (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Settings Solid Craft & Backend Hardening Contract (6 tests)", () => {
  it("1. enforces strict Next.js 16 default-only export and zero setState inside useEffect in settings/page.tsx", async () => {
    const settingsModule = await import("@/app/settings/page");
    expect(Object.keys(settingsModule)).toEqual(["default"]);
    expect(typeof settingsModule.default).toBe("function");

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripTsxCommentsPreserveLines(raw);

    expect(code).not.toMatch(
      /^\s*export\s+(?:const|let|var|function|class|interface|type|enum|\{)/m,
    );
    expect(code).toMatch(/^\s*export\s+default\s+function\s+SettingsPage\b/m);

    const effectBodies = extractUseEffectBodies(code);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  it("2. enforces zero bg-black/20, bg-black/15, translucent bg/border/ring alpha tokens, .al-glass, backdrop-blur, and color-mix in settings/page.tsx", () => {
    // Non-vacuous positive & negative fixtures
    const cmToken = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`background: ${cmToken}(in srgb, red 10%, white)`)).toBe(true);
    expect(COLOR_MIX_RE.test("background: #7c5a00;")).toBe(false);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`className="${["backdrop", "blur"].join("-")}-md"`)).toBe(true);
    expect(TRANSLUCENT_BG_RE.test("bg-black/20")).toBe(true);
    expect(TRANSLUCENT_BG_RE.test("dark:bg-black/15")).toBe(true);
    expect(TRANSLUCENT_BG_RE.test("bg-[#7c5a00] dark:bg-[#2a2008]")).toBe(false);
    expect(TRANSLUCENT_BORDER_RE.test("border-black/15")).toBe(true);
    expect(TRANSLUCENT_BORDER_RE.test("hover:border-[var(--al-gold)]/60")).toBe(true);
    expect(TRANSLUCENT_BORDER_RE.test("border-[#5f4300] dark:border-[#9e7715]")).toBe(false);
    expect(TRANSLUCENT_RING_RE.test("focus-visible:ring-[var(--al-gold)]/50")).toBe(true);
    expect(TRANSLUCENT_RING_RE.test("focus-visible:ring-[var(--al-gold)]")).toBe(false);

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripTsxCommentsPreserveLines(raw);

    expect(raw).not.toContain("bg-black/20");
    expect(raw).not.toContain("bg-black/15");
    expect(raw).not.toContain("border-black/15");
    expect(raw).not.toMatch(COLOR_MIX_RE);
    expect(code).not.toMatch(COLOR_MIX_RE);
    expect(raw).not.toMatch(AL_GLASS_RE);
    expect(code).not.toMatch(AL_GLASS_RE);
    expect(code).not.toMatch(BACKDROP_BLUR_RE);
    expect(code).not.toMatch(TRANSLUCENT_BG_RE);
    expect(code).not.toMatch(TRANSLUCENT_BORDER_RE);
    expect(code).not.toMatch(TRANSLUCENT_RING_RE);
  });

  it("3. verifies solid editorial active gold preset tokens and zero private paths or double checkmarks across owned files", () => {
    const settingsRaw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    for (const token of ACTIVE_GOLD_PILL_TOKENS) {
      expect(settingsRaw).toContain(token);
    }

    for (const filePath of [
      SETTINGS_PAGE_PATH,
      MARKETS_ROUTE_PATH,
      USERS_SCHEMA_PATH,
      BACKEND_HARDENING_TEST_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${base} double checkmark`).not.toContain(DOUBLE_CHECK);
    }
  });

  it("4. verifies backend markets.py canonicalizes HKEX 4-digit codes before deduplication in _parse_catalyst_tickers", () => {
    const src = fs.readFileSync(MARKETS_ROUTE_PATH, "utf8");

    expect(src).toMatch(/_CATALYST_HKEX_SHORT_RE\s*=\s*re\.compile\(r"\(\\d\{1,4\}\)\\\.HK"\)/);
    const parseMatch = src.match(
      /def _parse_catalyst_tickers\(raw: str\) -> list\[str\]:[\s\S]*?return cleaned/,
    );
    expect(parseMatch).not.toBeNull();
    const parseBody = parseMatch?.[0] ?? "";
    expect(parseBody).toContain(".fullmatch(sym)");
    expect(parseBody).toContain(".zfill(4)}.HK");
    expect(parseBody.indexOf(".zfill(4)")).toBeLessThan(parseBody.indexOf("if sym in seen:"));

    const normMatch = src.match(
      /def _normalize_calendar_payload\([\s\S]*?if isinstance\(today, datetime\):/,
    );
    expect(normMatch).not.toBeNull();
    expect(normMatch?.[0] ?? "").toContain(".zfill(4)}.HK");
  });

  it("5. verifies backend schemas/users.py sanitizes username and deduplicates saved_sectors via Pydantic field_validator", () => {
    const src = fs.readFileSync(USERS_SCHEMA_PATH, "utf8");

    expect(src).toContain("field_validator");
    expect(src).toMatch(/@field_validator\("username",\s*mode="before"\)/);
    expect(src).toMatch(/stripped\s*=\s*value\.strip\(\)/);
    expect(src).toMatch(/return stripped or None/);

    expect(src).toMatch(/@field_validator\("saved_sectors"\)/);
    expect(src).toMatch(/sector\s*=\s*raw\.strip\(\)/);
    expect(src).toMatch(/if not sector or sector in seen:/);
  });

  it("6. verifies backend pytest suite test_markets_catalysts_and_users_hardening.py defines exactly 5 hardening tests", () => {
    const src = fs.readFileSync(BACKEND_HARDENING_TEST_PATH, "utf8");
    const testDefs = src.match(/^\s*def test_[a-z0-9_]+\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);
    expect(src).toContain("_parse_catalyst_tickers");
    expect(src).toContain("/api/v1/markets/catalysts");
    expect(src).toContain("UserUpdateRequest");
    expect(src).toContain("/api/v1/users/me");
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — BEHAVIORAL RTL: ACTIVE GOLD PRESET PILL & SETTINGS CONTROLS (8 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Settings Active Gold Preset Pill & Controls (8 tests)", () => {
  it("7. renders Platform Default active preset pill with crisp solid gold badge classes and zero bg-black/20", () => {
    renderSettingsPage();

    const defaultBtn = screen.getByTestId("settings-preset-default");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    expect(defaultBtn).toHaveAttribute("aria-pressed", "true");

    const badge = within(defaultBtn).getByText("Managed");
    assertSolidGoldPresetBadge(badge);
  });

  it("8. clicking Google Gemini preset activates solid gold cost pill, updates fields, plays tick, and demotes default", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderSettingsPage();

    const geminiBtn = screen.getByTestId("settings-preset-gemini");
    const defaultBtn = screen.getByTestId("settings-preset-default");

    fireEvent.click(geminiBtn);

    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(geminiBtn).toHaveAttribute("data-active", "true");
    expect(geminiBtn).toHaveAttribute("aria-pressed", "true");
    expect(defaultBtn).not.toHaveAttribute("data-active", "true");

    const costBadge = within(geminiBtn).getByText("~$0.0065 / board");
    assertSolidGoldPresetBadge(costBadge);

    const baseUrlInput = screen.getByPlaceholderText(
      "https://openrouter.ai/api/v1",
    ) as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(
      "e.g. google/gemini-2.5-flash",
    ) as HTMLInputElement;
    expect(baseUrlInput.value).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai/",
    );
    expect(modelInput.value).toBe("gemini-2.5-flash");
  });

  it("9. clicking OpenRouter preset activates solid gold cost pill and shows API key hint until key is saved", () => {
    renderSettingsPage();

    const openRouterBtn = screen.getByTestId("settings-preset-openrouter");
    fireEvent.click(openRouterBtn);

    expect(openRouterBtn).toHaveAttribute("data-active", "true");
    const costBadge = within(openRouterBtn).getByText("~$0.0065 / board");
    assertSolidGoldPresetBadge(costBadge);

    expect(screen.getByText(/Add API key and Save for/i)).toBeInTheDocument();

    const keyInput = screen.getByPlaceholderText("sk-...") as HTMLInputElement;
    fireEvent.change(keyInput, { target: { value: "sk-or-solid-test-key" } });
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(screen.queryByText(/Add API key and Save for/i)).toBeNull();
  });

  it("10. clicking Local Ollama preset uses solid dark emerald pill instead of active gold pill and configures localhost", () => {
    renderSettingsPage();

    const ollamaBtn = screen.getByTestId("settings-preset-ollama");
    fireEvent.click(ollamaBtn);

    expect(ollamaBtn).toHaveAttribute("data-active", "true");
    const localBadge = within(ollamaBtn).getByText("$0.00 · Local");
    expect(localBadge.className).not.toContain("bg-[#7c5a00]");
    expect(localBadge.className).not.toContain("bg-black/20");
    expect(localBadge.style.background).toBe("rgb(6, 78, 59)");
    expect(localBadge.style.color).toBe("rgb(209, 250, 229)");

    const baseUrlInput = screen.getByPlaceholderText(
      "https://openrouter.ai/api/v1",
    ) as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(
      "e.g. google/gemini-2.5-flash",
    ) as HTMLInputElement;
    expect(baseUrlInput.value).toBe("http://localhost:11434/v1");
    expect(modelInput.value).toBe("qwen2.5:14b");
  });

  it("11. restores solid gold badge on Platform Default and completes Save/Clear credential lifecycle cleanly", () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderSettingsPage();

    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    soundSpy.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readLlmCreds()).toEqual({
      apiKey: "",
      baseUrl: "http://localhost:11434/v1",
      model: "qwen2.5:14b",
    });

    fireEvent.click(screen.getByTestId("settings-preset-default"));
    const defaultBtn = screen.getByTestId("settings-preset-default");
    expect(defaultBtn).toHaveAttribute("data-active", "true");
    assertSolidGoldPresetBadge(within(defaultBtn).getByText("Managed"));

    fireEvent.click(screen.getByRole("button", { name: /^clear$/i }));
    expect(readLlmCreds()).toEqual({ apiKey: "", baseUrl: "", model: "" });
  });

  it("12. renders solid Light/Dark inputs and Show/Hide API key toggle with solid focus rings", () => {
    renderSettingsPage();

    const keyInput = screen.getByPlaceholderText("sk-...") as HTMLInputElement;
    expect(keyInput.type).toBe("password");
    expect(keyInput.className).toContain("bg-slate-50");
    expect(keyInput.className).toContain("dark:bg-[#0f172a]");
    expect(keyInput.className).toContain("focus:ring-[var(--al-gold)]");
    expect(keyInput.className).not.toMatch(TRANSLUCENT_RING_RE);

    const toggleBtn = screen.getByRole("button", { name: "Show API key" });
    expect(toggleBtn.className).toContain("hover:border-[var(--al-gold)]");
    expect(toggleBtn.className).toContain("focus:ring-[var(--al-gold)]");
    expect(toggleBtn.className).not.toMatch(TRANSLUCENT_BORDER_RE);
    expect(toggleBtn.className).not.toMatch(TRANSLUCENT_RING_RE);

    fireEvent.click(toggleBtn);
    expect(keyInput.type).toBe("text");
    expect(
      screen.getByRole("button", { name: "Hide API key" }),
    ).toBeInTheDocument();
  });

  it("13. switches to Workspace & Costs tab with solid brushed-gold pace pills and Light/Dark theme toggles", () => {
    renderSettingsPage();

    const workspaceTab = screen.getByTestId("settings-tab-workspace");
    fireEvent.click(workspaceTab);
    expect(workspaceTab).toHaveAttribute("aria-selected", "true");
    expect(workspaceTab.className).not.toMatch(TRANSLUCENT_RING_RE);

    const pace10 = screen.getByTestId("settings-pace-10");
    const pace30 = screen.getByTestId("settings-pace-30");
    expect(pace30).toHaveAttribute("aria-pressed", "true");
    expect(pace10.className).toContain("hover:border-[var(--al-gold)]");
    expect(pace10.className).not.toMatch(TRANSLUCENT_BORDER_RE);
    expect(pace10.className).not.toMatch(TRANSLUCENT_RING_RE);

    fireEvent.click(pace10);
    expect(pace10).toHaveAttribute("aria-pressed", "true");
    expect(pace10.className).toContain("bg-[#fef9eb]");

    const darkBtn = screen.getByTestId("settings-theme-dark-btn");
    fireEvent.click(darkBtn);
    expect(getThemeSnapshot()).toBe("dark");
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    expect(darkBtn.className).not.toMatch(TRANSLUCENT_RING_RE);
  });

  it("14. handles Desk Audio toggle, sound-check audition, Copy Desk Diagnostics, and Reset UI defaults with solid controls", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      renderSettingsPage();
      fireEvent.click(screen.getByTestId("settings-tab-workspace"));

      const audioToggle = screen.getByTestId("settings-audio-toggle-btn");
      expect(audioToggle).toHaveAttribute("aria-pressed", "false");
      fireEvent.click(audioToggle);
      expect(audioToggle).toHaveAttribute("aria-pressed", "true");
      expect(audioToggle).toHaveTextContent("Desk Audio: ON");

      const tickCue = screen.getByTestId("settings-sound-test-tick");
      fireEvent.click(tickCue);
      expect(screen.getByTestId("settings-audio-playing-badge")).toHaveTextContent(
        "Playing: Tick",
      );

      const copyDiagBtn = screen.getByTestId("settings-copy-diagnostics-btn");
      await act(async () => {
        fireEvent.click(copyDiagBtn);
      });
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(copyDiagBtn).toHaveTextContent("Copied diagnostics");
      expect(copyDiagBtn.className).not.toMatch(TRANSLUCENT_RING_RE);

      fireEvent.click(screen.getByTestId("settings-reset-ui-btn"));
      expect(screen.getByTestId("settings-reset-ui-notice")).toHaveTextContent(
        "UI & audio reset · data untouched",
      );
      expect(screen.getByTestId("settings-audio-toggle-btn")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — BEHAVIORAL RTL: LIVE ENGINE RECOVERY HUB & FULL DOM AUDIT (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Live Engine Recovery Hub & Full DOM Audit (6 tests)", () => {
  it("15. renders settings-live-engine-pill as solid emerald Ready with provider and rounded latency ms", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: true,
        provider: "openrouter",
        model: "google/gemini-2.5-flash",
        latency_ms: 34.8,
      }),
    );

    renderSettingsPage();
    const pill = screen.getByTestId("settings-live-engine-pill");

    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "ready");
    });
    expect(pill).toHaveTextContent("Engine Ready · openrouter · 35ms");
    expect(pill).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    );
  });

  it("16. renders settings-live-engine-pill as solid rose Offline and exposes 1-click Local Ollama recovery", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: false,
        provider: "openrouter",
        hint: "Cloud API key missing.",
      }),
    );

    renderSettingsPage();
    const pill = screen.getByTestId("settings-live-engine-pill");

    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "offline");
    });
    expect(pill).toHaveTextContent("Engine Offline · Cloud API key missing.");
    expect(pill).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    const quickOllamaBtn = await screen.findByTestId("settings-quick-ollama-btn");
    expect(quickOllamaBtn).toHaveTextContent("Use Local Ollama ($0)");
  });

  it("17. clicking settings-live-probe-btn probes live health and transitions Offline -> Ready without page reload", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(
        makeHealth({ ok: false, provider: "ollama", hint: "Daemon paused." }),
      )
      .mockResolvedValueOnce(
        makeHealth({ ok: true, provider: "ollama", latency_ms: 21 }),
      );

    renderSettingsPage();
    const pill = screen.getByTestId("settings-live-engine-pill");
    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "offline");
    });

    const probeBtn = screen.getByTestId("settings-live-probe-btn");
    expect(probeBtn.className).not.toMatch(TRANSLUCENT_RING_RE);
    soundSpy.mockClear();

    await act(async () => {
      fireEvent.click(probeBtn);
    });

    expect(api.fetchPipelineHealth).toHaveBeenLastCalledWith(true);
    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "ready");
      expect(pill).toHaveTextContent("Engine Ready · ollama · 21ms");
    });
    expect(soundSpy).toHaveBeenNthCalledWith(1, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(2, "complete");
    expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();
  });

  it("18. clicking settings-quick-ollama-btn routes to detected local Ollama model and confirms without double checkmarks", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    writeLlmCreds({
      apiKey: "sk-stale-cloud-key",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "google/gemini-2.5-flash",
    });
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(makeOnlineRuntime());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Upstream rate limited." }),
    );

    renderSettingsPage();

    await screen.findByTestId("settings-ollama-model-qwen3.5:9b");
    const quickBtn = await screen.findByTestId("settings-quick-ollama-btn");

    soundSpy.mockClear();
    fireEvent.click(quickBtn);

    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readLlmCreds()).toEqual({
      apiKey: "",
      baseUrl: "http://127.0.0.1:11434/v1",
      model: "qwen3.5:9b",
    });

    const confirmed = screen.getByTestId("settings-quick-ollama-confirmed");
    expect(confirmed).toHaveTextContent("Local Ollama active · qwen3.5:9b");
    expect(confirmed.textContent).not.toContain("\u2713");
    expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();
  });

  it("19. enforces 390x844 mobile wrap safety and al-print-hide print:hidden on interactive recovery controls", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Offline." }),
    );

    renderSettingsPage();
    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toHaveAttribute(
        "data-status",
        "offline",
      );
    });

    const tabs = screen.getByTestId("settings-workspace-tabs");
    expect(tabs.className).toContain("min-w-0");
    expect(tabs.className).toContain("max-w-full");
    expect(tabs.className).toContain("flex-wrap");
    expect(tabs.className).toContain("al-print-hide");
    expect(tabs.className).toContain("print:hidden");

    const probeBtn = screen.getByTestId("settings-live-probe-btn");
    expect(probeBtn.className).toContain("al-print-hide");
    expect(probeBtn.className).toContain("print:hidden");

    const quickBtn = screen.getByTestId("settings-quick-ollama-btn");
    expect(quickBtn.className).toContain("al-print-hide");
    expect(quickBtn.className).toContain("print:hidden");

    const geminiBtn = screen.getByTestId("settings-preset-gemini");
    expect(geminiBtn.className).toContain("min-w-0");
    expect(geminiBtn.className).toContain("flex-wrap");
  });

  it("20. passes full zero-alpha DOM audit across Default, Gemini, Ollama, Offline recovery, and Workspace tab states", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Engine offline for audit." }),
    );

    const { container } = renderSettingsPage();
    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toHaveAttribute(
        "data-status",
        "offline",
      );
    });

    // 1. Default preset active + Offline recovery
    assertFullSettingsDomHygiene(container);

    // 2. Gemini preset active (solid gold badge)
    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    assertFullSettingsDomHygiene(container);

    // 3. OpenRouter preset active (solid gold badge + hint)
    fireEvent.click(screen.getByTestId("settings-preset-openrouter"));
    assertFullSettingsDomHygiene(container);

    // 4. Local Ollama preset active
    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    assertFullSettingsDomHygiene(container);

    // 5. Workspace & Costs tab
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    assertFullSettingsDomHygiene(container);
  });
});
