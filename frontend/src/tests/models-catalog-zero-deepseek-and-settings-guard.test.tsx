/**
 * Cycle 248 — Track 248A (372nd Vitest Suite, EXACTLY 20 tests — Shattering 8,000+ UI Tests!):
 * Backend Zero-DeepSeek Model Catalog Enforcement (`backend/app/core/models_catalog.py`)
 * & Solid Emerald Zero-DeepSeek Guard Badge (`settings-zero-deepseek-guard-pill`) on `/settings`
 * (`frontend/src/app/settings/page.tsx`).
 *
 * - Block 1 — Backend `models_catalog.py` & Pytest Zero-DeepSeek Contracts (5 tests):
 *   1. Defines `_is_deepseek_disabled()`, `_is_deepseek_model(model_id)`, and adds
 *      `("qwen3.5:9b", "Qwen 3.5 9B (local)")` to `_OLLAMA_CURATED`.
 *   2. `list_model_options()` returns `[]` for `provider == "deepseek"` when disabled and
 *      skips any DeepSeek model across defaults and curated extras.
 *   3. `is_allowed_model(model_id)` short-circuits immediately to `False` when
 *      `_is_deepseek_disabled()` and `_is_deepseek_model(...)` match.
 *   4. `backend/tests/test_models_catalog_zero_deepseek.py` defines exactly 5 pytest tests
 *      covering OpenRouter strip, DeepSeek provider block, `DISABLE_DEEPSEEK=0` compat,
 *      Ollama `qwen3.5:9b` deduplication, and `GET /api/v1/system/models`.
 *   5. Privacy hygiene across owned backend + frontend files: 0 local host paths, 0 handles,
 *      0 duplicate checkmarks.
 *
 * - Block 2 — Next.js 16 Export & 13-Layer CI Fortress Static Audit on `settings/page.tsx` (3 tests):
 *   6. Strict Next.js 16 default-only export (runtime + static) & 0 `setState` in `useEffect`.
 *   7. Layers 1–12 static fortress (0 `.al-glass`, 0 `backdrop-blur`, 0 `color-mix(`,
 *      0 non-scrim `/NN` modifiers) with non-vacuous positive & negative proofs.
 *   8. Layer 13 static zero-raw-alpha color fortress (0 `rgba`, `hsla`, `#RRGGBBAA`/`#RGBA`,
 *      slash-alpha) & verified solid emerald Light/Dark tokens for `settings-zero-deepseek-guard-pill`.
 *
 * - Block 3 — Rendered `<SettingsPage />` `settings-zero-deepseek-guard-pill` Visibility & Craft (6 tests):
 *   9. Renders `settings-zero-deepseek-guard-pill` (`Zero-DeepSeek Guard · $0.00 Cloud`) inside
 *      `settings-local-ollama-probe` when `deepseek_disabled: true` & Ollama reachable.
 *  10. Verifies `<ShieldCheck />` SVG only (`1` SVG, `0` literal checkmarks), solid emerald
 *      Light/Dark tokens, `tabular-nums`, and mobile-safe truncation.
 *  11. Renders `settings-zero-deepseek-guard-pill` when `deepseek_disabled: true` & Ollama offline
 *      alongside the rose offline guidance banner & `Copy Command`.
 *  12. Renders `settings-zero-deepseek-guard-pill` when `deepseek_disabled: true` & Ollama
 *      reachable with `0` installed models alongside the amber guidance banner & `Copy Command`.
 *  13. Omits `settings-zero-deepseek-guard-pill` cleanly when `deepseek_disabled: false`
 *      (both Ollama reachable and offline).
 *  14. Omits `settings-zero-deepseek-guard-pill` cleanly when `deepseek_disabled` is omitted,
 *      while probe is pending, or when `fetchLocalLlmRuntime` rejects.
 *
 * - Block 4 — Coexistence, Refresh Reactivity, Mobile 390x844 & 13-Layer DOM Audit (6 tests):
 *  15. Coexists with `Use Recommended (<model>)` -> `Active Recommended` & `qwen3.5:9b` chip.
 *  16. Coexists with `Copy Command` (`ollama serve` / `ollama pull qwen3.5:9b`) & `Copy Local .env`.
 *  17. Coexists with `Copy Desk Diagnostics (.md)` (API key redacted) & tab round-trip.
 *  18. Updates `settings-zero-deepseek-guard-pill` dynamically on `Refresh probe` toggles.
 *  19. Enforces mobile 390x844 overflow safety (`min-w-0 max-w-full flex-wrap`, `.truncate`,
 *      `shrink-0`) on the runtime pill container and guard pill.
 *  20. Passes full 13-Layer rendered DOM audit across all guard states & Workspace tab:
 *      0 nested interactives, 0 duplicate IDs, 0 glass/blur/color-mix/non-scrim `/NN`/raw-alpha.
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
import { clearLlmCreds } from "@/lib/llm-creds";
import { MarketProvider } from "@/lib/market-context";
import { resetPersonalRiskProfile } from "@/lib/risk-profile-store";
import { applyTheme } from "@/lib/theme";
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

// ── Paths & 13-Layer CI Fortress Scanners ────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "../..");
const MODELS_CATALOG_PATH = path.join(
  REPO_ROOT,
  "backend",
  "app",
  "core",
  "models_catalog.py",
);
const BACKEND_TEST_PATH = path.join(
  REPO_ROOT,
  "backend",
  "tests",
  "test_models_catalog_zero_deepseek.py",
);
const SETTINGS_PAGE_PATH = path.join(SRC_ROOT, "app", "settings", "page.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "models-catalog-zero-deepseek-and-settings-guard.test.tsx",
);

const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const NON_SCRIM_ALPHA_UTILITY_GLOBAL_RE =
  /(?:^|[\s"'`])((?:[a-z0-9[\]():-]+:)*(?:bg|border|border-[tblrxy]|ring|ring-offset|divide|text|shadow|outline|decoration|placeholder:text|placeholder|caret|accent|from|via|to|fill|stroke)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3})\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;

const RGBA_FUNC_RE = /\brgba\s*\(/i;
const HSLA_FUNC_RE = /\bhsla\s*\(/i;
const HEX_ALPHA_8_RE =
  /(?<![0-9a-zA-Z_-])#[0-9a-fA-F]{8}\b(?![_-])/;
const HEX_ALPHA_4_RE =
  /(?<![0-9a-zA-Z_-])#[0-9a-fA-F]{4}\b(?![_-])/;
const SLASH_ALPHA_COLOR_RE =
  /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const SOLID_GUARD_EMERALD_CLASSES = [
  "border-emerald-300",
  "bg-emerald-50",
  "text-emerald-800",
  "dark:border-emerald-800",
  "dark:bg-[#0d241b]",
  "dark:text-emerald-300",
  "tabular-nums",
] as const;

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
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

function findNonScrimAlphaTokens(text: string): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(NON_SCRIM_ALPHA_UTILITY_GLOBAL_RE)) {
    const token = match[1] ?? "";
    if (!ALLOWED_SCRIM_RE.test(token)) {
      found.push(token);
    }
  }
  return found;
}

function assertThirteenLayerDomHygiene(root: HTMLElement): void {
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
    expect(styleAttr).not.toMatch(RGBA_FUNC_RE);
    expect(styleAttr).not.toMatch(HSLA_FUNC_RE);
    expect(styleAttr).not.toMatch(HEX_ALPHA_8_RE);
    expect(styleAttr).not.toMatch(HEX_ALPHA_4_RE);
    expect(styleAttr).not.toMatch(SLASH_ALPHA_COLOR_RE);

    const cls = el.getAttribute("class") ?? "";
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(RGBA_FUNC_RE);
    expect(cls).not.toMatch(HSLA_FUNC_RE);
    expect(cls).not.toMatch(HEX_ALPHA_8_RE);
    expect(cls).not.toMatch(HEX_ALPHA_4_RE);
    expect(cls).not.toMatch(SLASH_ALPHA_COLOR_RE);
    if (!el.closest("nav")) {
      expect(findNonScrimAlphaTokens(cls)).toEqual([]);
    }
  }
}

// ── Fixture Builders ─────────────────────────────────────────────────────────

type RuntimeFixture = Omit<LocalLlmRuntimeSnapshot, "deepseek_disabled"> & {
  deepseek_disabled?: boolean;
  recommended_model?: string | null;
  ollama_hint?: string;
};

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 31,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeRuntime(overrides: Partial<RuntimeFixture> = {}): RuntimeFixture {
  return {
    reachable: true,
    base_url: "http://127.0.0.1:11434/v1",
    server_provider: "ollama",
    server_model: "qwen3.5:9b",
    llm_max_concurrency: 2,
    deepseek_disabled: true,
    models: [
      { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
      { name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" },
    ],
    ...overrides,
  };
}

function mockRuntime(runtime: RuntimeFixture): void {
  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
    runtime as LocalLlmRuntimeSnapshot,
  );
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

  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue(
    makeRuntime() as LocalLlmRuntimeSnapshot,
  );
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
// BLOCK 1 — BACKEND MODELS_CATALOG & PYTEST ZERO-DEEPSEEK CONTRACTS (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — Backend models_catalog.py & Pytest Zero-DeepSeek Contracts (5 tests)", () => {
  it("1. verifies models_catalog.py defines _is_deepseek_disabled, _is_deepseek_model, and adds qwen3.5:9b to _OLLAMA_CURATED", () => {
    const src = fs.readFileSync(MODELS_CATALOG_PATH, "utf8");

    expect(src).toMatch(/^import os\b/m);
    expect(src).toContain("def _is_deepseek_disabled() -> bool:");
    expect(src).toContain('os.environ.get("DISABLE_DEEPSEEK", "")');
    expect(src).toContain('"1"');
    expect(src).toContain('"true"');
    expect(src).toContain('"yes"');

    expect(src).toContain("def _is_deepseek_model(model_id: str) -> bool:");
    expect(src).toContain('"deepseek" in (model_id or "").strip().lower()');

    const ollamaBlock = src.match(
      /_OLLAMA_CURATED:\s*list\[tuple\[str,\s*str\]\]\s*=\s*\[[\s\S]*?\]/,
    );
    expect(ollamaBlock).not.toBeNull();
    expect(ollamaBlock?.[0] ?? "").toContain(
      '("qwen3.5:9b", "Qwen 3.5 9B (local)")',
    );
    expect(ollamaBlock?.[0] ?? "").toContain('("llama3.1", "Llama 3.1 (local)")');
    expect(ollamaBlock?.[0] ?? "").toContain('("qwen2.5", "Qwen 2.5 (local)")');
  });

  it("2. verifies list_model_options returns [] for deepseek provider when disabled and filters DeepSeek ids in _add", () => {
    const src = fs.readFileSync(MODELS_CATALOG_PATH, "utf8");

    const fnMatch = src.match(
      /def list_model_options\(\) -> list\[dict\]:[\s\S]*?return options/,
    );
    expect(fnMatch).not.toBeNull();
    const fnBody = fnMatch?.[0] ?? "";

    expect(fnBody).toContain("_is_deepseek_disabled()");
    expect(fnBody).toMatch(/==\s*"deepseek"/);
    expect(fnBody).toContain("return []");
    expect(fnBody).toContain("if deepseek_disabled and _is_deepseek_model(model_id):");
  });

  it("3. verifies is_allowed_model immediately rejects DeepSeek model ids when DISABLE_DEEPSEEK is enabled", () => {
    const src = fs.readFileSync(MODELS_CATALOG_PATH, "utf8");

    const fnMatch = src.match(
      /def is_allowed_model\(model_id: str\) -> bool:[\s\S]*$/,
    );
    expect(fnMatch).not.toBeNull();
    const fnBody = fnMatch?.[0] ?? "";

    expect(fnBody).toContain("_is_deepseek_disabled()");
    expect(fnBody).toContain("_is_deepseek_model(");
    expect(fnBody.indexOf("_is_deepseek_disabled()")).toBeLessThan(
      fnBody.indexOf("allowed_model_ids()"),
    );
  });

  it("4. verifies backend pytest suite test_models_catalog_zero_deepseek.py defines exactly 5 comprehensive tests", () => {
    const src = fs.readFileSync(BACKEND_TEST_PATH, "utf8");
    const testDefs = src.match(/^\s*def test_[a-z0-9_]+\(/gm) ?? [];
    expect(testDefs).toHaveLength(5);

    for (const marker of [
      "DISABLE_DEEPSEEK",
      "deepseek/deepseek-chat",
      "deepseek-chat",
      "qwen3.5:9b",
      "llama3.1",
      "qwen2.5",
      "/api/v1/system/models",
      "list_model_options",
      "is_allowed_model",
    ]) {
      expect(src).toContain(marker);
    }
  });

  it("5. enforces strict privacy safety and zero duplicate checkmarks across all owned backend & frontend files", () => {
    for (const filePath of [
      MODELS_CATALOG_PATH,
      BACKEND_TEST_PATH,
      SETTINGS_PAGE_PATH,
      SELF_SUITE_PATH,
    ]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Windows path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} macOS path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Linux home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} personal handle`).not.toContain(
        FORBIDDEN_HANDLE,
      );
      expect(raw, `${base} double check`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — NEXT.JS 16 EXPORT & 13-LAYER CI FORTRESS STATIC AUDIT (3 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SettingsPage Next.js 16 Export & 13-Layer CI Fortress Static Audit (3 tests)", () => {
  it("6. enforces strict Next.js 16 default-only export (runtime + static) and zero setState inside useEffect", async () => {
    const settingsModule = await import("@/app/settings/page");
    expect(Object.keys(settingsModule)).toEqual(["default"]);
    expect(typeof settingsModule.default).toBe("function");

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripCommentsPreserveLines(raw);

    expect(code).not.toMatch(
      /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class|interface|type|enum|\{)/m,
    );
    expect(code).toMatch(/^\s*export\s+default\s+function\s+SettingsPage\b/m);

    const effectBodies = extractUseEffectBodies(code);
    expect(effectBodies.length).toBeGreaterThanOrEqual(1);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });

  it("7. enforces Layers 1–12 static fortress on settings/page.tsx with non-vacuous regex proofs", () => {
    expect(AL_GLASS_RE.test(["al", "glass"].join("-"))).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`${["backdrop", "blur"].join("-")}-sm`)).toBe(
      true,
    );
    expect(
      COLOR_MIX_RE.test(`${["color", "mix"].join("-")}(in srgb, emerald 15%, white)`),
    ).toBe(true);
    expect(
      findNonScrimAlphaTokens(
        "bg-emerald-500/15 border-[var(--al-gold)]/50 bg-[#0d241b]/80",
      ),
    ).toEqual([
      "bg-emerald-500/15",
      "border-[var(--al-gold)]/50",
      "bg-[#0d241b]/80",
    ]);
    expect(
      findNonScrimAlphaTokens(
        "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-[#0d241b]",
      ),
    ).toEqual([]);

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripCommentsPreserveLines(raw);

    expect(raw).not.toMatch(AL_GLASS_RE);
    expect(code).not.toMatch(AL_GLASS_RE);
    expect(raw).not.toMatch(BACKDROP_BLUR_RE);
    expect(raw).not.toMatch(COLOR_MIX_RE);
    expect(code).not.toMatch(COLOR_MIX_RE);
    expect(findNonScrimAlphaTokens(code)).toEqual([]);
  });

  it("8. enforces Layer 13 static zero-raw-alpha color fortress and verifies solid emerald guard pill tokens", () => {
    expect(RGBA_FUNC_RE.test("rgba(16, 185, 129, 0.2)")).toBe(true);
    expect(HSLA_FUNC_RE.test("hsla(160, 84%, 39%, 0.2)")).toBe(true);
    expect(HEX_ALPHA_8_RE.test("#0d241b80")).toBe(true);
    expect(HEX_ALPHA_4_RE.test("#0f8a")).toBe(true);
    expect(SLASH_ALPHA_COLOR_RE.test("oklch(0.7 0.12 160 / 20%)")).toBe(true);
    expect(HEX_ALPHA_8_RE.test("#0d241b")).toBe(false);
    expect(HEX_ALPHA_4_RE.test("#fff")).toBe(false);

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripCommentsPreserveLines(raw);

    expect(raw).not.toMatch(RGBA_FUNC_RE);
    expect(raw).not.toMatch(HSLA_FUNC_RE);
    expect(raw).not.toMatch(HEX_ALPHA_8_RE);
    expect(raw).not.toMatch(HEX_ALPHA_4_RE);
    expect(raw).not.toMatch(SLASH_ALPHA_COLOR_RE);

    expect(code).toContain("settings-zero-deepseek-guard-pill");
    expect(code).toContain("Zero-DeepSeek Guard · $0.00 Cloud");
    expect(code).toContain("localRuntime.deepseek_disabled === true");
    for (const token of SOLID_GUARD_EMERALD_CLASSES) {
      expect(code).toContain(token);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — RENDERED <SettingsPage /> ZERO-DEEPSEEK GUARD PILL (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Rendered <SettingsPage /> Zero-DeepSeek Guard Pill (6 tests)", () => {
  it("9. renders settings-zero-deepseek-guard-pill inside Server Runtime area when deepseek_disabled is true and Ollama is reachable", async () => {
    mockRuntime(
      makeRuntime({
        reachable: true,
        deepseek_disabled: true,
        server_provider: "ollama",
        server_model: "qwen3.5:9b",
      }),
    );

    renderSettingsPage();

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    const guardPill = await within(probeCard).findByTestId(
      "settings-zero-deepseek-guard-pill",
    );

    expect(guardPill).toHaveTextContent("Zero-DeepSeek Guard · $0.00 Cloud");
    expect(probeCard).toHaveTextContent("Server: ollama · qwen3.5:9b");
    expect(probeCard).toHaveTextContent("Ollama live · 2 local models");
    expect(probeCard).not.toHaveTextContent("DeepSeek disabled");
  });

  it("10. renders ShieldCheck SVG only (zero literal checkmarks) with crisp solid emerald Light/Dark editorial classes", async () => {
    mockRuntime(makeRuntime({ reachable: true, deepseek_disabled: true }));

    renderSettingsPage();

    const guardPill = await screen.findByTestId(
      "settings-zero-deepseek-guard-pill",
    );

    expect(guardPill.tagName).toBe("SPAN");
    expect(guardPill.querySelectorAll("svg")).toHaveLength(1);
    expect(guardPill.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(guardPill.textContent).not.toContain("\u2713");
    expect(guardPill.textContent).not.toContain("\u2714");

    for (const cls of SOLID_GUARD_EMERALD_CLASSES) {
      expect(guardPill).toHaveClass(cls);
    }
    expect(guardPill).toHaveClass("max-w-full", "min-w-0", "rounded-full");
    expect(guardPill.querySelector(".truncate")).toHaveTextContent(
      "Zero-DeepSeek Guard · $0.00 Cloud",
    );
  });

  it("11. renders settings-zero-deepseek-guard-pill when deepseek_disabled is true and Ollama is offline alongside offline recovery banner", async () => {
    mockRuntime(
      makeRuntime({
        reachable: false,
        deepseek_disabled: true,
        server_provider: "ollama",
        server_model: "qwen3.5:9b",
        models: [],
        recommended_model: null,
      }),
    );

    renderSettingsPage();

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    const guardPill = await within(probeCard).findByTestId(
      "settings-zero-deepseek-guard-pill",
    );

    expect(guardPill).toHaveTextContent("Zero-DeepSeek Guard · $0.00 Cloud");
    expect(probeCard).toHaveTextContent("Ollama offline");
    expect(
      within(probeCard).getByTestId("settings-ollama-guidance-banner"),
    ).toHaveAttribute("data-guidance-mode", "offline");
    expect(
      within(probeCard).getByTestId("settings-copy-ollama-cmd-btn"),
    ).toHaveTextContent("Copy Command");
  });

  it("12. renders settings-zero-deepseek-guard-pill when deepseek_disabled is true and Ollama is reachable with 0 installed models", async () => {
    mockRuntime(
      makeRuntime({
        reachable: true,
        deepseek_disabled: true,
        models: [],
        recommended_model: null,
      }),
    );

    renderSettingsPage();

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    const guardPill = await within(probeCard).findByTestId(
      "settings-zero-deepseek-guard-pill",
    );

    expect(guardPill).toHaveTextContent("Zero-DeepSeek Guard · $0.00 Cloud");
    expect(probeCard).toHaveTextContent("Ollama live · 0 local models");
    expect(
      within(probeCard).getByTestId("settings-ollama-guidance-banner"),
    ).toHaveAttribute("data-guidance-mode", "no-models");
    expect(
      within(probeCard).getByTestId("settings-copy-ollama-cmd-btn"),
    ).toHaveTextContent("Copy Command");
  });

  it("13. omits settings-zero-deepseek-guard-pill cleanly when deepseek_disabled is false (both Ollama reachable and offline)", async () => {
    // Reachable + guard off
    mockRuntime(makeRuntime({ reachable: true, deepseek_disabled: false }));
    const first = renderSettingsPage();
    await screen.findByTestId("settings-ollama-model-qwen3.5:9b");
    expect(
      screen.queryByTestId("settings-zero-deepseek-guard-pill"),
    ).toBeNull();
    first.unmount();

    // Offline + guard off
    mockRuntime(
      makeRuntime({
        reachable: false,
        deepseek_disabled: false,
        models: [],
      }),
    );
    renderSettingsPage();
    await screen.findByTestId("settings-ollama-guidance-banner");
    expect(
      screen.queryByTestId("settings-zero-deepseek-guard-pill"),
    ).toBeNull();
  });

  it("14. omits settings-zero-deepseek-guard-pill when deepseek_disabled is omitted, while probe is pending, or when probe rejects", async () => {
    // Omitted (undefined)
    mockRuntime(
      makeRuntime({ reachable: true, deepseek_disabled: undefined }),
    );
    const first = renderSettingsPage();
    await screen.findByTestId("settings-ollama-model-qwen3.5:9b");
    expect(
      screen.queryByTestId("settings-zero-deepseek-guard-pill"),
    ).toBeNull();
    first.unmount();

    // Pending probe
    let resolvePending!: (val: LocalLlmRuntimeSnapshot) => void;
    const pendingPromise = new Promise<LocalLlmRuntimeSnapshot>((resolve) => {
      resolvePending = resolve;
    });
    vi.mocked(api.fetchLocalLlmRuntime).mockImplementationOnce(
      () => pendingPromise,
    );
    const second = renderSettingsPage();
    expect(screen.getByText(/Probing local Ollama runtime/i)).toBeInTheDocument();
    expect(
      screen.queryByTestId("settings-zero-deepseek-guard-pill"),
    ).toBeNull();
    await act(async () => {
      resolvePending(makeRuntime({ deepseek_disabled: true }) as LocalLlmRuntimeSnapshot);
      await pendingPromise;
    });
    expect(
      await screen.findByTestId("settings-zero-deepseek-guard-pill"),
    ).toBeInTheDocument();
    second.unmount();

    // Rejected probe
    vi.mocked(api.fetchLocalLlmRuntime).mockRejectedValueOnce(
      new Error("Probe unavailable"),
    );
    renderSettingsPage();
    await waitFor(() => {
      expect(
        screen.getByText(/Local Ollama not detected on this host/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByTestId("settings-zero-deepseek-guard-pill"),
    ).toBeNull();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — COEXISTENCE, REFRESH REACTIVITY & 13-LAYER DOM AUDIT (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — Coexistence, Refresh Reactivity, Mobile Safety & 13-Layer DOM Audit (6 tests)", () => {
  it("15. coexists cleanly with Use Recommended -> Active Recommended workflow and detected qwen3.5:9b chip", async () => {
    mockRuntime(
      makeRuntime({
        reachable: true,
        deepseek_disabled: true,
        recommended_model: "qwen3.5:9b",
      }),
    );

    renderSettingsPage();

    const guardPill = await screen.findByTestId(
      "settings-zero-deepseek-guard-pill",
    );
    const recBtn = screen.getByTestId("settings-use-recommended-ollama-btn");
    expect(recBtn).toHaveTextContent("Use Recommended (qwen3.5:9b)");

    fireEvent.click(recBtn);

    expect(
      screen.getByTestId("settings-recommended-active-badge"),
    ).toHaveTextContent("Active Recommended");
    expect(
      screen.getByTestId("settings-ollama-model-qwen3.5:9b"),
    ).toHaveAttribute("data-active", "true");
    expect(guardPill).toBeInTheDocument();
    expect(guardPill).toHaveTextContent("Zero-DeepSeek Guard · $0.00 Cloud");
  });

  it("16. coexists cleanly with Copy Command (ollama serve) and Copy Local .env (DISABLE_DEEPSEEK=1) clipboard actions", async () => {
    mockRuntime(
      makeRuntime({
        reachable: false,
        deepseek_disabled: true,
        models: [],
        recommended_model: null,
      }),
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      renderSettingsPage();

      const guardPill = await screen.findByTestId(
        "settings-zero-deepseek-guard-pill",
      );
      const copyCmdBtn = screen.getByTestId("settings-copy-ollama-cmd-btn");
      const copyEnvBtn = screen.getByTestId("settings-copy-ollama-env-btn");

      await act(async () => {
        fireEvent.click(copyCmdBtn);
      });
      expect(writeTextMock).toHaveBeenLastCalledWith("ollama serve");
      expect(copyCmdBtn).toHaveTextContent("Copied");

      await act(async () => {
        fireEvent.click(copyEnvBtn);
      });
      const envSnippet = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(envSnippet).toContain("DISABLE_DEEPSEEK=1");
      expect(envSnippet).toContain("REASONING_MODEL=qwen3.5:9b");

      expect(guardPill).toBeInTheDocument();
      expect(guardPill).toHaveTextContent("Zero-DeepSeek Guard · $0.00 Cloud");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("17. coexists cleanly with Copy Desk Diagnostics (.md) redacting API keys and restores guard pill across tab round-trip", async () => {
    mockRuntime(
      makeRuntime({
        reachable: true,
        deepseek_disabled: true,
        recommended_model: "qwen3.5:9b",
      }),
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const secretKey = "sk-guard-248a-secret-never-export";
      renderSettingsPage();

      expect(
        await screen.findByTestId("settings-zero-deepseek-guard-pill"),
      ).toBeInTheDocument();

      fireEvent.change(screen.getByPlaceholderText("sk-..."), {
        target: { value: secretKey },
      });

      fireEvent.click(screen.getByTestId("settings-tab-workspace"));
      expect(
        screen.queryByTestId("settings-zero-deepseek-guard-pill"),
      ).toBeNull();

      await act(async () => {
        fireEvent.click(screen.getByTestId("settings-copy-diagnostics-btn"));
      });
      const md = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("- **Recommended Local Model:** qwen3.5:9b");
      expect(md).toContain("Configured (redacted · browser-local only)");
      expect(md).not.toContain(secretKey);

      fireEvent.click(screen.getByTestId("settings-tab-engine"));
      expect(
        screen.getByTestId("settings-zero-deepseek-guard-pill"),
      ).toHaveTextContent("Zero-DeepSeek Guard · $0.00 Cloud");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("18. reacts dynamically on Refresh probe when deepseek_disabled flips false -> true -> false", async () => {
    vi.mocked(api.fetchLocalLlmRuntime)
      .mockResolvedValueOnce(
        makeRuntime({ deepseek_disabled: false }) as LocalLlmRuntimeSnapshot,
      )
      .mockResolvedValueOnce(
        makeRuntime({ deepseek_disabled: true }) as LocalLlmRuntimeSnapshot,
      )
      .mockResolvedValueOnce(
        makeRuntime({ deepseek_disabled: false }) as LocalLlmRuntimeSnapshot,
      );

    renderSettingsPage();
    await screen.findByTestId("settings-ollama-model-qwen3.5:9b");
    expect(
      screen.queryByTestId("settings-zero-deepseek-guard-pill"),
    ).toBeNull();

    const refreshBtn = screen.getByRole("button", { name: /refresh probe/i });
    fireEvent.click(refreshBtn);
    expect(
      await screen.findByTestId("settings-zero-deepseek-guard-pill"),
    ).toHaveTextContent("Zero-DeepSeek Guard · $0.00 Cloud");

    fireEvent.click(refreshBtn);
    await waitFor(() => {
      expect(
        screen.queryByTestId("settings-zero-deepseek-guard-pill"),
      ).toBeNull();
    });
  });

  it("19. enforces mobile 390x844 zero-overflow wrap safety on the runtime status row and guard pill", async () => {
    mockRuntime(
      makeRuntime({
        reachable: true,
        deepseek_disabled: true,
        server_model: "qwen3.5:9b-instruct-q4_K_M-extra-long-runtime-label",
      }),
    );

    renderSettingsPage();

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    const guardPill = await within(probeCard).findByTestId(
      "settings-zero-deepseek-guard-pill",
    );

    expect(probeCard).toHaveClass("min-w-0", "max-w-full", "overflow-hidden");
    const pillRow = guardPill.parentElement as HTMLElement;
    expect(pillRow).toHaveClass("flex", "min-w-0", "flex-wrap");
    expect(guardPill).toHaveClass("max-w-full", "min-w-0");
    expect(guardPill.querySelector("svg")).toHaveClass("shrink-0");
    expect(guardPill.querySelector(".truncate")).not.toBeNull();
  });

  it("20. passes full 13-Layer CI Fortress rendered DOM audit across Reachable+Guard, Offline+Guard, Zero-Models+Guard, Guard-Off, and Workspace tab", async () => {
    // State A: Reachable + Guard ON + Workspace tab
    mockRuntime(makeRuntime({ reachable: true, deepseek_disabled: true }));
    const first = renderSettingsPage();
    await screen.findByTestId("settings-zero-deepseek-guard-pill");
    assertThirteenLayerDomHygiene(first.container);
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    assertThirteenLayerDomHygiene(first.container);
    first.unmount();

    // State B: Offline + Guard ON
    mockRuntime(
      makeRuntime({ reachable: false, deepseek_disabled: true, models: [] }),
    );
    const second = renderSettingsPage();
    await screen.findByTestId("settings-zero-deepseek-guard-pill");
    assertThirteenLayerDomHygiene(second.container);
    second.unmount();

    // State C: Reachable 0 models + Guard ON
    mockRuntime(
      makeRuntime({ reachable: true, deepseek_disabled: true, models: [] }),
    );
    const third = renderSettingsPage();
    await screen.findByTestId("settings-zero-deepseek-guard-pill");
    assertThirteenLayerDomHygiene(third.container);
    third.unmount();

    // State D: Reachable + Guard OFF
    mockRuntime(makeRuntime({ reachable: true, deepseek_disabled: false }));
    const fourth = renderSettingsPage();
    await screen.findByTestId("settings-ollama-model-qwen3.5:9b");
    assertThirteenLayerDomHygiene(fourth.container);
  });
});
