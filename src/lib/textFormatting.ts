/**
 * Reading the editor's text and paragraph formatting out of saved JSON, for
 * the Word and PDF exports: fonts, sizes, colours, highlights, spacing,
 * indents and line spacing.
 */
import { parseParagraphStyle, type ParagraphFormat } from './paragraphFormat';

export const PX_TO_PT = 0.75;
/** 1 px = 15 twentieths of a point (twips). */
export const PX_TO_TWIP = 15;
/** Word's indent step (Increase Indent): half an inch. */
export const INDENT_STEP_TWIPS = 720;

const NAMED_COLORS: Record<string, string> = {
  black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00',
  orange: 'FFA500', purple: '800080', gray: '808080', grey: '808080', silver: 'C0C0C0', maroon: '800000',
  navy: '000080', teal: '008080', olive: '808000', lime: '00FF00', aqua: '00FFFF', cyan: '00FFFF',
  fuchsia: 'FF00FF', magenta: 'FF00FF', pink: 'FFC0CB', brown: 'A52A2A',
};

/** A CSS colour as Word's RRGGBB, or null for transparent / unknown / theme variables. */
export function cssColorToHex(value: string | undefined | null): string | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (!v || v === 'transparent' || v === 'inherit' || v === 'initial' || v.startsWith('var(')) return null;
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return m[1].split('').map((c) => c + c).join('').toUpperCase();
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/.exec(v);
  if (m) return m[2] === '00' ? null : m[1].toUpperCase();
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+%?))?\s*\)$/.exec(v);
  if (m) {
    if (m[4] !== undefined && parseFloat(m[4]) === 0) return null;
    return [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  return NAMED_COLORS[v] ?? null;
}

function styleMap(css: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  for (const part of (css ?? '').split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    const v = part.slice(i + 1).trim();
    if (k && v) map[k] = v;
  }
  return map;
}

/** The first family in a CSS font-family list, without quotes; generic families are skipped. */
export function primaryFontFamily(value: string | undefined): string | null {
  if (!value) return null;
  for (const raw of value.split(',')) {
    const name = raw.trim().replace(/^["']|["']$/g, '').trim();
    if (!name || /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|inherit|initial)$/i.test(name) || name.startsWith('var(')) continue;
    return name;
  }
  return null;
}

/** A CSS length as points (px, pt, em relative to 12 pt). */
function lengthToPt(value: string | undefined): number | null {
  if (!value) return null;
  const n = parseFloat(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (value.endsWith('pt')) return n;
  if (value.endsWith('em') || value.endsWith('rem')) return n * 12;
  return n * PX_TO_PT;
}

export interface RunFormat {
  font?: string;
  /** Points. */
  sizePt?: number;
  /** RRGGBB */
  color?: string;
  /** RRGGBB */
  background?: string;
  /** Legacy: line spacing that was applied to text rather than to the paragraph. */
  lineHeight?: number;
  smallCaps?: boolean;
  allCaps?: boolean;
  /** Extra space between letters, in points (negative = condensed). */
  letterSpacingPt?: number;
}

/** Formatting from a text node's style string. */
export function runFormat(style: string | undefined): RunFormat {
  const map = styleMap(style);
  const out: RunFormat = {};
  const font = primaryFontFamily(map['font-family']);
  if (font) out.font = font;
  const size = lengthToPt(map['font-size']);
  if (size) out.sizePt = Math.round(size * 2) / 2;
  const color = cssColorToHex(map.color);
  if (color) out.color = color;
  const bg = cssColorToHex(map['background-color'] ?? map.background);
  if (bg) out.background = bg;
  const lh = parseFloat(map['line-height'] ?? '');
  if (Number.isFinite(lh) && lh > 0 && lh <= 5) out.lineHeight = lh;
  if (/small-caps/i.test(map['font-variant'] ?? map['font-variant-caps'] ?? '')) out.smallCaps = true;
  if (/uppercase/i.test(map['text-transform'] ?? '')) out.allCaps = true;
  const ls = map['letter-spacing'];
  if (ls && ls !== 'normal') {
    const n = parseFloat(ls);
    if (Number.isFinite(n) && n !== 0) out.letterSpacingPt = ls.endsWith('pt') ? n : ls.endsWith('em') ? n * 12 : n * PX_TO_PT;
  }
  return out;
}

interface BlockLike {
  style?: string;
  $?: Record<string, unknown>;
  children?: BlockLike[];
  type?: string;
}

/** A block's paragraph format (spacing, indents, line spacing), from its saved state. */
export function blockFormat(node: BlockLike): ParagraphFormat {
  const saved = typeof node.$?.kwPara === 'string' ? node.$.kwPara : '';
  const fmt = parseParagraphStyle(node.style || saved);
  if (!fmt.lineHeight) {
    // Older documents set line spacing on the text: use the largest.
    let lh = 0;
    const walk = (children: BlockLike[] | undefined) => {
      for (const c of children ?? []) {
        if (c.type === 'text') lh = Math.max(lh, runFormat(c.style).lineHeight ?? 0);
        else walk(c.children);
      }
    };
    walk(node.children);
    if (lh) fmt.lineHeight = lh;
  }
  return fmt;
}

/** Word paragraph spacing and indents (twips; line in 240ths of a line). */
export function docxParagraphLayout(fmt: ParagraphFormat, indentLevel = 0) {
  const spacing: { before?: number; after?: number; line?: number } = {};
  if (fmt.spaceBefore) spacing.before = Math.round(fmt.spaceBefore * PX_TO_TWIP);
  if (fmt.spaceAfter) spacing.after = Math.round(fmt.spaceAfter * PX_TO_TWIP);
  if (fmt.lineHeight) spacing.line = Math.round(fmt.lineHeight * 240);
  const indent: { left?: number; right?: number; firstLine?: number; hanging?: number } = {};
  const left = Math.round(fmt.indentLeft * PX_TO_TWIP) + indentLevel * INDENT_STEP_TWIPS;
  if (left) indent.left = left;
  if (fmt.indentRight) indent.right = Math.round(fmt.indentRight * PX_TO_TWIP);
  if (fmt.firstLine > 0) indent.firstLine = Math.round(fmt.firstLine * PX_TO_TWIP);
  if (fmt.firstLine < 0) indent.hanging = Math.round(-fmt.firstLine * PX_TO_TWIP);
  // Word measures tab stops from the left margin, as the ruler does.
  const tabStops = (fmt.tabs ?? []).map((t) => ({
    type: t.align,
    position: Math.round(t.position * PX_TO_TWIP),
    ...(t.leader && t.leader !== 'none' ? { leader: t.leader } : {}),
  }));
  return {
    ...(Object.keys(spacing).length ? { spacing } : {}),
    ...(Object.keys(indent).length ? { indent } : {}),
    ...(tabStops.length ? { tabStops } : {}),
  };
}
