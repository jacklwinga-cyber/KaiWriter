/**
 * Word paragraph styles on import: which built-in styles KaiWriter keeps by
 * name (Title, Subtitle, Intense Quote, Caption, No Spacing), and the
 * document's custom styles with their formatting, based-on and next style.
 * mammoth marks styled paragraphs with a "kwstyle-<id>" class; the importer
 * puts the style back on the paragraph.
 */
import { BUILT_IN_STYLES, cleanProps, type SavedStyles, type StyleBlock, type StyleProps } from './documentStyles';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const child = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);

/** Built-ins kept by name: Word style id → the HTML mammoth should write. */
const KEPT_BUILT_INS: Record<string, string> = {
  Title: 'p',
  Subtitle: 'p',
  Quote: 'blockquote > p',
  IntenseQuote: 'blockquote > p',
  Caption: 'p',
  NoSpacing: 'p',
};

const ID_RE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const toggle = (el: Element | null) => (el ? attr(el, 'val') !== 'false' && attr(el, 'val') !== '0' : undefined);

function runProps(rPr: Element | null): StyleProps {
  if (!rPr) return {};
  const p: StyleProps = {};
  const font = attr(child(rPr, 'rFonts'), 'ascii');
  if (font) p.font = font;
  const sz = Number(attr(child(rPr, 'sz'), 'val'));
  if (sz > 0) p.sizePt = sz / 2;
  const b = toggle(child(rPr, 'b')); if (b !== undefined) p.bold = b;
  const i = toggle(child(rPr, 'i')); if (i !== undefined) p.italic = i;
  const u = attr(child(rPr, 'u'), 'val'); if (u) p.underline = u !== 'none';
  const color = attr(child(rPr, 'color'), 'val');
  if (color && /^[0-9a-f]{6}$/i.test(color)) p.color = `#${color.toLowerCase()}`;
  if (toggle(child(rPr, 'caps'))) p.allCaps = true;
  if (toggle(child(rPr, 'smallCaps'))) p.smallCaps = true;
  return p;
}

function paragraphProps(pPr: Element | null): StyleProps {
  if (!pPr) return {};
  const p: StyleProps = {};
  const jc = attr(child(pPr, 'jc'), 'val');
  if (jc === 'center' || jc === 'right' || jc === 'left') p.align = jc;
  if (jc === 'both' || jc === 'distribute') p.align = 'justify';
  if (jc === 'start') p.align = 'left';
  if (jc === 'end') p.align = 'right';
  const spacing = child(pPr, 'spacing');
  const before = attr(spacing, 'before'); if (before !== null) p.spaceBeforePt = Number(before) / 20;
  const after = attr(spacing, 'after'); if (after !== null) p.spaceAfterPt = Number(after) / 20;
  const line = Number(attr(spacing, 'line'));
  const rule = attr(spacing, 'lineRule');
  if (line > 0 && (!rule || rule === 'auto')) p.lineHeight = Math.round((line / 240) * 100) / 100;
  const ind = child(pPr, 'ind');
  const left = attr(ind, 'left') ?? attr(ind, 'start'); if (left !== null) p.indentLeftPt = Number(left) / 20;
  const first = attr(ind, 'firstLine'); if (first !== null) p.firstLinePt = Number(first) / 20;
  const hanging = attr(ind, 'hanging'); if (hanging !== null) p.firstLinePt = -Number(hanging) / 20;
  return p;
}

export interface DocxStyleImport {
  /** Extra mammoth style-map lines. */
  styleMap: string[];
  /** Custom styles to keep in the document (null if none). */
  saved: SavedStyles | null;
}

/** Paragraph style ids the document's paragraphs use. */
export function usedParagraphStyles(documentXml: string): Set<string> {
  return new Set(Array.from(documentXml.matchAll(/<w:pStyle w:val="([^"]+)"/g), (m) => m[1]));
}

/**
 * Read styles.xml. Custom styles are those Word marks as custom, plus any
 * other style the document uses that KaiWriter has no built-in for.
 */
/** Whether a paragraph style (or one it is based on) carries list numbering. */
function numbersParagraphs(id: string, idOf: Map<string, Element>): boolean {
  for (let cur: string | null = id, n = 0; cur && n < 10; n += 1) {
    const numId = attr(child(child(child(idOf.get(cur), 'pPr'), 'numPr'), 'numId'), 'val');
    if (numId !== null) return numId !== '0';
    cur = attr(child(idOf.get(cur), 'basedOn'), 'val');
  }
  return false;
}

export function readDocxStyles(stylesXml: string, used: Set<string> = new Set()): DocxStyleImport {
  const doc = new DOMParser().parseFromString(stylesXml, 'application/xml');
  const styleMap: string[] = [];
  const saved: SavedStyles = { version: 1, styles: {} };
  const builtInIds = new Set(BUILT_IN_STYLES.map((s) => s.id));
  const quote = (name: string) => name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const all = Array.from(doc.getElementsByTagNameNS(W_NS, 'style')).filter((s) => attr(s, 'type') === 'paragraph');
  const idOf = new Map(all.map((s) => [attr(s, 'styleId') ?? '', s]));

  for (const s of all) {
    const id = attr(s, 'styleId') ?? '';
    const name = attr(child(s, 'name'), 'val') ?? id;
    if (!ID_RE.test(id) || !name) continue;
    if (KEPT_BUILT_INS[id]) {
      styleMap.push(`p[style-name='${quote(name)}'] => ${KEPT_BUILT_INS[id]}.kwstyle-${id}:fresh`);
      continue;
    }
    if ((attr(s, 'customStyle') !== '1' && !used.has(id)) || builtInIds.has(id)) continue;
    // A style that numbers its paragraphs ("List Bullet", "List Number"…) makes a list:
    // mapping it to a plain paragraph would hide the list from the converter.
    if (numbersParagraphs(id, idOf)) continue;
    // Custom styles: their block follows what they're based on (a heading stays a heading).
    let block: StyleBlock = 'p';
    for (let curId: string | null = id, n = 0; curId && n < 10; n += 1) {
      const m = /^Heading([1-6])$/.exec(curId);
      if (m) { block = `h${m[1]}` as StyleBlock; break; }
      if (/^(Intense)?Quote$/.test(curId)) { block = 'quote'; break; }
      curId = attr(child(idOf.get(curId), 'basedOn'), 'val');
    }
    const tag = block === 'p' ? 'p' : block === 'quote' ? 'blockquote > p' : block;
    styleMap.push(`p[style-name='${quote(name)}'] => ${tag}.kwstyle-${id}:fresh`);
    const basedOn = attr(child(s, 'basedOn'), 'val');
    const next = attr(child(s, 'next'), 'val');
    saved.styles[id] = {
      name: name.slice(0, 80),
      block,
      basedOn: basedOn && (idOf.has(basedOn) || builtInIds.has(basedOn)) ? basedOn : 'Normal',
      next: next && next !== id ? next : null,
      props: cleanProps({ ...paragraphProps(child(s, 'pPr')), ...runProps(child(s, 'rPr')) }),
    };
  }
  // Custom styles based on Word styles KaiWriter doesn't have: based on Normal instead.
  for (const def of Object.values(saved.styles)) {
    if (def.basedOn && !builtInIds.has(def.basedOn) && !saved.styles[def.basedOn]) def.basedOn = 'Normal';
    if (def.next && !builtInIds.has(def.next) && !saved.styles[def.next]) def.next = null;
  }
  return { styleMap, saved: Object.keys(saved.styles).length ? saved : null };
}
