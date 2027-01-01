# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T05:53:54+00:00` · `git_sha=a231ade1980d` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=10000` (`block_L=2`, `seed=42`)

> Universe (10): `0005.HK, 0388.HK, 0941.HK, 1810.HK, 9618.HK, AMZN, AVGO, CVX, GOOGL, JPM` · Cutoffs (12): `2024-02-16, 2024-05-10, 2024-08-09, 2024-11-08, 2025-02-14, 2025-05-09, 2025-08-08, 2025-11-07, 2026-02-13, 2026-05-08, 2026-08-07, 2026-11-06`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | 120 | 0 | 0 | 18.3% | 79.2% | 56.84 | 45.3% (43/95) | 38.3% | 58.3% | -13.1% | [35.6%, 55.3%] | 0.412 | 0.016 | -0.25% |
| Single-LLM (Track 1B Unblinded) | 120 | 120 | 0 | 0 | 10.8% | 40.8% | 58.44 | 40.8% (20/49) | 35.0% | 58.3% | -17.5% | [28.2%, 54.8%] | 0.253 | 0.001 | -0.16% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 37.5% | 62.5% | 16.2 | 40.0% (10/25) | 25.0% | 52.5% | -12.5% | [23.4%, 59.3%] | 0.424 | 0.064 | +0.64% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 40 | 0 | 0 | 52.5% | 27.5% | 13.27 | 27.3% (3/11) | 15.0% | 52.5% | -25.2% | [9.8%, 56.6%] | 0.227 | 0.000 | +1.14% |
| Always-Bullish Baseline | 120 | 120 | 0 | 0 | 0.0% | 100.0% | 63.16 | 58.3% (70/120) | 58.3% | 58.3% | +0.0% | [49.4%, 66.8%] | 0.082 | 1.000 | -0.28% |
| Prior-1W Momentum Baseline | 120 | 120 | 0 | 0 | 0.0% | 100.0% | 63.16 | 45.0% (54/120) | 45.0% | 58.3% | -13.3% | [36.4%, 53.9%] | 0.315 | 0.004 | -0.49% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 120 | 120 | 0 | 0 | 38.3% | 15.8% | 46.96 | 26.3% (5/19) | 21.7% | 58.3% | -32.0% | [11.8%, 48.8%] | 0.064 | 0.036 | -0.46% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 40 | 40 | 0 | 0 | 20.0% | 22.5% | 18.79 | 33.3% (3/9) | 30.0% | 52.5% | -19.2% | [12.1%, 64.6%] | 0.508 | 0.000 | +1.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 120 | 120 | 0 | 0 | 95.8% | 4.2% | 4.82 | 40.0% (2/5) | 1.7% | 58.3% | -18.3% | [11.8%, 76.9%] | 1.000 | 1.000 | +0.42% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 40 | 40 | 0 | 0 | 82.5% | 17.5% | 5.9 | 14.3% (1/7) | 2.5% | 52.5% | -38.2% | [2.6%, 51.3%] | 0.125 | n/a | +0.24% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -12.6% | [-31.2%, +4.3%] | 0.9327 | 0.1692 | 12 (95) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -12.6% | [-33.7%, +2.1%] | 0.9581 | 0.1136 | 12 (95) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.25% | [-1.12%, +0.53%] | 0.7228 | 0.5545 | 12 (95) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.25% | [-0.75%, +0.31%] | 0.7738 | 0.4526 | 12 (95) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -24.5% | [-46.6%, -2.0%] | 0.9859 | 0.0434 | 12 (49) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -24.5% | [-50.0%, -5.3%] | 0.9954 | 0.0172 | 12 (49) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.16% | [-1.13%, +0.70%] | 0.6225 | 0.7551 | 12 (49) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.16% | [-0.54%, +0.76%] | 0.5237 | 0.9527 | 12 (49) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -20.0% | [-54.5%, +16.0%] | 0.8849 | 0.2796 | 4 (25) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -20.0% | [-54.5%, +7.1%] | 0.8831 | 0.2340 | 4 (25) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +0.64% | [-0.50%, +1.67%] | 0.1333 | 0.2666 | 4 (25) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +0.64% | [-0.15%, +1.23%] | 0.4394 | 0.8787 | 4 (25) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -63.6% | [-100.0%, -25.0%] | 1.0000 | 0.0002 | 3 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -63.6% | [-88.9%, -62.5%] | 1.0000 | 0.0002 | 3 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +1.14% | [+0.51%, +1.64%] | 0.0001 | 0.0002 | 3 (11) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +1.14% | [+0.78%, +1.14%] | 0.0001 | 0.0002 | 3 (11) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 12 (120) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 12 (120) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | -0.28% | [-0.96%, +0.42%] | 0.7805 | 0.4392 | 12 (120) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | -0.28% | [-0.82%, +0.33%] | 0.8243 | 0.3516 | 12 (120) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | -13.3% | [-25.0%, -1.7%] | 0.9924 | 0.0230 | 12 (120) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | -13.3% | [-22.5%, -1.7%] | 0.9881 | 0.0366 | 12 (120) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | -0.49% | [-1.07%, +0.11%] | 0.9456 | 0.1090 | 12 (120) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | -0.49% | [-1.08%, +0.23%] | 0.9006 | 0.1990 | 12 (120) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | -26.3% | [-53.3%, +0.0%] | 0.9849 | 0.0762 | 11 (19) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | -26.3% | [-46.7%, -5.0%] | 0.9938 | 0.0370 | 11 (19) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -0.46% | [-2.08%, +1.05%] | 0.7182 | 0.5637 | 11 (19) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | -0.46% | [-2.08%, +1.20%] | 0.6578 | 0.6845 | 11 (19) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | -55.6% | [-100.0%, +0.0%] | 1.0000 | 0.0732 | 3 (9) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | -55.6% | [-85.7%, -40.0%] | 1.0000 | 0.0002 | 3 (9) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Cluster (L=1) | +1.00% | [+0.11%, +2.69%] | 0.0001 | 0.0002 | 3 (9) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Block (L=2) | +1.00% | [+0.13%, +1.77%] | 0.0001 | 0.0002 | 3 (9) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 4 (5) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 4 (5) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | +0.42% | [-2.59%, +2.55%] | 0.4255 | 0.8509 | 4 (5) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | +0.42% | [-2.59%, +2.42%] | 0.3331 | 0.6661 | 4 (5) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Cluster (L=1) | -85.7% | [-100.0%, +0.0%] | 1.0000 | 0.0744 | 3 (7) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Hit Lift vs Always-Bull | Block (L=2) | -85.7% | [-100.0%, -80.0%] | 1.0000 | 0.0002 | 3 (7) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Cluster (L=1) | +0.24% | [-0.20%, +1.44%] | 0.2629 | 0.5257 | 3 (7) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Net Excess Return | Block (L=2) | +0.24% | [-0.05%, +0.70%] | 0.2460 | 0.4920 | 3 (7) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | -0.0911 | 0.3225 | 12 | -0.0148 | 0.3328 | -0.044 | 58.3% |
| Single-LLM (Track 1B Unblinded) | 120 | -0.0889 | 0.3343 | 12 | -0.0489 | 0.2988 | -0.164 | 50.0% |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | -0.1143 | 0.4824 | 4 | +0.0060 | 0.3918 | +0.015 | 25.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | -0.0910 | 0.5767 | 4 | +0.0721 | 0.4957 | +0.145 | 25.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 120 | -0.1804 | 0.0486 | 12 | -0.1242 | 0.4283 | -0.290 | 33.3% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 74 | -0.1740 | 0.1382 | 11 | -0.0674 | 0.5746 | -0.117 | 45.5% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 32 | -0.1164 | 0.5257 | 4 | +0.1875 | 0.3612 | +0.519 | 75.0% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5 | -0.1000 | 0.8729 | 0 | n/a | n/a | n/a | n/a |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 7 | -0.6126 | 0.1436 | 1 | -0.6325 | n/a | n/a | 0.0% |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 120 | 0.2558 | 0.2431 | -0.0524 | 0.0874 | n/a (0) | 0.50 / 0.58 (120) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 120 | 0.2599 | 0.2431 | -0.0693 | 0.0917 | 0.38 / 1.00 (2) | 0.49 / 0.58 (118) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize) | 40 | 0.2668 | 0.2494 | -0.0699 | 0.1157 | 0.39 / 1.00 (5) | 0.50 / 0.46 (35) | n/a (0) |
| Single-LLM (Track 1A Blinded --anonymize) | 40 | 0.2726 | 0.2494 | -0.0931 | 0.1775 | 0.37 / 1.00 (7) | 0.51 / 0.42 (33) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 74 | 0.2589 | 0.2454 | -0.0549 | 0.0669 | n/a (0) | 0.50 / 0.57 (74) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 32 | 0.2655 | 0.2500 | -0.0620 | 0.1750 | 0.39 / 1.00 (5) | 0.50 / 0.41 (27) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5 | 0.2854 | 0.2400 | -0.1892 | 0.3580 | 0.38 / 1.00 (1) | 0.54 / 0.25 (4) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 7 | 0.3808 | 0.0000 | n/a | 0.6114 | 0.35 / 1.00 (6) | 0.59 / 1.00 (1) | n/a (0) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 66.7% / +0.96% (24) | 46.3% / -0.80% (41) | 33.3% / -0.34% (33) | -0.262 | -0.141 | False |
| Single-LLM (Track 1B Unblinded) | 41.9% / -0.12% (86) | 30.0% / +0.18% (20) | 0.0% / -8.02% (1) | -0.093 | -0.162 | False |
| Full-Desk (Track 1A Blinded --anonymize) | 75.0% / +3.69% (4) | 33.3% / -1.40% (9) | 33.3% / +1.16% (12) | -0.301 | -0.033 | False |
| Single-LLM (Track 1A Blinded --anonymize) | 33.3% / -1.54% (9) | 33.3% / +1.37% (9) | 0.0% / +1.78% (1) | -0.070 | +0.405 | False |
| Always-Bullish Baseline | n/a (0) | 58.3% / -0.28% (120) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 45.0% / -0.49% (120) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 38.2% / n/a (55) | 33.3% / +0.70% (12) | 14.3% / -2.45% (7) | -0.121 | -0.379 | False |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 39.1% / n/a (23) | 28.6% / +1.11% (7) | 50.0% / +0.61% (2) | -0.040 | -0.207 | False |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | n/a (0) | 100.0% / +6.74% (1) | 25.0% / -1.16% (4) | -0.612 | -0.707 | False |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | n/a (0) | 33.3% / -0.65% (3) | 0.0% / +0.91% (4) | -0.471 | +0.289 | False |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 12 | -0.20% | -0.033 | 2.04% | 47 | 20.9 bps | -5.42% | -0.640 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 12 | -6.48% | -0.753 | 7.40% | 95 | 26.3 bps | -11.71% | -0.769 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 12 | +5.23% | +0.538 | 2.54% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 12 | +0.91% | +0.338 | 1.13% | 17 | 23.8 bps | -4.32% | -0.448 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 12 | -3.51% | -0.750 | 3.85% | 49 | 30.8 bps | -8.74% | -0.646 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -0.52% | -0.189 | 1.55% | 12 | 19.2 bps | -2.37% | -0.594 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -0.71% | -0.166 | 2.12% | 25 | 27.0 bps | -2.56% | -0.327 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +0.74% | +0.614 | 0.00% | 2 | 15.0 bps | -1.10% | -0.318 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -0.88% | -0.533 | 1.22% | 11 | 35.5 bps | -2.73% | -0.455 |
| Always-Bullish Baseline | Long-Only (L/O) | 12 | +1.74% | +0.160 | 5.01% | 120 | 27.5 bps | -3.49% | -0.431 |
| Always-Bullish Baseline | Long/Short (L/S) | 12 | +1.74% | +0.160 | 5.01% | 120 | 27.5 bps | -3.49% | -0.431 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 12 | -0.85% | -0.081 | 4.92% | 78 | 28.8 bps | -6.07% | -1.010 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 12 | -5.47% | -0.671 | 7.13% | 120 | 27.5 bps | -10.70% | -1.312 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 12 | -0.47% | -0.193 | 1.15% | 10 | 25.0 bps | -5.70% | -0.612 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 12 | -2.02% | -0.776 | 2.15% | 19 | 29.5 bps | -7.25% | -0.768 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long-Only (L/O) | 4 | +0.30% | +0.673 | 0.00% | 2 | 15.0 bps | -1.55% | -0.371 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long/Short (L/S) | 4 | -0.87% | -0.349 | 1.42% | 9 | 34.4 bps | -2.71% | -0.394 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long-Only (L/O) | 12 | -0.28% | -0.464 | 0.43% | 3 | 15.0 bps | -5.51% | -0.577 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Long/Short (L/S) | 12 | +0.25% | +0.221 | 0.43% | 5 | 25.0 bps | -4.98% | -0.513 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long-Only (L/O) | 4 | +0.03% | +0.578 | 0.00% | 1 | 15.0 bps | -1.81% | -0.394 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Long/Short (L/S) | 4 | -1.89% | -0.808 | 1.92% | 7 | 36.4 bps | -3.74% | -0.541 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 120 | 91 | 48.4% | 35.2% | +13.2% | 16/4 (p=0.0118) | [+5.6%, +21.5%] | +0.00% [+0.00%, +0.00%] | 47.5% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 120 | 98 | 46.9% | 57.1% | -10.2% | 20/30 (p=0.2026) | [-28.4%, +5.9%] | -0.17% [-1.68%, +1.11%] | 39.2% | 50.5% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 120 | 98 | 46.9% | 44.9% | +2.0% | 27/25 (p=0.8899) | [-13.5%, +16.3%] | +0.04% [-1.33%, +1.26%] | 36.7% | 53.7% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 120 | 107 | 39.2% | 57.9% | -18.7% | 23/43 (p=0.0187) | [-34.4%, -4.9%] | -0.06% [-1.82%, +1.53%] | 14.2% | 65.3% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 120 | 107 | 39.2% | 43.9% | -4.7% | 26/31 (p=0.5966) | [-19.1%, +10.4%] | +0.17% [-1.20%, +1.26%] | 18.3% | 55.1% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 40 | 19 | 31.6% | 31.6% | +0.0% | 1/1 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 65.0% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Full-Desk Baseline (Unblinded) | 120 | 5 | 40.0% | 40.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 22.5% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Calibrated Quorum (Unblinded) | 120 | 5 | 40.0% | 40.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 42.5% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Single-LLM (Unblinded) | 120 | 5 | 40.0% | 20.0% | +20.0% | 1/0 (p=1.0000) | [+0.0%, +75.0%] | +0.00% [+0.00%, +0.00%] | 14.2% | 0.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Always-Bullish | 120 | 5 | 40.0% | 40.0% | +0.0% | 1/1 (p=1.0000) | [+0.0%, +0.0%] | +2.98% [+0.00%, +6.38%] | 2.5% | 40.0% | — |
| Alpha-Risk-Overlay (Unblinded) vs Prior-1W Momentum | 120 | 5 | 40.0% | 60.0% | -20.0% | 0/1 (p=1.0000) | [-75.0%, +0.0%] | -1.19% [-4.46%, +0.00%] | 3.3% | 20.0% | — |
| Alpha-Risk-Overlay (Blinded) vs Single-LLM (Blinded) | 40 | 7 | 14.3% | 14.3% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | 70.0% | 0.0% | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 40 | 25 | 40.0% | 40.0% | +0.0% | 2/2 (p=1.0000) | [-10.7%, +15.8%] | +0.01% [-0.40%, +0.81%] | 67.5% | 16.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 40 | 19 | 31.6% | 31.6% | +0.0% | 1/1 (p=1.0000) | [-12.0%, +13.6%] | +0.00% [+0.00%, +0.00%] | 40.0% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Alpha-Risk-Overlay (Unblinded) vs Alpha-Risk-Overlay (Blinded) | 40 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | 75.0% | n/a | NO_MEMORIZATION_ADVANTAGE_DETECTED |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 70.0% | 22.5% | 62 (44) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 93.3% | 1.7% | 8 (2) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 87.5% | 2.5% | 6 (1) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 100.0% | 0.0% | 0 (0) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 70.0% | 22.5% | 62 (44) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 87.5% | 2.5% | 6 (1) | 100.0% | 0.0% | none |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 70.0% | 22.5% | 62 (44) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 87.5% | 2.5% | 6 (1) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 13.3% | 55 | 45.5% | +0.24% | 95.0% | 0 |
| Risk Analyst | 120 | 0 | 0.0% | 57 | 40.4% | -0.47% | 92.5% | 0 |
| Supply Chain Analyst | 120 | 0 | 9.2% | 33 | 42.4% | -0.34% | 83.3% | 0 |
| Value Analyst | 120 | 0 | 29.2% | 24 | 58.3% | -0.17% | 87.5% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 0.0% | 17 | 35.3% | +0.39% | 97.5% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 15 | 33.3% | +0.65% | 92.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 2.5% | 10 | 30.0% | +1.27% | 100.0% | 0 |
| Value Analyst | 40 | 0 | 60.0% | 8 | 50.0% | +0.40% | 97.5% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 13.3% | 55 | 45.5% | +0.24% | 95.0% | 0 |
| Risk Analyst | 120 | 0 | 0.0% | 57 | 40.4% | -0.47% | 92.5% | 0 |
| Supply Chain Analyst | 120 | 0 | 9.2% | 33 | 42.4% | -0.34% | 83.3% | 0 |
| Value Analyst | 120 | 0 | 29.2% | 24 | 58.3% | -0.17% | 87.5% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 0.0% | 17 | 35.3% | +0.39% | 97.5% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 15 | 33.3% | +0.65% | 92.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 2.5% | 10 | 30.0% | +1.27% | 100.0% | 0 |
| Value Analyst | 40 | 0 | 60.0% | 8 | 50.0% | +0.40% | 97.5% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 120 | 0 | 13.3% | 55 | 45.5% | +0.24% | 95.0% | 0 |
| Risk Analyst | 120 | 0 | 0.0% | 57 | 40.4% | -0.47% | 92.5% | 0 |
| Supply Chain Analyst | 120 | 0 | 9.2% | 33 | 42.4% | -0.34% | 83.3% | 0 |
| Value Analyst | 120 | 0 | 29.2% | 24 | 58.3% | -0.17% | 87.5% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 40 | 0 | 0.0% | 17 | 35.3% | +0.39% | 97.5% | 0 |
| Risk Analyst | 40 | 0 | 0.0% | 15 | 33.3% | +0.65% | 92.5% | 0 |
| Supply Chain Analyst | 40 | 0 | 2.5% | 10 | 30.0% | +1.27% | 100.0% | 0 |
| Value Analyst | 40 | 0 | 60.0% | 8 | 50.0% | +0.40% | 97.5% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 52 | 48.1% | -0.21% | -4.69% | -0.61% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 43 | 41.9% | -0.30% | -8.45% | +0.15% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 18 | 44.4% | -0.12% | -1.78% | +1.51% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 31 | 38.7% | -0.18% | -5.29% | +0.29% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 13 | 53.8% | +0.48% | +1.29% | -0.72% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 12 | 25.0% | +0.82% | -2.73% | -0.35% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 2 | 100.0% | +3.61% | +1.49% | +1.49% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 9 | 11.1% | +0.59% | -3.25% | +0.00% |
| Always-Bullish Baseline | US | 15 bps | 60 | 58.3% | -0.31% | +1.46% | +1.46% |
| Always-Bullish Baseline | HK | 40 bps | 60 | 58.3% | -0.24% | +1.70% | +1.70% |
| Prior-1W Momentum Baseline | US | 15 bps | 60 | 43.3% | -0.81% | -11.02% | -4.15% |
| Prior-1W Momentum Baseline | HK | 40 bps | 60 | 46.7% | -0.17% | +0.30% | +2.43% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 8 | 12.5% | -2.58% | -4.23% | -2.23% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 11 | 36.4% | +1.08% | +0.22% | +1.31% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | US | 15 bps | 2 | 100.0% | +1.38% | +0.60% | +0.60% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | HK | 40 bps | 7 | 14.3% | +0.89% | -2.35% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | US | 15 bps | 3 | 33.3% | -1.52% | -0.56% | -0.56% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | HK | 40 bps | 2 | 50.0% | +3.32% | +1.06% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | US | 15 bps | 1 | 100.0% | +1.44% | +0.07% | +0.07% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | HK | 40 bps | 6 | 0.0% | +0.04% | -3.83% | +0.00% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 95 | 45.3% | -0.25% | [-1.12%, +0.53%] | -0.0911 | -0.044 | 0.2558 / -0.052 | -0.20% (-0.03) | -6.48% (-0.75) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 81 | 50.6% | -0.96% | [-2.61%, +0.75%] | +0.0866 | +0.098 | 0.2533 / -0.020 | -0.96% (-0.03) | -4.64% (-0.26) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 49 | 40.8% | -0.16% | [-1.13%, +0.70%] | -0.0889 | -0.164 | 0.2599 / -0.069 | +0.91% (+0.34) | -3.51% (-0.75) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 74 | 50.0% | -0.40% | [-1.93%, +1.23%] | +0.0785 | +0.154 | 0.2571 / -0.036 | +2.76% (+0.22) | -0.05% (+0.02) |
| Full-Desk (Track 1A Blinded --anonymize) | 5d Short | 25 | 40.0% | +0.64% | [-0.50%, +1.67%] | -0.1143 | +0.015 | 0.2668 / -0.070 | -0.52% (-0.19) | -0.71% (-0.17) |
| Full-Desk (Track 1A Blinded --anonymize) | 20d Medium | 20 | 45.0% | -0.35% | [-3.33%, +1.08%] | +0.1504 | +0.622 | 0.2591 / -0.060 | -2.07% (-0.27) | -1.16% (-0.14) |
| Single-LLM (Track 1A Blinded --anonymize) | 5d Short | 11 | 27.3% | +1.14% | [+0.51%, +1.64%] | -0.0910 | +0.145 | 0.2726 / -0.093 | +0.74% (+0.61) | -0.88% (-0.53) |
| Single-LLM (Track 1A Blinded --anonymize) | 20d Medium | 20 | 50.0% | +0.75% | [+0.38%, +1.08%] | +0.2377 | +1.137 | 0.2590 / -0.060 | +1.63% (+0.98) | +2.57% (+1.24) |
| Always-Bullish Baseline | 5d Short | 120 | 58.3% | -0.28% | [-0.96%, +0.42%] | n/a | n/a | n/a | +1.74% (+0.16) | +1.74% (+0.16) |
| Always-Bullish Baseline | 20d Medium | 120 | 54.2% | +0.18% | [-0.77%, +1.23%] | n/a | n/a | n/a | -0.33% (+0.02) | -0.33% (+0.02) |
| Prior-1W Momentum Baseline | 5d Short | 120 | 45.0% | -0.49% | [-1.07%, +0.11%] | -0.1804 | -0.290 | n/a | -0.85% (-0.08) | -5.47% (-0.67) |
| Prior-1W Momentum Baseline | 20d Medium | 120 | 44.2% | -0.80% | [-2.16%, +0.48%] | -0.0810 | -0.186 | n/a | -3.49% (-0.15) | -8.68% (-0.39) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 19 | 26.3% | -0.46% | [-2.08%, +1.05%] | -0.1740 | -0.117 | 0.2589 / -0.055 | -0.47% (-0.19) | -2.02% (-0.78) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 47 | 53.2% | -0.48% | [-2.75%, +1.52%] | +0.1250 | +0.144 | 0.2523 / -0.029 | +4.77% (+0.42) | +2.99% (+0.27) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5d Short | 9 | 33.3% | +1.00% | [+0.11%, +2.69%] | -0.1164 | +0.519 | 0.2655 / -0.062 | +0.30% (+0.67) | -0.87% (-0.35) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20d Medium | 11 | 36.4% | -0.65% | [-5.02%, +1.70%] | +0.0894 | +0.677 | 0.2691 / -0.093 | -1.74% (-0.31) | -1.94% (-0.35) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 5 | 40.0% | +0.42% | [-2.59%, +2.55%] | -0.1000 | n/a | 0.2854 / -0.189 | -0.28% (-0.46) | +0.25% (+0.22) |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 37 | 54.0% | -0.08% | [-2.58%, +2.33%] | +0.1964 | +0.770 | 0.2538 / -0.022 | +2.98% (+0.33) | +2.80% (+0.33) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 7 | 14.3% | +0.24% | [-0.20%, +1.44%] | -0.6126 | n/a | 0.3808 / n/a | +0.03% (+0.58) | -1.89% (-0.81) |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 12 | 41.7% | -0.28% | [-5.02%, +1.81%] | -0.1086 | -0.141 | 0.2925 / -0.203 | -1.74% (-0.31) | -1.66% (-0.29) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum vs Alpha-Risk-Overlay)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 18.3% | 79.2% | 95 | 45.3% | -0.25% | -0.51% | -0.20% (-0.03) | -6.48% (-0.75) | 7.40% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 38.3% | 15.8% | 19 | 26.3% | -0.46% | -0.75% | -0.47% (-0.19) | -2.02% (-0.78) | 2.15% |
| Full-Desk (Track 1B Unblinded) | Alpha-Risk-Overlay | 95.8% | 4.2% | 5 | 40.0% | +0.42% | +0.17% | -0.28% (-0.46) | +0.25% (+0.22) | 0.43% |
| Full-Desk (Track 1A Blinded) | Baseline | 37.5% | 62.5% | 25 | 40.0% | +0.64% | +0.37% | -0.52% (-0.19) | -0.71% (-0.17) | 2.12% |
| Full-Desk (Track 1A Blinded) | Calibrated Quorum | 20.0% | 22.5% | 9 | 33.3% | +1.00% | +0.65% | +0.30% (+0.67) | -0.87% (-0.35) | 1.42% |
| Full-Desk (Track 1A Blinded) | Alpha-Risk-Overlay | 82.5% | 17.5% | 7 | 14.3% | +0.24% | -0.12% | +0.03% (+0.58) | -1.89% (-0.81) | 1.92% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 40 | 32 | 46.9% | -0.58% | -0.85% | +2.33% | -3.05% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 80 | 63 | 44.4% | -0.08% | -0.34% | -2.47% | -3.54% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 95 | 45.3% | -0.25% | -0.51% | -0.20% | -6.48% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 40 | 17 | 35.3% | -1.19% | -1.49% | +1.42% | -2.30% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 80 | 32 | 43.8% | +0.39% | +0.08% | -0.51% | -1.24% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 49 | 40.8% | -0.16% | -0.47% | +0.91% | -3.51% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 40 | 25 | 40.0% | +0.64% | +0.37% | -0.52% | -0.71% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 25 | 40.0% | +0.64% | +0.37% | -0.52% | -0.71% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 40 | 11 | 27.3% | +1.14% | +0.79% | +0.74% | -0.88% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 11 | 27.3% | +1.14% | +0.79% | +0.74% | -0.88% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 40 | 40 | 70.0% | +0.71% | +0.44% | +6.34% | +6.34% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 80 | 80 | 52.5% | -0.77% | -1.04% | -4.32% | -4.32% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 120 | 58.3% | -0.28% | -0.55% | +1.74% | +1.74% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 40 | 40 | 37.5% | -0.21% | -0.49% | +2.10% | -2.76% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 80 | 80 | 48.8% | -0.63% | -0.90% | -2.89% | -2.80% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 120 | 45.0% | -0.49% | -0.77% | -0.85% | -5.47% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 40 | 6 | 16.7% | -0.63% | -0.94% | +0.88% | -0.97% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 80 | 13 | 30.8% | -0.38% | -0.67% | -1.34% | -1.06% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 19 | 26.3% | -0.46% | -0.75% | -0.47% | -2.02% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 40 | 9 | 33.3% | +1.00% | +0.65% | +0.30% | -0.87% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 9 | 33.3% | +1.00% | +0.65% | +0.30% | -0.87% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | High-VIX (VIX >= 20) | 40 | 0 | n/a | n/a | n/a | +0.00% | +0.00% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 80 | 5 | 40.0% | +0.42% | +0.17% | -0.28% | +0.25% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 120 | 5 | 40.0% | +0.42% | +0.17% | -0.28% | +0.25% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | VIX | Calm-VIX (VIX < 20) | 40 | 7 | 14.3% | +0.24% | -0.12% | +0.03% | -1.89% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 40 | 7 | 14.3% | +0.24% | -0.12% | +0.03% | -1.89% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 95/120 | 79.2% | 45.3% | -0.25% | -0.20% (-0.03) | -6.48% (-0.75) | -8.80% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 74/120 | 61.7% | 40.5% | -0.59% | -1.21% (-0.29) | -8.10% (-1.22) | -9.92% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 33/120 | 27.5% | 33.3% | -0.34% | +0.44% (+0.17) | -3.23% (-0.83) | -4.17% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 49/120 | 40.8% | 40.8% | -0.16% | +0.91% (+0.34) | -3.51% (-0.75) | -4.96% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 21/120 | 17.5% | 28.6% | -0.21% | +0.92% (+0.37) | -2.01% (-0.64) | -2.59% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 1/120 | 0.8% | 0.0% | -8.02% | +0.00% (n/a) | -0.91% (-0.58) | -0.92% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 2` | 25/40 | 62.5% | 40.0% | +0.64% | -0.52% (-0.19) | -0.71% (-0.17) | -1.38% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 3` | 21/40 | 52.5% | 33.3% | +0.06% | -0.71% (-0.32) | -2.04% (-1.25) | -2.65% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 4` | 12/40 | 30.0% | 33.3% | +1.16% | +1.01% (+0.60) | -0.62% (-0.45) | -1.02% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 2` | 11/40 | 27.5% | 27.3% | +1.14% | +0.74% (+0.61) | -0.88% (-0.53) | -1.27% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 3` | 10/40 | 25.0% | 30.0% | +1.41% | +0.74% (+0.61) | -0.66% (-0.34) | -1.01% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 4` | 1/40 | 2.5% | 0.0% | +1.78% | +0.00% (n/a) | -0.16% (-0.58) | -0.20% |
| Always-Bullish Baseline | `conv >= 2` | 120/120 | 100.0% | 58.3% | -0.28% | +1.74% (+0.16) | +1.74% (+0.16) | -1.56% |
| Always-Bullish Baseline | `conv >= 3` | 120/120 | 100.0% | 58.3% | -0.28% | +1.74% (+0.16) | +1.74% (+0.16) | -1.56% |
| Always-Bullish Baseline | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 120/120 | 100.0% | 45.0% | -0.49% | -0.85% (-0.08) | -5.47% (-0.67) | -8.56% |
| Prior-1W Momentum Baseline | `conv >= 3` | 120/120 | 100.0% | 45.0% | -0.49% | -0.85% (-0.08) | -5.47% (-0.67) | -8.56% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/120 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 19/120 | 15.8% | 26.3% | -0.46% | -0.47% (-0.19) | -2.02% (-0.78) | -2.57% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 19/120 | 15.8% | 26.3% | -0.46% | -0.47% (-0.19) | -2.02% (-0.78) | -2.57% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 7/120 | 5.8% | 14.3% | -2.45% | -0.61% (-0.56) | -1.75% (-0.98) | -1.91% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 2` | 9/40 | 22.5% | 33.3% | +1.00% | +0.30% (+0.67) | -0.87% (-0.35) | -1.18% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 3` | 9/40 | 22.5% | 33.3% | +1.00% | +0.30% (+0.67) | -0.87% (-0.35) | -1.18% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 4` | 2/40 | 5.0% | 50.0% | +0.61% | +0.27% (+0.58) | +0.19% (+0.36) | +0.13% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 2` | 5/120 | 4.2% | 40.0% | +0.42% | -0.28% (-0.46) | +0.25% (+0.22) | +0.12% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 3` | 5/120 | 4.2% | 40.0% | +0.42% | -0.28% (-0.46) | +0.25% (+0.22) | +0.12% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | `conv >= 4` | 4/120 | 3.3% | 25.0% | -1.16% | -0.28% (-0.46) | -0.36% (-0.59) | -0.44% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 2` | 7/40 | 17.5% | 14.3% | +0.24% | +0.03% (+0.58) | -1.89% (-0.81) | -2.15% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 3` | 7/40 | 17.5% | 14.3% | +0.24% | +0.03% (+0.58) | -1.89% (-0.81) | -2.15% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | `conv >= 4` | 4/40 | 10.0% | 0.0% | +0.91% | +0.00% (n/a) | -0.95% (-0.85) | -1.11% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -0.43% | +0.02% | +0.79% (+0.17) | -4.10% (-0.47) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.69% | -0.25% | -0.20% (-0.03) | -6.48% (-0.75) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.95% | -0.51% | -1.17% (-0.23) | -8.80% (-1.04) | -2.32% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -0.41% | +0.15% | +1.32% (+0.50) | -2.04% (-0.43) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -0.72% | -0.16% | +0.91% (+0.34) | -3.51% (-0.75) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.03% | -0.47% | +0.50% (+0.18) | -4.96% (-1.07) | -1.45% |
| Full-Desk (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -0.01% | +0.91% | -0.30% (-0.10) | -0.04% (-0.00) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -0.28% | +0.64% | -0.52% (-0.19) | -0.71% (-0.17) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.55% | +0.37% | -0.75% (-0.28) | -1.38% (-0.33) | -0.67% |
| Single-LLM (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -0.45% | +1.50% | +0.77% (+0.63) | -0.49% (-0.31) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -0.80% | +1.14% | +0.74% (+0.61) | -0.88% (-0.53) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.16% | +0.79% | +0.71% (+0.60) | -1.27% (-0.73) | -0.39% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.44% | -0.00% | +5.14% (+0.43) | +5.14% (+0.43) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.16% | -0.28% | +1.74% (+0.16) | +1.74% (+0.16) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -0.11% | -0.55% | -1.56% (-0.11) | -1.56% (-0.11) | -3.30% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | -0.18% | -0.22% | +1.41% (+0.17) | -2.29% (-0.27) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | -0.46% | -0.49% | -0.85% (-0.08) | -5.47% (-0.67) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -0.73% | -0.77% | -3.05% (-0.33) | -8.56% (-1.07) | -3.09% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -0.77% | -0.16% | -0.22% (-0.09) | -1.47% (-0.54) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -1.07% | -0.46% | -0.47% (-0.19) | -2.02% (-0.78) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.36% | -0.75% | -0.72% (-0.29) | -2.57% (-1.03) | -0.55% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -0.62% | +1.34% | +0.33% (+0.71) | -0.56% (-0.24) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -0.96% | +1.00% | +0.30% (+0.67) | -0.87% (-0.35) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.31% | +0.65% | +0.27% (+0.63) | -1.18% (-0.45) | -0.31% |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | +0.75% | +0.67% | -0.23% (-0.40) | +0.37% (+0.30) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | +0.50% | +0.42% | -0.28% (-0.46) | +0.25% (+0.22) | — |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | +0.25% | +0.17% | -0.32% (-0.52) | +0.12% (+0.12) | -0.12% |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Gross (0x: 0/0 bps) | 0 / 0 | -2.35% | +0.60% | +0.05% (+0.58) | -1.64% (-0.78) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Standard (1x: 15/40 bps) | 15 / 40 | -2.71% | +0.24% | +0.03% (+0.58) | -1.89% (-0.81) | — |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | Stressed (2x: 30/80 bps) | 30 / 80 | -3.08% | -0.12% | +0.02% (+0.58) | -2.15% (-0.83) | -0.25% |

## 14. Alpha-Desk + Risk-Overlay Gate Diagnostics (5d & 20d)

| Cohort | Horizon | Eval | Passed (%) | Gated (%) | VIX>=20 | high_vix_gate | risk_officer_veto | cost_hurdle_gate | insufficient_alpha_quorum | alpha_opposition | low_alpha_conviction | Other Gates |
|---|---|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 5d Short | 120 | 5 (4.2%) | 115 (95.8%) | 40 | 2 | 0 | 0 | 63 | 0 | 8 | alpha_tie:2, insufficient_alpha_weighted_share:4, no_alpha_directional_votes:36 |
| Full-Desk (Track 1B Unblinded, Alpha-Risk-Overlay) | 20d Medium | 120 | 37 (30.8%) | 83 (69.2%) | 40 | 8 | 0 | 0 | 30 | 1 | 14 | alpha_tie:3, insufficient_alpha_weighted_share:5, no_alpha_directional_votes:22 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 5d Short | 40 | 7 (17.5%) | 33 (82.5%) | 0 | 0 | 0 | 0 | 13 | 0 | 2 | no_alpha_directional_votes:18 |
| Full-Desk (Track 1A Blinded --anonymize, Alpha-Risk-Overlay) | 20d Medium | 40 | 12 (30.0%) | 28 (70.0%) | 0 | 0 | 0 | 0 | 6 | 0 | 6 | no_alpha_directional_votes:16 |
