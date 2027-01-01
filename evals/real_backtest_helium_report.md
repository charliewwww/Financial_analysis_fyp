# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T03:03:30+00:00` · `git_sha=b8897864fee5` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=5000` (`block_L=2`, `seed=42`)

> Universe (8): `0700.HK, 1299.HK, 3690.HK, 9988.HK, LLY, MSFT, NVDA, TSLA` · Cutoffs (10): `2026-03-06, 2026-04-03, 2026-05-01, 2026-05-29, 2026-06-26, 2026-07-24, 2026-08-21, 2026-09-18, 2026-10-16, 2026-11-13`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 80 | 80 | 0 | 0 | 1.2% | 96.2% | 46.73 | 40.3% (31/77) | 40.0% | 51.2% | -11.0% | [30.0%, 51.4%] | 0.110 | 0.087 | -1.62% |
| Single-LLM (Track 1B Unblinded) | 80 | 80 | 0 | 0 | 2.5% | 47.5% | 46.4 | 39.5% (15/38) | 35.0% | 51.2% | -11.8% | [25.6%, 55.3%] | 0.256 | 0.256 | -1.81% |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | 32 | 0 | 0 | 0.0% | 87.5% | 18.82 | 35.7% (10/28) | 34.4% | 46.9% | -11.2% | [20.7%, 54.2%] | 0.185 | 0.344 | -1.48% |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | 32 | 0 | 0 | 0.0% | 56.2% | 18.82 | 38.9% (7/18) | 37.5% | 46.9% | -8.0% | [20.3%, 61.4%] | 0.481 | 1.000 | -1.46% |
| Always-Bullish Baseline | 80 | 80 | 0 | 0 | 0.0% | 100.0% | 47.06 | 51.2% (41/80) | 51.2% | 51.2% | +0.0% | [40.5%, 61.9%] | 0.911 | 1.000 | +0.35% |
| Prior-1W Momentum Baseline | 80 | 80 | 0 | 0 | 0.0% | 100.0% | 47.06 | 45.0% (36/80) | 45.0% | 51.2% | -6.2% | [34.6%, 55.9%] | 0.434 | 0.266 | -1.40% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -10.4% | [-32.9%, +9.2%] | 0.8440 | 0.3735 | 10 (77) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -10.4% | [-29.1%, +9.2%] | 0.8372 | 0.3915 | 10 (77) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -1.62% | [-2.49%, -0.79%] | 1.0000 | 0.0004 | 10 (77) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -1.62% | [-2.67%, -0.70%] | 1.0000 | 0.0004 | 10 (77) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -10.5% | [-41.0%, +21.1%] | 0.7600 | 0.5911 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -10.5% | [-41.0%, +22.0%] | 0.7275 | 0.6659 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -1.81% | [-2.88%, -0.85%] | 1.0000 | 0.0004 | 10 (38) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -1.81% | [-3.41%, -0.87%] | 1.0000 | 0.0004 | 10 (38) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -10.7% | [-53.8%, +26.7%] | 0.7245 | 0.6267 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -10.7% | [-21.4%, +0.0%] | 1.0000 | 0.2304 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -1.48% | [-2.57%, -0.53%] | 1.0000 | 0.0004 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -1.48% | [-1.88%, -1.28%] | 1.0000 | 0.0004 | 4 (28) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-66.7%, +42.9%] | 0.5285 | 1.0000 | 4 (18) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [-27.3%, +42.9%] | 0.5601 | 1.0000 | 4 (18) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -1.46% | [-3.51%, -0.60%] | 1.0000 | 0.0004 | 4 (18) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -1.46% | [-2.26%, -1.36%] | 1.0000 | 0.0004 | 4 (18) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (80) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (80) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | +0.35% | [-0.50%, +1.26%] | 0.2348 | 0.4695 | 10 (80) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | +0.35% | [-0.29%, +1.33%] | 0.1940 | 0.3879 | 10 (80) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | -6.2% | [-27.5%, +13.8%] | 0.7379 | 0.6123 | 10 (80) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | -6.2% | [-26.2%, +13.8%] | 0.7463 | 0.5703 | 10 (80) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | -1.40% | [-2.51%, -0.51%] | 1.0000 | 0.0004 | 10 (80) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | -1.40% | [-2.91%, -0.43%] | 1.0000 | 0.0004 | 10 (80) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 80 | -0.0973 | 0.3906 | 10 | -0.1452 | 0.2031 | -0.715 | 20.0% |
| Single-LLM (Track 1B Unblinded) | 80 | -0.1639 | 0.1464 | 10 | -0.2457 | 0.3128 | -0.785 | 20.0% |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | -0.0110 | 0.9524 | 4 | -0.1607 | 0.2912 | -0.552 | 25.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | -0.1316 | 0.4729 | 4 | -0.2638 | 0.3395 | -0.777 | 25.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 80 | -0.2537 | 0.0232 | 10 | -0.1857 | 0.2356 | -0.788 | 20.0% |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 80 | 0.2582 | 0.2498 | -0.0334 | 0.0355 | 0.39 / 0.50 (2) | 0.48 / 0.51 (78) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 80 | 0.2612 | 0.2498 | -0.0455 | 0.0389 | 0.38 / 0.40 (5) | 0.48 / 0.52 (75) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | 0.2531 | 0.2490 | -0.0164 | 0.0157 | 0.38 / 0.50 (2) | 0.48 / 0.47 (30) | n/a (0) |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | 0.2647 | 0.2490 | -0.0630 | 0.0462 | 0.37 / 0.50 (6) | 0.49 / 0.46 (26) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 43.5% / -1.48% (23) | 41.2% / -1.85% (34) | 36.4% / -1.39% (22) | -0.037 | -0.021 | False |
| Single-LLM (Track 1B Unblinded) | 31.8% / -2.33% (66) | 60.0% / -0.44% (10) | 50.0% / -1.95% (2) | +0.197 | +0.150 | False |
| Full-Desk (Track 1A Blinded --anonymize) | 18.8% / -2.52% (16) | 37.5% / -1.99% (8) | 62.5% / +0.61% (8) | +0.363 | +0.285 | True |
| Single-LLM (Track 1A Blinded --anonymize) | 36.0% / -0.93% (25) | 33.3% / -3.39% (6) | 100.0% / +4.27% (1) | +0.078 | -0.017 | False |
| Always-Bullish Baseline | n/a (0) | 51.2% / +0.35% (80) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 45.0% / -1.40% (80) | n/a (0) | n/a | n/a | None |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 10 | -3.76% | -1.078 | 5.05% | 29 | 24.5 bps | -4.13% | -1.023 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 10 | -14.03% | -2.567 | 15.30% | 77 | 27.7 bps | -14.40% | -1.379 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 10 | +0.38% | +0.096 | 7.33% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 10 | -1.88% | -2.108 | 1.88% | 8 | 24.4 bps | -2.26% | -0.374 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 10 | -7.27% | -1.401 | 10.09% | 38 | 29.5 bps | -7.65% | -0.700 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -4.34% | -3.333 | 4.34% | 9 | 23.3 bps | +1.24% | +0.256 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -1.98% | -0.435 | 4.06% | 28 | 26.6 bps | +3.60% | +0.401 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -3.03% | -4.473 | 3.03% | 4 | 15.0 bps | +2.55% | +0.547 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -0.21% | -0.042 | 2.72% | 18 | 27.5 bps | +5.37% | +0.622 |
| Always-Bullish Baseline | Long-Only (L/O) | 10 | +3.61% | +0.427 | 8.07% | 80 | 27.5 bps | +3.23% | +0.843 |
| Always-Bullish Baseline | Long/Short (L/S) | 10 | +3.61% | +0.427 | 8.07% | 80 | 27.5 bps | +3.23% | +0.843 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 10 | -3.11% | -1.115 | 5.50% | 33 | 24.9 bps | -3.48% | -0.770 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 10 | -13.19% | -1.985 | 15.49% | 80 | 27.5 bps | -13.56% | -1.157 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 80 | 77 | 40.3% | 36.4% | +3.9% | 10/7 (p=0.6291) | [-5.1%, +15.1%] | +0.00% [+0.00%, +0.00%] | 50.0% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 80 | 79 | 40.5% | 51.9% | -11.4% | 20/29 (p=0.2529) | [-32.9%, +7.6%] | -1.91% [-3.71%, -0.33%] | 36.2% | 62.3% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 80 | 79 | 40.5% | 45.6% | -5.1% | 7/11 (p=0.4807) | [-12.5%, +2.6%] | -0.10% [-0.91%, +0.53%] | 75.0% | 22.1% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 80 | 78 | 35.9% | 51.3% | -15.4% | 21/33 (p=0.1337) | [-37.3%, +5.0%] | -2.09% [-4.43%, +0.10%] | 10.0% | 79.0% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 80 | 78 | 35.9% | 44.9% | -9.0% | 8/15 (p=0.2100) | [-19.7%, +2.5%] | +0.03% [-0.21%, +0.28%] | 42.5% | 10.5% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 32 | 32 | 34.4% | 37.5% | -3.1% | 1/2 (p=1.0000) | [-18.8%, +9.4%] | +0.00% [+0.00%, +0.00%] | 68.8% | 0.0% | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 32 | 32 | 37.5% | 34.4% | +3.1% | 2/1 (p=1.0000) | [-9.4%, +18.8%] | -0.16% [-2.00%, +1.73%] | 71.9% | 11.5% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 32 | 32 | 37.5% | 37.5% | +0.0% | 2/2 (p=1.0000) | [-12.5%, +12.5%] | +0.00% [+0.00%, +0.00%] | 81.2% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 23.8% | 73.8% | 171 (146) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 78.8% | 20.0% | 20 (18) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 59.4% | 40.6% | 16 (16) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 90.6% | 9.4% | 3 (3) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 80 | 0 | 0.0% | 68 | 42.6% | -0.97% | 88.8% | 0 |
| Risk Analyst | 80 | 0 | 0.0% | 46 | 39.1% | -2.27% | 53.8% | 0 |
| Supply Chain Analyst | 80 | 0 | 20.0% | 20 | 35.0% | -1.60% | 73.8% | 0 |
| Value Analyst | 80 | 0 | 47.5% | 0 | n/a | n/a | 55.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 32 | 0 | 0.0% | 30 | 53.3% | +0.24% | 90.6% | 0 |
| Risk Analyst | 32 | 0 | 0.0% | 28 | 53.6% | -0.31% | 68.8% | 0 |
| Supply Chain Analyst | 32 | 0 | 0.0% | 9 | 44.4% | -1.49% | 100.0% | 0 |
| Value Analyst | 32 | 0 | 0.0% | 3 | 33.3% | -1.28% | 93.8% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 38 | 36.8% | -1.94% | -16.92% | -5.17% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 39 | 43.6% | -1.30% | -11.71% | -2.54% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 16 | 37.5% | -1.48% | -6.40% | -1.43% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 22 | 40.9% | -2.05% | -8.46% | -2.35% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 15 | 20.0% | -2.63% | -8.90% | -7.75% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 13 | 53.8% | -0.15% | +5.12% | -0.84% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 9 | 22.2% | -3.32% | -6.46% | -5.99% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 9 | 55.6% | +0.40% | +6.18% | +0.00% |
| Always-Bullish Baseline | US | 15 bps | 40 | 52.5% | +0.34% | +6.62% | +6.62% |
| Always-Bullish Baseline | HK | 40 bps | 40 | 50.0% | +0.35% | +0.27% | +0.27% |
| Prior-1W Momentum Baseline | US | 15 bps | 40 | 47.5% | -1.91% | -17.68% | -5.37% |
| Prior-1W Momentum Baseline | HK | 40 bps | 40 | 42.5% | -0.89% | -9.09% | -0.99% |
