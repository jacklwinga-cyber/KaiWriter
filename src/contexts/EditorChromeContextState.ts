import {createContext} from 'react';
import type {EditorChromeContextValue} from './EditorChromeContext';
export const EditorChromeContext = createContext<EditorChromeContextValue | null>(null);
