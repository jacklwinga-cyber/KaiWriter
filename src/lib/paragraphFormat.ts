/**
 * paragraphFormat.ts — pure helpers for paragraph-level CSS style manipulation.
 *
 * The Lexical ParagraphNode stores styles via ElementNode.setStyle(). However
 * ParagraphNode.createDOM / updateDOM do NOT apply __style to the DOM element.
 * The ParagraphFormatPlugin mutation listener reads these values and applies
 * them as individual CSS properties (preserving Lexical's own textAlign and
 * padding-inline-start properties set by the reconciler).
 */

// ── Types ────────────────────────────────────────────────────────────────────

export interface ParagraphFormat {
  /** Left block indent (margin-left), px */
  indentLeft: number;
  /** Right block indent (margin-right), px */
  indentRight: number;
  /**
   * First-line offset (text-indent), px.
   * Positive = first-line indent; negative = hanging indent.
   * For a classic hanging indent set indentLeft = X, firstLine = -X.
   */
  firstLine: number;
  /** Space before paragraph (margin-top), px */
  spaceBefore: number;
  /** Space after paragraph (margin-bottom), px */
  spaceAfter: number;
  /** Line spacing as a multiple of single (line-height); 0 = the document default. */
  lineHeight: number;
  /** Tab stops, left to right (none: Word's default stops every half inch). */
  tabs?: TabStop[];
  /** Insert ▸ Drop Cap: a large first letter, dropped into the text or in the margin. */
  dropCap?: DropCap;
}

export type DropCap = 'dropped' | 'margin';

export type TabAlign = 'left' | 'center' | 'right' | 'decimal';
export type TabLeader = 'none' | 'dot' | 'hyphen' | 'underscore';

export interface TabStop {
  /** From the left edge of the text column (the page margin, as in Word), px. */
  position: number;
  align: TabAlign;
  leader?: TabLeader;
}

/** Word's default tab stops: every half inch. */
export const DEFAULT_TAB_INTERVAL = 48;

const ALIGN_CODE: Record<TabAlign, string> = { left: 'l', center: 'c', right: 'r', decimal: 'd' };
const LEADER_CODE: Record<TabLeader, string> = { none: '', dot: '.', hyphen: '-', underscore: '_' };

/** Tab stops as a compact CSS custom property value: "72l 240c. 468r_". */
export function serializeTabs(tabs: TabStop[]): string {
  return tabs.map((t) => `${Math.round(t.position * 10) / 10}${ALIGN_CODE[t.align]}${LEADER_CODE[t.leader ?? 'none']}`).join(' ');
}

export function parseTabs(value: string | undefined): TabStop[] {
  if (!value) return [];
  const out: TabStop[] = [];
  for (const part of value.trim().split(/\s+/)) {
    const m = part.match(/^(\d+(?:\.\d+)?)([lcrd])([.\-_]?)$/);
    if (!m) continue;
    const position = Number(m[1]);
    if (!Number.isFinite(position) || position > 2000) continue;
    const align = (Object.keys(ALIGN_CODE) as TabAlign[]).find((a) => ALIGN_CODE[a] === m[2])!;
    const leader = (Object.keys(LEADER_CODE) as TabLeader[]).find((l) => LEADER_CODE[l] === m[3]) ?? 'none';
    out.push({ position, align, ...(leader !== 'none' ? { leader } : {}) });
  }
  return normalizeTabs(out);
}

/** The next stop after x: the paragraph's own, then the default ones. */
export function nextTabStop(x: number, stops: TabStop[]): TabStop {
  const own = stops.find((s) => s.position > x + 0.5);
  if (own) return own;
  const after = Math.max(x, stops.length ? stops[stops.length - 1].position : 0);
  return { position: (Math.floor(after / DEFAULT_TAB_INTERVAL + 1e-6) + 1) * DEFAULT_TAB_INTERVAL, align: 'left' };
}

/** Sorted, one stop per position, at most 32 (as Word allows). */
export function normalizeTabs(tabs: TabStop[]): TabStop[] {
  const byPos = new Map<number, TabStop>();
  for (const t of tabs) if (t.position >= 0) byPos.set(Math.round(t.position * 10) / 10, { ...t, position: Math.round(t.position * 10) / 10 });
  return [...byPos.values()].sort((a, b) => a.position - b.position).slice(0, 32);
}

export const DEFAULT_PARAGRAPH_FORMAT: ParagraphFormat = {
  indentLeft: 0,
  indentRight: 0,
  firstLine: 0,
  spaceBefore: 0,
  spaceAfter: 0,
  lineHeight: 0,
};

// ── CSS property names we own on the paragraph <p> element ──────────────────

const PARA_PROPS = [
  'margin-top',
  'margin-bottom',
  'margin-left',
  'margin-right',
  'text-indent',
  'line-height',
] as const;

// ── Pure helpers ─────────────────────────────────────────────────────────────

/** Parse a CSS style string into a map of property → value. */
function parseStyleMap(css: string): Record<string, string> {
  const map: Record<string, string> = {};
  css.split(';').forEach(part => {
    const idx = part.indexOf(':');
    if (idx < 0) return;
    const raw = part.slice(0, idx).trim();
    const k = raw.startsWith('--') ? raw : raw.toLowerCase();
    const v = part.slice(idx + 1).trim();
    if (k && v) map[k] = v;
  });
  return map;
}

/** Parse a pixel value string to a number (returns 0 on failure). */
function parsePx(v: string | undefined): number {
  if (!v) return 0;
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

/**
 * Build a CSS style string from paragraph format overrides, merging into an
 * existing style string (preserving unrelated CSS properties).
 */
export function buildParagraphStyle(
  fmt: Partial<ParagraphFormat>,
  existing = '',
): string {
  const map = parseStyleMap(existing);

  const set = (cssKey: string, value: number) => {
    if (value !== 0) map[cssKey] = `${value}px`;
    else delete map[cssKey];
  };

  if (fmt.indentLeft   !== undefined) set('margin-left',   fmt.indentLeft);
  if (fmt.indentRight  !== undefined) set('margin-right',  fmt.indentRight);
  if (fmt.firstLine    !== undefined) set('text-indent',   fmt.firstLine);
  if (fmt.spaceBefore  !== undefined) set('margin-top',    fmt.spaceBefore);
  if (fmt.spaceAfter   !== undefined) set('margin-bottom', fmt.spaceAfter);
  if (fmt.lineHeight   !== undefined) {
    if (fmt.lineHeight > 0) map['line-height'] = String(fmt.lineHeight);
    else delete map['line-height'];
  }
  if (fmt.tabs !== undefined) {
    if (fmt.tabs.length) map['--kw-tabs'] = serializeTabs(normalizeTabs(fmt.tabs));
    else delete map['--kw-tabs'];
  }
  if ('dropCap' in fmt) {
    if (fmt.dropCap) map['--kw-drop-cap'] = fmt.dropCap;
    else delete map['--kw-drop-cap'];
  }

  return Object.entries(map)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ');
}

/** Parse a CSS style string back into a ParagraphFormat. */
export function parseParagraphStyle(css: string): ParagraphFormat {
  const map = parseStyleMap(css);
  return {
    indentLeft:  parsePx(map['margin-left']),
    indentRight: parsePx(map['margin-right']),
    firstLine:   parsePx(map['text-indent']),
    spaceBefore: parsePx(map['margin-top']),
    spaceAfter:  parsePx(map['margin-bottom']),
    lineHeight:  parsePx(map['line-height']),
    ...(map['--kw-tabs'] ? { tabs: parseTabs(map['--kw-tabs']) } : {}),
    ...(map['--kw-drop-cap'] === 'dropped' || map['--kw-drop-cap'] === 'margin' ? { dropCap: map['--kw-drop-cap'] } : {}),
  };
}

/**
 * Apply paragraph-format CSS properties to a live DOM element.
 *
 * Only sets the properties we own. This is safe to call from a Lexical
 * mutation listener because the Lexical reconciler only touches:
 *   • dom.style.textAlign          (FORMAT_ELEMENT_COMMAND / setElementFormat)
 *   • dom.style.paddingInlineStart (INDENT_CONTENT_COMMAND / setElementIndent)
 *
 * Setting individual CSS properties (not overwriting the entire style
 * attribute) ensures those reconciler-managed properties are preserved.
 */
export function applyParagraphStyleToDOM(
  dom: HTMLElement,
  styleString: string,
): void {
  const fmt = parseParagraphStyle(styleString);
  dom.style.marginTop    = fmt.spaceBefore ? `${fmt.spaceBefore}px` : '';
  dom.style.marginBottom = fmt.spaceAfter  ? `${fmt.spaceAfter}px`  : '';
  dom.style.marginLeft   = fmt.indentLeft  ? `${fmt.indentLeft}px`  : '';
  dom.style.marginRight  = fmt.indentRight ? `${fmt.indentRight}px` : '';
  dom.style.textIndent   = fmt.firstLine   ? `${fmt.firstLine}px`   : '';
  dom.style.lineHeight   = fmt.lineHeight  ? String(fmt.lineHeight) : '';
  if (fmt.dropCap) dom.dataset.kwDropCap = fmt.dropCap;
  else delete dom.dataset.kwDropCap;
}

/**
 * Clear only the paragraph-format CSS properties from a DOM element.
 */
export function clearParagraphStyleOnDOM(dom: HTMLElement): void {
  for (const prop of PARA_PROPS) {
    dom.style.removeProperty(prop);
  }
  delete dom.dataset.kwDropCap;
}

/** Returns true if all ParagraphFormat values are zero (no custom formatting). */
export function isParagraphFormatEmpty(fmt: ParagraphFormat): boolean {
  return (
    fmt.indentLeft  === 0 &&
    fmt.indentRight === 0 &&
    fmt.firstLine   === 0 &&
    fmt.spaceBefore === 0 &&
    fmt.spaceAfter  === 0 &&
    fmt.lineHeight  === 0 &&
    !fmt.tabs?.length &&
    !fmt.dropCap
  );
}
