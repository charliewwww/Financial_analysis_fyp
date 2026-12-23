# MarketPulse

> Multi-agent US & HKEX institutional equity research, hybrid RAG, risk-disciplined trade planning, and zero-lookahead LLM evaluation platform.

[![CI](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml/badge.svg)](https://github.com/charliewwww/Financial_analysis_fyp/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![LangGraph](https://img.shields.io/badge/Orchestration-LangGraph-1C3C3C)
![ChromaDB](https://img.shields.io/badge/RAG-ChromaDB-FF6F00)
![Tests](https://img.shields.io/badge/Tests-2%2C000%2B%20%7C%20421%20Core%20%7C%20392%20API%20%7C%201%2C190%2B%20UI-2EA043)

MarketPulse turns raw US and Hong Kong market data, zero-config SEC/HKEX filings, live earnings/dividend catalysts, macro releases, and bilingual news into a **60-second cross-market commute brief & Guided 3-Step Daily Action Queue** (**`7–12ms`** warm responses across **5/5 startup pre-warmed live market endpoints** via loop-safe, cancellation-safe `asyncio.shield` single-flight coalescing including **live HKEX Hang Seng TECH ETF `3033.HK`**, Interactive **Dual-Market HKEX / US Session Clock & Ritual Popover** in `MarketSessionPulseBar` with live HKT & New York ET clocks, HKEX/NYSE status & **`08:15 / 12:15 / 21:00` HKT** office-worker rituals, **Pre-Sleep Futu/IBKR Checklist**, **Home Daily Queue 1-Click `Arm Missing Stops (N)`**, **1-Click Full Interactive HK/US Guided Demo Mode** across `/`, `/plans`, and `Cmd+K` with clean reset, **`"Changed Since Last Visit"` Thesis Drift Delta Engine**, **live overnight `1D %` / `±3.0%` Gap Alerts**, **100% App-Wide Portfolio, Pin & Private-Note Awareness across all 10 stock surfaces** — `/`, `/tickers`, `/list`, `/signals`, `/sectors`, `/supply-chain`, Compare Cockpit, `30s` Blitz, `Cmd+K`, and `FloatingEvidenceChat` — plus `/agents` persistent custom desk weights (`marketpulse-desk-weights-v1`) & `In Book` ticker chips, & **`30s` Blitz Drawer** Buy Check / Watchlist Star / Private Note / `In Book · N sh` + 1-click `Arm Stop` / `Arm Alerts` / `Log Plan`), a **Personal Portfolio Co-Pilot (`/portfolio`)** (HKD/USD holdings audit into `HOLD / TRIM / ADD / STOP AT RISK`, **Position Trim/Add Rebalance Simulator** with **Target-Weight 1-Click Share Solver (`10%/15%/20%/Cap`) & 3-Line Broker Order Ticket**, **Official HKEX Rule 501 Spread Table Tick Precision (`hkex-ticks.ts`, 11 bands `HK$0.001–HK$5.00`)** & HKEX board-lot snapping, **HKEX Stamp Duty (`0.10%`) & US/HK Broker Fee Reality Engine** live-synced to `preferredBroker` across Trade Planner, Rebalance & Multi-Stock Basket Allocator, House Money cushion & 5s `Undo`, **Portfolio Sector Concentration & Tech/AI Cluster Guard** `>50%` single-sector / `>65%` Tech-Beta warning + same-sector `Compare Top 2` + `Copy Mix`, **Monthly Payday DCA Allocator** with `Rebalance Underweight` / `Balance Non-Tech` / `Top Conviction`, HKEX board-lot progress & max single-name cap, **HK/US Passive Income, Dividend Tax Reality (`30% US W-8BEN / 0% HK Local / 10% H-Share` + monthly passive cashflow) & Dry Powder Runway (`PortfolioIncomeCard`)**, **Underwater Loss-Asymmetry Recovery Strip** with mind-reading **`Avg-Down Sim` / `Trim Sim →` auto-focus bridges** & 1-click **`Log Journal`**, **Holding Buy-Thesis Tags** & **1-Click `Arm All Missing Stops`**, **Portfolio Stress-Test & FX Shock Simulator** `-15%..+15%` Split US/HKEX, USD/HKD peg, **Macro Crash Scenarios (`HK Tech Selloff`, `US AI Correction`, `Fed Hawkish Shock`), `Copy Stress Report (.md)` & 10th `1200×630` Retina PNG Card (Privacy-Safe Portfolio Stress-Test Survival Card with `Hide $` default)**, **1-Click Futu/IBKR CSV Import/Export with `thesis_tag` / `buy_thesis` round-trip & 1-Click `Download Template (.csv)`**, **Exposure & Concentration Guard** with **two-way Single-Name Cap Quick-Tuner (`20%/25%/30%/35%`)**, `Compare Top 2` & privacy-aware **`Copy Brief (.md)`**, **Personal Holdings Earnings Ambush Radar with filter chips (`All`, `Earnings`, `Dividends`, `≤14d Urgent`), `Copy Brief (.md)` & `.ics` Calendar Export**, overnight `-3%/-5%` drawdown guard & idle cash deployment recommender), **Risk-Capped 3-Tranche Scaled Entry Planner** (`50/50`, `40/35/25`, `25/35/40`, guaranteed `Max Loss ≤ Cap`, Official HKEX Rule 501 tick & board-lot snapping & 1-click `Arm Pullback Entry` alert), **`AppNav` Alerts Hub** (`+ Quick Alert` `700 → 0700.HK` auto-normalization, **Proximity Gauge**, **Inline Price Edit** & **1-Click `Re-Arm ±2%` Ladder Step**), **Personal Risk Profile, Desk Risk Persona Presets, Instant US/HKEX Position-Sizing Reference Matrix + `Copy Risk Rules (.md)` & Broker Defaults Global Sync** (`US $`, `HKEX HK$`, `Risk %`, `Max Single-Name Cap %`, `Preferred Broker` synced across Trade Planner, Rebalance Simulator, Allocator, Buy Check, Exposure Guard & Daily Queue), a **1-Click `"Should I Buy Now?"` Anti-FOMO Gate** (5 institutional checks + **Live Pre-Buy `Your Book Impact` Guard** tracking real-time weight shift vs cap, Tech/AI cluster beta & idle USD/HKD cash shortfall + exact pullback limit pricing + **Pin-to-Stalk & Pullback Nudge** + in-place `/list` Buy Check), a **two-stage institutional decision desk** (4-desk consensus, `Ask Desk` challenges, Resilient **Evidence Chat with 1-Click `Save to Note` & `Copy Thread (.md)`**, **Sticky Decision Desk Jump Bar** with `B`/`P` shortcuts, **Unified `?` Keyboard Shortcuts Hub (`Open Search ⌘K`)**, **Contextual `250ms` Hover Peek Cards** across `/`, `/list`, `/signals`, `/sectors`, `/supply-chain`, **Editorial Reading Ergonomics** with `Focus Width` `max-w-3xl`, `Collapse All / Expand All` & TOC auto-expand across Full Research Dossier, `/reports/[id]` & `/signals/[id]`, Pre-Trade 4-Point Flight Check, **1-Click 3-Line Futu/IBKR Broker Bracket Ticket (HKEX Rule 501 tick-snapped) & Net-After-Fee `1R/2R/3R` Profit Ladder**, **Interactive 60fps Draggable What-If Price Simulator with 1-Click `Arm Alert @ Simulated Price` (Rule 501 ticks) & `Copy What-If`**, `-3%/-5%` gap stress, `1R/2R/3R` scale-out alerts, **10 Institutional `1200×630` Retina PNG Cards** adding the **Privacy-Safe Portfolio Stress-Test Survival Card**, **100.0% Zero-`.al-glass` Solid Editorial UI across all 25 Next.js routes**, and **12/12 Full-App Export & Print/PDF Parity**), a **Private Per-Ticker Investment Notebook, Personal Trade Journal with Quick Manual Trade Entry Modal (`700 → 0700.HK` + live R:R preview), Mistake Autopsy Coach, Private 9-Store Full-Workspace `.json` Backup & Atomic Restore** (`deskWeights` 9th store + legacy `6/7/8`-store compat + `Last backed up` freshness badge; BYO API keys excluded) & **1-Click Weekly Review Executive Packet** (`/profile` Notebook Hub + `Cmd+K` bilingual `筆記`/`備忘` `YOUR NOTES` search, `/profile#trade-journal` Instant Search, Outcome/Mistake Filters `Wins +R` / `Losses -R` / `Oversized >1.5%`, Discipline Streak Telemetry, Discipline Grade `A–D`, Notion/Obsidian `.md` Copy & Download, HKEX vs US edge split, oversized-risk leak detection, **Sleep-Well Discipline Streak, Habit Milestones (`3d / 7d / 14d / 30d`), Quick Check-In & 30-Day Heatmap** at `/profile#discipline-heatmap`), a **Local Ollama `$0.00` Cloud-API Counterfactual Savings Calculator** on `/spend` (`GPT-4o / Claude Sonnet / Gemini Pro` live savings & 30-day desk projection), and a **zero-lookahead 5-day track record with Interactive Paper-Equity Track Record Simulator** (`$10k–$50k` / `HK$100k–$500k` vs `SPY`/`^HSI`, broker fee toggle & **`Share Proof Card`**) (**Milestone Cycle 100 · `2,000+` automated tests (`1,190+` frontend across `78` Vitest files + `813` backend Core/API) · `85+` consecutive green CI cycles**)—running at **`$0.00/board`** in zero-API-key **Ollama flagship mode** (**6/6 US + HKEX Flagship Live Proof:** `MSFT 92% · LLY 92% · 0700.HK 91% · NVDA 89% · 9988.HK 88% · 1299.HK 82%` → **`37/37` 100% verified claims · `89.0%` mean audited evidence · `6/6` coherent Stage-2 Dossiers**) or via BYO cloud keys.

*Disclaimer: MarketPulse is an engineering and research platform — model outputs are not financial advice.*

---

## Next-Gen Capabilities at a Glance

| Pillar | Routes / Components | Shipped Capabilities |
| --- | --- | --- |
| **60-Second Cross-Market Commute Brief & Morning Readiness** | `/` | Interactive **Dual-Market HKEX / US Session Clock & Ritual Popover** in `MarketSessionPulseBar` (live HKT & New York ET clocks, HKEX/NYSE status, **`08:15 / 12:15 / 21:00` HKT** office-worker rituals), **1-Line Morning Readiness Cockpit Strip** (unifying Action setups, Overnight Gaps ≥3%, Imminent Events ≤14d, Armed Alerts, Active Trade Plans, and Reviewed Progress with 1-click filtering + Morning Packet / Print Masthead telemetry), **Home Daily Queue 1-Click `Arm Missing Stops (N)`**, **5/5 (100%) Startup Pre-Warmed Live Market Endpoints with Loop-Safe, Cancellation-Safe (`asyncio.shield`) Single-Flight Async Coalescing** (`7–12ms` warm across Regime, FX, Catalysts, US/HK Quotes, & `/markets/sectors` for `sectors:us` & `sectors:hk`, plus **live HKEX Hang Seng TECH ETF `3033.HK`** replacing dead `^HSTECH` with zero 404 logs), **Live Overnight `1D %` Move Pills & `±3.0%` Gap Alerts + 1-Click `Gaps ≥3%` Filter**, `US + HKEX` triage buckets (`Action / Review`, `Watch Levels`, `Safe to Ignore`), live `GET /api/v1/markets/catalysts` earnings & dividend countdowns (`Halve Risk for Earnings` within 14 days), 1-click **`Start 60s Blitz`** commute review CTA (`←`/`→`, `R` → auto-advance → `✓ Blitz Complete`) with **end-to-end `30s` Blitz Drawer execution** (1-click **Watchlist Star** toggle, 1-click **`Arm Alerts`**, & 1-click **`Log Plan`** with authentic HKEX board-lot rounding into Trade Journal), and 1-click `Copy 60s Brief`, `Morning Packet (.md)` & institutional **`Print Sheet`** export. |
| **Two-Stage Institutional Decision Desk, Reading Ergonomics & 12/12 Export Parity** | `/tickers`, `/signals`, `/signals/[id]`, `/reports`, `/reports/[id]`, `/sectors`, `/supply-chain`, `/agents` | **Stage 1:** 4-Desk Consensus (`Supply Chain`, `Value`, `Momentum`, `Risk`) + Chief Strategist House Verdict, **Persistent Custom Desk Weights (`marketpulse-desk-weights-v1`) & Portfolio `In Book` Ticker Chips on `/agents`**, **Above-the-Fold Live Event-Risk Hero Pill**, **1-click `Ask Desk` specialist challenges** & **Resilient Evidence Chat (`FloatingEvidenceChat`) with Book/Note Context, JSON Recovery, 1-Click `Save to Note` & `Copy Thread (.md)` / `Copy Q&A`** (solid dark mode), 6-Angle Factor Matrix with Cross-Desk Tension Spotlight, **Pre-Trade 4-Point Flight Check** (`Stop · R:R · Earnings · Macro`), **Official HKEX Rule 501 Spread Table Tick Engine (`hkex-ticks.ts`, 11 bands `HK$0.001–HK$5.00`)** & **HKEX Stamp Duty (`0.10%`) & US/HK Broker Fee Reality Engine** (live-synced to `preferredBroker`), **1-Click 3-Line Futu/IBKR Broker Bracket Ticket (HKEX Rule 501 tick-snapped) & Net-After-Fee `1R/2R/3R` Profit Ladder**, **What-If Simulator 1-Click `Arm Alert @ Simulated Price` (Rule 501 ticks) & `Copy What-If`**, **Single-Trade Overnight Gap-Through-Stop Stress (`-3%` / `-5%`)** in `TradeDisciplinePlanner` & `Copy Ticket`, **1R / 2R / 3R Scale-Out Profit Ladder + 1-Click `Arm 1R/2R/3R` Scale-Out Alerts**, **`/signals/[id]` 1-click `Arm Alerts` & `Log Plan`**, **Portfolio/Pin/Note-Aware Head-to-Head Compare Cockpit** with live **Catalysts, HKEX Min-Lot & 1-Click `Arm Alerts`**, and bilingual HKEX identity (`0700.HK · Tencent 騰訊`).<br>**Stage 2:** 6-Section Institutional Initiation Dossier (`6/6` directionally coherent flagship dossiers) with **Quick-Jump Section TOC + `~X min scan`**, **Editorial Reading Ergonomics** (**`Focus Width` `max-w-3xl`** + **`Collapse All / Expand All`** + **TOC auto-expand** across Full Research Dossier, `/reports/[id]`, and `/signals/[id]`), Bull/Base/Bear Scenario Matrix, **Dossier-to-Sizer smooth jump**, zero-paragraph-wall tear-sheet tables, per-section **`Copy Section`**, **`Copy Profile`** on `/profile`, **`Copy Local .env`** on `/settings`, Zero-Lookahead Audit Proof receipt, and **12/12 Full-App Export & Print/PDF Parity**. |
| **HKEX/US Portfolio Allocator, Rule 501 Ticks, Fee Reality, Alerts Ladder & Trade Journal** | `TradeDisciplinePlanner`, `ScaledEntryTrancheCard`, `PortfolioRiskAllocator`, `/list`, `/profile#trade-journal`, `AppNav` | **Official HKEX Rule 501 Spread Table Tick Engine (`hkex-ticks.ts`, 11 bands `HK$0.001–HK$5.00`)** + Official HKEX board-lot rounding (`100–1,000 sh/lot`), **HKEX Stamp Duty (`0.10%`) & US/HK Broker Fee Reality Engine** (`TradeDisciplinePlanner`, `PortfolioRebalanceCard`, & **Multi-Stock Basket Broker Fees across `/list`**, live-synced to `preferredBroker`), **Trade Discipline Planner** with **1-Click 3-Line Futu/IBKR Broker Bracket Ticket & Net-After-Fee `1R/2R/3R` Profit Ladder** + **Risk-Capped 3-Tranche Scaled Entry Planner** (`50/50`, `40/35/25`, `25/35/40`, guaranteed **`Max Loss ≤ Cap`**, Rule 501 tick + HKEX board-lot snapping & 1-click **`Arm Pullback Entry`** alert), **Single-Trade Overnight Gap-Through-Stop Stress (`-3%` / `-5%`)**, **1R / 2R / 3R Scale-Out Profit Ladder + 1-Click `Arm 1R/2R/3R` Scale-Out Alerts**, live USD/HKD FX equivalent & 1-click **`Copy Ticket`**, **Pre-Trade 4-Point Flight Check**, **`AppNav` Alerts Hub** (`+ Quick Alert` `700 → 0700.HK` auto-normalization, **Proximity Gauge**, **Inline Price Edit** & **1-Click `Re-Arm ±2%` Ladder Step**), **Watchlist `/list` Live `In Book · N sh` Overlay, Private Note Micro-Badges, `In Book (N)` & `Pinned (N)` Filters, Row `★ Pin` Sync & `Evidence`/`Conviction` Sort Keys**, **Unified HK$/US$ Cross-Border FX Exposure Lens** across Allocator and Trade Journal, **Live Overnight `1D %` Move Pills & `±3.0%` Gap Alerts + 1-Click `Gaps ≥3%` Filter** + institutional Print Sheet on `/list`, **Multi-Stock Portfolio Ticket Allocator** with **Interactive Basket Checkboxes**, **1-Click `Skip Earnings ≤14d` Guard**, live catalyst pills, per-ticker **`Halve Earnings Risk`** toggle & automatic `5.0%` Sleep-Well Heat Cap scaling, **`-3% / -5%` Overnight Gap Stress Test**, 1-click **`Arm Sized Stops`**, **`Copy Alerts`** & **`Log Sized Plans`**, **Personal Trade Plan Journal** (`/profile#trade-journal`) with **Quick Manual Trade Entry Modal (`700 → 0700.HK` auto-normalization + live R:R preview)**, **Instant Search, Outcome/Mistake Filters (`Wins +R`, `Losses -R`, `Oversized >1.5%`) & Discipline Streak Telemetry**, **1-Click Quick-Lifecycle (`Fill → Open`, `Hit +XR`, `Stopped -1R`) + 5-second inline `Undo` banner**, zero-scrollbar desktop Open table, `Copy Profile`, multi-currency filter, live USD/HKD unrealized P&L, **open/closed R-Multiples & Realized Expectancy**, defined-stop discipline KPIs, post-trade lessons, institutional Print/PDF & RFC-4180 CSV export, plus bilingual `Cmd+K` (`騰訊 vs 阿里`, `交易日誌`, `筆記`/`備忘`, `跳空`, `板塊`, `本地模型`), **100% solid-opaque dark mode overlays**, and **Unified `?` Keyboard Shortcuts Hub (`Open Search ⌘K`)** (`J / K / I / R / Esc / ?`). |
| **Practical Problem-Solver, 10/10 Context Surfaces & Retention Engine** | `/portfolio`, `/`, `/tickers`, `/list`, `/signals`, `/sectors`, `/supply-chain`, `/profile`, `/performance`, `/plans` | **Personal Portfolio Co-Pilot (`/portfolio`)** auditing HKD/USD holdings into `HOLD / TRIM / ADD / STOP AT RISK` with **Position Trim/Add Rebalance Simulator** (**Target-Weight 1-Click Share Solver `10%/15%/20%/Cap` & 3-Line Broker Order Ticket**, Rule 501 tick & HKEX board-lot snapping, **HKEX Stamp Duty `0.10%` & Broker Fee Reality**, House Money cushion, 5s `Undo`), **Portfolio Sector Concentration & Tech/AI Cluster Guard** (`>50%` single-sector / `>65%` Tech-Beta warning + same-sector `Compare Top 2` + `Copy Mix`), **Monthly Payday DCA Allocator** (`Rebalance Underweight`, `Balance Non-Tech`, `Top Conviction` with HKEX board-lot progress & max single-name cap), **HK/US Passive Income, Dividend Tax Reality (`30% US W-8BEN / 0% HK Local / 10% H-Share` + monthly passive cashflow) & Dry Powder Runway (`PortfolioIncomeCard`)**, **Underwater Loss-Asymmetry Recovery Strip** with mind-reading **`Avg-Down Sim` / `Trim Sim →` auto-focus bridges** & 1-click **`Log Journal`**, **Holding Buy-Thesis Tags** & **1-Click `Arm All Missing Stops`**, **Portfolio Stress-Test & FX Shock Simulator** (`-15%..+15%`, Split US/HKEX, USD/HKD peg, **Macro Crash Scenarios `HK Tech Selloff` / `US AI Correction` / `Fed Hawkish Shock`, `Copy Stress Report (.md)` & 10th `1200×630` Retina PNG Card — Privacy-Safe Portfolio Stress-Test Survival Card with `Hide $` default**), **1-Click Futu/IBKR CSV Import/Export with `thesis_tag` / `buy_thesis` round-trip & `Download Template (.csv)`**, **Exposure & Concentration Guard** (**two-way Single-Name Cap Quick-Tuner `20%/25%/30%/35%`**, `Compare Top 2` & privacy-aware **`Copy Brief (.md)`**), **Personal Holdings Earnings Ambush Radar with filter chips (`All`, `Earnings`, `Dividends`, `≤14d Urgent`), `Copy Brief (.md)` & `.ics` Calendar Export**, overnight `-3%/-5%` drawdown guard & idle cash deployment recommender; **100% App-Wide Portfolio, Pin & Private-Note Awareness across all 10 stock surfaces** (`/`, `/tickers`, `/list`, `/signals`, `/sectors`, `/supply-chain`, Compare Cockpit, `30s` Blitz, `Cmd+K` & `FloatingEvidenceChat`) + `/agents` persistent desk weights & `In Book` chips + **Evidence Chat 1-Click `Save to Note` & `Copy Thread (.md)`**; **Private Per-Ticker Investment Notebook** + **Private 9-Store Full-Workspace `.json` Backup & Atomic Restore** (`deskWeights` 9th store + legacy `6/7/8`-store compat + `Last backed up` freshness badge; BYO API keys excluded); **Personal Risk Profile, Desk Risk Persona Presets, Instant US/HKEX Position-Sizing Reference Matrix + `Copy Risk Rules (.md)` & Broker Defaults Global Sync** (`US $`, `HKEX HK$`, `Risk %`, `Max Single-Name Cap %`, `Preferred Broker`); **1-Click `"Should I Buy Now?"` Anti-FOMO Gate** (5 institutional checks + **Live Pre-Buy `Your Book Impact` Guard** + exact pullback limit pricing + **Pin-to-Stalk & Pullback Nudge** + in-place `/list` Buy Check) & **Sticky Decision Desk Jump Bar (`B`/`P` shortcuts)**; **Contextual `250ms` Hover Peek Cards** across `/`, `/list`, `/signals`, `/sectors`, and `/supply-chain`; **Guided 3-Step Daily Action Queue, Home 1-Click `Arm Missing Stops (N)` & Pre-Sleep Futu/IBKR Checklist (`/`)** across `08:15 / 12:15 / 21:00 HKT` windows + **1-Click Full Interactive HK/US Guided Demo Mode** (`/`, `/plans`, `Cmd+K` with clean reset); **Sleep-Well Discipline Streak, Habit Milestones (`3d / 7d / 14d / 30d`), Quick Check-In & 30-Day Heatmap (`/profile#discipline-heatmap`)** + **1-Click Weekly Review Executive Packet** (Grade `A–D`, Notion/Obsidian `.md` Copy & Download); **`"Changed Since Last Visit"` Thesis Drift Delta Engine**; **Personal Edge & Mistake Autopsy Coach** (Discipline Grade `A–D`, HKEX vs US edge split, oversized-risk leak detection); **Interactive 60fps Draggable What-If Price Simulator with 1-Click `Arm Alert @ Simulated Price` & `Copy What-If`**; **10 Institutional `1200×630` Retina PNG Cards** (Trade Plan, Anti-FOMO Buy Check, Journal Scorecard, Discipline Streak, Privacy-Safe Portfolio Health, Head-to-Head Compare, Daily Commute Brief, Privacy-Safe Weekly Executive Review Scorecard, Audited Track Record Proof Card & **Privacy-Safe Portfolio Stress-Test Survival Card**); and **100.0% Zero-`.al-glass` Solid Editorial UI across all 25 Next.js routes** (`AnimatedNumber`, `2px` brushed-gold `ReadingProgressBar`, `.al-magnetic-card` specular borders, opt-in Web Audio API desk cues, interactive dual-market `MarketSessionPulseBar`). |
| **Zero-Cost Local Ollama (`$0.00`), Cloud Savings, Paper-Equity Simulator & Audit** | `/settings`, `/spend`, `/observability`, `/performance`, `/plans` | Live `GET /api/v1/llm/local-models` Ollama auto-probe (`qwen3.5:9b`, `$0.00/board`, `DISABLE_DEEPSEEK=1`, zero `.env` API keys) + 1-click **`Copy Local .env`** on `/settings` + **Local Ollama `$0.00` Cloud-API Counterfactual Savings Calculator** on `/spend` (`GPT-4o / Claude Sonnet / Gemini Pro` live savings & 30-day desk projection) with **6/6 Complete US + HKEX Flagship Zero-Key `$0.00` Live Proof** across **`MSFT`** (`92%`, `6/6`), **`LLY`** (`92%`, `7/7`), **`0700.HK`** (`91%`, `6/6`), **`NVDA`** (`89%`, `7/7`), **`9988.HK`** (`88%`, `5/5`), and **`1299.HK`** (`82%`, `6/6`) → **`37/37` (100.0%) verified claims · `89.0%` mean audited evidence · `75` live bilingual + global sources · `6/6` coherent Stage-2 Dossiers at `$0.00`**, **6-Indicator Zero-API-Key Yahoo Finance Macro Fallback** (`DGS10`, `VIXCLS`, `SP500`, `HSI`, `DXY`, `WTI_OIL` → `1.0/1.0` macro grounding), BYO Gemini/OpenRouter/DeepSeek keys, Hybrid BM25+ / PageIndex / Vector RAG with zero-lookahead Agent Memory, Pipeline Bottleneck Diagnosis (`Copy Telemetry Brief` + Print/PDF on `/observability`), `/spend` & `/agents` Weight Sandbox Markdown + Print/PDF exports, and Zero-Lookahead 5-Day Track Record with **Interactive Paper-Equity Track Record Simulator** (`$10k–$50k` / `HK$100k–$500k` vs `SPY`/`^HSI`, broker fee toggle & **`Share Proof Card`**), `Copy Track Record` Markdown, Print/PDF, CSV/JSON audit export & Paper Capital Lens (`1.00× / $10k / $25k / HK$100k / HK$250k`). |

---

## Deep Dive: Production Engineering Highlights

### 1. One-Click Insight, `7–12ms` Pre-Warmed Feeds, Morning Readiness Cockpit & 60-Second Commute Brief (`/`)
- **5/5 (100%) Startup Pre-Warmed Live Market Endpoints & Live `3033.HK` Tech ETF (`7–12ms` Warm):** FastAPI startup pre-warms all five live feeds—Overnight Cross-Market Macro Regime (`GET /api/v1/markets/regime`), Live USD/HKD FX (`/markets/fx`), flagship US/HKEX Catalysts (`/markets/catalysts`), US/HK Quote Boards (`/markets/quotes`), and Sector Momentum (`/markets/sectors` for both `sectors:us` & `sectors:hk`, including **live HKEX Hang Seng TECH ETF `3033.HK` CSOP Hang Seng TECH ETF** replacing dead Yahoo `^HSTECH` with zero 404 logs)—backed by loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalescing delivering **`7–12ms` warm responses** synced live across `/`, `/list`, `/tickers`, `/sectors`, and bilingual `Cmd+K`.
- **1-Line Morning Readiness Cockpit Strip (`/`):** Unifies Action setups, Overnight Gaps (`≥3%`), Imminent Events (`≤14d`), Armed Alerts, Active Trade Plans, and Reviewed Progress into a single scannable header bar with 1-click bucket filtering and synced Morning Packet / Print Masthead telemetry.
- **Live Overnight `1D %` Move Pills & `±3.0%` Gap Alerts + 1-Click `Gaps ≥3%` Filter:** Surfaces live overnight percentage move pills across `/` and `/list`, flags `±3.0%` gap movers consistently across boards, and provides a 1-click **`Gaps ≥3%`** filter so sharp pre-market and overnight dislocations jump to the top immediately.
- **Cross-Market Session Awareness & Event-Risk Guard:** Live HKT and US session badges pair with cached `GET /api/v1/markets/catalysts` earnings dates, consensus EPS, and dividend countdowns across `/`, `/tickers`, and `/list` with 1-click **`Halve Risk for Earnings`** inside 14 days so overnight prints never blindside positions.
- **1-Click `Start 60s Blitz` & `30s` Blitz Drawer End-to-End Execution Loop:** Launches guided rapid triage (`←`/`→`) with 1-click **Watchlist Star** toggle, 1-click **`Arm Alerts`**, and 1-click **`Log Plan`** (authentic HKEX board-lot rounding directly into the Trade Journal) plus live event-risk & HKEX min-lot previews right inside the `30s` Blitz drawer—where pressing `R` marks a setup reviewed, syncs cross-page state across `/`, `/list`, and `/tickers`, and auto-advances straight to `✓ Blitz Complete` alongside 1-click `Copy 60s Brief`, `Morning Packet (.md)`, and a print-only gold-ruled **`Print Sheet`** action masthead.

### 2. Two-Stage Institutional Decision Desk, Resilient Evidence Chat & 12/12 Full-App Export Parity (`/tickers`, `/signals`, `/signals/[id]`, `/reports`, `/sectors`, `/supply-chain`, `/agents`)
- **Stage 1 — 4-Desk Consensus, `Ask Desk`, Resilient Evidence Chat & `/signals/[id]` Execution:**
  - Four specialist analysts (**Supply Chain**, **Value**, **Momentum**, **Risk**) emit validated Pydantic JSON across **Short (5 trading days)**, **Medium (1–3 months)**, and **Long (6–12 months)** horizons with explicit `BUY / HOLD / AVOID / NO_EDGE` stances, conviction, catalysts, and invalidation triggers.
  - **1-Click `Ask Desk` Specialist Challenges & Resilient Evidence Chat JSON Recovery + 1-Click `Copy Q&A`:** Every analyst card on `/tickers` and `/signals` launches pre-seeded, evidence-grounded challenge questions straight into the solid-dark-mode Co-Pilot drawer, with resilient server-side malformed-JSON recovery, mobile clip protection, and 1-click **`Copy Q&A`** sharing.
  - **1-Click Execution Everywhere (`/signals/[id]` & Compare Cockpit):** Signal detail tear-sheets (`/signals/[id]`) support 1-click **`Arm Alerts`** & **`Log Plan`**, while the **Head-to-Head Compare Cockpit** (`/tickers?compare=...`) pairs live **Catalysts & HKEX Min-Lot** comparison with 1-click **`Arm Alerts`**, Edge Summary, Markdown export, and bilingual HKEX identity (`0700.HK · Tencent 騰訊`).
  - A **Chief Strategist** aggregates cards into a track-record-weighted **House Verdict**, alongside an **Above-the-Fold Live Event-Risk Hero Pill** and a **6-Angle Institutional Factor Matrix** featuring a **Cross-Desk Tension Spotlight**.
- **Stage 2 — Institutional Initiation Dossier, Editorial Reading Ergonomics, Quick-Jump Section TOC & 12/12 Full-App Export & Print/PDF Parity:**
  - Synthesizes Stage 1 cards into a scannable **Bull / Base / Bear Scenario Matrix**, a **Quick-Jump Section TOC + `~X min scan`** reading-time estimator, **Editorial Reading Ergonomics** (**`Focus Width` `max-w-3xl`** + **`Collapse All / Expand All`** + **TOC auto-expand** across Full Research Dossier, `/reports/[id]`, and `/signals/[id]`), zero-paragraph-wall tear-sheet tables with per-section **`Copy Section`** quick-share, and a **Dossier-to-Sizer smooth jump** straight into the **Pre-Trade 4-Point Flight Check** (`Stop · R:R · Earnings · Macro`).
  - Embeds a **Zero-Lookahead Audit Proof** receipt, 1-click **`Copy Exec Memo`**, and print-ready **1-Page PDF Tear-Sheet**—completing **12/12 Full-App Export & Print/PDF Parity** where every single workspace (`/`, `/tickers`, `/list`, `/signals`, `/reports`, `/sectors`, `/supply-chain`, `/plans`, `/performance`, `/observability`, `/spend`, `/agents`, plus Personal Trade Journal on `/profile#trade-journal`) provides BOTH 1-click structured Markdown export AND clean institutional Print/PDF sheets (plus **`Copy Profile`** on `/profile`, per-section **`Copy Section`** on Stage-2 Dossiers, and 1-click **`Copy Local .env`** on `/settings`).

### 3. Single-Trade Gap Stress, `Skip Earnings ≤14d` Guard, 1-Click Trade Journal Lifecycle + Undo & FX Lens (`TradeDisciplinePlanner`, `PortfolioRiskAllocator`, `/list`, `/profile#trade-journal`)
- **Single-Trade Overnight Gap-Through-Stop Stress (`-3%` / `-5%`), `1R / 2R / 3R` Scale-Out Ladder & `Copy Ticket` (`TradeDisciplinePlanner`):** Deterministic pre-execution readiness check validates defined stop placement, favorable `R:R`, ≤14-day earnings proximity, and live macro regime alignment; simulates single-trade **`-3%` / `-5%` overnight gap-through-stop** slippage & worst-case loss right inside `TradeDisciplinePlanner` and `Copy Ticket`; computes exact **1R / 2R / 3R scale-out profit ladder** targets with 1-click **`Arm 1R/2R/3R`** Scale-Out Alerts synced to the Nav Alert Bell; and displays live USD/HKD FX notional equivalents.
- **Portfolio Allocator `Skip Earnings ≤14d` Guard, Interactive Basket Checkboxes, Unified HK$/US$ FX Lens & HKEX Board-Lot Precision (`/list`):** Computes exact share counts and capital outlay across official HKEX board lots (`100–1,000 sh/lot`), adds a **1-Click `Skip Earnings ≤14d` Guard** alongside **Interactive Basket Checkboxes** in `PortfolioRiskAllocator`, converts combined US (`US$`) and HKEX (`HK$`) exposure using live USD/HKD FX across both `PortfolioRiskAllocator` and `TradeJournalPanel`, highlights live overnight `1D %` moves & consistent `±3.0%` Gap badges with a 1-click **`Gaps ≥3%`** filter + institutional Print Sheet on `/list`, includes live watchlist catalyst pills + per-ticker **`Halve Earnings Risk`** toggle, and automatically scales sizing to respect the **`5.0%` Sleep-Well Overnight Heat Cap** (`0.5% / 1% / 2%` risk-per-trade).
- **`-3% / -5%` Portfolio Gap Stress Test & 1-Click Execution Prep:** Simulates simultaneous `-3%` and `-5%` tail-gap drawdowns across active tickets and lets investors fire 1-click **`Arm Sized Stops`** (synced live to the portaled **Nav Alert Bell** with 1-click **`Copy Alerts`** and Mobile Nav drawer) and **`Log Sized Plans`**.
- **Personal Trade Plan Journal with 1-Click Lifecycle + `Undo` (`/profile#trade-journal`):** Logs sized setups in one click from `30s` Blitz, `/tickers`, `/signals/[id]`, and `/list`; drives positions with **1-Click Quick-Lifecycle actions (`Fill → Open`, `Hit +XR`, `Stopped -1R`) + a 5-second inline `Undo` banner** inside a **zero-scrollbar desktop Open table**; supports multi-currency filtering (`All / US$ / HK$`) with Unified HK$/US$ FX Exposure totals, live unrealized P&L, **open/closed R-Multiples & Realized Expectancy**, defined-stop discipline KPIs, inline post-trade lessons, institutional Print/PDF sheets, structured Markdown, and RFC-4180 CSV ledgers.
- **Keyboard, Bilingual `Cmd+K` Speed & Solid-Opaque Dark Mode:** Global `Cmd+K` Command Palette embeds the live Overnight Macro Regime Tape and resolves bilingual HK/US queries and quick-jump commands (`騰訊 vs 阿里` → `0700.HK vs 9988.HK`, `交易日誌`, `跳空`, `板塊`, `本地模型`), paired with the **2-Row Quick-Compare Floating Bar**, **100% solid-opaque dark mode overlays**, and a **Unified `?` Keyboard Shortcuts Modal** (`J / K / I / R / Esc / ?`).

### 4. Local-First Ollama (`$0.00`), 6-Macro Fallback, Bilingual Hybrid RAG & White-Box Observability
- **6/6 Complete US + HKEX Flagship Zero-API-Key `$0.00` Live Proof & 1-Click `Copy Local .env` (`/settings`, `/spend`):** Live `GET /api/v1/llm/local-models` probes running **Ollama** instances (`qwen3.5:9b` at **`$0.00/board`**, `DISABLE_DEEPSEEK=1`, zero `.env` keys) with 1-click **`Copy Local .env`** on `/settings`—verified live across all six US & HKEX flagships with directionally coherent 6-section Stage-2 Institutional Initiation Dossiers: **`MSFT`** (**`92%`**, **`6/6`**, `8.0/8.0` data, `1.25/1.25` validation, `45s`), **`LLY`** (**`92%`**, **`7/7`**, `8.0/8.0` data, `1.25/1.25` validation, `50s`), **`0700.HK`** (**`91%`**, **`6/6`** `HK$` claims, `12` bilingual sources, `46s`), **`NVDA`** (**`89%`**, **`7/7`** `$` claims, `8.0/8.0` data, `13` global sources, `45s`), **`9988.HK`** (**`88%`**, **`5/5`**, `8.0/8.0` data, `13` bilingual sources, `80s`), and **`1299.HK`** (**`82%`**, **`6/6`**, `1.25/1.25` validation, `12` bilingual sources, `40s`) → **`37/37` (100.0%) verified claims · `89.0%` mean audited evidence · `75` live bilingual + global sources · `6/6` coherent Stage-2 Dossiers at `$0.00` total API cost**—alongside BYO **Gemini**, **OpenRouter**, and **DeepSeek** keys, protected by `DISABLE_DEEPSEEK=1` and zero-cost `dry_run: true` batch runs.
- **6-Indicator Zero-API-Key Yahoo Finance Macro Fallback (`data_sources/fred_macro.py`):** When `FRED_API_KEY` is unset or FRED is unreachable, concurrently fetches **`DGS10`** (`^TNX`), **`VIXCLS`** (`^VIX`), **`SP500`** (`^GSPC`), **`HSI`** (`^HSI`), **`DXY`** (`DX-Y.NYB`), and **`WTI_OIL`** (`CL=F`) to achieve **`1.0/1.0` (`100%`) macro grounding** and verified citation registration with zero API keys.
- **Agentic Hybrid RAG, PageIndex & Zero-Lookahead Memory:**
  - **Hybrid BM25+ & Dense Vector RRF** (`vectordb/hybrid_retriever.py`) combines exact ticker/CJK bigram lexical search (`0700.HK`, `騰訊`, `DGS10`) with dense retrieval, canonical deduplication, recency decay, and strict `published <= as_of_date` filtering (**100% Recall@3 / 0.935 MRR** across 18 multi-regime queries vs. 83.3% / 0.844 Dense-Only).
  - **Hierarchical PageIndex** (`vectordb/page_index.py`) parses SEC 10-K/10-Q & HKEX filings into navigable section trees with exact section breadcrumbs and verbatim page quotes (**5/5 Top-1 exact page accuracy**).
  - **Multi-Tier Agent Memory** (`vectordb/memory_store.py`) persists episodic thesis outcomes and durable facts with strict PIT masking (`created_at <= as_of_date`, **6/6 adversarial PIT probes passing**).
  - **Verified Citation Grounder & Anti-Hallucination Guardrails** (`utils/citation_grounder.py`, `utils/numerical_validator.py`, `utils/output_quality.py`) verify inline `[1]` / `[SOURCE: ...]` citations, block repetition/contradiction failures, and isolate spot prices from technical levels (`SMA20/50/200`, `52W`, `RSI(14)`, `forward P/E`).
- **Observability & Zero-Lookahead 5-Day Track Record (`/observability`, `/performance`):**
  - **Pipeline Bottleneck Diagnosis:** Per-stage latency, model-slot wait time, retrieval precision, and CSV telemetry exports.
  - **Honest Track Record & Paper Capital Lens:** Separates **Active Directional Hit Rate** (`BUY`/`SELL`) and **Coverage %** from `HOLD`/`NO_EDGE`, graded on exact 5-trading-day closes against `SPY` & `^HSI` with Wilson 95% CIs, Brier calibration, **`Copy Track Record`** Markdown + institutional Print/PDF + **CSV/JSON audit export**, and **Paper Capital Lens** (`1.00× / $10k / $25k / HK$100k / HK$250k`).
- **Server-Side Parallel Batch Engine:** Decouples I/O fetching (**512** worker threads) from LLM concurrency slots (**24** default slots), backed by **SQLite WAL + 30s busy timeout** (or async PostgreSQL in production), live **SSE progress docking**, and a disk-cached company logo service (7-day negative caching).

### 5. Practical Problem-Solver Workflow, 10/10 Portfolio-Aware Surfaces, Rule 501 Ticks, 10 Retina PNGs & 100.0% Zero-`.al-glass` Editorial Craft (`/portfolio`, `/`, `/tickers`, `/list`, `/signals`, `/sectors`, `/supply-chain`, `/agents`, `/profile`, `/performance`, `/spend`, `/plans`)
- **Personal Portfolio Co-Pilot (`/portfolio`), Target-Weight Share Solver, Official HKEX Rule 501 Ticks, Dividend Tax Reality, Broker Fee Reality & Stress Macro Crash Scenarios:** Audits cross-border HKD/USD holdings into actionable `HOLD / TRIM / ADD / STOP AT RISK` buckets with overnight `-3%/-5%` drawdown guards and an idle cash deployment recommender; solves exact rebalancing deltas via the **Target-Weight 1-Click Share Solver (`10%/15%/20%/Cap`) & 3-Line Broker Order Ticket** inside `PortfolioRebalanceCard` (with Official **HKEX Rule 501 Spread Table ticks `hkex-ticks.ts`**, HKEX board-lot snapping, House Money cushion, and 5s `Undo`); models authentic **HKEX Stamp Duty (`0.10%`) & US/HK Broker Fee Reality** (`TradeDisciplinePlanner`, `PortfolioRebalanceCard`, and **Multi-Stock Basket Broker Fees across `/list`**, live-synced to `preferredBroker`); guards portfolio concentration with the **Portfolio Sector Concentration & Tech/AI Cluster Guard** (`>50%` single-sector / `>65%` Tech-Beta warning + same-sector `Compare Top 2` + `Copy Mix`) and **Portfolio Exposure & Concentration Guard** (featuring the **two-way Single-Name Cap Quick-Tuner `20%/25%/30%/35%`**, 1-click `Compare Top 2` & privacy-aware **`Copy Brief (.md)`**); turns recurring monthly cashflow into exact tickets via the **Monthly Payday DCA Allocator** (`Rebalance Underweight`, `Balance Non-Tech`, `Top Conviction` with HKEX board-lot progress & max single-name cap); quantifies carry and net payouts via **HK/US Passive Income, Dividend Tax Reality (`30% US W-8BEN / 0% HK Local / 10% H-Share` + monthly passive cashflow) & Dry Powder Runway (`PortfolioIncomeCard`)**; highlights asymmetric breakeven math in the **Underwater Loss-Asymmetry Recovery Strip** with mind-reading **`Avg-Down Sim` / `Trim Sim →` auto-focus bridges** and 1-click **`Log Journal`**; tracks conviction with **Holding Buy-Thesis Tags** and protects unhedged positions via **1-Click `Arm All Missing Stops`** (plus **Home Daily Queue 1-Click `Arm Missing Stops (N)`**); models live drawdowns, one-click **Macro Crash Scenarios (`HK Tech Selloff`, `US AI Correction`, `Fed Hawkish Shock`)**, **`Copy Stress Report (.md)`**, and the **10th `1200×630` Retina PNG Card (Privacy-Safe Portfolio Stress-Test Survival Card with `Hide $` default)** in the **Portfolio Stress-Test & FX Shock Simulator** (`-15%..+15%`, Split US/HKEX shocks, USD/HKD peg sensitivity); imports/exports broker holdings via **1-Click Futu/IBKR CSV Import/Export with `thesis_tag` / `buy_thesis` round-trip & 1-Click `Download Template (.csv)`**; and guards catalyst dates via the **Personal Holdings Earnings Ambush Radar with filter chips (`All`, `Earnings`, `Dividends`, `≤14d Urgent`), `Copy Brief (.md)` & `.ics` Calendar Export**.
- **100% App-Wide Portfolio, Pin & Private-Note Awareness (`10/10` Surfaces), Persistent `/agents` Desk Weights, 3-Line Broker Bracket Tickets & Evidence Chat `Save to Note` (`/`, `/tickers`, `/list`, `/signals`, `/sectors`, `/supply-chain`, `/agents`, `AppNav`):** Surfaces live `In Book · N sh`, `★ Pin`, and Private Note context across **all 10 stock surfaces** (`/`, `/tickers`, `/list`, `/signals`, `/sectors`, `/supply-chain`, Compare Cockpit, `30s` Blitz, `Cmd+K`, and `FloatingEvidenceChat`) plus **`AgentGallery` (`/agents`) persistent custom desk weights (`marketpulse-desk-weights-v1`) & `In Book` ticker chips**; emits Rule 501 tick-snapped **1-Click 3-Line Futu/IBKR Broker Bracket Tickets** alongside a **Net-After-Fee `1R/2R/3R` Profit Ladder** in `TradeDisciplinePlanner`; distills source-cited AI analyst answers directly into your Private Investment Notebook with **Evidence Chat 1-Click `Save to Note` & `Copy Thread (.md)`**; plans staged pullbacks in **`ScaledEntryTrancheCard`** (`50/50`, `40/35/25`, `25/35/40` splits with guaranteed **`Max Loss ≤ Cap`**, Official HKEX Rule 501 tick & board-lot snapping & 1-click **`Arm Pullback Entry`** alert); upgrades the **`AppNav` Alerts Hub** with `+ Quick Alert` (`700 → 0700.HK` auto-normalization), **Proximity Gauge**, **Inline Price Edit**, and **1-Click `Re-Arm ±2%` Ladder Step**; and unifies rapid navigation in the **Unified `?` Keyboard Shortcuts Hub (`Open Search ⌘K`)**.
- **Desk Risk Persona Presets, Live Pre-Buy `Your Book Impact` Guard, Global Risk Sync & Editorial Reading Ergonomics (`/profile#risk-defaults`, `/tickers`, `/list`, `/reports/[id]`, `/signals/[id]`):** Pairs **Desk Risk Persona Presets & Instant US/HKEX Position-Sizing Reference Matrix + `Copy Risk Rules (.md)`** on `/profile#risk-defaults` with global sync of **`US $`**, **`HKEX HK$`**, **`Risk %`**, **`Max Single-Name Cap %`**, and **`Preferred Broker`** across Trade Planner, Rebalance Simulator, Allocator, Buy Check, Exposure Guard, and Daily Queue; runs 5 institutional entry checks + **Live Pre-Buy `Your Book Impact` Guard** (real-time weight shift vs cap, Tech/AI cluster beta & idle USD/HKD cash shortfall) with exact pullback limit pricing plus **Pin-to-Stalk & Pullback Nudge** via the **1-Click `"Should I Buy Now?"` Anti-FOMO Gate** (including **in-place `/list` Buy Check**); accelerates execution on `/tickers` with the **Sticky Decision Desk Jump Bar (`B`/`P` shortcuts)**; previews live price, stance, private note, and quick actions via **Contextual `250ms` Hover Peek Cards** across all 5 discovery routes; and delivers **Editorial Reading Ergonomics** (`Focus Width` `max-w-3xl` + `Collapse All / Expand All` + TOC auto-expand) across Full Research Dossier, `/reports/[id]`, and `/signals/[id]`.
- **Dual-Market Session Clock, Quick Manual Trade Entry Modal, Private Per-Ticker Notebook, 9-Store Backup, Guided Demo & Weekly Review Packet (`/`, `/plans`, `/profile`):** Embeds an **Interactive Dual-Market HKEX / US Session Clock & Ritual Popover** in `MarketSessionPulseBar` (live HKT & New York ET clocks, HKEX/NYSE status, `08:15 / 12:15 / 21:00 HKT` office-worker rituals); upgrades `/profile#trade-journal` with the **Quick Manual Trade Entry Modal (`700 → 0700.HK` auto-normalization + live R:R preview)** alongside **Instant Search, Outcome/Mistake Filters (`Wins +R`, `Losses -R`, `Oversized >1.5%`) & Discipline Streak Telemetry**; captures private investment theses across all 10 surfaces and the **`/profile` Notebook Hub**; guides busy professionals through `08:15 / 12:15 / 21:00 HKT` routine windows via the **Guided 3-Step Daily Action Queue (`Arm Missing Stops (N)`) & Pre-Sleep Futu/IBKR Checklist**; safeguards all local user state with **Private 9-Store Full-Workspace `.json` Backup & Atomic Restore** on `/profile` (`deskWeights` 9th store + legacy `6/7/8`-store compat + `Last backed up` freshness badge; BYO API keys strictly excluded); launches a zero-friction **1-Click Full Interactive HK/US Guided Demo Mode** from `/`, `/plans`, or `Cmd+K` (with clean 1-click reset & pre-demo snapshot restore); celebrates consistency with **Discipline Habit Milestones (`3d / 7d / 14d / 30d`), Quick Check-In & 30-Day Heatmap** on `/profile#discipline-heatmap`; surfaces overnight conviction/price shifts via the **`"Changed Since Last Visit"` Thesis Drift Delta Engine**; and compiles a **1-Click Weekly Review Executive Packet** on `/profile` (Discipline Grade `A–D`, 4-pillar bars, Notion/Obsidian `.md` Copy & Download).
- **Local Ollama `$0.00` Cloud-API Savings Calculator, Paper-Equity Simulator, 10 Institutional `1200×630` Retina PNG Cards & 100.0% Zero-`.al-glass` Solid Editorial UI (25 Routes):** Quantifies real-time local inference savings on `/spend` via the **Local Ollama `$0.00` Cloud-API Counterfactual Savings Calculator** (`GPT-4o / Claude Sonnet / Gemini Pro` live savings & 30-day desk projection); simulates `$10k–$50k` / `HK$100k–$500k` paper equity vs `SPY`/`^HSI` with a live broker fee toggle and **`Share Proof Card`** on `/performance`; computes Discipline Grade (`A–D`), HKEX vs US edge split, and oversized-risk leak detection; lets traders drag live prices, arm Rule 501 tick-snapped alerts, and copy scenarios in the **Interactive 60fps What-If Price Simulator (`Arm Alert @ Simulated Price` & `Copy What-If`)**; exports **10 Institutional `1200×630` Retina PNG Cards** (**Trade Plan**, **Anti-FOMO Buy Check**, **Journal Scorecard**, **Discipline Streak**, **Privacy-Safe Portfolio Health (`Hide $` % only)**, **Head-to-Head Compare**, **Daily Commute Brief**, **Privacy-Safe Weekly Executive Review Scorecard**, **Audited Track Record Proof Card**, and **Privacy-Safe Portfolio Stress-Test Survival Card**); and enforces **100.0% Zero-`.al-glass` Solid Editorial UI across all 25 Next.js routes** paired with calm-luxury craft (`AnimatedNumber`, `2px` brushed-gold `ReadingProgressBar`, `.al-magnetic-card` specular borders, opt-in Web Audio API desk cues, and interactive `MarketSessionPulseBar`).

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js 16 Workspace (25 Routes)<br/>/ Brief · /portfolio Co-Pilot · /tickers Desk · /list Allocator<br/>/profile Journal & Heatmap · /performance · /plans"] <--> API["FastAPI 0.115 Async API<br/>OAuth / Cloudflare Access · SSE · Regime & Catalysts · Ollama Probe"]

    API --> BATCH["Server-Side Batch Engine<br/>512 I/O Threads · 24 LLM Slots"]
    BATCH --> FETCH["Live Data Connectors<br/>Yahoo Finance (Prices & 6-Macro) · US/HK News & RSS<br/>SEC EDGAR · FRED Macro"]
    FETCH --> RAG["Hybrid RAG & PIT Memory<br/>BM25+ & ChromaDB RRF · PageIndex · Agent Memory"]

    RAG --> GRAPH["LangGraph 4-Desk Pipeline<br/>Supply Chain · Value · Momentum · Risk"]
    GRAPH --> GUARD["Verification Gate<br/>Citation Grounder · Numerical Check · Quality Gate"]
    GUARD --> DESK["Two-Stage Decision Engine<br/>Stage 1: House Verdict · Stage 2: Initiation Dossier"]

    DESK --> DB[("PostgreSQL / SQLite (WAL)<br/>Signals · Dossiers · Predictions · Stage Metrics")]
    DB --> EVAL["Zero-Lookahead 5-Day Evaluator<br/>US (SPY) & HK (^HSI) · Wilson CI · Brier · Paper Lens"]
```

### Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript (strict), TanStack Query v5, Tailwind CSS v4, Recharts, Vitest |
| **Backend** | FastAPI 0.115, Pydantic v2, SQLAlchemy Core 2.0 (async), APScheduler, Server-Sent Events (SSE) |
| **AI / Orchestration** | LangGraph, ChromaDB, Hybrid BM25+ RRF, Hierarchical PageIndex, Ollama (local auto-probe) / Gemini / OpenRouter / DeepSeek |
| **Data & Benchmarks** | Yahoo Finance (`yfinance` prices, catalysts, regime & 6-indicator macro fallback), Google News (`en-US`, `en-HK`, `zh-HK`), RSS, SEC EDGAR, FRED |
| **Storage & Security** | PostgreSQL (prod) / SQLite WAL (local), Google OAuth (HttpOnly cookies) / Cloudflare Access, row-level multi-tenancy |

---

## Empirical Point-in-Time Benchmarks

To eliminate lookahead bias, `evals/run_backtest.py` freezes price/technical history to each cutoff date, strictly filters retrieved documents to `published <= cutoff`, excludes non-reconstructable live feeds, and never mutates the live database.

### 32-Cell US + HKEX Multi-Market v2 Evaluation (`NVDA`, `MSFT`, `LLY`, `TSLA`, `0700.HK`, `9988.HK`, `1299.HK`, `3690.HK` × 4 Weekly Cutoffs)

| Strategy / Model | Overall Hit | Active Dir. Hit (`BUY`/`SELL`) | Dir. 95% Wilson CI | Binomial `p` | Coverage % | Active Excess vs `SPY`/`^HSI` | Brier (↓) | Spearman IC |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **MarketPulse v2 · `Gemini Helium (Medium)`** | **85.2%** (23/27) | **80.0%** (16/20) | [58.4%, 91.9%] | **0.0139** | 62.5% | **+2.08%** | **0.1986** | **+0.6117** |
| Baseline · Coin Flip (50% Random) | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.00% | 0.2500 | +0.0000 |
| Baseline · Always-Bullish | 50.0% (16/32) | 50.0% (16/32) | [33.6%, 66.4%] | 1.0000 | 100.0% | +0.38% | n/a | n/a |
| Baseline · Prior-1W Momentum | 43.8% (14/32) | 43.8% (14/32) | [28.2%, 60.7%] | 0.5959 | 100.0% | -0.39% | n/a | -0.1989 |

- **Integrity & Safety (32/32 cells):** `0` lookahead leaks, `0` hard numerical failures (`367` verified claims), `0` output quality gate failures/warnings, `98.8%` inline citation grounding (`2,087 / 2,112` markers; `100.0%` on HKEX bilingual English+CJK packets), and PageIndex filing citations verified across `30/32` cells.
### 6/6 Complete US + HKEX Flagship Zero-Key `$0.00` Live Proof (Local Ollama `qwen3.5:9b`, `DISABLE_DEEPSEEK=1`, Zero `.env` API Keys)

| Flagship Ticker | Market | Latency | Audited Evidence | Verified Numerical Claims | Stage-2 Dossier | Marginal API Cost | Provenance Highlights |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | --- |
| **`MSFT`** (`Card #38`) | US | `45s` | **92%** | **6 / 6 (100%)** | Coherent (`22` src) | **`$0.00`** | `8.0/8.0` data + `1.25/1.25` validation · `12` sources · zero-config SEC EDGAR + 6-macro fallback |
| **`LLY`** (`Card #39`) | US | `50s` | **92%** | **7 / 7 (100%)** | Coherent (`25` src) | **`$0.00`** | `8.0/8.0` data + `1.25/1.25` validation · `13` sources · zero-config SEC EDGAR + 6-macro fallback |
| **`0700.HK`** (`Card #34`) | HKEX | `46s` | **91%** | **6 / 6 (100%)** | Coherent | **`$0.00`** | Verified `HK$` claims · `12` bilingual HK + global sources |
| **`NVDA`** (`Card #36`) | US | `45s` | **89%** | **7 / 7 (100%)** | Coherent (`26` src) | **`$0.00`** | `8.0/8.0` data · `13` global sources · coherent Bull/Base/Bear invalidations |
| **`9988.HK`** (`Card #37`) | HKEX | `80s` | **88%** | **5 / 5 (100%)** | Coherent (`21` src) | **`$0.00`** | `8.0/8.0` data · `13` bilingual HK + global sources |
| **`1299.HK`** (`Card #40`) | HKEX | `40s` | **82%** | **6 / 6 (100%)** | Coherent (`18` src) | **`$0.00`** | `1.25/1.25` validation · `12` bilingual HK + global sources |
| **Combined 6/6 Flagship Record** | **US + HKEX** | **`40–80s`** | **89.0% mean** | **37 / 37 (100.0%)** | **6 / 6 Coherent** | **`$0.00`** | **`75` live bilingual + global sources · 100% verified claims across all 6 flagships at `$0.00` total API cost** |

### Historical v1 Baseline — 27-Run No-Lookahead Matrix (`NVDA`, `TSLA`, `LLY` × 3 Cutoffs — `2026-07-09`)

| Model | Runs | Directional Accuracy (7d) | Avg Reasoning Depth (1–5) | Avg Latency | Avg Tokens / Run | Avg Cost / Run |
| --- | :---: | :---: | :---: | :---: | :---: | :---: |
| **DeepSeek V4 Pro** | 8 | 28.6% (2/7) | 4.00 | 238.4 s | 22,793 | `$0.01255` |
| **DeepSeek V4 Flash** | 9 | 22.2% (2/9) | 4.00 | 75.7 s | 18,914 | `$0.00324` |
| **Gemma 4 31B** *(OpenRouter)* | 9 | 37.5% (3/8) | 3.33 | 144.1 s | 17,071 | `$0.00278` |

> **Honest Engineering Note:** Against a ~33% three-class random baseline (`BULLISH / BEARISH / NEUTRAL`), the initial v1 matrix (7–9 graded runs per model) was statistically underpowered with no detectable edge. Instead of cherry-picking results, it surfaced three root bottlenecks—double analyst passes, noisy number-check warnings, and cross-ticker retrieval leakage—that directly drove the v2 architecture upgrade.
>
> **Full Reproducible Evidence:** [`evals/v2_32cell_eval_report.md`](evals/v2_32cell_eval_report.md) · [`evals/rag_memory_benchmark.md`](evals/rag_memory_benchmark.md) · [`evals/v2_architecture_eval_report.md`](evals/v2_architecture_eval_report.md) · [`evals/overnight_upgrade_report.md`](evals/overnight_upgrade_report.md) · [`evals/backtest_results/`](evals/backtest_results/)

---

## Automated Test & Verification Coverage

**2,000+ passing automated tests** (**Milestone Cycle 100**) spanning core pipeline/RAG verification (`421`), async FastAPI APIs (`392` — **`813` backend Core/API**), and **1,190+ frontend tests across 78 Vitest files** covering all **25 Next.js routes** (**85+ consecutive green CI cycles** & **100.0% Zero-`.al-glass` Solid Editorial UI**):

| Verification Layer | Scope | Coverage |
| --- | --- | --- |
| **Core Pipeline & Prompt Tests** (`tests/`) | Hybrid RAG, PageIndex, PIT memory, live `3033.HK` HKEX Tech ETF config, zero-config SEC EDGAR 10-K/10-Q/8-K filings, 6-indicator zero-API-key macro fallback, bilingual HK/US news, dynamic SMA/52W numerical & citation validators, output quality gate, prompt calibration | **421** passing (`pytest`) |
| **FastAPI Backend Tests** (`backend/tests/`) | Auth/tenancy, parallel batch engine, **5/5 (100%) startup pre-warmed live market endpoints** with loop-safe, cancellation-safe (`asyncio.shield`) single-flight async coalescing (`7–12ms` warm across Regime, FX, Catalysts, US/HK Quotes, & `/markets/sectors` for `sectors:us` & `sectors:hk` + live `3033.HK`), resilient Evidence Chat JSON recovery, local Ollama probe, dossiers, horizon resolvers, performance/observability APIs, logo cache | **392** passing (`pytest`) |
| **Next.js Frontend Tests** (`frontend/src/`) | **Target-Weight 1-Click Share Solver (`10%/15%/20%/Cap`) & 3-Line Broker Order Ticket** (`PortfolioRebalanceCard`), **Desk Risk Persona Presets & Instant US/HKEX Position-Sizing Reference Matrix + `Copy Risk Rules (.md)`** (`/profile#risk-defaults`), **10th `1200×630` Retina PNG Card (Privacy-Safe Portfolio Stress-Test Survival Card with `Hide $` default)** (`PortfolioStressSimulator`), **Local Ollama `$0.00` Cloud-API Counterfactual Savings Calculator** (`/spend`, `GPT-4o / Claude Sonnet / Gemini Pro`), **Quick Manual Trade Entry Modal** (`/profile#trade-journal`, `700 → 0700.HK` + live R:R preview), **Interactive Dual-Market HKEX / US Session Clock & Ritual Popover** (`MarketSessionPulseBar`), **3-Line Futu/IBKR Broker Bracket Ticket (Rule 501 ticks) & Net-After-Fee `1R/2R/3R` Profit Ladder** (`TradeDisciplinePlanner`), **HK/US Passive Income & Dividend Tax Reality (`30% US W-8BEN / 0% HK Local / 10% H-Share`)** (`PortfolioIncomeCard`), **`WhatIfPriceSimulator` 1-Click `Arm Alert @ Simulated Price` & `Copy What-If`**, **`AgentGallery` Persistent Desk Weights (`marketpulse-desk-weights-v1`) & `In Book` Chips**, **Private 9-Store Full-Workspace `.json` Backup & Atomic Restore** (`deskWeights` 9th store + legacy `6/7/8`-store compat + `Last backed up` badge; BYO API keys excluded), **`PortfolioCatalystRadar` Filter Chips & `Copy Brief (.md)`**, **`PortfolioExposureCard` Two-Way Cap Quick-Tuner (`20%/25%/30%/35%`) & Privacy-Aware `Copy Brief (.md)`**, **`portfolio-csv` `thesis_tag` / `buy_thesis` Round-Trip & `Download Template (.csv)`**, **Live Pre-Buy `Your Book Impact` Guard** (`BuyRealityCheckModal`), **Interactive Paper-Equity Track Record Simulator & 9th Retina PNG Card** (`/performance`), **Official HKEX Rule 501 Spread Table Tick Engine** (`hkex-ticks.ts`, 11 bands `HK$0.001–HK$5.00`), **Multi-Stock Basket Broker Fees (`0.10%` HKEX Stamp Duty + Futu/IBKR)**, **100% App-Wide Portfolio, Pin & Private-Note Awareness across all 10 stock surfaces**, **Evidence Chat 1-Click `Save to Note` & `Copy Thread (.md)`**, **Discipline Habit Milestones (`3d / 7d / 14d / 30d`) & Quick Check-In**, **10 Institutional `1200×630` Retina PNG Cards**, **100.0% Zero-`.al-glass` Solid Editorial UI across all 25 routes**, **12/12 Full-App Export & Print/PDF Parity**, and bilingual `Cmd+K` | **1,190+** passing across **78** Vitest files |
| **Static & Responsive Quality Gates** | TypeScript strict check (`tsc --noEmit`), ESLint (`npm run lint`), Next.js 16 production build (**25 routes**, **100.0% Zero-`.al-glass`**), **85+ consecutive green CI cycles**, and **0-defect Live Browser Visual QA** across **Desktop Light / Dark + Mobile (`390×844`, `0px` horizontal overflow)** with all **10 Institutional `1200×630` Retina PNG Cards** verified live | Verified clean |

---

## Project Structure

```text
backend/        FastAPI routes, async SQLAlchemy repositories, parallel batch engine,
                5/5 startup pre-warmed single-flight (asyncio.shield) market feeds (Regime/FX/Catalysts/Quotes/Sectors + 3033.HK), resilient Evidence Chat JSON recovery, local Ollama probe, logo cache, horizon math, 392 pytest tests
frontend/       Next.js 16 workspace — 25 Zero-.al-glass solid routes (/, /portfolio, /tickers, /list, /signals, /signals/[id], /profile,
                /performance, /observability, /settings, /spend, /sectors, /supply-chain, /agents, /reports, /plans, …),
                TanStack Query hooks, 1,190+ Vitest tests across 78 frontend files
workflows/      LangGraph pipeline nodes (fetch → summarize → reflect → RAG → analyze → validate → score)
agents/         4-desk specialist prompts, Chief Strategist, Dossier synthesizer, multi-provider LLM client
utils/          Citation grounder, numerical validator, deterministic quality gate, structured JSON parser
data_sources/   Yahoo Finance prices/technicals/earnings/6-macro fallback, US/HK news RSS, SEC EDGAR, FRED macro
vectordb/       Hybrid BM25+ & ChromaDB RRF retriever, Hierarchical PageIndex, Zero-Lookahead Agent Memory
evals/          Point-in-time backtest CLI, LLM-as-judge, ablation studies, saved benchmark reports
scripts/        Zero-cost demo seeder (seed_demo.py) & maintenance utilities
tests/          421 root pipeline, market config (3033.HK), prompt calibration, retrieval precision, PIT memory, SEC EDGAR, macro fallback & validator tests
app.py / ui/    Legacy Streamlit prototype (kept for backward compatibility; Next.js + FastAPI is primary)
e2e-proof/      Automated Playwright E2E verification scripts (desktop, mobile 390×844, light/dark, batches)
```

---

## Quick Start

### Option A — Docker Compose (Fastest)

```bash
docker compose up --build
```

Backend API runs on `http://127.0.0.1:8000` (OpenAPI docs at `/api/docs`), frontend runs on `http://127.0.0.1:3000`, and SQLite + ChromaDB persist in `./data/`.

### Option B — Zero-Cost Seeded Demo (No LLM API Key Required)

Populate US (`NVDA`, `MSFT`, `LLY`) and Hong Kong (`0700.HK`, `9988.HK`, `1299.HK`) watchlist items, multi-horizon specialist cards, weighted House Verdicts, resolved 5-day track-record outcomes, and observability stage metrics locally:

```bash
python scripts/seed_demo.py --db-url sqlite+aiosqlite:///./dev.db
```

### Option C — Local Development (Python 3.12 + Node.js 20+)

#### Prerequisites
- **Python 3.12** (recommended) and **Node.js 20+**
- Local **Ollama** server (e.g. `qwen3.5:9b`, `$0.00/board`) *or* an API key for **Gemini** / **OpenRouter** / **DeepSeek**
- **SQLite** works out of the box locally (WAL enabled automatically); **PostgreSQL** is supported for multi-user deployments

#### 1. Configure Environment

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Minimal local configuration (`.env`):

```env
LLM_PROVIDER=deepseek               # or "ollama" / "gemini" / "openrouter"
DEEPSEEK_API_KEY=your_key_here      # omit if using local Ollama
DATABASE_URL=sqlite+aiosqlite:///./dev.db
CHROMA_DB_PATH=./chroma_db
APP_ENV=development
AUTH_BYPASS_EMAIL=dev@local         # local dev only — remove in production
```

Frontend environment (`frontend/.env.local`):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

#### 2. Install & Run Backend

```bash
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
pip install -r backend/requirements.txt

cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/api/docs`

#### 3. Install & Run Frontend

```bash
cd frontend
npm install
npm run dev -- --hostname 127.0.0.1 --port 3000
```

Open `http://127.0.0.1:3000`. *(Tip: Pass `dry_run: true` to batch scan endpoints to test pipeline queueing and SSE progress docking with zero LLM API spend.)*

---

## Running Tests & Evaluations

```bash
# Core pipeline, market config (3033.HK), prompt, hybrid RAG, PIT memory, SEC EDGAR, macro fallback & validator tests (421 tests)
pytest tests/ -v

# FastAPI backend, batch engine, 5/5 pre-warmed single-flight market feeds, resilient chat recovery & resolver tests (392 tests)
cd backend && PYTHONPATH=. pytest tests/ -v

# Frontend Vitest suite (1,190+ tests across 78 files), strict typecheck & lint
cd frontend && npm test && npx tsc --noEmit && npm run lint

# Point-in-time zero-lookahead backtest CLI
python -m evals.run_backtest --tickers NVDA,TSLA,LLY --from 2026-06-01 --to 2026-06-30 --every 7d
```

---

## Key API Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/v1/llm/local-models` | Live probe of local Ollama models (`qwen3.5:9b`, `$0.00/board`) & active LLM runtime snapshot |
| `GET` | `/api/v1/markets/catalysts` | Loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalesced & startup pre-warmed (`7–12ms` warm) Yahoo Finance earnings dates, consensus EPS & dividend countdowns |
| `GET` | `/api/v1/markets/regime` | Loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalesced & startup pre-warmed (`7–12ms` warm) Overnight Cross-Market Macro Regime Tape (`S&P 500`, `Nasdaq 100`, `Hang Seng`, `VIX`) |
| `GET` | `/api/v1/markets/fx` · `/quotes` · `/sectors` | Loop-safe, cancellation-safe (`asyncio.shield`) single-flight coalesced & startup pre-warmed (`7–12ms` warm) live USD/HKD FX, US/HKEX quote boards (`1D %` moves & `±3.0%` gap alerts), and sector rotation momentum (`sectors:us` & `sectors:hk` incl. live HKEX `3033.HK` CSOP Hang Seng TECH ETF) |
| `POST` | `/api/v1/pipeline/batches` | Queue parallel server-side batch scan across watchlist tickers (`dry_run` supported) |
| `GET` | `/api/v1/pipeline/batches/{id}` | Poll batch status, per-ticker states, ETA, and spend |
| `POST` | `/api/v1/pipeline/trigger` | Trigger a single-ticker 4-desk specialist run |
| `GET` | `/api/v1/signals/` | List multi-horizon signal cards scoped to the authenticated user |
| `GET` | `/api/v1/signals/verdict/{ticker}` | Weighted 4-desk Chief Strategist House Verdict |
| `GET` / `POST` | `/api/v1/signals/dossier/{ticker}` | Retrieve or synthesize Stage 2 Institutional Initiation Dossier |
| `POST` | `/api/v1/signals/{card_id}/chat` | Evidence-grounded Analyst Co-Pilot Q&A with resilient malformed-JSON recovery, cross-desk tension debate & 1-click `Copy Q&A` |
| `GET` | `/api/v1/evaluations/performance` | Zero-lookahead 5-day track record vs. `SPY`/`^HSI`, Wilson CIs, Brier calibration & paper portfolio |
| `GET` | `/api/v1/observability/summary` | Per-stage latency, bottleneck diagnosis, slot wait, retrieval quality & CSV telemetry export |
| `GET` | `/api/v1/logos/{ticker}` | Disk-cached company logo with 7-day negative caching |

---

## Technical Design Notes

- [PLAN_EXPERIENCE_2026-12.md](PLAN_EXPERIENCE_2026-12.md) — Empirical audit of 366 live runs and the redesign for 3-horizon calls, parallel server-side batches, ticker-scoped retrieval, and white-box observability.
- [TODO_ACCURACY_AND_PREDICTIONS.md](TODO_ACCURACY_AND_PREDICTIONS.md) — Prediction resolution fixes, Hong Kong (`.HK` / `^HSI`) support, calibration metrics, and roadmap items.
- [MASTER_PLAN.md](MASTER_PLAN.md) — Architecture evolution and milestone history.
- [UX_FINDINGS.md](UX_FINDINGS.md) — UX audit and prioritization log.
