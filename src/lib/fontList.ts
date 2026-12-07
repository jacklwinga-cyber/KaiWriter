/**
 * Fonts offered in the font list. Word's fonts come first with a
 * metric-compatible, self-hosted stand-in (see src/fonts.ts), so a document
 * uses the real font where it is installed and lays out the same elsewhere.
 * Exports name the Word font (the first in the list).
 */
export interface FontChoice {
  label: string;
  value: string;
  /** Shown under the name. */
  note?: string;
}

import { FONT_CATALOG } from './fonts';

/** The app's font list; Word's common fonts carry a self-hosted stand-in (see src/lib/fonts.ts). */
export const FONT_CHOICES: FontChoice[] = FONT_CATALOG.map((f) => ({ label: f.label, value: f.value, ...(f.note ? { note: f.note } : {}) }));

/** Older documents saved these before the stand-ins were added. */
export const LEGACY_FONTS: Record<string, string> = {
  'Calibri, sans-serif': 'Calibri, Carlito, sans-serif',
  'Cambria, serif': 'Cambria, Caladea, serif',
  'Arial, sans-serif': 'Arial, Arimo, sans-serif',
  '"Times New Roman", Times, serif': '"Times New Roman", Tinos, serif',
  '"Courier New", Courier, monospace': '"Courier New", Cousine, monospace',
};
const LEGACY = LEGACY_FONTS;

export function fontLabel(value: string): string {
  const v = LEGACY[value] ?? value;
  const known = FONT_CHOICES.find((f) => f.value === v);
  if (known) return known.label;
  const first = value.split(',')[0]?.trim().replace(/^["']|["']$/g, '');
  return first || 'Default';
}

const RECENT_KEY = 'kaiwriter-recent-fonts';
const MAX_RECENT = 5;

export function recentFonts(): FontChoice[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as unknown;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((v): v is string => typeof v === 'string' && v.length < 200)
      .slice(0, MAX_RECENT)
      .map((value) => FONT_CHOICES.find((f) => f.value === value) ?? { label: fontLabel(value), value });
  } catch {
    return [];
  }
}

export function rememberFont(value: string): void {
  try {
    const list = [value, ...recentFonts().map((f) => f.value).filter((v) => v !== value)].slice(0, MAX_RECENT);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    // Not remembered; harmless.
  }
}

/** A CSS font-size in pixels, as the size box shows it (points are converted), or null. */
export function fontSizeInPixels(css: string | undefined | null): number | null {
  if (!css) return null;
  const n = parseFloat(css);
  if (!Number.isFinite(n) || n <= 0) return null;
  return css.trim().endsWith('pt') ? Math.round(n * 4 / 3 * 100) / 100 : n;
}

/** The size list, as on the Home tab. */
export const FONT_SIZES = ['8', '9', '10', '11', '12', '14', '16', '18', '20', '24', '28', '32', '36', '48', '72'];

/** Grow/Shrink Font: the next size in the list (1-step beyond it, 1–1638). */
export function stepFontSize(current: string, direction: 1 | -1): string {
  const n = parseFloat(current) || 16;
  const sizes = FONT_SIZES.map(Number);
  if (direction > 0) return String(sizes.find((x) => x > n) ?? Math.min(n + 1, 1638));
  return String([...sizes].reverse().find((x) => x < n) ?? Math.max(n - 1, 1));
}
