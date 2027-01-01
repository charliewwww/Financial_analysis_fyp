import * as React from "react";
import { cn } from "@/lib/utils";

export type SectorKind = "ai" | "space" | "optical" | "unknown";

const SECTOR_ID_MAP: Record<string, SectorKind> = {
  // Core supply-chain thesis sectors
  ai_semiconductors: "ai",
  space_rockets: "space",
  optical_communications: "optical",
  // US & HKEX market catalog sectors
  us_semiconductors: "ai",
  us_technology: "ai",
  hk_tech: "ai",
  us_communication: "optical",
};

const OPTICAL_HARDWARE_KEYWORDS = new Set([
  "optical",
  "optics",
  "photonics",
  "fiber",
  "fibre",
  "transceiver",
  "transceivers",
  "laser",
  "lasers",
]);

const SPACE_KEYWORDS = new Set([
  "space",
  "rocket",
  "rockets",
  "aerospace",
  "satellite",
  "satellites",
  "orbital",
  "launch",
]);

const AI_TECH_KEYWORDS = new Set([
  "ai",
  "semiconductor",
  "semiconductors",
  "semi",
  "semis",
  "chip",
  "chips",
  "gpu",
  "gpus",
  "foundry",
  "tech",
  "technology",
  "hstech",
]);

const OPTICAL_COMMS_FALLBACK_KEYWORDS = new Set([
  "communication",
  "communications",
  "telecom",
  "networking",
]);

export function sectorKindFromId(sectorId?: string | null): SectorKind {
  if (!sectorId) return "unknown";
  const normalized = sectorId.trim().toLowerCase();
  if (!normalized) return "unknown";

  if (Object.prototype.hasOwnProperty.call(SECTOR_ID_MAP, normalized)) {
    return SECTOR_ID_MAP[normalized];
  }

  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.some((token) => OPTICAL_HARDWARE_KEYWORDS.has(token))) {
    return "optical";
  }
  if (tokens.some((token) => SPACE_KEYWORDS.has(token))) {
    return "space";
  }
  if (tokens.some((token) => AI_TECH_KEYWORDS.has(token))) {
    return "ai";
  }
  if (tokens.some((token) => OPTICAL_COMMS_FALLBACK_KEYWORDS.has(token))) {
    return "optical";
  }

  return "unknown";
}

export interface SectorDotProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Either pass a known kind directly… */
  kind?: SectorKind;
  /** …or a sector_id and we'll map it. */
  sectorId?: string | null;
}

/**
 * SectorDot — small coloured disc that identifies which sector lens
 * something belongs to (AI / Space / Optical), framed with a crisp
 * solid editorial outline ring (`ring-1 ring-[var(--al-outline)]`).
 */
export function SectorDot({ kind, sectorId, className, ...rest }: SectorDotProps) {
  const resolved: SectorKind = kind ?? sectorKindFromId(sectorId);
  return (
    <span
      data-sector={resolved}
      className={cn(
        "al-sector-dot shrink-0 ring-1 ring-[var(--al-outline)]",
        className,
      )}
      aria-hidden="true"
      {...rest}
    />
  );
}
