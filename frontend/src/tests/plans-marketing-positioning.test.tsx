/**
 * Commercial Packaging, Audited 60-Stock Track Record Anchor, "Why Not Generic
 * ChatGPT?" 4-Row Comparison, Honest SFC Type 4 Disclaimer, and 15-Layer Solid
 * Editorial CI Hygiene Tests for `/plans` (`frontend/src/app/plans/page.tsx`).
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

import * as api from "@/lib/api";
import type { BacktestProofResponse } from "@/lib/api";
import { MarketProvider } from "@/lib/market-context";
import * as PlansModule from "@/app/plans/page";
import PlansPage from "@/app/plans/page";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/plans",
  useSearchParams: () => new URLSearchParams(),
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

const PLANS_PAGE_PATH = path.resolve(__dirname, "../app/plans/page.tsx");
const SELF_TEST_PATH = path.resolve(__dirname, "plans-marketing-positioning.test.tsx");

// Permanent 15-Layer CI Fortress regexes (tokens built dynamically for clean self-scan)
const AL_GLASS_RE = new RegExp(`\\b${["al", "glass"].join("-")}\\b`);
const BACKDROP_BLUR_RE = new RegExp(
  `\\b${["backdrop", "blur"].join("-")}(?:-[a-z0-9[\\]().]+)?`,
  "i",
);
const BACKDROP_FILTER_RE = new RegExp(
  `\\b${["backdrop", "filter"].join("-")}\\b`,
  "i",
);
const COLOR_MIX_RE = new RegExp(`${["color", "mix"].join("-")}\\s*\\(`, "i");
const RGBA_HSLA_RE = new RegExp(
  `\\b(?:${["rg", "ba"].join("")}|${["hs", "la"].join("")})\\s*\\(`,
  "i",
);
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const ANY_ALPHA_UTILITY_GLOBAL_RE =
  /(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|decoration|placeholder:text|from|via|to)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,2}\b/g;
const ALLOWED_SCRIM_RE = /^(?:dark:)?bg-black\/(?:45|50|55|65|70)$/;
const LITERAL_UNSAFE_HREF_RE = new RegExp(
  `\\bhref\\s*=\\s*(?:["']\\s*(?:javascript|data|vbscript|file):|\\{\\s*["'\`]\\s*(?:javascript|data|vbscript|file):)`,
  "i",
);
const DOM_HTML_SINK_RE =
  /\.innerHTML\s*=|\.outerHTML\s*=|\bdocument\.write(?:ln)?\s*\(|\.insertAdjacentHTML\s*\(/;
const DYNAMIC_EXEC_RE =
  /\beval\s*\(|\bnew\s+Function\s*\(|\bsetTimeout\s*\(\s*["'`]|\bsetInterval\s*\(\s*["'`]/;
const CLEARTEXT_HTTP_RE =
  /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org|example\.)[a-z0-9.-]+/i;
const UNSAFE_DOM_HREF_SCHEME_RE = /^\s*(?:javascript|data|vbscript|file|blob):/i;

const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

const LIVE_60_STOCK_PROOF: BacktestProofResponse = {
  available: true,
  source_file: "grand_60_ticker_5year_master_results.json",
  model_id: "gemini-helium-medium",
  universe_stocks: 60,
  years_covered: 5,
  total_evaluations: 1538,
  judgement_completion_pct: 100.0,
  validator_real_hallucinations: 0,
  overlay_20d: {
    hit_rate: 0.5217,
    net_excess_1x_pct: 0.71,
    net_excess_2x_pct: 0.4543,
    lo_sharpe: 0.97,
    ls_return_pct: 33.2447,
    ls_sharpe: 0.712,
    loto_passes: true,
    blinding_verdict: "NO_MEMORIZATION_ADVANTAGE_DETECTED",
    blinding_unblinded_hit: 0.5,
    blinding_blinded_hit: 0.5192,
  },
  pre_registered_20d: {
    n: 440,
    hit_rate: 0.5315,
    net_excess_1x_pct: 1.3489,
    ls_return_pct: 26.4552,
    loto_passes: true,
  },
  short_5d_note:
    "5d horizon is noise after frictions (overlay abstains on 94.9% of setups); 20d is the primary horizon.",
  prospective_ledger: {
    ok: true,
    predictions_checked: 16,
    settlements_checked: 0,
    ledger_head_hash_short: "52d4a4b7156e",
  },
  caveats: [
    "Backtest (2022–2026) is not statistically significant at p < 0.05 (20d net excess L1 p=0.16); research proof only.",
  ],
};

let activeClients: QueryClient[] = [];

function renderPlansPage() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <MarketProvider>
        <PlansPage />
      </MarketProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  for (const client of activeClients) {
    client.clear();
  }
  activeClients = [];
  vi.restoreAllMocks();
});

describe("PlansPage Commercial Packaging & Audited 60-Stock Proof", () => {
  it("1. renders the Audited 60-Stock, 5-Year Track Record Anchor with canonical metrics and crisp /showcase & /performance links on offline fallback", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(
        new Error("offline"),
      );
      vi.spyOn(api, "fetchBacktestProof").mockRejectedValueOnce(
        new Error("offline"),
      );

      renderPlansPage();

      const anchor = screen.getByTestId("plans-audited-60-stock-anchor");
      expect(anchor).toBeInTheDocument();
      expect(anchor).toHaveTextContent(
        "AUDITED 60-STOCK · 5-YEAR TRACK RECORD (2022–2026)",
      );
      expect(anchor).toHaveTextContent(
        "Audited across 60 US & HKEX stocks and 5 full market cycles",
      );

      await waitFor(() => {
        expect(
          within(anchor).getByTestId("plans-audited-proof-source-badge"),
        ).toHaveTextContent("Audited 60-stock snapshot");
      });

      expect(within(anchor).getByTestId("audited-metric-years")).toHaveTextContent(
        "Alpha-Risk-Overlay v2",
      );
      expect(within(anchor).getByTestId("audited-metric-years")).toHaveTextContent(
        "5/5 Years",
      );
      expect(within(anchor).getByTestId("audited-metric-ls")).toHaveTextContent(
        "+33.24%",
      );
      expect(within(anchor).getByTestId("audited-metric-ls")).toHaveTextContent(
        "1x +0.71% NetEx · 1,538 evals",
      );
      expect(
        within(anchor).getByTestId("audited-metric-blinding"),
      ).toHaveTextContent("0 Bias (p=1.0)");
      expect(
        within(anchor).getByTestId("audited-metric-hallucinations"),
      ).toHaveTextContent("0 Hallucinations");
      expect(
        within(anchor).getByTestId("audited-metric-hallucinations"),
      ).toHaveTextContent("38,387 verified claims");
      expect(within(anchor).getByTestId("audited-metric-ci")).toHaveTextContent(
        "10,023 CI Tests",
      );
      expect(within(anchor).getByTestId("audited-metric-ci")).toHaveTextContent(
        "716 Core · 847 API · 8,460 UI",
      );
      expect(within(anchor).getByTestId("audited-metric-ci")).toHaveTextContent(
        "SHA-256 #52d4a4b7156e",
      );
      expect(anchor.textContent ?? "").not.toContain("9,978");

      const showcaseLink = within(anchor).getByTestId("plans-showcase-link");
      expect(showcaseLink).toHaveAttribute("href", "/showcase");
      expect(showcaseLink).toHaveTextContent(
        "Explore interactive 60-stock showcase →",
      );

      const liveAuditLink = within(anchor).getByTestId("plans-live-audit-link");
      expect(liveAuditLink).toHaveAttribute("href", "/performance");
      expect(liveAuditLink).toHaveTextContent("Inspect live audit →");

      expect(errorSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("2. syncs live /performance/backtest-proof telemetry cleanly while keeping existing plans-proof-strip intact", async () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    const proofSpy = vi
      .spyOn(api, "fetchBacktestProof")
      .mockResolvedValueOnce({
        ...LIVE_60_STOCK_PROOF,
        prospective_ledger: {
          ok: true,
          predictions_checked: 24,
          settlements_checked: 4,
          ledger_head_hash_short: "a91f0c32e81b",
        },
      });

    renderPlansPage();

    const anchor = screen.getByTestId("plans-audited-60-stock-anchor");
    await waitFor(() => {
      expect(proofSpy).toHaveBeenCalledTimes(1);
      expect(
        within(anchor).getByTestId("plans-audited-proof-source-badge"),
      ).toHaveTextContent("Live API verified");
    });

    expect(within(anchor).getByTestId("audited-metric-ci")).toHaveTextContent(
      "SHA-256 #a91f0c32e81b",
    );

    // Existing 4-tile proof strip remains untouched
    const proofStrip = screen.getByTestId("plans-proof-strip");
    expect(proofStrip.querySelectorAll(".al-magnetic-card")).toHaveLength(4);
  });

  it("3. renders all 3 B2C + B2B deployment paths clearly with SFC-safe research-tool framing and direct links", () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    renderPlansPage();

    const pathsSection = screen.getByTestId("plans-deployment-paths");
    expect(pathsSection).toBeInTheDocument();

    // Path 1: Self-Hosted / Local
    const localCard = within(pathsSection).getByTestId("deployment-path-local");
    expect(
      within(localCard).getByRole("heading", { name: "Self-Hosted / Local" }),
    ).toBeInTheDocument();
    expect(localCard).toHaveTextContent("$0 software + $0.00/board on Ollama");
    expect(localCard).toHaveTextContent(/BYO Gemini/i);
    expect(localCard).toHaveTextContent(/4-analyst research desk/i);
    expect(localCard).toHaveTextContent(/numerical validator/i);
    expect(
      within(localCard).getByRole("link", { name: /Start Local Desk/i }),
    ).toHaveAttribute("href", "/tickers");

    // Path 2: Busy Investor Research Desk ("上班族" US & HKEX Daily Brief)
    const busyCard = within(pathsSection).getByTestId(
      "deployment-path-busy-investor",
    );
    expect(
      within(busyCard).getByRole("heading", {
        name: "Busy Investor Research Desk",
      }),
    ).toBeInTheDocument();
    expect(busyCard).toHaveTextContent("上班族");
    expect(busyCard).toHaveTextContent("5-minute daily verified");
    expect(busyCard).toHaveTextContent("HKEX Rule 501 tick precision");
    expect(busyCard).toHaveTextContent(/calibrated conviction & risk-overlay gates/i);
    expect(busyCard).toHaveTextContent(
      /strictly a research tool, not regulated investment advice/i,
    );
    expect(
      within(busyCard).getByRole("link", { name: /Open Daily Brief/i }),
    ).toHaveAttribute("href", "/");

    // Path 3: On-Prem Enterprise & HK Family-Office Pilot
    const enterpriseCard = within(pathsSection).getByTestId(
      "deployment-path-enterprise",
    );
    expect(
      within(enterpriseCard).getByRole("heading", {
        name: /On-Prem Enterprise & HK Family-Office Pilot/i,
      }),
    ).toBeInTheDocument();
    expect(enterpriseCard).toHaveTextContent(
      /Air-gapped Ollama or private cloud deployment/i,
    );
    expect(enterpriseCard).toHaveTextContent(
      /Custom internal document & filing RAG/i,
    );
    expect(enterpriseCard).toHaveTextContent(
      /SHA-256 tamper-evident audit ledger/i,
    );
    expect(enterpriseCard).toHaveTextContent(
      /2–4 week scoped architecture engagement/i,
    );
    expect(
      within(enterpriseCard).getByRole("link", {
        name: /Review Enterprise Proof/i,
      }),
    ).toHaveAttribute("href", "/showcase");
  });

  it("4. keeps Busy Investor Research Desk rate synchronized with Monthly/Annual and HKD/USD toggles", () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    renderPlansPage();

    const busyPrice = screen.getByTestId("deployment-path-busy-price");
    expect(busyPrice).toHaveTextContent("HK$198/mo · billed monthly");

    const stickyBar = screen.getByTestId("plans-sticky-billing-bar");
    const billingGroup = within(stickyBar).getByRole("group", {
      name: /billing interval/i,
    });
    const currencyGroup = within(stickyBar).getByRole("group", {
      name: /plan currency/i,
    });

    fireEvent.click(
      within(billingGroup).getByRole("button", { name: "Annual (Save 20%)" }),
    );
    expect(busyPrice).toHaveTextContent("HK$158/mo · billed annually");

    fireEvent.click(within(currencyGroup).getByRole("button", { name: "USD" }));
    expect(busyPrice).toHaveTextContent("$20/mo · billed annually");

    fireEvent.click(
      within(billingGroup).getByRole("button", { name: "Monthly" }),
    );
    expect(busyPrice).toHaveTextContent("$25/mo · billed monthly");
  });

  it("5. renders the 4-row Why Not Generic ChatGPT? solid comparison strip cleanly alongside the preserved full comparison matrix", () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    renderPlansPage();

    const strip = screen.getByTestId("plans-vs-chatgpt-strip");
    expect(
      within(strip).getByRole("heading", { name: "Why Not Generic ChatGPT?" }),
    ).toBeInTheDocument();

    const table = within(strip).getByTestId("plans-vs-chatgpt-table");
    const bodyRows = table.querySelectorAll("tbody tr");
    expect(bodyRows).toHaveLength(4);

    const hallucinationsRow = within(table).getByTestId(
      "vs-chatgpt-row-hallucinated-numbers",
    );
    expect(hallucinationsRow).toHaveTextContent("Hallucinated Numbers");
    expect(hallucinationsRow).toHaveTextContent("0 real hallucinations");
    expect(hallucinationsRow).toHaveTextContent("Unverified prose");

    const blindingRow = within(table).getByTestId(
      "vs-chatgpt-row-pit-blinding",
    );
    expect(blindingRow).toHaveTextContent("Point-in-Time Blinding");
    expect(blindingRow).toHaveTextContent("p=1.0");
    expect(blindingRow).toHaveTextContent(/lookahead/i);

    const hkexRow = within(table).getByTestId(
      "vs-chatgpt-row-hkex-dual-market",
    );
    expect(hkexRow).toHaveTextContent("HKEX Rule 501 + Dual-Market");
    expect(hkexRow).toHaveTextContent("Official Rule 501 ticks");

    const ollamaRow = within(table).getByTestId(
      "vs-chatgpt-row-on-prem-ollama",
    );
    expect(ollamaRow).toHaveTextContent("On-Prem Zero-Egress Ollama");
    expect(ollamaRow).toHaveTextContent("Air-gapped Ollama ($0.00/board)");
    expect(ollamaRow).toHaveTextContent("Cloud-only");

    // Existing full comparison matrix section remains uniquely queryable
    const fullComparisonSection = screen.getByRole("region", {
      name: /why marketpulse wins comparison matrix/i,
    });
    expect(within(fullComparisonSection).getByRole("table")).toBeInTheDocument();
  });

  it("6. renders dignified SFC Type 4 regulatory notice with honest p=0.16 statistical caveat and zero hype wording across all new sections", () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    renderPlansPage();

    const disclaimer = screen.getByTestId("plans-sfc-disclaimer");
    expect(disclaimer.tagName).toBe("SECTION");
    expect(disclaimer).toHaveTextContent("SFC Type 4");
    expect(disclaimer).toHaveTextContent("Advising on Securities");
    expect(disclaimer).toHaveTextContent("p=0.16");
    expect(disclaimer).toHaveTextContent("not statistically significant at p < 0.05");
    expect(disclaimer).toHaveTextContent("0/16 settled");
    expect(disclaimer).toHaveTextContent(
      /never promise future returns or repeatable alpha/i,
    );

    // Zero hype / guaranteed-return claims across all 4 new commercial positioning blocks
    for (const testId of [
      "plans-audited-60-stock-anchor",
      "plans-deployment-paths",
      "plans-vs-chatgpt-strip",
      "plans-sfc-disclaimer",
    ] as const) {
      const text = screen.getByTestId(testId).textContent ?? "";
      expect(text).not.toMatch(/guarant/i);
    }
  });

  it("7. surfaces the audited 60-stock proof and SFC Type 4 caveat inside Copy Executive Brief without leaking HKD figures in USD mode", async () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    try {
      renderPlansPage();

      const stickyBar = screen.getByTestId("plans-sticky-billing-bar");
      fireEvent.click(
        within(stickyBar).getByRole("button", { name: "Annual (Save 20%)" }),
      );
      fireEvent.click(within(stickyBar).getByRole("button", { name: "USD" }));

      await act(async () => {
        fireEvent.click(within(stickyBar).getByTestId("plans-copy-pitch-btn"));
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const md = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      expect(md).toContain("Audited 60-Stock, 5-Year Track Record (2022–2026");
      expect(md).toContain("1,538 Real Evals");
      expect(md).toContain("5/5 calendar years");
      expect(md).toContain("+33.24% 20d L/S");
      expect(md).toContain("p=1.0");
      expect(md).toContain("10,023 CI tests: 716 Core · 847 API · 8,460 UI");
      expect(md).not.toContain("9,978");
      expect(md).toContain("p=0.16");
      expect(md).toContain("SFC Type 4");
      expect(md).not.toContain("HK$198");
    } finally {
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("8. orders Audited 60-Stock Anchor -> 3 Deployment Paths -> Why Not Generic ChatGPT? cleanly above the ROI calculator and disclaimer at the bottom", () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    renderPlansPage();

    const anchor = screen.getByTestId("plans-audited-60-stock-anchor");
    const paths = screen.getByTestId("plans-deployment-paths");
    const vsChatGpt = screen.getByTestId("plans-vs-chatgpt-strip");
    const roiSection = screen.getByRole("region", {
      name: /time reclaimed and roi calculator/i,
    });
    const disclaimer = screen.getByTestId("plans-sfc-disclaimer");

    expect(
      anchor.compareDocumentPosition(paths) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      paths.compareDocumentPosition(vsChatGpt) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      vsChatGpt.compareDocumentPosition(roiSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      roiSection.compareDocumentPosition(disclaimer) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    for (const el of [anchor, paths, vsChatGpt, disclaimer]) {
      expect(el.className).toContain("min-w-0");
      expect(el.className).toContain("max-w-full");
    }
  });

  it("9. enforces strict Next.js 16 default-only export and SWC </strong>{\" \"} spacing across app/plans/page.tsx", () => {
    expect(Object.keys(PlansModule)).toEqual(["default"]);
    expect(typeof PlansModule.default).toBe("function");

    const source = fs.readFileSync(PLANS_PAGE_PATH, "utf8");
    const strongMatches = Array.from(source.matchAll(/<\/strong>([\s\S]{0,24})/g));
    expect(strongMatches.length).toBeGreaterThanOrEqual(392);
    for (const match of strongMatches) {
      const trailing = match[1] ?? "";
      const isTerminalBeforeCloseSpan = trailing
        .trimStart()
        .startsWith("</span");
      if (!isTerminalBeforeCloseSpan) {
        expect(
          trailing.startsWith('{" "}'),
          `Missing explicit {" "} immediately after </strong> near "${trailing.slice(0, 24)}"`,
        ).toBe(true);
      }
    }
  });

  it("10. passes all 15 CI Fortress static hygiene & security invariants on app/plans/page.tsx and this test file", () => {
    const plansSource = fs.readFileSync(PLANS_PAGE_PATH, "utf8");
    const selfSource = fs.readFileSync(SELF_TEST_PATH, "utf8");

    expect(plansSource).not.toMatch(AL_GLASS_RE);
    expect(plansSource).not.toMatch(BACKDROP_BLUR_RE);
    expect(plansSource).not.toMatch(BACKDROP_FILTER_RE);
    expect(plansSource).not.toMatch(COLOR_MIX_RE);
    expect(plansSource).not.toMatch(RGBA_HSLA_RE);
    expect(plansSource).not.toMatch(HEX_ALPHA_RE);
    expect(plansSource).not.toMatch(SLASH_ALPHA_RE);
    expect(plansSource).not.toMatch(LITERAL_UNSAFE_HREF_RE);
    expect(plansSource).not.toMatch(DOM_HTML_SINK_RE);
    expect(plansSource).not.toMatch(DYNAMIC_EXEC_RE);
    expect(plansSource).not.toMatch(CLEARTEXT_HTTP_RE);
    expect(plansSource).not.toContain("9,978");

    const alphaTokens = Array.from(
      plansSource.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE),
    ).map((m) => m[0]);
    const nonScrimTokens = alphaTokens.filter(
      (tok) => !ALLOWED_SCRIM_RE.test(tok),
    );
    expect(nonScrimTokens).toEqual([]);
    expect(alphaTokens).toEqual(["bg-black/55", "dark:bg-black/70"]);

    for (const content of [plansSource, selfSource]) {
      expect(content).not.toContain(FORBIDDEN_WIN_PATH);
      expect(content).not.toContain(FORBIDDEN_MAC_PATH);
      expect(content).not.toContain(FORBIDDEN_HOME_PATH);
      expect(content.toLowerCase()).not.toContain(FORBIDDEN_HANDLE);
      expect(content).not.toContain(DOUBLE_CHECK);
    }
  });

  it("11. renders all 4 new commercial sections with solid Light/Dark editorial surfaces, zero /NN alpha, zero nested interactives, and zero unsafe anchors", () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    renderPlansPage();

    const sectionIds = [
      "plans-audited-60-stock-anchor",
      "plans-deployment-paths",
      "plans-vs-chatgpt-strip",
      "plans-sfc-disclaimer",
    ] as const;

    let hasLightSurface = false;
    let hasDarkSurface = false;

    for (const id of sectionIds) {
      const section = screen.getByTestId(id);
      expect(
        section.querySelectorAll("a button, button a, a a, button button"),
      ).toHaveLength(0);

      for (const anchor of Array.from(
        section.querySelectorAll<HTMLAnchorElement>("a"),
      )) {
        const href = anchor.getAttribute("href") ?? "";
        expect(UNSAFE_DOM_HREF_SCHEME_RE.test(href)).toBe(false);
      }

      const nodes = [
        section,
        ...Array.from(section.querySelectorAll<HTMLElement>("*")),
      ];
      for (const el of nodes) {
        const cls = el.getAttribute("class") ?? "";
        const styleAttr = el.getAttribute("style") ?? "";

        if (/\bbg-(?:white|slate-50)\b/.test(cls)) hasLightSurface = true;
        if (/(?:^|\s)dark:bg-\[#(?:161e2e|0f172a|241d0c)\](?=\s|$)/.test(cls)) {
          hasDarkSurface = true;
        }

        expect(cls).not.toMatch(AL_GLASS_RE);
        expect(cls).not.toMatch(BACKDROP_BLUR_RE);
        expect(cls).not.toMatch(COLOR_MIX_RE);
        expect(cls).not.toMatch(RGBA_HSLA_RE);
        expect(cls).not.toMatch(HEX_ALPHA_RE);
        expect(cls).not.toMatch(SLASH_ALPHA_RE);
        expect(styleAttr).not.toMatch(COLOR_MIX_RE);
        expect(styleAttr).not.toMatch(RGBA_HSLA_RE);
        expect(Array.from(cls.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE))).toEqual(
          [],
        );
      }
    }

    expect(hasLightSurface).toBe(true);
    expect(hasDarkSurface).toBe(true);
  });

  it("12. preserves explicit SWC spacing around 60 US & HKEX heading counts and reserves Chat FAB right/bottom clearance on /plans", () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    renderPlansPage();

    const heading = screen.getByTestId("plans-audited-60-stock-heading");
    expect(heading).toHaveTextContent(
      "Audited across 60 US & HKEX stocks and 5 full market cycles",
    );
    expect(heading.textContent ?? "").not.toContain("60US");
    expect(heading.textContent ?? "").not.toContain("5full");

    // Source-level SWC JSXText regression guard so production builds never collapse {" "} before US &amp; HKEX
    const plansSource = fs.readFileSync(PLANS_PAGE_PATH, "utf8");
    expect(plansSource).toMatch(
      /\{effectiveAuditedProof\.universe_stocks\}\s*\{" "\}US &amp; HKEX/,
    );
    expect(plansSource).toMatch(
      /\{effectiveAuditedProof\.years_covered\}\s*\{" "\}full market cycles/,
    );

    // Floating Chat FAB clearance on audited proof footer row and page root
    const footerRow = screen.getByTestId("plans-audited-anchor-footer");
    expect(footerRow).toHaveClass("sm:pr-24", "lg:pr-28", "print:pr-0");
    expect(
      within(footerRow).getByTestId("plans-live-audit-link"),
    ).toBeInTheDocument();

    const pageRoot = screen.getByTestId("plans-page-root");
    expect(pageRoot).toHaveClass("pb-24", "print:pb-0");
  });

  it("13. copies a concise 10–12 line HK B2B Enterprise Pilot brief from Card #3 with 2s solid emerald Copied feedback and unmount timer cleanup", async () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { unmount } = renderPlansPage();

      const enterpriseCard = screen.getByTestId("deployment-path-enterprise");
      const proofLink = within(enterpriseCard).getByRole("link", {
        name: /Review Enterprise Proof/i,
      });
      const pilotBtn = within(enterpriseCard).getByTestId(
        "plans-copy-pilot-brief",
      );

      expect(proofLink).toHaveAttribute("href", "/showcase");
      expect(pilotBtn).toHaveAttribute("type", "button");
      expect(pilotBtn).toHaveClass("print:hidden");
      expect(pilotBtn).toHaveTextContent("Copy HK Pilot Brief");

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(pilotBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      const brief = String(writeTextMock.mock.calls[0]?.[0] ?? "");
      const lines = brief.split("\n").filter((line) => line.trim().length > 0);
      expect(lines.length).toBeGreaterThanOrEqual(10);
      expect(lines.length).toBeLessThanOrEqual(12);

      // Exact verified Hong Kong B2B Enterprise Pilot specs
      expect(brief).toContain("2–4 week scoped HK on-prem pilot");
      expect(brief).toContain("air-gapped Ollama $0.00/board");
      expect(brief).toContain("private VPC / BYO Gemini");
      expect(brief).toContain("5 Audited Reusable Modules");
      expect(brief).toContain("Numerical Fact Validator v5");
      expect(brief).toContain("0 real hallucinations across 38,387 verified claims");
      expect(brief).toContain("Bilingual PIT Hybrid RAG");
      expect(brief).toContain("Multi-Agent Alpha-Risk-Overlay v2");
      expect(brief).toContain("5/5 calendar years (2022–2026)");
      expect(brief).toContain("+33.24% 20d L/S");
      expect(brief).toContain("Concurrency-Hardened On-Prem Runner");
      expect(brief).toContain("Tamper-Evident SHA-256 Decision Audit Ledger");
      expect(brief).toContain("#52d4a4b7156e");
      expect(brief).toContain("60 US & HKEX stocks");
      expect(brief).toContain("5Y (2022–2026)");
      expect(brief).toContain("1,538 real evals");
      expect(brief).toContain("p=1.0");
      expect(brief).toContain("10,023 automated CI tests");
      expect(brief).toContain("716 Core · 847 API · 8,460 UI");
      expect(brief).toContain("HK SFC Type 4");
      expect(brief).toContain("research-only workflow software");
      expect(brief).toContain("NOT regulated investment advice");
      expect(brief).toContain("p=0.16");
      expect(brief).not.toContain("9,978");
      expect(brief).not.toMatch(/guarant/i);

      // Solid emerald confirmation state (15-Layer CI Fortress compliant)
      expect(pilotBtn).toHaveTextContent("Copied");
      expect(pilotBtn.className).toContain("bg-emerald-50");
      expect(pilotBtn.className).toContain("dark:bg-[#0d241b]");
      expect(pilotBtn.className).toContain("text-emerald-800");
      expect(pilotBtn.className).toContain("dark:text-emerald-300");
      expect(pilotBtn.className).not.toMatch(AL_GLASS_RE);
      expect(pilotBtn.className).not.toMatch(BACKDROP_BLUR_RE);
      expect(pilotBtn.className).not.toMatch(RGBA_HSLA_RE);
      expect(
        Array.from(pilotBtn.className.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)),
      ).toEqual([]);

      // Resets cleanly after 2 seconds
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(pilotBtn).toHaveTextContent("Copy HK Pilot Brief");

      // Re-click and unmount mid-timer to verify clean timer disposal
      await act(async () => {
        fireEvent.click(pilotBtn);
      });
      expect(pilotBtn).toHaveTextContent("Copied");
      unmount();
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      errorSpy.mockRestore();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
    }
  });

  it("14. shows graceful solid rose Copy failed feedback on Card #3 when clipboard and execCommand both fail, then resets after 2s", async () => {
    vi.spyOn(api, "fetchPerformance").mockRejectedValueOnce(new Error("offline"));
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    const writeTextMock = vi
      .fn()
      .mockRejectedValue(new Error("Clipboard blocked"));
    const originalClipboard = navigator.clipboard;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const originalExecCommand = document.execCommand;
    const execCommandMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      writable: true,
      value: execCommandMock,
    });

    try {
      renderPlansPage();
      const pilotBtn = screen.getByTestId("plans-copy-pilot-brief");
      expect(pilotBtn).toHaveTextContent("Copy HK Pilot Brief");

      vi.useFakeTimers();

      await act(async () => {
        fireEvent.click(pilotBtn);
      });

      expect(writeTextMock).toHaveBeenCalledTimes(1);
      expect(execCommandMock).toHaveBeenCalledWith("copy");

      // Solid rose failure feedback (zero /NN alpha, zero blur, zero rgba)
      expect(pilotBtn).toHaveTextContent("Copy failed");
      expect(pilotBtn.className).toContain("bg-rose-50");
      expect(pilotBtn.className).toContain("border-rose-300");
      expect(pilotBtn.className).toContain("text-rose-800");
      expect(pilotBtn.className).toContain("dark:bg-[#2a1218]");
      expect(pilotBtn.className).toContain("dark:border-rose-700");
      expect(pilotBtn.className).toContain("dark:text-rose-300");
      expect(pilotBtn.className).not.toMatch(AL_GLASS_RE);
      expect(pilotBtn.className).not.toMatch(BACKDROP_BLUR_RE);
      expect(pilotBtn.className).not.toMatch(RGBA_HSLA_RE);
      expect(
        Array.from(pilotBtn.className.matchAll(ANY_ALPHA_UTILITY_GLOBAL_RE)),
      ).toEqual([]);

      // Resets cleanly after 2 seconds
      act(() => {
        vi.advanceTimersByTime(2050);
      });
      expect(pilotBtn).toHaveTextContent("Copy HK Pilot Brief");
    } finally {
      vi.useRealTimers();
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: originalClipboard,
      });
      Object.defineProperty(document, "execCommand", {
        configurable: true,
        writable: true,
        value: originalExecCommand,
      });
    }
  });
});
