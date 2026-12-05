/**
 * Bullet and numbering formats, as in Word's libraries. A list's format is
 * kept in node state ("kwList"); lists without one use Word's multilevel
 * defaults by depth (1. a. i. / • ◦ ▪).
 */
import { createState } from 'lexical';

export type NumberStyle = 'decimal' | 'decimal-paren' | 'lower-alpha' | 'lower-alpha-paren' | 'upper-alpha' | 'lower-roman' | 'upper-roman';
export type BulletStyle = 'disc' | 'circle' | 'square' | 'dash' | 'arrow' | 'check' | 'diamond';
export type ListStyleKey = NumberStyle | BulletStyle;

export interface ListStyleInfo {
  key: ListStyleKey;
  kind: 'number' | 'bullet';
  /** What the library shows. */
  label: string;
  /** Its name, for screen readers and tooltips. */
  name: string;
  /** CSS list-style-type (custom ones are @counter-style rules in index.css). */
  css: string;
  /** Word numbering format ("decimal", "lowerLetter", … or "bullet"). */
  docxFormat: 'decimal' | 'lowerLetter' | 'upperLetter' | 'lowerRoman' | 'upperRoman' | 'bullet';
  /** Word level text: %1 is the number; for bullets, the glyph. */
  docxText: (level: number) => string;
  /** pdfmake list type: a number type, a marker pdfmake draws (disc, circle, square) or a glyph to print. */
  pdf: string;
  /** What follows the number ("." or ")"). */
  suffix?: string;
}

const num = (key: NumberStyle, name: string, label: string, css: string, docxFormat: ListStyleInfo['docxFormat'], suffix: string, pdf: string): ListStyleInfo =>
  ({ key, kind: 'number', label, name, css, docxFormat, docxText: (l) => `%${l + 1}${suffix}`, pdf, suffix });
/** `pdf` is a glyph the PDF font (Roboto) has, or a marker pdfmake draws itself. */
const bullet = (key: BulletStyle, name: string, glyph: string, css: string, pdf: string): ListStyleInfo =>
  ({ key, kind: 'bullet', label: glyph, name, css, docxFormat: 'bullet', docxText: () => glyph, pdf });

export const LIST_STYLES: ListStyleInfo[] = [
  num('decimal', 'Numbers with periods', '1. 2. 3.', 'decimal', 'decimal', '.', 'decimal'),
  num('decimal-paren', 'Numbers with brackets', '1) 2) 3)', 'kw-decimal-paren', 'decimal', ')', 'decimal'),
  num('lower-alpha', 'Lowercase letters with periods', 'a. b. c.', 'lower-alpha', 'lowerLetter', '.', 'lower-alpha'),
  num('lower-alpha-paren', 'Lowercase letters with brackets', 'a) b) c)', 'kw-lower-alpha-paren', 'lowerLetter', ')', 'lower-alpha'),
  num('upper-alpha', 'Uppercase letters', 'A. B. C.', 'upper-alpha', 'upperLetter', '.', 'upper-alpha'),
  num('lower-roman', 'Lowercase Roman numerals', 'i. ii. iii.', 'lower-roman', 'lowerRoman', '.', 'lower-roman'),
  num('upper-roman', 'Uppercase Roman numerals', 'I. II. III.', 'upper-roman', 'upperRoman', '.', 'upper-roman'),
  bullet('disc', 'Round bullet', '•', 'disc', 'disc'),
  bullet('circle', 'Hollow bullet', '◦', 'circle', 'circle'),
  bullet('square', 'Square bullet', '▪', 'square', 'square'),
  bullet('dash', 'Dash', '–', 'kw-dash', '–'),
  bullet('arrow', 'Arrow', '➢', 'kw-arrow', '»'),
  bullet('check', 'Tick', '✓', 'kw-check', '√'),
  bullet('diamond', 'Diamond', '◆', 'kw-diamond', '◊'),
];

export const NUMBER_STYLES = LIST_STYLES.filter((s) => s.kind === 'number');
export const BULLET_STYLES = LIST_STYLES.filter((s) => s.kind === 'bullet');

const BY_KEY = new Map(LIST_STYLES.map((s) => [s.key, s]));
export function listStyleInfo(key: string | null | undefined): ListStyleInfo | null {
  return (key && BY_KEY.get(key as ListStyleKey)) || null;
}

/** Word's multilevel defaults by depth. */
const NUMBER_BY_DEPTH: NumberStyle[] = ['decimal', 'lower-alpha', 'lower-roman'];
const BULLET_BY_DEPTH: BulletStyle[] = ['disc', 'circle', 'square'];

export function defaultListStyle(kind: 'number' | 'bullet', depth: number): ListStyleInfo {
  const key = kind === 'number' ? NUMBER_BY_DEPTH[depth % 3] : BULLET_BY_DEPTH[depth % 3];
  return BY_KEY.get(key)!;
}

export const listStyleState = createState('kwList', {
  parse: (v): ListStyleKey | null => (typeof v === 'string' && BY_KEY.has(v as ListStyleKey) ? (v as ListStyleKey) : null),
});

/** A saved list, as in the editor's JSON. */
export interface SavedList {
  type?: string;
  listType?: string;
  start?: number;
  $?: Record<string, unknown>;
  children?: SavedList[];
}

/** The format a saved list shows at a depth (its chosen one, else Word's default). */
export function savedListStyle(list: SavedList, depth: number): ListStyleInfo {
  const kind = list.listType === 'number' ? 'number' : 'bullet';
  const chosen = listStyleInfo(typeof list.$?.kwList === 'string' ? list.$.kwList : null);
  return chosen && chosen.kind === kind ? chosen : defaultListStyle(kind, depth);
}

export interface ListLevel {
  level: number;
  style: ListStyleInfo;
  start: number;
  /** A checklist level (☐). */
  check?: boolean;
}

/**
 * Word numbering levels for one top-level list: each level takes the format
 * and start of the first list found at that depth; deeper levels with no list
 * use the defaults. Nine levels, as Word has.
 */
export function listLevels(top: SavedList): ListLevel[] {
  const found: (SavedList | undefined)[] = [];
  const walk = (list: SavedList, depth: number) => {
    if (depth > 8) return;
    if (!found[depth]) found[depth] = list;
    for (const item of list.children ?? []) {
      for (const child of item.children ?? []) if (child.type === 'list') walk(child, depth + 1);
    }
  };
  walk(top, 0);
  const kind = top.listType === 'number' ? 'number' : 'bullet';
  return Array.from({ length: 9 }, (_, level) => {
    const list = found[level];
    if (!list) return { level, style: defaultListStyle(kind, level), start: 1 };
    const start = list.listType === 'number' && typeof list.start === 'number' && list.start >= 0 ? list.start : 1;
    return { level, style: savedListStyle(list, level), start, ...(list.listType === 'check' ? { check: true } : {}) };
  });
}

/**
 * "Restart numbering" / "Set numbering value" partway down a list, as in
 * Word: the item's number, kept on the list item. (Lexical joins adjacent
 * lists of the same type, so a list can't simply be split in two.)
 */
export const listRestartState = createState('kwRestart', {
  parse: (v): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null),
});

/**
 * The number each item shows, given the list's start and any restarts:
 * null for the items Lexical uses only to hold a nested list.
 */
export function numberItems(start: number, items: { restart: number | null; wrapper: boolean }[]): (number | null)[] {
  let n = start;
  return items.map(({ restart, wrapper }) => {
    if (wrapper) return null;
    if (restart !== null) n = restart;
    return n++;
  });
}
