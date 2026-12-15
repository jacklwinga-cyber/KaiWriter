/**
 * Mixed styles inside one text box: bold, italic, underline and colour on parts of the text.
 * The plain text stays in `text` (so search, AI, spelling and older code keep working); `runs`
 * hold character ranges whose style differs from the text box's own style.
 */
import type { TextNode } from './model';
import { isHex } from './style';

export interface RunStyle { weight?: number; italic?: boolean; underline?: boolean; colour?: string }
export interface TextRun extends RunStyle { start: number; end: number }
export interface Effective { weight: number; italic: boolean; underline: boolean; colour: string }
export interface Segment { a: number; b: number; style: Effective; own: RunStyle }
export const MAX_RUNS = 500;

const keyOf = (s: RunStyle) => `${s.weight ?? ''}|${s.italic ?? ''}|${s.underline ?? ''}|${s.colour ?? ''}`;
const clean = (s: RunStyle, base: Pick<TextNode, 'fontWeight' | 'italic' | 'underline' | 'colour'>): RunStyle => {
  const o: RunStyle = {};
  if (s.weight !== undefined && s.weight !== base.fontWeight) o.weight = s.weight;
  if (s.italic !== undefined && s.italic !== base.italic) o.italic = s.italic;
  if (s.underline !== undefined && s.underline !== base.underline) o.underline = s.underline;
  if (s.colour !== undefined && s.colour.toUpperCase() !== base.colour.toUpperCase()) o.colour = s.colour.toUpperCase();
  return o;
};

/** Whether the text box draws its runs (text on a path and vertical text draw in one style). */
export function hasRuns(t: Pick<TextNode, 'runs' | 'textPath' | 'vertical' | 'text' | 'transform'>): boolean {
  if (!t.runs?.length || t.textPath || t.vertical) return false;
  return t.transform !== 'uppercase' || t.text.toUpperCase().length === t.text.length;
}

/** One style per character (undefined = the box's own style). */
function perChar(t: Pick<TextNode, 'text' | 'runs'>): RunStyle[] {
  const out: RunStyle[] = Array.from({ length: t.text.length }, () => ({}));
  for (const r of t.runs ?? []) for (let i = Math.max(0, r.start); i < Math.min(t.text.length, r.end); i++) {
    const { start: _s, end: _e, ...s } = r; // eslint-disable-line @typescript-eslint/no-unused-vars
    out[i] = { ...out[i], ...s };
  }
  return out;
}
function compress(chars: RunStyle[], base: Pick<TextNode, 'fontWeight' | 'italic' | 'underline' | 'colour'>): TextRun[] | undefined {
  const runs: TextRun[] = [];
  chars.forEach((c, i) => {
    const s = clean(c, base);
    if (!Object.keys(s).length) return;
    const last = runs[runs.length - 1];
    if (last && last.end === i && keyOf(last) === keyOf(s)) last.end = i + 1;
    else runs.push({ start: i, end: i + 1, ...s });
  });
  return runs.length ? runs.slice(0, MAX_RUNS) : undefined;
}

/** Checks runs read from a file: in range, known fields only, no overlaps (later wins). */
export function normaliseRuns(t: Pick<TextNode, 'text' | 'fontWeight' | 'italic' | 'underline' | 'colour'>, v: unknown): TextRun[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const runs: TextRun[] = [];
  for (const r of v.slice(0, MAX_RUNS) as Array<Record<string, unknown>>) {
    if (!r || typeof r !== 'object') continue;
    const start = Math.max(0, Math.floor(Number(r.start))), end = Math.min(t.text.length, Math.floor(Number(r.end)));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const s: RunStyle = {};
    if (typeof r.weight === 'number' && Number.isFinite(r.weight)) s.weight = Math.max(100, Math.min(900, Math.round(r.weight / 100) * 100));
    if (typeof r.italic === 'boolean') s.italic = r.italic;
    if (typeof r.underline === 'boolean') s.underline = r.underline;
    if (isHex(r.colour)) s.colour = r.colour;
    runs.push({ start, end, ...s });
  }
  return compress(perChar({ text: t.text, runs }), t);
}

/** The text split into stretches of one style, covering [0, length). */
export function segments(t: Pick<TextNode, 'text' | 'runs' | 'fontWeight' | 'italic' | 'underline' | 'colour'>): Segment[] {
  const chars = perChar(t);
  const out: Segment[] = [];
  chars.forEach((c, i) => {
    const last = out[out.length - 1];
    if (last && keyOf(last.own) === keyOf(c)) last.b = i + 1;
    else out.push({ a: i, b: i + 1, own: c, style: { weight: c.weight ?? t.fontWeight, italic: c.italic ?? t.italic, underline: c.underline ?? t.underline, colour: c.colour ?? t.colour } });
  });
  return out;
}

export type StyleToggle = 'bold' | 'italic' | 'underline';
/** Turns bold, italic or underline on for [a, b), or off if the whole range already has it. */
export function toggleStyle(t: TextNode, a: number, b: number, what: StyleToggle): TextRun[] | undefined {
  const chars = perChar(t);
  [a, b] = [Math.max(0, Math.min(a, b)), Math.min(t.text.length, Math.max(a, b))];
  if (b <= a) return t.runs;
  const eff = (c: RunStyle) => what === 'bold' ? (c.weight ?? t.fontWeight) >= 600 : what === 'italic' ? (c.italic ?? t.italic) : (c.underline ?? t.underline);
  const on = !chars.slice(a, b).every(eff);
  for (let i = a; i < b; i++) {
    if (what === 'bold') chars[i] = { ...chars[i], weight: on ? Math.max(700, t.fontWeight) : Math.min(400, t.fontWeight) };
    else chars[i] = { ...chars[i], [what]: on };
  }
  return compress(chars, t);
}
/** Colours [a, b); null puts back the text box's own colour. */
export function colourRange(t: TextNode, a: number, b: number, hex: string | null): TextRun[] | undefined {
  const chars = perChar(t);
  for (let i = Math.max(0, a); i < Math.min(t.text.length, b); i++) {
    const { colour: _c, ...rest } = chars[i]; // eslint-disable-line @typescript-eslint/no-unused-vars
    chars[i] = hex && isHex(hex) ? { ...rest, colour: hex } : rest;
  }
  return compress(chars, t);
}
/** Removes all mixed styles from [a, b). */
export function clearRange(t: TextNode, a: number, b: number): TextRun[] | undefined {
  const chars = perChar(t);
  for (let i = Math.max(0, a); i < Math.min(t.text.length, b); i++) chars[i] = {};
  return compress(chars, t);
}
/** What [a, b) currently looks like (for the format buttons). */
export function rangeState(t: TextNode, a: number, b: number): { bold: boolean; italic: boolean; underline: boolean; colour: string | null } {
  const chars = perChar(t);
  const lo = Math.max(0, Math.min(a, b)), hi = Math.min(t.text.length, Math.max(a, b));
  const pick = hi > lo ? chars.slice(lo, hi) : [chars[Math.max(0, lo - 1)] ?? {}];
  const cols = new Set(pick.map((c) => (c.colour ?? t.colour).toUpperCase()));
  return {
    bold: pick.every((c) => (c.weight ?? t.fontWeight) >= 600),
    italic: pick.every((c) => c.italic ?? t.italic),
    underline: pick.every((c) => c.underline ?? t.underline),
    colour: cols.size === 1 ? [...cols][0] : null,
  };
}

/**
 * Keeps runs in place after the text was edited: the unchanged start and end keep their styles,
 * and typed characters take the style of the character before them.
 */
export function remapRuns(oldText: string, newText: string, runs: TextRun[] | undefined, base: Pick<TextNode, 'fontWeight' | 'italic' | 'underline' | 'colour'>): TextRun[] | undefined {
  if (!runs?.length || oldText === newText) return runs;
  let p = 0;
  while (p < oldText.length && p < newText.length && oldText[p] === newText[p]) p++;
  let s = 0;
  while (s < oldText.length - p && s < newText.length - p && oldText[oldText.length - 1 - s] === newText[newText.length - 1 - s]) s++;
  const old = perChar({ text: oldText, runs });
  const inherit = old[p - 1] ?? old[p] ?? {};
  const inserted = newText.length - p - s;
  const chars = [...old.slice(0, p), ...Array.from({ length: inserted }, () => ({ ...inherit })), ...old.slice(oldText.length - s)];
  return compress(chars, base);
}
