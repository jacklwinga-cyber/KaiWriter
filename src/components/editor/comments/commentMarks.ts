/** Where comment threads are anchored in the text (marks whose id is the thread's first comment id). */
import { $dfs } from '@lexical/utils';
import { $isMarkNode, $unwrapMarkNode, $wrapSelectionInMarkNode, type MarkNode } from '@lexical/mark';
import {
  $createRangeSelection, $getRoot, $getSelection, $isRangeSelection, $isTextNode, $setSelection, type NodeKey, type RangeSelection,
} from 'lexical';

/** Each anchored thread id with its mark nodes' keys, in document order. */
export function $commentAnchors(): Map<string, NodeKey[]> {
  const out = new Map<string, NodeKey[]>();
  for (const { node } of $dfs($getRoot())) {
    if (!$isMarkNode(node)) continue;
    for (const id of node.getIDs()) {
      const keys = out.get(id) ?? [];
      keys.push(node.getKey());
      out.set(id, keys);
    }
  }
  return out;
}

function $marksFor(id: string): MarkNode[] {
  return $dfs($getRoot()).map((d) => d.node).filter((n): n is MarkNode => $isMarkNode(n) && n.hasID(id));
}

/** Take a thread's highlight off the text (the text stays). */
export function $removeCommentMarks(id: string): void {
  for (const mark of $marksFor(id)) {
    mark.deleteID(id);
    if (mark.getIDs().length === 0) $unwrapMarkNode(mark);
  }
}

/** Select a thread's text. */
export function $selectCommentText(id: string): boolean {
  const marks = $marksFor(id);
  if (!marks.length) return false;
  const first = marks[0];
  const last = marks[marks.length - 1];
  const selection = $createRangeSelection();
  const start = first.getFirstDescendant();
  const end = last.getLastDescendant();
  if (!$isTextNode(start) || !$isTextNode(end)) return false;
  selection.anchor.set(start.getKey(), 0, 'text');
  selection.focus.set(end.getKey(), end.getTextContentSize(), 'text');
  $setSelection(selection);
  return true;
}

/**
 * Anchor a new thread on the selection, or on the word at the cursor.
 * Returns the text it was made on, or null when there is no text to comment on.
 */
export function $anchorComment(id: string): string | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  let range: RangeSelection = selection;
  if (selection.isCollapsed()) {
    const node = selection.anchor.getNode();
    if (!$isTextNode(node)) return null;
    const text = node.getTextContent();
    const at = selection.anchor.offset;
    let start = at;
    let end = at;
    while (start > 0 && /[\p{L}\p{N}'’_-]/u.test(text[start - 1])) start -= 1;
    while (end < text.length && /[\p{L}\p{N}'’_-]/u.test(text[end])) end += 1;
    if (start === end) return null;
    range = $createRangeSelection();
    range.anchor.set(node.getKey(), start, 'text');
    range.focus.set(node.getKey(), end, 'text');
    $setSelection(range);
  }
  const quote = range.getTextContent().replace(/\s+/g, ' ').trim();
  if (!quote) return null;
  $wrapSelectionInMarkNode(range, range.isBackward(), id);
  return quote;
}
