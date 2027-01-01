/**
 * Dedicated Vitest suite (252nd) for Cycle 206 — Track 206B:
 * `SignalEvidenceChat` Classified Error Hint, 1-Click `Retry` & `Settings →` Recovery.
 *
 * Covers (20 focused tests):
 * - Pure `classifyEvidenceChatError(error)` across all 5 categories + non-Error inputs
 * - Offline / 429 / timeout / auth / generic error rendering inside `<SignalEvidenceChat />`
 * - 1-click `Retry` re-sending exact failed question, firing `playDeskSound("tick")`,
 *   disabling while pending, and clearing cleanly on recovery
 * - Direct non-nested `<Link href="/settings">Settings →</Link>` recovery action
 * - Zero-effect card-switch isolation (`cardId` changes hide stale errors cleanly)
 * - Solid opaque Light/Dark surfaces, brushed-gold pill standard, `print:hidden`,
 *   mobile `390×844` wrapping, zero nested interactives, zero `.al-glass` /
 *   `backdrop-blur`, zero `setState` in `useEffect`, and zero private paths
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

import {
  classifyEvidenceChatError,
  SignalEvidenceChat,
} from "@/components/SignalEvidenceChat";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";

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
    askSignalEvidence: vi.fn(),
  };
});

const GOLD_ACTIVE_PILL_CLASSES = [
  "border-[var(--al-gold)]",
  "bg-[#fef9eb]",
  "text-[#7c5a00]",
  "dark:bg-[#241d0c]",
  "dark:text-[#f5d57a]",
] as const;

const FORBIDDEN_GLASS = ["al", "glass"].join("-");
const FORBIDDEN_BLUR = ["backdrop", "blur"].join("-");
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const wrap = (node: React.ReactElement) => (
    <QueryClientProvider client={qc}>{node}</QueryClientProvider>
  );
  const view = render(wrap(ui));
  return {
    ...view,
    rerender: (nextUi: React.ReactElement) => view.rerender(wrap(nextUi)),
  };
}

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function extractUseEffectBodies(code: string): string[] {
  const bodies: string[] = [];
  const regex = /\buseEffect\s*\(\s*\(\s*\)\s*=>\s*\{/g;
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
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Pure Helper: classifyEvidenceChatError (6 tests) ──────────────────────

describe("classifyEvidenceChatError pure helper", () => {
  it("1. classifies engine offline, connection refused, Ollama, and provider_offline errors", () => {
    const cases = [
      new Error("provider_offline: local LLM unreachable"),
      new Error("Connection refused (ECONNREFUSED 127.0.0.1:11434)"),
      new Error("Ollama is not running on localhost:11434"),
      new Error("Cannot connect to local engine"),
      new Error("Ollama model gemma4 failed to initialize"),
      new Error("WinError 10061: No connection could be made"),
    ];

    for (const err of cases) {
      expect(classifyEvidenceChatError(err)).toEqual({
        category: "engine_offline",
        hint: "Engine offline — start Ollama or switch provider.",
      });
    }
  });

  it("2. classifies HTTP 429, rate-limit, quota, and overloaded errors", () => {
    const cases: unknown[] = [
      new Error("HTTP 429: Too Many Requests"),
      new Error("Rate limit exceeded for current provider"),
      new Error("Workspace quota exhausted for this billing window"),
      new api.ApiError(429, "Upstream rate-limited"),
      { status: 429, detail: "Slow down" },
    ];

    for (const err of cases) {
      expect(classifyEvidenceChatError(err)).toEqual({
        category: "rate_limit",
        hint: "Rate limit hit — retry in a moment.",
      });
    }
  });

  it("3. classifies model timeout, timed out, deadline, and 504/408 errors", () => {
    const cases: unknown[] = [
      new Error("Model timeout while generating grounded citations"),
      new Error("Request timed out after 45000ms"),
      new Error("504 Gateway Timeout from upstream LLM"),
      new Error("Deadline exceeded waiting for response"),
      { status: 408, message: "Client request expired" },
    ];

    for (const err of cases) {
      expect(classifyEvidenceChatError(err)).toEqual({
        category: "timeout",
        hint: "Model timeout — retry or switch to faster model.",
      });
    }
  });

  it("4. classifies 401, 403, API key, and provider auth errors", () => {
    const cases: unknown[] = [
      new Error("401 Unauthorized: invalid API key"),
      new Error("403 Forbidden — provider credentials rejected"),
      new Error("Missing OpenRouter api_key in workspace settings"),
      new Error("Authentication failed for selected model"),
      new api.ApiError(401, "You're not signed in."),
      { status: 403, detail: "Key revoked" },
    ];

    for (const err of cases) {
      expect(classifyEvidenceChatError(err)).toEqual({
        category: "auth",
        hint: "API key or provider auth issue — check Settings.",
      });
    }
  });

  it("5. falls back to generic hint for unrecognized errors and non-Error / empty inputs", () => {
    const cases: unknown[] = [
      new Error("Unexpected markdown serializer fault"),
      new Error(""),
      new Error("   "),
      null,
      undefined,
      "",
      "   ",
      42,
      false,
      {},
    ];

    for (const err of cases) {
      expect(classifyEvidenceChatError(err)).toEqual({
        category: "generic",
        hint: "Evidence chat failed — check engine and retry.",
      });
    }
  });

  it("6. handles plain strings and structured error objects deterministically without throwing", () => {
    expect(classifyEvidenceChatError("provider_offline")).toEqual({
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider.",
    });
    expect(
      classifyEvidenceChatError({ code: "rate_limit", detail: "Slow down" }),
    ).toEqual({
      category: "rate_limit",
      hint: "Rate limit hit — retry in a moment.",
    });
    expect(
      classifyEvidenceChatError({ error: "Upstream timed_out" }),
    ).toEqual({
      category: "timeout",
      hint: "Model timeout — retry or switch to faster model.",
    });
    expect(
      classifyEvidenceChatError({ detail: "Invalid key provided" }),
    ).toEqual({
      category: "auth",
      hint: "API key or provider auth issue — check Settings.",
    });
  });
});

// ── 2. Classified Error Rendering inside <SignalEvidenceChat /> (5 tests) ────

describe("SignalEvidenceChat classified error banner rendering", () => {
  it("7. renders engine_offline hint and preserves mutation.error.message detail on Ollama/offline failure", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("provider_offline: Ollama unreachable on localhost:11434"),
    );

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    expect(alert).toHaveAttribute("role", "alert");

    const hint = within(alert).getByTestId("evidence-chat-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "engine_offline");
    expect(hint).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );
    expect(alert).toHaveTextContent(
      "provider_offline: Ollama unreachable on localhost:11434",
    );
  });

  it("8. renders rate_limit hint and detail on HTTP 429 / quota failure", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("HTTP 429: Too many requests for OpenRouter quota"),
    );

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    const hint = within(alert).getByTestId("evidence-chat-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "rate_limit");
    expect(hint).toHaveTextContent("Rate limit hit — retry in a moment.");
    expect(alert).toHaveTextContent(
      "HTTP 429: Too many requests for OpenRouter quota",
    );
  });

  it("9. renders timeout hint and detail on model timeout failure", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("Request timed out after 45s while waiting for model"),
    );

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    const hint = within(alert).getByTestId("evidence-chat-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "timeout");
    expect(hint).toHaveTextContent(
      "Model timeout — retry or switch to faster model.",
    );
    expect(alert).toHaveTextContent(
      "Request timed out after 45s while waiting for model",
    );
  });

  it("10. renders auth hint and detail on 401/403 API key failure", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("401 Unauthorized: invalid API key for selected provider"),
    );

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    const hint = within(alert).getByTestId("evidence-chat-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "auth");
    expect(hint).toHaveTextContent(
      "API key or provider auth issue — check Settings.",
    );
    expect(alert).toHaveTextContent(
      "401 Unauthorized: invalid API key for selected provider",
    );
  });

  it("11. renders generic hint for unknown Error and non-Error rejections cleanly", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockRejectedValueOnce(new Error("Unexpected schema mismatch"))
      .mockRejectedValueOnce(null);

    const { rerender } = renderWithQuery(
      <SignalEvidenceChat cardId={101} ticker="NVDA" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    let alert = await screen.findByTestId("evidence-chat-error-recovery");
    let hint = within(alert).getByTestId("evidence-chat-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "generic");
    expect(hint).toHaveTextContent(
      "Evidence chat failed — check engine and retry.",
    );
    expect(alert).toHaveTextContent("Unexpected schema mismatch");

    // Non-Error rejection (null) on another card renders generic hint without blank detail row
    rerender(<SignalEvidenceChat cardId={202} ticker="MSFT" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    alert = await screen.findByTestId("evidence-chat-error-recovery");
    hint = within(alert).getByTestId("evidence-chat-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "generic");
    expect(hint).toHaveTextContent(
      "Evidence chat failed — check engine and retry.",
    );
    expect(
      within(alert).queryByTestId("evidence-chat-error-detail"),
    ).not.toBeInTheDocument();
  });
});

// ── 3. 1-Click Retry, Pending Disable, Card Isolation & Settings Link (6 tests)

describe("SignalEvidenceChat 1-click Retry, pending guard, card isolation & Settings link", () => {
  it("12. clicking Retry fires playDeskSound('tick'), re-submits exact failed question without duplicating user bubble, and clears error on recovery", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    vi.mocked(api.askSignalEvidence)
      .mockRejectedValueOnce(new Error("Connection refused on port 11434"))
      .mockResolvedValueOnce({
        answer: "CoWoS allocation expanded +18% QoQ in supplier checks.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    // Activate 3-Bullet Brief style so we verify the exact styled failed question is re-sent
    fireEvent.click(screen.getByTestId("evidence-chat-style-bullets"));
    soundSpy.mockClear();

    const input = screen.getByLabelText("Evidence question");
    fireEvent.change(input, {
      target: { value: "Verify CoWoS backlog growth?" },
    });
    fireEvent.submit(input.closest("form")!);

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    const retryBtn = within(alert).getByTestId("evidence-chat-retry-btn");
    expect(retryBtn).toHaveTextContent("Retry");
    expect(retryBtn).not.toBeDisabled();

    const firstPayload = vi.mocked(api.askSignalEvidence).mock.calls[0]?.[1];
    expect(firstPayload?.question).toContain("Verify CoWoS backlog growth?");
    expect(firstPayload?.question).toContain("3 concise, scannable bullet points");

    fireEvent.click(retryBtn);

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledTimes(2);
    });
    expect(api.askSignalEvidence).toHaveBeenNthCalledWith(
      2,
      101,
      firstPayload,
    );

    // Error alert clears cleanly and recovered answer renders without duplicating the user bubble
    await waitFor(() => {
      expect(
        screen.queryByTestId("evidence-chat-error-recovery"),
      ).not.toBeInTheDocument();
    });
    expect(
      await screen.findByText(
        "CoWoS allocation expanded +18% QoQ in supplier checks.",
      ),
    ).toBeInTheDocument();

    const log = screen.getByRole("log", { name: /evidence chat messages/i });
    expect(
      within(log).getAllByText("Verify CoWoS backlog growth?"),
    ).toHaveLength(1);
  });

  it("13. disables Retry while request is pending to prevent double submission and updates classification if retry also fails", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    let rejectRetry!: (reason?: unknown) => void;
    const pendingRetry = new Promise<
      Awaited<ReturnType<typeof api.askSignalEvidence>>
    >((_resolve, reject) => {
      rejectRetry = reject;
    });

    vi.mocked(api.askSignalEvidence)
      .mockRejectedValueOnce(new Error("HTTP 429 rate limit exceeded"))
      .mockReturnValueOnce(pendingRetry);

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const retryBtn = await screen.findByTestId("evidence-chat-retry-btn");
    expect(retryBtn).not.toBeDisabled();

    soundSpy.mockClear();
    fireEvent.click(retryBtn);

    // While pending: Retry button is disabled and blocks duplicate calls
    await waitFor(() => {
      expect(screen.getByTestId("evidence-chat-retry-btn")).toBeDisabled();
    });
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(api.askSignalEvidence).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByTestId("evidence-chat-retry-btn"));
    expect(api.askSignalEvidence).toHaveBeenCalledTimes(2);
    expect(soundSpy).toHaveBeenCalledTimes(1);

    // Retry rejects with timeout -> classification updates and Retry re-enables
    await act(async () => {
      rejectRetry(new Error("Model timeout after 45s"));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("evidence-chat-error-hint"),
      ).toHaveAttribute("data-error-category", "timeout");
    });
    expect(screen.getByTestId("evidence-chat-retry-btn")).not.toBeDisabled();
  });

  it("14. renders a direct non-nested Settings → link (href='/settings') with solid Light/Dark surface", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("401 Unauthorized: API key missing"),
    );

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    const settingsLink = within(alert).getByTestId(
      "evidence-chat-settings-link",
    );

    expect(settingsLink.tagName).toBe("A");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
    expect(settingsLink.closest("button")).toBeNull();
    expect(settingsLink.querySelector("button, a")).toBeNull();
    expect(settingsLink.className).toContain("bg-white");
    expect(settingsLink.className).toContain("dark:bg-[#161e2e]");
    expect(settingsLink.className).toContain("hover:border-[var(--al-gold)]");
    expect(settingsLink.className).toContain("hover:bg-[#fef9eb]");
    expect(settingsLink.className).toContain("dark:hover:bg-[#241d0c]");
  });

  it("15. hides stale card errors immediately when cardId changes (101 -> 202 and 101 -> null) without useEffect setState", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("provider_offline: Ollama not running"),
    );

    const { rerender } = renderWithQuery(
      <SignalEvidenceChat cardId={101} ticker="NVDA" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    expect(
      await screen.findByTestId("evidence-chat-error-recovery"),
    ).toBeInTheDocument();

    // Switching to another signal card hides card 101's error cleanly
    rerender(<SignalEvidenceChat cardId={202} ticker="0700.HK" />);
    expect(
      screen.queryByTestId("evidence-chat-error-recovery"),
    ).not.toBeInTheDocument();

    // Switching to null cardId also keeps stale errors hidden
    rerender(<SignalEvidenceChat cardId={null} ticker="0700.HK" />);
    expect(
      screen.queryByTestId("evidence-chat-error-recovery"),
    ).not.toBeInTheDocument();
  });

  it("16. clears error recovery bar on Clear thread and when submitting a brand-new question", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockRejectedValueOnce(new Error("Model timeout"))
      .mockRejectedValueOnce(new Error("429 quota exceeded"))
      .mockResolvedValueOnce({
        answer: "Fresh question succeeded cleanly.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    // 1. Trigger error, then click Clear thread
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    expect(
      await screen.findByTestId("evidence-chat-error-recovery"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("chat-clear-btn"));
    expect(
      screen.queryByTestId("evidence-chat-error-recovery"),
    ).not.toBeInTheDocument();

    // 2. Trigger another error, then submit a brand-new question
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    expect(
      await screen.findByTestId("evidence-chat-error-recovery"),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Which claims are verified?" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByTestId("evidence-chat-error-recovery"),
      ).not.toBeInTheDocument();
    });
    expect(
      await screen.findByText("Fresh question succeeded cleanly."),
    ).toBeInTheDocument();
  });

  it("17. supports compact drawer mode (compact showHeader={false}) with HKEX 0700.HK HK$ retry recovery", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockRejectedValueOnce(new Error("Ollama offline on port 11434"))
      .mockResolvedValueOnce({
        answer: "HK$375.00 support aligns with 50-day SMA and buyback pace.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    renderWithQuery(
      <SignalEvidenceChat
        cardId={205}
        ticker="0700.HK"
        compact
        showHeader={false}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Key HK$ support & invalidation?" }),
    );

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    expect(within(alert).getByTestId("evidence-chat-error-hint")).toHaveAttribute(
      "data-error-category",
      "engine_offline",
    );

    fireEvent.click(within(alert).getByTestId("evidence-chat-retry-btn"));

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenNthCalledWith(
        2,
        205,
        expect.objectContaining({
          question: "Key HK$ support & invalidation?",
        }),
      );
    });
    expect(
      await screen.findByText(
        "HK$375.00 support aligns with 50-day SMA and buyback pace.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId("evidence-chat-error-recovery"),
    ).not.toBeInTheDocument();
  });
});

// ── 4. Solid Light/Dark Craft, Mobile 390×844 & Static Guardrails (3 tests) ──

describe("SignalEvidenceChat error recovery craft, mobile 390×844 & static guardrails", () => {
  it("18. enforces solid opaque Light/Dark error surface (zero bg-red-500/10), brushed-gold Retry pill, and print:hidden", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error("Connection refused: local Ollama offline"),
    );

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    expect(alert.className).toContain("al-print-hide");
    expect(alert.className).toContain("print:hidden");
    expect(alert.className).toContain("border-rose-300");
    expect(alert.className).toContain("dark:border-rose-800");
    expect(alert.className).toContain("bg-rose-50");
    expect(alert.className).toContain("text-rose-800");
    expect(alert.className).toContain("dark:bg-[#2a1219]");
    expect(alert.className).toContain("dark:text-rose-200");
    expect(alert.className).not.toContain("bg-red-500/10");
    expect(alert.className).not.toContain("dark:bg-red-500/10");

    const retryBtn = within(alert).getByTestId("evidence-chat-retry-btn");
    for (const token of GOLD_ACTIVE_PILL_CLASSES) {
      expect(retryBtn.className).toContain(token);
    }
  });

  it("19. enforces mobile 390×844 wrap classes, zero duplicate checkmarks, zero nested interactives, and zero glass/blur in DOM", async () => {
    vi.mocked(api.askSignalEvidence).mockRejectedValueOnce(
      new Error(
        "ECONNREFUSED https://very-long-upstream-provider-endpoint.internal/v1/chat/completions",
      ),
    );

    const { container } = renderWithQuery(
      <SignalEvidenceChat cardId={101} ticker="NVDA" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    const alert = await screen.findByTestId("evidence-chat-error-recovery");
    expect(alert.className).toContain("flex");
    expect(alert.className).toContain("min-w-0");
    expect(alert.className).toContain("max-w-full");
    expect(alert.className).toContain("flex-wrap");
    expect(alert.className).toContain("items-center");
    expect(alert.className).toContain("justify-between");
    expect(alert.className).toContain("gap-2");

    const actions = within(alert).getByTestId("evidence-chat-error-actions");
    expect(actions.className).toContain("flex");
    expect(actions.className).toContain("min-w-0");
    expect(actions.className).toContain("max-w-full");
    expect(actions.className).toContain("flex-wrap");
    expect(actions.className).toContain("items-center");
    expect(actions.className).toContain("gap-2");

    const hint = within(alert).getByTestId("evidence-chat-error-hint");
    const detail = within(alert).getByTestId("evidence-chat-error-detail");
    expect(hint.className).toContain("min-w-0");
    expect(hint.className).toContain("break-words");
    expect(detail.className).toContain("min-w-0");
    expect(detail.className).toContain("break-words");

    // Zero duplicate checkmarks and zero nested interactive controls
    expect(alert.textContent).not.toContain("✓");
    expect(
      alert.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    // Zero .al-glass or backdrop-blur anywhere in rendered component tree
    expect(container.querySelector(`.${FORBIDDEN_GLASS}`)).toBeNull();
    const nodes = [container, ...Array.from(container.querySelectorAll("*"))];
    for (const node of nodes) {
      const cls = node.getAttribute("class") ?? "";
      expect(cls).not.toContain(FORBIDDEN_GLASS);
      expect(cls).not.toContain(FORBIDDEN_BLUR);
    }
  });

  it("20. static source guardrail: zero .al-glass, zero backdrop-blur, zero setState in useEffect, zero translucent red-500/10, and zero private paths", () => {
    const componentPath = path.resolve(
      __dirname,
      "../components/SignalEvidenceChat.tsx",
    );
    const raw = fs.readFileSync(componentPath, "utf8");
    const code = stripTsxComments(raw);

    expect(raw).not.toContain(FORBIDDEN_GLASS);
    expect(raw).not.toContain(FORBIDDEN_BLUR);
    expect(raw).not.toContain("bg-red-500/10");
    expect(raw).not.toContain(FORBIDDEN_WIN_PATH);
    expect(raw).not.toContain(FORBIDDEN_MAC_PATH);
    expect(raw).not.toContain(FORBIDDEN_HOME_PATH);
    expect(raw.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);

    // Ensure zero setState calls inside any useEffect body in SignalEvidenceChat.tsx
    const effectBodies = extractUseEffectBodies(code);
    for (const body of effectBodies) {
      expect(body).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }
  });
});
