/** The paragraphs a ruler change applies to: those in the selection (paragraphs, headings, quotes). */
import { $isHeadingNode, $isQuoteNode } from '@lexical/rich-text';
import { $findMatchingParent } from '@lexical/utils';
import { $getSelection, $isParagraphNode, $isRangeSelection, type ElementNode, type LexicalNode } from 'lexical';
import { $getBlockStyle, $setBlockStyle } from '../paragraphStyleState';
import { buildParagraphStyle, parseParagraphStyle, type ParagraphFormat } from '../../../lib/paragraphFormat';

export const $isFormattableBlock = (n: LexicalNode | null): n is ElementNode => $isParagraphNode(n) || $isHeadingNode(n) || $isQuoteNode(n);

/** The formattable blocks the selection touches, anchor's first. */
export function $selectedBlocks(): ElementNode[] {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return [];
  const out: ElementNode[] = [];
  const seen = new Set<string>();
  const add = (node: LexicalNode) => {
    const block = $isFormattableBlock(node) ? node : $findMatchingParent(node, $isFormattableBlock);
    if (block && !seen.has(block.getKey())) { seen.add(block.getKey()); out.push(block as ElementNode); }
  };
  add(selection.anchor.getNode());
  for (const node of selection.getNodes()) add(node);
  return out;
}

export function $blockFormat(block: ElementNode): ParagraphFormat {
  return parseParagraphStyle($getBlockStyle(block));
}

/** Change the format of every selected paragraph (a function gets each paragraph's current format). */
export function $applyToSelectedBlocks(patch: Partial<ParagraphFormat> | ((current: ParagraphFormat) => Partial<ParagraphFormat>)): void {
  for (const block of $selectedBlocks()) {
    const current = $blockFormat(block);
    const next = typeof patch === 'function' ? patch(current) : patch;
    $setBlockStyle(block, buildParagraphStyle(next, $getBlockStyle(block)));
  }
}
