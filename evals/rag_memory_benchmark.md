# MarketPulse v2 — Offline RAG, PageIndex & Agent Memory Benchmark

> Deterministic zero-API benchmark across **24 queries** over a 28-document US & HKEX corpus with same-sector distractors, CJK headlines, semantic paraphrases, SEC 10-Q/HKEX page-level navigation, and 6 adversarial point-in-time zero-lookahead memory probes.

## 1. News & Macro Retrieval Comparison (18 Queries across 3 Regimes)

| Retrieval Architecture | Recall@1 | Recall@3 | Recall@5 | MRR | Exact/CJK R@3 | Paraphrase R@3 | Hybrid R@3 |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Dense-Only (Baseline)** | 77.8% (14/18) | 83.3% (15/18) | 100.0% (18/18) | 0.844 | 3/6 (50%) | 6/6 (100%) | 6/6 (100%) |
| **BM25+ (CJK + Exact Code)** | 77.8% (14/18) | 83.3% (15/18) | 83.3% (15/18) | 0.796 | 6/6 (100%) | 3/6 (50%) | 6/6 (100%) |
| **Hybrid RRF (BM25+ + Dense)** | 88.9% (16/18) | 100.0% (18/18) | 100.0% (18/18) | 0.935 | 6/6 (100%) | 6/6 (100%) | 6/6 (100%) |

**Takeaway:** Dense-Only drops sharply on exact HKEX CJK entities (`騰訊`, `阿里巴巴`, `友邦`) and FRED series codes (`DGS10`), while BM25+ drops on zero-overlap semantic paraphrases. **Hybrid RRF (BM25+ + Dense)** achieves the highest combined Recall@1, Recall@3, Recall@5, and MRR across all three query regimes while strictly enforcing `published <= as_of_date`.

## 2. PageIndex Hierarchical Filing Navigation (5 SEC 10-Q & HKEX Queries)

- **Exact Page Top-1 Accuracy:** **5/5 (100.0%)**

| Query ID | Ticker | Target Page | Retrieved Top-1 Page | Section Path | Exact Match |
|---|---|---:|---:|---|---|
| `P01` | `NVDA` | p.14 | p.14 | Item 2 — Management's Discussion and Analysis of Financial Condition and Results of Operations | PASS |
| `P02` | `NVDA` | p.28 | p.28 | Item 1A — Risk Factors | PASS |
| `P03` | `LLY` | p.11 | p.11 | Item 2 — Management's Discussion and Analysis | PASS |
| `P04` | `LLY` | p.22 | p.22 | Item 1A — Risk Factors | PASS |
| `P05` | `0700.HK` | p.8 | p.8 | Management Discussion and Analysis — Gaming & WeChat Video Accounts | PASS |

## 3. Agentic 2nd-Hop Alias Reformulation (`0700.HK` against CJK-Only Corpus @ `2026-06-11`)

- **2nd-hop triggers fired automatically:** `1`
- **CJK-only headline (`騰訊...`) recovered without English ticker in text:** `PASS`
- **Assembled multi-channel evidence:** `6` items (Hybrid RRF `1` · PageIndex `2` · Episodic Memory `2` · Semantic Memory `1`)

## 4. Point-in-Time Zero-Lookahead Memory Audit (`as_of_date = 2026-06-11`)

- **Audit Result:** **6/6 (100%) PASSED**

| Zero-Lookahead Invariant | Status |
|---|---|
| Exclude future articles (`published > as_of_date`) | PASS |
| Exclude future episodic memories (`created_at > as_of_date`) | PASS |
| Mask unsettled episodic outcome (`created_at + 7d > as_of_date`) | PASS |
| Preserve settled historical episodic lessons (`created_at + 7d <= as_of_date`) | PASS |
| Exclude future semantic facts (`updated_at > as_of_date`) | PASS |
| Zero-lookahead preserved end-to-end inside `run_agentic_rag()` | PASS |
