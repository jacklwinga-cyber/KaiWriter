/** The document's styles and the style at the cursor, kept current; and the style actions. */
import { useEffect, useState } from 'react';
import { $dfs } from '@lexical/utils';
import { $getState, $setState, type LexicalEditor } from 'lexical';
import {
  buildStyleSheet,
  darkModeColor,
  deleteStyle,
  resolveStyle,
  saveStyle,
  setTheme,
  type StyleDef,
  type StyleProps,
  type StyleSheet,
  type ThemeKey,
} from '../../../lib/documentStyles';
import {
  $blockAtSelection,
  $clearDirectFormatting,
  $formattingAtSelection,
  $getSavedStyles,
  $setSavedStyles,
  $styleIdOf,
  blockStyleState,
} from './styleState';

export function useDocumentStyles(editor: LexicalEditor): { sheet: StyleSheet; currentId: string | null } {
  const [state, setState] = useState<{ sheet: StyleSheet; currentId: string | null; key: string }>(() => ({ sheet: buildStyleSheet(null), currentId: null, key: '' }));
  useEffect(() => {
    const read = () => editor.getEditorState().read(() => {
      const saved = $getSavedStyles();
      const block = $blockAtSelection();
      const currentId = block ? $styleIdOf(block) : null;
      const key = JSON.stringify(saved);
      setState((prev) => (prev.key === key && prev.currentId === currentId ? prev : { sheet: key === prev.key ? prev.sheet : buildStyleSheet(saved), currentId, key }));
    });
    read();
    return editor.registerUpdateListener(read);
  }, [editor]);
  return { sheet: state.sheet, currentId: state.currentId };
}

/** What a style shows before its own settings: its "based on" chain. */
export function inheritedProps(sheet: StyleSheet, basedOn: string | null): StyleProps {
  return basedOn ? resolveStyle(sheet, basedOn) : resolveStyle({ ...sheet, byId: new Map() }, '');
}

export function saveStyleDef(editor: LexicalEditor, def: StyleDef): void {
  editor.update(() => { $setSavedStyles(saveStyle($getSavedStyles(), def)); });
}

/** Delete a custom style; its paragraphs go back to their type's default style, as in Word. */
export function deleteStyleDef(editor: LexicalEditor, id: string): void {
  editor.update(() => {
    for (const { node } of $dfs()) {
      if ($getState(node, blockStyleState) === id) $setState(node, blockStyleState, null);
    }
    $setSavedStyles(deleteStyle($getSavedStyles(), id));
  });
}

/** Restore a built-in style to how it comes. */
export function resetStyleDef(editor: LexicalEditor, id: string): void {
  editor.update(() => { $setSavedStyles(deleteStyle($getSavedStyles(), id)); });
}

/** "Update style to match selection": the selection's formatting becomes the style's. */
export function updateStyleToMatch(editor: LexicalEditor, sheet: StyleSheet, id: string): void {
  const def = sheet.byId.get(id);
  if (!def) return;
  editor.update(() => {
    const props = $formattingAtSelection(def.props);
    $setSavedStyles(saveStyle($getSavedStyles(), { ...def, props }));
    const block = $blockAtSelection();
    if (block) $clearDirectFormatting(block);
  });
}

export function setDocumentTheme(editor: LexicalEditor, theme: ThemeKey): void {
  editor.update(() => { $setSavedStyles(setTheme($getSavedStyles(), theme)); });
}

/** A style's look for a preview on screen (dark text lightened in dark mode, as on the page). */
export function previewLook(look: StyleProps): StyleProps {
  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark-theme');
  const lighter = dark && look.color ? darkModeColor(look.color) : null;
  return lighter ? { ...look, color: lighter } : look;
}
