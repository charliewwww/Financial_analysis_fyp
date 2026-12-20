"use client";

import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  AlertCircle,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquareText,
  Send,
  ShieldCheck,
} from "lucide-react";

import { askSignalEvidence } from "@/lib/api";
import { copyTextToClipboard } from "@/lib/tear-sheet";
import type { SignalChatCitation, SignalChatTurn } from "@/types/api";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/primitives";
import { cn } from "@/lib/utils";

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

function isHkTicker(ticker?: string): boolean {
  return Boolean(ticker?.trim().toUpperCase().endsWith(".HK"));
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
    content: message.content,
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

function buildCitedAnswerDigest(
  message: Pick<LocalMessage, "content" | "citations">,
  ticker?: string,
): string {
  const normalizedTicker = ticker?.trim().toUpperCase();
  const prefix =
    normalizedTicker && normalizedTicker !== "SIGNAL CARD"
      ? `[${normalizedTicker}] `
      : "";
  const body = `${prefix}${message.content.trim()}`;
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
  const blocks = useMemo(() => parseAssistantBlocks(content), [content]);
  if (!blocks.length) {
    return <div className="whitespace-pre-wrap">{stripBoldMarkers(content)}</div>;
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
    <div className="mt-2.5 flex items-center justify-end border-t border-[var(--al-outline)]/55 pt-2">
      <button
        type="button"
        data-testid="chat-copy-answer-btn"
        aria-label="Copy cited answer"
        onClick={handleCopy}
        className={cn(
          "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50",
          copied
            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            : "border-[var(--al-outline)] bg-[var(--al-surface)] text-[var(--al-on-surface-muted)] hover:border-[var(--al-gold)]/45 hover:text-[var(--al-on-surface)]",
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
    </div>
  );
}

function CitationList({ citations }: { citations: SignalChatCitation[] | undefined }) {
  if (!citations?.length) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--al-outline)]/65 pt-2.5">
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

function Limitations({ limitations }: { limitations: string[] | undefined }) {
  if (!limitations?.length) return null;

  return (
    <div
      className="mt-2.5 space-y-1.5 rounded-xl border border-amber-500/25 px-3 py-2"
      style={{ background: "color-mix(in srgb, var(--al-amber-bg) 45%, transparent)" }}
    >
      {limitations.slice(0, 3).map((limitation) => (
        <div key={limitation} className="flex gap-2 text-xs leading-5 text-amber-800 dark:text-amber-200">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>{limitation}</span>
        </div>
      ))}
    </div>
  );
}

export function SignalEvidenceChat({
  cardId,
  ticker,
  title = "Ask this evidence",
  decisionContext,
  suggestedQuestions,
  className,
  compact = false,
  showHeader = true,
}: SignalEvidenceChatProps) {
  const [draftState, setDraftState] = useState<{
    cardId: number | null | undefined;
    value: string;
  }>({ cardId, value: "" });
  const [messageState, setMessageState] = useState<{
    cardId: number | null | undefined;
    items: LocalMessage[];
  }>({ cardId, items: [] });
  const [suggestionOverride, setSuggestionOverride] = useState<{
    cardId: number | null | undefined;
    base: string[];
    items: string[];
  } | null>(null);
  const disabled = cardId == null;

  const baseSuggestions = useMemo(() => {
    if (suggestedQuestions !== undefined) {
      return suggestedQuestions;
    }
    return isHkTicker(ticker) ? HKEX_DEFAULT_SUGGESTIONS : US_DEFAULT_SUGGESTIONS;
  }, [suggestedQuestions, ticker]);

  const draft = draftState.cardId === cardId ? draftState.value : "";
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
    mutationFn: async ({ question, history }: { question: string; history: SignalChatTurn[] }) => {
      if (cardId == null) throw new Error("No signal card selected.");
      return askSignalEvidence(cardId, {
        question,
        history,
        context: decisionContext ?? null,
      });
    },
    onSuccess: (response) => {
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

  const visibleSuggestions = useMemo(
    () => suggestions.filter((item) => item.trim()).slice(0, compact ? 3 : 4),
    [compact, suggestions],
  );

  function ask(question: string) {
    const trimmed = question.trim();
    if (!trimmed || disabled || mutation.isPending) return;
    const history = toHistory(messages);
    setMessageState((current) => ({
      cardId,
      items: [
        ...(current.cardId === cardId ? current.items : []),
        { id: nextId("user"), role: "user", content: trimmed },
      ],
    }));
    setDraftState({ cardId, value: "" });
    mutation.mutate({ question: trimmed, history });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(draft);
  }

  return (
    <section
      className={cn(
        showHeader ? "al-glass relative overflow-hidden p-5" : "relative overflow-hidden p-5",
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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="al-eyebrow">Evidence chat</div>
            <h2 className="mt-1 text-lg">{title}</h2>
            {ticker ? (
              <p className="mt-1 font-mono text-xs font-semibold" style={{ color: "var(--al-gold)" }}>
                {ticker}
              </p>
            ) : null}
          </div>
          <Pill variant={disabled ? "gray" : "gold"} className="normal-case">
            <ShieldCheck className="size-3" aria-hidden />
            Evidence scoped
          </Pill>
        </div>
      ) : null}

      <div
        className={cn(
          "space-y-3 overflow-y-auto rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface)]/75 dark:bg-[var(--al-surface)]/55",
          showHeader && "mt-4",
          compact ? "max-h-[250px] min-h-[126px] p-2.5" : "max-h-[480px] min-h-[220px] p-3.5",
        )}
        role="log"
        aria-live="polite"
        aria-label="Evidence chat messages"
      >
        {messages.length ? (
          messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "max-w-[92%] border px-3.5 py-2.5 text-sm leading-6 transition-colors",
                message.role === "user"
                  ? "ml-auto rounded-2xl rounded-br-sm border-[var(--al-gold)]/35 bg-[var(--al-gold-container)]/60 text-[var(--al-on-surface)] dark:bg-[var(--al-gold-container)]/45"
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
                <CopyAnswerButton message={message} ticker={ticker} />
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
              className="flex size-10 items-center justify-center rounded-xl border border-[var(--al-gold)]/30 bg-[var(--al-gold-container)]/50"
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

      {mutation.isError ? (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-5 text-red-800 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-100"
        >
          {mutation.error instanceof Error ? mutation.error.message : "Evidence chat failed."}
        </div>
      ) : null}

      <div className="mt-3.5 flex flex-wrap gap-1.5">
        {visibleSuggestions.map((question) => (
          <button
            key={question}
            type="button"
            onClick={() => ask(question)}
            disabled={disabled || mutation.isPending}
            className="al-chip-btn active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--al-gold)]/50 disabled:pointer-events-none disabled:opacity-50"
          >
            {question}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={draft}
          onChange={(event) => setDraftState({ cardId, value: event.target.value })}
          disabled={disabled || mutation.isPending}
          className={cn(
            "h-10 min-w-0 flex-1 rounded-xl border border-[var(--al-outline)] bg-[var(--al-surface-elevated)]/90 px-3.5 text-sm",
            "text-[var(--al-on-surface)] placeholder:text-[var(--al-on-surface-muted)]",
            "transition-colors duration-150 focus:border-[var(--al-gold)] focus:outline-none focus:ring-2 focus:ring-[var(--al-gold)]/25 disabled:opacity-60",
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
