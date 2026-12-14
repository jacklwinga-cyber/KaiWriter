import {useContext} from 'react';
import {EditorChromeContext} from './EditorChromeContextState';
export function useEditorChrome() {
  const ctx = useContext(EditorChromeContext);
  if (!ctx) {
    throw new Error('useEditorChrome must be used within EditorChromeProvider');
  }
  return ctx;
}

/** Optional hook for components outside LexicalComposer (returns null). */
export function useEditorChromeOptional() {
  return useContext(EditorChromeContext);
}
