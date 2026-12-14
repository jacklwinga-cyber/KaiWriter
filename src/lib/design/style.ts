/**
 * KaiStudio appearance: gradients, blend modes, stroke styles and non-destructive effects.
 * Everything here is stored on the node and turned into SVG <defs> at draw time, so it
 * stays editable in the project file.
 */

export type BlendMode =
  | 'normal' | 'multiply' | 'screen' | 'overlay' | 'darken' | 'lighten' | 'color-dodge' | 'color-burn'
  | 'hard-light' | 'soft-light' | 'difference' | 'exclusion' | 'hue' | 'saturation' | 'color' | 'luminosity';
export const BLEND_MODES: Array<[BlendMode, string]> = [
  ['normal', 'Normal'], ['multiply', 'Multiply'], ['screen', 'Screen'], ['overlay', 'Overlay'], ['darken', 'Darken'], ['lighten', 'Lighten'],
  ['color-dodge', 'Colour dodge'], ['color-burn', 'Colour burn'], ['hard-light', 'Hard light'], ['soft-light', 'Soft light'],
  ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Colour'], ['luminosity', 'Luminosity'],
];

export interface GradientStop { offset: number; colour: string; opacity: number }
export interface Gradient {
  kind: 'linear' | 'radial' | 'conic';
  stops: GradientStop[];
  /** Degrees; 0 runs left to right, 90 top to bottom. Linear and conic only. */
  angle: number;
  /** Centre of a radial or conic gradient, as 0–1 of the object's box. */
  cx: number;
  cy: number;
  /** Size: 1 fills the box (radial radius reaches the corners at about 0.71). */
  scale: number;
}
/** Editable multi-point colour blending (an alternative to mesh gradients): soft colour spots over a base colour. */
export interface ColourField { kind: 'field'; base: string; points: Array<{ x: number; y: number; colour: string; radius: number }> }
export type Paint = Gradient | ColourField;

export type StrokeCap = 'butt' | 'round' | 'square';
export type StrokeJoin = 'miter' | 'round' | 'bevel';
export type StrokeAlign = 'center' | 'inside' | 'outside';

export type EffectKind =
  | 'dropShadow' | 'innerShadow' | 'outerGlow' | 'innerGlow' | 'blur' | 'bloom'
  | 'bevel' | 'extrude' | 'reflection' | 'metallic' | 'glass' | 'ambient';
export interface Effect {
  kind: EffectKind;
  on: boolean;
  colour: string;
  opacity: number;
  /** Softness in points. */
  blur: number;
  /** Offset in points (shadows, extrude depth uses dx/dy). */
  dx: number;
  dy: number;
  /** Size / strength in points or 0–1, depending on the effect. */
  spread: number;
}
export const EFFECT_LABELS: Record<EffectKind, string> = {
  dropShadow: 'Drop shadow', innerShadow: 'Inner shadow', outerGlow: 'Outer glow', innerGlow: 'Inner glow', blur: 'Gaussian blur', bloom: 'Bloom / neon',
  bevel: 'Bevel', extrude: '3D extrude', reflection: 'Reflection', metallic: 'Metallic', glass: 'Glass', ambient: 'Ambient light',
};
export function newEffect(kind: EffectKind): Effect {
  const d: Effect = { kind, on: true, colour: '#000000', opacity: 0.35, blur: 8, dx: 0, dy: 6, spread: 0 };
  switch (kind) {
    case 'innerShadow': return { ...d, opacity: 0.45, blur: 6, dy: 4 };
    case 'outerGlow': return { ...d, colour: '#5EEAD4', opacity: 0.8, blur: 12, dy: 0 };
    case 'innerGlow': return { ...d, colour: '#FFFFFF', opacity: 0.7, blur: 8, dy: 0 };
    case 'blur': return { ...d, blur: 4, dy: 0, opacity: 1 };
    case 'bloom': return { ...d, colour: '#F472B6', opacity: 0.9, blur: 18, dy: 0, spread: 2 };
    case 'bevel': return { ...d, colour: '#FFFFFF', opacity: 0.6, blur: 3, dx: -2, dy: -2, spread: 4 };
    case 'extrude': return { ...d, colour: '#1E1B4B', opacity: 1, blur: 0, dx: 6, dy: 6, spread: 12 };
    case 'reflection': return { ...d, colour: '#FFFFFF', opacity: 0.35, blur: 2, dy: 4, spread: 0.5 };
    case 'metallic': return { ...d, colour: '#FFFFFF', opacity: 0.7, blur: 2, dy: 0, spread: 0.6 };
    case 'glass': return { ...d, colour: '#FFFFFF', opacity: 0.35, blur: 6, dy: 0, spread: 0.5 };
    case 'ambient': return { ...d, colour: '#FDE68A', opacity: 0.35, blur: 40, dy: 0, spread: 0.6 };
    default: return d;
  }
}

export type LabelColour = 'none' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'grey';
export const LABEL_HEX: Record<LabelColour, string> = { none: 'transparent', red: '#EF4444', orange: '#F97316', yellow: '#EAB308', green: '#22C55E', blue: '#3B82F6', violet: '#8B5CF6', grey: '#9CA3AF' };

/* ---------- Checking stored values ---------- */

const num = (v: unknown, min: number, max: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const hexOr = (v: unknown, d: string) => (isHex(v) ? v.toUpperCase() : d);

export function normalizePaint(v: unknown): Paint | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const p = v as Record<string, unknown>;
  if (p.kind === 'field') {
    const points = (Array.isArray(p.points) ? p.points.slice(0, 24) : []).map((q: Record<string, unknown>) => ({
      x: num(q?.x, -1, 2, 0.5), y: num(q?.y, -1, 2, 0.5), colour: hexOr(q?.colour, '#FFFFFF'), radius: num(q?.radius, 0.02, 3, 0.5),
    }));
    return { kind: 'field', base: hexOr(p.base, '#000000'), points };
  }
  if (p.kind !== 'linear' && p.kind !== 'radial' && p.kind !== 'conic') return undefined;
  const stops = (Array.isArray(p.stops) ? p.stops.slice(0, 32) : []).map((s: Record<string, unknown>) => ({
    offset: num(s?.offset, 0, 1, 0), colour: hexOr(s?.colour, '#000000'), opacity: num(s?.opacity, 0, 1, 1),
  })).sort((a, b) => a.offset - b.offset);
  if (stops.length < 2) return undefined;
  return { kind: p.kind, stops, angle: num(p.angle, -360, 360, 0), cx: num(p.cx, -2, 3, 0.5), cy: num(p.cy, -2, 3, 0.5), scale: num(p.scale, 0.05, 10, 1) };
}
export function normalizeEffects(v: unknown): Effect[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const kinds = Object.keys(EFFECT_LABELS) as EffectKind[];
  const out = v.slice(0, 16).map((e: Record<string, unknown>) => {
    const kind = kinds.find((k) => k === e?.kind);
    if (!kind) return null;
    return { kind, on: e.on !== false, colour: hexOr(e.colour, '#000000'), opacity: num(e.opacity, 0, 1, 0.35), blur: num(e.blur, 0, 400, 8), dx: num(e.dx, -1000, 1000, 0), dy: num(e.dy, -1000, 1000, 0), spread: num(e.spread, -100, 400, 0) } as Effect;
  }).filter((e): e is Effect => Boolean(e));
  return out.length ? out : undefined;
}

/* ---------- SVG ---------- */

const n2 = (n: number) => String(Math.round(n * 1000) / 1000);
const stopsSvg = (stops: GradientStop[]) => stops.map((s) => `<stop offset="${n2(s.offset)}" stop-color="${s.colour}"${s.opacity < 1 ? ` stop-opacity="${n2(s.opacity)}"` : ''}/>`).join('');

/** Samples a gradient's colour at t (0–1), for conic fallback and colour fields. */
export function sampleStops(stops: GradientStop[], t: number): { colour: string; opacity: number } {
  if (t <= stops[0].offset) return stops[0];
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1], b = stops[i];
    if (t <= b.offset) {
      const k = b.offset === a.offset ? 0 : (t - a.offset) / (b.offset - a.offset);
      return { colour: mixHex(a.colour, b.colour, k), opacity: a.opacity + (b.opacity - a.opacity) * k };
    }
  }
  return stops[stops.length - 1];
}
export function mixHex(a: string, b: string, k: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

/**
 * Paint server for a node's box. Returns the <defs> markup and the fill value to use.
 * Conic gradients and colour fields are drawn as a pattern of wedges / soft spots so they
 * render the same in every SVG viewer.
 */
export function paintDefs(id: string, p: Paint, box: { x: number; y: number; w: number; h: number }): { defs: string; ref: string } {
  const ref = `url(#${id})`;
  if (p.kind === 'linear') {
    const r = (p.angle * Math.PI) / 180, dx = Math.cos(r) / 2 / p.scale, dy = Math.sin(r) / 2 / p.scale;
    return { ref, defs: `<linearGradient id="${id}" x1="${n2(0.5 - dx)}" y1="${n2(0.5 - dy)}" x2="${n2(0.5 + dx)}" y2="${n2(0.5 + dy)}">${stopsSvg(p.stops)}</linearGradient>` };
  }
  if (p.kind === 'radial') {
    return { ref, defs: `<radialGradient id="${id}" cx="${n2(p.cx)}" cy="${n2(p.cy)}" r="${n2(0.71 * p.scale)}">${stopsSvg(p.stops)}</radialGradient>` };
  }
  const { x, y, w, h } = box;
  if (p.kind === 'conic') {
    const cx = x + p.cx * w, cy = y + p.cy * h, R = Math.hypot(w, h) * 1.5;
    const steps = 72;
    let wedges = '';
    for (let i = 0; i < steps; i++) {
      const a0 = ((p.angle - 90) * Math.PI) / 180 + (i / steps) * 2 * Math.PI, a1 = a0 + (2 * Math.PI) / steps + 0.01;
      const c = sampleStops(p.stops, (i + 0.5) / steps);
      wedges += `<path d="M${n2(cx)} ${n2(cy)}L${n2(cx + R * Math.cos(a0))} ${n2(cy + R * Math.sin(a0))}L${n2(cx + R * Math.cos(a1))} ${n2(cy + R * Math.sin(a1))}Z" fill="${c.colour}"${c.opacity < 1 ? ` fill-opacity="${n2(c.opacity)}"` : ''}/>`;
    }
    return { ref, defs: `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"><g transform="translate(${n2(-x)} ${n2(-y)})">${wedges}</g></pattern>` };
  }
  // Colour field: soft radial spots over a base colour.
  const f = p as ColourField;
  const spots = f.points.map((q, i) => {
    const gid = `${id}-s${i}`;
    return { grad: `<radialGradient id="${gid}"><stop offset="0" stop-color="${q.colour}"/><stop offset="1" stop-color="${q.colour}" stop-opacity="0"/></radialGradient>`,
      shape: `<ellipse cx="${n2(x + q.x * w)}" cy="${n2(y + q.y * h)}" rx="${n2(q.radius * w)}" ry="${n2(q.radius * h)}" fill="url(#${gid})"/>` };
  });
  return { ref, defs: `${spots.map((s) => s.grad).join('')}<pattern id="${id}" patternUnits="userSpaceOnUse" x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}"><g transform="translate(${n2(-x)} ${n2(-y)})"><rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="${f.base}"/>${spots.map((s) => s.shape).join('')}</g></pattern>` };
}

/**
 * Filter for the effects that SVG filters draw (shadows, glows, blur, bloom, bevel, metallic,
 * glass, ambient light). Extrude and reflection are drawn as extra copies by the renderer.
 * `lite` drops the costly blurs for low-powered devices.
 */
export function filterDefs(id: string, effects: Effect[], lite = false): string | null {
  const on = effects.filter((e) => e.on && e.kind !== 'extrude' && e.kind !== 'reflection');
  if (!on.length) return null;
  const parts: string[] = [];
  const under: string[] = [];
  const over: string[] = [];
  let src = 'SourceGraphic';
  const b = (v: number) => n2(lite ? Math.min(v, 2) : v);
  on.forEach((e, i) => {
    const k = `e${i}`;
    switch (e.kind) {
      case 'blur':
        parts.push(`<feGaussianBlur in="${src}" stdDeviation="${b(e.blur / 2)}" result="${k}"/>`); src = k; break;
      case 'dropShadow':
        parts.push(
          `<feMorphology in="SourceAlpha" operator="dilate" radius="${n2(Math.max(0, e.spread))}" result="${k}m"/>`
          + `<feGaussianBlur in="${k}m" stdDeviation="${b(e.blur / 2)}" result="${k}x"/>`
          + `<feOffset in="${k}x" dx="${n2(e.dx)}" dy="${n2(e.dy)}" result="${k}o"/>`
          + `<feFlood flood-color="${e.colour}" flood-opacity="${n2(e.opacity)}"/><feComposite operator="in" in2="${k}o" result="${k}"/>`,
        );
        under.push(k); break;
      case 'outerGlow': case 'bloom': case 'ambient': {
        const spread = e.kind === 'ambient' ? 0 : e.spread;
        parts.push(`<feMorphology in="SourceAlpha" operator="dilate" radius="${n2(Math.max(0, spread))}" result="${k}m"/><feGaussianBlur in="${k}m" stdDeviation="${b(e.blur / 2)}" result="${k}b"/><feFlood flood-color="${e.colour}" flood-opacity="${n2(e.opacity)}"/><feComposite operator="in" in2="${k}b" result="${k}"/>`);
        if (e.kind === 'bloom') { parts.push(`<feGaussianBlur in="${k}" stdDeviation="${b(e.blur)}" result="${k}w"/>`); under.push(`${k}w`); }
        under.push(k); break;
      }
      case 'innerShadow': case 'innerGlow': {
        const off = e.kind === 'innerShadow' ? `<feOffset dx="${n2(e.dx)}" dy="${n2(e.dy)}" result="${k}o"/>` : `<feOffset dx="0" dy="0" result="${k}o"/>`;
        parts.push(`<feComponentTransfer in="SourceAlpha" result="${k}i"><feFuncA type="table" tableValues="1 0"/></feComponentTransfer><feGaussianBlur in="${k}i" stdDeviation="${b(e.blur / 2)}"/>${off}<feFlood flood-color="${e.colour}" flood-opacity="${n2(e.opacity)}"/><feComposite operator="in" in2="${k}o"/><feComposite operator="in" in2="SourceAlpha" result="${k}"/>`);
        over.push(k); break;
      }
      case 'bevel': case 'metallic': case 'glass': {
        const specular = e.kind === 'glass' ? 0.6 : e.kind === 'metallic' ? 1.4 : 1;
        parts.push(`<feGaussianBlur in="SourceAlpha" stdDeviation="${b(Math.max(1, e.blur))}" result="${k}h"/><feSpecularLighting in="${k}h" surfaceScale="${n2(Math.max(1, e.spread || 3))}" specularConstant="${specular}" specularExponent="${e.kind === 'metallic' ? 25 : 18}" lighting-color="${e.colour}" result="${k}l"><feDistantLight azimuth="${n2(225 + (e.dx || 0))}" elevation="${n2(45 + (e.dy || 0))}"/></feSpecularLighting><feComposite in="${k}l" in2="SourceAlpha" operator="in"/><feComponentTransfer result="${k}"><feFuncA type="linear" slope="${n2(e.opacity)}"/></feComponentTransfer>`);
        over.push(k); break;
      }
    }
  });
  const merge = `<feMerge>${under.map((r) => `<feMergeNode in="${r}"/>`).join('')}<feMergeNode in="${src}"/>${over.map((r) => `<feMergeNode in="${r}"/>`).join('')}</feMerge>`;
  return `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB">${parts.join('')}${merge}</filter>`;
}

/** Whether a node's look needs more than flat colour (for PDF export and preflight). */
export function needsRaster(n: { effects?: Effect[]; fillPaint?: Paint; strokePaint?: Paint; blend?: BlendMode }): boolean {
  return Boolean(n.effects?.some((e) => e.on) || (n.fillPaint && n.fillPaint.kind !== 'linear' && n.fillPaint.kind !== 'radial') || n.strokePaint || (n.blend && n.blend !== 'normal'));
}
