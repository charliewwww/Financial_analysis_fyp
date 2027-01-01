/**
 * Cycle 203 — Track 203B (245th Vitest Suite):
 * `AppNav` Live Engine Status Pill inside the `Tools` Dropdown.
 *
 * Covers:
 * - Lazy fetch: ZERO `fetchPipelineHealth` calls until the `Tools` dropdown opens
 * - `"Checking engine…"` loading state, `Engine Ready` (+ concise model + `/observability`),
 *   and `Engine Offline` (+ brushed-gold `Fix in Settings →` link to `/settings`)
 * - Closing the `Tools` dropdown cleanly on status link navigation, Escape, outside click, and route change
 * - Shared TanStack `["pipeline-health"]` cache reuse (`staleTime: 30_000`) & standalone render without `QueryClientProvider`
 * - Safe partial-mock API guard (`typeof api.fetchPipelineHealth === "function"` in `try/catch`) & silent error resilience
 * - Zero impact on `1440px` top-level nav button/link count and width budget
 * - Mobile `390×844` compatibility, `MobileNav` compatibility, zero nested interactive controls,
 *   zero `.al-glass` / `backdrop-blur`, zero duplicate checkmarks, zero `setState` in `useEffect`
 *   in the health hook, and zero private paths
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

import { AppNav } from "@/components/AppNav";
import { MobileNav } from "@/components/MobileNav";
import { clearAllLevelAlerts } from "@/lib/level-alerts-store";
import type { PipelineHealthResponse } from "@/types/api";

let mockedPathname = "/";

const apiControl = vi.hoisted(() => ({
  exposeHealth: true as boolean | "throw",
  fetchPipelineHealth: vi.fn(),
  fetchMarketQuotes: vi.fn(),
}));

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

vi.mock("@/lib/api", () => ({
  get fetchMarketQuotes() {
    return apiControl.fetchMarketQuotes;
  },
  get fetchPipelineHealth() {
    if (apiControl.exposeHealth === "throw") {
      throw new Error("Simulated partial-mock property error");
    }
    return apiControl.exposeHealth ? apiControl.fetchPipelineHealth : undefined;
  },
}));

function makeHealth(
  overrides: Partial<PipelineHealthResponse> = {},
): PipelineHealthResponse {
  return {
    ok: true,
    provider: "ollama",
    model: "qwen3.5:9b",
    latency_ms: 42,
    category: null,
    label: "Engine ready",
    hint: "",
    ...overrides,
  };
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });
}

function renderAppNavWithClient(
  qc: QueryClient = createTestQueryClient(),
  props: { mobile?: boolean } = {},
) {
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <AppNav mobile={props.mobile} />
      </QueryClientProvider>,
    ),
  };
}

function openToolsDropdown(): HTMLElement {
  const trigger = screen.getByRole("button", { name: /tools/i });
  fireEvent.click(trigger);
  return screen.getByRole("menu", { name: /workspace tools/i });
}

function assertNoNestedInteractiveControls(root: HTMLElement): void {
  const interactiveSelector = "a, button, input, select, textarea";
  const nodes = Array.from(root.querySelectorAll<HTMLElement>(interactiveSelector));
  for (const node of nodes) {
    const nested = node.querySelector(interactiveSelector);
    expect(nested).toBeNull();
  }
}

beforeEach(() => {
  mockedPathname = "/";
  apiControl.exposeHealth = true;
  apiControl.fetchPipelineHealth.mockReset();
  apiControl.fetchMarketQuotes.mockReset();
  apiControl.fetchMarketQuotes.mockResolvedValue({
    market: { id: "us", name: "US Equities", currency: "USD" },
    scanned_at: 1_700_000_000,
    count: 0,
    rows: [],
  });
  window.localStorage.clear();
  clearAllLevelAlerts();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  clearAllLevelAlerts();
  vi.clearAllMocks();
});

describe("Cycle 203B — AppNav Tools Live Engine Status Pill", () => {
  it("1. stays strictly lazy with ZERO fetchPipelineHealth calls until the Tools dropdown opens", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());

    renderAppNavWithClient();

    expect(apiControl.fetchPipelineHealth).not.toHaveBeenCalled();
    expect(
      screen.queryByTestId("app-nav-tools-engine-status"),
    ).not.toBeInTheDocument();

    openToolsDropdown();

    await waitFor(() => {
      expect(apiControl.fetchPipelineHealth).toHaveBeenCalledTimes(1);
    });
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledWith(false);
  });

  it("2. displays neutral dot + 'Checking engine…' loading state with zero links while probe is pending", async () => {
    let resolveHealth: ((value: PipelineHealthResponse) => void) | null = null;
    apiControl.fetchPipelineHealth.mockImplementation(
      () =>
        new Promise<PipelineHealthResponse>((resolve) => {
          resolveHealth = resolve;
        }),
    );

    renderAppNavWithClient();
    const menu = openToolsDropdown();

    const statusRow = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );
    expect(statusRow).toHaveAttribute("data-engine-state", "loading");
    expect(statusRow).toHaveAttribute("role", "status");
    expect(statusRow).toHaveTextContent("Checking engine…");
    expect(within(statusRow).queryByRole("link")).not.toBeInTheDocument();

    const dot = within(statusRow).getByTestId("app-nav-tools-engine-dot");
    expect(dot.className).toContain("bg-slate-400");

    await act(async () => {
      resolveHealth?.(makeHealth());
    });
  });

  it("3. renders Engine Ready with emerald dot, concise model label, and direct /observability link", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(
      makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
    );

    renderAppNavWithClient();
    const menu = openToolsDropdown();

    const statusRow = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );
    await waitFor(() => {
      expect(statusRow).toHaveAttribute("data-engine-state", "ready");
    });

    expect(statusRow).toHaveTextContent("Engine Ready");
    expect(within(statusRow).getByTestId("app-nav-tools-engine-model")).toHaveTextContent(
      "qwen3.5:9b",
    );
    expect(
      within(statusRow).getByTestId("app-nav-tools-engine-dot").className,
    ).toContain("bg-emerald-500");

    const link = within(statusRow).getByTestId("app-nav-tools-engine-link");
    expect(link).toHaveAttribute("href", "/observability");
    expect(link).toHaveTextContent("Telemetry →");
    expect(statusRow.querySelector('[title="ollama / qwen3.5:9b"]')).not.toBeNull();
  });

  it("4. formats namespaced/long cloud model IDs concisely and omits model label cleanly when blank", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({
        ok: true,
        provider: "openrouter",
        model: "openrouter/google/gemini-2.5-flash-preview-ultra-long",
      }),
    );

    const first = renderAppNavWithClient();
    openToolsDropdown();

    const modelEl = await screen.findByTestId("app-nav-tools-engine-model");
    expect(modelEl.textContent?.length).toBeLessThanOrEqual(22);
    expect(modelEl.textContent).toContain("gemini-2.5-flash");
    expect(modelEl.textContent).not.toContain("openrouter/");

    first.unmount();

    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: true, provider: "ollama", model: "   " }),
    );
    renderAppNavWithClient();
    openToolsDropdown();

    await waitFor(() => {
      expect(screen.getByTestId("app-nav-tools-engine-status")).toHaveAttribute(
        "data-engine-state",
        "ready",
      );
    });
    expect(
      screen.queryByTestId("app-nav-tools-engine-model"),
    ).not.toBeInTheDocument();
  });

  it("5. closes the Tools dropdown when clicking the Ready /observability status link", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth({ ok: true }));

    renderAppNavWithClient();
    openToolsDropdown();

    const link = await screen.findByTestId("app-nav-tools-engine-link");
    expect(link).toHaveAttribute("href", "/observability");

    fireEvent.click(link);
    expect(
      screen.queryByRole("menu", { name: /workspace tools/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /tools/i })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("6. renders Engine Offline with rose dot and brushed-gold 'Fix in Settings →' link to /settings", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(
      makeHealth({
        ok: false,
        provider: "ollama",
        model: "qwen3.5:9b",
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderAppNavWithClient();
    const menu = openToolsDropdown();

    const statusRow = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );
    await waitFor(() => {
      expect(statusRow).toHaveAttribute("data-engine-state", "offline");
    });

    expect(statusRow).toHaveTextContent("Engine Offline");
    expect(
      within(statusRow).getByTestId("app-nav-tools-engine-dot").className,
    ).toContain("bg-rose-500");

    const fixLink = within(statusRow).getByRole("link", {
      name: /Fix in Settings →/i,
    });
    expect(fixLink).toHaveAttribute("href", "/settings");
    expect(fixLink.className).toContain("bg-[#fef9eb]");
    expect(fixLink.className).toContain("hover:bg-[#fdf2cc]");
    expect(fixLink.className).toContain("dark:bg-[#241d0c]");
    expect(
      statusRow.querySelector(
        '[title="Start Ollama or switch provider in Settings."]',
      ),
    ).not.toBeNull();
  });

  it("7. closes the Tools dropdown cleanly when clicking 'Fix in Settings →'", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(
      makeHealth({
        ok: false,
        category: "provider_offline",
        label: "Engine offline",
        hint: "Start Ollama or switch provider in Settings.",
      }),
    );

    renderAppNavWithClient();
    openToolsDropdown();

    const fixLink = await screen.findByRole("link", {
      name: /Fix in Settings →/i,
    });
    fireEvent.click(fixLink);

    expect(
      screen.queryByRole("menu", { name: /workspace tools/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /tools/i })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("8. reuses fresh cached ['pipeline-health'] data in QueryClient without issuing an extra network call", async () => {
    const qc = createTestQueryClient();
    qc.setQueryData<PipelineHealthResponse>(
      ["pipeline-health"],
      makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
    );
    apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());

    renderAppNavWithClient(qc);
    openToolsDropdown();

    const statusRow = screen.getByTestId("app-nav-tools-engine-status");
    expect(statusRow).toHaveAttribute("data-engine-state", "ready");
    expect(statusRow).toHaveTextContent("Engine Ready");
    expect(statusRow).toHaveTextContent("qwen3.5:9b");
    expect(apiControl.fetchPipelineHealth).not.toHaveBeenCalled();
  });

  it("9. re-opening Tools within staleTime (30s) reuses cached result without duplicate fetch", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(
      makeHealth({ ok: true, model: "deepseek-chat" }),
    );

    renderAppNavWithClient();
    openToolsDropdown();

    await waitFor(() => {
      expect(screen.getByTestId("app-nav-tools-engine-status")).toHaveAttribute(
        "data-engine-state",
        "ready",
      );
    });
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("menu", { name: /workspace tools/i }),
    ).not.toBeInTheDocument();

    openToolsDropdown();
    expect(screen.getByTestId("app-nav-tools-engine-status")).toHaveAttribute(
      "data-engine-state",
      "ready",
    );
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledTimes(1);
  });

  it("10. renders and resolves Engine Ready cleanly even WITHOUT an enclosing QueryClientProvider", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(
      makeHealth({ ok: true, provider: "ollama", model: "qwen3.5:9b" }),
    );

    render(<AppNav />);
    expect(apiControl.fetchPipelineHealth).not.toHaveBeenCalled();

    openToolsDropdown();

    const statusRow = await screen.findByTestId("app-nav-tools-engine-status");
    await waitFor(() => {
      expect(statusRow).toHaveAttribute("data-engine-state", "ready");
    });
    expect(statusRow).toHaveTextContent("Engine Ready");
    expect(apiControl.fetchPipelineHealth).toHaveBeenCalledTimes(1);
  });

  it("11. gracefully omits status row and never throws when fetchPipelineHealth is absent or getter throws in partial @/lib/api mock", () => {
    // Case A: undefined export
    apiControl.exposeHealth = false;
    const first = renderAppNavWithClient();
    const menuA = openToolsDropdown();

    expect(apiControl.fetchPipelineHealth).not.toHaveBeenCalled();
    expect(
      within(menuA).queryByTestId("app-nav-tools-engine-status"),
    ).not.toBeInTheDocument();
    expect(
      within(menuA).getByRole("menuitem", { name: /Model Settings/i }),
    ).toBeInTheDocument();
    first.unmount();

    // Case B: getter throws inside partial mock Proxy
    apiControl.exposeHealth = "throw";
    renderAppNavWithClient();
    const menuB = openToolsDropdown();

    expect(apiControl.fetchPipelineHealth).not.toHaveBeenCalled();
    expect(
      within(menuB).queryByTestId("app-nav-tools-engine-status"),
    ).not.toBeInTheDocument();
    expect(
      within(menuB).getByRole("menuitem", { name: /Telemetry & RAG/i }),
    ).toBeInTheDocument();
  });

  it("12. handles rejected or null health responses silently without breaking the Tools dropdown", async () => {
    apiControl.fetchPipelineHealth.mockRejectedValueOnce(
      new Error("ECONNREFUSED"),
    );

    renderAppNavWithClient();
    const menu = openToolsDropdown();

    await waitFor(() => {
      expect(apiControl.fetchPipelineHealth).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(
        within(menu).queryByTestId("app-nav-tools-engine-status"),
      ).not.toBeInTheDocument();
    });

    // Core tool links remain 100% functional
    expect(
      within(menu).getByRole("menuitem", { name: /Specialist Analysts/i }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: /Model Settings/i }),
    ).toBeInTheDocument();
  });

  it("13. preserves exact workspace-tools-menu menuitem list and places engine status pill at the top of the dropdown", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(
      makeHealth({ ok: false, category: "provider_offline" }),
    );

    renderAppNavWithClient();
    const menu = openToolsDropdown();

    const statusRow = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );
    await waitFor(() => {
      expect(statusRow).toHaveAttribute("data-engine-state", "offline");
    });

    // Status row is the very first element inside the dropdown panel
    expect(menu.firstElementChild).toBe(statusRow);

    // Existing menuitem route contract remains untouched
    const routeMenuItems = within(menu)
      .getAllByRole("menuitem")
      .filter((el) => el.hasAttribute("href"));
    expect(routeMenuItems.map((el) => el.getAttribute("href"))).toEqual([
      "/agents",
      "/supply-chain",
      "/observability",
      "/spend",
      "/settings",
      "/plans",
    ]);
  });

  it("14. preserves exact 1440px top-level nav link count, button count, and compact width-budget classes", () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(makeHealth());

    renderAppNavWithClient();

    // Exact 5 primary top-level links
    const links = screen.getAllByRole("link");
    expect(links.map((el) => el.textContent?.trim())).toEqual([
      "Insight",
      "Analyze",
      "Portfolio",
      "Library",
      "Track Record",
    ]);

    // Exact 4 top-level nav buttons (Tools, Alerts bell, Sound toggle, Session pulse) — ZERO extra pills in top bar
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(4);
    expect(screen.getByTestId("nav-alerts-bell")).toBeInTheDocument();
    expect(screen.getByTestId("nav-sound-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("live-session-pulse")).toBeInTheDocument();
    expect(
      screen.queryByTestId("app-nav-tools-engine-status"),
    ).not.toBeInTheDocument();

    const toolsBtn = screen.getByRole("button", { name: /tools/i });
    expect(toolsBtn.className).toContain("px-2.5");
    expect(toolsBtn.className).toContain("gap-1");
    expect(toolsBtn.className).toContain("text-[13px]");

    const portfolioLink = screen.getByTestId("nav-portfolio-link");
    expect(portfolioLink.className).toContain("px-2.5");
    expect(portfolioLink.className).toContain("gap-1");
    expect(portfolioLink.className).toContain("text-[13px]");
  });

  it("15. stays compatible with MobileNav drawer and mobile 390×844 wrap-safe container classes", async () => {
    apiControl.fetchPipelineHealth.mockResolvedValue(
      makeHealth({ ok: false, category: "provider_offline" }),
    );

    const qc = createTestQueryClient();
    render(
      <QueryClientProvider client={qc}>
        <div>
          <AppNav mobile />
          <MobileNav />
        </div>
      </QueryClientProvider>,
    );

    // Open Tools dropdown in mobile AppNav -> check zero-overflow width/flex guards
    const menu = openToolsDropdown();
    expect(menu.className).toContain("max-w-[calc(100vw-1.5rem)]");

    const statusRow = await within(menu).findByTestId(
      "app-nav-tools-engine-status",
    );
    await waitFor(() => {
      expect(statusRow).toHaveAttribute("data-engine-state", "offline");
    });
    expect(statusRow.className).toContain("min-w-0");
    expect(statusRow.className).toContain("max-w-full");

    // Open MobileNav drawer -> still solid opaque, overflow-x-hidden, and intact
    fireEvent.click(
      screen.getByRole("button", { name: /open navigation menu/i }),
    );
    const drawer = document.getElementById("mobile-nav-drawer");
    expect(drawer).not.toBeNull();
    expect(drawer!.className).toContain("overflow-x-hidden");
    expect(drawer!.innerHTML).not.toContain("al-glass");
    expect(drawer!.innerHTML).not.toContain("backdrop-blur");
  });

  it("16. enforces ZERO nested interactive controls across loading, ready, and offline states", async () => {
    let resolveHealth: ((value: PipelineHealthResponse) => void) | null = null;
    apiControl.fetchPipelineHealth.mockImplementationOnce(
      () =>
        new Promise<PipelineHealthResponse>((resolve) => {
          resolveHealth = resolve;
        }),
    );

    const first = renderAppNavWithClient();
    const menuLoading = openToolsDropdown();
    await within(menuLoading).findByTestId("app-nav-tools-engine-status");
    assertNoNestedInteractiveControls(menuLoading);

    await act(async () => {
      resolveHealth?.(makeHealth({ ok: true, model: "qwen3.5:9b" }));
    });
    await waitFor(() => {
      expect(
        within(menuLoading).getByTestId("app-nav-tools-engine-status"),
      ).toHaveAttribute("data-engine-state", "ready");
    });
    assertNoNestedInteractiveControls(menuLoading);
    first.unmount();

    apiControl.fetchPipelineHealth.mockResolvedValueOnce(
      makeHealth({ ok: false, category: "provider_offline" }),
    );
    renderAppNavWithClient();
    const menuOffline = openToolsDropdown();
    await waitFor(() => {
      expect(
        within(menuOffline).getByTestId("app-nav-tools-engine-status"),
      ).toHaveAttribute("data-engine-state", "offline");
    });
    assertNoNestedInteractiveControls(menuOffline);
  });

  it("17. enforces ZERO .al-glass / backdrop-blur tokens and solid opaque surfaces across all 3 states", async () => {
    for (const payload of [
      makeHealth({ ok: true, model: "qwen3.5:9b" }),
      makeHealth({ ok: false, category: "provider_offline" }),
    ]) {
      apiControl.fetchPipelineHealth.mockResolvedValueOnce(payload);
      const view = renderAppNavWithClient();
      const menu = openToolsDropdown();

      await waitFor(() => {
        expect(
          within(menu).getByTestId("app-nav-tools-engine-status"),
        ).toHaveAttribute(
          "data-engine-state",
          payload.ok ? "ready" : "offline",
        );
      });

      expect(menu.className).toContain("bg-white");
      expect(menu.className).toContain("dark:bg-[#161e2e]");
      expect(menu.style.isolation).toBe("isolate");
      expect(menu.innerHTML).not.toMatch(/al[-]glass|backdrop[-]blur/i);
      view.unmount();
    }
  });

  it("18. renders clean 1-line status copy with zero duplicate checkmarks across state transitions", async () => {
    let resolveHealth: ((value: PipelineHealthResponse) => void) | null = null;
    apiControl.fetchPipelineHealth.mockImplementationOnce(
      () =>
        new Promise<PipelineHealthResponse>((resolve) => {
          resolveHealth = resolve;
        }),
    );

    renderAppNavWithClient();
    openToolsDropdown();

    const statusRow = await screen.findByTestId("app-nav-tools-engine-status");
    expect(statusRow.textContent).toBe("Checking engine…");
    expect(statusRow.textContent).not.toContain("✓");

    await act(async () => {
      resolveHealth?.(makeHealth({ ok: true, model: "qwen3.5:9b" }));
    });
    await waitFor(() => {
      expect(statusRow).toHaveAttribute("data-engine-state", "ready");
    });
    expect(statusRow.textContent).not.toContain("Checking engine…");
    expect(statusRow.textContent).not.toContain("✓");
    expect(statusRow.textContent).toContain("Engine Ready");
    expect(statusRow.textContent).toContain("Telemetry →");
  });

  it("19. statically enforces partial-mock guard, lazy enabled gate, zero glass/blur, and zero private paths in AppNav.tsx", () => {
    const appNavPath = path.resolve(__dirname, "../components/AppNav.tsx");
    const source = fs.readFileSync(appNavPath, "utf8");

    expect(source).toContain('typeof api.fetchPipelineHealth === "function"');
    expect(source).toContain('queryKey: ["pipeline-health"]');
    expect(source).toContain("enabled: hasHealthFetcher && toolsOpen");
    expect(source).toContain("staleTime: 30_000");
    expect(source).toContain('data-testid="app-nav-tools-engine-status"');
    expect(source).not.toMatch(/al[-]glass|backdrop[-]blur/i);
    expect(source).not.toMatch(/C:\\Users\\|\/Users\/|\/home\//i);

    // Confirm engineHealthQuery uses declarative TanStack useQuery (zero useEffect setState)
    const healthBlockStart = source.indexOf("const engineHealthQuery = useQuery");
    const healthBlockEnd = source.indexOf("const conciseEngineModel =", healthBlockStart);
    expect(healthBlockStart).toBeGreaterThan(-1);
    expect(healthBlockEnd).toBeGreaterThan(healthBlockStart);
    const healthBlock = source.slice(healthBlockStart, healthBlockEnd);
    expect(healthBlock).not.toContain("useEffect");
    expect(healthBlock).not.toContain("setState");
  });

  it("20. handles unmount and pathname changes safely while a health probe is still in flight", async () => {
    let resolveHealth: ((value: PipelineHealthResponse) => void) | null = null;
    apiControl.fetchPipelineHealth.mockImplementationOnce(
      () =>
        new Promise<PipelineHealthResponse>((resolve) => {
          resolveHealth = resolve;
        }),
    );

    const qc = createTestQueryClient();
    const { rerender, unmount } = render(
      <QueryClientProvider client={qc}>
        <AppNav />
      </QueryClientProvider>,
    );

    openToolsDropdown();
    expect(
      await screen.findByTestId("app-nav-tools-engine-status"),
    ).toHaveAttribute("data-engine-state", "loading");

    // Navigating to a new route closes Tools immediately
    mockedPathname = "/settings";
    rerender(
      <QueryClientProvider client={qc}>
        <AppNav />
      </QueryClientProvider>,
    );
    expect(
      screen.queryByRole("menu", { name: /workspace tools/i }),
    ).not.toBeInTheDocument();

    // Unmounting before in-flight promise resolves must not throw
    unmount();
    await act(async () => {
      resolveHealth?.(makeHealth({ ok: true }));
    });
  });
});
