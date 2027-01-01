# MarketPulse `v2.0.0` — Audited 60-Stock, 5-Year US & HKEX Multi-Agent Research Desk

> **Release Tag:** `v2.0.0` · **Branch / PR:** `charliewwww/marketpulse-v2-refinement` (PR #3) · **License:** MIT  
> **Ground-Truth Artifacts:** [`evals/grand_60_ticker_5year_master_report.md`](../evals/grand_60_ticker_5year_master_report.md) · [`evals/prospective_ledger/PROSPECTIVE_REPORT.md`](../evals/prospective_ledger/PROSPECTIVE_REPORT.md) · [`README.md`](../README.md)

---

## Release Highlights

- **Audited 60-Stock, 5-Year Full-Market-Cycle Evaluation (`2022–2026`):** `1,538` real `gemini-helium-medium` evaluations across `6` completely disjoint 10-stock universes (`30` US + `30` HKEX, `0` ticker overlap) spanning the `2022` global crash, `2023` rate-shock bear, `2024` AI bull, `2025` tariff volatility, and `2026` rotation (`N=840` canonical unblinded across `81` cutoffs, `296` `5d` / `264` `20d` anonymized blinding pairs, `306` controlled ablation cells, `16` Track 2 prospective calls).
- **Role-Separated `Alpha-Risk-Overlay v2` Production Default:** Sole policy positive across **all `5/5` calendar years** (`+33.24%` `20d` L/S, `+0.71` Sharpe vs `Single-LLM +14.66%`) with **zero blinding memorization bias** across `264` matched `20d` pairs (`50.0%` unblinded vs `51.9%` blinded, `p=1.0000`) while `Calibrated Quorum` was flagged for memorization risk (`p=0.0192`).
- **Deterministic Numerical Fact Validator v5:** Eliminated **`39 → 0` hard flags across `5,580` corpus documents** (`+1,352` recovered claims → **`38,387` verified claims**; `178/178` validator tests; **`0` verified real price hallucinations** across all 6 universes).
- **Production Concurrency & `10,023` CI Tests Passing:** Hardened for `12` concurrent live pipeline runs on file-backed SQLite WAL + serialized write transactions + ChromaDB locks + RFC 8259 finite JSON (`allow_nan=False`), verified across **`10,023` automated CI tests** (`716` Core | `847` API | `8,460` UI across `396` Vitest suites) and **15-Layer Hygiene & Security CI Fortress**.
- **Public Bilingual `/showcase`, Commercial `/plans` & Viral Proof Sharing:** Guest-accessible museum-editorial `/showcase` with `EN | 繁中` executive toggle, `Print Brief`, and 2-line clipboard `Share`; 1-click `1200×630` Retina `PNG card` download and `Copy proof` on `<BacktestProofStrip />`; refreshed `/plans` with 3 deployment paths (Local `$0` Ollama / Retail Desk / HK On-Prem Enterprise Pilot); native `opengraph-image.tsx`, `twitter-image.tsx`, `robots.ts`, `sitemap.ts`, and `1280×640` `docs/screenshots/github-social-preview.png`.
- **Zero-Cost Local Ollama Mode (`$0.00/board`):** Verified live across 6 US & HKEX flagships (`MSFT`, `LLY`, `0700.HK`, `NVDA`, `9988.HK`, `1299.HK`) on `qwen3.5:9b` (`37/37` verified claims, `89.0%` mean audited evidence, `40–80s` per board, zero cloud data egress).

---

## Audited 5-Year Track Record (`2022–2026`, `20d` Horizon, `N=840`)

All evaluations enforce `temperature=0.0`, `use_lessons=False`, `next_open` execution (`T+1` open → `T+21` open), explicit `15 bps` US / `40 bps` HKEX round-trip frictions (`1x`) & `30/80 bps` (`2x`), and `B=10,000` moving-block bootstrap (`L=2`, `seed=42`).

| Arm / Policy | Active Cov (`NO_EDGE`) | Dir. Hit Rate | Net Excess (`1x` / `2x`) | Rank IC | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD | Pos. Years | 1x LOTO | 264-Pair Blinding |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **`Alpha-Risk-Overlay v2`** *(Default)* | `30.1%` (`69.9%`) | `52.2%` (`132/253`) | **`+0.71%` / `+0.45%`** | **`+0.0537`** | `+42.55%` (`+0.97`) | **`+33.24%` (`+0.71`)** | `13.63%` | **`5 / 5`** | **`PASS` (`+0.20%`)** | **`PASS`** (`50.0%` vs `51.9%`, `p=1.0000`) |
| `Calibrated Quorum` | `39.5%` (`30.1%`) | `53.6%` (`178/332`) | `+0.28%` / `+0.03%` | `+0.0203` | `+53.75%` (`+1.13`) | `+27.64%` (`+0.56`) | `10.30%` | `4 / 5` | `FAIL` (`-0.06%`) | **`FLAGGED`** (`46.6%` vs `39.8%`, `p=0.0192`) |
| `Full-Desk Baseline` | `67.7%` (`0.2%`) | `52.2%` (`297/569`) | `+0.23%` / `-0.04%` | `+0.0395` | `+53.08%` (`+0.92`) | `+12.78%` (`+0.26`) | `21.19%` | `3 / 5` | `FAIL` (`-0.03%`) | `PASS` (`43.5%` vs `40.5%`, `p=0.3020`) |
| `Single-LLM` *(Monolithic)* | `59.5%` (`2.1%`) | `52.2%` (`261/500`) | `+0.31%` / `+0.03%` | `+0.0369` | `+59.08%` (`+1.07`) | `+14.66%` (`+0.30`) | `19.19%` | `3 / 5` | `PASS` (`+0.09%`) | `PASS` (`43.8%` vs `41.0%`, `p=0.2810`) |
| `Equal-Weight B&H` (`SPY`/`2800.HK`) | `100.0%` | — | `0.00%` | — | `+94.56%` (`+1.00`) | — | `21.07%` | — | — | Benchmark |

- **5/5 Calendar-Year Consistency (`Alpha-Risk-Overlay v2` `20d` L/S):** `2022` Crash **`+3.57%`** (`+0.79` Sh) · `2023` Bear **`+0.51%`** (`+0.18` Sh — sole positive L/S arm) · `2024` AI Bull **`+10.36%`** (`+1.33` Sh) · `2025` Tariff Vol **`+10.69%`** (`+1.90` Sh) · `2026` Rotation **`+4.78%`** (`+0.39` Sh). Across `266` High-VIX (`>= 20`) crisis cells, `Alpha-Risk-Overlay v2` was the sole positive L/S arm (`+0.12%` L/S, `92.9%` abstention vs `Single-LLM -8.09%`).
- **Pure Pre-Registered Locked-In Holdout (`N=440`, `40` Unseen Stocks, Zero Tuning):** `Alpha-Risk-Overlay v2` delivered `+1.35%` (`1x`) / `+1.10%` (`2x`) Net Excess, `+26.46%` L/S (`+0.74` Sh, `4.28%` Max DD), passing `1x` LOTO (`+0.20%`).

---

## 3 Controlled Causal Ablations Shipped in `v2.0.0`

1. **Wave 5C — SEC `8-K`/`10-Q` Management Prose ON vs OFF (`60/60` Matched US Pairs):** Injecting raw earnings release prose causally reduced `20d` ITT net excess by **`-1.04%`** on `Calibrated Quorum` (`95% CI [-2.00%, -0.15%]`, `Δ L/S -14.03%`) and **`-1.25%`** on `Full-Desk Baseline` (`[-2.63%, -0.16%]`, `Δ L/S -11.00%`) by inflating `BUY` over-trading on priced-in prose. Production now defaults to `include_filing_excerpts=False` ([full report](../evals/wave5_sec_excerpts_causal_ablation_report.md)).
2. **Wave 3 & Wave 4 — Chief-Strategist LLM (`180` Cells) & Role-Separated CRO Overlay:** Deterministic role-separated overlay governance matched/beat a 5th Chief-LLM aggregator at `$0` extra inference cost, eliminated v1's `0/133` `20d` Risk-Analyst short bias (`0% → 63.8%` `BUY` share on Track 1F), and flipped `Value Analyst` into Track 1F's #1 standalone specialist ([Chief-LLM report](../evals/wave3_chief_llm_ablation_report.md)).
3. **Wave 9C — 2-Round Devil's-Advocate IC Debate (`66` Active Track 1J `20d` Cells):** Round-2 vetoes (`31 APPROVE / 35 VETO`) lifted hit rates `+7.1%` to `+11.5%` and cut Max DD **`-40%` to `-77%`**, but truncated `RSI > 70` breakout convexity (`0992.HK +124.22%`), dropping Overlay L/S from `+9.80%` to `+0.79%` (Veto Value Added `-5.33%`). Production retains 1-Round `Alpha-Risk-Overlay v2` ([debate report](../evals/wave9_debate_causal_ablation_report.md)).

---

## Production Engineering, Concurrency & Calibration Upgrades

- **12-Run Concurrency Hardening (Wave 9A):** Serialized SQLite WAL write transactions, explicit ChromaDB locks, loop-safe `asyncio.shield` pre-warmed caches (`7–12ms` warm), RFC 8259 finite JSON (`allow_nan=False`), and fail-fast LLM health preflight.
- **Numerical Fact Validator v5 (Wave 9B):** `39 → 0` hard flags across `5,580` corpus docs (`38,387` verified claims, `0` real price hallucinations across all 6 universes, `178/178` validator tests).
- **1-Parameter Platt OOS Calibration (`τ=8.0`):** Cut `Alpha-Risk-Overlay 20d` ECE by **90% in 2023** (`0.3464 → 0.0359`), **82% in 2022** (`0.2690 → 0.0497`), and **76% on Track 1J** (`0.1304 → 0.0317`); kept equal-weight/vol-scaled sizing (no Kelly).
- **Tamper-Evident Track 2 SHA-256 Ledger & Live Proof API:** `GET /api/v1/performance/backtest-proof` serves compact finite JSON paired with live read-only SHA-256 verification (`ok=true`, head `52d4a4b7156e...`, `16` sealed Week 1 calls).
- **Full-Stack Verification (`10,023` Automated CI Tests):** `716` Core (`tests/`) + `847` API (`backend/tests/`) + `8,460` UI (`396` Vitest suites) + `35,473 / 35,473` independent Wave 9D mathematical recomputation checks (`0` mismatches).

---

## Public Showcase, Packaging & Distribution Assets

- **Live Web Surfaces:** Guest-accessible `/showcase` (`EN | 繁中`, `Print Brief`, `Share`), `<BacktestProofStrip />` with `locale="zh"` + `Copy proof` + `1200×630` Retina `PNG card` download, commercial `/plans` (Local `$0` / Busy Investor Desk / HK On-Prem Enterprise Pilot + ChatGPT comparison), SEO metadata (`opengraph-image.tsx`, `twitter-image.tsx`, `robots.ts`, `sitemap.ts`).
- **GTM & Enterprise Documentation:** [`docs/executive-one-pager.html`](executive-one-pager.html) (printable `EN | 繁中` A4/Letter brief), [`docs/B2B_CAPABILITY_BRIEF.md`](B2B_CAPABILITY_BRIEF.md), [`docs/DEMO_WALKTHROUGH_SCRIPT.md`](DEMO_WALKTHROUGH_SCRIPT.md), [`docs/MARKETING_LAUNCH_KIT.md`](MARKETING_LAUNCH_KIT.md), [`docs/CHANGELOG_ARCHIVE.md`](CHANGELOG_ARCHIVE.md), and `6` verified screenshots in `docs/screenshots/`.

---

## Quick Start (`60` Seconds, Zero API Keys)

```bash
python scripts/seed_demo.py --db-url sqlite+aiosqlite:///./dev.db
cd backend && python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
cd frontend && npm install && npm run dev -- --hostname 127.0.0.1 --port 3000
```

Or `docker compose up --build` · Verify the SHA-256 ledger anytime via `python -m evals.prospective_ledger verify-integrity --json`.

---

## Honest Caveats & HK SFC Type 4 Research Scope

1. **Statistical Significance:** Pooled `20d` `Alpha-Risk-Overlay` net excess (`+0.71%` 1x) sits at **`L1 p=0.1585 / L2 p=0.1560` (`p=0.16`)** — **not** statistically significant at `p < 0.05`.
2. **`5d` Horizon Is Noise:** Every LLM arm loses money on `5d` after `15/40 bps` frictions (`-0.21%` to `-0.50%` net excess). Do not trade `5d` directional calls.
3. **HKEX Friction & Concentration:** Dropping top contributor `0992.HK` keeps Grand `1x` LOTO positive (`+0.20%`) but slips `2x` LOTO to `-0.05%` and flips pooled HKEX (`420` cells) from `+0.94%` to `-0.26%`.
4. **Cash Drag & Pending Prospective Settlement:** `69.9%` abstention trails passive B&H raw return (`+42.55%` vs `+94.56%` L/O, comparable Sharpe `+0.97` vs `+1.00`, lower DD `13.63%` vs `21.07%`). Track 2 Week 1 SHA-256 ledger (`#52d4a4b7156e`) has **`0/16` settled calls** pending maturity (`>= 30` effective settled `20d` cohorts required for live sign-off).
5. **Regulatory Boundary:** MarketPulse is open-source **research synthesis, numerical verification, and risk-workflow engineering software** — NOT regulated securities advice under Hong Kong **SFC Type 4 (Advising on Securities)** or Type 9 asset management, NOT stock tips, and NOT guaranteed alpha.
