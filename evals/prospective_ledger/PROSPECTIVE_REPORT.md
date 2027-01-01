# Track 2 — Frozen Prospective Weekly Walk-Forward Ledger Report

> Generated (UTC): `2027-01-01T02:59:59+00:00`  
> Hash-Chain Integrity: **VERIFIED PASS** (snapshots=`1`, predictions=`16`, settlements=`0`)  
> Ledger Counts: **Sealed Weeks:** `1` · **Predictions:** `16` · **Settled:** `0` · **Pending:** `16`  
> Statistical Power Gate (`effective_n >= 30`): **ACCUMULATING (`0.00 / 30` = `0.0%`)**

## Methodology & Zero-Lookahead Guarantees

- **Strictly Prospective / Live-as-Of:** Every week freezes Yahoo Finance prices/technicals and archived news strictly `<= as_of_date` (`use_lessons=False`, zero filings/macro/future data).
- **Execution Timing:** `next_open` enters at `T+1` session Open and exits 5 trading sessions later at `T+6` session Open (`close_at_horizon(..., trading_days=5, execution='next_open', use_hk_total_return_bench=True)`).
- **Pending Guard:** Unfinished 5-trading-day horizons remain strictly `pending` — never truncated or settled early.
- **Benchmarks & Transaction Frictions:** US equities benchmarked against `SPY` (`15 bps` round-trip); HKEX `.HK` equities benchmarked against Tracker Fund `2800.HK` with `^HSI` fallback (`40 bps` round-trip).
- **Tamper-Evident Append-Only Chain:** `ledger.jsonl` and `settlements.jsonl` are SHA-256 hash-chained (`prev_hash` -> `entry_sha256`), and historical prediction rows are never mutated upon settlement.

## Hash-Chain Anchors

| Artifact | Records | Head SHA-256 | Status |
|---|---:|---|---|
| `snapshots/week_*_inputs.json` | 1 | *(per-week sealed SHA-256)* | PASS |
| `ledger.jsonl` | 16 | `52d4a4b7156e66a7...` | PASS |
| `settlements.jsonl` | 0 | `0000000000000000...` | PASS |

## Sealed Weekly Provenance

| As-Of Date | Created (UTC) | Tickers | Model | Exec | Temp | Git SHA | Prompt SHA | Inputs SHA-256 | Snapshot SHA-256 |
|---|---|---:|---|---|---:|---|---|---|---|
| `2026-12-31` | `2027-01-01T02:45:02+00:00` | 8 | `gemini-helium-medium` | `next_open` | `0.0` | `b8897864fee5` | `b5fd3814fa71b256` | `36e5f5707174f279...` | `ac3cde82a2071137...` |

## Progress Toward Statistical Power (`effective_n >= 30`)

| Model | Mode | Total | Settled | Pending | Distinct Weeks | Active Dir. Settled | Effective N | Progress | Gate Status |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `gemini-helium-medium` | `full-desk` | 8 | 0 | 8 | 0 | 0 | 0.00 | 0.0% | ACCUMULATING |
| `gemini-helium-medium` | `single-llm` | 8 | 0 | 8 | 0 | 0 | 0.00 | 0.0% | ACCUMULATING |

## Prospective Scorecard

> **Status: Pending Horizon Maturity.** All `16` recorded prediction(s) have unfinished 5-trading-day `next_open` horizons and remain strictly `pending`. The full accuracy, excess alpha, Brier Skill Score, and Rank IC scorecard will populate automatically once `settle` matures completed horizons.

## Ledger Audit Trail

| Seq | As-Of | Ticker | Mode | Model | Signal | Conv | P(up) | Status | Entry -> Settle | Stock Ret | Bench Ret | Net Excess | Correct | Hash |
|---:|---|---|---|---|---|---:|---:|---|---|---:|---:|---:|---|---|
| 1 | `2026-12-31` | `NVDA` | `full-desk` | `gemini-helium-medium` | **SELL** | 4 | 0.44 | pending | — | — | — | — | pending | `a073caae597d` |
| 2 | `2026-12-31` | `NVDA` | `single-llm` | `gemini-helium-medium` | **BEARISH** | 2 | 0.42 | pending | — | — | — | — | pending | `1f945badf10a` |
| 3 | `2026-12-31` | `MSFT` | `full-desk` | `gemini-helium-medium` | **BUY** | 3 | 0.53 | pending | — | — | — | — | pending | `2d1b88a6e47b` |
| 4 | `2026-12-31` | `MSFT` | `single-llm` | `gemini-helium-medium` | **NEUTRAL** | 2 | 0.52 | pending | — | — | — | — | pending | `6443affc9dca` |
| 5 | `2026-12-31` | `LLY` | `full-desk` | `gemini-helium-medium` | **SELL** | 3 | 0.46 | pending | — | — | — | — | pending | `895cbc2753a4` |
| 6 | `2026-12-31` | `LLY` | `single-llm` | `gemini-helium-medium` | **NEUTRAL** | 2 | 0.48 | pending | — | — | — | — | pending | `08e48c9b58f2` |
| 7 | `2026-12-31` | `TSLA` | `full-desk` | `gemini-helium-medium` | **SELL** | 4 | 0.41 | pending | — | — | — | — | pending | `95f10ae3728c` |
| 8 | `2026-12-31` | `TSLA` | `single-llm` | `gemini-helium-medium` | **BEARISH** | 3 | 0.41 | pending | — | — | — | — | pending | `6dc0cbe5e606` |
| 9 | `2026-12-31` | `0700.HK` | `full-desk` | `gemini-helium-medium` | **SELL** | 4 | 0.44 | pending | — | — | — | — | pending | `af519b7b0689` |
| 10 | `2026-12-31` | `0700.HK` | `single-llm` | `gemini-helium-medium` | **BEARISH** | 2 | 0.42 | pending | — | — | — | — | pending | `d0b868f36024` |
| 11 | `2026-12-31` | `9988.HK` | `full-desk` | `gemini-helium-medium` | **SELL** | 4 | 0.41 | pending | — | — | — | — | pending | `1ec7c356da1d` |
| 12 | `2026-12-31` | `9988.HK` | `single-llm` | `gemini-helium-medium` | **BEARISH** | 3 | 0.39 | pending | — | — | — | — | pending | `d2a2a5a7aaf0` |
| 13 | `2026-12-31` | `1299.HK` | `full-desk` | `gemini-helium-medium` | **BUY** | 3 | 0.53 | pending | — | — | — | — | pending | `176b2baa4026` |
| 14 | `2026-12-31` | `1299.HK` | `single-llm` | `gemini-helium-medium` | **NEUTRAL** | 2 | 0.53 | pending | — | — | — | — | pending | `f85d208cfa4a` |
| 15 | `2026-12-31` | `3690.HK` | `full-desk` | `gemini-helium-medium` | **BUY** | 3 | 0.52 | pending | — | — | — | — | pending | `7d7bc7132913` |
| 16 | `2026-12-31` | `3690.HK` | `single-llm` | `gemini-helium-medium` | **NEUTRAL** | 2 | 0.52 | pending | — | — | — | — | pending | `52d4a4b7156e` |
