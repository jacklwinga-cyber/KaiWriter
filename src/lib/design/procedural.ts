/**
 * Procedural drawing tools for KaiStudio: stars, particles, clouds, mountain ranges, dunes,
 * stones, plants, geometric patterns, lens flares and light beams. Every generator returns
 * ordinary editable vector objects (paths, shapes and groups with gradients and effects),
 * never a flattened picture. The same seed always draws the same result.
 */
import { booleanNodes, simplifyPath, smoothThrough } from './geometry';
import { makePath, makeShape, withGroupBounds, type Box, type DesignNode, type GroupNode, type PathNode, type PathPoint, type ShapeNode } from './model';
import { newId } from '../brand/brandProfile';
import { mixHex, newEffect, type Effect, type Gradient } from './style';

type XY = { x: number; y: number };

/** A small, fast, seeded random number generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function group(name: string, children: DesignNode[], extra: Partial<GroupNode> = {}): GroupNode {
  return withGroupBounds({ id: newId(), name, type: 'group', rotation: 0, opacity: 1, x: 0, y: 0, w: 1, h: 1, children, collapsed: true, ...extra });
}
const vgrad = (stops: Array<[number, string, number?]>, angle = 90, scale = 1): Gradient => ({ kind: 'linear', angle, cx: 0.5, cy: 0.5, scale, stops: stops.map(([offset, colour, opacity]) => ({ offset, colour, opacity: opacity ?? 1 })) });
const rgrad = (stops: Array<[number, string, number?]>, cx = 0.5, cy = 0.5, scale = 1): Gradient => ({ kind: 'radial', angle: 0, cx, cy, scale, stops: stops.map(([offset, colour, opacity]) => ({ offset, colour, opacity: opacity ?? 1 })) });
const fx = (kind: Effect['kind'], patch: Partial<Effect> = {}): Effect => ({ ...newEffect(kind), ...patch });
function shape(type: ShapeNode['type'], box: Box, fill: string | null, patch: Partial<ShapeNode> = {}, name?: string): ShapeNode {
  return { ...makeShape(type, box, fill), ...(name ? { name } : {}), ...patch };
}
/** A closed smooth path through absolute points. */
function smoothPath(pts: XY[], fill: string, name: string, patch: Partial<PathNode> = {}, closed = true): PathNode {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(1, Math.max(...xs) - Math.min(...xs)), h: Math.max(1, Math.max(...ys) - Math.min(...ys)) };
  const rel = (p: XY) => ({ x: (p.x - box.x) / box.w, y: (p.y - box.y) / box.h });
  const sm = smoothThrough(pts, closed);
  const points: PathPoint[] = sm.map((p) => ({ ...rel(p), ...(p.in ? { in: rel(p.in) } : {}), ...(p.out ? { out: rel(p.out) } : {}) }));
  return { ...makePath(points, closed, box, fill, null, 0), name, ...patch };
}
/** A path with straight segments along the given points, closed down to a baseline. */
function ridgePath(pts: XY[], bottom: number, fill: string, name: string, patch: Partial<PathNode> = {}): PathNode {
  const all = [...pts, { x: pts[pts.length - 1].x, y: bottom }, { x: pts[0].x, y: bottom }];
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(1, Math.max(...xs) - Math.min(...xs)), h: Math.max(1, Math.max(...ys) - Math.min(...ys)) };
  return { ...makePath(all.map((p) => ({ x: (p.x - box.x) / box.w, y: (p.y - box.y) / box.h })), true, box, fill, null, 0), name, ...patch };
}

/* ---------- Sky ---------- */

export interface StarOptions { count?: number; colour?: string; seed?: number; glow?: boolean }
/** A star field: many small dots, some larger four-pointed sparkles with a soft glow. */
export function starField(box: Box, o: StarOptions = {}): GroupNode {
  const r = rng(o.seed ?? 7), count = Math.max(1, Math.min(2000, o.count ?? 120)), colour = o.colour ?? '#FFFFFF';
  const kids: DesignNode[] = [];
  for (let i = 0; i < count; i++) {
    const x = box.x + r() * box.w, y = box.y + r() ** 1.4 * box.h;
    if (r() < 0.07) {
      const s = 6 + r() * 10;
      kids.push(shape('star', { x: x - s / 2, y: y - s / 2, w: s, h: s }, colour, { sides: 4, innerRatio: 0.22, opacity: 0.85, ...(o.glow !== false ? { effects: [fx('outerGlow', { colour, blur: s, opacity: 0.6 })] } : {}) }, `Sparkle ${i + 1}`));
    } else {
      const s = 0.6 + r() ** 3 * 2.6;
      kids.push(shape('ellipse', { x: x - s / 2, y: y - s / 2, w: s, h: s }, colour, { opacity: Math.round((0.35 + r() * 0.65) * 100) / 100 }, `Star ${i + 1}`));
    }
  }
  return group('Stars', kids);
}

export interface ParticleOptions { count?: number; colours?: string[]; seed?: number; size?: number }
/** Floating dust or light particles, some softly blurred, drawn with the Screen blend mode. */
export function particles(box: Box, o: ParticleOptions = {}): GroupNode {
  const r = rng(o.seed ?? 11), count = Math.max(1, Math.min(2000, o.count ?? 60)), cols = o.colours?.length ? o.colours : ['#FFE4C4', '#5EEAD4', '#F9A8D4'];
  const size = o.size ?? 4;
  const kids: DesignNode[] = [];
  for (let i = 0; i < count; i++) {
    const s = size * (0.3 + r() * 1.2), x = box.x + r() * box.w, y = box.y + r() * box.h;
    const blurred = r() < 0.3;
    kids.push(shape('ellipse', { x, y, w: s, h: s }, cols[Math.floor(r() * cols.length)], { opacity: Math.round((0.25 + r() * 0.6) * 100) / 100, ...(blurred ? { effects: [fx('blur', { blur: s * 0.8 })] } : {}) }, `Particle ${i + 1}`));
  }
  return group('Particles', kids, { blend: 'screen' });
}

export interface CloudOptions { count?: number; colour?: string; seed?: number }
/** Soft clouds: each one a single smooth path made by uniting overlapping puffs. */
export function clouds(box: Box, o: CloudOptions = {}): GroupNode {
  const r = rng(o.seed ?? 3), count = Math.max(1, Math.min(60, o.count ?? 4)), colour = o.colour ?? '#FFFFFF';
  const kids: DesignNode[] = [];
  for (let i = 0; i < count; i++) {
    const w = box.w * (0.18 + r() * 0.2), h = w * (0.28 + r() * 0.12);
    const x = box.x + r() * Math.max(1, box.w - w), y = box.y + r() * Math.max(1, box.h - h);
    const puffs: DesignNode[] = [shape('ellipse', { x, y: y + h * 0.5, w, h: h * 0.5 }, colour)];
    const n = 3 + Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const pw = w * (0.28 + r() * 0.2), cx = x + w * 0.15 + (k + 0.5) * ((w * 0.7) / n), ph = pw * (0.7 + r() * 0.25);
      puffs.push(shape('ellipse', { x: cx - pw / 2, y: y + h * 0.78 - ph * (0.85 + r() * 0.3), w: pw, h: ph }, colour));
    }
    const merged = booleanNodes(puffs, 'union');
    if (!merged) continue;
    kids.push({ ...merged, name: `Cloud ${i + 1}`, fill: colour, fillPaint: vgrad([[0, colour, 0.9], [1, mixHex(colour, '#7C3AED', 0.35), 0.5]]), opacity: 0.8, effects: [fx('blur', { blur: Math.max(2, w / 60) })] });
  }
  return group('Clouds', kids);
}

/* ---------- Land ---------- */

/** Midpoint displacement: a natural ridge line across a width. */
function ridge(r: () => number, x0: number, x1: number, base: number, height: number, roughness: number, depth = 7): XY[] {
  let pts: XY[] = [{ x: x0, y: base - height * (0.3 + r() * 0.5) }, { x: x1, y: base - height * (0.3 + r() * 0.5) }];
  let amp = height * 0.6;
  for (let d = 0; d < depth; d++) {
    const next: XY[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      next.push({ x: (a.x + b.x) / 2, y: Math.max(base - height, Math.min(base, (a.y + b.y) / 2 + (r() - 0.5) * amp)) }, b);
    }
    pts = next;
    amp *= roughness;
  }
  return pts;
}

export interface MountainOptions { ranges?: number; colours?: string[]; seed?: number; roughness?: number; haze?: string }
/** Layered mountain ranges, farthest first, each a path with a gradient that fades into haze. */
export function mountains(box: Box, o: MountainOptions = {}): GroupNode {
  const r = rng(o.seed ?? 21), n = Math.max(1, Math.min(8, o.ranges ?? 3));
  const cols = o.colours?.length ? o.colours : ['#7B3FA0', '#A3245A', '#2E2A6B'];
  const haze = o.haze ?? '#F59E8B';
  const kids: DesignNode[] = [];
  for (let i = 0; i < n; i++) {
    const c = cols[Math.min(cols.length - 1, i)];
    const top = box.y + (box.h * i) / (n + 1) * 0.6;
    const pts = ridge(r, box.x, box.x + box.w, box.y + box.h, box.y + box.h - top, o.roughness ?? 0.52, 7);
    kids.push(ridgePath(pts, box.y + box.h, c, `Range ${i + 1}`, { fillPaint: vgrad([[0, mixHex(c, '#FFFFFF', 0.12)], [0.55, c], [1, mixHex(c, haze, 0.45 - i * 0.1)]]) }));
  }
  return group('Mountains', kids);
}

export interface DuneOptions { count?: number; colours?: string[]; seed?: number }
/** Rolling sand dunes: smooth wave-topped paths, back to front, lit from the horizon. */
export function dunes(box: Box, o: DuneOptions = {}): GroupNode {
  const r = rng(o.seed ?? 31), n = Math.max(1, Math.min(8, o.count ?? 3));
  const cols = o.colours?.length ? o.colours : ['#E0765A', '#B94A48', '#7A2E3A'];
  const kids: DesignNode[] = [];
  for (let i = 0; i < n; i++) {
    const c = cols[Math.min(cols.length - 1, i)];
    const top = box.y + (box.h * i) / n * 0.7;
    const steps = 6;
    const crest: XY[] = Array.from({ length: steps + 1 }, (_, k) => ({ x: box.x + (k / steps) * box.w, y: top + (r() * 0.35 + 0.05) * box.h / n }));
    const pts = [...crest, { x: box.x + box.w, y: box.y + box.h }, { x: box.x, y: box.y + box.h }];
    const sm = smoothThrough(crest, false);
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const b = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    const rel = (p: XY) => ({ x: (p.x - b.x) / b.w, y: (p.y - b.y) / b.h });
    const points: PathPoint[] = [...sm.map((p) => ({ ...rel(p), ...(p.in ? { in: rel(p.in) } : {}), ...(p.out ? { out: rel(p.out) } : {}) })), rel(pts[pts.length - 2]), rel(pts[pts.length - 1])];
    kids.push({ ...makePath(points, true, b, c, null, 0), name: `Dune ${i + 1}`, fillPaint: vgrad([[0, mixHex(c, '#FFD6A5', 0.35)], [0.4, c], [1, mixHex(c, '#1E1033', 0.35)]]) });
  }
  return group('Dunes', kids);
}

export interface StoneOptions { count?: number; colour?: string; seed?: number }
/** Scattered stones: irregular smooth outlines with a light top and a dark base. */
export function stones(box: Box, o: StoneOptions = {}): GroupNode {
  const r = rng(o.seed ?? 41), n = Math.max(1, Math.min(200, o.count ?? 6)), c = o.colour ?? '#5B3A57';
  const kids: DesignNode[] = [];
  for (let i = 0; i < n; i++) {
    const w = 10 + r() * Math.min(60, box.w / 4), h = w * (0.45 + r() * 0.3);
    const cx = box.x + r() * box.w, cy = box.y + box.h - r() * box.h * 0.8;
    const sides = 7;
    const pts = Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + r() * 0.3, rr = 0.75 + r() * 0.25;
      return { x: cx + Math.cos(a) * (w / 2) * rr, y: cy + Math.min(0.15, Math.sin(a)) * (h / 2) * rr * (Math.sin(a) < 0 ? 1.3 : 0.6) };
    });
    kids.push(smoothPath(pts, c, `Stone ${i + 1}`, { fillPaint: vgrad([[0, mixHex(c, '#FFC2A8', 0.35)], [1, mixHex(c, '#120A1F', 0.5)]]) }));
  }
  return group('Stones', kids);
}

export type PlantKind = 'cactus' | 'grass' | 'shrub';
export interface PlantOptions { kind?: PlantKind; count?: number; colour?: string; seed?: number }
/** Stylised desert plants: cacti with arms, grass tufts or round shrubs. */
export function plants(box: Box, o: PlantOptions = {}): GroupNode {
  const r = rng(o.seed ?? 51), kind = o.kind ?? 'cactus', n = Math.max(1, Math.min(120, o.count ?? (kind === 'grass' ? 8 : 3)));
  const c = o.colour ?? (kind === 'cactus' ? '#1F6F6B' : kind === 'grass' ? '#3F8F6B' : '#2D5A4A');
  const kids: DesignNode[] = [];
  for (let i = 0; i < n; i++) {
    const baseX = box.x + (n === 1 ? box.w / 2 : (i + 0.15 + r() * 0.7) * (box.w / n)), baseY = box.y + box.h;
    if (kind === 'cactus') {
      const h = box.h * (0.55 + r() * 0.45), w = Math.max(6, h * 0.16);
      const paint = vgrad([[0, mixHex(c, '#5EEAD4', 0.35)], [0.5, c], [1, mixHex(c, '#0B1E24', 0.55)]], 0);
      const arms: DesignNode[] = [];
      for (const side of [-1, 1]) {
        if (r() < 0.25) continue;
        const aw = w * 0.75, ah = h * (0.22 + r() * 0.18), ay = baseY - h * (0.3 + r() * 0.3);
        const gap = aw * (0.9 + r() * 0.6);
        const ax = side < 0 ? baseX - w / 2 - gap - aw / 2 : baseX + w / 2 + gap - aw / 2;
        const elbowX = Math.min(ax + aw / 2, baseX), elbowW = Math.abs(ax + aw / 2 - baseX);
        arms.push(shape('rect', { x: elbowX, y: ay - aw / 2, w: elbowW, h: aw }, c, { radius: aw / 2, fillPaint: paint }, side < 0 ? 'Left elbow' : 'Right elbow'));
        arms.push(shape('rect', { x: ax, y: ay - ah, w: aw, h: ah + aw / 2 }, c, { radius: aw / 2, fillPaint: paint }, side < 0 ? 'Left arm' : 'Right arm'));
      }
      kids.push(group(`Cactus ${i + 1}`, [...arms, shape('rect', { x: baseX - w / 2, y: baseY - h, w, h: h + w / 2 }, c, { radius: w / 2, fillPaint: paint }, 'Trunk')]));
    } else if (kind === 'grass') {
      const blades: DesignNode[] = [];
      const count = 5 + Math.floor(r() * 5);
      for (let k = 0; k < count; k++) {
        const h = box.h * (0.35 + r() * 0.65), lean = (r() - 0.5) * h * 0.8, w = 2 + r() * 3, x = baseX + (r() - 0.5) * 18;
        blades.push(smoothPath([{ x: x - w / 2, y: baseY }, { x: x + lean * 0.4, y: baseY - h * 0.55 }, { x: x + lean, y: baseY - h }, { x: x + lean * 0.4 + w * 0.3, y: baseY - h * 0.5 }, { x: x + w / 2, y: baseY }], mixHex(c, '#A7F3D0', r() * 0.3), `Blade ${k + 1}`));
      }
      kids.push(group(`Grass ${i + 1}`, blades));
    } else {
      const s = box.h * (0.4 + r() * 0.5);
      const puffs: DesignNode[] = Array.from({ length: 5 }, (_, k) => {
        const pw = s * (0.45 + r() * 0.25), px = baseX - s / 2 + (k / 4) * s - pw / 2;
        return shape('ellipse', { x: px, y: baseY - pw * (0.8 + (k % 2) * 0.35), w: pw, h: pw * 0.9 }, c);
      });
      const body = booleanNodes(puffs, 'union');
      if (body) kids.push({ ...simplifyPath(body, 0.6, true), name: `Shrub ${i + 1}`, fill: c, fillPaint: rgrad([[0, mixHex(c, '#86EFAC', 0.35)], [1, mixHex(c, '#0B1E24', 0.45)]], 0.4, 0.2, 1.2) });
    }
  }
  return group(kind === 'cactus' ? 'Cacti' : kind === 'grass' ? 'Grass' : 'Shrubs', kids);
}

/* ---------- Patterns and light ---------- */

export type PatternKind = 'dots' | 'triangles' | 'hexagons' | 'chevrons' | 'grid' | 'stars';
export interface PatternOptions { kind?: PatternKind; colour?: string; background?: string | null; size?: number; seed?: number }
/** A repeating geometric pattern clipped to the box. Every tile stays an editable shape. */
export function pattern(box: Box, o: PatternOptions = {}): GroupNode {
  const kind = o.kind ?? 'dots', c = o.colour ?? '#7C3AED', size = Math.max(4, o.size ?? Math.min(box.w, box.h) / 8);
  const kids: DesignNode[] = [];
  if (o.background) kids.push(shape('rect', box, o.background, {}, 'Pattern background'));
  const cols = Math.ceil(box.w / size) + 1, rows = Math.ceil(box.h / size) + 1;
  if (cols * rows > 4000) throw new Error('That pattern would need too many tiles. Make the tiles bigger.');
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = box.x + i * size + (kind === 'hexagons' && j % 2 ? size / 2 : 0), y = box.y + j * size * (kind === 'hexagons' ? 0.87 : 1);
    const t = size * 0.8;
    switch (kind) {
      case 'dots': kids.push(shape('ellipse', { x: x + size * 0.3, y: y + size * 0.3, w: size * 0.4, h: size * 0.4 }, c)); break;
      case 'stars': kids.push(shape('star', { x: x + size * 0.2, y: y + size * 0.2, w: size * 0.6, h: size * 0.6 }, c)); break;
      case 'hexagons': kids.push(shape('polygon', { x, y, w: t, h: t }, null, { stroke: c, strokeWidth: Math.max(0.5, size / 20), sides: 6 })); break;
      case 'triangles': kids.push(shape('polygon', { x: x + size * 0.1, y: y + size * 0.1, w: t, h: t }, (i + j) % 2 ? c : mixHex(c, '#FFFFFF', 0.35), { sides: 3, rotation: (i + j) % 2 ? 180 : 0 })); break;
      case 'chevrons': kids.push({ ...makePath([{ x: 0, y: 0 }, { x: 0.5, y: 1 }, { x: 1, y: 0 }], false, { x: x + size * 0.1, y: y + size * 0.3, w: t, h: size * 0.4 }, null, c, Math.max(0.5, size / 12)), name: 'Chevron' }); break;
      case 'grid': kids.push(shape('rect', { x, y, w: size, h: size }, null, { stroke: c, strokeWidth: Math.max(0.5, size / 30) })); break;
    }
  }
  // The top object clips the rest to the box.
  kids.push(shape('rect', box, '#000000', {}, 'Pattern clip'));
  return group(`${kind[0].toUpperCase()}${kind.slice(1)} pattern`, kids, { clip: 'clip' });
}

export interface FlareOptions { colour?: string; size?: number; towards?: XY }
/** A lens flare: a hot core, a wide halo, a horizontal streak and rings along a line. */
export function lensFlare(at: XY, o: FlareOptions = {}): GroupNode {
  const c = o.colour ?? '#FDBA74', s = o.size ?? 160, to = o.towards ?? { x: at.x - s * 3, y: at.y + s * 2 };
  const kids: DesignNode[] = [
    shape('ellipse', { x: at.x - s, y: at.y - s, w: s * 2, h: s * 2 }, c, { fillPaint: rgrad([[0, c, 0.55], [1, c, 0]]) }, 'Halo'),
    shape('ellipse', { x: at.x - s * 1.8, y: at.y - s * 0.05, w: s * 3.6, h: s * 0.1 }, '#FFFFFF', { fillPaint: vgrad([[0, c, 0], [0.5, '#FFFFFF', 0.9], [1, c, 0]], 0) }, 'Streak'),
    shape('ellipse', { x: at.x - s * 0.18, y: at.y - s * 0.18, w: s * 0.36, h: s * 0.36 }, '#FFFFFF', { effects: [fx('outerGlow', { colour: c, blur: s * 0.3, opacity: 0.9 })] }, 'Core'),
  ];
  [0.35, 0.6, 0.85, 1.1].forEach((k, i) => {
    const p = { x: at.x + (to.x - at.x) * k, y: at.y + (to.y - at.y) * k }, rs = s * (0.12 + (i % 2) * 0.16);
    kids.push(shape('ellipse', { x: p.x - rs, y: p.y - rs, w: rs * 2, h: rs * 2 }, i % 2 ? '#A78BFA' : '#5EEAD4', { opacity: 0.18, ...(i === 2 ? { fill: null, stroke: c, strokeWidth: 1.5 } : {}) }, `Ring ${i + 1}`));
  });
  return group('Lens flare', kids, { blend: 'screen' });
}

export interface BeamOptions { colour?: string; topWidth?: number; bottomWidth?: number; softness?: number }
/** A soft light beam from a point down to the ground, fading as it goes. */
export function lightBeam(top: XY, bottomY: number, o: BeamOptions = {}): GroupNode {
  const c = o.colour ?? '#5EEAD4', tw = o.topWidth ?? 30, bw = o.bottomWidth ?? 220;
  const box = { x: top.x - bw / 2, y: top.y, w: bw, h: Math.max(1, bottomY - top.y) };
  const k = tw / bw;
  const beam: PathNode = { ...makePath([{ x: 0.5 - k / 2, y: 0 }, { x: 0.5 + k / 2, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], true, box, c, null, 0), name: 'Beam',
    fillPaint: vgrad([[0, c, 0.75], [0.7, c, 0.25], [1, c, 0.05]]), effects: [fx('blur', { blur: o.softness ?? 8 })] };
  const core: PathNode = { ...makePath([{ x: 0.5 - k / 5, y: 0 }, { x: 0.5 + k / 5, y: 0 }, { x: 0.62, y: 1 }, { x: 0.38, y: 1 }], true, box, '#FFFFFF', null, 0), name: 'Beam core',
    fillPaint: vgrad([[0, '#FFFFFF', 0.6], [1, '#FFFFFF', 0]]), effects: [fx('blur', { blur: (o.softness ?? 8) / 2 })] };
  const pool = shape('ellipse', { x: top.x - bw * 0.65, y: bottomY - bw * 0.09, w: bw * 1.3, h: bw * 0.18 }, c, { fillPaint: rgrad([[0, c, 0.7], [1, c, 0]]) }, 'Ground glow');
  return group('Light beam', [beam, core, pool], { blend: 'screen' });
}

export const GENERATOR_LABELS = {
  stars: 'Star field', particles: 'Particles', clouds: 'Clouds', mountains: 'Mountain ranges', dunes: 'Sand dunes', stones: 'Stones',
  cactus: 'Cacti', grass: 'Grass tufts', shrub: 'Shrubs', pattern: 'Geometric pattern', flare: 'Lens flare', beam: 'Light beam',
} as const;
export type GeneratorKind = keyof typeof GENERATOR_LABELS;

/** Runs a generator into a box (artboard coordinates). */
export function generate(kind: GeneratorKind, box: Box, seed: number, colours: string[], count?: number, patternKind?: PatternKind): GroupNode {
  const c0 = colours[0];
  switch (kind) {
    case 'stars': return starField(box, { seed, count, colour: c0 });
    case 'particles': return particles(box, { seed, count, colours });
    case 'clouds': return clouds(box, { seed, count, colour: c0 });
    case 'mountains': return mountains(box, { seed, ranges: count, colours });
    case 'dunes': return dunes(box, { seed, count, colours });
    case 'stones': return stones(box, { seed, count, colour: c0 });
    case 'cactus': case 'grass': case 'shrub': return plants(box, { seed, count, colour: c0, kind });
    case 'pattern': return pattern(box, { kind: patternKind, colour: c0, background: colours[1] ?? null });
    case 'flare': return lensFlare({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, { colour: c0, size: Math.min(box.w, box.h) / 2 });
    case 'beam': return lightBeam({ x: box.x + box.w / 2, y: box.y }, box.y + box.h, { colour: c0, bottomWidth: box.w * 0.8, topWidth: box.w * 0.12 });
  }
}
