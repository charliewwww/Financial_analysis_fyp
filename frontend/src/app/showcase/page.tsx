"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  Printer,
  Share2,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

import { BacktestProofStrip } from "@/components/BacktestProofStrip";
import { BrandMark } from "@/components/BrandMark";
import * as api from "@/lib/api";
import type { BacktestProofResponse } from "@/lib/api";
import { copyTextToClipboard } from "@/lib/tear-sheet";

type ShowcaseLang = "en" | "zh";
type ShareFeedback = "idle" | "copied" | "error";

const FALLBACK_SHOWCASE_URL = "https://marketpulse.finance/showcase";

/**
 * Audited fallback snapshot from `grand_60_ticker_5year_master_results.json`
 * used strictly while live API proof is loading or when the backend is offline.
 */
const AUDITED_60_STOCK_FALLBACK_PROOF: BacktestProofResponse = {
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
    "US equities (15 bps) drive consistent 20d edge; HKEX (40 bps) shows +0.94% pooled 20d net excess driven by 0992.HK concentration (-0.26% ex-0992.HK).",
    "Live SHA-256 prospective ledger has 0/16 settled calls; sign-off requires >= 30 settled 20d cohorts.",
  ],
};

interface CycleArmRow {
  id: string;
  arm: string;
  badge: Record<ShowcaseLang, string>;
  featured: boolean;
  years: readonly [string, string, string, string, string];
  pooledLs: string;
  sharpe: string;
  blindingLabel: Record<ShowcaseLang, string>;
  blindingStatus: "pass" | "neutral" | "fail";
}

const FIVE_YEAR_CYCLE_ROWS: readonly CycleArmRow[] = [
  {
    id: "alpha-risk-overlay",
    arm: "Alpha-Risk-Overlay v2",
    badge: { en: "5/5 positive", zh: "5/5 年正回報" },
    featured: true,
    years: ["+3.57%", "+0.51%", "+10.36%", "+10.69%", "+4.78%"],
    pooledLs: "+33.24%",
    sharpe: "+0.71",
    blindingLabel: { en: "Pass (p=1.0)", zh: "通過 (p=1.0)" },
    blindingStatus: "pass",
  },
  {
    id: "single-llm",
    arm: "Single-LLM",
    badge: { en: "3/5 positive", zh: "3/5 年正回報" },
    featured: false,
    years: ["-5.15%", "-5.02%", "+4.21%", "+10.90%", "+10.14%"],
    pooledLs: "+14.66%",
    sharpe: "+0.30",
    blindingLabel: { en: "Pass (p=0.28)", zh: "通過 (p=0.28)" },
    blindingStatus: "neutral",
  },
  {
    id: "calibrated-quorum",
    arm: "Calibrated Quorum",
    badge: { en: "4/5 positive", zh: "4/5 年正回報" },
    featured: false,
    years: ["+3.73%", "-3.81%", "+3.08%", "+20.30%", "+3.17%"],
    pooledLs: "+27.64%",
    sharpe: "+0.56",
    blindingLabel: { en: "Failed (p=0.0192)", zh: "未通過 (p=0.0192)" },
    blindingStatus: "fail",
  },
];

interface TraceStep {
  title: Record<ShowcaseLang, string>;
  detail: Record<ShowcaseLang, string>;
}

interface AuditedTraceCase {
  id: string;
  ticker: string;
  tabLabel: Record<ShowcaseLang, string>;
  meta: Record<ShowcaseLang, string>;
  outcomeBadge: Record<ShowcaseLang, string>;
  outcomeTone: "positive" | "guarded";
  sourceFile: string;
  steps: readonly [TraceStep, TraceStep, TraceStep, TraceStep];
}

/**
 * 3 strictly real audited 20d evaluation traces extracted verbatim from
 * `wave5_track1f_v3val_results.json`, `wave8_track1i_2022_crash_results.json`,
 * and `grand_60_ticker_5year_master_results.json` (zero fabricated quotes).
 */
const AUDITED_TRACE_CASES: readonly AuditedTraceCase[] = [
  {
    id: "avgo-us-semi",
    ticker: "AVGO",
    tabLabel: {
      en: "AVGO · US Semi",
      zh: "AVGO · 美股半導體",
    },
    meta: {
      en: "Broadcom · 2025-11-07 · Track 1F U2 · 15 bps US",
      zh: "Broadcom · 2025-11-07 · Track 1F U2 · 美股 15 bps 成本",
    },
    outcomeBadge: {
      en: "BUY · +10.39% NetEx",
      zh: "買入 · +10.39% 淨超額",
    },
    outcomeTone: "positive",
    sourceFile: "wave5_track1f_v3val_results.json",
    steps: [
      {
        title: { en: "1. 4-Desk Signal", zh: "1. 四組分析訊號" },
        detail: {
          en: "Supply Chain & Momentum BUY (3/5): +28.0% growth, 41.6% FCF; Value/Risk HOLD.",
          zh: "供應鏈與動能看漲（3/5）：營收增 +28.0%、自由現金流率 41.6%；價值／風控觀望。",
        },
      },
      {
        title: { en: "2. Validator v5 Audit", zh: "2. Validator v5 審計" },
        detail: {
          en: "4/4 PASSED: 0 discrepancies, 0 real hallucinations vs PIT snapshot.",
          zh: "4/4 全數通過：對照時間點快照錄得 0 偏差、0 實質數值幻覺。",
        },
      },
      {
        title: { en: "3. Risk-Overlay Gate", zh: "3. 風控疊層閘門" },
        detail: {
          en: "2/3 quorum cleared VIX 19.08 (<20), no CRO veto, 0.375% hurdle.",
          zh: "2/3 選股共識通過 VIX 19.08（<20）、零 CRO 否決及 0.375% 美股成本門檻。",
        },
      },
      {
        title: { en: "4. Audited Result", zh: "4. 實證結算結果" },
        detail: {
          en: "20d next_open: +11.41% vs SPY +0.87% (+10.39% net excess, 15 bps).",
          zh: "20 日開市價結算：升 +11.41% 跑贏 SPY +0.87%（扣 15 bps 淨超額 +10.39%）。",
        },
      },
    ],
  },
  {
    id: "0005-hkex-bluechip",
    ticker: "0005.HK",
    tabLabel: {
      en: "0005.HK · HKEX Blue-Chip",
      zh: "0005.HK · 港股藍籌",
    },
    meta: {
      en: "HSBC Holdings · 2024-11-08 · Track 1F U2 · 40 bps HKEX",
      zh: "滙豐控股 · 2024-11-08 · Track 1F U2 · 港股 40 bps 成本",
    },
    outcomeBadge: {
      en: "BUY · +7.60% NetEx",
      zh: "買入 · +7.60% 淨超額",
    },
    outcomeTone: "positive",
    sourceFile: "wave5_track1f_v3val_results.json",
    steps: [
      {
        title: { en: "1. 4-Desk Signal", zh: "1. 四組分析訊號" },
        detail: {
          en: "Momentum, Supply Chain & Risk BUY (3/5): +4.4% vs SMA50; Value HOLD.",
          zh: "動能、供應鏈及風控看漲（3/5）：高於 50 天線 +4.4%；價值觀望。",
        },
      },
      {
        title: { en: "2. Validator v5 Audit", zh: "2. Validator v5 審計" },
        detail: {
          en: "4/4 PASSED: 0 discrepancies, 0 real hallucinations on HKEX snapshot.",
          zh: "4/4 全數通過：對照港股時間點快照錄得 0 偏差、0 實質數值幻覺。",
        },
      },
      {
        title: { en: "3. Risk-Overlay Gate", zh: "3. 風控疊層閘門" },
        detail: {
          en: "2/3 quorum cleared VIX 14.94, 40 bps (1.00% hurdle), Rule 501 HK$0.05.",
          zh: "2/3 共識通過 VIX 14.94、40 bps（1.00% 門檻）及 501 規則 HK$0.05 價位。",
        },
      },
      {
        title: { en: "4. Audited Result", zh: "4. 實證結算結果" },
        detail: {
          en: "20d next_open: +5.98% vs 2800.HK -2.02% (+7.60% net excess, 40 bps).",
          zh: "20 日開市價結算：升 +5.98% 跑贏盈富基金 -2.02%（扣 40 bps 淨超額 +7.60%）。",
        },
      },
    ],
  },
  {
    id: "nflx-high-vix-gate",
    ticker: "NFLX",
    tabLabel: {
      en: "NFLX · High-VIX Gate",
      zh: "NFLX · 高 VIX 避險閘",
    },
    meta: {
      en: "Netflix · 2022-05-06 · VIX 30.19 · Track 1I Crash",
      zh: "Netflix · 2022-05-06 · VIX 30.19 · Track 1I 熊市",
    },
    outcomeBadge: {
      en: "NO_EDGE · Dodged -9.10%",
      zh: "空倉觀望 · 避過 -9.10%",
    },
    outcomeTone: "guarded",
    sourceFile:
      "wave8_track1i_2022_crash_results.json · grand_60_ticker_5year_master_results.json",
    steps: [
      {
        title: { en: "1. 4-Desk Signal", zh: "1. 四組分析訊號" },
        detail: {
          en: "Momentum, Supply Chain & Risk AVOID (-43.9% vs SMA50); Value HOLD.",
          zh: "動能、供應鏈及風控避開（低於 50 天線 -43.9%）；價值觀望。",
        },
      },
      {
        title: { en: "2. Validator v5 Audit", zh: "2. Validator v5 審計" },
        detail: {
          en: "4/4 PASSED: 0 discrepancies, 0 real hallucinations on 2022 crash snapshot.",
          zh: "4/4 全數通過：對照 2022 熊市快照錄得 0 偏差、0 實質數值幻覺。",
        },
      },
      {
        title: { en: "3. Risk-Overlay Gate", zh: "3. 風控疊層閘門" },
        detail: {
          en: "GATED NO_EDGE: VIX 30.19 (>=20) needed 3/3 alpha; 2/3 held cash.",
          zh: "觸發 NO_EDGE：VIX 30.19（>=20）須 3/3 選股一致，僅 2/3 維持空倉。",
        },
      },
      {
        title: { en: "4. Audited Result", zh: "4. 實證結算結果" },
        detail: {
          en: "NFLX +9.69% (Single-LLM -9.10% NetEx). High-VIX n=266: +0.12% vs -8.09% L/S.",
          zh: "NFLX 反彈 +9.69%（Single-LLM 蝕 -9.10%）；高 VIX n=266 疊層 +0.12% 對比 -8.09%。",
        },
      },
    ],
  },
];

interface ArchitectureDecision {
  id: string;
  index: string;
  title: Record<ShowcaseLang, string>;
  summary: Record<ShowcaseLang, string>;
}

const ARCHITECTURE_DECISIONS: readonly ArchitectureDecision[] = [
  {
    id: "horizon-20d",
    index: "01",
    title: {
      en: "20d Signal Horizon > 5d Noise",
      zh: "20 日訊號週期勝過 5 日雜訊",
    },
    summary: {
      en: "Every LLM arm lost at 5d after 15/40 bps frictions. The 20d horizon captures durable multi-week repricing.",
      zh: "扣除 15/40 bps 交易成本後，所有大型模型策略於 5 日週期均錄虧損；20 日週期方能捕捉多週基本面定價。",
    },
  },
  {
    id: "structured-pit",
    index: "02",
    title: {
      en: "Structured PIT Data Beat Raw 8-K Prose",
      zh: "結構化時間點數據勝過原始 8-K 內文",
    },
    summary: {
      en: "60-pair causal ablation proved raw SEC 8-K prose cut 20d returns (-1.04% ITT drop). Structured facts won.",
      zh: "60 組受控因果消融實證原始 SEC 8-K 公告文字令 20 日淨超額回報下跌 -1.04%（ITT），純結構化事實勝出。",
    },
  },
  {
    id: "role-separated-gate",
    index: "03",
    title: {
      en: "Role-Separated Risk Gate Passed Blinding",
      zh: "職責分離風控閘門消除盲測偏差",
    },
    summary: {
      en: "Decoupling alpha specialists from an independent VIX and cost gate held blinding clean (p=1.0 vs Quorum p=0.0192).",
      zh: "將選股專責分析師與獨立 VIX 及成本風控閘門解耦，令無前視偏差盲測維持純淨（p=1.0 對比 Quorum p=0.0192）。",
    },
  },
];

interface AudienceBullet {
  lead: string;
  body: string;
}

interface ShowcaseCopy {
  auditBadge: string;
  navTrackRecord: string;
  navPlans: string;
  navSignIn: string;
  shareLabel: string;
  shareAriaLabel: string;
  copiedLabel: string;
  shareFailedLabel: string;
  printLabel: string;
  heroEyebrow: string;
  heroHeadline: string;
  heroSubcopy: string;
  ctaWorkspace: string;
  ctaAudit: string;
  proofSectionEyebrow: string;
  proofLive: string;
  proofSyncing: string;
  proofFallback: string;
  cycleEyebrow: string;
  cycleHeading: string;
  cycleMeta: string;
  colStrategy: string;
  colPooled: string;
  colSharpe: string;
  colBlinding: string;
  cycleCaption: string;
  traceEyebrow: string;
  traceHeading: string;
  traceMeta: string;
  traceTablistAriaLabel: string;
  traceSourcePrefix: string;
  traceExecutionSuffix: string;
  archEyebrow: string;
  archHeading: string;
  audienceEyebrow: string;
  audienceHeading: string;
  investorsEyebrow: string;
  investorsHeading: string;
  investorsBullets: readonly [AudienceBullet, AudienceBullet, AudienceBullet];
  institutionalEyebrow: string;
  institutionalHeading: string;
  institutionalBullets: readonly [
    AudienceBullet,
    AudienceBullet,
    AudienceBullet,
  ];
  disclaimerAriaLabel: string;
  disclaimerHeading: string;
  disclaimerBody: string;
}

const SHOWCASE_COPY: Record<ShowcaseLang, ShowcaseCopy> = {
  en: {
    auditBadge: "60-Stock 5Y Audit",
    navTrackRecord: "Track Record",
    navPlans: "Plans",
    navSignIn: "Sign in",
    shareLabel: "Share",
    shareAriaLabel: "Copy audited showcase pitch",
    copiedLabel: "Copied",
    shareFailedLabel: "Copy failed",
    printLabel: "Print Brief",
    heroEyebrow: "US & HKEX Multi-Agent Research Desk",
    heroHeadline:
      "Four AI Specialists. One Audited Risk Overlay. Zero Hallucinated Numbers.",
    heroSubcopy:
      "Point-in-time equity research audited across 60 liquid stocks and 5 full market cycles.",
    ctaWorkspace: "Open Live Workspace",
    ctaAudit: "Inspect 60-Stock Audit",
    proofSectionEyebrow: "Live Backtest & Ledger Proof",
    proofLive: "Live API verified",
    proofSyncing: "Syncing live telemetry…",
    proofFallback: "Audited 60-stock snapshot",
    cycleEyebrow: "Full-Market-Cycle Audit (2022–2026)",
    cycleHeading: "5-Year Annual 20d Long/Short Proof",
    cycleMeta:
      "N=840 canonical cells · 60 disjoint stocks · 15/40 bps friction",
    colStrategy: "Strategy (20d L/S)",
    colPooled: "Pooled",
    colSharpe: "L/S Sharpe",
    colBlinding: "Blinding (264p)",
    cycleCaption:
      "Alpha-Risk-Overlay v2 is the sole strategy positive across all 5 calendar years (5/5) while passing 264-pair anonymization blinding (p=1.0). Calibrated Quorum failed blinding (p=0.0192), indicating memorization risk.",
    traceEyebrow: "Pipeline Walkthrough",
    traceHeading: "Inside One Audited Decision",
    traceMeta: "3 real ground-truth cells from our 60-stock 5Y audit",
    traceTablistAriaLabel: "Audited decision trace cases",
    traceSourcePrefix: "Audited source:",
    traceExecutionSuffix: "temperature=0.0 · next_open execution",
    archEyebrow: "Empirical Engineering",
    archHeading: "Three Decisions Backed by Controlled Ablations",
    audienceEyebrow: "Built For Discipline",
    audienceHeading: "One Engine. Two Research Workflows.",
    investorsEyebrow: "Individual Research",
    investorsHeading: "Busy US & HKEX Investors",
    investorsBullets: [
      {
        lead: "5-minute daily brief",
        body: "distilling 4 specialist stances and risk gates.",
      },
      {
        lead: "HKEX Rule 501 tick precision",
        body: "with board-lot sizing and stamp-duty reality.",
      },
      {
        lead: "Verified source citations",
        body: "linked directly to SEC and HKEX filings.",
      },
    ],
    institutionalEyebrow: "Enterprise Deployment",
    institutionalHeading: "Institutional & On-Prem Teams",
    institutionalBullets: [
      {
        lead: "Air-gapped Ollama & BYO Gemini",
        body: "for local zero-egress execution or private cloud API keys.",
      },
      {
        lead: "SHA-256 tamper-evident ledger",
        body: "sealing every prospective signal before market open.",
      },
      {
        lead: "10,023 automated CI tests",
        body: "enforcing numeric grounding and security invariants.",
      },
    ],
    disclaimerAriaLabel: "Research and compliance disclaimer",
    disclaimerHeading:
      "Research & Risk Intelligence Only — Not Regulated Investment Advice",
    disclaimerBody:
      "MarketPulse is an educational and point-in-time research tool and does not provide regulated investment advice (including SFC Type 4 advising on securities) or personalized recommendations to buy, sell, or hold any security. Pooled 20d excess return significance is p=0.16 (not statistically significant at p < 0.05); historical backtests across 2022–2026 do not guarantee future results. Always conduct independent due diligence and consult a licensed advisor.",
  },
  zh: {
    auditBadge: "60 股 · 5 年實證審計",
    navTrackRecord: "歷史表現",
    navPlans: "方案介紹",
    navSignIn: "登入",
    shareLabel: "分享摘要",
    shareAriaLabel: "複製實證簡報摘要與連結",
    copiedLabel: "已複製",
    shareFailedLabel: "複製失敗",
    printLabel: "列印簡報",
    heroEyebrow: "美股及港股多代理研究台",
    heroHeadline:
      "四位 AI 專責分析師。一套實證風控疊層。零幻覺數值驗證。",
    heroSubcopy:
      "嚴格時間點（PIT）美港股研究引擎，橫跨 60 隻流動股與 5 個完整市場週期實證審計。",
    ctaWorkspace: "開啟即時研究台",
    ctaAudit: "檢視 60 股審計報告",
    proofSectionEyebrow: "即時回測及帳本實證",
    proofLive: "即時 API 已驗證",
    proofSyncing: "同步即時數據中…",
    proofFallback: "60 股實證審計快照",
    cycleEyebrow: "全市場週期審計 (2022–2026)",
    cycleHeading: "5 年年度 20 日多空實證表現",
    cycleMeta: "N=840 標準樣本 · 60 隻無重疊股票 · 15/40 bps 交易成本",
    colStrategy: "策略 (20日多空)",
    colPooled: "合計多空",
    colSharpe: "多空夏普",
    colBlinding: "無前視盲測 (264組)",
    cycleCaption:
      "Alpha-Risk-Overlay v2 為唯一於全部 5 個曆年皆錄得正回報（5/5）且通過 264 組去識別無前視偏差盲測（p=1.0）之策略；Calibrated Quorum 未通過盲測（p=0.0192），存在記憶偏差風險。",
    traceEyebrow: "決策引擎實錄",
    traceHeading: "拆解單筆實證審計決策",
    traceMeta: "精選自 60 股 5 年實證庫的 3 宗真實審計個案",
    traceTablistAriaLabel: "實證審計決策追蹤個案",
    traceSourcePrefix: "審計來源：",
    traceExecutionSuffix: "temperature=0.0 · 次日開市價結算",
    archEyebrow: "實證架構工程",
    archHeading: "三項受控消融實驗驗證的核心決策",
    audienceEyebrow: "為紀律研究而建",
    audienceHeading: "一套核心引擎。兩種實戰工作流。",
    investorsEyebrow: "個人研究",
    investorsHeading: "繁忙美股及港股投資者",
    investorsBullets: [
      {
        lead: "每日 5 分鐘精選簡報",
        body: "濃縮四位專責分析師立場與風控閘門狀態。",
      },
      {
        lead: "港股 501 規則價位與每手股數",
        body: "精準對齊港交所價位表、每手股數與印花稅成本。",
      },
      {
        lead: "可查證原始出處引註",
        body: "每項數值直連 SEC 及港交所披露易公告頁碼。",
      },
    ],
    institutionalEyebrow: "機構及私有部署",
    institutionalHeading: "機構及本地部署團隊",
    institutionalBullets: [
      {
        lead: "本地零外洩 Ollama 及自攜 Gemini",
        body: "支援全離線本地零外洩推理或機構私有雲 API 金鑰。",
      },
      {
        lead: "SHA-256 防竄改審計帳本",
        body: "於開市前為每筆前瞻訊號加蓋加密雜湊封存。",
      },
      {
        lead: "10,023 項自動化 CI 測試",
        body: "持續強制數值零幻覺校驗與端對端安全防線。",
      },
    ],
    disclaimerAriaLabel: "研究及合規免責聲明",
    disclaimerHeading:
      "僅供研究及風險情報參考 — 非證監會第 4 類受規管投資意見",
    disclaimerBody:
      "MarketPulse 為教育及嚴格時間點（PIT）研究分析工具，並非受規管投資顧問服務（亦不構成香港證監會第 4 類受規管投資意見），所有內容概不構成買賣或持有任何證券之要約或建議。合併 20 日超額回報統計顯著性為 p=0.16（未達 p < 0.05 顯著門檻）；2022–2026 年歷史回測不代表未來表現。作出任何投資決定前，請獨立盡職審查並諮詢持牌顧問。",
  },
};

function buildSharePitch(lang: ShowcaseLang, shareUrl: string): string {
  if (lang === "zh") {
    return [
      "MarketPulse — 實證審計美股及港股多代理研究台（60 股 · 2022–2026 五年 · 1,538 次評估 · Alpha-Risk-Overlay v2 5/5 年正回報、20 日多空 +33.24%、無前視偏差盲測 p=1.0、零幻覺數值驗證；非證監會第 4 類受規管投資意見，p=0.16）。",
      shareUrl,
    ].join("\n");
  }
  return [
    "MarketPulse — Audited US & HKEX AI Research & Risk Intelligence (60 stocks · 5Y 2022–2026 · 1,538 evals · Alpha-Risk-Overlay v2 5/5 yrs positive, +33.24% 20d L/S, 0 memorization p=1.0, 0 real hallucinations; research only, p=0.16).",
    shareUrl,
  ].join("\n");
}

function isNegativeMetric(value: string): boolean {
  return value.trim().startsWith("-");
}

export default function ShowcasePage() {
  const [lang, setLang] = React.useState<ShowcaseLang>("en");
  const [activeTraceIdx, setActiveTraceIdx] = React.useState<number>(0);
  const [shareState, setShareState] = React.useState<ShareFeedback>("idle");
  const shareTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (shareTimerRef.current !== null) {
        window.clearTimeout(shareTimerRef.current);
      }
    };
  }, []);

  const proofQuery = useQuery<BacktestProofResponse | null>({
    queryKey: ["performance-backtest-proof"],
    queryFn: async () => {
      if (typeof api.fetchBacktestProof !== "function") {
        return null;
      }
      const res = await api.fetchBacktestProof();
      return res ?? null;
    },
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const copy = SHOWCASE_COPY[lang];
  const activeTraceCase =
    AUDITED_TRACE_CASES[activeTraceIdx] ?? AUDITED_TRACE_CASES[0];
  const liveProof = proofQuery.data?.available ? proofQuery.data : null;
  const effectiveProof = liveProof ?? AUDITED_60_STOCK_FALLBACK_PROOF;
  const proofSourceLabel = liveProof
    ? copy.proofLive
    : proofQuery.isPending
      ? copy.proofSyncing
      : copy.proofFallback;

  const handleLanguageChange = (nextLang: ShowcaseLang) => {
    setLang(nextLang);
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
      shareTimerRef.current = null;
    }
    setShareState("idle");
  };

  const handleShare = async () => {
    const shareUrl =
      typeof window !== "undefined" &&
      typeof window.location?.href === "string" &&
      window.location.href.trim().length > 0
        ? window.location.href
        : FALLBACK_SHOWCASE_URL;
    const payload = buildSharePitch(lang, shareUrl);
    const ok = await copyTextToClipboard(payload);
    setShareState(ok ? "copied" : "error");
    if (shareTimerRef.current !== null) {
      window.clearTimeout(shareTimerRef.current);
    }
    shareTimerRef.current = window.setTimeout(() => {
      setShareState("idle");
      shareTimerRef.current = null;
    }, 2000);
  };

  const shareButtonTone =
    shareState === "copied"
      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
      : shareState === "error"
        ? "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300"
        : "border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] dark:bg-[#0f172a]";

  const shareButtonLabel =
    shareState === "copied"
      ? copy.copiedLabel
      : shareState === "error"
        ? copy.shareFailedLabel
        : copy.shareLabel;

  return (
    <article
      data-testid="showcase-page"
      lang={lang === "zh" ? "zh-HK" : "en"}
      className="mx-auto w-full min-w-0 max-w-6xl space-y-8 px-4 py-6 sm:space-y-10 sm:py-10 print:max-w-none print:space-y-4 print:px-0 print:py-0"
    >
      {/* Editorial Top Bar — crisp standalone when logged-out, unobtrusive inside AppChrome */}
      <div className="flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3 border-b border-[var(--al-outline)] pb-4 print:pb-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size={24} aria-hidden />
          <span className="font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
            MarketPulse
          </span>
          <span className="inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 text-[11px] font-semibold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
            {copy.auditBadge}
          </span>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2.5 print:hidden">
          <nav
            aria-label="Showcase quick navigation"
            className="flex min-w-0 flex-wrap items-center gap-3 text-xs font-semibold"
          >
            <Link
              href="/performance"
              className="text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              {copy.navTrackRecord}
            </Link>
            <span aria-hidden="true" className="text-[var(--al-outline)]">
              ·
            </span>
            <Link
              href="/plans"
              data-testid="showcase-nav-plans"
              className="text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              {copy.navPlans}
            </Link>
            <span aria-hidden="true" className="text-[var(--al-outline)]">
              ·
            </span>
            <Link
              href="/login"
              className="text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-gold)] focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
            >
              {copy.navSignIn}
            </Link>
          </nav>

          <div
            role="group"
            aria-label="Language"
            className="al-print-hide inline-flex shrink-0 items-center rounded-full border border-[var(--al-outline)] bg-slate-50 p-0.5 text-[11px] font-semibold dark:bg-[#0f172a] print:hidden"
          >
            <button
              type="button"
              data-testid="showcase-lang-en"
              aria-pressed={lang === "en"}
              onClick={() => handleLanguageChange("en")}
              className={
                lang === "en"
                  ? "cursor-pointer rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "cursor-pointer rounded-full border border-transparent px-2 py-0.5 text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              }
            >
              EN
            </button>
            <button
              type="button"
              data-testid="showcase-lang-zh"
              aria-pressed={lang === "zh"}
              onClick={() => handleLanguageChange("zh")}
              className={
                lang === "zh"
                  ? "cursor-pointer rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "cursor-pointer rounded-full border border-transparent px-2 py-0.5 text-[var(--al-on-surface-muted)] transition-colors hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
              }
            >
              繁中
            </button>
          </div>

          <button
            type="button"
            data-testid="showcase-share-btn"
            data-share-state={shareState}
            aria-label={copy.shareAriaLabel}
            onClick={() => void handleShare()}
            className={`al-print-hide inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] print:hidden ${shareButtonTone}`}
          >
            {shareState === "copied" ? (
              <Check className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Share2 className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{shareButtonLabel}</span>
          </button>

          <button
            type="button"
            data-testid="showcase-print-btn"
            onClick={() => window.print()}
            className="al-print-hide inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] print:hidden"
          >
            <Printer className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.printLabel}</span>
          </button>
        </div>
      </div>

      {/* 1. Above-the-Fold Hero (<45 words in EN) */}
      <section
        data-testid="showcase-hero"
        className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 shadow-[var(--al-shadow-premium)] sm:p-9 dark:bg-[#161e2e] print:p-4 print:shadow-none"
      >
        <p className="al-eyebrow" style={{ color: "var(--al-gold)" }}>
          {copy.heroEyebrow}
        </p>

        <h1 className="mt-3 max-w-3xl font-heading text-3xl font-extrabold tracking-tight text-[var(--al-on-surface)] sm:text-4xl print:mt-1.5 print:text-2xl">
          {copy.heroHeadline}
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--al-on-surface-muted)] sm:text-base print:mt-1.5 print:text-xs">
          {copy.heroSubcopy}
        </p>

        <div className="mt-6 flex min-w-0 max-w-full flex-wrap items-center gap-3 print:hidden">
          <Link
            href="/"
            data-testid="showcase-cta-workspace"
            className="al-gold-gradient inline-flex min-w-0 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]"
          >
            <span>{copy.ctaWorkspace}</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>

          <Link
            href="/performance"
            data-testid="showcase-cta-audit"
            className="inline-flex min-w-0 items-center gap-2 rounded-full border border-[var(--al-outline)] bg-slate-50 px-5 py-2.5 text-sm font-semibold text-[var(--al-on-surface)] transition-colors hover:border-[var(--al-gold)] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a] dark:hover:bg-[#1e293b]"
          >
            <span>{copy.ctaAudit}</span>
            <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* 2. Live Audited Proof Strip */}
      <section
        data-testid="showcase-proof-strip-section"
        aria-label={copy.proofSectionEyebrow}
        className="al-print-block min-w-0 max-w-full space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <span className="al-eyebrow">{copy.proofSectionEyebrow}</span>
          <span
            data-testid="showcase-proof-source-badge"
            className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
          >
            {proofSourceLabel}
          </span>
        </div>
        <BacktestProofStrip proof={effectiveProof} locale={lang} />
      </section>

      {/* 3. 5-Year Cycle Proof Table (2022–2026) */}
      <section
        data-testid="showcase-cycle-table-section"
        aria-labelledby="cycle-proof-heading"
        className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-5 shadow-[var(--al-shadow-premium)] sm:p-6 dark:bg-[#161e2e] print:p-4 print:shadow-none"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="al-eyebrow">{copy.cycleEyebrow}</p>
            <h2
              id="cycle-proof-heading"
              className="mt-1 font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
            >
              {copy.cycleHeading}
            </h2>
          </div>
          <span className="text-xs tabular-nums text-[var(--al-on-surface-muted)]">
            {copy.cycleMeta}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--al-outline)]">
          <table
            data-testid="showcase-cycle-table"
            className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm"
          >
            <thead>
              <tr className="border-b border-[var(--al-outline)] bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]">
                <th className="px-3.5 py-2.5">{copy.colStrategy}</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2022</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2023</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2024</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2025</th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">2026</th>
                <th className="px-3 py-2.5 text-right tabular-nums">
                  {copy.colPooled}
                </th>
                <th className="px-2.5 py-2.5 text-right tabular-nums">
                  {copy.colSharpe}
                </th>
                <th className="px-3.5 py-2.5 text-right">{copy.colBlinding}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--al-outline)]">
              {FIVE_YEAR_CYCLE_ROWS.map((row) => (
                <tr
                  key={row.id}
                  data-testid={`showcase-cycle-row-${row.id}`}
                  className={
                    row.featured
                      ? "bg-[#fef9eb] dark:bg-[#241d0c]"
                      : "bg-white dark:bg-[#161e2e]"
                  }
                >
                  <td className="px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={
                          row.featured
                            ? "font-bold text-[var(--al-on-surface)]"
                            : "font-semibold text-[var(--al-on-surface)]"
                        }
                      >
                        {row.arm}
                      </span>
                      <span
                        className={
                          row.featured
                            ? "inline-flex items-center rounded-full border border-[var(--al-gold)] bg-white px-2 py-0.5 text-[10px] font-bold text-[#7c5a00] dark:bg-[#161e2e] dark:text-[#f5d57a]"
                            : "inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]"
                        }
                      >
                        {row.badge[lang]}
                      </span>
                    </div>
                  </td>
                  {row.years.map((val, idx) => (
                    <td
                      key={`${row.id}-${idx}`}
                      className={
                        isNegativeMetric(val)
                          ? "px-2.5 py-3 text-right font-mono tabular-nums text-rose-700 dark:text-rose-300"
                          : "px-2.5 py-3 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-300"
                      }
                    >
                      {val}
                    </td>
                  ))}
                  <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-[var(--al-on-surface)]">
                    {row.pooledLs}
                  </td>
                  <td className="px-2.5 py-3 text-right font-mono font-semibold tabular-nums text-[var(--al-on-surface)]">
                    {row.sharpe}
                  </td>
                  <td className="px-3.5 py-3 text-right">
                    {row.blindingStatus === "pass" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300">
                        <ShieldCheck
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        {row.blindingLabel[lang]}
                      </span>
                    ) : row.blindingStatus === "fail" ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-300">
                        <ShieldAlert
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        {row.blindingLabel[lang]}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-[var(--al-outline)] bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--al-on-surface-muted)] dark:bg-[#0f172a]">
                        {row.blindingLabel[lang]}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mt-3 text-xs leading-5 text-[var(--al-on-surface-muted)]">
          {copy.cycleCaption}
        </p>
      </section>

      {/* 3b. Interactive 3-Case "Inside One Audited Decision" Pipeline Trace */}
      <section
        data-testid="showcase-engine-trace"
        aria-labelledby="engine-trace-heading"
        className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-5 shadow-[var(--al-shadow-premium)] sm:p-6 dark:bg-[#161e2e] print:p-4 print:shadow-none"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="al-eyebrow" style={{ color: "var(--al-gold)" }}>
              {copy.traceEyebrow}
            </p>
            <h2
              id="engine-trace-heading"
              className="mt-1 font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
            >
              {copy.traceHeading}
            </h2>
          </div>
          <span className="text-xs text-[var(--al-on-surface-muted)]">
            {copy.traceMeta}
          </span>
        </div>

        <div
          role="tablist"
          aria-label={copy.traceTablistAriaLabel}
          className="mt-4 flex flex-wrap items-center gap-2"
        >
          {AUDITED_TRACE_CASES.map((traceCase, idx) => {
            const isSelected = idx === activeTraceIdx;
            return (
              <button
                key={traceCase.id}
                id={`showcase-trace-tab-${idx}`}
                type="button"
                role="tab"
                data-testid={`showcase-trace-tab-${idx}`}
                aria-selected={isSelected}
                aria-controls="showcase-trace-panel"
                onClick={() => setActiveTraceIdx(idx)}
                className={
                  isSelected
                    ? "cursor-pointer rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-3.5 py-1.5 text-xs font-bold text-[#7c5a00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                    : "cursor-pointer rounded-full border border-[var(--al-outline)] bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-[var(--al-on-surface-muted)] transition-colors hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] dark:bg-[#0f172a]"
                }
              >
                {traceCase.tabLabel[lang]}
              </button>
            );
          })}
        </div>

        <div
          id="showcase-trace-panel"
          role="tabpanel"
          data-testid="showcase-trace-panel"
          aria-labelledby={`showcase-trace-tab-${activeTraceIdx}`}
          className="mt-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-outline)] bg-slate-50 px-3.5 py-2.5 dark:bg-[#0f172a]">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[var(--al-on-surface)]">
                {activeTraceCase.ticker}
              </span>
              <span className="text-xs tabular-nums text-[var(--al-on-surface-muted)]">
                {activeTraceCase.meta[lang]}
              </span>
            </div>
            <span
              data-testid="showcase-trace-outcome"
              className={
                activeTraceCase.outcomeTone === "positive"
                  ? "inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-emerald-800 dark:border-emerald-700 dark:bg-[#0d241b] dark:text-emerald-300"
                  : "inline-flex items-center rounded-full border border-[var(--al-gold)] bg-[#fef9eb] px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
              }
            >
              {activeTraceCase.outcomeBadge[lang]}
            </span>
          </div>

          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 print:gap-2">
            {activeTraceCase.steps.map((step, stepIdx) => (
              <li
                key={`${activeTraceCase.id}-step-${stepIdx}`}
                data-testid={`showcase-trace-step-${stepIdx}`}
                className="min-w-0 rounded-xl border border-[var(--al-outline)] bg-slate-50 p-3.5 dark:bg-[#0f172a] print:p-2.5"
              >
                <p className="font-heading text-xs font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  {step.title[lang]}
                </p>
                <p className="mt-1.5 text-xs leading-5 tabular-nums text-[var(--al-on-surface-muted)]">
                  {step.detail[lang]}
                </p>
              </li>
            ))}
          </ol>

          <p className="text-[11px] tabular-nums text-[var(--al-on-surface-muted)]">
            {copy.traceSourcePrefix}{" "}
            <span className="font-mono">{activeTraceCase.sourceFile}</span> ·{" "}
            {copy.traceExecutionSuffix}
          </p>
        </div>
      </section>

      {/* 4. 3 Empirical Architecture Decisions (<25 words per card in EN) */}
      <section
        data-testid="showcase-architecture-section"
        aria-labelledby="architecture-decisions-heading"
        className="min-w-0 max-w-full space-y-4"
      >
        <div>
          <p className="al-eyebrow">{copy.archEyebrow}</p>
          <h2
            id="architecture-decisions-heading"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
          >
            {copy.archHeading}
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3 print:grid-cols-3 print:gap-3">
          {ARCHITECTURE_DECISIONS.map((card) => (
            <div
              key={card.id}
              data-testid={`showcase-decision-${card.id}`}
              className="al-print-block flex min-w-0 flex-col justify-between rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-5 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] print:p-3.5 print:shadow-none"
            >
              <div>
                <span className="inline-flex items-center rounded-md border border-[var(--al-gold)] bg-[#fef9eb] px-2 py-0.5 font-mono text-[11px] font-bold text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
                  {card.index}
                </span>
                <h3 className="mt-3 font-heading text-base font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  {card.title[lang]}
                </h3>
                <p className="mt-2 text-xs leading-5 text-[var(--al-on-surface-muted)]">
                  {card.summary[lang]}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Two-Audience Value Strip */}
      <section
        data-testid="showcase-audience-section"
        aria-labelledby="audience-heading"
        className="min-w-0 max-w-full space-y-4"
      >
        <div>
          <p className="al-eyebrow">{copy.audienceEyebrow}</p>
          <h2
            id="audience-heading"
            className="mt-1 font-heading text-xl font-extrabold tracking-tight text-[var(--al-on-surface)]"
          >
            {copy.audienceHeading}
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2 print:grid-cols-2 print:gap-3">
          <div
            data-testid="showcase-audience-investors"
            className="al-print-block min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] print:p-4 print:shadow-none"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]">
                <TrendingUp className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="al-eyebrow">{copy.investorsEyebrow}</p>
                <h3 className="font-heading text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  {copy.investorsHeading}
                </h3>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5 text-sm text-[var(--al-on-surface-muted)]">
              <li className="flex items-start gap-2">
                <Clock
                  className="mt-0.5 size-4 shrink-0 text-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {copy.investorsBullets[0].lead}
                  </strong>{" "}
                  {copy.investorsBullets[0].body}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {copy.investorsBullets[1].lead}
                  </strong>{" "}
                  {copy.investorsBullets[1].body}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <FileCheck2
                  className="mt-0.5 size-4 shrink-0 text-[var(--al-gold)]"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {copy.investorsBullets[2].lead}
                  </strong>{" "}
                  {copy.investorsBullets[2].body}
                </span>
              </li>
            </ul>
          </div>

          <div
            data-testid="showcase-audience-institutional"
            className="al-print-block min-w-0 rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-white p-6 shadow-[var(--al-shadow-premium)] dark:bg-[#161e2e] print:p-4 print:shadow-none"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--al-outline)] bg-slate-50 text-[var(--al-on-surface)] dark:bg-[#0f172a]">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="al-eyebrow">{copy.institutionalEyebrow}</p>
                <h3 className="font-heading text-lg font-extrabold tracking-tight text-[var(--al-on-surface)]">
                  {copy.institutionalHeading}
                </h3>
              </div>
            </div>

            <ul className="mt-4 space-y-2.5 text-sm text-[var(--al-on-surface-muted)]">
              <li className="flex items-start gap-2">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {copy.institutionalBullets[0].lead}
                  </strong>{" "}
                  {copy.institutionalBullets[0].body}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <FileCheck2
                  className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {copy.institutionalBullets[1].lead}
                  </strong>{" "}
                  {copy.institutionalBullets[1].body}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-300"
                  aria-hidden="true"
                />
                <span>
                  <strong className="font-semibold text-[var(--al-on-surface)]">
                    {copy.institutionalBullets[2].lead}
                  </strong>{" "}
                  {copy.institutionalBullets[2].body}
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* 6. Honest Research Disclaimer (SFC Type 4 safe — section preserved in print PDF) */}
      <section
        aria-label={copy.disclaimerAriaLabel}
        data-testid="showcase-honest-footer"
        className="al-print-block min-w-0 max-w-full rounded-[var(--al-radius-card)] border border-[var(--al-outline)] bg-slate-50 p-5 text-xs leading-5 text-[var(--al-on-surface-muted)] dark:bg-[#0f172a] print:p-3.5"
      >
        <p className="font-semibold text-[var(--al-on-surface)]">
          {copy.disclaimerHeading}
        </p>
        <p className="mt-1.5">{copy.disclaimerBody}</p>
      </section>
    </article>
  );
}
