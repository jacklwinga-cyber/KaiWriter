/**
 * Converts a Lexical editor state (editorState.toJSON()) into a pdfmake
 * document definition: selectable text, real page breaks, page size and
 * margins from the document's page setup, and a header/footer with page
 * numbers on every page.
 *
 * Pure (no pdfmake runtime import) so it can be unit-tested; exportPdf.ts
 * renders the definition.
 */
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { DocumentBranding } from './branding';
import { pdfColumnWidths, PX_TO_PT, storedRowHeight } from './tableLayout';
import { decodeDataUrl, displaySize, imageDimensions, imageVariantKey } from './imageData';
import { blockFormat, runFormat } from './textFormatting';
import { buildStyleSheet, defaultStyleId, parseSavedStyles, resolveStyle, type SavedStyles, type StyleBlock, type StyleSheet } from './documentStyles';
import { numberItems, savedListStyle, type SavedList } from '../components/editor/lists/listStyles';
import {
  cellBordersFromJson,
  cellLook,
  designFromJson,
  rowCantSplitFromJson,
  type BorderSide,
  type CellLook,
} from '../components/editor/table/tableDesign';
import {
  columnWidths,
  headerFooterForPage,
  normalizePageSetup,
  pagePoints,
  type PagePlace,
  type PageSetup,
} from './pageSetup';
import { splitSections } from './sections';
import { layoutTabRegions } from './pdfTabs';
import { equationKey, type PdfEquation } from './equationRender';
import { formatWordDate, normalizeDatePicture } from './dateFormat';
import {
  endnotesContent,
  footnoteBlock,
  footnoteRoom,
  footnotesByPage,
  prepareReferences,
  recordBlockPages,
  type BlockPages,
  referenceInline,
  tocContent,
  type PdfReferences,
} from './pdfReferences';
import { formatDateTime } from './dateFormat';

interface SerializedNode {
  type: string;
  /** Equations. */
  latex?: string;
  display?: boolean;
  children?: SerializedNode[];
  text?: string;
  format?: number | string;
  style?: string;
  tag?: string;
  listType?: string;
  start?: number;
  checked?: boolean;
  indent?: number;
  url?: string;
  isUnlinked?: boolean;
  src?: string;
  altText?: string;
  width?: number | 'inherit';
  height?: number | 'inherit';
  alignment?: string;
  headerState?: number;
  colSpan?: number;
  rowSpan?: number;
  backgroundColor?: string | null;
  /** Table column widths in CSS px (TableNode). */
  colWidths?: number[];
  maxWidth?: number;
  layout?: { wrap?: string; align?: string; offsetX?: number; offsetY?: number };
  rotation?: number;
  flipH?: boolean;
  flipV?: boolean;
  border?: { width: number; color: string } | null;
  caption?: string;
  decorative?: boolean;
  /** Lexical node state (table design, cell borders, row options). */
  $?: Record<string, unknown>;
}

type Inline = Exclude<Content, string> & { text: string | Inline[] };

export interface PdfOptions {
  title: string;
  pageSetup?: PageSetup | null;
  branding?: DocumentBranding | null;
  /**
   * Image sources resolved to PNG/JPEG data URLs (pdfmake supports only those),
   * keyed by imageVariantKey (rotation and flip baked in, see exportPdf).
   * Missing or null entries are replaced by their alt text.
   */
  images?: Record<string, string | null>;
  /** Show tracked changes (insertions underlined, deletions struck through) instead of the final text. */
  markup?: boolean;
  /** Comments to list at the end, under "Comments". */
  comments?: PdfComment[];
  /** The pages each referenced block was on in the last layout, to place footnotes and print page numbers. */
  blockPages?: BlockPages;
  /** Filled with the pages each referenced block lands on in this layout. */
  recordBlockPages?: BlockPages;
  /** Equations drawn for PDF (see equationRender), by equationKey. */
  equations?: Record<string, PdfEquation>;
}

export interface PdfComment {
  authorName: string;
  body: string;
  createdAt: number;
  resolved?: boolean;
}

/** Whether tracked changes are shown, while converting. */
let pdfMarkup = false;
let pdfEquations: Record<string, PdfEquation> = {};
/** References of the document being converted (numbers, link targets, notes). */
let pdfRefs: PdfReferences = prepareReferences(undefined);
const MARKUP_INSERT = '#1f5fa8';
const MARKUP_DELETE = '#b42318';

/** Inlines drawn as a tracked change. */
function asMarkup(inlines: Inline[], kind: 'insert' | 'delete'): Inline[] {
  return inlines.map((i) => ({
    ...(i as object),
    color: kind === 'insert' ? MARKUP_INSERT : MARKUP_DELETE,
    decoration: kind === 'insert' ? 'underline' : 'lineThrough',
  }) as Inline);
}

/** The comments, listed after the document. */
function commentsBlock(comments: PdfComment[]): Content[] {
  if (!comments.length) return [];
  return [
    { text: 'Comments', fontSize: 14, bold: true, pageBreak: 'before', margin: [0, 0, 0, 8] },
    ...comments.map((c, k) => ({
      text: [
        { text: `${k + 1}. ${c.authorName || 'Unknown'}`, bold: true },
        { text: ` · ${formatDateTime(c.createdAt)}${c.resolved ? ' · resolved' : ''}\n`, color: '#555555', fontSize: 9 },
        { text: c.body },
      ],
      margin: [0, 0, 0, 8],
    })),
  ] as unknown as Content[];
}

const F_BOLD = 1;
const F_ITALIC = 2;
const F_STRIKE = 4;
const F_UNDERLINE = 8;
const F_CODE = 16;
const F_SUBSCRIPT = 32;
const F_SUPERSCRIPT = 64;
const F_HIGHLIGHT = 128;

const BASE_FONT_SIZE = 12; // editor body text is 16px = 12pt
const HEADING_SIZES: Record<string, number> = { h1: 24, h2: 20, h3: 16, h4: 14, h5: 12, h6: 11 };

/** Picks font size, colors and font family out of a Lexical inline style string. */
function parseInlineStyle(style: string | undefined): Partial<Inline> {
  if (!style) return {};
  const result: Record<string, unknown> = {};
  for (const declaration of style.split(';')) {
    const [rawProp, ...rest] = declaration.split(':');
    const prop = rawProp?.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (!prop || !value) continue;
    if (prop === 'font-size') {
      const n = parseFloat(value);
      if (!Number.isNaN(n)) result.fontSize = value.endsWith('pt') ? n : n * PX_TO_PT;
    } else if (prop === 'color') {
      result.color = value;
    } else if (prop === 'background-color') {
      result.background = value;
    }
  }
  return result as Partial<Inline>;
}

function alignment(format: SerializedNode['format']): 'left' | 'center' | 'right' | 'justify' | undefined {
  if (format === 'center' || format === 'right' || format === 'justify') return format;
  if (format === 'end') return 'right';
  return undefined;
}

function inlineContent(nodes: SerializedNode[] | undefined, link?: string): Inline[] {
  const out: Inline[] = [];
  for (const node of nodes ?? []) {
    if (node.type === 'date-field') {
      out.push({ text: formatWordDate(new Date(), normalizeDatePicture((node as { format?: unknown }).format)) } as Inline);
      continue;
    }
    if (node.type === 'equation') {
      // In a line of text: written with Unicode (pdfmake can't put pictures inside text).
      const latex = typeof node.latex === 'string' ? node.latex : '';
      const eq = pdfEquations[equationKey(latex, node.display === true)];
      if (latex) out.push({ text: eq?.text ?? latex, italics: true, font: 'Roboto' } as Inline);
      continue;
    }
    const reference = referenceInline(pdfRefs, node);
    if (reference) {
      out.push(...(reference as unknown as Inline[]));
      continue;
    }
    switch (node.type) {
      case 'text': {
        const fmt = typeof node.format === 'number' ? node.format : 0;
        const decoration: Array<'underline' | 'lineThrough'> = [];
        if (fmt & F_UNDERLINE || link) decoration.push('underline');
        if (fmt & F_STRIKE) decoration.push('lineThrough');
        const run: Inline = {
          text: node.text ?? '',
          ...(fmt & F_BOLD ? { bold: true } : {}),
          ...(fmt & F_ITALIC ? { italics: true } : {}),
          ...(decoration.length ? { decoration: decoration.length === 1 ? decoration[0] : decoration } : {}),
          ...(fmt & F_CODE ? { background: '#f1f1f1', color: '#c7254e' } : {}),
          ...(fmt & F_HIGHLIGHT ? { background: '#fff3a3' } : {}),
          ...(fmt & F_SUBSCRIPT ? { sub: true } : {}),
          ...(fmt & F_SUPERSCRIPT ? { sup: true } : {}),
          ...(link ? (link.startsWith('#') ? { linkToDestination: link.slice(1), color: '#1a56db' } : { link, color: '#1a56db' }) : {}),
          ...parseInlineStyle(node.style),
        } as Inline;
        // All caps and character spacing (pdfmake has no small caps: those print as typed).
        const look = runFormat(node.style);
        if (look.allCaps) run.text = String(run.text).toUpperCase();
        if (look.letterSpacingPt) (run as Inline & { characterSpacing?: number }).characterSpacing = look.letterSpacingPt;
        out.push(run);
        break;
      }
      case 'linebreak':
        out.push({ text: '\n' } as Inline);
        break;
      case 'tab':
        out.push({ text: '    ' } as Inline);
        break;
      case 'link':
      case 'autolink':
        out.push(...inlineContent(node.children, node.isUnlinked ? link : node.url ?? link));
        break;
      case 'tracked-delete':
        // Deleted text pending review is not part of the document's current text, unless markup is shown.
        if (pdfMarkup) out.push(...asMarkup(inlineContent(node.children, link), 'delete'));
        break;
      case 'tracked-insert':
        out.push(...(pdfMarkup ? asMarkup(inlineContent(node.children, link), 'insert') : inlineContent(node.children, link)));
        break;
      default:
        if (node.children) out.push(...inlineContent(node.children, link));
        else if (node.text) out.push({ text: node.text } as Inline);
    }
  }
  return out;
}

/** pdfmake renders an empty text array as a zero-height line; keep blank paragraphs visible. */
function paragraphText(inlines: Inline[]): Inline[] | string {
  return inlines.length && inlines.some((i) => i.text !== '') ? inlines : ' ';
}

/**
 * Margins (left, top, right, bottom in pt) from the indent level and the
 * paragraph's own spacing and indents; `top`/`bottom` are the defaults.
 */
function indentMargin(node: SerializedNode, bottom: number, top = 0, extraSide = 0): [number, number, number, number] {
  const fmt = blockFormat(node);
  return [
    (node.indent ?? 0) * 24 + fmt.indentLeft * PX_TO_PT + extraSide,
    fmt.spaceBefore ? fmt.spaceBefore * PX_TO_PT : top,
    fmt.indentRight * PX_TO_PT + extraSide,
    fmt.spaceAfter ? fmt.spaceAfter * PX_TO_PT : bottom,
  ];
}

/** Line spacing and first-line indent (pdfmake can't do hanging indents). */
function paragraphExtras(node: SerializedNode): { lineHeight?: number; leadingIndent?: number } {
  const fmt = blockFormat(node);
  return {
    ...(fmt.lineHeight ? { lineHeight: fmt.lineHeight } : {}),
    ...(fmt.firstLine > 0 ? { leadingIndent: fmt.firstLine * PX_TO_PT } : {}),
  };
}

/** The document's styles, while converting. */
let pdfStyles: { sheet: StyleSheet; saved: SavedStyles | null } = { sheet: buildStyleSheet(null), saved: null };

/**
 * A block drawn in its paragraph style: only for styles the document names or
 * changed (unchanged built-ins keep the PDF's own look). The block's own
 * formatting still wins.
 */
function withStyle(node: SerializedNode, block: StyleBlock, content: Record<string, unknown>): Content {
  const own = typeof node.$?.kwStyle === 'string' ? node.$.kwStyle : null;
  const id = own ?? defaultStyleId(block);
  const { sheet, saved } = pdfStyles;
  const def = sheet.byId.get(id);
  if (!def) return content as unknown as Content;
  const touched = own !== null || sheet.theme.key !== 'kaiwriter'
    || Boolean(saved?.styles[id]) || Boolean(def.basedOn && saved?.styles[def.basedOn]);
  if (!touched) return content as unknown as Content;
  const look = resolveStyle(sheet, id);
  const fmt = blockFormat(node);
  const out: Record<string, unknown> = { ...content };
  if (look.sizePt) out.fontSize = look.sizePt;
  if (look.bold !== undefined) out.bold = look.bold;
  if (look.italic !== undefined) out.italics = look.italic;
  if (look.underline) out.decoration = 'underline';
  if (look.color) out.color = look.color;
  if (look.allCaps && typeof out.text === 'string') out.text = out.text.toUpperCase();
  if (look.align && !node.format) out.alignment = look.align;
  if (look.lineHeight && !fmt.lineHeight) out.lineHeight = look.lineHeight;
  if (look.firstLinePt && look.firstLinePt > 0 && !fmt.firstLine) out.leadingIndent = look.firstLinePt;
  const margin = (out.margin as [number, number, number, number] | undefined) ?? [0, 0, 0, 0];
  out.margin = [
    margin[0] + (look.indentLeftPt && !fmt.indentLeft ? look.indentLeftPt : 0),
    look.spaceBeforePt !== undefined && !fmt.spaceBefore ? look.spaceBeforePt : margin[1],
    margin[2],
    look.spaceAfterPt !== undefined && !fmt.spaceAfter ? look.spaceAfterPt : margin[3],
  ];
  return out as unknown as Content;
}

class Converter {
  private contentWidth: number;
  /** In newspaper columns a column break moves to the next column; elsewhere it starts a new page, as in Word. */
  inColumns = false;
  private readonly images: Record<string, string | null>;
  private figure = 0;

  constructor(contentWidth: number, images: Record<string, string | null>) {
    this.contentWidth = contentWidth;
    this.images = images;
  }

  setContentWidth(width: number): void {
    this.contentWidth = width;
  }

  blocks(nodes: SerializedNode[] | undefined): Content[] {
    const out: Content[] = [];
    for (const node of nodes ?? []) {
      if (node.type === 'page-break') {
        out.push({ text: '', pageBreak: 'after' });
        continue;
      }
      if (node.type === 'column-break') {
        // A top margin taller than any page makes pdfmake move to the next column (or page).
        out.push(this.inColumns ? { text: '', margin: [0, 100000, 0, 0] } : { text: '', pageBreak: 'after' });
        continue;
      }
      if (node.type === 'section-break') continue;
      const block = this.block(node);
      // An id for blocks that references point to (page numbers, links, footnote pages).
      const id = pdfRefs.blockIds.get(node);
      if (block && id && typeof block === 'object' && !('id' in block)) (block as { id?: string }).id = id;
      if (block) out.push(block);
    }
    return out;
  }

  private block(node: SerializedNode): Content | null {
    switch (node.type) {
      case 'paragraph': {
        const drawn = this.equationBlock(node);
        if (drawn) return drawn;
        if (node.children?.some((c) => c.type === 'image')) return this.paragraphWithImages(node);
        const tabbed = this.tabbedLine(node);
        if (tabbed) return withStyle(node, 'p', tabbed);
        return withStyle(node, 'p', {
          text: paragraphText(inlineContent(node.children)),
          alignment: alignment(node.format),
          margin: indentMargin(node, 6),
          ...paragraphExtras(node),
        });
      }
      case 'heading': {
        const size = HEADING_SIZES[node.tag ?? 'h1'] ?? 16;
        return withStyle(node, (node.tag ?? 'h1') as StyleBlock, {
          text: paragraphText(inlineContent(node.children)),
          fontSize: size,
          bold: true,
          alignment: alignment(node.format),
          margin: indentMargin(node, size * 0.3, size * 0.5),
          ...paragraphExtras(node),
          headlineLevel: Number((node.tag ?? 'h1').slice(1)) || 1,
          // Target for links to this heading.
          ...(typeof node.$?.kwAnchor === 'string' ? { id: node.$.kwAnchor } : {}),
        });
      }
      case 'quote':
        return withStyle(node, 'quote', {
          text: paragraphText(inlineContent(node.children)),
          italics: true,
          color: '#555555',
          alignment: alignment(node.format),
          margin: indentMargin(node, 8, 0, 24),
          ...paragraphExtras(node),
        });
      case 'code':
        return {
          table: {
            widths: ['*'],
            body: [[{ text: inlineContent(node.children).map((i) => i.text).join(''), fontSize: 10, preserveLeadingSpaces: true }]],
          },
          layout: 'noBorders',
          fillColor: '#f4f4f4',
          margin: [0, 0, 0, 8],
        } as Content;
      case 'list':
        return { ...(this.list(node) as object), margin: [0, 0, 0, 6] } as Content;
      case 'table':
        return this.table(node);
      case 'image':
        return this.image(node);
      case 'toc':
        return tocContent(pdfRefs, node);
      case 'horizontalrule':
        return {
          canvas: [{ type: 'line', x1: 0, y1: 0, x2: this.contentWidth, y2: 0, lineWidth: 0.5, lineColor: '#bbbbbb' }],
          margin: [0, 6, 0, 10],
        } as Content;
      default: {
        const children = node.children ?? [];
        if (!children.length) return null;
        // Unknown element: render block children as a stack, inline children as text.
        const isInline = children.every((c) => c.type === 'text' || c.type === 'linebreak' || c.type === 'link');
        return isInline
          ? ({ text: paragraphText(inlineContent(children)), margin: [0, 0, 0, 6] } as Content)
          : ({ stack: this.blocks(children) } as Content);
      }
    }
  }

  /** A paragraph holding only equations on their own line: drawn as vector pictures. */
  private equationBlock(node: SerializedNode): Content | null {
    const parts = (node.children ?? []).filter((c) => !(c.type === 'text' && !(c.text ?? '').trim()));
    if (!parts.length || !parts.every((c) => c.type === 'equation' && c.display === true)) return null;
    const drawn = parts.map((c) => pdfEquations[equationKey(c.latex ?? '', true)]);
    if (drawn.some((d) => !d?.svg)) return null;
    return {
      stack: drawn.map((d) => {
        const scale = Math.min(1, this.contentWidth / d!.width);
        return { svg: d!.svg, width: d!.width * scale, height: d!.height * scale, alignment: 'center', margin: [0, 4, 0, 4] };
      }),
      margin: [0, 2, 0, 6],
    } as unknown as Content;
  }

  private list(node: SerializedNode, depth = 0): Content {
    const isCheck = node.listType === 'check';
    const style = isCheck ? null : savedListStyle(node as SavedList, depth);
    // pdfmake draws disc, circle and square; other bullets are printed as text.
    const glyph = style?.kind === 'bullet' && !['disc', 'circle', 'square'].includes(style.pdf) ? style.pdf : '';
    const items: Content[] = [];
    const listItems = (node.children ?? []).filter((c) => c.type === 'listitem');
    // Numbers set partway down (restart, set value) are given to each item.
    const numbers = node.listType === 'number'
      ? numberItems(typeof node.start === 'number' ? node.start : 1, listItems.map((item) => ({
        restart: typeof item.$?.kwRestart === 'number' ? item.$.kwRestart : null,
        wrapper: (item.children ?? []).length > 0 && (item.children ?? []).every((c) => c.type === 'list'),
      })))
      : [];
    for (const [index, item] of listItems.entries()) {
      const counter = numbers[index] != null ? { counter: numbers[index] } : {};
      const nested = (item.children ?? []).filter((c) => c.type === 'list');
      const inline = (item.children ?? []).filter((c) => c.type !== 'list');
      if (nested.length && !inline.length) {
        // Lexical nests a list in its own list item; don't give that item a marker.
        for (const list of nested) items.push({ ...(this.list(list, depth + 1) as object), listType: 'none' } as unknown as Content);
        continue;
      }
      const prefix = isCheck ? (item.checked ? '[x] ' : '[ ] ') : glyph ? `${glyph}  ` : '';
      const itemId = pdfRefs.blockIds.get(item);
      const text: Content = { text: [{ text: prefix } as Inline, ...inlineContent(inline)], ...(itemId ? { id: itemId } : {}), ...(nested.length ? {} : counter) } as Content;
      items.push(nested.length ? { stack: [text, ...nested.map((l) => this.list(l, depth + 1))], ...counter } as Content : text);
    }
    if (node.listType === 'number' && style) {
      return {
        ol: items,
        ...(style.pdf !== 'decimal' ? { type: style.pdf } : {}),
        ...(style.suffix && style.suffix !== '.' ? { separator: style.suffix } : {}),
        ...(typeof node.start === 'number' && node.start !== 1 ? { start: node.start } : {}),
      } as Content;
    }
    return { ul: items, ...(isCheck || glyph ? { type: 'none' } : style ? { type: style.pdf } : {}) } as Content;
  }

  private table(node: SerializedNode): Content {
    const rows = (node.children ?? []).filter((r) => r.type === 'tablerow');
    const design = designFromJson(node);
    // Lay cells out on a grid so row/column spans get the placeholder cells pdfmake requires.
    const grid: TableCell[][] = [];
    const looks: (CellLook | null)[][] = [];
    let columns = 0;
    let headerRows = 0;
    const placed: Array<{ r: number; c: number; rowSpan: number; colSpan: number; cell: SerializedNode }> = [];
    rows.forEach((row, r) => {
      grid[r] ??= [];
      let c = 0;
      let isHeaderRow = true;
      for (const cell of (row.children ?? []).filter((x) => x.type === 'tablecell')) {
        while (grid[r][c] !== undefined) c++;
        const colSpan = Math.max(1, cell.colSpan ?? 1);
        const rowSpan = Math.max(1, cell.rowSpan ?? 1);
        // Header row = every cell has the ROW header bit (1).
        if (!((cell.headerState ?? 0) & 1)) isHeaderRow = false;
        placed.push({ r, c, rowSpan, colSpan, cell });
        grid[r][c] = {} as TableCell; // filled below, once the grid size is known
        for (let dr = 0; dr < rowSpan; dr++) {
          grid[r + dr] ??= [];
          for (let dc = 0; dc < colSpan; dc++) {
            if (dr || dc) grid[r + dr][c + dc] = {} as TableCell;
          }
        }
        c += colSpan;
      }
      columns = Math.max(columns, grid[r].length);
      if (isHeaderRow && headerRows === r) headerRows = r + 1;
    });
    if (!rows.length || !columns) return { text: '' };

    for (const { r, c, rowSpan, colSpan, cell } of placed) {
      // The same look the editor paints: table style, shading, borders.
      const look = cellLook(design, { row: r, col: c, rowSpan, colSpan, rows: rows.length, cols: columns }, {
        backgroundColor: cell.backgroundColor, borders: cellBordersFromJson(cell), isHeader: ((cell.headerState ?? 0) & 1) === 1,
      });
      (looks[r] ??= [])[c] = look;
      const stack = this.blocks(cell.children);
      const side = (b: BorderSide | null) => Boolean(b && b.width > 0 && b.style !== 'none');
      grid[r][c] = {
        stack: stack.length ? stack : [{ text: ' ' }],
        ...(colSpan > 1 ? { colSpan } : {}),
        ...(rowSpan > 1 ? { rowSpan } : {}),
        ...(look.fill ? { fillColor: look.fill } : {}),
        ...(look.color ? { color: look.color } : {}),
        ...(look.bold ? { bold: true } : {}),
        border: [side(look.borders.left), side(look.borders.top), side(look.borders.right), side(look.borders.bottom)],
        borderColor: [look.borders.left, look.borders.top, look.borders.right, look.borders.bottom].map((b) => b?.color ?? '#000000'),
      } as TableCell;
    }
    const body = grid.slice(0, rows.length).map((row) =>
      Array.from({ length: columns }, (_, i) => row[i] ?? ({ text: '' } as TableCell)),
    );

    // pdfmake sets line widths per line, not per cell: use the widest border on each line.
    const lineWidth = (pick: (look: CellLook, r: number, c: number) => BorderSide | null, onLine: (r: number, c: number) => boolean) => {
      let w = 0;
      looks.forEach((row, r) => row?.forEach((look, c) => {
        if (!look || !onLine(r, c)) return;
        const b = pick(look, r, c);
        if (b && b.width > 0 && b.style !== 'none') w = Math.max(w, b.width * PX_TO_PT);
      }));
      return w;
    };
    const placedAt = new Map(placed.map((p) => [`${p.r},${p.c}`, p]));
    const hLine = (i: number) => Math.max(
      lineWidth((l) => l.borders.top, (r) => r === i),
      lineWidth((l) => l.borders.bottom, (r, c) => r + (placedAt.get(`${r},${c}`)?.rowSpan ?? 1) === i),
    ) || 0.5;
    const vLine = (i: number) => Math.max(
      lineWidth((l) => l.borders.left, (_r, c) => c === i),
      lineWidth((l) => l.borders.right, (r, c) => c + (placedAt.get(`${r},${c}`)?.colSpan ?? 1) === i),
    ) || 0.5;
    // Dashed/dotted lines: pdfmake styles whole lines, so a line is dashed if any border on it is.
    const isDash = (b: BorderSide | null) => b?.style === 'dashed' || b?.style === 'dotted';
    const dashedH = new Set<number>();
    const dashedV = new Set<number>();
    for (const { r, c, rowSpan, colSpan } of placed) {
      const l = looks[r]?.[c];
      if (!l) continue;
      if (isDash(l.borders.top)) dashedH.add(r);
      if (isDash(l.borders.bottom)) dashedH.add(r + rowSpan);
      if (isDash(l.borders.left)) dashedV.add(c);
      if (isDash(l.borders.right)) dashedV.add(c + colSpan);
    }

    // Column widths and row heights set by dragging table borders in the editor.
    const widths = pdfColumnWidths(node.colWidths, columns, this.contentWidth) ?? Array(columns).fill('*');
    const rowHeights = rows.map((row) => storedRowHeight(row.height));
    const heights = rowHeights.some((h) => h !== null)
      ? (i: number) => (rowHeights[i] ? rowHeights[i]! * PX_TO_PT : 'auto')
      : undefined;
    // Header row repeated on each page (as set in the Table tab).
    const repeat = design ? (design.headerRow && design.repeatHeader ? 1 : 0) : headerRows;
    return {
      table: {
        headerRows: Math.min(repeat, body.length - 1),
        widths,
        ...(heights ? { heights } : {}),
        ...(rows.some((row) => rowCantSplitFromJson(row)) ? { dontBreakRows: true } : {}),
        body,
      },
      layout: {
        hLineWidth: (i: number) => hLine(i),
        vLineWidth: (i: number) => vLine(i),
        hLineStyle: (i: number) => (dashedH.has(i) ? { dash: { length: 3 } } : null),
        vLineStyle: (i: number) => (dashedV.has(i) ? { dash: { length: 3 } } : null),
        paddingLeft: () => 5,
        paddingRight: () => 5,
        paddingTop: () => 4,
        paddingBottom: () => 2,
      },
      margin: [0, 2, 0, 10],
    } as Content;
  }

  /**
   * A paragraph containing pictures. pdfmake can't put pictures inside a line
   * of text, so the paragraph is laid out in order: text, picture, text…
   * A square-wrapped picture goes beside the paragraph's text (text doesn't
   * continue around it into the next paragraph, unlike Word).
   */
  /** A one-line paragraph with tabs, as columns at its tab stops (null: print it as text). */
  private tabbedLine(node: SerializedNode): Record<string, unknown> | null {
    const children = node.children ?? [];
    if (!children.some((c) => c.type === 'tab') || children.some((c) => c.type === 'linebreak')) return null;
    const pieces: SerializedNode[][] = [[]];
    for (const c of children) {
      if (c.type === 'tab') pieces.push([]);
      else pieces[pieces.length - 1].push(c);
    }
    const fmt = blockFormat(node);
    const margin = indentMargin(node, 6);
    const textOf = (nodes: SerializedNode[]): string => nodes.map((n) => (n.type === 'tracked-delete' ? '' : (n.text ?? '') + textOf(n.children ?? []))).join('');
    const sizes = children.map((c) => (parseInlineStyle(c.style) as { fontSize?: number }).fontSize).filter((n): n is number => typeof n === 'number');
    const regions = layoutTabRegions(pieces.map((p) => textOf(p).length), fmt.tabs ?? [], {
      offset: margin[0],
      firstLine: fmt.firstLine > 0 ? fmt.firstLine * PX_TO_PT : 0,
      width: this.contentWidth - margin[0] - margin[2],
      fontSize: Math.max(BASE_FONT_SIZE, ...sizes),
    });
    if (!regions) return null;
    const columns: Record<string, unknown>[] = [];
    let at = 0;
    for (const r of regions) {
      if (r.start > at + 0.1) columns.push({ width: r.start - at, text: '' });
      const text = r.leader ?? (r.piece !== undefined ? paragraphText(inlineContent(pieces[r.piece])) : '');
      columns.push({ width: Math.max(1, r.end - Math.max(r.start, at)), text, alignment: r.align, ...(r.leader ? { color: '#444444' } : {}) });
      at = r.end;
    }
    const { leadingIndent: _drop, ...extras } = paragraphExtras(node);
    void _drop;
    return { columns, columnGap: 0, margin, ...extras };
  }

  private paragraphWithImages(node: SerializedNode): Content {
    const children = node.children ?? [];
    const images = children.filter((c) => c.type === 'image');
    const text = children.filter((c) => c.type !== 'image');
    const textBlock = (nodes: SerializedNode[]): Content | null => {
      const inlines = inlineContent(nodes);
      return inlines.some((i) => typeof i.text === 'string' ? i.text.trim() !== '' : true)
        ? ({ text: inlines, alignment: alignment(node.format) } as Content)
        : null;
    };
    const square = images.length === 1 && images[0].layout?.wrap === 'square' ? images[0] : null;
    const squareText = square ? textBlock(text) : null;
    if (square && squareText) {
      const picture = this.imageBlock(square);
      const pictureWidth = this.imageSizePt(square)?.width ?? this.contentWidth / 3;
      const side = square.layout?.align === 'right' ? 'right' : 'left';
      const columns = side === 'left'
        ? [{ width: pictureWidth, stack: [picture] }, { width: '*', stack: [squareText] }]
        : [{ width: '*', stack: [squareText] }, { width: pictureWidth, stack: [picture] }];
      return { columns, columnGap: 9, margin: indentMargin(node, 6) } as Content;
    }

    const stack: Content[] = [];
    let pending: SerializedNode[] = [];
    const flush = () => {
      const block = textBlock(pending);
      if (block) stack.push(block);
      pending = [];
    };
    const behind: Content[] = [];
    const front: Content[] = [];
    for (const child of children) {
      if (child.type !== 'image') {
        pending.push(child);
        continue;
      }
      const wrap = child.layout?.wrap;
      if (wrap === 'behind' || wrap === 'front') {
        // Positioned relative to the paragraph; drawn before (behind) or after (in front of) its text.
        const picture = {
          ...(this.imageBlock(child) as object),
          relativePosition: { x: (child.layout?.offsetX ?? 0) * PX_TO_PT, y: (child.layout?.offsetY ?? 0) * PX_TO_PT },
        } as Content;
        (wrap === 'behind' ? behind : front).push(picture);
        continue;
      }
      flush();
      stack.push(this.imageBlock(child));
    }
    flush();
    return { stack: [...behind, ...(stack.length ? stack : [{ text: ' ' }]), ...front], margin: indentMargin(node, 6) } as Content;
  }

  /** Picture size on the page in points (rotation applied), or null if unknown. */
  private imageSizePt(node: SerializedNode): { width: number; height: number } | null {
    const decoded = node.src ? decodeDataUrl(node.src) : null;
    const natural = decoded ? imageDimensions(decoded.bytes) : null;
    const size = displaySize(node, natural, this.contentWidth / PX_TO_PT);
    if (!size) return null;
    const turned = node.rotation === 90 || node.rotation === 270;
    return {
      width: (turned ? size.height : size.width) * PX_TO_PT,
      height: (turned ? size.width : size.height) * PX_TO_PT,
    };
  }

  /** A picture block: aligned, with border and "Figure N: caption" when set. */
  private imageBlock(node: SerializedNode): Content {
    const key = node.src ? imageVariantKey(node.src, node.rotation ?? 0, Boolean(node.flipH), Boolean(node.flipV)) : '';
    const fallback = node.src && key === node.src && /^data:image\/(png|jpe?g);/i.test(node.src) ? node.src : null;
    const src = key ? this.images[key] ?? fallback : null;
    if (!src) {
      return { text: `[Image: ${node.altText || 'embedded image'}]`, italics: true, color: '#777777', margin: [0, 0, 0, 6] };
    }
    const size = this.imageSizePt(node);
    const wrap = node.layout?.wrap;
    const align: 'left' | 'center' | 'right' = wrap === 'square' || wrap === 'topBottom'
      ? (node.layout?.align === 'right' ? 'right' : node.layout?.align === 'center' ? 'center' : 'left')
      : node.alignment === 'center' || node.alignment === 'right' ? node.alignment : 'left';
    const width = Math.min(size?.width ?? this.contentWidth, this.contentWidth);
    const height = size ? size.height * (width / size.width) : undefined;
    let picture: Content = { image: src, width, ...(height ? { height } : {}) } as Content;
    if (node.border && node.border.width > 0) {
      const line = node.border.width * PX_TO_PT;
      const color = node.border.color;
      picture = {
        table: { widths: [width], body: [[picture]] },
        layout: {
          hLineWidth: () => line, vLineWidth: () => line, hLineColor: () => color, vLineColor: () => color,
          paddingLeft: () => 0, paddingRight: () => 0, paddingTop: () => 0, paddingBottom: () => 0,
        },
      } as Content;
    }
    // pdfmake aligns images itself; a bordered picture (a table) is aligned with columns.
    const placed: Content = node.border && node.border.width > 0 && align !== 'left'
      ? { columns: [{ width: '*', text: '' }, { width: 'auto', stack: [picture] }, ...(align === 'center' ? [{ width: '*', text: '' }] : [])] } as Content
      : ({ ...(picture as object), alignment: align } as Content);
    const caption = node.caption
      ? [{ text: `Figure ${++this.figure}: ${node.caption}`, italics: true, fontSize: 9, color: '#444444', alignment: align, margin: [0, 2, 0, 0] }]
      : [];
    return { stack: [placed, ...caption], margin: [0, 4, 0, 8] } as Content;
  }

  private image(node: SerializedNode): Content {
    return this.imageBlock(node);
  }
}

type FilledParts = NonNullable<ReturnType<typeof headerFooterForPage>['header']>;

/** A header or footer: an optional picture, then left, centre and right text. */
function headerFooterBlock(parts: FilledParts, left: number, right: number, top: number): Content {
  const stack: Content[] = [];
  if (parts.image) {
    stack.push({ image: parts.image.src, fit: [10000, parts.image.height * 0.75], alignment: parts.image.align, margin: [0, 0, 0, 3] } as Content);
  }
  if (parts.left || parts.center || parts.right) {
    stack.push({
      columns: [
        { text: parts.left, alignment: 'left', width: '*' },
        { text: parts.center, alignment: 'center', width: 'auto' },
        { text: parts.right, alignment: 'right', width: '*' },
      ],
      columnGap: 12,
    } as Content);
  }
  return { stack, fontSize: 9, color: '#555555', margin: [left, top, right, 0] } as Content;
}

/** Rough height of a header or footer in points, to sit a footer above the page's bottom edge. */
function headerFooterHeight(parts: FilledParts): number {
  return (parts.left || parts.center || parts.right ? 11 : 0) + (parts.image ? parts.image.height * 0.75 + 3 : 0);
}

/** Word draws page borders 24 pt in from the page edge. */
export const PAGE_BORDER_INSET_PT = 24;

/** Page colour, page border and watermark, drawn behind each page's text. */
export function pageBackground(setup: PageSetup, width: number, height: number, contentWidth: number): Pick<TDocumentDefinitions, 'background' | 'watermark'> {
  const out: Pick<TDocumentDefinitions, 'background' | 'watermark'> = {};
  const { pageColor, pageBorder, watermark } = setup;
  // Drawn for each page's own size (sections can be landscape).
  const draw = (w: number, h: number): Content[] => {
    const shapes: Array<Record<string, unknown>> = [];
    if (pageColor) shapes.push({ type: 'rect', x: 0, y: 0, w, h, color: pageColor });
    if (pageBorder) {
      const inset = PAGE_BORDER_INSET_PT;
      const dash = pageBorder.style === 'dashed' ? { length: 3 * pageBorder.width + 3 } : pageBorder.style === 'dotted' ? { length: pageBorder.width, space: pageBorder.width * 1.5 } : undefined;
      const rect = (d: number, lineWidth: number) => ({ type: 'rect', x: inset + d, y: inset + d, w: w - 2 * (inset + d), h: h - 2 * (inset + d), lineWidth, lineColor: pageBorder.color, ...(dash ? { dash } : {}) });
      if (pageBorder.style === 'double') {
        const line = Math.max(0.5, pageBorder.width / 3);
        shapes.push(rect(0, line), rect(pageBorder.width - line, line));
      } else shapes.push(rect(0, pageBorder.width));
    }
    const behind: Content[] = [];
    if (shapes.length) behind.push({ canvas: shapes, absolutePosition: { x: 0, y: 0 } } as unknown as Content);
    if (watermark?.image) {
      const size = imageDimensionsFromDataUrl(watermark.image);
      const iw = Math.min(contentWidth, w - 72);
      const ih = size ? (size.height / size.width) * iw : iw;
      const fit = Math.min(1, (h * 0.8) / ih);
      behind.push({ image: watermark.image, width: iw * fit, absolutePosition: { x: (w - iw * fit) / 2, y: (h - ih * fit) / 2 } } as Content);
    }
    return behind;
  };
  if (pageColor || pageBorder || watermark?.image) {
    out.background = ((_page: number, size?: { width?: number; height?: number }) => draw(size?.width ?? width, size?.height ?? height)) as TDocumentDefinitions['background'];
  }
  if (watermark?.text && !watermark.image) {
    // Sized to fit across the page (pdfmake's own sizing can overrun the edges).
    const horizontal = watermark.layout === 'horizontal';
    const span = horizontal ? contentWidth : Math.hypot(width, height) * 0.7;
    const fontSize = Math.round(Math.min(120, span / Math.max(1, watermark.text.length * 0.66)));
    out.watermark = { text: watermark.text, color: watermark.color ?? '#c0c0c0', opacity: 0.5, bold: true, fontSize, ...(horizontal ? { angle: 0 } : {}) };
  }
  return out;
}

function imageDimensionsFromDataUrl(src: string): { width: number; height: number } | null {
  const decoded = decodeDataUrl(src);
  return decoded ? imageDimensions(decoded.bytes) : null;
}

export function lexicalToPdfDefinition(editorStateJson: unknown, options: PdfOptions): TDocumentDefinitions {
  const setup = normalizePageSetup(options.pageSetup);
  const page = pagePoints(setup);
  const contentWidth = page.width - page.left - page.right;
  const root = (editorStateJson as { root?: SerializedNode }).root;
  const saved = parseSavedStyles(root?.$?.kwStyles);
  pdfStyles = { sheet: buildStyleSheet(saved), saved };
  pdfMarkup = Boolean(options.markup);
  pdfEquations = options.equations ?? {};
  pdfRefs = prepareReferences(root as never, options.blockPages);
  const notes = [...endnotesContent(pdfRefs), ...commentsBlock(options.comments ?? [])];
  // Footnotes: room at the foot of every page for the most any page needs, then each page's own.
  const byPage = footnotesByPage(pdfRefs);
  const room = footnoteRoom(byPage, contentWidth, page.height);
  const recordPages = options.recordBlockPages ? recordBlockPages(options.recordBlockPages) : undefined;
  const converter = new Converter(contentWidth, options.images ?? {});
  const branding = options.branding;
  const title = options.title;
  const sections = splitSections(root?.children as Array<SerializedNode & { start?: unknown; settings?: unknown }> | undefined, setup);

  // Page numbers carry on from section to section unless a section restarts them.
  // pdfmake adds headers and footers page by page, in order, once the text is laid out.
  const firstPageOf = new Map<number, number>();
  const numbers = new Map<number, number>();
  const placeOf = (section: number, s: PageSetup, current: number): PagePlace => {
    // The first section starts on page 1; later ones where pdfmake first asks for them.
    if (section === 0) firstPageOf.set(0, 1);
    else if (!firstPageOf.has(section) || current < firstPageOf.get(section)!) firstPageOf.set(section, current);
    const first = firstPageOf.get(section)!;
    let number = numbers.get(current);
    if (number === undefined) {
      if (section === 0) number = (s.pageNumberStart ?? 1) + current - 1;
      else if (current === first && s.pageNumberStart !== undefined) number = s.pageNumberStart;
      else number = (numbers.get(current - 1) ?? current - 1) + 1;
      numbers.set(current, number);
    }
    return { pageInSection: current - first + 1, number };
  };

  const headerFooterFns = (section: number, s: PageSetup) => {
    const box = pagePoints(s);
    // Word puts headers and footers half an inch from the page edge (or half the margin if that's smaller).
    const header = (current: number, total: number): Content => {
      const filled = headerFooterForPage(s, current, total, title, placeOf(section, s, current)).header;
      const brand = branding?.companyName?.trim() ?? '';
      if (!filled && !brand) return '';
      const parts: FilledParts = filled ? { ...filled } : { left: '', center: '', right: '', image: undefined };
      if (brand) {
        if (!parts.left) parts.left = brand;
        else if (!parts.center) parts.center = brand;
      }
      return headerFooterBlock(parts, box.left, box.right, box.headerDistance);
    };
    const footer = (current: number, total: number): Content => {
      const pageNotes = byPage.get(current);
      const noteArea = pageNotes ? footnoteBlock(pageNotes, box.left, box.right, room) : null;
      const filled = headerFooterForPage(s, current, total, title, placeOf(section, s, current)).footer;
      const brandLine = branding?.headerText?.trim() ?? '';
      if (!filled && !brandLine) return noteArea ?? '';
      const parts: FilledParts = filled ? { ...filled } : { left: '', center: '', right: '', image: undefined };
      if (brandLine) parts.left = [parts.left, brandLine].filter(Boolean).join(' · ');
      const top = Math.max(2, box.bottom - box.footerDistance - headerFooterHeight(parts));
      // Below the footnotes' room, where the footer would be without footnotes.
      const block = headerFooterBlock(parts, box.left, box.right, noteArea ? top : top + room);
      return noteArea ? { stack: [noteArea, block] } as Content : block;
    };
    return { header, footer };
  };

  if (sections.length === 1 && !(setup.columns && setup.columns.count > 1)) {
    // One section: as before.
    const content = [...converter.blocks(root?.children), ...notes];
    const { header, footer } = headerFooterFns(0, setup);
    return {
      info: { title },
      pageSize: { width: page.width, height: page.height },
      pageMargins: [page.left, page.top, page.right, page.bottom + room],
      header,
      footer,
      ...(recordPages ? { pageBreakBefore: recordPages } : {}),
      ...pageBackground(setup, page.width, page.height, contentWidth),
      content: content.length ? content : [{ text: '' }],
      defaultStyle: { font: 'Roboto', fontSize: BASE_FONT_SIZE, lineHeight: 1.25 },
    };
  }

  // Several sections: each next-page section is a pdfmake section (own paper, margins, header and footer);
  // a continuous one carries on in the same pdfmake section. Columns flow like a newspaper ("snaking").
  const content: Content[] = [];
  let open: Content[] | null = null;
  sections.forEach((section, index) => {
    const s = { ...section.setup, differentOddEven: setup.differentOddEven };
    const box = pagePoints(s);
    const textWidth = box.width - box.left - box.right;
    const cols = columnWidths(s.columns, textWidth, 72);
    const multi = Boolean(s.columns && s.columns.count > 1);
    converter.setContentWidth(Math.max(...cols.widths));
    converter.inColumns = multi;
    const blocks = converter.blocks(section.blocks);
    const body: Content[] = multi
      ? [{
        columns: cols.widths.map((width, k) => (k === 0 ? { width, stack: blocks.length ? blocks : [{ text: '' }] } : { width, text: '' })),
        columnGap: cols.spacing,
        snakingColumns: true,
      } as unknown as Content]
      : blocks;
    if (!open || section.start === 'nextPage') {
      const { header, footer } = headerFooterFns(index, s);
      open = [...body];
      content.push({
        section: { stack: open },
        pageSize: { width: box.width, height: box.height },
        pageOrientation: s.orientation === 'Landscape' ? 'landscape' : 'portrait',
        pageMargins: [box.left, box.top, box.right, box.bottom + room],
        header,
        footer,
      } as unknown as Content);
    } else {
      open.push(...body);
    }
  });
  (open as Content[] | null)?.push(...notes);
  const first = headerFooterFns(0, setup);
  return {
    info: { title },
    pageSize: { width: page.width, height: page.height },
    pageMargins: [page.left, page.top, page.right, page.bottom + room],
    header: first.header,
    footer: first.footer,
    ...(recordPages ? { pageBreakBefore: recordPages } : {}),
    ...pageBackground(setup, page.width, page.height, contentWidth),
    content,
    defaultStyle: { font: 'Roboto', fontSize: BASE_FONT_SIZE, lineHeight: 1.25 },
  };
}

/** Every picture rendering in the document (source, rotation, flip), so exportPdf can prepare them. */
export function collectImageVariants(editorStateJson: unknown): Array<{ key: string; src: string; rotation: number; flipH: boolean; flipV: boolean }> {
  const variants = new Map<string, { key: string; src: string; rotation: number; flipH: boolean; flipV: boolean }>();
  const walk = (node: SerializedNode | undefined) => {
    if (!node) return;
    if (node.type === 'image' && node.src) {
      const rotation = node.rotation ?? 0;
      const key = imageVariantKey(node.src, rotation, Boolean(node.flipH), Boolean(node.flipV));
      variants.set(key, { key, src: node.src, rotation, flipH: Boolean(node.flipH), flipV: Boolean(node.flipV) });
    }
    node.children?.forEach(walk);
  };
  walk((editorStateJson as { root?: SerializedNode }).root);
  return [...variants.values()];
}

/** Every image source in the document, so exportPdf can resolve them before rendering. */
export function collectImageSources(editorStateJson: unknown): string[] {
  const sources = new Set<string>();
  const walk = (node: SerializedNode | undefined) => {
    if (!node) return;
    if (node.type === 'image' && node.src) sources.add(node.src);
    node.children?.forEach(walk);
  };
  walk((editorStateJson as { root?: SerializedNode }).root);
  return [...sources];
}
