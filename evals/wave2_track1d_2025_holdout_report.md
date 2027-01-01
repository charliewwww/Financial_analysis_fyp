# MarketPulse Institutional Backtest Report — gemini-helium-medium

> **LLM Pretraining Knowledge-Cutoff Caveat:** Unblinded historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare Track 1B (Unblinded) against Track 1A (Blinded `--anonymize`) in Section 7 and track strictly prospective live weekly calls in the Track 2 Frozen Ledger.

> Generated: `2027-01-01T04:36:58+00:00` · `git_sha=6882f00c903a` · `execution=next_open` · `frictions=15 bps US / 40 bps HKEX` · `bootstrap B=5000` (`block_L=2`, `seed=42`)

> Universe (10): `0700.HK, 1211.HK, 1299.HK, 3690.HK, 9988.HK, AAPL, LLY, MSFT, NVDA, TSLA` · Cutoffs (10): `2025-01-17, 2025-02-21, 2025-03-28, 2025-05-02, 2025-06-06, 2025-07-11, 2025-08-15, 2025-09-19, 2025-10-24, 2025-11-28`

## 1. Executive Scorecard — Intent-to-Treat & Abstention Reliability

| Cohort | Att | Comp | Fail | Unp | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | ITT Hit | Always-Bull | Sel. Lift | 95% Wilson CI | p vs Coin | p vs Bull | Net Excess |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 26.0% | 74.0% | 43.94 | 44.6% (33/74) | 33.0% | 53.0% | -8.4% | [33.8%, 55.9%] | 0.416 | 0.045 | -0.64% |
| Single-LLM (Track 1B Unblinded) | 100 | 100 | 0 | 0 | 41.0% | 36.0% | 36.93 | 36.1% (13/36) | 22.0% | 53.0% | -16.9% | [22.5%, 52.4%] | 0.133 | 0.001 | -1.25% |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | 32 | 0 | 0 | 12.5% | 87.5% | 17.36 | 46.4% (13/28) | 40.6% | 50.0% | -3.6% | [29.5%, 64.2%] | 0.851 | 0.456 | +0.77% |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | 32 | 0 | 0 | 34.4% | 31.2% | 13.98 | 30.0% (3/10) | 15.6% | 50.0% | -20.0% | [10.8%, 60.3%] | 0.344 | 0.101 | -1.06% |
| Always-Bullish Baseline | 100 | 100 | 0 | 0 | 0.0% | 100.0% | 52.63 | 53.0% (53/100) | 53.0% | 53.0% | +0.0% | [43.3%, 62.5%] | 0.617 | 1.000 | -0.25% |
| Prior-1W Momentum Baseline | 100 | 100 | 0 | 0 | 1.0% | 99.0% | 52.37 | 52.5% (52/99) | 52.0% | 53.0% | -0.5% | [42.8%, 62.1%] | 0.688 | 1.000 | -0.67% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 100 | 100 | 0 | 0 | 66.0% | 11.0% | 25.61 | 45.5% (5/11) | 12.0% | 53.0% | -7.5% | [21.3%, 72.0%] | 1.000 | 1.000 | -1.23% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 32 | 32 | 0 | 0 | 68.8% | 21.9% | 8.4 | 28.6% (2/7) | 9.4% | 50.0% | -21.4% | [8.2%, 64.1%] | 0.453 | 0.146 | +0.10% |

## 2. Date-Clustered & Moving-Block Bootstrap Significance

| Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-sided p (>0) | Two-sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -12.2% | [-46.6%, +25.9%] | 0.7510 | 0.5427 | 10 (74) |
| Full-Desk (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -12.2% | [-43.8%, +27.0%] | 0.7409 | 0.5571 | 10 (74) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -0.64% | [-1.63%, +0.33%] | 0.9026 | 0.1952 | 10 (74) |
| Full-Desk (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -0.64% | [-1.73%, +0.53%] | 0.8658 | 0.2687 | 10 (74) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -27.8% | [-62.5%, +21.4%] | 0.8920 | 0.2615 | 10 (36) |
| Single-LLM (Track 1B Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -27.8% | [-58.1%, +24.1%] | 0.8736 | 0.2947 | 10 (36) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Cluster (L=1) | -1.25% | [-2.90%, +0.53%] | 0.9250 | 0.1504 | 10 (36) |
| Single-LLM (Track 1B Unblinded) | Net Excess Return | Block (L=2) | -1.25% | [-2.52%, +0.29%] | 0.9524 | 0.0956 | 10 (36) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -7.1% | [-46.2%, +27.6%] | 0.6787 | 0.9242 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -7.1% | [-46.2%, +0.0%] | 1.0000 | 0.2304 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | +0.77% | [-0.11%, +1.62%] | 0.0440 | 0.0880 | 4 (28) |
| Full-Desk (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | +0.77% | [-0.11%, +1.07%] | 0.1126 | 0.2252 | 4 (28) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Cluster (L=1) | -30.0% | [-100.0%, +80.0%] | 0.6975 | 0.7395 | 4 (10) |
| Single-LLM (Track 1A Blinded --anonymize) | Hit Lift vs Always-Bull | Block (L=2) | -30.0% | [-83.3%, -25.0%] | 1.0000 | 0.0004 | 4 (10) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Cluster (L=1) | -1.06% | [-3.83%, +3.91%] | 0.6287 | 0.7431 | 4 (10) |
| Single-LLM (Track 1A Blinded --anonymize) | Net Excess Return | Block (L=2) | -1.06% | [-3.46%, -0.45%] | 1.0000 | 0.0004 | 4 (10) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [+0.0%, +0.0%] | 1.0000 | 1.0000 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Cluster (L=1) | -0.25% | [-1.13%, +0.62%] | 0.7103 | 0.5799 | 10 (100) |
| Always-Bullish Baseline | Net Excess Return | Block (L=2) | -0.25% | [-1.22%, +0.72%] | 0.6057 | 0.7890 | 10 (100) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-19.4%, +22.0%] | 0.5311 | 1.0000 | 10 (99) |
| Prior-1W Momentum Baseline | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [-17.5%, +25.0%] | 0.4941 | 0.9882 | 10 (99) |
| Prior-1W Momentum Baseline | Net Excess Return | Cluster (L=1) | -0.67% | [-1.80%, +0.56%] | 0.8662 | 0.2679 | 10 (99) |
| Prior-1W Momentum Baseline | Net Excess Return | Block (L=2) | -0.67% | [-1.41%, +0.36%] | 0.8394 | 0.3215 | 10 (99) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-50.0%, +45.5%] | 0.6151 | 1.0000 | 7 (11) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [-57.1%, +25.0%] | 0.7796 | 0.8350 | 7 (11) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Cluster (L=1) | -1.23% | [-4.78%, +0.95%] | 0.8404 | 0.3195 | 7 (11) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Net Excess Return | Block (L=2) | -1.23% | [-6.07%, +0.11%] | 0.9570 | 0.0864 | 7 (11) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Cluster (L=1) | -28.6% | [-100.0%, +100.0%] | 0.7481 | 0.7882 | 3 (7) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Hit Lift vs Always-Bull | Block (L=2) | -28.6% | [-88.9%, +0.0%] | 1.0000 | 0.5111 | 3 (7) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Cluster (L=1) | +0.10% | [-2.71%, +4.77%] | 0.4047 | 0.8094 | 3 (7) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Net Excess Return | Block (L=2) | +0.10% | [-1.67%, +1.62%] | 0.4909 | 0.9818 | 3 (7) |

## 3. Cross-Sectional & Pooled Rank IC (Spearman) + ICIR

| Cohort | N Pooled | Pooled Rank IC | Pooled p | Dates Scored | Mean X-Sec IC | Std X-Sec IC | ICIR | % Pos IC Dates |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | -0.1590 | 0.1141 | 10 | -0.1774 | 0.3529 | -0.503 | 20.0% |
| Single-LLM (Track 1B Unblinded) | 100 | -0.1753 | 0.0810 | 10 | -0.2183 | 0.3512 | -0.622 | 40.0% |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | -0.0933 | 0.6115 | 4 | -0.0119 | 0.2401 | -0.050 | 50.0% |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | -0.0691 | 0.7070 | 4 | -0.0510 | 0.1995 | -0.255 | 25.0% |
| Always-Bullish Baseline | 0 | n/a | n/a | 0 | n/a | n/a | n/a | n/a |
| Prior-1W Momentum Baseline | 100 | +0.0068 | 0.9464 | 10 | -0.1491 | 0.2963 | -0.503 | 20.0% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 34 | -0.1018 | 0.5668 | 7 | -0.4122 | 0.3800 | -1.085 | 14.3% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 10 | -0.3333 | 0.3466 | 2 | -0.0500 | 0.6364 | -0.079 | 50.0% |

## 4. Probability Calibration & Brier Skill Score

| Cohort | N | Brier | Clim. Brier | BSS | ECE | Bin `<0.40` (Pred / Actual, n) | Bin `0.40-0.60` (Pred / Actual, n) | Bin `>0.60` (Pred / Actual, n) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 100 | 0.2592 | 0.2491 | -0.0405 | 0.0540 | 0.39 / 1.00 (1) | 0.48 / 0.53 (99) | n/a (0) |
| Single-LLM (Track 1B Unblinded) | 100 | 0.2621 | 0.2491 | -0.0522 | 0.0561 | 0.38 / 1.00 (1) | 0.47 / 0.53 (99) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize) | 32 | 0.2606 | 0.2500 | -0.0424 | 0.0266 | n/a (0) | 0.47 / 0.50 (32) | n/a (0) |
| Single-LLM (Track 1A Blinded --anonymize) | 32 | 0.2647 | 0.2500 | -0.0588 | 0.0213 | 0.38 / 1.00 (1) | 0.48 / 0.48 (31) | n/a (0) |
| Always-Bullish Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Prior-1W Momentum Baseline | 0 | n/a | n/a | n/a | n/a | n/a (0) | n/a (0) | n/a (0) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 34 | 0.2549 | 0.2491 | -0.0231 | 0.0466 | 0.39 / 1.00 (1) | 0.49 / 0.52 (33) | n/a (0) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 10 | 0.2692 | 0.2400 | -0.1217 | 0.0571 | n/a (0) | 0.46 / 0.40 (10) | n/a (0) |

## 5. Conviction Monotonicity (Low 1–2 / Med 3 / High 4–5)

| Cohort | Low (1–2) Hit / Net Ex (n) | Med (3) Hit / Net Ex (n) | High (4–5) Hit / Net Ex (n) | Spearman (Conv vs Hit) | Spearman (Conv vs Net Ex) | Monotonic Hit |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 42.9% / +1.05% (7) | 53.6% / -0.43% (28) | 38.5% / -1.10% (39) | -0.092 | -0.093 | False |
| Single-LLM (Track 1B Unblinded) | 37.2% / -1.11% (43) | 37.5% / -1.43% (16) | n/a (0) | +0.003 | -0.086 | True |
| Full-Desk (Track 1A Blinded --anonymize) | 60.0% / +1.38% (5) | 66.7% / +2.14% (9) | 28.6% / -0.33% (14) | -0.372 | -0.263 | False |
| Single-LLM (Track 1A Blinded --anonymize) | 23.1% / +0.24% (13) | 28.6% / -1.72% (7) | 0.0% / +0.99% (1) | +0.000 | +0.150 | False |
| Always-Bullish Baseline | n/a (0) | 53.0% / -0.25% (100) | n/a (0) | n/a | n/a | None |
| Prior-1W Momentum Baseline | n/a (0) | 52.5% / -0.67% (99) | n/a (0) | n/a | n/a | None |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 30.4% / n/a (23) | 55.6% / +0.07% (9) | 0.0% / -7.07% (2) | +0.107 | -0.596 | False |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 33.3% / n/a (3) | 20.0% / -2.08% (5) | 50.0% / +5.52% (2) | +0.083 | +0.791 | False |

## 6. Equal-Weighted Portfolio Metrics (After 15 bps US / 40 bps HKEX Frictions)

| Cohort | Strategy | Periods | Compounded Ret | Ann. Sharpe | Max DD | Trades | Avg Friction | Net Alpha vs Bench | Info Ratio |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Long-Only (L/O) | 10 | -0.20% | -0.353 | 0.46% | 9 | 28.9 bps | +6.05% | +0.394 |
| Full-Desk (Track 1B Unblinded) | Long/Short (L/S) | 10 | +0.12% | +0.073 | 12.39% | 74 | 27.2 bps | +6.37% | +0.237 |
| Equal-Weighted Benchmark | B&H (2800.HK/SPY) | 10 | -6.25% | -0.410 | 13.26% | 0 | 0.0 bps | +0.00% | n/a |
| Single-LLM (Track 1B Unblinded) | Long-Only (L/O) | 10 | -0.07% | -0.415 | 0.15% | 2 | 40.0 bps | +6.18% | +0.404 |
| Single-LLM (Track 1B Unblinded) | Long/Short (L/S) | 10 | -5.06% | -0.740 | 8.78% | 36 | 28.9 bps | +1.20% | +0.029 |
| Full-Desk (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | +1.13% | +1.019 | 0.32% | 6 | 23.3 bps | -3.23% | -1.038 |
| Full-Desk (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -0.08% | +0.001 | 3.36% | 28 | 27.5 bps | -4.44% | -0.482 |
| Single-LLM (Track 1A Blinded --anonymize) | Long-Only (L/O) | 4 | -0.18% | -0.989 | 0.18% | 1 | 40.0 bps | -4.54% | -1.088 |
| Single-LLM (Track 1A Blinded --anonymize) | Long/Short (L/S) | 4 | -3.58% | -0.584 | 5.69% | 10 | 32.5 bps | -7.94% | -0.771 |
| Always-Bullish Baseline | Long-Only (L/O) | 10 | -8.96% | -0.500 | 17.46% | 100 | 27.5 bps | -2.70% | -0.549 |
| Always-Bullish Baseline | Long/Short (L/S) | 10 | -8.96% | -0.500 | 17.46% | 100 | 27.5 bps | -2.70% | -0.549 |
| Prior-1W Momentum Baseline | Long-Only (L/O) | 10 | -4.08% | -0.534 | 7.57% | 69 | 29.1 bps | +2.17% | +0.185 |
| Prior-1W Momentum Baseline | Long/Short (L/S) | 10 | -0.16% | +0.020 | 6.16% | 99 | 27.4 bps | +6.10% | +0.309 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long-Only (L/O) | 10 | -0.31% | -1.095 | 0.31% | 3 | 31.7 bps | +5.94% | +0.386 |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Long/Short (L/S) | 10 | +0.32% | +0.106 | 2.60% | 11 | 26.4 bps | +6.57% | +0.348 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long-Only (L/O) | 4 | -0.18% | -0.989 | 0.18% | 1 | 40.0 bps | -4.54% | -1.088 |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Long/Short (L/S) | 4 | -1.59% | -0.428 | 3.02% | 7 | 32.9 bps | -5.95% | -0.756 |

## 7. Paired Ablation & Blinding Diff (Matched Ticker × Cutoff Cells)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Paired Boot Δ Hit 95% CI | Paired Boot Δ Net Ex (95% CI) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Unblinded) vs Single-LLM (Unblinded) | 100 | 51 | 39.2% | 33.3% | +5.9% | 6/3 (p=0.5078) | [-5.0%, +17.3%] | +0.00% [+0.00%, +0.00%] | 54.0% | 0.0% | — |
| Full-Desk (Unblinded) vs Always-Bullish | 100 | 74 | 44.6% | 56.8% | -12.2% | 28/37 (p=0.3211) | [-47.1%, +26.7%] | -0.76% [-2.78%, +1.17%] | 9.0% | 87.8% | — |
| Full-Desk (Unblinded) vs Prior-1W Momentum | 100 | 73 | 45.2% | 52.0% | -6.9% | 19/24 (p=0.5424) | [-27.5%, +11.5%] | +0.18% [-0.98%, +1.31%] | 30.0% | 58.9% | — |
| Single-LLM (Unblinded) vs Always-Bullish | 100 | 59 | 37.3% | 57.6% | -20.3% | 16/28 (p=0.0961) | [-42.7%, +12.0%] | -1.88% [-5.12%, +1.67%] | 2.0% | 94.4% | — |
| Single-LLM (Unblinded) vs Prior-1W Momentum | 100 | 58 | 37.9% | 51.7% | -13.8% | 12/20 (p=0.2153) | [-31.7%, +6.0%] | -0.53% [-2.29%, +1.54%] | 14.0% | 60.0% | — |
| Full-Desk (Blinded) vs Single-LLM (Blinded) | 32 | 20 | 40.0% | 20.0% | +20.0% | 5/1 (p=0.2188) | [+12.5%, +25.0%] | +0.00% [+0.00%, +0.00%] | 40.6% | 0.0% | — |
| Full-Desk (Unblinded) vs Full-Desk (Blinded) | 32 | 24 | 33.3% | 41.7% | -8.3% | 1/3 (p=0.6250) | [-30.0%, +7.7%] | -0.53% [-1.56%, +0.20%] | 75.0% | 16.7% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| Single-LLM (Unblinded) vs Single-LLM (Blinded) | 32 | 13 | 46.2% | 30.8% | +15.4% | 2/0 (p=0.5000) | [+0.0%, +33.3%] | +0.00% [+0.00%, +0.00%] | 46.9% | 0.0% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |

## 8. Specialist Breakdown & Deterministic Validation / Quality Gate Audit

| Cohort | Val Clean Pass % | Val Hard Fail % | Num Discrepancies (Hard) | Qual Clean Pass % | Qual Hard Fail % | Quality Issue Codes |
|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 39.0% | 50.0% | 92 (59) | 100.0% | 0.0% | none |
| Single-LLM (Track 1B Unblinded) | 94.0% | 6.0% | 7 (7) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize) | 59.4% | 9.4% | 14 (3) | 100.0% | 0.0% | none |
| Single-LLM (Track 1A Blinded --anonymize) | 100.0% | 0.0% | 0 (0) | 100.0% | 0.0% | none |
| Always-Bullish Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Prior-1W Momentum Baseline | n/a | n/a | 0 (0) | n/a | n/a | none |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 39.0% | 50.0% | 92 (59) | 100.0% | 0.0% | none |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 59.4% | 9.4% | 14 (3) | 100.0% | 0.0% | none |

### Specialist Votes — Full-Desk (Track 1B Unblinded)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 32.0% | 31 | 32.3% | -1.12% | 88.0% | 0 |
| Risk Analyst | 100 | 0 | 13.0% | 57 | 45.6% | -0.56% | 86.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 41.0% | 24 | 33.3% | -1.23% | 88.0% | 0 |
| Value Analyst | 100 | 0 | 70.0% | 26 | 38.5% | -1.34% | 54.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 32 | 0 | 3.1% | 10 | 20.0% | -1.09% | 100.0% | 0 |
| Risk Analyst | 32 | 0 | 6.2% | 26 | 42.3% | +0.33% | 81.2% | 0 |
| Supply Chain Analyst | 32 | 0 | 56.2% | 7 | 42.9% | -0.25% | 93.8% | 0 |
| Value Analyst | 32 | 0 | 71.9% | 6 | 33.3% | -0.65% | 81.2% | 0 |

### Specialist Votes — Full-Desk (Track 1B Unblinded, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 100 | 0 | 32.0% | 31 | 32.3% | -1.12% | 88.0% | 0 |
| Risk Analyst | 100 | 0 | 13.0% | 57 | 45.6% | -0.56% | 86.0% | 0 |
| Supply Chain Analyst | 100 | 0 | 41.0% | 24 | 33.3% | -1.23% | 88.0% | 0 |
| Value Analyst | 100 | 0 | 70.0% | 26 | 38.5% | -1.34% | 54.0% | 0 |

### Specialist Votes — Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated)

| Specialist | Total | Unparsed | NO_EDGE % | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Val Clean Pass % | Qual Hard Fails |
|---|---|---|---|---|---|---|---|---|
| Momentum Analyst | 32 | 0 | 3.1% | 10 | 20.0% | -1.09% | 100.0% | 0 |
| Risk Analyst | 32 | 0 | 6.2% | 26 | 42.3% | +0.33% | 81.2% | 0 |
| Supply Chain Analyst | 32 | 0 | 56.2% | 7 | 42.9% | -0.25% | 93.8% | 0 |
| Value Analyst | 32 | 0 | 71.9% | 6 | 33.3% | -0.65% | 81.2% | 0 |

## 9. Market Breakdown (US 15 bps vs HKEX 40 bps)

| Cohort | Market | Friction | Dir. Graded | Dir. Hit Rate | Avg Net Excess | L/S Comp. Ret | L/O Comp. Ret |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | US | 15 bps | 38 | 39.5% | -0.61% | +0.98% | -0.22% |
| Full-Desk (Track 1B Unblinded) | HK | 40 bps | 36 | 50.0% | -0.68% | -1.02% | -0.19% |
| Single-LLM (Track 1B Unblinded) | US | 15 bps | 16 | 25.0% | -1.06% | -4.31% | +0.00% |
| Single-LLM (Track 1B Unblinded) | HK | 40 bps | 20 | 45.0% | -1.41% | -5.98% | -0.14% |
| Full-Desk (Track 1A Blinded --anonymize) | US | 15 bps | 14 | 57.1% | +1.98% | +5.23% | +2.98% |
| Full-Desk (Track 1A Blinded --anonymize) | HK | 40 bps | 14 | 35.7% | -0.45% | -5.26% | -0.71% |
| Single-LLM (Track 1A Blinded --anonymize) | US | 15 bps | 3 | 33.3% | -1.36% | -1.99% | +0.00% |
| Single-LLM (Track 1A Blinded --anonymize) | HK | 40 bps | 7 | 28.6% | -0.92% | -5.17% | -0.37% |
| Always-Bullish Baseline | US | 15 bps | 50 | 56.0% | -0.01% | -6.65% | -6.65% |
| Always-Bullish Baseline | HK | 40 bps | 50 | 50.0% | -0.50% | -11.46% | -11.46% |
| Prior-1W Momentum Baseline | US | 15 bps | 50 | 60.0% | +0.36% | +12.11% | +3.79% |
| Prior-1W Momentum Baseline | HK | 40 bps | 49 | 44.9% | -1.72% | -11.64% | -11.60% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | US | 15 bps | 6 | 33.3% | -1.30% | -0.58% | -0.48% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | HK | 40 bps | 5 | 60.0% | -1.15% | +1.17% | -0.14% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | US | 15 bps | 2 | 50.0% | +5.12% | +1.94% | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | HK | 40 bps | 5 | 20.0% | -1.92% | -5.06% | -0.37% |

## 10. Multi-Horizon Scorecard (5d Short vs 20d Medium)

| Cohort | Horizon | Dir. Graded | Dir. Hit Rate | Avg Net Excess | Boot Net Ex 95% CI | Pooled Rank IC | ICIR | Brier / BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | 5d Short | 74 | 44.6% | -0.64% | [-1.63%, +0.33%] | -0.1590 | -0.503 | 0.2592 / -0.041 | -0.20% (-0.35) | +0.12% (+0.07) |
| Full-Desk (Track 1B Unblinded) | 20d Medium | 87 | 52.9% | +0.61% | [-0.48%, +1.57%] | +0.0401 | +0.262 | 0.2521 / -0.012 | +7.26% (+1.14) | -1.26% (-0.15) |
| Single-LLM (Track 1B Unblinded) | 5d Short | 36 | 36.1% | -1.25% | [-2.90%, +0.53%] | -0.1753 | -0.622 | 0.2621 / -0.052 | -0.07% (-0.41) | -5.06% (-0.74) |
| Single-LLM (Track 1B Unblinded) | 20d Medium | 72 | 54.2% | +0.70% | [-0.48%, +1.75%] | +0.0705 | +0.593 | 0.2509 / -0.007 | +7.48% (+1.25) | +2.44% (+0.52) |
| Full-Desk (Track 1A Blinded --anonymize) | 5d Short | 28 | 46.4% | +0.77% | [-0.11%, +1.62%] | -0.0933 | -0.050 | 0.2606 / -0.042 | +1.13% (+1.02) | -0.08% (+0.00) |
| Full-Desk (Track 1A Blinded --anonymize) | 20d Medium | 29 | 51.7% | +1.38% | [-0.42%, +3.05%] | +0.0927 | +0.129 | 0.2529 / -0.012 | +4.26% (+1.06) | +3.38% (+1.17) |
| Single-LLM (Track 1A Blinded --anonymize) | 5d Short | 10 | 30.0% | -1.06% | [-3.83%, +3.91%] | -0.0691 | -0.255 | 0.2647 / -0.059 | -0.18% (-0.99) | -3.58% (-0.58) |
| Single-LLM (Track 1A Blinded --anonymize) | 20d Medium | 19 | 47.4% | +0.77% | [-0.98%, +2.89%] | +0.0161 | -0.141 | 0.2612 / -0.045 | +4.26% (+1.06) | +2.17% (+1.01) |
| Always-Bullish Baseline | 5d Short | 100 | 53.0% | -0.25% | [-1.13%, +0.62%] | n/a | n/a | n/a | -8.96% (-0.50) | -8.96% (-0.50) |
| Always-Bullish Baseline | 20d Medium | 100 | 53.0% | -0.10% | [-1.54%, +1.28%] | n/a | n/a | n/a | +14.14% (+0.95) | +14.14% (+0.95) |
| Prior-1W Momentum Baseline | 5d Short | 99 | 52.5% | -0.67% | [-1.80%, +0.56%] | +0.0068 | -0.503 | n/a | -4.08% (-0.53) | -0.16% (+0.02) |
| Prior-1W Momentum Baseline | 20d Medium | 99 | 53.5% | +0.12% | [-1.43%, +1.71%] | +0.0360 | +0.295 | n/a | +14.20% (+1.18) | +13.73% (+1.21) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 5d Short | 11 | 45.5% | -1.23% | [-4.78%, +0.95%] | -0.1018 | -1.085 | 0.2549 / -0.023 | -0.31% (-1.09) | +0.32% (+0.11) |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | 20d Medium | 34 | 58.8% | +1.73% | [+0.22%, +4.43%] | +0.2472 | +0.425 | 0.2446 / +0.021 | +7.87% (+1.39) | +10.67% (+2.33) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 5d Short | 7 | 28.6% | +0.10% | [-2.71%, +4.77%] | -0.3333 | -0.079 | 0.2692 / -0.122 | -0.18% (-0.99) | -1.59% (-0.43) |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | 20d Medium | 14 | 57.1% | +1.90% | [-3.80%, +8.10%] | +0.2230 | +0.207 | 0.2439 / +0.024 | +4.75% (+1.28) | +4.96% (+0.86) |

## 11. Verdict Policy Sensitivity (Baseline vs Calibrated Quorum Gating)

| Track | Policy | NO_EDGE % | Active Cov | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Baseline | 26.0% | 74.0% | 74 | 44.6% | -0.64% | -0.91% | -0.20% (-0.35) | +0.12% (+0.07) | 12.39% |
| Full-Desk (Track 1B Unblinded) | Calibrated Quorum | 66.0% | 11.0% | 11 | 45.5% | -1.23% | -1.50% | -0.31% (-1.09) | +0.32% (+0.11) | 2.60% |
| Full-Desk (Track 1A Blinded) | Baseline | 12.5% | 87.5% | 28 | 46.4% | +0.77% | +0.49% | +1.13% (+1.02) | -0.08% (+0.00) | 3.36% |
| Full-Desk (Track 1A Blinded) | Calibrated Quorum | 68.8% | 21.9% | 7 | 28.6% | +0.10% | -0.23% | -0.18% (-0.99) | -1.59% (-0.43) | 3.02% |

## 12. Regime-Stratified Breakdown & Conviction Threshold Frontier

### Volatility (VIX) & Enrichment (SEC XBRL Fundamentals vs Technical-Only) Regimes

| Cohort | Dimension | Regime | N Cells | Dir. Graded | Dir. Hit Rate | Avg Net Ex (1x) | Avg Net Ex (2x) | L/O Comp | L/S Comp |
|---|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 20 | 18 | 55.6% | +0.17% | -0.10% | +0.00% | +7.15% |
| Full-Desk (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 80 | 56 | 41.1% | -0.90% | -1.18% | -0.20% | -6.56% |
| Full-Desk (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 74 | 44.6% | -0.64% | -0.91% | -0.20% | +0.12% |
| Single-LLM (Track 1B Unblinded) | VIX | High-VIX (VIX >= 20) | 20 | 10 | 40.0% | -1.16% | -1.46% | +0.00% | -0.22% |
| Single-LLM (Track 1B Unblinded) | VIX | Calm-VIX (VIX < 20) | 80 | 26 | 34.6% | -1.29% | -1.57% | -0.07% | -4.85% |
| Single-LLM (Track 1B Unblinded) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 36 | 36.1% | -1.25% | -1.54% | -0.07% | -5.06% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | High-VIX (VIX >= 20) | 8 | 8 | 25.0% | +0.10% | -0.18% | +0.98% | -2.95% |
| Full-Desk (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 24 | 20 | 55.0% | +1.04% | +0.76% | +0.14% | +2.95% |
| Full-Desk (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 32 | 28 | 46.4% | +0.77% | +0.49% | +1.13% | -0.08% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | High-VIX (VIX >= 20) | 8 | 5 | 0.0% | -3.61% | -3.96% | +0.00% | -4.88% |
| Single-LLM (Track 1A Blinded --anonymize) | VIX | Calm-VIX (VIX < 20) | 24 | 5 | 60.0% | +1.50% | +1.20% | -0.18% | +1.37% |
| Single-LLM (Track 1A Blinded --anonymize) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 32 | 10 | 30.0% | -1.06% | -1.38% | -0.18% | -3.58% |
| Always-Bullish Baseline | VIX | High-VIX (VIX >= 20) | 20 | 20 | 45.0% | -0.40% | -0.68% | -9.85% | -9.85% |
| Always-Bullish Baseline | VIX | Calm-VIX (VIX < 20) | 80 | 80 | 55.0% | -0.21% | -0.49% | +0.99% | +0.99% |
| Always-Bullish Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 100 | 53.0% | -0.25% | -0.53% | -8.96% | -8.96% |
| Prior-1W Momentum Baseline | VIX | High-VIX (VIX >= 20) | 20 | 20 | 75.0% | +1.05% | +0.77% | -0.36% | +8.59% |
| Prior-1W Momentum Baseline | VIX | Calm-VIX (VIX < 20) | 80 | 79 | 46.8% | -1.10% | -1.38% | -3.73% | -8.06% |
| Prior-1W Momentum Baseline | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 99 | 52.5% | -0.67% | -0.94% | -4.08% | -0.16% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 20 | 3 | 66.7% | -1.72% | -1.96% | +0.00% | +1.56% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 80 | 8 | 37.5% | -1.05% | -1.32% | -0.31% | -1.23% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 100 | 11 | 45.5% | -1.23% | -1.50% | -0.31% | +0.32% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | High-VIX (VIX >= 20) | 8 | 4 | 0.0% | -1.54% | -1.88% | +0.00% | -2.84% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | VIX | Calm-VIX (VIX < 20) | 24 | 3 | 66.7% | +2.28% | +1.96% | -0.18% | +1.29% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Fundamentals | Fundamental-Enriched (SEC XBRL Present) | 32 | 7 | 28.6% | +0.10% | -0.23% | -0.18% | -1.59% |

### Conviction Threshold Frontier (`conv >= 2`, `>= 3`, `>= 4`)

| Cohort | Threshold | Active Calls | Coverage % | Active Hit Rate | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | L/S Comp (2x bps) |
|---|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | `conv >= 2` | 74/100 | 74.0% | 44.6% | -0.64% | -0.20% (-0.35) | +0.12% (+0.07) | -1.88% |
| Full-Desk (Track 1B Unblinded) | `conv >= 3` | 67/100 | 67.0% | 44.8% | -0.82% | -0.06% (-0.11) | -1.08% (-0.02) | -2.92% |
| Full-Desk (Track 1B Unblinded) | `conv >= 4` | 39/100 | 39.0% | 38.5% | -1.10% | -0.53% (-1.58) | -4.23% (-0.56) | -5.29% |
| Single-LLM (Track 1B Unblinded) | `conv >= 2` | 36/100 | 36.0% | 36.1% | -1.25% | -0.07% (-0.41) | -5.06% (-0.74) | -6.05% |
| Single-LLM (Track 1B Unblinded) | `conv >= 3` | 16/100 | 16.0% | 37.5% | -1.43% | -0.07% (-0.41) | -1.89% (-0.46) | -2.32% |
| Single-LLM (Track 1B Unblinded) | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 2` | 28/32 | 87.5% | 46.4% | +0.77% | +1.13% (+1.02) | -0.08% (+0.00) | -1.04% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 3` | 23/32 | 71.9% | 43.5% | +0.63% | +0.19% (+0.40) | -1.30% (-0.18) | -2.16% |
| Full-Desk (Track 1A Blinded --anonymize) | `conv >= 4` | 14/32 | 43.8% | 28.6% | -0.33% | -0.18% (-0.99) | -3.50% (-0.74) | -4.00% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 2` | 10/32 | 31.2% | 30.0% | -1.06% | -0.18% (-0.99) | -3.58% (-0.58) | -3.98% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 3` | 8/32 | 25.0% | 25.0% | -1.38% | -0.18% (-0.99) | -3.19% (-0.71) | -3.50% |
| Single-LLM (Track 1A Blinded --anonymize) | `conv >= 4` | 1/32 | 3.1% | 0.0% | +0.99% | +0.00% (n/a) | -0.43% (-0.99) | -0.48% |
| Always-Bullish Baseline | `conv >= 2` | 100/100 | 100.0% | 53.0% | -0.25% | -8.96% (-0.50) | -8.96% (-0.50) | -11.46% |
| Always-Bullish Baseline | `conv >= 3` | 100/100 | 100.0% | 53.0% | -0.25% | -8.96% (-0.50) | -8.96% (-0.50) | -11.46% |
| Always-Bullish Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Prior-1W Momentum Baseline | `conv >= 2` | 99/100 | 99.0% | 52.5% | -0.67% | -4.08% (-0.53) | -0.16% (+0.02) | -2.83% |
| Prior-1W Momentum Baseline | `conv >= 3` | 99/100 | 99.0% | 52.5% | -0.67% | -4.08% (-0.53) | -0.16% (+0.02) | -2.83% |
| Prior-1W Momentum Baseline | `conv >= 4` | 0/100 | 0.0% | n/a | n/a | +0.00% (n/a) | +0.00% (n/a) | +0.00% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 2` | 11/100 | 11.0% | 45.5% | -1.23% | -0.31% (-1.09) | +0.32% (+0.11) | +0.03% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 3` | 11/100 | 11.0% | 45.5% | -1.23% | -0.31% (-1.09) | +0.32% (+0.11) | +0.03% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | `conv >= 4` | 2/100 | 2.0% | 0.0% | -7.07% | +0.00% (n/a) | -1.86% (-1.38) | -1.89% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 2` | 7/32 | 21.9% | 28.6% | +0.10% | -0.18% (-0.99) | -1.59% (-0.43) | -1.88% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 3` | 7/32 | 21.9% | 28.6% | +0.10% | -0.18% (-0.99) | -1.59% (-0.43) | -1.88% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | `conv >= 4` | 2/32 | 6.2% | 50.0% | +5.52% | +0.00% (n/a) | +0.95% (+0.60) | +0.88% |

## 13. Transaction-Cost Stress Sensitivity (Gross 0x vs Standard 1x 15/40 bps vs Stressed 2x 30/80 bps)

| Cohort | Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sharpe) | L/S Comp (Sharpe) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|---|
| Full-Desk (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | +0.41% | -0.37% | +0.06% (+0.10) | +2.15% (+0.21) | — |
| Full-Desk (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | +0.14% | -0.64% | -0.20% (-0.35) | +0.12% (+0.07) | — |
| Full-Desk (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.13% | -0.91% | -0.46% (-0.81) | -1.88% (-0.07) | -1.99% |
| Single-LLM (Track 1B Unblinded) | Gross (0x: 0/0 bps) | 0 / 0 | -1.09% | -0.96% | +0.01% (+0.06) | -4.05% (-0.59) | — |
| Single-LLM (Track 1B Unblinded) | Standard (1x: 15/40 bps) | 15 / 40 | -1.38% | -1.25% | -0.07% (-0.41) | -5.06% (-0.74) | — |
| Single-LLM (Track 1B Unblinded) | Stressed (2x: 30/80 bps) | 30 / 80 | -1.67% | -1.54% | -0.15% (-0.79) | -6.05% (-0.88) | -1.00% |
| Full-Desk (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | +0.28% | +1.04% | +1.30% (+1.18) | +0.88% (+0.20) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | +0.00% | +0.77% | +1.13% (+1.02) | -0.08% (+0.00) | — |
| Full-Desk (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -0.27% | +0.49% | +0.95% (+0.85) | -1.04% (-0.20) | -0.96% |
| Single-LLM (Track 1A Blinded --anonymize) | Gross (0x: 0/0 bps) | 0 / 0 | -2.47% | -0.73% | -0.13% (-0.99) | -3.18% (-0.53) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Standard (1x: 15/40 bps) | 15 / 40 | -2.79% | -1.06% | -0.18% (-0.99) | -3.58% (-0.58) | — |
| Single-LLM (Track 1A Blinded --anonymize) | Stressed (2x: 30/80 bps) | 30 / 80 | -3.12% | -1.38% | -0.23% (-0.99) | -3.98% (-0.64) | -0.40% |
| Always-Bullish Baseline | Gross (0x: 0/0 bps) | 0 / 0 | -0.53% | +0.02% | -6.39% (-0.33) | -6.39% (-0.33) | — |
| Always-Bullish Baseline | Standard (1x: 15/40 bps) | 15 / 40 | -0.80% | -0.25% | -8.96% (-0.50) | -8.96% (-0.50) | — |
| Always-Bullish Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -1.08% | -0.53% | -11.46% (-0.67) | -11.46% (-0.67) | -2.50% |
| Prior-1W Momentum Baseline | Gross (0x: 0/0 bps) | 0 / 0 | +0.29% | -0.39% | -2.13% (-0.26) | +2.58% (+0.35) | — |
| Prior-1W Momentum Baseline | Standard (1x: 15/40 bps) | 15 / 40 | +0.02% | -0.67% | -4.08% (-0.53) | -0.16% (+0.02) | — |
| Prior-1W Momentum Baseline | Stressed (2x: 30/80 bps) | 30 / 80 | -0.26% | -0.94% | -6.00% (-0.81) | -2.83% (-0.31) | -2.67% |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | +0.60% | -0.97% | -0.22% (-0.78) | +0.61% (+0.19) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | +0.34% | -1.23% | -0.31% (-1.09) | +0.32% (+0.11) | — |
| Full-Desk (Track 1B Unblinded, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | +0.07% | -1.50% | -0.41% (-1.35) | +0.03% (+0.02) | -0.29% |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Gross (0x: 0/0 bps) | 0 / 0 | -1.45% | +0.42% | -0.13% (-0.99) | -1.31% (-0.36) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Standard (1x: 15/40 bps) | 15 / 40 | -1.77% | +0.10% | -0.18% (-0.99) | -1.59% (-0.43) | — |
| Full-Desk (Track 1A Blinded --anonymize, Quorum-Gated) | Stressed (2x: 30/80 bps) | 30 / 80 | -2.10% | -0.23% | -0.23% (-0.99) | -1.88% (-0.49) | -0.29% |
