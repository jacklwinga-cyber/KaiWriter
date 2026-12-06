/**
 * Sections, as in Word: a section break starts a new section, on a new page or
 * on the same page ("continuous"). Each section can have its own paper,
 * orientation, margins, columns, headers and footers and page numbering.
 *
 * The document's page setup is the first section. Each section break holds
 * the settings of the section after it; what it leaves out carries on from
 * the section before (headers and footers left out are "linked to previous").
 */
import {
  normalizeColumns,
  normalizePageSetup,
  resolveHeaderFooters,
  type Columns,
  type PagePlace,
  type PageSetup,
} from './pageSetup';

export type SectionStart = 'nextPage' | 'continuous';

export type SectionSettings = Partial<Pick<PageSetup,
  'pageSize' | 'orientation' | 'margins' | 'customMargins' | 'headerFooters' | 'differentFirstPage' | 'pageNumberFormat' | 'pageNumberStart'>> & {
  /** Set ({ count: 1 } for one column) to differ from the section before. */
  columns?: Columns;
};

export interface SectionBreakInfo {
  start: SectionStart;
  settings: SectionSettings;
}

export const SECTION_BREAK_TYPE = 'section-break';
export const COLUMN_BREAK_TYPE = 'column-break';

/** Only the settings a section can have, checked. */
export function normalizeSectionSettings(input: unknown): SectionSettings {
  if (!input || typeof input !== 'object') return {};
  const raw = input as Record<string, unknown>;
  const picked: Partial<PageSetup> = {};
  for (const key of ['pageSize', 'orientation', 'margins', 'customMargins', 'headerFooters', 'differentFirstPage', 'pageNumberFormat', 'pageNumberStart'] as const) {
    if (raw[key] !== undefined) (picked as Record<string, unknown>)[key] = raw[key];
  }
  // Check values against the page setup rules, keeping only what was given.
  const checked = normalizePageSetup(picked);
  const out: SectionSettings = {};
  if (picked.pageSize && picked.pageSize === checked.pageSize) out.pageSize = checked.pageSize;
  if (picked.orientation === 'Portrait' || picked.orientation === 'Landscape') out.orientation = picked.orientation;
  if (picked.margins && (picked.margins === checked.margins || picked.margins === 'Custom')) {
    out.margins = checked.margins;
    if (checked.margins === 'Custom') out.customMargins = checked.customMargins;
  }
  if (picked.headerFooters && typeof picked.headerFooters === 'object' && (picked.headerFooters as { default?: unknown }).default) out.headerFooters = picked.headerFooters;
  if (picked.differentFirstPage !== undefined) out.differentFirstPage = Boolean(picked.differentFirstPage);
  if (checked.pageNumberFormat && picked.pageNumberFormat) out.pageNumberFormat = checked.pageNumberFormat;
  if (checked.pageNumberStart !== undefined && picked.pageNumberStart !== undefined) out.pageNumberStart = checked.pageNumberStart;
  if (raw.columns && typeof raw.columns === 'object') out.columns = normalizeColumns(raw.columns as Columns) ?? { count: 1 };
  return out;
}

/** The full page setup of every section: the document's, then one per section break. */
export function sectionSetups(base: PageSetup, breaks: SectionBreakInfo[]): PageSetup[] {
  const first = normalizePageSetup(base);
  const out: PageSetup[] = [first];
  for (const br of breaks) {
    const prev = out[out.length - 1];
    const s = br.settings;
    const next: PageSetup = {
      ...prev,
      // Numbering carries on unless this section restarts it.
      pageNumberStart: undefined,
      headerFooters: s.headerFooters ?? resolveHeaderFooters(prev),
    };
    if (s.pageSize) next.pageSize = s.pageSize;
    if (s.orientation) next.orientation = s.orientation;
    if (s.margins) { next.margins = s.margins; next.customMargins = s.margins === 'Custom' ? s.customMargins : undefined; }
    if (s.differentFirstPage !== undefined) next.differentFirstPage = s.differentFirstPage;
    if (s.pageNumberFormat) next.pageNumberFormat = s.pageNumberFormat;
    if (s.pageNumberStart !== undefined) next.pageNumberStart = s.pageNumberStart;
    if (s.columns) next.columns = normalizeColumns(s.columns);
    if (!next.columns) delete next.columns;
    if (next.pageNumberStart === undefined) delete next.pageNumberStart;
    out.push(next);
  }
  return out;
}

/** Each page's place in its section and its page number, from the section each page belongs to. */
export function pagePlaces(pageSections: number[], setups: PageSetup[]): PagePlace[] {
  const places: PagePlace[] = [];
  let section = -1;
  let inSection = 0;
  let number = (setups[0]?.pageNumberStart ?? 1) - 1;
  for (const s of pageSections) {
    if (s !== section) {
      section = s;
      inSection = 0;
      const start = s > 0 ? setups[s]?.pageNumberStart : undefined;
      if (start !== undefined) number = start - 1;
    }
    inSection += 1;
    number += 1;
    places.push({ pageInSection: inSection, number });
  }
  return places;
}

interface SerializedBlock { type: string; start?: unknown; settings?: unknown; children?: unknown[] }

export interface DocumentSection<T> {
  start: SectionStart;
  setup: PageSetup;
  /** What the section break set (empty for the first section). */
  settings: SectionSettings;
  /** Whether the section has headers and footers of its own (the first always does). */
  ownHeaders: boolean;
  blocks: T[];
}

/** A document's top-level blocks split into sections (the section breaks themselves left out). */
export function splitSections<T extends SerializedBlock>(blocks: T[] | undefined, base: PageSetup): Array<DocumentSection<T>> {
  const groups: Array<{ start: SectionStart; settings: SectionSettings; blocks: T[] }> = [{ start: 'nextPage', settings: {}, blocks: [] }];
  for (const block of blocks ?? []) {
    if (block.type === SECTION_BREAK_TYPE) {
      groups.push({ start: block.start === 'continuous' ? 'continuous' : 'nextPage', settings: normalizeSectionSettings(block.settings), blocks: [] });
    } else groups[groups.length - 1].blocks.push(block);
  }
  const setups = sectionSetups(base, groups.slice(1).map((g) => ({ start: g.start, settings: g.settings })));
  return groups.map((g, i) => ({ start: g.start, setup: setups[i], settings: g.settings, ownHeaders: i === 0 || Boolean(g.settings.headerFooters), blocks: g.blocks }));
}

/** A short description of a section break, as Word shows it. */
export function sectionBreakLabel(start: SectionStart, settings: SectionSettings): string {
  const parts = [start === 'continuous' ? 'Section Break (Continuous)' : 'Section Break (Next Page)'];
  if (settings.orientation) parts.push(settings.orientation);
  if (settings.columns) {
    const c = settings.columns;
    parts.push(c.preset ? `${c.preset === 'left' ? 'Left' : 'Right'} columns` : c.count === 1 ? 'One column' : `${c.count} columns`);
  }
  return parts.join(' · ');
}
