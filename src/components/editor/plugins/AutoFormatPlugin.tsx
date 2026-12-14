/**
 * AutoFormat As You Type and AutoCorrect, as in Word (see
 * autoformat/autoFormatRules.ts): smart quotes, dashes, symbols, capitals,
 * ordinals, common misspellings, "---" then Enter for a border line, and
 * Markdown-style shortcuts for lists, headings, quotes and bold/italic.
 * Everything runs in the browser; nothing is sent anywhere. Markdown
 * shortcuts and border lines are off while tracking changes (they change
 * structure, which isn't tracked).
 */
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { registerGuardedMarkdownShortcuts } from '../autoformat/guardedMarkdownShortcuts';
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
import { HorizontalRulePlugin } from '@lexical/react/LexicalHorizontalRulePlugin';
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
import { AutoCorrectDialog } from '../autoformat/AutoCorrectDialog';
import { OPEN_AUTOCORRECT_EVENT } from '../autoformat/autoCorrectEvent';
import { registerAutoFormat } from '../autoformat/registerAutoFormat';
import { getAutoFormatOptions, useAutoFormatOptions } from '../autoformat/autoFormatSettings';
import { getAutoCorrectEntries } from '../autoformat/autoCorrectList';
import { isBorderLineText, type AutoFormatOptions } from '../autoformat/autoFormatRules';
import { useEditorPreferences } from '../../../contexts/useEditorPreferences';
import { loadWritingPreferences } from '../../../lib/writingPreferences';
import { addonWords } from '../../../lib/advancedWriting';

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

function MarkdownShortcuts() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => registerGuardedMarkdownShortcuts(editor, TRANSFORMERS), [editor]);
  return null;
}

const normalize = (word: string) => word.trim().toLowerCase().replace(/’/g, "'");

export function AutoFormatPlugin({ trackChanges }: { trackChanges: boolean }) {
  const [editor] = useLexicalComposerContext();
  const options = useAutoFormatOptions();
  const [dialogOpen, setDialogOpen] = useState(false);
  useEffect(() => {
    const open = () => setDialogOpen(true);
    window.addEventListener(OPEN_AUTOCORRECT_EVENT, open);
    return () => window.removeEventListener(OPEN_AUTOCORRECT_EVENT, open);
  }, []);
  const { languageToolCode } = useEditorPreferences();
  const tracking = useRef(trackChanges);
  useEffect(() => { tracking.current = trackChanges; }, [trackChanges]);
  // The misspellings list is English: other languages keep the rest.
  const english = useRef(true);
  useEffect(() => { english.current = languageToolCode.startsWith('en'); }, [languageToolCode]);

  // Words in the personal dictionary (and dictionary add-ons) are never "corrected".
  const dictionary = useRef<Set<string>>(new Set());
  useEffect(() => {
    const load = () => { dictionary.current = new Set([...loadWritingPreferences().words, ...addonWords(languageToolCode)].map(normalize)); };
    load();
    window.addEventListener('kaiwriter-writing-changed', load);
    return () => window.removeEventListener('kaiwriter-writing-changed', load);
  }, [languageToolCode]);

  useEffect(() => mergeRegister(
    registerAutoFormat(
      editor,
      (): AutoFormatOptions => {
        const o = getAutoFormatOptions();
        return english.current ? o : { ...o, autoCorrect: false };
      },
      () => tracking.current,
      () => ({ entries: getAutoCorrectEntries(), isKnownWord: (word) => dictionary.current.has(normalize(word)) }),
    ),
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

  return (
    <>
      <HorizontalRulePlugin />
      {dialogOpen && <AutoCorrectDialog onClose={() => { setDialogOpen(false); editor.focus(); }} />}
      {options.markdown && !trackChanges && <MarkdownShortcuts />}
    </>
  );
}
