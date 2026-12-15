import { MAX_TABLE_NESTING, tableNestingDepth } from './wordPreflight';
/**
 * Word import fidelity: what mammoth drops, put back.
 *
 * Before conversion (on the main thread, because the passes need DOMParser,
 * which workers lack), document.xml gets invisible markers for paragraph
 * formats, character formats, fields, notes, comments and picture layout,
 * and styles.xml gives a style map. The conversion worker then runs as
 * before. Afterwards the markers in the editor state become paragraph CSS,
 * text styles, reference nodes, comment marks and picture layouts; table
 * widths and shading and list formats come straight from the XML.
 *
 * Every pass is optional: if one fails, the document opens as it did before.
 * Nothing leaves the device.
 */
import { applyDrawingMarkers, markWordDrawings } from './docxDrawingImport';
import { openDocumentArchive } from './safeArchive';
import { readDocxStyles, usedParagraphStyles } from './docxStyleImport';
import type { SavedStyles } from './documentStyles';
import { markParagraphFormats, applyParagraphMarkers } from './docxParagraphImport';
import { markRunFormats, applyRunMarkers } from './docxRunImport';
import { markImageLayouts, applyImageMarkers } from './docxImageImport';
import { markReferenceFields, markReferenceHtml, applyReferenceMarkers } from './docxReferenceImport';
import { markComments, readWordComments, applyCommentMarkers, type ImportedComment } from './docxCommentImport';
import { readDocxListFormats, type DocxListFormat } from './docxListImport';
import { applyStyleNumbering } from './docxStyleNumbering';
import { listStyleInfo } from '../components/editor/lists/listStyles';
import { applySectionMarkers, evenAndOddHeaders, readWordSections, sectionBreaks, type WordSection } from './docxSectionImport';
import type { SectionBreakInfo } from './sections';

export type { ImportedComment };

export interface DocxPrepared {
  /** The file to convert (with markers), or the original when nothing was marked. */
  bytes: ArrayBuffer;
  /** Extra mammoth style map lines (Word paragraph styles). */
  styleMap: string[];
  savedStyles: SavedStyles | null;
  wordComments: ReturnType<typeof readWordComments>;
  tables: DocxTableProps[];
  lists: DocxListFormat[];
  /** Word sections, in order (the first is the document's page layout). */
  sections: WordSection[];
  breaks: SectionBreakInfo[];
  /** Word's "Different Odd & Even Pages". */
  evenAndOdd?: boolean;
  /** document.xml as Word wrote it (for the import report), when it was marked. */
  sourceXml?: string;
}

const NOTHING = (bytes: ArrayBuffer): DocxPrepared => ({ bytes, styleMap: [], savedStyles: null, wordComments: [], tables: [], lists: [], sections: [], breaks: [] });

/** Read styles, tables and lists, and mark document.xml, before conversion. */
export async function prepareDocx(bytes: ArrayBuffer): Promise<DocxPrepared> {
  try {
    const zip = await openDocumentArchive(bytes.slice(0));
    const read = (name: string) => zip.file(name)?.async('string') ?? Promise.resolve(undefined);
    // eslint-disable-next-line prefer-const -- only documentXml is reassigned
    let [documentXml, stylesXml, numberingXml, commentsXml, extendedXml] = await Promise.all([
      read('word/document.xml'), read('word/styles.xml'), read('word/numbering.xml'), read('word/comments.xml'), read('word/commentsExtended.xml'),
    ]);
    // The worker's safety check rejects these; don't parse them here.
    if (!documentXml || /<!DOCTYPE|<!ENTITY/i.test(documentXml) || tableNestingDepth(documentXml) > MAX_TABLE_NESTING) return NOTHING(bytes);
    const out = NOTHING(bytes);
    const wordXml = documentXml;
    // Lists whose numbering comes from a paragraph style ("List Bullet", "List Number"…).
    try { documentXml = applyStyleNumbering(documentXml, stylesXml) ?? documentXml; } catch { /* plain paragraphs */ }
    try {
      const styles = stylesXml ? readDocxStyles(stylesXml, usedParagraphStyles(documentXml)) : null;
      if (styles) { out.styleMap = styles.styleMap; out.savedStyles = styles.saved; }
    } catch { /* default styles */ }
    try { out.tables = readDocxTableProperties(documentXml); } catch { /* keep mammoth's tables */ }
    try { if (numberingXml) out.lists = readDocxListFormats(documentXml, numberingXml); } catch { /* keep mammoth's lists */ }
    try { if (commentsXml) out.wordComments = readWordComments(commentsXml, extendedXml ?? null); } catch { /* no comments */ }

    let xml = documentXml;
    try {
      const rels = await read('word/_rels/document.xml.rels');
      const names = Object.keys(zip.files).filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n)).slice(0, 40);
      const parts = new Map<string, string>();
      for (const n of names) parts.set(n, await zip.file(n)!.async('string'));
      const found = readWordSections(xml, rels, parts);
      out.sections = found.sections;
      out.breaks = sectionBreaks(found.sections);
      out.evenAndOdd = evenAndOddHeaders(await read('word/settings.xml'));
      if (found.xml) xml = found.xml;
    } catch { /* one section */ }
    const pass = (fn: (x: string) => string | null) => { try { xml = fn(xml) ?? xml; } catch { /* skip this pass */ } };
    // Text boxes, shapes and charts first, before other passes put markers in their text.
    try { const charts = await readCharts(zip, xml, await read('word/_rels/document.xml.rels')); pass((x) => markWordDrawings(x, charts)); } catch { /* keep mammoth's text */ }
    if (out.wordComments.length) pass(markComments);
    pass(markReferenceFields);
    pass(markParagraphFormats);
    pass(markRunFormats);
    pass(markImageLayouts);
    if (xml !== wordXml) {
      out.sourceXml = wordXml;
      zip.file('word/document.xml', xml);
      out.bytes = await zip.generateAsync({ type: 'arraybuffer' });
    }
    return out;
  } catch {
    return NOTHING(bytes);
  }
}

/** mammoth's HTML, before it becomes an editor state: notes and bookmarks as markers. */
export function markDocxHtml(html: string): string {
  // Word tick boxes (content controls and legacy form fields) arrive as web checkboxes, which
  // the editor would drop: keep them as the ☒ / ☐ characters Word shows.
  html = html.replace(/<input\b[^>]*\btype="checkbox"[^>]*>/gi, (tag) => (/\bchecked\b/i.test(tag) ? '☒' : '☐'));
  try { return markReferenceHtml(html); } catch { return html; }
}

/** The converted editor state with everything the markers and XML hold put back. */
export function finishDocx(content: string, prepared: DocxPrepared): { content: string; comments: ImportedComment[] } {
  const step = (fn: (s: string) => string) => { try { content = fn(content); } catch { /* keep the state from before this pass */ } };
  step(applyDrawingMarkers);
  step(applyRunMarkers);
  step(applyImageMarkers);
  let comments: ImportedComment[] = [];
  step((s) => { const r = applyCommentMarkers(s, prepared.wordComments); comments = r.comments; return r.content; });
  step(applyReferenceMarkers);
  step((s) => applySectionMarkers(s, prepared.breaks));
  // The paragraph pass looks for "page-break" (not to add a second break before a paragraph that already follows one).
  step((s) => toAppParagraphs(applyParagraphMarkers(s.split('"type":"pagebreak"').join('"type":"page-break"'))));
  step((s) => applyTables(s, prepared.tables));
  step((s) => applyLists(s, prepared.lists));
  step(tidyPageBreaks);
  // Any marker left over (in an unexpected place) is dropped rather than shown.
  content = content.replace(/⁣KW[^⁣]*⁣(?:[^⁣"]*⁣)?/g, '');
  return { content, comments };
}

interface JsonNode { type: string; children?: JsonNode[]; $?: Record<string, unknown>; [key: string]: unknown }

/** The shared passes write origin's names: this app keeps paragraph CSS as "paragraphStyle" and page breaks as "pagebreak". */
function toAppParagraphs(stateJson: string): string {
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const walk = (n: JsonNode) => {
    if (n.type === 'page-break') n.type = 'pagebreak';
    if (n.$ && typeof n.$.kwPara === 'string') {
      const { kwPara, ...rest } = n.$;
      n.$ = { ...rest, paragraphStyle: kwPara };
    }
    n.children?.forEach(walk);
  };
  walk(state.root);
  return JSON.stringify(state);
}

/** A Word paragraph holding only a page break comes out as an empty paragraph, the break and another empty paragraph: keep just the break. */
export function tidyPageBreaks(stateJson: string): string {
  if (!stateJson.includes('"pagebreak"')) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const blocks = state.root.children ?? [];
  const empty = (b: JsonNode | undefined) => b?.type === 'paragraph' && !(b.children ?? []).length;
  const out: JsonNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'pagebreak') {
      if (empty(out[out.length - 1])) out.pop();
      out.push(b);
      if (empty(blocks[i + 1])) i++;
      continue;
    }
    out.push(b);
  }
  state.root.children = out;
  return JSON.stringify(state);
}

// ── Tables ──────────────────────────────────────────────────────────────

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

export interface DocxTableProps {
  /** Column widths in CSS px (w:gridCol, twips / 15). */
  colWidths: number[] | null;
  /** Per row, per imported cell (vertically merged continuation cells are skipped, as mammoth does). */
  cells: Array<Array<DocxCellProps>>;
  /** Cell margins for the whole table (w:tblCellMar), CSS px; null = Word's defaults. */
  margins: { top: number; right: number; bottom: number; left: number } | null;
  /** Where the table sits across the page (w:tblPr/w:jc): '' (left), 'center' or 'right'. */
  align: '' | 'center' | 'right';
  /** Indent from the left margin (w:tblPr/w:tblInd), CSS px. */
  indent: number;
}

type Side = 'top' | 'right' | 'bottom' | 'left';
type WordBorder = { width: number; color: string; style: 'solid' | 'dashed' | 'dotted' | 'double' | 'none' };

export interface DocxCellProps {
  fill: string | null;
  /** Borders set on the cell, or on the table, as KaiWriter's own cell borders. */
  borders: Partial<Record<Side | 'diagDown' | 'diagUp', WordBorder>>;
  valign: 'middle' | 'bottom' | null;
  textDir: 'tbrl' | 'btlr' | null;
}

/** A w:top / w:insideH style border element as a cell border (sz is eighths of a point). */
function readBorder(el: Element | undefined, attr: (el: Element | null | undefined, name: string) => string | null): WordBorder | undefined {
  if (!el) return undefined;
  const val = attr(el, 'val') ?? 'single';
  if (val === 'nil' || val === 'none') return { width: 0, color: '#000000', style: 'none' };
  const sz = Number(attr(el, 'sz'));
  const raw = attr(el, 'color');
  const style = val === 'dashed' || val === 'dashSmallGap' || val === 'dotDash' ? 'dashed' : val === 'dotted' ? 'dotted' : val === 'double' ? 'double' : 'solid';
  return { width: Math.max(0.25, Math.round(((sz > 0 ? sz : 4) / 6) * 100) / 100), color: raw && /^[0-9a-f]{6}$/i.test(raw) ? `#${raw.toLowerCase()}` : '#000000', style };
}

/** Column widths, cell shading, borders, alignment and margins of each top-level table, in document order. */
export function readDocxTableProperties(documentXml: string): DocxTableProps[] {
  if (!documentXml.includes('<w:tbl')) return [];
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
  const children = (el: Element, local: string) => Array.from(el.children).filter((c) => c.localName === local);
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) return [];
  const tables: Element[] = [];
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      if (child.localName === 'tbl') tables.push(child);
      else if (child.localName !== 'tc') walk(child);
    }
  };
  walk(body);
  return tables.map((tbl) => {
    const grid = children(tbl, 'tblGrid')[0];
    const twips = grid ? children(grid, 'gridCol').map((g) => Number(attr(g, 'w'))) : [];
    const colWidths = twips.length && twips.every((w) => w > 0) ? twips.map((w) => Math.round(w / 15)) : null;
    const cells = children(tbl, 'tr').map((tr) => children(tr, 'tc').flatMap((tc) => {
      const tcPr = children(tc, 'tcPr')[0];
      const vMerge = tcPr ? children(tcPr, 'vMerge')[0] : undefined;
      if (vMerge && attr(vMerge, 'val') !== 'restart') return [];
      const fillRaw = attr(tcPr ? children(tcPr, 'shd')[0] : undefined, 'fill');
      const tcBorders = tcPr ? children(tcPr, 'tcBorders')[0] : undefined;
      const borders: DocxCellProps['borders'] = {};
      if (tcBorders) {
        for (const side of ['top', 'right', 'bottom', 'left'] as const) {
          const el = children(tcBorders, side)[0] ?? children(tcBorders, side === 'left' ? 'start' : side === 'right' ? 'end' : side)[0];
          const b = readBorder(el, attr);
          if (b) borders[side] = b;
        }
        const down = readBorder(children(tcBorders, 'tl2br')[0], attr);
        const up = readBorder(children(tcBorders, 'tr2bl')[0], attr);
        if (down && down.style !== 'none') borders.diagDown = down;
        if (up && up.style !== 'none') borders.diagUp = up;
      }
      const vAlign = attr(tcPr ? children(tcPr, 'vAlign')[0] : undefined, 'val');
      const dir = attr(tcPr ? children(tcPr, 'textDirection')[0] : undefined, 'val');
      return [{
        fill: fillRaw && /^[0-9a-f]{6}$/i.test(fillRaw) ? `#${fillRaw.toLowerCase()}` : null,
        borders,
        valign: vAlign === 'center' ? 'middle' : vAlign === 'bottom' ? 'bottom' : null,
        textDir: dir === 'tbRl' || dir === 'tbRlV' ? 'tbrl' : dir === 'btLr' ? 'btlr' : null,
      } satisfies DocxCellProps];
    }));
    const tblPr = children(tbl, 'tblPr')[0];
    // Borders set on the whole table apply to each cell that doesn't set its own.
    const tblBorders = tblPr ? children(tblPr, 'tblBorders')[0] : undefined;
    if (tblBorders) {
      const get = (name: string) => readBorder(children(tblBorders, name)[0], attr);
      const outer = { top: get('top'), bottom: get('bottom'), left: get('left') ?? get('start'), right: get('right') ?? get('end') };
      const insideH = get('insideH');
      const insideV = get('insideV');
      cells.forEach((row, r) => row.forEach((cell, c) => {
        const edge: Record<Side, WordBorder | undefined> = {
          top: r === 0 ? outer.top : insideH,
          bottom: r === cells.length - 1 ? outer.bottom : insideH,
          left: c === 0 ? outer.left : insideV,
          right: c === row.length - 1 ? outer.right : insideV,
        };
        for (const side of ['top', 'right', 'bottom', 'left'] as const) if (!cell.borders[side] && edge[side]) cell.borders[side] = edge[side];
      }));
    }
    const mar = tblPr ? children(tblPr, 'tblCellMar')[0] : undefined;
    const marOf = (name: string, alt: string) => {
      const el = mar ? children(mar, name)[0] ?? children(mar, alt)[0] : undefined;
      const w = Number(attr(el, 'w'));
      return el && (attr(el, 'type') ?? 'dxa') === 'dxa' && w >= 0 ? Math.round((w / 15) * 10) / 10 : null;
    };
    const m = mar ? { top: marOf('top', 'top'), right: marOf('right', 'end'), bottom: marOf('bottom', 'bottom'), left: marOf('left', 'start') } : null;
    const margins = m ? { top: m.top ?? 0, right: m.right ?? 7, bottom: m.bottom ?? 0, left: m.left ?? 7 } : null;
    const jc = attr(tblPr ? children(tblPr, 'jc')[0] : undefined, 'val');
    const align = jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : '';
    const ind = tblPr ? children(tblPr, 'tblInd')[0] : undefined;
    const indTwips = Number(attr(ind, 'w'));
    const indent = ind && (attr(ind, 'type') ?? 'dxa') === 'dxa' && indTwips > 0 ? Math.round(indTwips / 15) : 0;
    return { colWidths, cells, align, indent, margins };
  });
}

function applyTables(stateJson: string, props: DocxTableProps[]): string {
  if (!props.length) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const tables = (state.root.children ?? []).filter((n) => n.type === 'table');
  tables.forEach((table, i) => {
    const p = props[i];
    if (!p) return;
    const rows = (table.children ?? []).filter((r) => r.type === 'tablerow');
    const columns = Math.max(0, ...rows.map((r) => (r.children ?? []).reduce((n, c) => n + ((c.colSpan as number | undefined) ?? 1), 0)));
    if (p.colWidths && p.colWidths.length === columns) table.colWidths = p.colWidths;
    if (p.align) table.format = p.align;
    else if (p.indent) table.$ = { ...((table.$ as Record<string, unknown> | undefined) ?? {}), kwTableIndent: p.indent };
    if (p.margins) table.$ = { ...((table.$ as Record<string, unknown> | undefined) ?? {}), kwTableMargins: p.margins };
    rows.forEach((row, r) => (row.children ?? []).forEach((cell, c) => {
      const props = p.cells[r]?.[c];
      if (!props) return;
      if (props.fill && props.fill !== '#ffffff') cell.backgroundColor = props.fill;
      if (props.valign) cell.verticalAlign = props.valign;
      const kwCell: Record<string, unknown> = {};
      if (Object.keys(props.borders).length) kwCell.borders = props.borders;
      if (props.textDir) kwCell.textDir = props.textDir;
      if (Object.keys(kwCell).length) cell.$ = { ...((cell.$ as Record<string, unknown> | undefined) ?? {}), kwCell };
    }));
  });
  return JSON.stringify(state);
}

function applyLists(stateJson: string, formats: DocxListFormat[]): string {
  if (!formats.length) return stateJson;
  const state = JSON.parse(stateJson) as { root: JsonNode };
  const lists = (state.root.children ?? []).filter((n) => n.type === 'list');
  // Only when the lists line up one to one; otherwise keep mammoth's lists.
  if (formats.length !== lists.length) return stateJson;
  lists.forEach((list, i) => {
    const { style, start } = formats[i];
    const info = listStyleInfo(style);
    if (info && (info.kind === 'number') === (list.listType === 'number')) list.$ = { ...(list.$ ?? {}), kwList: info.key };
    if (list.listType === 'number' && start !== 1) list.start = start;
  });
  return JSON.stringify(state);
}

/**
 * Fresh ids for imported comments (and the marks that anchor them), so opening
 * the same Word file twice gives two documents with their own comments.
 */
export function freshCommentIds(content: string, comments: ImportedComment[], newId: () => string = () => crypto.randomUUID()): { content: string; comments: ImportedComment[] } {
  if (!comments.length) return { content, comments };
  const ids = new Map(comments.map((c) => [c.id, newId()]));
  for (const [from, to] of ids) content = content.split(`"${from}"`).join(`"${to}"`);
  return { content, comments: comments.map((c) => ({ ...c, id: ids.get(c.id)!, ...(c.parentId ? { parentId: ids.get(c.parentId) ?? c.parentId } : {}) })) };
}

/** Chart parts the document refers to, by relationship id (at most 50). */
async function readCharts(zip: { file(name: string): { async(t: 'string'): Promise<string> } | null }, xml: string, rels: string | undefined): Promise<Map<string, string>> {
  const charts = new Map<string, string>();
  if (!rels || !/drawingml\/2006\/chart"/.test(xml)) return charts;
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    if (charts.size >= 50) break;
    const id = /\bId="([^"]+)"/.exec(m[0])?.[1];
    const type = /\bType="([^"]+)"/.exec(m[0])?.[1] ?? '';
    const target = /\bTarget="([^"]+)"/.exec(m[0])?.[1] ?? '';
    if (!id || !/\/chart$/.test(type) || /^[a-z]+:|\.\.\/\.\./i.test(target)) continue;
    const name = target.startsWith('/') ? target.slice(1) : `word/${target}`.replace(/word\/\.\.\//, '');
    const part = await zip.file(name)?.async('string');
    if (part && part.length < 2_000_000) charts.set(id, part);
  }
  return charts;
}

