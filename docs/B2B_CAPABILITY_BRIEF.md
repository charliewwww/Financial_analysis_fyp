# MarketPulse — Enterprise & On-Premises AI Capability Brief

> **1-Page Executive Summary** · Prepared for Hong Kong Financial Services, Boutique Asset Managers, Family Offices & Regulated Enterprises  
> **Repository:** [`README.md`](../README.md) · **Audited 60-Stock, 5-Year Evaluation Report:** [`evals/grand_60_ticker_5year_master_report.md`](../evals/grand_60_ticker_5year_master_report.md) · **License:** MIT (Zero Vendor Lock-In)

---

## Executive Positioning

MarketPulse delivers **five independently audited, production-hardened AI engineering modules** originally built for bilingual US & HKEX institutional equity research and risk governance — packaged for **private VPC or air-gapped on-premises deployment**. Every module is verified by **10,023 automated CI tests** (`716 Core | 847 API | 8,460 UI`), **1,538 real zero-lookahead evaluations across 60 stocks and 5 full market-cycle years (`2022–2026`)**, and **zero verified numerical hallucinations**.

---

## 5 Audited Production Modules Ready for Enterprise Pilots

| # | Production Module | Core Engineering Capability | Audited Verification Proof | Target HK Enterprise Use Case |
| :---: | --- | --- | --- | --- |
| **1** | **Zero-Hallucination Numerical Fact Validator (v5)** | Deterministic post-generation parser & cross-checker that extracts prices, margins, EPS, returns, and ratios from LLM output and verifies them against frozen source tables before display. | **`39 → 0` hard flags** across **`5,580`** corpus documents (**`38,387` verified claims**, `178/178` validator tests, **`0`** real price hallucinations). | Automated QA gate for analyst memos, credit/risk summaries, fund factsheets, and client-facing financial reports. |
| **2** | **Point-in-Time Bilingual Hybrid RAG & Filing Tree** | Combines English + CJK bigram `BM25+` lexical search with `ChromaDB` dense retrieval (RRF), hierarchical `PageIndex` section trees, and strict `published <= as_of_date` temporal isolation. | **`100%` Recall@3** (`0.935` MRR) vs `83.3%` dense-only; `6/6` adversarial PIT leakage probes pass; `60`-pair causal ablation proved structured XBRL outperforms raw prose RAG (`+1.04%` to `+1.25%` ITT lift). | Internal search & synthesis over HKEX/SEC filings, bilingual Chinese/English research archives, policy manuals, and IC records. |
| **3** | **Role-Separated Multi-Agent Quorum & Risk-Overlay** | Decouples domain specialist synthesis from deterministic governance gates (High-VIX regime gating, CRO veto rules, `2.5x` transaction-cost hurdles, and 1-parameter Platt OOS probability calibration). | Positive in **`5/5` calendar years (`2022–2026`)** across `60` disjoint stocks (`+33.24%` 20d L/S, `0` blinding bias across `264` pairs `p=1.0000`); Platt OOS (`τ=8.0`) cut ECE **`76%–90%`**. | Structured investment-committee prep, multi-perspective credit/risk review, and policy-gated decision support with explicit `NO_EDGE` abstention. |
| **4** | **Concurrency-Hardened On-Prem Inference Runner** | Async FastAPI orchestration supporting local **Ollama** (`$0.00` marginal API cost, zero cloud egress) or enterprise VPC endpoints, with serialized SQLite WAL / PostgreSQL writes, ChromaDB locking, and fail-fast health preflight. | Verified at **`12` concurrent live runs** (`0` DB locks), RFC 8259 finite JSON (`allow_nan=False`), `7–12ms` pre-warmed caches, **`6/6`** US+HKEX flagships verified locally on `qwen3.5:9b` (`37/37` claims, `89.0%` mean evidence). | Private-cloud or air-gapped batch document pipelines where sensitive holdings, research, or client records cannot leave the corporate perimeter. |
| **5** | **Tamper-Evident SHA-256 Decision Audit Ledger** | Append-only cryptographic hash chain binding immutable input snapshots, git/prompt SHAs, model responses, and subsequent outcome settlements without mutating historical records. | Live Track 2 hash chain verified (`ok=true`, head `52d4a4b7156e...`, `16` sealed Week 1 predictions; deterministic `verify-integrity` CLI exit-code checks). | Model-risk governance, internal audit trails, compliance sign-off, and verifiable prospective performance tracking. |

---

## Privacy, Air-Gap & Regulatory Compliance Guarantees

- **Zero External Data Egress:** Runs 100% inside client VPC, Docker host, or air-gapped GPU workstation using local open-weight models via Ollama (zero prompts or proprietary documents sent to public LLM APIs; BYO private cloud endpoints optionally supported).
- **Zero-Lock-In Architecture:** Standard Python 3.12 (FastAPI / SQLAlchemy), Next.js 16, PostgreSQL/SQLite, and ChromaDB under MIT license — clients own their deployment, prompts, and audit logs.
- **SFC-Safe Research-Tool Framing:** MarketPulse is strictly **internal research synthesis, document verification, and risk-workflow software**. Neither the software nor pilot engagements constitute regulated securities advice (**SFC Type 4 — Advising on Securities**), discretionary portfolio management (**Type 9**), automated order routing, or guaranteed investment returns. Historical backtest results (`2022–2026`, pooled `20d` `p=0.16`, prospective ledger `0/16` settled) are engineering validation artifacts, not investment promises.

---

## 2–4 Week Hong Kong Enterprise Pilot Structure

| Phase | Timeline | Concrete Deliverables & Exit Criteria |
| --- | :---: | --- |
| **1. Environment & Scope Lock** | Week 1 | Deploy containerised FastAPI + Local Ollama / VPC LLM stack inside client network; map 1–2 high-friction internal workflows (e.g., bilingual filing brief + numerical QA gate); establish zero-egress firewall verification. |
| **2. Corpus & Validator Calibration** | Week 2 | Ingest client-approved sample documents into PIT Hybrid RAG / PageIndex; configure deterministic Numerical Fact Validator rules and custom domain schemas (`0` unverified numeric pass-through target). |
| **3. Shadow-Mode Audit & Blinding** | Week 3 | Run parallel shadow evaluation against historical internal cases with SHA-256 ledger logging, latency/concurrency profiling, and human-analyst review scoring. |
| **4. Executive Readout & Handoff** | Week 4 | Deliver quantified accuracy/time-saved report, honest statistical limitations, deployment runbook, and full source handoff for production scale-up or clean conclusion. |

---

**Contact & Live Technical Walkthrough:**  
Charlie Wong — Hong Kong Software & AI Engineer  
Repository & Audited Benchmarks: `https://github.com/charliewwww/Financial_analysis_fyp`
