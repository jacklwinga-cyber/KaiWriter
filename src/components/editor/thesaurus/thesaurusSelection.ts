/** The word the Thesaurus pane works on, and replacing it in the document. */
import { $getNodeByKey, $getSelection, $isRangeSelection, $isTextNode, type LexicalEditor } from 'lexical';
import { lookupProfessional } from '../../../../packages/kaiproofread/src/professional';
import { matchCase } from '../../../lib/thesaurus';

export interface Target { key: string; start: number; end: number; text: string }

/** The word at the caret, or the selected text when it is a single word or exact professional phrase in one text node. */
export function $wordAtSelection(): Target | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const node = selection.anchor.getNode();
  if (!$isTextNode(node)) return null;
  const text = node.getTextContent();
  if (!selection.isCollapsed()) {
    if (selection.focus.key !== selection.anchor.key) return null;
    const [a, b] = [selection.anchor.offset, selection.focus.offset].sort((x, y) => x - y);
    const picked = text.slice(a, b);
    const trimmed = picked.trim();
    if (!/^[\p{L}'’-]{1,40}$/u.test(trimmed) && !lookupProfessional(trimmed).length) return null;
    const start = a + picked.indexOf(trimmed);
    return { key: node.getKey(), start, end: start + trimmed.length, text: trimmed };
  }
  let start = selection.anchor.offset, end = start;
  while (start > 0 && /[\p{L}'’]/u.test(text[start - 1])) start -= 1;
  while (end < text.length && /[\p{L}'’]/u.test(text[end])) end += 1;
  if (start === end) return null;
  return { key: node.getKey(), start, end, text: text.slice(start, end) };
}

/** Bounded text-node-local context, only while the target still matches. */
export function $contextForTarget(target: Target | null): string {
  if (!target) return '';
  const node = $getNodeByKey(target.key);
  if (!$isTextNode(node)) return '';
  const text = node.getTextContent();
  if (text.slice(target.start, target.end) !== target.text) return '';
  return text.slice(Math.max(0, target.start - 160), Math.min(text.length, target.end + 160));
}

export function replaceTarget(editor: LexicalEditor, target: Target, word: string): Target | null {
  if (/\s/.test(target.text)) return null; // Professional phrase selections are reference-only.
  let next: Target | null = null;
  editor.update(() => {
    const node = $getNodeByKey(target.key);
    if (!$isTextNode(node) || node.getTextContent().slice(target.start, target.end) !== target.text) return;
    const replacement = matchCase(target.text, word);
    node.select(target.start, target.end);
    const selection = $getSelection();
    if (!$isRangeSelection(selection)) return;
    selection.insertText(replacement);
    next = { key: target.key, start: target.start, end: target.start + replacement.length, text: replacement };
  }, { discrete: true });
  return next;
}
