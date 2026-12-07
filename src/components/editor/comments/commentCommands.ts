import { createCommand, type LexicalCommand } from 'lexical';

/** Review ▸ New Comment (Ctrl+Alt+M): on the selection, or the word at the cursor. */
export const NEW_COMMENT_COMMAND: LexicalCommand<void> = createCommand('NEW_COMMENT_COMMAND');
/** Show a thread's card and select its text. */
export const FOCUS_COMMENT_COMMAND: LexicalCommand<string> = createCommand('FOCUS_COMMENT_COMMAND');

const CHANGED = 'kaiwriter:comments-changed';

/** Tell every comment view of a document to reload. */
export function notifyCommentsChanged(documentId: string): void {
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: documentId }));
}

export function onCommentsChanged(documentId: string, listener: () => void): () => void {
  const handler = (e: Event) => { if ((e as CustomEvent<string>).detail === documentId) listener(); };
  window.addEventListener(CHANGED, handler);
  return () => window.removeEventListener(CHANGED, handler);
}
