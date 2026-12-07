import { $getRoot, $getSelection, $isRangeSelection, type LexicalNode } from 'lexical';

/** The block at the top level that holds the selection. */
export function $topBlock(): LexicalNode | null {
  const selection = $getSelection();
  let node: LexicalNode | null = $isRangeSelection(selection) ? selection.anchor.getNode() : selection?.getNodes()[0] ?? null;
  while (node && node.getParent() && node.getParent() !== $getRoot()) node = node.getParent();
  return node;
}

