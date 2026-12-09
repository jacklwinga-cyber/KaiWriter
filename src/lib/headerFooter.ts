/**
 * Header and footer text, as in Word: up to three parts (left, centre,
 * right; separated by tabs, as Word's header uses a centre and a right tab
 * stop) with fields: {page}, {pages}, {title} and {date}. A different first
 * page can have its own (often empty) header and footer, and page numbers
 * can be 1, 2, 3 or i, ii, iii or a, b, c.
 */
import type { PageLayout } from './pageLayout';

export type PageNumberFormat = 'decimal' | 'lowerRoman' | 'upperRoman' | 'lowerLetter' | 'upperLetter';
export const PAGE_NUMBER_FORMATS: Array<{ id: PageNumberFormat; label: string }> = [
  { id: 'decimal', label: '1, 2, 3' },
  { id: 'lowerRoman', label: 'i, ii, iii' },
  { id: 'upperRoman', label: 'I, II, III' },
  { id: 'lowerLetter', label: 'a, b, c' },
  { id: 'upperLetter', label: 'A, B, C' },
];
export const isPageNumberFormat = (v: unknown): v is PageNumberFormat => PAGE_NUMBER_FORMATS.some((f) => f.id === v);

export const HEADER_FIELDS: Array<{ token: string; label: string }> = [
  { token: '{page}', label: 'Page number' },
  { token: '{pages}', label: 'Number of pages' },
  { token: '{title}', label: 'Title' },
  { token: '{date}', label: 'Date' },
];

function roman(n: number): string {
  if (n <= 0 || n >= 4000) return String(n);
  const table: Array<[number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let out = '';
  for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
  return out;
}
function letters(n: number): string {
  // Word: a … z, aa … zz, aaa …
  if (n <= 0) return String(n);
  const ch = String.fromCharCode(97 + ((n - 1) % 26));
  return ch.repeat(Math.floor((n - 1) / 26) + 1);
}
export function formatPageNumber(n: number, format: PageNumberFormat = 'decimal'): string {
  switch (format) {
    case 'lowerRoman': return roman(n);
    case 'upperRoman': return roman(n).toUpperCase();
    case 'lowerLetter': return letters(n);
    case 'upperLetter': return letters(n).toUpperCase();
    default: return String(n);
  }
}

/** Today as DD/MM/YYYY (the app's date format). */
export function todayText(now = new Date()): string {
  return now.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export interface FieldContext { page: string; pages: number; title: string; date: string }

export function fillFields(text: string, ctx: FieldContext): string {
  return text
    .replace(/\{page\}/g, ctx.page)
    .replace(/\{pages\}/g, String(ctx.pages))
    .replace(/\{title\}/g, ctx.title)
    .replace(/\{date\}/g, ctx.date);
}

/** Left, centre and right parts of a header or footer line. */
export function splitParts(text: string | undefined): [string, string, string] {
  const parts = (text ?? '').split('\t');
  if (parts.length <= 1) return [parts[0] ?? '', '', ''];
  if (parts.length === 2) return [parts[0], parts[1], ''];
  return [parts[0], parts[1], parts.slice(2).join(' ')];
}
export function joinParts([left, center, right]: [string, string, string]): string {
  if (!center && !right) return left;
  if (!right) return `${left}\t${center}`;
  return `${left}\t${center}\t${right}`;
}

export interface HeaderFooterLayout {
  headerText?: string;
  footerText?: string;
  showPageNumbers?: boolean;
  differentFirstPage?: boolean;
  firstHeaderText?: string;
  firstFooterText?: string;
  pageNumberFormat?: PageNumberFormat;
  /** Word's "Different Odd & Even Pages": even-numbered pages use the even header and footer. */
  differentOddEven?: boolean;
  evenHeaderText?: string;
  evenFooterText?: string;
}

/** The header and footer text a page shows; legacy "show page numbers" adds the number on the right. */
export function pageHeaderFooter(l: HeaderFooterLayout, firstOfSection: boolean, pageNumber = 1): { header: string; footer: string } {
  if (l.differentFirstPage && firstOfSection) return { header: l.firstHeaderText ?? '', footer: l.firstFooterText ?? '' };
  const even = Boolean(l.differentOddEven) && pageNumber % 2 === 0;
  const header = (even ? l.evenHeaderText : l.headerText) ?? '';
  let footer = (even ? l.evenFooterText : l.footerText) ?? '';
  if (l.showPageNumbers && !/\{page\}/.test(`${header}${footer}`)) {
    const [a, b, c] = splitParts(footer);
    footer = joinParts([a, b, c ? `${c} {page}` : '{page}']);
  }
  return { header, footer };
}

/** Whether any page could show a header or footer. */
export function hasHeaderFooter(l: HeaderFooterLayout): boolean {
  return Boolean(l.headerText || l.footerText || l.showPageNumbers || (l.differentFirstPage && (l.firstHeaderText || l.firstFooterText)) || (l.differentOddEven && (l.evenHeaderText || l.evenFooterText)));
}

/** Only the header-and-footer settings, checked (for page layouts and sections). */
export function normalizeHeaderFooterExtras(v: Record<string, unknown>): Partial<PageLayout> {
  const out: Partial<PageLayout> = {};
  if (typeof v.differentFirstPage === 'boolean') out.differentFirstPage = v.differentFirstPage;
  if (typeof v.firstHeaderText === 'string') out.firstHeaderText = v.firstHeaderText.slice(0, 2000);
  if (typeof v.firstFooterText === 'string') out.firstFooterText = v.firstFooterText.slice(0, 2000);
  if (isPageNumberFormat(v.pageNumberFormat)) out.pageNumberFormat = v.pageNumberFormat;
  if (typeof v.differentOddEven === 'boolean') out.differentOddEven = v.differentOddEven;
  if (typeof v.evenHeaderText === 'string') out.evenHeaderText = v.evenHeaderText.slice(0, 2000);
  if (typeof v.evenFooterText === 'string') out.evenFooterText = v.evenFooterText.slice(0, 2000);
  return out;
}
