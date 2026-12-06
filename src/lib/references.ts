/**
 * References, as in Word: bookmarks, footnotes and endnotes, captions
 * (Figure 1, Table 1, Equation 1), cross-references and the table of contents.
 *
 * Numbers are never stored: they come from document order, the same way for
 * the editor, Word and PDF, so they are right whenever the document changes.
 */

export const BOOKMARK_TYPE = 'bookmark';
export const NOTE_TYPE = 'note';
export const CAPTION_NUMBER_TYPE = 'caption-number';
export const CROSS_REF_TYPE = 'cross-ref';
export const TOC_TYPE = 'toc';

export type NoteKind = 'footnote' | 'endnote';
export type CaptionLabel = 'Figure' | 'Table' | 'Equation';
export const CAPTION_LABELS: CaptionLabel[] = ['Figure', 'Table', 'Equation'];

export type CrossRefKind = 'heading' | 'bookmark' | 'caption' | 'note';
/** What a cross-reference shows: the target's text, its number, "Figure 2", or its page number. */
export type CrossRefShow = 'text' | 'number' | 'labelNumber' | 'page';

export interface CrossRefTarget {
  kind: CrossRefKind;
  /** Heading anchor, bookmark name, caption id or note id. */
  id: string;
}

export interface TocEntry {
  level: number;
  text: string;
  /** The heading's anchor (links to it). */
  anchor: string | null;
  /** Page number as shown when the table was last updated. */
  page: string;
}

/** Word bookmark names: a letter, then letters, digits or underscores; up to 40. */
export const BOOKMARK_NAME = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;

/** A name typed by someone, made into a valid bookmark name ('' when nothing usable is left). */
export function normalizeBookmarkName(input: string): string {
  const cleaned = input.trim().replace(/[\s-]+/g, '_').replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
  return /^[A-Za-z]/.test(cleaned) ? cleaned : '';
}

const ROMAN: Array<[number, string]> = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];

export function lowerRoman(n: number): string {
  let out = '';
  let rest = Math.max(1, Math.floor(n));
  for (const [v, s] of ROMAN) while (rest >= v) { out += s; rest -= v; }
  return out;
}

/** Footnotes are numbered 1, 2, 3; endnotes i, ii, iii (Word's defaults). */
export function noteMark(kind: NoteKind, n: number): string {
  return kind === 'endnote' ? lowerRoman(n) : String(n);
}

/** A short random id for notes and captions (kept when the document is copied or saved). */
export function newReferenceId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export const isNoteKind = (v: unknown): v is NoteKind => v === 'footnote' || v === 'endnote';
export const isCaptionLabel = (v: unknown): v is CaptionLabel => v === 'Figure' || v === 'Table' || v === 'Equation';
export const isCrossRefShow = (v: unknown): v is CrossRefShow => v === 'text' || v === 'number' || v === 'labelNumber' || v === 'page';
export function normalizeTarget(v: unknown): CrossRefTarget | null {
  if (!v || typeof v !== 'object') return null;
  const t = v as Record<string, unknown>;
  if (!['heading', 'bookmark', 'caption', 'note'].includes(String(t.kind)) || typeof t.id !== 'string' || !t.id || t.id.length > 64) return null;
  return { kind: t.kind as CrossRefKind, id: t.id };
}

export function normalizeTocEntries(v: unknown): TocEntry[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 500).flatMap((e) => {
    if (!e || typeof e !== 'object') return [];
    const r = e as Record<string, unknown>;
    const level = Math.min(9, Math.max(1, Number(r.level) || 1));
    const text = typeof r.text === 'string' ? r.text.slice(0, 500) : '';
    const anchor = typeof r.anchor === 'string' && /^[A-Za-z][\w-]{0,39}$/.test(r.anchor) ? r.anchor : null;
    const page = typeof r.page === 'string' ? r.page.slice(0, 12) : typeof r.page === 'number' ? String(r.page) : '';
    return [{ level, text, anchor, page }];
  });
}

// ── The index: what each reference points to, and its number ───────────────

export interface ReferenceIndex {
  notes: Map<string, { kind: NoteKind; number: number; mark: string; text: string }>;
  captions: Map<string, { label: CaptionLabel; number: number; text: string }>;
  bookmarks: Map<string, { text: string }>;
  headings: Map<string, { level: number; text: string }>;
}

export function emptyIndex(): ReferenceIndex {
  return { notes: new Map(), captions: new Map(), bookmarks: new Map(), headings: new Map() };
}

/** What the index needs of a node, from the editor or from saved JSON. */
export interface RefNodeLike {
  type: string;
  /** Text of the node's own block (for headings and the paragraph holding a caption or bookmark). */
  blockText: () => string;
  kind?: unknown;
  noteId?: unknown;
  text?: unknown;
  label?: unknown;
  captionId?: unknown;
  name?: unknown;
  anchor?: unknown;
  tag?: unknown;
}

/** Adds one node (visited in document order) to the index. */
export function indexNode(index: ReferenceIndex, n: RefNodeLike, counters: Map<string, number>): void {
  const next = (key: string) => { const v = (counters.get(key) ?? 0) + 1; counters.set(key, v); return v; };
  if (n.type === NOTE_TYPE && typeof n.noteId === 'string') {
    const kind: NoteKind = isNoteKind(n.kind) ? n.kind : 'footnote';
    const number = next(kind);
    index.notes.set(n.noteId, { kind, number, mark: noteMark(kind, number), text: typeof n.text === 'string' ? n.text : '' });
  } else if (n.type === CAPTION_NUMBER_TYPE && typeof n.captionId === 'string') {
    const label: CaptionLabel = isCaptionLabel(n.label) ? n.label : 'Figure';
    index.captions.set(n.captionId, { label, number: next(`seq:${label}`), text: n.blockText().trim() });
  } else if (n.type === BOOKMARK_TYPE && typeof n.name === 'string') {
    index.bookmarks.set(n.name, { text: n.blockText().trim() });
  } else if (n.type === 'heading' && typeof n.anchor === 'string') {
    index.headings.set(n.anchor, { level: Number(String(n.tag ?? 'h1').slice(1)) || 1, text: n.blockText().trim() });
  }
}

interface JsonNode { type: string; text?: string; tag?: string; children?: JsonNode[]; $?: Record<string, unknown>; [k: string]: unknown }

/** Plain text of saved nodes (notes and cross-references count as nothing). */
export function jsonText(nodes: JsonNode[] | undefined): string {
  return (nodes ?? []).map((n) => {
    if (n.type === 'tracked-delete' || n.type === NOTE_TYPE || n.type === CROSS_REF_TYPE) return '';
    if (n.type === CAPTION_NUMBER_TYPE) return '#';
    if (n.type === 'tab') return '\t';
    return (typeof n.text === 'string' ? n.text : '') + jsonText(n.children);
  }).join('');
}

/** The index of a saved document. */
export function indexDocument(root: { children?: unknown[] } | undefined): ReferenceIndex {
  const index = emptyIndex();
  const counters = new Map<string, number>();
  const visit = (node: JsonNode, block: JsonNode | null) => {
    const isBlock = node.type === 'paragraph' || node.type === 'heading' || node.type === 'quote' || node.type === 'listitem';
    const owner = isBlock ? node : block;
    indexNode(index, {
      type: node.type,
      blockText: () => (owner ? jsonText(owner.children) : ''),
      kind: node.kind, noteId: node.noteId, text: node.text, label: node.label, captionId: node.captionId, name: node.name,
      anchor: node.$?.kwAnchor, tag: node.tag,
    }, counters);
    for (const c of node.children ?? []) visit(c, owner);
  };
  for (const c of (root?.children ?? []) as JsonNode[]) visit(c, null);
  // Caption text with its number in place.
  for (const [id, c] of index.captions) {
    index.captions.set(id, { ...c, text: c.text.replace('#', String(c.number)) });
  }
  return index;
}

/** What a cross-reference shows, given the index (and a page number when it shows one). */
export function crossRefText(index: ReferenceIndex, target: CrossRefTarget, show: CrossRefShow, page?: string): string | null {
  if (show === 'page') return page ?? null;
  switch (target.kind) {
    case 'heading': {
      const h = index.headings.get(target.id);
      return h ? h.text : null;
    }
    case 'bookmark': {
      const b = index.bookmarks.get(target.id);
      return b ? b.text : null;
    }
    case 'caption': {
      const c = index.captions.get(target.id);
      if (!c) return null;
      if (show === 'number') return String(c.number);
      if (show === 'labelNumber') return `${c.label} ${c.number}`;
      return c.text;
    }
    case 'note': {
      const n = index.notes.get(target.id);
      return n ? n.mark : null;
    }
  }
}
