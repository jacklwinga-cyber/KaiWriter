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
  type Transformer,
} from '@lexical/markdown';
import { registerAutoFormat } from '../autoformat/registerAutoFormat';
import { getAutoFormatOptions, useAutoFormatOptions } from '../autoformat/autoFormatSettings';

const TRANSFORMERS: Transformer[] = [
  HEADING, QUOTE, UNORDERED_LIST, ORDERED_LIST, CHECK_LIST,
  BOLD_ITALIC_STAR, BOLD_ITALIC_UNDERSCORE, BOLD_STAR, BOLD_UNDERSCORE, ITALIC_STAR, ITALIC_UNDERSCORE,
  STRIKETHROUGH, INLINE_CODE, LINK,
];

export function AutoFormatPlugin({ trackChanges }: { trackChanges: boolean }) {
  const [editor] = useLexicalComposerContext();
  const options = useAutoFormatOptions();
  const tracking = useRef(trackChanges);
  useEffect(() => { tracking.current = trackChanges; }, [trackChanges]);

  useEffect(() => registerAutoFormat(editor, getAutoFormatOptions, () => tracking.current), [editor]);

  return options.markdown && !trackChanges ? <MarkdownShortcutPlugin transformers={TRANSFORMERS} /> : null;
}
