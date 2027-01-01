# MarketPulse Chief Strategist LLM Synthesis Ablation — Chief Strategist LLM (gemini-helium-medium)


## 1. Chief Strategist LLM Synthesis Ablation

> Model: `Chief Strategist LLM (gemini-helium-medium)` · Cells: `180` across `20` cutoffs × `10` tickers · Parse breakdown: `json=180`, `structured_call=0`, `labeled_header=0`, `unparsed=0`, `error=0` · `NO_EDGE` forecasts cleared: `5d=0`, `20d=0`.

### 1A. Matched 4-Way Scorecard — 5-Trading-Day Short Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 180 | 62.8% | 27.2% | 49.49 | 36.7% (18/49) | [24.7%, 50.7%] | -1.21% | -1.50% | -0.1233 | 0.2737 / -0.107 | -0.99% (-1.61) | -6.24% (-0.55) | 12.27% |
| Deterministic Rule-Based | 180 | 22.8% | 76.7% | 85.38 | 43.5% (60/138) | [35.5%, 51.8%] | -1.07% | -1.34% | -0.1199 | 0.2579 / -0.034 | -1.65% (-0.92) | -10.40% (-0.38) | 25.31% |
| Calibrated Quorum | 180 | 62.2% | 9.4% | 50.22 | 41.2% (7/17) | [21.6%, 64.0%] | -0.82% | -1.10% | -0.0365 | 0.2548 / -0.027 | -0.61% (-1.28) | -0.62% (-0.11) | 3.45% |
| Single-LLM | 180 | 37.2% | 36.7% | 73.08 | 37.9% (25/66) | [27.2%, 49.9%] | -1.46% | -1.76% | -0.1385 | 0.2612 / -0.047 | -0.55% (-1.10) | -11.23% (-0.81) | 18.36% |
| Always-Bullish Baseline | 180 | 0.0% | 100.0% | 99.69 | 52.2% (94/180) | [45.0%, 59.4%] | +0.01% | -0.26% | n/a | n/a | -5.67% (-0.15) | -5.67% (-0.15) | 17.46% |
| Prior-1W Momentum Baseline | 180 | 0.6% | 99.4% | 99.43 | 49.2% (88/179) | [41.9%, 56.4%] | -0.99% | -1.27% | -0.1255 | n/a | -7.06% (-0.64) | -13.32% (-0.84) | 20.70% |
| Benchmark (2800.HK/SPY B&H) | 20p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | -5.90% (-0.23) | — | 13.26% |

### 1A. Matched 4-Way Scorecard — 20-Trading-Day Medium Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 180 | 5.0% | 75.0% | 96.95 | 50.4% (68/135) | [42.0%, 58.7%] | +0.26% | -0.02% | +0.0298 | 0.2582 / -0.033 | +7.45% (+0.66) | +0.63% (+0.08) | 9.64% |
| Deterministic Rule-Based | 180 | 1.1% | 88.3% | 99.1 | 51.6% (82/159) | [43.9%, 59.2%] | +0.34% | +0.06% | +0.0289 | 0.2554 / -0.022 | +4.62% (+0.38) | -1.25% (-0.01) | 9.54% |
| Calibrated Quorum | 180 | 55.6% | 30.0% | 58.86 | 51.8% (28/54) | [38.9%, 64.6%] | -0.14% | -0.44% | +0.0377 | 0.2585 / -0.040 | +5.80% (+0.63) | +0.79% (+0.09) | 10.31% |
| Single-LLM | 180 | 0.0% | 75.0% | 99.69 | 52.6% (71/135) | [44.2%, 60.8%] | +0.25% | -0.03% | +0.0240 | 0.2563 / -0.025 | +9.44% (+0.80) | +1.65% (+0.14) | 8.98% |
| Always-Bullish Baseline | 180 | 0.0% | 100.0% | 99.69 | 50.0% (90/180) | [42.8%, 57.2%] | -0.28% | -0.56% | n/a | n/a | +9.23% (+0.35) | +9.23% (+0.35) | 12.95% |
| Prior-1W Momentum Baseline | 180 | 0.6% | 99.4% | 99.43 | 50.8% (91/179) | [43.6%, 58.1%] | -0.16% | -0.44% | +0.0132 | n/a | +11.82% (+0.66) | +7.78% (+0.36) | 15.64% |
| Benchmark (2800.HK/SPY B&H) | 20p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +17.51% (+0.77) | — | 9.83% |

### 1B. Paired McNemar & Bootstrap Head-to-Head (5d Short Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) vs Deterministic Rule-Based | 180 | 58 | 34.5% | 37.9% | -3.5% | 1/3 (p=0.6250) | [-8.5%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 45.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Calibrated Quorum | 180 | 32 | 37.5% | 37.5% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 60.6% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Single-LLM | 180 | 64 | 35.9% | 37.5% | -1.6% | 0/1 (p=1.0000) | [-5.5%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 70.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Always-Bullish | 180 | 67 | 35.8% | 55.2% | -19.4% | 18/31 (p=0.0854) | [-41.5%, +6.3%] | -1.43% [-4.33%, +1.61%] | [-4.23%, +0.80%] | 5.0% | 81.6% |
| Chief Strategist LLM (gemini-helium-medium) vs Prior-1W Momentum | 180 | 66 | 36.4% | 42.4% | -6.1% | 10/14 (p=0.5413) | [-23.8%, +8.3%] | +0.01% [-1.54%, +1.47%] | [-1.35%, +1.25%] | 17.2% | 35.4% |
| Calibrated Quorum vs Deterministic Rule-Based | 180 | 48 | 29.2% | 45.8% | -16.7% | 4/12 (p=0.0768) | [-32.6%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 21.1% | 0.0% |

### 1B. Paired McNemar & Bootstrap Head-to-Head (20d Medium Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Deterministic Rule-Based (20d) | 180 | 171 | 48.5% | 49.7% | -1.2% | 1/3 (p=0.6250) | [-2.9%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 86.1% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Calibrated Quorum (20d) | 180 | 79 | 46.8% | 46.8% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 48.3% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Single-LLM (20d) | 180 | 171 | 48.5% | 49.7% | -1.2% | 3/5 (p=0.7266) | [-4.2%, +2.2%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 83.3% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Always-Bullish (20d) | 180 | 171 | 48.5% | 49.7% | -1.2% | 47/49 (p=0.9188) | [-16.1%, +13.5%] | +0.66% [-1.11%, +2.49%] | [-0.35%, +2.28%] | 29.4% | 60.7% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Prior-1W Momentum (20d) | 180 | 170 | 48.8% | 51.2% | -2.4% | 29/33 (p=0.7035) | [-12.0%, +8.2%] | +0.35% [-0.91%, +1.64%] | [-0.73%, +1.53%] | 49.4% | 33.6% |
| Calibrated Quorum (20d) vs Deterministic Rule-Based (20d) | 180 | 80 | 46.2% | 48.8% | -2.5% | 1/3 (p=0.6250) | [-6.6%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 40.0% | 0.0% |

---

## 2 (Track 1C — Enriched 2026, 80 Cells). Chief Strategist LLM Synthesis Ablation

> Model: `Chief Strategist LLM (gemini-helium-medium)` · Cells: `80` across `10` cutoffs × `8` tickers · Parse breakdown: `json=80`, `structured_call=0`, `labeled_header=0`, `unparsed=0`, `error=0` · `NO_EDGE` forecasts cleared: `5d=0`, `20d=0`.

### 2 (Track 1C — Enriched 2026, 80 Cells)A. Matched 4-Way Scorecard — 5-Trading-Day Short Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 80 | 63.7% | 26.2% | 22.85 | 42.9% (9/21) | [24.5%, 63.4%] | -1.08% | -1.37% | -0.0123 | 0.2667 / -0.068 | -0.47% (-1.75) | -2.48% (-0.59) | 5.26% |
| Deterministic Rule-Based | 80 | 18.8% | 80.0% | 41.44 | 42.2% (27/64) | [30.9%, 54.4%] | -1.56% | -1.83% | -0.0913 | 0.2563 / -0.026 | -1.45% (-1.42) | -10.50% (-1.11) | 14.74% |
| Calibrated Quorum | 80 | 57.5% | 7.5% | 24.61 | 33.3% (2/6) | [9.7%, 70.0%] | -0.07% | -0.39% | -0.0535 | 0.2547 / -0.033 | -0.30% (-1.69) | -0.93% (-2.22) | 0.93% |
| Single-LLM | 80 | 32.5% | 37.5% | 36.15 | 40.0% (12/30) | [24.6%, 57.7%] | -1.70% | -2.01% | -0.1001 | 0.2600 / -0.041 | -0.47% (-1.75) | -6.50% (-0.94) | 10.69% |
| Always-Bullish Baseline | 80 | 0.0% | 100.0% | 47.06 | 51.2% (41/80) | [40.5%, 61.9%] | +0.35% | +0.07% | n/a | n/a | +3.61% (+0.43) | +3.61% (+0.43) | 8.07% |
| Prior-1W Momentum Baseline | 80 | 0.0% | 100.0% | 47.06 | 45.0% (36/80) | [34.6%, 55.9%] | -1.40% | -1.67% | -0.2537 | n/a | -3.11% (-1.11) | -13.19% (-1.99) | 15.49% |
| Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +0.38% (+0.10) | — | 7.33% |

### 2 (Track 1C — Enriched 2026, 80 Cells)A. Matched 4-Way Scorecard — 20-Trading-Day Medium Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 80 | 6.2% | 78.8% | 45.4 | 50.8% (32/63) | [38.8%, 62.7%] | +0.20% | -0.10% | -0.0123 | 0.2619 / -0.063 | +0.95% (+0.23) | +3.78% (+0.38) | 9.64% |
| Deterministic Rule-Based | 80 | 1.2% | 90.0% | 46.73 | 50.0% (36/72) | [38.8%, 61.3%] | +0.01% | -0.27% | -0.0090 | 0.2594 / -0.043 | -2.46% (-0.37) | +0.01% (+0.07) | 9.54% |
| Calibrated Quorum | 80 | 63.7% | 25.0% | 23.43 | 40.0% (8/20) | [21.9%, 61.3%] | -3.31% | -3.65% | -0.3067 | 0.2830 / -0.167 | -1.92% (-0.70) | -8.92% (-1.16) | 10.31% |
| Single-LLM | 80 | 0.0% | 78.8% | 47.06 | 50.8% (32/63) | [38.8%, 62.7%] | -0.26% | -0.56% | -0.0510 | 0.2630 / -0.058 | +1.82% (+0.37) | -0.78% (-0.03) | 8.98% |
| Always-Bullish Baseline | 80 | 0.0% | 100.0% | 47.06 | 46.2% (37/80) | [35.8%, 57.1%] | -0.51% | -0.79% | n/a | n/a | -4.31% (-0.20) | -4.31% (-0.20) | 12.95% |
| Prior-1W Momentum Baseline | 80 | 0.0% | 100.0% | 47.06 | 47.5% (38/80) | [36.9%, 58.3%] | -0.50% | -0.78% | -0.0519 | n/a | -2.09% (-0.52) | -5.23% (-0.37) | 15.26% |
| Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +1.44% (+0.19) | — | 9.83% |

### 2 (Track 1C — Enriched 2026, 80 Cells)B. Paired McNemar & Bootstrap Head-to-Head (5d Short Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) vs Deterministic Rule-Based | 80 | 24 | 37.5% | 41.7% | -4.2% | 0/1 (p=1.0000) | [-12.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 38.8% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Calibrated Quorum | 80 | 14 | 35.7% | 35.7% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 56.2% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Single-LLM | 80 | 28 | 42.9% | 42.9% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 66.2% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Always-Bullish | 80 | 29 | 41.4% | 51.7% | -10.3% | 9/12 (p=0.6636) | [-44.5%, +17.7%] | -1.18% [-6.00%, +3.09%] | [-6.84%, +1.68%] | 6.2% | 76.2% |
| Chief Strategist LLM (gemini-helium-medium) vs Prior-1W Momentum | 80 | 29 | 41.4% | 37.9% | +3.5% | 4/3 (p=1.0000) | [-12.0%, +16.3%] | +0.46% [-0.27%, +1.65%] | [-0.34%, +1.76%] | 20.0% | 23.8% |
| Calibrated Quorum vs Deterministic Rule-Based | 80 | 22 | 27.3% | 40.9% | -13.6% | 2/5 (p=0.4531) | [-36.8%, +7.4%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 11.2% | 0.0% |

### 2 (Track 1C — Enriched 2026, 80 Cells)B. Paired McNemar & Bootstrap Head-to-Head (20d Medium Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Deterministic Rule-Based (20d) | 80 | 75 | 49.3% | 49.3% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 87.5% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Calibrated Quorum (20d) | 80 | 29 | 37.9% | 37.9% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 42.5% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Single-LLM (20d) | 80 | 75 | 49.3% | 49.3% | +0.0% | 2/2 (p=1.0000) | [-5.5%, +5.2%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 82.5% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Always-Bullish (20d) | 80 | 75 | 49.3% | 44.0% | +5.3% | 25/21 (p=0.6587) | [-18.4%, +27.4%] | +1.15% [-1.45%, +4.20%] | [-1.38%, +3.65%] | 27.5% | 65.1% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Prior-1W Momentum (20d) | 80 | 75 | 49.3% | 46.7% | +2.7% | 15/13 (p=0.8506) | [-10.5%, +14.9%] | +0.90% [-1.03%, +2.80%] | [-0.33%, +2.21%] | 55.0% | 30.2% |
| Calibrated Quorum (20d) vs Deterministic Rule-Based (20d) | 80 | 29 | 37.9% | 37.9% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 32.5% | 0.0% |


---

## 3 (Track 1D — Unseen 2025 Holdout, 100 Cells). Chief Strategist LLM Synthesis Ablation

> Model: `Chief Strategist LLM (gemini-helium-medium)` · Cells: `100` across `10` cutoffs × `10` tickers · Parse breakdown: `json=100`, `structured_call=0`, `labeled_header=0`, `unparsed=0`, `error=0` · `NO_EDGE` forecasts cleared: `5d=0`, `20d=0`.

### 3 (Track 1D — Unseen 2025 Holdout, 100 Cells)A. Matched 4-Way Scorecard — 5-Trading-Day Short Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 100 | 62.0% | 28.0% | 26.64 | 32.1% (9/28) | [17.9%, 50.7%] | -1.30% | -1.60% | -0.1755 | 0.2790 / -0.144 | -0.52% (-1.58) | -3.86% (-0.55) | 7.40% |
| Deterministic Rule-Based | 100 | 26.0% | 74.0% | 43.94 | 44.6% (33/74) | [33.8%, 55.9%] | -0.64% | -0.91% | -0.1590 | 0.2592 / -0.041 | -0.20% (-0.35) | +0.12% (+0.07) | 12.39% |
| Calibrated Quorum | 100 | 66.0% | 11.0% | 25.61 | 45.5% (5/11) | [21.3%, 72.0%] | -1.23% | -1.50% | -0.1018 | 0.2549 / -0.023 | -0.31% (-1.09) | +0.32% (+0.11) | 2.60% |
| Single-LLM | 100 | 41.0% | 36.0% | 36.93 | 36.1% (13/36) | [22.5%, 52.4%] | -1.25% | -1.54% | -0.1753 | 0.2621 / -0.052 | -0.07% (-0.41) | -5.06% (-0.74) | 8.78% |
| Always-Bullish Baseline | 100 | 0.0% | 100.0% | 52.63 | 53.0% (53/100) | [43.3%, 62.5%] | -0.25% | -0.53% | n/a | n/a | -8.96% (-0.50) | -8.96% (-0.50) | 17.46% |
| Prior-1W Momentum Baseline | 100 | 1.0% | 99.0% | 52.37 | 52.5% (52/99) | [42.8%, 62.1%] | -0.67% | -0.94% | +0.0068 | n/a | -4.08% (-0.53) | -0.16% (+0.02) | 6.16% |
| Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | -6.25% (-0.41) | — | 13.26% |

### 3 (Track 1D — Unseen 2025 Holdout, 100 Cells)A. Matched 4-Way Scorecard — 20-Trading-Day Medium Horizon

| Strategy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit Rate | 95% Wilson CI | Net Ex (1x) | Net Ex (2x) | Rank IC | Brier / BSS | L/O Comp (Sh) | L/S Comp (Sh) | L/S Max DD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) | 100 | 4.0% | 72.0% | 51.55 | 50.0% (36/72) | [38.8%, 61.3%] | +0.32% | +0.05% | +0.0245 | 0.2554 / -0.029 | +6.43% (+1.02) | -3.04% (-0.41) | 6.93% |
| Deterministic Rule-Based | 100 | 1.0% | 87.0% | 52.37 | 52.9% (46/87) | [42.5%, 63.0%] | +0.61% | +0.33% | +0.0401 | 0.2521 / -0.012 | +7.26% (+1.14) | -1.26% (-0.15) | 6.56% |
| Calibrated Quorum | 100 | 49.0% | 34.0% | 35.44 | 58.8% (20/34) | [42.2%, 73.6%] | +1.73% | +1.44% | +0.2472 | 0.2446 / +0.021 | +7.87% (+1.39) | +10.67% (+2.33) | 0.76% |
| Single-LLM | 100 | 0.0% | 72.0% | 52.63 | 54.2% (39/72) | [42.7%, 65.2%] | +0.70% | +0.43% | +0.0705 | 0.2509 / -0.007 | +7.48% (+1.25) | +2.44% (+0.52) | 3.77% |
| Always-Bullish Baseline | 100 | 0.0% | 100.0% | 52.63 | 53.0% (53/100) | [43.3%, 62.5%] | -0.10% | -0.37% | n/a | n/a | +14.14% (+0.95) | +14.14% (+0.95) | 6.96% |
| Prior-1W Momentum Baseline | 100 | 1.0% | 99.0% | 52.37 | 53.5% (53/99) | [43.8%, 63.0%] | +0.12% | -0.16% | +0.0360 | n/a | +14.20% (+1.18) | +13.73% (+1.21) | 4.74% |
| Benchmark (2800.HK/SPY B&H) | 10p | — | 100.0% | — | — | — | +0.00% | +0.00% | — | — | +15.84% (+1.45) | — | 3.69% |

### 3 (Track 1D — Unseen 2025 Holdout, 100 Cells)B. Paired McNemar & Bootstrap Head-to-Head (5d Short Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) vs Deterministic Rule-Based | 100 | 34 | 32.4% | 35.3% | -2.9% | 1/2 (p=1.0000) | [-10.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 50.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Calibrated Quorum | 100 | 18 | 38.9% | 38.9% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 64.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Single-LLM | 100 | 36 | 30.6% | 33.3% | -2.8% | 0/1 (p=1.0000) | [-10.5%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 73.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) vs Always-Bullish | 100 | 38 | 31.6% | 57.9% | -26.3% | 9/19 (p=0.0872) | [-51.4%, +15.6%] | -1.61% [-5.30%, +2.77%] | [-4.73%, +1.77%] | 4.0% | 85.7% |
| Chief Strategist LLM (gemini-helium-medium) vs Prior-1W Momentum | 100 | 37 | 32.4% | 46.0% | -13.5% | 6/11 (p=0.3323) | [-40.5%, +7.7%] | -0.34% [-2.62%, +2.24%] | [-2.48%, +1.61%] | 15.0% | 44.4% |
| Calibrated Quorum vs Deterministic Rule-Based | 100 | 26 | 30.8% | 50.0% | -19.2% | 2/7 (p=0.1797) | [-40.0%, +4.5%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 29.0% | 0.0% |

### 3 (Track 1D — Unseen 2025 Holdout, 100 Cells)B. Paired McNemar & Bootstrap Head-to-Head (20d Medium Horizon)

| Comparison (A − B) | Matched | Both Graded | Hit A | Hit B | Δ Hit | McNemar (n10/n01, exact p) | Boot Δ Hit 95% CI (L=1) | Boot Δ Net Ex (L=1) | Boot Δ Net Ex CI (L=2) | Agree % | Flip % |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Deterministic Rule-Based (20d) | 100 | 96 | 47.9% | 50.0% | -2.1% | 1/3 (p=0.6250) | [-5.1%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 85.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Calibrated Quorum (20d) | 100 | 50 | 52.0% | 52.0% | +0.0% | 0/0 (p=1.0000) | [+0.0%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 53.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Single-LLM (20d) | 100 | 96 | 47.9% | 50.0% | -2.1% | 1/3 (p=0.6250) | [-6.1%, +2.1%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 84.0% | 0.0% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Always-Bullish (20d) | 100 | 96 | 47.9% | 54.2% | -6.2% | 22/28 (p=0.4799) | [-24.5%, +12.2%] | +0.22% [-1.94%, +2.35%] | [-0.29%, +1.66%] | 31.0% | 56.9% |
| Chief Strategist LLM (gemini-helium-medium) (20d) vs Prior-1W Momentum (20d) | 100 | 95 | 48.4% | 54.7% | -6.3% | 14/20 (p=0.3915) | [-19.1%, +9.7%] | -0.14% [-1.81%, +1.46%] | [-1.96%, +1.21%] | 45.0% | 36.6% |
| Calibrated Quorum (20d) vs Deterministic Rule-Based (20d) | 100 | 51 | 51.0% | 54.9% | -3.9% | 1/3 (p=0.6250) | [-10.5%, +0.0%] | +0.00% [+0.00%, +0.00%] | [+0.00%, +0.00%] | 46.0% | 0.0% |
