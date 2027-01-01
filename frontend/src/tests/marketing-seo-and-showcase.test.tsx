/**
 * SEO, OpenGraph/Twitter social preview cards, crawl metadata routes (robots.ts
 * & sitemap.ts), and public /showcase product & audited proof page verification
 * + full CI Fortress hygiene audit across all 6 owned production files.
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
import * as tearSheet from "@/lib/tear-sheet";

vi.mock("next/font/google", () => ({
  Manrope: () => ({ variable: "--font-manrope" }),
  Inter: () => ({ variable: "--font-inter" }),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/showcase",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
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

import * as LayoutModule from "@/app/layout";
import * as OpenGraphImageModule from "@/app/opengraph-image";
import * as TwitterImageModule from "@/app/twitter-image";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import * as ShowcasePageModule from "@/app/showcase/page";
import ShowcasePage from "@/app/showcase/page";

const SRC_ROOT = path.resolve(__dirname, "..");
const APP_ROOT = path.join(SRC_ROOT, "app");

const OWNED_PRODUCTION_FILES = [
  path.join(APP_ROOT, "layout.tsx"),
  path.join(APP_ROOT, "opengraph-image.tsx"),
  path.join(APP_ROOT, "twitter-image.tsx"),
  path.join(APP_ROOT, "robots.ts"),
  path.join(APP_ROOT, "sitemap.ts"),
  path.join(APP_ROOT, "showcase", "page.tsx"),
] as const;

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
const RGBA_HSLA_RE = /\b(?:rgba|hsla)\s*\(/i;
const HEX_ALPHA_RE =
  /(?<![0-9a-zA-Z_-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{4})\b(?![_-])/;
const SLASH_ALPHA_RE = /\b(?:rgb|hsl|oklch|oklab)\s*\([^)]*\/[^)]*\)/i;
const ANY_ALPHA_UTILITY_RE =
  /(?:^|[\s"'`])(?:[a-z0-9[\]():-]+:)*(?:bg|border|ring|divide|text|shadow|outline|from|via|to)-(?:\[[^\]]+\]|[a-z0-9#-]+)\/[0-9]{1,3}\b/;
const CLEARTEXT_HTTP_RE =
  /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org|example\.)[a-z0-9.-]+/i;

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
    "Backtest (2022–2026) is not statistically significant at p < 0.05 (20d net excess L1 p=0.16); research proof, not guaranteed alpha.",
  ],
};

let activeClients: QueryClient[] = [];
const originalSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;

function renderShowcase() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <ShowcasePage />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.NEXT_PUBLIC_SITE_URL;
});

afterEach(() => {
  cleanup();
  for (const client of activeClients) {
    client.clear();
  }
  activeClients = [];
  if (originalSiteUrl === undefined) {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  } else {
    process.env.NEXT_PUBLIC_SITE_URL = originalSiteUrl;
  }
  vi.restoreAllMocks();
});

describe("Root layout SEO & social metadata", () => {
  it("exports complete Next.js Metadata with metadataBase, title template, OpenGraph, and Twitter card", () => {
    const meta = LayoutModule.metadata;
    expect(meta).toBeDefined();
    expect(meta.metadataBase).toBeInstanceOf(URL);
    expect(
      meta.metadataBase instanceof URL ? meta.metadataBase.origin : "",
    ).toBe("https://marketpulse.finance");
    expect(meta.applicationName).toBe("MarketPulse");
    expect(meta.category).toBe("finance");
    expect(meta.title).toEqual({
      default:
        "MarketPulse — Audited US & HKEX AI Research & Risk Intelligence",
      template: "%s · MarketPulse",
    });
    expect(meta.description).toContain("60 US & HKEX stocks");
    expect(meta.description).toContain("not investment advice");
    expect(Array.isArray(meta.keywords)).toBe(true);
    expect((meta.keywords as string[]).length).toBeGreaterThanOrEqual(5);

    const og = meta.openGraph as Record<string, unknown>;
    expect(og.type).toBe("website");
    expect(og.siteName).toBe("MarketPulse");
    expect(og.title).toBe(
      "MarketPulse — Audited US & HKEX AI Research & Risk Intelligence",
    );
    expect(String(og.description)).toContain("1,538 real evals");

    const twitter = meta.twitter as Record<string, unknown>;
    expect(twitter.card).toBe("summary_large_image");
    expect(twitter.title).toBe(
      "MarketPulse — Audited US & HKEX AI Research & Risk Intelligence",
    );
    expect(String(twitter.description)).toContain("0 memorization (p=1.0)");
    expect(typeof LayoutModule.default).toBe("function");
  });

  it("honors NEXT_PUBLIC_SITE_URL when resolving metadataBase", async () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://research.marketpulse.example";
    vi.resetModules();
    const freshLayout = await import("@/app/layout");
    const freshBase = freshLayout.metadata.metadataBase;
    expect(freshBase).toBeInstanceOf(URL);
    expect(freshBase instanceof URL ? freshBase.origin : "").toBe(
      "https://research.marketpulse.example",
    );
  });
});

describe("robots.ts and sitemap.ts metadata routes", () => {
  it("robots() advertises public crawl routes and disallows private API & admin paths", () => {
    const config = robots();
    const rules = Array.isArray(config.rules) ? config.rules : [config.rules];
    expect(rules.length).toBeGreaterThanOrEqual(1);

    const rule = rules[0];
    expect(rule?.userAgent).toBe("*");
    expect(rule?.allow).toEqual(
      expect.arrayContaining(["/showcase", "/login", "/signup"]),
    );
    expect(rule?.disallow).toEqual(
      expect.arrayContaining(["/api/", "/admin/"]),
    );
    expect(config.sitemap).toBe("https://marketpulse.finance/sitemap.xml");
  });

  it("robots() and sitemap() respect NEXT_PUBLIC_SITE_URL with https:// safety", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://desk.marketpulse.finance/";
    expect(robots().sitemap).toBe(
      "https://desk.marketpulse.finance/sitemap.xml",
    );

    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);
    expect(urls).toEqual(
      expect.arrayContaining([
        "https://desk.marketpulse.finance/showcase",
        "https://desk.marketpulse.finance/login",
        "https://desk.marketpulse.finance/signup",
      ]),
    );
    for (const url of urls) {
      expect(url.startsWith("https://")).toBe(true);
      expect(url).not.toContain("/api/");
      expect(url).not.toContain("/admin/");
    }

    const showcaseEntry = entries.find((e) => e.url.endsWith("/showcase"));
    expect(showcaseEntry?.priority).toBe(1.0);
  });
});

describe("opengraph-image.tsx and twitter-image.tsx social preview cards", () => {
  it("exports required 1200x630 PNG metadata and renders valid ImageResponse instances", () => {
    for (const mod of [OpenGraphImageModule, TwitterImageModule]) {
      expect(mod.alt).toBe(
        "MarketPulse — Audited US & HKEX AI Research & Risk Intelligence",
      );
      expect(mod.size).toEqual({ width: 1200, height: 630 });
      expect(mod.contentType).toBe("image/png");
      expect(typeof mod.default).toBe("function");

      const response = mod.default();
      expect(response).toBeInstanceOf(Response);
    }
  });

  it("uses Satori-safe inline flexbox styling with dark obsidian canvas and all 4 audited proof pills", () => {
    for (const fileName of ["opengraph-image.tsx", "twitter-image.tsx"]) {
      const src = fs.readFileSync(path.join(APP_ROOT, fileName), "utf8");
      expect(src).toContain("#0E1116");
      expect(src).toContain("MarketPulse");
      expect(src).toContain("Audited US &amp; HKEX AI Research &amp; Risk Intelligence");
      expect(src).toContain("60 Stocks · 5Y (2022–2026)");
      expect(src).toContain("1,538 Real Evals · 5/5 Yrs Positive");
      expect(src).toContain("0 Memorization (p=1.0)");
      expect(src).toContain("0 Real Hallucinations · 10,023 Tests");
      expect(src).toContain("Research &amp; Risk Intelligence · Not Investment Advice");

      // Satori constraints: zero CSS Grid, zero Tailwind className attributes
      expect(src).not.toMatch(/display\s*:\s*["']grid["']/i);
      expect(src).not.toMatch(/\bclassName\s*=/);
    }
  });
});

describe("Public /showcase Product & Audited Proof Page", () => {
  it("renders concise above-the-fold hero (<45 words) with live workspace and 60-stock audit CTAs", async () => {
    const fetchProofSpy = vi
      .spyOn(api, "fetchBacktestProof")
      .mockResolvedValueOnce(LIVE_60_STOCK_PROOF);
    const fetchMeSpy = vi.spyOn(api, "fetchMe");

    renderShowcase();

    const hero = screen.getByTestId("showcase-hero");
    expect(hero).toHaveTextContent("US & HKEX Multi-Agent Research Desk");
    expect(hero).toHaveTextContent(
      "Four AI Specialists. One Audited Risk Overlay. Zero Hallucinated Numbers.",
    );

    const heroWords = (hero.textContent ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    expect(heroWords.length).toBeLessThan(45);

    const workspaceCta = screen.getByTestId("showcase-cta-workspace");
    expect(workspaceCta).toHaveAttribute("href", "/");
    expect(workspaceCta).toHaveTextContent("Open Live Workspace");

    const auditCta = screen.getByTestId("showcase-cta-audit");
    expect(auditCta).toHaveAttribute("href", "/performance");
    expect(auditCta).toHaveTextContent("Inspect 60-Stock Audit");

    await waitFor(() => {
      expect(fetchProofSpy).toHaveBeenCalledTimes(1);
      expect(
        screen.getByTestId("showcase-proof-source-badge"),
      ).toHaveTextContent("Live API verified");
    });
    expect(screen.getByTestId("backtest-proof-strip")).toHaveTextContent(
      "60 stocks · 5Y · 1,538 evals",
    );
    // Works logged-out without ever calling auth-gated fetchMe
    expect(fetchMeSpy).not.toHaveBeenCalled();
  });

  it("handles offline/error API gracefully by keeping BacktestProofStrip visible with audited 60-stock fallback", async () => {
    vi.spyOn(api, "fetchBacktestProof").mockRejectedValueOnce(
      new api.ApiError(503, "Backend offline"),
    );

    renderShowcase();

    await waitFor(() => {
      expect(
        screen.getByTestId("showcase-proof-source-badge"),
      ).toHaveTextContent("Audited 60-stock snapshot");
    });

    const strip = screen.getByTestId("backtest-proof-strip");
    expect(strip).toHaveTextContent("60 stocks · 5Y · 1,538 evals");
    expect(strip).toHaveTextContent("0 Memorization");
    expect(strip).toHaveTextContent("SHA-256 Verified");
  });

  it("renders the 5-Year Cycle Proof Table (2022–2026) with exact audited metrics, L/S Sharpe header, and Quorum blinding failure flag", () => {
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );
    renderShowcase();

    const table = screen.getByTestId("showcase-cycle-table");
    expect(
      within(table).getByRole("columnheader", { name: /^L\/S Sharpe$/i }),
    ).toBeInTheDocument();

    const overlayRow = screen.getByTestId(
      "showcase-cycle-row-alpha-risk-overlay",
    );
    expect(overlayRow).toHaveTextContent("Alpha-Risk-Overlay v2");
    expect(overlayRow).toHaveTextContent("5/5 positive");
    expect(overlayRow).toHaveTextContent("+3.57%");
    expect(overlayRow).toHaveTextContent("+0.51%");
    expect(overlayRow).toHaveTextContent("+10.36%");
    expect(overlayRow).toHaveTextContent("+10.69%");
    expect(overlayRow).toHaveTextContent("+4.78%");
    expect(overlayRow).toHaveTextContent("+33.24%");
    expect(overlayRow).toHaveTextContent("+0.71");
    expect(overlayRow).toHaveTextContent("Pass (p=1.0)");

    const singleLlmRow = screen.getByTestId("showcase-cycle-row-single-llm");
    expect(singleLlmRow).toHaveTextContent("Single-LLM");
    expect(singleLlmRow).toHaveTextContent("+14.66%");

    const quorumRow = screen.getByTestId(
      "showcase-cycle-row-calibrated-quorum",
    );
    expect(quorumRow).toHaveTextContent("Calibrated Quorum");
    expect(quorumRow).toHaveTextContent("+27.64%");
    expect(quorumRow).toHaveTextContent("Failed (p=0.0192)");
  });

  it("renders 3 compact empirical architecture cards (<25 words each), two-audience strip, and honest SFC Type 4 footer", () => {
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );
    renderShowcase();

    const decisionIds = [
      "showcase-decision-horizon-20d",
      "showcase-decision-structured-pit",
      "showcase-decision-role-separated-gate",
    ] as const;

    for (const id of decisionIds) {
      const card = screen.getByTestId(id);
      const summary = card.querySelector("p");
      expect(summary).not.toBeNull();
      const summaryWords = (summary?.textContent ?? "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      expect(summaryWords.length).toBeLessThan(25);
    }

    expect(
      screen.getByTestId("showcase-decision-structured-pit"),
    ).toHaveTextContent("-1.04%");
    expect(
      screen.getByTestId("showcase-decision-role-separated-gate"),
    ).toHaveTextContent("p=1.0");

    const investorsCard = screen.getByTestId("showcase-audience-investors");
    expect(investorsCard).toHaveTextContent("Busy US & HKEX Investors");
    expect(investorsCard).toHaveTextContent("5-minute daily brief");
    expect(investorsCard).toHaveTextContent("HKEX Rule 501 tick precision");
    expect(investorsCard).toHaveTextContent("Verified source citations");

    const institutionalCard = screen.getByTestId(
      "showcase-audience-institutional",
    );
    expect(institutionalCard).toHaveTextContent(
      "Institutional & On-Prem Teams",
    );
    expect(institutionalCard).toHaveTextContent(
      "Air-gapped Ollama & BYO Gemini",
    );
    expect(institutionalCard).toHaveTextContent(
      "local zero-egress execution or private cloud API keys",
    );
    expect(institutionalCard).toHaveTextContent("SHA-256 tamper-evident ledger");
    expect(institutionalCard).toHaveTextContent("10,023 automated CI tests");

    const footer = screen.getByTestId("showcase-honest-footer");
    expect(footer.tagName).toBe("SECTION");
    expect(footer).toHaveTextContent("SFC Type 4");
    expect(footer).toHaveTextContent("p=0.16");
    expect(footer).toHaveTextContent("Not Regulated Investment Advice");
  });

  it("widens container to max-w-6xl, includes Plans nav link, and wires Print Brief button cleanly for 1-page PDF export", () => {
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );
    const printSpy = vi
      .spyOn(window, "print")
      .mockImplementation(() => undefined);

    renderShowcase();

    const page = screen.getByTestId("showcase-page");
    expect(page.className).toContain("max-w-6xl");
    expect(page.className).toContain("print:max-w-none");

    const plansLink = screen.getByTestId("showcase-nav-plans");
    expect(plansLink).toHaveAttribute("href", "/plans");
    expect(plansLink).toHaveTextContent("Plans");

    const printBtn = screen.getByTestId("showcase-print-btn");
    expect(printBtn).toHaveAttribute("type", "button");
    expect(printBtn).toHaveTextContent("Print Brief");
    expect(printBtn.className).toContain("print:hidden");

    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it("toggles EN | 繁中 executive Hong Kong Traditional Chinese while preserving exact audited numbers and print support", () => {
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );
    const printSpy = vi
      .spyOn(window, "print")
      .mockImplementation(() => undefined);

    renderShowcase();

    const enBtn = screen.getByTestId("showcase-lang-en");
    const zhBtn = screen.getByTestId("showcase-lang-zh");
    expect(enBtn).toHaveAttribute("aria-pressed", "true");
    expect(zhBtn).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("showcase-page")).toHaveAttribute("lang", "en");

    // Switch to 繁中 (Executive HK Traditional Chinese)
    fireEvent.click(zhBtn);

    expect(enBtn).toHaveAttribute("aria-pressed", "false");
    expect(zhBtn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("showcase-page")).toHaveAttribute(
      "lang",
      "zh-HK",
    );

    expect(screen.getByTestId("showcase-hero")).toHaveTextContent(
      "美股及港股多代理研究台",
    );
    expect(screen.getByTestId("showcase-hero")).toHaveTextContent(
      "零幻覺數值驗證",
    );

    const proofStrip = screen.getByTestId("backtest-proof-strip");
    expect(proofStrip).toHaveTextContent("實證回測");
    expect(proofStrip).toHaveTextContent("複製摘要");
    expect(proofStrip).toHaveTextContent("PNG 圖卡");
    expect(proofStrip).toHaveTextContent("60 股 · 5 年 · 1,538 次評估");
    expect(
      screen.getByTestId("showcase-cycle-row-alpha-risk-overlay"),
    ).toHaveTextContent("+33.24%");
    expect(
      screen.getByTestId("showcase-cycle-row-alpha-risk-overlay"),
    ).toHaveTextContent("+0.71");
    expect(
      screen.getByTestId("showcase-cycle-row-alpha-risk-overlay"),
    ).toHaveTextContent("通過 (p=1.0)");
    expect(
      screen.getByTestId("showcase-cycle-row-calibrated-quorum"),
    ).toHaveTextContent("未通過 (p=0.0192)");
    expect(
      screen.getByTestId("showcase-decision-role-separated-gate"),
    ).toHaveTextContent("無前視偏差盲測");
    expect(screen.getByTestId("showcase-audience-investors")).toHaveTextContent(
      "港股 501 規則價位與每手股數",
    );
    expect(
      screen.getByTestId("showcase-audience-institutional"),
    ).toHaveTextContent("本地零外洩 Ollama");
    expect(
      screen.getByTestId("showcase-audience-institutional"),
    ).toHaveTextContent("10,023 項自動化 CI 測試");

    const disclaimer = screen.getByTestId("showcase-honest-footer");
    expect(disclaimer.tagName).toBe("SECTION");
    expect(disclaimer).toHaveTextContent("非證監會第 4 類受規管投資意見");
    expect(disclaimer).toHaveTextContent("p=0.16");

    // Print Brief button switches cleanly to 列印簡報 and still prints
    const printBtn = screen.getByTestId("showcase-print-btn");
    expect(printBtn).toHaveTextContent("列印簡報");
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Switch back to EN cleanly (including embedded BacktestProofStrip)
    fireEvent.click(enBtn);
    expect(screen.getByTestId("showcase-hero")).toHaveTextContent(
      "US & HKEX Multi-Agent Research Desk",
    );
    expect(screen.getByTestId("backtest-proof-strip")).toHaveTextContent(
      "Audited Proof",
    );
  });

  it("copies language-aware 2-line audited pitch via Share button with 2s Copied / 已複製 feedback and safe fallback", async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
        LIVE_60_STOCK_PROOF,
      );
      const copySpy = vi
        .spyOn(tearSheet, "copyTextToClipboard")
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      renderShowcase();

      const shareBtn = screen.getByTestId("showcase-share-btn");
      expect(shareBtn).toHaveTextContent("Share");
      expect(shareBtn.className).toContain("print:hidden");

      // EN copy success
      await act(async () => {
        fireEvent.click(shareBtn);
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(1);
      const enPitch = copySpy.mock.calls[0]?.[0] ?? "";
      expect(enPitch).toContain("MarketPulse");
      expect(enPitch).toContain("+33.24%");
      expect(enPitch).toContain("p=1.0");
      expect(enPitch).toContain("p=0.16");
      expect(enPitch).toContain(window.location.href);
      expect(enPitch.split("\n")).toHaveLength(2);
      expect(shareBtn).toHaveTextContent("Copied");
      expect(shareBtn).toHaveAttribute("data-share-state", "copied");

      // Auto-resets after 2s
      await act(async () => {
        vi.advanceTimersByTime(2000);
      });
      expect(shareBtn).toHaveTextContent("Share");
      expect(shareBtn).toHaveAttribute("data-share-state", "idle");

      // Switch to 繁中 and share
      fireEvent.click(screen.getByTestId("showcase-lang-zh"));
      expect(shareBtn).toHaveTextContent("分享摘要");
      await act(async () => {
        fireEvent.click(shareBtn);
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(2);
      const zhPitch = copySpy.mock.calls[1]?.[0] ?? "";
      expect(zhPitch).toContain("美股及港股多代理研究台");
      expect(zhPitch).toContain("非證監會第 4 類受規管投資意見");
      expect(zhPitch).toContain(window.location.href);
      expect(zhPitch.split("\n")).toHaveLength(2);
      expect(shareBtn).toHaveTextContent("已複製");

      // Graceful failure fallback when clipboard unavailable
      await act(async () => {
        fireEvent.click(shareBtn);
        await Promise.resolve();
      });
      expect(copySpy).toHaveBeenCalledTimes(3);
      expect(shareBtn).toHaveTextContent("複製失敗");
      expect(shareBtn).toHaveAttribute("data-share-state", "error");
    } finally {
      vi.useRealTimers();
    }
  });

  it("switches all 3 real audited pipeline trace tabs in EN and 繁中 with <60 words per case and solid-editorial CI Fortress hygiene", () => {
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );

    const { container } = renderShowcase();

    const traceSection = screen.getByTestId("showcase-engine-trace");
    expect(traceSection.className).toContain("al-print-block");
    expect(traceSection).toHaveTextContent("Inside One Audited Decision");

    // Verify placement cleanly between 5-Year Table and 3 Empirical Decisions cards
    const cycleSection = screen.getByTestId("showcase-cycle-table-section");
    const archSection = screen.getByTestId("showcase-architecture-section");
    expect(
      cycleSection.compareDocumentPosition(traceSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeGreaterThan(0);
    expect(
      traceSection.compareDocumentPosition(archSection) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeGreaterThan(0);

    const tab0 = screen.getByTestId("showcase-trace-tab-0");
    const tab1 = screen.getByTestId("showcase-trace-tab-1");
    const tab2 = screen.getByTestId("showcase-trace-tab-2");
    const panel = screen.getByTestId("showcase-trace-panel");

    // Case 0 (default): AVGO US Semiconductor
    expect(tab0).toHaveAttribute("aria-selected", "true");
    expect(tab1).toHaveAttribute("aria-selected", "false");
    expect(tab2).toHaveAttribute("aria-selected", "false");
    expect(panel).toHaveTextContent("AVGO");
    expect(panel).toHaveTextContent("1. 4-Desk Signal");
    expect(panel).toHaveTextContent("2. Validator v5 Audit");
    expect(panel).toHaveTextContent("3. Risk-Overlay Gate");
    expect(panel).toHaveTextContent("4. Audited Result");
    expect(panel).toHaveTextContent("0 real hallucinations");
    expect(panel).toHaveTextContent("+10.39%");
    expect(panel).toHaveTextContent("wave5_track1f_v3val_results.json");

    const countActiveStepWords = () => {
      const steps = [0, 1, 2, 3].map((idx) =>
        screen.getByTestId(`showcase-trace-step-${idx}`),
      );
      return steps
        .flatMap((el) =>
          Array.from(el.querySelectorAll("p")).map((p) =>
            (p.textContent ?? "").trim(),
          ),
        )
        .join(" ")
        .split(/\s+/)
        .filter(Boolean).length;
    };
    expect(countActiveStepWords()).toBeLessThan(60);

    // Case 1: 0005.HK HSBC Blue-Chip (40 bps HKEX + Rule 501)
    fireEvent.click(tab1);
    expect(tab0).toHaveAttribute("aria-selected", "false");
    expect(tab1).toHaveAttribute("aria-selected", "true");
    expect(tab2).toHaveAttribute("aria-selected", "false");
    expect(panel).toHaveTextContent("0005.HK");
    expect(panel).toHaveTextContent("40 bps");
    expect(panel).toHaveTextContent("Rule 501");
    expect(panel).toHaveTextContent("+7.60%");
    expect(countActiveStepWords()).toBeLessThan(60);

    // Case 2: NFLX High-VIX Crisis Gate (VIX 30.19 + n=266 cohort)
    fireEvent.click(tab2);
    expect(tab0).toHaveAttribute("aria-selected", "false");
    expect(tab1).toHaveAttribute("aria-selected", "false");
    expect(tab2).toHaveAttribute("aria-selected", "true");
    expect(panel).toHaveTextContent("NFLX");
    expect(panel).toHaveTextContent("VIX 30.19");
    expect(panel).toHaveTextContent("NO_EDGE");
    expect(panel).toHaveTextContent("-9.10%");
    expect(panel).toHaveTextContent("n=266");
    expect(panel).toHaveTextContent("+0.12%");
    expect(panel).toHaveTextContent("-8.09%");
    expect(countActiveStepWords()).toBeLessThan(60);

    // Switch to 繁中 (Executive HK Traditional Chinese) and cycle all 3 tabs
    fireEvent.click(screen.getByTestId("showcase-lang-zh"));
    expect(traceSection).toHaveTextContent("拆解單筆實證審計決策");
    expect(panel).toHaveTextContent("1. 四組分析訊號");
    expect(panel).toHaveTextContent("2. Validator v5 審計");
    expect(panel).toHaveTextContent("3. 風控疊層閘門");
    expect(panel).toHaveTextContent("4. 實證結算結果");
    expect(panel).toHaveTextContent("空倉觀望 · 避過 -9.10%");
    expect(panel).toHaveTextContent("高 VIX n=266");

    fireEvent.click(tab1);
    expect(tab1).toHaveAttribute("aria-selected", "true");
    expect(panel).toHaveTextContent("滙豐控股");
    expect(panel).toHaveTextContent("501 規則 HK$0.05");
    expect(panel).toHaveTextContent("盈富基金");
    expect(panel).toHaveTextContent("+7.60%");

    fireEvent.click(tab0);
    expect(tab0).toHaveAttribute("aria-selected", "true");
    expect(panel).toHaveTextContent("美股 15 bps 成本");
    expect(panel).toHaveTextContent("0 實質數值幻覺");
    expect(panel).toHaveTextContent("+10.39%");

    // Solid-editorial CI Fortress DOM check across the interactive trace section
    expect(
      traceSection.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);
    for (const el of [
      traceSection,
      ...Array.from(traceSection.querySelectorAll<HTMLElement>("*")),
    ]) {
      const cls = el.getAttribute("class") ?? "";
      const style = el.getAttribute("style") ?? "";
      expect(cls).not.toMatch(AL_GLASS_RE);
      expect(cls).not.toMatch(BACKDROP_BLUR_RE);
      expect(cls).not.toMatch(COLOR_MIX_RE);
      expect(cls).not.toMatch(ANY_ALPHA_UTILITY_RE);
      expect(style).not.toMatch(COLOR_MIX_RE);
      expect(style).not.toMatch(RGBA_HSLA_RE);
    }
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(3);
  });
});

describe("CI Fortress hygiene & Next.js 16 export discipline across all owned files", () => {
  it("enforces zero backdrop-blur, zero al-glass, zero color-mix, zero non-scrim alpha, zero rgba/hsla/hex-alpha, and zero cleartext http://", () => {
    for (const filePath of OWNED_PRODUCTION_FILES) {
      const src = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");

      expect(src, `${rel} al-glass`).not.toMatch(AL_GLASS_RE);
      expect(src, `${rel} backdrop-blur`).not.toMatch(BACKDROP_BLUR_RE);
      expect(src, `${rel} backdrop-filter`).not.toMatch(BACKDROP_FILTER_RE);
      expect(src, `${rel} color-mix`).not.toMatch(COLOR_MIX_RE);
      expect(src, `${rel} rgba/hsla`).not.toMatch(RGBA_HSLA_RE);
      expect(src, `${rel} hex-alpha`).not.toMatch(HEX_ALPHA_RE);
      expect(src, `${rel} slash-alpha`).not.toMatch(SLASH_ALPHA_RE);
      expect(src, `${rel} Tailwind /NN alpha`).not.toMatch(ANY_ALPHA_UTILITY_RE);
      expect(src, `${rel} cleartext http://`).not.toMatch(CLEARTEXT_HTTP_RE);
    }

    // Strict Next.js 16 default-only export on client ShowcasePage
    expect(Object.keys(ShowcasePageModule)).toEqual(["default"]);
    expect(typeof ShowcasePageModule.default).toBe("function");
  });

  it("renders /showcase DOM with solid Light/Dark surfaces, zero nested interactives, and zero translucent classes", () => {
    vi.spyOn(api, "fetchBacktestProof").mockResolvedValueOnce(
      LIVE_60_STOCK_PROOF,
    );
    const { container } = renderShowcase();

    expect(
      container.querySelectorAll("a button, button a, a a, button button"),
    ).toHaveLength(0);

    const nodes = [
      container,
      ...Array.from(container.querySelectorAll<HTMLElement>("*")),
    ];
    let hasLightSurface = false;
    let hasDarkSurface = false;

    for (const el of nodes) {
      const cls = el.getAttribute("class") ?? "";
      const style = el.getAttribute("style") ?? "";
      if (/\bbg-white\b/.test(cls)) hasLightSurface = true;
      if (/(?:^|\s)dark:bg-\[#(?:161e2e|0f172a)\](?=\s|$)/.test(cls)) {
        hasDarkSurface = true;
      }

      expect(cls).not.toMatch(AL_GLASS_RE);
      expect(cls).not.toMatch(BACKDROP_BLUR_RE);
      expect(cls).not.toMatch(COLOR_MIX_RE);
      expect(cls).not.toMatch(ANY_ALPHA_UTILITY_RE);
      expect(style).not.toMatch(COLOR_MIX_RE);
      expect(style).not.toMatch(RGBA_HSLA_RE);
    }

    expect(hasLightSurface).toBe(true);
    expect(hasDarkSurface).toBe(true);

    // Ensure every section landmark is accessible and non-empty
    expect(within(container).getByRole("table")).toBeInTheDocument();
  });
});
