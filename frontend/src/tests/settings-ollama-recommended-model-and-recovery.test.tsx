/**
 * Cycle 241 — Track 241C (353rd Vitest Suite, EXACTLY 20 tests):
 * Smart Local Ollama Auto-Recommend (`Use Recommended (<model>)` / `Active Recommended`)
 * & Actionable Offline / Zero-Model Recovery Banner (`settings-ollama-guidance-banner`
 * + `Copy Command`) + Desk Diagnostics Recommended Model on `/settings`
 * (`frontend/src/app/settings/page.tsx`).
 *
 * - Block 1 — Static 13-Layer CI Fortress, Next.js 16 Export & Hygiene (4 tests):
 *   1. Strict Next.js 16 default-only export (runtime + static) & 0 `setState` in `useEffect`.
 *   2. 13-Layer CI Fortress static scan (Layers 1–12): 0 `.al-glass`, 0 `backdrop-blur`,
 *      0 `color-mix(`, 0 non-scrim `/NN` modifiers (standard, semantic, OR bracketed).
 *   3. Layer 13 static zero-raw-alpha color scan: 0 `rgba(`, 0 `hsla(`, 0 `#RRGGBBAA`/`#RGBA`,
 *      0 slash-alpha (`rgb(... /`, `hsl(... /`, `oklch(... /`) with non-vacuous fixtures.
 *   4. Privacy & editorial craft check across `settings/page.tsx` & this suite: 0 private
 *      host paths/handles, 0 duplicate checkmarks, solid Light/Dark editorial classes.
 *
 * - Block 2 — Smart Local Ollama Auto-Recommend (6 tests):
 *   5. Displays backend `recommended_model` in 1-click brushed-gold `Use Recommended (<model>)`
 *      pill (`settings-use-recommended-ollama-btn`) and hides recovery guidance banner.
 *   6. Clicking `Use Recommended (<model>)` applies Ollama provider + model, plays `"tick"`,
 *      syncs form inputs & preset, clears stale cloud hint, and switches to solid emerald
 *      `Active Recommended` badge (`settings-recommended-active-badge`).
 *   7. Renders `Active Recommended` badge immediately on mount & after Save when credentials
 *      already target `recommended_model` on `localhost:11434` or `127.0.0.1:11434`.
 *   8. Reverts `Active Recommended` back to `Use Recommended (<model>)` when selecting a
 *      different local chip or cloud preset, and updates cost estimator to `$0.00 · Local`.
 *   9. Computes client-side fallback when backend omits `recommended_model`: prefers
 *      `server_model` if installed in `models[]`.
 *  10. Computes client-side fallback when `server_model` is not installed: picks `models[0].name`
 *      and applies cleanly on 1-click.
 *
 * - Block 3 — Actionable Offline & Zero-Model Recovery Banner + Copy Command (5 tests):
 *  11. Renders solid rose `settings-ollama-guidance-banner` (`offline`) with backend
 *      `ollama_hint` when Ollama is unreachable and hides recommended model controls.
 *  12. Renders crisp offline fallback hint when `ollama_hint` is omitted, copies `"ollama serve"`
 *      with `"tick"` audio, 2s solid emerald `Copied` feedback, revert, & unmount cleanup.
 *  13. Renders solid amber `settings-ollama-guidance-banner` (`no-models`) with backend
 *      `ollama_hint` and crisp fallback when Ollama is reachable with 0 installed models.
 *  14. Copies `"ollama pull qwen3.5:9b"` in reachable-with-0-models mode with `"tick"` audio,
 *      2s solid emerald `Copied` feedback, and clean revert to `Copy Command`.
 *  15. Falls back safely to focused-textarea `document.execCommand("copy")` when
 *      `navigator.clipboard.writeText` rejects on `settings-copy-ollama-cmd-btn`.
 *
 * - Block 4 — Desk Diagnostics Markdown, Mobile 390x844 & 13-Layer DOM Audit (5 tests):
 *  16. Includes `Recommended Local Model` (backend & client fallback) in `Copy Desk Diagnostics
 *      (.md)` while strictly redacting saved and unsaved cloud API keys.
 *  17. Reports `Recommended Local Model: None detected` in `Copy Desk Diagnostics (.md)` when
 *      Ollama is offline, reachable with 0 models, or unprobed.
 *  18. Handles pending probe and missing/rejected `fetchLocalLlmRuntime` cleanly without
 *      premature guidance banners or React warnings.
 *  19. Enforces mobile 390x844 overflow safety (`min-w-0 max-w-full flex-wrap`, `truncate`/
 *      `break-words`) and `al-print-hide print:hidden` on interactive recommendation/copy pills.
 *  20. Full 13-Layer rendered DOM audit across all 4 states + Workspace tab: 0 nested
 *      interactives, 0 duplicate IDs, 0 glass/blur/color-mix/non-scrim `/NN`/raw-alpha tokens.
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

// ── Types & Fixture Builders ─────────────────────────────────────────────────

type LocalRuntimeWithGuidance = LocalLlmRuntimeSnapshot & {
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
    latency_ms: 34,
    category: null,
    label: "Engine Ready",
    hint: "",
    ...overrides,
  };
}

function makeRuntime(
  overrides: Partial<LocalRuntimeWithGuidance> = {},
): LocalRuntimeWithGuidance {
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

// ── 13-Layer CI Fortress Static & DOM Scanners ───────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const SETTINGS_PAGE_PATH = path.join(SRC_ROOT, "app", "settings", "page.tsx");
const SELF_SUITE_PATH = path.join(
  SRC_ROOT,
  "tests",
  "settings-ollama-recommended-model-and-recovery.test.tsx",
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
const HEX_ALPHA_8_RE = /#[0-9a-fA-F]{8}\b/;
const HEX_ALPHA_4_RE = /#[0-9a-fA-F]{4}\b/;
const SLASH_ALPHA_COLOR_RE = /\b(?:rgb|hsl|oklch)\s*\([^)]*\//i;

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

  vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValue(makeRuntime());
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
// BLOCK 1 — STATIC 13-LAYER CI FORTRESS, NEXT.JS 16 EXPORT & HYGIENE (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — 13-Layer CI Fortress, Next.js 16 Export & Hygiene (4 tests)", () => {
  it("1. enforces strict Next.js 16 default-only export (runtime + static) and 0 setState inside useEffect", async () => {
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

  it("2. enforces Layers 1–12 static fortress on settings/page.tsx (0 .al-glass, 0 backdrop-blur, 0 color-mix, 0 non-scrim /NN)", () => {
    // Non-vacuous positive & negative proofs
    const glassSample = ["al", "glass"].join("-");
    const blurSample = `${["backdrop", "blur"].join("-")}-md`;
    const mixSample = `${["color", "mix"].join("-")}(in srgb, red 10%, white)`;
    expect(AL_GLASS_RE.test(glassSample)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(blurSample)).toBe(true);
    expect(COLOR_MIX_RE.test(mixSample)).toBe(true);
    expect(
      findNonScrimAlphaTokens(
        "bg-emerald-500/15 border-[var(--al-gold)]/50 bg-[#0f172a]/80 bg-muted/40",
      ),
    ).toEqual([
      "bg-emerald-500/15",
      "border-[var(--al-gold)]/50",
      "bg-[#0f172a]/80",
      "bg-muted/40",
    ]);
    expect(findNonScrimAlphaTokens("bg-[#fef9eb] dark:bg-[#241d0c]")).toEqual(
      [],
    );

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripCommentsPreserveLines(raw);

    expect(raw).not.toMatch(AL_GLASS_RE);
    expect(code).not.toMatch(AL_GLASS_RE);
    expect(raw).not.toMatch(BACKDROP_BLUR_RE);
    expect(raw).not.toMatch(COLOR_MIX_RE);
    expect(code).not.toMatch(COLOR_MIX_RE);
    expect(findNonScrimAlphaTokens(code)).toEqual([]);
  });

  it("3. enforces Layer 13 static zero-raw-alpha color fortress on settings/page.tsx (0 rgba/hsla/#RRGGBBAA/#RGBA/slash-alpha)", () => {
    // Non-vacuous positive & negative fixtures
    expect(RGBA_FUNC_RE.test("rgba(15, 23, 42, 0.5)")).toBe(true);
    expect(HSLA_FUNC_RE.test("hsla(210, 40%, 96%, 0.4)")).toBe(true);
    expect(HEX_ALPHA_8_RE.test("#0f172a80")).toBe(true);
    expect(HEX_ALPHA_4_RE.test("#fff8")).toBe(true);
    expect(SLASH_ALPHA_COLOR_RE.test("rgb(15 23 42 / 0.5)")).toBe(true);
    expect(SLASH_ALPHA_COLOR_RE.test("hsl(45 93% 47% / 20%)")).toBe(true);
    expect(SLASH_ALPHA_COLOR_RE.test("oklch(0.7 0.1 80 / 0.25)")).toBe(true);
    expect(HEX_ALPHA_8_RE.test("#0f172a")).toBe(false);
    expect(HEX_ALPHA_4_RE.test("#fff")).toBe(false);

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripCommentsPreserveLines(raw);

    expect(code).not.toMatch(RGBA_FUNC_RE);
    expect(code).not.toMatch(HSLA_FUNC_RE);
    expect(code).not.toMatch(HEX_ALPHA_8_RE);
    expect(code).not.toMatch(HEX_ALPHA_4_RE);
    expect(code).not.toMatch(SLASH_ALPHA_COLOR_RE);
  });

  it("4. enforces privacy safety, zero duplicate checkmarks, and solid editorial tokens across settings/page.tsx and this 353rd suite", () => {
    const settingsRaw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const settingsCode = stripCommentsPreserveLines(settingsRaw);

    for (const token of [
      "settings-use-recommended-ollama-btn",
      "settings-recommended-active-badge",
      "settings-ollama-guidance-banner",
      "settings-copy-ollama-cmd-btn",
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
    ]) {
      expect(settingsCode).toContain(token);
    }

    expect(settingsCode).not.toMatch(/<Check\b[^>]*\/>\s*<span[^>]*>\s*[✓✔]/);

    for (const filePath of [SETTINGS_PAGE_PATH, SELF_SUITE_PATH]) {
      const raw = fs.readFileSync(filePath, "utf8");
      const base = path.basename(filePath);
      expect(raw, `${base} Win path`).not.toContain(FORBIDDEN_WIN_PATH);
      expect(raw, `${base} Mac path`).not.toContain(FORBIDDEN_MAC_PATH);
      expect(raw, `${base} Home path`).not.toContain(FORBIDDEN_HOME_PATH);
      expect(raw.toLowerCase(), `${base} handle`).not.toContain(FORBIDDEN_HANDLE);
      expect(raw, `${base} double check`).not.toContain(DOUBLE_CHECK);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — SMART LOCAL OLLAMA AUTO-RECOMMEND (6 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — Smart Local Ollama Auto-Recommend (6 tests)", () => {
  it("5. displays backend recommended_model in brushed-gold Use Recommended pill and hides recovery banner when reachable with models", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        server_model: "llama3.2:8b",
        recommended_model: "deepseek-r1:14b",
        models: [
          { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
          { name: "deepseek-r1:14b", size_gb: 9.0, family: "qwen2" },
        ],
      }),
    );

    renderSettingsPage();

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    const recBtn = await within(probeCard).findByTestId(
      "settings-use-recommended-ollama-btn",
    );

    expect(recBtn).toHaveTextContent("Use Recommended (deepseek-r1:14b)");
    expect(recBtn).toHaveClass(
      "border-[var(--al-gold)]",
      "bg-[#fef9eb]",
      "text-[#7c5a00]",
      "dark:bg-[#241d0c]",
      "dark:text-[#f5d57a]",
    );
    expect(
      within(probeCard).queryByTestId("settings-recommended-active-badge"),
    ).toBeNull();
    expect(
      within(probeCard).queryByTestId("settings-ollama-guidance-banner"),
    ).toBeNull();
  });

  it("6. clicking Use Recommended applies Ollama baseUrl + model, plays tick, clears stale cloud hint, and switches to solid emerald Active Recommended badge", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        base_url: "http://127.0.0.1:11434/v1",
        recommended_model: "qwen3.5:9b",
        models: [
          { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
          { name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" },
        ],
      }),
    );

    renderSettingsPage();

    // Start from Gemini preset to ensure stale cloud activation hint clears cleanly
    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    expect(screen.getByText(/Add API key and Save for/i)).toBeInTheDocument();

    const recBtn = await screen.findByTestId(
      "settings-use-recommended-ollama-btn",
    );
    expect(recBtn).toHaveTextContent("Use Recommended (qwen3.5:9b)");

    soundSpy.mockClear();
    fireEvent.click(recBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    // Form inputs & Local Ollama preset sync immediately
    const baseUrlInput = screen.getByPlaceholderText(
      "https://openrouter.ai/api/v1",
    ) as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(
      "e.g. google/gemini-2.5-flash",
    ) as HTMLInputElement;
    expect(baseUrlInput.value).toBe("http://127.0.0.1:11434/v1");
    expect(modelInput.value).toBe("qwen3.5:9b");
    expect(screen.getByTestId("settings-preset-ollama")).toHaveAttribute(
      "data-active",
      "true",
    );
    expect(
      screen.getByTestId("settings-ollama-model-qwen3.5:9b"),
    ).toHaveAttribute("data-active", "true");
    expect(screen.queryByText(/Add API key and Save for/i)).toBeNull();

    // Button flips cleanly to solid emerald Active Recommended badge (Check SVG only, zero literal ✓)
    expect(screen.queryByTestId("settings-use-recommended-ollama-btn")).toBeNull();
    const activeBadge = screen.getByTestId("settings-recommended-active-badge");
    expect(activeBadge).toHaveTextContent("Active Recommended");
    expect(activeBadge.textContent).not.toContain("\u2713");
    expect(activeBadge.querySelector("svg")).not.toBeNull();
    expect(activeBadge).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
  });

  it("7. shows Active Recommended immediately on mount when saved credentials match recommended_model on localhost:11434 or 127.0.0.1:11434, and persists after Save", async () => {
    writeLlmCreds({
      apiKey: "",
      baseUrl: "http://localhost:11434/v1",
      model: "qwen3.5:9b",
    });
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        base_url: "http://127.0.0.1:11434/v1",
        recommended_model: "qwen3.5:9b",
      }),
    );

    const first = renderSettingsPage();
    const badgeOnMount = await screen.findByTestId(
      "settings-recommended-active-badge",
    );
    expect(badgeOnMount).toHaveTextContent("Active Recommended");
    expect(screen.queryByTestId("settings-use-recommended-ollama-btn")).toBeNull();
    first.unmount();

    // Fresh mount from Platform Default -> click Use Recommended -> click Save -> badge remains active
    clearLlmCreds();
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        base_url: "http://127.0.0.1:11434/v1",
        recommended_model: "qwen3.5:9b",
      }),
    );

    renderSettingsPage();
    fireEvent.click(
      await screen.findByTestId("settings-use-recommended-ollama-btn"),
    );
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(readLlmCreds()).toEqual({
      apiKey: "",
      baseUrl: "http://127.0.0.1:11434/v1",
      model: "qwen3.5:9b",
    });
    expect(
      screen.getByTestId("settings-recommended-active-badge"),
    ).toHaveTextContent("Active Recommended");
  });

  it("8. reverts Active Recommended back to Use Recommended when selecting another local chip or cloud preset, and updates cost preview to $0.00 Local", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        recommended_model: "qwen3.5:9b",
        models: [
          { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
          { name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" },
        ],
      }),
    );

    renderSettingsPage();

    fireEvent.click(
      await screen.findByTestId("settings-use-recommended-ollama-btn"),
    );
    expect(
      screen.getByTestId("settings-recommended-active-badge"),
    ).toBeInTheDocument();

    // Switching to another detected local chip brings Use Recommended back
    fireEvent.click(screen.getByTestId("settings-ollama-model-llama3.2:8b"));
    expect(
      screen.queryByTestId("settings-recommended-active-badge"),
    ).toBeNull();
    expect(
      screen.getByTestId("settings-use-recommended-ollama-btn"),
    ).toHaveTextContent("Use Recommended (qwen3.5:9b)");

    // Switching to cloud preset keeps Use Recommended visible; clicking it restores $0.00 Local
    fireEvent.click(screen.getByTestId("settings-preset-openrouter"));
    fireEvent.click(screen.getByTestId("settings-use-recommended-ollama-btn"));
    expect(
      screen.getByTestId("settings-recommended-active-badge"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    expect(screen.getByTestId("live-board-cost-estimate")).toHaveTextContent(
      "$0.00 · Local",
    );
  });

  it("9. computes client-side fallback when recommended_model is omitted or null: prefers server_model when installed", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        server_model: "qwen3.5:9b",
        recommended_model: null,
        models: [
          { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
          { name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" },
        ],
      }),
    );

    renderSettingsPage();

    const recBtn = await screen.findByTestId(
      "settings-use-recommended-ollama-btn",
    );
    expect(recBtn).toHaveTextContent("Use Recommended (qwen3.5:9b)");

    fireEvent.click(recBtn);
    expect(
      (
        screen.getByPlaceholderText(
          "e.g. google/gemini-2.5-flash",
        ) as HTMLInputElement
      ).value,
    ).toBe("qwen3.5:9b");
    expect(
      screen.getByTestId("settings-recommended-active-badge"),
    ).toBeInTheDocument();
  });

  it("10. computes client-side fallback to models[0].name when recommended_model is omitted and server_model is not installed", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        server_provider: "openrouter",
        server_model: "google/gemini-2.5-flash",
        recommended_model: undefined,
        models: [
          { name: "mistral-nemo:12b", size_gb: 7.1, family: "mistral" },
          { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
        ],
      }),
    );

    renderSettingsPage();

    const recBtn = await screen.findByTestId(
      "settings-use-recommended-ollama-btn",
    );
    expect(recBtn).toHaveTextContent("Use Recommended (mistral-nemo:12b)");

    fireEvent.click(recBtn);
    expect(
      (
        screen.getByPlaceholderText(
          "e.g. google/gemini-2.5-flash",
        ) as HTMLInputElement
      ).value,
    ).toBe("mistral-nemo:12b");
    expect(
      screen.getByTestId("settings-recommended-active-badge"),
    ).toBeInTheDocument();
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 3 — ACTIONABLE OFFLINE & ZERO-MODEL RECOVERY BANNER (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 3 — Actionable Offline & Zero-Model Recovery Banner + Copy Command (5 tests)", () => {
  it("11. renders solid rose guidance banner with backend ollama_hint when Ollama is offline and hides recommended controls", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        reachable: false,
        server_provider: "openrouter",
        server_model: "google/gemini-2.5-flash",
        models: [],
        recommended_model: null,
        ollama_hint: "Start Ollama daemon with 'ollama serve' or use a cloud preset.",
      }),
    );

    renderSettingsPage();

    const probeCard = screen.getByTestId("settings-local-ollama-probe");
    const banner = await within(probeCard).findByTestId(
      "settings-ollama-guidance-banner",
    );

    expect(banner).toHaveAttribute("data-guidance-mode", "offline");
    expect(banner).toHaveAttribute("role", "status");
    expect(banner).toHaveTextContent(
      "Start Ollama daemon with 'ollama serve' or use a cloud preset.",
    );
    expect(banner).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
    );

    expect(
      within(probeCard).queryByTestId("settings-use-recommended-ollama-btn"),
    ).toBeNull();
    expect(
      within(probeCard).queryByTestId("settings-recommended-active-badge"),
    ).toBeNull();
  });

  it("12. renders crisp offline fallback hint, copies 'ollama serve' with tick + 2s solid emerald Copied feedback, reverts, and cleans up timer on unmount", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        reachable: false,
        server_provider: "openrouter",
        server_model: "google/gemini-2.5-flash",
        models: [],
      }),
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderSettingsPage();

      const banner = await screen.findByTestId("settings-ollama-guidance-banner");
      expect(banner).toHaveTextContent(
        "Ollama is offline — run 'ollama serve' or select a cloud provider above.",
      );

      const copyBtn = within(banner).getByTestId("settings-copy-ollama-cmd-btn");
      expect(copyBtn).toHaveTextContent("Copy Command");

      vi.useFakeTimers();
      soundSpy.mockClear();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock).toHaveBeenLastCalledWith("ollama serve");

      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn.textContent).not.toContain("\u2713");
      expect(copyBtn.querySelector("svg")).not.toBeNull();
      expect(copyBtn).toHaveClass("bg-emerald-700", "text-white");

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Command");

      // Unmount mid-timer -> zero warnings
      await act(async () => {
        fireEvent.click(copyBtn);
      });
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("13. renders solid amber guidance banner with backend ollama_hint and crisp fallback when Ollama is reachable with 0 installed models", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        reachable: true,
        models: [],
        recommended_model: null,
        ollama_hint: "No local models pulled yet — pull qwen3.5:9b to enable $0 runs.",
      }),
    );

    const first = renderSettingsPage();
    const backendBanner = await screen.findByTestId(
      "settings-ollama-guidance-banner",
    );
    expect(backendBanner).toHaveAttribute("data-guidance-mode", "no-models");
    expect(backendBanner).toHaveTextContent(
      "No local models pulled yet — pull qwen3.5:9b to enable $0 runs.",
    );
    expect(backendBanner).toHaveClass(
      "border-amber-300",
      "bg-amber-50",
      "dark:border-amber-800",
      "dark:bg-[#241d0c]",
    );
    expect(screen.queryByTestId("settings-use-recommended-ollama-btn")).toBeNull();
    first.unmount();

    // Fallback hint when backend omits ollama_hint
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        reachable: true,
        models: [],
        recommended_model: null,
      }),
    );

    renderSettingsPage();
    const fallbackBanner = await screen.findByTestId(
      "settings-ollama-guidance-banner",
    );
    expect(fallbackBanner).toHaveAttribute("data-guidance-mode", "no-models");
    expect(fallbackBanner).toHaveTextContent(
      "Ollama is reachable, but no models are installed yet (run: ollama pull qwen3.5:9b).",
    );
  });

  it("14. clicking Copy Command in reachable-with-0-models state copies 'ollama pull qwen3.5:9b' with tick and 2s solid emerald Copied feedback", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        reachable: true,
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
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    try {
      renderSettingsPage();

      const banner = await screen.findByTestId("settings-ollama-guidance-banner");
      const copyBtn = within(banner).getByTestId("settings-copy-ollama-cmd-btn");
      expect(copyBtn).toHaveTextContent("Copy Command");

      vi.useFakeTimers();
      soundSpy.mockClear();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(soundSpy).toHaveBeenCalledWith("tick");
      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(writeTextMock).toHaveBeenLastCalledWith("ollama pull qwen3.5:9b");
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn).toHaveClass("bg-emerald-700", "text-white");

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Command");
    } finally {
      vi.useRealTimers();
      soundSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("15. falls back safely to document.execCommand('copy') when navigator.clipboard.writeText rejects on Copy Command", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        reachable: false,
        models: [],
      }),
    );

    const writeTextMock = vi
      .fn()
      .mockRejectedValue(new Error("Clipboard permission denied"));
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    try {
      renderSettingsPage();
      const copyBtn = await screen.findByTestId("settings-copy-ollama-cmd-btn");

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeTextMock).toHaveBeenCalledWith("ollama serve");
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      expect(copyBtn).toHaveTextContent("Copied");
      expect(copyBtn).toHaveClass("bg-emerald-700", "text-white");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as { execCommand?: unknown }).execCommand;
      }
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 4 — DESK DIAGNOSTICS, MOBILE 390x844 & 13-LAYER DOM AUDIT (5 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 4 — Desk Diagnostics, Mobile 390x844 & Full 13-Layer DOM Audit (5 tests)", () => {
  it("16. includes Recommended Local Model in Copy Desk Diagnostics (.md) while strictly redacting saved and unsaved API keys", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        server_model: "llama3.2:8b",
        recommended_model: "deepseek-r1:14b",
        models: [
          { name: "llama3.2:8b", size_gb: 4.7, family: "llama" },
          { name: "deepseek-r1:14b", size_gb: 9.0, family: "qwen2" },
        ],
      }),
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      const secretKey = "sk-cycle241-top-secret-key-do-not-leak";
      renderSettingsPage();

      await screen.findByTestId("settings-use-recommended-ollama-btn");

      fireEvent.click(screen.getByTestId("settings-preset-gemini"));
      fireEvent.change(screen.getByPlaceholderText("sk-..."), {
        target: { value: secretKey },
      });
      fireEvent.click(screen.getByRole("button", { name: /^save$/i }));

      fireEvent.click(screen.getByTestId("settings-tab-workspace"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("settings-copy-diagnostics-btn"));
      });

      const markdown = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(markdown).toContain("- **Recommended Local Model:** deepseek-r1:14b");
      expect(markdown).toContain("Configured (redacted · browser-local only)");
      expect(markdown).not.toContain(secretKey);

      // Client-side fallback also populates Recommended Local Model in diagnostics
      cleanup();
      clearLlmCreds();
      vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
        makeRuntime({
          server_model: "qwen3.5:9b",
          recommended_model: undefined,
          models: [{ name: "qwen3.5:9b", size_gb: 6.1, family: "qwen3" }],
        }),
      );

      renderSettingsPage();
      await screen.findByTestId("settings-use-recommended-ollama-btn");
      fireEvent.click(screen.getByTestId("settings-tab-workspace"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("settings-copy-diagnostics-btn"));
      });

      const fallbackMd = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(fallbackMd).toContain("- **Recommended Local Model:** qwen3.5:9b");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("17. reports Recommended Local Model: None detected in Copy Desk Diagnostics (.md) when offline, 0 models, or unprobed", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      // 1. Offline
      vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
        makeRuntime({ reachable: false, models: [], recommended_model: null }),
      );
      const first = renderSettingsPage();
      await screen.findByTestId("settings-ollama-guidance-banner");
      fireEvent.click(screen.getByTestId("settings-tab-workspace"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("settings-copy-diagnostics-btn"));
      });
      expect(String(writeTextMock.mock.calls[0]?.[0] ?? "")).toContain(
        "- **Recommended Local Model:** None detected",
      );
      first.unmount();

      // 2. Reachable with 0 models
      vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
        makeRuntime({ reachable: true, models: [], recommended_model: null }),
      );
      const second = renderSettingsPage();
      await screen.findByTestId("settings-ollama-guidance-banner");
      fireEvent.click(screen.getByTestId("settings-tab-workspace"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("settings-copy-diagnostics-btn"));
      });
      expect(String(writeTextMock.mock.calls[1]?.[0] ?? "")).toContain(
        "- **Recommended Local Model:** None detected",
      );
      second.unmount();

      // 3. Rejected / unprobed
      vi.mocked(api.fetchLocalLlmRuntime).mockRejectedValueOnce(
        new Error("Local probe failed"),
      );
      renderSettingsPage();
      fireEvent.click(screen.getByTestId("settings-tab-workspace"));
      await act(async () => {
        fireEvent.click(screen.getByTestId("settings-copy-diagnostics-btn"));
      });
      expect(String(writeTextMock.mock.calls[2]?.[0] ?? "")).toContain(
        "- **Recommended Local Model:** None detected",
      );
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("18. handles pending probe and rejected fetchLocalLlmRuntime gracefully without premature guidance banners or console errors", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    let resolvePending!: (value: LocalRuntimeWithGuidance) => void;
    const pendingPromise = new Promise<LocalRuntimeWithGuidance>((resolve) => {
      resolvePending = resolve;
    });
    vi.mocked(api.fetchLocalLlmRuntime).mockImplementationOnce(
      () => pendingPromise,
    );

    const first = renderSettingsPage();
    expect(screen.getByText(/Probing local Ollama runtime/i)).toBeInTheDocument();
    expect(screen.queryByTestId("settings-ollama-guidance-banner")).toBeNull();
    expect(screen.queryByTestId("settings-use-recommended-ollama-btn")).toBeNull();

    await act(async () => {
      resolvePending(makeRuntime({ recommended_model: "qwen3.5:9b" }));
      await pendingPromise;
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("settings-use-recommended-ollama-btn"),
      ).toBeInTheDocument();
    });
    first.unmount();

    // Rejected probe falls back calmly without banner crash
    vi.mocked(api.fetchLocalLlmRuntime).mockRejectedValueOnce(
      new Error("Network error"),
    );
    renderSettingsPage();
    await waitFor(() => {
      expect(
        screen.getByText(/Local Ollama not detected on this host/i),
      ).toBeInTheDocument();
    });
    expect(screen.queryByTestId("settings-ollama-guidance-banner")).toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("19. enforces mobile 390x844 overflow safety and print-hidden hygiene on Use Recommended, Active Recommended, guidance banner, and Copy Command", async () => {
    // 1. Recommended ready + active badge
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({
        recommended_model: "qwen3.5:9b-instruct-q4_K_M-extra-long-tag",
        models: [
          {
            name: "qwen3.5:9b-instruct-q4_K_M-extra-long-tag",
            size_gb: 6.1,
            family: "qwen3",
          },
        ],
      }),
    );
    const first = renderSettingsPage();
    const recBtn = await screen.findByTestId(
      "settings-use-recommended-ollama-btn",
    );
    expect(recBtn).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "max-w-full",
      "min-w-0",
    );
    expect(recBtn.querySelector(".truncate")).not.toBeNull();

    fireEvent.click(recBtn);
    const activeBadge = screen.getByTestId("settings-recommended-active-badge");
    expect(activeBadge).toHaveClass("max-w-full", "min-w-0");
    expect(activeBadge.querySelector(".truncate")).not.toBeNull();
    first.unmount();

    // 2. Offline guidance banner + Copy Command pill
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({ reachable: false, models: [] }),
    );
    renderSettingsPage();
    const banner = await screen.findByTestId("settings-ollama-guidance-banner");
    expect(banner).toHaveClass("min-w-0", "max-w-full", "flex-wrap");
    expect(banner.querySelector(".break-words")).not.toBeNull();

    const copyBtn = within(banner).getByTestId("settings-copy-ollama-cmd-btn");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");
  });

  it("20. passes full 13-Layer CI Fortress DOM audit across recommended, active, offline, 0-models, and Workspace states with 0 nested interactives", async () => {
    // State A: Reachable with recommended model -> click Use Recommended -> Active Recommended + Workspace tab
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({ recommended_model: "qwen3.5:9b" }),
    );
    const first = renderSettingsPage();
    const recBtn = await screen.findByTestId(
      "settings-use-recommended-ollama-btn",
    );
    assertThirteenLayerDomHygiene(first.container);

    fireEvent.click(recBtn);
    expect(
      screen.getByTestId("settings-recommended-active-badge"),
    ).toBeInTheDocument();
    assertThirteenLayerDomHygiene(first.container);

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    assertThirteenLayerDomHygiene(first.container);
    first.unmount();

    // State B: Offline recovery guidance banner
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({ reachable: false, models: [] }),
    );
    const second = renderSettingsPage();
    await screen.findByTestId("settings-ollama-guidance-banner");
    assertThirteenLayerDomHygiene(second.container);
    second.unmount();

    // State C: Reachable with 0 models recovery guidance banner
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(
      makeRuntime({ reachable: true, models: [] }),
    );
    const third = renderSettingsPage();
    await screen.findByTestId("settings-ollama-guidance-banner");
    assertThirteenLayerDomHygiene(third.container);
  });
});
