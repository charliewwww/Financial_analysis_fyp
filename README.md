# MarketPulse

> Multi-agent US & HKEX institutional equity research, hybrid RAG, risk-disciplined trade planning, and zero-lookahead LLM evaluation platform.

[![CI](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml/badge.svg)](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![LangGraph](https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C)
![ChromaDB](https://img.shields.io/badge/RAG-ChromaDB-FF6F00)
![Tests](https://img.shields.io/badge/Tests-1%2C390%2B%20%7C%20419%20Core%20%7C%20379%20API%20%7C%20592%2B%20UI-2EA043)

MarketPulse turns raw US and Hong Kong market data, zero-config SEC/HKEX filings, live earnings/dividend catalysts, macro releases, and bilingual news into a **60-second cross-market commute brief** (**`1–11ms`** warm responses across **5/5 live market endpoints** via loop-safe, cancellation-safe `asyncio.shield` **single-flight async request coalescing & startup pre-warming** for Regime, FX, Catalysts, US/HK Quotes, & Sectors, with **live overnight `1D %` move pills, `±3.0%` Gap Alerts, `Gaps ≥3%` Filter, & 1-click `Arm Alerts` inside the `30s` Blitz Drawer**), a **two-stage institutional decision desk** (4-desk specialist consensus, Above-the-Fold Live Event-Risk Hero Pill, 1-click `Ask Desk` challenges, Pre-Trade 4-Point Flight Check, **1R / 2R / 3R Scale-Out Profit Ladder + 1-Click `Arm 1R/2R/3R` Scale-Out Alerts**, directionally coherent 6-section Stage-2 initiation dossiers with per-section `Copy Section`, `Copy Profile` on `/profile`, and **12/12 Full-App Export & Print/PDF Parity**), an **HKEX/US portfolio allocator with Interactive Basket Checkboxes, Unified HK$/US$ Cross-Border FX Exposure Lens & overnight gap stress test**, a **personal trade plan journal with live unrealized P&L, R-multiples & realized expectancy**, and a **zero-lookahead 5-day track record**—running at **`$0.00/board`** on local **Ollama** (**6/6 Complete US + HKEX Flagship `$0.00` Live Proof:** `MSFT 92% · LLY 92% · 0700.HK 91% · NVDA 89% · 9988.HK 88% · 1299.HK 82%` → **`37/37` 100% verified claims · `89.0%` mean audited evidence · `75` live sources · `6/6` coherent Stage-2 Dossiers**, with 1-click `Copy Local .env`) or via BYO cloud keys.

*Disclaimer: MarketPulse is an engineering and research platform — model outputs are not financial advice.*

---

## Next-Gen Capabilities at a Glance

| Pillar | Routes / Components | Shipped Capabilities |
| --- | --- | --- |
| **60-Second Cross-Market Commute Brief & Event Guard** | `/` | Live HKT/US session badges, **5/5 (100%) Live Market Endpoints with Loop-Safe, Cancellation-Safe (`asyncio.shield`) Single-Flight Async Coalescing & Startup Pre-Warming** (`1–11ms` warm responses across Regime, FX, Catalysts, US/HK Quotes, & Sectors, synced across `/`, `/list`, `/tickers`, `/sectors`, and bilingual `Cmd+K`), **Live Overnight `1D %` Move Pills & `±3.0%` Gap Alerts + 1-Click `Gaps ≥3%` Filter**, `US + HKEX` triage buckets (`Action / Review`, `Watch Levels`, `Safe to Ignore`), live `GET /api/v1/markets/catalysts` earnings & dividend countdowns (`Halve Risk for Earnings` within 14 days), 1-click **`Start 60s Blitz`** commute review CTA (`←`/`→`, `R` → auto-advance → `✓ Blitz Complete`, with **1-Click `Arm Alerts` inside the `30s` Blitz Drawer** plus live event-risk & HKEX min-lot preview), and 1-click `Copy 60s Brief`, `Morning Packet (.md)` & institutional **`Print Sheet`** masthead export. |
| **Two-Stage Institutional Decision Desk & 12/12 Export Parity** | `/tickers`, `/signals`, `/reports`, `/sectors`, `/supply-chain`, `/agents` | **Stage 1:** 4-Desk Consensus (`Supply Chain`, `Value`, `Momentum`, `Risk`) + Chief Strategist House Verdict, **Above-the-Fold Live Event-Risk Hero Pill** (earnings/dividend countdown on `/tickers`), **1-click `Ask Desk` specialist challenges** on `/tickers` & `/signals`, 6-Angle Factor Matrix with Cross-Desk Tension Spotlight & Evidence Co-Pilot debate, **Pre-Trade 4-Point Flight Check** (`Stop · R:R · Earnings · Macro`), **1R / 2R / 3R Scale-Out Profit Ladder + 1-Click `Arm 1R/2R/3R` Scale-Out Alerts**, **Head-to-Head Compare Cockpit** with live **Catalysts & HKEX Min-Lot** comparison, bilingual HKEX identity (`0700.HK · Tencent 騰訊`), and 1-click plan logging.<br>**Stage 2:** 6-Section Institutional Initiation Dossier (`6/6` directionally coherent flagship dossiers) with Bull/Base/Bear Scenario Matrix, **Dossier-to-Sizer smooth jump**, zero-paragraph-wall tear-sheet tables, per-section **`Copy Section`** quick-share, **`Copy Profile`** on `/profile`, **`Copy Local .env`** on `/settings`, Zero-Lookahead Audit Proof receipt, and **12/12 Full-App Export & Print/PDF Parity** (every single workspace — `/`, `/tickers`, `/list`, `/signals`, `/reports`, `/sectors`, `/supply-chain`, `/plans`, `/performance`, `/observability`, `/spend`, `/agents`, plus Personal Trade Journal on `/profile#trade-journal` — ships BOTH 1-click structured Markdown export AND clean institutional Print/PDF sheets). |
| **HKEX/US Portfolio Allocator, FX Exposure Lens & Trade Journal** | `TradeDisciplinePlanner`, `PortfolioRiskAllocator`, `/list`, `/profile#trade-journal`, `AppNav` | Official HKEX board-lot rounding (`100–1,000 sh/lot`), **Trade Discipline Planner** with **1R / 2R / 3R Scale-Out Profit Ladder + 1-Click `Arm 1R/2R/3R` Scale-Out Alerts**, live USD/HKD FX equivalent & 1-click **`Copy Ticket`**, **Pre-Trade 4-Point Flight Check** (`Stop · R:R · Earnings · Macro`), **Unified HK$/US$ Cross-Border FX Exposure Lens** across both Portfolio Allocator and Trade Journal, **Live Overnight `1D %` Move Pills & `±3.0%` Gap Alerts + 1-Click `Gaps ≥3%` Filter** + institutional Print Sheet on `/list`, **Multi-Stock Portfolio Ticket Allocator** with **Interactive Basket Checkboxes**, live catalyst pills, per-ticker **`Halve Earnings Risk`** toggle & automatic `5.0%` Sleep-Well Heat Cap scaling, **`-3% / -5%` Overnight Gap Stress Test**, 1-click **`Arm Sized Stops`**, **`Copy Alerts`** & **`Log Sized Plans`**, **Personal Trade Plan Journal** (`/profile#trade-journal`) with `Copy Profile`, multi-currency filter, live USD/HKD unrealized P&L, **open/closed R-Multiples & Realized Expectancy**, defined-stop discipline KPIs, post-trade lessons, institutional Print/PDF & RFC-4180 CSV export, plus bilingual `Cmd+K` (`騰訊 vs 阿里` → `0700.HK vs 9988.HK`), **100% solid-opaque dark mode overlays**, and **Unified `?` Keyboard Shortcuts Modal** (`J / K / I / R / Esc / ?`). |
| **Zero-Cost Local Ollama (`$0.00`), 6-Macro Fallback & Audit** | `/settings`, `/spend`, `/observability`, `/performance`, `/plans` | Live `GET /api/v1/llm/local-models` Ollama auto-probe (`qwen3.5:9b`, `$0.00/board`, `DISABLE_DEEPSEEK=1`, zero `.env` API keys) + 1-click **`Copy Local .env`** on `/settings` with **6/6 Complete US + HKEX Flagship Zero-Key `$0.00` Live Proof** across **`MSFT`** (`92%`, `6/6`), **`LLY`** (`92%`, `7/7`), **`0700.HK`** (`91%`, `6/6`), **`NVDA`** (`89%`, `7/7`), **`9988.HK`** (`88%`, `5/5`), and **`1299.HK`** (`82%`, `6/6`) → **`37/37` (100.0%) verified claims · `89.0%` mean audited evidence · `75` live bilingual + global sources · `6/6` coherent Stage-2 Dossiers at `$0.00`**, **6-Indicator Zero-API-Key Yahoo Finance Macro Fallback** (`DGS10`, `VIXCLS`, `SP500`, `HSI`, `DXY`, `WTI_OIL` → `1.0/1.0` macro grounding), BYO Gemini/OpenRouter/DeepSeek keys, Hybrid BM25+ / PageIndex / Vector RAG with zero-lookahead Agent Memory, Pipeline Bottleneck Diagnosis (`Copy Telemetry Brief` + Print/PDF on `/observability`), `/spend` & `/agents` Weight Sandbox Markdown + Print/PDF exports, and Zero-Lookahead 5-Day Track Record with `Copy Track Record` Markdown, Print/PDF, & CSV/JSON audit export + Paper Capital Lens (`1.00× / $10k / $25k / HK$100k / HK$250k`). |

---

## Deep Dive: Production Engineering Highlights

### 1. One-Click Insight, `1–11ms` Coalesced Market Feeds, Overnight Gap Alerts & 60-Second US + HKEX Commute Brief (`/`)
- **5/5 (100%) Live Market Endpoints — Loop-Safe, Cancellation-Safe (`asyncio.shield`) Single-Flight Coalescing & Startup Pre-Warming (`1–11ms`):** FastAPI startup pre-warms all five live feeds—Overnight Cross-Market Macro Regime (`GET /api/v1/markets/regime`), Live USD/HKD FX (`/markets/fx`), flagship US/HKEX Catalysts (`/markets/catalysts`), US/HK Quote Boards (`/markets/quotes`), and Sector Momentum (`/markets/sectors`)—in the background while async non-blocking, loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalescing deduplicates concurrent cold fetches, delivering **`1–11ms` warm responses** synced live across `/`, `/list`, `/tickers`, `/sectors`, and bilingual `Cmd+K`.
- **Live Overnight `1D %` Move Pills & `±3.0%` Gap Alerts + 1-Click `Gaps ≥3%` Filter:** Surfaces live overnight percentage move pills across `/` and `/list`, flags `±3.0%` gap movers consistently across boards, and provides a 1-click **`Gaps ≥3%`** filter so sharp pre-market and overnight dislocations jump to the top immediately.
- **Cross-Market Session Awareness & Event-Risk Guard:** Live HKT and US session badges pair with cached `GET /api/v1/markets/catalysts` earnings dates, consensus EPS, and dividend countdowns across `/`, `/tickers`, and `/list` with 1-click **`Halve Risk for Earnings`** inside 14 days so overnight prints never blindside positions.
- **Actionable Triage Buckets:** Automatically partitions coverage into `Action / Review`, `Watch Levels`, and `Safe to Ignore` so high-conviction catalysts surface immediately without scrolling through noise.
- **1-Click `Start 60s Blitz`, 1-Click `Arm Alerts` in `30s` Blitz Drawer & Institutional `Print Sheet`:** Launches guided rapid triage (`←`/`→`) with **1-click `Arm Alerts`**, live event-risk & HKEX min-lot previews right inside the `30s` Blitz drawer, where pressing `R` marks a setup reviewed, syncs cross-page state across `/`, `/list`, and `/tickers`, and auto-advances straight to `✓ Blitz Complete`—paired with 1-click `Copy 60s Brief`, `Morning Packet (.md)`, and a print-only gold-ruled **`Print Sheet`** action masthead.

### 2. Two-Stage Institutional Decision Desk, `Ask Desk` Challenges & 12/12 Full-App Export Parity (`/tickers`, `/signals`, `/reports`, `/sectors`, `/supply-chain`, `/agents`)
- **Stage 1 — 4-Desk Consensus, `Ask Desk` & Pre-Trade Flight Check:**
  - Four specialist analysts (**Supply Chain**, **Value**, **Momentum**, **Risk**) emit validated Pydantic JSON across **Short (5 trading days)**, **Medium (1–3 months)**, and **Long (6–12 months)** horizons with explicit `BUY / HOLD / AVOID / NO_EDGE` stances, conviction, catalysts, and invalidation triggers.
  - **1-Click `Ask Desk` Specialist Challenges:** Every analyst card on `/tickers` and `/signals` launches pre-seeded, evidence-grounded challenge questions straight into the Co-Pilot drawer to stress-test catalysts, dissent, and invalidation lines.
  - A **Chief Strategist** aggregates cards into a track-record-weighted **House Verdict**, discounting stale or warning-flagged cards.
  - Includes an **Above-the-Fold Live Event-Risk Hero Pill** (earnings/dividend countdown right inside the `/tickers` header), a **6-Angle Institutional Factor Matrix** featuring a **Cross-Desk Tension Spotlight**, a **Head-to-Head Compare Cockpit** with live **Catalysts & HKEX Min-Lot** comparison, Edge Summary & Markdown export, and bilingual HKEX identity (`0700.HK · Tencent 騰訊`).
- **Stage 2 — Institutional Initiation Dossier, Per-Section `Copy Section` & 12/12 Full-App Export & Print/PDF Parity:**
  - Synthesizes Stage 1 cards into a scannable **Bull / Base / Bear Scenario Matrix**, zero-paragraph-wall tear-sheet tables with per-section **`Copy Section`** quick-share, and a **Dossier-to-Sizer smooth jump** straight into the **Pre-Trade 4-Point Flight Check** (`Stop · R:R · Earnings · Macro`).
  - Embeds a **Zero-Lookahead Audit Proof** receipt, 1-click **`Copy Exec Memo`**, and print-ready **1-Page PDF Tear-Sheet**—completing **12/12 Full-App Export & Print/PDF Parity** where every single workspace (`/`, `/tickers`, `/list`, `/signals`, `/reports`, `/sectors`, `/supply-chain`, `/plans`, `/performance`, `/observability`, `/spend`, `/agents`, plus Personal Trade Journal on `/profile#trade-journal`) provides BOTH 1-click structured Markdown export AND clean institutional Print/PDF sheets (plus **`Copy Profile`** on `/profile`, per-section **`Copy Section`** on Stage-2 Dossiers, and 1-click **`Copy Local .env`** on `/settings`).

### 3. 1R / 2R / 3R Scale-Out Ladder & Armed Alerts, Interactive Basket Checkboxes, Unified HK$/US$ FX Lens & Trade Journal (`TradeDisciplinePlanner`, `PortfolioRiskAllocator`, `/list`, `/profile#trade-journal`)
- **1R / 2R / 3R Scale-Out Profit Ladder + 1-Click `Arm 1R/2R/3R` Scale-Out Alerts, Pre-Trade 4-Point Flight Check & `Copy Ticket` (`TradeDisciplinePlanner`):** Deterministic pre-execution readiness check validates defined stop placement, favorable `R:R`, ≤14-day earnings proximity, and live macro regime alignment, computes exact **1R / 2R / 3R scale-out profit ladder** targets (with partial trim levels, projected P&L, and 1-click **`Arm 1R/2R/3R`** Scale-Out Alerts synced to the Nav Alert Bell), displays live USD/HKD FX notional equivalents, and copies a broker-ready order ticket in one click (`Copy Ticket`).
- **Interactive Basket Checkboxes, Unified HK$/US$ Cross-Border FX Exposure Lens, `±3.0%` Gap Alerts & HKEX Board-Lot Precision:** Computes exact share counts and capital outlay across official HKEX board lots (`100–1,000 sh/lot`), lets investors toggle exact basket inclusion via **Interactive Basket Checkboxes** in `PortfolioRiskAllocator`, converts combined US (`US$`) and HKEX (`HK$`) exposure using live USD/HKD FX across both `PortfolioRiskAllocator` (`/list`) and `TradeJournalPanel` (`/profile#trade-journal`), highlights live overnight `1D %` moves & consistent `±3.0%` Gap badges with a 1-click **`Gaps ≥3%`** filter + institutional Print Sheet on `/list`, includes live watchlist catalyst pills + per-ticker **`Halve Earnings Risk`** toggle, and automatically scales sizing to respect the **`5.0%` Sleep-Well Overnight Heat Cap** (`0.5% / 1% / 2%` risk-per-trade).
- **`-3% / -5%` Overnight Gap Stress Test & 1-Click Execution Prep:** Simulates simultaneous `-3%` and `-5%` tail-gap drawdowns across active tickets and lets investors fire 1-click **`Arm Sized Stops`** (synced live to the portaled **Nav Alert Bell** with 1-click **`Copy Alerts`** and Mobile Nav drawer) and **`Log Sized Plans`**.
- **Personal Trade Plan Journal (`/profile#trade-journal`):** Logs sized setups in one click from `/tickers` and `/list`, supports multi-currency filtering (`All / US$ / HK$`) with Unified HK$/US$ FX Exposure totals, live unrealized P&L, **open/closed R-Multiples & Realized Expectancy**, computes defined-stop discipline KPIs, captures inline post-trade lessons, and exports institutional Print/PDF sheets, structured Markdown, and RFC-4180 CSV ledgers.
- **Keyboard, Bilingual Speed & Solid-Opaque Dark Mode:** Global `Cmd+K` Command Palette embeds the live Overnight Macro Regime Tape and translates bilingual queries (`騰訊 vs 阿里` → `0700.HK vs 9988.HK`), paired with the **2-Row Quick-Compare Floating Bar**, **100% solid-opaque dark mode overlays**, and a **Unified `?` Keyboard Shortcuts Modal** (`J / K / I / R / Esc / ?`).

### 4. Local-First Ollama (`$0.00`), 6-Macro Fallback, Bilingual Hybrid RAG & White-Box Observability
- **6/6 Complete US + HKEX Flagship Zero-API-Key `$0.00` Live Proof & 1-Click `Copy Local .env` (`/settings`, `/spend`):** Live `GET /api/v1/llm/local-models` probes running **Ollama** instances (`qwen3.5:9b` at **`$0.00/board`**, `DISABLE_DEEPSEEK=1`, zero `.env` keys) with 1-click **`Copy Local .env`** on `/settings`—verified live across all six US & HKEX flagships with directionally coherent 6-section Stage-2 Institutional Initiation Dossiers: **`MSFT`** (**`92%`**, **`6/6`**, `8.0/8.0` data, `1.25/1.25` validation, `45s`), **`LLY`** (**`92%`**, **`7/7`**, `8.0/8.0` data, `1.25/1.25` validation, `50s`), **`0700.HK`** (**`91%`**, **`6/6`** `HK$` claims, `12` bilingual sources, `46s`), **`NVDA`** (**`89%`**, **`7/7`** `$` claims, `8.0/8.0` data, `13` global sources, `45s`), **`9988.HK`** (**`88%`**, **`5/5`**, `8.0/8.0` data, `13` bilingual sources, `80s`), and **`1299.HK`** (**`82%`**, **`6/6`**, `1.25/1.25` validation, `12` bilingual sources, `40s`) → **`37/37` (100.0%) verified claims · `89.0%` mean audited evidence · `75` live bilingual + global sources · `6/6` coherent Stage-2 Dossiers at `$0.00` total API cost**—alongside BYO **Gemini**, **OpenRouter**, and **DeepSeek** keys, protected by `DISABLE_DEEPSEEK=1` and zero-cost `dry_run: true` batch runs.
- **6-Indicator Zero-API-Key Yahoo Finance Macro Fallback (`data_sources/fred_macro.py`):** When `FRED_API_KEY` is unset or FRED is unreachable, concurrently fetches **`DGS10`** (`^TNX`), **`VIXCLS`** (`^VIX`), **`SP500`** (`^GSPC`), **`HSI`** (`^HSI`), **`DXY`** (`DX-Y.NYB`), and **`WTI_OIL`** (`CL=F`) to achieve **`1.0/1.0` (`100%`) macro grounding** and verified citation registration with zero API keys.
- **Agentic Hybrid RAG, PageIndex & Zero-Lookahead Memory:**
  - **Hybrid BM25+ & Dense Vector RRF** (`vectordb/hybrid_retriever.py`) combines exact ticker/CJK bigram lexical search (`0700.HK`, `騰訊`, `DGS10`) with dense retrieval, canonical deduplication, recency decay, and strict `published <= as_of_date` filtering (**100% Recall@3 / 0.935 MRR** across 18 multi-regime queries vs. 83.3% / 0.844 Dense-Only).
  - **Hierarchical PageIndex** (`vectordb/page_index.py`) parses SEC 10-K/10-Q & HKEX filings into navigable section trees with exact section breadcrumbs and verbatim page quotes (**5/5 Top-1 exact page accuracy**).
  - **Multi-Tier Agent Memory** (`vectordb/memory_store.py`) persists episodic thesis outcomes and durable facts with strict PIT masking (`created_at <= as_of_date`, **6/6 adversarial PIT probes passing**).
  - **Verified Citation Grounder & Anti-Hallucination Guardrails** (`utils/citation_grounder.py`, `utils/numerical_validator.py`, `utils/output_quality.py`) verify inline `[1]` / `[SOURCE: ...]` citations, block repetition/contradiction failures, and isolate spot prices from technical levels (`SMA20/50/200`, `52W`, `RSI(14)`, `forward P/E`).
- **Observability & Zero-Lookahead 5-Day Track Record (`/observability`, `/performance`):**
  - **Pipeline Bottleneck Diagnosis:** Per-stage latency, model-slot wait time, retrieval precision, and CSV telemetry exports.
  - **Honest Track Record & Paper Capital Lens:** Separates **Active Directional Hit Rate** (`BUY`/`SELL`) and **Coverage %** from `HOLD`/`NO_EDGE`, graded on exact 5-trading-day closes against `SPY` & `^HSI` with Wilson 95% CIs, Brier calibration, **`Copy Track Record`** Markdown + institutional Print/PDF + **CSV/JSON audit export**, and **Paper Capital Lens** (`1.00× / $10k / $25k / HK$100k / HK$250k`).
- **Server-Side Parallel Batch Engine:** Decouples I/O fetching (**512** worker threads) from LLM concurrency slots (**24** default slots), backed by **SQLite WAL + 30s busy timeout** (or async PostgreSQL in production), live **SSE progress docking**, and a disk-cached company logo service (7-day negative caching).

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js 16 Workspace<br/>/ Brief · /tickers Desk · /list Allocator<br/>/profile Journal · /performance · /plans"] <--> API["FastAPI 0.115 Async API<br/>OAuth / Cloudflare Access · SSE · Regime & Catalysts · Ollama Probe"]

    API --> BATCH["Server-Side Batch Engine<br/>512 I/O Threads · 24 LLM Slots"]
    BATCH --> FETCH["Live Data Connectors<br/>Yahoo Finance (Prices & 6-Macro) · US/HK News & RSS<br/>SEC EDGAR · FRED Macro"]
    FETCH --> RAG["Hybrid RAG & PIT Memory<br/>BM25+ & ChromaDB RRF · PageIndex · Agent Memory"]

    RAG --> GRAPH["LangGraph 4-Desk Pipeline<br/>Supply Chain · Value · Momentum · Risk"]
    GRAPH --> GUARD["Verification Gate<br/>Citation Grounder · Numerical Check · Quality Gate"]
    GUARD --> DESK["Two-Stage Decision Engine<br/>Stage 1: House Verdict · Stage 2: Initiation Dossier"]

    DESK --> DB[("PostgreSQL / SQLite (WAL)<br/>Signals · Dossiers · Predictions · Stage Metrics")]
    DB --> EVAL["Zero-Lookahead 5-Day Evaluator<br/>US (SPY) & HK (^HSI) · Wilson CI · Brier · Paper Lens"]
```

### Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript (strict), TanStack Query v5, Tailwind CSS v4, Recharts, Vitest |
| **Backend** | FastAPI 0.115, Pydantic v2, SQLAlchemy Core 2.0 (async), APScheduler, Server-Sent Events (SSE) |
| **AI / Orchestration** | LangGraph, ChromaDB, Hybrid BM25+ RRF, Hierarchical PageIndex, Ollama (local auto-probe) / Gemini / OpenRouter / DeepSeek |
| **Data & Benchmarks** | Yahoo Finance (`yfinance` prices, catalysts, regime & 6-indicator macro fallback), Google News (`en-US`, `en-HK`, `zh-HK`), RSS, SEC EDGAR, FRED |
| **Storage & Security** | PostgreSQL (prod) / SQLite WAL (local), Google OAuth (HttpOnly cookies) / Cloudflare Access, row-level multi-tenancy |

---

## Empirical Point-in-Time Benchmarks

To eliminate lookahead bias, `evals/run_backtest.py` freezes price/technical history to each cutoff date, strictly filters retrieved documents to `published <= cutoff`, excludes non-reconstructable live feeds, and never mutates the live database.

### 32-Cell US + HKEX Multi-Market v2 Evaluation (`NVDA`, `MSFT`, `LLY`, `TSLA`, `0700.HK`, `9988.HK`, `1299.HK`, `3690.HK` × 4 Weekly Cutoffs)

| Strategy / Model | Overall Hit | Active Dir. Hit (`BUY`/`SELL`) | Dir. 95% Wilson CI | Binomial `p` | Coverage % | Active Excess vs `SPY`/`^HSI` | Brier (↓) | Spearman IC |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **MarketPulse v2 · `Gemini Helium (Medium)`** | **85.2%** (23/27) | **80.0%** (16/20) | [58.4%, 91.9%] | **0.0139** | 62.5% | **+2.08%** | **0.1986** | **+0.6117** |
| Baseline · Coin Flip (50% Random) | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.00% | 0.2500 | +0.0000 |
| Baseline · Always-Bullish | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.38% | n/a | n/a |
| Baseline · Prior-1W Momentum | 43.8% (14/32) | 43.8% (14/32) | [28.2%, 60.7%] | 0.5959 | 100.0% | -0.39% | n/a | -0.1989 |

- **Integrity & Safety (32/32 cells):** `0` lookahead leaks, `0` hard numerical failures (`367` verified claims), `0` output quality gate failures/warnings, `98.8%` inline citation grounding (`2,087 / 2,112` markers; `100.0%` on HKEX bilingual English+CJK packets), and PageIndex filing citations verified across `30/32` cells.
### 6/6 Complete US + HKEX Flagship Zero-Key `$0.00` Live Proof (Local Ollama `qwen3.5:9b`, `DISABLE_DEEPSEEK=1`, Zero `.env` API Keys)

| Flagship Ticker | Market | Latency | Audited Evidence | Verified Numerical Claims | Stage-2 Dossier | Marginal API Cost | Provenance Highlights |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **`MSFT`** (`Card #38`) | US | `45s` | **92%** | **6 / 6 (100%)** | Coherent (`22` src) | **`$0.00`** | `8.0/8.0` data + `1.25/1.25` validation · `12` sources · zero-config SEC EDGAR + 6-macro fallback |
| **`LLY`** (`Card #39`) | US | `50s` | **92%** | **7 / 7 (100%)** | Coherent (`25` src) | **`$0.00`** | `8.0/8.0` data + `1.25/1.25` validation · `13` sources · zero-config SEC EDGAR + 6-macro fallback |
| **`0700.HK`** (`Card #34`) | HKEX | `46s` | **91%** | **6 / 6 (100%)** | Coherent | **`$0.00`** | Verified `HK$` claims · `12` bilingual HK + global sources |
| **`NVDA`** (`Card #36`) | US | `45s` | **89%** | **7 / 7 (100%)** | Coherent (`26` src) | **`$0.00`** | `8.0/8.0` data · `13` global sources · coherent Bull/Base/Bear invalidations |
| **`9988.HK`** (`Card #37`) | HKEX | `80s` | **88%** | **5 / 5 (100%)** | Coherent (`21` src) | **`$0.00`** | `8.0/8.0` data · `13` bilingual HK + global sources |
| **`1299.HK`** (`Card #40`) | HKEX | `40s` | **82%** | **6 / 6 (100%)** | Coherent (`18` src) | **`$0.00`** | `1.25/1.25` validation · `12` bilingual HK + global sources |
| **Combined 6/6 Flagship Record** | **US + HKEX** | **`40–80s`** | **89.0% mean** | **37 / 37 (100.0%)** | **6 / 6 Coherent** | **`$0.00`** | **`75` live bilingual + global sources · 100% verified claims across all 6 flagships at `$0.00` total API cost** |

### Historical v1 Baseline — 27-Run No-Lookahead Matrix (`NVDA`, `TSLA`, `LLY` × 3 Cutoffs — `2026-07-09`)

| Model | Runs | Directional Accuracy (7d) | Avg Reasoning Depth (1–5) | Avg Latency | Avg Tokens / Run | Avg Cost / Run |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **DeepSeek V4 Pro** | 8 | 28.6% (2/7) | 4.00 | 238.4 s | 22,793 | `$0.01255` |
| **DeepSeek V4 Flash** | 9 | 22.2% (2/9) | 4.00 | 75.7 s | 18,914 | `$0.00324` |
| **Gemma 4 31B** *(OpenRouter)* | 9 | 37.5% (3/8) | 3.33 | 144.1 s | 17,071 | `$0.00278` |

> **Honest Engineering Note:** Against a ~33% three-class random baseline (`BULLISH / BEARISH / NEUTRAL`), the initial v1 matrix (7–9 graded runs per model) was statistically underpowered with no detectable edge. Instead of cherry-picking results, it surfaced three root bottlenecks—double analyst passes, noisy number-check warnings, and cross-ticker retrieval leakage—that directly drove the v2 architecture upgrade.
>
> **Full Reproducible Evidence:** [`evals/v2_32cell_eval_report.md`](evals/v2_32cell_eval_report.md) · [`evals/rag_memory_benchmark.md`](evals/rag_memory_benchmark.md) · [`evals/v2_architecture_eval_report.md`](evals/v2_architecture_eval_report.md) · [`evals/overnight_upgrade_report.md`](evals/overnight_upgrade_report.md) · [`evals/backtest_results/`](evals/backtest_results/)

---

## Automated Test & Verification Coverage

**1,390+ passing automated tests** spanning core pipeline/RAG verification, async FastAPI APIs, and Next.js UI workflows—all green in GitHub Actions CI:

| Verification Layer | Scope | Coverage |
| --- | --- | --- |
| **Core Pipeline & Prompt Tests** (`tests/`) | Hybrid RAG, PageIndex, PIT memory, zero-config SEC EDGAR 10-K/10-Q/8-K filings, 6-indicator zero-API-key macro fallback, bilingual HK/US news, dynamic SMA/52W numerical & citation validators, output quality gate, prompt calibration | **419** passing (`pytest`) |
| **FastAPI Backend Tests** (`backend/tests/`) | Auth/tenancy, parallel batch engine, **5/5 (100%) live market endpoints** with loop-safe, cancellation-safe (`asyncio.shield`) single-flight async coalescing & startup pre-warming (`1–11ms` warm latency across Regime, FX, Catalysts, US/HK Quotes, & Sectors), local Ollama probe, dossiers, horizon resolvers, performance/observability APIs, logo cache | **379** passing (`pytest`) |
| **Next.js Frontend Tests** (`frontend/src/`) | **12/12 Full-App Export & Print/PDF Parity** (`/`, `/tickers`, `/list`, `/signals`, `/reports`, `/sectors`, `/supply-chain`, `/plans`, `/performance`, `/observability`, `/spend`, `/agents`, plus Personal Trade Journal on `/profile#trade-journal`), **`Copy Profile`** on `/profile`, per-section `Copy Section` on Stage-2 Dossiers & `Copy Local .env` on `/settings`, **1-Click `Arm Alerts` inside the `30s` Blitz Drawer**, **1R / 2R / 3R Scale-Out Profit Ladder + 1-Click `Arm 1R/2R/3R` Scale-Out Alerts** & `Copy Ticket`, **Interactive Basket Checkboxes** in Portfolio Allocator, **Live Overnight `1D %` Move Pills & `±3.0%` Gap Alerts + 1-Click `Gaps ≥3%` Filter**, `Start 60s Blitz` & 30s Drawer live event-risk/HKEX min-lot preview, Above-the-Fold Live Event-Risk Hero Pill, Pre-Trade 4-Point Flight Check & Dossier-to-Sizer jump, Head-to-Head Compare, 1-click `Ask Desk` challenges, Unified HK$/US$ FX Exposure Lens, HKEX portfolio allocator, `-3%/-5%` gap stress test, Trade Journal R-Multiples, Realized Expectancy & CSV, Mobile/Desktop `Copy Alerts`, bilingual `Cmd+K`, 100% solid-opaque dark mode overlays & Unified `?` Shortcuts Modal | **592+** passing across **44** Vitest suites |
| **Static & Responsive Quality Gates** | TypeScript strict check (`tsc --noEmit`), ESLint (`npm run lint`), Next.js build, and **Light / Dark / Mobile (`390×844`)** zero-overflow verification | Verified clean |

---

## Project Structure

```text
backend/        FastAPI routes, async SQLAlchemy repositories, parallel batch engine,
                5/5 single-flight (asyncio.shield) coalesced & pre-warmed market feeds (Regime/FX/Catalysts/Quotes/Sectors), local Ollama probe, logo cache, horizon math, 379 pytest tests
frontend/       Next.js 16 workspace (/, /tickers, /list, /signals, /profile, /performance,
                /observability, /settings, /spend, /sectors, /supply-chain, /agents, /reports, /plans),
                TanStack Query hooks, 592+ Vitest tests across 44 suites
workflows/      LangGraph pipeline nodes (fetch → summarize → reflect → RAG → analyze → validate → score)
agents/         4-desk specialist prompts, Chief Strategist, Dossier synthesizer, multi-provider LLM client
utils/          Citation grounder, numerical validator, deterministic quality gate, structured JSON parser
data_sources/   Yahoo Finance prices/technicals/earnings/6-macro fallback, US/HK news RSS, SEC EDGAR, FRED macro
vectordb/       Hybrid BM25+ & ChromaDB RRF retriever, Hierarchical PageIndex, Zero-Lookahead Agent Memory
evals/          Point-in-time backtest CLI, LLM-as-judge, ablation studies, saved benchmark reports
scripts/        Zero-cost demo seeder (seed_demo.py) & maintenance utilities
tests/          419 root pipeline, prompt calibration, retrieval precision, PIT memory, SEC EDGAR, macro fallback & validator tests
app.py / ui/    Legacy Streamlit prototype (kept for backward compatibility; Next.js + FastAPI is primary)
e2e-proof/      Automated Playwright E2E verification scripts (desktop, mobile 390×844, light/dark, batches)
```

---

## Quick Start

### Option A — Docker Compose (Fastest)

```bash
docker compose up --build
```

Backend API runs on `http://127.0.0.1:8000` (OpenAPI docs at `/api/docs`), frontend runs on `http://127.0.0.1:3000`, and SQLite + ChromaDB persist in `./data/`.

### Option B — Zero-Cost Seeded Demo (No LLM API Key Required)

Populate US (`NVDA`, `MSFT`, `LLY`) and Hong Kong (`0700.HK`, `9988.HK`, `1299.HK`) watchlist items, multi-horizon specialist cards, weighted House Verdicts, resolved 5-day track-record outcomes, and observability stage metrics locally:

```bash
python scripts/seed_demo.py --db-url sqlite+aiosqlite:///./dev.db
```

### Option C — Local Development (Python 3.12 + Node.js 20+)

#### Prerequisites
- **Python 3.12** (recommended) and **Node.js 20+**
- Local **Ollama** server (e.g. `qwen3.5:9b`, `$0.00/board`) *or* an API key for **Gemini** / **OpenRouter** / **DeepSeek**
- **SQLite** works out of the box locally (WAL enabled automatically); **PostgreSQL** is supported for multi-user deployments

#### 1. Configure Environment

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Minimal local configuration (`.env`):

```env
LLM_PROVIDER=deepseek               # or "ollama" / "gemini" / "openrouter"
DEEPSEEK_API_KEY=your_key_here      # omit if using local Ollama
DATABASE_URL=sqlite+aiosqlite:///./dev.db
CHROMA_DB_PATH=./chroma_db
APP_ENV=development
AUTH_BYPASS_EMAIL=dev@local         # local dev only — remove in production
```

Frontend environment (`frontend/.env.local`):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

#### 2. Install & Run Backend

```bash
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
pip install -r backend/requirements.txt

cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/api/docs`

#### 3. Install & Run Frontend

```bash
cd frontend
npm install
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Open `http://127.0.0.1:3000`. *(Tip: Pass `dry_run: true` to batch scan endpoints to test pipeline queueing and SSE progress docking with zero LLM API spend.)*

---

## Running Tests & Evaluations

```bash
# Core pipeline, prompt, hybrid RAG, PIT memory, SEC EDGAR, macro fallback & validator tests (419 tests)
pytest tests/ -v

# FastAPI backend, batch engine, 5/5 single-flight coalesced market feeds, Ollama probe & resolver tests (379 tests)
cd backend && PYTHONPATH=. pytest tests/ -v

# Frontend Vitest suite (592+ tests across 44 suites), strict typecheck & lint
cd frontend && npm test && npx tsc --noEmit && npm run lint

# Point-in-time zero-lookahead backtest CLI
python -m evals.run_backtest --tickers NVDA,TSLA,LLY --from 2026-06-01 --to 2026-06-30 --every 7d
```

---

## Key API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/llm/local-models` | Live probe of local Ollama models (`qwen3.5:9b`, `$0.00/board`) & active LLM runtime snapshot |
| `GET` | `/api/v1/markets/catalysts` | Loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalesced & startup pre-warmed (`1–11ms` warm) Yahoo Finance earnings dates, consensus EPS & dividend countdowns |
| `GET` | `/api/v1/markets/regime` | Loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalesced & startup pre-warmed (`1–11ms` warm) Overnight Cross-Market Macro Regime Tape (`S&P 500`, `Nasdaq 100`, `Hang Seng`, `VIX`) |
| `GET` | `/api/v1/markets/fx` · `/quotes` · `/sectors` | Loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalesced & startup pre-warmed (`1–11ms` warm) live USD/HKD FX, US/HKEX quote boards (`1D %` moves & `±3.0%` gap alerts), and sector rotation momentum |
| `POST` | `/api/v1/pipeline/batches` | Queue parallel server-side batch scan across watchlist tickers (`dry_run` supported) |
| `GET` | `/api/v1/pipeline/batches/{id}` | Poll batch status, per-ticker states, ETA, and spend |
| `POST` | `/api/v1/pipeline/trigger` | Trigger a single-ticker 4-desk specialist run |
| `GET` | `/api/v1/signals/` | List multi-horizon signal cards scoped to the authenticated user |
| `GET` | `/api/v1/signals/verdict/{ticker}` | Weighted 4-desk Chief Strategist House Verdict |
| `GET` / `POST` | `/api/v1/signals/dossier/{ticker}` | Retrieve or synthesize Stage 2 Institutional Initiation Dossier |
| `POST` | `/api/v1/signals/{card_id}/chat` | Evidence-grounded Analyst Co-Pilot Q&A and cross-desk tension debate |
| `GET` | `/api/v1/evaluations/performance` | Zero-lookahead 5-day track record vs. `SPY`/`^HSI`, Wilson CIs, Brier calibration & paper portfolio |
| `GET` | `/api/v1/observability/summary` | Per-stage latency, bottleneck diagnosis, slot wait, retrieval quality & CSV telemetry export |
| `GET` | `/api/v1/logos/{ticker}` | Disk-cached company logo with 7-day negative caching |

---

## Technical Design Notes

- [PLAN_EXPERIENCE_2026-12.md](PLAN_EXPERIENCE_2026-12.md) — Empirical audit of 366 live runs and the redesign for 3-horizon calls, parallel server-side batches, ticker-scoped retrieval, and white-box observability.
- [TODO_ACCURACY_AND_PREDICTIONS.md](TODO_ACCURACY_AND_PREDICTIONS.md) — Prediction resolution fixes, Hong Kong (`.HK` / `^HSI`) support, calibration metrics, and roadmap items.
- [MASTER_PLAN.md](MASTER_PLAN.md) — Architecture evolution and milestone history.
- [UX_FINDINGS.md](UX_FINDINGS.md) — UX audit and prioritization log.
