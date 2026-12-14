/**
 * Paragraph styles, as in Word: built-in styles (Normal, Title, Heading 1–6,
 * Quote …) that can be modified, and custom styles with "based on" and
 * "style for following paragraph". A document keeps only what differs from
 * the built-ins (on the root, "kwStyles"), so documents written before styles
 * existed open exactly as they were.
 */

export type StyleBlock = 'p' | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'quote';
export type StyleAlign = 'left' | 'center' | 'right' | 'justify';

export interface StyleProps {
  font?: string;
  sizePt?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** #rrggbb */
  color?: string;
  allCaps?: boolean;
  smallCaps?: boolean;
  align?: StyleAlign;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  /** Line spacing multiple. */
  lineHeight?: number;
  indentLeftPt?: number;
  firstLinePt?: number;
}

export interface StyleDef {
  /** Word style id (built-ins use Word's: Normal, Heading1, Title …). */
  id: string;
  name: string;
  /** The kind of block it makes. */
  block: StyleBlock;
  basedOn: string | null;
  /** Style for the following paragraph (null: the same style). */
  next: string | null;
  props: StyleProps;
  builtIn: boolean;
}

export type ThemeKey = 'kaiwriter' | 'office' | 'classic' | 'modern';
export interface DocumentTheme { key: ThemeKey; name: string; headingFont?: string; bodyFont?: string; accent?: string }

export const THEMES: DocumentTheme[] = [
  { key: 'kaiwriter', name: 'KaiWriter' },
  { key: 'office', name: 'Office', headingFont: 'Calibri Light', bodyFont: 'Calibri', accent: '#0F4761' },
  { key: 'classic', name: 'Classic', headingFont: 'Cambria', bodyFont: 'Cambria', accent: '#1F3864' },
  { key: 'modern', name: 'Modern', headingFont: 'Arial', bodyFont: 'Arial', accent: '#C0504D' },
];

/** What a document saves: changes to built-ins, custom styles, the theme. */
export interface SavedStyles {
  version: 1;
  theme?: ThemeKey;
  /** Built-in id → changed fields; custom id → full definition. */
  styles: Record<string, Partial<StyleDef>>;
}

const builtIn = (id: string, name: string, block: StyleBlock, props: StyleProps, next: string | null = 'Normal', basedOn: string | null = 'Normal'): StyleDef =>
  ({ id, name, block, basedOn: id === 'Normal' ? null : basedOn, next, props, builtIn: true });

/** Heading sizes match how the editor already draws headings (16 px body = 12 pt). */
export const BUILT_IN_STYLES: StyleDef[] = [
  builtIn('Normal', 'Normal', 'p', {}, null),
  builtIn('NoSpacing', 'No Spacing', 'p', { spaceBeforePt: 0, spaceAfterPt: 0, lineHeight: 1 }, null),
  builtIn('Title', 'Title', 'p', { sizePt: 28, spaceAfterPt: 4, lineHeight: 1.1 }),
  builtIn('Subtitle', 'Subtitle', 'p', { sizePt: 15, color: '#595959', spaceAfterPt: 8 }),
  builtIn('Heading1', 'Heading 1', 'h1', { sizePt: 24, bold: true }),
  builtIn('Heading2', 'Heading 2', 'h2', { sizePt: 18, bold: true }),
  builtIn('Heading3', 'Heading 3', 'h3', { sizePt: 14, bold: true }),
  builtIn('Heading4', 'Heading 4', 'h4', { sizePt: 12, bold: true }),
  builtIn('Heading5', 'Heading 5', 'h5', { sizePt: 10, bold: true }),
  builtIn('Heading6', 'Heading 6', 'h6', { sizePt: 8, bold: true }),
  builtIn('Quote', 'Quote', 'quote', { italic: true }),
  builtIn('IntenseQuote', 'Intense Quote', 'quote', { italic: true, bold: true, align: 'center' }),
  builtIn('ListParagraph', 'List Paragraph', 'p', { indentLeftPt: 36 }, null),
  builtIn('Caption', 'Caption', 'p', { italic: true, sizePt: 9, spaceAfterPt: 10 }),
];

const BUILT_IN = new Map(BUILT_IN_STYLES.map((s) => [s.id, s]));
export const isBuiltInStyle = (id: string) => BUILT_IN.has(id);

/** Built-ins that take the theme's heading font and accent colour. */
const THEMED_HEADINGS = new Set(['Title', 'Heading1', 'Heading2', 'Heading3', 'Heading4', 'Heading5', 'Heading6']);

/** The style a block uses when it names none. */
export function defaultStyleId(block: StyleBlock): string {
  if (block === 'p') return 'Normal';
  if (block === 'quote') return 'Quote';
  return `Heading${block.slice(1)}`;
}

// ── Reading saved styles (and anything older or damaged) ─────────────────

const BLOCKS: StyleBlock[] = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'quote'];
const num = (v: unknown, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined);
const str = (v: unknown, max = 80) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : undefined);
const bool = (v: unknown) => (typeof v === 'boolean' ? v : undefined);

export function cleanProps(raw: unknown): StyleProps {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const p: StyleProps = {
    font: str(r.font),
    sizePt: num(r.sizePt, 1, 400),
    bold: bool(r.bold),
    italic: bool(r.italic),
    underline: bool(r.underline),
    color: typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color) ? r.color.toLowerCase() : undefined,
    allCaps: bool(r.allCaps),
    smallCaps: bool(r.smallCaps),
    align: ['left', 'center', 'right', 'justify'].includes(r.align as string) ? (r.align as StyleAlign) : undefined,
    spaceBeforePt: num(r.spaceBeforePt, 0, 400),
    spaceAfterPt: num(r.spaceAfterPt, 0, 400),
    lineHeight: num(r.lineHeight, 0.5, 5),
    indentLeftPt: num(r.indentLeftPt, -200, 600),
    firstLinePt: num(r.firstLinePt, -200, 400),
  };
  for (const k of Object.keys(p) as (keyof StyleProps)[]) if (p[k] === undefined) delete p[k];
  return p;
}

const ID_RE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

export function parseSavedStyles(raw: unknown): SavedStyles | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const styles: SavedStyles['styles'] = {};
  const src = (r.styles && typeof r.styles === 'object' ? r.styles : {}) as Record<string, unknown>;
  for (const [id, value] of Object.entries(src)) {
    if (!ID_RE.test(id) || !value || typeof value !== 'object') continue;
    const v = value as Record<string, unknown>;
    const entry: Partial<StyleDef> = {};
    if (v.props !== undefined) entry.props = cleanProps(v.props);
    if (v.next === null || (typeof v.next === 'string' && ID_RE.test(v.next))) entry.next = v.next as string | null;
    if (v.basedOn === null || (typeof v.basedOn === 'string' && ID_RE.test(v.basedOn))) entry.basedOn = v.basedOn as string | null;
    if (!BUILT_IN.has(id)) {
      const name = str(v.name);
      const block = BLOCKS.includes(v.block as StyleBlock) ? (v.block as StyleBlock) : 'p';
      if (!name) continue;
      entry.name = name;
      entry.block = block;
    }
    styles[id] = entry;
  }
  const theme = THEMES.some((t) => t.key === r.theme) ? (r.theme as ThemeKey) : undefined;
  return { version: 1, ...(theme && theme !== 'kaiwriter' ? { theme } : {}), styles };
}

// ── The styles a document has ────────────────────────────────────────────

export interface StyleSheet {
  theme: DocumentTheme;
  /** In display order: built-ins, then custom styles by name. */
  styles: StyleDef[];
  byId: Map<string, StyleDef>;
}

export function buildStyleSheet(saved: SavedStyles | null | undefined): StyleSheet {
  const changes = saved?.styles ?? {};
  const styles: StyleDef[] = BUILT_IN_STYLES.map((s) => {
    const c = changes[s.id];
    if (!c) return s;
    return {
      ...s,
      props: c.props ?? s.props,
      next: c.next !== undefined ? c.next : s.next,
      basedOn: s.id === 'Normal' ? null : c.basedOn !== undefined ? c.basedOn : s.basedOn,
    };
  });
  const custom = Object.entries(changes)
    .filter(([id]) => !BUILT_IN.has(id))
    .map(([id, c]): StyleDef => ({
      id, name: c.name ?? id, block: c.block ?? 'p', basedOn: c.basedOn ?? 'Normal', next: c.next ?? null, props: c.props ?? {}, builtIn: false,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const all = [...styles, ...custom];
  const byId = new Map(all.map((s) => [s.id, s]));
  // Drop links to styles that don't exist.
  for (const s of all) {
    if (s.basedOn && !byId.has(s.basedOn)) s.basedOn = 'Normal';
    if (s.next && !byId.has(s.next)) s.next = null;
  }
  const theme = THEMES.find((t) => t.key === saved?.theme) ?? THEMES[0];
  return { theme, styles: all, byId };
}

/**
 * A style's full formatting: its "based on" chain (Word's inheritance) with
 * its own settings on top, and the theme's fonts and colour where the style
 * sets none.
 */
export function resolveStyle(sheet: StyleSheet, id: string): StyleProps {
  const chain: StyleDef[] = [];
  const seen = new Set<string>();
  let cur = sheet.byId.get(id) ?? sheet.byId.get('Normal');
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.basedOn ? sheet.byId.get(cur.basedOn) : undefined;
  }
  const out: StyleProps = {};
  const { theme } = sheet;
  if (theme.bodyFont) out.font = theme.bodyFont;
  for (const s of chain) {
    if (THEMED_HEADINGS.has(s.id)) {
      if (theme.headingFont) out.font = theme.headingFont;
      if (theme.accent && s.id !== 'Title') out.color = theme.accent;
    }
    Object.assign(out, s.props);
  }
  return out;
}

/** Style changes to save: only what differs from the built-ins. */
export function saveStyle(saved: SavedStyles | null | undefined, def: StyleDef): SavedStyles {
  const next: SavedStyles = { version: 1, ...(saved?.theme ? { theme: saved.theme } : {}), styles: { ...(saved?.styles ?? {}) } };
  const base = BUILT_IN.get(def.id);
  const props = cleanProps(def.props);
  if (base) {
    const entry: Partial<StyleDef> = {};
    if (JSON.stringify(props) !== JSON.stringify(cleanProps(base.props))) entry.props = props;
    if (def.next !== base.next) entry.next = def.next;
    if (def.basedOn !== base.basedOn && def.id !== 'Normal') entry.basedOn = def.basedOn;
    if (Object.keys(entry).length) next.styles[def.id] = entry;
    else delete next.styles[def.id];
  } else {
    next.styles[def.id] = { name: def.name, block: def.block, basedOn: def.basedOn, next: def.next, props };
  }
  return next;
}

export function deleteStyle(saved: SavedStyles | null | undefined, id: string): SavedStyles {
  const styles = { ...(saved?.styles ?? {}) };
  delete styles[id];
  return { version: 1, ...(saved?.theme ? { theme: saved.theme } : {}), styles };
}

export function setTheme(saved: SavedStyles | null | undefined, theme: ThemeKey): SavedStyles {
  return { version: 1, ...(theme !== 'kaiwriter' ? { theme } : {}), styles: { ...(saved?.styles ?? {}) } };
}

/** A new custom style's id from its name (unique in the sheet). */
export function newStyleId(sheet: StyleSheet, name: string): string {
  const base = (name.replace(/[^A-Za-z0-9]/g, '') || 'Style').replace(/^[^A-Za-z]+/, '') || 'Style';
  let id = base.slice(0, 48);
  for (let i = 2; sheet.byId.has(id); i += 1) id = `${base.slice(0, 44)}${i}`;
  return id;
}

// ── CSS for the page ─────────────────────────────────────────────────────

export function stylePropsToCss(p: StyleProps): string {
  const out: string[] = [];
  if (p.font) out.push(`font-family: "${p.font.replace(/["\\]/g, '')}"`);
  if (p.sizePt) out.push(`font-size: ${p.sizePt}pt`);
  if (p.bold !== undefined) out.push(`font-weight: ${p.bold ? 700 : 400}`);
  if (p.italic !== undefined) out.push(`font-style: ${p.italic ? 'italic' : 'normal'}`);
  if (p.underline !== undefined) out.push(`text-decoration: ${p.underline ? 'underline' : 'none'}`);
  if (p.color) out.push(`color: ${p.color}`);
  if (p.allCaps !== undefined) out.push(`text-transform: ${p.allCaps ? 'uppercase' : 'none'}`);
  if (p.smallCaps !== undefined) out.push(`font-variant-caps: ${p.smallCaps ? 'small-caps' : 'normal'}`);
  if (p.align) out.push(`text-align: ${p.align}`);
  if (p.spaceBeforePt !== undefined) out.push(`margin-top: ${p.spaceBeforePt}pt`);
  if (p.spaceAfterPt !== undefined) out.push(`margin-bottom: ${p.spaceAfterPt}pt`);
  if (p.lineHeight) out.push(`line-height: ${p.lineHeight}`);
  if (p.indentLeftPt !== undefined) out.push(`padding-left: ${p.indentLeftPt}pt`);
  if (p.firstLinePt !== undefined) out.push(`text-indent: ${p.firstLinePt}pt`);
  return out.join('; ');
}

/**
 * A dark text colour lightened for reading on the dark page (display only;
 * the document and its exports keep the real colour). null: already readable.
 */
export function darkModeColor(hex: string): string | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum >= 0.45) return null;
  // Mix towards white, keeping the hue.
  const t = 0.62 - lum;
  const mix = (c: number) => Math.round(c + (255 - c) * t).toString(16).padStart(2, '0');
  return `#${mix(r)}${mix(g)}${mix(b)}`;
}

/**
 * Built-ins the editor already draws in its own look (paragraphs, headings,
 * quotes). Their CSS here only carries what a document changed, so documents
 * that never touched styles look exactly as before.
 */
const NATIVE_LOOK = new Set(['Normal', 'Heading1', 'Heading2', 'Heading3', 'Heading4', 'Heading5', 'Heading6', 'Quote']);

/** The settings that differ from a built-in's own (all settings for other styles). */
function changedProps(s: StyleDef): StyleProps {
  const base = NATIVE_LOOK.has(s.id) ? BUILT_IN.get(s.id) : undefined;
  if (!base) return s.props;
  const out: StyleProps = {};
  for (const [k, v] of Object.entries(s.props) as [keyof StyleProps, unknown][]) {
    if (v !== undefined && v !== base.props[k]) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

/** What the page draws for a style on top of the editor's own look: its "based on" chain, changes only. */
export function pageStyleProps(sheet: StyleSheet, id: string): StyleProps {
  const chain: StyleDef[] = [];
  const seen = new Set<string>();
  let cur = sheet.byId.get(id) ?? sheet.byId.get('Normal');
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.basedOn ? sheet.byId.get(cur.basedOn) : undefined;
  }
  const out: StyleProps = {};
  for (const s of chain) Object.assign(out, changedProps(s));
  return out;
}

/** A stylesheet for the page: one rule per style, scoped to one editor. */
export function styleSheetCss(sheet: StyleSheet, scope: string, darkScope: string | null = null): string {
  const rules: string[] = [];
  for (const s of sheet.styles) {
    const look = pageStyleProps(sheet, s.id);
    const css = stylePropsToCss(look);
    // Direct formatting on a paragraph (its own style attribute) still wins, as in Word.
    if (css) rules.push(`${scope} [data-kw-style="${s.id}"] { ${css} }`);
    // The page here is always paper-white, so colours are shown as they are unless asked otherwise.
    const dark = darkScope && look.color ? darkModeColor(look.color) : null;
    if (dark) rules.push(`${darkScope} ${scope} [data-kw-style="${s.id}"] { color: ${dark} }`);
  }
  return rules.join('\n');
}

// ── Word ─────────────────────────────────────────────────────────────────

/** Word run and paragraph properties for a style (docx library units). */
export function stylePropsToDocx(p: StyleProps) {
  const run: Record<string, unknown> = {};
  if (p.font) run.font = p.font;
  if (p.sizePt) run.size = Math.round(p.sizePt * 2);
  if (p.bold !== undefined) run.bold = p.bold;
  if (p.italic !== undefined) run.italics = p.italic;
  if (p.underline) run.underline = {};
  if (p.color) run.color = p.color.slice(1).toUpperCase();
  if (p.allCaps) run.allCaps = true;
  if (p.smallCaps) run.smallCaps = true;
  const paragraph: Record<string, unknown> = {};
  if (p.align) paragraph.alignment = p.align === 'justify' ? 'both' : p.align === 'left' ? 'left' : p.align;
  const spacing: Record<string, number> = {};
  if (p.spaceBeforePt !== undefined) spacing.before = Math.round(p.spaceBeforePt * 20);
  if (p.spaceAfterPt !== undefined) spacing.after = Math.round(p.spaceAfterPt * 20);
  if (p.lineHeight) spacing.line = Math.round(p.lineHeight * 240);
  if (Object.keys(spacing).length) paragraph.spacing = spacing;
  const indent: Record<string, number> = {};
  if (p.indentLeftPt) indent.left = Math.round(p.indentLeftPt * 20);
  if (p.firstLinePt && p.firstLinePt > 0) indent.firstLine = Math.round(p.firstLinePt * 20);
  if (p.firstLinePt && p.firstLinePt < 0) indent.hanging = Math.round(-p.firstLinePt * 20);
  if (Object.keys(indent).length) paragraph.indent = indent;
  return { run, paragraph };
}

/** Built-ins the docx library already defines (with Word's look): overridden only when changed. */
const DOCX_DEFAULT_KEYS: Record<string, string> = {
  Normal: 'document', Title: 'title', Heading1: 'heading1', Heading2: 'heading2', Heading3: 'heading3',
  Heading4: 'heading4', Heading5: 'heading5', Heading6: 'heading6', ListParagraph: 'listParagraph',
};

/** The `styles` option for a Word document: changed built-ins, Word's missing built-ins, custom styles. */
export function docxStyles(saved: SavedStyles | null | undefined) {
  const sheet = buildStyleSheet(saved);
  const themed = sheet.theme.key !== 'kaiwriter';
  const changed = (id: string) => Boolean(saved?.styles[id]) || themed;
  const defaults: Record<string, unknown> = {};
  const paragraphStyles: unknown[] = [];
  for (const s of sheet.styles) {
    const key = DOCX_DEFAULT_KEYS[s.id];
    if (key) {
      if (!changed(s.id) && !(s.basedOn && saved?.styles[s.basedOn])) continue;
      // Word's built-ins are complete styles: write the full resolved look.
      defaults[key] = stylePropsToDocx(resolveStyle(sheet, s.id));
      continue;
    }
    const own = stylePropsToDocx(ownProps(sheet, s));
    if (s.id === 'Quote' || s.id === 'IntenseQuote') {
      // KaiWriter's quote look: grey text, indented, with a bar on the left.
      own.run = { color: '595959', ...own.run };
      own.paragraph = {
        indent: { left: 720, right: 720 },
        border: { left: { style: 'single', size: 18, color: 'BFBFBF', space: 8 } },
        ...own.paragraph,
      };
    }
    paragraphStyles.push({
      id: s.id,
      name: s.name,
      basedOn: s.basedOn ?? undefined,
      next: s.next ?? undefined,
      quickFormat: true,
      ...own,
    });
  }
  return { default: defaults, paragraphStyles };
}

/** A style's own settings plus the theme's (Word resolves "based on" itself). */
function ownProps(sheet: StyleSheet, s: StyleDef): StyleProps {
  const out: StyleProps = {};
  if (THEMED_HEADINGS.has(s.id) && sheet.theme.headingFont) out.font = sheet.theme.headingFont;
  return { ...out, ...s.props };
}
