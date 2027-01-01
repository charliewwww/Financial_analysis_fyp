/**
 * 146th Vitest suite — Cycle 168 Track 168A (18 focused tests):
 * FullResearchDossierPanel Audit Claim Filter (`All` / `Verified` / `Warnings`),
 * 1-Click `Copy Claims (.md)` Markdown Receipt, and Claim-Specific `Challenge` Prompt.
 * - 7 pure unit tests for `filterAuditClaims` & `buildAuditClaimsMarkdown`
 * - 11 component tests for `ClaimVerificationTable` filter strip, copy feedback,
 *   timer unmount cleanup, ticker-switch reset, `Challenge` dispatch, HKEX `.HK`,
 *   print/mobile hygiene, and zero `.al-glass` / `backdrop-blur` / `.al-chip-btn`.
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
  buildAuditClaimsMarkdown,
  filterAuditClaims,
  FullResearchDossierPanel,
  type AuditClaimFilterMode,
} from "@/components/FullResearchDossierPanel";
import * as api from "@/lib/api";
import type { DossierAuditClaim, TickerDossier } from "@/lib/api";
import {
  OPEN_EVIDENCE_CHAT_EVENT,
  type OpenEvidenceChatDetail,
} from "@/lib/chat-events";
import * as deskAudio from "@/lib/desk-audio";

vi.mock("@/lib/api", () => ({
  fetchTickerDossier: vi.fn(),
  generateTickerDossier: vi.fn(),
}));

const MIXED_AUDIT_CLAIMS: DossierAuditClaim[] = [
  {
    claim: "NVDA Spot Price",
    claimed_value: "$196.40",
    observed_value: "$196.40",
    delta: "0.00%",
    tolerance_rule: "±1.0% spot",
    source: "Yahoo Finance OHLCV",
    status: "VERIFIED",
  },
  {
    claim: "NVDA 50-day SMA",
    claimed_value: "$192.10",
    observed_value: "$192.10",
    delta: "0.00%",
    tolerance_rule: "±1.0% SMA",
    source: "Yahoo Finance Technicals",
    status: "VERIFIED",
  },
  {
    claim: "NVDA RSI(14)",
    claimed_value: "61.5",
    observed_value: "54.2",
    delta: "+7.3 pts",
    tolerance_rule: "±0.5 RSI",
    source: "Technical Snapshot (14-day Wilder)",
    status: "WARNING",
  },
  {
    claim: "NVDA Gross Margin",
    claimed_value: "75.0%",
    observed_value: "72.4%",
    delta: "+2.6% pts",
    tolerance_rule: "±1.0% filing",
    source: "SEC 10-Q MD&A",
    status: "UNVERIFIED",
  },
];

function makeDossier(overrides: Partial<TickerDossier> = {}): TickerDossier {
  return {
    id: 168,
    ticker: "NVDA",
    consensus_signal: "BULLISH",
    conviction: 4.0,
    evidence_score_pct: 91,
    executive_summary: "NVDA carries a BULLISH desk consensus backed by verified telemetry.",
    full_markdown: "# NVDA Research Dossier\n\nFull dossier markdown.",
    sections: [
      {
        id: "executive-summary",
        title: "Executive Summary & Investment Thesis",
        summary: "Core thesis.",
        markdown: "CoWoS allocation checks remain solid [1].",
        word_count: 240,
      },
    ],
    scenarios: [
      {
        case: "Base",
        probability_pct: 100,
        target_price: 210.0,
        expected_return_pct: 6.92,
        trigger: "Steady Blackwell ramp.",
        invalidation: "Close below $190.00.",
      },
    ],
    audit_claims: MIXED_AUDIT_CLAIMS,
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
    source_card_ids: [101, 102],
    model_used: "deterministic-stage2-synthesis",
    generated_at: "2026-12-24T07:30:00Z",
    ...overrides,
  };
}

function renderPanel(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

async function openAuditTab() {
  const auditTab = await screen.findByRole("tab", {
    name: /Audit Proof & Raw Data/i,
  });
  fireEvent.click(auditTab);
  await screen.findByText("Claim-by-Claim Verification Table");
}

function getRenderedClaimStatuses(): string[] {
  return screen
    .queryAllByTestId("dossier-audit-claim-row")
    .map((row) => row.getAttribute("data-claim-status") ?? "");
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── 1. Pure Unit Tests (7 tests) ─────────────────────────────────────────────

describe("filterAuditClaims & buildAuditClaimsMarkdown pure unit tests", () => {
  it("1. filterAuditClaims returns a fresh order-preserving copy for 'all' and omitted default mode", () => {
    const explicitAll = filterAuditClaims(MIXED_AUDIT_CLAIMS, "all");
    const defaultAll = filterAuditClaims(MIXED_AUDIT_CLAIMS);

    expect(explicitAll).not.toBe(MIXED_AUDIT_CLAIMS);
    expect(defaultAll).not.toBe(MIXED_AUDIT_CLAIMS);
    expect(explicitAll).toEqual(MIXED_AUDIT_CLAIMS);
    expect(defaultAll).toEqual(MIXED_AUDIT_CLAIMS);
  });

  it("2. filterAuditClaims('verified') returns only VERIFIED claims case-insensitively", () => {
    const mixedCase: DossierAuditClaim[] = [
      ...MIXED_AUDIT_CLAIMS,
      {
        claim: "NVDA 20-day SMA",
        claimed_value: "$194.80",
        observed_value: "$194.80",
        delta: "0.00%",
        tolerance_rule: "±1.0% SMA",
        source: "Yahoo Finance",
        status: "verified" as DossierAuditClaim["status"],
      },
    ];

    const verified = filterAuditClaims(mixedCase, "verified");
    expect(verified.map((c) => c.claim)).toEqual([
      "NVDA Spot Price",
      "NVDA 50-day SMA",
      "NVDA 20-day SMA",
    ]);
  });

  it("3. filterAuditClaims('warning') catches WARNING, UNVERIFIED, MISMATCH, and any other non-VERIFIED status", () => {
    const withMismatch: DossierAuditClaim[] = [
      ...MIXED_AUDIT_CLAIMS,
      {
        claim: "NVDA Trailing P/E",
        claimed_value: "35.0x",
        observed_value: "31.4x",
        delta: "+3.6x",
        tolerance_rule: "±1.0x P/E",
        source: "Yahoo Finance Fundamentals",
        status: "MISMATCH" as DossierAuditClaim["status"],
      },
    ];

    const warnings = filterAuditClaims(withMismatch, "warning");
    expect(warnings.map((c) => c.status)).toEqual([
      "WARNING",
      "UNVERIFIED",
      "MISMATCH",
    ]);
    expect(warnings.map((c) => c.claim)).toEqual([
      "NVDA RSI(14)",
      "NVDA Gross Margin",
      "NVDA Trailing P/E",
    ]);
  });

  it("4. filterAuditClaims handles empty input cleanly and never mutates frozen arrays or frozen rows", () => {
    expect(filterAuditClaims([], "all")).toEqual([]);
    expect(filterAuditClaims([], "verified")).toEqual([]);
    expect(filterAuditClaims([], "warning")).toEqual([]);

    const frozenClaims = Object.freeze(
      MIXED_AUDIT_CLAIMS.map((row) => Object.freeze({ ...row })),
    );
    const modes: AuditClaimFilterMode[] = ["all", "verified", "warning"];
    for (const mode of modes) {
      const result = filterAuditClaims(frozenClaims, mode);
      expect(result).not.toBe(frozenClaims);
    }
    expect(frozenClaims).toHaveLength(4);
    expect(frozenClaims[0].status).toBe("VERIFIED");
  });

  it("5. buildAuditClaimsMarkdown formats the institutional receipt header and 6-column table without subtitle when omitted", () => {
    const md = buildAuditClaimsMarkdown(" nvda ", MIXED_AUDIT_CLAIMS.slice(0, 2));
    const lines = md.split("\n");

    expect(lines[0]).toBe("# NVDA — Audit Claim Verification Receipt");
    expect(lines[1]).toBe("");
    expect(lines[2]).toBe("| Claim | Claimed | Observed | Delta | Rule | Status |");
    expect(lines[3]).toBe("| --- | --- | --- | --- | --- | --- |");
    expect(lines[4]).toBe(
      "| NVDA Spot Price | $196.40 | $196.40 | 0.00% | ±1.0% spot | VERIFIED |",
    );
    expect(lines[5]).toBe(
      "| NVDA 50-day SMA | $192.10 | $192.10 | 0.00% | ±1.0% SMA | VERIFIED |",
    );
    expect(md).not.toContain("_Filter:");
  });

  it("6. buildAuditClaimsMarkdown includes optional filter subtitle and escapes pipes and newlines across every cell", () => {
    const dirtyClaims: DossierAuditClaim[] = [
      {
        claim: "Spot | Close\nPrice",
        claimed_value: "HK$388.40 | adj",
        observed_value: "HK$388.40\r\nclose",
        delta: "0.00% | flat",
        tolerance_rule: "±1.0% | HKEX",
        source: "HKEX Tape",
        status: "WARNING",
      },
    ];

    const md = buildAuditClaimsMarkdown(
      "0700.hk",
      dirtyClaims,
      "Warnings (1 of 4)",
    );

    expect(md).toContain("# 0700.HK — Audit Claim Verification Receipt");
    expect(md).toContain("_Filter: Warnings (1 of 4)_");
    expect(md).toContain(
      "| Spot \\| Close Price | HK$388.40 \\| adj | HK$388.40 close | 0.00% \\| flat | ±1.0% \\| HKEX | WARNING |",
    );

    const tableLines = md.split("\n").filter((line) => line.startsWith("|"));
    expect(tableLines).toHaveLength(3); // header + separator + 1 row
    for (const line of tableLines) {
      const unescapedPipes = line.match(/(?<!\\)\|/g) ?? [];
      expect(unescapedPipes).toHaveLength(7);
    }
  });

  it("7. buildAuditClaimsMarkdown returns an empty string when claims is empty", () => {
    expect(buildAuditClaimsMarkdown("NVDA", [])).toBe("");
    expect(buildAuditClaimsMarkdown("NVDA", [], "All (0)")).toBe("");
  });
});

// ── 2. Component Tests (11 tests) ────────────────────────────────────────────

describe("ClaimVerificationTable Audit Claim Filter & Copy Claims (.md) component tests", () => {
  it("8. renders dossier-copy-claims-btn on the Audit tab (enabled with claims, disabled when empty) alongside verified badge", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { unmount } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    await openAuditTab();

    expect(screen.getByText("2/4 verified")).toBeInTheDocument();
    const copyBtn = screen.getByTestId("dossier-copy-claims-btn");
    expect(copyBtn).toBeEnabled();
    expect(copyBtn).toHaveTextContent("Copy Claims (.md)");
    expect(copyBtn).toHaveAttribute("data-copied", "false");
    unmount();

    // Empty audit_claims disables the Copy Claims (.md) button cleanly
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ audit_claims: [] }),
    );
    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();

    expect(screen.getByText("0/0 verified")).toBeInTheDocument();
    expect(screen.getByTestId("dossier-copy-claims-btn")).toBeDisabled();
    expect(screen.queryByTestId("dossier-claims-filter-group")).toBeNull();
    expect(screen.queryAllByTestId("dossier-audit-claim-row")).toHaveLength(0);
  });

  it("9. hides dossier-claims-filter-group when 100% of claims are VERIFIED or 100% are non-VERIFIED", async () => {
    const allVerified = MIXED_AUDIT_CLAIMS.slice(0, 2);
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ audit_claims: allVerified }),
    );

    const { unmount } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    await openAuditTab();

    expect(screen.queryByTestId("dossier-claims-filter-group")).toBeNull();
    expect(getRenderedClaimStatuses()).toEqual(["VERIFIED", "VERIFIED"]);
    unmount();

    // All warnings/unverified also hides filter strip cleanly
    const allWarnings = MIXED_AUDIT_CLAIMS.slice(2);
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({ audit_claims: allWarnings }),
    );
    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();

    expect(screen.queryByTestId("dossier-claims-filter-group")).toBeNull();
    expect(getRenderedClaimStatuses()).toEqual(["WARNING", "UNVERIFIED"]);
  });

  it("10. renders dossier-claims-filter-group with All / Verified / Warnings pills when mixed statuses exist", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();

    const group = screen.getByTestId("dossier-claims-filter-group");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Filter audited claims");

    const allBtn = within(group).getByTestId("dossier-claims-filter-all");
    const verifiedBtn = within(group).getByTestId("dossier-claims-filter-verified");
    const warningBtn = within(group).getByTestId("dossier-claims-filter-warning");

    expect(allBtn).toHaveTextContent("All (4)");
    expect(verifiedBtn).toHaveTextContent("Verified (2)");
    expect(warningBtn).toHaveTextContent("Warnings (2)");

    // Default active state is All with solid brushed-gold Light/Dark classes
    expect(allBtn).toHaveAttribute("aria-pressed", "true");
    expect(allBtn).toHaveAttribute("data-active", "true");
    expect(allBtn.className).toContain("border-[var(--al-gold)]");
    expect(allBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn.className).toContain("text-[#7c5a00]");
    expect(allBtn.className).toContain("dark:bg-[#241d0c]");
    expect(allBtn.className).toContain("dark:text-[#f5d57a]");

    // Inactive buttons carry solid editorial classes
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "false");
    expect(verifiedBtn).toHaveAttribute("data-active", "false");
    expect(verifiedBtn.className).toContain("border-[var(--al-outline)]");
    expect(verifiedBtn.className).toContain("bg-[var(--al-surface-card)]");
    expect(warningBtn).toHaveAttribute("aria-pressed", "false");
    expect(warningBtn).toHaveAttribute("data-active", "false");

    expect(getRenderedClaimStatuses()).toEqual([
      "VERIFIED",
      "VERIFIED",
      "WARNING",
      "UNVERIFIED",
    ]);
  });

  it("11. clicking Warnings and Verified filters rows with brushed-gold active state and plays tick strictly on mode change", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();
    soundSpy.mockClear();

    const allBtn = screen.getByTestId("dossier-claims-filter-all");
    const verifiedBtn = screen.getByTestId("dossier-claims-filter-verified");
    const warningBtn = screen.getByTestId("dossier-claims-filter-warning");

    // Redundant click on already-active All -> silent
    fireEvent.click(allBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Warnings (2)
    fireEvent.click(warningBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(warningBtn).toHaveAttribute("aria-pressed", "true");
    expect(warningBtn).toHaveAttribute("data-active", "true");
    expect(warningBtn.className).toContain("border-[var(--al-gold)]");
    expect(warningBtn.className).toContain("bg-[#fef9eb]");
    expect(allBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedClaimStatuses()).toEqual(["WARNING", "UNVERIFIED"]);

    // Redundant click on Warnings -> silent
    soundSpy.mockClear();
    fireEvent.click(warningBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switch to Verified (2)
    fireEvent.click(verifiedBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(verifiedBtn).toHaveAttribute("aria-pressed", "true");
    expect(verifiedBtn).toHaveAttribute("data-active", "true");
    expect(verifiedBtn.className).toContain("border-[var(--al-gold)]");
    expect(verifiedBtn.className).toContain("dark:bg-[#241d0c]");
    expect(warningBtn).toHaveAttribute("aria-pressed", "false");
    expect(getRenderedClaimStatuses()).toEqual(["VERIFIED", "VERIFIED"]);

    // Return to All (4)
    soundSpy.mockClear();
    fireEvent.click(allBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(getRenderedClaimStatuses()).toHaveLength(4);
  });

  it("12. Copy Claims (.md) copies receipt Markdown, plays tick, flips to single-SVG solid emerald Copied with zero ✓, and resets after 2000ms", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());
    const soundSpy = vi.spyOn(deskAudio, "playDeskSound").mockReturnValue(true);

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
      await openAuditTab();
      soundSpy.mockClear();

      const copyBtn = screen.getByTestId("dossier-copy-claims-btn");

      vi.useFakeTimers();
      try {
        fireEvent.click(copyBtn);
        await act(async () => {
          await Promise.resolve();
          await Promise.resolve();
        });

        const expectedMd = buildAuditClaimsMarkdown(
          "NVDA",
          MIXED_AUDIT_CLAIMS,
          "All (4)",
        );
        expect(writeTextMock).toHaveBeenCalledTimes(1);
        expect(writeTextMock).toHaveBeenCalledWith(expectedMd);
        expect(soundSpy).toHaveBeenCalledWith("tick");

        expect(copyBtn).toHaveAttribute("data-copied", "true");
        expect(copyBtn.textContent).toBe("Copied");
        expect(copyBtn.textContent).not.toContain("✓");
        expect(copyBtn.querySelectorAll("svg")).toHaveLength(1);
        expect(copyBtn.className).toContain("bg-emerald-50");
        expect(copyBtn.className).toContain("text-emerald-800");
        expect(copyBtn.className).toContain("dark:bg-emerald-950");
        expect(copyBtn.className).toContain("dark:text-emerald-200");

        // Stays Copied at 1999ms and resets cleanly at 2000ms
        act(() => {
          vi.advanceTimersByTime(1999);
        });
        expect(copyBtn.textContent).toBe("Copied");

        act(() => {
          vi.advanceTimersByTime(1);
        });
        expect(copyBtn.textContent).toBe("Copy Claims (.md)");
        expect(copyBtn).toHaveAttribute("data-copied", "false");
      } finally {
        vi.useRealTimers();
      }
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("13. Copy Claims (.md) exports ONLY the active filtered subset and falls back cleanly on clipboard rejection", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const originalExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    const writeTextMock = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("ClipboardBlocked"));
    const execCommandMock = vi.fn().mockReturnValue(true);

    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    Object.defineProperty(document, "execCommand", {
      value: execCommandMock,
      configurable: true,
    });

    try {
      renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
      await openAuditTab();

      // Filter to Warnings (2) and copy -> only warning rows copied
      fireEvent.click(screen.getByTestId("dossier-claims-filter-warning"));
      const copyBtn = screen.getByTestId("dossier-copy-claims-btn");
      fireEvent.click(copyBtn);

      await waitFor(() => {
        expect(copyBtn).toHaveAttribute("data-copied", "true");
      });

      const copiedWarningsMd = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(copiedWarningsMd).toContain("_Filter: Warnings (2 of 4)_");
      expect(copiedWarningsMd).toContain("NVDA RSI(14)");
      expect(copiedWarningsMd).toContain("NVDA Gross Margin");
      expect(copiedWarningsMd).not.toContain("NVDA Spot Price");
      expect(copiedWarningsMd).not.toContain("NVDA 50-day SMA");

      // Switch to Verified (2) -> resets copied state cleanly & triggers fallback copy on rejection
      fireEvent.click(screen.getByTestId("dossier-claims-filter-verified"));
      expect(copyBtn).toHaveAttribute("data-copied", "false");
      expect(copyBtn.textContent).toBe("Copy Claims (.md)");

      fireEvent.click(copyBtn);
      await waitFor(() => {
        expect(copyBtn).toHaveAttribute("data-copied", "true");
      });
      expect(execCommandMock).toHaveBeenCalledWith("copy");
      const attemptedVerifiedMd = String(writeTextMock.mock.calls[1]?.[0] ?? "");
      expect(attemptedVerifiedMd).toContain("_Filter: Verified (2 of 4)_");
      expect(attemptedVerifiedMd).toContain("NVDA Spot Price");
      expect(attemptedVerifiedMd).not.toContain("NVDA RSI(14)");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
      if (originalExecCommand) {
        Object.defineProperty(document, "execCommand", originalExecCommand);
      } else {
        delete (document as { execCommand?: unknown }).execCommand;
      }
    }
  });

  it("14. clears pending copy timer on unmount and auto-resets filter/copied state when switching tickers without setState-in-effect", async () => {
    const nvdaDossier = makeDossier({ id: 168, ticker: "NVDA" });
    const hkDossier = makeDossier({
      id: 169,
      ticker: "0700.HK",
      audit_claims: [
        {
          claim: "0700.HK Spot Price",
          claimed_value: "HK$388.40",
          observed_value: "HK$388.40",
          delta: "0.00%",
          tolerance_rule: "±1.0% spot",
          source: "HKEX OHLCV",
          status: "VERIFIED",
        },
        {
          claim: "0700.HK RSI(14)",
          claimed_value: "64.0",
          observed_value: "58.1",
          delta: "+5.9 pts",
          tolerance_rule: "±0.5 RSI",
          source: "HKEX Technicals",
          status: "WARNING",
        },
      ],
    });
    vi.mocked(api.fetchTickerDossier)
      .mockResolvedValueOnce(nvdaDossier)
      .mockResolvedValueOnce(hkDossier);

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    try {
      const { rerender, unmount } = render(
        <QueryClientProvider client={qc}>
          <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />
        </QueryClientProvider>,
      );

      await openAuditTab();

      // Activate Warnings filter and trigger Copy Claims on NVDA
      fireEvent.click(screen.getByTestId("dossier-claims-filter-warning"));
      fireEvent.click(screen.getByTestId("dossier-copy-claims-btn"));
      await waitFor(() => {
        expect(screen.getByTestId("dossier-copy-claims-btn")).toHaveAttribute(
          "data-copied",
          "true",
        );
      });

      // Switch ticker while copied state & warning filter are active
      rerender(
        <QueryClientProvider client={qc}>
          <FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />
        </QueryClientProvider>,
      );

      expect(
        await screen.findByText(/0700\.HK Spot Price/i),
      ).toBeInTheDocument();
      expect(screen.getByTestId("dossier-claims-filter-all")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByTestId("dossier-copy-claims-btn")).toHaveAttribute(
        "data-copied",
        "false",
      );
      expect(getRenderedClaimStatuses()).toEqual(["VERIFIED", "WARNING"]);

      // Re-trigger copy and unmount while timer is pending -> clearTimeout cleans up
      const clearTimeoutSpy = vi.spyOn(window, "clearTimeout");
      try {
        fireEvent.click(screen.getByTestId("dossier-copy-claims-btn"));
        await waitFor(() => {
          expect(screen.getByTestId("dossier-copy-claims-btn")).toHaveAttribute(
            "data-copied",
            "true",
          );
        });
        clearTimeoutSpy.mockClear();
        unmount();
        expect(clearTimeoutSpy).toHaveBeenCalled();
      } finally {
        clearTimeoutSpy.mockRestore();
      }
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("15. clicking Challenge dispatches openEvidenceChat({ ticker }) and exposes claim-specific prompt metadata", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();

    // Filter to Warnings so the first visible row is NVDA RSI(14)
    fireEvent.click(screen.getByTestId("dossier-claims-filter-warning"));

    const dispatched: OpenEvidenceChatDetail[] = [];
    const listener = (evt: Event) => {
      dispatched.push((evt as CustomEvent<OpenEvidenceChatDetail>).detail);
    };
    window.addEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);

    const challengeButtons = screen.getAllByRole("button", {
      name: /Challenge/i,
    });
    expect(challengeButtons).toHaveLength(2);
    expect(challengeButtons[0]).toHaveAttribute(
      "data-challenge-prompt",
      "Verify or challenge this audited claim for NVDA: NVDA RSI(14) (claimed 61.5 vs observed 54.2).",
    );
    expect(challengeButtons[0]).toHaveAttribute(
      "title",
      "Verify or challenge this audited claim for NVDA: NVDA RSI(14) (claimed 61.5 vs observed 54.2).",
    );

    fireEvent.click(challengeButtons[0]);
    window.removeEventListener(OPEN_EVIDENCE_CHAT_EVENT, listener);
    expect(dispatched).toEqual([{ ticker: "NVDA" }]);
  });

  it("16. handles HKEX .HK claims with HK$ formatting in filtered table rows and copied Markdown receipt", async () => {
    const hkClaims: DossierAuditClaim[] = [
      {
        claim: "0700.HK Spot Price",
        claimed_value: "HK$388.40",
        observed_value: "HK$388.40",
        delta: "0.00%",
        tolerance_rule: "±1.0% spot",
        source: "HKEX OHLCV",
        status: "VERIFIED",
      },
      {
        claim: "0700.HK 50-day SMA",
        claimed_value: "HK$374.00",
        observed_value: "HK$369.20",
        delta: "+1.30%",
        tolerance_rule: "±1.0% SMA",
        source: "HKEX Technicals",
        status: "WARNING",
      },
    ];
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(
      makeDossier({
        ticker: " 0700.hk ",
        audit_claims: hkClaims,
        raw_data_locker: {
          prices: [{ ticker: "0700.HK", price: 388.4, currency: "HKD" }],
          technicals: [],
          filings: [],
          news_macro: [],
        },
      }),
    );

    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    try {
      renderPanel(<FullResearchDossierPanel ticker="0700.HK" hasStage1Cards />);
      await openAuditTab();

      fireEvent.click(screen.getByTestId("dossier-claims-filter-warning"));
      const rows = screen.getAllByTestId("dossier-audit-claim-row");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveTextContent("HK$374.00");
      expect(rows[0]).toHaveTextContent("HK$369.20");

      fireEvent.click(screen.getByTestId("dossier-copy-claims-btn"));
      await waitFor(() => {
        expect(writeTextMock).toHaveBeenCalledTimes(1);
      });
      const md = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("# 0700.HK — Audit Claim Verification Receipt");
      expect(md).toContain("_Filter: Warnings (1 of 2)_");
      expect(md).toContain("HK$374.00");
      expect(md).toContain("HK$369.20");
    } finally {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as { clipboard?: unknown }).clipboard;
      }
    }
  });

  it("17. applies print:hidden + al-print-hide and mobile-safe min-w-0 max-w-full flex-wrap classes on filter and copy controls", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    renderPanel(<FullResearchDossierPanel ticker="NVDA" hasStage1Cards />);
    await openAuditTab();

    const filterGroup = screen.getByTestId("dossier-claims-filter-group");
    expect(filterGroup.className).toContain("al-print-hide");
    expect(filterGroup.className).toContain("print:hidden");
    expect(filterGroup.className).toContain("flex");
    expect(filterGroup.className).toContain("min-w-0");
    expect(filterGroup.className).toContain("max-w-full");
    expect(filterGroup.className).toContain("flex-wrap");

    for (const testId of [
      "dossier-claims-filter-all",
      "dossier-claims-filter-verified",
      "dossier-claims-filter-warning",
      "dossier-copy-claims-btn",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).toContain("al-print-hide");
      expect(btn.className).toContain("print:hidden");
      expect(btn.className).toContain("min-w-0");
      expect(btn.className).toContain("max-w-full");
      expect(btn.className).toContain("whitespace-nowrap");
    }

    for (const challengeBtn of screen.getAllByRole("button", {
      name: /Challenge/i,
    })) {
      expect(challengeBtn.className).toContain("al-print-hide");
      expect(challengeBtn.className).toContain("print:hidden");
    }
  });

  it("18. enforces zero .al-glass, zero backdrop-blur, and zero .al-chip-btn on the ClaimVerificationTable controls and panel source", async () => {
    vi.mocked(api.fetchTickerDossier).mockResolvedValueOnce(makeDossier());

    const { container } = renderPanel(
      <FullResearchDossierPanel ticker="NVDA" hasStage1Cards />,
    );
    await openAuditTab();

    expect(container.querySelectorAll(".al-glass")).toHaveLength(0);
    expect(container.querySelectorAll('[class*="backdrop-blur"]')).toHaveLength(0);

    const filterGroup = screen.getByTestId("dossier-claims-filter-group");
    const claimTableCard = filterGroup.closest(".al-print-block");
    expect(claimTableCard).toBeTruthy();
    expect(claimTableCard?.querySelectorAll(".al-chip-btn")).toHaveLength(0);

    for (const testId of [
      "dossier-claims-filter-all",
      "dossier-claims-filter-verified",
      "dossier-claims-filter-warning",
      "dossier-copy-claims-btn",
    ]) {
      const btn = screen.getByTestId(testId);
      expect(btn.className).not.toContain("al-chip-btn");
      expect(btn.className).not.toContain("al-glass");
      expect(btn.className).not.toContain("backdrop-blur");
    }

    const panelSource = fs.readFileSync(
      path.resolve(__dirname, "../components/FullResearchDossierPanel.tsx"),
      "utf8",
    );
    expect(panelSource).not.toMatch(/\bal-glass\b/);
    expect(panelSource).not.toMatch(/\bbackdrop-blur\b/);
  });
});
