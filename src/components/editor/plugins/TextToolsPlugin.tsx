/** Change Case (Shift+F3), Grow/Shrink Font (Ctrl+] / Ctrl+[) and Format Painter. */
import { useEffect, useRef, useState } from 'react';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { mergeRegister } from '@lexical/utils';
import { $getSelection, $isRangeSelection, $setSelection, COMMAND_PRIORITY_HIGH, type BaseSelection, COMMAND_PRIORITY_LOW, KEY_DOWN_COMMAND, KEY_ESCAPE_COMMAND } from 'lexical';
import { $getSelectionStyleValueForProperty, $patchStyleText } from '@lexical/selection';
import { fontSizeInPixels, stepFontSize } from '../../../lib/fontList';
import { $changeCase } from '../textTools/textCase';
import {
  $copyFormat,
  $pasteFormat,
  CHANGE_CASE_COMMAND,
  FORMAT_PAINTER_COMMAND,
  getPainterState,
  setPainterState,
  type CopiedFormat,
} from '../textTools/formatPainter';
import { showEditorNotice } from '../editorNotice';
import { FontDialog, type FontSettings } from '../textTools/FontDialog';
import { $applyFontSettings, $readFontSettings, OPEN_FONT_DIALOG_COMMAND } from '../textTools/fontSettings';

// A paintbrush pointer while the painter is on.
const BRUSH_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z" fill="white"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/></svg>',
)}") 2 22, text`;

export function TextToolsPlugin({ trackChanges }: { trackChanges: boolean }) {
  const [editor] = useLexicalComposerContext();
  const copied = useRef<CopiedFormat | null>(null);
  const tracking = useRef(trackChanges);
  useEffect(() => { tracking.current = trackChanges; }, [trackChanges]);
  const [fontDialog, setFontDialog] = useState<{ initial: FontSettings; selection: BaseSelection | null; focusSize?: boolean } | null>(null);

  useEffect(() => {
    const stopPainter = () => {
      copied.current = null;
      setPainterState({ active: false, sticky: false });
      const root = editor.getRootElement();
      if (root) root.style.cursor = '';
    };

    // Paint when a selection is made with the mouse.
    const onMouseUp = () => {
      if (!copied.current) return;
      // Let the browser and Lexical settle the new selection first.
      setTimeout(() => {
        const format = copied.current;
        if (!format) return;
        editor.update(() => { $pasteFormat(format); });
        if (!getPainterState().sticky) stopPainter();
      }, 0);
    };

    let root: HTMLElement | null = null;
    const unregisterRoot = editor.registerRootListener((next, prev) => {
      prev?.removeEventListener('mouseup', onMouseUp);
      next?.addEventListener('mouseup', onMouseUp);
      root = next;
    });

    return mergeRegister(
      unregisterRoot,
      () => root?.removeEventListener('mouseup', onMouseUp),
      stopPainter,
      editor.registerCommand(CHANGE_CASE_COMMAND, (mode) => {
        if (tracking.current) {
          showEditorNotice('Change Case isn’t tracked. Turn off Track Changes to change case.');
          return true;
        }
        $changeCase(mode); // command handlers already run inside an update
        return true;
      }, COMMAND_PRIORITY_LOW),
      editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
        if (event.key === 'F3' && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
          event.preventDefault();
          return editor.dispatchCommand(CHANGE_CASE_COMMAND, 'cycle');
        }
        // Font size: Ctrl/⌘+Shift+P opens the Font dialog in its Size box, as in Word.
        if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'p') {
          event.preventDefault();
          return editor.dispatchCommand(OPEN_FONT_DIALOG_COMMAND, 'size');
        }
        // Font dialog: Ctrl/⌘+D, as in Word.
        if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'd') {
          event.preventDefault();
          return editor.dispatchCommand(OPEN_FONT_DIALOG_COMMAND, undefined);
        }
        // Grow/Shrink Font: Ctrl+] / Ctrl+[ and Ctrl+Shift+> / Ctrl+Shift+<, as in Word.
        const mod = event.ctrlKey || event.metaKey;
        const grow = mod && !event.altKey && (event.key === ']' || (event.shiftKey && (event.key === '>' || event.key === '.')));
        const shrink = mod && !event.altKey && (event.key === '[' || (event.shiftKey && (event.key === '<' || event.key === ',')));
        if (grow || shrink) {
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) return false;
          event.preventDefault();
          const current = fontSizeInPixels($getSelectionStyleValueForProperty(selection, 'font-size', '16px')) ?? 16;
          $patchStyleText(selection, { 'font-size': `${stepFontSize(String(current), grow ? 1 : -1)}px` });
          return true;
        }
        return false;
      }, COMMAND_PRIORITY_HIGH),
      editor.registerCommand(FORMAT_PAINTER_COMMAND, ({ sticky }) => {
        const state = getPainterState();
        // Clicking the button again turns a painter that is on off.
        if (state.active && !(sticky && !state.sticky)) {
          stopPainter();
          return true;
        }
        copied.current = $copyFormat();
        if (!copied.current) return true;
        setPainterState({ active: true, sticky });
        const el = editor.getRootElement();
        if (el) el.style.cursor = BRUSH_CURSOR;
        return true;
      }, COMMAND_PRIORITY_LOW),
      editor.registerCommand(OPEN_FONT_DIALOG_COMMAND, (focus) => {
        const initial = $readFontSettings();
        if (initial) setFontDialog({ initial, selection: $getSelection()?.clone() ?? null, focusSize: focus === 'size' });
        return true;
      }, COMMAND_PRIORITY_LOW),
      editor.registerCommand(KEY_ESCAPE_COMMAND, () => {
        if (!copied.current) return false;
        stopPainter();
        return true;
      }, COMMAND_PRIORITY_HIGH),
    );
  }, [editor]);

  if (!fontDialog) return null;
  return (
    <FontDialog
      initial={fontDialog.initial}
      focusSize={fontDialog.focusSize}
      onClose={() => { setFontDialog(null); editor.focus(); }}
      onApply={(settings) => {
        editor.update(() => {
          if (fontDialog.selection) $setSelection(fontDialog.selection.clone());
          $applyFontSettings(settings, fontDialog.initial);
        });
        setFontDialog(null);
        editor.focus();
      }}
    />
  );
}
