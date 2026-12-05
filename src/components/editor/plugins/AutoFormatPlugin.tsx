/**
 * AutoFormat As You Type and AutoCorrect (see autoformat/autoFormatRules.ts),
 * plus Markdown-style shortcuts for lists, headings, quotes and bold/italic.
 * Markdown shortcuts are off while tracking changes (they change structure,
 * which isn't tracked).
 */
import { useEffect, useRef } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin';
import {
  BOLD_ITALIC_STAR,
  BOLD_ITALIC_UNDERSCORE,
  BOLD_STAR,
  BOLD_UNDERSCORE,
  CHECK_LIST,
  HEADING,
  INLINE_CODE,
  ITALIC_STAR,
  ITALIC_UNDERSCORE,
  LINK,
  ORDERED_LIST,
  QUOTE,
  STRIKETHROUGH,
  UNORDERED_LIST,
  type ElementTransformer,
  type Transformer,
} from '@lexical/markdown';
import { HorizontalRuleNode, $createHorizontalRuleNode, $isHorizontalRuleNode } from '@lexical/react/LexicalHorizontalRuleNode';
import { $findMatchingParent, mergeRegister } from '@lexical/utils';
import {
  $createParagraphNode,
  $getSelection,
  $isParagraphNode,
  $isRangeSelection,
  $isRootNode,
  COMMAND_PRIORITY_LOW,
  INSERT_PARAGRAPH_COMMAND,
  type ElementNode,
  type LexicalNode,
} from 'lexical';
import { registerAutoFormat } from '../autoformat/registerAutoFormat';
import { getAutoFormatOptions, useAutoFormatOptions } from '../autoformat/autoFormatSettings';
import { getAutoCorrectEntries } from '../autoformat/autoCorrectList';
import { isBorderLineText } from '../autoformat/autoFormatRules';
import { DICTIONARY_CHANGED_EVENT, loadDictionary, normalizeWord } from '../../../lib/personalDictionary';

/** "---" (as typed with Markdown shortcuts on) becomes a horizontal line. */
const HR: ElementTransformer = {
  dependencies: [HorizontalRuleNode],
  export: (node: LexicalNode) => ($isHorizontalRuleNode(node) ? '***' : null),
  regExp: /^(---|\*\*\*|___)\s?$/,
  replace: (parentNode, _children, _match, isImport) => {
    const line = $createHorizontalRuleNode();
    if (isImport || parentNode.getNextSibling() != null) parentNode.replace(line);
    else parentNode.insertBefore(line);
    line.selectNext();
  },
  type: 'element',
};

const TRANSFORMERS: Transformer[] = [
  HR, HEADING, QUOTE, UNORDERED_LIST, ORDERED_LIST, CHECK_LIST,
  BOLD_ITALIC_STAR, BOLD_ITALIC_UNDERSCORE, BOLD_STAR, BOLD_UNDERSCORE, ITALIC_STAR, ITALIC_UNDERSCORE,
  STRIKETHROUGH, INLINE_CODE, LINK,
];

export function AutoFormatPlugin({ trackChanges, userId = null }: { trackChanges: boolean; userId?: string | null }) {
  const [editor] = useLexicalComposerContext();
  const options = useAutoFormatOptions();
  const tracking = useRef(trackChanges);
  useEffect(() => { tracking.current = trackChanges; }, [trackChanges]);

  // Words the user added to their dictionary are never "corrected".
  const dictionary = useRef<Set<string>>(new Set());
  useEffect(() => {
    const load = () => { dictionary.current = new Set(loadDictionary(userId).map(normalizeWord)); };
    load();
    window.addEventListener(DICTIONARY_CHANGED_EVENT, load);
    return () => window.removeEventListener(DICTIONARY_CHANGED_EVENT, load);
  }, [userId]);

  useEffect(() => mergeRegister(
    registerAutoFormat(editor, getAutoFormatOptions, () => tracking.current, () => ({
      entries: getAutoCorrectEntries(),
      isKnownWord: (word) => dictionary.current.has(normalizeWord(word)),
    })),
    // Border lines: "---" then Enter → a horizontal line (not while tracking; it isn't tracked).
    editor.registerCommand(INSERT_PARAGRAPH_COMMAND, () => {
      if (!getAutoFormatOptions().borderLines || tracking.current) return false;
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
      const block = $findMatchingParent(selection.anchor.getNode(), (n) => $isParagraphNode(n)) as ElementNode | null;
      if (!block || !$isRootNode(block.getParent())) return false; // not inside tables or lists
      if (!isBorderLineText(block.getTextContent())) return false;
      const line = $createHorizontalRuleNode();
      const next = $createParagraphNode();
      block.replace(line);
      line.insertAfter(next);
      next.select();
      return true;
    }, COMMAND_PRIORITY_LOW),
  ), [editor]);

  return options.markdown && !trackChanges ? <MarkdownShortcutPlugin transformers={TRANSFORMERS} /> : null;
}
