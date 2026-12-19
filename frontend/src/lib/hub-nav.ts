import type { HubSubNavItem } from "@/components/HubSubNav";

export const DESK_SUB_NAV: HubSubNavItem[] = [
  {
    href: "/tickers",
    label: "Decision Desk",
    description: "Run and inspect multi-analyst ticker boards & House Verdicts",
  },
  {
    href: "/list",
    label: "Watchlist",
    description: "Saved US & HKEX tickers, batch scans, and live quotes",
  },
  {
    href: "/sectors",
    label: "Sectors",
    description: "Sector breadth, cap-weighted performance, and movers",
  },
];

export const RESEARCH_SUB_NAV: HubSubNavItem[] = [
  {
    href: "/signals",
    label: "Signals",
    description: "Filterable analyst signal cards with verified provenance",
  },
  {
    href: "/reports",
    label: "Reports Archive",
    description: "Archived full pipeline memos and validation audits",
  },
  {
    href: "/supply-chain",
    label: "Supply Chain Map",
    description: "Upstream-to-downstream ecosystem relationships and ripples",
  },
];

export const PERFORMANCE_SUB_NAV: HubSubNavItem[] = [
  {
    href: "/performance",
    label: "Performance",
    description: "Directional hit rates, coverage, Wilson CI, baselines & equity curve",
  },
  {
    href: "/accuracy",
    label: "Track Record",
    description: "Per-signal verification ledger, house calls & validation ablation",
  },
];

export const SYSTEM_SUB_NAV: HubSubNavItem[] = [
  {
    href: "/observability",
    label: "Telemetry & RAG",
    description: "Pipeline stage latency, retrieval quality & CSV exports",
  },
  {
    href: "/spend",
    label: "Token Spend",
    description: "Per-run token accounting and estimated provider cost",
  },
  {
    href: "/settings",
    label: "Model Settings",
    description: "Browser-local LLM provider keys, base URL & default model",
  },
];
