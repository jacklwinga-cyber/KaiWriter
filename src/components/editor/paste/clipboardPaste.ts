/**
 * Pasting through Lexical's PASTE_COMMAND with clipboard data we choose
 * (cleaned HTML, or text only), so every paste handler still applies:
 * track changes, pictures, spreadsheet cells.
 */
import { PASTE_COMMAND, type LexicalEditor } from 'lexical';
import { mergeFormattingHtml } from './cleanPastedHtml';
import { stripClip } from './kaiClipboard';

/** Pastes we made ourselves (so cleaning doesn't run on them twice). */
export const syntheticPastes = new WeakSet<Event>();

export function makePasteEvent(data: { html?: string; text: string; lexical?: string }): ClipboardEvent | null {
  try {
    const dt = new DataTransfer();
    if (data.lexical) dt.setData('application/x-lexical-editor', data.lexical);
    if (data.html) dt.setData('text/html', data.html);
    dt.setData('text/plain', data.text);
    const event = new ClipboardEvent('paste', { clipboardData: dt, cancelable: true });
    // Some browsers drop clipboardData from the constructor.
    if (!event.clipboardData || event.clipboardData.getData('text/plain') !== data.text) return null;
    syntheticPastes.add(event);
    return event;
  } catch {
    return null;
  }
}

export type PasteMode = 'keep' | 'merge' | 'text';

/**
 * Paste from the system clipboard (ribbon Paste). Returns false if the
 * browser won't give us the clipboard (then Ctrl+V / ⌘V still works).
 */
export async function pasteFromClipboard(editor: LexicalEditor, mode: PasteMode): Promise<boolean> {
  if (!navigator.clipboard) return false;
  let html = '';
  let text = '';
  try {
    if (mode !== 'text' && 'read' in navigator.clipboard) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (!html && item.types.includes('text/html')) html = await (await item.getType('text/html')).text();
        if (!text && item.types.includes('text/plain')) text = await (await item.getType('text/plain')).text();
      }
    } else {
      text = await navigator.clipboard.readText();
    }
  } catch {
    return false;
  }
  if (!html && !text) return true; // nothing to paste
  const event = makePasteEvent({ html: mode === 'keep' ? html : mode === 'merge' && html ? mergeFormattingHtml(stripClip(html)) : undefined, text });
  if (!event) return false;
  editor.focus();
  editor.dispatchCommand(PASTE_COMMAND, event);
  return true;
}
