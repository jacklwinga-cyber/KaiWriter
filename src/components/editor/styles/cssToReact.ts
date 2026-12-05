import type { CSSProperties } from 'react';

/** "a: b; c: d" → React style object. */
export function cssToReact(css: string): CSSProperties {
  const out: Record<string, string> = {};
  for (const part of css.split(';')) {
    const i = part.indexOf(':');
    if (i < 0) continue;
    const key = part.slice(0, i).trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    out[key] = part.slice(i + 1).trim();
  }
  return out as CSSProperties;
}
