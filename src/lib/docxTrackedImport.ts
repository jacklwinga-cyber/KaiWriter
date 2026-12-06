/**
 * Word tracked changes → KaiWriter tracked changes.
 *
 * mammoth accepts every change (keeps insertions, drops deletions). Before it
 * runs, each insertion, deletion, formatting change and inserted or deleted
 * paragraph mark gets invisible marker runs (deleted text becomes ordinary
 * text between markers). After conversion, the marked content is wrapped in
 * tracked insert, delete and format nodes, by the same author and date.
 */
import { runCssFromRPr } from './docxRunImport';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MARK = '⁣';
const MARK_RE = /⁣KW-TC:([^⁣]*)⁣|⁣KW-TCEND⁣/g;

const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
const childOf = (el: Element | null | undefined, local: string) => (el ? Array.from(el.children).find((c) => c.localName === local) ?? null : null);
const on = (el: Element | null) => !!el && !['0', 'false', 'off'].includes(attr(el, 'val') ?? '');

/** Lexical text format bits from a Word run's properties. */
function formatBits(rPr: Element | null): number {
  if (!rPr) return 0;
  let bits = 0;
  if (on(childOf(rPr, 'b'))) bits |= 1;
  if (on(childOf(rPr, 'i'))) bits |= 2;
  if (on(childOf(rPr, 'strike'))) bits |= 4;
  const u = attr(childOf(rPr, 'u'), 'val');
  if (childOf(rPr, 'u') && u !== 'none') bits |= 8;
  const va = attr(childOf(rPr, 'vertAlign'), 'val');
  if (va === 'subscript') bits |= 32;
  if (va === 'superscript') bits |= 64;
  return bits;
}

function info(el: Element): string {
  const date = Date.parse(attr(el, 'date') ?? '');
  return `${encodeURIComponent(attr(el, 'author') ?? '')}|${Number.isFinite(date) ? date : ''}`;
}

/** document.xml with tracked changes marked (and deleted text kept); null when it has none. */
export function markTrackedChanges(documentXml: string): string | null {
  if (!/<w:(ins|del|moveFrom|moveTo|rPrChange)\b/.test(documentXml)) return null;
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) return null;
  const markerRun = (text: string) => {
    const r = doc.createElementNS(W_NS, 'w:r');
    const t = doc.createElementNS(W_NS, 'w:t');
    t.setAttribute('xml:space', 'preserve');
    t.textContent = `${MARK}${text}${MARK}`;
    r.appendChild(t);
    return r;
  };
  let changed = false;

  // Inserted and deleted runs (moves count as a deletion and an insertion).
  for (const local of ['ins', 'del', 'moveTo', 'moveFrom']) {
    for (const el of Array.from(body.getElementsByTagNameNS(W_NS, local))) {
      // A paragraph mark's change sits in pPr/rPr; handled below.
      if (el.parentElement?.localName === 'rPr') continue;
      const kind = local === 'ins' || local === 'moveTo' ? 'i' : 'd';
      if (kind === 'd') {
        for (const dt of Array.from(el.getElementsByTagNameNS(W_NS, 'delText'))) {
          const t = doc.createElementNS(W_NS, 'w:t');
          t.setAttribute('xml:space', 'preserve');
          t.textContent = dt.textContent;
          dt.replaceWith(t);
        }
      }
      el.before(markerRun(`KW-TC:${kind}|${info(el)}`));
      el.after(markerRun('KW-TCEND'));
      el.replaceWith(...Array.from(el.childNodes));
      changed = true;
    }
  }

  // Formatting changes: the run's old formatting.
  for (const change of Array.from(body.getElementsByTagNameNS(W_NS, 'rPrChange'))) {
    const run = change.parentElement?.parentElement;
    if (run?.localName !== 'r' || run.parentElement?.localName === 'rPr') continue;
    const old = childOf(change, 'rPr');
    run.before(markerRun(`KW-TC:f|${info(change)}|${formatBits(old)}|${encodeURIComponent(runCssFromRPr(old))}`));
    run.after(markerRun('KW-TCEND'));
    change.remove();
    changed = true;
  }

  // Inserted or deleted paragraph marks: a marker at the end of the paragraph.
  for (const p of Array.from(body.getElementsByTagNameNS(W_NS, 'p'))) {
    const rPr = childOf(childOf(p, 'pPr'), 'rPr');
    const mark = childOf(rPr, 'ins') ?? childOf(rPr, 'del');
    if (!mark) continue;
    p.appendChild(markerRun(`KW-TC:${mark.localName === 'ins' ? 'pi' : 'pd'}|${info(mark)}`));
    changed = true;
  }
  return changed ? new XMLSerializer().serializeToString(doc) : null;
}

interface JsonNode { type: string; text?: string; children?: JsonNode[]; [key: string]: unknown }

const BLOCKS = new Set(['paragraph', 'heading', 'quote', 'listitem']);

/** Wrap marked content in tracked change nodes and remove the markers. */
export function applyTrackedMarkers(stateJson: string): string {
  if (!stateJson.includes('KW-TC')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };

  const change = (spec: string): JsonNode | null => {
    const [kind, author, date, oldFormat, oldStyle] = spec.split('|');
    const base = { version: 1, author: decodeURIComponent(author ?? ''), date: Number(date) || Date.now(), direction: null, format: '', indent: 0, children: [] as JsonNode[] };
    if (kind === 'i') return { type: 'tracked-insert', ...base };
    if (kind === 'd') return { type: 'tracked-delete', ...base };
    if (kind === 'f') return { type: 'tracked-format', ...base, oldFormat: Number(oldFormat) || 0, oldStyle: decodeURIComponent(oldStyle ?? '') };
    if (kind === 'pi' || kind === 'pd') return { type: kind === 'pi' ? 'tracked-insert' : 'tracked-delete', ...base, children: [{ type: 'para-mark', version: 1 }] };
    return null;
  };

  /** Inline children with changes wrapped; `open` is the change still collecting content. */
  const inline = (children: JsonNode[]): JsonNode[] => {
    const out: JsonNode[] = [];
    let open: JsonNode | null = null;
    const push = (n: JsonNode) => (open ? open.children!.push(n) : out.push(n));
    for (const child of children) {
      if (child.type === 'text' && child.text?.includes(MARK + 'KW-TC')) {
        const text = child.text;
        let last = 0;
        for (const m of text.matchAll(MARK_RE)) {
          if (m.index! > last) push({ ...child, text: text.slice(last, m.index) });
          last = m.index! + m[0].length;
          if (m[1] === undefined) { open = null; continue; }
          const node = change(m[1]);
          if (!node) continue;
          if (node.children!.length) { open = null; out.push(node); continue; } // paragraph mark
          out.push(node);
          open = node;
        }
        if (last < text.length) push({ ...child, text: text.slice(last) });
        continue;
      }
      if (child.children && !BLOCKS.has(child.type)) child.children = inline(child.children);
      push(child);
    }
    // Empty changes go; a paragraph mark change stays at the end of its paragraph.
    const kept = out.filter((n) => !(n.type?.startsWith('tracked-') && !n.children?.length));
    const marks = kept.filter((n) => n.children?.some((c) => c.type === 'para-mark'));
    return [...kept.filter((n) => !marks.includes(n)), ...marks];
  };

  const walk = (n: JsonNode) => {
    if (!n.children) return;
    if (BLOCKS.has(n.type) && !n.children.some((c) => BLOCKS.has(c.type) || c.type === 'list')) {
      n.children = inline(n.children);
      return;
    }
    n.children.forEach(walk);
  };
  walk(state.root);
  return JSON.stringify(state).replace(/⁣KW-TC(?::[^⁣]*|END)⁣/g, '');
}
