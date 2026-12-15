/** Read and apply the Font dialog's settings on the selection (inside an editor read/update). */
import { $getSelection, $isRangeSelection, $isTextNode, createCommand, type LexicalCommand, type RangeSelection, type TextFormatType, type TextNode } from 'lexical';
import { $getSelectionStyleValueForProperty, $patchStyleText } from '@lexical/selection';
import { fontSizeInPixels } from '../../../lib/fontList';
import type { FontSettings } from './FontDialog';

/**
 * Text nodes with at least one selected character. A triple-click selects up
 * to the start of the next paragraph; that paragraph's text isn't selected.
 */
export function $selectedTextNodes(selection: RangeSelection): TextNode[] {
  if (selection.isCollapsed()) return [];
  const [start, end] = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
  const endNode = end.getNode();
  const startNode = start.getNode();
  return selection.getNodes().filter($isTextNode).filter((t) => {
    if (start.type === 'text' && t.is(startNode) && start.offset >= t.getTextContentSize() && !t.is(endNode)) return false;
    if (end.type === 'text' && t.is(endNode) && end.offset === 0 && !t.is(startNode)) return false;
    if (end.type === 'element' && end.offset === 0 && 'isParentOf' in endNode && endNode.isParentOf(t)) return false;
    return true;
  });
}

/** Opens the Font dialog; 'size' puts the cursor in the Size box (Word's Ctrl+Shift+P). */
export const OPEN_FONT_DIALOG_COMMAND: LexicalCommand<'size' | void> = createCommand('OPEN_FONT_DIALOG_COMMAND');

export function $readFontSettings(): FontSettings | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const style = (prop: string, fallback = '') => $getSelectionStyleValueForProperty(selection, prop, fallback);
  const size = fontSizeInPixels(style('font-size', '16px'));
  const spacing = style('letter-spacing');
  // A format is on when all selected text has it (at a cursor: what will be typed).
  const texts = $selectedTextNodes(selection);
  const has = (f: TextFormatType) => (texts.length ? texts.every((t) => t.hasFormat(f)) : selection.hasFormat(f));
  const spacingPt = spacing && spacing !== 'normal' ? (spacing.endsWith('pt') ? parseFloat(spacing) : parseFloat(spacing) * 0.75) : 0;
  return {
    family: style('font-family'),
    size: size ? String(size) : '',
    bold: has('bold'),
    italic: has('italic'),
    underline: has('underline'),
    strikethrough: has('strikethrough'),
    superscript: has('superscript'),
    subscript: has('subscript'),
    smallCaps: /small-caps/.test(style('font-variant')),
    allCaps: /uppercase/.test(style('text-transform')),
    spacing: Number.isFinite(spacingPt) ? Math.round(spacingPt * 10) / 10 : 0,
  };
}

export function $applyFontSettings(s: FontSettings, before: FontSettings): void {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;
  // Only change what was changed in the dialog (mixed selections keep their other formatting).
  const formats: Array<[TextFormatType, keyof FontSettings]> = [
    ['bold', 'bold'], ['italic', 'italic'], ['underline', 'underline'], ['strikethrough', 'strikethrough'],
    ['superscript', 'superscript'], ['subscript', 'subscript'],
  ];
  for (const [format, key] of formats) {
    if (s[key] === before[key]) continue;
    // formatText toggles; for a mixed selection Lexical turns the format on everywhere first.
    selection.formatText(format);
    const texts = $selectedTextNodes(selection);
    const nowOn = texts.length ? texts.every((t) => t.hasFormat(format)) : selection.hasFormat(format);
    if (nowOn !== s[key]) selection.formatText(format);
  }
  const patch: Record<string, string | null> = {};
  if (s.family !== before.family && s.family) patch['font-family'] = s.family;
  if (s.size !== before.size && s.size) patch['font-size'] = `${s.size}px`;
  if (s.smallCaps !== before.smallCaps) patch['font-variant'] = s.smallCaps ? 'small-caps' : null;
  if (s.allCaps !== before.allCaps) patch['text-transform'] = s.allCaps ? 'uppercase' : null;
  if (s.spacing !== before.spacing) patch['letter-spacing'] = s.spacing ? `${s.spacing}pt` : null;
  if (Object.keys(patch).length) $patchStyleText(selection, patch);
}
