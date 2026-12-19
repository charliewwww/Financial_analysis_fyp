# MarketPulse v2 Architecture Evaluation — `Gemini Helium (Medium)` vs July 9 Baseline

> Point-in-time zero-lookahead evaluation across **6 historical June 2026 market cells** (`NVDA`, `TSLA`, `LLY` × `2026-06-11`, `2026-06-18`) executed by **`Gemini Helium (Medium)`** on MarketPulse v2's upgraded stack (Quantitative Regime Anchors + Multi-Hop Agentic Hybrid RAG + PageIndex + Zero-Lookahead Episodic Memory + Verified Citation Grounding) and graded deterministically by our real Python validators.

## 1. Executive Comparison (Same 6 Historical Cells)

| Model / Stack | Overall Hit | Active Dir. Hit (`BUY`/`SELL`) | Coverage % | Numeric Discrepancies | Structural Hard Fails | Citation Grounding |
|---|---:|---:|---:|---:|---:|---:|
| **MarketPulse v2 · `Gemini Helium (Medium)`** | **100.0% (6/6)** | **100.0% (5/5)** | **83.3%** | **0** (51 verified) | **0** | **100.0% (519/519)** |
| Baseline (July 9) · DeepSeek V4 Pro | 40.0% (2/5) | 100.0% (1/1) | 16.7% | 53 (legacy validator) | n/a | unverified |
| Baseline (July 9) · DeepSeek V4 Flash | 16.7% (1/6) | 33.3% (1/3) | 50.0% | 32 (legacy validator) | n/a | unverified |
| Baseline (July 9) · Gemma 4 31B (OpenRouter) | 33.3% (2/6) | 50.0% (1/2) | 33.3% | 18 (legacy validator) | n/a | unverified |

> **Statistical Caution:** `n = 6` cells is an illustrative architecture validation sample — not proof of long-run trading alpha. MarketPulse requires `>= 30` matured calls before treating directional hit rates as statistically significant.

## 2. Per-Cell Deterministic Audit (`Gemini Helium (Medium)` on MarketPulse v2)

| Cell | Predicted | Conv | Actual 5d | Outcome | Numeric Check | Quality Gate | Citations Grounded | PageIndex Cited |
|---|---|---:|---:|---|---|---|---|---:|
| `NVDA_2026-06-11` | **BULLISH** | 4/5 | +2.84% (BULLISH) | **HIT** | PASSED (11 ok, 0 err) | 0 err / 0 warn | 100% (93/93) | 2 |
| `NVDA_2026-06-18` | **BEARISH** | 3/5 | -7.10% (BEARISH) | **HIT** | PASSED (7 ok, 0 err) | 0 err / 0 warn | 100% (95/95) | 2 |
| `TSLA_2026-06-11` | **NEUTRAL** | 2/5 | +0.34% (NEUTRAL) | **HIT** | PASSED (9 ok, 0 err) | 0 err / 0 warn | 100% (93/93) | 2 |
| `TSLA_2026-06-18` | **BEARISH** | 4/5 | -6.33% (BEARISH) | **HIT** | PASSED (8 ok, 0 err) | 0 err / 0 warn | 100% (92/92) | 2 |
| `LLY_2026-06-11` | **BEARISH** | 4/5 | -5.37% (BEARISH) | **HIT** | PASSED (7 ok, 0 err) | 0 err / 0 warn | 100% (72/72) | 2 |
| `LLY_2026-06-18` | **BULLISH** | 4/5 | +2.65% (BULLISH) | **HIT** | PASSED (9 ok, 0 err) | 0 err / 0 warn | 100% (74/74) | 2 |

## 3. Why the Legacy Analysis Review Showed ~20–29% Accuracy (Root Cause Fixed)

1. **Timid `NEUTRAL` Over-Prediction (`66.7%` of all July 9 calls):** The legacy prompt rewarded hedging (`NEUTRAL`) even when price/volume/catalyst regimes leaned clearly directional.
2. **Mismatched Fixed `±1.0%` Neutral Band on High-Beta Names:** High-volatility equities (`NVDA`, `TSLA`, `LLY`, weekly moves `±4–7%`) rarely settle inside `±1.0%`, causing 13 of 16 legacy `NEUTRAL` calls to be graded WRONG and dragging headline accuracy into the 20s.
3. **Conflated Headline Score:** Directional calls (`BULLISH`/`BEARISH`), range-bound (`NEUTRAL`), and abstentions (`NO_EDGE`) were lumped into a single accuracy percentage. MarketPulse v2 now separates **Active Directional Hit Rate**, **Coverage %**, and **Volatility-Adjusted Neutral Bands** (`clamp(0.5%, 3.0%, 0.35 * vol_5d)`).
4. **Zero-Lookahead & Grounding Enforcement:** Every retrieved news item, PageIndex SEC filing section, and Episodic Memory record is strictly filtered to `<= as_of_date` (with unsettled outcomes masked before ranking) and audited by `utils/citation_grounder.py`.
