/**
 * Paragraph formatting (spacing, indents, line spacing) that survives saving.
 *
 * Lexical keeps an element's style in `__style`, which it does not write to
 * JSON, so the format is also kept in a node state (saved under "$").
 */
import { $getState, $setState, createState, type ElementNode } from 'lexical';

export const paragraphStyleState = createState('kwPara', {
  parse: (v): string => (typeof v === 'string' && v.length <= 400 ? v : ''),
});

/** The block's paragraph format CSS (margins, text-indent, line-height). */
export function $getBlockStyle(node: ElementNode): string {
  return node.getStyle() || $getState(node, paragraphStyleState);
}

export function $setBlockStyle(node: ElementNode, css: string): void {
  node.setStyle(css);
  $setState(node, paragraphStyleState, css);
}
