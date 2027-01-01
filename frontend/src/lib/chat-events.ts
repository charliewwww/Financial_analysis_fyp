export const OPEN_EVIDENCE_CHAT_EVENT = "marketpulse-open-chat";

const MAX_EVIDENCE_CHAT_PROMPT_LENGTH = 500;

export interface OpenEvidenceChatDetail {
  ticker: string;
  cardId?: number | null;
  prompt?: string | null;
}

/**
 * Pure helper normalizing an optional contextual desk prompt before it is
 * dispatched or pre-loaded into Evidence Chat:
 * - Returns `""` for non-string or blank/whitespace-only inputs.
 * - Collapses internal whitespace and newlines into single spaces.
 * - Caps length safely at 500 characters with a clean `…` truncation when exceeded.
 */
export function normalizeEvidenceChatPrompt(
  raw: string | null | undefined,
): string {
  if (typeof raw !== "string") return "";
  const collapsed = raw.replace(/\s+/g, " ").trim();
  if (!collapsed) return "";
  if (collapsed.length <= MAX_EVIDENCE_CHAT_PROMPT_LENGTH) {
    return collapsed;
  }

  const maxBody = MAX_EVIDENCE_CHAT_PROMPT_LENGTH - 1;
  let head = collapsed.slice(0, maxBody);
  const nextChar = collapsed[maxBody];
  if (nextChar !== undefined && !/\s/.test(nextChar)) {
    const lastSpace = head.lastIndexOf(" ");
    if (lastSpace >= Math.floor(maxBody * 0.5)) {
      head = head.slice(0, lastSpace);
    }
  }
  head = head.trimEnd();
  if (!head) {
    head = collapsed.slice(0, maxBody).trimEnd();
  }
  return `${head}…`;
}

/**
 * Safely opens the global FloatingEvidenceChat dock from any page or component
 * and focuses it on the requested ticker (plus optional specialist card & prompt).
 */
export function openEvidenceChat(detail: OpenEvidenceChatDetail): void {
  if (typeof window === "undefined" || !detail) return;
  const cleanTicker =
    typeof detail.ticker === "string" ? detail.ticker.trim().toUpperCase() : "";
  if (!cleanTicker) return;

  const normalizedPrompt = normalizeEvidenceChatPrompt(detail.prompt);
  const payload: OpenEvidenceChatDetail = {
    ...detail,
    ticker: cleanTicker,
  };
  if (normalizedPrompt.length > 0) {
    payload.prompt = normalizedPrompt;
  } else {
    delete payload.prompt;
  }

  window.dispatchEvent(
    new CustomEvent<OpenEvidenceChatDetail>(OPEN_EVIDENCE_CHAT_EVENT, {
      detail: payload,
    }),
  );
}
