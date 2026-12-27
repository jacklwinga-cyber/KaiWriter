/** Cleans Word HTML before it is pasted (see paste/cleanPastedHtml.ts). */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_CRITICAL, PASTE_COMMAND } from 'lexical';
import { cleanWordHtml, isWordHtml } from '../paste/cleanPastedHtml';
import { makePasteEvent, syntheticPastes } from '../paste/clipboardPaste';

export function PastePlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(() => editor.registerCommand(
    PASTE_COMMAND,
    (event) => {
      if (!(event instanceof ClipboardEvent) || syntheticPastes.has(event) || !event.clipboardData) return false;
      const html = event.clipboardData.getData('text/html');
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
