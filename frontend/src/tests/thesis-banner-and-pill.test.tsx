/**
 * Track 156B — 113th Vitest suite covering `ThesisBanner`, `Pill`,
 * `friendlyValidationStatus`, `SectorDot`, `sectorKindFromId`, and
 * static + DOM zero `.al-glass` / zero `backdrop-blur` guards.
 */

import fs from "node:fs";
import path from "node:path";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  Pill,
  friendlyValidationStatus,
  type PillVariant,
} from "@/components/primitives/Pill";
import {
  SectorDot,
  sectorKindFromId,
  type SectorKind,
} from "@/components/primitives/SectorDot";
import { ThesisBanner } from "@/components/primitives/ThesisBanner";

afterEach(() => {
  cleanup();
});

function stripTsxComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:\\])\/\/[^\n]*/gm, "$1");
}

function assertDomHasZeroGlassOrBackdropBlur(container: HTMLElement): void {
  expect(container.querySelector(".al-glass")).toBeNull();
  const elements = [container, ...Array.from(container.querySelectorAll("*"))];
  for (const el of elements) {
    const cls = el.getAttribute("class") ?? "";
    expect(
      cls,
      `Element <${el.tagName.toLowerCase()}> must have zero .al-glass`,
    ).not.toMatch(/\bal-glass\b/);
    expect(
      cls,
      `Element <${el.tagName.toLowerCase()}> must have zero backdrop-blur`,
    ).not.toMatch(/\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i);
  }
}

// ── 1. ThesisBanner ──────────────────────────────────────────────────────────

describe("ThesisBanner", () => {
  it("renders a role='note' section with default Investment thesis label, min-w-0 max-w-full, and break-words text safety", () => {
    render(
      <ThesisBanner>
        CoWoS packaging capacity keeps hyperscaler GPU delivery visibility intact.
      </ThesisBanner>,
    );

    const note = screen.getByRole("note");
    expect(note.tagName).toBe("SECTION");
    expect(note).toHaveClass("al-thesis-banner", "min-w-0", "max-w-full");

    const labelEl = screen.getByText("Investment thesis");
    expect(labelEl).toHaveClass("al-thesis-banner-label", "break-words");

    const textEl = screen.getByText(
      "CoWoS packaging capacity keeps hyperscaler GPU delivery visibility intact.",
    );
    expect(textEl).toHaveClass("al-thesis-banner-text", "break-words");
  });

  it("supports custom label, optional testId, and merged className without dropping base craft classes", () => {
    render(
      <ThesisBanner
        label="Deciding Factor"
        testId="verdict-thesis-banner"
        className="px-4 py-3.5"
      >
        Risk desk requires clean 50-day reclaim before scaling position size.
      </ThesisBanner>,
    );

    const banner = screen.getByTestId("verdict-thesis-banner");
    expect(banner).toHaveAttribute("role", "note");
    expect(banner).toHaveClass(
      "al-thesis-banner",
      "min-w-0",
      "max-w-full",
      "px-4",
      "py-3.5",
    );
    expect(screen.getByText("Deciding Factor")).toBeInTheDocument();
  });

  it("omits data-testid when not passed and renders structured ReactNode children cleanly", () => {
    render(
      <ThesisBanner label="Today's read">
        <p>
          <strong>0700.HK</strong> cloud margins expanded 180bps YoY.
        </p>
      </ThesisBanner>,
    );

    const note = screen.getByRole("note");
    expect(note).not.toHaveAttribute("data-testid");
    expect(screen.getByText("0700.HK").tagName).toBe("STRONG");
    expect(note).toHaveTextContent(
      "0700.HK cloud margins expanded 180bps YoY.",
    );
  });

  it("applies overflow-safe break-words classes to guard long unspaced strings on narrow mobile widths", () => {
    const longToken =
      "https://www.hkexnews.hk/listedco/listconews/sehk/2026/1224/20261224001234567890_0700HK_ANNUAL_FILING.pdf";
    render(
      <ThesisBanner testId="mobile-safe-thesis" label="PrimaryFilingCitationLinkWithoutSpaces">
        {longToken}
      </ThesisBanner>,
    );

    const banner = screen.getByTestId("mobile-safe-thesis");
    expect(banner).toHaveClass("min-w-0", "max-w-full");
    expect(
      screen.getByText("PrimaryFilingCitationLinkWithoutSpaces"),
    ).toHaveClass("break-words");
    expect(screen.getByText(longToken)).toHaveClass("break-words");
  });
});

// ── 2. Pill ──────────────────────────────────────────────────────────────────

describe("Pill", () => {
  it("renders all 5 design-token variants with matching data-variant and al-pill class", () => {
    const variants: PillVariant[] = ["green", "amber", "red", "gray", "gold"];

    render(
      <div>
        {variants.map((variant) => (
          <Pill key={variant} variant={variant} data-testid={`pill-${variant}`}>
            {`status-${variant}`}
          </Pill>
        ))}
      </div>,
    );

    for (const variant of variants) {
      const pill = screen.getByTestId(`pill-${variant}`);
      expect(pill.tagName).toBe("SPAN");
      expect(pill).toHaveAttribute("data-variant", variant);
      expect(pill).toHaveClass("al-pill");
      expect(pill).toHaveTextContent(`status-${variant}`);
    }
  });

  it("defaults variant to gray and merges custom className", () => {
    render(<Pill className="uppercase tracking-wider">neutral</Pill>);

    const pill = screen.getByText("neutral");
    expect(pill).toHaveAttribute("data-variant", "gray");
    expect(pill).toHaveClass("al-pill", "uppercase", "tracking-wider");
  });

  it("forwards native HTML span attributes and click handlers", () => {
    const onClick = vi.fn();
    render(
      <Pill
        variant="gold"
        title="High conviction"
        aria-label="Gold conviction pill"
        data-testid="interactive-pill"
        onClick={onClick}
      >
        5/5
      </Pill>,
    );

    const pill = screen.getByTestId("interactive-pill");
    expect(pill).toHaveAttribute("title", "High conviction");
    expect(pill).toHaveAttribute("aria-label", "Gold conviction pill");
    fireEvent.click(pill);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

// ── 3. friendlyValidationStatus ──────────────────────────────────────────────

describe("friendlyValidationStatus", () => {
  it("maps PASSED (case-insensitively and in compound backend strings) to Verified/green", () => {
    expect(friendlyValidationStatus("PASSED")).toEqual({
      label: "Verified",
      variant: "green",
    });
    expect(friendlyValidationStatus("passed")).toEqual({
      label: "Verified",
      variant: "green",
    });
    expect(friendlyValidationStatus("validation_passed_strict")).toEqual({
      label: "Verified",
      variant: "green",
    });
  });

  it("maps FAILED to Needs Review/amber (soft, never red) and WARNING to Reviewed/amber with FAILED precedence", () => {
    expect(friendlyValidationStatus("FAILED")).toEqual({
      label: "Needs Review",
      variant: "amber",
    });
    expect(friendlyValidationStatus("check_failed")).toEqual({
      label: "Needs Review",
      variant: "amber",
    });
    expect(friendlyValidationStatus("WARNING")).toEqual({
      label: "Reviewed",
      variant: "amber",
    });
    expect(friendlyValidationStatus("warning_minor")).toEqual({
      label: "Reviewed",
      variant: "amber",
    });
    expect(friendlyValidationStatus("FAILED_WITH_WARNING")).toEqual({
      label: "Needs Review",
      variant: "amber",
    });
  });

  it("returns null for empty, null, undefined, or unrecognized status strings", () => {
    expect(friendlyValidationStatus(null)).toBeNull();
    expect(friendlyValidationStatus(undefined)).toBeNull();
    expect(friendlyValidationStatus("")).toBeNull();
    expect(friendlyValidationStatus("   ")).toBeNull();
    expect(friendlyValidationStatus("PENDING")).toBeNull();
    expect(friendlyValidationStatus("SKIPPED")).toBeNull();
  });
});

// ── 4. sectorKindFromId & SectorDot ──────────────────────────────────────────

describe("sectorKindFromId & SectorDot", () => {
  it("preserves exact core sector mappings and normalizes whitespace and mixed casing", () => {
    expect(sectorKindFromId("ai_semiconductors")).toBe("ai");
    expect(sectorKindFromId("space_rockets")).toBe("space");
    expect(sectorKindFromId("optical_communications")).toBe("optical");

    expect(sectorKindFromId("  AI_SEMICONDUCTORS  ")).toBe("ai");
    expect(sectorKindFromId(" Space_Rockets ")).toBe("space");
    expect(sectorKindFromId("\tOptical_Communications\n")).toBe("optical");
  });

  it("maps US and HKEX sector catalog IDs and keyword fallbacks cleanly across ai, space, and optical", () => {
    // US & HKEX AI / Semiconductor / Tech sectors
    expect(sectorKindFromId("us_semiconductors")).toBe("ai");
    expect(sectorKindFromId("us_technology")).toBe("ai");
    expect(sectorKindFromId("hk_tech")).toBe("ai");
    expect(sectorKindFromId("HK_TECH")).toBe("ai");
    expect(sectorKindFromId("Hang Seng TECH")).toBe("ai");
    expect(sectorKindFromId("hkex_hstech")).toBe("ai");
    expect(sectorKindFromId("cn_foundry_chips")).toBe("ai");

    // Space / Aerospace / Satellites
    expect(sectorKindFromId("us_aerospace")).toBe("space");
    expect(sectorKindFromId("leo_satellites")).toBe("space");
    expect(sectorKindFromId("satellite_communications")).toBe("space");

    // Optical / Photonics / Communications / Telecom
    expect(sectorKindFromId("us_communication")).toBe("optical");
    expect(sectorKindFromId("hk_telecom")).toBe("optical");
    expect(sectorKindFromId("fiber_optics")).toBe("optical");
    expect(sectorKindFromId("Silicon Photonics")).toBe("optical");
  });

  it("returns unknown for unmapped sectors, partial-substring false friends, empty inputs, and Object.prototype keys", () => {
    expect(sectorKindFromId("crypto")).toBe("unknown");
    expect(sectorKindFromId("hk_financials")).toBe("unknown");
    expect(sectorKindFromId("hk_property")).toBe("unknown");
    expect(sectorKindFromId("us_energy")).toBe("unknown");
    expect(sectorKindFromId("retail")).toBe("unknown");
    expect(sectorKindFromId("airlines")).toBe("unknown");
    expect(sectorKindFromId("")).toBe("unknown");
    expect(sectorKindFromId("   ")).toBe("unknown");
    expect(sectorKindFromId(null)).toBe("unknown");
    expect(sectorKindFromId(undefined)).toBe("unknown");
    expect(sectorKindFromId("toString")).toBe("unknown");
    expect(sectorKindFromId("constructor")).toBe("unknown");
    expect(sectorKindFromId("__proto__")).toBe("unknown");
  });

  it("renders SectorDot with al-sector-dot, shrink-0, aria-hidden='true', explicit kind precedence, and forwarded props", () => {
    render(
      <div>
        <SectorDot sectorId="hk_tech" data-testid="dot-hk-tech" title="HK Tech" />
        <SectorDot
          kind="optical"
          sectorId="ai_semiconductors"
          data-testid="dot-explicit"
          className="ml-2"
        />
        <SectorDot sectorId="hk_property" data-testid="dot-unknown" />
      </div>,
    );

    const hkDot = screen.getByTestId("dot-hk-tech");
    expect(hkDot).toHaveAttribute("data-sector", "ai");
    expect(hkDot).toHaveAttribute("aria-hidden", "true");
    expect(hkDot).toHaveAttribute("title", "HK Tech");
    expect(hkDot).toHaveClass("al-sector-dot", "shrink-0");

    const explicitDot = screen.getByTestId("dot-explicit");
    expect(explicitDot).toHaveAttribute("data-sector", "optical");
    expect(explicitDot).toHaveClass("al-sector-dot", "shrink-0", "ml-2");

    const unknownDot = screen.getByTestId("dot-unknown");
    expect(unknownDot).toHaveAttribute("data-sector", "unknown");
  });
});

// ── 5. Static & DOM Zero-.al-glass / Zero-backdrop-blur Guards ───────────────

describe("Static and DOM zero .al-glass and zero backdrop-blur guards", () => {
  it("enforces zero .al-glass and zero backdrop-blur tokens in ThesisBanner.tsx, Pill.tsx, and SectorDot.tsx sources", () => {
    const primitiveFiles = [
      "../components/primitives/ThesisBanner.tsx",
      "../components/primitives/Pill.tsx",
      "../components/primitives/SectorDot.tsx",
    ] as const;

    for (const relPath of primitiveFiles) {
      const raw = fs.readFileSync(path.resolve(__dirname, relPath), "utf8");
      const codeOnly = stripTsxComments(raw);

      expect(codeOnly, `${relPath} must have zero .al-glass`).not.toMatch(
        /\bal-glass\b/,
      );
      expect(codeOnly, `${relPath} must have zero backdrop-blur`).not.toMatch(
        /\bbackdrop-blur(?:-[a-z0-9[\]().]+)?(?![a-z0-9_-])/i,
      );
    }

    const thesisBannerCode = stripTsxComments(
      fs.readFileSync(
        path.resolve(__dirname, "../components/primitives/ThesisBanner.tsx"),
        "utf8",
      ),
    );
    expect(thesisBannerCode).toContain("min-w-0 max-w-full");
    expect(thesisBannerCode).toContain("break-words");
    expect(thesisBannerCode).toContain("data-testid={testId}");
  });

  it("renders zero .al-glass and zero backdrop-blur classes anywhere in the DOM across ThesisBanner, Pill, and SectorDot variants", () => {
    const validation = friendlyValidationStatus("PASSED");
    const sectorKinds: SectorKind[] = ["ai", "space", "optical", "unknown"];

    const { container } = render(
      <div>
        <ThesisBanner testId="guard-thesis">
          Institutional thesis banner rendered without glassmorphism.
        </ThesisBanner>
        <ThesisBanner label="Hong Kong Desk">
          0700.HK gaming and advertising resilience supports cash flow.
        </ThesisBanner>
        <Pill variant="green">verified</Pill>
        <Pill variant="amber">needs review</Pill>
        <Pill variant="red">alert</Pill>
        <Pill variant="gray">idle</Pill>
        <Pill variant="gold">conviction 5/5</Pill>
        {validation && <Pill variant={validation.variant}>{validation.label}</Pill>}
        {sectorKinds.map((kind) => (
          <SectorDot key={kind} kind={kind} />
        ))}
        <SectorDot sectorId="hk_tech" />
        <SectorDot sectorId="us_communication" />
      </div>,
    );

    assertDomHasZeroGlassOrBackdropBlur(container);
  });
});
