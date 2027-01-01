# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T04:35:42+00:00` · `git_sha=6882f00c903a` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=5000` (`block_L=2`, `seed=42`)

> Universe (8): `0700.HK, 1299.HK, 3690.HK, 9988.HK, LLY, MSFT, NVDA, TSLA` · Cutoffs (10): `2026-03-06, 2026-04-03, 2026-05-01, 2026-05-29, 2026-06-26, 2026-07-24, 2026-08-21, 2026-09-18, 2026-10-16, 2026-11-13`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 80 | 80 | 0 | 0 | 18.8% | 80.0% | 41.44 | 42.2% (27/64) | 35.0% | 51.2% | -9.1% | [30.9%, 54.4%] | 0.260 | 0.382 | -1.56% |
| Single-LLM (Track 1B Unblinded) | 80 | 80 | 0 | 0 | 32.5% | 37.5% | 36.15 | 40.0% (12/30) | 27.5% | 51.2% | -11.2% | [24.6%, 57.7%] | 0.362 | 0.362 | -1.70% |
| Always-Bullish Baseline | 80 | 80 | 0 | 0 | 0.0% | 100.0% | 47.06 | 51.2% (41/80) | 51.2% | 51.2% | +0.0% | [40.5%, 61.9%] | 0.911 | 1.000 | +0.35% |
| Prior-1W Momentum Baseline | 80 | 80 | 0 | 0 | 0.0% | 100.0% | 47.06 | 45.0% (36/80) | 45.0% | 51.2% | -6.2% | [34.6%, 55.9%] | 0.434 | 0.266 | -1.40% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 80 | 80 | 0 | 0 | 57.5% | 7.5% | 24.61 | 33.3% (2/6) | 15.0% | 51.2% | -17.9% | [9.7%, 70.0%] | 0.688 | 0.688 | -0.07% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -6.2% | [-39.0%, +24.2%] | 0.6537 | 0.7506 | 10 (64) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -6.2% | [-38.3%, +23.9%] | 0.6615 | 0.7670 | 10 (64) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -1.56% | [-2.74%, -0.42%] | 0.9980 | 0.0044 | 10 (64) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -1.56% | [-2.87%, -0.62%] | 1.0000 | 0.0004 | 10 (64) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -10.0% | [-56.5%, +36.0%] | 0.6809 | 0.7367 | 10 (30) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -10.0% | [-62.5%, +32.3%] | 0.7375 | 0.6047 | 10 (30) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -1.70% | [-3.77%, +0.44%] | 0.9338 | 0.1328 | 10 (30) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -1.70% | [-4.28%, -0.10%] | 0.9792 | 0.0420 | 10 (30) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (80) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (80) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | +0.35% | [-0.50%, +1.26%] | 0.2348 | 0.4695 | 10 (80) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | +0.35% | [-0.29%, +1.33%] | 0.1940 | 0.3879 | 10 (80) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | -6.2% | [-27.5%, +13.8%] | 0.7379 | 0.6123 | 10 (80) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | -6.2% | [-26.2%, +13.8%] | 0.7463 | 0.5703 | 10 (80) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | -1.40% | [-2.51%, -0.51%] | 1.0000 | 0.0004 | 10 (80) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | -1.40% | [-2.91%, -0.43%] | 1.0000 | 0.0004 | 10 (80) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | -16.7% | [-60.0%, +0.0%] | 1.0000 | 0.6339 | 4 (6) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | -16.7% | [-33.3%, +0.0%] | 1.0000 | 0.9054 | 4 (6) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -0.07% | [-1.52%, +1.06%] | 0.5865 | 0.8274 | 4 (6) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | -0.07% | [-0.77%, +0.63%] | 0.5525 | 0.8954 | 4 (6) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 80 | -0.0913 | 0.4203 | 10 | -0.1191 | 0.3724 | -0.320 | 30.0% |
| Single-LLM (Track 1B Unblinded) | 80 | -0.1001 | 0.3772 | 10 | -0.0903 | 0.4339 | -0.208 | 40.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 80 | -0.2537 | 0.0232 | 10 | -0.1857 | 0.2356 | -0.788 | 20.0% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 34 | -0.0535 | 0.7638 | 6 | -0.2143 | 0.3909 | -0.548 | 33.3% |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 80 | 0.2563 | 0.2498 | -0.0258 | 0.0398 | 0.39 / 0.75 (4) | 0.48 / 0.50 (76) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 80 | 0.2600 | 0.2498 | -0.0407 | 0.0374 | 0.38 / 0.60 (5) | 0.48 / 0.51 (75) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 34 | 0.2547 | 0.2465 | -0.0331 | 0.0661 | 0.39 / 0.50 (2) | 0.50 / 0.56 (32) | n/a (0) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 30.0% / -2.80% (10) | 40.0% / -1.74% (25) | 50.0% / -1.04% (30) | +0.115 | +0.099 | True |
| Single-LLM (Track 1B Unblinded) | 41.0% / -1.96% (39) | 38.5% / -1.90% (13) | 50.0% / +1.47% (2) | -0.005 | +0.082 | False |
| Always-Bullish Baseline | n/a (0) | 51.2% / +0.35% (80) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 45.0% / -1.40% (80) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 35.7% / n/a (28) | 40.0% / +0.51% (5) | 0.0% / -2.95% (1) | -0.028 | -0.393 | False |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 10 | -1.45% | -1.423 | 1.64% | 10 | 20.0 bps | -1.82% | -0.311 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 10 | -10.50% | -1.114 | 14.74% | 64 | 26.7 bps | -10.88% | -0.717 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 10 | +0.38% | +0.096 | 7.33% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 10 | -0.47% | -1.754 | 0.47% | 5 | 25.0 bps | -0.85% | -0.167 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 10 | -6.50% | -0.942 | 10.69% | 30 | 30.8 bps | -6.88% | -0.555 |
| Always-Bullish Baseline | Long-Only (L/O) | 10 | +3.61% | +0.427 | 8.07% | 80 | 27.5 bps | +3.23% | +0.843 |
| Always-Bullish Baseline | Long/Short (L/S) | 10 | +3.61% | +0.427 | 8.07% | 80 | 27.5 bps | +3.23% | +0.843 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 10 | -3.11% | -1.115 | 5.50% | 33 | 24.9 bps | -3.48% | -0.770 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 10 | -13.19% | -1.985 | 15.49% | 80 | 27.5 bps | -13.56% | -1.157 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 10 | -0.30% | -1.687 | 0.30% | 3 | 31.7 bps | -0.67% | -0.140 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 10 | -0.93% | -2.223 | 0.93% | 6 | 31.7 bps | -1.31% | -0.231 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 80 | 47 | 42.5% | 38.3% | +4.3% | 4/2 (p=0.6875) | [-8.8%, +17.3%] | +0.00% [+0.00%, +0.00%] | 47.5% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 80 | 65 | 43.1% | 49.2% | -6.2% | 25/29 (p=0.6835) | [-37.7%, +23.8%] | -2.06% [-4.28%, +0.21%] | 12.5% | 84.4% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 80 | 65 | 43.1% | 43.1% | +0.0% | 10/10 (p=1.0000) | [-10.2%, +10.9%] | +0.01% [-1.01%, +0.89%] | 55.0% | 31.2% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 80 | 54 | 40.7% | 50.0% | -9.3% | 17/22 (p=0.5224) | [-34.4%, +21.3%] | -2.52% [-6.76%, +1.86%] | 6.2% | 83.3% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 80 | 54 | 40.7% | 38.9% | +1.8% | 8/7 (p=1.0000) | [-11.9%, +18.4%] | -0.21% [-1.67%, +1.09%] | 26.2% | 30.0% | — |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 41.2% | 40.0% | 75 (40) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 91.2% | 3.8% | 8 (3) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 41.2% | 40.0% | 75 (40) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 80 | 0 | 8.8% | 26 | 50.0% | -0.42% | 93.8% | 0 |
| Risk Analyst | 80 | 0 | 5.0% | 50 | 48.0% | -1.58% | 81.2% | 0 |
| Supply Chain Analyst | 80 | 0 | 16.2% | 27 | 37.0% | -1.63% | 86.2% | 0 |
| Value Analyst | 80 | 0 | 55.0% | 29 | 48.3% | -0.74% | 51.2% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 80 | 0 | 8.8% | 26 | 50.0% | -0.42% | 93.8% | 0 |
| Risk Analyst | 80 | 0 | 5.0% | 50 | 48.0% | -1.58% | 81.2% | 0 |
| Supply Chain Analyst | 80 | 0 | 16.2% | 27 | 37.0% | -1.63% | 86.2% | 0 |
| Value Analyst | 80 | 0 | 55.0% | 29 | 48.3% | -0.74% | 51.2% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 34 | 41.2% | -1.39% | -9.37% | -1.61% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 30 | 43.3% | -1.76% | -11.92% | -1.31% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 11 | 45.5% | -0.84% | -2.10% | +0.36% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 19 | 36.8% | -2.20% | -10.99% | -1.31% |
| Always-Bullish Baseline | US | 15 bps | 40 | 52.5% | +0.34% | +6.62% | +6.62% |
| Always-Bullish Baseline | HK | 40 bps | 40 | 50.0% | +0.35% | +0.27% | +0.27% |
| Prior-1W Momentum Baseline | US | 15 bps | 40 | 47.5% | -1.91% | -17.68% | -5.37% |
| Prior-1W Momentum Baseline | HK | 40 bps | 40 | 42.5% | -0.89% | -9.09% | -0.99% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 2 | 100.0% | +4.61% | +1.56% | +0.73% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 4 | 0.0% | -2.41% | -3.38% | -1.31% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 64 | 42.2% | -1.56% | [-2.74%, -0.42%] | -0.0913 | -0.320 | 0.2563 / -0.026 | -1.45% (-1.42) | -10.50% (-1.11) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 72 | 50.0% | +0.01% | [-1.59%, +2.21%] | -0.0090 | +0.075 | 0.2594 / -0.043 | -2.46% (-0.37) | +0.01% (+0.07) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 30 | 40.0% | -1.70% | [-3.77%, +0.44%] | -0.1001 | -0.208 | 0.2600 / -0.041 | -0.47% (-1.75) | -6.50% (-0.94) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 63 | 50.8% | -0.26% | [-1.77%, +1.31%] | -0.0510 | +0.017 | 0.2630 / -0.058 | +1.82% (+0.37) | -0.78% (-0.03) |
| Always-Bullish Baseline | 5d Short | 80 | 51.2% | +0.35% | [-0.50%, +1.26%] | n/a | n/a | n/a | +3.61% (+0.43) | +3.61% (+0.43) |
| Always-Bullish Baseline | 20d Medium | 80 | 46.2% | -0.51% | [-1.73%, +0.72%] | n/a | n/a | n/a | -4.31% (-0.20) | -4.31% (-0.20) |
| Prior-1W Momentum Baseline | 5d Short | 80 | 45.0% | -1.40% | [-2.51%, -0.51%] | -0.2537 | -0.788 | n/a | -3.11% (-1.11) | -13.19% (-1.99) |
| Prior-1W Momentum Baseline | 20d Medium | 80 | 47.5% | -0.50% | [-2.06%, +0.92%] | -0.0519 | -0.282 | n/a | -2.09% (-0.52) | -5.23% (-0.37) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 6 | 33.3% | -0.07% | [-1.52%, +1.06%] | -0.0535 | -0.548 | 0.2547 / -0.033 | -0.30% (-1.69) | -0.93% (-2.22) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 20 | 40.0% | -3.31% | [-7.62%, -0.26%] | -0.3067 | -1.023 | 0.2830 / -0.167 | -1.92% (-0.70) | -8.92% (-1.16) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum Gating)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 18.8% | 80.0% | 64 | 42.2% | -1.56% | -1.83% | -1.45% (-1.42) | -10.50% (-1.11) | 14.74% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 57.5% | 7.5% | 6 | 33.3% | -0.07% | -0.39% | -0.30% (-1.69) | -0.93% (-2.22) | 0.93% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 16 | 10 | 10.0% | -2.22% | -2.50% | -0.23% | -4.49% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 64 | 54 | 48.1% | -1.44% | -1.70% | -1.22% | -6.30% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 80 | 64 | 42.2% | -1.56% | -1.83% | -1.45% | -10.50% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 16 | 5 | 20.0% | -1.04% | -1.34% | +0.00% | -1.68% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 64 | 25 | 44.0% | -1.84% | -2.15% | -0.47% | -4.91% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 80 | 30 | 40.0% | -1.70% | -2.01% | -0.47% | -6.50% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 16 | 16 | 75.0% | -0.12% | -0.40% | +3.41% | +3.41% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 64 | 64 | 45.3% | +0.46% | +0.19% | +0.19% | +0.19% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 80 | 80 | 51.2% | +0.35% | +0.07% | +3.61% | +3.61% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 16 | 16 | 50.0% | +0.09% | -0.18% | +2.03% | -0.16% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 64 | 64 | 43.8% | -1.77% | -2.05% | -5.04% | -13.04% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 80 | 80 | 45.0% | -1.40% | -1.67% | -3.11% | -13.19% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 16 | 3 | 33.3% | +0.63% | +0.31% | +0.00% | -0.64% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 64 | 3 | 33.3% | -0.77% | -1.08% | -0.30% | -0.30% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 80 | 6 | 33.3% | -0.07% | -0.39% | -0.30% | -0.93% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 64/80 | 80.0% | 42.2% | -1.56% | -1.45% (-1.42) | -10.50% (-1.11) | -12.42% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 55/80 | 68.8% | 45.5% | -1.36% | -0.53% (-0.52) | -7.23% (-0.95) | -9.05% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 30/80 | 37.5% | 50.0% | -1.04% | -0.34% (-1.99) | -2.34% (-0.39) | -3.44% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 30/80 | 37.5% | 40.0% | -1.70% | -0.47% (-1.75) | -6.50% (-0.94) | -7.59% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 15/80 | 18.8% | 40.0% | -1.45% | -0.43% (-1.55) | -4.01% (-1.49) | -4.52% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 2/80 | 2.5% | 50.0% | +1.47% | +0.00% (n/a) | -0.17% (-1.14) | -0.24% |
| Always-Bullish Baseline | `conv >= 2` | 80/80 | 100.0% | 51.2% | +0.35% | +3.61% (+0.43) | +3.61% (+0.43) | +0.80% |
| Always-Bullish Baseline | `conv >= 3` | 80/80 | 100.0% | 51.2% | +0.35% | +3.61% (+0.43) | +3.61% (+0.43) | +0.80% |
| Always-Bullish Baseline | `conv >= 4` | 0/80 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 80/80 | 100.0% | 45.0% | -1.40% | -3.11% (-1.11) | -13.19% (-1.99) | -15.58% |
| Prior-1W Momentum Baseline | `conv >= 3` | 80/80 | 100.0% | 45.0% | -1.40% | -3.11% (-1.11) | -13.19% (-1.99) | -15.58% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/80 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 6/80 | 7.5% | 33.3% | -0.07% | -0.30% (-1.69) | -0.93% (-2.22) | -1.17% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 6/80 | 7.5% | 33.3% | -0.07% | -0.30% (-1.69) | -0.93% (-2.22) | -1.17% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 1/80 | 1.2% | 0.0% | -2.95% | -0.49% (-1.14) | -0.49% (-1.14) | -0.54% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -1.05% | -1.29% | -1.20% (-1.14) | -8.55% (-0.89) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -1.31% | -1.56% | -1.45% (-1.42) | -10.50% (-1.11) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.58% | -1.83% | -1.69% (-1.72) | -12.42% (-1.34) | -1.92% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -1.41% | -1.40% | -0.32% (-1.58) | -5.41% (-0.77) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -1.71% | -1.70% | -0.47% (-1.75) | -6.50% (-0.94) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.02% | -2.01% | -0.63% (-1.83) | -7.59% (-1.11) | -1.08% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.68% | +0.62% | +6.49% (+0.71) | +6.49% (+0.71) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.41% | +0.35% | +3.61% (+0.43) | +3.61% (+0.43) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | +0.13% | +0.07% | +0.80% (+0.14) | +0.80% (+0.14) | -2.81% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | -1.10% | -1.12% | -2.11% (-0.75) | -10.73% (-1.59) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | -1.38% | -1.40% | -3.11% (-1.11) | -13.19% (-1.99) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -1.65% | -1.67% | -4.10% (-1.47) | -15.58% (-2.38) | -2.39% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -0.93% | +0.25% | -0.18% (-1.58) | -0.69% (-1.91) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -1.24% | -0.07% | -0.30% (-1.69) | -0.93% (-2.22) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.56% | -0.39% | -0.41% (-1.71) | -1.17% (-2.42) | -0.24% |
