/**
 * MarketPulse Cycle 252 — Track 252C (`386th` Vitest Suite, EXACTLY `20` tests):
 * PERMANENT 15th LAYER REPO-WIDE ZERO-DOM-SINKS, ZERO-REVERSE-TABNABBING &
 * ZERO-INSECURE-HTTP SECURITY CI FORTRESS Across ALL `162+` Frontend Files
 * (`>= 29` `src/app/` + `>= 92` `src/components/` + `>= 38` `src/lib/` + `>= 1`
 * `src/types/` + `2` `*.css` stylesheets) + Backend Python Defense-in-Depth.
 *
 *  1. Complete recursive non-test frontend inventory (`>= 29` `src/app/`,
 *     `>= 92` `src/components/`, `>= 38` `src/lib/`, `>= 1` `src/types/`,
 *     `2` `*.css` stylesheets = `>= 162` total files; `>= 50` backend `.py`).
 *  2. LAYER 15A — Zero Dynamic Code Execution Sinks across ALL `>= 160` TS/TSX
 *     files (`eval(`, `new Function(`, string-arg `setTimeout`/`setInterval`).
 *  3. LAYER 15A non-vacuous regex proof (catches unsafe eval/Function/timer
 *     string payloads while passing arrow callbacks & benign identifiers).
 *  4. LAYER 15B — Zero Raw DOM HTML Injection Sinks across ALL `>= 160` TS/TSX
 *     files (`.innerHTML =`, `.outerHTML =`, `document.write(ln)?(`,
 *     `.insertAdjacentHTML(`).
 *  5. LAYER 15B non-vacuous regex proof (catches raw HTML DOM sinks while
 *     passing React JSX & `textContent`).
 *  6. LAYER 15C — Zero Reverse-Tabnabbing across ALL `>= 160` TS/TSX files:
 *     every multiline JSX opening tag AND object-spread prop with
 *     `target="_blank"` MUST include `rel` with BOTH `noopener` & `noreferrer`.
 *  7. LAYER 15C non-vacuous regex proof (catches bare `target="_blank"`,
 *     missing `noopener`, and object spreads lacking `rel` while passing
 *     complete `rel="noopener noreferrer"` anchors).
 *  8. LAYER 15D — Zero Hardcoded Non-Loopback Cleartext `http://<host>`
 *     endpoints across ALL `>= 160` TS/TSX files + `globals.css` + `tokens.css`
 *     (strictly allowing only `localhost`, `127.0.0.1`, `0.0.0.0`,
 *     `www.w3.org`, and `example.*`).
 *  9. LAYER 15D non-vacuous regex proof (catches cleartext prod/CDN/CSS URLs
 *     while allowing loopback, SVG namespace, example, and HTTPS endpoints).
 * 10. LAYER 15E — Zero Client-Side `document.cookie =` Writes across ALL
 *     `>= 160` TS/TSX files (protects HttpOnly auth session invariant) +
 *     non-vacuous proof.
 * 11. LAYER 15F — Zero Wildcard `postMessage(..., "*")` & Zero Unsafe
 *     `window.open` without `noopener` across ALL `>= 160` TS/TSX files +
 *     non-vacuous proof.
 * 12. LAYER 15G — Zero `window.location` / `document.location` Unsanitized
 *     Protocol or External Assignments across ALL `>= 160` TS/TSX files +
 *     non-vacuous proof.
 * 13. LAYER 15H — Zero Unauthorized `dangerouslySetInnerHTML` (strictly ONLY
 *     `app/layout.tsx`'s static anti-FOUC theme bootstrap) & Zero `srcDoc=`
 *     iframe injection across ALL `>= 160` TS/TSX files + non-vacuous proof.
 * 14. LAYER 15I — Zero Hardcoded Secrets / API Key Literals across ALL
 *     `>= 160` frontend files + CSS + ALL backend `app/` Python files +
 *     non-vacuous proof (tokens constructed via concatenation).
 * 15. LAYER 15J — Zero DeepSeek Default Provider / Hardcoded DeepSeek
 *     Production Endpoints across `frontend/src/lib/` & `app/settings/page.tsx`
 *     + backend `app/core/models_catalog.py` & `dossier_service.py`
 *     `DISABLE_DEEPSEEK` zero-DeepSeek guard + non-vacuous proof.
 * 16. Next.js 16 Route Export Discipline across ALL `src/app/** /page.tsx`
 *     (and all `29+` App Router entry files): mandatory `export default` and
 *     ONLY allowed Next.js route symbols (`metadata`, `dynamic`, etc.) +
 *     non-vacuous proof.
 * 17. Unified Permanent Fortress Continuity Check confirming Layers 12, 13,
 *     14, and 15 suites all coexist intact (`4` suites x `20` tests = `80`).
 * 18. Backend Security Defense-in-Depth Cross-Check (`_safe_http_url` in
 *     `signal_extractor.py`, `dossier_service.py`, `dossiers.py`, `users.py` +
 *     SVG-XSS rejection in `logos.py`).
 * 19. Frontend Safe-URL Adoption Cross-Check (`isSafeHttpCitationUrl` across
 *     `CitationDrawer.tsx`, `SignalQuickInspectDrawer.tsx`, `signals/page.tsx`,
 *     `signals/[id]/page.tsx`, `reports/[id]/page.tsx`, `UserMenu.tsx`) +
 *     runtime verification.
 * 20. Privacy & Copy Hygiene Audit across ALL `>= 160` TS/TSX files + CSS +
 *     this 386th suite (`0` local host paths, `0` private personal handles).
 */

import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { isSafeHttpCitationUrl } from "@/components/CitationDrawer";

// ── Paths ────────────────────────────────────────────────────────────────────

const SRC_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(SRC_ROOT, "..", "..");
const APP_ROOT = path.join(SRC_ROOT, "app");
const COMPONENTS_ROOT = path.join(SRC_ROOT, "components");
const LIB_ROOT = path.join(SRC_ROOT, "lib");
const TYPES_ROOT = path.join(SRC_ROOT, "types");
const TESTS_ROOT = path.join(SRC_ROOT, "tests");
const BACKEND_APP_ROOT = path.join(REPO_ROOT, "backend", "app");

const GLOBALS_CSS_PATH = path.join(APP_ROOT, "globals.css");
const TOKENS_CSS_PATH = path.join(SRC_ROOT, "styles", "tokens.css");
const LAYOUT_PAGE_PATH = path.join(APP_ROOT, "layout.tsx");
const SETTINGS_PAGE_PATH = path.join(APP_ROOT, "settings", "page.tsx");
const SIGNALS_PAGE_PATH = path.join(APP_ROOT, "signals", "page.tsx");
const SIGNAL_DETAIL_PAGE_PATH = path.join(
  APP_ROOT,
  "signals",
  "[id]",
  "page.tsx",
);
const REPORT_DETAIL_PAGE_PATH = path.join(
  APP_ROOT,
  "reports",
  "[id]",
  "page.tsx",
);
const CITATION_DRAWER_PATH = path.join(COMPONENTS_ROOT, "CitationDrawer.tsx");
const QUICK_INSPECT_DRAWER_PATH = path.join(
  COMPONENTS_ROOT,
  "SignalQuickInspectDrawer.tsx",
);
const USER_MENU_PATH = path.join(COMPONENTS_ROOT, "UserMenu.tsx");
const API_LIB_PATH = path.join(LIB_ROOT, "api.ts");

const BACKEND_SIGNAL_EXTRACTOR_PATH = path.join(
  BACKEND_APP_ROOT,
  "pipeline",
  "signal_extractor.py",
);
const BACKEND_DOSSIER_SERVICE_PATH = path.join(
  BACKEND_APP_ROOT,
  "services",
  "dossier_service.py",
);
const BACKEND_DOSSIERS_REPO_PATH = path.join(
  BACKEND_APP_ROOT,
  "db",
  "repositories",
  "dossiers.py",
);
const BACKEND_USERS_REPO_PATH = path.join(
  BACKEND_APP_ROOT,
  "db",
  "repositories",
  "users.py",
);
const BACKEND_LOGOS_SERVICE_PATH = path.join(
  BACKEND_APP_ROOT,
  "services",
  "logos.py",
);
const BACKEND_MODELS_CATALOG_PATH = path.join(
  BACKEND_APP_ROOT,
  "core",
  "models_catalog.py",
);

const LAYER_12_SUITE_PATH = path.join(
  TESTS_ROOT,
  "repo-global-12th-layer-zero-any-alpha-ci-fortress.test.tsx",
);
const LAYER_13_SUITE_PATH = path.join(
  TESTS_ROOT,
  "repo-global-13th-layer-zero-rgba-hsla-hex8-ci-fortress.test.tsx",
);
const LAYER_14_SUITE_PATH = path.join(
  TESTS_ROOT,
  "repo-global-14th-layer-zero-unsafe-external-href-ci-fortress.test.tsx",
);
const SELF_SUITE_PATH = path.join(
  TESTS_ROOT,
  "repo-global-15th-layer-zero-dom-sinks-and-insecure-http-ci-fortress.test.tsx",
);

// ── Permanent Layer 15 Security Regexes ──────────────────────────────────────

// Layer 15A: Dynamic code execution sinks
const LAYER_15A_DYNAMIC_EXEC_RE =
  /\beval\s*\(|\bnew\s+Function\s*\(|\bsetTimeout\s*\(\s*["'`]|\bsetInterval\s*\(\s*["'`]/;

// Layer 15B: Raw DOM HTML injection sinks
const LAYER_15B_DOM_HTML_SINK_RE =
  /\.innerHTML\s*=|\.outerHTML\s*=|\bdocument\.write(?:ln)?\s*\(|\.insertAdjacentHTML\s*\(/;

// Layer 15C: Reverse-tabnabbing target="_blank" attributes & object literals
const LAYER_15C_JSX_BLANK_TARGET_RE =
  /\btarget\s*=\s*(?:["']_blank["']|\{\s*["'`]_blank["'`]\s*\})/;
const LAYER_15C_JSX_REL_VALUE_RE =
  /\brel\s*=\s*(?:["']([^"']*)["']|\{\s*["'`]([^"'`]*)["'`]\s*\})/;
const LAYER_15C_OBJECT_BLANK_TARGET_RE =
  /\{[^{}]*\btarget\s*:\s*["'`]_blank["'`][^{}]*\}/g;
const LAYER_15C_OBJECT_REL_VALUE_RE = /\brel\s*:\s*["'`]([^"'`]*)["'`]/;

// Layer 15D: Hardcoded non-loopback cleartext http://<host> endpoints
const LAYER_15D_CLEARTEXT_HTTP_RE =
  /http:\/\/(?!localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org|example\.)[a-z0-9.-]+/i;

// Layer 15E: Client-side cookie mutation (HttpOnly session guard)
const LAYER_15E_DOCUMENT_COOKIE_WRITE_RE = /\bdocument\.cookie\s*=/;

// Layer 15F: Wildcard postMessage & unsafe window.open
const LAYER_15F_WILDCARD_POSTMESSAGE_RE =
  /\.postMessage\s*\([^)]*,\s*["'`]\*["'`]/;
const LAYER_15F_WINDOW_OPEN_GLOBAL_RE = /\bwindow\.open\s*\(([^;]*?)\)/g;

// Layer 15G: Location navigation mutations
const LAYER_15G_LOCATION_MUTATION_RE =
  /\b(?:(?:window|document)\.)?location\s*=(?!=)|\b(?:(?:window|document)\.)?location\.href\s*=(?!=)|\b(?:(?:window|document)\.)?location\.(?:assign|replace)\s*\(/;
const LAYER_15G_SAFE_INTERNAL_REDIRECT_RE =
  /^\s*(?:window|document)\.location\.href\s*=\s*["']\/(?!\/)[a-z0-9/_-]*["']\s*;?\s*$/i;

// Layer 15H: dangerouslySetInnerHTML & iframe srcDoc injection
const LAYER_15H_DANGEROUS_HTML_RE = /\bdangerouslySetInnerHTML\b/;
const LAYER_15H_SRCDOC_RE = /\bsrcdoc\s*=/i;

// Layer 15I: Hardcoded secret / API key literals
const LAYER_15I_HARDCODED_SECRET_RE =
  /\bsk-[a-zA-Z0-9]{20,}|\bAIza[0-9A-Za-z_-]{35}|\bghp_[a-zA-Z0-9]{30,}|\bAKIA[0-9A-Z]{16}/;

// Layer 15J: Hardcoded DeepSeek production endpoints & default provider guards
const LAYER_15J_DEEPSEEK_ENDPOINT_RE =
  /(?:https?:\/\/)?(?:api\.)?deepseek\.com\b/i;
const LAYER_15J_DEEPSEEK_DEFAULT_PROVIDER_RE =
  /\b(?:defaultProvider|llm_provider|default_provider)\s*[:=]\s*["'`]deepseek["'`]|\bprovider\s*:\s*["'`]deepseek["'`]/i;

// Next.js 16 allowed route segment named exports for `page.tsx`
const NEXTJS_ALLOWED_PAGE_EXPORTS = new Set([
  "metadata",
  "generateMetadata",
  "viewport",
  "generateViewport",
  "dynamic",
  "dynamicParams",
  "revalidate",
  "fetchCache",
  "runtime",
  "preferredRegion",
  "maxDuration",
  "generateStaticParams",
]);

// Privacy tokens constructed dynamically so this suite remains 100% clean
const FORBIDDEN_WIN_PATH = ["C:", "Users"].join("\\");
const FORBIDDEN_MAC_PATH = ["", "Users", ""].join("/");
const FORBIDDEN_HOME_PATH = ["", "home", ""].join("/");
const FORBIDDEN_HANDLE = ["pkb", "ccw"].join("");
const DOUBLE_CHECK = ["\u2713", "\u2713"].join("");

// ── Static Scanner Helpers ───────────────────────────────────────────────────

function collectFilesRecursive(dir: string, extPattern: RegExp): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(fullPath, extPattern));
    } else if (entry.isFile() && extPattern.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function stripCommentsPreserveLines(source: string): string {
  return source
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, ""))
    .replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

function scanFilesLineByLine(
  files: readonly string[],
  pattern: RegExp,
  options?: { stripComments?: boolean; baseDir?: string },
): string[] {
  const violations: string[] = [];
  const shouldStrip = options?.stripComments ?? true;
  const baseDir = options?.baseDir ?? SRC_ROOT;

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, "utf8");
    const content = shouldStrip ? stripCommentsPreserveLines(raw) : raw;
    const lines = content.split(/\r?\n/);
    const relPath = path.relative(baseDir, filePath).replace(/\\/g, "/");

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      if (pattern.test(line)) {
        violations.push(`${relPath}:${i + 1}: ${line.trim()}`);
      }
    }
  }
  return violations;
}

interface ExtractedJsxTag {
  tag: string;
  line: number;
}

/**
 * Extracts complete JSX opening tags (`<TagName ...>`) across multiline
 * attributes while respecting nested `{ ... }` expressions and quoted strings
 * (so arrow callbacks like `onClick={(e) => ...}` do not terminate tags early).
 */
function extractJsxOpeningTags(source: string): ExtractedJsxTag[] {
  const tags: ExtractedJsxTag[] = [];
  const len = source.length;
  let i = 0;
  let line = 1;

  while (i < len) {
    const ch = source[i];
    if (ch === "\n") {
      line += 1;
      i += 1;
      continue;
    }

    if (ch === "<" && /[A-Za-z]/.test(source[i + 1] ?? "")) {
      const startIndex = i;
      const startLine = line;
      let j = i + 1;
      let braceDepth = 0;
      let quote: string | null = null;

      while (j < len) {
        const c = source[j];
        if (c === "\n") line += 1;

        if (quote) {
          if (c === "\\" && j + 1 < len) {
            j += 2;
            continue;
          }
          if (c === quote) quote = null;
          j += 1;
          continue;
        }

        if (c === '"' || c === "'" || c === "`") {
          quote = c;
          j += 1;
          continue;
        }
        if (c === "{") {
          braceDepth += 1;
          j += 1;
          continue;
        }
        if (c === "}" && braceDepth > 0) {
          braceDepth -= 1;
          j += 1;
          continue;
        }
        if (c === ">" && braceDepth === 0) {
          tags.push({
            tag: source.slice(startIndex, j + 1),
            line: startLine,
          });
          j += 1;
          break;
        }
        j += 1;
      }
      i = j;
      continue;
    }

    i += 1;
  }

  return tags;
}

interface BlankTargetAuditResult {
  jsxBlankCount: number;
  objectSpreadBlankCount: number;
  violations: string[];
}

function auditReverseTabnabbing(
  source: string,
  fileLabel: string,
): BlankTargetAuditResult {
  const stripped = stripCommentsPreserveLines(source);
  const violations: string[] = [];
  let jsxBlankCount = 0;
  let objectSpreadBlankCount = 0;

  for (const { tag, line } of extractJsxOpeningTags(stripped)) {
    if (!LAYER_15C_JSX_BLANK_TARGET_RE.test(tag)) continue;
    jsxBlankCount += 1;
    const relMatch = LAYER_15C_JSX_REL_VALUE_RE.exec(tag);
    const relValue = relMatch?.[1] ?? relMatch?.[2] ?? "";
    if (!/\bnoopener\b/.test(relValue) || !/\bnoreferrer\b/.test(relValue)) {
      violations.push(
        `${fileLabel}:${line}: target="_blank" missing rel="noopener noreferrer" -> ${tag.replace(/\s+/g, " ")}`,
      );
    }
  }

  LAYER_15C_OBJECT_BLANK_TARGET_RE.lastIndex = 0;
  let objMatch: RegExpExecArray | null =
    LAYER_15C_OBJECT_BLANK_TARGET_RE.exec(stripped);
  while (objMatch !== null) {
    objectSpreadBlankCount += 1;
    const snippet = objMatch[0];
    const relMatch = LAYER_15C_OBJECT_REL_VALUE_RE.exec(snippet);
    const relValue = relMatch?.[1] ?? "";
    if (!/\bnoopener\b/.test(relValue) || !/\bnoreferrer\b/.test(relValue)) {
      const line = stripped.slice(0, objMatch.index).split(/\r?\n/).length;
      violations.push(
        `${fileLabel}:${line}: object target: "_blank" missing rel="noopener noreferrer" -> ${snippet.replace(/\s+/g, " ")}`,
      );
    }
    objMatch = LAYER_15C_OBJECT_BLANK_TARGET_RE.exec(stripped);
  }

  return { jsxBlankCount, objectSpreadBlankCount, violations };
}

function findUnsafeWindowOpenCalls(
  source: string,
  fileLabel: string,
): string[] {
  const stripped = stripCommentsPreserveLines(source);
  const violations: string[] = [];
  LAYER_15F_WINDOW_OPEN_GLOBAL_RE.lastIndex = 0;
  let match: RegExpExecArray | null =
    LAYER_15F_WINDOW_OPEN_GLOBAL_RE.exec(stripped);

  while (match !== null) {
    const args = match[1] ?? "";
    const hasNoopener = /\bnoopener\b/i.test(args);
    if (!hasNoopener) {
      const line = stripped.slice(0, match.index).split(/\r?\n/).length;
      violations.push(
        `${fileLabel}:${line}: unsafe window.open(${args.trim()}) without noopener`,
      );
    }
    match = LAYER_15F_WINDOW_OPEN_GLOBAL_RE.exec(stripped);
  }
  return violations;
}

function findUnsafeLocationMutations(
  source: string,
  fileLabel: string,
): { safeRedirects: string[]; unsafeMutations: string[] } {
  const stripped = stripCommentsPreserveLines(source);
  const lines = stripped.split(/\r?\n/);
  const safeRedirects: string[] = [];
  const unsafeMutations: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    if (!LAYER_15G_LOCATION_MUTATION_RE.test(line)) continue;
    const entry = `${fileLabel}:${i + 1}: ${line.trim()}`;
    if (LAYER_15G_SAFE_INTERNAL_REDIRECT_RE.test(line)) {
      safeRedirects.push(entry);
    } else {
      unsafeMutations.push(entry);
    }
  }
  return { safeRedirects, unsafeMutations };
}

function auditNextJsPageExports(
  source: string,
  fileLabel: string,
): string[] {
  const stripped = stripCommentsPreserveLines(source);
  const violations: string[] = [];

  if (!/\bexport\s+default\b/.test(stripped)) {
    violations.push(`${fileLabel}: missing required 'export default'`);
  }

  const namedDeclRe =
    /^\s*export\s+(?:async\s+)?(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;
  let match: RegExpExecArray | null = namedDeclRe.exec(stripped);
  while (match !== null) {
    const symbol = match[1] ?? "";
    if (!NEXTJS_ALLOWED_PAGE_EXPORTS.has(symbol)) {
      violations.push(
        `${fileLabel}: disallowed Next.js page export '${symbol}'`,
      );
    }
    match = namedDeclRe.exec(stripped);
  }

  const braceRe = /^\s*export\s*\{([^}]*)\}/gm;
  let braceMatch: RegExpExecArray | null = braceRe.exec(stripped);
  while (braceMatch !== null) {
    const names = (braceMatch[1] ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => {
        const parts = item.split(/\s+as\s+/);
        return (parts[1] ?? parts[0] ?? "").trim();
      });
    for (const symbol of names) {
      if (symbol !== "default" && !NEXTJS_ALLOWED_PAGE_EXPORTS.has(symbol)) {
        violations.push(
          `${fileLabel}: disallowed Next.js brace export '${symbol}'`,
        );
      }
    }
    braceMatch = braceRe.exec(stripped);
  }

  return violations;
}

// ═════════════════════════════════════════════════════════════════════════════
// PERMANENT 15TH LAYER REPO-WIDE CI SECURITY FORTRESS (EXACTLY 20 TESTS)
// ═════════════════════════════════════════════════════════════════════════════

describe("Permanent 15th Layer Repo-Wide Zero-DOM-Sinks, Zero-Reverse-Tabnabbing & Zero-Insecure-HTTP CI Fortress (20 tests)", () => {
  const appFiles = collectFilesRecursive(APP_ROOT, /\.(?:ts|tsx)$/);
  const componentFiles = collectFilesRecursive(COMPONENTS_ROOT, /\.(?:ts|tsx)$/);
  const libFiles = collectFilesRecursive(LIB_ROOT, /\.(?:ts|tsx)$/);
  const typeFiles = collectFilesRecursive(TYPES_ROOT, /\.(?:ts|tsx)$/);
  const cssFiles = [GLOBALS_CSS_PATH, TOKENS_CSS_PATH].filter((f) =>
    fs.existsSync(f),
  );
  const allFrontendTsFiles = [
    ...appFiles,
    ...componentFiles,
    ...libFiles,
    ...typeFiles,
  ];
  const allFrontendFilesWithCss = [...allFrontendTsFiles, ...cssFiles];
  const backendPyFiles = collectFilesRecursive(BACKEND_APP_ROOT, /\.py$/);

  // 1
  it("1. verifies complete recursive non-test frontend inventory (>= 29 app, >= 92 components, >= 38 lib, >= 1 types, 2 CSS = >= 162 files) and backend Python inventory", () => {
    expect(appFiles.length).toBeGreaterThanOrEqual(29);
    expect(componentFiles.length).toBeGreaterThanOrEqual(92);
    expect(libFiles.length).toBeGreaterThanOrEqual(38);
    expect(typeFiles.length).toBeGreaterThanOrEqual(1);
    expect(cssFiles).toHaveLength(2);
    expect(allFrontendTsFiles.length).toBeGreaterThanOrEqual(160);
    expect(allFrontendFilesWithCss.length).toBeGreaterThanOrEqual(162);
    expect(backendPyFiles.length).toBeGreaterThanOrEqual(50);

    // Ensure zero test files leak into the production non-test inventory
    for (const filePath of allFrontendFilesWithCss) {
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      expect(rel).not.toMatch(/^tests\//);
    }

    // Verify key security anchors are covered
    expect(appFiles).toContain(LAYOUT_PAGE_PATH);
    expect(appFiles).toContain(SETTINGS_PAGE_PATH);
    expect(appFiles).toContain(SIGNALS_PAGE_PATH);
    expect(appFiles).toContain(SIGNAL_DETAIL_PAGE_PATH);
    expect(appFiles).toContain(REPORT_DETAIL_PAGE_PATH);
    expect(componentFiles).toContain(CITATION_DRAWER_PATH);
    expect(componentFiles).toContain(QUICK_INSPECT_DRAWER_PATH);
    expect(componentFiles).toContain(USER_MENU_PATH);
    expect(libFiles).toContain(API_LIB_PATH);
    expect(cssFiles).toContain(GLOBALS_CSS_PATH);
    expect(cssFiles).toContain(TOKENS_CSS_PATH);
  });

  // 2
  it("2. LAYER 15A: enforces strictly 0 dynamic code execution sinks (eval, new Function, string-arg setTimeout/setInterval) across ALL >= 160 TS/TSX files", () => {
    const strippedViolations = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15A_DYNAMIC_EXEC_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15A_DYNAMIC_EXEC_RE,
      { stripComments: false },
    );
    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 3
  it("3. LAYER 15A non-vacuous regex proof: catches eval(), new Function(), and string-arg timers while allowing arrow callbacks & safe identifiers", () => {
    const disallowed = [
      'eval("1+1")',
      "const x = eval(userInput);",
      'const fn = new Function("return 1");',
      'const sum = new Function("a", "b", "return a + b");',
      'setTimeout("alert(1)", 0);',
      "setTimeout('doStuff()', 50);",
      "setTimeout(`runPayload()`, 10);",
      'setInterval("poll()", 1000);',
      "setInterval('tick()', 500);",
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_15A_DYNAMIC_EXEC_RE.test(sample),
        `Expected Layer 15A regex to catch "${sample}"`,
      ).toBe(true);
    }

    const allowed = [
      "setTimeout(() => setCopied(false), 2000);",
      "window.setTimeout(handleReset, 1500);",
      "setInterval(() => refreshQuotes(), 30000);",
      'const score = evaluate("NVDA");',
      "const helper = new FunctionalCache();",
      "function computeFunctionValue() { return 42; }",
    ];
    for (const sample of allowed) {
      expect(
        LAYER_15A_DYNAMIC_EXEC_RE.test(sample),
        `Expected Layer 15A regex to allow "${sample}"`,
      ).toBe(false);
    }
  });

  // 4
  it("4. LAYER 15B: enforces strictly 0 raw DOM HTML injection sinks (.innerHTML=, .outerHTML=, document.write/writeln, .insertAdjacentHTML) across ALL >= 160 TS/TSX files", () => {
    const strippedViolations = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15B_DOM_HTML_SINK_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15B_DOM_HTML_SINK_RE,
      { stripComments: false },
    );
    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 5
  it("5. LAYER 15B non-vacuous regex proof: catches raw HTML DOM sinks while allowing React JSX and textContent assignments", () => {
    const disallowed = [
      "el.innerHTML = payload;",
      'node.innerHTML = "<b>hi</b>";',
      "container.outerHTML = markup;",
      'document.write("<script>alert(1)</script>");',
      "document.writeln(rowHtml);",
      'box.insertAdjacentHTML("beforeend", html);',
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_15B_DOM_HTML_SINK_RE.test(sample),
        `Expected Layer 15B regex to catch "${sample}"`,
      ).toBe(true);
    }

    const allowed = [
      "el.textContent = payload;",
      'node.innerText = "NVDA";',
      'return <div className="card">{title}</div>;',
      'const div = document.createElement("div");',
      'const htmlLabel = "Plain text summary";',
    ];
    for (const sample of allowed) {
      expect(
        LAYER_15B_DOM_HTML_SINK_RE.test(sample),
        `Expected Layer 15B regex to allow "${sample}"`,
      ).toBe(false);
    }
  });

  // 6
  it('6. LAYER 15C: enforces strictly 0 reverse-tabnabbing leaks (every target="_blank" JSX tag & object spread includes rel="noopener noreferrer") across ALL >= 160 TS/TSX files', () => {
    const violations: string[] = [];
    let totalJsxBlank = 0;
    let totalObjBlank = 0;

    for (const filePath of allFrontendTsFiles) {
      const source = fs.readFileSync(filePath, "utf8");
      const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      const audit = auditReverseTabnabbing(source, relPath);
      totalJsxBlank += audit.jsxBlankCount;
      totalObjBlank += audit.objectSpreadBlankCount;
      violations.push(...audit.violations);
    }

    expect(totalJsxBlank).toBeGreaterThanOrEqual(8);
    expect(totalObjBlank).toBeGreaterThanOrEqual(3);
    expect(violations).toEqual([]);
  });

  // 7
  it('7. LAYER 15C non-vacuous proof: catches target="_blank" missing noopener/noreferrer across single-line, multiline, and object-spread JSX while passing compliant tags', () => {
    const badFixtures = [
      {
        label: "bare-blank.tsx",
        code: `<a href={x} target="_blank">Open</a>`,
      },
      {
        label: "rel-external-only.tsx",
        code: `<a target="_blank" rel="external">Open</a>`,
      },
      {
        label: "multiline-missing-noopener.tsx",
        code: `
          <a
            href={src.url}
            onClick={(e) => e.stopPropagation()}
            target={'_blank'}
            rel="noreferrer"
          >
            Filing
          </a>
        `,
      },
      {
        label: "jsx-expr-blank-nofollow.tsx",
        code: `<Link href={u} target={"_blank"} rel="nofollow">Go</Link>`,
      },
      {
        label: "object-spread-missing-rel.tsx",
        code: `const props = external ? { target: "_blank" } : {};`,
      },
    ];

    for (const fixture of badFixtures) {
      const result = auditReverseTabnabbing(fixture.code, fixture.label);
      expect(
        result.violations.length,
        `Expected Layer 15C scanner to catch ${fixture.label}`,
      ).toBe(1);
    }

    const goodFixture = `
      export function SafeLinks({ url }: { url: string }) {
        const extra = { target: "_blank", rel: "noopener noreferrer" };
        return (
          <div>
            <a
              href={url}
              onClick={(e) => e.stopPropagation()}
              target="_blank"
              rel="noopener noreferrer"
            >
              SEC Filing
            </a>
            <a href={url} target="_self">Internal</a>
            <a href={url} {...extra}>Spread External</a>
          </div>
        );
      }
    `;
    const goodResult = auditReverseTabnabbing(goodFixture, "good-links.tsx");
    expect(goodResult.jsxBlankCount).toBe(1);
    expect(goodResult.objectSpreadBlankCount).toBe(1);
    expect(goodResult.violations).toEqual([]);
  });

  // 8
  it("8. LAYER 15D: enforces strictly 0 hardcoded non-loopback cleartext http://<host> endpoints across ALL >= 160 TS/TSX files + globals.css + tokens.css", () => {
    const strippedViolations = scanFilesLineByLine(
      allFrontendFilesWithCss,
      LAYER_15D_CLEARTEXT_HTTP_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      allFrontendFilesWithCss,
      LAYER_15D_CLEARTEXT_HTTP_RE,
      { stripComments: false },
    );
    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);
  });

  // 9
  it("9. LAYER 15D non-vacuous regex proof: catches cleartext production/third-party http:// URLs while allowing loopback, SVG namespace, example.*, and https:// endpoints", () => {
    const disallowed = [
      'const API = "http://api.prod.io/v1";',
      '<script src="http://evil.tld/script.js" />',
      'const logo = "http://cdn.marketpulse.app/nvda.png";',
      'background: url("http://insecure.assets.net/bg.png");',
      'const feed = "HTTP://API.PARTNER.COM/quote";',
    ];
    for (const sample of disallowed) {
      expect(
        LAYER_15D_CLEARTEXT_HTTP_RE.test(sample),
        `Expected Layer 15D regex to catch "${sample}"`,
      ).toBe(true);
    }

    const allowed = [
      'const DEV = "http://127.0.0.1:8011";',
      'const BASE = "http://localhost:8000";',
      'const BIND = "http://0.0.0.0:8000";',
      '<svg xmlns="http://www.w3.org/2000/svg">',
      'const DOC = "http://example.com/filing";',
      'const SEC = "https://www.sec.gov/Archives/edgar/data/1045810/10k.htm";',
      'const HKEX = "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf";',
    ];
    for (const sample of allowed) {
      expect(
        LAYER_15D_CLEARTEXT_HTTP_RE.test(sample),
        `Expected Layer 15D regex to allow "${sample}"`,
      ).toBe(false);
    }
  });

  // 10
  it("10. LAYER 15E: enforces strictly 0 client-side document.cookie = writes across ALL >= 160 TS/TSX files (HttpOnly auth session guard) + non-vacuous proof", () => {
    const strippedViolations = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15E_DOCUMENT_COOKIE_WRITE_RE,
      { stripComments: true },
    );
    const rawViolations = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15E_DOCUMENT_COOKIE_WRITE_RE,
      { stripComments: false },
    );
    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);

    // Non-vacuous proof
    expect(
      LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test(
        'document.cookie = "mp_session=leaked; path=/";',
      ),
    ).toBe(true);
    expect(
      LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test('document.cookie="theme=dark"'),
    ).toBe(true);
    expect(
      LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test(
        'fetch("/api/v1/auth/logout", { credentials: "include" });',
      ),
    ).toBe(false);
    expect(
      LAYER_15E_DOCUMENT_COOKIE_WRITE_RE.test(
        'const note = "Sessions use backend HttpOnly cookies";',
      ),
    ).toBe(false);
  });

  // 11
  it('11. LAYER 15F: enforces strictly 0 wildcard postMessage(..., "*") and strictly 0 unsafe window.open calls without noopener across ALL >= 160 TS/TSX files + non-vacuous proof', () => {
    const postMsgStripped = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15F_WILDCARD_POSTMESSAGE_RE,
      { stripComments: true },
    );
    const postMsgRaw = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15F_WILDCARD_POSTMESSAGE_RE,
      { stripComments: false },
    );
    expect(postMsgStripped).toEqual([]);
    expect(postMsgRaw).toEqual([]);

    const unsafeWindowOpen: string[] = [];
    for (const filePath of allFrontendTsFiles) {
      const source = fs.readFileSync(filePath, "utf8");
      const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      unsafeWindowOpen.push(...findUnsafeWindowOpenCalls(source, relPath));
    }
    expect(unsafeWindowOpen).toEqual([]);

    // Non-vacuous proof — wildcard postMessage
    expect(
      LAYER_15F_WILDCARD_POSTMESSAGE_RE.test(
        'window.postMessage({ token }, "*");',
      ),
    ).toBe(true);
    expect(
      LAYER_15F_WILDCARD_POSTMESSAGE_RE.test(
        "iframe.contentWindow.postMessage(payload, '*');",
      ),
    ).toBe(true);
    expect(
      LAYER_15F_WILDCARD_POSTMESSAGE_RE.test(
        "parent.postMessage(msg, `*`);",
      ),
    ).toBe(true);
    expect(
      LAYER_15F_WILDCARD_POSTMESSAGE_RE.test(
        "window.postMessage(msg, window.location.origin);",
      ),
    ).toBe(false);

    // Non-vacuous proof — window.open
    expect(
      findUnsafeWindowOpenCalls(
        'window.open(url, "_blank");',
        "bad-open-1.tsx",
      ),
    ).toHaveLength(1);
    expect(
      findUnsafeWindowOpenCalls(
        'window.open("https://www.sec.gov");',
        "bad-open-2.tsx",
      ),
    ).toHaveLength(1);
    expect(
      findUnsafeWindowOpenCalls(
        'window.open("https://www.sec.gov", "_blank", "noopener,noreferrer");',
        "safe-open.tsx",
      ),
    ).toEqual([]);
  });

  // 12
  it("12. LAYER 15G: enforces strictly 0 unsanitized window.location / document.location protocol or external assignments across ALL >= 160 TS/TSX files + non-vacuous proof", () => {
    const safeRedirects: string[] = [];
    const unsafeMutations: string[] = [];

    for (const filePath of allFrontendTsFiles) {
      const source = fs.readFileSync(filePath, "utf8");
      const relPath = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      const result = findUnsafeLocationMutations(source, relPath);
      safeRedirects.push(...result.safeRedirects);
      unsafeMutations.push(...result.unsafeMutations);
    }

    expect(unsafeMutations).toEqual([]);
    // Empirically verify the sole safe static relative redirect in UserMenu.tsx
    expect(safeRedirects.length).toBeGreaterThanOrEqual(1);
    expect(
      safeRedirects.some(
        (entry) =>
          entry.startsWith("components/UserMenu.tsx:") &&
          entry.includes('window.location.href = "/login"'),
      ),
    ).toBe(true);

    // Non-vacuous proof
    const badSamples = [
      'window.location.href = "javascript:alert(1)";',
      'document.location = "data:text/html,<script>alert(1)</script>";',
      "window.location.assign(untrustedRedirectUrl);",
      "location.replace(src.url);",
      'window.location.href = "//evil.tld/phish";',
      'window.location.href = "https://evil.tld/login";',
    ];
    for (const sample of badSamples) {
      const res = findUnsafeLocationMutations(sample, "bad-location.tsx");
      expect(
        res.unsafeMutations.length,
        `Expected Layer 15G scanner to catch "${sample}"`,
      ).toBe(1);
    }

    const safeSamples = [
      'window.location.href = "/login";',
      "const url = new URL(window.location.href);",
      'const raw = new URLSearchParams(window.location.search).get("ticker");',
    ];
    for (const sample of safeSamples) {
      const res = findUnsafeLocationMutations(sample, "safe-location.tsx");
      expect(
        res.unsafeMutations,
        `Expected Layer 15G scanner to allow "${sample}"`,
      ).toEqual([]);
    }
  });

  // 13
  it("13. LAYER 15H: enforces strictly 0 unauthorized dangerouslySetInnerHTML (only static app/layout.tsx theme bootstrap allowed) & 0 srcDoc= iframe injection across ALL >= 160 TS/TSX files + non-vacuous proof", () => {
    const dangerousHits = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15H_DANGEROUS_HTML_RE,
      { stripComments: true },
    );
    expect(dangerousHits).toHaveLength(1);
    expect(dangerousHits[0]).toMatch(/^app\/layout\.tsx:\d+:/);

    const layoutSource = fs.readFileSync(LAYOUT_PAGE_PATH, "utf8");
    const themeScriptMatch =
      /dangerouslySetInnerHTML\s*=\s*\{\{\s*__html:\s*`([\s\S]*?)`\s*,?\s*\}\}/.exec(
        layoutSource,
      );
    expect(themeScriptMatch).not.toBeNull();
    const themePayload = themeScriptMatch?.[1] ?? "";
    expect(themePayload).toContain("marketpulse-theme");
    expect(themePayload).not.toMatch(/\$\{[^}]*\}/);

    const srcDocStripped = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15H_SRCDOC_RE,
      { stripComments: true },
    );
    const srcDocRaw = scanFilesLineByLine(
      allFrontendTsFiles,
      LAYER_15H_SRCDOC_RE,
      { stripComments: false },
    );
    expect(srcDocStripped).toEqual([]);
    expect(srcDocRaw).toEqual([]);

    // Non-vacuous proof
    expect(
      LAYER_15H_DANGEROUS_HTML_RE.test(
        "<div dangerouslySetInnerHTML={{ __html: userHtml }} />",
      ),
    ).toBe(true);
    expect(
      LAYER_15H_SRCDOC_RE.test('<iframe srcDoc="<script>alert(1)</script>" />'),
    ).toBe(true);
    expect(
      LAYER_15H_SRCDOC_RE.test("<iframe srcdoc={untrustedMarkup} />"),
    ).toBe(true);
    expect(
      LAYER_15H_SRCDOC_RE.test(
        '<iframe title="Chart" src="https://example.com/embed" />',
      ),
    ).toBe(false);
  });

  // 14
  it("14. LAYER 15I: enforces strictly 0 hardcoded secrets / API key literals across ALL >= 160 frontend files + CSS + ALL backend app/ Python files + non-vacuous proof", () => {
    const allAuditedSourceFiles = [
      ...allFrontendFilesWithCss,
      ...backendPyFiles,
    ];
    const strippedViolations = scanFilesLineByLine(
      allAuditedSourceFiles,
      LAYER_15I_HARDCODED_SECRET_RE,
      { stripComments: true, baseDir: REPO_ROOT },
    );
    const rawViolations = scanFilesLineByLine(
      allAuditedSourceFiles,
      LAYER_15I_HARDCODED_SECRET_RE,
      { stripComments: false, baseDir: REPO_ROOT },
    );
    expect(strippedViolations).toEqual([]);
    expect(rawViolations).toEqual([]);

    // Non-vacuous proof (tokens constructed via concatenation so secret scanners never false-positive)
    const syntheticSecrets = [
      ["sk", "-", "aBcDeFgHiJkLmNoPqRsTuVwXyZ0123"].join(""),
      ["AI", "za", "SyDaBcDeFgHiJkLmNoPqRsTuVwXyZ01234567"].join(""),
      ["gh", "p_", "0123456789abcdef0123456789abcdef0123"].join(""),
      ["AK", "IA", "IOSFODNN7EXAMPLE"].join(""),
    ];
    for (const token of syntheticSecrets) {
      expect(
        LAYER_15I_HARDCODED_SECRET_RE.test(`const key = "${token}";`),
        "Expected Layer 15I regex to catch synthetic secret token",
      ).toBe(true);
    }

    const benignStrings = [
      "const key = process.env.OPENAI_API_KEY;",
      'api_key = os.environ.get("OPENROUTER_API_KEY")',
      'const prefix = "sk-test";',
      'const model = "qwen3.5:9b";',
    ];
    for (const safe of benignStrings) {
      expect(
        LAYER_15I_HARDCODED_SECRET_RE.test(safe),
        `Expected Layer 15I regex to allow "${safe}"`,
      ).toBe(false);
    }
  });

  // 15
  it("15. LAYER 15J: enforces zero DeepSeek default provider / hardcoded DeepSeek production endpoints across frontend lib/ & settings + backend DISABLE_DEEPSEEK guard", () => {
    const frontendTargets = [...libFiles, SETTINGS_PAGE_PATH];

    const endpointViolations = scanFilesLineByLine(
      frontendTargets,
      LAYER_15J_DEEPSEEK_ENDPOINT_RE,
      { stripComments: true },
    );
    const defaultProviderViolations = scanFilesLineByLine(
      frontendTargets,
      LAYER_15J_DEEPSEEK_DEFAULT_PROVIDER_RE,
      { stripComments: true },
    );
    expect(endpointViolations).toEqual([]);
    expect(defaultProviderViolations).toEqual([]);

    // Frontend Settings & API client surface the Zero-DeepSeek guard cleanly
    const settingsSrc = stripCommentsPreserveLines(
      fs.readFileSync(SETTINGS_PAGE_PATH, "utf8"),
    );
    expect(settingsSrc).toContain("DISABLE_DEEPSEEK=1");
    expect(settingsSrc).toContain('data-testid="settings-zero-deepseek-guard-pill"');
    expect(settingsSrc).toContain("localRuntime.deepseek_disabled === true");

    const apiLibSrc = stripCommentsPreserveLines(
      fs.readFileSync(API_LIB_PATH, "utf8"),
    );
    expect(apiLibSrc).toContain("deepseek_disabled");

    // Backend models_catalog.py & dossier_service.py enforce DISABLE_DEEPSEEK
    const modelsCatalogSrc = fs.readFileSync(
      BACKEND_MODELS_CATALOG_PATH,
      "utf8",
    );
    expect(modelsCatalogSrc).toContain("def _is_deepseek_disabled() -> bool:");
    expect(modelsCatalogSrc).toContain('os.environ.get("DISABLE_DEEPSEEK"');
    expect(modelsCatalogSrc).toContain(
      "def _is_deepseek_model(model_id: str) -> bool:",
    );
    expect(modelsCatalogSrc).toContain(
      "_DEEPSEEK_CURATED: list[tuple[str, str]] = []",
    );
    expect(modelsCatalogSrc).toContain(
      "if _is_deepseek_disabled() and _is_deepseek_model(candidate):",
    );

    const dossierServiceSrc = fs.readFileSync(
      BACKEND_DOSSIER_SERVICE_PATH,
      "utf8",
    );
    expect(dossierServiceSrc).toContain("DISABLE_DEEPSEEK");
    expect(dossierServiceSrc).toContain('if "deepseek" in combined:');

    // Non-vacuous proof
    expect(
      LAYER_15J_DEEPSEEK_ENDPOINT_RE.test(
        'const URL = "https://api.deepseek.com/v1";',
      ),
    ).toBe(true);
    expect(
      LAYER_15J_DEEPSEEK_DEFAULT_PROVIDER_RE.test(
        'const defaultProvider = "deepseek";',
      ),
    ).toBe(true);
    expect(
      LAYER_15J_DEEPSEEK_DEFAULT_PROVIDER_RE.test(
        'const config = { provider: "deepseek" };',
      ),
    ).toBe(true);
    expect(
      LAYER_15J_DEEPSEEK_ENDPOINT_RE.test(
        'const URL = "http://127.0.0.1:11434/v1";',
      ),
    ).toBe(false);
  });

  // 16
  it("16. enforces Next.js 16 route export discipline across ALL src/app/**/page.tsx (and all >= 29 App Router entries): mandatory export default & zero illegal helper exports", () => {
    const pageFiles = appFiles.filter((f) => path.basename(f) === "page.tsx");
    expect(pageFiles.length).toBeGreaterThanOrEqual(24);
    expect(appFiles.length).toBeGreaterThanOrEqual(29);

    const violations: string[] = [];
    for (const pageFile of pageFiles) {
      const source = fs.readFileSync(pageFile, "utf8");
      const relPath = path.relative(SRC_ROOT, pageFile).replace(/\\/g, "/");
      violations.push(...auditNextJsPageExports(source, relPath));
    }
    expect(violations).toEqual([]);

    // Every App Router special file (layout, not-found, error, global-error) also has export default
    for (const appFile of appFiles) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(appFile, "utf8"),
      );
      const relPath = path.relative(SRC_ROOT, appFile).replace(/\\/g, "/");
      expect(
        /\bexport\s+default\b/.test(stripped),
        `${relPath} must contain export default`,
      ).toBe(true);
    }

    // Non-vacuous proof
    expect(
      auditNextJsPageExports(
        `export function illegalHelper() { return 1; }\nexport default function Page() { return null; }`,
        "bad-helper/page.tsx",
      ),
    ).toHaveLength(1);
    expect(
      auditNextJsPageExports(
        `export const metadata = { title: "Missing Default" };`,
        "missing-default/page.tsx",
      ),
    ).toHaveLength(1);
    expect(
      auditNextJsPageExports(
        `export const metadata = { title: "Ok" };\nexport const dynamic = "force-dynamic";\nexport default function Page() { return null; }`,
        "good-route/page.tsx",
      ),
    ).toEqual([]);
  });

  // 17
  it("17. verifies Unified Permanent Fortress continuity across Layers 12, 13, 14, and 15 (4 suites x 20 tests = 80 total fortress tests intact)", () => {
    const fortressSuites = [
      { layer: "12th", filePath: LAYER_12_SUITE_PATH },
      { layer: "13th", filePath: LAYER_13_SUITE_PATH },
      { layer: "14th", filePath: LAYER_14_SUITE_PATH },
      { layer: "15th", filePath: SELF_SUITE_PATH },
    ];

    let totalTests = 0;
    for (const suite of fortressSuites) {
      expect(
        fs.existsSync(suite.filePath),
        `Missing ${suite.layer} layer fortress suite`,
      ).toBe(true);
      const source = fs.readFileSync(suite.filePath, "utf8");
      const itMatches = source.match(/^\s*it\s*\(/gm) ?? [];
      expect(
        itMatches.length,
        `Expected ${suite.layer} layer fortress suite to have exactly 20 tests`,
      ).toBe(20);
      totalTests += itMatches.length;
    }

    expect(totalTests).toBe(80);
  });

  // 18
  it("18. verifies Backend Security Defense-in-Depth (_safe_http_url in signal_extractor.py, dossier_service.py, dossiers.py, users.py + SVG-XSS rejection in logos.py)", () => {
    // 1. signal_extractor.py defines and uses _safe_http_url
    const extractorSrc = fs.readFileSync(BACKEND_SIGNAL_EXTRACTOR_PATH, "utf8");
    expect(extractorSrc).toContain("def _safe_http_url(raw: Any) -> str:");
    expect(extractorSrc).toContain('{"http", "https"}');
    expect(extractorSrc).toContain("urlparse(trimmed)");
    expect(extractorSrc).toContain("_safe_http_url(");

    // 2. dossier_service.py enforces _safe_http_url on citations & article links
    const dossierSvcSrc = fs.readFileSync(BACKEND_DOSSIER_SERVICE_PATH, "utf8");
    expect(dossierSvcSrc).toContain(
      "from app.pipeline.signal_extractor import _safe_http_url",
    );
    expect(dossierSvcSrc).toContain("_safe_http_url(src.url)");
    expect(dossierSvcSrc).toContain("_safe_http_url(art.get(");

    // 3. dossiers.py repository enforces _safe_http_url on stored source payloads
    const dossiersRepoSrc = fs.readFileSync(BACKEND_DOSSIERS_REPO_PATH, "utf8");
    expect(dossiersRepoSrc).toContain(
      "from app.pipeline.signal_extractor import _safe_http_url",
    );
    expect(dossiersRepoSrc).toContain(
      'sanitized_source["url"] = _safe_http_url(item.get("url"))',
    );

    // 4. users.py repository enforces _safe_http_url on avatar/picture URLs
    const usersRepoSrc = fs.readFileSync(BACKEND_USERS_REPO_PATH, "utf8");
    expect(usersRepoSrc).toContain(
      "from app.pipeline.signal_extractor import _safe_http_url",
    );
    expect(usersRepoSrc).toContain("def _sanitize_picture(");
    expect(usersRepoSrc).toContain("cleaned = _safe_http_url(url)");

    // 5. logos.py enforces strict SVG-XSS rejection (_SVG_UNSAFE_RE + _is_safe_svg)
    const logosSrc = fs.readFileSync(BACKEND_LOGOS_SERVICE_PATH, "utf8");
    expect(logosSrc).toContain("_SVG_UNSAFE_RE = re.compile(");
    expect(logosSrc).toContain("script|foreignobject|iframe|embed|object");
    expect(logosSrc).toContain("javascript|vbscript");
    expect(logosSrc).toContain("def _is_safe_svg(data: bytes) -> bool:");
    expect(logosSrc).toContain("_SVG_UNSAFE_RE.search(text) is None");
    expect(logosSrc).toContain(
      'if kind == "image/svg+xml" and not _is_safe_svg(data):',
    );
  });

  // 19
  it("19. verifies Frontend Safe-URL Adoption (isSafeHttpCitationUrl across CitationDrawer, SignalQuickInspectDrawer, signals/page, signals/[id]/page, reports/[id]/page, UserMenu) + runtime checks", () => {
    const safeUrlFiles = [
      {
        label: "components/CitationDrawer.tsx",
        filePath: CITATION_DRAWER_PATH,
        expectedSnippet: "export function isSafeHttpCitationUrl(",
      },
      {
        label: "components/SignalQuickInspectDrawer.tsx",
        filePath: QUICK_INSPECT_DRAWER_PATH,
        expectedSnippet: "isSafeHttpCitationUrl(",
      },
      {
        label: "app/signals/page.tsx",
        filePath: SIGNALS_PAGE_PATH,
        expectedSnippet: "isSafeHttpCitationUrl(",
      },
      {
        label: "app/signals/[id]/page.tsx",
        filePath: SIGNAL_DETAIL_PAGE_PATH,
        expectedSnippet: "isSafeHttpCitationUrl(",
      },
      {
        label: "app/reports/[id]/page.tsx",
        filePath: REPORT_DETAIL_PAGE_PATH,
        expectedSnippet: "isSafeHttpCitationUrl(",
      },
      {
        label: "components/UserMenu.tsx",
        filePath: USER_MENU_PATH,
        expectedSnippet: "isSafeHttpCitationUrl(",
      },
    ];

    for (const target of safeUrlFiles) {
      const stripped = stripCommentsPreserveLines(
        fs.readFileSync(target.filePath, "utf8"),
      );
      expect(
        stripped,
        `${target.label} must enforce isSafeHttpCitationUrl`,
      ).toContain(target.expectedSnippet);
    }

    // Direct runtime defense-in-depth verification
    expect(
      isSafeHttpCitationUrl(
        "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
      ),
    ).toBe(true);
    expect(
      isSafeHttpCitationUrl(
        "https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0700.pdf",
      ),
    ).toBe(true);
    expect(isSafeHttpCitationUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpCitationUrl("JAVASCRIPT:void(0)")).toBe(false);
    expect(
      isSafeHttpCitationUrl("data:text/html,<script>alert(1)</script>"),
    ).toBe(false);
    expect(isSafeHttpCitationUrl("vbscript:msgbox(1)")).toBe(false);
    expect(isSafeHttpCitationUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeHttpCitationUrl("blob:https://example.com/uuid")).toBe(false);
  });

  // 20
  it("20. enforces repo-wide privacy & copy hygiene (0 local host paths, 0 private personal handles) across ALL >= 160 TS/TSX files + CSS + this 386th suite", () => {
    // Non-vacuous positive checks
    expect(`path ${FORBIDDEN_WIN_PATH}\\demo`).toContain(FORBIDDEN_WIN_PATH);
    expect(`path ${FORBIDDEN_MAC_PATH}demo`).toContain(FORBIDDEN_MAC_PATH);
    expect(`path ${FORBIDDEN_HOME_PATH}demo`).toContain(FORBIDDEN_HOME_PATH);
    expect(`handle ${FORBIDDEN_HANDLE}`).toContain(FORBIDDEN_HANDLE);
    expect(`check ${DOUBLE_CHECK}`).toContain(DOUBLE_CHECK);

    const auditedTargets = [...allFrontendFilesWithCss, SELF_SUITE_PATH];
    const privacyViolations: string[] = [];

    for (const filePath of auditedTargets) {
      const content = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(SRC_ROOT, filePath).replace(/\\/g, "/");
      if (content.includes(FORBIDDEN_WIN_PATH)) {
        privacyViolations.push(`${rel}: forbidden Windows user-home path`);
      }
      if (content.includes(FORBIDDEN_MAC_PATH)) {
        privacyViolations.push(`${rel}: forbidden macOS user-home path`);
      }
      if (content.includes(FORBIDDEN_HOME_PATH)) {
        privacyViolations.push(`${rel}: forbidden Linux user-home path`);
      }
      if (content.toLowerCase().includes(FORBIDDEN_HANDLE)) {
        privacyViolations.push(`${rel}: forbidden personal handle`);
      }
    }
    expect(privacyViolations).toEqual([]);

    // This 386th suite itself also contains 0 duplicate checkmarks
    const selfContent = fs.readFileSync(SELF_SUITE_PATH, "utf8");
    expect(selfContent).not.toContain(DOUBLE_CHECK);
  });
});
