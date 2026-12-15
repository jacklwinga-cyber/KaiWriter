/** Whether the Thesaurus pane is open, and which word it should look up when it opens. */
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
let state: { open: boolean; request: number } = { open: false, request: 0 };

/** Open the pane on the selected word (Review ▸ Thesaurus, Shift+F7, Tell Me). */
export function openThesaurus(): void { state = { open: true, request: state.request + 1 }; listeners.forEach((l) => l()); }
export function closeThesaurus(): void { state = { ...state, open: false }; listeners.forEach((l) => l()); }
export function useThesaurusPane(): { open: boolean; request: number } {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);
}
