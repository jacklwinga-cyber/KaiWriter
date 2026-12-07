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

export const FONT_CHOICES: FontChoice[] = [
  { label: 'Calibri', value: 'Calibri, Carlito, sans-serif', note: 'Word’s default' },
  { label: 'Cambria', value: 'Cambria, Caladea, serif' },
  { label: 'Arial', value: 'Arial, Arimo, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Tinos, serif' },
  { label: 'Courier New', value: '"Courier New", Cousine, monospace' },
  { label: 'Inter', value: 'Inter, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif', note: 'If installed' },
  { label: 'Verdana', value: 'Verdana, sans-serif', note: 'If installed' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif', note: 'If installed' },
];

/** Older documents saved these before the stand-ins were added. */
const LEGACY: Record<string, string> = {
  'Arial, sans-serif': 'Arial, Arimo, sans-serif',
  '"Times New Roman", Times, serif': '"Times New Roman", Tinos, serif',
  '"Courier New", Courier, monospace': '"Courier New", Cousine, monospace',
};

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

/** A CSS font-size as Word points (px are converted), or null. */
export function fontSizeInPoints(css: string | undefined | null): number | null {
  if (!css) return null;
  const n = parseFloat(css);
  if (!Number.isFinite(n) || n <= 0) return null;
  return css.trim().endsWith('pt') ? n : Math.round(n * 0.75 * 2) / 2;
}

/** Word's size list, in points. */
export const FONT_SIZES = ['8', '9', '10', '10.5', '11', '12', '14', '16', '18', '20', '22', '24', '26', '28', '36', '48', '72'];

/** Grow/Shrink Font: the next size in Word's list (1-point steps beyond it, 1–1638). */
export function stepFontSize(current: string, direction: 1 | -1): string {
  const n = parseFloat(current) || 12;
  const sizes = FONT_SIZES.map(Number);
  if (direction > 0) return String(sizes.find((x) => x > n) ?? Math.min(n + 1, 1638));
  return String([...sizes].reverse().find((x) => x < n) ?? Math.max(n - 1, 1));
}
