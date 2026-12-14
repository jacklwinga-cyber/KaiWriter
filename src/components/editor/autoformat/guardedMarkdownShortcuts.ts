/**
 * Lexical's Markdown shortcuts, queuing an editor update only when the text
 * before the caret could match a pattern. Lexical's own listener queues one
 * after every keystroke; when they do nothing, the queue never empties and,
 * after about a hundred keystrokes, Lexical reports an endless update loop
 * (and drops queued updates, including real ones).
 */
import { registerMarkdownShortcuts, type Transformer } from '@lexical/markdown';
import { $getSelection, $isRangeSelection, $isTextNode, type LexicalEditor } from 'lexical';
import { $textBeforeCaret } from './registerAutoFormat';

/** Whether typing that ended with `before` could turn into Markdown formatting. */
export function mightTransform(before: string, transformers: Transformer[]): boolean {
  for (const t of transformers) {
    if (t.type === 'element' || t.type === 'multiline-element') {
      // As in Lexical: block shortcuts fire on the space just typed, and only
      // when the pattern ends at the caret. Testing the whole text would match
      // after every key in a paragraph that starts with a literal "# " or
      // "1. " (say, once the conversion was undone), queuing an empty update
      // per keystroke and tripping the same endless-update error.
      if (!before.endsWith(' ')) continue;
      const match = before.match(t.type === 'element' ? t.regExp : t.regExpStart);
      if (match && match[0].length === (match[0].endsWith(' ') ? before.length : before.length - 1)) return true;
    } else if (t.type === 'text-format') {
      if (before.endsWith(t.tag) && before.slice(0, -t.tag.length).includes(t.tag)) return true;
    } else if (t.type === 'text-match') {
      if (t.trigger && before.endsWith(t.trigger) && t.regExp.test(before)) return true;
    }
  }
  return false;
}

export function registerGuardedMarkdownShortcuts(editor: LexicalEditor, transformers: Transformer[]): () => void {
  const shouldRun = () => editor.getEditorState().read(() => {
    const selection = $getSelection();
    if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
    const node = selection.anchor.getNode();
    if (!$isTextNode(node)) return false;
    const context = $textBeforeCaret(node, selection.anchor.offset);
    return context ? mightTransform(context.before, transformers) : false;
  });
  // The same editor, with update() checked first.
  const guarded = Object.create(editor) as LexicalEditor;
  guarded.update = (fn, options) => { if (shouldRun()) editor.update(fn, options); };
  return registerMarkdownShortcuts(guarded, transformers);
}
