/**
 * Typing a long line must not trip Lexical's "update listeners are endlessly
 * enqueueing more updates" guard. Lexical's Markdown listener queues an
 * update after each keystroke; an empty one leaves the cascade count
 * standing, and after ~100 keys Lexical reports a loop and drops the queue.
 */
import { describe, expect, it } from 'vitest';
import { $createParagraphNode, $createTextNode, $getRoot, $getSelection, $isRangeSelection, createEditor } from 'lexical';
import { BOLD_STAR, HEADING, ORDERED_LIST, QUOTE, UNORDERED_LIST } from '@lexical/markdown';
import { EDITOR_NODES } from '../nodes/editorNodes';
import { registerGuardedMarkdownShortcuts } from '../autoformat/guardedMarkdownShortcuts';

const TRANSFORMERS = [HEADING, UNORDERED_LIST, ORDERED_LIST, QUOTE, BOLD_STAR];
const LINE = 'First paragraph of the body text, which goes on for a while so that a drop cap has lines to sit beside. More words here to wrap onto a third line of text in the page.';

function typeInto(startText: string, typed: string) {
  const errors: Error[] = [];
  const editor = createEditor({ nodes: EDITOR_NODES, onError: (e) => { errors.push(e); } });
  editor.setRootElement(document.createElement('div'));
  editor.update(() => {
    const text = $createTextNode(startText);
    $getRoot().clear().append($createParagraphNode().append(text));
    text.select(startText.length, startText.length);
  }, { discrete: true });
  const unregister = registerGuardedMarkdownShortcuts(editor, TRANSFORMERS);
  let peak = 0;
  for (const ch of typed) {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) selection.insertText(ch);
    }, { discrete: true });
    peak = Math.max(peak, (editor as unknown as { _cascadeCount: number })._cascadeCount);
  }
  unregister();
  const text = editor.getEditorState().read(() => $getRoot().getTextContent());
  return { errors, peak, text };
}

describe('Markdown shortcuts while typing a long line', () => {
  it('queue no empty updates in an ordinary paragraph', () => {
    const { errors, peak, text } = typeInto('', LINE);
    expect(errors).toEqual([]);
    expect(peak).toBeLessThan(5);
    expect(text).toBe(LINE);
  });

  it('queue no empty updates in a paragraph that starts with literal "# " or "1. "', () => {
    for (const start of ['# ', '1. ', '- ', '> ']) {
      const { errors, peak, text } = typeInto(start, LINE);
      expect(errors).toEqual([]);
      expect(peak).toBeLessThan(5);
      expect(text).toBe(start + LINE);
    }
  });
});
