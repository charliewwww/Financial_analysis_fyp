import type {
  HoldingThesisTag,
  PortfolioCurrency,
} from "@/lib/portfolio-store";

export const PORTFOLIO_CSV_HEADER =
  "ticker,market,currency,shares,avg_cost,stop_price,notes";

export const PORTFOLIO_CSV_HEADER_WITH_THESIS =
  "ticker,market,currency,shares,avg_cost,stop_price,notes,thesis_tag";

export const PORTFOLIO_CSV_TEMPLATE_FILENAME =
  "marketpulse-portfolio-template.csv";

export type PortfolioCsvMarket = "hk" | "us";

export interface PortfolioCsvHoldingInput {
  ticker: string;
  shares: number;
  avgCost: number;
  currency?: PortfolioCurrency;
  market?: PortfolioCsvMarket;
  stopPrice?: number | null;
  thesisTag?: HoldingThesisTag | string | null;
  thesisNote?: string;
  note?: string;
  notes?: string;
  holding?: {
    thesisTag?: HoldingThesisTag | string | null;
    note?: string;
  };
}

export interface ParsedCsvHolding {
  ticker: string;
  market: PortfolioCsvMarket;
  currency: PortfolioCurrency;
  shares: number;
  avgCost: number;
  stopPrice?: number;
  thesisTag?: HoldingThesisTag;
  notes?: string;
}

export interface ParsePortfolioCsvResult {
  holdings: ParsedCsvHolding[];
  skippedCount: number;
  errors: string[];
  idleCashHkd?: number;
  idleCashUsd?: number;
}

export interface NormalizedCsvTicker {
  ticker: string;
  market: PortfolioCsvMarket;
  currency: PortfolioCurrency;
}

const UTF8_BOM = "\uFEFF";

const THESIS_TAG_BY_LOWER: Readonly<Record<string, HoldingThesisTag>> = {
  compounder: "Compounder",
  swing: "Swing",
  dividend: "Dividend",
  turnaround: "Turnaround",
  hedge: "Hedge",
};

/**
 * Case-insensitively normalizes a Buy-Thesis Tag cell into one of the 5
 * supported canonical tags. Unknown or blank values are ignored cleanly.
 */
export function normalizeCsvThesisTag(
  raw: unknown,
): HoldingThesisTag | undefined {
  if (typeof raw !== "string") return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return undefined;
  return THESIS_TAG_BY_LOWER[cleaned];
}

function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

function formatNumberTrimmed(value: number): string {
  const rounded = round2(value);
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) {
    return String(Math.round(rounded));
  }
  return rounded.toFixed(2);
}

function formatPriceCell(value: number): string {
  return round2(value).toFixed(2);
}

/**
 * Escapes a single CSV field strictly according to RFC-4180.
 */
export function escapeCsvField(raw: string | number | null | undefined): string {
  if (raw == null) return "";
  const str = String(raw);
  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\r") ||
    str.includes("\n")
  ) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/**
 * Smart cross-border ticker normalization for Futu/Moomoo, IBKR, Excel, and
 * MarketPulse CSV inputs.
 *
 * Examples:
 * - `700`, `00700`, `0700`, `HK.00700`, `HKEX:700` -> `0700.HK` (hk / HKD)
 * - `9988`, `01299`, `12345` -> `9988.HK`, `1299.HK`, `12345.HK` (hk / HKD)
 * - `NVDA`, `NASDAQ:MSFT`, `US.AAPL`, `NYSE:BRK.B` -> `NVDA`, `MSFT`, `AAPL`, `BRK.B` (us / USD)
 */
export function normalizeCsvTicker(
  raw: string,
  marketHint?: string,
  currencyHint?: string,
): NormalizedCsvTicker | null {
  const cleaned = raw.replace(/^\uFEFF/, "").trim().toUpperCase();
  if (!cleaned) return null;

  // Reject multi-word summary rows like "Total Portfolio"
  if (/\s/.test(cleaned)) {
    const compact = cleaned.replace(/\s+/g, "");
    // Allow accidental whitespace around exchange separator or suffix, e.g. "HKEX: 700" or "0700 .HK"
    if (
      !/^(?:HKEX|SEHK|HKG|HK|NASDAQ|NYSE|AMEX|ARCA|BATS|US)[:.]/.test(
        compact,
      ) &&
      !/^\d{1,5}\.HKG?$/.test(compact)
    ) {
      return null;
    }
  }

  let sym = cleaned.replace(/\s+/g, "");
  let forcedHk = false;
  let forcedUs = false;

  const hintMarket = (marketHint ?? "").trim().toLowerCase();
  const hintCurrency = (currencyHint ?? "").trim().toUpperCase();
  if (
    hintMarket === "hk" ||
    hintMarket === "hkex" ||
    hintMarket === "sehk" ||
    hintMarket === "hong kong" ||
    hintCurrency === "HKD"
  ) {
    forcedHk = true;
  } else if (
    hintMarket === "us" ||
    hintMarket === "nasdaq" ||
    hintMarket === "nyse" ||
    hintMarket === "amex" ||
    hintCurrency === "USD"
  ) {
    forcedUs = true;
  }

  // Strip known Hong Kong exchange prefixes (e.g. HK.00700, HKEX:700, SEHK:00700, HK:0700)
  const hkPrefixMatch = sym.match(/^(?:HKEX|SEHK|HKG|HK)[:.](.+)$/);
  if (hkPrefixMatch) {
    sym = hkPrefixMatch[1];
    forcedHk = true;
    forcedUs = false;
  }

  // Strip known US exchange prefixes (e.g. NASDAQ:MSFT, US.AAPL, NYSE:BRK.B, US:NVDA)
  const usPrefixMatch = sym.match(
    /^(?:NASDAQ|NYSE|AMEX|ARCA|BATS|NMS|NYQ|US)[:.](.+)$/,
  );
  if (usPrefixMatch) {
    sym = usPrefixMatch[1];
    forcedUs = true;
    forcedHk = false;
  }

  // Strip trailing .HK / .HKG suffix for canonical numeric padding
  if (sym.endsWith(".HK") || sym.endsWith(".HKG")) {
    sym = sym.replace(/\.HKG?$/, "");
    forcedHk = true;
    forcedUs = false;
  }

  // Numeric 1-5 digit Hong Kong stock codes (including 00700 -> 0700.HK, 12345 -> 12345.HK)
  if (/^\d{1,5}$/.test(sym)) {
    const num = Number.parseInt(sym, 10);
    if (!Number.isFinite(num) || num <= 0 || num > 99999) {
      return null;
    }
    const code = num > 9999 ? String(num) : String(num).padStart(4, "0");
    return {
      ticker: `${code}.HK`,
      market: "hk",
      currency: "HKD",
    };
  }

  // Validate US / alpha ticker (e.g. NVDA, MSFT, BRK.B, BF-B)
  if (!/^[A-Z][A-Z0-9.-]{0,11}$/.test(sym)) {
    return null;
  }

  // Reject common broker footer labels
  if (
    sym === "TOTAL" ||
    sym === "SUBTOTAL" ||
    sym === "SUMMARY" ||
    sym === "CASH"
  ) {
    return null;
  }

  if (forcedHk && !forcedUs) {
    return {
      ticker: sym.endsWith(".HK") ? sym : `${sym}.HK`,
      market: "hk",
      currency: "HKD",
    };
  }

  return {
    ticker: sym,
    market: "us",
    currency: "USD",
  };
}

/**
 * Builds an RFC-4180 compliant, UTF-8 BOM-safe CSV export of portfolio holdings
 * (plus optional idle cash rows when balances are non-zero).
 *
 * Preserves the exact 7-column `PORTFOLIO_CSV_HEADER` when no holdings carry a
 * buy-thesis tag, and appends the optional 8th `thesis_tag` column cleanly
 * whenever any exported holding has a valid buy-thesis tag.
 */
export function buildPortfolioHoldingsCsv(
  holdings: readonly PortfolioCsvHoldingInput[],
  idleCashHkd = 0,
  idleCashUsd = 0,
): string {
  const validHoldings: Array<{
    item: PortfolioCsvHoldingInput;
    thesisTag?: HoldingThesisTag;
  }> = [];

  for (const item of holdings) {
    if (
      !item ||
      typeof item.ticker !== "string" ||
      !Number.isFinite(item.shares) ||
      item.shares <= 0 ||
      !Number.isFinite(item.avgCost) ||
      item.avgCost <= 0
    ) {
      continue;
    }

    const thesisTag = normalizeCsvThesisTag(
      item.thesisTag ?? item.holding?.thesisTag,
    );
    validHoldings.push({ item, thesisTag });
  }

  const includeThesisTagColumn = validHoldings.some(
    (entry) => entry.thesisTag !== undefined,
  );

  const lines: string[] = [
    includeThesisTagColumn
      ? PORTFOLIO_CSV_HEADER_WITH_THESIS
      : PORTFOLIO_CSV_HEADER,
  ];

  for (const { item, thesisTag } of validHoldings) {
    const normalized = normalizeCsvTicker(
      item.ticker,
      item.market,
      item.currency,
    );
    const ticker = normalized
      ? normalized.ticker
      : item.ticker.trim().toUpperCase();
    const isHk =
      item.market === "hk" ||
      item.currency === "HKD" ||
      ticker.endsWith(".HK");
    const market: PortfolioCsvMarket = isHk ? "hk" : "us";
    const currency: PortfolioCurrency = isHk ? "HKD" : "USD";

    const stopPriceCell =
      typeof item.stopPrice === "number" &&
      Number.isFinite(item.stopPrice) &&
      item.stopPrice > 0
        ? formatPriceCell(item.stopPrice)
        : "";

    const noteText = (
      item.notes ??
      item.thesisNote ??
      item.note ??
      item.holding?.note ??
      ""
    )
      .replace(/\s+/g, " ")
      .trim();

    const rowCells = [
      escapeCsvField(ticker),
      escapeCsvField(market),
      escapeCsvField(currency),
      escapeCsvField(formatNumberTrimmed(item.shares)),
      escapeCsvField(formatPriceCell(item.avgCost)),
      escapeCsvField(stopPriceCell),
      escapeCsvField(noteText),
      ...(includeThesisTagColumn ? [escapeCsvField(thesisTag ?? "")] : []),
    ];

    lines.push(rowCells.join(","));
  }

  if (Number.isFinite(idleCashHkd) && idleCashHkd > 0) {
    lines.push(
      [
        "CASH_HKD",
        "hk",
        "HKD",
        escapeCsvField(formatPriceCell(idleCashHkd)),
        "1.00",
        "",
        "Idle HKD cash",
        ...(includeThesisTagColumn ? [""] : []),
      ].join(","),
    );
  }

  if (Number.isFinite(idleCashUsd) && idleCashUsd > 0) {
    lines.push(
      [
        "CASH_USD",
        "us",
        "USD",
        escapeCsvField(formatPriceCell(idleCashUsd)),
        "1.00",
        "",
        "Idle USD cash",
        ...(includeThesisTagColumn ? [""] : []),
      ].join(","),
    );
  }

  return `${UTF8_BOM}${lines.join("\r\n")}`;
}

export const buildPortfolioCsv = buildPortfolioHoldingsCsv;

const SAMPLE_PORTFOLIO_CSV_TEMPLATE_ROWS: readonly PortfolioCsvHoldingInput[] = [
  {
    ticker: "0700.HK",
    market: "hk",
    currency: "HKD",
    shares: 200,
    avgCost: 352.0,
    stopPrice: 318.0,
    thesisTag: "Compounder",
    notes: "Core HKEX cash-flow & gaming moat (2 board lots)",
  },
  {
    ticker: "1299.HK",
    market: "hk",
    currency: "HKD",
    shares: 1000,
    avgCost: 68.5,
    stopPrice: 62.0,
    thesisTag: "Dividend",
    notes: "Defensive HK/Asia insurance anchor (5 board lots)",
  },
  {
    ticker: "NVDA",
    market: "us",
    currency: "USD",
    shares: 15,
    avgCost: 136.5,
    stopPrice: 124.0,
    thesisTag: "Swing",
    notes: "AI compute leader & datacenter capex momentum",
  },
  {
    ticker: "MSFT",
    market: "us",
    currency: "USD",
    shares: 10,
    avgCost: 438.0,
    stopPrice: 410.0,
    thesisTag: "Compounder",
    notes: "Enterprise cloud & Copilot margin compounder",
  },
];

/**
 * Builds a ready-to-fill RFC-4180 UTF-8 BOM CSV template featuring authentic
 * HKEX board lots (`0700.HK`, `1299.HK`) and US holdings (`NVDA`, `MSFT`) with
 * stops, buy-thesis tags, and anti-panic notes.
 */
export function buildSamplePortfolioCsvTemplate(): string {
  return buildPortfolioHoldingsCsv(SAMPLE_PORTFOLIO_CSV_TEMPLATE_ROWS);
}

/**
 * Triggers a 1-click browser download of the ready-to-fill HKEX + US CSV
 * template (`marketpulse-portfolio-template.csv`). Returns `true` when the
 * browser download was initiated cleanly, or `false` in non-browser/SSR contexts.
 */
export function downloadSamplePortfolioCsvTemplate(): boolean {
  const csv = buildSamplePortfolioCsvTemplate();
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", PORTFOLIO_CSV_TEMPLATE_FILENAME);
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
    return true;
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Triggers a clean browser `.csv` download (`marketpulse-portfolio-YYYY-MM-DD.csv`).
 * Returns the generated RFC-4180 CSV content.
 */
export function downloadPortfolioHoldingsCsv(
  holdings: readonly PortfolioCsvHoldingInput[],
  idleCashHkd = 0,
  idleCashUsd = 0,
  now?: Date,
): string {
  const csv = buildPortfolioHoldingsCsv(holdings, idleCashHkd, idleCashUsd);
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return csv;
  }

  const dateStamp = (now ?? new Date()).toISOString().slice(0, 10);
  const filename = `marketpulse-portfolio-${dateStamp}.csv`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(url);
    }
  }

  return csv;
}

// ── Tolerant RFC-4180 CSV / TSV Parser ───────────────────────────────────────

function detectDelimiter(text: string): "," | "\t" {
  const firstNonEmptyLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstNonEmptyLine) return ",";

  // Count tabs vs commas outside double quotes on the first non-empty line
  let inQuotes = false;
  let tabs = 0;
  let commas = 0;
  for (let i = 0; i < firstNonEmptyLine.length; i += 1) {
    const ch = firstNonEmptyLine[i];
    if (ch === '"') {
      if (inQuotes && firstNonEmptyLine[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === "\t") tabs += 1;
      else if (ch === ",") commas += 1;
    }
  }

  return tabs > 0 && tabs >= commas ? "\t" : ",";
}

function parseDelimitedRows(text: string, delimiter: "," | "\t"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.trim() === "") {
      field = "";
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field.trim());
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    rows.push(row);
  }

  return rows;
}

function normalizeHeaderKey(cell: string): string {
  return cell
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
}

const TICKER_HEADER_PRIORITY: readonly string[] = [
  "ticker",
  "symbol",
  "stock code",
  "code",
  "代號",
  "代号",
  "股票代碼",
  "股票代码",
  "代碼",
  "代码",
  "stock",
];

const SHARES_HEADER_PRIORITY: readonly string[] = [
  "shares",
  "quantity",
  "qty",
  "position",
  "持股",
  "持倉",
  "持仓",
  "數量",
  "数量",
];

const AVG_COST_HEADER_PRIORITY: readonly string[] = [
  "avg cost",
  "average cost",
  "cost basis",
  "cost",
  "成本",
  "成本價",
  "成本价",
  "avg price",
  "average price",
  "price",
];

const STOP_HEADER_PRIORITY: readonly string[] = [
  "stop price",
  "stop loss",
  "stop",
  "止損",
  "止损",
  "invalidation",
];

const NOTES_HEADER_PRIORITY: readonly string[] = [
  "notes",
  "note",
  "thesis note",
  "thesis notes",
  "rationale",
  "reason",
  "memo",
  "remark",
  "remarks",
  "備註",
  "备注",
];

const NOTES_THESIS_FALLBACK_PRIORITY: readonly string[] = [
  "buy thesis",
  "thesis",
  "投資邏輯",
  "投资逻辑",
];

const THESIS_TAG_HEADER_PRIORITY: readonly string[] = [
  "thesis tag",
  "tag",
  "strategy",
  "thesis",
  "buy thesis",
  "投資邏輯",
  "投资逻辑",
  "標籤",
  "标签",
];

const MARKET_HEADER_PRIORITY: readonly string[] = [
  "market",
  "exchange",
  "市場",
  "市场",
];

const CURRENCY_HEADER_PRIORITY: readonly string[] = [
  "currency",
  "ccy",
  "幣種",
  "币种",
];

function findHeaderColumn(
  normalizedCells: readonly string[],
  priorityAliases: readonly string[],
  excludeIdx = -1,
): number {
  for (const alias of priorityAliases) {
    const idx = normalizedCells.findIndex(
      (cell, cellIdx) => cell === alias && cellIdx !== excludeIdx,
    );
    if (idx >= 0) return idx;
  }
  return -1;
}

interface ColumnMap {
  ticker: number;
  shares: number;
  avgCost: number;
  stop: number;
  notes: number;
  thesisTag: number;
  market: number;
  currency: number;
  hasHeader: boolean;
}

function resolveColumns(firstRow: readonly string[]): ColumnMap {
  const normalized = firstRow.map(normalizeHeaderKey);
  const ticker = findHeaderColumn(normalized, TICKER_HEADER_PRIORITY);
  const shares = findHeaderColumn(normalized, SHARES_HEADER_PRIORITY);
  const avgCost = findHeaderColumn(normalized, AVG_COST_HEADER_PRIORITY);
  const stop = findHeaderColumn(normalized, STOP_HEADER_PRIORITY);
  const thesisTag = findHeaderColumn(normalized, THESIS_TAG_HEADER_PRIORITY);
  let notes = findHeaderColumn(normalized, NOTES_HEADER_PRIORITY, thesisTag);
  if (notes < 0) {
    notes = findHeaderColumn(
      normalized,
      NOTES_THESIS_FALLBACK_PRIORITY,
      thesisTag,
    );
  }
  const market = findHeaderColumn(normalized, MARKET_HEADER_PRIORITY);
  const currency = findHeaderColumn(normalized, CURRENCY_HEADER_PRIORITY);

  const matchedCoreCount =
    (ticker >= 0 ? 1 : 0) + (shares >= 0 ? 1 : 0) + (avgCost >= 0 ? 1 : 0);

  if (matchedCoreCount >= 2) {
    return {
      ticker,
      shares,
      avgCost,
      stop,
      notes,
      thesisTag,
      market,
      currency,
      hasHeader: true,
    };
  }

  // Headerless quick-paste support:
  // 1) MarketPulse 7/8-col layout: ticker, market, currency, shares, avg_cost, stop_price, notes[, thesis_tag]
  const col1 = (firstRow[1] ?? "").trim().toLowerCase();
  const col2 = (firstRow[2] ?? "").trim().toUpperCase();
  if (
    firstRow.length >= 5 &&
    (col1 === "hk" || col1 === "us") &&
    (col2 === "HKD" || col2 === "USD")
  ) {
    return {
      ticker: 0,
      market: 1,
      currency: 2,
      shares: 3,
      avgCost: 4,
      stop: 5,
      notes: 6,
      thesisTag: 7,
      hasHeader: false,
    };
  }

  // 2) Compact quick-paste layout: ticker, shares, avg_cost[, stop_price[, notes[, thesis_tag]]]
  return {
    ticker: 0,
    shares: 1,
    avgCost: 2,
    stop: 3,
    notes: 4,
    thesisTag: 5,
    market: -1,
    currency: -1,
    hasHeader: false,
  };
}

/**
 * Strips `$`, `HK$`, `US$`, `HKD`, `USD`, commas, spaces, and `sh` suffixes
 * before parsing a finite number.
 */
function parseNumericCell(raw: string | undefined): number | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "-" || trimmed === "—" || trimmed === "N/A") {
    return null;
  }

  const cleaned = trimmed
    .replace(/^(?:HK|US|CN|SG|AU|CA)?\s*[$¥€£]/i, "")
    .replace(/^(?:HKD|USD|RMB|CNY)\s*/i, "")
    .replace(/\s*(?:HKD|USD|shares?|sh)\.?$/i, "")
    .replaceAll(",", "")
    .replace(/\s+/g, "");

  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Tolerant CSV / TSV parser supporting Futu/Moomoo, IBKR, Excel, MarketPulse
 * exports, and headerless quick-paste rows.
 */
export function parsePortfolioHoldingsCsv(
  rawText: string,
): ParsePortfolioCsvResult {
  if (typeof rawText !== "string") {
    return { holdings: [], skippedCount: 0, errors: [] };
  }

  const stripped = rawText.replace(/^\uFEFF/, "");
  if (!stripped.trim()) {
    return { holdings: [], skippedCount: 0, errors: [] };
  }

  const delimiter = detectDelimiter(stripped);
  const allRows = parseDelimitedRows(stripped, delimiter);

  const nonEmptyIndexed: Array<{ lineNum: number; cells: string[] }> = [];
  for (let i = 0; i < allRows.length; i += 1) {
    const cells = allRows[i];
    if (cells.every((cell) => cell.trim() === "")) continue;
    nonEmptyIndexed.push({ lineNum: i + 1, cells });
  }

  if (nonEmptyIndexed.length === 0) {
    return { holdings: [], skippedCount: 0, errors: [] };
  }

  const columns = resolveColumns(nonEmptyIndexed[0].cells);
  const startIdx = columns.hasHeader ? 1 : 0;

  const byTicker = new Map<string, ParsedCsvHolding>();
  const errors: string[] = [];
  let skippedCount = 0;
  let idleCashHkd: number | undefined;
  let idleCashUsd: number | undefined;

  if (columns.hasHeader && (columns.ticker < 0 || columns.shares < 0 || columns.avgCost < 0)) {
    const missing: string[] = [];
    if (columns.ticker < 0) missing.push("ticker");
    if (columns.shares < 0) missing.push("shares");
    if (columns.avgCost < 0) missing.push("avg_cost");
    return {
      holdings: [],
      skippedCount: Math.max(0, nonEmptyIndexed.length - 1),
      errors: [`Missing required CSV column(s): ${missing.join(", ")}.`],
    };
  }

  for (let idx = startIdx; idx < nonEmptyIndexed.length; idx += 1) {
    const { lineNum, cells } = nonEmptyIndexed[idx];
    const rawTicker = (cells[columns.ticker] ?? "").trim();
    const rawShares = cells[columns.shares];
    const rawAvgCost = cells[columns.avgCost];
    const rawStop = columns.stop >= 0 ? cells[columns.stop] : undefined;
    const rawNotes = columns.notes >= 0 ? cells[columns.notes] : undefined;
    const rawThesisTag =
      columns.thesisTag >= 0 ? cells[columns.thesisTag] : undefined;
    const rawMarket = columns.market >= 0 ? cells[columns.market] : undefined;
    const rawCurrency =
      columns.currency >= 0 ? cells[columns.currency] : undefined;

    // Recognize MarketPulse idle-cash export rows cleanly without polluting holdings
    const upperTicker = rawTicker.toUpperCase();
    if (upperTicker === "CASH_HKD" || upperTicker === "HKD_CASH") {
      const cashVal = parseNumericCell(rawShares);
      if (cashVal != null && cashVal >= 0) {
        idleCashHkd = round2(cashVal);
      }
      continue;
    }
    if (upperTicker === "CASH_USD" || upperTicker === "USD_CASH") {
      const cashVal = parseNumericCell(rawShares);
      if (cashVal != null && cashVal >= 0) {
        idleCashUsd = round2(cashVal);
      }
      continue;
    }

    const normalized = normalizeCsvTicker(rawTicker, rawMarket, rawCurrency);
    if (!normalized) {
      skippedCount += 1;
      errors.push(`Row ${lineNum}: unrecognized ticker "${rawTicker || "(blank)"}".`);
      continue;
    }

    const shares = parseNumericCell(rawShares);
    if (shares == null || shares <= 0) {
      skippedCount += 1;
      errors.push(
        `Row ${lineNum} (${normalized.ticker}): invalid shares "${rawShares ?? ""}".`,
      );
      continue;
    }

    const avgCost = parseNumericCell(rawAvgCost);
    if (avgCost == null || avgCost <= 0) {
      skippedCount += 1;
      errors.push(
        `Row ${lineNum} (${normalized.ticker}): invalid avg cost "${rawAvgCost ?? ""}".`,
      );
      continue;
    }

    const parsedStop = parseNumericCell(rawStop);
    const stopPrice =
      parsedStop != null && parsedStop > 0 ? round2(parsedStop) : undefined;

    let thesisTag = normalizeCsvThesisTag(rawThesisTag);

    let cleanedNotes =
      typeof rawNotes === "string"
        ? rawNotes.replace(/\s+/g, " ").trim().slice(0, 160)
        : "";

    // Smart recovery when users put free-form thesis prose in a `buy_thesis` /
    // `thesis` column or swap tag and note columns: never silently drop prose
    // or canonical thesis tags.
    if (!thesisTag && typeof rawThesisTag === "string") {
      const cleanedRawThesisTag = rawThesisTag
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 160);
      if (cleanedRawThesisTag) {
        const swappedTag = normalizeCsvThesisTag(cleanedNotes);
        if (swappedTag) {
          thesisTag = swappedTag;
          cleanedNotes = cleanedRawThesisTag;
        } else if (!cleanedNotes) {
          cleanedNotes = cleanedRawThesisTag;
        }
      }
    }

    const entry: ParsedCsvHolding = {
      ticker: normalized.ticker,
      market: normalized.market,
      currency: normalized.currency,
      shares: round2(shares),
      avgCost: round2(avgCost),
      ...(stopPrice != null ? { stopPrice } : {}),
      ...(thesisTag ? { thesisTag } : {}),
      ...(cleanedNotes ? { notes: cleanedNotes } : {}),
    };

    // Deduplicate identical tickers: latest valid row wins
    byTicker.set(entry.ticker, entry);
  }

  return {
    holdings: Array.from(byTicker.values()),
    skippedCount,
    errors,
    ...(idleCashHkd !== undefined ? { idleCashHkd } : {}),
    ...(idleCashUsd !== undefined ? { idleCashUsd } : {}),
  };
}

export const parsePortfolioCsv = parsePortfolioHoldingsCsv;
