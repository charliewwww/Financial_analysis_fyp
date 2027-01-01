/**
 * Historic Cycle 223 — Track 223C (301st Vitest Suite, EXACTLY 20 tests):
 * 1-Click Live Engine Recovery Hub on `/settings` (`frontend/src/app/settings/page.tsx`):
 *
 * - Block 1 — Static Hygiene & Contract Fortress (4 tests):
 *   1. Strict Next.js 16 default-only export (runtime + static) & 0 `setState` in `useEffect`.
 *   2. 0 `color-mix(` (raw + comment-stripped, non-vacuous), 0 `.al-glass`, 0 `backdrop-blur`.
 *   3. 0 `/10|/15|/20` translucent palette washes, 0 `dark:bg-<color>-950/`, & 0 non-scrim
 *      translucent `bg-<color>/[3-9][05]` (and alpha) surface washes.
 *   4. 0 private host paths/handles, 0 duplicate checkmarks, & verified solid Light/Dark
 *      editorial surface tokens.
 * - Block 2 — Behavioral RTL Coverage (16 tests):
 *   5. `settings-live-engine-pill` crisp solid emerald Ready state (provider + latency vs plain).
 *   6. `settings-live-engine-pill` crisp solid rose Offline state (with hint vs plain).
 *   7. `settings-live-engine-pill` calm solid slate Checking state (pending mount + active probe).
 *   8. `settings-live-probe-btn` calls `fetchPipelineHealth(true)`, plays tick/complete, flips
 *      Offline -> Ready cleanly without page reload.
 *   9. `settings-live-probe-btn` handles rejected probe cleanly without unhandled error.
 *  10. `settings-quick-ollama-btn` visible when Offline on non-Ollama routing (Default & Cloud),
 *      hidden when engine is Ready.
 *  11. `settings-quick-ollama-btn` hidden when Offline and already routing to `localhost:11434`
 *      or `127.0.0.1:11434`.
 *  12. Clicking `settings-quick-ollama-btn` (Ollama offline fallback) writes `http://localhost:11434/v1`
 *      + `qwen2.5:14b`, plays `"complete"`, updates Active Routing banner, & confirms cleanly.
 *  13. Clicking `settings-quick-ollama-btn` (detected local Ollama model) applies detected model
 *      + base URL, confirms cleanly, & cleans up timer safely on unmount.
 *  14. Existing Quick Presets (Gemini, OpenRouter, Local Ollama, Platform Default) & Save/Clear.
 *  15. Existing Verify Configuration readiness checks (missing cloud key vs keyless localhost).
 *  16. Existing Copy Local `.env` (`settings-copy-ollama-env-btn`) solid emerald confirmation.
 *  17. Existing Desk Audio toggle/audition palette & Surface Theme (`Light`/`Dark`) toggles.
 *  18. Graceful degradation under legacy partial `@/lib/api` mock lacking `fetchPipelineHealth`.
 *  19. `al-print-hide print:hidden` on interactive recovery buttons & mobile-safe `min-w-0 max-w-full flex-wrap`.
 *  20. Full DOM audit across offline recovery, post-Ollama recovery, & Workspace tab: 0 nested
 *      interactives, 0 duplicate IDs, 0 `color-mix(`/glass/blur/translucent washes, 0 double checks.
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

// ── Static Scanner Constants & Helpers ───────────────────────────────────────

const SETTINGS_PAGE_PATH = path.resolve(__dirname, "../app/settings/page.tsx");

const COLOR_MIX_RE = /color-mix\s*\(/i;
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const TRANSLUCENT_PALETTE_10_20_RE =
  /(?:bg|border|text|ring|from|to|via)-(?:red|rose|amber|emerald|green|yellow|orange|blue|sky|cyan|indigo|violet|purple|pink|slate|gray|zinc|neutral|stone|teal|fuchsia|lime)-\d{2,3}\/(?:10|15|20)\b/;
const DARK_950_TRANSLUCENT_RE =
  /dark:bg-(?:emerald|rose|red|amber|green)-950\//;
const NON_SCRIM_TRANSLUCENT_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/[3-9][05]\b/;
const NON_SCRIM_ANY_ALPHA_BG_RE =
  /\b(?:dark:|hover:|focus:)?bg-(?:white|slate-\d+|zinc-\d+|amber-\d+|emerald-\d+|rose-\d+|red-\d+|green-\d+)\/\d+\b/;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["✓", "✓"].join("");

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

// ── Test Fixtures & Helpers ──────────────────────────────────────────────────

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

function assertDomHygiene(root: HTMLElement): void {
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
    expect(cls).not.toMatch(COLOR_MIX_RE);
    expect(cls).not.toMatch(AL_GLASS_RE);
    expect(cls).not.toMatch(BACKDROP_BLUR_RE);
    expect(cls).not.toMatch(TRANSLUCENT_PALETTE_10_20_RE);
    expect(cls).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(cls).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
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
// BLOCK 1 — STATIC HYGIENE & CONTRACT FORTRESS (4 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 1 — SettingsPage Static Hygiene & Contract Fortress (4 tests)", () => {
  it("1. enforces strict Next.js 16 default-only export (runtime + static) and 0 setState inside useEffect", async () => {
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

  it("2. enforces 0 color-mix(, 0 .al-glass, and 0 backdrop-blur across settings/page.tsx (with non-vacuity check)", () => {
    const cmToken = ["color", "mix"].join("-");
    expect(COLOR_MIX_RE.test(`background: ${cmToken}(in srgb, red 10%, white)`)).toBe(true);
    expect(AL_GLASS_RE.test(`className="${["al", "glass"].join("-")}"`)).toBe(true);
    expect(BACKDROP_BLUR_RE.test(`className="${["backdrop", "blur"].join("-")}-md"`)).toBe(true);

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripTsxCommentsPreserveLines(raw);

    expect(raw).not.toMatch(COLOR_MIX_RE);
    expect(code).not.toMatch(COLOR_MIX_RE);
    expect(raw).not.toMatch(AL_GLASS_RE);
    expect(code).not.toMatch(AL_GLASS_RE);
    expect(code).not.toMatch(BACKDROP_BLUR_RE);
  });

  it("3. enforces 0 /10|/15|/20 translucent washes, 0 dark:bg-*-950/, and 0 non-scrim translucent bg-*/[3-9][05] surfaces", () => {
    expect(TRANSLUCENT_PALETTE_10_20_RE.test("bg-emerald-500/15")).toBe(true);
    expect(DARK_950_TRANSLUCENT_RE.test("dark:bg-rose-950/60")).toBe(true);
    expect(NON_SCRIM_TRANSLUCENT_BG_RE.test("bg-slate-900/75")).toBe(true);

    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripTsxCommentsPreserveLines(raw);

    expect(code).not.toMatch(TRANSLUCENT_PALETTE_10_20_RE);
    expect(code).not.toMatch(DARK_950_TRANSLUCENT_RE);
    expect(code).not.toMatch(NON_SCRIM_TRANSLUCENT_BG_RE);
    expect(code).not.toMatch(NON_SCRIM_ANY_ALPHA_BG_RE);
  });

  it("4. enforces 0 private host paths/handles, 0 double checkmarks, and solid Light/Dark semantic tokens", () => {
    const raw = fs.readFileSync(SETTINGS_PAGE_PATH, "utf8");
    const code = stripTsxCommentsPreserveLines(raw);

    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
    expect(raw).not.toContain(DOUBLE_CHECK);
    expect(code).not.toMatch(/<Check\b[^>]*\/>\s*<span[^>]*>\s*[✓✔]/);

    for (const token of [
      "border-emerald-300",
      "bg-emerald-50",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "border-rose-300",
      "bg-rose-50",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
      "bg-[#fef9eb]",
      "dark:bg-[#241d0c]",
      "bg-slate-100",
      "dark:bg-[#1e293b]",
    ]) {
      expect(code).toContain(token);
    }
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// BLOCK 2 — BEHAVIORAL RTL: 1-CLICK LIVE ENGINE RECOVERY HUB (16 tests)
// ═════════════════════════════════════════════════════════════════════════════

describe("Block 2 — SettingsPage 1-Click Live Engine Recovery Hub & Existing Controls (16 tests)", () => {
  it("5. renders settings-live-engine-pill as solid emerald Ready (provider + latency ms, and plain Engine Ready fallback)", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: true,
        provider: "openrouter",
        model: "google/gemini-2.5-flash",
        latency_ms: 37.6,
      }),
    );

    const first = renderSettingsPage();
    const pill = screen.getByTestId("settings-live-engine-pill");

    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "ready");
    });

    expect(pill).toHaveTextContent("Engine Ready · openrouter · 38ms");
    expect(pill).toHaveClass(
      "border-emerald-300",
      "bg-emerald-50",
      "text-emerald-800",
      "dark:border-emerald-800",
      "dark:bg-[#0d241b]",
      "dark:text-emerald-300",
    );
    first.unmount();

    // Plain fallback when provider is empty and latency_ms is 0
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: true,
        provider: "",
        model: "",
        latency_ms: 0,
      }),
    );

    renderSettingsPage();
    const plainPill = screen.getByTestId("settings-live-engine-pill");
    await waitFor(() => {
      expect(plainPill).toHaveAttribute("data-status", "ready");
    });
    expect(plainPill).toHaveTextContent("Engine Ready");
    expect(plainPill.textContent?.trim()).toBe("Engine Ready");
  });

  it("6. renders settings-live-engine-pill as solid rose Offline with concise hint (and plain Engine Offline when hint is empty)", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: false,
        provider: "openrouter",
        model: "",
        latency_ms: 0,
        category: "auth_error",
        label: "Engine Offline",
        hint: "Invalid OpenRouter API key.",
      }),
    );

    const first = renderSettingsPage();
    const pill = screen.getByTestId("settings-live-engine-pill");

    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "offline");
    });

    expect(pill).toHaveTextContent("Engine Offline · Invalid OpenRouter API key.");
    expect(pill).toHaveClass(
      "border-rose-300",
      "bg-rose-50",
      "text-rose-800",
      "dark:border-rose-800",
      "dark:bg-[#2a1219]",
      "dark:text-rose-300",
    );
    first.unmount();

    // Plain Engine Offline when hint is blank
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({
        ok: false,
        hint: "",
      }),
    );

    renderSettingsPage();
    const plainOffline = screen.getByTestId("settings-live-engine-pill");
    await waitFor(() => {
      expect(plainOffline).toHaveAttribute("data-status", "offline");
    });
    expect(plainOffline.textContent?.trim()).toBe("Engine Offline");
  });

  it("7. renders calm solid slate Checking engine… pill while initial probe is pending and while live probe button is running", async () => {
    let resolveInitial!: (value: PipelineHealthResponse) => void;
    const initialPromise = new Promise<PipelineHealthResponse>((resolve) => {
      resolveInitial = resolve;
    });

    let resolveManual!: (value: PipelineHealthResponse) => void;
    const manualPromise = new Promise<PipelineHealthResponse>((resolve) => {
      resolveManual = resolve;
    });

    vi.mocked(api.fetchPipelineHealth)
      .mockImplementationOnce(() => initialPromise)
      .mockImplementationOnce(() => manualPromise);

    renderSettingsPage();

    const pill = screen.getByTestId("settings-live-engine-pill");
    expect(pill).toHaveAttribute("data-status", "checking");
    expect(pill).toHaveTextContent("Checking engine…");
    expect(pill).toHaveClass(
      "border-slate-300",
      "bg-slate-100",
      "text-slate-700",
      "dark:border-slate-700",
      "dark:bg-[#1e293b]",
      "dark:text-slate-200",
    );

    await act(async () => {
      resolveInitial(makeHealth({ ok: true, provider: "ollama", latency_ms: 25 }));
      await initialPromise;
    });

    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "ready");
    });

    const probeBtn = screen.getByTestId("settings-live-probe-btn");
    expect(probeBtn).toHaveTextContent("Test Live Engine");

    fireEvent.click(probeBtn);
    expect(probeBtn).toBeDisabled();
    expect(probeBtn).toHaveAttribute("aria-busy", "true");
    expect(probeBtn).toHaveTextContent("Testing…");
    expect(pill).toHaveAttribute("data-status", "checking");
    expect(pill).toHaveTextContent("Checking engine…");

    await act(async () => {
      resolveManual(makeHealth({ ok: true, provider: "ollama", latency_ms: 19 }));
      await manualPromise;
    });

    await waitFor(() => {
      expect(probeBtn).not.toBeDisabled();
      expect(probeBtn).toHaveTextContent("Test Live Engine");
      expect(pill).toHaveAttribute("data-status", "ready");
      expect(pill).toHaveTextContent("Engine Ready · ollama · 19ms");
    });
  });

  it("8. clicking settings-live-probe-btn triggers fetchPipelineHealth(true), plays tick then complete, and transitions Offline -> Ready without reload", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(
        makeHealth({
          ok: false,
          provider: "ollama",
          hint: "Ollama daemon stopped.",
        }),
      )
      .mockResolvedValueOnce(
        makeHealth({
          ok: true,
          provider: "ollama",
          model: "qwen3.5:9b",
          latency_ms: 28,
        }),
      );

    renderSettingsPage();

    const pill = screen.getByTestId("settings-live-engine-pill");
    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "offline");
      expect(pill).toHaveTextContent("Engine Offline · Ollama daemon stopped.");
    });

    const probeBtn = screen.getByTestId("settings-live-probe-btn");
    soundSpy.mockClear();

    await act(async () => {
      fireEvent.click(probeBtn);
    });

    expect(api.fetchPipelineHealth).toHaveBeenLastCalledWith(true);

    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "ready");
      expect(pill).toHaveTextContent("Engine Ready · ollama · 28ms");
    });

    expect(soundSpy).toHaveBeenNthCalledWith(1, "tick");
    expect(soundSpy).toHaveBeenNthCalledWith(2, "complete");
    expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();
  });

  it("9. clicking settings-live-probe-btn handles rejected probe cleanly without unhandled error or complete chime", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    vi.mocked(api.fetchPipelineHealth)
      .mockResolvedValueOnce(makeHealth({ ok: true, provider: "openrouter", latency_ms: 48 }))
      .mockRejectedValueOnce(new Error("ECONNREFUSED 127.0.0.1:8000"));

    renderSettingsPage();

    const pill = screen.getByTestId("settings-live-engine-pill");
    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "ready");
    });

    const probeBtn = screen.getByTestId("settings-live-probe-btn");
    soundSpy.mockClear();

    await act(async () => {
      fireEvent.click(probeBtn);
    });

    await waitFor(() => {
      expect(pill).toHaveAttribute("data-status", "offline");
      expect(pill).toHaveTextContent("Engine Offline · ECONNREFUSED 127.0.0.1:8000");
      expect(probeBtn).not.toBeDisabled();
      expect(probeBtn).toHaveTextContent("Test Live Engine");
    });

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(screen.getByTestId("settings-quick-ollama-btn")).toBeInTheDocument();
  });

  it("10. shows settings-quick-ollama-btn when engine is Offline on Platform Default or cloud routing, and hides it when engine is Ready", async () => {
    // 1. Offline + Platform Default -> visible
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "No cloud key configured." }),
    );
    const first = renderSettingsPage();
    const quickBtnDefault = await screen.findByTestId("settings-quick-ollama-btn");
    expect(quickBtnDefault).toHaveTextContent("Use Local Ollama ($0)");
    first.unmount();

    // 2. Offline + cloud OpenRouter creds -> visible
    writeLlmCreds({
      apiKey: "sk-or-test-key",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "google/gemini-2.5-flash",
    });
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Upstream 401 unauthorized." }),
    );
    const second = renderSettingsPage();
    const quickBtnCloud = await screen.findByTestId("settings-quick-ollama-btn");
    expect(quickBtnCloud).toHaveTextContent("Use Local Ollama ($0)");
    second.unmount();

    // 3. Ready + cloud routing -> hidden
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: true, provider: "openrouter", latency_ms: 40 }),
    );
    renderSettingsPage();
    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toHaveAttribute(
        "data-status",
        "ready",
      );
    });
    expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();
  });

  it("11. hides settings-quick-ollama-btn when engine is Offline but routing already targets localhost:11434 or 127.0.0.1:11434", async () => {
    // Case A: localhost:11434
    writeLlmCreds({
      apiKey: "",
      baseUrl: "http://localhost:11434/v1",
      model: "qwen2.5:14b",
    });
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Start Ollama on localhost:11434." }),
    );

    const first = renderSettingsPage();
    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toHaveAttribute(
        "data-status",
        "offline",
      );
    });
    expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();
    first.unmount();

    // Case B: 127.0.0.1:11434
    writeLlmCreds({
      apiKey: "",
      baseUrl: "http://127.0.0.1:11434/v1",
      model: "qwen3.5:9b",
    });
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Start Ollama on 127.0.0.1:11434." }),
    );

    renderSettingsPage();
    await waitFor(() => {
      expect(screen.getByTestId("settings-live-engine-pill")).toHaveAttribute(
        "data-status",
        "offline",
      );
    });
    expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();
  });

  it("12. clicking settings-quick-ollama-btn writes fallback Local Ollama creds, plays complete, updates Active Routing banner, and confirms cleanly", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    writeLlmCreds({
      apiKey: "sk-stale-cloud-key",
      baseUrl: "https://openrouter.ai/api/v1",
      model: "google/gemini-2.5-flash",
    });
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(makeOfflineRuntime());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Quota exceeded on OpenRouter." }),
    );

    renderSettingsPage();

    const quickBtn = await screen.findByTestId("settings-quick-ollama-btn");
    soundSpy.mockClear();

    fireEvent.click(quickBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("complete");

    expect(readLlmCreds()).toEqual({
      apiKey: "",
      baseUrl: "http://localhost:11434/v1",
      model: "qwen2.5:14b",
    });

    // Quick button hides immediately because active routing now targets localhost:11434
    expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();

    // Instant solid emerald confirmation badge with Check icon only (zero literal "✓")
    const confirmed = screen.getByTestId("settings-quick-ollama-confirmed");
    expect(confirmed).toHaveTextContent("Local Ollama active · qwen2.5:14b");
    expect(confirmed.textContent).not.toContain("✓");
    expect(confirmed.querySelector("svg")).not.toBeNull();

    // Active Routing Status banner immediately reflects new localhost:11434 + qwen2.5:14b
    const routingBanner = screen.getByRole("region", {
      name: /active routing status/i,
    });
    expect(routingBanner).toHaveTextContent("Custom Browser-Local Provider");
    expect(routingBanner).toHaveTextContent("localhost:11434");
    expect(routingBanner).toHaveTextContent("qwen2.5:14b");
  });

  it("13. clicking settings-quick-ollama-btn with detected local Ollama models saves detected model + baseUrl and cleans up timer safely on unmount", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(makeOnlineRuntime());
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Cloud key missing." }),
    );

    const { unmount } = renderSettingsPage();

    // Wait for both detected local models and offline health probe
    await screen.findByTestId("settings-ollama-model-qwen3.5:9b");
    const quickBtn = await screen.findByTestId("settings-quick-ollama-btn");

    vi.useFakeTimers();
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

    const routingBanner = screen.getByRole("region", {
      name: /active routing status/i,
    });
    expect(routingBanner).toHaveTextContent("127.0.0.1:11434");
    expect(routingBanner).toHaveTextContent("qwen3.5:9b");

    // Confirmation auto-clears cleanly after 3500ms, and unmount mid-timer produces zero warnings
    unmount();
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("14. preserves all 4 existing provider quick presets (Gemini, OpenRouter, Local Ollama, Platform Default) and Save/Clear lifecycle", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderSettingsPage();

    const presetGroup = screen.getByRole("group", { name: /provider quick presets/i });
    expect(within(presetGroup).getByTestId("settings-preset-gemini")).toHaveTextContent(
      "~$0.0065 / board",
    );
    expect(within(presetGroup).getByTestId("settings-preset-openrouter")).toHaveTextContent(
      "~$0.0065 / board",
    );
    expect(within(presetGroup).getByTestId("settings-preset-ollama")).toHaveTextContent(
      "$0.00 · Local",
    );
    expect(within(presetGroup).getByTestId("settings-preset-default")).toHaveTextContent(
      "Managed",
    );

    const baseUrlInput = screen.getByPlaceholderText(
      "https://openrouter.ai/api/v1",
    ) as HTMLInputElement;
    const modelInput = screen.getByPlaceholderText(
      "e.g. google/gemini-2.5-flash",
    ) as HTMLInputElement;

    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    expect(baseUrlInput.value).toBe(
      "https://generativelanguage.googleapis.com/v1beta/openai/",
    );
    expect(modelInput.value).toBe("gemini-2.5-flash");

    fireEvent.click(screen.getByTestId("settings-preset-openrouter"));
    expect(baseUrlInput.value).toBe("https://openrouter.ai/api/v1");
    expect(modelInput.value).toBe("google/gemini-2.5-flash");

    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    expect(baseUrlInput.value).toBe("http://localhost:11434/v1");
    expect(modelInput.value).toBe("qwen2.5:14b");

    soundSpy.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(readLlmCreds().model).toBe("qwen2.5:14b");

    fireEvent.click(screen.getByTestId("settings-preset-default"));
    fireEvent.click(screen.getByRole("button", { name: /^clear$/i }));
    expect(readLlmCreds()).toEqual({ apiKey: "", baseUrl: "", model: "" });
  });

  it("15. preserves Verify Configuration deterministic checks (missing cloud API key vs keyless localhost) with zero outbound fetch", async () => {
    renderSettingsPage();

    // Cloud Gemini without key -> Action needed
    fireEvent.click(screen.getByTestId("settings-preset-gemini"));
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    fireEvent.click(screen.getByRole("button", { name: /verify configuration/i }));

    let report = screen.getByRole("region", {
      name: /configuration verification results/i,
    });
    expect(report).toHaveTextContent("Action needed");
    expect(report).toHaveTextContent(/api key missing for cloud host/i);

    // Local Ollama keyless -> Ready to run
    fireEvent.click(screen.getByTestId("settings-tab-engine"));
    fireEvent.click(screen.getByTestId("settings-preset-ollama"));
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    fireEvent.click(screen.getByRole("button", { name: /verify configuration/i }));

    report = screen.getByRole("region", {
      name: /configuration verification results/i,
    });
    expect(report).toHaveTextContent("Ready to run");
    expect(report).toHaveTextContent(/keyless ok/i);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("16. preserves Copy Local .env button with zero-key Ollama snippet and solid emerald confirmation", async () => {
    vi.mocked(api.fetchLocalLlmRuntime).mockResolvedValueOnce(makeOnlineRuntime());

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      renderSettingsPage();
      await screen.findByTestId("settings-ollama-model-qwen3.5:9b");

      vi.useFakeTimers();
      const copyBtn = screen.getByTestId("settings-copy-ollama-env-btn");
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const snippet = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(snippet).toContain("LLM_PROVIDER=ollama");
      expect(snippet).toContain("OLLAMA_BASE_URL=http://127.0.0.1:11434/v1");
      expect(snippet).toContain("REASONING_MODEL=qwen3.5:9b");
      expect(copyBtn).toHaveTextContent("✓ Copied .env");
      expect(copyBtn).toHaveClass(
        "border-emerald-300",
        "bg-emerald-50",
        "dark:bg-[#0d241b]",
      );

      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(copyBtn).toHaveTextContent("Copy Local .env");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("17. preserves Desk Audio toggle, 3-cue audition palette, and Light/Dark Surface Theme toggles on Workspace & Costs tab", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    renderSettingsPage();

    fireEvent.click(screen.getByTestId("settings-tab-workspace"));

    // Theme toggle Light -> Dark -> Light
    const lightBtn = screen.getByTestId("settings-theme-light-btn");
    const darkBtn = screen.getByTestId("settings-theme-dark-btn");
    expect(lightBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(darkBtn);
    expect(getThemeSnapshot()).toBe("dark");
    expect(darkBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(lightBtn);
    expect(getThemeSnapshot()).toBe("light");

    // Audio muted audition shows hint; enabling Desk Audio allows auditioning cues
    fireEvent.click(screen.getByTestId("settings-sound-test-tick"));
    expect(screen.getByTestId("settings-audio-muted-hint")).toBeInTheDocument();

    const audioToggle = screen.getByTestId("settings-audio-toggle-btn");
    fireEvent.click(audioToggle);
    expect(audioToggle).toHaveAttribute("aria-pressed", "true");
    expect(audioToggle).toHaveTextContent("Desk Audio: ON");

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("settings-sound-test-complete"));
    expect(soundSpy).toHaveBeenCalledWith("complete");
    expect(screen.getByTestId("settings-audio-playing-badge")).toHaveTextContent(
      "Playing: Complete Triad",
    );
  });

  it("18. degrades gracefully when legacy partial @/lib/api mock omits fetchPipelineHealth", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      api,
      "fetchPipelineHealth",
    );
    Object.defineProperty(api, "fetchPipelineHealth", {
      configurable: true,
      writable: true,
      value: undefined,
    });

    try {
      renderSettingsPage();

      const pill = screen.getByTestId("settings-live-engine-pill");
      expect(pill).toHaveAttribute("data-status", "unavailable");
      expect(pill).toHaveTextContent("Engine probe unavailable");
      expect(screen.getByTestId("settings-live-probe-btn")).toBeDisabled();
      expect(screen.queryByTestId("settings-quick-ollama-btn")).toBeNull();
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(api, "fetchPipelineHealth", originalDescriptor);
      }
      errorSpy.mockRestore();
    }
  });

  it("19. enforces al-print-hide print:hidden on interactive recovery controls and mobile-safe min-w-0 max-w-full flex-wrap classes", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Backend engine offline." }),
    );

    renderSettingsPage();

    const strip = screen.getByTestId("settings-live-recovery-strip");
    expect(strip).toHaveClass("min-w-0", "max-w-full", "flex-wrap");

    const pill = screen.getByTestId("settings-live-engine-pill");
    expect(pill).toHaveClass("min-w-0", "max-w-full", "break-words");

    const probeBtn = screen.getByTestId("settings-live-probe-btn");
    expect(probeBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");

    const quickBtn = await screen.findByTestId("settings-quick-ollama-btn");
    expect(quickBtn).toHaveClass("al-print-hide", "print:hidden", "max-w-full");

    const healthBar = screen.getByTestId("settings-engine-health-bar");
    expect(healthBar).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );

    const tabs = screen.getByTestId("settings-workspace-tabs");
    expect(tabs).toHaveClass(
      "al-print-hide",
      "print:hidden",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
    );
  });

  it("20. passes full DOM hygiene audit (0 nested interactives, 0 duplicate IDs, 0 glass/blur/color-mix/translucent washes) across offline, post-Ollama, and Workspace states", async () => {
    vi.mocked(api.fetchPipelineHealth).mockResolvedValueOnce(
      makeHealth({ ok: false, hint: "Upstream API unreachable." }),
    );

    const { container } = renderSettingsPage();

    // 1. Offline recovery state with settings-quick-ollama-btn visible
    const quickBtn = await screen.findByTestId("settings-quick-ollama-btn");
    assertDomHygiene(container);

    // 2. Post-1-click Local Ollama recovery state with confirmation badge visible
    fireEvent.click(quickBtn);
    expect(screen.getByTestId("settings-quick-ollama-confirmed")).toBeInTheDocument();
    assertDomHygiene(container);

    // 3. Workspace & Costs tab
    fireEvent.click(screen.getByTestId("settings-tab-workspace"));
    expect(screen.getByTestId("settings-cost-estimator-card")).toBeInTheDocument();
    assertDomHygiene(container);
  });
});
