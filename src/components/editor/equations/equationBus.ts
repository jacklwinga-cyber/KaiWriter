/**
 * Links the Mathematics tab to the equation being edited: the open equation
 * registers itself here, and the tab's structures and symbols go into it.
 */
import { useSyncExternalStore } from 'react';
import type { NodeKey } from 'lexical';

/** Equations just inserted, whose editor opens straight away. */
export const equationsToOpen = new Set<NodeKey>();

export interface ActiveEquation {
  key: NodeKey;
  /** Puts LaTeX at the caret ("□" marks where the caret goes). */
  insert: (latex: string) => void;
  display: boolean;
  setDisplay: (display: boolean) => void;
  calculate: () => void;
}

let active: ActiveEquation | null = null;
const listeners = new Set<() => void>();
export function setActiveEquation(next: ActiveEquation | null): void {
  active = next;
  listeners.forEach((l) => l());
}
export function clearActiveEquation(key: NodeKey): void {
  if (active?.key === key) setActiveEquation(null);
}
export function getActiveEquation(): ActiveEquation | null { return active; }
export function useActiveEquation(): ActiveEquation | null {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => active, () => null);
}
/** Clicks inside these (the Mathematics tab and its menus) keep the equation open. */
export const EQUATION_TOOL_ATTR = 'data-kw-equation-tool';
