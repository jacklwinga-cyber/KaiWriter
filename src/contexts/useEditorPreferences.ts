import {useContext} from 'react';
import {EditorPreferencesContext} from './EditorPreferencesContextState';
export function useEditorPreferences() {
  const ctx = useContext(EditorPreferencesContext);
  if (!ctx) throw new Error('useEditorPreferences must be used within EditorPreferencesProvider');
  return ctx;
}

export function useEditorPreferencesOptional() {
  return useContext(EditorPreferencesContext);
}
