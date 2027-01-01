# MarketPulse 3-Year Multi-Wave Pooled Meta-Analysis & Campaign Report (2024–2026)

> **LLM Pretraining Knowledge-Cutoff Caveat:** Historical cutoffs that precede a model's pretraining cutoff may reflect parametric memory rather than pure out-of-sample alpha. Compare unblinded pooled results against the matched `--anonymize` Blinding Meta-Analysis (Section 3) and strictly prospective live calls in the Frozen Weekly Ledger.

> Generated: `2027-01-01T05:13:49+00:00` · `git_sha=a2f5757730f1` · `waves=2024 Unseen Holdout (Track 1E), 2025 Unseen Holdout (Track 1D v2val), 2026 Enriched (Track 1C v2val)` · `cutoffs=30` · `tickers=10` · `unblinded_effective_n_5d=131.47` · `frictions=15/40 bps (1x)` & `30/80 bps (2x)` · `bootstrap B=10000` (`block_L=2`, `seed=42`) · `pooling_conservation=PASS`

## 1. Year-by-Year & 3-Year Pooled Executive Scorecards (5d & 20d)

### 1.1. 5-Trading-Day Short Horizon — 3-Year Pooled Scorecard

| Cohort | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Pooled — Full-Desk Baseline** | 280 | 22.5% | 76.1% | 131.47 | 44.1% (94/213) | [37.6%, 50.8%] | -0.64% | -0.92% | -0.1000 | 0.2567 / -0.031 | -0.07% (-0.01) | -18.24% (-0.54) | 22.12% |
| **Pooled — Full-Desk Calibrated Quorum** | 280 | 53.2% | 11.4% | 91.38 | 40.6% (13/32) | [25.5%, 57.7%] | -0.87% | -1.13% | -0.0802 | 0.2560 / -0.031 | +0.84% (+0.48) | -2.87% (-0.31) | 7.87% |
| **Pooled — Single-LLM** | 280 | 31.8% | 35.4% | 118.4 | 41.4% (41/99) | [32.2%, 51.3%] | -0.95% | -1.25% | -0.0976 | 0.2584 / -0.038 | +0.86% (+0.50) | -17.52% (-0.83) | 21.21% |
| **Pooled — Always-Bullish** | 280 | 0.0% | 100.0% | 152.32 | 53.2% (149/280) | [47.4%, 59.0%] | -0.04% | -0.32% | n/a | n/a | +3.40% (+0.15) | +3.40% (+0.15) | 19.26% |
| **Pooled — Prior-1W Momentum** | 280 | 0.4% | 99.6% | 152.06 | 51.2% (143/279) | [45.4%, 57.1%] | -0.45% | -0.72% | -0.0294 | n/a | +3.94% (+0.19) | -2.94% (-0.05) | 20.70% |
| **Pooled Benchmark** (2800.HK/SPY B&H) | 30p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +5.09% (+0.22) | — | 13.26% |

#### Year-by-Year Breakdown (5-Trading-Day Short Horizon)

| Wave / Year | Cohort | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2024 Unseen Holdout (Track 1E) | Full-Desk Baseline | 100 | 22.0% | 76.0% | 46.09 | 42.1% (32/76) | [31.6%, 53.3%] | -0.16% | -0.44% | -0.1013 | 0.2548 / -0.029 | +0.57% (+0.28) | -12.80% (-1.33) | 12.80% |
| 2024 Unseen Holdout (Track 1E) | Full-Desk Calibrated Quorum | 100 | 46.0% | 6.0% | 36.98 | 66.7% (4/6) | [30.0%, 90.3%] | +2.81% | +2.57% | -0.1206 | 0.2509 / -0.005 | +1.58% (+2.00) | +1.08% (+2.13) | 0.00% |
| 2024 Unseen Holdout (Track 1E) | Single-LLM | 100 | 22.0% | 33.0% | 45.32 | 48.5% (16/33) | [32.5%, 64.8%] | +0.07% | -0.23% | -0.0195 | 0.2533 / -0.023 | +1.41% (+1.69) | -7.08% (-0.85) | 8.49% |
| 2024 Unseen Holdout (Track 1E) | Always-Bullish | 100 | 0.0% | 100.0% | 52.63 | 55.0% (55/100) | [45.2%, 64.4%] | -0.14% | -0.42% | n/a | n/a | +9.62% (+0.75) | +9.62% (+0.75) | 4.76% |
| 2024 Unseen Holdout (Track 1E) | Prior-1W Momentum | 100 | 0.0% | 100.0% | 52.63 | 55.0% (55/100) | [45.2%, 64.4%] | +0.53% | +0.26% | +0.1475 | n/a | +11.84% (+0.93) | +11.98% (+0.95) | 3.33% |
| 2024 Unseen Holdout (Track 1E) | Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +11.68% (+1.35) | — | 2.75% |
| 2025 Unseen Holdout (Track 1D v2val) | Full-Desk Baseline | 100 | 26.0% | 74.0% | 43.94 | 46.0% (34/74) | [35.1%, 57.2%] | -0.63% | -0.91% | -0.1588 | 0.2593 / -0.041 | -0.06% (-0.11) | +0.37% (+0.09) | 12.39% |
| 2025 Unseen Holdout (Track 1D v2val) | Full-Desk Calibrated Quorum | 100 | 62.0% | 15.0% | 27.39 | 40.0% (6/15) | [19.8%, 64.2%] | -2.15% | -2.40% | -0.1959 | 0.2596 / -0.050 | -0.31% (-1.09) | -0.99% (-0.18) | 4.78% |
| 2025 Unseen Holdout (Track 1D v2val) | Single-LLM | 100 | 41.0% | 36.0% | 36.93 | 36.1% (13/36) | [22.5%, 52.4%] | -1.25% | -1.54% | -0.1753 | 0.2621 / -0.052 | -0.07% (-0.41) | -5.06% (-0.74) | 8.78% |
| 2025 Unseen Holdout (Track 1D v2val) | Always-Bullish | 100 | 0.0% | 100.0% | 52.63 | 53.0% (53/100) | [43.3%, 62.5%] | -0.25% | -0.53% | n/a | n/a | -8.96% (-0.50) | -8.96% (-0.50) | 17.46% |
| 2025 Unseen Holdout (Track 1D v2val) | Prior-1W Momentum | 100 | 1.0% | 99.0% | 52.37 | 52.5% (52/99) | [42.8%, 62.1%] | -0.67% | -0.94% | +0.0068 | n/a | -4.08% (-0.53) | -0.16% (+0.02) | 6.16% |
| 2025 Unseen Holdout (Track 1D v2val) | Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | -6.25% (-0.41) | — | 13.26% |
| 2026 Enriched (Track 1C v2val) | Full-Desk Baseline | 80 | 18.8% | 78.8% | 41.44 | 44.4% (28/63) | [32.9%, 56.7%] | -1.24% | -1.50% | -0.0676 | 0.2560 / -0.025 | -0.58% (-0.56) | -6.58% (-0.81) | 11.01% |
| 2026 Enriched (Track 1C v2val) | Full-Desk Calibrated Quorum | 80 | 51.2% | 13.8% | 27.02 | 27.3% (3/11) | [9.8%, 56.6%] | -1.14% | -1.40% | -0.1330 | 0.2594 / -0.055 | -0.43% (-1.55) | -2.95% (-1.89) | 3.29% |
| 2026 Enriched (Track 1C v2val) | Single-LLM | 80 | 32.5% | 37.5% | 36.15 | 40.0% (12/30) | [24.6%, 57.7%] | -1.70% | -2.01% | -0.1001 | 0.2600 / -0.041 | -0.47% (-1.75) | -6.50% (-0.94) | 10.69% |
| 2026 Enriched (Track 1C v2val) | Always-Bullish | 80 | 0.0% | 100.0% | 47.06 | 51.2% (41/80) | [40.5%, 61.9%] | +0.35% | +0.07% | n/a | n/a | +3.61% (+0.43) | +3.61% (+0.43) | 8.07% |
| 2026 Enriched (Track 1C v2val) | Prior-1W Momentum | 80 | 0.0% | 100.0% | 47.06 | 45.0% (36/80) | [34.6%, 55.9%] | -1.40% | -1.67% | -0.2537 | n/a | -3.11% (-1.11) | -13.19% (-1.99) | 15.49% |
| 2026 Enriched (Track 1C v2val) | Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +0.38% (+0.10) | — | 7.33% |

### 1.2. 20-Trading-Day Medium Horizon — 3-Year Pooled Scorecard

| Cohort | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Pooled — Full-Desk Baseline** | 280 | 0.7% | 83.6% | 151.73 | 50.8% (119/234) | [44.5%, 57.2%] | +0.15% | -0.12% | +0.0263 | 0.2547 / -0.019 | +9.58% (+0.43) | -5.75% (-0.17) | 14.75% |
| **Pooled — Full-Desk Calibrated Quorum** | 280 | 39.3% | 41.4% | 114.34 | 48.3% (56/116) | [39.4%, 57.3%] | -0.21% | -0.49% | -0.0274 | 0.2632 / -0.054 | +11.60% (+0.62) | -1.06% (-0.02) | 9.24% |
| **Pooled — Single-LLM** | 280 | 0.4% | 69.6% | 152.06 | 51.8% (101/195) | [44.8%, 58.7%] | +0.31% | +0.03% | +0.0230 | 0.2568 / -0.028 | +16.62% (+0.76) | -0.24% (+0.03) | 10.20% |
| **Pooled — Always-Bullish** | 280 | 0.0% | 100.0% | 152.32 | 51.1% (143/280) | [45.2%, 56.9%] | +0.16% | -0.11% | n/a | n/a | +32.21% (+0.64) | +32.21% (+0.64) | 12.95% |
| **Pooled — Prior-1W Momentum** | 280 | 0.4% | 99.6% | 152.06 | 52.3% (146/279) | [46.5%, 58.1%] | +0.34% | +0.06% | +0.0772 | n/a | +35.21% (+1.05) | +26.90% (+0.74) | 15.64% |
| **Pooled Benchmark** (2800.HK/SPY B&H) | 30p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +30.78% (+0.88) | — | 9.83% |

#### Year-by-Year Breakdown (20-Trading-Day Medium Horizon)

| Wave / Year | Cohort | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2024 Unseen Holdout (Track 1E) | Full-Desk Baseline | 100 | 0.0% | 75.0% | 52.63 | 49.3% (37/75) | [38.3%, 60.4%] | -0.23% | -0.51% | -0.0090 | 0.2534 / -0.017 | +4.75% (+0.50) | -4.55% (-0.62) | 8.44% |
| 2024 Unseen Holdout (Track 1E) | Full-Desk Calibrated Quorum | 100 | 37.0% | 35.0% | 40.8 | 48.6% (17/35) | [33.0%, 64.4%] | +0.89% | +0.60% | -0.0318 | 0.2596 / -0.041 | +4.02% (+0.52) | +2.73% (+0.39) | 5.93% |
| 2024 Unseen Holdout (Track 1E) | Single-LLM | 100 | 1.0% | 60.0% | 52.37 | 50.0% (30/60) | [37.7%, 62.3%] | +0.45% | +0.16% | -0.0120 | 0.2577 / -0.035 | +6.56% (+0.73) | -1.86% (-0.19) | 9.05% |
| 2024 Unseen Holdout (Track 1E) | Always-Bullish | 100 | 0.0% | 100.0% | 52.63 | 53.0% (53/100) | [43.3%, 62.5%] | +0.96% | +0.69% | n/a | n/a | +21.05% (+1.14) | +21.05% (+1.14) | 10.38% |
| 2024 Unseen Holdout (Track 1E) | Prior-1W Momentum | 100 | 0.0% | 100.0% | 52.63 | 55.0% (55/100) | [45.2%, 64.4%] | +1.23% | +0.95% | +0.1865 | n/a | +20.92% (+1.71) | +17.74% (+1.72) | 3.89% |
| 2024 Unseen Holdout (Track 1E) | Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +11.29% (+1.10) | — | 5.36% |
| 2025 Unseen Holdout (Track 1D v2val) | Full-Desk Baseline | 100 | 1.0% | 87.0% | 52.37 | 52.9% (46/87) | [42.5%, 63.0%] | +0.61% | +0.33% | +0.0494 | 0.2524 / -0.013 | +7.26% (+1.14) | -1.26% (-0.15) | 6.56% |
| 2025 Unseen Holdout (Track 1D v2val) | Full-Desk Calibrated Quorum | 100 | 40.0% | 43.0% | 39.53 | 53.5% (23/43) | [38.9%, 67.5%] | +0.44% | +0.16% | +0.0599 | 0.2539 / -0.017 | +7.87% (+1.39) | +5.82% (+1.37) | 2.10% |
| 2025 Unseen Holdout (Track 1D v2val) | Single-LLM | 100 | 0.0% | 72.0% | 52.63 | 54.2% (39/72) | [42.7%, 65.2%] | +0.70% | +0.43% | +0.0705 | 0.2509 / -0.007 | +7.48% (+1.25) | +2.44% (+0.52) | 3.77% |
| 2025 Unseen Holdout (Track 1D v2val) | Always-Bullish | 100 | 0.0% | 100.0% | 52.63 | 53.0% (53/100) | [43.3%, 62.5%] | -0.10% | -0.37% | n/a | n/a | +14.14% (+0.95) | +14.14% (+0.95) | 6.96% |
| 2025 Unseen Holdout (Track 1D v2val) | Prior-1W Momentum | 100 | 1.0% | 99.0% | 52.37 | 53.5% (53/99) | [43.8%, 63.0%] | +0.12% | -0.16% | +0.0360 | n/a | +14.20% (+1.18) | +13.73% (+1.21) | 4.74% |
| 2025 Unseen Holdout (Track 1D v2val) | Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +15.84% (+1.45) | — | 3.69% |
| 2026 Enriched (Track 1C v2val) | Full-Desk Baseline | 80 | 1.2% | 90.0% | 46.73 | 50.0% (36/72) | [38.8%, 61.3%] | +0.01% | -0.27% | -0.0232 | 0.2594 / -0.043 | -2.46% (-0.37) | +0.01% (+0.07) | 9.54% |
| 2026 Enriched (Track 1C v2val) | Full-Desk Calibrated Quorum | 80 | 41.2% | 47.5% | 34.02 | 42.1% (16/38) | [27.9%, 57.8%] | -1.96% | -2.23% | -0.1594 | 0.2800 / -0.120 | -0.54% (-0.11) | -8.99% (-1.45) | 9.24% |
| 2026 Enriched (Track 1C v2val) | Single-LLM | 80 | 0.0% | 78.8% | 47.06 | 50.8% (32/63) | [38.8%, 62.7%] | -0.26% | -0.56% | -0.0510 | 0.2630 / -0.058 | +1.82% (+0.37) | -0.78% (-0.03) | 8.98% |
| 2026 Enriched (Track 1C v2val) | Always-Bullish | 80 | 0.0% | 100.0% | 47.06 | 46.2% (37/80) | [35.8%, 57.1%] | -0.51% | -0.79% | n/a | n/a | -4.31% (-0.20) | -4.31% (-0.20) | 12.95% |
| 2026 Enriched (Track 1C v2val) | Prior-1W Momentum | 80 | 0.0% | 100.0% | 47.06 | 47.5% (38/80) | [36.9%, 58.3%] | -0.50% | -0.78% | -0.0519 | n/a | -2.09% (-0.52) | -5.23% (-0.37) | 15.26% |
| 2026 Enriched (Track 1C v2val) | Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +1.44% (+0.19) | — | 9.83% |

## 2. 3-Year Pooled Bootstrap Significance (Date-Clustered L=1 & Moving-Block L=2)

| Horizon | Cohort | Metric | Scheme | Observed | 95% Bootstrap CI | One-Sided p (>0) | Two-Sided p | Dates (N obs) |
|---|---|---|---|---|---|---|---|---|
| 5d | Full-Desk Baseline (Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -10.8% | [-29.7%, +9.0%] | 0.8649 | 0.2922 | 30 (213) |
| 5d | Full-Desk Baseline (Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -10.8% | [-29.9%, +8.4%] | 0.8834 | 0.2502 | 30 (213) |
| 5d | Full-Desk Baseline (Unblinded) | Hit Lift vs 50% Coin | Cluster (L=1) | -5.9% | [-15.3%, +3.6%] | 0.8938 | 0.2294 | 30 (213) |
| 5d | Full-Desk Baseline (Unblinded) | Hit Lift vs 50% Coin | Block (L=2) | -5.9% | [-15.4%, +3.5%] | 0.8991 | 0.2200 | 30 (213) |
| 5d | Full-Desk Baseline (Unblinded) | Net Excess Return (1x) | Cluster (L=1) | -0.64% | [-1.30%, -0.01%] | 0.9775 | 0.0452 | 30 (213) |
| 5d | Full-Desk Baseline (Unblinded) | Net Excess Return (1x) | Block (L=2) | -0.64% | [-1.36%, -0.05%] | 0.9826 | 0.0350 | 30 (213) |
| 5d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -18.8% | [-48.3%, +13.3%] | 0.9041 | 0.2532 | 18 (32) |
| 5d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -18.8% | [-48.3%, +6.1%] | 0.9514 | 0.1504 | 18 (32) |
| 5d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs 50% Coin | Cluster (L=1) | -9.4% | [-25.9%, +8.6%] | 0.8688 | 0.3336 | 18 (32) |
| 5d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs 50% Coin | Block (L=2) | -9.4% | [-27.8%, +7.7%] | 0.8910 | 0.2804 | 18 (32) |
| 5d | Full-Desk Calibrated Quorum (Unblinded) | Net Excess Return (1x) | Cluster (L=1) | -0.87% | [-2.60%, +0.59%] | 0.8709 | 0.2584 | 18 (32) |
| 5d | Full-Desk Calibrated Quorum (Unblinded) | Net Excess Return (1x) | Block (L=2) | -0.87% | [-3.25%, +0.71%] | 0.8546 | 0.2910 | 18 (32) |
| 5d | Single-LLM (Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -16.2% | [-37.5%, +8.2%] | 0.9124 | 0.2020 | 30 (99) |
| 5d | Single-LLM (Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -16.2% | [-39.6%, +6.1%] | 0.9366 | 0.1454 | 30 (99) |
| 5d | Single-LLM (Unblinded) | Hit Lift vs 50% Coin | Cluster (L=1) | -8.6% | [-19.5%, +3.3%] | 0.9291 | 0.1628 | 30 (99) |
| 5d | Single-LLM (Unblinded) | Hit Lift vs 50% Coin | Block (L=2) | -8.6% | [-20.8%, +2.6%] | 0.9454 | 0.1304 | 30 (99) |
| 5d | Single-LLM (Unblinded) | Net Excess Return (1x) | Cluster (L=1) | -0.95% | [-2.14%, +0.23%] | 0.9390 | 0.1222 | 30 (99) |
| 5d | Single-LLM (Unblinded) | Net Excess Return (1x) | Block (L=2) | -0.95% | [-2.22%, +0.14%] | 0.9592 | 0.0818 | 30 (99) |
| 20d | Full-Desk Baseline (Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.9% | [-9.9%, +11.6%] | 0.4489 | 0.8977 | 30 (234) |
| 20d | Full-Desk Baseline (Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +0.9% | [-8.0%, +10.5%] | 0.4598 | 0.9195 | 30 (234) |
| 20d | Full-Desk Baseline (Unblinded) | Hit Lift vs 50% Coin | Cluster (L=1) | +0.9% | [-5.7%, +7.3%] | 0.4080 | 0.8159 | 30 (234) |
| 20d | Full-Desk Baseline (Unblinded) | Hit Lift vs 50% Coin | Block (L=2) | +0.9% | [-4.9%, +6.6%] | 0.3811 | 0.7621 | 30 (234) |
| 20d | Full-Desk Baseline (Unblinded) | Net Excess Return (1x) | Cluster (L=1) | +0.15% | [-0.70%, +1.05%] | 0.3597 | 0.7193 | 30 (234) |
| 20d | Full-Desk Baseline (Unblinded) | Net Excess Return (1x) | Block (L=2) | +0.15% | [-0.80%, +1.05%] | 0.3794 | 0.7587 | 30 (234) |
| 20d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | -6.0% | [-20.6%, +8.1%] | 0.8176 | 0.4296 | 30 (116) |
| 20d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | -6.0% | [-19.5%, +8.8%] | 0.7950 | 0.4790 | 30 (116) |
| 20d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs 50% Coin | Cluster (L=1) | -1.7% | [-11.1%, +7.3%] | 0.6555 | 0.7629 | 30 (116) |
| 20d | Full-Desk Calibrated Quorum (Unblinded) | Hit Lift vs 50% Coin | Block (L=2) | -1.7% | [-9.8%, +6.4%] | 0.6749 | 0.7267 | 30 (116) |
| 20d | Full-Desk Calibrated Quorum (Unblinded) | Net Excess Return (1x) | Cluster (L=1) | -0.21% | [-1.36%, +0.90%] | 0.6501 | 0.6999 | 30 (116) |
| 20d | Full-Desk Calibrated Quorum (Unblinded) | Net Excess Return (1x) | Block (L=2) | -0.21% | [-1.48%, +1.01%] | 0.6555 | 0.6891 | 30 (116) |
| 20d | Single-LLM (Unblinded) | Hit Lift vs Always-Bull | Cluster (L=1) | +0.0% | [-10.9%, +10.8%] | 0.5201 | 1.0000 | 30 (195) |
| 20d | Single-LLM (Unblinded) | Hit Lift vs Always-Bull | Block (L=2) | +0.0% | [-10.2%, +11.3%] | 0.5054 | 1.0000 | 30 (195) |
| 20d | Single-LLM (Unblinded) | Hit Lift vs 50% Coin | Cluster (L=1) | +1.8% | [-4.8%, +8.1%] | 0.3013 | 0.6025 | 30 (195) |
| 20d | Single-LLM (Unblinded) | Hit Lift vs 50% Coin | Block (L=2) | +1.8% | [-3.8%, +7.4%] | 0.2570 | 0.5139 | 30 (195) |
| 20d | Single-LLM (Unblinded) | Net Excess Return (1x) | Cluster (L=1) | +0.31% | [-0.62%, +1.21%] | 0.2525 | 0.5049 | 30 (195) |
| 20d | Single-LLM (Unblinded) | Net Excess Return (1x) | Block (L=2) | +0.31% | [-0.79%, +1.17%] | 0.3119 | 0.6237 | 30 (195) |

### 2B. 3-Year Pooled Paired Cross-Cohort Ablations (McNemar + Paired Bootstrap)

| Horizon | Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5d | Full-Desk Baseline vs Single-LLM | 280 | 163 | 41.7% | 39.9% | +1.8% | 16/13 (p=0.7111) | [-6.5%, +9.8%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 48.9% | 0.0% |
| 5d | Full-Desk Quorum vs Full-Desk Baseline | 280 | 92 | 38.0% | 41.3% | -3.3% | 11/14 (p=0.6900) | [-15.3%, +8.9%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 20.0% | 0.0% |
| 5d | Full-Desk Quorum vs Single-LLM | 280 | 101 | 44.5% | 43.6% | +1.0% | 1/0 (p=1.0000) | [+0.0%, +3.1%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 55.4% | 0.0% |
| 5d | Full-Desk Baseline vs Always-Bullish | 280 | 217 | 44.2% | 55.3% | -11.1% | 79/103 (p=0.0879) | [-29.3%, +8.1%] | -0.73% [-2.12%, +0.61%] | [-2.13%, +0.34%] | 11.4% | 85.0% |
| 5d | Full-Desk Quorum vs Always-Bullish | 280 | 131 | 41.2% | 54.2% | -13.0% | 29/46 (p=0.0639) | [-29.5%, +2.6%] | -1.72% [-4.99%, +0.87%] | [-6.02%, +0.60%] | 3.6% | 68.8% |
| 5d | Full-Desk Baseline vs Prior-1W Momentum | 280 | 216 | 44.4% | 50.5% | -6.0% | 47/60 (p=0.2459) | [-17.2%, +4.9%] | -0.24% [-1.36%, +0.76%] | [-1.22%, +0.60%] | 37.9% | 50.0% |
| 5d | Full-Desk Quorum vs Prior-1W Momentum | 280 | 131 | 41.2% | 51.9% | -10.7% | 25/39 (p=0.1034) | [-23.4%, +2.3%] | -0.68% [-2.51%, +0.99%] | [-2.50%, +1.12%] | 7.1% | 40.6% |
| 5d | Single-LLM vs Always-Bullish | 280 | 191 | 42.4% | 55.0% | -12.6% | 54/78 (p=0.0449) | [-25.7%, +2.2%] | -1.56% [-3.90%, +0.75%] | [-3.92%, +0.30%] | 4.6% | 86.9% |
| 20d | Full-Desk Baseline (20d) vs Single-LLM (20d) | 280 | 277 | 48.0% | 47.3% | +0.7% | 10/8 (p=0.8145) | [-2.2%, +3.6%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 83.9% | 0.0% |
| 20d | Full-Desk Quorum (20d) vs Full-Desk Baseline (20d) | 280 | 170 | 43.5% | 44.7% | -1.2% | 2/4 (p=0.6875) | [-3.6%, +1.2%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 56.1% | 0.0% |
| 20d | Full-Desk Quorum (20d) vs Single-LLM (20d) | 280 | 170 | 43.5% | 42.9% | +0.6% | 2/1 (p=1.0000) | [+0.0%, +1.8%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 58.6% | 0.0% |
| 20d | Full-Desk Baseline (20d) vs Always-Bullish (20d) | 280 | 278 | 48.2% | 50.7% | -2.5% | 73/80 (p=0.6278) | [-12.5%, +7.7%] | +0.50% [-1.09%, +2.01%] | [-0.88%, +1.79%] | 36.8% | 56.0% |
| 20d | Full-Desk Quorum (20d) vs Always-Bullish (20d) | 280 | 170 | 43.5% | 51.8% | -8.2% | 29/43 (p=0.1249) | [-21.8%, +4.4%] | -0.87% [-2.56%, +0.77%] | [-2.57%, +0.71%] | 24.6% | 40.5% |
| 20d | Full-Desk Baseline (20d) vs Prior-1W Momentum (20d) | 280 | 277 | 48.4% | 52.0% | -3.6% | 46/56 (p=0.3729) | [-10.8%, +3.8%] | +0.11% [-0.85%, +1.11%] | [-0.80%, +1.21%] | 55.0% | 33.9% |
| 20d | Full-Desk Quorum (20d) vs Prior-1W Momentum (20d) | 280 | 169 | 43.8% | 51.5% | -7.7% | 21/34 (p=0.1048) | [-17.7%, +2.9%] | -0.07% [-1.19%, +0.88%] | [-1.42%, +1.02%] | 31.1% | 24.3% |
| 20d | Single-LLM (20d) vs Always-Bullish (20d) | 280 | 279 | 46.9% | 51.2% | -4.3% | 69/81 (p=0.3692) | [-12.9%, +4.5%] | +0.31% [-1.31%, +1.81%] | [-1.30%, +1.67%] | 31.4% | 54.9% |

## 3. 3-Year Pooled Blinding Meta-Analysis (Unblinded vs Blinded `--anonymize`)

> Total matched blinded pairs: `96` cells (including blinding supplement waves: `2026 Wave 0 Track 1A Blinded`).

| Horizon | Comparison (Unblinded − Blinded) | Matched | Both Graded | Hit Unbl. | Hit Blind | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % | Assessment |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 5d | Full-Desk Baseline (Unblinded) vs Full-Desk Baseline (Blinded) | 96 | 75 | 34.7% | 34.7% | +0.0% | 5/5 (p=1.0000) | [-10.5%, +9.3%] | -0.16% [-1.00%, +0.63%] | [-0.89%, +0.50%] | 68.8% | 13.2% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| 5d | Full-Desk Quorum (Unblinded) vs Full-Desk Quorum (Blinded) | 96 | 14 | 28.6% | 28.6% | +0.0% | 1/1 (p=1.0000) | [-20.0%, +20.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 52.1% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| 5d | Single-LLM (Unblinded) vs Single-LLM (Blinded) | 96 | 58 | 37.9% | 36.2% | +1.7% | 4/3 (p=1.0000) | [-7.1%, +10.9%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 55.2% | 0.0% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| 20d | Full-Desk Baseline (Unblinded) (20d) vs Full-Desk Baseline (Blinded) (20d) | 64 | 62 | 53.2% | 50.0% | +3.2% | 6/4 (p=0.7539) | [-5.0%, +11.3%] | -0.09% [-0.23%, +0.00%] | [-0.22%, +0.00%] | 75.0% | 4.3% | NO_MEMORIZATION_ADVANTAGE_DETECTED |
| 20d | Full-Desk Quorum (Unblinded) (20d) vs Full-Desk Quorum (Blinded) (20d) | 64 | 32 | 59.4% | 46.9% | +12.5% | 4/0 (p=0.1250) | [+3.2%, +22.2%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 57.8% | 0.0% | SIGNIFICANT_UNBLINDED_ADVANTAGE_MEMORIZATION_RISK |
| 20d | Single-LLM (Unblinded) (20d) vs Single-LLM (Blinded) (20d) | 64 | 59 | 55.9% | 49.1% | +6.8% | 6/2 (p=0.2891) | [+0.0%, +12.1%] | -0.11% [-0.33%, +0.00%] | [-0.30%, +0.00%] | 65.6% | 3.3% | POSITIVE_UNBLINDED_DELTA_NOT_STATISTICALLY_SIGNIFICANT |

## 4. 3-Year Pooled Stability Breakdowns (Per-Ticker, US vs HKEX, VIX Regimes, 1x vs 2x Friction)

### 4. Full-Desk Baseline (Unblinded) — 5d Short Stability Audit

**Per-Ticker Breadth & Outlier Check:** `2/10` active tickers positive net excess (20.0%), `2/10` > 50% hit rate; Top contributor: `AAPL` (+17.67% total net ex); Leave-One-Ticker-Out (dropping `AAPL`): Hit `43.6%`, Net Ex `1x`: `-0.79%` (`2x`: `-1.07%`), `alpha_survives_drop_top_ticker=False`.

| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |
|---|---|---|---:|---|---|---|---|---|---|
| `0700.HK` | Tencent | HK | 30 | 63.3% | 31.6% (6/19) | [15.4%, 54.0%] | -1.29% | -1.69% | -24.48% |
| `1211.HK` | BYD | HK | 20 | 90.0% | 44.4% (8/18) | [24.6%, 66.3%] | +0.73% | +0.33% | +13.06% |
| `1299.HK` | AIA | HK | 30 | 60.0% | 33.3% (6/18) | [16.3%, 56.2%] | -2.34% | -2.74% | -42.06% |
| `3690.HK` | Meituan | HK | 30 | 83.3% | 56.0% (14/25) | [37.1%, 73.3%] | -1.74% | -2.14% | -43.41% |
| `9988.HK` | Alibaba | HK | 30 | 76.7% | 52.2% (12/23) | [33.0%, 70.8%] | -0.92% | -1.32% | -21.20% |
| `AAPL` | Apple | US | 20 | 80.0% | 50.0% (8/16) | [28.0%, 72.0%] | +1.10% | +0.95% | +17.67% |
| `LLY` | Eli Lilly | US | 30 | 86.7% | 34.6% (9/26) | [19.4%, 53.8%] | -0.19% | -0.34% | -5.02% |
| `MSFT` | Microsoft | US | 30 | 56.7% | 41.2% (7/17) | [21.6%, 64.0%] | -0.12% | -0.27% | -2.04% |
| `NVDA` | NVIDIA | US | 30 | 70.0% | 47.6% (10/21) | [28.3%, 67.6%] | -0.62% | -0.77% | -13.02% |
| `TSLA` | Tesla | US | 30 | 100.0% | 46.7% (14/30) | [30.2%, 63.9%] | -0.56% | -0.71% | -16.75% |

| Dimension | Bucket | N Cells | Dir. Graded | Dir. Hit Rate | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---:|---:|---|---|---|---|---|
| Market | US (SPY, 15 bps) | 140 | 110 | 43.6% | -0.17% | -0.32% | +3.13% (+0.52) | +3.98% (+0.18) |
| Market | HKEX (2800.HK/^HSI, 40 bps) | 140 | 103 | 44.7% | -1.15% | -1.55% | -3.21% (-0.73) | -37.05% (-0.84) |
| VIX Regime | High-VIX (VIX >= 20) | 46 | 36 | 44.4% | -0.38% | -0.65% | -1.26% (-0.96) | +3.63% (+0.22) |
| VIX Regime | Calm-VIX (VIX < 20) | 234 | 177 | 44.1% | -0.70% | -0.97% | +1.20% (+0.33) | -21.11% (-0.95) |

| Friction Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sh) | L/S Comp (Sh) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|
| Gross (0x: 0/0 bps) | 0 / 0 | -0.52% | -0.37% | +0.74% (+0.18) | -12.98% (-0.36) | — |
| Standard (1x: 15/40 bps) | 15 / 40 | -0.80% | -0.64% | -0.07% (-0.01) | -18.24% (-0.54) | — |
| Stressed (2x: 30/80 bps) | 30 / 80 | -1.07% | -0.92% | -0.88% (-0.21) | -23.19% (-0.73) | -4.95% |

### 4. Full-Desk Baseline (Unblinded) — 20d Medium Stability Audit

**Per-Ticker Breadth & Outlier Check:** `4/10` active tickers positive net excess (40.0%), `5/10` > 50% hit rate; Top contributor: `NVDA` (+124.77% total net ex); Leave-One-Ticker-Out (dropping `NVDA`): Hit `49.3%`, Net Ex `1x`: `-0.43%` (`2x`: `-0.72%`), `alpha_survives_drop_top_ticker=False`.

| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |
|---|---|---|---:|---|---|---|---|---|---|
| `0700.HK` | Tencent | HK | 30 | 86.7% | 46.2% (12/26) | [28.8%, 64.5%] | -0.82% | -1.22% | -21.30% |
| `1211.HK` | BYD | HK | 20 | 80.0% | 68.8% (11/16) | [44.4%, 85.8%] | +2.99% | +2.59% | +47.88% |
| `1299.HK` | AIA | HK | 30 | 76.7% | 30.4% (7/23) | [15.6%, 50.9%] | -1.89% | -2.29% | -43.47% |
| `3690.HK` | Meituan | HK | 30 | 86.7% | 46.2% (12/26) | [28.8%, 64.5%] | -0.35% | -0.75% | -9.20% |
| `9988.HK` | Alibaba | HK | 30 | 93.3% | 57.1% (16/28) | [39.1%, 73.5%] | -0.66% | -1.06% | -18.47% |
| `AAPL` | Apple | US | 20 | 65.0% | 69.2% (9/13) | [42.4%, 87.3%] | +1.38% | +1.23% | +17.90% |
| `LLY` | Eli Lilly | US | 30 | 93.3% | 42.9% (12/28) | [26.5%, 60.9%] | +0.12% | -0.04% | +3.22% |
| `MSFT` | Microsoft | US | 30 | 63.3% | 57.9% (11/19) | [36.3%, 76.9%] | -1.38% | -1.53% | -26.23% |
| `NVDA` | NVIDIA | US | 30 | 90.0% | 63.0% (17/27) | [44.2%, 78.5%] | +4.62% | +4.47% | +124.77% |
| `TSLA` | Tesla | US | 30 | 93.3% | 42.9% (12/28) | [26.5%, 60.9%] | -1.39% | -1.54% | -38.92% |

| Dimension | Bucket | N Cells | Dir. Graded | Dir. Hit Rate | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---:|---:|---|---|---|---|---|
| Market | US (SPY, 15 bps) | 140 | 115 | 53.0% | +0.70% | +0.55% | +22.11% (+0.61) | +16.58% (+0.47) |
| Market | HKEX (2800.HK/^HSI, 40 bps) | 140 | 119 | 48.7% | -0.37% | -0.77% | -3.30% (-0.07) | -27.37% (-0.52) |
| VIX Regime | High-VIX (VIX >= 20) | 46 | 39 | 41.0% | -0.33% | -0.61% | -1.08% (-0.15) | -5.85% (-0.99) |
| VIX Regime | Calm-VIX (VIX < 20) | 234 | 195 | 52.8% | +0.25% | -0.02% | +10.78% (+0.50) | +0.11% (+0.05) |

| Friction Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sh) | L/S Comp (Sh) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|
| Gross (0x: 0/0 bps) | 0 / 0 | +0.07% | +0.43% | +12.74% (+0.55) | +1.09% (+0.09) | — |
| Standard (1x: 15/40 bps) | 15 / 40 | -0.21% | +0.15% | +9.58% (+0.43) | -5.75% (-0.17) | — |
| Stressed (2x: 30/80 bps) | 30 / 80 | -0.48% | -0.12% | +6.52% (+0.31) | -12.14% (-0.43) | -6.39% |

### 4. Full-Desk Calibrated Quorum (Unblinded) — 5d Short Stability Audit

**Per-Ticker Breadth & Outlier Check:** `4/9` active tickers positive net excess (44.4%), `3/9` > 50% hit rate; Top contributor: `NVDA` (+12.93% total net ex); Leave-One-Ticker-Out (dropping `NVDA`): Hit `34.5%`, Net Ex `1x`: `-1.41%` (`2x`: `-1.67%`), `alpha_survives_drop_top_ticker=False`.

| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |
|---|---|---|---:|---|---|---|---|---|---|
| `0700.HK` | Tencent | HK | 30 | 3.3% | 100.0% (1/1) | [20.6%, 100.0%] | +1.14% | +0.74% | +1.14% |
| `1211.HK` | BYD | HK | 20 | 10.0% | 100.0% (2/2) | [34.2%, 100.0%] | +5.36% | +4.96% | +10.73% |
| `1299.HK` | AIA | HK | 30 | 13.3% | 0.0% (0/4) | [0.0%, 49.0%] | -1.66% | -2.06% | -6.66% |
| `3690.HK` | Meituan | HK | 30 | 16.7% | 40.0% (2/5) | [11.8%, 76.9%] | -1.51% | -1.91% | -7.53% |
| `9988.HK` | Alibaba | HK | 30 | 3.3% | 0.0% (0/1) | [0.0%, 79.3%] | -5.41% | -5.81% | -5.41% |
| `AAPL` | Apple | US | 20 | 0.0% | n/a | n/a | n/a | n/a | n/a |
| `LLY` | Eli Lilly | US | 30 | 10.0% | 33.3% (1/3) | [6.2%, 79.2%] | +0.98% | +0.83% | +2.95% |
| `MSFT` | Microsoft | US | 30 | 10.0% | 33.3% (1/3) | [6.2%, 79.2%] | -0.70% | -0.85% | -2.09% |
| `NVDA` | NVIDIA | US | 30 | 10.0% | 100.0% (3/3) | [43.9%, 100.0%] | +4.31% | +4.16% | +12.93% |
| `TSLA` | Tesla | US | 30 | 33.3% | 30.0% (3/10) | [10.8%, 60.3%] | -3.40% | -3.55% | -34.02% |

| Dimension | Bucket | N Cells | Dir. Graded | Dir. Hit Rate | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---:|---:|---|---|---|---|---|
| Market | US (SPY, 15 bps) | 140 | 19 | 42.1% | -1.06% | -1.21% | +2.04% (+0.70) | -2.07% (-0.14) |
| Market | HKEX (2800.HK/^HSI, 40 bps) | 140 | 13 | 38.5% | -0.59% | -0.99% | -0.37% (-0.13) | -3.78% (-0.45) |
| VIX Regime | High-VIX (VIX >= 20) | 46 | 9 | 44.4% | -0.52% | -0.78% | +0.00% (n/a) | +1.33% (+0.22) |
| VIX Regime | Calm-VIX (VIX < 20) | 234 | 23 | 39.1% | -1.01% | -1.26% | +0.84% (+0.48) | -4.14% (-0.91) |

| Friction Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sh) | L/S Comp (Sh) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|
| Gross (0x: 0/0 bps) | 0 / 0 | -0.43% | -0.62% | +1.14% (+0.66) | -2.01% (-0.21) | — |
| Standard (1x: 15/40 bps) | 15 / 40 | -0.68% | -0.87% | +0.84% (+0.48) | -2.87% (-0.31) | — |
| Stressed (2x: 30/80 bps) | 30 / 80 | -0.93% | -1.13% | +0.53% (+0.30) | -3.72% (-0.41) | -0.85% |

### 4. Full-Desk Calibrated Quorum (Unblinded) — 20d Medium Stability Audit

**Per-Ticker Breadth & Outlier Check:** `4/10` active tickers positive net excess (40.0%), `5/10` > 50% hit rate; Top contributor: `NVDA` (+82.56% total net ex); Leave-One-Ticker-Out (dropping `NVDA`): Hit `46.4%`, Net Ex `1x`: `-1.10%` (`2x`: `-1.41%`), `alpha_survives_drop_top_ticker=False`.

| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |
|---|---|---|---:|---|---|---|---|---|---|
| `0700.HK` | Tencent | HK | 30 | 40.0% | 58.3% (7/12) | [31.9%, 80.7%] | -0.22% | -0.62% | -2.67% |
| `1211.HK` | BYD | HK | 20 | 50.0% | 60.0% (6/10) | [31.3%, 83.2%] | +0.68% | +0.28% | +6.75% |
| `1299.HK` | AIA | HK | 30 | 33.3% | 30.0% (3/10) | [10.8%, 60.3%] | -1.35% | -1.75% | -13.48% |
| `3690.HK` | Meituan | HK | 30 | 43.3% | 23.1% (3/13) | [8.2%, 50.3%] | -4.97% | -5.37% | -64.59% |
| `9988.HK` | Alibaba | HK | 30 | 46.7% | 42.9% (6/14) | [21.4%, 67.4%] | -2.15% | -2.55% | -30.11% |
| `AAPL` | Apple | US | 20 | 25.0% | 80.0% (4/5) | [37.5%, 96.4%] | +2.15% | +2.00% | +10.77% |
| `LLY` | Eli Lilly | US | 30 | 13.3% | 50.0% (2/4) | [15.0%, 85.0%] | -0.48% | -0.63% | -1.90% |
| `MSFT` | Microsoft | US | 30 | 43.3% | 61.5% (8/13) | [35.5%, 82.3%] | -1.00% | -1.15% | -13.01% |
| `NVDA` | NVIDIA | US | 30 | 63.3% | 57.9% (11/19) | [36.3%, 76.9%] | +4.35% | +4.20% | +82.56% |
| `TSLA` | Tesla | US | 30 | 53.3% | 37.5% (6/16) | [18.5%, 61.4%] | +0.07% | -0.08% | +1.10% |

| Dimension | Bucket | N Cells | Dir. Graded | Dir. Hit Rate | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---:|---:|---|---|---|---|---|
| Market | US (SPY, 15 bps) | 140 | 57 | 54.4% | +1.39% | +1.24% | +31.53% (+1.02) | +24.55% (+0.75) |
| Market | HKEX (2800.HK/^HSI, 40 bps) | 140 | 59 | 42.4% | -1.76% | -2.16% | -6.49% (-0.23) | -23.92% (-0.61) |
| VIX Regime | High-VIX (VIX >= 20) | 46 | 22 | 31.8% | -1.15% | -1.44% | -2.04% (-0.31) | -6.36% (-1.34) |
| VIX Regime | Calm-VIX (VIX < 20) | 234 | 94 | 52.1% | +0.01% | -0.27% | +13.92% (+0.80) | +5.66% (+0.33) |

| Friction Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sh) | L/S Comp (Sh) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|
| Gross (0x: 0/0 bps) | 0 / 0 | +0.40% | +0.07% | +13.76% (+0.72) | +2.44% (+0.15) | — |
| Standard (1x: 15/40 bps) | 15 / 40 | +0.12% | -0.21% | +11.60% (+0.62) | -1.06% (-0.02) | — |
| Stressed (2x: 30/80 bps) | 30 / 80 | -0.15% | -0.49% | +9.47% (+0.52) | -4.44% (-0.19) | -3.39% |

### 4. Single-LLM (Unblinded) — 5d Short Stability Audit

**Per-Ticker Breadth & Outlier Check:** `5/10` active tickers positive net excess (50.0%), `2/10` > 50% hit rate; Top contributor: `LLY` (+10.67% total net ex); Leave-One-Ticker-Out (dropping `LLY`): Hit `40.9%`, Net Ex `1x`: `-1.19%` (`2x`: `-1.50%`), `alpha_survives_drop_top_ticker=False`.

| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |
|---|---|---|---:|---|---|---|---|---|---|
| `0700.HK` | Tencent | HK | 30 | 33.3% | 30.0% (3/10) | [10.8%, 60.3%] | -0.98% | -1.38% | -9.80% |
| `1211.HK` | BYD | HK | 20 | 30.0% | 33.3% (2/6) | [9.7%, 70.0%] | +0.24% | -0.16% | +1.45% |
| `1299.HK` | AIA | HK | 30 | 40.0% | 16.7% (2/12) | [4.7%, 44.8%] | -2.91% | -3.31% | -34.93% |
| `3690.HK` | Meituan | HK | 30 | 66.7% | 55.0% (11/20) | [34.2%, 74.2%] | -1.89% | -2.29% | -37.76% |
| `9988.HK` | Alibaba | HK | 30 | 36.7% | 45.5% (5/11) | [21.3%, 72.0%] | -2.21% | -2.61% | -24.36% |
| `AAPL` | Apple | US | 20 | 25.0% | 40.0% (2/5) | [11.8%, 76.9%] | +0.73% | +0.58% | +3.64% |
| `LLY` | Eli Lilly | US | 30 | 36.7% | 45.5% (5/11) | [21.3%, 72.0%] | +0.97% | +0.82% | +10.67% |
| `MSFT` | Microsoft | US | 30 | 20.0% | 33.3% (2/6) | [9.7%, 70.0%] | +0.32% | +0.17% | +1.93% |
| `NVDA` | NVIDIA | US | 30 | 6.7% | 100.0% (2/2) | [34.2%, 100.0%] | +3.65% | +3.50% | +7.30% |
| `TSLA` | Tesla | US | 30 | 53.3% | 43.8% (7/16) | [23.1%, 66.8%] | -0.74% | -0.89% | -11.86% |

| Dimension | Bucket | N Cells | Dir. Graded | Dir. Hit Rate | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---:|---:|---|---|---|---|---|
| Market | US (SPY, 15 bps) | 140 | 40 | 45.0% | +0.29% | +0.14% | +2.33% (+0.84) | +1.44% (+0.13) |
| Market | HKEX (2800.HK/^HSI, 40 bps) | 140 | 59 | 39.0% | -1.79% | -2.19% | -0.61% (-0.22) | -33.83% (-1.01) |
| VIX Regime | High-VIX (VIX >= 20) | 46 | 17 | 41.2% | -0.34% | -0.63% | +0.00% (n/a) | -0.44% (-0.04) |
| VIX Regime | Calm-VIX (VIX < 20) | 234 | 82 | 41.5% | -1.07% | -1.37% | +0.86% (+0.50) | -17.16% (-0.89) |

| Friction Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sh) | L/S Comp (Sh) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|
| Gross (0x: 0/0 bps) | 0 / 0 | -1.43% | -0.65% | +1.24% (+0.73) | -14.82% (-0.69) | — |
| Standard (1x: 15/40 bps) | 15 / 40 | -1.73% | -0.95% | +0.86% (+0.50) | -17.52% (-0.83) | — |
| Stressed (2x: 30/80 bps) | 30 / 80 | -2.03% | -1.25% | +0.48% (+0.28) | -20.14% (-0.97) | -2.62% |

### 4. Single-LLM (Unblinded) — 20d Medium Stability Audit

**Per-Ticker Breadth & Outlier Check:** `4/10` active tickers positive net excess (40.0%), `5/10` > 50% hit rate; Top contributor: `NVDA` (+71.88% total net ex); Leave-One-Ticker-Out (dropping `NVDA`): Hit `51.4%`, Net Ex `1x`: `-0.06%` (`2x`: `-0.36%`), `alpha_survives_drop_top_ticker=False`.

| Ticker | Company | Market | N | Active Cov | Dir. Hit Rate | 95% Wilson CI | Avg Net Ex (1x) | Avg Net Ex (2x) | Total Net Ex (1x) |
|---|---|---|---:|---|---|---|---|---|---|
| `0700.HK` | Tencent | HK | 30 | 80.0% | 50.0% (12/24) | [31.4%, 68.6%] | -0.16% | -0.56% | -3.90% |
| `1211.HK` | BYD | HK | 20 | 80.0% | 68.8% (11/16) | [44.4%, 85.8%] | +2.99% | +2.59% | +47.88% |
| `1299.HK` | AIA | HK | 30 | 66.7% | 35.0% (7/20) | [18.1%, 56.7%] | -1.73% | -2.13% | -34.56% |
| `3690.HK` | Meituan | HK | 30 | 80.0% | 45.8% (11/24) | [27.9%, 64.9%] | -0.31% | -0.71% | -7.32% |
| `9988.HK` | Alibaba | HK | 30 | 73.3% | 54.5% (12/22) | [34.7%, 73.1%] | -0.87% | -1.27% | -19.07% |
| `AAPL` | Apple | US | 20 | 55.0% | 72.7% (8/11) | [43.4%, 90.2%] | +1.74% | +1.59% | +19.18% |
| `LLY` | Eli Lilly | US | 30 | 53.3% | 50.0% (8/16) | [28.0%, 72.0%] | +2.61% | +2.46% | +41.69% |
| `MSFT` | Microsoft | US | 30 | 50.0% | 66.7% (10/15) | [41.7%, 84.8%] | -0.97% | -1.12% | -14.61% |
| `NVDA` | NVIDIA | US | 30 | 73.3% | 54.5% (12/22) | [34.7%, 73.1%] | +3.27% | +3.12% | +71.88% |
| `TSLA` | Tesla | US | 30 | 83.3% | 40.0% (10/25) | [23.4%, 59.3%] | -1.60% | -1.75% | -39.90% |

| Dimension | Bucket | N Cells | Dir. Graded | Dir. Hit Rate | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---:|---:|---|---|---|---|---|
| Market | US (SPY, 15 bps) | 140 | 89 | 53.9% | +0.88% | +0.73% | +34.58% (+0.97) | +16.80% (+0.49) |
| Market | HKEX (2800.HK/^HSI, 40 bps) | 140 | 106 | 50.0% | -0.16% | -0.56% | -0.48% (+0.03) | -18.72% (-0.33) |
| VIX Regime | High-VIX (VIX >= 20) | 46 | 35 | 42.9% | -0.50% | -0.78% | +0.16% (+0.04) | -3.49% (-0.72) |
| VIX Regime | Calm-VIX (VIX < 20) | 234 | 160 | 53.8% | +0.49% | +0.21% | +16.43% (+0.81) | +3.36% (+0.18) |

| Friction Scenario | US / HK bps | Avg Net Strat | Avg Net Excess | L/O Comp (Sh) | L/S Comp (Sh) | 2x vs 1x L/S Drag |
|---|---|---|---|---|---|---|
| Gross (0x: 0/0 bps) | 0 / 0 | +0.33% | +0.60% | +19.53% (+0.88) | +5.96% (+0.28) | — |
| Standard (1x: 15/40 bps) | 15 / 40 | +0.04% | +0.31% | +16.62% (+0.76) | -0.24% (+0.03) | — |
| Stressed (2x: 30/80 bps) | 30 / 80 | -0.25% | +0.03% | +13.78% (+0.65) | -6.10% (-0.22) | -5.85% |


## 5. Chief Strategist LLM Synthesis Ablation

> Model: `Chief Strategist LLM (gemini-helium-medium)` · Cells: `180` across `20` cutoffs × `10` tickers · Parse breakdown: `json=180`, `structured_call=0`, `labeled_header=0`, `unparsed=0`, `error=0` · `NO_EDGE` forecasts cleared: `5d=0`, `20d=0`.

### 5A. Matched 4-Way Scorecard — 5-Trading-Day Short Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 180 | 62.8% | 27.2% | 49.49 | 36.7% (18/49) | [24.7%, 50.7%] | -1.21% | -1.50% | -0.1233 | 0.2737 / -0.107 | -0.99% (-1.61) | -6.24% (-0.55) | 12.27% |
| Deterministic Rule-Based | 180 | 22.8% | 76.7% | 85.38 | 43.5% (60/138) | [35.5%, 51.8%] | -1.07% | -1.34% | -0.1199 | 0.2579 / -0.034 | -1.65% (-0.92) | -10.40% (-0.38) | 25.31% |
| Calibrated Quorum | 180 | 62.2% | 9.4% | 50.22 | 41.2% (7/17) | [21.6%, 64.0%] | -0.82% | -1.10% | -0.0365 | 0.2548 / -0.027 | -0.61% (-1.28) | -0.62% (-0.11) | 3.45% |
| Single-LLM | 180 | 37.2% | 36.7% | 73.08 | 37.9% (25/66) | [27.2%, 49.9%] | -1.46% | -1.76% | -0.1385 | 0.2612 / -0.047 | -0.55% (-1.10) | -11.23% (-0.81) | 18.36% |
| Always-Bullish Baseline | 180 | 0.0% | 100.0% | 99.69 | 52.2% (94/180) | [45.0%, 59.4%] | +0.01% | -0.26% | n/a | n/a | -5.67% (-0.15) | -5.67% (-0.15) | 17.46% |
| Prior-1W Momentum Baseline | 180 | 0.6% | 99.4% | 99.43 | 49.2% (88/179) | [41.9%, 56.4%] | -0.99% | -1.27% | -0.1255 | n/a | -7.06% (-0.64) | -13.32% (-0.84) | 20.70% |
| Benchmark (2800.HK/SPY B&H) | 20p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | -5.90% (-0.23) | — | 13.26% |

### 5A. Matched 4-Way Scorecard — 20-Trading-Day Medium Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 180 | 5.0% | 75.0% | 96.95 | 50.4% (68/135) | [42.0%, 58.7%] | +0.26% | -0.02% | +0.0298 | 0.2582 / -0.033 | +7.45% (+0.66) | +0.63% (+0.08) | 9.64% |
| Deterministic Rule-Based | 180 | 1.1% | 88.3% | 99.1 | 51.6% (82/159) | [43.9%, 59.2%] | +0.34% | +0.06% | +0.0289 | 0.2554 / -0.022 | +4.62% (+0.38) | -1.25% (-0.01) | 9.54% |
| Calibrated Quorum | 180 | 55.6% | 30.0% | 58.86 | 51.8% (28/54) | [38.9%, 64.6%] | -0.14% | -0.44% | +0.0377 | 0.2585 / -0.040 | +5.80% (+0.63) | +0.79% (+0.09) | 10.31% |
| Single-LLM | 180 | 0.0% | 75.0% | 99.69 | 52.6% (71/135) | [44.2%, 60.8%] | +0.25% | -0.03% | +0.0240 | 0.2563 / -0.025 | +9.44% (+0.80) | +1.65% (+0.14) | 8.98% |
| Always-Bullish Baseline | 180 | 0.0% | 100.0% | 99.69 | 50.0% (90/180) | [42.8%, 57.2%] | -0.28% | -0.56% | n/a | n/a | +9.23% (+0.35) | +9.23% (+0.35) | 12.95% |
| Prior-1W Momentum Baseline | 180 | 0.6% | 99.4% | 99.43 | 50.8% (91/179) | [43.6%, 58.1%] | -0.16% | -0.44% | +0.0132 | n/a | +11.82% (+0.66) | +7.78% (+0.36) | 15.64% |
| Benchmark (2800.HK/SPY B&H) | 20p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +17.51% (+0.77) | — | 9.83% |

### 5B. Paired McNemar & Bootstrap Head-to-Head (5d Short Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) vs Deterministic Rule-Based | 180 | 58 | 34.5% | 37.9% | -3.5% | 1/3 (p=0.6250) | [-8.5%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 45.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Calibrated Quorum | 180 | 32 | 37.5% | 37.5% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 60.6% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Single-LLM | 180 | 64 | 35.9% | 37.5% | -1.6% | 0/1 (p=1.0000) | [-5.5%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 70.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Always-Bullish | 180 | 67 | 35.8% | 55.2% | -19.4% | 18/31 (p=0.0854) | [-41.5%, +6.3%] | -1.43% [-4.33%, +1.61%] | [-4.23%, +0.80%] | 5.0% | 81.6% |
| Chief Strategist LLM (gemini-helium-medium) vs Prior-1W Momentum | 180 | 66 | 36.4% | 42.4% | -6.1% | 10/14 (p=0.5413) | [-23.8%, +8.3%] | +0.01% [-1.54%, +1.47%] | [-1.35%, +1.25%] | 17.2% | 35.4% |
| Calibrated Quorum vs Deterministic Rule-Based | 180 | 48 | 29.2% | 45.8% | -16.7% | 4/12 (p=0.0768) | [-32.6%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 21.1% | 0.0% |

### 5B. Paired McNemar & Bootstrap Head-to-Head (20d Medium Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Deterministic Rule-Based (20d) | 180 | 171 | 48.5% | 49.7% | -1.2% | 1/3 (p=0.6250) | [-2.9%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 86.1% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Calibrated Quorum (20d) | 180 | 79 | 46.8% | 46.8% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 48.3% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Single-LLM (20d) | 180 | 171 | 48.5% | 49.7% | -1.2% | 3/5 (p=0.7266) | [-4.2%, +2.2%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 83.3% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Always-Bullish (20d) | 180 | 171 | 48.5% | 49.7% | -1.2% | 47/49 (p=0.9188) | [-16.1%, +13.5%] | +0.66% [-1.11%, +2.49%] | [-0.35%, +2.28%] | 29.4% | 60.7% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Prior-1W Momentum (20d) | 180 | 170 | 48.8% | 51.2% | -2.4% | 29/33 (p=0.7035) | [-12.0%, +8.2%] | +0.35% [-0.91%, +1.64%] | [-0.73%, +1.53%] | 49.4% | 33.6% |
| Calibrated Quorum (20d) vs Deterministic Rule-Based (20d) | 180 | 80 | 46.2% | 48.8% | -2.5% | 1/3 (p=0.6250) | [-6.6%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 40.0% | 0.0% |


## 6. Prospective Live Weekly Walk-Forward Ledger Status

- **Integrity Verified:** `True` · **Sealed Weeks:** `1` · **Predictions:** `16` · **Settled:** `0` · **Pending:** `16` · **Max Effective N:** `0.0` / `30`

## 7. Wave 0 Evolution & v1-vs-v2 Deterministic Validator Weight Sensitivity

> Between Wave 2 (`v1` validator) and Wave 3 (`v2` EPS-fixed validator), a false-positive EPS scale check that had penalized `Value Analyst` votes to `0.5x` weight was fixed (`40 -> 0` hard flags on 2026 Track 1C; `59 -> 0` on 2025 Track 1D Unblinded; `3 -> 0` on 2025 Track 1D Blinded). Restoring `Value Analyst` to `1.0x` weight improved 5d Rule-Based Baseline on both 2026 and 2025, while expanding Track 1D 20d Quorum coverage from `34%` (`34` calls) to `43%` (`43` calls) and moderating Track 1D 20d Quorum net excess from `+1.73%` to `+0.44%` (L/S `+10.67%` -> `+5.82%`). The table below records both `v1` (frozen Wave 2) and `v2` (clean Wave 3) alongside Wave 0 Price-Only Baseline and 2024 Unseen Holdout (Track 1E).

| Wave / Track | Val | N (U/B) | Hard Flags (U/B) | 5d Base Hit / Net Ex / L/S | 5d Quorum Cov / Hit / Net Ex / L/S | 20d Base Hit / Net Ex / L/S | 20d Quorum Cov / Hit / Net Ex / L/S |
|---|---|---|---:|---|---|---|---|
| Wave 0 (2026 Price-Only) | `v1` | 80/32 | 146/16 | 40.3% (31/77) / -1.62% / -14.03% (-2.57) | 5.0% / 75.0% (3/4) / -1.40% / -0.16% (-0.24) | n/a (5d only) | n/a (5d only) |
| Wave 2 Track 1C (2026 Enriched, v1 val) | `v1` | 80/0 | 40/— | 42.2% (27/64) / -1.56% / -10.50% (-1.11) | 7.5% / 33.3% (2/6) / -0.07% / -0.93% (-2.22) | 50.0% (36/72) / +0.01% / +0.01% (+0.07) | 25.0% / 40.0% (8/20) / -3.31% / -8.92% (-1.16) |
| Wave 3 Track 1C (2026 Enriched, v2 val) | `v2` | 80/0 | 0/— | 44.4% (28/63) / -1.24% / -6.58% (-0.81) | 13.8% / 27.3% (3/11) / -1.14% / -2.95% (-1.89) | 50.0% (36/72) / +0.01% / +0.01% (+0.07) | 47.5% / 42.1% (16/38) / -1.96% / -8.99% (-1.45) |
| Wave 2 Track 1D (2025 Holdout, v1 val) | `v1` | 100/32 | 59/3 | 44.6% (33/74) / -0.64% / +0.12% (+0.07) | 11.0% / 45.5% (5/11) / -1.23% / +0.32% (+0.11) | 52.9% (46/87) / +0.61% / -1.26% (-0.15) | 34.0% / 58.8% (20/34) / +1.73% / +10.67% (+2.33) |
| Wave 3 Track 1D (2025 Holdout, v2 val) | `v2` | 100/32 | 0/0 | 46.0% (34/74) / -0.63% / +0.37% (+0.09) | 15.0% / 40.0% (6/15) / -2.15% / -0.99% (-0.18) | 52.9% (46/87) / +0.61% / -1.26% (-0.15) | 43.0% / 53.5% (23/43) / +0.44% / +5.82% (+1.37) |
| Wave 3 Track 1E (2024 Holdout, v2 val) | `v2` | 100/32 | 3/2 | 42.1% (32/76) / -0.16% / -12.80% (-1.33) | 6.0% / 66.7% (4/6) / +2.81% / +1.08% (+2.13) | 49.3% (37/75) / -0.23% / -4.55% (-0.62) | 35.0% / 48.6% (17/35) / +0.89% / +2.73% (+0.39) |


## 8. Diagnostic Analysis (In-Sample across 2024–2026 — For Wave 4 Unseen-Ticker Hypothesis Formation Only)

> [!WARNING]
> **IN-SAMPLE DIAGNOSTIC ONLY — DO NOT TREAT AS OUT-OF-SAMPLE ALPHA.** Every table in Section 8 slices the pooled `280` unblinded cells (`2024 + 2025 + 2026`) on the existing 10-ticker universe retrospectively to diagnose which specialists, macro/market regimes, and agreement thresholds carry genuine signal versus noise. Any architectural change, specialist reweighting, regime filter, or consensus threshold proposed from Section 8 **MUST** be pre-registered and validated strictly out-of-sample on **Wave 4's unseen ticker universe**.

### 8A. Per-Specialist Standalone Accuracy Across All 280 Unblinded Cells (5d & 20d)

#### 5-Trading-Day Short Horizon — Standalone Specialist Scorecard (`N = 280` cells each)

| Specialist | Att | NO_EDGE % | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | Val Clean % (Hard) |
|---|---:|---|---|---|---|---|---|---|---|---|---|---|
| **Supply Chain Analyst** | 280 | 21.4% | 23.6% | 39.4% (26/66) | [28.5%, 51.4%] | -1.08% | -1.38% | -0.1461 | 0.2580 / -0.052 | -0.27% (-0.11) | -11.95% (-0.89) | 98.9% (0) |
| **Value Analyst** | 280 | 65.0% | 28.2% | 41.8% (33/79) | [31.5%, 52.8%] | -0.41% | -0.59% | -0.0871 | 0.2704 / -0.119 | +2.93% (+0.61) | -2.91% (-0.21) | 98.2% (1) |
| **Momentum Analyst** | 280 | 16.4% | 33.6% | 43.6% (41/94) | [34.0%, 53.7%] | -0.65% | -0.94% | -0.1139 | 0.2586 / -0.041 | -0.56% (-0.12) | -12.69% (-0.69) | 98.2% (2) |
| **Risk Analyst** | 280 | 6.4% | 60.0% | 44.6% (75/168) | [37.3%, 52.2%] | -0.81% | -1.10% | -0.0640 | 0.2621 / -0.056 | +0.00% (n/a) | -19.97% (-0.61) | 99.6% (0) |

#### 20-Trading-Day Medium Horizon — Standalone Specialist Scorecard (`N = 280` cells each)

| Specialist | Att | NO_EDGE % | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | Val Clean % (Hard) |
|---|---:|---|---|---|---|---|---|---|---|---|---|---|
| **Supply Chain Analyst** | 280 | 0.4% | 64.6% | 51.4% (93/181) | [44.1%, 58.6%] | +0.44% | +0.16% | +0.0199 | 0.2565 / -0.027 | +14.47% (+0.63) | +4.45% (+0.22) | 98.9% (0) |
| **Value Analyst** | 280 | 29.3% | 35.4% | 51.5% (51/99) | [41.8%, 61.1%] | -1.69% | -1.89% | +0.0291 | 0.2551 / -0.024 | +1.85% (+0.18) | -16.79% (-1.01) | 98.2% (1) |
| **Momentum Analyst** | 280 | 1.1% | 74.6% | 49.3% (103/209) | [42.6%, 56.0%] | +0.62% | +0.33% | +0.0112 | 0.2615 / -0.046 | +24.41% (+0.92) | +4.55% (+0.19) | 98.2% (2) |
| **Risk Analyst** | 280 | 0.0% | 47.5% | 49.6% (66/133) | [41.3%, 58.0%] | -0.19% | -0.48% | +0.0424 | 0.2561 / -0.025 | +0.00% (n/a) | -18.72% (-0.65) | 99.6% (0) |

### 8B. 3-Year Regime Breakdown (`US` vs `HKEX`, 3-Tier VIX `<15 / 15–20 / >=20`, `2024` vs `2025` vs `2026`)

#### 5-Trading-Day Short Horizon — Regime Stratification (Exact Partition Conservation = 280 Cells)

| Cohort | Dimension | Regime Bucket | N | NO_EDGE % | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---|---:|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | Market | US (15 bps) | 140 | 19.3% | 78.6% | 43.6% (48/110) | [34.7%, 53.0%] | -0.17% | -0.32% | +3.13% (+0.52) | +3.98% (+0.18) |
| Full-Desk Baseline | Market | HKEX (40 bps) | 140 | 25.7% | 73.6% | 44.7% (46/103) | [35.4%, 54.3%] | -1.15% | -1.55% | -3.21% (-0.73) | -37.05% (-0.84) |
| Full-Desk Baseline | VIX 3-Tier Regime | Low VIX (<15) | 88 | 22.7% | 76.1% | 44.8% (30/67) | [33.5%, 56.6%] | +0.15% | -0.13% | +1.52% (+0.49) | -5.13% (-0.93) |
| Full-Desk Baseline | VIX 3-Tier Regime | Mid VIX (15-20) | 146 | 23.3% | 75.3% | 43.6% (48/110) | [34.7%, 53.0%] | -1.21% | -1.48% | -0.32% (-0.16) | -16.84% (-0.85) |
| Full-Desk Baseline | VIX 3-Tier Regime | High VIX (>=20) | 46 | 19.6% | 78.3% | 44.4% (16/36) | [29.5%, 60.4%] | -0.38% | -0.65% | -1.26% (-0.96) | +3.63% (+0.22) |
| Full-Desk Baseline | Calendar Year | 2024 (Track 1E) | 100 | 22.0% | 76.0% | 42.1% (32/76) | [31.6%, 53.3%] | -0.16% | -0.44% | +0.57% (+0.28) | -12.80% (-1.33) |
| Full-Desk Baseline | Calendar Year | 2025 (Track 1D v2val) | 100 | 26.0% | 74.0% | 46.0% (34/74) | [35.1%, 57.2%] | -0.63% | -0.91% | -0.06% (-0.11) | +0.37% (+0.09) |
| Full-Desk Baseline | Calendar Year | 2026 (Track 1C v2val) | 80 | 18.8% | 78.8% | 44.4% (28/63) | [32.9%, 56.7%] | -1.24% | -1.50% | -0.58% (-0.56) | -6.58% (-0.81) |
| Full-Desk Calibrated Quorum | Market | US (15 bps) | 140 | 52.9% | 13.6% | 42.1% (8/19) | [23.1%, 63.7%] | -1.06% | -1.21% | +2.04% (+0.70) | -2.07% (-0.14) |
| Full-Desk Calibrated Quorum | Market | HKEX (40 bps) | 140 | 53.6% | 9.3% | 38.5% (5/13) | [17.7%, 64.5%] | -0.59% | -0.99% | -0.37% (-0.13) | -3.78% (-0.45) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Low VIX (<15) | 88 | 44.3% | 9.1% | 62.5% (5/8) | [30.6%, 86.3%] | +2.07% | +1.82% | +1.46% (+1.01) | +0.96% (+1.00) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Mid VIX (15-20) | 146 | 63.7% | 10.3% | 26.7% (4/15) | [10.9%, 51.9%] | -2.65% | -2.90% | -0.61% (-1.00) | -5.05% (-1.39) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | High VIX (>=20) | 46 | 37.0% | 19.6% | 44.4% (4/9) | [18.9%, 73.3%] | -0.52% | -0.78% | +0.00% (n/a) | +1.33% (+0.22) |
| Full-Desk Calibrated Quorum | Calendar Year | 2024 (Track 1E) | 100 | 46.0% | 6.0% | 66.7% (4/6) | [30.0%, 90.3%] | +2.81% | +2.57% | +1.58% (+2.00) | +1.08% (+2.13) |
| Full-Desk Calibrated Quorum | Calendar Year | 2025 (Track 1D v2val) | 100 | 62.0% | 15.0% | 40.0% (6/15) | [19.8%, 64.2%] | -2.15% | -2.40% | -0.31% (-1.09) | -0.99% (-0.18) |
| Full-Desk Calibrated Quorum | Calendar Year | 2026 (Track 1C v2val) | 80 | 51.2% | 13.8% | 27.3% (3/11) | [9.8%, 56.6%] | -1.14% | -1.40% | -0.43% (-1.55) | -2.95% (-1.89) |
| Single-LLM | Market | US (15 bps) | 140 | 32.1% | 28.6% | 45.0% (18/40) | [30.7%, 60.2%] | +0.29% | +0.14% | +2.33% (+0.84) | +1.44% (+0.13) |
| Single-LLM | Market | HKEX (40 bps) | 140 | 31.4% | 42.1% | 39.0% (23/59) | [27.6%, 51.7%] | -1.79% | -2.19% | -0.61% (-0.22) | -33.83% (-1.01) |
| Single-LLM | VIX 3-Tier Regime | Low VIX (<15) | 88 | 19.3% | 34.1% | 53.3% (16/30) | [36.1%, 69.8%] | +0.90% | +0.59% | +1.33% (+0.89) | -0.28% (-0.07) |
| Single-LLM | VIX 3-Tier Regime | Mid VIX (15-20) | 146 | 32.2% | 35.6% | 34.6% (18/52) | [23.2%, 48.2%] | -2.21% | -2.50% | -0.47% (-0.91) | -16.92% (-1.02) |
| Single-LLM | VIX 3-Tier Regime | High VIX (>=20) | 46 | 54.4% | 37.0% | 41.2% (7/17) | [21.6%, 64.0%] | -0.34% | -0.63% | +0.00% (n/a) | -0.44% (-0.04) |
| Single-LLM | Calendar Year | 2024 (Track 1E) | 100 | 22.0% | 33.0% | 48.5% (16/33) | [32.5%, 64.8%] | +0.07% | -0.23% | +1.41% (+1.69) | -7.08% (-0.85) |
| Single-LLM | Calendar Year | 2025 (Track 1D v2val) | 100 | 41.0% | 36.0% | 36.1% (13/36) | [22.5%, 52.4%] | -1.25% | -1.54% | -0.07% (-0.41) | -5.06% (-0.74) |
| Single-LLM | Calendar Year | 2026 (Track 1C v2val) | 80 | 32.5% | 37.5% | 40.0% (12/30) | [24.6%, 57.7%] | -1.70% | -2.01% | -0.47% (-1.75) | -6.50% (-0.94) |

#### 20-Trading-Day Medium Horizon — Regime Stratification (Exact Partition Conservation = 280 Cells)

| Cohort | Dimension | Regime Bucket | N | NO_EDGE % | Active Cov | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | L/O Comp (Sh) | L/S Comp (Sh) |
|---|---|---|---:|---|---|---|---|---|---|---|---|
| Full-Desk Baseline | Market | US (15 bps) | 140 | 1.4% | 82.1% | 53.0% (61/115) | [44.0%, 61.9%] | +0.70% | +0.55% | +22.11% (+0.61) | +16.58% (+0.47) |
| Full-Desk Baseline | Market | HKEX (40 bps) | 140 | 0.0% | 85.0% | 48.7% (58/119) | [39.9%, 57.6%] | -0.37% | -0.77% | -3.30% (-0.07) | -27.37% (-0.52) |
| Full-Desk Baseline | VIX 3-Tier Regime | Low VIX (<15) | 88 | 0.0% | 80.7% | 47.9% (34/71) | [36.7%, 59.3%] | -0.12% | -0.39% | +4.30% (+0.28) | -7.19% (-0.68) |
| Full-Desk Baseline | VIX 3-Tier Regime | Mid VIX (15-20) | 146 | 1.4% | 84.9% | 55.6% (69/124) | [46.9%, 64.1%] | +0.46% | +0.18% | +6.21% (+0.47) | +7.86% (+0.41) |
| Full-Desk Baseline | VIX 3-Tier Regime | High VIX (>=20) | 46 | 0.0% | 84.8% | 41.0% (16/39) | [27.1%, 56.6%] | -0.33% | -0.61% | -1.08% (-0.15) | -5.85% (-0.99) |
| Full-Desk Baseline | Calendar Year | 2024 (Track 1E) | 100 | 0.0% | 75.0% | 49.3% (37/75) | [38.3%, 60.4%] | -0.23% | -0.51% | +4.75% (+0.50) | -4.55% (-0.62) |
| Full-Desk Baseline | Calendar Year | 2025 (Track 1D v2val) | 100 | 1.0% | 87.0% | 52.9% (46/87) | [42.5%, 63.0%] | +0.61% | +0.33% | +7.26% (+1.14) | -1.26% (-0.15) |
| Full-Desk Baseline | Calendar Year | 2026 (Track 1C v2val) | 80 | 1.2% | 90.0% | 50.0% (36/72) | [38.8%, 61.3%] | +0.01% | -0.27% | -2.46% (-0.37) | +0.01% (+0.07) |
| Full-Desk Calibrated Quorum | Market | US (15 bps) | 140 | 40.7% | 40.7% | 54.4% (31/57) | [41.6%, 66.6%] | +1.39% | +1.24% | +31.53% (+1.02) | +24.55% (+0.75) |
| Full-Desk Calibrated Quorum | Market | HKEX (40 bps) | 140 | 37.9% | 42.1% | 42.4% (25/59) | [30.6%, 55.1%] | -1.76% | -2.16% | -6.49% (-0.23) | -23.92% (-0.61) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Low VIX (<15) | 88 | 39.8% | 36.4% | 46.9% (15/32) | [30.9%, 63.5%] | +1.01% | +0.74% | +3.45% (+0.28) | +0.22% (+0.04) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | Mid VIX (15-20) | 146 | 41.1% | 42.5% | 54.8% (34/62) | [42.5%, 66.6%] | -0.51% | -0.79% | +10.12% (+0.94) | +5.43% (+0.45) |
| Full-Desk Calibrated Quorum | VIX 3-Tier Regime | High VIX (>=20) | 46 | 32.6% | 47.8% | 31.8% (7/22) | [16.4%, 52.7%] | -1.15% | -1.44% | -2.04% (-0.31) | -6.36% (-1.34) |
| Full-Desk Calibrated Quorum | Calendar Year | 2024 (Track 1E) | 100 | 37.0% | 35.0% | 48.6% (17/35) | [33.0%, 64.4%] | +0.89% | +0.60% | +4.02% (+0.52) | +2.73% (+0.39) |
| Full-Desk Calibrated Quorum | Calendar Year | 2025 (Track 1D v2val) | 100 | 40.0% | 43.0% | 53.5% (23/43) | [38.9%, 67.5%] | +0.44% | +0.16% | +7.87% (+1.39) | +5.82% (+1.37) |
| Full-Desk Calibrated Quorum | Calendar Year | 2026 (Track 1C v2val) | 80 | 41.2% | 47.5% | 42.1% (16/38) | [27.9%, 57.8%] | -1.96% | -2.23% | -0.54% (-0.11) | -8.99% (-1.45) |
| Single-LLM | Market | US (15 bps) | 140 | 0.0% | 63.6% | 53.9% (48/89) | [43.6%, 63.9%] | +0.88% | +0.73% | +34.58% (+0.97) | +16.80% (+0.49) |
| Single-LLM | Market | HKEX (40 bps) | 140 | 0.7% | 75.7% | 50.0% (53/106) | [40.6%, 59.4%] | -0.16% | -0.56% | -0.48% (+0.03) | -18.72% (-0.33) |
| Single-LLM | VIX 3-Tier Regime | Low VIX (<15) | 88 | 1.1% | 65.9% | 50.0% (29/58) | [37.5%, 62.5%] | +0.50% | +0.21% | +5.67% (+0.40) | -3.89% (-0.28) |
| Single-LLM | VIX 3-Tier Regime | Mid VIX (15-20) | 146 | 0.0% | 69.9% | 55.9% (57/102) | [46.2%, 65.1%] | +0.49% | +0.20% | +10.19% (+0.82) | +7.55% (+0.46) |
| Single-LLM | VIX 3-Tier Regime | High VIX (>=20) | 46 | 0.0% | 76.1% | 42.9% (15/35) | [28.0%, 59.1%] | -0.50% | -0.78% | +0.16% (+0.04) | -3.49% (-0.72) |
| Single-LLM | Calendar Year | 2024 (Track 1E) | 100 | 1.0% | 60.0% | 50.0% (30/60) | [37.7%, 62.3%] | +0.45% | +0.16% | +6.56% (+0.73) | -1.86% (-0.19) |
| Single-LLM | Calendar Year | 2025 (Track 1D v2val) | 100 | 0.0% | 72.0% | 54.2% (39/72) | [42.7%, 65.2%] | +0.70% | +0.43% | +7.48% (+1.25) | +2.44% (+0.52) |
| Single-LLM | Calendar Year | 2026 (Track 1C v2val) | 80 | 0.0% | 78.8% | 50.8% (32/63) | [38.8%, 62.7%] | -0.26% | -0.56% | +1.82% (+0.37) | -0.78% (-0.03) |

### 8C. Specialist Agreement & Conviction Threshold Frontier (`>=2/4`, `>=3/4`, `4/4` Unanimous vs Calibrated Quorum vs Baseline `conv >= 3/4`)

#### 5-Trading-Day Short Horizon — Consensus & Conviction Frontier (`N = 280` cells)

| Consensus Rule | Predicate | Active Calls | Coverage % | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Rule-Based Baseline (unfiltered)** | `Production rule-based baseline` | 213/280 | 76.1% | 44.1% (94/213) | [37.6%, 50.8%] | -0.64% | -0.92% | -0.1000 | -0.07% (-0.01) | -18.24% (-0.54) | 22.12% |
| **Baseline (conv >= 3)** | `Baseline active calls gated to conv >= 3` | 201/280 | 71.8% | 44.3% (89/201) | [37.6%, 51.2%] | -0.67% | -0.94% | -0.1011 | -0.52% (-0.12) | -17.94% (-0.53) | 21.87% |
| **Baseline (conv >= 4)** | `Baseline active calls gated to conv >= 4` | 96/280 | 34.3% | 44.8% (43/96) | [35.2%, 54.8%] | -0.70% | -0.98% | -0.0749 | +0.57% (+0.32) | -9.43% (-0.51) | 18.45% |
| **Current Calibrated Quorum** | `win>=2, net>=2, opp_ratio<0.65, gating_conv>=3.0` | 32/280 | 11.4% | 40.6% (13/32) | [25.5%, 57.7%] | -0.87% | -1.13% | -0.0802 | +0.84% (+0.48) | -2.87% (-0.31) | 7.87% |
| **Agreement >= 2/4 (Relaxed conv>=2.5)** | `win>=2, net>=2, opp_ratio<0.65, gating_conv>=2.5` | 75/280 | 26.8% | 38.7% (29/75) | [28.5%, 50.0%] | -1.21% | -1.46% | -0.0740 | +0.58% (+0.33) | -12.89% (-0.80) | 16.86% |
| **Agreement >= 2/4 (0 opp, conv>=2.0)** | `win>=2, opp=0, gating_conv>=2.0` | 123/280 | 43.9% | 42.3% (52/123) | [33.9%, 51.1%] | -0.85% | -1.12% | -0.0031 | +0.58% (+0.33) | -17.02% (-0.71) | 22.32% |
| **Agreement >= 3/4 (any opp, conv>=2.0)** | `win>=3, opp<=1, net>=2, gating_conv>=2.0` | 43/280 | 15.4% | 41.9% (18/43) | [28.4%, 56.7%] | -0.80% | -1.09% | -0.1354 | +0.23% (+0.35) | -8.04% (-0.69) | 11.01% |
| **Agreement >= 3/4 (0 opp, conv>=3.0)** | `win>=3, opp=0, gating_conv>=3.0` | 12/280 | 4.3% | 41.7% (5/12) | [19.3%, 68.0%] | +0.18% | -0.07% | -0.1856 | +0.23% (+0.35) | -1.16% (-0.47) | 2.12% |
| **Unanimous 4/4 (conv>=2.0)** | `win=4, opp=0, gating_conv>=2.0` | 11/280 | 3.9% | 27.3% (3/11) | [9.8%, 56.6%] | -2.38% | -2.60% | -0.1412 | +0.00% (n/a) | -3.88% (-0.83) | 4.82% |
| **Unanimous 4/4 (conv>=3.0)** | `win=4, opp=0, gating_conv>=3.0` | 4/280 | 1.4% | 25.0% (1/4) | [4.6%, 69.9%] | -0.83% | -1.04% | -0.2000 | +0.00% (n/a) | -0.87% (-1.00) | 0.87% |

#### 20-Trading-Day Medium Horizon — Consensus & Conviction Frontier (`N = 280` cells)

| Consensus Rule | Predicate | Active Calls | Coverage % | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Rule-Based Baseline (unfiltered)** | `Production rule-based baseline` | 234/280 | 83.6% | 50.8% (119/234) | [44.5%, 57.2%] | +0.15% | -0.12% | +0.0263 | +9.58% (+0.43) | -5.75% (-0.17) | 14.75% |
| **Baseline (conv >= 3)** | `Baseline active calls gated to conv >= 3` | 92/280 | 32.9% | 51.1% (47/92) | [41.0%, 61.1%] | -0.15% | -0.43% | +0.0231 | +3.67% (+0.60) | -11.68% (-0.67) | 14.99% |
| **Baseline (conv >= 4)** | `Baseline active calls gated to conv >= 4` | 76/280 | 27.1% | 50.0% (38/76) | [39.0%, 61.0%] | +0.24% | -0.07% | -0.0088 | +0.00% (n/a) | -9.04% (-0.57) | 11.45% |
| **Current Calibrated Quorum** | `win>=2, net>=2, opp_ratio<0.65, gating_conv>=3.0` | 116/280 | 41.4% | 48.3% (56/116) | [39.4%, 57.3%] | -0.21% | -0.49% | -0.0274 | +11.60% (+0.62) | -1.06% (-0.02) | 9.24% |
| **Agreement >= 2/4 (Relaxed conv>=2.5)** | `win>=2, net>=2, opp_ratio<0.65, gating_conv>=2.5` | 155/280 | 55.4% | 53.5% (83/155) | [45.7%, 61.2%] | +0.58% | +0.30% | +0.0141 | +17.23% (+0.85) | +9.04% (+0.44) | 7.59% |
| **Agreement >= 2/4 (0 opp, conv>=2.0)** | `win>=2, opp=0, gating_conv>=2.0` | 193/280 | 68.9% | 50.3% (97/193) | [43.3%, 57.2%] | -0.11% | -0.40% | +0.0147 | +17.89% (+0.86) | -10.71% (-0.39) | 15.71% |
| **Agreement >= 3/4 (any opp, conv>=2.0)** | `win>=3, opp<=1, net>=2, gating_conv>=2.0` | 91/280 | 32.5% | 50.5% (46/91) | [40.5%, 60.6%] | -0.16% | -0.45% | -0.1067 | +3.67% (+0.60) | -11.96% (-0.68) | 15.27% |
| **Agreement >= 3/4 (0 opp, conv>=3.0)** | `win>=3, opp=0, gating_conv>=3.0` | 50/280 | 17.9% | 42.0% (21/50) | [29.4%, 55.8%] | -1.38% | -1.66% | -0.2792 | +1.18% (+0.23) | -12.69% (-0.86) | 13.69% |
| **Unanimous 4/4 (conv>=2.0)** | `win=4, opp=0, gating_conv>=2.0` | 27/280 | 9.6% | 48.1% (13/27) | [30.7%, 66.0%] | -0.72% | -0.97% | -0.2327 | +0.00% (n/a) | -2.68% (-0.23) | 6.41% |
| **Unanimous 4/4 (conv>=3.0)** | `win=4, opp=0, gating_conv>=3.0` | 18/280 | 6.4% | 38.9% (7/18) | [20.3%, 61.4%] | -1.57% | -1.81% | -0.2439 | +0.00% (n/a) | -4.66% (-0.47) | 7.93% |
