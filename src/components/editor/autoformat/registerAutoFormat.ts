/**
 * Applies AutoFormat/AutoCorrect after a single typed character. The change
 * is its own undo step, so Ctrl/⌘+Z right after it brings back what was
 * typed, as in Word.
 */
import {
  $getNodeByKey,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  COLLABORATION_TAG,
  HISTORIC_TAG,
  HISTORY_PUSH_TAG,
  type LexicalEditor,
  type LexicalNode,
  type TextNode,
} from 'lexical';
import { $findMatchingParent } from '@lexical/utils';
import { $isTrackedInsertNode } from '../nodes/TrackedChangeNodes';
import { autoFormatEdit, type AutoCorrectContext, type AutoFormatOptions } from './autoFormatRules';

export const AUTOFORMAT_TAG = 'kw-autoformat';

/** Text of the paragraph up to the caret (deleted tracked text left out). */
export function $textBeforeCaret(node: TextNode, offset: number): { before: string; nodeStart: number } | null {
  const block = $findMatchingParent(node, (n: LexicalNode) => $isElementNode(n) && !n.isInline());
  if (!$isElementNode(block)) return null;
  let before = '';
  for (const t of block.getAllTextNodes()) {
    if (t.is(node)) break;
    if ($findMatchingParent(t, (n) => n.getType() === 'tracked-delete')) continue;
    before += t.getTextContent();
  }
  return { before: before + node.getTextContent().slice(0, offset), nodeStart: before.length };
}

export function registerAutoFormat(
  editor: LexicalEditor,
  getOptions: () => AutoFormatOptions,
  isTracking: () => boolean,
  getContext: () => AutoCorrectContext = () => ({}),
): () => void {
  return editor.registerUpdateListener(({ tags, dirtyLeaves, editorState, prevEditorState }) => {
    if (tags.has(HISTORIC_TAG) || tags.has(COLLABORATION_TAG) || tags.has(AUTOFORMAT_TAG) || tags.has('paste')) return;
    if (editor.isComposing()) return;
    const options = getOptions();

    const typed = editorState.read(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.type !== 'text') return null;
      const node = selection.anchor.getNode();
      if (!$isTextNode(node) || !dirtyLeaves.has(node.getKey()) || node.hasFormat('code')) return null;
      if (isTracking() && !$findMatchingParent(node, $isTrackedInsertNode)) return null;
      return { key: node.getKey(), offset: selection.anchor.offset, length: node.getTextContentSize() };
    });
    if (!typed || typed.offset < 1) return;

    // Exactly one character was typed at the caret.
    const prev = prevEditorState.read(() => {
      const node = $getNodeByKey(typed.key);
      const selection = $getSelection();
      const caret = $isRangeSelection(selection) && selection.isCollapsed() && selection.anchor.key === typed.key ? selection.anchor.offset : null;
      return { length: $isTextNode(node) ? node.getTextContentSize() : 0, caret };
    });
    if (typed.length !== prev.length + 1) return;
    if (prev.caret !== null && prev.caret !== typed.offset - 1) return;

    // Work out the change first: an update is queued only when there is one. (Queuing an empty
    // update after every keystroke trips Lexical's guard against endless update loops.)
    const planned = editorState.read(() => {
      const node = $getNodeByKey(typed.key);
      if (!$isTextNode(node)) return null;
      const context = $textBeforeCaret(node, typed.offset);
      if (!context) return null;
      const edit = autoFormatEdit(context.before, options, getContext());
      if (!edit || edit.start < context.nodeStart) return null; // only change text in this run
      return { edit, nodeStart: context.nodeStart };
    });
    if (!planned) return;

    editor.update(() => {
      const node = $getNodeByKey(typed.key);
      if (!$isTextNode(node)) return;
      const { edit } = planned;
      const context = { nodeStart: planned.nodeStart };
      const from = edit.start - context.nodeStart;
      node.spliceText(from, edit.end - edit.start, edit.text, false);
      const caret = typed.offset + edit.text.length - (edit.end - edit.start);
      if (edit.superscript && !node.hasFormat('superscript')) {
        // Raise just the new text: [before][raised][typed character …].
        const to = from + edit.text.length;
        const parts = node.splitText(from, to);
        const raised = parts[from === 0 ? 0 : 1];
        raised.toggleFormat('superscript');
        const tail = parts[parts.indexOf(raised) + 1];
        if (tail) tail.select(caret - to, caret - to);
        else raised.selectNext(0, 0);
        return;
      }
      node.select(caret, caret);
    }, { tag: [AUTOFORMAT_TAG, HISTORY_PUSH_TAG] });
  });
}
