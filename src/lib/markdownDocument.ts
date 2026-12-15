/**
 * Markdown (.md) import and export, and a standalone web page (.html) export.
 *
 * Markdown keeps headings, paragraphs, bold/italic/strikethrough, inline code,
 * links, pictures, quotes, bulleted, numbered and check lists, horizontal
 * lines and tables (GitHub style). Page layout, colours, fonts, comments and
 * the like have no Markdown form and are left out. Tracked changes are
 * exported as they would read if all were accepted.
 */
import { exportView } from './exportView';
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  BOLD_ITALIC_STAR,
  BOLD_ITALIC_UNDERSCORE,
  BOLD_STAR,
  BOLD_UNDERSCORE,
  CHECK_LIST,
  HEADING,
  INLINE_CODE,
  ITALIC_STAR,
  ITALIC_UNDERSCORE,
  LINK,
  ORDERED_LIST,
  QUOTE,
  STRIKETHROUGH,
  UNORDERED_LIST,
  type ElementTransformer,
  type MultilineElementTransformer,
  type TextMatchTransformer,
  type Transformer,
} from '@lexical/markdown';
import { $generateHtmlFromNodes } from '@lexical/html';
import { $createHorizontalRuleNode, $isHorizontalRuleNode, HorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import {
  $createTableCellNode,
  $createTableNode,
  $createTableRowNode,
  $isTableCellNode,
  $isTableNode,
  $isTableRowNode,
  TableCellHeaderStates,
  TableCellNode,
  TableNode,
  TableRowNode,
} from '@lexical/table';
import { $createParagraphNode, $createTextNode, $getRoot, $isElementNode, $isParagraphNode, $isTextNode, createEditor, type ElementNode, type TextNode } from 'lexical';
import { EDITOR_NODES } from '../components/editor/nodes/editorNodes';
import { $createImageNode, $isImageNode, ImageNode } from '../components/editor/nodes/ImageNode';
import { withNotesHtml } from '../components/editor/references/notesHtml';
import { $createNoteNode, $createTocNode, $isTocNode, TocNode } from '../components/editor/references/ReferenceNodes';
import { normalizeTocEntries } from './references';

const HR: ElementTransformer = {
  dependencies: [HorizontalRuleNode],
  export: (node) => ($isHorizontalRuleNode(node) ? '***' : null),
  regExp: /^(---|\*\*\*|___)\s*$/,
  replace: (parent) => {
    parent.replace($createHorizontalRuleNode());
  },
  type: 'element',
};

const IMAGE: TextMatchTransformer = {
  dependencies: [ImageNode],
  export: (node) => {
    if (!$isImageNode(node)) return null;
    const { altText, src } = node.exportJSON();
    return `![${(altText ?? '').replace(/[[\]]/g, '')}](${src})`;
  },
  // Only pictures carried inside the file: a web address would fetch from (and could track) whoever opens it.
  importRegExp: /!\[([^\]]*)\]\((data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+)\)/,
  regExp: /!\[([^\]]*)\]\((data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+)\)$/,
  replace: (textNode, match) => {
    textNode.replace($createImageNode({ altText: match[1], src: match[2], maxWidth: 500 }));
  },
  trigger: ')',
  type: 'text-match',
};

const TEXT_TRANSFORMERS: Transformer[] = [
  BOLD_ITALIC_STAR, BOLD_ITALIC_UNDERSCORE, BOLD_STAR, BOLD_UNDERSCORE, ITALIC_STAR, ITALIC_UNDERSCORE,
  STRIKETHROUGH, INLINE_CODE, IMAGE, LINK,
];

const cellText = (cell: TableCellNode, traverse: (node: ElementNode) => string) =>
  cell.getChildren().map((c) => ($isElementNode(c) ? traverse(c) : c.getTextContent()))
    .join(' ').replace(/\|/g, '\\|').replace(/\n+/g, ' ').trim();

const splitRow = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const DIVIDER = /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;

const TABLE: MultilineElementTransformer = {
  dependencies: [TableNode, TableRowNode, TableCellNode],
  export: (node, traverse) => {
    if (!$isTableNode(node)) return null;
    const rows = node.getChildren().filter($isTableRowNode).map((row) => row.getChildren().filter($isTableCellNode).map((c) => cellText(c, traverse)));
    if (!rows.length) return '';
    const width = Math.max(...rows.map((r) => r.length));
    const line = (cells: string[]) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`;
    return [line(rows[0]), line(Array(width).fill('---')), ...rows.slice(1).map(line)].join('\n');
  },
  regExpStart: /^\s*\|.*\|\s*$/,
  handleImportAfterStartMatch: ({ lines, rootNode, startLineIndex }) => {
    if (!DIVIDER.test(lines[startLineIndex + 1] ?? '')) return null;
    let end = startLineIndex + 2;
    while (end < lines.length && /^\s*\|.*\|\s*$/.test(lines[end])) end += 1;
    const rows = [lines[startLineIndex], ...lines.slice(startLineIndex + 2, end)].map(splitRow);
    const width = Math.max(...rows.map((r) => r.length));
    const table = $createTableNode();
    rows.forEach((cells, r) => {
      const row = $createTableRowNode();
      for (let i = 0; i < width; i += 1) {
        const cell = $createTableCellNode(r === 0 ? TableCellHeaderStates.ROW : TableCellHeaderStates.NO_STATUS);
        $convertFromMarkdownString(cells[i] ?? '', TEXT_TRANSFORMERS, cell);
        if (cell.getChildrenSize() === 0) cell.append($createParagraphNode());
        row.append(cell);
      }
      table.append(row);
    });
    rootNode.append(table);
    return [true, end - 1];
  },
  replace: () => false,
  type: 'multiline-element',
};

/**
 * A table of contents: its settings and entries in an HTML comment (Markdown viewers hide it),
 * then the entries as a readable list that is skipped when the file is opened again.
 */
const TOC_START = /^<!-- kw:toc (\{.*\}) -->\s*$/;
const TOC_END = /^<!-- \/kw:toc -->\s*$/;
const TOC: MultilineElementTransformer = {
  dependencies: [TocNode],
  export: (node) => {
    if (!$isTocNode(node)) return null;
    const entries = node.getEntries();
    const data = JSON.stringify({ levels: node.getLevels(), entries }).replace(/--/g, '-\\u002d');
    const list = entries.map((e) => `${'  '.repeat(Math.max(0, e.level - 1))}- ${e.text}${e.page ? ` (${e.page})` : ''}`);
    return [`<!-- kw:toc ${data} -->`, ...list, '<!-- /kw:toc -->'].join('\n');
  },
  regExpStart: TOC_START,
  handleImportAfterStartMatch: ({ lines, rootNode, startLineIndex }) => {
    const m = TOC_START.exec(lines[startLineIndex]);
    let data: { levels?: unknown; entries?: unknown };
    try { data = JSON.parse(m?.[1] ?? ''); } catch { return null; }
    let end = startLineIndex + 1;
    while (end < lines.length && !TOC_END.test(lines[end])) end += 1;
    if (end >= lines.length) return null;
    rootNode.append($createTocNode(Math.min(6, Math.max(1, Number(data.levels) || 3)), normalizeTocEntries(data.entries)));
    return [true, end];
  },
  replace: () => false,
  type: 'multiline-element',
};

export const MARKDOWN_TRANSFORMERS: Transformer[] = [
  TOC, TABLE, HR, HEADING, QUOTE, UNORDERED_LIST, ORDERED_LIST, CHECK_LIST, ...TEXT_TRANSFORMERS,
];


/** The document as it reads with every tracked change accepted (KaiWriter's and Word's). */
function acceptedView(stateJson: unknown): unknown {
  return exportView(stateJson).state;
}

function headlessEditor() {
  return createEditor({ namespace: 'KaiWriterConvert', nodes: EDITOR_NODES, onError: (e) => { throw e; } });
}

/** Markdown for a document (a serialized editor state). */
export function editorStateToMarkdown(stateJson: unknown): string {
  const editor = headlessEditor();
  // Footnotes become Markdown footnotes ([^1]); merged table cells are split so columns line up.
  const { state, notes } = exportView(stateJson, { noteMarker: (mark) => `[^${mark}]`, unmergeTables: true });
  editor.setEditorState(editor.parseEditorState(JSON.stringify(state)));
  const body = editor.getEditorState().read(() => $convertToMarkdownString(MARKDOWN_TRANSFORMERS, undefined, false));
  const footer = notes.map((n) => `[^${n.mark}]: ${n.text.replace(/\s*\n\s*/g, ' ')}`).join('\n');
  return body + (footer ? `\n\n${footer}` : '') + '\n';
}

/** Replace each "[^id]" whose note text is known with a footnote. */
function $placeMarkdownNotes(notes: Map<string, string>) {
  const visit = (node: ElementNode) => {
    for (const child of node.getChildren()) {
      if ($isElementNode(child)) { visit(child); continue; }
      if (!$isTextNode(child)) continue;
      let current: TextNode | null = child;
      while (current) {
        const m: RegExpExecArray | null = /\[\^([^\]\s]{1,32})\]/.exec(current.getTextContent());
        if (!m || !notes.has(m[1])) break;
        const parts: TextNode[] = current.splitText(m.index, m.index + m[0].length);
        const marker = m.index === 0 ? parts[0] : parts[1];
        const rest: TextNode | undefined = m.index === 0 ? parts[1] : parts[2];
        marker.replace($createNoteNode('footnote', notes.get(m[1])!));
        current = rest ?? null;
      }
    }
  };
  visit($getRoot());
  // Remove paragraphs left empty by the note lines.
  for (const block of $getRoot().getChildren()) if ($isParagraphNode(block) && block.getTextContentSize() === 0 && block.getChildrenSize() === 0 && block.getNextSibling() === null && block.getPreviousSibling() !== null) block.remove();
}

/** A serialized editor state from Markdown. */
export function markdownToEditorState(markdown: string): string {
  const editor = headlessEditor();
  // Markdown footnotes: "[^1]: text" lines are the notes; "[^1]" in the text marks where each goes.
  const notes = new Map<string, string>();
  const text = markdown.replace(/\r\n?/g, '\n').replace(/^\[\^([^\]\s]{1,32})\]:[ \t]*(.*)$/gm, (_m, id: string, note: string) => {
    if (!notes.has(id)) notes.set(id, note.trim().slice(0, 5000));
    return '';
  });
  editor.update(() => {
    $convertFromMarkdownString(text.replace(/\n{3,}$/,'\n'), MARKDOWN_TRANSFORMERS, undefined, false);
    if (notes.size) $placeMarkdownNotes(notes);
    const root = $getRoot();
    if (root.getChildrenSize() === 0) root.append($createParagraphNode().append($createTextNode('')));
  }, { discrete: true });
  return JSON.stringify(editor.getEditorState().toJSON());
}

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A standalone web page for a document: its HTML with a small print-friendly stylesheet. */
export function editorStateToHtml(stateJson: unknown, title: string): string {
  const editor = headlessEditor();
  editor.setEditorState(editor.parseEditorState(JSON.stringify(acceptedView(stateJson))));
  // Footnote and endnote text after the body, as in print and PDF.
  const body = withNotesHtml(editor.read(() => $generateHtmlFromNodes(editor, null)), editor);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="KaiWriter">
<title>${escapeHtml(title)}</title>
<style>
body { max-width: 46rem; margin: 2rem auto; padding: 0 1rem; font: 16px/1.6 Calibri, Carlito, "Segoe UI", Arial, sans-serif; color: #1a1a1a; background: #fff; }
img { max-width: 100%; height: auto; }
table { border-collapse: collapse; margin: 1em 0; }
td, th { border: 1px solid #bfbfbf; padding: 4px 8px; vertical-align: top; }
blockquote { margin: 1em 2em; padding-left: 1em; border-left: 3px solid #bfbfbf; color: #595959; font-style: italic; }
</style>
</head>
<body>
${body}
</body>
</html>
`;
}
