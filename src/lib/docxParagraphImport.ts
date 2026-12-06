/**
 * Word paragraph indents, tab stops and tab characters, which mammoth drops.
 *
 * Before mammoth runs, each paragraph with indents or tab stops gets a marker
 * run at its start holding the format as KaiWriter paragraph CSS, and each tab
 * character becomes a marker. After the editor state is built, the markers are
 * swapped for the paragraph format and for tab nodes.
 */
import { buildParagraphStyle, type ParagraphFormat, type TabAlign, type TabLeader, type TabStop } from './paragraphFormat';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const TWIPS_PER_PX = 15;

export const PARA_MARK_START = '⁣KW-PARA:';
const PARA_MARK_END = '⁣';
export const TAB_MARK = '⁣KW-TAB⁣';

const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const childOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);

const ALIGNS: Record<string, TabAlign> = { left: 'left', start: 'left', center: 'center', right: 'right', end: 'right', decimal: 'decimal' };
const LEADERS: Record<string, TabLeader> = { dot: 'dot', middleDot: 'dot', hyphen: 'hyphen', underscore: 'underscore', heavy: 'underscore' };

const twipsToPx = (v: string | null) => {
  const n = Number(v);
  return v !== null && Number.isFinite(n) ? Math.round((n / TWIPS_PER_PX) * 10) / 10 : 0;
};

/** A paragraph's own indents and tab stops (pPr), as KaiWriter paragraph CSS; '' when it has none. */
export function paragraphCssFromPPr(pPr: Element | null): string {
  if (!pPr) return '';
  const fmt: Partial<ParagraphFormat> = {};
  const ind = childOf(pPr, 'ind');
  // List paragraphs take their indents from the list.
  if (ind && !childOf(pPr, 'numPr')) {
    const left = twipsToPx(attr(ind, 'left') ?? attr(ind, 'start'));
    const right = twipsToPx(attr(ind, 'right') ?? attr(ind, 'end'));
    const hanging = twipsToPx(attr(ind, 'hanging'));
    const first = twipsToPx(attr(ind, 'firstLine'));
    if (left > 0) fmt.indentLeft = left;
    if (right > 0) fmt.indentRight = right;
    if (hanging > 0) fmt.firstLine = -hanging;
    else if (first > 0) fmt.firstLine = first;
  }
  const tabsEl = childOf(pPr, 'tabs');
  if (tabsEl) {
    const tabs: TabStop[] = [];
    for (const t of Array.from(tabsEl.children)) {
      if (t.localName !== 'tab') continue;
      const align = ALIGNS[attr(t, 'val') ?? ''];
      const position = twipsToPx(attr(t, 'pos'));
      if (!align || position < 0) continue;
      const leader = LEADERS[attr(t, 'leader') ?? ''];
      tabs.push({ position, align, ...(leader ? { leader } : {}) });
    }
    if (tabs.length) fmt.tabs = tabs;
  }
  return Object.keys(fmt).length ? buildParagraphStyle(fmt) : '';
}

/** document.xml with paragraph-format and tab markers added; null when nothing needed one. */
export function markParagraphFormats(documentXml: string): string | null {
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) return null;
  let changed = false;
  const text = (value: string) => {
    const t = doc.createElementNS(W_NS, 'w:t');
    t.setAttribute('xml:space', 'preserve');
    t.textContent = value;
    return t;
  };
  for (const p of Array.from(body.getElementsByTagNameNS(W_NS, 'p'))) {
    const pPr = childOf(p, 'pPr');
    const css = paragraphCssFromPPr(pPr);
    if (!css) continue;
    const r = doc.createElementNS(W_NS, 'w:r');
    r.appendChild(text(`${PARA_MARK_START}${css}${PARA_MARK_END}`));
    if (pPr) pPr.after(r);
    else p.prepend(r);
    changed = true;
  }
  // Tab characters in runs (not the tab stop definitions in w:tabs).
  for (const tab of Array.from(body.getElementsByTagNameNS(W_NS, 'tab'))) {
    if (tab.parentElement?.localName !== 'r') continue;
    tab.replaceWith(text(TAB_MARK));
    changed = true;
  }
  return changed ? new XMLSerializer().serializeToString(doc) : null;
}

interface JsonNode { type: string; text?: string; children?: JsonNode[]; $?: Record<string, unknown>; [key: string]: unknown }

const PARA_RE = /⁣KW-PARA:([^⁣]*)⁣/;

/** Swap the markers in an editor state for paragraph formats and tab nodes. */
export function applyParagraphMarkers(stateJson: string): string {
  if (!stateJson.includes('KW-PARA:') && !stateJson.includes('KW-TAB')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };

  const splitTabs = (children: JsonNode[]): JsonNode[] => {
    const out: JsonNode[] = [];
    for (const c of children) {
      if (c.type !== 'text' || !c.text?.includes(TAB_MARK)) { out.push(c); continue; }
      c.text.split(TAB_MARK).forEach((piece, k) => {
        if (k > 0) out.push({ ...c, type: 'tab', text: '\t', detail: 2 });
        if (piece) out.push({ ...c, text: piece });
      });
    }
    return out;
  };

  /** Removes the first paragraph marker under a node; returns its CSS. */
  const takeMarker = (n: JsonNode): string | null => {
    if (n.type === 'text' && typeof n.text === 'string') {
      const m = PARA_RE.exec(n.text);
      if (!m) return null;
      n.text = n.text.replace(PARA_RE, '');
      return m[1];
    }
    for (const c of n.children ?? []) {
      // A nested block (a table cell's paragraph) keeps its own marker.
      if (c.children && c.type !== 'link' && c.type !== 'autolink' && c.type !== 'mark') continue;
      const css = takeMarker(c);
      if (css !== null) return css;
    }
    return null;
  };

  const walk = (n: JsonNode) => {
    if (!n.children) return;
    const isBlock = ['paragraph', 'heading', 'quote', 'listitem'].includes(n.type);
    if (isBlock) {
      const css = takeMarker(n);
      if (css) {
        const existing = typeof n.$?.kwPara === 'string' ? n.$.kwPara : '';
        n.$ = { ...(n.$ ?? {}), kwPara: existing ? `${existing}; ${css}` : css };
      }
    }
    n.children = splitTabs(n.children).filter((c) => !(c.type === 'text' && c.text === ''));
    n.children.forEach(walk);
  };
  walk(state.root);
  // Any marker left (in an unexpected place) is dropped rather than shown.
  return JSON.stringify(state).replace(/\u2063KW-PARA:[^\u2063]*\u2063/g, '');
}
