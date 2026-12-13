/**
 * Word references on import: fields (SEQ captions, REF / PAGEREF / NOTEREF
 * cross-references, the TOC), footnotes and endnotes, and bookmarks.
 *
 * mammoth drops field results and turns notes into a list at the end, so:
 *  1. before mammoth, each field in document.xml becomes a marker run;
 *  2. in mammoth's HTML, note references and bookmarks become markers;
 *  3. in the editor state, markers become reference nodes (dates become their text), and cross-references
 *     are tied to what their Word bookmarks point at.
 */
import { UK_DATE } from './dateFormat';
import { formulaFromWord, normalizeFormulaField } from '../components/editor/table/tableFormula';
import { ommlToLatex } from './equations';
import { BOOKMARK_NAME, isCaptionLabel, newReferenceId, type CrossRefShow, type CrossRefTarget, type TocEntry } from './references';

const MARK = '\u2063';
const MARK_RE = /\u2063KWR\|([^\u2063]*)\u2063/g;

function marker(...parts: string[]): string {
  return `${MARK}KWR|${parts.map((p) => encodeURIComponent(p)).join('|')}${MARK}`;
}
const markerRun = (...parts: string[]) => `<w:r><w:t xml:space="preserve">${marker(...parts)}</w:t></w:r>`;

const unescapeXml = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const runTexts = (xml: string) => [...xml.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)].map((m) => unescapeXml(m[1])).join('');

/** The marker for a field KaiWriter understands; null for any other field. */
function fieldMarker(instruction: string, cached: string): string | null {
  const instr = instruction.trim();
  const date = /^(DATE|TIME)\b/i.exec(instr);
  if (date) return markerRun('date', /\\@\s*"([^"]*)"/.exec(instr)?.[1] ?? (date[1].toUpperCase() === 'TIME' ? 'HH:mm' : UK_DATE), cached);
  // Table formulas ({ = SUM(ABOVE) \# "0.00" }) KaiWriter can recalculate.
  const formula = formulaFromWord(instr);
  if (formula) return markerRun('formula', formula.formula, cached, formula.format);
  const seq = /^SEQ\s+("?)([^\s"\\]+)\1/i.exec(instr);
  if (seq) return markerRun('seq', seq[2], cached);
  const ref = /^(REF|PAGEREF|NOTEREF)\s+([^\s\\]+)/i.exec(instr);
  if (ref) return markerRun(ref[1].toLowerCase(), ref[2], cached);
  return null;
}

/** document.xml with fields KaiWriter understands swapped for markers; null when there are none. */
export function markReferenceFields(documentXml: string): string | null {
  let changed = false;
  // Word equations (mammoth drops them): on their own line (oMathPara) or in the text (oMath).
  const equation = (omml: string, display: boolean) => {
    changed = true;
    const latex = ommlToLatex(omml);
    return latex ? markerRun('eq', latex, display ? '1' : '0') : '';
  };
  documentXml = documentXml
    .replace(/<m:oMathPara\b[\s\S]*?<\/m:oMathPara>/g, (m) => equation(m, true))
    .replace(/<m:oMath\b[\s\S]*?<\/m:oMath>/g, (m) => equation(m, false));
  // Simple fields: <w:fldSimple w:instr="…">result runs</w:fldSimple>.
  let xml = documentXml.replace(/<w:fldSimple\b([^>]*?)(\/>|>([\s\S]*?)<\/w:fldSimple>)/g, (_whole, attrs: string, _end: string, inner: string | undefined) => {
    const instr = unescapeXml(/w:instr="([^"]*)"/.exec(attrs)?.[1] ?? '');
    const m = fieldMarker(instr, runTexts(inner ?? ''));
    changed = true;
    // Unknown fields keep their result as plain runs (mammoth would drop it).
    return m ?? (inner ?? '');
  });

  // Complex fields: begin, instrText, separate, result, end (may nest; the TOC spans paragraphs).
  interface Open { start: number; pStart: number; instr: string; cached: string; inResult: boolean; sameParagraph: boolean }
  const edits: Array<{ from: number; to: number; text: string }> = [];
  const stack: Open[] = [];
  let pStart = 0;
  const token = /<w:p\b[^>]*\/>|<w:p\b[^>]*>|<\/w:p>|<w:r\b[^>]*\/>|<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
  for (let m = token.exec(xml); m; m = token.exec(xml)) {
    const t = m[0];
    if (t.startsWith('<w:p')) { if (!t.endsWith('/>')) pStart = m.index; continue; }
    if (t === '</w:p>') { for (const f of stack) f.sameParagraph = false; continue; }
    // A run can hold several field parts (begin, instruction, separate…): take them in order.
    const parts = [...t.matchAll(/<w:fldChar\b[^>]*w:fldCharType="(begin|separate|end)"[^>]*\/?>|<w:instrText(?:\s[^>]*)?>([^<]*)<\/w:instrText>/g)];
    if (!parts.length) {
      const top = stack[stack.length - 1];
      if (top?.inResult) top.cached += runTexts(t);
      continue;
    }
    for (const part of parts) {
      const kind = part[1];
      if (kind === 'begin') { stack.push({ start: m.index, pStart, instr: '', cached: '', inResult: false, sameParagraph: true }); continue; }
      const top = stack[stack.length - 1];
      if (!top) continue;
      if (kind === 'separate') { top.inResult = true; continue; }
      if (kind === 'end') {
        const f = stack.pop()!;
        if (stack.length) continue; // nested inside another field
        const end = m.index + t.length;
        const toc = /^\s*TOC\b/i.exec(f.instr);
        if (toc) {
          const levels = /\\o\s+"\d+-(\d+)"/.exec(f.instr)?.[1] ?? '3';
          const close = xml.indexOf('</w:p>', end);
          const to = close < 0 ? end : close + '</w:p>'.length;
          edits.push({ from: f.pStart, to, text: `<w:p>${markerRun('toc', levels)}</w:p>` });
        } else if (f.sameParagraph) {
          const run = fieldMarker(f.instr, f.cached);
          if (run) edits.push({ from: f.start, to: end, text: run });
        }
        continue;
      }
      if (part[2] !== undefined && !top.inResult) top.instr += unescapeXml(part[2]);
    }
  }
  for (const e of edits.reverse()) xml = xml.slice(0, e.from) + e.text + xml.slice(e.to);
  return changed || edits.length ? xml : null;
}

/** mammoth's HTML with notes and bookmarks swapped for markers. */
export function markReferenceHtml(html: string): string {
  if (!/footnote-|endnote-|<a id=/.test(html)) return html;
  const dom = new DOMParser().parseFromString(html, 'text/html');
  // Footnote and endnote bodies (mammoth puts them in a list at the end).
  const bodies = new Map<string, string>();
  dom.querySelectorAll('li[id^="footnote-"], li[id^="endnote-"]').forEach((li) => {
    li.querySelectorAll('a[href^="#footnote-ref-"], a[href^="#endnote-ref-"]').forEach((a) => a.remove());
    const paragraphs = Array.from(li.querySelectorAll('p'));
    const text = (paragraphs.length ? paragraphs.map((p) => p.textContent ?? '') : [li.textContent ?? '']).map((s) => s.trim()).join('\n');
    bodies.set(li.id, text);
    const list = li.parentElement;
    li.remove();
    if (list && (list.tagName === 'OL' || list.tagName === 'UL') && !list.children.length) list.remove();
  });
  dom.querySelectorAll('a[href^="#footnote-"], a[href^="#endnote-"]').forEach((a) => {
    const id = (a.getAttribute('href') ?? '').slice(1);
    if (!bodies.has(id)) return;
    const kind = id.startsWith('endnote-') ? 'endnote' : 'footnote';
    const holder = a.parentElement?.tagName === 'SUP' && a.parentElement.childNodes.length === 1 ? a.parentElement : a;
    holder.replaceWith(dom.createTextNode(marker('note', kind, bodies.get(id) ?? '')));
  });
  // Bookmarks: hidden ones (_Ref…, _Toc…) are kept as places that fields may point to;
  // named ones outside headings become bookmarks (in headings they stay heading anchors).
  dom.querySelectorAll('a[id]:not([href])').forEach((a) => {
    const id = a.id;
    if (!id || id === '_GoBack') return;
    const inHeading = Boolean(a.closest('h1, h2, h3, h4, h5, h6'));
    if (id.startsWith('_')) a.replaceWith(dom.createTextNode(marker('hb', id)), ...Array.from(a.childNodes));
    else if (!inHeading && BOOKMARK_NAME.test(id)) a.replaceWith(dom.createTextNode(marker('bm', id)), ...Array.from(a.childNodes));
  });
  return dom.body.innerHTML;
}

interface JsonNode { type: string; text?: string; children?: JsonNode[]; $?: Record<string, unknown>; [key: string]: unknown }

const BLOCKS = new Set(['paragraph', 'heading', 'quote', 'listitem']);

/** Swaps reference markers in an editor state for reference nodes. */
export function applyReferenceMarkers(stateJson: string): string {
  if (!stateJson.includes('KWR|')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };

  // 1. Split text nodes at markers into placeholder nodes.
  const split = (n: JsonNode): JsonNode[] => {
    if (n.type !== 'text' || !n.text?.includes(MARK)) return [n];
    const out: JsonNode[] = [];
    let last = 0;
    for (const m of n.text.matchAll(MARK_RE)) {
      if (m.index! > last) out.push({ ...n, text: n.text.slice(last, m.index) });
      out.push({ type: '__kwr', parts: m[1].split('|').map((p) => { try { return decodeURIComponent(p); } catch { return p; } }), format: n.format, style: n.style });
      last = m.index! + m[0].length;
    }
    if (last < n.text.length) out.push({ ...n, text: n.text.slice(last) });
    return out;
  };
  const splitAll = (n: JsonNode) => {
    if (!n.children) return;
    n.children = n.children.flatMap(split);
    n.children.forEach(splitAll);
  };
  splitAll(state.root);

  // 2. Notes, captions and bookmarks; where each hidden Word bookmark points.
  type Place = { target: CrossRefTarget | null; block: JsonNode; holder: JsonNode; node: JsonNode };
  const hidden = new Map<string, Place>();
  const userBookmarks = new Set<string>();
  const headingAnchors = new Set<string>();
  const refs: Array<{ holder: JsonNode; node: JsonNode }> = [];
  const textNode = (src: JsonNode, text: string): JsonNode => ({ type: 'text', text, detail: 0, format: typeof src.format === 'number' ? src.format : 0, mode: 'normal', style: typeof src.style === 'string' ? src.style : '', version: 1 });
  const idFrom = (name: string, prefix: string) => (name.startsWith(prefix) && /^[\w-]{1,32}$/.test(name.slice(prefix.length)) ? name.slice(prefix.length) : null);

  const visitBlock = (block: JsonNode, holder: JsonNode) => {
    if (block.type === 'heading' && typeof block.$?.kwAnchor === 'string') headingAnchors.add(block.$.kwAnchor);
    const pending: string[] = [];
    for (let i = 0; i < (holder.children ?? []).length; i += 1) {
      const c = holder.children![i];
      if (c.children && !BLOCKS.has(c.type)) { visitBlock(block, c); continue; }
      if (c.type !== '__kwr') continue;
      const [kind, a = '', b = '', d = ''] = c.parts as string[];
      if (kind === 'hb') {
        pending.push(a);
        hidden.set(a, { target: block.type === 'heading' ? { kind: 'heading', id: '' } : null, block, holder, node: c });
      } else if (kind === 'bm') {
        userBookmarks.add(a);
        holder.children![i] = { type: 'bookmark', version: 1, name: a };
      } else if (kind === 'note') {
        const name = pending.pop();
        const id = (name && idFrom(name, '_Refn_')) ?? newReferenceId();
        if (name) hidden.get(name)!.target = { kind: 'note', id };
        holder.children![i] = { type: 'note', version: 1, kind: a === 'endnote' ? 'endnote' : 'footnote', noteId: id, text: b.slice(0, 5000) };
      } else if (kind === 'seq') {
        if (!isCaptionLabel(a)) { holder.children![i] = textNode(c, b); continue; }
        const own = pending.map((n) => idFrom(n, '_Refcn_') ?? idFrom(n, '_Refct_')).find(Boolean);
        const id = own ?? newReferenceId();
        for (const n of pending) hidden.get(n)!.target = { kind: 'caption', id };
        pending.length = 0;
        holder.children![i] = { type: 'caption-number', version: 1, label: a, captionId: id };
      } else if (kind === 'formula') {
        const field = normalizeFormulaField({ formula: a, format: d });
        holder.children![i] = field ? { ...textNode(c, b), mode: 'token', $: { kwFormula: field } } : textNode(c, b);
      } else if (kind === 'date') {
        // The date as Word last showed it (this editor has no date field).
        holder.children![i] = textNode(c, b);
      } else if (kind === 'eq') {
        holder.children![i] = { type: 'equation', version: 1, latex: a.slice(0, 4000), display: b === '1' };
      } else if (kind === 'ref' || kind === 'pageref' || kind === 'noteref') {
        refs.push({ holder, node: c });
      }
    }
    // Hidden bookmarks after the caption number in the same caption (Word's "entire caption").
    const caption = (holder.children ?? []).find((c) => c.type === 'caption-number');
    if (caption) for (const n of pending) hidden.get(n)!.target = { kind: 'caption', id: caption.captionId as string };
  };
  const walk = (n: JsonNode) => {
    for (const c of n.children ?? []) {
      if (BLOCKS.has(c.type)) visitBlock(c, c);
      else walk(c);
    }
  };
  walk(state.root);

  // 3. Cross-references, now that every target is known.
  for (const { holder, node } of refs) {
    const [kind, name, cached = ''] = node.parts as string[];
    let target: CrossRefTarget | null = null;
    let show: CrossRefShow = kind === 'pageref' ? 'page' : 'text';
    if (userBookmarks.has(name)) target = { kind: 'bookmark', id: name };
    else if (headingAnchors.has(name)) target = { kind: 'heading', id: name };
    else {
      const place = hidden.get(name);
      if (place?.target?.kind === 'heading') {
        // A heading Word bookmarked: give it an anchor to point to.
        const anchor = typeof place.block.$?.kwAnchor === 'string' ? place.block.$.kwAnchor : name.replace(/^_+/, '').replace(/[^\w-]/g, '').slice(0, 40);
        if (/^[A-Za-z]/.test(anchor)) {
          place.block.$ = { ...(place.block.$ ?? {}), kwAnchor: anchor };
          target = { kind: 'heading', id: anchor };
        }
      } else if (place?.target) target = place.target;
      else if (place) {
        // A place in ordinary text: keep it as a bookmark.
        const bookmark = name.replace(/^_+/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
        if (BOOKMARK_NAME.test(bookmark)) {
          Object.assign(place.node, { type: 'bookmark', version: 1, name: bookmark });
          delete place.node.parts;
          userBookmarks.add(bookmark);
          target = { kind: 'bookmark', id: bookmark };
        }
      }
    }
    if (target && kind !== 'pageref') {
      if (target.kind === 'note') show = 'number';
      else if (target.kind === 'caption') show = /^\d+$/.test(cached.trim()) ? 'number' : /^(Figure|Table|Equation)\s+\d+$/.test(cached.trim()) ? 'labelNumber' : 'text';
    }
    const i = holder.children!.indexOf(node);
    holder.children![i] = target ? { type: 'cross-ref', version: 1, target, show, cached: cached.slice(0, 500) } : textNode(node, cached);
  }

  // 4. Tables of contents; leftover markers go.
  const headings: TocEntry[] = [];
  const collect = (n: JsonNode) => {
    for (const c of n.children ?? []) {
      if (c.type === 'heading') headings.push({ level: Number(String(c.tag ?? 'h1').slice(1)) || 1, text: plain(c).trim(), anchor: typeof c.$?.kwAnchor === 'string' ? c.$.kwAnchor : null, page: '' });
      else if (c.children) collect(c);
    }
  };
  collect(state.root);
  const tidy = (n: JsonNode) => {
    if (!n.children) return;
    const out: JsonNode[] = [];
    for (const c of n.children) {
      const tocMark = BLOCKS.has(c.type) ? c.children?.find((x) => x.type === '__kwr' && (x.parts as string[])[0] === 'toc') : undefined;
      if (tocMark && n === state.root) {
        const levels = Math.min(6, Math.max(1, Number((tocMark.parts as string[])[1]) || 3));
        // Word's "Contents" title above the table: the table shows its own.
        const prev = out[out.length - 1];
        if (prev && /^(table of )?contents$/i.test(plain(prev).replace(/\u2063[^\u2063]*\u2063/g, '').trim())) out.pop();
        out.push({ type: 'toc', version: 1, levels, entries: headings.filter((h) => h.level <= levels && h.text) });
        continue;
      }
      if (c.type === '__kwr') continue;
      tidy(c);
      out.push(c);
    }
    n.children = out;
  };
  tidy(state.root);
  return JSON.stringify(state);
}

function plain(n: JsonNode): string {
  if (n.type === 'text') return n.text ?? '';
  if (n.type === 'tab') return '\t';
  return (n.children ?? []).map(plain).join('');
}
