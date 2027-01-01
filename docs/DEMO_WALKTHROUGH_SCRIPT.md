# MarketPulse — Click-by-Click Product Demo & B2B Call Playbook

> **Audience:** Founders, HK Family Offices, Boutique Asset Managers, SME Engineering Leaders, and LinkedIn / Loom Viewers  
> **Ground-Truth Sources:** [`evals/grand_60_ticker_5year_master_report.md`](../evals/grand_60_ticker_5year_master_report.md) · [`evals/wave5_sec_excerpts_causal_ablation_report.md`](../evals/wave5_sec_excerpts_causal_ablation_report.md) · [`evals/wave9_debate_causal_ablation_report.md`](../evals/wave9_debate_causal_ablation_report.md) · [`evals/prospective_ledger/PROSPECTIVE_REPORT.md`](../evals/prospective_ledger/PROSPECTIVE_REPORT.md) · [`docs/B2B_CAPABILITY_BRIEF.md`](B2B_CAPABILITY_BRIEF.md) · [`README.md`](../README.md)  
> **Compliance Rule (SFC Type 4 Safe):** Always state clearly that MarketPulse is a **research synthesis, numerical verification, and risk-workflow engineering tool** — never regulated investment advice, stock tips, or guaranteed alpha.

---

## Pre-Demo 60-Second Preflight Checklist

1. **Seed or verify local demo state** (zero API spend):
   ```bash
   python scripts/seed_demo.py --db-url sqlite+aiosqlite:///./dev.db
   ```
2. **Start backend & frontend** (`http://127.0.0.1:8000` and `http://127.0.0.1:3000`). Confirm `GET /api/v1/performance/backtest-proof` returns `available: true` (`60` stocks, `5` years, `1,538` evals).
3. **Open 4 clean browser tabs at `1440×900`** (hide bookmarks bar & browser notifications):
   - Tab 1: `/showcase` (guest-accessible public overview)
   - Tab 2: `/signals` (live 4-desk consensus & Risk-Overlay gates)
   - Tab 3: `/performance` (audited 60-stock proof strip + `PNG card` download)
   - Tab 4: `/settings` (local Ollama `$0.00` engine + BYO cloud keys + `Copy Local .env`)
4. **Optional Tab 5 (for HK investors / family offices):** `/tickers?ticker=0700.HK` to show HKEX Rule 501 spread ticks, 100-share board-lot rounding, and `Hide $` privacy mask.
5. **Terminal ready** in the background with `python -m evals.prospective_ledger verify-integrity --json` pre-typed to show live SHA-256 hash-chain verification (`ok: true`, head `52d4a4b7156e...`).

---

## 1. 90-Second LinkedIn / Loom Product Video Storyboard

> **Pacing Tip:** Speak calmly like a systems engineer walking a peer through a build — no hype music, no exaggerated hand gestures. Let the real numbers, risk vetoes, and live PNG export carry the credibility.

| Segment | Route / Screen | Click-by-Click Action | Exact Voiceover Beat |
| :---: | --- | --- | --- |
| **`0:00–0:15`** | **`/showcase`** | Land on `/showcase` (works logged-out). Pause 3s on the hero & 5-Year Cycle Proof Table (`2022–2026`). Hover over the `Alpha-Risk-Overlay v2` `5/5 positive` row. | *"Most AI-for-finance demos show one cherry-picked NVDA prompt and stop there. I built MarketPulse to test what actually survives zero-lookahead evaluation — across 60 disjoint US and HKEX stocks, 5 full market-cycle years from the 2022 crash through 2026, and 1,538 real runs."* |
| **`0:15–0:40`** | **`/signals`** | Click **Open Live Workspace** → navigate to `/signals`. Click one US card (`NVDA` or `MSFT`) and one HKEX card (`0700.HK`) to open the inspect drawer. Highlight the 4 specialist stances (`Supply Chain`, `Value`, `Momentum`, `CRO Risk`), inline `[1]` source citations, and the Risk-Overlay gate badge (`High VIX`, `Risk Veto`, `Cost Hurdle`, or `No Edge`). | *"Instead of one black-box chat answer, four specialist analysts run in parallel against structured XBRL fundamentals, prices, and bilingual news — not raw promotional SEC prose, which our causal ablation proved actually hurt 20d returns by 1.04% to 1.25%. Every number passes deterministic Numerical Fact Validator v5 — 38,387 verified claims and zero real price hallucinations — before our role-separated Alpha-Risk-Overlay decides whether to clear a view or abstain to No Edge."* |
| **`0:40–1:05`** | **`/performance`** | Switch to `/performance`. Click **`Details`** on the audited proof strip to reveal the 60-stock 5-year metrics (`+33.24%` 20d L/S, `5/5` positive years, `0` blinding bias `p=1.0` vs Quorum flagged `p=0.0192`, plus the honest `p=0.16` caveat). Click **`Copy proof`**, then click **`PNG card`** to download `marketpulse-audited-proof-60stocks-5y.png` live and flash the rendered Retina card for 3 seconds. | *"Here is the full 60-stock audit live from the API: Alpha-Risk-Overlay was the only policy positive in all five calendar years and passed 264-pair anonymization blinding with zero memorization bias — while we stay upfront that 5-day signals are noise and pooled 20d net excess sits at p=0.16, not p<0.05. In one click you can copy the audit snippet or export a 1200×630 Retina proof card straight from the browser."* |
| **`1:05–1:30`** | **`/settings`** (+ quick CLI flash) | Switch to `/settings`. Point to the live local **Ollama** detector (`qwen3.5:9b`, **`$0.00/board`**) alongside BYO Gemini / OpenRouter keys and `Zero-DeepSeek Guard`. Flash the terminal running `python -m evals.prospective_ledger verify-integrity --json` showing `ok: true` and head hash `52d4a4b7156e...` (`16` sealed Week 1 calls, `0/16` settled pending maturity). | *"Everything runs 100% locally on Ollama at zero marginal API cost with zero data leaving your machine — or with your own cloud keys — backed by 10,023 passing CI tests and an append-only SHA-256 prospective ledger. MarketPulse is MIT open-source research and risk-workflow software, not financial advice. Link to try the 60-second seeded demo is below."* |

---

## 2. 10-Minute HK Family-Office / SME B2B Call Playbook

> **Goal:** Earn technical trust through radical honesty and convert qualified pain (data privacy, hallucinated numbers, slow bilingual filing review) into a scoped **2–4 week paid on-prem pilot** (reference [`docs/B2B_CAPABILITY_BRIEF.md`](B2B_CAPABILITY_BRIEF.md)).

### Minute-by-Minute Screen Flow

| Time | Stage | Screen to Show | What to Do & Ask |
| :---: | --- | --- | --- |
| **`0:00–1:30`** | **Discovery & Pain Qualification** | *(No screen share yet — camera on)* | Anchor the conversation around their workflow, not your features. Ask: *(1) "Where do analysts or ops staff currently spend the most manual hours reconciling numbers across English and Chinese filings or reports?" (2) "What stops your team from using ChatGPT or Claude on internal memos today — data egress, hallucinated figures, or compliance sign-off?"* |
| **`1:30–4:30`** | **Live Bilingual Desk & Validator v5 Proof** | `/tickers?ticker=0700.HK` → `/signals` | Walk through a live bilingual HKEX + US board (`0700.HK` and `NVDA`). Click an inline `[1]` citation to open the provenance drawer, then show **Numerical Fact Validator v5**: explain how every extracted price, margin, return, and technical level is deterministically verified against the source snapshot (`39 → 0` hard flags across `5,580` corpus docs / `38,387` verified claims, `0` verified real price hallucinations). Briefly show Official HKEX Rule 501 spread ticks & board-lot rounding (`100` sh/lot on `0700.HK`) to prove HK-native engineering rather than a US-only wrapper. |
| **`4:30–6:30`** | **Air-Gap Privacy, Concurrency & Audit Trail** | `/settings` + terminal (`verify-integrity --json`) | Show local **Ollama** auto-probe (`qwen3.5:9b`, `$0.00` marginal API cost, zero third-party egress) vs optional BYO VPC endpoints. Highlight production resilience: hardened for **12 concurrent live runs** (`0` SQLite WAL lock errors, explicit ChromaDB locks, RFC 8259 finite JSON `allow_nan=False`), **10,023 passing CI tests**, and run `python -m evals.prospective_ledger verify-integrity --json` live to show append-only **SHA-256 hash-chaining** (`head 52d4a4b7156e...`) binding input snapshots, prompts, and outputs for internal audit/compliance. |
| **`6:30–8:30`** | **Empirical Rigor & Why Structure Beats Raw RAG** | `/showcase` → `/performance` | Proactively share the **negative** results first (this immediately separates you from AI hype vendors): *(a)* raw SEC `8-K`/`10-Q` management prose causally hurt `20d` ITT net excess by `-1.04%` to `-1.25%` across 60 matched US pairs, so MarketPulse prioritizes structured data over promotional text; *(b)* 2-round debate cut drawdowns `-40%` to `-77%` but killed breakout convexity; *(c)* `Alpha-Risk-Overlay v2` stayed positive `5/5` years (`+33.24%` L/S) with `0` blinding bias (`p=1.0`), while we honestly flag `p=0.16` pooled excess and `0/16` settled prospective calls. |
| **`8:30–10:00`** | **Pivot to 2–4 Week On-Prem Pilot** | [`docs/B2B_CAPABILITY_BRIEF.md`](B2B_CAPABILITY_BRIEF.md) | Bridge directly from their stated pain to a fixed-scope engagement using the pivot script below. Offer to send the 1-page printable Capability Brief immediately after the call. |

### Exact Live Discovery Questions to Keep Handy

1. *"If an LLM generates a 1-page memo on a Hong Kong or US name for your IC, which specific numbers would cause a partner to immediately lose trust if they were off by 2%?"*
2. *"Do your compliance rules require zero cloud API egress (full on-prem / Ollama), or do you have an approved private Azure/GCP/Vertex endpoint?"*
3. *"How many recurring documents or issuers does your team review each week — and what does a 'good' human-in-the-loop review look like?"*
4. *"If we deployed one narrow module in shadow mode for 2 weeks — say, the Numerical Fact Validator or Bilingual PIT Hybrid RAG with SHA-256 logging — which single workflow would save your team the most painful hours?"*

### Natural Pivot Script to a Paid 2–4 Week HK Enterprise Pilot

> *"MarketPulse itself is MIT open-source — you can inspect every line of code and test suite today with zero lock-in. Where teams in Hong Kong usually bring me in is adapting one or two of these audited modules — like the deterministic Numerical Fact Validator, the Bilingual Hybrid RAG over your internal PDFs/filings, or the SHA-256 audit ledger — onto your own VPC or air-gapped workstation. Rather than a 6-month platform commitment, we scope a tight **2–4 week pilot**: Week 1 deploys the zero-egress container inside your perimeter, Week 2 calibrates the validator and schema against your real sample documents, Week 3 runs shadow-mode evaluation with latency and accuracy benchmarks, and Week 4 hands over the full code, audit report, and runbook. Strictly internal productivity and verification tooling — never regulated investment advice. Which internal workflow would be the cleanest Week 1 test case for your team?"*

---

## 3. Top 6 Tough Questions & Radically Honest Answers

### Q1. *"Why is your pooled 20-day net excess `p=0.16` instead of `p < 0.05`?"*
**Honest Answer:**
> *"Because real liquid large-cap equities (`60` US & HKEX stocks across 5 very different market regimes from 2022–2026) have high variance, and our `Alpha-Risk-Overlay v2` deliberately abstains on `69.9%` of setups (`Eff N = 188.74` after clustering across 81 cutoffs). With realistic `15/40 bps` round-trip frictions and `B=10,000` moving-block bootstrap, `+0.71%` per-trade net excess lands at `L1 p=0.1585 / L2 p=0.1560`. We refuse to p-hack or drop tough years like `2023` to manufacture `p < 0.05`. That's exactly why we publish `p=0.16` prominently, position MarketPulse as research and risk-governance tooling rather than guaranteed alpha, and built the tamper-evident Track 2 SHA-256 prospective ledger requiring `>= 30` effective settled `20d` cohorts before anyone should treat live performance as statistically signed off."*

### Q2. *"Is this regulated under Hong Kong SFC Type 4 (Advising on Securities)?"*
**Honest Answer:**
> *"No — MarketPulse is intentionally scoped and framed strictly outside SFC Type 4 regulated activity. It is open-source **research synthesis, numerical verification, and risk-workflow engineering software** (MIT license), not a licensed adviser, not personalised buy/sell recommendations, not trade execution, and not discretionary portfolio management (Type 9). For enterprise pilots, we deploy internal analyst productivity, document QA, and model-risk audit infrastructure inside the client's own environment — licensed investment judgment always stays 100% with the client's own SFC-licensed staff."*

### Q3. *"Why did adding raw SEC `8-K` / `10-Q` excerpts to RAG actually hurt returns by `-1.04%` to `-1.25%`?"*
**Honest Answer:**
> *"In our Wave 5C controlled causal ablation across `60/60` matched US post-earnings cells (identical model, prices, technicals, macro, and structured XBRL — only toggling raw `8-K` Item `2.02` / `10-Q` prose ON vs OFF), raw prose cut `20d` intent-to-treat net excess by **`-1.04%`** on Calibrated Quorum (`95% CI [-2.00%, -0.15%]`, `Δ L/S -14.03%`) and **`-1.25%`** on Full-Desk Baseline (`95% CI [-2.63%, -0.16%]`, `Δ L/S -11.00%`). The mechanism was clear: corporate earnings press releases are written in upbeat, promotional language describing a quarter that is already priced into the stock by `T+1` open. Injecting that prose inflated `BUY` calls across every single specialist (`Supply Chain 28 → 39`, `Value 15 → 24`, `Risk 15 → 21`). That's why production defaults to `include_filing_excerpts=False` — structured XBRL + technicals + macro for quantitative synthesis, reserving prose strictly for optional human-facing context."*

### Q4. *"How do you prevent data leakage on our internal documents, holdings, or memos?"*
**Honest Answer:**
> *"Three concrete architectural layers: first, **air-gapped local inference** via Ollama (verified live on `qwen3.5:9b` at `$0.00` marginal API cost with `DISABLE_DEEPSEEK=1`), so zero prompts or files ever leave your workstation or private VPC; second, **strict temporal and tenant isolation** — hybrid BM25+/ChromaDB retrieval enforces `published <= as_of_date` (`6/6` adversarial PIT probes passing), and SQLite WAL / PostgreSQL repositories scope records by user/tenant; third, **zero third-party lock-in or hidden telemetry** — local workspace backups exclude BYO API keys, and every run can be cryptographically audited locally via our SHA-256 hash chain."*

### Q5. *"Why shouldn't our analysts just use ChatGPT Plus or Claude Pro?"*
**Honest Answer:**
> *"ChatGPT Plus and Claude Pro are great general copilots, but they fail four specific production requirements for serious financial teams: (1) **Unverified numbers** — general chat will confidently misquote a price, margin, or 52-week high, whereas MarketPulse enforces deterministic post-generation Numerical Fact Validator v5 (`39 → 0` hard flags across `5,580` docs / `38,387` verified claims, `0` real price hallucinations); (2) **Memorization & lookahead blind spots** — generic chat can't run anonymized `--anonymize` blinding audits (which actually caught memorization bias in our own `Calibrated Quorum` at `p=0.0192` while `Alpha-Risk-Overlay v2` passed at `p=1.0000`); (3) **HKEX market mechanics** — generic chat doesn't enforce Official HKEX Rule 501 spread-table ticks, board-lot sizing (`100/200/400` sh), or `40 bps` stamp-duty friction; and (4) **Air-gapped privacy & SHA-256 auditability** — consumer chat sends internal text to third-party servers with no tamper-evident hash chain."*

### Q6. *"What's the realistic cost and latency per run?"*
**Honest Answer:**
> *"In **local Ollama mode (`qwen3.5:9b`)**, marginal API cost is **`$0.00/board`** — live-verified across all 6 US & HKEX flagships (`MSFT`, `LLY`, `0700.HK`, `NVDA`, `9988.HK`, `1299.HK`) in **`40–80 seconds`** per full 4-desk + Stage-2 Dossier board (`37/37` verified claims, `89.0%` mean audited evidence), while pre-warmed live market-data endpoints respond in **`7–12ms`**. With **BYO cloud LLM keys** (such as Gemini or OpenRouter), typical per-board token spend is pennies per run depending on model tier (our archived v1 benchmarks averaged `~17k–23k` tokens, or `$0.003–$0.013`/run on economy models), and batch endpoints support `dry_run: true` for zero-cost pipeline testing. On-prem hardware costs depend only on whether you run an existing workstation GPU or a dedicated VPC GPU node."*
