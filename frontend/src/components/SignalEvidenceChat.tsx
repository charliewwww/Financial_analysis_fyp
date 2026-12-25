"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquareText,
  NotebookPen,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

import { askSignalEvidence } from "@/lib/api";
import { playDeskSound } from "@/lib/desk-audio";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import {
  saveTickerNote,
  TICKER_NOTE_MAX_LENGTH,
} from "@/lib/ticker-notes-store";
import type { SignalChatCitation, SignalChatTurn } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/primitives";
import { cn } from "@/lib/utils";

export type EvidenceChatAngle = "thesis" | "risk" | "positioning";

export type EvidenceChatErrorCategory =
  | "engine_offline"
  | "rate_limit"
  | "timeout"
  | "auth"
  | "generic";

export interface EvidenceChatErrorClassification {
  category: EvidenceChatErrorCategory;
  hint: string;
}

const EVIDENCE_CHAT_ERROR_HINTS: Record<EvidenceChatErrorCategory, string> = {
  engine_offline: "Engine offline — start Ollama or switch provider.",
  rate_limit: "Rate limit hit — retry in a moment.",
  timeout: "Model timeout — retry or switch to faster model.",
  auth: "API key or provider auth issue — check Settings.",
  generic: "Evidence chat failed — check engine and retry.",
};

function extractEvidenceChatErrorMetadata(error: unknown): {
  detail: string | null;
  searchText: string;
  status: number | null;
} {
  if (error instanceof Error) {
    const extra = error as Error & {
      detail?: unknown;
      code?: unknown;
      status?: unknown;
    };
    const message =
      typeof error.message === "string" ? error.message.trim() : "";
    const detail = typeof extra.detail === "string" ? extra.detail.trim() : "";
    const code = typeof extra.code === "string" ? extra.code.trim() : "";
    const status =
      typeof extra.status === "number" && Number.isFinite(extra.status)
        ? extra.status
        : null;
    const parts = [message, detail, code].filter(Boolean);
    return {
      detail: message || detail || code || null,
      searchText: parts.join(" "),
      status,
    };
  }

  if (typeof error === "string") {
    const trimmed = error.trim();
    return {
      detail: trimmed || null,
      searchText: trimmed,
      status: null,
    };
  }

  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    const message =
      typeof record.message === "string" ? record.message.trim() : "";
    const detail =
      typeof record.detail === "string" ? record.detail.trim() : "";
    const nestedError =
      typeof record.error === "string" ? record.error.trim() : "";
    const code = typeof record.code === "string" ? record.code.trim() : "";
    const status =
      typeof record.status === "number" && Number.isFinite(record.status)
        ? record.status
        : null;
    const parts = [message, detail, nestedError, code].filter(Boolean);
    return {
      detail: message || detail || nestedError || code || null,
      searchText: parts.join(" "),
      status,
    };
  }

  return { detail: null, searchText: "", status: null };
}

export function classifyEvidenceChatError(
  error: unknown,
): EvidenceChatErrorClassification {
  const { searchText, status } = extractEvidenceChatErrorMetadata(error);
  const msg = searchText.trim().toLowerCase();

  if (!msg && status === null) {
    return {
      category: "generic",
      hint: EVIDENCE_CHAT_ERROR_HINTS.generic,
    };
  }

  if (
    /cannot connect to local engine|engine offline|provider[\s_-]?offline|ollama.*(?:offline|down|unreachable|not running)|(?:offline|unreachable).*ollama|connection refused|econnrefused|winerror 10061|connecterror|connection error|cannot reach|failed to fetch|networkerror|11434/.test(
      msg,
    )
  ) {
    return {
      category: "engine_offline",
      hint: EVIDENCE_CHAT_ERROR_HINTS.engine_offline,
    };
  }

  if (
    status === 429 ||
    /\b429\b|rate[\s_-]?limit|too many requests|quota|credit|overloaded/.test(msg)
  ) {
    return {
      category: "rate_limit",
      hint: EVIDENCE_CHAT_ERROR_HINTS.rate_limit,
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /\b401\b|\b403\b|unauthorized|forbidden|api[\s_-]?key|invalid key|authentication|auth[\s_-]?failed|auth[\s_-]?issue|not signed in|disable_deepseek/.test(
      msg,
    )
  ) {
    return {
      category: "auth",
      hint: EVIDENCE_CHAT_ERROR_HINTS.auth,
    };
  }

  if (
    status === 504 ||
    status === 408 ||
    /timeout|timed[\s_-]?out|deadline|\b504\b|\b408\b/.test(msg)
  ) {
    return {
      category: "timeout",
      hint: EVIDENCE_CHAT_ERROR_HINTS.timeout,
    };
  }

  if (/ollama|name resolution|service unavailable|\b503\b/.test(msg)) {
    return {
      category: "engine_offline",
      hint: EVIDENCE_CHAT_ERROR_HINTS.engine_offline,
    };
  }

  return {
    category: "generic",
    hint: EVIDENCE_CHAT_ERROR_HINTS.generic,
  };
}

export type EvidenceChatResponseStyle =
  | "standard"
  | "bullets"
  | "devils_advocate";

export const EVIDENCE_CHAT_RESPONSE_STYLES: ReadonlyArray<{
  id: EvidenceChatResponseStyle;
  label: string;
  title: string;
}> = [
  {
    id: "standard",
    label: "Standard",
    title: "Balanced evidence-grounded institutional answer",
  },
  {
    id: "bullets",
    label: "3-Bullet Brief",
    title: "Ultra-concise 3-bullet commuter scan with key numbers",
  },
  {
    id: "devils_advocate",
    label: "Devil's Advocate",
    title:
      "Challenge the consensus thesis with key downside & invalidation risks",
  },
] as const;

const EVIDENCE_CHAT_STYLE_SUFFIX: Record<
  Exclude<EvidenceChatResponseStyle, "standard">,
  string
> = {
  bullets:
    "(Format strictly as 3 concise, scannable bullet points with key cited metrics.)",
  devils_advocate:
    "(Answer as a skeptical devil's advocate: challenge the consensus view and highlight downside & invalidation risks with citations.)",
};

export function applyEvidenceChatResponseStyle(
  question: string,
  style: EvidenceChatResponseStyle = "standard",
): string {
  const trimmed = question.trim();
  if (!trimmed) return "";
  if (style === "standard") return trimmed;
  const suffix = EVIDENCE_CHAT_STYLE_SUFFIX[style];
  if (trimmed.endsWith(suffix)) return trimmed;
  return `${trimmed} ${suffix}`;
}

const US_DEFAULT_SUGGESTIONS = [
  "What changed?",
  "What would invalidate this?",
  "Supply-chain ripple to peers?",
  "Which claims are verified?",
];

const HKEX_DEFAULT_SUGGESTIONS = [
  "Key HK$ support & invalidation?",
  "Southbound & China macro risks?",
  "Where do the 4 desks disagree?",
  "Which claims are verified?",
];

const US_RISK_SUGGESTIONS = [
  "What price invalidates this?",
  "Biggest downside catalyst?",
  "Earnings or guidance gap risk?",
  "Where do desks disagree on risk?",
];

const HKEX_RISK_SUGGESTIONS = [
  "Key HK$ stop & invalidation?",
  "Southbound or policy gap risk?",
  "Earnings or guidance downside?",
  "Where do desks disagree on risk?",
];

const US_POSITIONING_SUGGESTIONS = [
  "Bull vs bear in 3 bullets?",
  "What proves the bull case next?",
  "How strong is citation grounding?",
  "How does this compare to peers?",
];

const HKEX_POSITIONING_SUGGESTIONS = [
  "Bull vs bear in 3 bullets?",
  "Key catalyst for re-rating?",
  "How strong is citation grounding?",
  "Compare HKEX sector peers?",
];

const EVIDENCE_CHAT_ANGLES: ReadonlyArray<{
  id: EvidenceChatAngle;
  label: string;
}> = [
  { id: "thesis", label: "Thesis" },
  { id: "risk", label: "Risk & Stop" },
  { id: "positioning", label: "Positioning" },
];

function isHkTicker(ticker?: string): boolean {
  return Boolean(ticker?.trim().toUpperCase().endsWith(".HK"));
}

export function getAngleSuggestedQuestions(
  angle: EvidenceChatAngle,
  ticker?: string,
  customThesisSuggestions?: string[],
): string[] {
  const hk = isHkTicker(ticker);
  if (angle === "risk") {
    return hk ? HKEX_RISK_SUGGESTIONS : US_RISK_SUGGESTIONS;
  }
  if (angle === "positioning") {
    return hk ? HKEX_POSITIONING_SUGGESTIONS : US_POSITIONING_SUGGESTIONS;
  }
  if (customThesisSuggestions !== undefined) {
    return customThesisSuggestions;
  }
  return hk ? HKEX_DEFAULT_SUGGESTIONS : US_DEFAULT_SUGGESTIONS;
}

interface LocalMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: SignalChatCitation[];
  limitations?: string[];
  grounded?: boolean;
}

interface SignalEvidenceChatProps {
  cardId?: number | null;
  ticker?: string;
  title?: string;
  decisionContext?: string | null;
  suggestedQuestions?: string[];
  prefillPrompt?: { id: number; text: string } | null;
  onClearPrefill?: () => void;
  className?: string;
  compact?: boolean;
  showHeader?: boolean;
}

function nextId(role: LocalMessage["role"]): string {
  return `${role}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function toHistory(messages: LocalMessage[]): SignalChatTurn[] {
  return messages.slice(-6).map((message) => ({
    role: message.role,
    content:
      message.role === "assistant"
        ? sanitizeAssistantAnswerText(message.content)
        : message.content,
  }));
}

type AssistantBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

function stripBoldMarkers(text: string): string {
  return text.replace(/\*\*/g, "");
}

function parseAssistantBlocks(content: string): AssistantBlock[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: AssistantBlock[] = [];
  let paragraphLines: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (!paragraphLines.length) return;
    blocks.push({
      type: "paragraph",
      text: paragraphLines.join("\n"),
    });
    paragraphLines = [];
  };

  const flushList = () => {
    if (!listItems.length) return;
    blocks.push({
      type: "list",
      items: listItems,
    });
    listItems = [];
  };

  for (const rawLine of lines) {
    const bulletMatch = rawLine.match(/^\s*[-•]\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      const cleaned = stripBoldMarkers(bulletMatch[1]).trim();
      if (cleaned) {
        listItems.push(cleaned);
      }
      continue;
    }

    if (rawLine.trim() === "") {
      flushParagraph();
      flushList();
      continue;
    }

    flushList();
    paragraphLines.push(stripBoldMarkers(rawLine));
  }

  flushParagraph();
  flushList();

  return blocks;
}

export type EvidenceChatExportMessage = Pick<
  LocalMessage,
  "role" | "content" | "citations" | "limitations" | "grounded"
>;

function stripSourceTags(text: string): string {
  if (!/\[SOURCE:/i.test(text)) return text;
  return text
    .split("\n")
    .map((line) => {
      if (!/\[SOURCE:/i.test(line)) return line;
      return line
        .replace(/[ \t]*\[SOURCE:\s*[^\]\r\n]*(?:\]|$)/gi, "")
        .replace(/[ \t]+([.,;:!?])/g, "$1")
        .replace(/[ \t]{2,}/g, " ")
        .trim();
    })
    .join("\n");
}

function stripThinkBlocks(text: string): string {
  let cleaned = text.replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, "");
  const strayCloseMatch = cleaned.match(/^[\s\S]*?<\/think>\s*([\s\S]+)$/i);
  if (strayCloseMatch && strayCloseMatch[1].trim()) {
    cleaned = strayCloseMatch[1];
  }
  return cleaned.trim();
}

function stripSurroundingCodeFences(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith("```")) return trimmed;

  const closedMatch = trimmed.match(
    /^```[a-zA-Z0-9_-]*[ \t]*\r?\n?([\s\S]*?)\r?\n?```$/,
  );
  if (closedMatch && !closedMatch[1].includes("```")) {
    return closedMatch[1].trim();
  }

  const openJsonMatch = trimmed.match(/^```(?:json)?[ \t]*\r?\n?(\{[\s\S]*)$/i);
  if (openJsonMatch) {
    return openJsonMatch[1].trim();
  }

  return trimmed;
}

function extractTruncatedJsonAnswer(raw: string): string | null {
  const keyMatch = /(?:^|[{,\s])"answer"\s*:\s*"/.exec(raw);
  if (!keyMatch) return null;

  let i = keyMatch.index + keyMatch[0].length;
  let out = "";

  while (i < raw.length) {
    const ch = raw[i];
    if (ch === "\\") {
      if (i + 1 >= raw.length) {
        break;
      }
      const next = raw[i + 1];
      if (next === '"') {
        out += '"';
        i += 2;
      } else if (next === "\\") {
        out += "\\";
        i += 2;
      } else if (next === "/") {
        out += "/";
        i += 2;
      } else if (next === "n") {
        out += "\n";
        i += 2;
      } else if (next === "r") {
        out += "\r";
        i += 2;
      } else if (next === "t") {
        out += "\t";
        i += 2;
      } else if (next === "b") {
        out += "\b";
        i += 2;
      } else if (next === "f") {
        out += "\f";
        i += 2;
      } else if (next === "u") {
        const hex = raw.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else if (i + 6 > raw.length) {
          break;
        } else {
          out += next;
          i += 2;
        }
      } else {
        out += next;
        i += 2;
      }
      continue;
    }

    if (ch === '"') {
      break;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function unwrapJsonAnswer(text: string): string {
  let current = text.trim();

  for (let pass = 0; pass < 2; pass += 1) {
    const candidate = stripSurroundingCodeFences(stripThinkBlocks(current));
    if (!candidate.startsWith("{") || !candidate.includes('"answer"')) {
      return candidate;
    }

    let extracted: string | null = null;
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (
        parsed !== null &&
        typeof parsed === "object" &&
        !Array.isArray(parsed) &&
        typeof (parsed as { answer?: unknown }).answer === "string"
      ) {
        extracted = (parsed as { answer: string }).answer;
      }
    } catch {
      extracted = extractTruncatedJsonAnswer(candidate);
    }

    if (extracted === null) {
      return candidate;
    }

    const next = stripSurroundingCodeFences(stripThinkBlocks(extracted));
    if (next === current) {
      return next;
    }
    current = next;
  }

  return current;
}

export function sanitizeAssistantAnswerText(raw: string): string {
  if (typeof raw !== "string") return "";
  const normalized = raw.replace(/\r\n/g, "\n");
  const unwrapped = unwrapJsonAnswer(normalized).replace(/\r\n/g, "\n");
  return stripSourceTags(unwrapped).trim();
}

function formatCitationBullet(citation: SignalChatCitation): string | null {
  const label = stripSourceTags(stripBoldMarkers(citation.label ?? "")).trim();
  const source = stripSourceTags(stripBoldMarkers(citation.source ?? "")).trim();
  const url = (citation.url ?? "").trim();
  const detail = [source, url].filter(Boolean).join(" ");
  if (label && detail) return `- ${label}: ${detail}`;
  const fallback = label || detail;
  return fallback ? `- ${fallback}` : null;
}

function formatAnswerBodyForTranscript(content: string): string {
  const blocks = parseAssistantBlocks(content);
  if (!blocks.length) {
    return content
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => stripSourceTags(stripBoldMarkers(line)).trim())
      .filter(Boolean)
      .join("\n");
  }

  const formattedBlocks: string[] = [];
  for (const block of blocks) {
    if (block.type === "list") {
      const items = block.items
        .map((item) => stripSourceTags(stripBoldMarkers(item)).trim())
        .filter(Boolean)
        .map((item) => `- ${item}`);
      if (items.length) {
        formattedBlocks.push(items.join("\n"));
      }
    } else {
      const lines = block.text
        .split("\n")
        .map((line) => stripSourceTags(stripBoldMarkers(line)).trim())
        .filter(Boolean);
      if (lines.length) {
        formattedBlocks.push(lines.join("\n"));
      }
    }
  }

  return formattedBlocks.join("\n\n");
}

export function buildEvidenceChatTranscriptMarkdown(
  messages: ReadonlyArray<EvidenceChatExportMessage>,
  ticker?: string,
  title?: string,
): string {
  interface TranscriptTurn {
    question: string | null;
    answers: EvidenceChatExportMessage[];
  }

  const turns: TranscriptTurn[] = [];
  for (const message of messages) {
    if (message.role === "user") {
      const cleanedQuestion = stripSourceTags(stripBoldMarkers(message.content ?? ""))
        .replace(/\s+/g, " ")
        .trim();
      if (!cleanedQuestion) continue;
      turns.push({ question: cleanedQuestion, answers: [] });
    } else if (message.role === "assistant") {
      const current = turns[turns.length - 1];
      if (current && (current.answers.length === 0 || current.question !== null)) {
        current.answers.push(message);
      } else {
        turns.push({ question: null, answers: [message] });
      }
    }
  }

  const nonEmptyTurns = turns.filter(
    (turn) => turn.question !== null || turn.answers.length > 0,
  );
  if (!nonEmptyTurns.length) return "";

  const normalizedTicker = ticker?.trim().toUpperCase() ?? "";
  const hasTicker =
    normalizedTicker.length > 0 && normalizedTicker !== "SIGNAL CARD";
  const heading = hasTicker
    ? `## [${normalizedTicker}] Ask Desk Evidence Q&A`
    : "## Ask Desk Evidence Q&A";

  const cleanedTitle = title
    ? stripSourceTags(stripBoldMarkers(title)).replace(/\s+/g, " ").trim()
    : "";

  const turnCount = nonEmptyTurns.length;
  const headerLines = [heading];
  if (cleanedTitle) {
    headerLines.push(`Context: ${cleanedTitle}`);
  }
  headerLines.push(
    `${turnCount} Q&A ${turnCount === 1 ? "turn" : "turns"} · Grounded Evidence Digest`,
  );

  const sections: string[] = [headerLines.join("\n")];

  nonEmptyTurns.forEach((turn, idx) => {
    const turnBlocks: string[] = [
      turn.question
        ? `### Q${idx + 1}: ${turn.question}`
        : `### Q${idx + 1}: Evidence Follow-Up`,
    ];

    for (const answer of turn.answers) {
      const answerLabel = answer.grounded ? "**Answer (Grounded):**" : "**Answer:**";
      const body = formatAnswerBodyForTranscript(
        sanitizeAssistantAnswerText(answer.content ?? ""),
      );
      turnBlocks.push(body ? `${answerLabel}\n${body}` : answerLabel);

      const sourceBullets = (answer.citations ?? [])
        .map(formatCitationBullet)
        .filter((line): line is string => Boolean(line));
      if (sourceBullets.length) {
        turnBlocks.push(`Sources:\n${sourceBullets.join("\n")}`);
      }

      const limitationBullets = (answer.limitations ?? [])
        .map((item) => stripSourceTags(stripBoldMarkers(item)).replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .map((item) => `- ${item}`);
      if (limitationBullets.length) {
        turnBlocks.push(`Limitations:\n${limitationBullets.join("\n")}`);
      }
    }

    sections.push(turnBlocks.join("\n\n"));
  });

  return sections
    .join("\n\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

function resolveSaveableTicker(ticker?: string): string {
  const normalized = ticker?.trim().toUpperCase() ?? "";
  if (!normalized || normalized === "SIGNAL CARD") return "";
  return normalized;
}

function stripMarkdownForNote(raw: string): string {
  const unwrapped = sanitizeAssistantAnswerText(raw);
  if (!unwrapped) return "";

  const rawLines = unwrapped.replace(/\r\n/g, "\n").split("\n");
  const cleanedParts: Array<{ text: string; isBullet: boolean }> = [];

  for (const rawLine of rawLines) {
    const trimmedLine = rawLine.trim();
    if (!trimmedLine) continue;

    const bulletMatch = trimmedLine.match(/^(?:[-•*+]|\d+[.)])\s+(.+)$/);
    const isBullet = Boolean(bulletMatch);
    let line = bulletMatch ? bulletMatch[1] : trimmedLine;

    line = line.replace(/^#{1,6}\s+/, "").replace(/^>\s*/, "");
    line = line.replace(/\[([^\]\r\n]+)\]\((?:https?:\/\/|\/)[^)\s]+\)/g, "$1");
    line = line
      .replace(/[ \t]*\[SOURCE:\s*[^\]\r\n]*(?:\]|$)/gi, "")
      .replace(/[ \t]*\[\s*\d+(?:\s*,\s*\d+)*\s*\]/g, "");
    line = line
      .replace(/\*\*/g, "")
      .replace(/__/g, "")
      .replace(/~~/g, "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,;:!?]|$)/g, "$1$2")
      .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,;:!?]|$)/g, "$1$2");
    line = line
      .replace(/[ \t]+([.,;:!?])/g, "$1")
      .replace(/\s+/g, " ")
      .trim();

    if (line) {
      cleanedParts.push({ text: line, isBullet });
    }
  }

  if (!cleanedParts.length) return "";

  let combined = cleanedParts[0].text;
  for (let i = 1; i < cleanedParts.length; i += 1) {
    const prev = cleanedParts[i - 1];
    const curr = cleanedParts[i];
    const prevEndsWithPunct = /[.!?…:;—·]$/.test(prev.text);
    const separator =
      !prevEndsWithPunct && (curr.isBullet || prev.isBullet) ? " · " : " ";
    combined += `${separator}${curr.text}`;
  }

  return combined.replace(/\s+/g, " ").trim();
}

function findLastSentenceEndWithin(text: string, maxLen: number): number {
  const limit = Math.min(text.length, maxLen);
  let lastEnd = -1;

  for (let i = 0; i < limit; i += 1) {
    const ch = text[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;

    const nextCh = text[i + 1];
    if (nextCh !== undefined && !/\s/.test(nextCh)) continue;

    const prevCh = i > 0 ? text[i - 1] : "";
    if (ch === "." && prevCh === ".") continue;

    const before = text.slice(Math.max(0, i - 6), i);
    if (
      ch === "." &&
      /(?:^|[\s(])(?:U\.S|e\.g|i\.e|vs|No|Co|Inc|Ltd)$/i.test(before)
    ) {
      continue;
    }

    if (i + 1 >= 24) {
      lastEnd = i + 1;
    }
  }

  return lastEnd;
}

function findLastClauseEndWithin(text: string, maxLen: number): number {
  const limit = Math.min(text.length, maxLen);
  const slice = text.slice(0, limit);
  let best = -1;

  const dotSepIdx = slice.lastIndexOf(" · ");
  if (dotSepIdx >= 40) {
    best = Math.max(best, dotSepIdx);
  }

  const semiIdx = slice.lastIndexOf(";");
  if (semiIdx >= 40) {
    best = Math.max(best, semiIdx);
  }

  return best;
}

/**
 * Distills an assistant chat answer into a clean, single-line private ticker
 * thesis reminder capped at `TICKER_NOTE_MAX_LENGTH` (200 chars).
 */
export function distillAnswerToTickerNote(content: string): string {
  if (typeof content !== "string") return "";
  const cleaned = stripMarkdownForNote(content);
  if (!cleaned) return "";
  if (cleaned.length <= TICKER_NOTE_MAX_LENGTH) {
    return cleaned;
  }

  const sentenceEnd = findLastSentenceEndWithin(cleaned, TICKER_NOTE_MAX_LENGTH);
  if (sentenceEnd > 0) {
    return cleaned.slice(0, sentenceEnd).trim();
  }

  const clauseEnd = findLastClauseEndWithin(cleaned, TICKER_NOTE_MAX_LENGTH);
  if (clauseEnd > 0) {
    return cleaned.slice(0, clauseEnd).trim();
  }

  const maxBody = TICKER_NOTE_MAX_LENGTH - 1;
  let head = cleaned.slice(0, maxBody);
  const nextChar = cleaned[maxBody];
  if (nextChar !== undefined && !/\s/.test(nextChar)) {
    const lastSpace = head.lastIndexOf(" ");
    if (lastSpace >= Math.floor(maxBody * 0.5)) {
      head = head.slice(0, lastSpace);
    }
  }
  head = head.replace(/[,;:\-–—(\s]+$/, "").trim();
  if (!head) {
    head = cleaned.slice(0, maxBody).trim();
  }
  return `${head}…`;
}

export interface ChatThreadMarkdownInput {
  ticker?: string;
  title?: string;
  messages: ReadonlyArray<EvidenceChatExportMessage>;
  now?: Date;
}

/**
 * Formats an entire Evidence Chat conversation as clean portable Markdown
 * with explicit `**You:**` and `**Analyst Desk:**` turns and cited sources.
 */
export function buildChatThreadMarkdown({
  ticker,
  title,
  messages,
  now,
}: ChatThreadMarkdownInput): string {
  if (!messages.length) return "";

  const displayTicker = resolveSaveableTicker(ticker) || "Desk";
  const safeDate =
    now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const isoDate = safeDate.toISOString().slice(0, 10);

  const cleanedTitle = title
    ? stripSourceTags(stripBoldMarkers(title)).replace(/\s+/g, " ").trim()
    : "";

  const turnBlocks: string[] = [];

  for (const message of messages) {
    if (message.role === "user") {
      const cleanedQuestion = stripSourceTags(message.content ?? "")
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join("\n");
      if (!cleanedQuestion) continue;
      turnBlocks.push(
        cleanedQuestion.includes("\n")
          ? `**You:**\n${cleanedQuestion}`
          : `**You:** ${cleanedQuestion}`,
      );
      continue;
    }

    if (message.role === "assistant") {
      const body = formatAnswerBodyForTranscript(
        sanitizeAssistantAnswerText(message.content ?? ""),
      );
      const sourceBullets = (message.citations ?? [])
        .map(formatCitationBullet)
        .filter((line): line is string => Boolean(line));
      const limitationBullets = (message.limitations ?? [])
        .map((item) =>
          stripSourceTags(stripBoldMarkers(item)).replace(/\s+/g, " ").trim(),
        )
        .filter(Boolean)
        .map((item) => `- ${item}`);

      if (!body && !sourceBullets.length && !limitationBullets.length) {
        continue;
      }

      const parts: string[] = [];
      if (body) {
        const needsNewline = body.includes("\n") || body.startsWith("- ");
        parts.push(
          needsNewline ? `**Analyst Desk:**\n${body}` : `**Analyst Desk:** ${body}`,
        );
      } else {
        parts.push("**Analyst Desk:**");
      }

      if (sourceBullets.length) {
        parts.push(`Sources:\n${sourceBullets.join("\n")}`);
      }
      if (limitationBullets.length) {
        parts.push(`Limitations:\n${limitationBullets.join("\n")}`);
      }

      turnBlocks.push(parts.join("\n\n"));
    }
  }

  if (!turnBlocks.length) return "";

  const headerLines = [`# MarketPulse Evidence Q&A — ${displayTicker} (${isoDate})`];
  if (cleanedTitle) {
    headerLines.push(`Context: ${cleanedTitle}`);
  }

  return [headerLines.join("\n"), ...turnBlocks]
    .join("\n\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}

function buildCitedAnswerDigest(
  message: Pick<LocalMessage, "content" | "citations">,
  ticker?: string,
): string {
  const normalizedTicker = ticker?.trim().toUpperCase();
  const prefix =
    normalizedTicker && normalizedTicker !== "SIGNAL CARD"
      ? `[${normalizedTicker}] `
      : "";
  const body = `${prefix}${sanitizeAssistantAnswerText(message.content)}`;
  const citations = message.citations ?? [];
  if (!citations.length) {
    return body;
  }

  const sourceLines = citations.map((citation) => {
    const label = citation.label.trim();
    const source = citation.source.trim();
    const url = citation.url?.trim() ?? "";
    const detail = [source, url].filter(Boolean).join(" ");
    if (label && detail) return `- ${label}: ${detail}`;
    return `- ${label || detail}`;
  });

  return `${body}\n\nSources:\n${sourceLines.join("\n")}`;
}

function AssistantMessageBody({ content }: { content: string }) {
  const sanitized = useMemo(() => sanitizeAssistantAnswerText(content), [content]);
  const blocks = useMemo(() => parseAssistantBlocks(sanitized), [sanitized]);
  if (!blocks.length) {
    return <div className="whitespace-pre-wrap">{stripBoldMarkers(sanitized)}</div>;
  }

  return (
    <div className="space-y-2">
      {blocks.map((block, blockIdx) =>
        block.type === "list" ? (
          <ul
            key={`list-${blockIdx}`}
            className="list-disc space-y-1.5 pl-4 marker:text-[var(--al-gold)]"
          >
            {block.items.map((item, itemIdx) => (
              <li key={`item-${blockIdx}-${itemIdx}`} className="pl-0.5 leading-5">
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p key={`p-${blockIdx}`} className="whitespace-pre-wrap">
            {block.text}
          </p>
        ),
      )}
    </div>
  );
}

function CopyAnswerButton({
  message,
  ticker,
}: {
  message: LocalMessage;
  ticker?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    const digest = buildCitedAnswerDigest(message, ticker);
    const ok = await copyTextToClipboard(digest);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 2000);
  }

  return (
    <button
      type="button"
      data-testid="chat-copy-answer-btn"
      aria-label="Copy cited answer"
      onClick={handleCopy}
      className={cn(
        "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
        copied
          ? "border-emerald-600/35 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
          : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
      )}
    >
      {copied ? (
        <span>✓ Copied</span>
      ) : (
        <>
          <Copy className="size-3 shrink-0" aria-hidden />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

function SaveToNoteButton({
  message,
  ticker,
  index,
}: {
  message: LocalMessage;
  ticker: string;
  index: number;
}) {
  const [saved, setSaved] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  function handleSave() {
    const distilled = distillAnswerToTickerNote(message.content);
    if (!distilled) return;
    const entry = saveTickerNote(ticker, distilled);
    if (!entry) return;
    playDeskSound("complete");
    setSaved(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setSaved(false);
      timerRef.current = null;
    }, 2000);
  }

  return (
    <button
      type="button"
      data-testid={`chat-save-note-btn-${index}`}
      aria-label={`Save answer to ${ticker} private note`}
      title={`Save distilled takeaway to ${ticker} private note`}
      onClick={handleSave}
      className={cn(
        "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
        saved
          ? "border-emerald-600/35 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
          : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
      )}
    >
      {saved ? (
        <>
          <Check className="size-3 shrink-0" aria-hidden="true" />
          <span>Saved to Note</span>
        </>
      ) : (
        <>
          <NotebookPen className="size-3 shrink-0" aria-hidden="true" />
          <span>Save to Note</span>
        </>
      )}
    </button>
  );
}

function CopyThreadButton({
  messages,
  ticker,
  title,
}: {
  messages: LocalMessage[];
  ticker?: string;
  title?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  async function handleCopy() {
    const markdown = buildChatThreadMarkdown({
      ticker,
      title,
      messages,
    });
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok) return;
    playDeskSound("tick");
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 2000);
  }

  return (
    <button
      type="button"
      data-testid="chat-copy-thread-btn"
      aria-label="Copy full Q&A thread as Markdown"
      onClick={handleCopy}
      className={cn(
        "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
        copied
          ? "border-emerald-600/35 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
      )}
    >
      {copied ? (
        <>
          <Check className="size-3 shrink-0" aria-hidden="true" />
          <span>Copied thread</span>
        </>
      ) : (
        <>
          <Copy className="size-3 shrink-0" aria-hidden="true" />
          <span>Copy Thread</span>
        </>
      )}
    </button>
  );
}

function CopyTranscriptButton({
  messages,
  ticker,
  title,
}: {
  messages: LocalMessage[];
  ticker?: string;
  title?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    const markdown = buildEvidenceChatTranscriptMarkdown(messages, ticker, title);
    if (!markdown) return;
    const ok = await copyTextToClipboard(markdown);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 2000);
  }

  return (
    <button
      type="button"
      data-testid="chat-copy-qa-btn"
      aria-label="Copy full Q&A digest"
      onClick={handleCopy}
      className={cn(
        "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
        copied
          ? "border-emerald-600/35 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-[#0d241b] dark:text-emerald-300"
          : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
      )}
    >
      {copied ? (
        <span>✓ Copied Q&A</span>
      ) : (
        <>
          <Copy className="size-3 shrink-0" aria-hidden />
          <span>Copy Q&A</span>
        </>
      )}
    </button>
  );
}

function ClearThreadButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      data-testid="chat-clear-btn"
      aria-label="Clear chat thread"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "al-print-hide print:hidden inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150",
        "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)]",
        "hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
        "disabled:pointer-events-none disabled:opacity-50",
      )}
    >
      <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
      <span>Clear</span>
    </button>
  );
}

function CitationList({ citations }: { citations: SignalChatCitation[] | undefined }) {
  if (!citations?.length) return null;

  return (
    <div className="mt-3 flex min-w-0 max-w-full flex-wrap gap-1.5 border-t border-[var(--al-outline)] pt-2.5">
      {citations.map((citation, idx) => {
        const content = (
          <>
            <ShieldCheck className="size-3 shrink-0" aria-hidden />
            <span>{citation.label}</span>
            {citation.url ? <ExternalLink className="size-2.5 shrink-0 opacity-80" aria-hidden /> : null}
          </>
        );
        return citation.url ? (
          <a
            key={`${citation.label}-${citation.url}-${idx}`}
            href={citation.url}
            target="_blank"
            rel="noopener noreferrer"
            title={citation.quote || citation.source}
            className="al-cite-pill m-0"
          >
            {content}
          </a>
        ) : (
          <span
            key={`${citation.label}-${idx}`}
            title={citation.quote || citation.source}
            className="al-cite-pill m-0 cursor-default"
          >
            {content}
          </span>
        );
      })}
    </div>
  );
}

const OFFLINE_FALLBACK_LIMITATION_RE =
  /engine offline|llm evidence chat unavailable|ollama|settings|api[\s_-]?key|provider[\s_-]?offline/i;

export function isOfflineFallbackLimitation(limitation: string): boolean {
  if (typeof limitation !== "string") return false;
  const trimmed = limitation.trim();
  if (!trimmed) return false;
  return OFFLINE_FALLBACK_LIMITATION_RE.test(trimmed);
}

function Limitations({ limitations }: { limitations: string[] | undefined }) {
  const visible = (limitations ?? [])
    .filter(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0,
    )
    .slice(0, 3);
  if (!visible.length) return null;

  const hasOfflineFallback = visible.some(isOfflineFallbackLimitation);

  return (
    <div
      data-testid="evidence-chat-limitations"
      data-offline-fallback={hasOfflineFallback ? "true" : "false"}
      className="mt-2.5 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-[#241d0c] dark:text-amber-200"
    >
      <div className="min-w-0 max-w-full flex-1 space-y-1">
        {visible.map((limitation, idx) => (
          <div
            key={`${idx}-${limitation}`}
            className="flex min-w-0 max-w-full items-start gap-2"
          >
            <AlertCircle
              className="mt-0.5 size-3.5 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">{limitation}</span>
          </div>
        ))}
      </div>
      {hasOfflineFallback ? (
        <Link
          href="/settings"
          data-testid="floating-chat-fallback-settings-link"
          title="Open Settings to reconnect Ollama or switch LLM provider"
          className={cn(
            "al-print-hide print:hidden inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97]",
            "border-[var(--al-gold)] bg-white text-[#7c5a00] hover:bg-[#fef9eb]",
            "dark:border-[var(--al-gold)] dark:bg-[#161e2e] dark:text-[#f5d57a] dark:hover:bg-[#332910]",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
          )}
        >
          Settings →
        </Link>
      ) : null}
    </div>
  );
}

export function SignalEvidenceChat({
  cardId,
  ticker,
  title = "Ask this evidence",
  decisionContext,
  suggestedQuestions,
  prefillPrompt,
  onClearPrefill,
  className,
  compact = false,
  showHeader = true,
}: SignalEvidenceChatProps) {
  const prefillText =
    prefillPrompt &&
    typeof prefillPrompt.id === "number" &&
    Number.isFinite(prefillPrompt.id) &&
    prefillPrompt.id > 0 &&
    typeof prefillPrompt.text === "string"
      ? prefillPrompt.text.trim()
      : "";
  const prefillId = prefillText ? prefillPrompt!.id : 0;
  const draftScope =
    prefillId > 0 ? `prefill:${prefillId}` : `card:${cardId ?? "none"}`;

  const [draftState, setDraftState] = useState<{
    scope: string;
    value: string;
    prefillDismissed: boolean;
  }>({
    scope: draftScope,
    value: prefillId > 0 ? prefillText : "",
    prefillDismissed: false,
  });
  const [messageState, setMessageState] = useState<{
    cardId: number | null | undefined;
    items: LocalMessage[];
  }>({ cardId, items: [] });
  const [angleState, setAngleState] = useState<{
    cardId: number | null | undefined;
    value: EvidenceChatAngle;
  }>({ cardId, value: "thesis" });
  const [responseStyle, setResponseStyle] =
    useState<EvidenceChatResponseStyle>("standard");
  const [suggestionOverride, setSuggestionOverride] = useState<{
    cardId: number | null | undefined;
    base: string[];
    items: string[];
  } | null>(null);
  const [failedSubmission, setFailedSubmission] = useState<{
    cardId: number | null;
    question: string;
    history: SignalChatTurn[];
    error: unknown;
  } | null>(null);
  const currentCardId = cardId ?? null;
  const disabled = currentCardId == null;

  const activeAngle: EvidenceChatAngle =
    angleState.cardId === cardId ? angleState.value : "thesis";

  const baseSuggestions = useMemo(
    () => getAngleSuggestedQuestions(activeAngle, ticker, suggestedQuestions),
    [activeAngle, suggestedQuestions, ticker],
  );

  const isCurrentDraftScope = draftState.scope === draftScope;
  const draft = isCurrentDraftScope
    ? draftState.value
    : prefillId > 0
      ? prefillText
      : "";
  const isPrefillDismissed = isCurrentDraftScope
    ? draftState.prefillDismissed
    : false;
  const showPrefillBanner =
    prefillId > 0 && !isPrefillDismissed && draft.trim().length > 0;
  const messages = useMemo(
    () => (messageState.cardId === cardId ? messageState.items : []),
    [cardId, messageState],
  );
  const suggestions =
    suggestionOverride &&
    suggestionOverride.cardId === cardId &&
    suggestionOverride.base === baseSuggestions
      ? suggestionOverride.items
      : baseSuggestions;

  const mutation = useMutation({
    mutationFn: async ({
      cardId: targetCardId,
      question,
      history,
    }: {
      cardId: number | null;
      question: string;
      history: SignalChatTurn[];
      isRetry?: boolean;
    }) => {
      if (targetCardId == null) throw new Error("No signal card selected.");
      return askSignalEvidence(targetCardId, {
        question,
        history,
        context: decisionContext ?? null,
      });
    },
    onMutate: (variables) => {
      if (!variables.isRetry) {
        setFailedSubmission(null);
      }
    },
    onError: (error, variables) => {
      setFailedSubmission({
        cardId: variables.cardId,
        question: variables.question,
        history: variables.history,
        error,
      });
    },
    onSuccess: (response) => {
      setFailedSubmission(null);
      setMessageState((current) => ({
        cardId,
        items: [
          ...(current.cardId === cardId ? current.items : []),
          {
            id: nextId("assistant"),
            role: "assistant",
            content: response.answer,
            citations: response.citations,
            limitations: response.limitations,
            grounded: response.grounded,
          },
        ],
      }));
      if (response.suggested_questions.length) {
        setSuggestionOverride({
          cardId,
          base: baseSuggestions,
          items: response.suggested_questions,
        });
      }
    },
  });

  const activeFailedSubmission =
    failedSubmission && failedSubmission.cardId === currentCardId
      ? failedSubmission
      : null;
  const activeError =
    mutation.isError && (!failedSubmission || failedSubmission.cardId === currentCardId)
      ? mutation.error
      : mutation.isPending && activeFailedSubmission
        ? activeFailedSubmission.error
        : null;
  const showErrorRecovery =
    (mutation.isError &&
      (!failedSubmission || failedSubmission.cardId === currentCardId)) ||
    (mutation.isPending && activeFailedSubmission !== null);
  const classifiedError = showErrorRecovery
    ? classifyEvidenceChatError(activeError)
    : null;
  const errorDetail = showErrorRecovery
    ? extractEvidenceChatErrorMetadata(activeError).detail
    : null;
  const canRetryFailedSubmission =
    Boolean(activeFailedSubmission?.question.trim()) && !disabled;

  const visibleSuggestions = useMemo(
    () => suggestions.filter((item) => item.trim()).slice(0, compact ? 3 : 4),
    [compact, suggestions],
  );
  const hasMessages = messages.length > 0;
  const hasAssistantReply = useMemo(
    () => messages.some((message) => message.role === "assistant"),
    [messages],
  );
  const canCopyThread = messages.length >= 2;
  const saveableTicker = resolveSaveableTicker(ticker);

  function selectAngle(nextAngle: EvidenceChatAngle) {
    if (disabled || mutation.isPending) return;
    setAngleState({ cardId, value: nextAngle });
    setSuggestionOverride(null);
    playDeskSound("tick");
  }

  function selectResponseStyle(nextStyle: EvidenceChatResponseStyle) {
    if (disabled || mutation.isPending || nextStyle === responseStyle) return;
    setResponseStyle(nextStyle);
    playDeskSound("tick");
  }

  function handleClearPrefill() {
    if (mutation.isPending) return;
    setDraftState({
      scope: draftScope,
      value: "",
      prefillDismissed: true,
    });
    onClearPrefill?.();
    playDeskSound("tick");
  }

  function handleClearThread() {
    if (mutation.isPending) return;
    setMessageState({ cardId, items: [] });
    setSuggestionOverride(null);
    setAngleState({ cardId, value: "thesis" });
    setFailedSubmission(null);
    if (prefillId > 0) {
      setDraftState({
        scope: draftScope,
        value: "",
        prefillDismissed: true,
      });
    }
    onClearPrefill?.();
    mutation.reset();
    playDeskSound("tick");
  }

  function handleRetryFailedSubmission() {
    if (disabled || mutation.isPending || !activeFailedSubmission) return;
    const retryQuestion = activeFailedSubmission.question.trim();
    if (!retryQuestion) return;
    playDeskSound("tick");
    mutation.mutate({
      cardId: activeFailedSubmission.cardId,
      question: retryQuestion,
      history: activeFailedSubmission.history,
      isRetry: true,
    });
  }

  function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || disabled || mutation.isPending) return;
    const history = toHistory(messages);
    const styledQuestion = applyEvidenceChatResponseStyle(
      trimmed,
      responseStyle,
    );
    setMessageState((current) => ({
      cardId,
      items: [
        ...(current.cardId === cardId ? current.items : []),
        { id: nextId("user"), role: "user", content: trimmed },
      ],
    }));
    setDraftState({
      scope: draftScope,
      value: "",
      prefillDismissed: true,
    });
    if (prefillId > 0) {
      onClearPrefill?.();
    }
    mutation.mutate({
      cardId: currentCardId,
      question: styledQuestion,
      history,
      isRetry: false,
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(draft);
  }

  return (
    <section
      className={cn(
        showHeader
          ? "relative min-w-0 max-w-full overflow-hidden rounded-2xl border border-[var(--al-outline)] bg-[var(--al-surface-card)] p-5 shadow-[var(--al-shadow-sm)]"
          : "relative min-w-0 max-w-full overflow-hidden p-5",
        className,
      )}
    >
      {showHeader ? (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-[2px]"
          style={{ background: "linear-gradient(90deg, var(--al-gold) 0%, var(--al-gold-light) 100%)" }}
        />
      ) : null}

      {showHeader ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="al-eyebrow">Evidence chat</div>
            <h2 className="mt-1 text-lg">{title}</h2>
            {ticker ? (
              <p className="mt-1 font-mono text-xs font-semibold tabular-nums" style={{ color: "var(--al-gold)" }}>
                {ticker}
              </p>
            ) : null}
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {hasMessages ? (
              <ClearThreadButton
                onClick={handleClearThread}
                disabled={mutation.isPending}
              />
            ) : null}
            {canCopyThread ? (
              <CopyThreadButton messages={messages} ticker={ticker} title={title} />
            ) : null}
            {hasAssistantReply ? (
              <CopyTranscriptButton messages={messages} ticker={ticker} title={title} />
            ) : null}
            <Pill variant={disabled ? "gray" : "gold"} className="normal-case">
              <ShieldCheck className="size-3" aria-hidden />
              Evidence scoped
            </Pill>
          </div>
        </div>
      ) : hasMessages ? (
        <div className="al-print-hide print:hidden mb-2 flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
          <ClearThreadButton
            onClick={handleClearThread}
            disabled={mutation.isPending}
          />
          {canCopyThread ? (
            <CopyThreadButton messages={messages} ticker={ticker} title={title} />
          ) : null}
          {hasAssistantReply ? (
            <CopyTranscriptButton messages={messages} ticker={ticker} title={title} />
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          "min-w-0 max-w-full space-y-3 overflow-y-auto rounded-xl border border-[var(--al-outline)] bg-slate-50 dark:bg-[#0f172a]",
          showHeader && "mt-4",
          compact ? "max-h-[250px] min-h-[126px] p-2.5" : "max-h-[480px] min-h-[220px] p-3.5",
        )}
        role="log"
        aria-live="polite"
        aria-label="Evidence chat messages"
      >
        {messages.length ? (
          messages.map((message, index) => (
            <div
              key={message.id}
              className={cn(
                "max-w-[92%] min-w-0 break-words border px-3.5 py-2.5 text-sm leading-6 tabular-nums transition-colors",
                message.role === "user"
                  ? "ml-auto rounded-2xl rounded-br-sm border-[var(--al-gold)] bg-[#fef9eb] text-[var(--al-on-surface)] dark:bg-[#241d0c]"
                  : "mr-auto rounded-2xl rounded-bl-sm border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface)] shadow-2xs",
              )}
            >
              {message.role === "assistant" && message.grounded ? (
                <div
                  className="mb-1 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: "var(--al-gold)" }}
                >
                  <ShieldCheck className="size-3" aria-hidden />
                  Grounded response
                </div>
              ) : null}
              {message.role === "assistant" ? (
                <AssistantMessageBody content={message.content} />
              ) : (
                <div className="whitespace-pre-wrap">{message.content}</div>
              )}
              {message.role === "assistant" ? <CitationList citations={message.citations} /> : null}
              {message.role === "assistant" ? <Limitations limitations={message.limitations} /> : null}
              {message.role === "assistant" ? (
                <div className="al-print-hide print:hidden mt-2.5 flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5 border-t border-[var(--al-outline)] pt-2">
                  {saveableTicker ? (
                    <SaveToNoteButton
                      message={message}
                      ticker={saveableTicker}
                      index={index}
                    />
                  ) : null}
                  <CopyAnswerButton message={message} ticker={ticker} />
                </div>
              ) : null}
            </div>
          ))
        ) : (
          <div
            className={cn(
              "flex h-full flex-col items-center justify-center gap-2.5 text-center",
              compact ? "min-h-[106px] px-2" : "min-h-[168px] px-4",
            )}
          >
            <span
              className="flex size-10 items-center justify-center rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] dark:bg-[#241d0c]"
              style={{ color: "var(--al-gold)" }}
            >
              <MessageSquareText className="size-5" aria-hidden />
            </span>
            <p className="max-w-sm text-xs leading-5 sm:text-sm sm:leading-6" style={{ color: "var(--al-on-surface-muted)" }}>
              {disabled
                ? "A current signal card is needed before chat can answer from evidence."
                : "Ask about the catalyst, risk, sources, claims, or supply-chain ripple attached to this card."}
            </p>
          </div>
        )}
        {mutation.isPending ? (
          <div className="mr-auto inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 py-2 text-xs font-medium text-[var(--al-on-surface-muted)]">
            <Loader2 className="size-3.5 animate-spin" style={{ color: "var(--al-gold)" }} aria-hidden />
            Checking evidence…
          </div>
        ) : null}
      </div>

      {showErrorRecovery && classifiedError ? (
        <div
          data-testid="evidence-chat-error-recovery"
          role="alert"
          className="al-print-hide print:hidden mt-3 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/35 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:bg-[#2a1219] dark:text-rose-200"
        >
          <div className="flex min-w-0 max-w-full flex-1 items-start gap-2">
            <AlertCircle
              className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-300"
              aria-hidden="true"
            />
            <div className="min-w-0 max-w-full space-y-0.5">
              <p
                data-testid="evidence-chat-error-hint"
                data-error-category={classifiedError.category}
                className="min-w-0 break-words font-semibold leading-5"
              >
                {classifiedError.hint}
              </p>
              {errorDetail && errorDetail !== classifiedError.hint ? (
                <p
                  data-testid="evidence-chat-error-detail"
                  className="min-w-0 break-words text-[11px] leading-4 text-rose-700 dark:text-rose-300"
                >
                  {errorDetail}
                </p>
              ) : null}
            </div>
          </div>
          <div
            data-testid="evidence-chat-error-actions"
            className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
          >
            {canRetryFailedSubmission ? (
              <button
                type="button"
                data-testid="evidence-chat-retry-btn"
                disabled={disabled || mutation.isPending}
                aria-busy={mutation.isPending || undefined}
                onClick={handleRetryFailedSubmission}
                className={cn(
                  "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold leading-tight transition-colors duration-150 active:scale-[0.97]",
                  "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] hover:bg-[#fdf2d4]",
                  "dark:bg-[#241d0c] dark:text-[#f5d57a] dark:hover:bg-[#332910]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
                  "disabled:pointer-events-none disabled:opacity-50",
                )}
              >
                {mutation.isPending ? (
                  <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <RotateCcw className="size-3 shrink-0" aria-hidden="true" />
                )}
                <span>{mutation.isPending ? "Retrying…" : "Retry"}</span>
              </button>
            ) : null}
            <Link
              href="/settings"
              data-testid="evidence-chat-settings-link"
              className={cn(
                "inline-flex min-w-0 max-w-full shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold leading-tight text-rose-800 transition-colors duration-150 active:scale-[0.97]",
                "hover:border-[var(--al-gold)] hover:bg-[#fef9eb] hover:text-[#7c5a00]",
                "dark:border-rose-800 dark:bg-[#161e2e] dark:text-rose-200 dark:hover:border-[var(--al-gold)] dark:hover:bg-[#241d0c] dark:hover:text-[#f5d57a]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]",
              )}
            >
              Settings →
            </Link>
          </div>
        </div>
      ) : null}

      <div
        data-testid="chat-angle-tabs"
        role="tablist"
        aria-label="Question angle"
        className="al-print-hide print:hidden mt-3.5 flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
      >
        {EVIDENCE_CHAT_ANGLES.map((tab) => {
          const isActive = activeAngle === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`chat-angle-${tab.id}`}
              onClick={() => selectAngle(tab.id)}
              disabled={disabled || mutation.isPending}
              className={cn(
                "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:pointer-events-none disabled:opacity-50",
                isActive
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        data-testid="evidence-chat-style-group"
        role="group"
        aria-label="Response style"
        className="al-print-hide print:hidden mt-2 flex min-w-0 max-w-full flex-wrap items-center gap-1.5"
      >
        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-[var(--al-on-surface-muted)]">
          Depth:
        </span>
        {EVIDENCE_CHAT_RESPONSE_STYLES.map((opt) => {
          const isActive = responseStyle === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              title={opt.title}
              aria-pressed={isActive}
              data-active={isActive ? "true" : "false"}
              data-testid={`evidence-chat-style-${opt.id}`}
              onClick={() => selectResponseStyle(opt.id)}
              disabled={disabled || mutation.isPending}
              className={cn(
                "inline-flex min-w-0 max-w-full shrink-0 cursor-pointer items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:pointer-events-none disabled:opacity-50",
                isActive
                  ? "border-[var(--al-gold)] bg-[#fef9eb] text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
                  : "border-[var(--al-outline)] bg-[var(--al-surface-elevated)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)] hover:text-[var(--al-on-surface)]",
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="al-print-hide print:hidden mt-2 flex min-w-0 max-w-full flex-wrap gap-1.5">
        {visibleSuggestions.map((question) => (
          <button
            key={question}
            type="button"
            onClick={() => ask(question)}
            disabled={disabled || mutation.isPending}
            className="al-chip-btn max-w-full active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:pointer-events-none disabled:opacity-50"
          >
            {question}
          </button>
        ))}
      </div>

      {showPrefillBanner ? (
        <div
          data-testid="chat-prefill-banner"
          className="al-print-hide print:hidden mt-3 flex min-w-0 max-w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--al-gold)] bg-[#fef9eb] px-3 py-1.5 text-[11.5px] font-medium text-[#7c5a00] dark:bg-[#241d0c] dark:text-[#f5d57a]"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Pre-loaded from desk context</span>
          </span>
          <button
            type="button"
            data-testid="chat-prefill-clear-btn"
            aria-label="Clear pre-loaded question"
            disabled={mutation.isPending}
            onClick={handleClearPrefill}
            className={cn(
              "inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-[var(--al-gold)] bg-white px-2 py-0.5 text-[10.5px] font-semibold leading-tight text-[#7c5a00] transition-colors duration-150 active:scale-[0.97]",
              "hover:bg-[#fdf2d4] dark:bg-[#161e2e] dark:text-[#f5d57a] dark:hover:bg-[#332910]",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)] disabled:pointer-events-none disabled:opacity-50",
            )}
          >
            <X className="size-3 shrink-0" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      ) : null}

      <form
        onSubmit={submit}
        className={cn(
          "al-print-hide print:hidden flex min-w-0 max-w-full flex-col gap-2 sm:flex-row",
          showPrefillBanner ? "mt-2" : "mt-3",
        )}
      >
        <input
          value={draft}
          onChange={(event) => {
            const nextValue = event.target.value;
            setDraftState({
              scope: draftScope,
              value: nextValue,
              prefillDismissed:
                isPrefillDismissed || nextValue.trim().length === 0,
            });
          }}
          disabled={disabled || mutation.isPending}
          className={cn(
            "min-h-10 min-w-0 shrink-0 sm:flex-1 sm:shrink rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)] px-3.5 text-sm",
            "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
            "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)] disabled:opacity-60",
          )}
          placeholder={disabled ? "No signal card selected" : "Ask a question about this evidence"}
          aria-label="Evidence question"
        />
        <Button
          type="submit"
          size="lg"
          className="al-gold-gradient self-start rounded-full border-0 px-4 font-semibold text-[var(--al-gold-on)] hover:text-[var(--al-gold-on)] active:scale-[0.985] sm:self-auto"
          disabled={disabled || mutation.isPending || !draft.trim()}
        >
          <Send data-icon="inline-start" className="size-4" aria-hidden />
          Ask
        </Button>
      </form>
    </section>
  );
}
