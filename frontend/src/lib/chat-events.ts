export const OPEN_EVIDENCE_CHAT_EVENT = "marketpulse-open-chat";

export interface OpenEvidenceChatDetail {
  ticker: string;
  cardId?: number | null;
}

/**
 * Safely opens the global FloatingEvidenceChat dock from any page or component
 * and focuses it on the requested ticker (and optional specialist card).
 */
export function openEvidenceChat(detail: OpenEvidenceChatDetail): void {
  if (typeof window === "undefined") return;
  const cleanTicker =
    typeof detail.ticker === "string" ? detail.ticker.trim().toUpperCase() : "";
  if (!cleanTicker) return;

  window.dispatchEvent(
    new CustomEvent<OpenEvidenceChatDetail>(OPEN_EVIDENCE_CHAT_EVENT, {
      detail: { ...detail, ticker: cleanTicker },
    }),
  );
}
