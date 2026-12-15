/**
 * Colour tools for KaiStudio: conversions, harmonies, document palettes and contrast checks.
 * Pure functions (no DOM), so they can be tested and reused by other KaiHub apps.
 */
import { contrastRatio, hexToRgb, rgbToHex } from '../brand/brandProfile';
import { hexToHsl, hslToHex } from '../brand/creative';
import { walk, type Design, type DesignNode } from './model';
import type { Paint } from './style';

export { contrastRatio, hexToRgb, rgbToHex, hexToHsl, hslToHex };

/** HSV (hue 0–360, saturation and value 0–100), used by the colour square. */
export function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return [r2(((h * 60) + 360) % 360), r2(max ? (d / max) * 100 : 0), r2(max * 100)];
}
export function hsvToHex(h: number, s: number, v: number): string {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(100, s)) / 100; v = Math.max(0, Math.min(100, v)) / 100;
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return rgbToHex([f(5) * 255, f(3) * 255, f(1) * 255]);
}

export type HarmonyKind = 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic';
export const HARMONY_LABELS: Record<HarmonyKind, string> = { complementary: 'Complementary', analogous: 'Analogous', triadic: 'Triadic', split: 'Split complementary', tetradic: 'Tetradic' };
/** Colours that go with a base colour, by turning its hue round the colour wheel. */
export function harmony(hex: string, kind: HarmonyKind): string[] {
  const [h, s, l] = hexToHsl(hex);
  const turns: Record<HarmonyKind, number[]> = { complementary: [180], analogous: [-30, 30], triadic: [120, 240], split: [150, 210], tetradic: [90, 180, 270] };
  return [hex.toUpperCase(), ...turns[kind].map((t) => hslToHex(h + t, s, l))];
}

/** The colours a design already uses, most used first (fills, strokes, gradient stops, text, backgrounds). */
export function documentColours(d: Design, limit = 24): string[] {
  const count = new Map<string, number>();
  const add = (c: string | null | undefined, k = 1) => { if (c && /^#[0-9a-f]{6}$/i.test(c)) { const u = c.toUpperCase(); count.set(u, (count.get(u) ?? 0) + k); } };
  const paint = (p?: Paint) => { if (!p) return; if (p.kind === 'field') { add(p.base); p.points.forEach((q) => add(q.colour)); } else p.stops.forEach((s) => add(s.colour)); };
  for (const a of d.artboards) {
    add(a.background);
    walk(a.children, (n: DesignNode) => {
      if (n.type === 'text') { add(n.colour, 2); paint(n.fillPaint); }
      else if (n.type !== 'group' && n.type !== 'image') { add(n.fill, 2); add(n.stroke); paint(n.fillPaint); paint(n.strokePaint); }
      n.effects?.forEach((e) => add(e.colour));
    });
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([c]) => c);
}

/** WCAG rating of a contrast ratio for normal text. */
export function contrastRating(ratio: number): 'AAA' | 'AA' | 'AA large' | 'Fail' {
  return ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA large' : 'Fail';
}

/** A CSS gradient for previews of a paint (stop bars, swatches). */
export function paintCss(p: Paint): string {
  if (p.kind === 'field') return `radial-gradient(circle at 30% 30%, ${p.points[0]?.colour ?? p.base}, ${p.base})`;
  const stops = [...p.stops].sort((a, b) => a.offset - b.offset).map((s) => `${rgba(s.colour, s.opacity)} ${Math.round(s.offset * 100)}%`).join(', ');
  if (p.kind === 'linear') return `linear-gradient(${p.angle + 90}deg, ${stops})`;
  if (p.kind === 'radial') return `radial-gradient(circle at ${p.cx * 100}% ${p.cy * 100}%, ${stops})`;
  return `conic-gradient(from ${p.angle}deg at ${p.cx * 100}% ${p.cy * 100}%, ${stops})`;
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return a >= 1 ? hex : `rgba(${r},${g},${b},${Math.round(a * 100) / 100})`;
}

/** A sensible first gradient of a kind, starting from a colour. */
export function defaultPaint(kind: 'linear' | 'radial' | 'conic' | 'field', from: string): Paint {
  const [h, s, l] = hexToHsl(from);
  const to = hslToHex(h + 40, Math.min(100, s + 10), Math.max(15, l - 25));
  if (kind === 'field') return { kind: 'field', base: from, points: [{ x: 0.25, y: 0.3, colour: to, radius: 0.6 }, { x: 0.8, y: 0.75, colour: hslToHex(h - 60, s, Math.min(85, l + 20)), radius: 0.5 }] };
  return { kind, stops: [{ offset: 0, colour: from, opacity: 1 }, { offset: 1, colour: to, opacity: 1 }], angle: kind === 'linear' ? 90 : 0, cx: 0.5, cy: 0.5, scale: 1 };
}
