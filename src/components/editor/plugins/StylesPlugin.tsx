/**
 * Document styles on the page: draws each paragraph in its style, applies
 * styles, and gives a new paragraph the style's "style for following
 * paragraph" when Enter is pressed at the end of one, as in Word.
 */
import { useEffect, useId } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getNodeByKey,
  $getRoot,
  $isTextNode,
  $getSelection,
  $getState,
  $isRangeSelection,
  $setState,
  COMMAND_PRIORITY_LOW,
  INSERT_PARAGRAPH_COMMAND,
  ParagraphNode,
  type ElementNode,
  type Klass,
  type LexicalNode,
} from 'lexical';
import { $createHeadingNode, $createQuoteNode, type HeadingTagType } from '@lexical/rich-text';
import { defaultStyleId, styleSheetCss, type StyleBlock } from '../../../lib/documentStyles';
import {
  $applyStyle,
  $blockAtSelection,
  $getStyleSheet,
  $styleIdOf,
  APPLY_STYLE_COMMAND,
  blockKindOf,
  blockStyleState,
  documentStylesState,
} from '../styles/styleState';

function $createBlock(block: StyleBlock): ElementNode {
  if (block === 'p') return $createParagraphNode();
  if (block === 'quote') return $createQuoteNode();
  return $createHeadingNode(block as HeadingTagType);
}

function $isAtBlockEnd(block: ElementNode, node: LexicalNode, offset: number): boolean {
  const last = block.getLastDescendant();
  if (!last) return true;
  if (node.is(block)) return offset >= block.getChildrenSize();
  return node.is(last) && (!$isTextNode(last) || offset >= last.getTextContentSize());
}

export function StylesPlugin() {
  const [editor] = useLexicalComposerContext();
  const scopeId = useId().replace(/[^a-zA-Z0-9]/g, '');

  useEffect(() => {
    const styleEl = document.createElement('style');
    styleEl.dataset.kwStyles = scopeId;
    document.head.appendChild(styleEl);
    let lastSaved = '';
    const scope = `[data-kw-doc="${scopeId}"]`;

    const refreshCss = () => {
      editor.getEditorState().read(() => {
        const saved = $getState($getRoot(), documentStylesState);
        const key = JSON.stringify(saved);
        if (key === lastSaved && styleEl.textContent) return;
        lastSaved = key;
        styleEl.textContent = styleSheetCss($getStyleSheet(), scope);
      });
    };

    const markBlocks = (klass: Klass<LexicalNode>) => editor.registerMutationListener(klass, (mutations) => {
      editor.read(() => {
        for (const [key, mutation] of mutations) {
          if (mutation === 'destroyed') continue;
          const node = $getNodeByKey(key);
          const dom = editor.getElementByKey(key);
          if (!node || !dom) continue;
          const id = $styleIdOf(node);
          if (id) dom.dataset.kwStyle = id;
          else delete dom.dataset.kwStyle;
        }
      });
    }, { skipInitialization: false });

    refreshCss();
    return mergeRegister(
      editor.registerRootListener((root, prev) => {
        if (prev) delete prev.dataset.kwDoc;
        if (root) root.dataset.kwDoc = scopeId;
      }),
      editor.registerUpdateListener(refreshCss),
      markBlocks(ParagraphNode),
      markBlocks(HeadingNode),
      markBlocks(QuoteNode),
      editor.registerCommand(APPLY_STYLE_COMMAND, (id) => $applyStyle(id), COMMAND_PRIORITY_LOW),
      editor.registerCommand(INSERT_PARAGRAPH_COMMAND, () => {
        const selection = $getSelection();
        if (!$isRangeSelection(selection)) return false;
        const block = $blockAtSelection();
        const id = block ? $getState(block, blockStyleState) : null;
        if (!block || !id) return false; // default styles: Lexical's own behaviour
        const sheet = $getStyleSheet();
        const def = sheet.byId.get(id);
        if (!def) return false;
        const atEnd = selection.isCollapsed() && $isAtBlockEnd(block, selection.anchor.getNode(), selection.anchor.offset);
        const created = selection.insertParagraph();
        if (!created) return true;
        // At the end: the style for the following paragraph; splitting a paragraph keeps its style.
        const nextId = atEnd ? (def.next ?? def.id) : def.id;
        const nextDef = sheet.byId.get(nextId) ?? sheet.byId.get('Normal')!;
        let target: ElementNode = created;
        if (blockKindOf(created) !== nextDef.block) {
          target = $createBlock(nextDef.block);
          target.append(...created.getChildren());
          created.replace(target);
          target.selectStart();
        }
        $setState(target, blockStyleState, nextDef.id === defaultStyleId(nextDef.block) ? null : nextDef.id);
        return true;
      }, COMMAND_PRIORITY_LOW),
      () => styleEl.remove(),
    );
  }, [editor, scopeId]);

  return null;
}
