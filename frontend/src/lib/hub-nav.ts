import type { HubSubNavItem } from "@/components/HubSubNav";

export const DESK_SUB_NAV: HubSubNavItem[] = [
  {
    href: "/tickers",
    label: "Single Stock",
    description: "4-analyst consensus read & full research dossier for any stock",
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
    label: "Signal History",
    description: "Past analyst signal cards with source-verified provenance",
  },
  {
    href: "/reports",
    label: "Sector Reports",
    description: "Archived multi-stock sector memos and validation audits",
  },
];

export const PERFORMANCE_SUB_NAV: HubSubNavItem[] = [
  {
    href: "/performance",
    label: "Overview",
    description: "Verified 5-day hit rates, benchmark alpha, and 32-cell eval proof",
  },
  {
    href: "/accuracy",
    label: "Audit Ledger",
    description: "Per-signal verification ledger, house calls, and validation ablation",
  },
];

export const SYSTEM_SUB_NAV: HubSubNavItem[] = [
  {
    href: "/observability",
    label: "Telemetry",
    description: "Pipeline stage latency, Hybrid RAG retrieval health, and CSV exports",
  },
  {
    href: "/spend",
    label: "Token Spend",
    description: "Per-run token accounting and estimated provider cost",
  },
  {
    href: "/settings",
    label: "Model Settings",
    description: "BYO Gemini, OpenRouter, or Ollama keys and default model",
  },
];
