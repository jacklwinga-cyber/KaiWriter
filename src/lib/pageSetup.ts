/**
 * Per-document page setup: paper size, orientation, margins, headers and
 * footers, page numbers and the page's look (colour, border, watermark).
 * Stored on the document (and synced) so a document looks and exports the
 * same on every device.
 *
 * Older documents only have `headerText`, `footerText` and `pageNumbers`;
 * those still work (see resolveHeaderFooters), and they're kept up to date
 * when the richer settings are saved, so older app versions show something
 * close.
 */
import { formatDate } from './dateFormat';

export type PageSizeName = 'Letter' | 'A4' | 'Legal' | 'A5' | 'Executive';
export type Orientation = 'Portrait' | 'Landscape';
export type MarginsName = 'Normal' | 'Narrow' | 'Moderate' | 'Wide' | 'Custom';
export type PageNumberPosition = 'none' | 'footer-center' | 'footer-right' | 'header-right';
export type PageNumberFormat = 'decimal' | 'lowerRoman' | 'upperRoman' | 'lowerLetter' | 'upperLetter';

/** Margins in inches. */
export interface Margins { top: number; right: number; bottom: number; left: number }

/** Left, centre and right parts of one header or footer line; may contain {page}, {pages}, {title}, {date}. */
export interface HeaderFooterParts {
  left?: string;
  center?: string;
  right?: string;
  /** A picture (e.g. a logo) above the text. */
  image?: { src: string; height: number; align: 'left' | 'center' | 'right' };
}

export interface HeaderFooterSet {
  header?: HeaderFooterParts;
  footer?: HeaderFooterParts;
}

export interface HeaderFooters {
  /** Every page (or the odd pages when odd and even pages differ). */
  default: HeaderFooterSet;
  /** Page 1, when "Different first page" is on. Empty means no header or footer there. */
  first?: HeaderFooterSet;
  /** Even pages, when "Different odd and even pages" is on. */
  even?: HeaderFooterSet;
}

export interface PageBorder {
  style: 'single' | 'double' | 'dashed' | 'dotted';
  /** Width in points. */
  width: number;
  color: string;
}

export interface Watermark {
  text?: string;
  /** A picture watermark (data URL), washed out. */
  image?: string;
  color?: string;
  /** Diagonal or horizontal text. */
  layout?: 'diagonal' | 'horizontal';
}

/** Newspaper columns: text fills one column, then the next. 'left'/'right' make that column narrow. */
export interface Columns {
  count: 1 | 2 | 3;
  preset?: 'left' | 'right';
  /** Space between columns, in inches (Word's default is 0.5). */
  spacing?: number;
  /** A line between the columns. */
  separator?: boolean;
}

export interface PageSetup {
  pageSize: PageSizeName;
  orientation: Orientation;
  margins: MarginsName;
  /** Used when margins is 'Custom', in inches. */
  customMargins?: Margins;
  /** Legacy header text; supports {page}, {pages}, {title} and {date}. */
  headerText?: string;
  /** Legacy footer text; supports the same tokens as headerText. */
  footerText?: string;
  /** Legacy page number position. */
  pageNumbers: PageNumberPosition;
  /** No header or footer on page 1 (or its own, see headerFooters.first). */
  differentFirstPage?: boolean;
  /** Even pages have their own header and footer. */
  differentOddEven?: boolean;
  /** Headers and footers; when set, the legacy fields above are ignored. */
  headerFooters?: HeaderFooters;
  pageNumberFormat?: PageNumberFormat;
  /** The number of the first page (default 1). */
  pageNumberStart?: number;
  /** Page colour (CSS colour); shown on screen and in PDF, and saved to Word. */
  pageColor?: string;
  pageBorder?: PageBorder;
  watermark?: Watermark;
  /** Number the lines in the margin: counting on through the document, or from 1 on each page. */
  lineNumbers?: 'continuous' | 'page';
  /** Hyphenate words at line ends. */
  hyphenation?: boolean;
  /** Columns for the (first) section. */
  columns?: Columns;
}

export const DEFAULT_PAGE_SETUP: PageSetup = {
  pageSize: 'Letter',
  orientation: 'Portrait',
  margins: 'Normal',
  pageNumbers: 'none',
};

/** Paper sizes in inches (portrait). */
export const PAPER_INCHES: Record<PageSizeName, { width: number; height: number }> = {
  Letter: { width: 8.5, height: 11 },
  A4: { width: 8.27, height: 11.69 },
  Legal: { width: 8.5, height: 14 },
  A5: { width: 5.83, height: 8.27 },
  Executive: { width: 7.25, height: 10.5 },
};

const MARGIN_PRESETS: Record<Exclude<MarginsName, 'Custom'>, Margins> = {
  Normal: { top: 1, right: 1, bottom: 1, left: 1 },
  Narrow: { top: 0.5, right: 0.5, bottom: 0.5, left: 0.5 },
  Moderate: { top: 1, right: 0.75, bottom: 1, left: 0.75 },
  // KaiWriter's Wide has always been 1.5" all round; kept so existing documents don't move.
  Wide: { top: 1.5, right: 1.5, bottom: 1.5, left: 1.5 },
};

const FORMATS: PageNumberFormat[] = ['decimal', 'lowerRoman', 'upperRoman', 'lowerLetter', 'upperLetter'];

function clampMargin(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(4, Math.max(0, n)) : 1;
}

export function normalizePageSetup(setup?: Partial<PageSetup> | null): PageSetup {
  const merged = { ...DEFAULT_PAGE_SETUP, ...(setup ?? {}) };
  if (!(merged.pageSize in PAPER_INCHES)) merged.pageSize = DEFAULT_PAGE_SETUP.pageSize;
  if (merged.margins !== 'Custom' && !(merged.margins in MARGIN_PRESETS)) merged.margins = DEFAULT_PAGE_SETUP.margins;
  if (merged.margins === 'Custom') {
    const m = merged.customMargins;
    if (!m) merged.margins = 'Normal';
    else merged.customMargins = { top: clampMargin(m.top), right: clampMargin(m.right), bottom: clampMargin(m.bottom), left: clampMargin(m.left) };
  }
  if (merged.orientation !== 'Landscape') merged.orientation = 'Portrait';
  if (merged.pageNumberFormat && !FORMATS.includes(merged.pageNumberFormat)) delete merged.pageNumberFormat;
  if (merged.pageNumberStart !== undefined) {
    const n = Math.round(Number(merged.pageNumberStart));
    if (!Number.isFinite(n) || n < 0 || n > 9999) delete merged.pageNumberStart;
    else merged.pageNumberStart = n;
  }
  const hex = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  if (merged.pageColor !== undefined && !hex(merged.pageColor)) delete merged.pageColor;
  if (merged.pageBorder) {
    const b = merged.pageBorder;
    if (!['single', 'double', 'dashed', 'dotted'].includes(b.style)) delete merged.pageBorder;
    else merged.pageBorder = { style: b.style, width: Math.min(6, Math.max(0.25, Number(b.width) || 1)), color: hex(b.color) ? b.color : '#000000' };
  }
  if (merged.watermark) {
    const w = merged.watermark;
    const text = typeof w.text === 'string' ? w.text.slice(0, 40) : undefined;
    const image = typeof w.image === 'string' && w.image.startsWith('data:image/') ? w.image : undefined;
    if (!text?.trim() && !image) delete merged.watermark;
    else merged.watermark = { ...(image ? { image } : { text }), color: hex(w.color) ? w.color : undefined, layout: w.layout === 'horizontal' ? 'horizontal' : 'diagonal' };
  }
  if (merged.lineNumbers !== undefined && merged.lineNumbers !== 'continuous' && merged.lineNumbers !== 'page') delete merged.lineNumbers;
  if (merged.columns) merged.columns = normalizeColumns(merged.columns);
  if (merged.columns === undefined) delete merged.columns;
  if (merged.hyphenation !== undefined) merged.hyphenation = merged.hyphenation === true ? true : undefined;
  return merged;
}

/** Valid columns, or undefined for a single column. */
export function normalizeColumns(c: Partial<Columns> | undefined | null): Columns | undefined {
  if (!c) return undefined;
  const preset = c.preset === 'left' || c.preset === 'right' ? c.preset : undefined;
  const count = preset ? 2 : c.count === 2 || c.count === 3 ? c.count : 1;
  if (count === 1) return undefined;
  const spacing = Number(c.spacing);
  return {
    count, ...(preset ? { preset } : {}),
    ...(Number.isFinite(spacing) && spacing >= 0 && spacing <= 2 && spacing !== 0.5 ? { spacing } : {}),
    ...(c.separator ? { separator: true } : {}),
  };
}

/** Column widths for a text width (any unit), with the spacing in the same unit. */
export function columnWidths(columns: Columns | undefined, textWidth: number, unitsPerInch: number): { widths: number[]; spacing: number } {
  if (!columns || columns.count === 1) return { widths: [textWidth], spacing: 0 };
  const spacing = (columns.spacing ?? 0.5) * unitsPerInch;
  const free = Math.max(0, textWidth - spacing * (columns.count - 1));
  if (columns.preset) {
    // Word's Left/Right presets: the narrow column is a bit under a third of the text.
    const narrow = free * 0.305;
    return { widths: columns.preset === 'left' ? [narrow, free - narrow] : [free - narrow, narrow], spacing };
  }
  return { widths: Array.from({ length: columns.count }, () => free / columns.count), spacing };
}

/** Margins in inches (orientation doesn't change them: top stays top). */
export function pageMargins(setup: PageSetup): Margins {
  if (setup.margins === 'Custom' && setup.customMargins) return setup.customMargins;
  return MARGIN_PRESETS[setup.margins as Exclude<MarginsName, 'Custom'>] ?? MARGIN_PRESETS.Normal;
}

export interface PageBox extends Margins {
  width: number;
  height: number;
  /** The top margin; kept for code that uses one margin. */
  margin: number;
  /** Distance of the header from the top edge, and of the footer from the bottom edge. */
  headerDistance: number;
  footerDistance: number;
}

/** Height of a header or footer in inches: a line of text (12 px) and its picture. */
function partsHeight(parts?: HeaderFooterParts): number {
  if (!parts) return 0;
  const text = parts.left?.trim() || parts.center?.trim() || parts.right?.trim() ? 16 : 0;
  const image = parts.image ? parts.image.height + 4 : 0;
  return (text + image) / 96;
}

function scaled(setup: PageSetup, unit: number): PageBox {
  const paper = PAPER_INCHES[setup.pageSize] ?? PAPER_INCHES.Letter;
  const landscape = setup.orientation === 'Landscape';
  const m = pageMargins(setup);
  // Headers sit half an inch from the edge (or half the margin); like Word, a header or
  // footer too tall for its margin pushes the text down (or up) instead of overlapping it.
  const headerDistance = Math.min(0.5, m.top / 2);
  const footerDistance = Math.min(0.5, m.bottom / 2);
  const all = resolveHeaderFooters(setup);
  const sets = [all.default, all.first, all.even].filter(Boolean) as HeaderFooterSet[];
  const headerHeight = Math.max(0, ...sets.map((set) => partsHeight(set.header)));
  const footerHeight = Math.max(0, ...sets.map((set) => partsHeight(set.footer)));
  const top = Math.max(m.top, headerHeight ? headerDistance + headerHeight + 0.08 : 0);
  const bottom = Math.max(m.bottom, footerHeight ? footerDistance + footerHeight + 0.08 : 0);
  return {
    width: (landscape ? paper.height : paper.width) * unit,
    height: (landscape ? paper.width : paper.height) * unit,
    top: top * unit,
    right: m.right * unit,
    bottom: bottom * unit,
    left: m.left * unit,
    margin: top * unit,
    headerDistance: headerDistance * unit,
    footerDistance: footerDistance * unit,
  };
}

/** Page width, height and margins in inches, with orientation applied. */
export function pageInches(setup: PageSetup): PageBox {
  return scaled(setup, 1);
}

/** Same as pageInches, in CSS pixels (96 per inch). */
export function pagePixels(setup: PageSetup): PageBox {
  return scaled(setup, 96);
}

/** Same as pageInches, in PDF points (72 per inch). */
export function pagePoints(setup: PageSetup): PageBox {
  return scaled(setup, 72);
}

// ── Page numbers ────────────────────────────────────────────────────────

function toRoman(n: number): string {
  if (n <= 0) return String(n);
  const table: Array<[number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let out = '';
  for (const [value, letters] of table) while (n >= value) { out += letters; n -= value; }
  return out;
}

/** a, b, … z, aa, bb, … as Word numbers pages. */
function toLetters(n: number): string {
  if (n <= 0) return String(n);
  const letter = String.fromCharCode(97 + ((n - 1) % 26));
  return letter.repeat(Math.floor((n - 1) / 26) + 1);
}

export function formatPageNumber(n: number, format: PageNumberFormat = 'decimal'): string {
  switch (format) {
    case 'lowerRoman': return toRoman(n);
    case 'upperRoman': return toRoman(n).toUpperCase();
    case 'lowerLetter': return toLetters(n);
    case 'upperLetter': return toLetters(n).toUpperCase();
    default: return String(n);
  }
}

/** The number shown on a page (page is the 1-based position in the document). */
export function displayedPageNumber(setup: PageSetup, page: number): number {
  return (setup.pageNumberStart ?? 1) + page - 1;
}

// ── Headers and footers ─────────────────────────────────────────────────

export interface HeaderFooterContext {
  page: number;
  pages: number;
  title: string;
  date?: Date;
  /** The page number as shown (formatted, with the start value applied). */
  pageLabel?: string;
}

/** Replace {page}, {pages}, {title} and {date} in header/footer text. */
export function fillHeaderFooterText(text: string, ctx: HeaderFooterContext): string {
  const date = formatDate(ctx.date ?? new Date());
  return text
    .replace(/\{page\}/gi, ctx.pageLabel ?? String(ctx.page))
    .replace(/\{pages\}/gi, String(ctx.pages))
    .replace(/\{title\}/gi, ctx.title)
    .replace(/\{date\}/gi, date);
}

const PAGE_X_OF_Y = 'Page {page} of {pages}';

/** The headers and footers to use, reading older documents' single header and footer text. */
export function resolveHeaderFooters(setup: PageSetup): HeaderFooters {
  if (setup.headerFooters) return setup.headerFooters;
  const header: HeaderFooterParts = {};
  const footer: HeaderFooterParts = {};
  if (setup.headerText) header.left = setup.headerText;
  if (setup.footerText) footer.left = setup.footerText;
  if (setup.pageNumbers === 'header-right') header.right = PAGE_X_OF_Y;
  if (setup.pageNumbers === 'footer-right') footer.right = PAGE_X_OF_Y;
  if (setup.pageNumbers === 'footer-center') footer.center = PAGE_X_OF_Y;
  return { default: { header, footer }, first: {} };
}

/** Which header/footer set a page uses. */
/** Where a page sits in its section: its page within the section (1 = first) and its page number. */
export interface PagePlace { pageInSection: number; number: number }

export function headerFooterSetFor(setup: PageSetup, page: number, place?: PagePlace): HeaderFooterSet {
  const all = resolveHeaderFooters(setup);
  if (setup.differentFirstPage && (place?.pageInSection ?? page) === 1) return all.first ?? {};
  if (setup.differentOddEven && (place?.number ?? displayedPageNumber(setup, page)) % 2 === 0) return all.even ?? {};
  return all.default;
}

export function hasParts(parts?: HeaderFooterParts): boolean {
  return Boolean(parts && (parts.left?.trim() || parts.center?.trim() || parts.right?.trim() || parts.image));
}

/** A page's header and footer with the fields filled in. */
export function headerFooterForPage(setup: PageSetup, page: number, pages: number, title: string, place?: PagePlace) {
  const set = headerFooterSetFor(setup, page, place);
  const ctx: HeaderFooterContext = { page, pages, title, pageLabel: formatPageNumber(place?.number ?? displayedPageNumber(setup, page), setup.pageNumberFormat) };
  const fill = (parts?: HeaderFooterParts) => (hasParts(parts) ? {
    left: parts?.left ? fillHeaderFooterText(parts.left, ctx) : '',
    center: parts?.center ? fillHeaderFooterText(parts.center, ctx) : '',
    right: parts?.right ? fillHeaderFooterText(parts.right, ctx) : '',
    image: parts?.image,
  } : null);
  return { header: fill(set.header), footer: fill(set.footer) };
}

/** Old-style single texts for older app versions, from the richer settings. */
export function legacyHeaderFooterFields(headerFooters: HeaderFooters): Pick<PageSetup, 'headerText' | 'footerText' | 'pageNumbers'> {
  const join = (p?: HeaderFooterParts) => [p?.left, p?.center, p?.right].map((s) => s?.trim()).filter(Boolean).join('   ') || undefined;
  return { headerText: join(headerFooters.default.header), footerText: join(headerFooters.default.footer), pageNumbers: 'none' };
}

/** Whether headers, footers and page numbers appear on this page. */
export function showsHeaderFooter(setup: PageSetup, page: number): boolean {
  const set = headerFooterSetFor(setup, page);
  return hasParts(set.header) || hasParts(set.footer);
}
