/**
 * Word export for the References tab: bookmarks, footnotes and endnotes,
 * caption numbers (SEQ fields), cross-references (REF / NOTEREF / PAGEREF)
 * and the table of contents (a real TOC field Word refreshes on open).
 */
import {
  Bookmark, EndnoteIdReference, FootnoteReferenceRun, InternalHyperlink, LeaderType, Paragraph, SimpleField, Tab, TabStopType, TextRun,
  type ParagraphChild,
} from 'docx';
import { crossRefText, emptyIndex, indexDocument, isCaptionLabel, normalizeTarget, normalizeTocEntries, type CrossRefShow, type ReferenceIndex } from './references';

/** The parts of a saved Lexical node these helpers read. */
export interface RefNode {
  type: string;
  children?: RefNode[];
  [key: string]: unknown;
}

/** Marker runs swapped for a real TOC field once the file is built. */
export const TOC_BEGIN_MARK = 'KWTOCBEGIN';
export const TOC_END_MARK = 'KWTOCEND';

/** Hidden Word bookmarks that fields point to. */
export const refBookmark = {
  captionNumber: (id: string) => `_Refcn_${id}`.slice(0, 40),
  captionText: (id: string) => `_Refct_${id}`.slice(0, 40),
  note: (id: string) => `_Refn_${id}`.slice(0, 40),
};

/** Word bookmark names allow letters, digits and underscores only. */
export function wordBookmarkName(anchor: string): string {
  return anchor.replace(/[^A-Za-z0-9_]/g, '_').slice(0, 40);
}

/** A bookmark around runs; flattened so bookmarks can sit inside one another. */
export function bookmarked(name: string, children: ParagraphChild[]): ParagraphChild[] {
  const b = new Bookmark({ id: name, children });
  return [b.start, ...b.children, b.end] as unknown as ParagraphChild[];
}

type Bodies = Record<string, { children: Paragraph[] }>;

/** Per-export state: the document's numbering, and the note bodies collected so far. */
export interface ReferenceExport {
  index: ReferenceIndex;
  footnotes: Bodies;
  endnotes: Bodies;
  nextNoteId: number;
  textWidthTwips: number;
  hasFields: boolean;
}

/** Starts an export. Note ids continue after `firstFreeId` so they never clash with notes already in the file. */
export function startReferenceExport(root: RefNode | undefined, footnotes: Bodies, endnotes: Bodies, firstFreeId: number, textWidthTwips: number): ReferenceExport {
  const index = root ? indexDocument(root as never) : emptyIndex();
  const json = JSON.stringify(root ?? {});
  return {
    index, footnotes, endnotes, nextNoteId: firstFreeId, textWidthTwips,
    hasFields: index.captions.size > 0 || /"type":"(cross-ref|toc)"/.test(json),
  };
}

/** A note's body: one paragraph per line. */
function noteBody(text: string): Paragraph[] {
  return text.split(/\r?\n/).map((line, i) => new Paragraph({ children: [new TextRun(i === 0 ? ` ${line}` : line)] }));
}

function crossRefRuns(ctx: ReferenceExport, node: RefNode): ParagraphChild[] {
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
  const live = crossRefText(ctx.index, target, show) ?? cached;
  if (target.kind === 'note') return [new SimpleField(`NOTEREF ${bookmark} \\h`, live)];
  if (target.kind === 'caption' && show === 'labelNumber') {
    const caption = ctx.index.captions.get(target.id);
    const number = caption ? String(caption.number) : live.replace(/^\D+/, '');
    return [new TextRun(`${caption?.label ?? live.replace(/\s*\d+$/, '')} `), new SimpleField(`REF ${bookmark} \\h`, number)];
  }
  return [new SimpleField(`REF ${bookmark} \\h`, live)];
}

/** Inline reference nodes as Word runs (null when the node is not one). */
export function referenceRuns(ctx: ReferenceExport, child: RefNode): ParagraphChild[] | null {
  switch (child.type) {
    case 'bookmark':
      return typeof child.name === 'string' ? bookmarked(child.name, []) : [];
    case 'note': {
      const noteId = typeof child.noteId === 'string' ? child.noteId : '';
      const text = typeof child.text === 'string' ? child.text : '';
      const n = ctx.nextNoteId++;
      if (child.kind === 'endnote') {
        ctx.endnotes[String(n)] = { children: noteBody(text) };
        return bookmarked(refBookmark.note(noteId), [new TextRun({ children: [new EndnoteIdReference(n)] })]);
      }
      ctx.footnotes[String(n)] = { children: noteBody(text) };
      return bookmarked(refBookmark.note(noteId), [new FootnoteReferenceRun(n)]);
    }
    case 'caption-number': {
      const id = typeof child.captionId === 'string' ? child.captionId : '';
      const label = isCaptionLabel(child.label) ? child.label : 'Figure';
      const number = ctx.index.captions.get(id)?.number ?? 1;
      return bookmarked(refBookmark.captionNumber(id), [new SimpleField(`SEQ ${label} \\* ARABIC`, String(number))]);
    }
    case 'cross-ref':
      return crossRefRuns(ctx, child);
    default:
      return null;
  }
}

/** A paragraph's runs; a caption is bookmarked whole so "Entire caption" references work in Word. */
export function captionWrapped(node: RefNode, runs: ParagraphChild[]): ParagraphChild[] {
  const number = node.children?.find((c) => c.type === 'caption-number');
  return number && typeof number.captionId === 'string' ? bookmarked(refBookmark.captionText(number.captionId), runs) : runs;
}

/** A heading that cross-references or links point to carries a Word bookmark with its anchor. */
export function headingWrapped(node: RefNode, runs: ParagraphChild[]): ParagraphChild[] {
  const anchor = (node.$ as Record<string, unknown> | undefined)?.kwAnchor;
  return typeof anchor === 'string' ? bookmarked(wordBookmarkName(anchor), runs) : runs;
}

/** A table of contents: a real TOC field (Word refreshes it), with the entries as its last result. */
export function tocParagraphs(ctx: ReferenceExport, node: RefNode): Paragraph[] {
  const levels = Math.min(9, Math.max(1, Number(node.levels) || 3));
  const entries = normalizeTocEntries(node.entries);
  const tabStops = [{ type: TabStopType.RIGHT, position: Math.max(1440, ctx.textWidthTwips - 10), leader: LeaderType.DOT }];
  const paragraphs = [new Paragraph({ children: [new TextRun({ text: 'Contents', bold: true, size: 32, color: '2F5496' })], spacing: { after: 120 } })];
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

/** Applies the TOC field and bookmark ids to a finished .docx. */
export async function finishReferences(blob: Blob): Promise<Blob> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(blob);
  const file = zip.file('word/document.xml');
  if (!file) return blob;
  zip.file('word/document.xml', applyTocFields(renumberBookmarks(await file.async('string'))));
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
