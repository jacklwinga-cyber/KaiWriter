import {createContext} from 'react';
import type {EditorPreferencesContextValue} from './EditorPreferencesContext';
export const EditorPreferencesContext = createContext<EditorPreferencesContextValue | null>(null);
