# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T05:07:54+00:00` · `git_sha=a2f5757730f1` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=5000` (`block_L=2`, `seed=42`)

> Universe (10): `0700.HK, 1211.HK, 1299.HK, 3690.HK, 9988.HK, AAPL, LLY, MSFT, NVDA, TSLA` · Cutoffs (10): `2024-01-19, 2024-02-23, 2024-03-28, 2024-05-03, 2024-06-07, 2024-07-12, 2024-08-16, 2024-09-20, 2024-10-25, 2024-11-29`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 22.0% | 76.0% | 46.09 | 42.1% (32/76) | 34.0% | 55.0% | -12.9% | [31.6%, 53.3%] | 0.207 | 0.007 | -0.16% |
| Single-LLM (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 22.0% | 33.0% | 45.32 | 48.5% (16/33) | 37.0% | 55.0% | -6.5% | [32.5%, 64.8%] | 1.000 | 0.296 | +0.07% |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | 32 | 0 | 0 | 25.0% | 71.9% | 15.95 | 34.8% (8/23) | 25.0% | 65.6% | -30.9% | [18.8%, 55.1%] | 0.210 | 0.004 | -1.11% |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | 32 | 0 | 0 | 50.0% | 28.1% | 12.23 | 22.2% (2/9) | 18.8% | 65.6% | -43.4% | [6.3%, 54.7%] | 0.180 | 0.000 | -3.29% |
| Always-Bullish Baseline | 100 | 100 | 0 | 0 | 0.0% | 100.0% | 52.63 | 55.0% (55/100) | 55.0% | 55.0% | +0.0% | [45.2%, 64.4%] | 0.368 | 1.000 | -0.14% |
| Prior-1W Momentum Baseline | 100 | 100 | 0 | 0 | 0.0% | 100.0% | 52.63 | 55.0% (55/100) | 55.0% | 55.0% | +0.0% | [45.2%, 64.4%] | 0.368 | 1.000 | +0.53% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 100 | 100 | 0 | 0 | 46.0% | 6.0% | 36.98 | 66.7% (4/6) | 28.0% | 55.0% | +11.7% | [30.0%, 90.3%] | 0.688 | 0.263 | +2.81% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 32 | 32 | 0 | 0 | 84.4% | 9.4% | 4.82 | 0.0% (0/3) | 3.1% | 65.6% | -65.6% | [0.0%, 56.1%] | 0.250 | n/a | -5.59% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -15.8% | [-41.3%, +12.5%] | 0.8832 | 0.2735 | 10 (76) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -15.8% | [-36.8%, +7.2%] | 0.8888 | 0.2843 | 10 (76) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.16% | [-1.49%, +1.01%] | 0.5811 | 0.8382 | 10 (76) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.16% | [-1.45%, +0.97%] | 0.6035 | 0.7934 | 10 (76) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -9.1% | [-33.3%, +21.4%] | 0.7702 | 0.5991 | 10 (33) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -9.1% | [-26.5%, +17.2%] | 0.7584 | 0.6459 | 10 (33) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | +0.07% | [-2.29%, +2.17%] | 0.4403 | 0.8806 | 10 (33) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | +0.07% | [-2.38%, +2.11%] | 0.4601 | 0.9202 | 10 (33) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -30.4% | [-36.4%, -23.8%] | 1.0000 | 0.0004 | 4 (23) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -30.4% | [-36.4%, -25.0%] | 1.0000 | 0.0004 | 4 (23) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -1.11% | [-2.11%, -0.00%] | 0.9810 | 0.0384 | 4 (23) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -1.11% | [-1.54%, -0.22%] | 1.0000 | 0.0004 | 4 (23) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -66.7% | [-100.0%, +0.0%] | 1.0000 | 0.1356 | 4 (9) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -66.7% | [-100.0%, +0.0%] | 1.0000 | 0.2136 | 4 (9) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -3.29% | [-5.40%, -0.64%] | 0.9790 | 0.0424 | 4 (9) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -3.29% | [-3.42%, -0.64%] | 1.0000 | 0.0004 | 4 (9) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | -0.14% | [-1.40%, +1.21%] | 0.5923 | 0.8158 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | -0.14% | [-0.89%, +0.72%] | 0.5841 | 0.8322 | 10 (100) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-9.0%, +8.0%] | 0.5197 | 1.0000 | 10 (100) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [-3.0%, +7.0%] | 0.2627 | 0.5255 | 10 (100) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | +0.53% | [-0.68%, +1.78%] | 0.2120 | 0.4239 | 10 (100) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | +0.53% | [-0.49%, +1.37%] | 0.1608 | 0.3215 | 10 (100) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | -16.7% | [-50.0%, +50.0%] | 0.8162 | 0.7491 | 4 (6) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | -16.7% | [-50.0%, +0.0%] | 1.0000 | 0.2212 | 4 (6) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | +2.81% | [+1.44%, +4.96%] | 0.0002 | 0.0004 | 4 (6) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | +2.81% | [+1.73%, +2.99%] | 0.0002 | 0.0004 | 4 (6) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | -100.0% | [-100.0%, -100.0%] | 1.0000 | 0.0004 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | -100.0% | [-100.0%, -100.0%] | 1.0000 | 0.0004 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -5.59% | [-12.20%, -1.88%] | 1.0000 | 0.0004 | 3 (3) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Block (L=2) | -5.59% | [-5.59%, -2.15%] | 1.0000 | 0.0004 | 3 (3) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | -0.1013 | 0.3158 | 10 | -0.0608 | 0.3604 | -0.169 | 50.0% |
| Single-LLM (Track 1B Unblinded) | 100 | -0.0195 | 0.8475 | 10 | +0.0369 | 0.3605 | +0.102 | 60.0% |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | -0.2639 | 0.1444 | 4 | -0.2992 | 0.2923 | -1.024 | 25.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | -0.4367 | 0.0125 | 4 | -0.5027 | 0.1876 | -2.679 | 0.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 100 | +0.1475 | 0.1431 | 10 | +0.1837 | 0.3717 | +0.494 | 60.0% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 54 | -0.1206 | 0.3852 | 10 | +0.0977 | 0.6079 | +0.161 | 60.0% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5 | -0.8000 | 0.1041 | 0 | n/a | n/a | n/a | n/a |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 0.2548 | 0.2475 | -0.0295 | 0.0712 | n/a (0) | 0.48 / 0.55 (100) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 100 | 0.2533 | 0.2475 | -0.0234 | 0.0674 | 0.38 / 1.00 (2) | 0.48 / 0.54 (98) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | 0.2632 | 0.2256 | -0.1667 | 0.1753 | n/a (0) | 0.48 / 0.66 (32) | n/a (0) |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | 0.2677 | 0.2256 | -0.1867 | 0.1744 | 0.38 / 1.00 (1) | 0.49 / 0.65 (31) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 54 | 0.2509 | 0.2497 | -0.0050 | 0.0232 | n/a (0) | 0.50 / 0.52 (54) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5 | 0.2840 | 0.1600 | -0.7750 | 0.3220 | n/a (0) | 0.48 / 0.80 (5) | n/a (0) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 57.1% / -0.04% (7) | 38.0% / -0.72% (50) | 52.4% / +1.12% (21) | +0.051 | +0.084 | False |
| Single-LLM (Track 1B Unblinded) | 45.7% / -0.42% (70) | 62.5% / +1.62% (8) | n/a (0) | +0.102 | +0.312 | True |
| Full-Desk (Track 1A Blinded --anonymize) | 0.0% / -2.29% (2) | 44.4% / -0.04% (9) | 30.8% / -1.75% (13) | -0.082 | -0.140 | False |
| Single-LLM (Track 1A Blinded --anonymize) | 40.0% / -2.32% (15) | 0.0% / -11.01% (1) | n/a (0) | -0.200 | -0.411 | False |
| Always-Bullish Baseline | n/a (0) | 55.0% / -0.14% (100) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 55.0% / +0.53% (100) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 50.0% / n/a (48) | 66.7% / +2.81% (6) | n/a (0) | +0.105 | n/a | True |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 50.0% / n/a (2) | n/a (0) | 0.0% / -5.59% (3) | -0.612 | n/a | False |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 10 | +0.57% | +0.281 | 1.88% | 12 | 23.3 bps | -11.11% | -1.312 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 10 | -12.80% | -1.329 | 12.80% | 76 | 27.2 bps | -24.48% | -1.369 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 10 | +11.68% | +1.347 | 2.75% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 10 | +1.41% | +1.686 | 0.17% | 6 | 23.3 bps | -10.27% | -1.164 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 10 | -7.08% | -0.846 | 8.49% | 33 | 30.1 bps | -18.76% | -1.118 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -0.20% | -0.485 | 0.34% | 4 | 33.8 bps | -4.87% | -2.590 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -5.32% | -4.015 | 5.32% | 23 | 28.0 bps | -9.99% | -6.871 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +0.27% | +0.989 | 0.00% | 1 | 40.0 bps | -4.40% | -2.761 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -4.83% | -2.281 | 4.83% | 9 | 28.9 bps | -9.50% | -4.191 |
| Always-Bullish Baseline | Long-Only (L/O) | 10 | +9.62% | +0.751 | 4.76% | 100 | 27.5 bps | -2.06% | -0.203 |
| Always-Bullish Baseline | Long/Short (L/S) | 10 | +9.62% | +0.751 | 4.76% | 100 | 27.5 bps | -2.06% | -0.203 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 10 | +11.84% | +0.934 | 4.01% | 68 | 26.8 bps | +0.16% | +0.086 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 10 | +11.98% | +0.949 | 3.33% | 100 | 27.5 bps | +0.30% | +0.096 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 10 | +1.58% | +2.002 | 0.00% | 3 | 23.3 bps | -10.10% | -1.142 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 10 | +1.08% | +2.127 | 0.00% | 6 | 23.3 bps | -10.60% | -1.215 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long-Only (L/O) | 4 | +0.00% | n/a | 0.00% | 0 | n/a | -4.67% | -3.009 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long/Short (L/S) | 4 | -2.48% | -1.774 | 2.48% | 3 | 15.0 bps | -7.15% | -3.420 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 100 | 65 | 43.1% | 46.2% | -3.1% | 5/7 (p=0.7744) | [-18.8%, +11.3%] | +0.00% [+0.00%, +0.00%] | 43.0% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 100 | 78 | 43.6% | 59.0% | -15.4% | 26/38 (p=0.1686) | [-40.3%, +11.4%] | -0.13% [-2.97%, +2.48%] | 12.0% | 84.2% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 100 | 78 | 43.6% | 55.1% | -11.5% | 16/25 (p=0.2110) | [-32.9%, +11.0%] | -0.84% [-3.54%, +1.54%] | 36.0% | 52.6% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 100 | 78 | 47.4% | 56.4% | -9.0% | 21/28 (p=0.3916) | [-29.3%, +10.4%] | -0.35% [-4.69%, +3.51%] | 6.0% | 81.8% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 100 | 78 | 47.4% | 56.4% | -9.0% | 16/23 (p=0.3368) | [-29.3%, +9.3%] | -0.71% [-4.75%, +2.32%] | 18.0% | 45.5% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 32 | 16 | 18.8% | 37.5% | -18.8% | 0/3 (p=0.2500) | [-25.0%, -7.7%] | +0.00% [+0.00%, +0.00%] | 53.1% | 0.0% | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 32 | 19 | 31.6% | 26.3% | +5.3% | 2/1 (p=1.0000) | [-15.4%, +18.2%] | +0.33% [-0.82%, +1.12%] | 59.4% | 11.1% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 32 | 13 | 30.8% | 38.5% | -7.7% | 0/1 (p=1.0000) | [-21.4%, +0.0%] | +0.00% [+0.00%, +0.00%] | 37.5% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 89.0% | 3.0% | 12 (3) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 99.0% | 0.0% | 1 (0) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 78.1% | 6.2% | 10 (2) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 100.0% | 0.0% | 0 (0) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 89.0% | 3.0% | 12 (3) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 78.1% | 6.2% | 10 (2) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 7.0% | 37 | 48.6% | -0.42% | 96.0% | 0 |
| Risk Analyst | 100 | 0 | 1.0% | 61 | 41.0% | -0.42% | 100.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 6.0% | 15 | 53.3% | +0.16% | 98.0% | 0 |
| Value Analyst | 100 | 0 | 68.0% | 24 | 37.5% | +0.99% | 95.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 32 | 0 | 43.8% | 12 | 41.7% | -0.06% | 96.9% | 0 |
| Risk Analyst | 32 | 0 | 28.1% | 20 | 30.0% | -1.09% | 84.4% | 0 |
| Supply Chain Analyst | 32 | 0 | 75.0% | 2 | 0.0% | -4.99% | 93.8% | 0 |
| Value Analyst | 32 | 0 | 78.1% | 4 | 0.0% | -4.88% | 93.8% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 7.0% | 37 | 48.6% | -0.42% | 96.0% | 0 |
| Risk Analyst | 100 | 0 | 1.0% | 61 | 41.0% | -0.42% | 100.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 6.0% | 15 | 53.3% | +0.16% | 98.0% | 0 |
| Value Analyst | 100 | 0 | 68.0% | 24 | 37.5% | +0.99% | 95.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 32 | 0 | 43.8% | 12 | 41.7% | -0.06% | 96.9% | 0 |
| Risk Analyst | 32 | 0 | 28.1% | 20 | 30.0% | -1.09% | 84.4% | 0 |
| Supply Chain Analyst | 32 | 0 | 75.0% | 2 | 0.0% | -4.99% | 93.8% | 0 |
| Value Analyst | 32 | 0 | 78.1% | 4 | 0.0% | -4.88% | 93.8% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 39 | 43.6% | +0.73% | +3.97% | +2.92% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 37 | 40.5% | -1.11% | -27.80% | -1.74% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 13 | 69.2% | +2.92% | +8.29% | +1.96% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 20 | 35.0% | -1.77% | -20.93% | +0.86% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 11 | 9.1% | -1.81% | -7.44% | -0.19% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 12 | 58.3% | -0.46% | -3.23% | -0.21% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 4 | 0.0% | -4.88% | -5.77% | +0.00% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 5 | 40.0% | -2.01% | -3.90% | +0.55% |
| Always-Bullish Baseline | US | 15 bps | 50 | 60.0% | -0.54% | -3.14% | -3.14% |
| Always-Bullish Baseline | HK | 40 bps | 50 | 50.0% | +0.26% | +22.64% | +22.64% |
| Prior-1W Momentum Baseline | US | 15 bps | 50 | 64.0% | +0.86% | +13.23% | +5.26% |
| Prior-1W Momentum Baseline | HK | 40 bps | 50 | 46.0% | +0.20% | +9.64% | +17.72% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 4 | 50.0% | +1.19% | +0.77% | +2.06% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 2 | 100.0% | +6.04% | +1.39% | +1.10% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | US | 15 bps | 3 | 0.0% | -5.59% | -4.93% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | HK | 40 bps | 0 | n/a | n/a | +0.00% | +0.00% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 76 | 42.1% | -0.16% | [-1.49%, +1.01%] | -0.1013 | -0.169 | 0.2548 / -0.029 | +0.57% (+0.28) | -12.80% (-1.33) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 75 | 49.3% | -0.23% | [-1.95%, +1.36%] | -0.0090 | +0.031 | 0.2534 / -0.017 | +4.75% (+0.50) | -4.55% (-0.62) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 33 | 48.5% | +0.07% | [-2.29%, +2.17%] | -0.0195 | +0.102 | 0.2533 / -0.023 | +1.41% (+1.69) | -7.08% (-0.85) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 60 | 50.0% | +0.45% | [-1.81%, +2.34%] | -0.0120 | +0.045 | 0.2577 / -0.035 | +6.56% (+0.73) | -1.86% (-0.19) |
| Full-Desk (Track 1A Blinded --anonymize) | 5d Short | 23 | 34.8% | -1.11% | [-2.11%, -0.00%] | -0.2639 | -1.024 | 0.2632 / -0.167 | -0.20% (-0.48) | -5.32% (-4.01) |
| Full-Desk (Track 1A Blinded --anonymize) | 20d Medium | 26 | 42.3% | +0.11% | [-4.06%, +2.96%] | -0.1008 | -0.160 | 0.2552 / -0.021 | +3.32% (+1.19) | -2.13% (-0.33) |
| Single-LLM (Track 1A Blinded --anonymize) | 5d Short | 9 | 22.2% | -3.29% | [-5.40%, -0.64%] | -0.4367 | -2.679 | 0.2677 / -0.187 | +0.27% (+0.99) | -4.83% (-2.28) |
| Single-LLM (Track 1A Blinded --anonymize) | 20d Medium | 17 | 41.2% | -0.11% | [-3.99%, +3.63%] | -0.1255 | -0.395 | 0.2579 / -0.032 | +3.07% (+1.04) | -1.01% (-0.19) |
| Always-Bullish Baseline | 5d Short | 100 | 55.0% | -0.14% | [-1.40%, +1.21%] | n/a | n/a | n/a | +9.62% (+0.75) | +9.62% (+0.75) |
| Always-Bullish Baseline | 20d Medium | 100 | 53.0% | +0.96% | [-1.05%, +3.14%] | n/a | n/a | n/a | +21.05% (+1.14) | +21.05% (+1.14) |
| Prior-1W Momentum Baseline | 5d Short | 100 | 55.0% | +0.53% | [-0.68%, +1.78%] | +0.1475 | +0.494 | n/a | +11.84% (+0.93) | +11.98% (+0.95) |
| Prior-1W Momentum Baseline | 20d Medium | 100 | 55.0% | +1.23% | [+0.24%, +2.34%] | +0.1865 | +0.425 | n/a | +20.92% (+1.71) | +17.74% (+1.72) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 6 | 66.7% | +2.81% | [+1.44%, +4.96%] | -0.1206 | +0.161 | 0.2509 / -0.005 | +1.58% (+2.00) | +1.08% (+2.13) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 35 | 48.6% | +0.89% | [-2.08%, +3.37%] | -0.0318 | -0.408 | 0.2596 / -0.041 | +4.02% (+0.52) | +2.73% (+0.39) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5d Short | 3 | 0.0% | -5.59% | [-12.20%, -1.88%] | -0.8000 | n/a | 0.2840 / -0.775 | +0.00% (n/a) | -2.48% (-1.77) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20d Medium | 13 | 46.2% | +0.27% | [-4.83%, +5.84%] | -0.3395 | -0.505 | 0.2577 / -0.044 | +3.32% (+1.19) | +0.23% (+0.07) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum Gating)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 22.0% | 76.0% | 76 | 42.1% | -0.16% | -0.44% | +0.57% (+0.28) | -12.80% (-1.33) | 12.80% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 46.0% | 6.0% | 6 | 66.7% | +2.81% | +2.57% | +1.58% (+2.00) | +1.08% (+2.13) | 0.00% |
| Full-Desk (Track 1A Blinded) | Baseline | 25.0% | 71.9% | 23 | 34.8% | -1.11% | -1.39% | -0.20% (-0.48) | -5.32% (-4.01) | 5.32% |
| Full-Desk (Track 1A Blinded) | Calibrated Quorum | 84.4% | 9.4% | 3 | 0.0% | -5.59% | -5.74% | +0.00% (n/a) | -2.48% (-1.77) | 2.48% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 10 | 7 | 57.1% | +1.24% | +0.98% | -1.01% | +1.28% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 90 | 69 | 40.6% | -0.31% | -0.58% | +1.60% | -13.90% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 76 | 42.1% | -0.16% | -0.44% | +0.57% | -12.80% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 10 | 2 | 100.0% | +5.45% | +5.30% | +0.00% | +1.48% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 90 | 31 | 45.2% | -0.27% | -0.58% | +1.41% | -8.44% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 33 | 48.5% | +0.07% | -0.23% | +1.41% | -7.08% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 32 | 23 | 34.8% | -1.11% | -1.39% | -0.20% | -5.32% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 32 | 23 | 34.8% | -1.11% | -1.39% | -0.20% | -5.32% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 32 | 9 | 22.2% | -3.29% | -3.58% | +0.27% | -4.83% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 32 | 9 | 22.2% | -3.29% | -3.58% | +0.27% | -4.83% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 10 | 10 | 20.0% | -3.04% | -3.31% | -4.12% | -4.12% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 90 | 90 | 58.9% | +0.18% | -0.09% | +14.33% | +14.33% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 100 | 55.0% | -0.14% | -0.42% | +9.62% | +9.62% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 10 | 10 | 40.0% | -1.11% | -1.38% | -2.49% | -1.24% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 90 | 90 | 56.7% | +0.71% | +0.44% | +14.70% | +13.38% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 100 | 55.0% | +0.53% | +0.26% | +11.84% | +11.98% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 10 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 90 | 6 | 66.7% | +2.81% | +2.57% | +1.58% | +1.08% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 6 | 66.7% | +2.81% | +2.57% | +1.58% | +1.08% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 32 | 3 | 0.0% | -5.59% | -5.74% | +0.00% | -2.48% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 32 | 3 | 0.0% | -5.59% | -5.74% | +0.00% | -2.48% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 76/100 | 76.0% | 42.1% | -0.16% | +0.57% (+0.28) | -12.80% (-1.33) | -14.62% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 71/100 | 71.0% | 42.2% | -0.17% | +0.46% (+0.23) | -12.57% (-1.31) | -14.32% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 21/100 | 21.0% | 52.4% | +1.12% | +1.58% (+2.00) | -1.97% (-0.55) | -2.55% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 33/100 | 33.0% | 48.5% | +0.07% | +1.41% (+1.69) | -7.08% (-0.85) | -8.02% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 8/100 | 8.0% | 62.5% | +1.62% | +1.46% (+1.77) | -1.07% (-0.29) | -1.32% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 2` | 23/32 | 71.9% | 34.8% | -1.11% | -0.20% (-0.48) | -5.32% (-4.01) | -6.10% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 3` | 22/32 | 68.8% | 36.4% | -1.05% | -0.11% (-0.22) | -5.23% (-3.79) | -5.99% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 4` | 13/32 | 40.6% | 30.8% | -1.75% | +0.00% (n/a) | -4.68% (-2.51) | -5.13% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 2` | 9/32 | 28.1% | 22.2% | -3.29% | +0.27% (+0.99) | -4.83% (-2.28) | -5.14% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 3` | 1/32 | 3.1% | 0.0% | -11.01% | +0.00% (n/a) | -1.35% (-0.99) | -1.40% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 4` | 0/32 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Always-Bullish Baseline | `conv >= 2` | 100/100 | 100.0% | 55.0% | -0.14% | +9.62% (+0.75) | +9.62% (+0.75) | +6.66% |
| Always-Bullish Baseline | `conv >= 3` | 100/100 | 100.0% | 55.0% | -0.14% | +9.62% (+0.75) | +9.62% (+0.75) | +6.66% |
| Always-Bullish Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 100/100 | 100.0% | 55.0% | +0.53% | +11.84% (+0.93) | +11.98% (+0.95) | +8.97% |
| Prior-1W Momentum Baseline | `conv >= 3` | 100/100 | 100.0% | 55.0% | +0.53% | +11.84% (+0.93) | +11.98% (+0.95) | +8.97% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 6/100 | 6.0% | 66.7% | +2.81% | +1.58% (+2.00) | +1.08% (+2.13) | +0.94% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 6/100 | 6.0% | 66.7% | +2.81% | +1.58% (+2.00) | +1.08% (+2.13) | +0.94% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 2` | 3/32 | 9.4% | 0.0% | -5.59% | +0.00% (n/a) | -2.48% (-1.77) | -2.54% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 3` | 3/32 | 9.4% | 0.0% | -5.59% | +0.00% (n/a) | -2.48% (-1.77) | -2.54% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 4` | 3/32 | 9.4% | 0.0% | -5.59% | +0.00% (n/a) | -2.48% (-1.77) | -2.54% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -1.45% | +0.11% | +0.85% (+0.42) | -10.96% (-1.12) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -1.73% | -0.16% | +0.57% (+0.28) | -12.80% (-1.33) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.00% | -0.44% | +0.29% (+0.14) | -14.62% (-1.53) | -1.81% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -1.81% | +0.38% | +1.55% (+1.82) | -6.14% (-0.73) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -2.12% | +0.07% | +1.41% (+1.69) | -7.08% (-0.85) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.42% | -0.23% | +1.27% (+1.54) | -8.02% (-0.96) | -0.93% |
| Full-Desk (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -1.61% | -0.83% | -0.03% (-0.07) | -4.55% (-3.40) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -1.89% | -1.11% | -0.20% (-0.48) | -5.32% (-4.01) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.17% | -1.39% | -0.37% (-0.92) | -6.10% (-4.61) | -0.77% |
| Single-LLM (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -4.07% | -3.00% | +0.32% (+0.99) | -4.51% (-2.16) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -4.35% | -3.29% | +0.27% (+0.99) | -4.83% (-2.28) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -4.64% | -3.58% | +0.22% (+0.99) | -5.14% (-2.39) | -0.31% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +1.28% | +0.13% | +12.64% (+0.96) | +12.64% (+0.96) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +1.00% | -0.14% | +9.62% (+0.75) | +9.62% (+0.75) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | +0.73% | -0.42% | +6.66% (+0.55) | +6.66% (+0.55) | -2.95% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +1.48% | +0.81% | +13.87% (+1.07) | +15.06% (+1.16) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +1.21% | +0.53% | +11.84% (+0.93) | +11.98% (+0.95) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | +0.93% | +0.26% | +9.85% (+0.80) | +8.97% (+0.73) | -3.01% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | +2.03% | +3.04% | +1.65% (+2.00) | +1.23% (+2.23) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | +1.80% | +2.81% | +1.58% (+2.00) | +1.08% (+2.13) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | +1.57% | +2.57% | +1.51% (+2.00) | +0.94% (+1.99) | -0.14% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -6.51% | -5.44% | +0.00% (n/a) | -2.43% (-1.75) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -6.66% | -5.59% | +0.00% (n/a) | -2.48% (-1.77) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -6.81% | -5.74% | +0.00% (n/a) | -2.54% (-1.80) | -0.06% |
