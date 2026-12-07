/** KaTeX, loaded the first time an equation is shown. */
import { useSyncExternalStore } from 'react';
import type Katex from 'katex';

type KatexModule = typeof Katex;
let loaded: KatexModule | null = null;
let loading: Promise<KatexModule> | null = null;
const listeners = new Set<() => void>();

export function loadKatex(): Promise<KatexModule> {
  loading ??= import('katex').then((m) => {
    loaded = (m as { default?: KatexModule }).default ?? (m as unknown as KatexModule);
    listeners.forEach((l) => l());
    return loaded;
  });
  return loading;
}

/** KaTeX once loaded (null until then; starts loading). */
export function useKatex(): KatexModule | null {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); void loadKatex(); return () => listeners.delete(cb); },
    () => loaded,
    () => null,
  );
}

/** HTML for an equation; mistakes show in red rather than failing. No links or HTML commands (trust is off). */
export function renderLatex(katex: KatexModule, latex: string, display: boolean): string {
  return katex.renderToString(latex, { displayMode: display, throwOnError: false, trust: false, strict: 'ignore', maxSize: 50, maxExpand: 1000, output: 'htmlAndMathml' });
}
