# MarketPulse Cross-Wave Evaluation Comparison (Wave 0 vs Track 1C Enriched 2026 vs Track 1D Unseen 2025 Holdout)

> Deterministic comparison (`gemini-helium-medium`, `execution=next_open`, `15 bps US / 40 bps HKEX` standard vs `30 / 80 bps` 2x stressed, `B=5000`, `block_L=2`, `seed=42`).
> Covers BOTH **Baseline (`_rule_based_verdict`)** and **Calibrated Quorum (`calibrated_rule_based_verdict`)** policies across **5-trading-day (short)** and **20-trading-day (medium)** horizons, plus **Single-LLM** and **Blinded (`--anonymize`)** ablations.

---

## Part A — Full-Desk Baseline Policy (`unblinded_full_desk`)

> Primary Cohort: `unblinded_full_desk` · Baseline Reference: `Wave 0 Price-Only Baseline (2026)`

### 1. 5-Trading-Day Primary Scorecard & Friction Stress Comparison

| Wave / Run | Cutoffs | Policy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit (5d) | Δ Hit vs Base | Net Ex (1x) | Δ Net Ex | Net Ex (2x) | Rank IC | BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Val Clean % (Hard) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | 10 | baseline | 80 | 1.2% | 96.2% | 46.73 | 40.3% (31/77) | baseline | -1.62% | baseline | -1.90% | -0.0973 | -0.033 | -3.76% (-1.08) | -14.03% (-2.57) | 23.8% (146) |
| Wave 2 Track 1C Enriched (2026) | 10 | baseline | 80 | 18.8% | 80.0% | 41.44 | 42.2% (27/64) | +1.9% | -1.56% | +0.06% | -1.83% | -0.0913 | -0.026 | -1.45% (-1.42) | -10.50% (-1.11) | 41.2% (40) |
| Wave 2 Track 1D Unseen Holdout (2025) | 10 | baseline | 100 | 26.0% | 74.0% | 43.94 | 44.6% (33/74) | +4.3% | -0.64% | +0.98% | -0.91% | -0.1590 | -0.041 | -0.20% (-0.35) | +0.12% (+0.07) | 39.0% (59) |

### 2. 20-Trading-Day Medium-Horizon Comparison

| Wave / Run | 20d Dir. Graded | 20d Dir. Hit Rate | 20d Net Ex (1x) | 20d Net Ex (2x) | 20d Rank IC | 20d Brier / BSS | 20d L/O Comp (Sharpe) | 20d L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Wave 2 Track 1C Enriched (2026) | 72 | 50.0% | +0.01% | -0.27% | -0.0090 | 0.2594 / -0.043 | -2.46% (-0.37) | +0.01% (+0.07) |
| Wave 2 Track 1D Unseen Holdout (2025) | 87 | 52.9% | +0.61% | +0.33% | +0.0401 | 0.2521 / -0.012 | +7.26% (+1.14) | -1.26% (-0.15) |

### 3. Regime, Ablation & Blinding Summary

| Wave / Run | US Hit | HKEX Hit | High-VIX Hit | Calm-VIX Hit | Fund-Enriched Hit | Tech-Only Hit | Desk−Single Δ Hit (p) | Unblinded−Blinded Δ Hit (Assessment) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | 36.8% | 43.6% | n/a | n/a | n/a | 40.3% | +3.9% (p=0.6291) | +3.1% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |
| Wave 2 Track 1C Enriched (2026) | 41.2% | 43.3% | 10.0% | 48.1% | 42.2% | n/a | +4.3% (p=0.6875) | n/a |
| Wave 2 Track 1D Unseen Holdout (2025) | 39.5% | 50.0% | 55.6% | 41.1% | 44.6% | n/a | +5.9% (p=0.5078) | -8.3% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |

---

## Part B — Full-Desk Calibrated Quorum Policy (`unblinded_full_desk_quorum`)

> Primary Cohort: `unblinded_full_desk_quorum` · Baseline Reference: `Wave 0 Price-Only Baseline (2026)`

### 1. 5-Trading-Day Primary Scorecard & Friction Stress Comparison

| Wave / Run | Cutoffs | Policy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit (5d) | Δ Hit vs Base | Net Ex (1x) | Δ Net Ex | Net Ex (2x) | Rank IC | BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Val Clean % (Hard) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | 10 | quorum | 80 | 53.8% | 5.0% | 27.86 | 75.0% (3/4) | baseline | -1.40% | baseline | -1.68% | -0.0441 | -0.024 | +0.00% (n/a) | -0.16% (-0.24) | 23.8% (146) |
| Wave 2 Track 1C Enriched (2026) | 10 | quorum | 80 | 57.5% | 7.5% | 24.61 | 33.3% (2/6) | -41.7% | -0.07% | +1.34% | -0.39% | -0.0535 | -0.033 | -0.30% (-1.69) | -0.93% (-2.22) | 41.2% (40) |
| Wave 2 Track 1D Unseen Holdout (2025) | 10 | quorum | 100 | 66.0% | 11.0% | 25.61 | 45.5% (5/11) | -29.5% | -1.23% | +0.17% | -1.50% | -0.1018 | -0.023 | -0.31% (-1.09) | +0.32% (+0.11) | 39.0% (59) |

### 2. 20-Trading-Day Medium-Horizon Comparison

| Wave / Run | 20d Dir. Graded | 20d Dir. Hit Rate | 20d Net Ex (1x) | 20d Net Ex (2x) | 20d Rank IC | 20d Brier / BSS | 20d L/O Comp (Sharpe) | 20d L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Wave 2 Track 1C Enriched (2026) | 20 | 40.0% | -3.31% | -3.65% | -0.3067 | 0.2830 / -0.167 | -1.92% (-0.70) | -8.92% (-1.16) |
| Wave 2 Track 1D Unseen Holdout (2025) | 34 | 58.8% | +1.73% | +1.44% | +0.2472 | 0.2446 / +0.021 | +7.87% (+1.39) | +10.67% (+2.33) |

### 3. Regime, Ablation & Blinding Summary

| Wave / Run | US Hit | HKEX Hit | High-VIX Hit | Calm-VIX Hit | Fund-Enriched Hit | Tech-Only Hit | Desk−Single Δ Hit (p) | Unblinded−Blinded Δ Hit (Assessment) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | 50.0% | 100.0% | n/a | n/a | n/a | 75.0% | +3.9% (p=0.6291) | +3.1% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |
| Wave 2 Track 1C Enriched (2026) | 100.0% | 0.0% | 33.3% | 33.3% | 33.3% | n/a | +4.3% (p=0.6875) | n/a |
| Wave 2 Track 1D Unseen Holdout (2025) | 33.3% | 60.0% | 66.7% | 37.5% | 45.5% | n/a | +5.9% (p=0.5078) | -8.3% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |

---

## Part C — Single-LLM Zero-Debate Ablation (`unblinded_single_llm`)

> Primary Cohort: `unblinded_single_llm` · Baseline Reference: `Wave 0 Price-Only Baseline (2026)`

### 1. 5-Trading-Day Primary Scorecard & Friction Stress Comparison

| Wave / Run | Cutoffs | Policy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit (5d) | Δ Hit vs Base | Net Ex (1x) | Δ Net Ex | Net Ex (2x) | Rank IC | BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Val Clean % (Hard) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | 10 | baseline | 80 | 2.5% | 47.5% | 46.4 | 39.5% (15/38) | baseline | -1.81% | baseline | -2.11% | -0.1639 | -0.045 | -1.88% (-2.11) | -7.27% (-1.40) | 78.8% (18) |
| Wave 2 Track 1C Enriched (2026) | 10 | baseline | 80 | 32.5% | 37.5% | 36.15 | 40.0% (12/30) | +0.5% | -1.70% | +0.11% | -2.01% | -0.1001 | -0.041 | -0.47% (-1.75) | -6.50% (-0.94) | 91.2% (3) |
| Wave 2 Track 1D Unseen Holdout (2025) | 10 | baseline | 100 | 41.0% | 36.0% | 36.93 | 36.1% (13/36) | -3.4% | -1.25% | +0.56% | -1.54% | -0.1753 | -0.052 | -0.07% (-0.41) | -5.06% (-0.74) | 94.0% (7) |

### 2. 20-Trading-Day Medium-Horizon Comparison

| Wave / Run | 20d Dir. Graded | 20d Dir. Hit Rate | 20d Net Ex (1x) | 20d Net Ex (2x) | 20d Rank IC | 20d Brier / BSS | 20d L/O Comp (Sharpe) | 20d L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Wave 2 Track 1C Enriched (2026) | 63 | 50.8% | -0.26% | -0.56% | -0.0510 | 0.2630 / -0.058 | +1.82% (+0.37) | -0.78% (-0.03) |
| Wave 2 Track 1D Unseen Holdout (2025) | 72 | 54.2% | +0.70% | +0.43% | +0.0705 | 0.2509 / -0.007 | +7.48% (+1.25) | +2.44% (+0.52) |

### 3. Regime, Ablation & Blinding Summary

| Wave / Run | US Hit | HKEX Hit | High-VIX Hit | Calm-VIX Hit | Fund-Enriched Hit | Tech-Only Hit | Desk−Single Δ Hit (p) | Unblinded−Blinded Δ Hit (Assessment) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Price-Only Baseline (2026) | 37.5% | 40.9% | n/a | n/a | n/a | 39.5% | +3.9% (p=0.6291) | +3.1% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |
| Wave 2 Track 1C Enriched (2026) | 45.5% | 36.8% | 20.0% | 44.0% | 40.0% | n/a | +4.3% (p=0.6875) | n/a |
| Wave 2 Track 1D Unseen Holdout (2025) | 25.0% | 45.0% | 40.0% | 34.6% | 36.1% | n/a | +5.9% (p=0.5078) | -8.3% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |

---

## Part D — Blinded (`--anonymize`) Full-Desk Baseline Policy (`blinded_full_desk`)

> Primary Cohort: `blinded_full_desk` · Baseline Reference: `Wave 0 Track 1A Blinded (2026)`

### 1. 5-Trading-Day Primary Scorecard & Friction Stress Comparison

| Wave / Run | Cutoffs | Policy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit (5d) | Δ Hit vs Base | Net Ex (1x) | Δ Net Ex | Net Ex (2x) | Rank IC | BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Val Clean % (Hard) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Wave 0 Track 1A Blinded (2026) | 4 | baseline | 32 | 0.0% | 87.5% | 18.82 | 35.7% (10/28) | baseline | -1.48% | baseline | -1.74% | -0.0110 | -0.016 | -4.34% (-3.33) | -1.98% (-0.43) | 59.4% (16) |
| Wave 2 Track 1D Blinded (2025) | 4 | baseline | 32 | 12.5% | 87.5% | 17.36 | 46.4% (13/28) | +10.7% | +0.77% | +2.24% | +0.49% | -0.0933 | -0.042 | +1.13% (+1.02) | -0.08% (+0.00) | 59.4% (3) |

### 2. 20-Trading-Day Medium-Horizon Comparison

| Wave / Run | 20d Dir. Graded | 20d Dir. Hit Rate | 20d Net Ex (1x) | 20d Net Ex (2x) | 20d Rank IC | 20d Brier / BSS | 20d L/O Comp (Sharpe) | 20d L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Track 1A Blinded (2026) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Wave 2 Track 1D Blinded (2025) | 29 | 51.7% | +1.38% | +1.11% | +0.0927 | 0.2529 / -0.012 | +4.26% (+1.06) | +3.38% (+1.17) |

### 3. Regime, Ablation & Blinding Summary

| Wave / Run | US Hit | HKEX Hit | High-VIX Hit | Calm-VIX Hit | Fund-Enriched Hit | Tech-Only Hit | Desk−Single Δ Hit (p) | Unblinded−Blinded Δ Hit (Assessment) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Track 1A Blinded (2026) | 20.0% | 53.8% | n/a | n/a | n/a | 35.7% | +3.9% (p=0.6291) | +3.1% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |
| Wave 2 Track 1D Blinded (2025) | 57.1% | 35.7% | 25.0% | 55.0% | 46.4% | n/a | +5.9% (p=0.5078) | -8.3% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |

---

## Part E — Blinded (`--anonymize`) Full-Desk Calibrated Quorum Policy (`blinded_full_desk_quorum`)

> Primary Cohort: `blinded_full_desk_quorum` · Baseline Reference: `Wave 0 Track 1A Blinded Quorum (2026)`

### 1. 5-Trading-Day Primary Scorecard & Friction Stress Comparison

| Wave / Run | Cutoffs | Policy | Att | NO_EDGE % | Active Cov | Eff N | Dir. Hit (5d) | Δ Hit vs Base | Net Ex (1x) | Δ Net Ex | Net Ex (2x) | Rank IC | BSS | L/O Comp (Sharpe) | L/S Comp (Sharpe) | Val Clean % (Hard) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Wave 0 Track 1A Blinded Quorum (2026) | 4 | quorum | 32 | 65.6% | 15.6% | 9.32 | 60.0% (3/5) | baseline | +0.62% | baseline | +0.27% | -0.0273 | -0.022 | +0.00% (n/a) | +1.77% (+1.04) | 59.4% (16) |
| Wave 2 Track 1D Blinded Quorum (2025) | 4 | quorum | 32 | 68.8% | 21.9% | 8.4 | 28.6% (2/7) | -31.4% | +0.10% | -0.52% | -0.23% | -0.3333 | -0.122 | -0.18% (-0.99) | -1.59% (-0.43) | 59.4% (3) |

### 2. 20-Trading-Day Medium-Horizon Comparison

| Wave / Run | 20d Dir. Graded | 20d Dir. Hit Rate | 20d Net Ex (1x) | 20d Net Ex (2x) | 20d Rank IC | 20d Brier / BSS | 20d L/O Comp (Sharpe) | 20d L/S Comp (Sharpe) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Track 1A Blinded Quorum (2026) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| Wave 2 Track 1D Blinded Quorum (2025) | 14 | 57.1% | +1.90% | +1.64% | +0.2230 | 0.2439 / +0.024 | +4.75% (+1.28) | +4.96% (+0.86) |

### 3. Regime, Ablation & Blinding Summary

| Wave / Run | US Hit | HKEX Hit | High-VIX Hit | Calm-VIX Hit | Fund-Enriched Hit | Tech-Only Hit | Desk−Single Δ Hit (p) | Unblinded−Blinded Δ Hit (Assessment) |
|---|---|---|---|---|---|---|---|---|
| Wave 0 Track 1A Blinded Quorum (2026) | 0.0% | 75.0% | n/a | n/a | n/a | 60.0% | +3.9% (p=0.6291) | +3.1% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |
| Wave 2 Track 1D Blinded Quorum (2025) | 50.0% | 20.0% | 0.0% | 66.7% | 28.6% | n/a | +5.9% (p=0.5078) | -8.3% (NO_MEMORIZATION_ADVANTAGE_DETECTED) |
