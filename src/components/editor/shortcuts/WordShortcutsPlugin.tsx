/**
 * Word's paragraph shortcuts: alignment (Ctrl+E/L/R/J), line spacing
 * (Ctrl+1/2/5), Normal (Ctrl+Shift+N) and Heading 1–3 (Ctrl+Alt+1/2/3), plus
 * Ctrl+/ for the Keyboard Shortcuts dialog and Ctrl+Shift+8 for ¶ marks. On a Mac, Cmd and Option.
 */
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_HIGH, KEY_DOWN_COMMAND, REDO_COMMAND, UNDO_COMMAND, type ElementFormatType } from 'lexical';
import { isApplePlatform } from '../../../lib/platform';
import { $setLineSpacing, $toggleAlignment } from './paragraphShortcuts';
import { APPLY_STYLE_COMMAND } from '../styles/styleState';
import { setShortcutsDialogOpen } from './shortcutsDialogState';
import { useEditorPreferencesOptional } from '../../../contexts/EditorPreferencesContext';

const ALIGN_KEYS: Record<string, ElementFormatType> = { e: 'center', l: 'left', r: 'right', j: 'justify' };
const SPACING_KEYS: Record<string, number> = { Digit1: 1, Digit2: 2, Digit5: 1.5 };
const HEADING_KEYS: Record<string, string> = { Digit1: 'Heading1', Digit2: 'Heading2', Digit3: 'Heading3' };

/** Not in the editor (which has its own undo) or in a box with its own text undo. */
function outsideTextFields(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return true;
  return !target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role=dialog]');
}

export function WordShortcutsPlugin() {
  const [editor] = useLexicalComposerContext();
  const prefs = useEditorPreferencesOptional();
  const marks = prefs?.showFormattingMarks ?? false;
  const setMarks = prefs?.setShowFormattingMarks;

  useEffect(() => {
    const apple = isApplePlatform();
    const modOf = (e: KeyboardEvent) => (apple ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey);

    // Ctrl+/ works anywhere in the editor window, not only while typing.
    const onWindowKey = (e: KeyboardEvent) => {
      if (modOf(e) && !e.altKey && (e.key === '/' || e.code === 'Slash')) {
        e.preventDefault();
        setShortcutsDialogOpen(true);
      } else if (modOf(e) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY') && !e.defaultPrevented && outsideTextFields(e.target)) {
        // After using the ribbon (focus on a button), Ctrl+Z / Ctrl+Y still undo and redo the document, as in Word.
        e.preventDefault();
        const redo = e.code === 'KeyY' || e.shiftKey;
        editor.dispatchCommand(redo ? REDO_COMMAND : UNDO_COMMAND, undefined);
      } else if (modOf(e) && e.shiftKey && !e.altKey && e.code === 'Digit8' && setMarks) {
        // Ctrl+Shift+8 (Ctrl+*): show or hide ¶ marks.
        e.preventDefault();
        setMarks(!marks);
      }
    };
    window.addEventListener('keydown', onWindowKey);

    const stop = editor.registerCommand(KEY_DOWN_COMMAND, (e: KeyboardEvent) => {
      if (!modOf(e)) return false;
      const key = e.key.toLowerCase();
      const run = (fn: () => void) => {
        e.preventDefault();
        editor.update(fn);
        return true;
      };
      if (!e.altKey && !e.shiftKey && ALIGN_KEYS[key]) return run(() => $toggleAlignment(ALIGN_KEYS[key]));
      if (!e.altKey && !e.shiftKey && SPACING_KEYS[e.code]) return run(() => $setLineSpacing(SPACING_KEYS[e.code]));
      if (e.altKey && !e.shiftKey && HEADING_KEYS[e.code]) {
        e.preventDefault();
        editor.dispatchCommand(APPLY_STYLE_COMMAND, HEADING_KEYS[e.code]);
        return true;
      }
      if (!e.altKey && e.shiftKey && key === 'n') {
        e.preventDefault();
        editor.dispatchCommand(APPLY_STYLE_COMMAND, 'Normal');
        return true;
      }
      return false;
    }, COMMAND_PRIORITY_HIGH);

    return () => { window.removeEventListener('keydown', onWindowKey); stop(); };
  }, [editor, marks, setMarks]);

  return null;
}
