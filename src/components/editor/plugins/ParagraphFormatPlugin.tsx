/**
 * ParagraphFormatPlugin.tsx
 *
 * Registers a Lexical mutation listener for ParagraphNode.
 *
 * WHY this plugin exists
 * ──────────────────────
 * Lexical's ParagraphNode.createDOM() and updateDOM() do NOT apply the node's
 * __style field to the DOM element. The Lexical reconciler only manages
 * textAlign (via FORMAT_ELEMENT_COMMAND) and paddingInlineStart (via
 * INDENT_CONTENT_COMMAND) on paragraph elements.
 *
 * We store paragraph format data (margins, text-indent, line-height) in
 * ElementNode.__style and, because __style isn't saved, in a node state
 * (see paragraphStyleState.ts). This plugin
 * bridges that state to the DOM by applying only the five CSS properties we
 * own via individual style assignments (NOT setAttribute), so Lexical's own
 * textAlign / paddingInlineStart are left untouched.
 */

import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getNodeByKey, $getState, $isElementNode, $setState, ParagraphNode, type ElementNode, type Klass, type LexicalNode } from 'lexical';
import { HeadingNode, QuoteNode } from '@lexical/rich-text';
import { mergeRegister } from '@lexical/utils';
import { $getBlockStyle, paragraphStyleState } from '../paragraphStyleState';
import { applyParagraphStyleToDOM, clearParagraphStyleOnDOM } from '../../../lib/paragraphFormat';

export function ParagraphFormatPlugin(): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    // Paragraphs, headings and quotes all take paragraph formatting.
    const klasses: Klass<LexicalNode>[] = [ParagraphNode, HeadingNode, QuoteNode];
    // Keep the element style and the saved format together: a saved document
    // has only the saved one, and Enter copies only the style (so a new
    // paragraph carries on the format, tab stops included, as in Word).
    const sync = (node: ElementNode) => {
      const style = node.getStyle();
      const saved = $getState(node, paragraphStyleState);
      if (style === saved) return;
      if (saved && !style) node.setStyle(saved);
      else $setState(node, paragraphStyleState, style);
    };
    return mergeRegister(
      ...klasses.map((klass) => editor.registerNodeTransform(klass as Klass<ElementNode>, sync)),
      ...klasses.map((klass) => editor.registerMutationListener(
      klass,
      (mutatedNodes) => {
        editor.read(() => {
          for (const [nodeKey, mutation] of mutatedNodes) {
            if (mutation === 'destroyed') continue;
            const node = $getNodeByKey(nodeKey);
            if (!$isElementNode(node)) continue;
            const dom = editor.getElementByKey(nodeKey);
            if (!dom) continue;
            const styleStr = $getBlockStyle(node);
            if (styleStr) applyParagraphStyleToDOM(dom, styleStr);
            else clearParagraphStyleOnDOM(dom);
          }
        });
      },
      { skipInitialization: false },
    )));
  }, [editor]);

  return null;
}
