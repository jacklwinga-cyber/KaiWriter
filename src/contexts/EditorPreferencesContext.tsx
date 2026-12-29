import { useCallback, useMemo, useState } from 'react';
import {
  clampZoom,
  getLocaleById,
  loadEditorPreferences,
  saveEditorPreferences,
  type EditorPreferences,
  type EditorViewMode,
} from '../lib/editorPreferences';

export interface EditorPreferencesContextValue extends EditorPreferences {
  localeLabel: string;
  languageToolCode: string;
  setLocaleId: (id: string) => void;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setViewMode: (mode: EditorViewMode) => void;
  setDetectLanguageAutomatically: (value: boolean) => void;
  setDisableSpellCheck: (value: boolean) => void;
}

import {EditorPreferencesContext} from './EditorPreferencesContextState';

export function EditorPreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<EditorPreferences>(() => loadEditorPreferences());

  // Each change starts from the latest preferences, so several changes made together (the
  // Language window's OK sets the language and two options) all stick. Building each one from
  // the preferences of the last render made the last change undo the earlier ones.
  const update = useCallback((change: (current: EditorPreferences) => EditorPreferences) => {
    setPrefs((current) => {
      const next = change(current);
      saveEditorPreferences(next);
      return next;
    });
  }, []);

  const setLocaleId = useCallback((localeId: string) => {
    update((p) => ({ ...p, localeId, localeChosen: true }));
  }, [update]);

  const setZoom = useCallback((zoom: number) => {
    update((p) => ({ ...p, zoom: clampZoom(zoom) }));
  }, [update]);

  const zoomIn = useCallback(() => {
    update((p) => ({ ...p, zoom: clampZoom(p.zoom + 5) }));
  }, [update]);

  const zoomOut = useCallback(() => {
    update((p) => ({ ...p, zoom: clampZoom(p.zoom - 5) }));
  }, [update]);

  const resetZoom = useCallback(() => {
    update((p) => ({ ...p, zoom: 100 }));
  }, [update]);

  const setViewMode = useCallback((viewMode: EditorViewMode) => {
    update((p) => ({ ...p, viewMode }));
  }, [update]);

  const setDetectLanguageAutomatically = useCallback((detectLanguageAutomatically: boolean) => {
    update((p) => ({ ...p, detectLanguageAutomatically }));
  }, [update]);

  const setDisableSpellCheck = useCallback((disableSpellCheck: boolean) => {
    update((p) => ({ ...p, disableSpellCheck }));
  }, [update]);

  const locale = getLocaleById(prefs.localeId);

  const value = useMemo(
    () => ({
      ...prefs,
      localeLabel: locale.label,
      languageToolCode: locale.languageTool,
      setLocaleId,
      setZoom,
      zoomIn,
      zoomOut,
      resetZoom,
      setViewMode,
      setDetectLanguageAutomatically,
      setDisableSpellCheck,
    }),
    [
      prefs,
      locale.label,
      locale.languageTool,
      setLocaleId,
      setZoom,
      zoomIn,
      zoomOut,
      resetZoom,
      setViewMode,
      setDetectLanguageAutomatically,
      setDisableSpellCheck,
    ],
  );

  return (
    <EditorPreferencesContext.Provider value={value}>
      {children}
    </EditorPreferencesContext.Provider>
  );
}

