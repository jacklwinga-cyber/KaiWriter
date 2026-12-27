import type { LexicalNode } from 'lexical';

/** True when a table is the last thing in its container, so there is nowhere below it to click. */
export function $needsParagraphAfter(table: LexicalNode): boolean {
  return table.getNextSibling() === null;
}
