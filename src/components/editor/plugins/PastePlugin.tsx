/** Cleans Word HTML before it is pasted (see paste/cleanPastedHtml.ts). */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_CRITICAL, PASTE_COMMAND } from 'lexical';
import { cleanWordHtml, isWordHtml } from '../paste/cleanPastedHtml';
import { makePasteEvent, syntheticPastes } from '../paste/clipboardPaste';
import { embedClip, extractClip, stripClip } from '../paste/kaiClipboard';

export function PastePlugin() {
  const [editor] = useLexicalComposerContext();
  // After Lexical fills the clipboard on copy or cut, carry its exact copy in the HTML too.
  useEffect(() => {
    const carry = (event: ClipboardEvent) => {
      const root = editor.getRootElement();
      const data = event.clipboardData;
      if (!root || !data || !(event.target instanceof Node) || !root.contains(event.target)) return;
      const lexical = data.getData('application/x-lexical-editor');
      const html = data.getData('text/html');
      if (lexical && html && !html.includes('data-kw-clip')) data.setData('text/html', embedClip(html, lexical));
    };
    window.addEventListener('copy', carry);
    window.addEventListener('cut', carry);
    return () => {
      window.removeEventListener('copy', carry);
      window.removeEventListener('cut', carry);
    };
  }, [editor]);
  useEffect(() => editor.registerCommand(
    PASTE_COMMAND,
    (event) => {
      if (!(event instanceof ClipboardEvent) || !event.clipboardData) return false;
      const html = event.clipboardData.getData('text/html');
      // Pasted from KaiWriter through the ribbon or right-click Paste: use the exact copy.
      // (The paste made here carries it as Lexical data, so it is not handled twice.)
      const carried = event.clipboardData.getData('application/x-lexical-editor') ? null : extractClip(html);
      if (carried) {
        const exact = makePasteEvent({ lexical: carried, html: stripClip(html), text: event.clipboardData.getData('text/plain') });
        if (exact) {
          event.preventDefault();
          editor.dispatchCommand(PASTE_COMMAND, exact);
          return true;
        }
      }
      if (syntheticPastes.has(event)) return false;
      if (!html || !isWordHtml(html)) return false;
      const cleaned = makePasteEvent({ html: cleanWordHtml(html), text: event.clipboardData.getData('text/plain') });
      if (!cleaned) return false; // can't rebuild the paste here: let Lexical paste it as it is
      event.preventDefault();
      editor.dispatchCommand(PASTE_COMMAND, cleaned);
      return true;
    },
    COMMAND_PRIORITY_CRITICAL,
  ), [editor]);
  return null;
}
