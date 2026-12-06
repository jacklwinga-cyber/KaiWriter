/**
 * Review ▸ Display for Review, as in Word:
 *  - simple: the document as it would read with every change accepted; changed lines marked in the margin
 *  - all: insertions, deletions and formatting changes shown in colour
 *  - none: as "simple", without margin marks or comment highlights
 *  - original: the document before any tracked change
 */
import { useSyncExternalStore } from 'react';

export type MarkupView = 'simple' | 'all' | 'none' | 'original';
export const MARKUP_VIEWS: Array<{ view: MarkupView; label: string }> = [
  { view: 'simple', label: 'Simple Markup' },
  { view: 'all', label: 'All Markup' },
  { view: 'none', label: 'No Markup' },
  { view: 'original', label: 'Original' },
];

const KEY = 'kaiwriter.markupView';
const listeners = new Set<() => void>();
let current: MarkupView = (() => {
  try {
    const saved = localStorage.getItem(KEY);
    return MARKUP_VIEWS.some((v) => v.view === saved) ? (saved as MarkupView) : 'all';
  } catch {
    return 'all';
  }
})();

export function getMarkupView(): MarkupView {
  return current;
}

export function setMarkupView(view: MarkupView): void {
  current = view;
  try { localStorage.setItem(KEY, view); } catch { /* the choice is kept for this session only */ }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useMarkupView(): MarkupView {
  return useSyncExternalStore(subscribe, getMarkupView, getMarkupView);
}
