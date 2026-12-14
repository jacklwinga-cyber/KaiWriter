/** KaTeX, loaded the first time an equation is shown. */
import { useSyncExternalStore } from 'react';
import type Katex from 'katex';

type KatexModule = typeof Katex;
let loaded: KatexModule | null = null;
let loading: Promise<KatexModule> | null = null;
const listeners = new Set<() => void>();

export function loadKatex(): Promise<KatexModule> {
  loading ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => {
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

/** Draws the equations in exported HTML (print and PDF): each <span data-latex> becomes KaTeX. */
export async function renderEquationsIn(root: HTMLElement): Promise<void> {
  const spans = Array.from(root.querySelectorAll<HTMLElement>('[data-latex]'));
  if (!spans.length) return;
  const katex = await loadKatex();
  for (const el of spans) {
    const latex = el.getAttribute('data-latex') ?? '';
    const display = el.getAttribute('data-equation') === 'display';
    try {
      el.innerHTML = katex.renderToString(latex, { displayMode: display, throwOnError: false, trust: false, strict: 'ignore', maxSize: 50, maxExpand: 1000, output: 'html' });
    } catch { el.textContent = latex; }
    if (display) { el.style.display = 'block'; el.style.textAlign = 'center'; }
  }
  root.getBoundingClientRect();
  const fonts = ['KaTeX_Main', 'KaTeX_Math', 'KaTeX_Size1', 'KaTeX_Size2', 'KaTeX_Size3', 'KaTeX_Size4', 'KaTeX_AMS'];
  await Promise.all(fonts.map((f) => document.fonts?.load(`20px ${f}`).catch(() => undefined)));
  await document.fonts?.ready;
}
