/**
 * 251st Vitest Suite — Cycle 206 Track 206A (20 focused tests):
 * `FullResearchDossierPanel` Error Classification (`classifyDossierError`),
 * solid-opaque pre-generation & `Regenerate` error recovery alert
 * (`dossier-generate-error-recovery`), 1-click brushed-gold `Retry Generate`,
 * and direct non-nested `Settings →` recovery link.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  classifyDossierError,
  FullResearchDossierPanel,
} from "@/components/FullResearchDossierPanel";
import * as api from "@/lib/api";
import type { TickerDossier } from "@/lib/api";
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

vi.mock("@/lib/api", () => ({
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

function makeDossier(overrides: Partial<TickerDossier> = {}): TickerDossier {
  return {
    id: 206,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 4.1,
    evidence_score_pct: 93,
    executive_summary:
      "NVDA retains a BULLISH desk consensus supported by verified CoWoS demand.",
    full_markdown: "# NVDA Research Dossier\n\nFull markdown body.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Consensus overview.",
        markdown: "Hyperscaler demand stays resilient above SMA50.",
        word_count: 240,
        key_takeaway: "NVDA screens BULLISH with durable margin support.",
      },
      {
        id: "premortem-risks",
        title: "Pre-Mortem & Key Risks",
        summary: "Downside guardrails.",
        markdown: "Export licensing headlines remain the main risk factor.",
        word_count: 190,
      },
    ],
    scenarios: [
      {
        case: "Bull",
        probability_pct: 35,
        target_price: 224.0,
        expected_return_pct: 14.05,
        trigger: "Sustained breakout above resistance.",
        invalidation: "Close below SMA50.",
      },
      {
        case: "Base",
        probability_pct: 45,
        target_price: 208.0,
        expected_return_pct: 5.91,
        trigger: "In-line quarterly rack ramp.",
        invalidation: "Close below $190.00.",
      },
      {
        case: "Bear",
        probability_pct: 20,
        target_price: 178.0,
        expected_return_pct: -9.37,
        trigger: "Capex pause.",
        invalidation: "Reclaim $208.00.",
      },
    ],
    audit_claims: [
      {
        claim: "NVDA Spot Price",
        claimed_value: "$196.40",
        observed_value: "$196.40",
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: "Yahoo Finance OHLCV",
        status: "VERIFIED",
      },
    ],
    evidence_math: [
      {
        key: "price_data",
        label: "Price Data Quality",
        earned: 2.0,
        max: 2.0,
        note: "Live OHLCV verified",
      },
    ],
    raw_data_locker: {
      prices: [{ ticker: "NVDA", price: 196.4, currency: "USD" }],
      technicals: [],
      filings: [],
      news_macro: [],
    },
    outcome_receipt: null,
    sources: [],
    source_card_ids: [101, 102, 103, 104],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-25T10:00:00Z",
    ...overrides,
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderPanel(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests for classifyDossierError (7 tests) ────────────────────

describe("classifyDossierError pure unit tests", () => {
  it("1. classifies engine_offline errors (provider_offline, connection refused, ECONNREFUSED, 11434, Ollama down)", () => {
    const samples = [
      new Error("provider_offline: no active LLM reachable"),
      new Error("Connection refused while calling local inference"),
      new Error("connect ECONNREFUSED 127.0.0.1:11434"),
      new Error("Ollama server not running"),
      new Error("Failed to fetch dossier endpoint"),
    ];

    for (const err of samples) {
      expect(classifyDossierError(err)).toEqual({
        category: "engine_offline",
        hint: "Engine offline — start Ollama or switch provider.",
      });
    }
  });

  it("2. classifies rate_limit errors (HTTP 429, rate limit, too many requests, quota)", () => {
    const samples = [
      new Error("HTTP 429 Too Many Requests from upstream provider"),
      new Error("Provider rate_limit triggered for synthesis"),
      new Error("Monthly quota exceeded for account"),
      new Error("Provider overloaded — retry shortly"),
    ];

    for (const err of samples) {
      expect(classifyDossierError(err)).toEqual({
        category: "rate_limit",
        hint: "Rate limit hit — retry in a moment.",
      });
    }
  });

  it("3. classifies timeout errors (timeout, timed out, deadline, 504) including Ollama timeout precedence", () => {
    const samples = [
      new Error("Request timed out after 120s"),
      new Error("Upstream model timeout waiting for completion"),
      new Error("HTTP 504 Gateway deadline exceeded"),
      new Error("Ollama generation timed out after 90s"),
    ];

    for (const err of samples) {
      expect(classifyDossierError(err)).toEqual({
        category: "timeout",
        hint: "Model timeout — retry or switch to faster model.",
      });
    }
  });

  it("4. classifies auth errors (401, 403, unauthorized, forbidden, invalid API key, auth rejected)", () => {
    const samples = [
      new Error("HTTP 401 Unauthorized: invalid API key"),
      new Error("403 Forbidden from model provider"),
      new Error("Missing API_KEY for configured provider"),
      new Error("Provider auth rejected credentials"),
    ];

    for (const err of samples) {
      expect(classifyDossierError(err)).toEqual({
        category: "auth",
        hint: "API key or provider auth issue — check Settings.",
      });
    }
  });

  it("5. falls back cleanly to generic category and hint for unrecognized Error messages", () => {
    const samples = [
      new Error("Unexpected JSON synthesis parse failure"),
      new Error("Stage-2 ledger writer encountered internal error 500"),
      new Error("   "),
    ];

    for (const err of samples) {
      expect(classifyDossierError(err)).toEqual({
        category: "generic",
        hint: "Dossier generation failed — check engine and retry.",
      });
    }
  });

  it("6. handles non-Error inputs safely (strings, error-like objects, null, undefined, numbers, empty objects)", () => {
    expect(classifyDossierError("provider_offline")).toEqual({
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider.",
    });
    expect(classifyDossierError({ detail: "HTTP 429 quota exceeded" })).toEqual({
      category: "rate_limit",
      hint: "Rate limit hit — retry in a moment.",
    });
    expect(classifyDossierError({ message: "401 Unauthorized" })).toEqual({
      category: "auth",
      hint: "API key or provider auth issue — check Settings.",
    });
    expect(classifyDossierError({ error: "Model timed out" })).toEqual({
      category: "timeout",
      hint: "Model timeout — retry or switch to faster model.",
    });

    for (const nonError of [null, undefined, 500, false, {}, { detail: "  " }]) {
      expect(classifyDossierError(nonError)).toEqual({
        category: "generic",
        hint: "Dossier generation failed — check engine and retry.",
      });
    }
  });

  it("7. classifies standalone Ollama / offline errors as engine_offline without misclassifying unrelated text", () => {
    expect(classifyDossierError(new Error("Ollama daemon exited unexpectedly"))).toEqual({
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider.",
    });
    expect(classifyDossierError(new Error("Local provider is offline"))).toEqual({
      category: "engine_offline",
      hint: "Engine offline — start Ollama or switch provider.",
    });
    expect(classifyDossierError(new Error("Author metadata missing in filing"))).toEqual({
      category: "generic",
      hint: "Dossier generation failed — check engine and retry.",
    });
  });
});

// ── 2. Pre-Generation Failure & 1-Click Retry Recovery (6 tests) ─────────────

describe("FullResearchDossierPanel pre-generation error recovery", () => {
  it("8. pre-generation engine_offline failure renders dossier-generate-error-recovery with classified hint, raw message, Retry Generate & Settings →", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier).mockRejectedValueOnce(
      new Error("provider_offline: ECONNREFUSED 127.0.0.1:11434"),
    );

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    const genBtn = await screen.findByRole("button", {
      name: /Generate Full Research Dossier/i,
    });
    fireEvent.click(genBtn);

    const alert = await screen.findByTestId("dossier-generate-error-recovery");
    expect(alert).toHaveAttribute("role", "alert");

    const hint = within(alert).getByTestId("dossier-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "engine_offline");
    expect(hint).toHaveTextContent(
      "Engine offline — start Ollama or switch provider.",
    );

    const raw = within(alert).getByTestId("dossier-error-raw");
    expect(raw).toHaveTextContent(
      "provider_offline: ECONNREFUSED 127.0.0.1:11434",
    );

    const retryBtn = within(alert).getByTestId("dossier-retry-generate-btn");
    expect(retryBtn).toBeEnabled();
    expect(retryBtn).toHaveTextContent("Retry Generate");

    const settingsLink = within(alert).getByTestId("dossier-error-settings-link");
    expect(settingsLink).toHaveAttribute("href", "/settings");
    expect(settingsLink).toHaveTextContent("Settings →");
  });

  it("9. pre-generation rate_limit and auth failures expose accurate categories, hints, and Settings → link", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("HTTP 429 rate limit exceeded"))
      .mockRejectedValueOnce(new Error("HTTP 401 invalid API key"));

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const hint = await screen.findByTestId("dossier-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "rate_limit");
    expect(hint).toHaveTextContent("Rate limit hit — retry in a moment.");
    expect(screen.getByTestId("dossier-error-raw")).toHaveTextContent(
      "HTTP 429 rate limit exceeded",
    );

    // Retry hits an auth error -> banner classifies as auth cleanly
    fireEvent.click(screen.getByTestId("dossier-retry-generate-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("dossier-error-hint")).toHaveAttribute(
        "data-error-category",
        "auth",
      );
    });
    expect(screen.getByTestId("dossier-error-hint")).toHaveTextContent(
      "API key or provider auth issue — check Settings.",
    );
    expect(screen.getByTestId("dossier-error-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );
  });

  it("10. omits duplicate or blank raw error text and renders generic fallback for non-Error rejections", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(null)
      .mockRejectedValueOnce(
        new Error("Rate limit hit — retry in a moment."),
      );

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const alert = await screen.findByTestId("dossier-generate-error-recovery");
    expect(within(alert).getByTestId("dossier-error-hint")).toHaveAttribute(
      "data-error-category",
      "generic",
    );
    expect(within(alert).getByTestId("dossier-error-hint")).toHaveTextContent(
      "Dossier generation failed — check engine and retry.",
    );
    expect(within(alert).queryByTestId("dossier-error-raw")).toBeNull();

    // Error whose raw message is identical to classified hint suppresses redundant raw line
    fireEvent.click(screen.getByTestId("dossier-retry-generate-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("dossier-error-hint")).toHaveAttribute(
        "data-error-category",
        "rate_limit",
      );
    });
    expect(screen.queryByTestId("dossier-error-raw")).toBeNull();
  });

  it("11. clicking Retry Generate fires playDeskSound('tick'), re-invokes generateTickerDossier, and clears the error on recovery", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("Request timed out after 90s"))
      .mockResolvedValueOnce(makeDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const hint = await screen.findByTestId("dossier-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "timeout");
    expect(api.generateTickerDossier).toHaveBeenCalledTimes(1);
    expect(api.generateTickerDossier).toHaveBeenLastCalledWith("NVDA");

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("dossier-retry-generate-btn"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(api.generateTickerDossier).toHaveBeenCalledTimes(2);
    expect(api.generateTickerDossier).toHaveBeenLastCalledWith("NVDA");
    expect(screen.queryByTestId("dossier-generate-error-recovery")).toBeNull();
  });

  it("12. disables Retry Generate while retry is pending, prevents double-invocation, and re-enables cleanly on subsequent failure", async () => {
    const pendingRetry = createDeferred<TickerDossier>();
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("Connection refused on 11434"))
      .mockImplementationOnce(() => pendingRetry.promise);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const retryBtn = await screen.findByTestId("dossier-retry-generate-btn");
    expect(retryBtn).toBeEnabled();

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByTestId("dossier-retry-generate-btn")).toBeDisabled();
    });
    expect(screen.getByTestId("dossier-retry-generate-btn")).toHaveAttribute(
      "aria-busy",
      "true",
    );

    // Extra click while disabled does not double-invoke generateTickerDossier
    fireEvent.click(screen.getByTestId("dossier-retry-generate-btn"));
    expect(api.generateTickerDossier).toHaveBeenCalledTimes(2);

    // Rejecting pending retry updates category and re-enables Retry Generate
    pendingRetry.reject(new Error("HTTP 504 model timeout"));
    await waitFor(() => {
      expect(screen.getByTestId("dossier-retry-generate-btn")).toBeEnabled();
    });
    expect(screen.getByTestId("dossier-error-hint")).toHaveAttribute(
      "data-error-category",
      "timeout",
    );
  });

  it("13. scopes generate errors by ticker so switching NVDA -> 0700.HK clears stale alerts with zero setState-in-effect", async () => {
    const slowNvdaFailure = createDeferred<TickerDossier>();
    vi.mocked(api.fetchTickerDossier)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("provider_offline"))
      .mockImplementationOnce(() => slowNvdaFailure.promise);

    const { rerender, queryClient } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );
    await screen.findByTestId("dossier-generate-error-recovery");

    // Start a slow retry on NVDA, then switch to 0700.HK before it rejects
    fireEvent.click(screen.getByTestId("dossier-retry-generate-btn"));
    rerender(
      <QueryClientProvider client={queryClient}>
        <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/Synthesize Full Institutional Dossier for 0700\.HK/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("dossier-generate-error-recovery")).toBeNull();

    // Even when the prior NVDA promise rejects later, 0700.HK stays clean
    slowNvdaFailure.reject(new Error("401 Unauthorized"));
    await waitFor(() => {
      expect(screen.queryByTestId("dossier-generate-error-recovery")).toBeNull();
    });
  });
});

// ── 3. Generated-Dossier Regenerate Failure Recovery (4 tests) ───────────────

describe("FullResearchDossierPanel generated-dossier Regenerate error recovery", () => {
  it("14. Regenerate failure surfaces dossier-generate-error-recovery while keeping the previously loaded dossier readable", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    vi.mocked(api.generateTickerDossier).mockRejectedValueOnce(
      new Error("HTTP 429 Too Many Requests — rate limit reached"),
    );

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Regenerate$/i }));

    const alert = await screen.findByTestId("dossier-generate-error-recovery");
    expect(alert).toHaveAttribute("role", "alert");
    expect(within(alert).getByTestId("dossier-error-hint")).toHaveAttribute(
      "data-error-category",
      "rate_limit",
    );
    expect(within(alert).getByTestId("dossier-error-hint")).toHaveTextContent(
      "Rate limit hit — retry in a moment.",
    );
    expect(within(alert).getByTestId("dossier-error-raw")).toHaveTextContent(
      "HTTP 429 Too Many Requests — rate limit reached",
    );
    expect(within(alert).getByTestId("dossier-retry-generate-btn")).toBeEnabled();
    expect(within(alert).getByTestId("dossier-error-settings-link")).toHaveAttribute(
      "href",
      "/settings",
    );

    // Previously loaded dossier content remains completely readable
    expect(
      screen.getByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.getByTestId("dossier-executive-bottom-line")).toHaveTextContent(
      /NVDA retains a BULLISH desk consensus/i,
    );
    expect(
      screen.getByText("Executive Summary & Investment Thesis"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("$224.00").length).toBeGreaterThan(0);
  });

  it("15. clicking Retry Generate inside reader view plays tick, refreshes dossier on success, and dismisses the error bar", async () => {
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);
    const initialDossier = makeDossier({
      executive_summary: "Initial persisted Stage-2 thesis for NVDA.",
    });
    const refreshedDossier = makeDossier({
      id: 207,
      evidence_score_pct: 96,
      executive_summary: "Refreshed Stage-2 thesis after clean recovery.",
      generated_at: "2026-12-25T11:30:00Z",
    });

    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(initialDossier);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("Ollama connection refused"))
      .mockResolvedValueOnce(refreshedDossier);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    expect(
      await screen.findByTestId("dossier-executive-bottom-line"),
    ).toHaveTextContent(/Initial persisted Stage-2 thesis/i);

    fireEvent.click(screen.getByRole("button", { name: /^Regenerate$/i }));
    await screen.findByTestId("dossier-generate-error-recovery");

    soundSpy.mockClear();
    fireEvent.click(screen.getByTestId("dossier-retry-generate-btn"));

    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");

    await waitFor(() => {
      expect(screen.queryByTestId("dossier-generate-error-recovery")).toBeNull();
    });
    expect(screen.getByTestId("dossier-executive-bottom-line")).toHaveTextContent(
      /Refreshed Stage-2 thesis after clean recovery/i,
    );
    expect(api.generateTickerDossier).toHaveBeenCalledTimes(2);
    expect(api.generateTickerDossier).toHaveBeenLastCalledWith("NVDA");
  });

  it("16. disables Retry Generate while Regenerate retry is pending and preserves HKEX 0700.HK reader state", async () => {
    const hkDossier = makeDossier({
      id: 700,
      ticker: "0700.HK",
      executive_summary: "Tencent (0700.HK) holds steady buyback momentum.",
      scenarios: [
        {
          case: "Bull",
          probability_pct: 40,
          target_price: 448.0,
          expected_return_pct: 15.34,
          trigger: "WeChat ad yield expansion.",
          invalidation: "Close below HK$374.00.",
        },
      ],
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
    });
    const pendingRetry = createDeferred<TickerDossier>();

    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(hkDossier);
    vi.mocked(api.generateTickerDossier)
      .mockRejectedValueOnce(new Error("403 Forbidden: API key expired"))
      .mockImplementationOnce(() => pendingRetry.promise);

    renderPanel(<FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />);

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Regenerate$/i }));

    const hint = await screen.findByTestId("dossier-error-hint");
    expect(hint).toHaveAttribute("data-error-category", "auth");

    fireEvent.click(screen.getByTestId("dossier-retry-generate-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("dossier-retry-generate-btn")).toBeDisabled();
    });

    // Existing HKEX dossier stays mounted & readable while pending
    expect(screen.getAllByText("HK$448.00").length).toBeGreaterThan(0);

    pendingRetry.resolve(hkDossier);
    await waitFor(() => {
      expect(screen.queryByTestId("dossier-generate-error-recovery")).toBeNull();
    });
  });

  it("17. switching from a failed Regenerate on NVDA to a loaded 0700.HK dossier clears the alert immediately", async () => {
    const nvdaDossier = makeDossier({ ticker: "NVDA" });
    const hkDossier = makeDossier({
      id: 701,
      ticker: "0700.HK",
      executive_summary: "0700.HK Stage-2 dossier intact.",
      raw_data_locker: {
        prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
        technicals: [],
        filings: [],
        news_macro: [],
      },
    });

    vi.mocked(api.fetchTickerDossier)
      .mockResolvedValueOnce(nvdaDossier)
      .mockResolvedValueOnce(hkDossier);
    vi.mocked(api.generateTickerDossier).mockRejectedValueOnce(
      new Error("Model timed out"),
    );

    const { rerender, queryClient } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );

    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Regenerate$/i }));
    await screen.findByTestId("dossier-generate-error-recovery");

    rerender(
      <QueryClientProvider client={queryClient}>
        <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText(/0700\.HK Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("dossier-generate-error-recovery")).toBeNull();
  });
});

// ── 4. Solid Light/Dark, Brushed-Gold, Print, Mobile 390x844 & Craft Guards ──

describe("Cycle 206A — Solid Light/Dark contrast, print, mobile 390x844 & craft guards", () => {
  it("18. enforces solid Light/Dark error surfaces, brushed-gold Retry Generate standard, opaque Settings → button, and print:hidden", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier).mockRejectedValueOnce(
      new Error("provider_offline: Ollama unavailable"),
    );

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const alert = await screen.findByTestId("dossier-generate-error-recovery");
    expect(alert.className).toContain("al-print-hide");
    expect(alert.className).toContain("print:hidden");
    expect(alert.className).toContain("border-rose-300");
    expect(alert.className).toContain("dark:border-rose-800");
    expect(alert.className).toContain("bg-rose-50");
    expect(alert.className).toContain("text-rose-800");
    expect(alert.className).toContain("dark:bg-[#2a1219]");
    expect(alert.className).toContain("dark:text-rose-200");

    const retryBtn = screen.getByTestId("dossier-retry-generate-btn");
    expect(retryBtn.className).toContain("al-print-hide");
    expect(retryBtn.className).toContain("print:hidden");
    expect(retryBtn.className).toContain("border-[var(--al-gold)]");
    expect(retryBtn.className).toContain("bg-[#fef9eb]");
    expect(retryBtn.className).toContain("text-[#7c5a00]");
    expect(retryBtn.className).toContain("dark:bg-[#241d0c]");
    expect(retryBtn.className).toContain("dark:text-[#f5d57a]");

    const settingsLink = screen.getByTestId("dossier-error-settings-link");
    expect(settingsLink.className).toContain("al-print-hide");
    expect(settingsLink.className).toContain("print:hidden");
    expect(settingsLink.className).toContain("border-[var(--al-outline)]");
    expect(settingsLink.className).toContain("bg-white");
    expect(settingsLink.className).toContain("text-[var(--al-on-surface)]");
    expect(settingsLink.className).toContain("dark:bg-[#161e2e]");
  });

  it("19. enforces mobile 390x844 overflow-safe wrap classes and zero nested interactives in pre-gen and generated-dossier views", async () => {
    // Pre-generation view
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(null);
    vi.mocked(api.generateTickerDossier).mockRejectedValueOnce(
      new Error("Connection refused while generating dossier"),
    );

    const preGen = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: /Generate Full Research Dossier/i,
      }),
    );

    const preAlert = await screen.findByTestId("dossier-generate-error-recovery");
    expect(preAlert.className).toContain("min-w-0");
    expect(preAlert.className).toContain("max-w-full");
    expect(preAlert.className).toContain("flex-wrap");

    const preActionGroup = screen.getByTestId("dossier-error-settings-link")
      .parentElement as HTMLElement;
    expect(preActionGroup.className).toContain("min-w-0");
    expect(preActionGroup.className).toContain("max-w-full");
    expect(preActionGroup.className).toContain("flex-wrap");

    expect(preGen.container.querySelector("a button")).toBeNull();
    expect(preGen.container.querySelector("button a")).toBeNull();
    expect(preGen.container.querySelector("a a")).toBeNull();
    expect(preGen.container.querySelector("button button")).toBeNull();
    preGen.unmount();

    // Generated-dossier reader view
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    vi.mocked(api.generateTickerDossier).mockRejectedValueOnce(
      new Error("HTTP 429 quota hit"),
    );

    const reader = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    expect(
      await screen.findByText(/NVDA Institutional Initiation Dossier/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Regenerate$/i }));

    const readerAlert = await screen.findByTestId(
      "dossier-generate-error-recovery",
    );
    expect(readerAlert.className).toContain("min-w-0");
    expect(readerAlert.className).toContain("max-w-full");
    expect(readerAlert.className).toContain("flex-wrap");
    expect(reader.container.querySelector("a button")).toBeNull();
    expect(reader.container.querySelector("button a")).toBeNull();
    expect(reader.container.querySelector("a a")).toBeNull();
    expect(reader.container.querySelector("button button")).toBeNull();
  });

  it("20. enforces zero .al-glass, zero backdrop-blur, zero setState in useEffect, zero duplicate checkmarks, and zero private paths", () => {
    const componentSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/components/FullResearchDossierPanel.tsx"),
      "utf8",
    );
    const testSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/tests/dossier-error-recovery.test.tsx"),
      "utf8",
    );

    const forbiddenGlass = ["al", "glass"].join("-");
    const forbiddenBlur = ["backdrop", "blur"].join("-");
    expect(componentSource).not.toMatch(new RegExp(`\\b${forbiddenGlass}\\b`));
    expect(componentSource).not.toMatch(new RegExp(`\\b${forbiddenBlur}\\b`));
    expect(componentSource).not.toContain("✓✓");

    // Zero setState inside useEffect blocks in FullResearchDossierPanel.tsx
    const effectBlocks =
      componentSource.match(/useEffect\s*\([\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)/g) ??
      [];
    expect(effectBlocks.length).toBeGreaterThan(0);
    for (const block of effectBlocks) {
      expect(block).not.toMatch(/\bset[A-Z]\w*\s*\(/);
    }

    // Zero private machine paths in component or test source
    const winUsersSegment = ["[A-Za-z]:\\\\", "Users", "\\\\"].join("");
    const macUsersSegment = ["/", "Users", "/"].join("");
    const linuxHomeSegment = ["/", "home", "/"].join("");
    const privatePathPattern = new RegExp(
      `(?:${winUsersSegment}|${macUsersSegment}|${linuxHomeSegment})`,
    );
    expect(componentSource).not.toMatch(privatePathPattern);
    expect(testSource).not.toMatch(privatePathPattern);
  });
});
