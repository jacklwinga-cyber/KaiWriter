/**
 * Reference nodes: bookmarks, footnotes/endnotes, caption numbers,
 * cross-references and the table of contents. Their numbers and texts come
 * from the reference index (see referenceStore), never from the node.
 */
import { createElement, type ReactNode } from 'react';
import {
  $applyNodeReplacement,
  createCommand,
  DecoratorNode,
  type DOMConversionMap,
  type DOMExportOutput,
  type LexicalCommand,
  type LexicalEditor,
  type LexicalNode,
  type NodeKey,
  type SerializedLexicalNode,
  type Spread,
} from 'lexical';
import {
  BOOKMARK_NAME,
  BOOKMARK_TYPE,
  CAPTION_NUMBER_TYPE,
  CROSS_REF_TYPE,
  isCaptionLabel,
  isCrossRefShow,
  isNoteKind,
  newReferenceId,
  normalizeTarget,
  normalizeTocEntries,
  NOTE_TYPE,
  TOC_TYPE,
  type CaptionLabel,
  type CrossRefShow,
  type CrossRefTarget,
  type NoteKind,
  type TocEntry,
} from '../../../lib/references';
import { getReferenceIndex } from './referenceStore';
import { BookmarkView, CaptionNumberView, CrossRefView, NoteView, TocView } from './ReferenceViews';

export const INSERT_BOOKMARK_COMMAND: LexicalCommand<string> = createCommand('INSERT_BOOKMARK_COMMAND');
export const INSERT_NOTE_COMMAND: LexicalCommand<NoteKind> = createCommand('INSERT_NOTE_COMMAND');
export const INSERT_CAPTION_COMMAND: LexicalCommand<{ label: CaptionLabel; text: string; below: boolean }> = createCommand('INSERT_CAPTION_COMMAND');
export const INSERT_CROSS_REF_COMMAND: LexicalCommand<{ target: CrossRefTarget; show: CrossRefShow }> = createCommand('INSERT_CROSS_REF_COMMAND');
export const INSERT_TOC_COMMAND: LexicalCommand<{ levels: number }> = createCommand('INSERT_TOC_COMMAND');
/** Update every table of contents: page numbers only, or the entire table. */
export const UPDATE_TOC_COMMAND: LexicalCommand<'pages' | 'all'> = createCommand('UPDATE_TOC_COMMAND');

const inlineSpan = (attr: string, value: string) => {
  const el = document.createElement('span');
  el.setAttribute(attr, value);
  return el;
};

// ── Bookmark ───────────────────────────────────────────────────────────────

export type SerializedBookmarkNode = Spread<{ name: string }, SerializedLexicalNode>;

/** A named place in the text (Insert ▸ Bookmark), for links, Go To and cross-references. */
export class BookmarkNode extends DecoratorNode<ReactNode> {
  __name: string;

  static getType(): string { return BOOKMARK_TYPE; }
  static clone(node: BookmarkNode): BookmarkNode { return new BookmarkNode(node.__name, node.__key); }
  /** Copy and paste inside KaiWriter keeps these nodes through the editor clipboard; pasted web HTML has none. */
  static importDOM(): null { return null; }
  constructor(name: string, key?: NodeKey) { super(key); this.__name = name; }

  static importJSON(json: SerializedBookmarkNode): BookmarkNode {
    return $createBookmarkNode(BOOKMARK_NAME.test(json.name) ? json.name : 'Bookmark');
  }
  exportJSON(): SerializedBookmarkNode { return { ...super.exportJSON(), type: BOOKMARK_TYPE, version: 1, name: this.__name }; }
  exportDOM(): DOMExportOutput { const a = document.createElement('a'); a.id = this.__name; return { element: a }; }
  createDOM(): HTMLElement { return inlineSpan('data-bookmark', this.__name); }
  updateDOM(): boolean { return false; }
  getName(): string { return this.getLatest().__name; }
  isInline(): true { return true; }
  getTextContent(): string { return ''; }
  decorate(): ReactNode { return createElement(BookmarkView, { name: this.__name }); }
}

export function $createBookmarkNode(name: string): BookmarkNode { return $applyNodeReplacement(new BookmarkNode(name)); }
export function $isBookmarkNode(node: LexicalNode | null | undefined): node is BookmarkNode { return node instanceof BookmarkNode; }

// ── Footnotes and endnotes ─────────────────────────────────────────────────

export type SerializedNoteNode = Spread<{ kind: NoteKind; noteId: string; text: string }, SerializedLexicalNode>;

/** A footnote or endnote: its mark in the text, holding the note's text. */
export class NoteNode extends DecoratorNode<ReactNode> {
  __kind: NoteKind;
  __noteId: string;
  __text: string;

  static getType(): string { return NOTE_TYPE; }
  /** A note mark from KaiWriter's HTML export (<sup data-note="footnote" title="note text">). */
  static importDOM(): DOMConversionMap {
    return {
      sup: (el: HTMLElement) => (el.hasAttribute('data-note') ? {
        priority: 3,
        conversion: (e: HTMLElement) => {
          const kind = e.getAttribute('data-note') ?? '';
          return { node: $createNoteNode(isNoteKind(kind) ? kind : 'footnote', (e.getAttribute('title') ?? '').slice(0, 5000)) };
        },
      } : null),
    };
  }
  static clone(node: NoteNode): NoteNode { return new NoteNode(node.__kind, node.__text, node.__noteId, node.__key); }
  /** Copy and paste inside KaiWriter keeps these nodes through the editor clipboard; pasted web HTML has none. */
  constructor(kind: NoteKind = 'footnote', text = '', noteId = newReferenceId(), key?: NodeKey) {
    super(key);
    this.__kind = kind;
    this.__text = text;
    this.__noteId = noteId;
  }

  static importJSON(json: SerializedNoteNode): NoteNode {
    return $createNoteNode(isNoteKind(json.kind) ? json.kind : 'footnote', typeof json.text === 'string' ? json.text.slice(0, 5000) : '',
      typeof json.noteId === 'string' && /^[\w-]{1,32}$/.test(json.noteId) ? json.noteId : undefined);
  }
  exportJSON(): SerializedNoteNode {
    return { ...super.exportJSON(), type: NOTE_TYPE, version: 1, kind: this.__kind, noteId: this.__noteId, text: this.__text };
  }
  exportDOM(editor: LexicalEditor): DOMExportOutput {
    const sup = document.createElement('sup');
    sup.setAttribute('data-note', this.__kind);
    sup.title = this.__text;
    // The note's mark (1, 2… or i, ii…), so PDF, print and HTML show it.
    sup.textContent = getReferenceIndex(editor).notes.get(this.__noteId)?.mark ?? '';
    return { element: sup };
  }
  createDOM(): HTMLElement { return inlineSpan('data-note', this.__noteId); }
  updateDOM(): boolean { return false; }
  getKind(): NoteKind { return this.getLatest().__kind; }
  getNoteId(): string { return this.getLatest().__noteId; }
  getText(): string { return this.getLatest().__text; }
  setText(text: string): this { const w = this.getWritable(); w.__text = text.slice(0, 5000); return w; }
  setKind(kind: NoteKind): this { const w = this.getWritable(); w.__kind = kind; return w; }
  isInline(): true { return true; }
  isKeyboardSelectable(): boolean { return true; }
  getTextContent(): string { return ''; }
  decorate(): ReactNode { return createElement(NoteView, { nodeKey: this.__key, noteId: this.__noteId, kind: this.__kind, text: this.__text }); }
}

export function $createNoteNode(kind: NoteKind, text = '', noteId?: string): NoteNode { return $applyNodeReplacement(new NoteNode(kind, text, noteId)); }
export function $isNoteNode(node: LexicalNode | null | undefined): node is NoteNode { return node instanceof NoteNode; }

// ── Caption numbers ────────────────────────────────────────────────────────

export type SerializedCaptionNumberNode = Spread<{ label: CaptionLabel; captionId: string }, SerializedLexicalNode>;

/** The number in a caption ("Figure 3"), like Word's SEQ field. */
export class CaptionNumberNode extends DecoratorNode<ReactNode> {
  __label: CaptionLabel;
  __captionId: string;

  static getType(): string { return CAPTION_NUMBER_TYPE; }
  static clone(node: CaptionNumberNode): CaptionNumberNode { return new CaptionNumberNode(node.__label, node.__captionId, node.__key); }
  /** Copy and paste inside KaiWriter keeps these nodes through the editor clipboard; pasted web HTML has none. */
  static importDOM(): null { return null; }
  constructor(label: CaptionLabel = 'Figure', captionId = newReferenceId(), key?: NodeKey) {
    super(key);
    this.__label = label;
    this.__captionId = captionId;
  }

  static importJSON(json: SerializedCaptionNumberNode): CaptionNumberNode {
    return $createCaptionNumberNode(isCaptionLabel(json.label) ? json.label : 'Figure',
      typeof json.captionId === 'string' && /^[\w-]{1,32}$/.test(json.captionId) ? json.captionId : undefined);
  }
  exportJSON(): SerializedCaptionNumberNode {
    return { ...super.exportJSON(), type: CAPTION_NUMBER_TYPE, version: 1, label: this.__label, captionId: this.__captionId };
  }
  exportDOM(editor: LexicalEditor): DOMExportOutput {
    const el = document.createElement('span');
    el.setAttribute('data-caption-number', this.__label);
    el.textContent = String(getReferenceIndex(editor).captions.get(this.__captionId)?.number ?? '');
    return { element: el };
  }
  createDOM(): HTMLElement { return inlineSpan('data-caption-number', this.__captionId); }
  updateDOM(): boolean { return false; }
  getLabel(): CaptionLabel { return this.getLatest().__label; }
  getCaptionId(): string { return this.getLatest().__captionId; }
  isInline(): true { return true; }
  getTextContent(): string { return ''; }
  decorate(): ReactNode { return createElement(CaptionNumberView, { captionId: this.__captionId }); }
}

export function $createCaptionNumberNode(label: CaptionLabel, captionId?: string): CaptionNumberNode {
  return $applyNodeReplacement(new CaptionNumberNode(label, captionId));
}
export function $isCaptionNumberNode(node: LexicalNode | null | undefined): node is CaptionNumberNode { return node instanceof CaptionNumberNode; }

// ── Cross-references ───────────────────────────────────────────────────────

export type SerializedCrossRefNode = Spread<{ target: CrossRefTarget; show: CrossRefShow; cached?: string }, SerializedLexicalNode>;

/** A cross-reference (Insert Cross-reference): shows the target's text, number or page, kept up to date. */
export class CrossRefNode extends DecoratorNode<ReactNode> {
  __target: CrossRefTarget;
  __show: CrossRefShow;
  /** Last text shown, used if the target is gone (as Word keeps a field's last result). */
  __cached: string;

  static getType(): string { return CROSS_REF_TYPE; }
  static clone(node: CrossRefNode): CrossRefNode { return new CrossRefNode(node.__target, node.__show, node.__cached, node.__key); }
  /** Copy and paste inside KaiWriter keeps these nodes through the editor clipboard; pasted web HTML has none. */
  static importDOM(): null { return null; }
  constructor(target: CrossRefTarget, show: CrossRefShow = 'text', cached = '', key?: NodeKey) {
    super(key);
    this.__target = target;
    this.__show = show;
    this.__cached = cached;
  }

  static importJSON(json: SerializedCrossRefNode): CrossRefNode {
    return $createCrossRefNode(normalizeTarget(json.target) ?? { kind: 'bookmark', id: 'missing' }, isCrossRefShow(json.show) ? json.show : 'text',
      typeof json.cached === 'string' ? json.cached.slice(0, 500) : '');
  }
  exportJSON(): SerializedCrossRefNode {
    return { ...super.exportJSON(), type: CROSS_REF_TYPE, version: 1, target: this.__target, show: this.__show, cached: this.__cached };
  }
  exportDOM(): DOMExportOutput {
    const a = document.createElement('a');
    a.href = `#${this.__target.id}`;
    a.textContent = this.__cached;
    return { element: a };
  }
  createDOM(): HTMLElement { return inlineSpan('data-cross-ref', this.__target.id); }
  updateDOM(): boolean { return false; }
  getTarget(): CrossRefTarget { return this.getLatest().__target; }
  getShow(): CrossRefShow { return this.getLatest().__show; }
  getCached(): string { return this.getLatest().__cached; }
  setCached(text: string): this { const w = this.getWritable(); w.__cached = text.slice(0, 500); return w; }
  isInline(): true { return true; }
  getTextContent(): string { return this.__cached; }
  decorate(): ReactNode { return createElement(CrossRefView, { nodeKey: this.__key, target: this.__target, show: this.__show, cached: this.__cached }); }
}

export function $createCrossRefNode(target: CrossRefTarget, show: CrossRefShow, cached = ''): CrossRefNode {
  return $applyNodeReplacement(new CrossRefNode(target, show, cached));
}
export function $isCrossRefNode(node: LexicalNode | null | undefined): node is CrossRefNode { return node instanceof CrossRefNode; }

// ── Table of contents ──────────────────────────────────────────────────────

export type SerializedTocNode = Spread<{ levels: number; entries: TocEntry[] }, SerializedLexicalNode>;

/** A table of contents: entries as of the last update, as in Word (Update Table refreshes them). */
export class TocNode extends DecoratorNode<ReactNode> {
  __levels: number;
  __entries: TocEntry[];

  static getType(): string { return TOC_TYPE; }
  static clone(node: TocNode): TocNode { return new TocNode(node.__levels, node.__entries, node.__key); }
  /** KaiWriter's own HTML export (<nav data-toc>); other web pages have none. */
  static importDOM(): DOMConversionMap {
    return {
      nav: (el: HTMLElement) => (el.hasAttribute('data-toc') ? {
        priority: 3,
        conversion: (e: HTMLElement) => {
          const entries = normalizeTocEntries(Array.from(e.querySelectorAll('p')).map((p) => {
            const [text, page = ''] = (p.textContent ?? '').split('\t');
            return { level: Number(p.getAttribute('data-level')) || 1, text, anchor: p.getAttribute('data-anchor') || null, page };
          }));
          return { node: $createTocNode(Number(e.getAttribute('data-toc')) || 3, entries), forChild: () => null };
        },
      } : null),
    };
  }
  constructor(levels = 3, entries: TocEntry[] = [], key?: NodeKey) {
    super(key);
    this.__levels = levels;
    this.__entries = entries;
  }

  static importJSON(json: SerializedTocNode): TocNode {
    return $createTocNode(Math.min(6, Math.max(1, Number(json.levels) || 3)), normalizeTocEntries(json.entries));
  }
  exportJSON(): SerializedTocNode { return { ...super.exportJSON(), type: TOC_TYPE, version: 1, levels: this.__levels, entries: this.__entries }; }
  exportDOM(): DOMExportOutput {
    const nav = document.createElement('nav');
    nav.setAttribute('data-toc', String(this.__levels));
    for (const e of this.__entries) {
      const p = document.createElement('p');
      p.setAttribute('data-level', String(e.level));
      if (e.anchor) p.setAttribute('data-anchor', e.anchor);
      p.textContent = `${e.text}\t${e.page}`;
      nav.appendChild(p);
    }
    return { element: nav };
  }
  createDOM(): HTMLElement { const el = document.createElement('div'); el.setAttribute('data-toc', ''); return el; }
  updateDOM(): boolean { return false; }
  getLevels(): number { return this.getLatest().__levels; }
  getEntries(): TocEntry[] { return this.getLatest().__entries; }
  setEntries(entries: TocEntry[]): this { const w = this.getWritable(); w.__entries = entries; return w; }
  setLevels(levels: number): this { const w = this.getWritable(); w.__levels = levels; return w; }
  isInline(): false { return false; }
  isKeyboardSelectable(): boolean { return true; }
  getTextContent(): string { return this.__entries.map((e) => `${e.text}\t${e.page}`).join('\n') + '\n'; }
  decorate(): ReactNode { return createElement(TocView, { nodeKey: this.__key, entries: this.__entries }); }
}

export function $createTocNode(levels = 3, entries: TocEntry[] = []): TocNode { return $applyNodeReplacement(new TocNode(levels, entries)); }
export function $isTocNode(node: LexicalNode | null | undefined): node is TocNode { return node instanceof TocNode; }
