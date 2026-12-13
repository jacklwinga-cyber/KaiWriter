/**
 * Word's paragraph shortcuts: alignment (Ctrl+E/L/R/J), line spacing
 * (Ctrl+1/2/5), Normal (Ctrl+Shift+N) and Heading 1–3 (Ctrl+Alt+1/2/3), plus
 * Ctrl+/ for the Keyboard Shortcuts dialog. (Ctrl+Shift+8 for ¶ marks lives with the page view.) On a Mac, Cmd and Option.
 */
import { openWordCount } from '../review/wordCountEvents';
import { useEffect } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $createParagraphNode, $getSelection, $insertNodes, $isElementNode, $isRangeSelection, COMMAND_PRIORITY_EDITOR, COMMAND_PRIORITY_HIGH, KEY_DOWN_COMMAND, REDO_COMMAND, UNDO_COMMAND, type ElementFormatType } from 'lexical';
import { $setBlocksType } from '@lexical/selection';
import { $createHeadingNode, $createQuoteNode } from '@lexical/rich-text';
import { isApplePlatform } from '../../../lib/platform';
import { $setLineSpacing, $toggleAlignment } from './paragraphShortcuts';
import { APPLY_STYLE_COMMAND } from '../styles/styleState';
import { setShortcutsDialogOpen } from './shortcutsDialogState';
import { $createPageBreakNode } from '../nodes/PageBreakNode';
import { paragraphTarget, setParagraphFormat } from '../../../lib/paragraphStyleState';
import { OPEN_FIND_COMMAND } from '../find/findCommands';
import { $cellFromNode, $splitTable } from '../table/tableActions';
import { currentTrackingInfo } from '../trackChanges';
import { showEditorNotice } from '../editorNotice';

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
      if (!e.altKey && !e.shiftKey && e.key === 'Enter') return run(() => { if (editor.isEditable()) $insertNodes([$createPageBreakNode(), $createParagraphNode()]); });
      // Ctrl+Shift+Enter: column break, as in Word (the text after the cursor starts the next column);
      // in a table it splits the table above the cursor's row, also as in Word.
      if (!e.altKey && e.shiftKey && e.key === 'Enter') return run(() => {
        const selection = $getSelection();
        if (!editor.isEditable() || !$isRangeSelection(selection)) return;
        if ($cellFromNode(selection.anchor.getNode())) {
          if (currentTrackingInfo()) { showEditorNotice('Tables can’t be split while Track Changes is on. Turn it off on the Review tab first.'); return; }
          const result = $splitTable();
          if (result === 'first-row') showEditorNotice('Put the cursor in the row that should start the second table (not the first row).');
          else if (result === 'merged') showEditorNotice('A merged cell spans this row. Split those cells first, then split the table.');
          return;
        }
        selection.insertParagraph();
        const after = $getSelection();
        const block = $isRangeSelection(after) ? paragraphTarget(after.anchor.getNode()) : null;
        if (block && $isElementNode(block)) setParagraphFormat(block, { columnBreak: true });
      });
      if (!e.altKey && !e.shiftKey && key === 'h') { e.preventDefault(); editor.dispatchCommand(OPEN_FIND_COMMAND, 'replace'); return true; }
      if (!e.altKey && !e.shiftKey && key === 'g') { e.preventDefault(); editor.dispatchCommand(OPEN_FIND_COMMAND, 'goto'); return true; }
      if (!e.altKey && !e.shiftKey && ALIGN_KEYS[key]) return run(() => $toggleAlignment(ALIGN_KEYS[key]));
      if (!e.altKey && !e.shiftKey && SPACING_KEYS[e.code]) return run(() => $setLineSpacing(SPACING_KEYS[e.code]));
      if (e.altKey && !e.shiftKey && HEADING_KEYS[e.code]) {
        e.preventDefault();
        editor.dispatchCommand(APPLY_STYLE_COMMAND, HEADING_KEYS[e.code]);
        return true;
      }
      if (!e.altKey && e.shiftKey && key === 'g') { e.preventDefault(); openWordCount(); return true; }
      if (!e.altKey && e.shiftKey && key === 'n') {
        e.preventDefault();
        editor.dispatchCommand(APPLY_STYLE_COMMAND, 'Normal');
        return true;
      }
      return false;
    }, COMMAND_PRIORITY_HIGH);

    const styles = editor.registerCommand(APPLY_STYLE_COMMAND, (name) => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || !editor.isEditable()) return false;
      const heading = /^Heading([1-6])$/.exec(name)?.[1];
      $setBlocksType(selection, () => (heading ? $createHeadingNode(`h${heading}` as 'h1') : name === 'Title' ? $createHeadingNode('h1') : name === 'Quote' ? $createQuoteNode() : $createParagraphNode()));
      return true;
    }, COMMAND_PRIORITY_EDITOR);

    return () => { window.removeEventListener('keydown', onWindowKey); stop(); styles(); };
  }, [editor]);

  return null;
}
