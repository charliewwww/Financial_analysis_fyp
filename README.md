# MarketPulse

> Multi-agent financial intelligence, hybrid RAG, and point-in-time LLM evaluation platform supporting US and Hong Kong equities.

[![CI](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml/badge.svg)](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![LangGraph](https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C)
![ChromaDB](https://img.shields.io/badge/RAG-ChromaDB-FF6F00)
![Tests](https://img.shields.io/badge/Tests-Python%20%2B%20Vitest%20%2B%20Next.js%20Build-2EA043)

MarketPulse orchestrates four independent specialist LLM analysts (**Value**, **Momentum**, **Risk**, and **Supply Chain**) with **Multi-Hop Agentic Hybrid RAG (BM25+ & Dense RRF)**, **hierarchical PageIndex filing navigation**, **zero-lookahead Episodic & Semantic Agent Memory**, **verified citation grounding**, numerical/structural anti-hallucination validation, multi-horizon structured calls (**Short 5d / Medium 1–3m / Long 6–12m**), and an automated point-in-time evaluation engine that separates active directional hit rates from holds and abstentions.

*Disclaimer: MarketPulse is an engineering and research platform — model outputs are not financial advice.*

---

## Key Engineering Highlights

- **Multi-Horizon Structured Calls & Weighted House Verdict**
  - Each specialist analyst emits validated Pydantic JSON across **Short (5 trading days)**, **Medium (1–3 months)**, and **Long (6–12 months)** horizons with explicit `BUY / HOLD / AVOID / NO_EDGE` stances, conviction, catalysts, and invalidation triggers.
  - A Chief Strategist aggregates independent specialist cards into a **House Verdict**, weighting analysts by historical track record and discounting stale or warning-flagged cards.
- **Server-Side Parallel Batch Engine**
  - Decouples I/O fetching from LLM inference: only model calls acquire concurrency slots (default pool of **24** slots for DeepSeek, **512** worker threads for price/news fetching), allowing full watchlist scans (`Scan all`) to run server-side without browser polling loops or queue timeouts.
  - Hardened with **SQLite WAL mode + 30s busy timeout** (and PostgreSQL async support in production), live **SSE progress docking** grouped by ticker, and a **disk-cached company logo service** with 7-day negative caching.
- **Agentic Hybrid RAG, PageIndex & Zero-Lookahead Agent Memory**
  - **Hybrid BM25+ & Dense Vector RRF** (`vectordb/hybrid_retriever.py`) fuses exact ticker/CJK bigram lexical search (`0700.HK`, `騰訊`, `DGS10`) with dense semantic retrieval, canonical URL/title deduplication, recency decay, and strict `published <= as_of_date` filtering (**100% Recall@3 / 0.935 MRR** across 18 multi-regime queries vs 83.3% / 0.844 Dense-Only).
  - **Hierarchical PageIndex** (`vectordb/page_index.py`) parses SEC 10-K/10-Q & HKEX filings into navigable section/page trees with exact section breadcrumbs and verbatim page quotes (**5/5 Top-1 exact page accuracy**).
  - **Multi-Tier Agent Memory** (`vectordb/memory_store.py`) persists episodic thesis/outcome history and durable semantic facts with strict zero-lookahead isolation (`created_at <= as_of_date` and masking of unsettled outcomes before BM25+ ranking; **6/6 adversarial PIT probes passing**).
  - **Verified Citation Grounder & Anti-Hallucination Guardrails** (`utils/citation_grounder.py`, `utils/numerical_validator.py`, `utils/output_quality.py`) verify inline `[1]` and `[SOURCE: ...]` citations across filings, web news, market data, FRED macro, and memory, catch repetition loops/horizon copy-paste/invalidation contradictions, and separate spot prices from technical levels (`SMA20/50/200`, `52W`, `RSI(14)`, `forward P/E`).
- **Streamlined 5-Hub Research Workspace & Interactive Provenance UI**
  - Consolidated navigation into **5 clear hubs** (**Desk · Research · Performance · Analysts · System**) with contextual sub-navigation bars, a global **`⌘K` Command Palette**, side-by-side **Specialist Debate Matrix**, and a slide-over **Evidence & PageIndex Citation Drawer** highlighting exact filing section paths, page badges, and quotes.
- **White-Box Observability & Honest Directional Track Record (`/performance`, `/accuracy`, `/observability`)**
  - Separates **Active Directional Hit Rate** (`BUY`/`SELL`/`BULLISH`/`BEARISH`) and **Coverage %** from range-bound holds (`HOLD`/`NEUTRAL`) and explicit abstentions (`NO_EDGE`), using exact 5-trading-day closes, volatility-adjusted neutral bands, Wilson 95% confidence intervals, Brier calibration, naive baselines (`SPY` & `^HSI`), and deterministic Chief Strategist calibration lessons.
- **Local-First & Multi-Provider Inference**
  - Supports local **Ollama** models, **DeepSeek**, **Gemini** (OpenAI-compatible endpoint), and **OpenRouter** with a `DISABLE_DEEPSEEK=1` spend kill-switch and zero-cost `dry_run: true` batch testing.

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js 16 Frontend<br/>Watchlist · Signals · /performance · /observability"] <--> API["FastAPI 0.115 Async API<br/>OAuth / Cloudflare Access · SSE Progress"]

    API --> BATCH["Server-Side Batch Engine<br/>512 I/O Threads · Model-Slot Pool (24)"]
    BATCH --> FETCH["Live Data Connectors<br/>Yahoo Finance · RSS · Google News (US/HK)<br/>SEC EDGAR · FRED Macro"]
    FETCH --> CHROMA["ChromaDB Vector Store<br/>Ticker-Scoped Hybrid Retrieval"]

    CHROMA --> GRAPH["LangGraph Analyst Pipeline<br/>Value · Momentum · Risk · Supply Chain"]
    GRAPH --> GUARD["Validation Gate<br/>Numerical Cross-Check (>5%) + LLM-as-Judge"]
    GUARD --> HOUSE["Chief Strategist<br/>3-Horizon Calls (S/M/L) + House Verdict"]

    HOUSE --> DB[("PostgreSQL / SQLite (WAL)<br/>Signals · Predictions · Stage Metrics")]
    DB --> EVAL["Point-in-Time Resolver & Backtester<br/>US (SPY) & HK (^HSI) · Baselines · Brier"]
```

### Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React, TypeScript, TanStack Query v5, Tailwind CSS, Vitest |
| **Backend** | FastAPI 0.115, Pydantic v2, SQLAlchemy Core 2.0 (async), APScheduler, SSE |
| **AI / Orchestration** | LangGraph, ChromaDB (RAG), Ollama (local) / DeepSeek / OpenRouter |
| **Data & Benchmarks** | Yahoo Finance (`yfinance`), Google News (`en-US`, `en-HK`, `zh-HK`), RSS, SEC EDGAR, FRED |
| **Storage & Security** | PostgreSQL (prod) / SQLite WAL (local), Google OAuth (HttpOnly cookies) / Cloudflare Access, row-level multi-tenancy |

---

## Point-in-Time Multi-LLM Benchmark

To avoid leaking future information during model evaluation, `evals/run_backtest.py` freezes price/technical history to each cutoff date, filters vector-store news strictly to `published <= cutoff`, excludes non-reconstructable live feeds (SEC/FRED), and never writes to the live database.

### 27-Run No-Lookahead Matrix (`NVDA`, `TSLA`, `LLY` × 3 Cutoffs — `2026-07-09`)

| Model | Runs | Directional Accuracy (7d) | Avg Reasoning Depth (1–5) | Avg Latency | Avg Tokens / Run | Avg Cost / Run |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **DeepSeek V4 Pro** | 8 | 28.6% (2/7) | 4.00 | 238.4 s | 22,793 | `$0.01255` |
| **DeepSeek V4 Flash** | 9 | 22.2% (2/9) | 4.00 | 75.7 s | 18,914 | `$0.00324` |
| **Gemma 4 31B** *(OpenRouter)* | 9 | 37.5% (3/8) | 3.33 | 144.1 s | 17,071 | `$0.00278` |

> **Honest Interpretation:** Against a ~33% three-class random baseline (`BULLISH / BEARISH / NEUTRAL`), 7–9 graded runs per model is **statistically underpowered with no detectable directional edge**. Instead of cherry-picking wins, this benchmark surfaced three concrete engineering bottlenecks — double analyst passes, noisy number-check warnings, and cross-ticker sector retrieval — which drove the December 2026 pipeline redesign documented in [PLAN_EXPERIENCE_2026-12.md](PLAN_EXPERIENCE_2026-12.md) and [TODO_ACCURACY_AND_PREDICTIONS.md](TODO_ACCURACY_AND_PREDICTIONS.md).
>
> Full per-run traces and raw JSON sidecars live in [`evals/backtest_results/`](evals/backtest_results/), the offline validation upgrade replay lives in [`evals/overnight_upgrade_report.md`](evals/overnight_upgrade_report.md), the 24-query Hybrid RAG / PageIndex / Zero-Lookahead Memory benchmark lives in [`evals/rag_memory_benchmark.md`](evals/rag_memory_benchmark.md), the initial 6-cell v2 baseline comparison lives in [`evals/v2_architecture_eval_report.md`](evals/v2_architecture_eval_report.md), and the statistically meaningful **32-cell US + HKEX multi-market evaluation** (`n = 32 >= 30`, `Gemini Helium (Medium)`) lives in [`evals/v2_32cell_eval_report.md`](evals/v2_32cell_eval_report.md).

### 32-Cell Multi-Market v2 Evaluation (`NVDA`, `MSFT`, `LLY`, `TSLA`, `0700.HK`, `9988.HK`, `1299.HK`, `3690.HK` × 4 Weekly Cutoffs)

| Strategy / Model | Overall Hit | Active Dir. Hit (`BUY`/`SELL`) | Dir. 95% Wilson CI | Binomial `p` | Coverage % | Active Excess vs `SPY`/`^HSI` | Brier (↓) | Spearman IC |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **MarketPulse v2 · `Gemini Helium (Medium)`** | **85.2%** (23/27) | **80.0%** (16/20) | [58.4%, 91.9%] | **0.0139** | 62.5% | **+2.08%** | **0.1986** | **+0.6117** |
| Baseline · Coin Flip (50% Random) | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.00% | 0.2500 | +0.0000 |
| Baseline · Always-Bullish | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.38% | n/a | n/a |
| Baseline · Prior-1W Momentum | 43.8% (14/32) | 43.8% (14/32) | [28.2%, 60.7%] | 0.5959 | 100.0% | -0.39% | n/a | -0.1989 |

- **Integrity & Safety (32/32 cells):** `0` lookahead leaks, `0` hard numerical failures (`367` verified claims), `0` output quality gate failures/warnings, `98.8%` inline citation grounding (`2,087 / 2,112` markers; `100.0%` on HKEX bilingual English+CJK packets), and PageIndex filing citations verified across `30/32` cells. Full per-cell audit log in [`evals/v2_32cell_eval_report.md`](evals/v2_32cell_eval_report.md).

---

## Project Structure

```text
backend/        FastAPI routes, async SQLAlchemy tables/repositories, batch engine,
                logo cache, horizon math, performance & prediction resolvers, pytest suite
frontend/       Next.js 16 UI (/list, /tickers, /signals, /performance, /observability,
                /spend, /supply-chain, /agents, /reports), TanStack Query hooks, 158 Vitest tests
workflows/      LangGraph pipeline nodes (fetch → summarize → reflect → RAG → analyze → validate → score)
agents/         Specialist analyst prompts, multi-provider LLM client (Ollama/DeepSeek/Gemini/OpenRouter)
utils/          Numerical validator, deterministic output quality gate, prompt templates, structured JSON parser
data_sources/   Yahoo Finance prices/technicals/earnings, US/HK news RSS, SEC EDGAR, FRED macro
vectordb/       ChromaDB store wrapper with ticker-scoped metadata filtering & canonical deduplication
evals/          Point-in-time backtest CLI, LLM-as-judge, ablation studies, saved benchmark reports
scripts/        Zero-cost demo seeder (seed_demo.py) & maintenance utilities
tests/          Core pipeline, retrieval precision, output quality, FRED macro, and validator unit tests
app.py / ui/    Legacy Streamlit prototype (kept for backward compatibility; Next.js + FastAPI is primary)
e2e-proof/      Automated Playwright E2E verification scripts (desktop, mobile, batches, logos)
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
- Local **Ollama** server *or* an API key for **DeepSeek** / **Gemini** / **OpenRouter**
- **SQLite** works out of the box locally (WAL enabled automatically); **PostgreSQL** is supported for multi-user deployments

### 1. Configure Environment

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Minimal local configuration (`.env`):

```env
LLM_PROVIDER=deepseek               # or "ollama" / "openrouter"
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

### 2. Install & Run Backend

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

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 3. Install & Run Frontend

```bash
cd frontend
npm install
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Open `http://127.0.0.1:3000`. *(Tip: Pass `dry_run: true` to batch scan endpoints to test pipeline queueing and progress UI with zero LLM API spend.)*

---

## Running Tests & Evaluations

```bash
# Core pipeline, retrieval, horizon & validator tests (from repo root)
pytest tests/ -v

# Backend API, batch engine & logo cache tests
cd backend && PYTHONPATH=. pytest tests/ -v

# Frontend unit & component tests (135 passing)
cd frontend && npm test

# Point-in-time backtest CLI
python -m evals.run_backtest --tickers NVDA,TSLA,LLY --from 2026-06-01 --to 2026-06-30 --every 7d
```

---

## Key API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/pipeline/batches` | Queue parallel server-side batch scan across watchlist tickers (`dry_run` supported) |
| `GET` | `/api/v1/pipeline/batches/{id}` | Poll batch status, per-ticker states, ETA, and spend |
| `POST` | `/api/v1/pipeline/trigger` | Trigger a single-ticker multi-analyst run |
| `GET` | `/api/v1/signals/` | List multi-horizon signal cards scoped to the authenticated user |
| `GET` | `/api/v1/evaluations/performance` | Hit rate vs. baselines, Brier calibration, horizon breakdowns, paper portfolio |
| `GET` | `/api/v1/observability/` | Per-stage timing, slot wait, retrieval quality, and CSV export |
| `GET` | `/api/v1/logos/{ticker}` | Disk-cached company logo with 7-day negative caching |

---

## Technical Design Notes

- [PLAN_EXPERIENCE_2026-12.md](PLAN_EXPERIENCE_2026-12.md) — Empirical audit of 366 live runs and the redesign for 3-horizon calls, parallel server-side batches, ticker-scoped retrieval, and white-box observability.
- [TODO_ACCURACY_AND_PREDICTIONS.md](TODO_ACCURACY_AND_PREDICTIONS.md) — Prediction resolution bugs fixed, Hong Kong (`.HK` / `^HSI`) support, calibration metrics, and remaining roadmap items.
- [MASTER_PLAN.md](MASTER_PLAN.md) — Architecture evolution and milestone history.
- [UX_FINDINGS.md](UX_FINDINGS.md) — UX audit and prioritization log.
