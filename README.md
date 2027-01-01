# MarketPulse

> **Verified US & HKEX multi-agent equity research, risk-overlay, and zero-lookahead LLM evaluation platform** — built for auditable research synthesis and disciplined risk governance, not regulated stock tips or guaranteed alpha.

[![CI](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml/badge.svg)](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml)
![Tests](https://img.shields.io/badge/Tests-10%2C023%20%7C%20716%20Core%20%7C%20847%20API%20%7C%208%2C460%20UI-2EA043)
![Audited Evals](https://img.shields.io/badge/Evals-60%20Stocks%20%C2%B7%205Y%20%C2%B7%201%2C538%20Runs-B89535)
![Numerical Hallucinations](https://img.shields.io/badge/Numerical%20Hallucinations-0%20%2838%2C387%20Claims%29-2EA043)
![Local Ollama](https://img.shields.io/badge/Local%20Ollama-%240.00%2Fboard-1C3C3C)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)

MarketPulse turns raw US and Hong Kong (`HKEX`) market data, structured SEC XBRL / HKEX filings, bilingual news, and cross-asset macro feeds into **source-cited 4-desk research briefs**, **HKEX-accurate position sizing** (Rule 501 spread ticks & official board lots), and **role-separated risk governance (`Alpha-Risk-Overlay v2`)** — backed by a **zero-lookahead evaluation harness** audited across **60 disjoint stocks and 5 full market-cycle years (`2022–2026`)**. Run completely locally at **`$0.00/board`** on Ollama (`qwen3.5:9b`) or with BYO cloud keys.

## Product Showcase

![MarketPulse — Audited US & HKEX Multi-Agent Research Showcase](docs/screenshots/showcase-hero.png)

| 1-Click HK 繁中 Executive Brief (`/showcase`) | 60-Stock Audited Proof + Copy/PNG Card (`/performance`) |
| :---: | :---: |
| ![MarketPulse Hong Kong Traditional Chinese Executive Showcase](docs/screenshots/showcase-zh-hk.png) | ![MarketPulse 60-Stock 5-Year Audited Track Record & Proof Strip](docs/screenshots/performance-audited-proof.png) |
| **Local `$0` / Retail / HK On-Prem Tiers (`/plans`)** | **4-Desk Specialist Evidence Cards (`/signals`)** |
| ![MarketPulse Deployment Paths & ChatGPT Comparison](docs/screenshots/plans-commercial-tiers.png) | ![MarketPulse 4-Desk Evidence Cards & Risk-Overlay Gates](docs/screenshots/signals-evidence-desk.png) |

---

## Audited 5-Year Track Record (`2022–2026`)

Evaluated across **6 completely disjoint 10-stock universes (`60` liquid US & HKEX stocks: `30 US + 30 HKEX`, `0` ticker overlap)** spanning **5 calendar years (`2022` Global Bear Crash, `2023` Rate-Shock Bear, `2024` AI Bull, `2025` Tariff Volatility, `2026` Rotation)** — totaling **`1,538` real `gemini-helium-medium` evaluations** (`N=840` canonical unblinded across `81` cutoffs, `296` `5d` / `264` `20d` blinded `--anonymize` control pairs, `306` controlled causal ablation cells, and `16` cryptographically sealed Track 2 prospective calls). All backtests enforce `temperature=0.0`, `use_lessons=False`, `next_open` execution, realistic round-trip frictions (`15 bps` US / `40 bps` HKEX `1x`; `30/80 bps` `2x`), and `B=10,000` moving-block bootstrap (`L=2`, `seed=42`).

### 20-Trading-Day (`20d`) Grand 60-Stock Pool (`N=840`, `2022–2026`)

| Arm / Policy | Active Cov (`NO_EDGE`) | Dir. Hit Rate | Net Excess (`1x` / `2x`) | Rank IC | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD | Positive Years | 1x LOTO | 264-Pair Blinding Audit |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **`Alpha-Risk-Overlay v2`** *(Default)* | `30.1%` (`69.9%`) | `52.2%` (`132/253`) | **`+0.71%` / `+0.45%`** | **`+0.0537`** | `+42.55%` (`+0.97`) | **`+33.24%` (`+0.71`)** | `13.63%` | **`5 / 5`** | **`PASS` (`+0.20%`)** | **`PASS`** (`50.0%` U vs `51.9%` B, `p=1.0000`) |
| `Calibrated Quorum` | `39.5%` (`30.1%`) | `53.6%` (`178/332`) | `+0.28%` / `+0.03%` | `+0.0203` | `+53.75%` (`+1.13`) | `+27.64%` (`+0.56`) | `10.30%` | `4 / 5` (`2023 -3.81%`) | `FAIL` (`-0.06%`) | **`FLAGGED`** (`46.6%` U vs `39.8%` B, `p=0.0192`) |
| `Full-Desk Baseline` | `67.7%` (`0.2%`) | `52.2%` (`297/569`) | `+0.23%` / `-0.04%` | `+0.0395` | `+53.08%` (`+0.92`) | `+12.78%` (`+0.26`) | `21.19%` | `3 / 5` | `FAIL` (`-0.03%`) | `PASS` (`43.5%` U vs `40.5%` B, `p=0.3020`) |
| `Single-LLM` *(Monolithic)* | `59.5%` (`2.1%`) | `52.2%` (`261/500`) | `+0.31%` / `+0.03%` | `+0.0369` | `+59.08%` (`+1.07`) | `+14.66%` (`+0.30`) | `19.19%` | `3 / 5` (`22/23` neg) | `PASS` (`+0.09%`) | `PASS` (`43.8%` U vs `41.0%` B, `p=0.2810`) |
| `Equal-Weight B&H` (`SPY`/`2800.HK`) | `100.0%` | — | `0.00%` | — | `+94.56%` (`+1.00`) | — | `21.07%` | — | — | Benchmark |

- **5-for-5 Calendar-Year Consistency (`Alpha-Risk-Overlay v2` `20d` L/S):** **`2022` Crash `+3.57%`** (`+0.79` Sh, vs `Single-LLM -5.15%`) · **`2023` Bear `+0.51%`** (`+0.18` Sh — **sole positive L/S arm**) · **`2024` AI Bull `+10.36%`** (`+1.33` Sh) · **`2025` Tariff Vol `+10.69%`** (`+1.90` Sh) · **`2026` Rotation `+4.78%`** (`+0.39` Sh). Across all **`266` High-VIX (`>= 20`) crisis cells**, `Alpha-Risk-Overlay v2` was the **only positive L/S arm** (`+0.12%` L/S, `92.9%` crisis abstention vs `Single-LLM -8.09%`).
- **Pure Pre-Registered Locked-In Holdout (`N=440`, `40` Unseen Stocks, ALL 5 Years, Zero Tuning):** `Alpha-Risk-Overlay v2` delivered **`+1.35%` (`1x`) / `+1.10%` (`2x`)** Net Excess, **`+26.46%` L/S (`+0.74` Sharpe, `4.28%` Max DD)**, and passed `1x` LOTO (`+0.20%`).

> [!IMPORTANT]
> **Radical Scientific Honesty — What This Track Record Does NOT Prove:**
> 1. **Not Statistically Significant at `p < 0.05`:** Pooled `20d` `Alpha-Risk-Overlay` Net Excess is **`L1 p=0.1585 / L2 p=0.1560` (`p=0.16`, `Eff N=188.74`)** — compelling research evidence, **not** guaranteed alpha.
> 2. **`5d` Horizon Is Noise:** Across `N=840`, every LLM arm loses money on `5d` after `15/40 bps` frictions (`Baseline -24.20%`, `Single-LLM -21.34%`, `Overlay -0.78%` despite `94.9%` abstention). **Do not trade `5d` signals.**
> 3. **HKEX Friction & Single-Ticker Concentration:** HKEX carries `40 bps` round-trip friction (vs `15 bps` US). Dropping top contributor `0992.HK` (`+128.18%` total NetEx) keeps Grand `1x` LOTO positive (`+0.20%`) but slips `2x` LOTO to `-0.05%` and flips pooled HKEX (`420` cells) from `+0.94%` to `-0.26%`.
> 4. **Cash Drag & Pending Prospective Ledger:** `69.9%` abstention leaves raw L/O return below passive B&H (`+42.55%` vs `+94.56%`, comparable Sharpe `+0.97` vs `+1.00`, lower DD `13.63%` vs `21.07%`). Track 2 Week 1 SHA-256 ledger (`head 52d4a4b7156e...`, `ok=true`) holds **`16` sealed calls (`0/16` settled pending horizon maturity)**; live sign-off strictly requires `>= 30` effective settled `20d` cohorts.

---

## 3 Surprising Empirical Findings (Controlled Causal Ablations)

1. **Dumping raw SEC `8-K`/`10-Q` prose into RAG causally hurt `20d` returns (`-1.04%` / `-1.25%`):**
   Across **`60/60` matched US post-earnings pairs** ([Wave 5C report](evals/wave5_sec_excerpts_causal_ablation_report.md)) holding model, prompts, prices, technicals, macro, and structured XBRL identical, injecting raw `8-K` Item `2.02`/`10-Q` management prose caused a statistically significant negative `20d` ITT Net Excess impact on **`Calibrated Quorum` (`-1.04%`, 95% CI `[-2.00%, -0.15%]`, `Δ L/S -14.03%`)** and **`Full-Desk Baseline` (`-1.25%`, 95% CI `[-2.63%, -0.16%]`, `Δ L/S -11.00%`)**. Upbeat management prose describes results already priced in, inflating `BUY` over-trading across every specialist. **Production default: `include_filing_excerpts=False` (Structured XBRL + technicals + macro).**
2. **Eliminating the `0/280` Risk-Analyst short bias & separating Alpha from Risk Governance:**
   In v1 (`N=280`), the `Risk Analyst` issued **`0/133` `20d` `BUY` calls** (`100%` short bias, `-18.72%` L/S) and the `Value Analyst` shorted high-P/E growth leaders (`79/99` `SELL`, `-16.79%` L/S). Reframing Risk into a role-separated CRO veto overlay (never flipping direction — only abstaining under High-VIX `>= 20`, CRO veto, or `< 2.5x` cost hurdle) plus adding a growth-short guardrail lifted Risk `BUY` share to `63.8%` on unseen Track 1F, flipped Value into Track 1F's #1 standalone specialist (`59.3%` hit, `+2.68%` L/S), and beat a 5th Chief-Strategist LLM aggregator ([Wave 3 180-cell ablation](evals/wave3_chief_llm_ablation_report.md)) at `$0` extra inference cost.
3. **2-Round Devil's-Advocate IC Debate cut drawdowns `-40%` to `-77%` — but killed breakout convexity:**
   Across **`66` active Track 1J `20d` cells** (`31 APPROVE / 35 VETO`, [Wave 9C report](evals/wave9_debate_causal_ablation_report.md)), Round-2 debate lifted hit rates `+7.1%` to `+11.5%` and cut L/S Max DD across all 3 policies (**Overlay `-40%`** `1.91% → 1.15%`, **Baseline `-54%`** `3.26% → 1.49%`, **Quorum `-77%`** `4.15% → 0.94%`), yet destroyed pooled L/S (`Overlay +9.80% → +0.79%`, Veto Value Added `-5.33%`) by vetoing `RSI > 70` momentum breakouts (`0992.HK +124.22%`). **Production retains 1-Round `Alpha-Risk-Overlay v2`.**

---

## System Architecture

```mermaid
flowchart LR
    DATA["Market & Fundamental Feeds<br/>US & HKEX Prices · Structured SEC XBRL<br/>Bilingual News · Cross-Asset Macro"] --> RAG["PIT Hybrid RAG & PageIndex<br/>BM25+ & ChromaDB RRF<br/>Strict published &lt;= as_of_date"]
    RAG --> AGENTS["4 Specialist Analysts<br/>Supply Chain · Value<br/>Momentum · Risk (CRO)"]
    AGENTS --> VAL["Numerical Fact Validator v5<br/>39 -&gt; 0 Hard Flags (5,580 Docs)<br/>38,387 Verified Claims · 0 Hallucinations"]
    VAL --> OVERLAY["Alpha-Risk-Overlay v2<br/>Alpha Panel Quorum + High-VIX &gt;=20 Gate<br/>CRO Veto + 2.5x Cost Hurdle + Platt OOS"]
    OVERLAY --> LEDGER["Tamper-Evident SHA-256 Ledger<br/>Append-Only Snapshots &amp; Predictions<br/>Track 2 Head: 52d4a4b7156e..."]
    OVERLAY --> UI["Next.js 16 Research Desk<br/>60s Commute Brief · Portfolio Co-Pilot<br/>HKEX Rule 501 Ticks &amp; Board-Lot Sizer"]
```

- **Numerical Fact Validator v5:** Eliminated **`39 → 0` hard flags across `5,580` Wave 0–8 corpus documents** (`+1,352` recovered claims → **`38,387` verified claims**; `0` verified real price hallucinations across all 6 universes).
- **1-Parameter Platt OOS Calibration (`τ=8.0`):** Fitted strictly on U1+U2 and evaluated out-of-sample across 5 regimes, cutting `Alpha-Risk-Overlay 20d` ECE by **90% in 2023** (`0.3464 → 0.0359`), **82% in 2022** (`0.2690 → 0.0497`), and **76% on Track 1J** (`0.1304 → 0.0317`).
- **Concurrency-Hardened Runtime:** Verified across **12 concurrent live pipeline runs** on file-backed SQLite (`WAL` + serialized write transactions + ChromaDB lock + RFC 8259 `allow_nan=False` finite JSON + fail-fast LLM preflight).
- **Zero-Cost Local Ollama Mode:** Verified across 6 US & HKEX flagships (`MSFT`, `LLY`, `0700.HK`, `NVDA`, `9988.HK`, `1299.HK`) on `qwen3.5:9b` (`DISABLE_DEEPSEEK=1`, zero `.env` keys): `37/37` (`100%`) verified claims, `89.0%` mean audited evidence, `40–80s` per board at **`$0.00`**.

---

## 60-Second Quickstart

### Local Seeded Demo (Zero API Keys Required)

```bash
# 1. Clone & install Python dependencies (Python 3.12+)
python -m venv .venv
source .venv/bin/activate          # Windows PowerShell: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt && pip install -r backend/requirements.txt

# 2. Seed realistic US (NVDA, MSFT, LLY) + HKEX (0700.HK, 9988.HK, 1299.HK) demo data
python scripts/seed_demo.py --db-url sqlite+aiosqlite:///./dev.db

# 3. Start FastAPI backend (port 8000 — OpenAPI docs at /api/docs)
cd backend && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# 4. In a second terminal, start Next.js 16 frontend (Node.js 20+, port 3000)
cd frontend && npm install && npm run dev -- --hostname 127.0.0.1 --port 3000
```

Or launch the full stack with one command via Docker Compose (`http://127.0.0.1:3000` & `http://127.0.0.1:8000/api/docs`):

```bash
docker compose up --build
```

> Copy `.env.example` to `.env` to connect local **Ollama** (`LLM_PROVIDER=ollama`, `$0.00/board`) or BYO **Gemini** / **OpenRouter** keys. Set `DISABLE_DEEPSEEK=1` for strictly offline/zero-spend evaluation runs.

---

## Core Modules

| Module | Implementation | Purpose |
| --- | --- | --- |
| **4-Desk Specialist Pipeline & Overlay** | `workflows/`, `agents/`, `backend/app/services/chief_strategist.py` | Parallel Supply Chain, Value, Momentum, and CRO Risk synthesis feeding deterministic `Alpha-Risk-Overlay v2` governance & Platt OOS calibration (`probability_calibration.py`). |
| **Numerical Fact Validator v5** | `utils/numerical_validator.py`, `utils/citation_grounder.py` | Deterministic cross-verification of prices, returns, margins, EPS, and technicals against ground-truth snapshots (`39 → 0` hard flags across `5,580` docs; `38,387` verified claims). |
| **PIT Hybrid RAG & PageIndex** | `vectordb/hybrid_retriever.py`, `vectordb/page_index.py`, `data_sources/pit_fundamentals.py` | Bilingual English + CJK BM25+ / ChromaDB RRF (`100%` Recall@3), hierarchical filing trees, and zero-lookahead SEC XBRL (`filed <= cutoff`) + HKEX lag guards. |
| **Zero-Lookahead Eval & SHA-256 Ledger** | `evals/backtest_stats.py`, `evals/prospective_ledger.py`, `backend/app/services/backtest_proof.py` | `next_open` multi-horizon grading, `--anonymize` contamination blinding, `B=10,000` block bootstrap, append-only SHA-256 ledger (`52d4a4b7156e...`), and live `GET /api/v1/performance/backtest-proof` API. |
| **HKEX & US Investor Workspace** | `frontend/src/app/`, `frontend/src/components/` | Next.js 16 workspace: `08:15 HKT` 60-second Commute Brief (`/`), 4-desk Decision Desk (`/tickers`), Personal Portfolio Co-Pilot (`/portfolio`) with Official HKEX Rule 501 spread ticks & board-lot sizing, Trade Journal (`/profile`), and Audited Track Record (`/performance`). |

---

## Verification & Test Suite (`10,023` CI Tests Passing)

| Suite | Scope | Passing Tests | Command |
| --- | --- | :---: | --- |
| **Core Pipeline & Validator** | Hybrid RAG, PageIndex, PIT memory, Validator v5 (`178` tests), SEC XBRL, macro fallback, prospective ledger | **716** | `pytest tests/ -m "not integration" -v` |
| **FastAPI Backend & Concurrency** | Async APIs, `Alpha-Risk-Overlay v2`, Platt OOS, `backtest-proof` API, 12-run concurrent SQLite WAL / ChromaDB lock hardening | **847** | `cd backend && PYTHONPATH=. pytest tests/ -v` |
| **Next.js 16 Frontend & CI Fortress** | All Next.js routes, HKEX Rule 501 ticks, Portfolio Co-Pilot, Proof Strip, 15-Layer Hygiene & Security CI Fortress (`396` Vitest suites) | **8,460** | `cd frontend && npm test && npx tsc --noEmit` |
| **Total Automated CI Verification** | **6 / 6 GitHub Actions jobs GREEN** + `35,473 / 35,473` independent Wave 9D mathematical recomputation checks (`0` mismatches) | **10,023** | `python -m evals.prospective_ledger verify-integrity --json` |

---

## Documentation & Deep Dives

- **[B2B Enterprise & On-Prem Capability Brief](docs/B2B_CAPABILITY_BRIEF.md)** — 1-page printable overview of MarketPulse's 5 audited production modules, air-gapped Ollama privacy guarantees, and 2–4 week Hong Kong enterprise pilot structure.
- **[Printable Bilingual Executive One-Pager (`EN | 繁中`)](docs/executive-one-pager.html)** — Zero-dependency self-contained A4/Letter executive brief ready to open locally and print/save to PDF in English or Hong Kong Traditional Chinese.
- **[5-Slide Bilingual LinkedIn Document Carousel (`EN | 繁中`)](docs/linkedin-carousel.html)** — Zero-dependency self-contained 4:5 portrait (`1080×1350`) 5-slide visual audit deck ready to toggle `EN | 繁中` and export directly to a 5-page LinkedIn PDF.
- **[Release Notes (`v2.0.0`) & PR #3 Summary](docs/RELEASE_NOTES_V2.md)** — Ready-to-publish GitHub release notes summarizing the 60-stock 5-year evaluation, 3 causal ablations, `10,023` CI tests, and bilingual showcase upgrades.
- **[Go-To-Market & Distribution Launch Kit](docs/MARKETING_LAUNCH_KIT.md)** — Ready-to-publish LinkedIn posts (including bilingual HK "上班族" workflow), X thread, Show HN / Reddit technical posts, outreach templates, and personal portfolio playbook.
- **[Product Demo & HK B2B Call Playbook](docs/DEMO_WALKTHROUGH_SCRIPT.md)** — Click-by-click 90-second video storyboard, 10-minute HK family-office / SME call script, and radically honest answers to the top 6 tough questions.
- **[Grand 60-Stock, 5-Year Master Evaluation Report](evals/grand_60_ticker_5year_master_report.md)** — Complete 6-universe, 5-year statistical scorecard, blinding audit, Platt OOS tables, and zero-spin conclusions ([Evaluation Guide](evals/README.md) · [Track 2 Prospective Ledger Report](evals/prospective_ledger/PROSPECTIVE_REPORT.md)).
- **Controlled Causal Ablation Reports:** [Wave 5C SEC Filing Excerpts ON vs OFF](evals/wave5_sec_excerpts_causal_ablation_report.md) · [Wave 9C 2-Round IC Debate](evals/wave9_debate_causal_ablation_report.md) · [Wave 3 Chief-Strategist LLM](evals/wave3_chief_llm_ablation_report.md).
- **[Historical Engineering Changelog Archive (Cycles 106–250)](docs/CHANGELOG_ARCHIVE.md)** — Complete preserved history of earlier UI, workflow, and CI fortress milestones.
- **[Deployment Guide](DEPLOYMENT.md)** · **[Architecture Evolution](MASTER_PLAN.md)** · **[Empirical Redesign Plan](PLAN_EXPERIENCE_2026-12.md)** · **[Accuracy & HKEX Notes](TODO_ACCURACY_AND_PREDICTIONS.md)** · **[UX Findings](UX_FINDINGS.md)**.

---

## Research-Only & Regulatory Disclaimer

MarketPulse is an open-source **financial research synthesis, quantitative evaluation, and risk-workflow engineering platform**. Nothing in this repository, its documentation, UI outputs, or historical backtest reports constitutes regulated investment advice, a recommendation to buy or sell any security, or a solicitation under Hong Kong Securities and Futures Commission (**SFC Type 4 — Advising on Securities**) or any other jurisdiction's licensing regime. Historical backtest results (`2022–2026`, pooled `20d` `p=0.16`) are simulated research artifacts, are not statistically significant at `p < 0.05`, and do not guarantee future performance. Always perform independent due diligence and consult a licensed financial professional before making investment decisions.
