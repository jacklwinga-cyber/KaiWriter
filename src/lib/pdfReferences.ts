/**
 * References in PDF: footnotes at the foot of the page their mark is on,
 * endnotes at the end, captions and cross-references with live numbers,
 * and page numbers (TOC, "see page N") resolved by pdfmake.
 *
 * pdfmake draws footers while it lays out the text, so which page a footnote is
 * on is learnt from one layout and used by the next (exportPdf repeats the
 * layout until the pages stop changing).
 */
import type { Content } from 'pdfmake/interfaces';
import { crossRefText, indexDocument, jsonText, normalizeTarget, normalizeTocEntries, type CrossRefShow, type ReferenceIndex } from './references';

interface Node { type: string; children?: Node[]; tag?: string; $?: Record<string, unknown>; [key: string]: unknown }

export const NOTE_FONT_SIZE = 9;
const NOTE_LINE = NOTE_FONT_SIZE * 1.25;
const NOTE_GAP = 2;
/** The short rule above footnotes, and the space around it. */
const SEPARATOR = 10;

export interface PdfNote { number: number; mark: string; text: string }

/** Pages each block with an id was laid out on, from the last layout (block id → pages). */
export type BlockPages = Map<string, number[]>;

export interface PdfReferences {
  index: ReferenceIndex;
  /** pdfmake id given to each block that holds a reference target or a footnote. */
  blockIds: WeakMap<object, string>;
  /** 'kind:id' (heading, bookmark, caption, note) → the block id to link or page-reference. */
  targets: Map<string, string>;
  /** Block id → the footnote numbers in it. */
  footnotesIn: Map<string, number[]>;
  footnotes: Array<PdfNote & { block: string; at: number }>;
  /** Page numbers of the last layout, to print as plain text (none on the first layout). */
  pages: BlockPages;
  endnotes: PdfNote[];
}

const BLOCKS = new Set(['paragraph', 'heading', 'quote', 'listitem']);

/** Walks a saved document once: numbers, and ids for the blocks references point to. */
export function prepareReferences(root: Node | undefined, pages: BlockPages = new Map()): PdfReferences {
  const index = indexDocument(root);
  const refs: PdfReferences = { index, blockIds: new WeakMap(), targets: new Map(), footnotesIn: new Map(), footnotes: [], endnotes: [], pages };
  let counter = 0;
  // How far through its block each note is (0–1), to tell which page of a long paragraph it is on.
  const seen = new Map<Node, number>();
  const lengths = new Map<Node, number>();
  const visit = (node: Node, block: Node | null) => {
    const own = BLOCKS.has(node.type) ? node : block;
    if (own && node.type === 'text' && typeof node.text === 'string') seen.set(own, (seen.get(own) ?? 0) + node.text.length);
    const idOf = () => {
      if (!own) return null;
      let id = refs.blockIds.get(own);
      if (!id) {
        id = own.type === 'heading' && typeof own.$?.kwAnchor === 'string' ? own.$.kwAnchor : `kwref-${++counter}`;
        refs.blockIds.set(own, id);
      }
      return id;
    };
    if (node.type === 'heading' && typeof node.$?.kwAnchor === 'string') refs.targets.set(`heading:${node.$.kwAnchor}`, idOf()!);
    else if (node.type === 'bookmark' && typeof node.name === 'string') { const id = idOf(); if (id) refs.targets.set(`bookmark:${node.name}`, id); }
    else if (node.type === 'caption-number' && typeof node.captionId === 'string') { const id = idOf(); if (id) refs.targets.set(`caption:${node.captionId}`, id); }
    else if (node.type === 'note' && typeof node.noteId === 'string') {
      const info = index.notes.get(node.noteId);
      const id = idOf();
      if (info && id) {
        refs.targets.set(`note:${node.noteId}`, id);
        const note = { number: info.number, mark: info.mark, text: info.text };
        if (info.kind === 'endnote') refs.endnotes.push(note);
        else {
          if (!lengths.has(own!)) lengths.set(own!, Math.max(1, jsonText(own!.children as never).length));
          refs.footnotes.push({ ...note, block: id, at: Math.min(1, (seen.get(own!) ?? 0) / lengths.get(own!)!) });
          refs.footnotesIn.set(id, [...(refs.footnotesIn.get(id) ?? []), info.number]);
        }
      }
    }
    for (const c of node.children ?? []) visit(c, own);
  };
  for (const c of root?.children ?? []) visit(c, null);
  return refs;
}

/** Inline content for a reference node; null when the node is not one. */
export function referenceInline(refs: PdfReferences, input: { type: string }): Array<Record<string, unknown>> | null {
  const node = input as Node;
  switch (node.type) {
    case 'bookmark':
      return [];
    case 'note': {
      const info = typeof node.noteId === 'string' ? refs.index.notes.get(node.noteId) : undefined;
      return [{ text: info?.mark ?? '', sup: true, fontSize: 8 }];
    }
    case 'caption-number': {
      const info = typeof node.captionId === 'string' ? refs.index.captions.get(node.captionId) : undefined;
      return [{ text: String(info?.number ?? 1) }];
    }
    case 'cross-ref': {
      const target = normalizeTarget(node.target);
      const show = (node.show as CrossRefShow | undefined) ?? 'text';
      const cached = typeof node.cached === 'string' ? node.cached : '';
      const dest = target ? refs.targets.get(`${target.kind}:${target.id}`) : undefined;
      if (show === 'page') return [pageText(refs, dest, cached)];
      const text = (target && crossRefText(refs.index, target, show)) ?? cached;
      return [{ text, ...(dest ? { linkToDestination: dest } : {}) }];
    }
    default:
      return null;
  }
}

/** A page number: from the last layout when known, else pdfmake's own (which leaves room for five digits). */
function pageText(refs: PdfReferences, dest: string | undefined, fallback: string): Record<string, unknown> {
  if (!dest) return { text: fallback };
  const known = refs.pages.get(dest)?.[0];
  return known !== undefined ? { text: String(known), linkToDestination: dest } : { text: fallback || '1', pageReference: dest };
}

/** A table of contents with page numbers pdfmake fills in. */
export function tocContent(refs: PdfReferences, input: { type: string }): Content {
  const node = input as Node;
  const entries = normalizeTocEntries(node.entries);
  const rows = entries.map((e) => {
    const dest = e.anchor ? refs.targets.get(`heading:${e.anchor}`) : undefined;
    return {
      columns: [
        { width: '*', text: e.text, ...(dest ? { linkToDestination: dest } : {}), ...(e.level === 1 ? { bold: true } : {}) },
        { width: 'auto', text: [pageText(refs, dest, e.page)] },
      ],
      columnGap: 8,
      margin: [(e.level - 1) * 16, 0, 0, 4],
    };
  });
  return {
    stack: [
      { text: 'Contents', fontSize: 16, bold: true, color: '#2f5496', margin: [0, 0, 0, 8] },
      ...(rows.length ? rows : [{ text: 'No table of contents entries found.', italics: true }]),
    ],
    margin: [0, 0, 0, 12],
  } as unknown as Content;
}

/** Endnotes, after the text (as Word puts them by default). */
export function endnotesContent(refs: PdfReferences): Content[] {
  if (!refs.endnotes.length) return [];
  return [
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 144, y2: 0, lineWidth: 0.5, lineColor: '#888888' }], margin: [0, 18, 0, 6] } as Content,
    ...refs.endnotes.map((n) => ({ text: [{ text: n.mark, sup: true, fontSize: 7 }, ` ${n.text}`], fontSize: NOTE_FONT_SIZE, margin: [0, 0, 0, NOTE_GAP] }) as Content),
  ];
}

/** About how tall a footnote prints at a width (generous, so the room is never short). */
export function noteHeight(text: string, width: number): number {
  const perLine = Math.max(10, Math.floor(width / (NOTE_FONT_SIZE * 0.5)));
  const lines = `x ${text}`.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
  return lines * NOTE_LINE + NOTE_GAP;
}

/** Each page's footnotes: the page of the note's block, or for a block over several pages, the part its mark is in. */
export function footnotesByPage(refs: PdfReferences): Map<number, PdfNote[]> {
  const out = new Map<number, PdfNote[]>();
  for (const n of refs.footnotes) {
    const pages = refs.pages.get(n.block);
    if (!pages?.length) continue;
    const page = pages[Math.min(pages.length - 1, Math.floor(n.at * pages.length))];
    out.set(page, [...(out.get(page) ?? []), n]);
  }
  return out;
}

/** Room to keep at the foot of every page for its footnotes: the most any page needs. */
export function footnoteRoom(byPage: Map<number, PdfNote[]>, width: number, pageHeight: number): number {
  let most = 0;
  for (const notes of byPage.values()) most = Math.max(most, SEPARATOR + notes.reduce((s, n) => s + noteHeight(n.text, width), 0));
  return Math.min(Math.ceil(most), Math.floor(pageHeight * 0.4));
}

/**
 * A page's footnotes, at the top of the footer area (the room kept below the text):
 * a block exactly `room` tall, so the page's own footer sits below it as before.
 */
export function footnoteBlock(notes: PdfNote[], left: number, right: number, room: number): Content {
  return {
    table: {
      widths: ['*'],
      heights: [room],
      body: [[{
        stack: [
          { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 144, y2: 0, lineWidth: 0.5, lineColor: '#888888' }], margin: [0, 4, 0, SEPARATOR - 6] },
          ...notes.map((n) => ({ text: [{ text: n.mark, sup: true, fontSize: 7 }, ` ${n.text}`], fontSize: NOTE_FONT_SIZE, lineHeight: 1.25, margin: [0, 0, 0, NOTE_GAP] })),
        ],
      }]],
    },
    layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0 },
    margin: [left, 0, right, 0],
  } as unknown as Content;
}

/** Records the pages of every block with an id (pdfmake's pageBreakBefore sees each block once laid out). */
export function recordBlockPages(into: BlockPages) {
  return (node: { id?: unknown; pageNumbers?: number[] }): boolean => {
    if (typeof node.id === 'string' && node.pageNumbers?.length && !into.has(node.id)) into.set(node.id, [...node.pageNumbers]);
    return false;
  };
}

/** Whether a document needs a second layout (footnotes, or page numbers in the text). */
export function needsPageLayout(stateJson: unknown): boolean {
  const s = JSON.stringify(stateJson);
  return s.includes('"kind":"footnote"') || s.includes('"type":"toc"') || s.includes('"show":"page"');
}

export function samePages(a: BlockPages, b: BlockPages): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) { const w = b.get(k); if (!w || w.join() !== v.join()) return false; }
  return true;
}
