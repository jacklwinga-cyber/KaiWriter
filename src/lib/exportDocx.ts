import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  HeightRule,
  ShadingType,
  BorderStyle,
  ExternalHyperlink,
  InternalHyperlink,
  Bookmark,
  VerticalAlign,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  VerticalPositionRelativeFrom,
  TextWrappingType,
  TextWrappingSide,
  SimpleField,
  LevelFormat,
  type IStylesOptions,
  Header,
  Footer,
  ImageRun,
  PageBreak,
  PageNumber,
  PageOrientation,
  NumberFormat,
  LineNumberRestartFormat,
  Column,
  ColumnBreak,
  SectionType,
  PageBorderDisplay,
  PageBorderOffsetFrom,
  VerticalPositionAlign,
  Tab,
  TabStopType,
  InsertedTextRun,
  DeletedTextRun,
  type ParagraphChild,
  FootnoteReferenceRun,
  EndnoteReferenceRun,
  LeaderType,
  CommentRangeStart,
  CommentRangeEnd,
  CommentReference,
} from 'docx';
import { mathmlToOmml } from './equations';
import type { DocumentComment } from './commentStore';
import { buildThreads } from './commentThreads';
import { formatWordDate, normalizeDatePicture } from './dateFormat';
import { crossRefText, emptyIndex, indexDocument, isCaptionLabel, normalizeTarget, normalizeTocEntries, type CrossRefShow, type ReferenceIndex } from './references';
import type { DocumentBranding } from './branding';
import { splitSections } from './sections';
import { docxColumnWidths, PX_TO_TWIPS, storedRowHeight } from './tableLayout';
import { decodeDataUrl, displaySize, docxImageType, imageDimensions } from './imageData';
import {
  cellBordersFromJson,
  cellLook,
  designFromJson,
  rowCantSplitFromJson,
  type BorderSide,
} from '../components/editor/table/tableDesign';
import { hasBranding } from './branding';
import { blockFormat, docxParagraphLayout, runFormat } from './textFormatting';
import { docxStyles, parseSavedStyles } from './documentStyles';
import { listLevels, numberItems, type ListLevel } from '../components/editor/lists/listStyles';
import { columnWidths, hasParts, normalizePageSetup, pageInches, resolveHeaderFooters, type HeaderFooterParts, type PageBorder, type PageSetup, type Watermark } from './pageSetup';
import { formatDate } from './dateFormat';

/** Lexical text format bit flags */
const F_BOLD = 1;
const F_ITALIC = 2;
const F_STRIKE = 4;
const F_UNDERLINE = 8;
const F_CODE = 16;
const F_SUBSCRIPT = 32;
const F_SUPERSCRIPT = 64;
const F_HIGHLIGHT = 128;

interface SerializedNode {
  /** Comment marks: the threads this text belongs to. */
  ids?: string[];
  /** Tracked formatting changes: the formatting before. */
  oldFormat?: number;
  oldStyle?: string;
  type: string;
  /** Reference nodes (bookmark, note, caption-number, cross-ref, toc). */
  name?: unknown;
  noteId?: unknown;
  kind?: unknown;
  label?: unknown;
  captionId?: unknown;
  target?: unknown;
  show?: unknown;
  cached?: unknown;
  levels?: unknown;
  entries?: unknown;
  latex?: unknown;
  display?: unknown;
  author?: string;
  date?: number;
  children?: SerializedNode[];
  text?: string;
  format?: number | string;
  tag?: string;
  listType?: string;
  start?: number;
  checked?: boolean;
  direction?: string | null;
  indent?: number;
  src?: string;
  altText?: string;
  headerState?: number;
  colSpan?: number;
  rowSpan?: number;
  backgroundColor?: string | null;
  /** Table column widths in CSS px (TableNode). */
  colWidths?: number[];
  /** Row height in CSS px (TableRowNode); also an image's height. */
  height?: number | 'inherit';
  width?: number | 'inherit';
  maxWidth?: number;
  layout?: { wrap?: string; align?: string; offsetX?: number; offsetY?: number };
  rotation?: number;
  flipH?: boolean;
  flipV?: boolean;
  border?: { width: number; color: string } | null;
  caption?: string;
  decorative?: boolean;
  /** v1 image alignment. */
  alignment?: string;
  /** Lexical node state (table design, cell borders, row options, heading anchor). */
  $?: Record<string, unknown>;
  /** A text node's inline CSS (font, size, colour, highlight). */
  style?: string;
  verticalAlign?: string;
  url?: string;
  isUnlinked?: boolean;
}

/** Text colour and boldness a table style gives the cell being written (runs inherit it). */
let cellRunDefaults: { color?: string; bold?: boolean; underline?: boolean; italics?: boolean; style?: string } = {};

/** An image ready to embed: Word-compatible bytes and its pixel size. */
interface PreparedDocxImage {
  type: 'png' | 'jpg' | 'gif' | 'bmp';
  data: Uint8Array;
  natural: { width: number; height: number } | null;
}

// Per-export state (reset in lexicalToDocxBlob).
let exportImages = new Map<string, PreparedDocxImage>();
let figureNumber = 0;
let imageCounter = 0;
let pageWidthPx = 624;
const EMU_PER_PX = 9525;

function alignmentFromFormat(format: string | number | undefined): (typeof AlignmentType)[keyof typeof AlignmentType] | undefined {
  if (format === 'center') return AlignmentType.CENTER;
  if (format === 'right' || format === 'end') return AlignmentType.RIGHT;
  if (format === 'justify') return AlignmentType.JUSTIFIED;
  return undefined;
}

let revisionId = 0;

/** Word bookmark names allow letters, digits and underscores only. */
function wordBookmarkName(anchor: string): string {
  return anchor.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40);
}

// ── References (Phase 5): bookmarks, notes, captions, cross-references, TOC ──

/** Numbers and texts of the document being exported. */
let refIndex: ReferenceIndex = emptyIndex();
let footnoteBodies: Record<number, { children: Paragraph[] }> = {};
let endnoteBodies: Record<number, { children: Paragraph[] }> = {};
let footnoteCount = 0;
let endnoteCount = 0;
/** Width of the text area in twips (for the TOC's right-aligned page numbers). */
let textWidthTwips = 9360;

/** Marker runs swapped for a real TOC field once the file is built. */
export const TOC_BEGIN_MARK = 'KWTOCBEGIN';
export const TOC_END_MARK = 'KWTOCEND';

/** Hidden Word bookmarks that fields point to. */
export const refBookmark = {
  captionNumber: (id: string) => `_Refcn_${id}`.slice(0, 40),
  captionText: (id: string) => `_Refct_${id}`.slice(0, 40),
  note: (id: string) => `_Refn_${id}`.slice(0, 40),
};

/** Word equations (OMML) for this export, by marker number. */
let equationXml: string[] = [];
let equationOmml = new Map<string, string>();
export const EQUATION_MARK = 'KWMATH';

/** Converts every equation in the document to Word's equation XML (KaTeX is loaded only when there are some). */
async function prepareEquations(root: SerializedNode | undefined): Promise<Map<string, string>> {
  const found: Array<{ latex: string; display: boolean }> = [];
  const walk = (n: SerializedNode | undefined) => {
    if (!n) return;
    if (n.type === 'equation' && typeof n.latex === 'string' && n.latex.trim()) found.push({ latex: n.latex, display: n.display === true });
    n.children?.forEach(walk);
  };
  walk(root);
  const out = new Map<string, string>();
  if (!found.length) return out;
  const katex = (await import('katex')).default;
  for (const { latex, display } of found) {
    const key = `${display ? 'd' : 'i'}:${latex}`;
    if (out.has(key)) continue;
    try {
      out.set(key, mathmlToOmml(katex.renderToString(latex, { output: 'mathml', throwOnError: false, strict: 'ignore', maxExpand: 1000 }), display));
    } catch {
      // Not valid LaTeX: written as text below.
    }
  }
  return out;
}

/** Swaps equation markers for Word equations. */
export function applyEquations(xml: string, equations: string[]): string {
  if (!equations.length) return xml;
  return xml.replace(new RegExp(`<w:r>(?:(?!<w:r>)[\\s\\S])*?<w:t[^>]*>${EQUATION_MARK}(\\d+)</w:t></w:r>`, 'g'), (whole, n: string) => equations[Number(n)] ?? whole);
}

/** A bookmark around runs; flattened so bookmarks can sit inside one another. */
function bookmarked(name: string, children: ParagraphChild[]): ParagraphChild[] {
  const b = new Bookmark({ id: name, children });
  return [b.start, ...b.children, b.end] as unknown as ParagraphChild[];
}

/** A note's body: one paragraph per line, starting with its reference mark. */
function noteBody(kind: 'footnote' | 'endnote', text: string): Paragraph[] {
  const lines = text.split(/\r?\n/);
  return lines.map((line, i) => new Paragraph({
    style: kind === 'footnote' ? 'FootnoteText' : 'EndnoteText',
    children: [new TextRun(i === 0 ? ` ${line}` : line)],
  }));
}

/** The field and cached text for a cross-reference. */
function crossRefRuns(node: SerializedNode): ParagraphChild[] {
  const target = normalizeTarget(node.target);
  const show = (node.show as CrossRefShow | undefined) ?? 'text';
  const cached = typeof node.cached === 'string' ? node.cached : '';
  if (!target) return [new TextRun(cached)];
  let bookmark: string;
  switch (target.kind) {
    case 'heading': bookmark = wordBookmarkName(target.id); break;
    case 'bookmark': bookmark = target.id; break;
    case 'caption': bookmark = show === 'text' ? refBookmark.captionText(target.id) : refBookmark.captionNumber(target.id); break;
    case 'note': bookmark = refBookmark.note(target.id); break;
  }
  if (show === 'page') return [new SimpleField(`PAGEREF ${bookmark} \\h`, cached || '1')];
  const live = crossRefText(refIndex, target, show) ?? cached;
  if (target.kind === 'note') return [new SimpleField(`NOTEREF ${bookmark} \\h`, live)];
  if (target.kind === 'caption' && show === 'labelNumber') {
    const caption = refIndex.captions.get(target.id);
    const number = caption ? String(caption.number) : live.replace(/^\D+/, '');
    return [new TextRun(`${caption?.label ?? live.replace(/\s*\d+$/, '')} `), new SimpleField(`REF ${bookmark} \\h`, number)];
  }
  return [new SimpleField(`REF ${bookmark} \\h`, live)];
}

/** Inline reference nodes as Word runs (null when the node is not one). */
function referenceRuns(child: SerializedNode): ParagraphChild[] | null {
  switch (child.type) {
    case 'bookmark':
      return typeof child.name === 'string' ? bookmarked(child.name, []) : [];
    case 'note': {
      const id = typeof child.noteId === 'string' ? child.noteId : '';
      const text = typeof child.text === 'string' ? child.text : '';
      if (child.kind === 'endnote') {
        const n = ++endnoteCount;
        endnoteBodies[n] = { children: noteBody('endnote', text) };
        return bookmarked(refBookmark.note(id), [new EndnoteReferenceRun(n) as unknown as ParagraphChild]);
      }
      const n = ++footnoteCount;
      footnoteBodies[n] = { children: noteBody('footnote', text) };
      return bookmarked(refBookmark.note(id), [new FootnoteReferenceRun(n)]);
    }
    case 'caption-number': {
      const id = typeof child.captionId === 'string' ? child.captionId : '';
      const label = isCaptionLabel(child.label) ? child.label : 'Figure';
      const number = refIndex.captions.get(id)?.number ?? 1;
      return bookmarked(refBookmark.captionNumber(id), [new SimpleField(`SEQ ${label} \\* ARABIC`, String(number))]);
    }
    case 'cross-ref':
      return crossRefRuns(child);
    case 'date-field': {
      const picture = normalizeDatePicture(child.format);
      return [new SimpleField(`DATE \\@ "${picture}"`, formatWordDate(new Date(), picture))];
    }
    case 'equation': {
      const latex = typeof child.latex === 'string' ? child.latex : '';
      const omml = equationOmml.get(`${child.display === true ? 'd' : 'i'}:${latex}`);
      if (!omml) return latex ? [new TextRun({ text: latex, font: 'Cambria Math' })] : [];
      equationXml.push(omml);
      return [new TextRun(`${EQUATION_MARK}${equationXml.length - 1}`)];
    }
    default:
      return null;
  }
}

/** A table of contents: a real TOC field (Word refreshes it), with the entries as its last result. */
function tocParagraphs(node: SerializedNode): Paragraph[] {
  const levels = Math.min(9, Math.max(1, Number(node.levels) || 3));
  const entries = normalizeTocEntries(node.entries);
  const tabStops = [{ type: TabStopType.RIGHT, position: Math.max(1440, textWidthTwips - 10), leader: LeaderType.DOT }];
  const paragraphs = [
    new Paragraph({ style: 'TOCHeading', children: [new TextRun({ text: 'Contents', bold: true, size: 32, color: '2F5496' })], spacing: { after: 120 } }),
  ];
  const body = entries.length ? entries : [{ level: 1, text: 'No table of contents entries found.', anchor: null, page: '' }];
  body.forEach((e, i) => {
    const runs: ParagraphChild[] = [new TextRun(e.text)];
    if (e.page || e.anchor) {
      runs.push(new TextRun({ children: [new Tab()] }));
      runs.push(e.anchor ? new SimpleField(`PAGEREF ${wordBookmarkName(e.anchor)} \\h`, e.page || '1') : new TextRun(e.page));
    }
    const children: ParagraphChild[] = [
      ...(i === 0 ? [new TextRun(`${TOC_BEGIN_MARK}${levels}`)] : []),
      ...(e.anchor ? [new InternalHyperlink({ anchor: wordBookmarkName(e.anchor), children: runs })] : runs),
      ...(i === body.length - 1 ? [new TextRun(TOC_END_MARK)] : []),
    ];
    paragraphs.push(new Paragraph({ style: `TOC${Math.min(9, e.level)}`, tabStops, indent: { left: (e.level - 1) * 220 }, spacing: { after: 100 }, children }));
  });
  return paragraphs;
}

/**
 * Gives every bookmark its own id (the docx library numbers them all 1, which
 * Word and LibreOffice read as one bookmark). Starts and ends nest, so each end
 * closes the latest open start.
 */
export function renumberBookmarks(xml: string): string {
  let next = 0;
  const open: number[] = [];
  return xml.replace(/<w:bookmark(Start|End)\b([^>]*?)w:id="[^"]*"([^>]*)\/>/g, (_m, which: string, before: string, after: string) => {
    const id = which === 'Start' ? (open.push(++next), next) : (open.pop() ?? 0);
    return `<w:bookmark${which}${before}w:id="${id}"${after}/>`;
  });
}

/** Swaps the TOC marker runs for Word field characters (docx has no multi-paragraph field). */
export function applyTocFields(xml: string): string {
  const run = (marker: string) => new RegExp(`<w:r>(?:(?!<w:r>)[\\s\\S])*?<w:t[^>]*>${marker}</w:t></w:r>`, 'g');
  return xml
    .replace(run(`${TOC_BEGIN_MARK}(\\d)`), (_m, levels: string) =>
      '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
      + `<w:r><w:instrText xml:space="preserve"> TOC \\o "1-${levels}" \\h \\z \\u </w:instrText></w:r>`
      + '<w:r><w:fldChar w:fldCharType="separate"/></w:r>')
    .replace(run(TOC_END_MARK), '<w:r><w:fldChar w:fldCharType="end"/></w:r>');
}

/** A picture as a Word drawing: size, rotation, flip, alt text, border and text wrapping. */
function imageRun(node: SerializedNode): ImageRun | TextRun {
  const prepared = node.src ? exportImages.get(node.src) : undefined;
  if (!prepared) return new TextRun({ text: `[Image: ${node.altText || 'embedded image'}]`, italics: true });
  const size = displaySize(node, prepared.natural, pageWidthPx) ?? { width: 300, height: 200 };
  imageCounter += 1;
  const description = node.decorative ? '' : (node.altText ?? '');
  const layout = node.layout ?? {};
  const rotation = typeof node.rotation === 'number' ? node.rotation : 0;
  const border = node.border && node.border.width > 0
    ? { outline: { type: 'solidFill' as const, solidFillType: 'rgb' as const, value: node.border.color.replace('#', '').toUpperCase(), width: Math.round(node.border.width * EMU_PER_PX) } }
    : {};
  const base = {
    type: prepared.type,
    data: prepared.data,
    transformation: {
      width: size.width,
      height: size.height,
      ...(rotation ? { rotation } : {}),
      ...(node.flipH || node.flipV ? { flip: { horizontal: Boolean(node.flipH), vertical: Boolean(node.flipV) } } : {}),
    },
    altText: { name: `Picture ${imageCounter}`, description, title: description },
    ...border,
  };
  const wrap = layout.wrap ?? (node.alignment && node.alignment !== 'inline' ? (node.alignment === 'center' ? 'topBottom' : 'square') : 'inline');
  const align = layout.align ?? (node.alignment === 'right' ? 'right' : node.alignment === 'center' ? 'center' : 'left');
  const horizontalAlign = align === 'right' ? HorizontalPositionAlign.RIGHT : align === 'center' ? HorizontalPositionAlign.CENTER : HorizontalPositionAlign.LEFT;
  const gap = Math.round(0.125 * 914400); // 1/8 inch between picture and text
  switch (wrap) {
    case 'square':
      return new ImageRun({
        ...base,
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.COLUMN, align: horizontalAlign },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
          wrap: { type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES },
          // Pictures that wrap text don't overlap each other (as on the page in the editor).
          allowOverlap: false,
          margins: { left: gap, right: gap, top: 0, bottom: gap },
        },
      });
    case 'topBottom':
      return new ImageRun({
        ...base,
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.COLUMN, align: horizontalAlign },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
          wrap: { type: TextWrappingType.TOP_AND_BOTTOM },
          allowOverlap: false,
          margins: { top: 0, bottom: gap },
        },
      });
    case 'behind':
    case 'front':
      return new ImageRun({
        ...base,
        floating: {
          horizontalPosition: { relative: HorizontalPositionRelativeFrom.COLUMN, offset: Math.round((layout.offsetX ?? 0) * EMU_PER_PX) },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PARAGRAPH, offset: Math.round((layout.offsetY ?? 0) * EMU_PER_PX) },
          wrap: { type: TextWrappingType.NONE },
          behindDocument: wrap === 'behind',
          allowOverlap: true,
        },
      });
    default:
      return new ImageRun(base);
  }
}

/** "Figure N: caption" paragraphs for the captioned pictures in a block, in order. */
function captionParagraphs(children: SerializedNode[] | undefined): Paragraph[] {
  const out: Paragraph[] = [];
  const walk = (nodes: SerializedNode[] | undefined) => {
    for (const child of nodes ?? []) {
      if (child.type === 'image' && child.caption) {
        figureNumber += 1;
        out.push(new Paragraph({
          style: 'Caption',
          children: [
            new TextRun({ text: 'Figure ', italics: true, size: 18 }),
            // A real SEQ field (Word renumbers it), with this number shown until fields update.
            new SimpleField('SEQ Figure \\* ARABIC', String(figureNumber)),
            new TextRun({ text: `: ${child.caption}`, italics: true, size: 18 }),
          ],
        }));
      } else if (child.type !== 'image' && child.children) {
        walk(child.children);
      }
    }
  };
  walk(children);
  return out;
}

function runOptions(child: SerializedNode) {
  const fmt = typeof child.format === 'number' ? child.format : 0;
  const look = runFormat(child.style);
  const font = look.font ?? (fmt & F_CODE ? 'Consolas' : undefined);
  return {
    text: child.text ?? '',
    ...(cellRunDefaults.style ? { style: cellRunDefaults.style } : {}),
    bold: Boolean(fmt & F_BOLD) || Boolean(cellRunDefaults.bold),
    italics: Boolean(fmt & F_ITALIC) || Boolean(cellRunDefaults.italics),
    strike: Boolean(fmt & F_STRIKE),
    underline: fmt & F_UNDERLINE || cellRunDefaults.underline ? {} : undefined,
    // Text's own colour wins over a table style's or a link's.
    ...(look.color ?? cellRunDefaults.color ? { color: look.color ?? cellRunDefaults.color } : {}),
    ...(font ? { font } : {}),
    ...(look.sizePt ? { size: Math.round(look.sizePt * 2) } : {}),
    ...(look.background
      ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: look.background } }
      : fmt & F_HIGHLIGHT ? { highlight: 'yellow' as const } : {}),
    ...(fmt & F_SUPERSCRIPT ? { superScript: true } : fmt & F_SUBSCRIPT ? { subScript: true } : {}),
    ...(look.smallCaps ? { smallCaps: true } : {}),
    ...(look.allCaps ? { allCaps: true } : {}),
    // Word's character spacing is in twentieths of a point.
    ...(look.letterSpacingPt ? { characterSpacing: Math.round(look.letterSpacingPt * 20) } : {}),
  };
}

/** Spacing, indents and line spacing for a paragraph-like block. */
function layoutOf(node: SerializedNode, withIndentLevel = true) {
  return docxParagraphLayout(blockFormat(node), withIndentLevel ? node.indent ?? 0 : 0);
}

// ── Comments ───────────────────────────────────────────────────────────────

interface ExportComments {
  /** Word comment ids for each thread (its first comment, then its replies), by the thread's id. */
  threads: Map<string, number[]>;
  /** How many marks each thread still has to come; the range ends after the last. */
  remaining: Map<string, number>;
  started: Set<string>;
  /** Threads not tied to any text: placed at the very start of the document. */
  unplaced: string[];
  options: Array<{ id: number; author: string; initials: string; date: Date; children: Paragraph[]; parentId?: number; resolved?: boolean }>;
}
let exportComments: ExportComments | null = null;

function prepareComments(root: SerializedNode | undefined, comments: DocumentComment[]): ExportComments | null {
  if (!comments.length) return null;
  const remaining = new Map<string, number>();
  const walk = (n: SerializedNode) => {
    if (n.type === 'mark') for (const id of n.ids ?? []) remaining.set(id, (remaining.get(id) ?? 0) + 1);
    n.children?.forEach(walk);
  };
  if (root) walk(root);
  const out: ExportComments = { threads: new Map(), remaining, started: new Set(), unplaced: [], options: [] };
  let next = 0;
  for (const t of buildThreads(comments)) {
    const ids: number[] = [];
    for (const c of [t.root, ...t.replies]) {
      const id = next++;
      ids.push(id);
      const name = c.authorName || 'KaiWriter';
      out.options.push({
        id,
        author: name,
        initials: name.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 3).toUpperCase() || 'K',
        date: new Date(c.createdAt),
        children: (c.body || ' ').split('\n').map((line) => new Paragraph({ children: [new TextRun(line)] })),
        ...(c === t.root ? (t.root.resolved ? { resolved: true } : {}) : { parentId: ids[0], ...(t.root.resolved ? { resolved: true } : {}) }),
      });
    }
    out.threads.set(t.root.id, ids);
    if (!remaining.has(t.root.id)) out.unplaced.push(t.root.id);
  }
  return out;
}

const commentEnd = (ids: number[]): ParagraphChild[] => [
  ...ids.map((id) => new CommentRangeEnd(id)),
  ...ids.map((id) => new TextRun({ children: [new CommentReference(id)] })),
];

/** A commented span: the comment's range starts at its first mark and ends after its last. */
function commentRuns(child: SerializedNode, inner: ParagraphChild[]): ParagraphChild[] {
  const c = exportComments;
  if (!c) return inner;
  const ids = (child.ids ?? []).filter((id) => c.threads.has(id));
  const before: ParagraphChild[] = [];
  const after: ParagraphChild[] = [];
  for (const id of ids) {
    const wordIds = c.threads.get(id)!;
    if (!c.started.has(id)) { c.started.add(id); before.push(...wordIds.map((w) => new CommentRangeStart(w))); }
    const left = (c.remaining.get(id) ?? 1) - 1;
    c.remaining.set(id, left);
    if (left === 0) after.push(...commentEnd(wordIds));
  }
  return [...before, ...inner, ...after];
}

/** Comments on the whole document: a point at the start of the first paragraph. */
function unplacedCommentRuns(): ParagraphChild[] {
  const c = exportComments;
  if (!c?.unplaced.length) return [];
  const out: ParagraphChild[] = [];
  for (const id of c.unplaced) {
    const wordIds = c.threads.get(id)!;
    out.push(...wordIds.map((w) => new CommentRangeStart(w)), ...commentEnd(wordIds));
  }
  c.unplaced = [];
  return out;
}

/** A paragraph break added or removed while tracking: Word marks the paragraph mark itself. */
function paragraphMarkRevision(node: SerializedNode): { run?: { insertion?: { id: number; author: string; date: string }; deletion?: { id: number; author: string; date: string } } } {
  const last = node.children?.[node.children.length - 1];
  if (!last || (last.type !== 'tracked-insert' && last.type !== 'tracked-delete') || !last.children?.some((c) => c.type === 'para-mark')) return {};
  const change = { id: ++revisionId, author: last.author || 'Unknown', date: new Date(last.date ?? Date.now()).toISOString() };
  return { run: last.type === 'tracked-insert' ? { insertion: change } : { deletion: change } };
}

/** Text runs for a block's inline children; tracked changes become Word revisions. */
function textRunsFromChildren(
  children: SerializedNode[] | undefined,
  revision?: { kind: 'insert' | 'delete'; author: string; date: string },
): ParagraphChild[] {
  if (!children?.length) return [new TextRun('')];

  const runs: ParagraphChild[] = [...unplacedCommentRuns()];
  for (const child of children) {
    const refs = referenceRuns(child);
    if (refs) { runs.push(...refs); continue; }
    if (child.type === 'text') {
      if (!revision) runs.push(new TextRun(runOptions(child)));
      else {
        const options = { ...runOptions(child), id: ++revisionId, author: revision.author, date: revision.date };
        runs.push(revision.kind === 'insert' ? new InsertedTextRun(options) : new DeletedTextRun(options));
      }
    } else if (child.type === 'image') {
      runs.push(imageRun(child));
    } else if (child.type === 'linebreak') {
      if (!revision) runs.push(new TextRun({ break: 1 }));
      else {
        const options = { break: 1, id: ++revisionId, author: revision.author, date: revision.date };
        runs.push(revision.kind === 'insert' ? new InsertedTextRun(options) : new DeletedTextRun(options));
      }
    } else if (child.type === 'tab') {
      runs.push(new TextRun({ ...runOptions(child), text: undefined, children: [new Tab()] }));
    } else if (child.type === 'tracked-insert' || child.type === 'tracked-delete') {
      runs.push(
        ...textRunsFromChildren(child.children, {
          kind: child.type === 'tracked-insert' ? 'insert' : 'delete',
          author: child.author || 'Unknown',
          date: new Date(child.date ?? Date.now()).toISOString(),
        }),
      );
    } else if ((child.type === 'link' || child.type === 'autolink') && child.url && !child.isUnlinked) {
      // Real Word hyperlinks: web/email addresses, or a bookmark (heading) in this document.
      const saved = cellRunDefaults;
      // Word's Hyperlink character style gives the blue underline, so it isn't
      // stored as the text's own formatting.
      cellRunDefaults = { ...saved, style: 'Hyperlink' };
      const linkRuns = textRunsFromChildren(child.children, revision);
      cellRunDefaults = saved;
      if (child.url.startsWith('#')) runs.push(new InternalHyperlink({ anchor: wordBookmarkName(child.url.slice(1)), children: linkRuns }));
      else if (/^(https?:|mailto:|tel:)/i.test(child.url)) runs.push(new ExternalHyperlink({ link: child.url, children: linkRuns }));
      else runs.push(...linkRuns);
    } else if (child.type === 'tracked-format') {
      // Word records the old formatting on each run (a formatting revision).
      const change = { author: child.author || 'Unknown', date: new Date(child.date ?? Date.now()).toISOString() };
      for (const inner of child.children ?? []) {
        if (inner.type !== 'text') { runs.push(...textRunsFromChildren([inner], revision)); continue; }
        const { text: _old, ...before } = runOptions({ ...inner, format: child.oldFormat ?? 0, style: child.oldStyle ?? '' });
        void _old;
        runs.push(new TextRun({ ...runOptions(inner), revision: { id: ++revisionId, ...change, ...before } }));
      }
    } else if (child.type === 'mark') {
      runs.push(...commentRuns(child, child.children?.length ? textRunsFromChildren(child.children, revision) : []));
    } else if (child.children?.length) {
      runs.push(...textRunsFromChildren(child.children, revision)); // other inline wrappers
    }
  }
  return runs.length ? runs : [new TextRun('')];
}

function headingLevel(tag: string | undefined): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
  switch (tag) {
    case 'h1': return HeadingLevel.HEADING_1;
    case 'h2': return HeadingLevel.HEADING_2;
    case 'h3': return HeadingLevel.HEADING_3;
    case 'h4': return HeadingLevel.HEADING_4;
    case 'h5': return HeadingLevel.HEADING_5;
    case 'h6': return HeadingLevel.HEADING_6;
    default: return HeadingLevel.HEADING_1;
  }
}

/** Numbering definitions made during an export: one per top-level list, so each numbers on its own. */
let listConfigs: { reference: string; levels: ListLevel[] }[] = [];

const DOCX_FORMAT: Record<string, (typeof LevelFormat)[keyof typeof LevelFormat]> = {
  decimal: LevelFormat.DECIMAL,
  lowerLetter: LevelFormat.LOWER_LETTER,
  upperLetter: LevelFormat.UPPER_LETTER,
  lowerRoman: LevelFormat.LOWER_ROMAN,
  upperRoman: LevelFormat.UPPER_ROMAN,
  bullet: LevelFormat.BULLET,
};

function numberingConfig({ reference, levels }: { reference: string; levels: ListLevel[] }) {
  return {
    reference,
    levels: levels.map(({ level, style, start, check }) => ({
      level,
      // Checklist boxes are written on each item (checked or not).
      format: check ? LevelFormat.NONE : DOCX_FORMAT[style.docxFormat],
      text: check ? '' : style.docxText(level),
      start,
      alignment: AlignmentType.START,
      style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
    })),
  };
}

/** Where a list's numbering is while its items are written. */
interface ListContext {
  reference: string;
  levels: ListLevel[];
  /** The last number written at each level (null: none yet since a higher level). */
  current: (number | null)[];
}

function newListReference(levels: ListLevel[]): string {
  const reference = `kw-list-${listConfigs.length + 1}`;
  listConfigs.push({ reference, levels });
  return reference;
}

function isWrapperItem(item: SerializedNode): boolean {
  const children = item.children ?? [];
  return children.length > 0 && children.every((c) => c.type === 'list');
}

function convertListItems(list: SerializedNode, ctx: ListContext, level = 0): Paragraph[] {
  const paragraphs: Paragraph[] = [];
  const items = (list.children ?? []).filter((c) => c.type === 'listitem');
  const numbers = list.listType === 'number'
    ? numberItems(typeof list.start === 'number' ? list.start : 1, items.map((item) => ({
      restart: typeof item.$?.kwRestart === 'number' ? item.$.kwRestart : null,
      wrapper: isWrapperItem(item),
    })))
    : items.map(() => null);
  const lvl = Math.min(level, 8);

  items.forEach((item, index) => {
    const inlineChildren = item.children?.filter((c) => c.type !== 'list' && c.type !== 'paragraph' && c.type !== 'heading') ?? [];
    const nestedLists = item.children?.filter((c) => c.type === 'list') ?? [];
    const blockChildren = item.children?.filter((c) => c.type === 'paragraph' || c.type === 'heading') ?? [];

    // Lexical keeps a nested list in an item of its own: that item is not numbered.
    if (!isWrapperItem(item)) {
      const number = numbers[index];
      if (number !== null) {
        // Word counts on from the last number at this level (or the level's start):
        // where this item's number differs (restart, set value), begin a new Word numbering.
        const expected = ctx.current[lvl] === null ? ctx.levels[lvl].start : ctx.current[lvl]! + 1;
        if (number !== expected) {
          const levels = ctx.levels.map((l, k) => ({
            ...l,
            start: k < lvl ? (ctx.current[k] ?? l.start - 1) + 1 : k === lvl ? number : l.start,
          }));
          ctx.levels = levels;
          ctx.reference = newListReference(levels);
        }
        ctx.current[lvl] = number;
        for (let k = lvl + 1; k < ctx.current.length; k += 1) ctx.current[k] = null;
      }
      let runs: ParagraphChild[];
      if (blockChildren.length) {
        runs = blockChildren.flatMap((b) => textRunsFromChildren(b.children));
      } else {
        runs = textRunsFromChildren(inlineChildren.length ? inlineChildren : item.children);
      }
      if (typeof item.checked === 'boolean') runs = [new TextRun(item.checked ? '\u2611 ' : '\u2610 '), ...runs];
      const layout = layoutOf(blockChildren[0] ?? item, false);
      paragraphs.push(
        new Paragraph({
          children: runs,
          alignment: alignmentFromFormat(item.format),
          ...(layout.spacing ? { spacing: layout.spacing } : {}),
          numbering: { reference: ctx.reference, level: lvl },
          ...paragraphMarkRevision(blockChildren[0] ?? item),
        }),
      );
    }

    for (const nested of nestedLists) {
      paragraphs.push(...convertListItems(nested, ctx, level + 1));
    }
  });
  return paragraphs;
}

function convertList(node: SerializedNode): Paragraph[] {
  const levels = listLevels(node);
  return convertListItems(node, { reference: newListReference(levels), levels, current: levels.map(() => null) });
}

/** The paragraph style a block names (paragraphs without one are Normal). */
function styleOf(node: SerializedNode): { style?: string } {
  return typeof node.$?.kwStyle === 'string' ? { style: node.$.kwStyle } : {};
}

/** A paragraph's runs; a caption is bookmarked whole so "Entire caption" references work in Word. */
function captionRuns(node: SerializedNode): ParagraphChild[] {
  const runs = textRunsFromChildren(node.children);
  const number = node.children?.find((c) => c.type === 'caption-number');
  return number && typeof number.captionId === 'string' ? bookmarked(refBookmark.captionText(number.captionId), runs) : runs;
}

function convertBlock(node: SerializedNode): (Paragraph | Table)[] {
  switch (node.type) {
    case 'paragraph':
      return [
        new Paragraph({
          ...styleOf(node),
          children: captionRuns(node),
          alignment: alignmentFromFormat(node.format),
          ...layoutOf(node),
          ...paragraphMarkRevision(node),
        }),
        ...captionParagraphs(node.children),
      ];

    case 'heading': {
      // A heading that links point to carries a Word bookmark with its anchor.
      const anchor = (node.$?.kwAnchor as string | undefined) ?? null;
      const runs = textRunsFromChildren(node.children);
      return [
        new Paragraph({
          ...(typeof node.$?.kwStyle === 'string' ? styleOf(node) : { heading: headingLevel(node.tag) }),
          children: anchor ? [new Bookmark({ id: wordBookmarkName(anchor), children: runs })] : runs,
          alignment: alignmentFromFormat(node.format),
          ...layoutOf(node),
          ...paragraphMarkRevision(node),
        }),
      ];
    }

    case 'quote': {
      // A quote holds text. Its look (italic, grey, indented, a bar on the left)
      // comes from Word's Quote style, so it stays a style after a round trip.
      const runs = textRunsFromChildren(node.children);
      return [
        new Paragraph({
          style: typeof node.$?.kwStyle === 'string' ? node.$.kwStyle : 'Quote',
          children: runs,
          alignment: alignmentFromFormat(node.format),
          ...layoutOf(node),
        }),
      ];
    }

    case 'list':
      return convertList(node);

    case 'table':
      return [convertTable(node)];

    case 'page-break':
      return [new Paragraph({ children: [new PageBreak()] })];
    case 'column-break':
      return [new Paragraph({ children: [new ColumnBreak()] })];
    case 'section-break':
      return [];

    case 'horizontalrule':
      // Word's border line: an empty paragraph with a bottom border.
      return [new Paragraph({ children: [], border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'auto', space: 1 } } })];

    case 'image':
      return [new Paragraph({ children: [imageRun(node)] }), ...captionParagraphs([node])];

    case 'toc':
      return tocParagraphs(node);

    default:
      if (node.children?.length) {
        return node.children.flatMap(convertBlock);
      }
      return [];
  }
}

const DOCX_BORDER_STYLE = {
  solid: BorderStyle.SINGLE,
  dashed: BorderStyle.DASHED,
  dotted: BorderStyle.DOTTED,
  double: BorderStyle.DOUBLE,
  none: BorderStyle.NONE,
} as const;

/** A Word cell border (size in eighths of a point; 1 px = 0.75 pt). */
function docxBorder(side: BorderSide | null) {
  if (!side || side.width <= 0 || side.style === 'none') return { style: BorderStyle.NONE, size: 0, color: 'auto' };
  return { style: DOCX_BORDER_STYLE[side.style], size: Math.max(2, Math.round(side.width * 6)), color: side.color.replace('#', '').toUpperCase() };
}

function convertTable(node: SerializedNode): Table {
  const rowNodes = (node.children ?? []).filter((c) => c.type === 'tablerow');
  // Number of grid columns: the widest row, counting column spans.
  const columns = Math.max(
    1,
    ...rowNodes.map((row) => (row.children ?? [])
      .filter((c) => c.type === 'tablecell')
      .reduce((sum, cell) => sum + Math.max(1, cell.colSpan ?? 1), 0)),
  );
  // Widths set by dragging table borders in the editor; otherwise share the page width equally.
  const widths = docxColumnWidths(node.colWidths, columns);
  const columnWidths = widths ?? Array<number>(columns).fill(Math.round(9000 / columns));
  const design = designFromJson(node);
  // Without a table design, a first row of header cells is Word's header row
  // (marked to repeat, which is how Word and screen readers know it).
  const firstCells = (rowNodes[0]?.children ?? []).filter((c) => c.type === 'tablecell');
  const headerCells = firstCells.length > 0 && firstCells.every((c) => ((c.headerState ?? 0) & 1) === 1);
  const repeatHeader = design ? design.headerRow && design.repeatHeader : headerCells && rowNodes.length > 1;

  // Track which grid columns are covered by row spans from above, to find each cell's first column.
  const covered: number[] = Array(columns).fill(0);
  const rows = rowNodes.map((row, rowIndex) => {
    let col = 0;
    const cells = (row.children ?? [])
      .filter((c) => c.type === 'tablecell')
      .map((cell) => {
        while (col < columns && covered[col] > 0) col += 1;
        const columnSpan = Math.max(1, cell.colSpan ?? 1);
        const rowSpan = Math.max(1, cell.rowSpan ?? 1);
        const startCol = col;
        const width = columnWidths.slice(col, col + columnSpan).reduce((a, b) => a + b, 0);
        for (let i = col; i < col + columnSpan && i < columns; i += 1) covered[i] = rowSpan;
        col += columnSpan;
        // The same look the editor paints: table style, shading, borders.
        const look = cellLook(design, {
          row: rowIndex, col: startCol, rowSpan, colSpan: columnSpan, rows: rowNodes.length, cols: columns,
        }, { backgroundColor: cell.backgroundColor, borders: cellBordersFromJson(cell), isHeader: ((cell.headerState ?? 0) & 1) === 1 });
        cellRunDefaults = { color: look.color?.replace('#', '').toUpperCase(), bold: look.bold };
        const cellBlocks = (cell.children ?? []).flatMap(convertBlock);
        cellRunDefaults = {};
        const fill = hexColor(look.fill ?? undefined);
        const valign = cell.verticalAlign === 'middle' ? VerticalAlign.CENTER : cell.verticalAlign === 'bottom' ? VerticalAlign.BOTTOM : undefined;
        return new TableCell({
          children: cellBlocks.length ? cellBlocks : [new Paragraph('')],
          width: { size: width || 2000, type: WidthType.DXA },
          ...(columnSpan > 1 ? { columnSpan } : {}),
          ...(rowSpan > 1 ? { rowSpan } : {}),
          ...(fill ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill } } : {}),
          ...(valign ? { verticalAlign: valign } : {}),
          borders: {
            top: docxBorder(look.borders.top),
            bottom: docxBorder(look.borders.bottom),
            left: docxBorder(look.borders.left),
            right: docxBorder(look.borders.right),
          },
        });
      });
    // This row is done: count down the row spans that covered it.
    for (let i = 0; i < columns; i += 1) if (covered[i] > 0) covered[i] -= 1;
    const height = storedRowHeight(row.height);
    return new TableRow({
      children: cells,
      ...(height ? { height: { value: Math.round(height * PX_TO_TWIPS), rule: HeightRule.ATLEAST } } : {}),
      ...(rowIndex === 0 && repeatHeader ? { tableHeader: true } : {}),
      ...(rowCantSplitFromJson(row) ? { cantSplit: true } : {}),
    });
  });

  // Cell borders say everything; no extra table-level grid.
  const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const borders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  return widths
    ? new Table({ rows, columnWidths, borders, width: { size: columnWidths.reduce((a, b) => a + b, 0), type: WidthType.DXA } })
    : new Table({ rows, columnWidths, borders, width: { size: 100, type: WidthType.PERCENTAGE } });
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function hexColor(color?: string): string | undefined {
  if (!color) return undefined;
  return color.replace('#', '').toUpperCase();
}

function brandingHeaderParagraph(branding: DocumentBranding): Paragraph {
  const runs: (TextRun | ImageRun)[] = [];
  if (branding.logoDataUrl) {
    try {
      const isPng = branding.logoDataUrl.includes('image/png');
      runs.push(
        new ImageRun({
          type: isPng ? 'png' : 'jpg',
          data: dataUrlToUint8Array(branding.logoDataUrl),
          transformation: { width: 80, height: 40 },
        }),
      );
    } catch {
      // skip invalid logo data
    }
  }
  if (branding.companyName) {
    runs.push(
      new TextRun({
        text: branding.logoDataUrl ? `  ${branding.companyName}` : branding.companyName,
        bold: true,
        size: 28,
        color: hexColor(branding.primaryColor),
      }),
    );
  }
  return new Paragraph({ children: runs.length ? runs : [new TextRun('')] });
}

/** Header/footer text with {page}, {pages}, {title} and {date} turned into Word fields or text. */
function headerFooterRuns(text: string, title: string): TextRun[] {
  const parts = text.split(/(\{(?:page|pages|title|date)\})/i).filter(Boolean);
  return parts.map((part) => {
    switch (part.toLowerCase()) {
      case '{page}': return new TextRun({ children: [PageNumber.CURRENT], size: 18 });
      case '{pages}': return new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18 });
      case '{title}': return new TextRun({ text: title, size: 18 });
      case '{date}': return new TextRun({ text: formatDate(new Date()), size: 18 });
      default: return new TextRun({ text: part, size: 18 });
    }
  });
}

const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT } as const;

/** One header or footer's paragraphs: a picture, then left/centre/right text on tab stops. */
function headerFooterParagraphs(parts: HeaderFooterParts | undefined, title: string, contentWidthTwips: number): Paragraph[] {
  if (!parts || !hasParts(parts)) return [];
  const out: Paragraph[] = [];
  if (parts.image) {
    const decoded = decodeDataUrl(parts.image.src);
    const type = decoded ? docxImageType(decoded.mime) : null;
    if (decoded && type) {
      const natural = imageDimensions(decoded.bytes);
      const height = parts.image.height;
      const width = natural && natural.height ? Math.round((natural.width / natural.height) * height) : height * 2;
      out.push(new Paragraph({
        alignment: ALIGN[parts.image.align],
        children: [new ImageRun({ type, data: decoded.bytes, transformation: { width, height } })],
      }));
    }
  }
  if (parts.left || parts.center || parts.right) {
    const runs: TextRun[] = [];
    if (parts.left) runs.push(...headerFooterRuns(parts.left, title));
    if (parts.center || parts.right) runs.push(new TextRun({ children: [new Tab()] }));
    if (parts.center) runs.push(...headerFooterRuns(parts.center, title));
    if (parts.right) runs.push(new TextRun({ children: [new Tab()] }), ...headerFooterRuns(parts.right, title));
    out.push(new Paragraph({
      tabStops: [
        { type: TabStopType.CENTER, position: Math.round(contentWidthTwips / 2) },
        { type: TabStopType.RIGHT, position: contentWidthTwips },
      ],
      children: runs,
    }));
  }
  return out;
}

/** A picture watermark: the washed-out image floating behind the text, centred on the page. */
function watermarkImageParagraph(src: string, contentWidthTwips: number): Paragraph | null {
  const decoded = decodeDataUrl(src);
  const type = decoded ? docxImageType(decoded.mime) : null;
  if (!decoded || !type) return null;
  const natural = imageDimensions(decoded.bytes);
  const width = Math.round(contentWidthTwips / 15); // px
  const height = natural && natural.width ? Math.round((natural.height / natural.width) * width) : width;
  return new Paragraph({
    children: [new ImageRun({
      type, data: decoded.bytes, transformation: { width, height },
      floating: {
        horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, align: HorizontalPositionAlign.CENTER },
        verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, align: VerticalPositionAlign.CENTER },
        behindDocument: true,
        allowOverlap: true,
        wrap: { type: TextWrappingType.NONE },
      },
    })],
  });
}

const BORDER_STYLES: Record<PageBorder['style'], (typeof BorderStyle)[keyof typeof BorderStyle]> = {
  single: BorderStyle.SINGLE, double: BorderStyle.DOUBLE, dashed: BorderStyle.DASHED, dotted: BorderStyle.DOTTED,
};

/** Section page borders, 24 pt in from the page edge as Word sets them. */
function pageBorders(border: PageBorder) {
  // Word measures border width in eighths of a point (2–96).
  const side = { style: BORDER_STYLES[border.style], size: Math.max(2, Math.min(96, Math.round(border.width * 8))), color: border.color.replace('#', '').toUpperCase(), space: 24 };
  return {
    pageBorders: { display: PageBorderDisplay.ALL_PAGES, offsetFrom: PageBorderOffsetFrom.PAGE },
    pageBorderTop: side, pageBorderRight: side, pageBorderBottom: side, pageBorderLeft: side,
  };
}

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Word's own VML for a text watermark ("PowerPlusWaterMarkObject"), sized to the text width. */
export function textWatermarkVml(watermark: Watermark, contentWidthPt: number, index: number): string {
  const text = (watermark.text ?? '').trim();
  const diagonal = watermark.layout !== 'horizontal';
  const width = Math.round(contentWidthPt);
  const height = Math.round(width / Math.max(2.5, text.length * 0.62));
  const color = xmlEscape(watermark.color ?? '#c0c0c0');
  return '<w:r><w:rPr><w:noProof/></w:rPr><w:pict>'
    + '<v:shapetype id="_x0000_t136" coordsize="21600,21600" o:spt="136" adj="10800" path="m@7,l@8,m@5,21600l@6,21600e">'
    + '<v:formulas><v:f eqn="sum #0 0 10800"/><v:f eqn="prod #0 2 1"/><v:f eqn="sum 21600 0 @1"/><v:f eqn="sum 0 0 @2"/><v:f eqn="sum 21600 0 @3"/><v:f eqn="if @0 @3 0"/><v:f eqn="if @0 21600 @1"/><v:f eqn="if @0 0 @2"/><v:f eqn="if @0 @4 21600"/><v:f eqn="mid @5 @6"/><v:f eqn="mid @8 @5"/><v:f eqn="mid @7 @8"/><v:f eqn="mid @6 @7"/><v:f eqn="sum @6 0 @5"/></v:formulas>'
    + '<v:path textpathok="t" o:connecttype="custom" o:connectlocs="@9,0;@10,10800;@11,21600;@12,10800" o:connectangles="270,180,90,0"/>'
    + '<v:textpath on="t" fitshape="t"/><v:handles><v:h position="#0,bottomRight" xrange="6629,14971"/></v:handles><o:lock v:ext="edit" text="t" shapetype="t"/></v:shapetype>'
    + `<v:shape id="PowerPlusWaterMarkObject${index}" o:spid="_x0000_s${2049 + index}" type="#_x0000_t136" `
    + `style="position:absolute;margin-left:0;margin-top:0;width:${width}pt;height:${height}pt;${diagonal ? 'rotation:315;' : ''}z-index:-251657216;mso-position-horizontal:center;mso-position-horizontal-relative:margin;mso-position-vertical:center;mso-position-vertical-relative:margin" `
    + `o:allowincell="f" fillcolor="${color}" stroked="f"><v:fill opacity=".5"/><v:textpath style="font-family:&quot;Calibri&quot;;font-size:1pt" string="${xmlEscape(text)}"/></v:shape>`
    + '</w:pict></w:r>';
}

const VML_NAMESPACES: Record<string, string> = {
  'xmlns:v': 'urn:schemas-microsoft-com:vml',
  'xmlns:o': 'urn:schemas-microsoft-com:office:office',
};

/** Put a text watermark into every header part of a finished .docx. */
/** Edits word/document.xml inside a built .docx. */
async function rewriteDocumentXml(blob: Blob, edit: (xml: string) => string): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(blob);
  const file = zip.file('word/document.xml');
  if (!file) return blob;
  zip.file('word/document.xml', edit(await file.async('string')));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export async function addTextWatermark(blob: Blob, watermark: Watermark, contentWidthPt: number): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(blob);
  const headers = Object.keys(zip.files).filter((name) => /^word\/header\d+\.xml$/.test(name)).sort();
  let index = 0;
  for (const name of headers) {
    let xml = await zip.file(name)!.async('string');
    const rootMatch = xml.match(/<w:hdr\b[^>]*>/);
    if (!rootMatch) continue;
    let root = rootMatch[0];
    for (const [ns, uri] of Object.entries(VML_NAMESPACES)) {
      if (!root.includes(`${ns}=`)) root = root.replace(/>$/, ` ${ns}="${uri}">`);
    }
    xml = xml.replace(rootMatch[0], root);
    index += 1;
    const run = textWatermarkVml(watermark, contentWidthPt, index);
    const lastP = xml.lastIndexOf('</w:p>');
    xml = lastP >= 0 ? xml.slice(0, lastP) + run + xml.slice(lastP) : xml.replace('</w:hdr>', `<w:p>${run}</w:p></w:hdr>`);
    zip.file(name, xml);
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

const NUMBER_FORMATS: Record<string, (typeof NumberFormat)[keyof typeof NumberFormat]> = {
  decimal: NumberFormat.DECIMAL,
  lowerRoman: NumberFormat.LOWER_ROMAN,
  upperRoman: NumberFormat.UPPER_ROMAN,
  lowerLetter: NumberFormat.LOWER_LETTER,
  upperLetter: NumberFormat.UPPER_LETTER,
};

/** Headers and footers for the section: default, first page and even pages, with branding added. */
function buildHeadersFooters(setup: PageSetup, title: string, branding: DocumentBranding | null, contentWidthTwips: number) {
  const all = resolveHeaderFooters(setup);
  const watermarkPicture = setup.watermark?.image ? watermarkImageParagraph(setup.watermark.image, contentWidthTwips) : null;
  // Word keeps a watermark in the page header, so every header needs to exist when there is one.
  const needsHeader = Boolean(setup.watermark?.text || watermarkPicture);
  const header = (parts?: HeaderFooterParts, withBrand = true) => {
    const paragraphs = headerFooterParagraphs(parts, title, contentWidthTwips);
    if (withBrand && branding && (branding.companyName || branding.logoDataUrl)) paragraphs.unshift(brandingHeaderParagraph(branding));
    if (watermarkPicture) paragraphs.push(watermarkImageParagraph(setup.watermark!.image!, contentWidthTwips)!);
    if (!paragraphs.length && needsHeader) paragraphs.push(new Paragraph(''));
    return paragraphs.length ? new Header({ children: paragraphs }) : undefined;
  };
  const footer = (parts?: HeaderFooterParts, withBrand = true) => {
    const paragraphs = headerFooterParagraphs(parts, title, contentWidthTwips);
    if (withBrand && branding?.headerText?.trim()) {
      paragraphs.unshift(new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: branding.headerText, size: 18, color: hexColor(branding.primaryColor) })],
      }));
    }
    return paragraphs.length ? new Footer({ children: paragraphs }) : undefined;
  };
  const empty = () => ({ header: header(undefined, false) ?? new Header({ children: [new Paragraph('')] }), footer: new Footer({ children: [new Paragraph('')] }) });
  const def = { header: header(all.default.header), footer: footer(all.default.footer) };
  // A first page with nothing set is blank (a cover page), as before.
  const first = setup.differentFirstPage
    ? { header: header(all.first?.header, false) ?? empty().header, footer: footer(all.first?.footer, false) ?? empty().footer }
    : null;
  const even = setup.differentOddEven
    ? { header: header(all.even?.header) ?? empty().header, footer: footer(all.even?.footer) ?? empty().footer }
    : null;
  const any = def.header || def.footer || first || even;
  if (!any) return { headers: undefined, footers: undefined };
  return {
    headers: { default: def.header ?? new Header({ children: [] }), ...(first ? { first: first.header } : {}), ...(even ? { even: even.header } : {}) },
    footers: { default: def.footer ?? new Footer({ children: [] }), ...(first ? { first: first.footer } : {}), ...(even ? { even: even.footer } : {}) },
  };
}

/** Convert Lexical editorState.toJSON() output to a DOCX Blob. */
/** Convert to PNG in the browser (for WebP, SVG, AVIF…); null where that isn't possible (e.g. tests). */
async function convertToPng(src: string): Promise<Uint8Array | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('load failed'));
      img.src = src;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1;
    canvas.height = img.naturalHeight || 1;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return decodeDataUrl(canvas.toDataURL('image/png'))?.bytes ?? null;
  } catch {
    return null;
  }
}

/** Decode every picture once, converting formats Word can't embed. */
async function prepareDocxImages(root: SerializedNode | undefined): Promise<Map<string, PreparedDocxImage>> {
  const sources = new Set<string>();
  const walk = (node: SerializedNode | undefined) => {
    if (!node) return;
    if (node.type === 'image' && node.src) sources.add(node.src);
    node.children?.forEach(walk);
  };
  walk(root);
  const out = new Map<string, PreparedDocxImage>();
  for (const src of sources) {
    const decoded = decodeDataUrl(src);
    const type = decoded ? docxImageType(decoded.mime) : null;
    if (decoded && type) {
      out.set(src, { type, data: decoded.bytes, natural: imageDimensions(decoded.bytes) });
      continue;
    }
    const png = await convertToPng(src);
    if (png) out.set(src, { type: 'png', data: png, natural: imageDimensions(png) });
  }
  return out;
}

export async function lexicalToDocxBlob(
  editorStateJson: unknown,
  title = 'Document',
  branding?: DocumentBranding | null,
  pageSetup?: PageSetup | null,
  extras: { comments?: DocumentComment[] } = {},
): Promise<Blob> {
  const setup = normalizePageSetup(pageSetup);
  const twips = (value: number) => Math.round(value * 1440);
  const brand = branding && hasBranding(branding) ? branding : null;
  const root = (editorStateJson as { root?: SerializedNode }).root;
  exportImages = await prepareDocxImages(root);
  figureNumber = 0;
  imageCounter = 0;
  refIndex = indexDocument(root);
  equationOmml = await prepareEquations(root);
  equationXml = [];
  footnoteBodies = {};
  endnoteBodies = {};
  footnoteCount = 0;
  endnoteCount = 0;
  listConfigs = [];
  exportComments = prepareComments(root, extras.comments ?? []);
  const real0 = pageInches(setup);
  const contentWidthTwips = twips(real0.width - real0.left - real0.right);

  // One Word section per KaiWriter section; a section without headers of its own uses the one before's.
  const sections = splitSections(root?.children as Array<SerializedNode & { start?: unknown; settings?: unknown }> | undefined, setup).map((section, index) => {
    const s = { ...section.setup, differentOddEven: setup.differentOddEven, watermark: setup.watermark };
    const inches = pageInches({ ...s, orientation: 'Portrait' });
    // The text width with the orientation applied (Word swaps the paper size itself for landscape).
    const real = pageInches(s);
    const textTwips = twips(real.width - real.left - real.right);
    const cols = columnWidths(s.columns, textTwips, 1440);
    pageWidthPx = Math.round((Math.max(...cols.widths) / 1440) * 96);
    textWidthTwips = Math.round(Math.max(...cols.widths));
    const blocks = section.blocks.flatMap(convertBlock);
    const { headers, footers } = section.ownHeaders ? buildHeadersFooters(s, title, brand, textTwips) : { headers: undefined, footers: undefined };
    const columns = s.columns && s.columns.count > 1 ? {
      column: {
        count: s.columns.count,
        space: Math.round(cols.spacing),
        separate: Boolean(s.columns.separator),
        equalWidth: !s.columns.preset,
        ...(s.columns.preset ? { children: cols.widths.map((w, k) => new Column({ width: Math.round(w), ...(k < cols.widths.length - 1 ? { space: Math.round(cols.spacing) } : {}) })) } : {}),
      },
    } : {};
    const numbering = s.pageNumberStart !== undefined || (s.pageNumberFormat && s.pageNumberFormat !== 'decimal')
      ? { pageNumbers: { ...(s.pageNumberStart !== undefined ? { start: s.pageNumberStart } : {}), formatType: NUMBER_FORMATS[s.pageNumberFormat ?? 'decimal'] } }
      : {};
    return {
      properties: {
        ...(index > 0 ? { type: section.start === 'continuous' ? SectionType.CONTINUOUS : SectionType.NEXT_PAGE } : {}),
        titlePage: Boolean(s.differentFirstPage),
        ...(setup.lineNumbers ? { lineNumbers: { countBy: 1, restart: setup.lineNumbers === 'page' ? LineNumberRestartFormat.NEW_PAGE : LineNumberRestartFormat.CONTINUOUS } } : {}),
        ...columns,
        page: {
          ...(setup.pageBorder ? { borders: pageBorders(setup.pageBorder) } : {}),
          size: {
            width: twips(inches.width),
            height: twips(inches.height),
            orientation: s.orientation === 'Landscape' ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
          },
          margin: {
            top: twips(inches.top),
            right: twips(inches.right),
            bottom: twips(inches.bottom),
            left: twips(inches.left),
            header: twips(inches.headerDistance),
            footer: twips(inches.footerDistance),
          },
          ...numbering,
        },
      },
      ...(headers ? { headers } : {}),
      ...(footers ? { footers } : {}),
      children: blocks.length ? blocks : [new Paragraph('')],
    };
  });

  const hasToc = (root?.children ?? []).some((c) => (c as SerializedNode).type === 'toc');
  const hasFields = hasToc || refIndex.captions.size > 0 || JSON.stringify(root ?? {}).includes('"type":"cross-ref"');
  const doc = new Document({
    title,
    ...(setup.pageColor ? { background: { color: setup.pageColor.replace('#', '').toUpperCase() } } : {}),
    ...(setup.hyphenation ? { hyphenation: { autoHyphenation: true } } : {}),
    evenAndOddHeaderAndFooters: Boolean(setup.differentOddEven),
    styles: docxStyles(parseSavedStyles(root?.$?.kwStyles)) as IStylesOptions,
    numbering: { config: listConfigs.map(numberingConfig) },
    ...(footnoteCount ? { footnotes: footnoteBodies } : {}),
    ...(endnoteCount ? { endnotes: endnoteBodies } : {}),
    ...(exportComments ? { comments: { children: exportComments.options } } : {}),
    // Fields (TOC, cross-references, captions) are refreshed when Word opens the file.
    ...(hasFields ? { features: { updateFields: true } } : {}),
    sections,
  });

  let blob = await Packer.toBlob(doc);
  blob = await rewriteDocumentXml(blob, (xml) => applyEquations(renumberBookmarks(hasToc ? applyTocFields(xml) : xml), equationXml));
  if (setup.watermark?.text && !setup.watermark.image) return addTextWatermark(blob, setup.watermark, (contentWidthTwips / 20));
  return blob;
}
