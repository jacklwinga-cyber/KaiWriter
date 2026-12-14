/** Paragraph format CSS of a block, kept in the app's paragraph style state so it is saved. */
import { $setState, type ElementNode } from 'lexical';
import { getParagraphStyle, paragraphStyleState } from '../../lib/paragraphStyleState';

export const $getBlockStyle = (node: ElementNode): string => getParagraphStyle(node);

export function $setBlockStyle(node: ElementNode, css: string): void {
  node.setStyle(css);
  $setState(node, paragraphStyleState, css);
}
