/**
 * A table's left indent, as in Word (Table Properties ▸ Indent from left, or
 * dragging the table's left edge). Stored in node state, so it is saved, undoable
 * and exported; shown as the table's left margin on the page.
 */
import { $getState, $setState, createState, type LexicalNode } from 'lexical';

/** CSS px (96 dpi). 0 means no indent. */
export const tableIndentState = createState('kwTableIndent', {
  parse: (v): number => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0),
});

export function $getTableIndent(table: LexicalNode): number {
  return $getState(table, tableIndentState);
}

export function $setTableIndent(table: LexicalNode, px: number): void {
  $setState(table, tableIndentState, Math.max(0, Math.round(px)));
}

/** Puts the indent on the table's page element (the <table>, inside any scroll wrapper). */
export function showTableIndent(element: HTMLElement | null, px: number): void {
  const table = element?.tagName === 'TABLE' ? element : element?.querySelector('table');
  if (!table) return;
  const value = px > 0 ? `${px}px` : '';
  if (table.style.marginLeft !== value) table.style.marginLeft = value;
}

/** The indent in the JSON of a saved table node, for the Word export. */
export function indentOfJson(node: { $?: Record<string, unknown> }): number {
  const v = node.$?.kwTableIndent;
  return typeof v === 'number' && v > 0 ? Math.round(v) : 0;
}
