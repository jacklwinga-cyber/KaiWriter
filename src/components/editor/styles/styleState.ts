/**
 * Styles in the editor: which style each paragraph uses ("kwStyle" on the
 * block) and the document's style definitions ("kwStyles" on the root).
 * Run inside editor.update() / editor.read().
 */
import { $createHeadingNode, $createQuoteNode, $isHeadingNode, $isQuoteNode, type HeadingTagType } from '@lexical/rich-text';
import { $setBlocksType } from '@lexical/selection';
import { $findMatchingParent } from '@lexical/utils';
import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $getState,
  $isElementNode,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  $setState,
  createCommand,
  createState,
  type ElementNode,
  type LexicalCommand,
  type LexicalNode,
} from 'lexical';
import {
  buildStyleSheet,
  defaultStyleId,
  parseSavedStyles,
  type SavedStyles,
  type StyleBlock,
  type StyleProps,
  type StyleSheet,
} from '../../../lib/documentStyles';
import { parseParagraphStyle } from '../../../lib/paragraphFormat';
import { runFormat, PX_TO_PT } from '../../../lib/textFormatting';
import { $getBlockStyle, $setBlockStyle } from '../paragraphStyleState';

export const blockStyleState = createState('kwStyle', {
  parse: (v): string | null => (typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(v) ? v : null),
});

export const documentStylesState = createState('kwStyles', {
  parse: (v): SavedStyles | null => parseSavedStyles(v),
});

export const APPLY_STYLE_COMMAND: LexicalCommand<string> = createCommand('APPLY_STYLE_COMMAND');

export function $getSavedStyles(): SavedStyles | null {
  return $getState($getRoot(), documentStylesState);
}

export function $setSavedStyles(saved: SavedStyles): void {
  $setState($getRoot(), documentStylesState, Object.keys(saved.styles).length || saved.theme ? saved : null);
}

export function $getStyleSheet(): StyleSheet {
  return buildStyleSheet($getSavedStyles());
}

/** The kind of block a node is, for styles (null: not a styled block). */
export function blockKindOf(node: LexicalNode): StyleBlock | null {
  if ($isHeadingNode(node)) return node.getTag() as StyleBlock;
  if ($isQuoteNode(node)) return 'quote';
  if ($isParagraphNode(node)) return 'p';
  return null;
}

/** The style a block uses. */
export function $styleIdOf(node: LexicalNode): string | null {
  const kind = blockKindOf(node);
  if (!kind) return null;
  return $getState(node, blockStyleState) ?? defaultStyleId(kind);
}

/** The paragraph/heading/quote that holds the selection's anchor. */
export function $blockAtSelection(): ElementNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const node = selection.anchor.getNode();
  return $findMatchingParent(node, (n) => $isElementNode(n) && blockKindOf(n) !== null) as ElementNode | null;
}

function $createBlock(block: StyleBlock): ElementNode {
  if (block === 'p') return $createParagraphNode();
  if (block === 'quote') return $createQuoteNode();
  return $createHeadingNode(block as HeadingTagType);
}

/** Give the selected paragraphs a style (changing heading/quote/paragraph as the style needs). */
export function $applyStyle(id: string): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const def = $getStyleSheet().byId.get(id);
  if (!def) return false;
  const blocks = new Set<ElementNode>();
  for (const n of selection.getNodes()) {
    const b = $findMatchingParent(n, (x) => blockKindOf(x) !== null) as ElementNode | null;
    if (b) blocks.add(b);
  }
  const anchorBlock = $blockAtSelection();
  if (anchorBlock) blocks.add(anchorBlock);
  const needsChange = [...blocks].some((b) => blockKindOf(b) !== def.block);
  if (needsChange) {
    $setBlocksType(selection, () => $createBlock(def.block));
    blocks.clear();
    for (const n of selection.getNodes()) {
      const b = $findMatchingParent(n, (x) => blockKindOf(x) !== null) as ElementNode | null;
      if (b) blocks.add(b);
    }
    const a = $blockAtSelection();
    if (a) blocks.add(a);
  }
  for (const b of blocks) {
    $setState(b, blockStyleState, id === defaultStyleId(def.block) ? null : id);
  }
  return true;
}

/** The formatting of the selection, as style settings (for "Update to match selection"). */
export function $formattingAtSelection(base: StyleProps): StyleProps {
  const block = $blockAtSelection();
  const out: StyleProps = { ...base };
  if (!block) return out;
  const text = block.getAllTextNodes()[0];
  if (text) {
    const run = runFormat(text.getStyle());
    if (run.font) out.font = run.font;
    if (run.sizePt) out.sizePt = run.sizePt;
    if (run.color) out.color = `#${run.color.toLowerCase()}`;
    if (run.smallCaps) out.smallCaps = true;
    if (run.allCaps) out.allCaps = true;
    // Line spacing is kept on the text in this editor.
    if (run.lineHeight) out.lineHeight = run.lineHeight;
    if (text.hasFormat('bold')) out.bold = true;
    if (text.hasFormat('italic')) out.italic = true;
    if (text.hasFormat('underline')) out.underline = true;
  }
  const align = block.getFormatType();
  if (align === 'left' || align === 'center' || align === 'right' || align === 'justify') out.align = align;
  const para = parseParagraphStyle($getBlockStyle(block));
  if (para.spaceBefore) out.spaceBeforePt = Math.round(para.spaceBefore * PX_TO_PT * 10) / 10;
  if (para.spaceAfter) out.spaceAfterPt = Math.round(para.spaceAfter * PX_TO_PT * 10) / 10;
  if (para.indentLeft) out.indentLeftPt = Math.round(para.indentLeft * PX_TO_PT * 10) / 10;
  if (para.firstLine) out.firstLinePt = Math.round(para.firstLine * PX_TO_PT * 10) / 10;
  return out;
}

const ABSORBED_TEXT_PROPS = ['font-family', 'font-size', 'color', 'font-variant', 'font-variant-caps', 'text-transform'];

/** After "Update to match selection": the paragraph's own formatting now lives in the style. */
export function $clearDirectFormatting(block: ElementNode): void {
  for (const t of block.getAllTextNodes()) {
    if (!$isTextNode(t) || !t.getStyle()) continue;
    const kept = t.getStyle().split(';').filter((part) => {
      const k = part.split(':')[0]?.trim().toLowerCase();
      return k && !ABSORBED_TEXT_PROPS.includes(k);
    }).join(';');
    t.setStyle(kept);
  }
  if ($getBlockStyle(block)) $setBlockStyle(block, '');
  block.setFormat('');
}
