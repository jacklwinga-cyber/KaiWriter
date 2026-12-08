/** Alignment and line spacing for the selected paragraphs (Word's Ctrl+E/L/R/J and Ctrl+1/2/5). */
import {
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  type ElementFormatType,
  type ElementNode,
} from 'lexical';
import { $findMatchingParent } from '@lexical/utils';
import { $isListItemNode } from '@lexical/list';

/** The paragraphs (or list items) the selection touches. */
export function $selectedBlocks(): ElementNode[] {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return [];
  const seen = new Map<string, ElementNode>();
  for (const node of selection.getNodes()) {
    const block = $findMatchingParent(node, (n) => $isElementNode(n) && !n.isInline() && ($isListItemNode(n) || n.getParent()?.getType() === 'root' || n.getParent()?.getType() === 'tablecell'))
      ?? node.getTopLevelElement();
    if ($isElementNode(block)) seen.set(block.getKey(), block);
  }
  return [...seen.values()];
}

/** Word's alignment keys toggle: Ctrl+E on centred text makes it left-aligned again. */
export function $toggleAlignment(align: ElementFormatType): void {
  const blocks = $selectedBlocks();
  if (!blocks.length) return;
  const all = blocks.every((b) => b.getFormatType() === align);
  for (const b of blocks) b.setFormat(all && align !== 'left' ? 'left' : align);
}

/** Line spacing for the whole of each selected paragraph (KaiWriter keeps line height on the text, as the Home tab does). */
export function $setLineSpacing(lineHeight: number): void {
  for (const block of $selectedBlocks()) {
    for (const t of block.getAllTextNodes()) t.setStyle(`${t.getStyle().replace(/(^|;)\s*line-height\s*:[^;]*;?/g, '$1')};line-height:${lineHeight}`.replace(/^;+/, ''));
  }
}
