/**
 * 254th Vitest Suite — Cycle 207 Track 207A (20 focused tests):
 * `StateMessage.tsx` Universal Classified Error Recovery (`classifyStateError`),
 * solid Light/Dark `error-state-hint` pill, direct non-nested `Settings →` &
 * `Telemetry →` recovery links, high-contrast brushed-gold `Try again` CTA,
 * single-SVG `Copy Details` feedback, `<EmptyState />` solid craft, and static
 * & DOM guardrails.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  buildErrorStateMarkdown,
  classifyStateError,
  EmptyState,
  ErrorState,
} from "@/components/StateMessage";
import * as deskAudio from "@/lib/desk-audio";
import * as tearSheet from "@/lib/tear-sheet";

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

const GOLD_ACTIVE_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "hover:bg-[#fdf2d4]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
  "dark:hover:bg-[#332910]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const UNICODE_CHECKMARK = "\u2713";

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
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

beforeEach(() => {
  window.localStorage.clear();
  deskAudio.setDeskSoundEnabled(false);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  deskAudio.setDeskSoundEnabled(false);
  window.localStorage.clear();
});

// ── 1. Pure Helper: classifyStateError (6 tests) ─────────────────────────────

describe("classifyStateError pure helper", () => {
  it("1. classifies engine_offline details (ollama, provider_offline, engine offline, econnrefused, connection refused, 11434) with showRecoveryLinks: true", () => {
    const samples = [
      "Ollama daemon is not running",
      "provider_offline: no local model active",
      "Engine offline while generating synthesis",
      "connect ECONNREFUSED 127.0.0.1:8000",
      "Connection refused by upstream host",
      "Could not reach localhost:11434/api/tags",
    ];

    for (const detail of samples) {
      expect(classifyStateError(detail)).toEqual({
        category: "engine_offline",
        hint: "Engine offline — start Ollama or switch provider in Settings.",
        showRecoveryLinks: true,
      });
    }
  });

  it("2. classifies network details (failed to fetch, networkerror, err_connection, 502, 503, 504, backend unreachable) with showRecoveryLinks: true", () => {
    const samples = [
      "TypeError: Failed to fetch",
      "NetworkError when attempting to fetch resource",
      "net::ERR_CONNECTION_RESET while polling",
      "HTTP 502 Bad Gateway from edge proxy",
      "503 Service Unavailable during refresh",
      "504 Gateway Timeout from API gateway",
      "Backend unreachable — check local server",
    ];

    for (const detail of samples) {
      expect(classifyStateError(detail)).toEqual({
        category: "network",
        hint: "API unreachable — check backend status and retry.",
        showRecoveryLinks: true,
      });
    }
  });

  it("3. classifies rate_limit details (429, rate limit, quota, too many requests) with showRecoveryLinks: false", () => {
    const samples = [
      "HTTP 429 from upstream provider",
      "Rate limit exceeded for current key",
      "Workspace quota exhausted for this window",
      "Too many requests — slow down and retry",
    ];

    for (const detail of samples) {
      expect(classifyStateError(detail)).toEqual({
        category: "rate_limit",
        hint: "Rate limit hit — wait a moment and retry.",
        showRecoveryLinks: false,
      });
    }
  });

  it("4. classifies timeout details (timeout, timed out, deadline exceeded) with showRecoveryLinks: true", () => {
    const samples = [
      "Upstream request timeout after 30s",
      "Gateway timed out waiting for market feed",
      "RPC Deadline exceeded while querying ledger",
    ];

    for (const detail of samples) {
      expect(classifyStateError(detail)).toEqual({
        category: "timeout",
        hint: "Request timed out — retry in a moment.",
        showRecoveryLinks: true,
      });
    }
  });

  it("5. classifies auth details (401, 403, unauthorized, api key, forbidden) with showRecoveryLinks: true without false positives", () => {
    const samples = [
      "HTTP 401 session expired",
      "403 permission rejected",
      "Unauthorized access to research endpoint",
      "Missing or invalid API key in workspace config",
      "Forbidden by provider policy",
    ];

    for (const detail of samples) {
      expect(classifyStateError(detail)).toEqual({
        category: "auth",
        hint: "Session or API key issue — check Settings.",
        showRecoveryLinks: true,
      });
    }

    // Must not falsely match unrelated words or embedded digits
    expect(classifyStateError("Author metadata missing in 401k filing")).toEqual({
      category: null,
      hint: "",
      showRecoveryLinks: false,
    });
  });

  it("6. returns null fallback with empty hint and showRecoveryLinks: false for unmatched, blank, or undefined details", () => {
    const samples: Array<string | undefined> = [
      undefined,
      "",
      "   \n\t  ",
      "Circuit breaker opened after 3 failed retries.",
      "Unexpected payload schema mismatch",
      "Permission denied on read replica",
    ];

    for (const detail of samples) {
      expect(classifyStateError(detail)).toEqual({
        category: null,
        hint: "",
        showRecoveryLinks: false,
      });
    }
  });
});

// ── 2. <ErrorState /> Classified Recovery Rendering (6 tests) ────────────────

describe("<ErrorState /> classified recovery hint & links", () => {
  it("7. renders error-state-hint directly beneath detail plus Settings → and Telemetry → links for engine_offline", () => {
    render(
      <ErrorState
        title="Model run failed"
        detail="provider_offline: Ollama unreachable on 127.0.0.1:11434"
        onRetry={() => {}}
      />,
    );

    const detailEl = screen.getByTestId("error-state-detail");
    const hintEl = screen.getByTestId("error-state-hint");
    expect(detailEl.nextElementSibling).toBe(hintEl);
    expect(hintEl).toHaveAttribute("data-error-category", "engine_offline");
    expect(hintEl).toHaveTextContent(
      "Engine offline — start Ollama or switch provider in Settings.",
    );

    const settingsLink = screen.getByTestId("error-state-settings-link");
    const telemetryLink = screen.getByTestId("error-state-telemetry-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(telemetryLink).toHaveAttribute("href", "/observability");
    expect(telemetryLink).toHaveTextContent("Telemetry →");
  });

  it("8. renders network hint and Settings → / Telemetry → links for network failures", () => {
    render(
      <ErrorState
        title="Feed unavailable"
        detail="TypeError: Failed to fetch (503 Service Unavailable)"
        onRetry={() => {}}
      />,
    );

    const hintEl = screen.getByTestId("error-state-hint");
    expect(hintEl).toHaveAttribute("data-error-category", "network");
    expect(hintEl).toHaveTextContent(
      "API unreachable — check backend status and retry.",
    );

    expect(screen.getByTestId("error-state-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByTestId("error-state-telemetry-link")).toHaveAttribute(
      "href",
      "/observability",
    );
  });

  it("9. renders timeout hint and Settings → / Telemetry → links for timeout failures", () => {
    render(
      <ErrorState
        title="Synthesis stalled"
        detail="Request timed out after 45s"
        onRetry={() => {}}
      />,
    );

    const hintEl = screen.getByTestId("error-state-hint");
    expect(hintEl).toHaveAttribute("data-error-category", "timeout");
    expect(hintEl).toHaveTextContent("Request timed out — retry in a moment.");

    expect(screen.getByTestId("error-state-settings-link")).toBeInTheDocument();
    expect(screen.getByTestId("error-state-telemetry-link")).toBeInTheDocument();
  });

  it("10. renders auth hint and Settings → / Telemetry → links for 401/403/API key failures", () => {
    render(
      <ErrorState
        title="Provider rejected request"
        detail="401 Unauthorized — invalid API key"
        onRetry={() => {}}
      />,
    );

    const hintEl = screen.getByTestId("error-state-hint");
    expect(hintEl).toHaveAttribute("data-error-category", "auth");
    expect(hintEl).toHaveTextContent(
      "Session or API key issue — check Settings.",
    );

    expect(screen.getByTestId("error-state-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.getByTestId("error-state-telemetry-link")).toHaveAttribute(
      "href",
      "/observability",
    );
  });

  it("11. renders rate_limit hint while hiding Settings → and Telemetry → recovery links", () => {
    render(
      <ErrorState
        title="Provider throttled"
        detail="HTTP 429: Too many requests for current quota"
        onRetry={() => {}}
      />,
    );

    const hintEl = screen.getByTestId("error-state-hint");
    expect(hintEl).toHaveAttribute("data-error-category", "rate_limit");
    expect(hintEl).toHaveTextContent("Rate limit hit — wait a moment and retry.");

    expect(
      screen.queryByTestId("error-state-recovery-links"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-settings-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-telemetry-link"),
    ).not.toBeInTheDocument();
  });

  it("12. renders zero hint and zero recovery links for generic unmatched details and blank/omitted details", () => {
    const { rerender } = render(
      <ErrorState
        title="Could not parse payload"
        detail="Unexpected JSON shape returned by report serializer"
        onRetry={() => {}}
      />,
    );

    expect(screen.queryByTestId("error-state-hint")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-recovery-links"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-settings-link"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-telemetry-link"),
    ).not.toBeInTheDocument();

    rerender(<ErrorState title="Generic error" detail="   " />);
    expect(screen.queryByTestId("error-state-hint")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("error-state-recovery-links"),
    ).not.toBeInTheDocument();
  });
});

// ── 3. Brushed-Gold Try again, Copy Details, Markdown & EmptyState (4 tests) ─

describe("<ErrorState /> interactions & <EmptyState /> solid craft", () => {
  it("13. upgrades Try again to high-contrast solid Light/Dark brushed-gold styling and fires playDeskSound('tick') before onRetry", () => {
    const order: string[] = [];
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockImplementation(() => {
      order.push("tick");
      return true;
    });
    const onRetry = vi.fn(() => {
      order.push("retry");
    });

    render(
      <ErrorState
        title="Watchlist failed"
        detail="Backend unreachable"
        onRetry={onRetry}
      />,
    );

    const retryBtn = screen.getByTestId("error-state-retry-btn");
    expect(retryBtn).toHaveTextContent("Try again");
    for (const cls of GOLD_ACTIVE_PILL_CLASSES) {
      expect(retryBtn.className).toContain(cls);
    }

    fireEvent.click(retryBtn);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["tick", "retry"]);
  });

  it("14. Copy Details copies Markdown, renders single-SVG <Check /> Copied with zero literal checkmark, and resets after 2000ms", async () => {
    vi.useFakeTimers();
    const copySpy = vi
      .spyOn(tearSheet, "copyTextToClipboard")
      .mockResolvedValue(true);
    const playSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    render(
      <ErrorState
        title="Ledger sync failed"
        detail="ECONNREFUSED 127.0.0.1:11434"
        onRetry={() => {}}
      />,
    );

    const copyBtn = screen.getByTestId("error-state-copy-btn");
    expect(copyBtn).toHaveTextContent("Copy Details");

    await act(async () => {
      fireEvent.click(copyBtn);
      await Promise.resolve();
    });

    expect(copySpy).toHaveBeenCalledWith(
      buildErrorStateMarkdown(
        "Ledger sync failed",
        "ECONNREFUSED 127.0.0.1:11434",
      ),
    );
    expect(playSpy).toHaveBeenCalledWith("tick");
    expect(copyBtn).toHaveTextContent("Copied");
    expect(copyBtn.textContent).not.toContain(UNICODE_CHECKMARK);
    expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(copyBtn).toHaveTextContent("Copy Details");
  });

  it("15. preserves buildErrorStateMarkdown output verbatim for compatibility", () => {
    expect(
      buildErrorStateMarkdown("Failed to load dossier", "HTTP 503 upstream"),
    ).toBe(
      [
        "# MarketPulse Error Report",
        "",
        "- **Issue:** Failed to load dossier",
        "- **Details:** HTTP 503 upstream",
      ].join("\n"),
    );

    expect(buildErrorStateMarkdown("   ")).toBe(
      ["# MarketPulse Error Report", "", "- **Issue:** Something went wrong"].join(
        "\n",
      ),
    );
  });

  it("16. renders EmptyState with solid opaque Light/Dark surface, brushed-gold medallion, and mobile-safe action slot", () => {
    render(
      <EmptyState
        title="No active positions"
        detail="Import holdings to start coverage."
        action={<button type="button">Load sample</button>}
      />,
    );

    const card = screen.getByTestId("empty-state");
    expect(card).toHaveAttribute("role", "status");
    expect(card.className).toContain("border-[var(--al-outline)]");
    expect(card.className).toContain("bg-white");
    expect(card.className).toContain("dark:bg-[#161e2e]");
    expect(card.className).toContain("min-w-0");
    expect(card.className).toContain("max-w-full");

    const medallion = screen.getByTestId("empty-state-medallion");
    expect(medallion.className).toContain("bg-[#fef9eb]");
    expect(medallion.className).toContain("text-[#7c5a00]");
    expect(medallion.className).toContain("dark:bg-[#241d0c]");
    expect(medallion.className).toContain("dark:text-[#f5d57a]");

    const actionWrap = screen.getByRole("button", { name: "Load sample" })
      .parentElement as HTMLElement;
    expect(actionWrap.className).toContain("min-w-0");
    expect(actionWrap.className).toContain("max-w-full");
    expect(actionWrap.className).toContain("flex-wrap");
  });
});

// ── 4. Print Hiding, Mobile 390×844 & Strict Guardrails (4 tests) ────────────

describe("StateMessage print hiding, mobile 390×844 wrapping & craft guardrails", () => {
  it("17. hides recovery links, Try again, and Copy Details in print while keeping diagnostic title, detail, and hint printable", () => {
    render(
      <ErrorState
        title="Signals endpoint failed"
        detail="502 Bad Gateway from edge proxy"
        onRetry={() => {}}
      />,
    );

    const recoveryRow = screen.getByTestId("error-state-recovery-links");
    expect(recoveryRow).toHaveClass("al-print-hide", "print:hidden");

    const retryBtn = screen.getByTestId("error-state-retry-btn");
    expect(retryBtn).toHaveClass("al-print-hide", "print:hidden");

    const copyBtn = screen.getByTestId("error-state-copy-btn");
    expect(copyBtn).toHaveClass("al-print-hide", "print:hidden");

    const hintEl = screen.getByTestId("error-state-hint");
    expect(hintEl.className).not.toContain("print:hidden");
    expect(screen.getByTestId("error-state-detail").className).not.toContain(
      "print:hidden",
    );
  });

  it("18. enforces mobile 390×844 zero-overflow wrap classes on card, hint, action bar, and recovery links", () => {
    render(
      <ErrorState
        title="Upstream API offline"
        detail="ECONNREFUSED https://very-long-internal-gateway-hostname.example.internal/v1/signals/batch/status"
        onRetry={() => {}}
      />,
    );

    const card = screen.getByTestId("error-state");
    expect(card).toHaveClass("min-w-0", "max-w-full");

    const detailEl = screen.getByTestId("error-state-detail");
    expect(detailEl).toHaveClass("break-words");

    const hintEl = screen.getByTestId("error-state-hint");
    expect(hintEl).toHaveClass("min-w-0", "max-w-full", "flex-wrap", "break-words");

    const actionRow = screen.getByTestId("error-state-retry-btn")
      .parentElement as HTMLElement;
    expect(actionRow).toHaveClass(
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "justify-center",
      "gap-2",
    );

    const recoveryRow = screen.getByTestId("error-state-recovery-links");
    expect(recoveryRow).toHaveClass(
      "flex",
      "min-w-0",
      "max-w-full",
      "flex-wrap",
      "items-center",
      "justify-center",
      "gap-2",
    );
  });

  it("19. enforces direct non-nested interactive controls (both Link and fallback paths) and zero .al-glass / backdrop-blur across rendered DOM", () => {
    const originalIO = globalThis.IntersectionObserver;
    Object.defineProperty(globalThis, "IntersectionObserver", {
      configurable: true,
      writable: true,
      value: class MockIntersectionObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    });

    try {
      const { container } = render(
        <>
          <ErrorState
            title="Engine offline"
            detail="Ollama not reachable on 11434"
            onRetry={() => {}}
          />
          <EmptyState
            title="No dossiers yet"
            detail="Generate a dossier from any ticker."
            action={<button type="button">Run scan</button>}
          />
        </>,
      );

      const alert = screen.getByTestId("error-state");
      const settingsLink = within(alert).getByTestId("error-state-settings-link");
      const telemetryLink = within(alert).getByTestId(
        "error-state-telemetry-link",
      );

      expect(settingsLink.tagName).toBe("A");
      expect(settingsLink).toHaveAttribute("href", "/settings");
      expect(telemetryLink.tagName).toBe("A");
      expect(telemetryLink).toHaveAttribute("href", "/observability");
      expect(settingsLink.closest("button")).toBeNull();
      expect(telemetryLink.closest("button")).toBeNull();

      // Zero nested interactive controls anywhere in rendered output
      expect(
        container.querySelectorAll("a button, button a, a a, button button"),
      ).toHaveLength(0);

      // Zero .al-glass or backdrop-blur in DOM
      expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
      for (const el of [container, ...Array.from(container.querySelectorAll("*"))]) {
        const cls = el.getAttribute("class") ?? "";
        expect(cls).not.toContain(FORBIDDEN_GLASS);
        expect(cls).not.toContain(FORBIDDEN_BLUR);
      }
    } finally {
      Object.defineProperty(globalThis, "IntersectionObserver", {
        configurable: true,
        writable: true,
        value: originalIO,
      });
    }
  });

  it("20. static source guardrail: StateMessage.tsx has zero .al-glass, zero backdrop-blur, zero setState in useEffect, zero literal checkmark, and zero private paths", () => {
    const componentPath = path.resolve(
      __dirname,
      "../components/StateMessage.tsx",
    );
    const raw = fs.readFileSync(componentPath, "utf8");
    const code = stripTsxComments(raw);

    expect(raw).not.toContain(FORBIDDEN_GLASS);
    expect(raw).not.toContain(FORBIDDEN_BLUR);
    expect(raw).not.toContain(UNICODE_CHECKMARK);
    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

    // Must preserve solid editorial surface tokens
    expect(raw).toContain(
      "border border-[var(--al-outline)] bg-[var(--al-surface-card)]",
    );

    // Zero setState calls inside any useEffect body
    const effectBodies = extractUseEffectBodies(code);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});
