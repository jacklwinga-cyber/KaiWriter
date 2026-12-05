/**
 * Format Painter, as in Word: copy the formatting where the cursor is, then
 * select text to paint it on. One click paints once; double-click keeps it
 * on until Esc or another click on the button.
 */
import { useSyncExternalStore } from 'react';
import {
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  createCommand,
  type ElementFormatType,
  type LexicalCommand,
  type PointType,
  type TextNode,
} from 'lexical';
import { $findMatchingParent } from '@lexical/utils';
import { $getBlockStyle, $setBlockStyle } from '../paragraphStyleState';
import type { CaseMode } from './textCase';

export interface CopiedFormat {
  /** Lexical text format bits (bold, italic, …). */
  format: number;
  /** Font, size, colour, highlight. */
  style: string;
  align: ElementFormatType;
  blockStyle: string;
}

/** Start the painter (true = stay on until turned off). */
export const FORMAT_PAINTER_COMMAND: LexicalCommand<{ sticky: boolean }> = createCommand('FORMAT_PAINTER_COMMAND');
export const CHANGE_CASE_COMMAND: LexicalCommand<CaseMode | 'cycle'> = createCommand('CHANGE_CASE_COMMAND');

// ── Painter on/off, shared by the ribbon button and the plugin ─────────────
let state: { active: boolean; sticky: boolean } = { active: false, sticky: false };
const listeners = new Set<() => void>();
export function setPainterState(next: { active: boolean; sticky: boolean }): void {
  state = next;
  listeners.forEach((l) => l());
}
export function getPainterState() {
  return state;
}
export function usePainterState() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    getPainterState,
    getPainterState,
  );
}

/** The formatting at the start of the selection. */
export function $copyFormat(): CopiedFormat | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const anchor = selection.isBackward() ? selection.focus : selection.anchor;
  const node = anchor.getNode();
  const text = $isTextNode(node) ? node : null;
  const block = node.getTopLevelElement() ?? ($isElementNode(node) ? node : null);
  return {
    // The text at the cursor (a new selection's own format is empty).
    format: text ? text.getFormat() : selection.format,
    style: text ? text.getStyle() : selection.style,
    align: $isElementNode(block) ? block.getFormatType() : '',
    blockStyle: $isElementNode(block) ? $getBlockStyle(block) : '',
  };
}

/** Is a selection point at the very start/end of its paragraph? */
function $isAtBlockEdge(point: PointType, edge: 'start' | 'end'): boolean {
  const node = point.getNode();
  const block = node.getTopLevelElement() ?? ($isElementNode(node) ? node : null);
  if (!block) return false;
  if (point.type === 'element') {
    return edge === 'start' ? point.offset === 0 : $isElementNode(node) && point.offset === node.getChildrenSize();
  }
  const edgeNode = edge === 'start' ? block.getFirstDescendant() : block.getLastDescendant();
  return node.is(edgeNode) && point.offset === (edge === 'start' ? 0 : node.getTextContentSize());
}

/**
 * Paint formatting on the selection (or the word at a caret). Character
 * formatting always; paragraph formatting too when whole paragraphs are
 * selected (as when Word's selection includes the paragraph mark).
 */
export function $pasteFormat(copied: CopiedFormat): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  if (selection.isCollapsed()) {
    const node = selection.anchor.getNode();
    if (!$isTextNode(node)) return false;
    const text = node.getTextContent();
    let start = selection.anchor.offset;
    let end = start;
    while (start > 0 && /[\p{L}\p{N}'’]/u.test(text[start - 1])) start -= 1;
    while (end < text.length && /[\p{L}\p{N}'’]/u.test(text[end])) end += 1;
    if (start === end) return false;
    node.select(start, end);
  }
  const sel = $getSelection();
  if (!$isRangeSelection(sel)) return false;
  const [startPoint, endPoint] = sel.isBackward() ? [sel.focus, sel.anchor] : [sel.anchor, sel.focus];
  const wholeParagraphs = $isAtBlockEdge(startPoint, 'start') && $isAtBlockEdge(endPoint, 'end');

  const nodes = sel.extract().filter((n): n is TextNode => $isTextNode(n) && !$findMatchingParent(n, (p) => p.getType() === 'tracked-delete'));
  for (const n of nodes) n.setFormat(copied.format).setStyle(copied.style);

  if (wholeParagraphs) {
    const seen = new Set<string>();
    for (const n of nodes) {
      const block = n.getTopLevelElement();
      if (!block || seen.has(block.getKey())) continue;
      seen.add(block.getKey());
      block.setFormat(copied.align);
      $setBlockStyle(block, copied.blockStyle);
    }
  }
  return nodes.length > 0;
}
