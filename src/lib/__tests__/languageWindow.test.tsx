/**
 * Found by the KaiAcademy British English tutorial (Phase 15.5): choosing a language in the
 * Language window and pressing OK left the old language in place, because OK saves three
 * settings and each was built from the same old preferences.
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { EditorPreferencesProvider } from '../../contexts/EditorPreferencesContext';
import { LanguageModal } from '../../components/ui/LanguageModal';
import { loadEditorPreferences } from '../editorPreferences';

beforeEach(() => localStorage.clear());

describe('Language window', () => {
  it('OK keeps the chosen language and both options', () => {
    localStorage.setItem('kaiwriter-editor-preferences', JSON.stringify({ localeId: 'en-US', localeChosen: true, zoom: 120, viewMode: 'print', detectLanguageAutomatically: true, disableSpellCheck: false }));
    render(<EditorPreferencesProvider><LanguageModal isOpen onClose={() => {}} /></EditorPreferencesProvider>);
    fireEvent.click(screen.getByRole('option', { name: 'English (United Kingdom)' }));
    fireEvent.click(screen.getByLabelText('Detect language automatically'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(loadEditorPreferences()).toMatchObject({ localeId: 'en-GB', localeChosen: true, detectLanguageAutomatically: false, disableSpellCheck: false, zoom: 120 });
  });
  it('says it sets the language for every document', () => {
    render(<EditorPreferencesProvider><LanguageModal isOpen onClose={() => {}} /></EditorPreferencesProvider>);
    expect(screen.getByRole('dialog', { name: 'Language' }).textContent).toMatch(/Check spelling and grammar in:.*applies to all your documents/s);
  });
});
