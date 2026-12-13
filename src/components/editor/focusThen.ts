import type { LexicalEditor } from 'lexical';

/**
 * Focuses the editor, then runs `fn` once. Lexical can call a focus callback more than once
 * (in this app it ran twice), which inserted every equation from the Mathematics tab twice.
 */
export function focusThen(editor: LexicalEditor, fn: () => void): void {
  let done = false;
  editor.focus(() => {
    if (done) return;
    done = true;
    fn();
  });
}
