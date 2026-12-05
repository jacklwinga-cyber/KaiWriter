import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { useEffect, useRef } from 'react';
import { OPEN_FIND_COMMAND } from '../find/findCommands';

interface KeyboardShortcutsPluginProps {
  /** F7, as in Word: open Spelling & Grammar. */
  onProofread?: () => void;
  /** Alt+F7 (Option+F7): open Rewrite for the selection. */
  onRewrite?: () => void;
}

export function KeyboardShortcutsPlugin({ onProofread, onRewrite }: KeyboardShortcutsPluginProps = {}) {
  const [editor] = useLexicalComposerContext();
  const handlers = useRef({ onProofread, onRewrite });
  useEffect(() => {
    handlers.current = { onProofread, onRewrite };
  }, [onProofread, onRewrite]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F7' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
        const handler = event.altKey ? handlers.current.onRewrite : handlers.current.onProofread;
        if (handler) {
          event.preventDefault();
          handler();
        }
        return;
      }

      // F5 while typing: Go To, as in Word (elsewhere F5 still reloads).
      const inEditor = event.target instanceof Node && Boolean(editor.getRootElement()?.contains(event.target));
      if (event.key === 'F5' && inEditor && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        editor.dispatchCommand(OPEN_FIND_COMMAND, 'goto');
        return;
      }

      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;

      const key = event.key.toLowerCase();
      const plain = !event.altKey && !event.shiftKey;
      const findMode = !plain ? null : key === 'f' ? 'find' : key === 'h' ? 'replace' : key === 'g' ? 'goto' : null;
      if (findMode) {
        event.preventDefault();
        editor.dispatchCommand(OPEN_FIND_COMMAND, findMode);
      }

      if (event.key === 's' || event.key === 'S') {
        event.preventDefault();
        // Auto-save handles persistence; prevent browser save dialog
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editor]);

  return null;
}
