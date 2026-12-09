/**
 * Sections, as in Word: a section break starts a new section, on a new page
 * ("nextPage") or on the same page ("continuous"). A section can have its own
 * orientation, margins, columns, header, footer and page numbering.
 *
 * The document's page layout is the first section. Each section break holds
 * the settings of the section after it; what it leaves out carries on from
 * the section before (as Word's "Link to Previous").
 */
import { normalizeHeaderFooterExtras, type PageNumberFormat } from './headerFooter';
import { MARGIN_PRESETS, PAGE_SIZES, type PageLayout, type PageMargins } from './pageLayout';

export type SectionStart = 'nextPage' | 'continuous';

export interface SectionSettings {
  pageSize?: string;
  orientation?: 'Portrait' | 'Landscape';
  margins?: string;
  customMargins?: PageMargins;
  columns?: number;
  headerText?: string;
  footerText?: string;
  showPageNumbers?: boolean;
  /** Restart page numbering at this number. */
  pageNumberStart?: number;
  differentFirstPage?: boolean;
  firstHeaderText?: string;
  firstFooterText?: string;
  pageNumberFormat?: PageNumberFormat;
  evenHeaderText?: string;
  evenFooterText?: string;
}

export interface SectionBreakInfo { start: SectionStart; settings: SectionSettings }

/** A section's full layout; pageNumberStart only when the section restarts numbering. */
export type SectionLayout = PageLayout & { pageNumberStart?: number };

const margins = (v: unknown): PageMargins | undefined => {
  if (!v || typeof v !== 'object') return undefined;
  const m = v as Record<string, unknown>;
  const sides = (['top', 'right', 'bottom', 'left'] as const).map((k) => Number(m[k]));
  if (sides.some((n) => !Number.isFinite(n) || n < 0 || n > 5760)) return undefined;
  const [top, right, bottom, left] = sides.map(Math.round);
  return { top, right, bottom, left };
};

/** Only the settings a section can have, checked. */
export function normalizeSectionSettings(input: unknown): SectionSettings {
  if (!input || typeof input !== 'object') return {};
  const v = input as Record<string, unknown>;
  const out: SectionSettings = {};
  if (typeof v.pageSize === 'string' && Object.hasOwn(PAGE_SIZES, v.pageSize)) out.pageSize = v.pageSize;
  if (v.orientation === 'Portrait' || v.orientation === 'Landscape') out.orientation = v.orientation;
  const custom = margins(v.customMargins);
  if (typeof v.margins === 'string' && (Object.hasOwn(MARGIN_PRESETS, v.margins) || (v.margins === 'Custom' && custom))) {
    out.margins = v.margins;
    if (v.margins === 'Custom') out.customMargins = custom;
  }
  if ([1, 2, 3].includes(Number(v.columns))) out.columns = Number(v.columns);
  if (typeof v.headerText === 'string') out.headerText = v.headerText.slice(0, 2000);
  if (typeof v.footerText === 'string') out.footerText = v.footerText.slice(0, 2000);
  if (typeof v.showPageNumbers === 'boolean') out.showPageNumbers = v.showPageNumbers;
  const start = Number(v.pageNumberStart);
  if (v.pageNumberStart !== undefined && Number.isInteger(start) && start >= 0 && start <= 9999) out.pageNumberStart = start;
  Object.assign(out, normalizeHeaderFooterExtras(v));
  return out;
}

export function normalizeSectionStart(v: unknown): SectionStart {
  return v === 'continuous' ? 'continuous' : 'nextPage';
}

/** The full layout of every section: the document's, then one per section break. */
export function sectionLayouts(base: SectionLayout, breaks: SectionBreakInfo[]): SectionLayout[] {
  const out: SectionLayout[] = [base];
  for (const br of breaks) {
    const prev = out[out.length - 1];
    const next: SectionLayout = { ...prev };
    delete next.pageNumberStart;
    for (const [k, val] of Object.entries(br.settings)) if (val !== undefined) (next as unknown as Record<string, unknown>)[k] = val;
    if (br.settings.margins && br.settings.margins !== 'Custom') delete next.customMargins;
    out.push(next);
  }
  return out;
}

/** What the break mark says, as in Word ("Section Break (Next Page)"), with what changes. */
export function sectionBreakLabel(start: SectionStart, settings: SectionSettings): string {
  const parts: string[] = [];
  if (settings.orientation) parts.push(settings.orientation);
  if (settings.columns) parts.push(settings.columns === 1 ? 'one column' : `${settings.columns} columns`);
  if (settings.pageNumberStart !== undefined) parts.push(`pages from ${settings.pageNumberStart}`);
  return `Section Break (${start === 'continuous' ? 'Continuous' : 'Next Page'})${parts.length ? ` · ${parts.join(' · ')}` : ''}`;
}

/** Header and footer text with {page} and {pages} filled in. */
export function fillPageFields(text: string, page: number, pages: number): string {
  return text.replace(/\{page\}/g, String(page)).replace(/\{pages\}/g, String(pages));
}

/** Page numbers for each page: counting on, restarting where a section starts at a number. */
export function pageNumbers(pageSections: number[], layouts: SectionLayout[]): number[] {
  const out: number[] = [];
  let n = 0;
  pageSections.forEach((s, k) => {
    const first = k === 0 || pageSections[k - 1] !== s;
    const start = layouts[s]?.pageNumberStart;
    n = first && start !== undefined ? start : n + 1;
    out.push(n);
  });
  return out;
}
