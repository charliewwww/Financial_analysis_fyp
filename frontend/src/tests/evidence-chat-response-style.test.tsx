/**
 * Dedicated Vitest suite (145th) for Track 167C:
 * SignalEvidenceChat 1-Click Briefing Depth / Lens Modifier
 * (`Standard` / `3-Bullet Brief` / `Devil's Advocate`) + pure helper
 * `applyEvidenceChatResponseStyle`.
 */

import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  applyEvidenceChatResponseStyle,
  EVIDENCE_CHAT_RESPONSE_STYLES,
  SignalEvidenceChat,
} from "@/components/SignalEvidenceChat";
import * as api from "@/lib/api";
import * as deskAudio from "@/lib/desk-audio";

vi.mock("@/lib/api", () => ({
  askSignalEvidence: vi.fn(),
}));

const BULLETS_DIRECTIVE =
  "(Format strictly as 3 concise, scannable bullet points with key cited metrics.)";
const DEVILS_ADVOCATE_DIRECTIVE =
  "(Answer as a skeptical devil's advocate: challenge the consensus view and highlight downside & invalidation risks with citations.)";

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>{ui}</QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// ── Pure Helper Unit Tests (7 tests) ─────────────────────────────────────────

describe("applyEvidenceChatResponseStyle & EVIDENCE_CHAT_RESPONSE_STYLES", () => {
  it("exports exact 3 response styles with institutional labels and titles", () => {
    expect(EVIDENCE_CHAT_RESPONSE_STYLES).toEqual([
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
    ]);
  });

  it("returns trimmed question verbatim under standard style and default argument", () => {
    expect(applyEvidenceChatResponseStyle("  What changed?  ")).toBe(
      "What changed?",
    );
    expect(
      applyEvidenceChatResponseStyle(
        "\n  Which claims are verified? \t ",
        "standard",
      ),
    ).toBe("Which claims are verified?");
  });

  it("appends 3-bullet commuter brief directive under bullets style", () => {
    expect(
      applyEvidenceChatResponseStyle("  What changed?  ", "bullets"),
    ).toBe(`What changed? ${BULLETS_DIRECTIVE}`);
  });

  it("appends skeptical bear-challenge directive under devils_advocate style", () => {
    expect(
      applyEvidenceChatResponseStyle(
        "  Is consensus margin outlook durable?  ",
        "devils_advocate",
      ),
    ).toBe(
      `Is consensus margin outlook durable? ${DEVILS_ADVOCATE_DIRECTIVE}`,
    );
  });

  it("is idempotent when applied repeatedly under bullets or devils_advocate", () => {
    const onceBullets = applyEvidenceChatResponseStyle(
      "What changed?",
      "bullets",
    );
    expect(
      applyEvidenceChatResponseStyle(onceBullets, "bullets"),
    ).toBe(onceBullets);
    expect(
      applyEvidenceChatResponseStyle(`  ${onceBullets}  `, "bullets"),
    ).toBe(onceBullets);

    const onceBear = applyEvidenceChatResponseStyle(
      "What would invalidate this?",
      "devils_advocate",
    );
    expect(
      applyEvidenceChatResponseStyle(onceBear, "devils_advocate"),
    ).toBe(onceBear);
    expect(
      applyEvidenceChatResponseStyle(`  ${onceBear}  `, "devils_advocate"),
    ).toBe(onceBear);
  });

  it("returns empty string for empty or whitespace-only inputs across all styles", () => {
    for (const style of ["standard", "bullets", "devils_advocate"] as const) {
      expect(applyEvidenceChatResponseStyle("", style)).toBe("");
      expect(applyEvidenceChatResponseStyle("     ", style)).toBe("");
      expect(applyEvidenceChatResponseStyle(" \n\t  ", style)).toBe("");
    }
  });

  it("preserves CJK characters and HKEX .HK / HK$ notation verbatim across all styles", () => {
    const hkQuery = "0700.HK 騰訊控股 HK$375 支撐位與南向資金流向？";
    expect(applyEvidenceChatResponseStyle(` ${hkQuery} `, "standard")).toBe(
      hkQuery,
    );
    expect(applyEvidenceChatResponseStyle(` ${hkQuery} `, "bullets")).toBe(
      `${hkQuery} ${BULLETS_DIRECTIVE}`,
    );
    expect(
      applyEvidenceChatResponseStyle(` ${hkQuery} `, "devils_advocate"),
    ).toBe(`${hkQuery} ${DEVILS_ADVOCATE_DIRECTIVE}`);
  });
});

// ── SignalEvidenceChat Component Tests (11 tests) ────────────────────────────

describe("SignalEvidenceChat response-style modifier strip", () => {
  it("renders evidence-chat-style-group with Depth: label and Standard active brushed-gold by default", () => {
    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    const group = screen.getByTestId("evidence-chat-style-group");
    expect(group).toHaveAttribute("role", "group");
    expect(group).toHaveAttribute("aria-label", "Response style");
    expect(within(group).getByText("Depth:")).toBeInTheDocument();

    const standardBtn = within(group).getByTestId(
      "evidence-chat-style-standard",
    );
    const bulletsBtn = within(group).getByTestId(
      "evidence-chat-style-bullets",
    );
    const devilBtn = within(group).getByTestId(
      "evidence-chat-style-devils_advocate",
    );

    expect(standardBtn).toHaveTextContent("Standard");
    expect(standardBtn).toHaveAttribute(
      "title",
      "Balanced evidence-grounded institutional answer",
    );
    expect(standardBtn).toHaveAttribute("aria-pressed", "true");
    expect(standardBtn).toHaveAttribute("data-active", "true");
    expect(standardBtn.className).toContain("border-[var(--al-gold)]");
    expect(standardBtn.className).toContain("bg-[#fef9eb]");
    expect(standardBtn.className).toContain("text-[#7c5a00]");
    expect(standardBtn.className).toContain("dark:bg-[#241d0c]");
    expect(standardBtn.className).toContain("dark:text-[#f5d57a]");

    expect(bulletsBtn).toHaveTextContent("3-Bullet Brief");
    expect(bulletsBtn).toHaveAttribute("aria-pressed", "false");
    expect(bulletsBtn).toHaveAttribute("data-active", "false");
    expect(bulletsBtn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(bulletsBtn.className).toContain("text-[var(--al-on-surface-muted)]");

    expect(devilBtn).toHaveTextContent("Devil's Advocate");
    expect(devilBtn).toHaveAttribute("aria-pressed", "false");
    expect(devilBtn).toHaveAttribute("data-active", "false");
    expect(devilBtn.className).toContain("bg-[var(--al-surface-elevated)]");
    expect(devilBtn.className).toContain("text-[var(--al-on-surface-muted)]");
  });

  it("submitting under default Standard style sends exact raw trimmed question to askSignalEvidence", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Gross margins held 74.6% on Blackwell mix.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    const input = screen.getByLabelText("Evidence question");
    fireEvent.change(input, {
      target: { value: "  What drives gross margin durability?  " },
    });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        101,
        expect.objectContaining({
          question: "What drives gross margin durability?",
        }),
      );
    });

    const log = screen.getByRole("log", { name: /evidence chat messages/i });
    expect(
      within(log).getByText("What drives gross margin durability?"),
    ).toBeInTheDocument();
  });

  it("fires playDeskSound('tick') only when switching to a different style and stays silent on redundant click", () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    const standardBtn = screen.getByTestId("evidence-chat-style-standard");
    const bulletsBtn = screen.getByTestId("evidence-chat-style-bullets");

    // Clicking already-active Standard is silent
    fireEvent.click(standardBtn);
    expect(soundSpy).not.toHaveBeenCalled();

    // Switching Standard -> 3-Bullet Brief fires tick once and moves active gold styling
    fireEvent.click(bulletsBtn);
    expect(soundSpy).toHaveBeenCalledTimes(1);
    expect(soundSpy).toHaveBeenCalledWith("tick");
    expect(bulletsBtn).toHaveAttribute("aria-pressed", "true");
    expect(bulletsBtn).toHaveAttribute("data-active", "true");
    expect(bulletsBtn.className).toContain("bg-[#fef9eb]");
    expect(bulletsBtn.className).toContain("dark:bg-[#241d0c]");
    expect(standardBtn).toHaveAttribute("aria-pressed", "false");
    expect(standardBtn).toHaveAttribute("data-active", "false");

    // Clicking already-active 3-Bullet Brief again stays silent
    soundSpy.mockClear();
    fireEvent.click(bulletsBtn);
    expect(soundSpy).not.toHaveBeenCalled();
  });

  it("sends 3-Bullet Brief styled payload to askSignalEvidence while rendering a clean un-suffixed user bubble", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "- Support: HK$374.20\n- Buyback: HK$100B pace\n- Stop: HK$365.00",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithQuery(<SignalEvidenceChat cardId={205} ticker="0700.HK" />);

    fireEvent.click(screen.getByTestId("evidence-chat-style-bullets"));

    const input = screen.getByLabelText("Evidence question");
    fireEvent.change(input, {
      target: { value: "Key HK$ levels for 0700.HK?" },
    });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        205,
        expect.objectContaining({
          question: `Key HK$ levels for 0700.HK? ${BULLETS_DIRECTIVE}`,
        }),
      );
    });

    const log = screen.getByRole("log", { name: /evidence chat messages/i });
    expect(
      within(log).getByText("Key HK$ levels for 0700.HK?"),
    ).toBeInTheDocument();
    expect(log.textContent).not.toContain(BULLETS_DIRECTIVE);
  });

  it("sends Devil's Advocate bear-challenge payload on typed form submit with a clean visible user bubble", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Hyperscaler capex digestion and export limits are primary downside risks.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    fireEvent.click(screen.getByTestId("evidence-chat-style-devils_advocate"));
    expect(soundSpy).toHaveBeenCalledWith("tick");

    const input = screen.getByLabelText("Evidence question");
    fireEvent.change(input, {
      target: { value: "Is Blackwell demand peaking?" },
    });
    fireEvent.submit(input.closest("form")!);

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        101,
        expect.objectContaining({
          question: `Is Blackwell demand peaking? ${DEVILS_ADVOCATE_DIRECTIVE}`,
        }),
      );
    });

    const log = screen.getByRole("log", { name: /evidence chat messages/i });
    expect(
      within(log).getByText("Is Blackwell demand peaking?"),
    ).toBeInTheDocument();
    expect(log.textContent).not.toContain(DEVILS_ADVOCATE_DIRECTIVE);
  });

  it("sends Devil's Advocate bear-challenge payload when clicking a suggested quick-question chip", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "Margin compression could materialize if rack yields slip.",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    fireEvent.click(screen.getByTestId("evidence-chat-style-devils_advocate"));
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        101,
        expect.objectContaining({
          question: `What changed? ${DEVILS_ADVOCATE_DIRECTIVE}`,
        }),
      );
    });

    const log = screen.getByRole("log", { name: /evidence chat messages/i });
    expect(within(log).getByText("What changed?")).toBeInTheDocument();
    expect(log.textContent).not.toContain(DEVILS_ADVOCATE_DIRECTIVE);
  });

  it("works cleanly in compact drawer mode (compact showHeader={false}) with HKEX prompt chips", async () => {
    vi.mocked(api.askSignalEvidence).mockResolvedValueOnce({
      answer: "- Spot HK$388.40\n- Support HK$374.20\n- Invalidation HK$365.00",
      citations: [],
      limitations: [],
      grounded: true,
      suggested_questions: [],
    });

    renderWithQuery(
      <SignalEvidenceChat
        cardId={205}
        ticker="0700.HK"
        compact
        showHeader={false}
      />,
    );

    const styleGroup = screen.getByTestId("evidence-chat-style-group");
    expect(styleGroup).toBeInTheDocument();

    fireEvent.click(
      within(styleGroup).getByTestId("evidence-chat-style-bullets"),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Key HK$ support & invalidation?" }),
    );

    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledWith(
        205,
        expect.objectContaining({
          question: `Key HK$ support & invalidation? ${BULLETS_DIRECTIVE}`,
        }),
      );
    });

    const log = screen.getByRole("log", { name: /evidence chat messages/i });
    expect(
      within(log).getByText("Key HK$ support & invalidation?"),
    ).toBeInTheDocument();
    expect(log.textContent).not.toContain(BULLETS_DIRECTIVE);
  });

  it("persists selected style across follow-up turns while keeping turn history clean", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "- Revenue +22% QoQ\n- GM 74.6%\n- Backlog extends Q4",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: ["What would invalidate this?"],
      })
      .mockResolvedValueOnce({
        answer: "- Yield slip\n- Export curb\n- Capex pause",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    const bulletsBtn = screen.getByTestId("evidence-chat-style-bullets");
    fireEvent.click(bulletsBtn);

    // Turn 1
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    expect(await screen.findByText("Revenue +22% QoQ")).toBeInTheDocument();
    expect(bulletsBtn).toHaveAttribute("aria-pressed", "true");
    expect(bulletsBtn).toHaveAttribute("data-active", "true");

    // Turn 2 follow-up keeps 3-Bullet Brief active and passes clean history
    fireEvent.click(
      screen.getByRole("button", { name: "What would invalidate this?" }),
    );
    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenCalledTimes(2);
    });

    expect(api.askSignalEvidence).toHaveBeenNthCalledWith(
      2,
      101,
      expect.objectContaining({
        question: `What would invalidate this? ${BULLETS_DIRECTIVE}`,
        history: [
          { role: "user", content: "What changed?" },
          {
            role: "assistant",
            content: "- Revenue +22% QoQ\n- GM 74.6%\n- Backlog extends Q4",
          },
        ],
      }),
    );
  });

  it("stays clean and preserves selected style after clicking Clear thread", async () => {
    vi.mocked(api.askSignalEvidence)
      .mockResolvedValueOnce({
        answer: "Primary bear risk is export control tightening.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      })
      .mockResolvedValueOnce({
        answer: "Secondary risk is hyperscaler ASIC substitution.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);

    const devilBtn = screen.getByTestId("evidence-chat-style-devils_advocate");
    fireEvent.click(devilBtn);

    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));
    expect(
      await screen.findByText("Primary bear risk is export control tightening."),
    ).toBeInTheDocument();

    // Clear thread resets messages cleanly while keeping Devil's Advocate selected
    fireEvent.click(screen.getByTestId("chat-clear-btn"));
    expect(
      screen.queryByText("Primary bear risk is export control tightening."),
    ).not.toBeInTheDocument();
    expect(devilBtn).toHaveAttribute("aria-pressed", "true");
    expect(devilBtn).toHaveAttribute("data-active", "true");

    // Next turn post-Clear still uses Devil's Advocate cleanly
    fireEvent.click(
      screen.getByRole("button", { name: "Which claims are verified?" }),
    );
    await waitFor(() => {
      expect(api.askSignalEvidence).toHaveBeenLastCalledWith(
        101,
        expect.objectContaining({
          question: `Which claims are verified? ${DEVILS_ADVOCATE_DIRECTIVE}`,
          history: [],
        }),
      );
    });

    const log = screen.getByRole("log", { name: /evidence chat messages/i });
    expect(
      within(log).getByText("Which claims are verified?"),
    ).toBeInTheDocument();
    expect(log.textContent).not.toContain(DEVILS_ADVOCATE_DIRECTIVE);
  });

  it("disables response-style controls when cardId is null and while a question request is pending", async () => {
    const soundSpy = vi
      .spyOn(deskAudio, "playDeskSound")
      .mockReturnValue(true);

    // 1. No card selected
    const { unmount } = renderWithQuery(<SignalEvidenceChat cardId={null} />);
    for (const id of ["standard", "bullets", "devils_advocate"] as const) {
      expect(
        screen.getByTestId(`evidence-chat-style-${id}`),
      ).toBeDisabled();
    }
    fireEvent.click(screen.getByTestId("evidence-chat-style-bullets"));
    expect(soundSpy).not.toHaveBeenCalled();
    unmount();

    // 2. While mutation is pending
    let resolveReply!: (
      value: Awaited<ReturnType<typeof api.askSignalEvidence>>,
    ) => void;
    const pendingReply = new Promise<
      Awaited<ReturnType<typeof api.askSignalEvidence>>
    >((resolve) => {
      resolveReply = resolve;
    });
    vi.mocked(api.askSignalEvidence).mockReturnValueOnce(pendingReply);

    renderWithQuery(<SignalEvidenceChat cardId={101} ticker="NVDA" />);
    fireEvent.click(screen.getByRole("button", { name: "What changed?" }));

    for (const id of ["standard", "bullets", "devils_advocate"] as const) {
      expect(
        screen.getByTestId(`evidence-chat-style-${id}`),
      ).toBeDisabled();
    }

    await act(async () => {
      resolveReply({
        answer: "Blackwell rack supply expanded.",
        citations: [],
        limitations: [],
        grounded: true,
        suggested_questions: [],
      });
    });

    await waitFor(() => {
      for (const id of ["standard", "bullets", "devils_advocate"] as const) {
        expect(
          screen.getByTestId(`evidence-chat-style-${id}`),
        ).not.toBeDisabled();
      }
    });
  });

  it("enforces print:hidden, mobile-safe wrapping, zero .al-glass, zero backdrop-blur, and zero .al-chip-btn on style pills", () => {
    const { container } = renderWithQuery(
      <SignalEvidenceChat cardId={101} ticker="NVDA" />,
    );

    const group = screen.getByTestId("evidence-chat-style-group");
    expect(group.className).toContain("al-print-hide");
    expect(group.className).toContain("print:hidden");
    expect(group.className).toContain("min-w-0");
    expect(group.className).toContain("max-w-full");
    expect(group.className).toContain("flex-wrap");
    expect(group.className).toContain("items-center");
    expect(group.className).toContain("gap-1.5");

    const styleIds = ["standard", "bullets", "devils_advocate"] as const;
    for (const activeId of styleIds) {
      fireEvent.click(screen.getByTestId(`evidence-chat-style-${activeId}`));
      for (const id of styleIds) {
        const btn = screen.getByTestId(`evidence-chat-style-${id}`);
        expect(btn.className).toContain("min-w-0");
        expect(btn.className).toContain("max-w-full");
        expect(btn.className).toContain("shrink-0");
        expect(btn.className).not.toContain("al-chip-btn");
        expect(btn.textContent).not.toContain("✓");
      }
    }

    expect(container.querySelector(".al-glass")).toBeNull();
    const allNodes = [container, ...Array.from(container.querySelectorAll("*"))];
    for (const node of allNodes) {
      const cls =
        typeof node.className === "string"
          ? node.className
          : node.getAttribute("class") ?? "";
      expect(cls).not.toContain("al-glass");
      expect(cls).not.toContain("backdrop-blur");
    }
  });
});
