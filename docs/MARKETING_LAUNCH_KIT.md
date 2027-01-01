# MarketPulse — Go-To-Market & Distribution Launch Kit

> **Author Profile:** Charlie Wong — Hong Kong Software & AI Engineer (~1.5 yrs experience).  
> **Voice Principles:** Authentic builder, empirical receipts first, leads with negative results and honest statistical limits, zero hype, zero "I beat Wall Street" cringe.  
> **Compliance Rule (SFC Type 4 Safe):** Always frame MarketPulse as an open-source **equity research synthesis, risk-workflow, and LLM evaluation engineering tool** — never regulated stock tips, personalised financial advice, or guaranteed alpha.  
> **Ground-Truth Sources:** [`evals/grand_60_ticker_5year_master_report.md`](../evals/grand_60_ticker_5year_master_report.md) · [`evals/wave5_sec_excerpts_causal_ablation_report.md`](../evals/wave5_sec_excerpts_causal_ablation_report.md) · [`evals/wave9_debate_causal_ablation_report.md`](../evals/wave9_debate_causal_ablation_report.md) · [`docs/B2B_CAPABILITY_BRIEF.md`](B2B_CAPABILITY_BRIEF.md) · [`README.md`](../README.md).

---

## Verified Numbers Cheat-Sheet (Do Not Alter)

| Metric | Verified Value | Honest Caveat to Pair With It |
| --- | --- | --- |
| Campaign Scale | `60` disjoint US + HKEX stocks (`30 US + 30 HKEX`), `5` years (`2022–2026`), `1,538` real `gemini-helium-medium` evals (`N=840` unblinded across `81` cutoffs, `296` 5d / `264` 20d blinded pairs) | Pooled `20d` Net Excess `p=0.16` (`L1 p=0.1585 / L2 p=0.1560`) — **not** `p < 0.05` |
| `Alpha-Risk-Overlay v2` (`20d`, `N=840`) | **`5/5` calendar years positive** (`2022 +3.57%`, `2023 +0.51%`, `2024 +10.36%`, `2025 +10.69%`, `2026 +4.78%`), **`+33.24%` L/S (`+0.71` Sh)**, `+0.71%` 1x / `+0.45%` 2x NetEx, `0` blinding bias (`50.0%` U vs `51.9%` B, `p=1.0000`) | `69.9%` abstention leaves L/O (`+42.55%`) below passive B&H (`+94.56%`, Sharpe `+0.97` vs `+1.00`); HKEX `40 bps` flips `-0.26%` ex-`0992.HK` |
| `5d` Short Horizon (`N=840`) | Negative Net Excess on all 4 LLM arms (`-0.21%` to `-0.50%`) | Conclusively noise after `15/40 bps` frictions — do not trade `5d` |
| SEC `8-K`/`10-Q` Excerpts Ablation (`60` pairs) | Raw prose hurt `20d` ITT NetEx by **`-1.04%`** (Quorum) / **`-1.25%`** (Baseline); `Δ L/S -14.03%` / `-11.00%` | Production keeps `include_filing_excerpts=False` (Structured XBRL only) |
| 2-Round IC Debate Ablation (`66` Track 1J cells) | Cut Max DD **`-40%` to `-77%`**, lifted hit rate `+7.1%` to `+11.5%`, **but** dropped Overlay L/S `+9.80% → +0.79%` (Veto Value Added `-5.33%`) | Hard `score >= 4` veto killed `RSI > 70` breakouts (`0992.HK +124.22%`) — kept 1-Round |
| Numerical Fact Validator v5 | **`39 → 0` hard flags** across `5,580` corpus docs (`38,387` verified claims; `0` real price hallucinations across all 6 universes) | Deterministic regex + snapshot check; catches fabricated numbers before UI |
| Platt OOS Calibration (`τ=8.0`) | Cut Overlay `20d` ECE by **`90%` (2023)**, **`82%` (2022)**, **`76%` (Track 1J)** | Equal-weight/vol-scaled sizing only (no Kelly) |
| Automated CI & Concurrency | **`10,023` passing CI tests** (`716 Core | 847 API | 8,460 UI`, `396` Vitest suites), `12` concurrent SQLite WAL runs with `0` locks | Local Ollama `qwen3.5:9b` runs at `$0.00/board` |
| Track 2 Prospective SHA-256 Ledger | `16` sealed Week 1 calls (`head 52d4a4b7156e...`, `ok=true`) | **`0/16` settled** (pending maturity); requires `>= 30` settled `20d` cohorts |

---

## 1. LinkedIn Posts (3 Ready-to-Publish Drafts)

### Post A — Technical Deep-Dive (Empirical Engineering Story)

**Visual hook:** Attach the 5-Year Annual L/S Bar Chart PNG (`marketpulse-audited-proof-60stocks-5y.png` from the Proof Strip) or a clean 3-bullet graphic comparing the 3 controlled ablations.

```text
Most AI-for-finance demos show one cherry-picked NVDA screenshot and stop there.

Over the past few months I wanted to test whether a multi-agent LLM equity research pipeline actually holds up under strict, zero-lookahead evaluation — so I ran 1,538 real evaluations across 60 disjoint US & HKEX stocks and 5 calendar years (2022–2026), covering the 2022 bear crash, 2023 rate shock, 2024 AI rally, 2025 tariff volatility, and 2026 rotation.

Three things genuinely surprised me — and two of them broke my initial assumptions:

1. Adding raw SEC 8-K / 10-Q management prose into RAG causally HURT 20-day returns.
Across 60 matched US post-earnings pairs (same model, same prices, same structured XBRL numbers — only toggling prose ON vs OFF), raw management excerpts cut 20d intent-to-treat net excess by -1.04% on Quorum and -1.25% on Baseline (Δ L/S -14.03% / -11.00%). Upbeat management prose describes results already priced in, which nudged every specialist into over-trading. Switching to structured XBRL + technicals + macro fixed it.

2. 2-Round "Devil's Advocate" investment-committee debate looked great on hit rate — and destroyed convexity.
On 66 active 20d calls, adding a second-round skeptic lifted hit rates by +7.1% to +11.5% and slashed max drawdown by 40% to 77%. But it vetoed 51–53% of trades — systematically killing RSI > 70 momentum breakouts — dropping Overlay L/S return from +9.80% to +0.79%. In practice, 1-round governance won.

3. Role separation beat both monolithic prompts and naive voting.
In v1, my "Risk Analyst" had a 100% short bias (0/133 BUY calls on 20d). Once we separated directional Alpha analysts from a deterministic CRO Risk Overlay (which never flips direction — it only abstains under High-VIX >= 20, CRO veto, or <2.5x cost hurdle):
• Positive in 5/5 calendar years (2022 +3.57%, 2023 +0.51%, 2024 +10.36%, 2025 +10.69%, 2026 +4.78%)
• +33.24% compounded 20d L/S (+0.71 Sharpe) vs +14.66% for a single-LLM prompt
• Zero memorization bias on 264 blinded --anonymize pairs (50.0% unblinded vs 51.9% blinded, p=1.0000) — whereas naive Calibrated Quorum got flagged for memorization risk (p=0.0192).

And to be completely transparent about the limits (because I think AI engineering needs more honest reporting):
• 5-day signals are conclusively noise after 15/40 bps frictions — do not trade 5d.
• Pooled 20d net excess (+0.71% 1x) sits at bootstrap p=0.16 — NOT statistically significant at p<0.05.
• HKEX 40 bps stamp-duty friction is real (pooled HKEX flips -0.26% if you drop our top outlier 0992.HK).
• Our tamper-evident SHA-256 live prospective ledger (Week 1 head 52d4a4b7156e...) still has 0/16 settled calls pending horizon maturity.

This is an open-source research & evaluation engineering tool — not investment advice or guaranteed alpha. Full reports, JSON artifacts, and MIT code are in the comments if you want to inspect the methodology or poke holes in it.

#AIEngineering #FinTech #LLM #HongKongTech #OpenSource #QuantitativeResearch
```

---

### Post B — HK FinTech / B2B Engineering Proof

**Visual hook:** Side-by-side diagram showing `Raw Prose RAG (-1.04% ITT)` vs `Structured XBRL + Deterministic Numerical Validator v5 (39 → 0 hard flags across 5,580 docs / 38,387 verified claims)`.

```text
If you deploy LLMs in Hong Kong financial services, the hardest problem isn't prompt engineering — it's proving to a risk officer that the model didn't hallucinate a number or leak client data to a third-party API.

While building MarketPulse (an open-source US & HKEX equity research and risk-workflow platform), I learned two lessons that apply well beyond equities to any regulated enterprise AI workflow:

1. Less prose in RAG often beats more prose.
In a controlled 60-pair causal ablation on US earnings packets, injecting raw SEC 8-K/10-Q narrative text alongside structured XBRL fundamentals actually degraded 20-day decision quality by -1.04% to -1.25% ITT net excess. LLMs over-index on persuasive narrative even when the structured table tells a different story. Separating deterministic structured data from narrative summaries immediately improved consistency.

2. Never trust an LLM to fact-check its own numbers.
We built a deterministic post-generation Numerical Fact Validator (v5) that extracts every price, percentage return, margin, EPS figure, and technical level from agent output and cross-checks it against the frozen ground-truth snapshot before anything reaches the UI.
Across 5,580 historical evaluation documents (38,387 verified claims), v5 drove hard numerical flags from 39 down to 0 — with 0 verified real price hallucinations across 60 US & HKEX stocks.

3. Auditability and air-gapped privacy have to be architectural defaults, not afterthoughts:
• Runs 100% locally on Ollama (qwen3.5:9b) at $0.00 marginal API cost — zero document egress.
• Hardened for 12 concurrent live pipeline runs on SQLite WAL / PostgreSQL with serialized writes and ChromaDB locking.
• Every input snapshot, prompt hash, and output is append-only SHA-256 hash-chained for compliance review.
• Backed by 10,023 automated CI tests (716 Core | 847 API | 8,460 UI).

I put together a 1-page technical brief on how these 5 modules (Validator, Bilingual PIT Hybrid RAG, Risk-Overlay Governance, On-Prem Runner, SHA-256 Audit Ledger) translate to on-prem HK enterprise pilots. Link to the open-source repo & brief in the comments — always happy to swap notes with fellow HK FinTech / AI engineers.

#HongKongFinTech #EnterpriseAI #LLMOps #RAG #AICompliance #SoftwareEngineering
```

---

### Post C — Bilingual / Cantonese-Friendly HK Busy-Investor ("上班族") 5-Minute Brief Demo

**Visual hook:** Clean screenshot or short 20-second screen recording of the `08:15 HKT` Commute Brief (`/`) + HKEX `0700.HK` Board-Lot & Rule 501 Tick Position Sizer (`/tickers?ticker=0700.HK`).

```text
喺香港做「上班族」同時睇美股同港股，最慘唔係冇資訊，而係朝早 08:15 搭地鐵得 5 分鐘，開十個 App 都未睇完隔夜 NVDA 同 0700.HK 發生咩事，最後又因為 FOMO 亂咁追貨。

過去大半年我用工餘時間寫咗個開源研究工具 MarketPulse，目的好簡單——唔係派貼士，而係幫自己建立一套有紀律、查到 source 嘅 5 分鐘研究流程：

• 08:15 HKT 跨市場 Commute Brief：一頁過整理隔夜美股同港股（NVDA、MSFT、0700.HK、9988.HK 等）異動、業績倒數同風險提示，唔使逐份新聞碌。
• 真正識港股規則：好多海外工具只計美股碎股，MarketPulse 內置港交所 Rule 501 價位表（Spread Table）同每手股數（Board Lot，例如 0700.HK 100 股、1299.HK 200 股、0005.HK 400 股），連 0.10% 印花稅同止蝕風險上限都計埋。
• 「Should I Buy Now?」防 FOMO Checklist：落單前自動對照止蝕位、盈虧比、14 日內業績風險同倉位集中度。
• $0 成本本地運行：支援 Ollama 本地模型（例如 qwen3.5:9b），唔使比月費 API key，或者用內置 zero-cost seeded demo 60 秒試玩。

順帶講清楚（好重要）：我同時用 60 隻美港股、橫跨 2022–2026 五年跑咗 1,538 次零未來函數回測驗證系統。結果證明 5 日短線幾乎係噪音，20 日 Risk-Overlay 雖然五年都錄得正回報（+33.24% L/S），但統計顯著性得 p=0.16（未達 p<0.05），港股 40 bps 交易成本影響亦好真實。

MarketPulse 純粹係開源研究同風險管理工程工具（唔構成任何投資建議或 SFC Type 4 意見，亦絕對唔係必賺貼士）。MIT 開源 repo 同 60 秒本地 demo 擺喺留言，歡迎香港同行同對 AI + Finance 有興趣嘅朋友試玩同畀意見！

#香港科技 #美股 #港股 #OpenSource #AIEngineering #上班族理財工具 #BuildInPublic
```

### LinkedIn 5-Slide Document Carousel (`4:5` Portrait PDF · `EN | 繁中`)

- **Asset:** [`docs/linkedin-carousel.html`](linkedin-carousel.html) — zero-dependency, self-contained 5-slide (`1080×1350`) visual audit deck in both **English** and **Hong Kong Traditional Chinese** (`?lang=zh` or top-bar `EN | 繁中` toggle).
- **Export Workflow:** Open locally in Chrome/Edge, select `EN` (for Post A / Post B) or `繁中` (for HK Cantonese/bilingual reach), click **Export 5-Slide PDF** (`Print → Save as PDF`, Margins: None, Background graphics: On) to generate an exact 5-page `4:5` PDF, and upload directly as a **LinkedIn Document** post (put the GitHub repo URL in the first comment to avoid reach throttling).
- **Slide Flow:** Slide 1 Cover Hook (`1,538` evals · `60` stocks · `5` years) → Slide 2 Controlled SEC `8-K` Prose RAG Ablation (`-1.04%` to `-1.25%`) → Slide 3 `264`-Pair Blinding Audit (`p=0.0192` Quorum vs `p=1.0000` Overlay + `NFLX 2022-05-06` `VIX 30.19` gate) → Slide 4 `5/5`-Year L/S Bar Chart (`+33.24%` L/S · `0` real hallucinations) → Slide 5 Honest Caveats (`p=0.16`, `5d` noise, `0/16` settled `#52d4a4b7156e`, HK SFC Type 4 research-only) & MIT / HK On-Prem Pilot CTA.

---

## 2. X / Twitter 7-Post Thread

> **Posting tip:** Publish `1/7` with the `1200×630` Retina Audited Proof PNG card attached. Put the GitHub repo link in `7/7` (not `1/7`) so reach isn't throttled.

**Post 1/7 (Hook + Visual: Audited 5-Year Proof PNG Card)**
```text
I ran 1,538 real LLM equity evaluations across 60 disjoint US & HKEX stocks over 5 years (2022–2026) — zero lookahead, next-open fills, real 15/40 bps frictions, and anonymized blinding controls.

Here are the 3 findings that broke my assumptions (including where LLMs completely failed) 🧵
```

**Post 2/7 (Finding 1 — Visual: Wave 5C SEC Excerpts ON vs OFF chart)**
```text
2/7 Surprise #1: Dumping raw SEC 8-K / 10-Q management prose into RAG CAUSALLY HURT 20-day returns.

Across 60 matched US post-earnings pairs (same model, prices, and XBRL numbers):
• Calibrated Quorum: -1.04% ITT net excess (Δ L/S -14.03%)
• Full-Desk Baseline: -1.25% ITT net excess (Δ L/S -11.00%)

Upbeat prose describes already-priced-in earnings and triggers BUY over-trading. Structured XBRL alone won.
```

**Post 3/7 (Finding 2 — Visual: 2-Round Debate Drawdown vs L/S Convexity chart)**
```text
3/7 Surprise #2: Adding a 2nd-round "Devil's Advocate" IC debate cut max drawdown 40%–77% — and destroyed returns.

Across 66 active 20d calls:
• Hit rate jumped +7.1% to +11.5%
• Max DD fell -40% (Overlay) to -77% (Quorum)
• BUT it vetoed 51–53% of calls, killing RSI > 70 breakouts (e.g. 0992.HK +124.22%)
• Overlay L/S collapsed +9.80% → +0.79%

We kept 1-round governance.
```

**Post 4/7 (Finding 3 — Visual: Alpha-Risk-Overlay 5-Year Annual Bar Chart)**
```text
4/7 Surprise #3: Role separation beat both single prompts and naive voting.

In v1, my Risk Analyst had a 0/133 (0%) BUY rate on 20d. Turning Risk into a veto-only CRO Overlay (High-VIX >= 20 gate, CRO veto, 2.5x cost hurdle) produced the ONLY arm positive in all 5/5 years:

• 2022 Crash: +3.57%
• 2023 Bear: +0.51% (sole positive arm)
• 2024: +10.36%
• 2025: +10.69%
• 2026: +4.78%
Total 20d L/S: +33.24% (vs +14.66% Single-LLM).
```

**Post 5/7 (Blinding & Hallucinations — Visual: Blinding Audit + Validator v5 Receipt)**
```text
5/7 Two engineering safeguards every financial LLM eval needs:

1. Anonymized blinding (--anonymize) across 264 20d pairs:
• Alpha-Risk-Overlay: 50.0% unblinded vs 51.9% blinded (p=1.0000, 0 memorization bias)
• Calibrated Quorum: 46.6% vs 39.8% (p=0.0192 — FLAGGED!)

2. Deterministic Numerical Validator v5:
• 39 → 0 hard flags across 5,580 corpus docs (38,387 verified claims, 0 real price hallucinations).
```

**Post 6/7 (Radical Honesty — Visual: Screenshot of Honest Caveats box)**
```text
6/7 Now the honest caveats (zero spin):

• 5-day horizon is pure noise after frictions — every arm lost money. Don't trade 5d.
• Pooled 20d net excess (+0.71%) is p=0.16 — NOT significant at p<0.05.
• HKEX 40 bps stamp-duty drag is real (HKEX flips -0.26% ex-0992.HK).
• Our SHA-256 live prospective ledger (head 52d4a4b7156e...) still has 0/16 settled calls.
```

**Post 7/7 (CTA + Open-Source Repo Link)**
```text
7/7 MarketPulse is MIT open-source — FastAPI + Next.js 16 + LangGraph + 10,023 passing CI tests, runnable at $0.00/board locally on Ollama (qwen3.5:9b) or via 60-second seeded demo.

Research & risk-workflow engineering tool only — not financial advice.

Code, full 60-stock reports & ablation logs:
https://github.com/charliewwww/Financial_analysis_fyp
```

---

## 3. Show HN & Reddit Launch Posts

### 3A. Show HN

**Title:** `Show HN: MarketPulse – Open-source US/HKEX multi-agent research & zero-lookahead LLM eval harness (60 stocks, 5Y)`

```text
Hi HN,

I'm Charlie, a software/AI engineer in Hong Kong (~1.5 yrs in industry). I built MarketPulse (MIT) to answer two questions for myself: (1) can a local-first tool compress US + HKEX equity research into a verifiable 5-minute brief with proper HKEX board-lot and Rule 501 tick math, and (2) when you actually test multi-agent financial LLMs under strict zero-lookahead, anonymized blinding, and realistic transaction costs, what survives?

Repo: https://github.com/charliewwww/Financial_analysis_fyp

What's in the box:
- 4-specialist LangGraph pipeline (Supply Chain, Value, Momentum, Risk/CRO) + deterministic Alpha-Risk-Overlay v2 governance + Platt OOS probability calibration.
- Deterministic Numerical Fact Validator v5 that verifies extracted prices, returns, margins, EPS, and technicals against frozen ground-truth snapshots (39 -> 0 hard flags across 5,580 corpus docs, 38,387 verified claims, 0 verified real price hallucinations).
- Zero-lookahead evaluation harness (next_open execution, 15 bps US / 40 bps HKEX round-trip frictions, SEC XBRL filed <= cutoff, HKEX 90d/60d publication lags, --anonymize blinding controls, B=10,000 moving-block bootstrap, SHA-256 hash-chained prospective ledger).
- FastAPI + Next.js 16 workspace with 10,023 passing CI tests (716 Core | 847 API | 8,460 UI), hardened for 12 concurrent pipeline runs on SQLite WAL, and runnable at $0.00/board locally on Ollama (qwen3.5:9b) or via a 60-second seeded demo (`python scripts/seed_demo.py`).

What surprised me across 1,538 real Gemini Helium Medium evaluations (60 disjoint US & HKEX stocks, 2022–2026):
1. 5-day directional signals are conclusively noise after 15/40 bps frictions (-0.21% to -0.50% net excess across all 4 LLM arms).
2. Controlled 60-pair causal ablation: injecting raw SEC 8-K/10-Q management prose into RAG causally HURT 20d ITT net excess (-1.04% Quorum / -1.25% Baseline, Δ L/S -14.03% / -11.00%) by inflating BUY over-trading on priced-in earnings. Structured XBRL + technicals + macro alone won.
3. Controlled 66-cell causal ablation: adding a 2-round Devil's-Advocate IC debate cut max drawdown 40%–77% and raised hit rate +7% to +11.5%, but killed right-tail momentum breakouts (Overlay L/S dropped +9.80% -> +0.79%).
4. Blinding test (264 matched 20d pairs): Calibrated Quorum got flagged for memorization bias (46.6% unblinded vs 39.8% blinded, McNemar p=0.0192), while role-separated Alpha-Risk-Overlay v2 showed 0 memorization advantage (50.0% vs 51.9%, p=1.0000) and was the only arm positive across all 5 calendar years (+33.24% L/S vs +14.66% Single-LLM).

Honest caveats:
- Pooled 20d net excess (+0.71% 1x) is L1 bootstrap p=0.16 — NOT statistically significant at p < 0.05.
- HKEX 40 bps friction is tough: dropping our top outlier (0992.HK) leaves Grand 1x LOTO at +0.20%, 2x LOTO at -0.05%, and pooled HKEX at -0.26%.
- Track 2 live SHA-256 prospective ledger (head 52d4a4b7156e...) still has 0/16 settled calls pending horizon maturity.

This is a research and evaluation engineering tool, not financial advice. Would love technical critique on the blinding methodology, validator design, or concurrency architecture.
```

---

### 3B. Reddit — `r/LocalLLaMA`

**Title:** `I built a local-first 4-agent financial research + deterministic fact-checker pipeline (runs on Ollama qwen3.5:9b at $0/run) and tested RAG prose vs structured data across 1,538 evals`

```text
Wanted to share an open-source project (MIT) and a RAG finding that surprised me while building it.

MarketPulse is a FastAPI + Next.js 16 + LangGraph workspace that runs 4 specialist agents (Supply Chain, Value, Momentum, CRO Risk) over US & HKEX stocks with a deterministic Numerical Fact Validator and hybrid BM25+/ChromaDB RAG. It auto-probes local Ollama models (`qwen3.5:9b`, `$0.00/board`, zero API keys — verified live across MSFT, LLY, NVDA, 0700.HK, 9988.HK, 1299.HK with 37/37 verified claims and 89.0% mean audited evidence in 40–80s per board).

Three engineering lessons from running 1,538 full evaluations (60 stocks, 5 years) + hardening the local stack:

1. **Structured XBRL beat raw SEC 8-K/10-Q prose RAG in a controlled 60-pair ablation.** Keeping prices, technicals, macro, and structured XBRL identical and toggling raw SEC prose ON vs OFF caused -1.04% to -1.25% worse 20-day ITT net excess across the board. The LLM latched onto promotional management prose about already-priced-in quarters. Production now defaults to structured-only inputs (`include_filing_excerpts=False`).
2. **Deterministic post-generation numerical verification catches what prompts miss.** Validator v5 extracts prices, % returns, margins, EPS, and SMA/52W levels and cross-checks them against the frozen snapshot. Across 5,580 corpus docs (38,387 verified claims), it reduced false-positive hard flags from 39 to 0 while keeping 0 real price hallucinations.
3. **Local SQLite + ChromaDB concurrency bites fast.** Running 12 concurrent agent pipelines exposed SQLite write-lock races and ChromaDB thread contention — fixed with WAL mode, serialized write transactions, explicit Chroma locks, and RFC 8259 finite JSON (`allow_nan=False`) guards (covered by 10,023 CI tests: 716 Core | 847 API | 8,460 UI).

Full disclaimer: research & evaluation tool only (not financial advice; pooled 20d backtest excess is p=0.16, not p<0.05, and 5d is noise).

Repo + 60-second zero-key seeded demo: https://github.com/charliewwww/Financial_analysis_fyp
```

---

### 3C. Reddit — `r/algotrading`

**Title:** `Zero-lookahead audit of a multi-agent LLM equity pipeline across 60 disjoint US+HKEX stocks & 5 years (1,538 evals) — blinding tests, 3 causal ablations, and honest p=0.16 limits`

```text
Because most LLM trading posts skip transaction costs, lookahead controls, and parametric memorization checks, I'm sharing the full zero-spin audit of our open-source evaluation harness (MarketPulse, MIT) — including everything that failed.

**Methodology:**
- 6 completely disjoint 10-stock universes (30 US + 30 HKEX = 60 tickers, 0 overlap) across 5 calendar years (2022 crash, 2023 bear, 2024 AI bull, 2025 tariff vol, 2026 rotation).
- 1,538 real `gemini-helium-medium` calls (`temp=0.0`, `use_lessons=False`): `N=840` unblinded across 81 cutoffs, `296` 5d / `264` 20d blinded `--anonymize` pairs, `306` controlled ablation cells, `16` Track 2 prospective calls.
- `next_open` execution (T+1 open -> T+6 / T+21 open), `15 bps` US / `40 bps` HKEX round-trip (`1x`) and `30/80 bps` (`2x`), SEC XBRL filtered strictly by `filed <= cutoff`, HKEX 90d/60d publication lags, `B=10,000` moving-block bootstrap (`L=2`, `seed=42`).

**What failed / surprised us:**
- **5d horizon is conclusively noise:** Every LLM arm had negative net excess after frictions (-0.21% to -0.50%; Baseline -24.20% L/S, Single-LLM -21.34% L/S).
- **SEC 8-K/10-Q prose RAG ablation (60 matched US pairs):** Raw prose causally hurt 20d ITT net excess (-1.04% Quorum, 95% CI [-2.00%, -0.15%]; -1.25% Baseline, [-2.63%, -0.16%]).
- **2-Round Devil's-Advocate IC debate ablation (66 active 20d cells):** Cut Max DD -40% to -77% and lifted hit rate +7.1% to +11.5%, but killed right-tail breakout convexity (`0992.HK +124.22%`), dropping Overlay L/S from +9.80% to +0.79% (Veto Value Added -5.33%).
- **Contamination blinding (264 20d pairs):** `Calibrated Quorum` got flagged for significant unblinded memorization advantage (46.6% U vs 39.8% B, McNemar 15/4, p=0.0192).

**What survived (and its honest limits):**
- Role-separated `Alpha-Risk-Overlay v2` (Alpha panel separated from veto-only CRO Overlay: VIX>=20 gate, CRO veto, 2.5x cost hurdle) was the **only arm positive in 5/5 calendar years** (`2022 +3.57%`, `2023 +0.51%`, `2024 +10.36%`, `2025 +10.69%`, `2026 +4.78%`), **+33.24% L/S (+0.71 Sh)** vs Single-LLM `+14.66%`, **0 blinding bias** (50.0% U vs 51.9% B, p=1.0000), and passed 1x LOTO (+0.20%).
- **Limits:** Pooled 20d net excess (+0.71% 1x / +0.45% 2x) is **L1 p=0.1585 / L2 p=0.1560 (NOT p<0.05)**; dropping top outlier `0992.HK` slips 2x LOTO to -0.05% and flips pooled HKEX to -0.26%; 69.9% abstention trails passive B&H raw return (+42.55% vs +94.56%, Sharpe +0.97 vs +1.00, DD 13.63% vs 21.07%); Platt OOS (`τ=8.0`) cut Overlay ECE 76–90% in bear/mixed regimes (equal-weight only, no Kelly); Track 2 SHA-256 live prospective ledger (`head 52d4a4b7156e...`) is 0/16 settled so far — no live capital sign-off until >= 30 effective settled 20d cohorts.

Full tables, JSON sidecars, and code (MIT): https://github.com/charliewwww/Financial_analysis_fyp (Research/eval tool only, not financial advice.)
```

---

### 3D. Reddit — `r/SideProject`

**Title:** `Turned my HK university FYP into an open-source US + HKEX equity research workbench (10,023 CI tests, runs locally on Ollama for $0)`

```text
Hey r/SideProject — I'm a software/AI engineer in Hong Kong (~1.5 years experience). Like a lot of retail folks here who track both US tech and Hong Kong stocks (NVDA, MSFT, 0700.HK, 9988.HK), I got tired of juggling 6 tabs every morning at 8:15 AM HKT and using US-only calculators that don't understand HKEX board lots or Rule 501 spread ticks.

So I kept iterating on my final-year project until it became **MarketPulse** (FastAPI + Next.js 16 + LangGraph + ChromaDB, MIT license):
- **60-second Commute Brief:** Overnight US/HKEX moves, earnings countdowns, and 4 specialist analyst cards (Supply Chain, Value, Momentum, Risk).
- **HKEX-native execution discipline:** Official HKEX Rule 501 spread-table ticks, board-lot sizing (100/200/400 shares), 0.10% stamp duty estimates, and a pre-trade anti-FOMO checklist.
- **Deterministic Fact Checker:** Verifies prices/margins/returns against ground-truth data before showing output (0 verified price hallucinations across 5,580 eval docs / 38,387 claims).
- **Runs free locally:** Auto-detects local Ollama (`qwen3.5:9b`, $0/run) or launches a zero-API-key seeded demo in 60 seconds.

I also got paranoid about AI hype, so I built a zero-lookahead evaluation harness and ran 1,538 real evaluations across 60 stocks and 5 years (2022–2026). Highlight: separating risk governance from directional analysts stayed positive 5/5 years (+33.24% 20d L/S) with 0 blinding bias — and honestly, 5-day calls were noise and pooled 20d excess is p=0.16 (not statistically proven alpha), so it's strictly a research & risk-discipline tool.

Repo & 60-second local demo: https://github.com/charliewwww/Financial_analysis_fyp — feedback on the UX or onboarding flow is super welcome!
```

---

## 4. Cold Outreach Templates (3–4 Sentences Each)

### Template 1 — HK Boutique Asset Managers / Family Offices

**Subject:** `Open-source bilingual US/HKEX research synthesis & 0-hallucination validator (built in HK)`

```text
Hi [Name],

I'm a Hong Kong AI & full-stack engineer who built MarketPulse, an open-source research synthesis and risk-governance workbench tailored for US and HKEX equities. Unlike generic chat wrappers, it combines bilingual English/CJK filing retrieval, a deterministic numerical fact-checker (0 verified price hallucinations across 5,580 audited docs / 38,387 claims), and an append-only SHA-256 audit ledger — and runs 100% on-prem via local models with zero external data egress. I've attached a 1-page capability brief outlining how we package these modules for 2–4 week internal research-workflow pilots (strictly internal analyst tooling, no external advice or black-box signals). Would you be open to a brief 15-minute chat next week to see if any part of this fits your team's coverage workflow?

Best,
Charlie Wong
GitHub: https://github.com/charliewwww/Financial_analysis_fyp
```

### Template 2 — HK / APAC SMEs Wanting On-Prem AI Document & Verification Workflows

**Subject:** `On-prem / zero-cloud-egress AI document verification pipeline (1-page brief)`

```text
Hi [Name],

Many Hong Kong teams I speak with want AI to speed up internal document review and reporting, but are blocked by data-privacy policies and the risk of LLMs fabricating numbers. Over the past year I built and battle-tested a production on-prem stack (10,023 CI tests, local Ollama at $0 marginal API cost, deterministic numerical cross-checking across 38,387 verified claims, and SHA-256 audit logging) that keeps sensitive files strictly inside your own network. I've put together a concise 1-page brief showing how these modules deploy as a scoped 2–4 week pilot without vendor lock-in. Happy to share a quick 10-minute walkthrough if on-prem document intelligence is on your roadmap this quarter.

Best,
Charlie Wong
GitHub: https://github.com/charliewwww/Financial_analysis_fyp
```

### Template 3 — Technical Hiring Managers / Staff+ AI Engineering Leads

**Subject:** `AI / Full-Stack Engineer (HK) — 10,023-test multi-agent eval & zero-hallucination validator repo`

```text
Hi [Name],

I'm a Hong Kong software & AI engineer (~1.5 years experience) interested in [Team / Role] at [Company], and wanted to share a concrete engineering sample rather than just a CV. I built MarketPulse (FastAPI, Next.js 16, LangGraph, hybrid BM25+/ChromaDB RAG, 10,023 passing CI tests), focusing on the unglamorous production pieces: 12-run SQLite WAL / ChromaDB concurrency hardening, a deterministic numerical validator (39 → 0 hard flags across 5,580 docs / 38,387 claims), and 1,538 zero-lookahead evaluations with anonymized blinding and 3 controlled causal ablations (including proving raw RAG prose hurt 20d ITT net excess return by 1.04%–1.25%). Repo and audited evaluation reports are here: https://github.com/charliewwww/Financial_analysis_fyp — would welcome a quick conversation if my background aligns with what your team is building.

Best,
Charlie Wong
```

---

## 5. GitHub Repository Launch Checklist

### 5.1. Exact GitHub "About" Description (`151 / 160` characters)

Paste directly into **GitHub Repo → About (gear icon) → Description**:

```text
Verified US & HKEX multi-agent equity research, risk-overlay & zero-lookahead LLM eval platform. 60 stocks, 5Y, 0 real hallucinations, $0 local Ollama.
```

- **Website field:** Set to your live public `/showcase` URL (e.g., `https://<your-domain>/showcase`) so first-time visitors can inspect the audited 60-stock proof in 1 click without logging in.

### 5.2. 12 Curated GitHub Topics

Paste into **GitHub Repo → About → Topics** (exact lowercase hyphenated tags):

```text
multi-agent, llm-evaluation, equity-research, hkex, hong-kong, quantitative-finance, rag, langgraph, ollama, fastapi, nextjs, fintech
```

### 5.3. Profile Pinning & First-Impression Strategy

1. **Pin to Slot #1** on your GitHub profile (`github.com/charliewwww`) — pair with a crisp profile bio (`Software & AI Engineer in Hong Kong · Building verified financial AI & zero-lookahead LLM eval systems`).
2. **Verify `README.md` 15-second scan** on desktop (`1440px`) and mobile: updated `10,023 Tests` badge, 5-year track record table with honest `p=0.16` caveats, 3 empirical findings, Mermaid diagram, and 60-second `seed_demo.py` Quickstart all render cleanly with zero broken links.
3. **Link key artifacts directly from Releases / Discussions:** Cut an annotated release tag (e.g., `v2.0.0-audited-60stock-5y`) linking directly to [`evals/grand_60_ticker_5year_master_report.md`](../evals/grand_60_ticker_5year_master_report.md), [`docs/B2B_CAPABILITY_BRIEF.md`](B2B_CAPABILITY_BRIEF.md), and [`docs/DEMO_WALKTHROUGH_SCRIPT.md`](DEMO_WALKTHROUGH_SCRIPT.md).

### 5.4. Uploading the `1280×640` GitHub Social Preview Image

Once the Wave M2 browser-capture script generates `` `docs/screenshots/github-social-preview.png` `` (`1280×640` px, `< 1 MB` PNG):

1. Open **GitHub Repository → Settings → General → Social preview → Edit → Upload an image...**.
2. Select `` `docs/screenshots/github-social-preview.png` `` and verify safe margins (keep key text centered inside the inner `1120×560` safe frame so X/LinkedIn/Slack link-unfurl crops never clip KPIs).
3. Verify the live unfurl immediately after saving using **LinkedIn Post Inspector**, **X Card Validator**, and a private Slack/WhatsApp paste of the repo URL (and separately test `/showcase` for `opengraph-image.tsx` / `twitter-image.tsx`).

### 5.5. Launch Sequence (48–72 Hour Cadence)

- **T-0 (Pre-flight):** Confirm 6/6 GitHub Actions CI green, run `python scripts/seed_demo.py` cleanly on a fresh DB, record the 90-second video using [`docs/DEMO_WALKTHROUGH_SCRIPT.md`](DEMO_WALKTHROUGH_SCRIPT.md).
- **Day 1 Morning (`08:30 HKT`):** Publish **LinkedIn Post A** (Technical Deep-Dive + Retina 5-Year Proof PNG Card) and **X 7-Post Thread**; link GitHub in first comment / Post `7/7`.
- **Day 1 Evening (`21:00 HKT` / `09:00 ET`):** Submit **Show HN** + **`r/LocalLLaMA`**; stay online for 2 hours to answer technical questions honestly with exact JSON/report links.
- **Day 2 (`08:30 HKT`):** Publish **LinkedIn Post C** (Bilingual HK "上班族" 5-Minute Demo + 90s Loom clip) and **`r/algotrading`** (methodology-first post).
- **Day 3 (`09:00 HKT`):** Publish **LinkedIn Post B** (HK FinTech / B2B Validator + Air-Gap Proof linking [`docs/B2B_CAPABILITY_BRIEF.md`](B2B_CAPABILITY_BRIEF.md)) and send 5–10 targeted **Cold Outreach** messages (Templates 1–3).

---

## 6. Personal Portfolio & Conversion Playbook (GitHub Pin, LinkedIn Featured, Resume Bullets & HK Group Blurbs)

> **Positioning Goal:** Convert profile views from senior AI/full-stack engineers, Hong Kong hiring managers, and boutique family-office / SME technical leads into substantive conversations — using audited numbers and transparent limits instead of buzzwords.

### 6.1. GitHub Profile Pin & LinkedIn Featured Card Copy

- **GitHub Pin Slot #1:** Pin `charliewwww/Financial_analysis_fyp` using the 151-char About description and 12 topics in Section 5, paired with `` `docs/screenshots/github-social-preview.png` `` as the social preview card.
- **LinkedIn Featured Card (Pin as Card #1 on Profile):**
  - **Title:** `MarketPulse — Audited US & HKEX Multi-Agent Research & Zero-Lookahead LLM Eval Platform`
  - **1-Line Subtitle:** `60 disjoint stocks · 5 years (2022–2026) · 1,538 real evals · 0 real numerical hallucinations · 10,023 CI tests · MIT`
  - **Thumbnail:** Upload `` `docs/screenshots/github-social-preview.png` `` (`1280×640`) as the custom Featured preview image and link to your live `/showcase` URL (with a second Featured link pointing directly to `https://github.com/charliewwww/Financial_analysis_fyp` or PR #3).
  - **3-Sentence Caption:**
    ```text
    Built an open-source FastAPI, Next.js 16, and LangGraph research and risk-governance workbench for US and HKEX equities — runnable 100% locally on Ollama ($0.00/board) or via BYO cloud keys and verified by 10,023 passing CI tests. Audited across 60 disjoint stocks and 5 market-cycle years (1,538 real evaluations, 3 controlled causal ablations, 264-pair anonymization blinding), proving raw SEC 8-K prose hurt 20d ITT net excess by 1.04%–1.25% while role-separated Alpha-Risk-Overlay v2 stayed positive 5/5 years (+33.24% L/S, 0 memorization bias, honest p=0.16 caveat). Explore the guest-accessible interactive showcase (/showcase), inspect the open-source repo & PR, or review our 1-page HK on-prem capability brief — strictly research & engineering tooling, not investment advice.
    ```

### 6.2. Three Verified ATS-Friendly CV / Resume Bullets

Copy directly under **MarketPulse — Open-Source Multi-Agent Financial Research & LLM Evaluation Platform (FastAPI, Next.js 16, LangGraph, ChromaDB, Python, TypeScript)**:

- **Engineered a concurrency-hardened, local-first multi-agent equity research platform** (`FastAPI`, `Next.js 16`, `LangGraph`, bilingual English/CJK `BM25+`/`ChromaDB` Hybrid RAG) supporting zero-egress local `Ollama` (`qwen3.5:9b`, `$0.00/board`) and BYO cloud keys, hardened for `12` concurrent live pipeline runs (`SQLite WAL` serialized write transactions, `ChromaDB` locking, RFC 8259 finite JSON) and backed by **`10,023` passing CI tests** (`716` Core, `847` API, `8,460` UI across `396` Vitest suites).
- **Built deterministic Numerical Fact Validator v5 & tamper-evident SHA-256 audit ledger** to cross-verify LLM-extracted prices, returns, margins, EPS, and technicals against point-in-time ground-truth snapshots, reducing corpus hard flags **`39 → 0` across `5,580` documents (`38,387` verified claims, `0` real price hallucinations)** and cryptographically hash-chaining prospective weekly predictions (`next_open`, `filed <= cutoff` SEC XBRL, HKEX 90d/60d publication lags).
- **Designed and executed a zero-lookahead 5-year evaluation harness (`1,538` real LLM runs across `60` disjoint US & HKEX stocks, `2022–2026`)** featuring `264`-pair anonymization blinding, `B=10,000` moving-block bootstrap, Platt OOS calibration (`76%–90%` ECE reduction), and `3` controlled causal ablations — proving raw SEC `8-K`/`10-Q` prose degraded `20d` ITT net excess by **`-1.04%` to `-1.25%`** and validating role-separated `Alpha-Risk-Overlay v2` as the sole `5/5`-year positive architecture (`+33.24%` 20d L/S, `0` blinding bias `p=1.0`; transparent `p=0.16` research scope, non-advisory).

### 6.3. Short Shareable WhatsApp / Telegram Group Blurbs (`<= 80` Words Each)

#### English Blurb (Dev / Quant / FinTech Groups — `71` words)

```text
Built an open-source US & HKEX multi-agent research workbench (MarketPulse, MIT) to test what survives strict zero-lookahead LLM evaluation. Audited across 60 disjoint stocks & 5 years (1,538 evals): 5d signals failed, raw SEC prose hurt 20d excess by 1.04%–1.25%, and role-separated Risk-Overlay stayed positive 5/5 years (+33.24% L/S, 0 blinding bias, honest p=0.16). Runs locally on Ollama ($0). Research tool only — not investment advice.

Showcase: <your-domain>/showcase | GitHub: https://github.com/charliewwww/Financial_analysis_fyp
```

#### Hong Kong Cantonese / Traditional Chinese Blurb (HK Investor & Tech Groups — concise chat format)

```text
分享個自己工餘時間寫嘅開源美港股研究台 MarketPulse（MIT），專為香港上班族同工程師整：內置港交所 Rule 501 價位表、每手股數、零幻覺數值驗證（38,387 項數據核對），仲支援本地 Ollama $0 零外洩運行。用 60 隻美港股、2022–2026 五年跑咗 1,538 次零前視偏差回測，Risk-Overlay 連續 5 年正回報（+33.24% L/S、盲測 0 偏差，但 p=0.16 未達 p<0.05）。純研究工具唔係投資建議，歡迎睇 Showcase 同試玩：

Showcase：<your-domain>/showcase ｜ GitHub：https://github.com/charliewwww/Financial_analysis_fyp
```


