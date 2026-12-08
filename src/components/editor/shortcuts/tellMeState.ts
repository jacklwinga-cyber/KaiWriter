/** Tell me: its open state (shared with the ribbon's search box), actions and matching. */
import { useSyncExternalStore } from 'react';

export interface TellMeAction {
  label: string;
  /** Other words people might type for it. */
  keywords?: string;
  run: () => void;
}

// ── Open state, shared with the ribbon's search box ─────────────────────────
const listeners = new Set<() => void>();
let open = false;
export function setTellMeOpen(next: boolean): void {
  open = next;
  listeners.forEach((l) => l());
}
export function useTellMeOpen(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => open);
}

/** Matches when every word typed starts a word of the label or its keywords. */
export function matchesQuery(action: TellMeAction, query: string): boolean {
  const words = `${action.label} ${action.keywords ?? ''}`.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean);
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((q) => words.some((w) => w.startsWith(q)));
}
