/**
 * Opens Word (.docx), HTML and plain-text files as KaiWriter documents.
 *
 * .docx files go through mammoth (Word → semantic HTML: headings, lists,
 * tables, bold/italic/underline/strike, links, images, page breaks), then
 * Lexical's HTML importer turns the HTML into editor content.
 */
import { $generateNodesFromDOM } from '@lexical/html';
import {
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $isDecoratorNode,
  $isElementNode,
  $isParagraphNode,
  $isTextNode,
  createEditor,
  type LexicalNode,
} from 'lexical';
import { EDITOR_NODES } from '../components/editor/nodes/editorNodes';
import { $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { $dfs } from '@lexical/utils';
import { applyImageMarkers, markImageLayouts } from './docxImageImport';
import { $setState } from 'lexical';
import { headingAnchorState } from '../components/editor/links/linkUtils';
import { readDocxListFormats } from './docxListImport';
import { readDocxStyles, usedParagraphStyles, type DocxStyleImport } from './docxStyleImport';
import type { SavedStyles } from './documentStyles';
import { blockStyleState, documentStylesState } from '../components/editor/styles/styleState';
import { listStyleInfo } from '../components/editor/lists/listStyles';
import { readDocxSections, markSectionBreaks, applySectionMarkers, type DocxSections } from './docxPageImport';
import { markParagraphFormats, applyParagraphMarkers } from './docxParagraphImport';
import { applyRunMarkers, markRunFormats } from './docxRunImport';
import { applyTrackedMarkers, markTrackedChanges } from './docxTrackedImport';
import { applyReferenceMarkers, markReferenceFields, markReferenceHtml } from './docxReferenceImport';
import { applyCommentMarkers, markComments, readWordComments, type ImportedComment } from './docxCommentImport';
import type { PageSetup } from './pageSetup';

export class UnsupportedFileError extends Error {}

export interface ImportedDocument {
  name: string;
  /** Serialized Lexical editor state. */
  content: string;
  /** Conversion notes from mammoth (e.g. unsupported Word features), for display. */
  warnings: string[];
  /** Word files: paper, margins, headers and footers. */
  pageSetup?: PageSetup;
  /** Word files: comment threads (their text is marked in `content`). */
  comments?: ImportedComment[];
}

// mammoth drops underline unless asked, and only maps Word page breaks when told to.
const DOCX_STYLE_MAP = [
  'u => u',
  "br[type='page'] => hr.page-break",
  "p[style-name='Title'] => h1:fresh",
  "p[style-name='Subtitle'] => h2:fresh",
  "p[style-name='Quote'] => blockquote > p:fresh",
  "p[style-name='Intense Quote'] => blockquote > p:fresh",
];

function fileBaseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim() || 'Untitled Document';
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Plain text → one paragraph per line. */
export function plainTextToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => `<p>${escapeHtml(line) || '<br>'}</p>`)
    .join('');
}

/** Turns HTML into a serialized Lexical editor state using KaiWriter's node set. */
export function htmlToEditorState(html: string, savedStyles: SavedStyles | null = null): string {
  const editor = createEditor({
    namespace: 'KaiWriterImport',
    nodes: EDITOR_NODES,
    onError: (error) => {
      throw error;
    },
  });
  const dom = new DOMParser().parseFromString(html, 'text/html');

  // Bookmarks (<a id="…"> with no address, as mammoth writes Word bookmarks) become
  // heading anchors, so links to them keep working; other empty anchors are dropped.
  const headingAnchors: Array<{ text: string; anchor: string }> = [];
  dom.querySelectorAll('a[id]:not([href]), a[name]:not([href])').forEach((a) => {
    const id = (a.getAttribute('id') || a.getAttribute('name') || '').trim();
    const heading = a.closest('h1, h2, h3, h4, h5, h6');
    if (heading && /^[A-Za-z][\w-]{0,39}$/.test(id)) headingAnchors.push({ text: (heading.textContent ?? '').trim(), anchor: id });
    a.replaceWith(...Array.from(a.childNodes));
  });

  // Paragraph styles from Word (mammoth writes them as "kwstyle-<id>" classes), in document order.
  const blockStyles: Array<{ text: string; style: string }> = [];
  dom.querySelectorAll('[class*="kwstyle-"]').forEach((el) => {
    const style = /(?:^|\s)kwstyle-([A-Za-z][A-Za-z0-9_-]{0,63})(?:\s|$)/.exec(el.className)?.[1];
    if (style) blockStyles.push({ text: (el.textContent ?? '').trim(), style });
  });

  // The importer drops a space next to a picture ("Text <img> more" loses one of
  // its spaces); a zero-width placeholder on each side keeps them, then goes.
  const SPACER = '\uFEFF';
  dom.querySelectorAll('img').forEach((img) => {
    img.before(SPACER);
    img.after(SPACER);
  });

  editor.update(
    () => {
      const root = $getRoot();
      root.clear();
      let pendingInline: LexicalNode[] = [];
      const flushInline = () => {
        if (!pendingInline.length) return;
        const paragraph = $createParagraphNode();
        paragraph.append(...pendingInline);
        root.append(paragraph);
        pendingInline = [];
      };
      for (const node of $generateNodesFromDOM(editor, dom)) {
        // The root only accepts block nodes; wrap stray text/inline nodes in paragraphs.
        const isBlock = ($isElementNode(node) || $isDecoratorNode(node)) && !node.isInline();
        if (isBlock) {
          flushInline();
          root.append(node);
        } else {
          pendingInline.push(node);
        }
      }
      flushInline();
      for (const { node } of $dfs()) {
        if (!$isTextNode(node) || !node.getTextContent().includes(SPACER)) continue;
        const text = node.getTextContent().split(SPACER).join('');
        if (text) node.setTextContent(text);
        else node.remove();
      }
      if (root.getChildrenSize() === 0) root.append($createParagraphNode().append($createTextNode('')));
      // Put bookmark anchors back on their headings (first unused heading with that text).
      const used = new Set<string>();
      for (const { node } of $dfs()) {
        if (!$isHeadingNode(node)) continue;
        const text = node.getTextContent().trim();
        const match = headingAnchors.find((h) => h.text === text && !used.has(h.anchor));
        if (match) {
          used.add(match.anchor);
          $setState(node, headingAnchorState, match.anchor);
        }
      }
      // Put Word paragraph styles back (in order, matching each paragraph's text).
      let next = 0;
      for (const { node } of $dfs()) {
        if (next >= blockStyles.length) break;
        if (!$isParagraphNode(node) && !$isHeadingNode(node) && !$isQuoteNode(node)) continue;
        const text = node.getTextContent().trim();
        const at = blockStyles.findIndex((b, i) => i >= next && b.text === text);
        if (at < 0) continue;
        $setState(node, blockStyleState, blockStyles[at].style);
        next = at + 1;
      }
      if (savedStyles) $setState(root, documentStylesState, savedStyles);
    },
    { discrete: true },
  );

  return JSON.stringify(editor.getEditorState().toJSON());
}

/** Word's paragraph styles (none if styles.xml can't be read). */
async function readStylesPart(bytes: ArrayBuffer): Promise<DocxStyleImport> {
  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(bytes);
    const [xml, documentXml] = await Promise.all([zip.file('word/styles.xml')?.async('string'), zip.file('word/document.xml')?.async('string')]);
    return xml ? readDocxStyles(xml, usedParagraphStyles(documentXml ?? '')) : { styleMap: [], saved: null };
  } catch {
    return { styleMap: [], saved: null };
  }
}

async function docxToHtml(data: ArrayBuffer, extraStyleMap: string[] = []): Promise<{ html: string; warnings: string[] }> {
  const mammoth = await import('mammoth');
  // mammoth's browser build reads `arrayBuffer`; its Node build (used by tests) reads `buffer`.
  const NodeBuffer = (globalThis as { Buffer?: { from(data: ArrayBuffer): unknown } }).Buffer;
  const input = { arrayBuffer: data, ...(NodeBuffer ? { buffer: NodeBuffer.from(data) } : {}) };
  const result = await mammoth.convertToHtml(input as { arrayBuffer: ArrayBuffer }, { styleMap: [...extraStyleMap, ...DOCX_STYLE_MAP] });
  return {
    html: result.value,
    warnings: result.messages.filter((m) => m.type === 'warning').map((m) => m.message),
  };
}

function readFile(file: File, as: 'text' | 'arrayBuffer'): Promise<string | ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the file'));
    reader.onload = () => resolve(reader.result as string | ArrayBuffer);
    if (as === 'text') reader.readAsText(file);
    else reader.readAsArrayBuffer(file);
  });
}

export async function importDocumentFile(file: File): Promise<ImportedDocument> {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  const name = fileBaseName(file.name);

  if (extension === 'docx') {
    const bytes = (await readFile(file, 'arrayBuffer')) as ArrayBuffer;
    const styles = await readStylesPart(bytes);
    // Sections: their settings, and markers so mammoth keeps where the breaks are.
    let sections: DocxSections | null = null;
    let mammothBytes = bytes;
    let wordComments: ReturnType<typeof readWordComments> = [];
    try {
      const JSZip = (await import('jszip')).default;
      const zip = await JSZip.loadAsync(bytes);
      sections = await readDocxSections(zip);
      const documentXml = await zip.file('word/document.xml')?.async('string');
      const commentsXml = await zip.file('word/comments.xml')?.async('string');
      if (commentsXml) wordComments = readWordComments(commentsXml, (await zip.file('word/commentsExtended.xml')?.async('string')) ?? null);
      const withComments = documentXml && wordComments.length ? markComments(documentXml) : null;
      const withFields = (withComments ?? documentXml) ? markReferenceFields(withComments ?? documentXml!) ?? withComments : null;
      const withSections = markSectionBreaks(withFields ?? documentXml ?? '') ?? withFields;
      const xml = withSections ?? documentXml;
      const withParagraphs = xml ? markParagraphFormats(xml) : null;
      const withTracked = markTrackedChanges(withParagraphs ?? xml ?? '');
      const withRuns = markRunFormats(withTracked ?? withParagraphs ?? xml ?? '');
      const withImages = markImageLayouts(withRuns ?? withTracked ?? withParagraphs ?? xml ?? '');
      const marked = withImages ?? withRuns ?? withTracked ?? withParagraphs ?? withSections;
      if (marked) {
        zip.file('word/document.xml', marked);
        mammothBytes = await zip.generateAsync({ type: 'arraybuffer' });
      }
    } catch {
      // Page setup is extra: open the document with the defaults.
    }
    const { html, warnings } = await docxToHtml(mammothBytes, styles.styleMap);
    const withComments = applyCommentMarkers(applyTrackedMarkers(applyRunMarkers(applyImageMarkers(htmlToEditorState(markReferenceHtml(html), styles.saved)))), wordComments);
    const content = applySectionMarkers(
      await applyDocxListFormats(await applyDocxTableProperties(applyParagraphMarkers(applyReferenceMarkers(withComments.content)), bytes), bytes),
      sections?.breaks ?? [],
    );
    const pageSetup: PageSetup | undefined = sections?.pageSetup;
    return { name, content: tidyPageBreaks(content), warnings, pageSetup, ...(withComments.comments.length ? { comments: withComments.comments } : {}) };
  }
  if (extension === 'html' || extension === 'htm') {
    return { name, content: htmlToEditorState((await readFile(file, 'text')) as string), warnings: [] };
  }
  if (extension === 'md' || extension === 'markdown') {
    const { markdownToEditorState } = await import('./markdownDocument');
    return { name, content: markdownToEditorState((await readFile(file, 'text')) as string), warnings: [] };
  }
  if (['txt', 'text'].includes(extension)) {
    return { name, content: htmlToEditorState(plainTextToHtml((await readFile(file, 'text')) as string)), warnings: [] };
  }
  if (extension === 'doc') {
    throw new UnsupportedFileError(
      'Older Word files (.doc) can’t be opened. In Word, use File ▸ Save As ▸ Word Document (.docx), then open that file.',
    );
  }
  throw new UnsupportedFileError('KaiWriter can open Word (.docx), text (.txt, .md) and web page (.html) files.');
}

/**
 * A Word paragraph holding only a page break comes out of mammoth as an empty
 * paragraph, the break, and another empty paragraph. Keep just the break.
 */
export function tidyPageBreaks(stateJson: string): string {
  if (!stateJson.includes('"page-break"')) return stateJson;
  const state = JSON.parse(stateJson) as { root: { children?: Array<{ type: string; children?: unknown[] }> } };
  const blocks = state.root.children ?? [];
  const empty = (b: { type: string; children?: unknown[] } | undefined) => b?.type === 'paragraph' && !(b.children ?? []).length;
  const out: typeof blocks = [];
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].type === 'page-break' && empty(out[out.length - 1]) && empty(blocks[i + 1])) {
      out.pop();
      out.push(blocks[i]);
      i++; // the empty paragraph after it
      continue;
    }
    out.push(blocks[i]);
  }
  state.root.children = out;
  return JSON.stringify(state);
}

// ── Word table properties mammoth doesn't keep ──────────────────────────

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

interface DocxTableProps {
  /** Column widths in CSS px (from w:gridCol, twips / 15). */
  colWidths: number[] | null;
  /** Per row, per imported cell (vertically merged continuation cells are skipped, as mammoth does). */
  cells: Array<Array<{ fill: string | null; valign: 'top' | 'middle' | 'bottom' | null }>>;
}

/** Read column widths, cell shading and vertical alignment of each top-level table, in document order. */
export function readDocxTableProperties(documentXml: string): DocxTableProps[] {
  const doc = new DOMParser().parseFromString(documentXml, 'application/xml');
  const attr = (el: Element | null | undefined, name: string) => el?.getAttributeNS(W_NS, name) ?? el?.getAttribute(`w:${name}`) ?? null;
  const children = (el: Element, local: string) => Array.from(el.children).filter((c) => c.localName === local);
  const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
  if (!body) return [];
  const tables: Element[] = [];
  // Top-level tables only (mammoth nests inner tables inside cells; they're rare and left as is).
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
      if (vMerge && attr(vMerge, 'val') !== 'restart') return []; // continuation of a merged cell
      const shd = tcPr ? children(tcPr, 'shd')[0] : undefined;
      const fillRaw = attr(shd, 'fill');
      const fill = fillRaw && /^[0-9a-f]{6}$/i.test(fillRaw) ? `#${fillRaw.toLowerCase()}` : null;
      const v = attr(tcPr ? children(tcPr, 'vAlign')[0] : undefined, 'val');
      const valign = v === 'center' ? 'middle' : v === 'bottom' ? 'bottom' : v === 'top' ? 'top' : null;
      return [{ fill, valign }] as Array<{ fill: string | null; valign: 'top' | 'middle' | 'bottom' | null }>;
    }));
    return { colWidths, cells };
  });
}

/** Put Word's column widths, shading and vertical alignment back onto the imported tables. */
async function applyDocxTableProperties(content: string, bytes: ArrayBuffer): Promise<string> {
  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(bytes);
    const xml = await zip.file('word/document.xml')?.async('string');
    if (!xml) return content;
    const props = readDocxTableProperties(xml);
    if (!props.length) return content;
    const state = JSON.parse(content) as { root: { children: Array<Record<string, unknown>> } };
    const tables = state.root.children.filter((n) => n.type === 'table');
    tables.forEach((table, i) => {
      const p = props[i];
      if (!p) return;
      const rows = ((table.children ?? []) as Array<Record<string, unknown>>).filter((r) => r.type === 'tablerow');
      const columns = Math.max(0, ...rows.map((r) => ((r.children ?? []) as Array<{ colSpan?: number }>).reduce((n, c) => n + (c.colSpan ?? 1), 0)));
      if (p.colWidths && p.colWidths.length === columns) table.colWidths = p.colWidths;
      rows.forEach((row, r) => {
        ((row.children ?? []) as Array<Record<string, unknown>>).forEach((cell, c) => {
          const cp = p.cells[r]?.[c];
          if (!cp) return;
          if (cp.fill && cp.fill !== '#ffffff' && cp.fill !== '#auto') cell.backgroundColor = cp.fill;
          if (cp.valign && cp.valign !== 'top') cell.verticalAlign = cp.valign;
        });
      });
    });
    return JSON.stringify(state);
  } catch {
    return content; // keep mammoth's result if the extra pass fails
  }
}

/** Put Word's numbering formats, bullets and start numbers back onto the imported lists. */
async function applyDocxListFormats(content: string, bytes: ArrayBuffer): Promise<string> {
  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(bytes);
    const [documentXml, numberingXml] = await Promise.all([
      zip.file('word/document.xml')?.async('string'),
      zip.file('word/numbering.xml')?.async('string'),
    ]);
    if (!documentXml || !numberingXml) return content;
    const formats = readDocxListFormats(documentXml, numberingXml);
    const state = JSON.parse(content) as { root: { children: Array<Record<string, unknown>> } };
    const lists = state.root.children.filter((n) => n.type === 'list');
    // Only when the lists line up one to one; otherwise keep mammoth's lists as they are.
    if (!formats.length || formats.length !== lists.length) return content;
    lists.forEach((list, i) => {
      const { style, start } = formats[i];
      const info = listStyleInfo(style);
      if (info && (info.kind === 'number') === (list.listType === 'number')) {
        list.$ = { ...(list.$ as object | undefined), kwList: info.key };
      }
      if (list.listType === 'number' && start !== 1) list.start = start;
    });
    return JSON.stringify(state);
  } catch {
    return content;
  }
}
