/** The reference index of the editor's state, and table of contents entries. */
import { $dfs } from '@lexical/utils';
import { $isHeadingNode } from '@lexical/rich-text';
import { $isDecoratorNode, $isElementNode, type ElementNode, type LexicalNode } from 'lexical';
import { indexNode, type TocEntry } from '../../../lib/references';
import { $ensureHeadingAnchor, $getHeadingAnchor } from '../links/linkUtils';
import { targetKey, type EditorReferenceIndex } from './referenceStore';
import { $isBookmarkNode, $isCaptionNumberNode, $isNoteNode } from './ReferenceNodes';

const BLOCK_TYPES = new Set(['paragraph', 'heading', 'quote', 'listitem']);

function $blockOf(node: LexicalNode): ElementNode | null {
  let n: LexicalNode | null = node;
  while (n && !($isElementNode(n) && BLOCK_TYPES.has(n.getType()))) n = n.getParent();
  return n as ElementNode | null;
}

/** Text of a block, with caption numbers as "#" (filled in afterwards). */
function $blockText(block: ElementNode | null): string {
  if (!block) return '';
  let out = '';
  for (const { node } of $dfs(block)) {
    if (node === block) continue;
    if ($isCaptionNumberNode(node)) out += '#';
    else if (!$isDecoratorNode(node) && !$isElementNode(node)) out += node.getTextContent();
  }
  return out;
}

/** The index of the editor's current state. */
export function $buildIndex(): EditorReferenceIndex {
  const index: EditorReferenceIndex = { notes: new Map(), captions: new Map(), bookmarks: new Map(), headings: new Map(), keys: new Map(), signature: '' };
  const counters = new Map<string, number>();
  for (const { node } of $dfs()) {
    const type = node.getType();
    if ($isNoteNode(node)) {
      indexNode(index, { type, blockText: () => '', kind: node.getKind(), noteId: node.getNoteId(), text: node.getText() }, counters);
      index.keys.set(targetKey('note', node.getNoteId()), node.getKey());
    } else if ($isCaptionNumberNode(node)) {
      indexNode(index, { type, blockText: () => $blockText($blockOf(node)), label: node.getLabel(), captionId: node.getCaptionId() }, counters);
      index.keys.set(targetKey('caption', node.getCaptionId()), node.getKey());
    } else if ($isBookmarkNode(node)) {
      indexNode(index, { type, blockText: () => $blockText($blockOf(node)), name: node.getName() }, counters);
      index.keys.set(targetKey('bookmark', node.getName()), node.getKey());
    } else if ($isHeadingNode(node)) {
      const anchor = $getHeadingAnchor(node);
      if (anchor) {
        indexNode(index, { type, blockText: () => node.getTextContent(), anchor, tag: node.getTag() }, counters);
        index.keys.set(targetKey('heading', anchor), node.getKey());
      }
    }
  }
  for (const [id, c] of index.captions) index.captions.set(id, { ...c, text: c.text.replace('#', String(c.number)) });
  const sig: string[] = [];
  for (const [id, n] of index.notes) sig.push(`n${id}${n.mark}${n.kind}${n.text}`);
  for (const [id, c] of index.captions) sig.push(`c${id}${c.text}`);
  for (const [id, b] of index.bookmarks) sig.push(`b${id}${b.text}`);
  for (const [id, h] of index.headings) sig.push(`h${id}${h.text}`);
  for (const [k, v] of index.keys) sig.push(`k${k}${v}`);
  index.signature = sig.join('\u0001');
  return index;
}

/** Table of contents entries from the headings (levels 1 to `levels`), with their pages now. */
export function $tocEntries(levels: number, pageOf: (key: string) => string): TocEntry[] {
  const out: TocEntry[] = [];
  for (const { node } of $dfs()) {
    if (!$isHeadingNode(node)) continue;
    const level = Number(node.getTag().slice(1)) || 1;
    const text = node.getTextContent().trim();
    if (level > levels || !text) continue;
    out.push({ level, text, anchor: $ensureHeadingAnchor(node), page: pageOf(node.getKey()) });
  }
  return out;
}

