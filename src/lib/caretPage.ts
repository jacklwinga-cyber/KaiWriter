/** The page the cursor is on, from where it sits on screen and the page height (for "Current page"). */
import type { LexicalEditor } from 'lexical';
import { pageDimensions, type PageLayout } from './pageLayout';

export function caretPage(editor: LexicalEditor, layout: PageLayout): number {
  const root = editor.getRootElement();
  const selection = typeof window !== 'undefined' ? window.getSelection() : null;
  if (!root || !selection || !selection.rangeCount || !root.contains(selection.anchorNode)) return 1;
  const caret = selection.getRangeAt(0).getBoundingClientRect();
  const box = root.getBoundingClientRect();
  // The page is drawn zoomed: scale the page height the same way.
  const zoom = root.offsetHeight ? box.height / root.offsetHeight : 1;
  const pageHeight = (pageDimensions(layout).height / 15) * (zoom || 1);
  if (!pageHeight || !Number.isFinite(caret.top)) return 1;
  return Math.max(1, Math.floor((caret.top - box.top) / pageHeight) + 1);
}
