/**
 * "Beyond the Crimson Horizon": an original, fully editable demonstration illustration for
 * KaiStudio. A retro-futuristic alien desert at dusk, built only from editable vector objects
 * (paths, shapes, groups, gradients and effects) in nine named layers. Nothing is a picture.
 */
import { ARTBOARD_PRESETS, makePath, makeShape, makeText, newArtboard, type Box, type Design, type DesignNode, type GroupNode, type PathNode, type ShapeNode } from './model';
import { newId } from '../brand/brandProfile';
import { newEffect, type Effect, type Gradient } from './style';
import { clouds, dunes, group, lensFlare, lightBeam, mountains, particles, plants, rng, starField, stones } from './procedural';

export const DEMO_TITLE = 'Beyond the Crimson Horizon';
export const DEMO_LAYERS = ['Sky', 'Celestial Objects', 'Mountains', 'Desert', 'Vegetation', 'Spacecraft', 'Lighting', 'Shadows', 'Foreground'] as const;

const lin = (stops: Array<[number, string, number?]>, angle = 90, scale = 1): Gradient => ({ kind: 'linear', angle, cx: 0.5, cy: 0.5, scale, stops: stops.map(([offset, colour, opacity]) => ({ offset, colour, opacity: opacity ?? 1 })) });
const rad = (stops: Array<[number, string, number?]>, cx = 0.5, cy = 0.5, scale = 1): Gradient => ({ kind: 'radial', angle: 0, cx, cy, scale, stops: stops.map(([offset, colour, opacity]) => ({ offset, colour, opacity: opacity ?? 1 })) });
const fx = (kind: Effect['kind'], patch: Partial<Effect> = {}): Effect => ({ ...newEffect(kind), ...patch });
const sh = (type: ShapeNode['type'], name: string, box: Box, fill: string | null, patch: Partial<ShapeNode> = {}): ShapeNode => ({ ...makeShape(type, box, fill), name, ...patch });
/** A path from absolute points with straight segments. */
function poly(name: string, pts: Array<[number, number]>, fill: string | null, patch: Partial<PathNode> = {}, closed = true): PathNode {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(1, Math.max(...xs) - Math.min(...xs)), h: Math.max(1, Math.max(...ys) - Math.min(...ys)) };
  return { ...makePath(pts.map(([x, y]) => ({ x: (x - box.x) / box.w, y: (y - box.y) / box.h })), closed, box, fill, null, 0), name, ...patch };
}
const layer = (name: string, children: DesignNode[]): GroupNode => group(name, children, { layer: true });

function sky(W: number, H: number): GroupNode {
  return layer('Sky', [
    sh('rect', 'Evening sky', { x: 0, y: 0, w: W, h: H }, '#1B0B3A', { fillPaint: lin([[0, '#0B0628'], [0.32, '#3B1366'], [0.58, '#8E1F5C'], [0.74, '#E0475A'], [0.86, '#FF9A6B'], [1, '#FFC98B']]) }),
    sh('ellipse', 'Horizon haze', { x: -W * 0.1, y: H * 0.42, w: W * 1.2, h: H * 0.42 }, '#FF8A65', { fillPaint: rad([[0, '#FFB07A', 0.65], [1, '#FF5E78', 0]]), blend: 'screen' }),
    { ...clouds({ x: W * 0.02, y: H * 0.3, w: W * 0.96, h: H * 0.12 }, { seed: 12, count: 4, colour: '#F49AC1' }), name: 'Dusk clouds', opacity: 0.45 },
  ]);
}

function celestial(W: number, H: number): GroupNode {
  const ringed: DesignNode[] = [
    sh('ellipse', 'Ringed planet', { x: W * 0.72, y: H * 0.08, w: W * 0.13, h: W * 0.13 }, '#6D4BC4', { fillPaint: rad([[0, '#C4B5FD'], [0.55, '#7C3AED'], [1, '#2E1065']], 0.32, 0.3, 1.1), effects: [fx('outerGlow', { colour: '#A78BFA', blur: 30, opacity: 0.55 })] }),
    sh('ellipse', 'Planet ring', { x: W * 0.665, y: H * 0.165, w: W * 0.24, h: W * 0.035 }, null, { stroke: '#F5D0FE', strokeWidth: 3, rotation: -14, strokePaint: lin([[0, '#F5D0FE', 0.1], [0.5, '#FDE68A', 0.9], [1, '#F5D0FE', 0.1]], 0), opacity: 0.85 }),
  ];
  return layer('Celestial Objects', [
    starField({ x: 0, y: 0, w: W, h: H * 0.55 }, { seed: 4, count: 260, colour: '#FFF7ED' }),
    group('Ringed planet', ringed),
    sh('ellipse', 'Small moon', { x: W * 0.16, y: H * 0.14, w: W * 0.04, h: W * 0.04 }, '#FBCFE8', { fillPaint: rad([[0, '#FFF1F2'], [1, '#F472B6']], 0.35, 0.35), effects: [fx('outerGlow', { colour: '#F9A8D4', blur: 18, opacity: 0.6 })] }),
    sh('ellipse', 'Distant sun', { x: W * 0.43, y: H * 0.47, w: W * 0.14, h: W * 0.14 }, '#FFE0A3', { fillPaint: rad([[0, '#FFFBEB'], [0.45, '#FFD08A'], [1, '#FF7A59', 0]]), blend: 'screen' }),
  ]);
}

function mountainLayer(W: number, H: number): GroupNode {
  const far = mountains({ x: 0, y: H * 0.3, w: W, h: H * 0.38 }, { seed: 77, ranges: 1, colours: ['#5B3B9E'], haze: '#FF9A8B', roughness: 0.5 });
  const mid = mountains({ x: 0, y: H * 0.38, w: W, h: H * 0.32 }, { seed: 91, ranges: 1, colours: ['#A3245A'], haze: '#FF7A6B', roughness: 0.55 });
  const near = mountains({ x: 0, y: H * 0.5, w: W, h: H * 0.22 }, { seed: 133, ranges: 1, colours: ['#26306E'], haze: '#C2416C', roughness: 0.58 });
  return layer('Mountains', [
    { ...far, name: 'Far purple range', opacity: 0.85 },
    { ...mid, name: 'Crimson range' },
    { ...near, name: 'Blue foothills' },
  ]);
}

function desert(W: number, H: number): GroupNode {
  return layer('Desert', [
    sh('rect', 'Desert floor', { x: 0, y: H * 0.68, w: W, h: H * 0.32 }, '#B4434C', { fillPaint: lin([[0, '#F08A5D'], [0.5, '#B4434C'], [1, '#4A1D3F']]) }),
    dunes({ x: 0, y: H * 0.66, w: W, h: H * 0.34 }, { seed: 8, count: 3, colours: ['#E9805E', '#C2504F', '#7E2C47'] }),
    stones({ x: W * 0.05, y: H * 0.78, w: W * 0.9, h: H * 0.16 }, { seed: 19, count: 8, colour: '#6B3460' }),
  ]);
}

function vegetation(W: number, H: number): GroupNode {
  return layer('Vegetation', [
    { ...plants({ x: W * 0.06, y: H * 0.52, w: W * 0.16, h: H * 0.3 }, { kind: 'cactus', count: 2, seed: 5 }), name: 'Left cacti' },
    { ...plants({ x: W * 0.78, y: H * 0.56, w: W * 0.14, h: H * 0.28 }, { kind: 'cactus', count: 1, seed: 9, colour: '#24636F' }), name: 'Right cactus' },
    { ...plants({ x: W * 0.25, y: H * 0.8, w: W * 0.2, h: H * 0.06 }, { kind: 'shrub', count: 2, seed: 15, colour: '#2F5D57' }), name: 'Shrubs' },
    { ...plants({ x: W * 0.6, y: H * 0.84, w: W * 0.25, h: H * 0.07 }, { kind: 'grass', count: 4, seed: 23, colour: '#3E8C7A' }), name: 'Grass tufts' },
  ]);
}

function spacecraft(W: number, H: number): { craft: GroupNode; cx: number; bottom: number } {
  const cx = W * 0.56, cy = H * 0.3, w = W * 0.22, h = w * 0.26;
  const hull = sh('ellipse', 'Hull', { x: cx - w / 2, y: cy, w, h }, '#9CA3AF', {
    fillPaint: lin([[0, '#F1F5F9'], [0.35, '#94A3B8'], [0.55, '#475569'], [0.8, '#CBD5E1'], [1, '#334155']]),
    effects: [fx('metallic', { opacity: 0.6 }), fx('dropShadow', { colour: '#120623', blur: 24, dy: 18, opacity: 0.5 })],
  });
  const rim = sh('ellipse', 'Rim light', { x: cx - w * 0.49, y: cy + h * 0.38, w: w * 0.98, h: h * 0.2 }, null, { stroke: '#5EEAD4', strokeWidth: 2.5, effects: [fx('bloom', { colour: '#2DD4BF', blur: 10 })] });
  const dome = sh('ellipse', 'Glass dome', { x: cx - w * 0.2, y: cy - h * 0.55, w: w * 0.4, h: h * 1.05 }, '#A5F3FC', {
    fillPaint: rad([[0, '#ECFEFF', 0.9], [0.6, '#67E8F9', 0.55], [1, '#0E7490', 0.7]], 0.38, 0.3), effects: [fx('glass')],
  });
  const domeShine = poly('Dome highlight', [[cx - w * 0.13, cy - h * 0.25], [cx - w * 0.05, cy - h * 0.45], [cx - w * 0.02, cy - h * 0.42], [cx - w * 0.1, cy - h * 0.15]], '#FFFFFF', { opacity: 0.7 });
  const lights: DesignNode[] = [];
  const cols = ['#2DD4BF', '#FB7185', '#A78BFA'];
  for (let i = 0; i < 7; i++) {
    const lx = cx - w * 0.38 + (i * w * 0.76) / 6, s = w * 0.035, c = cols[i % 3];
    lights.push(sh('ellipse', `Light ${i + 1}`, { x: lx - s / 2, y: cy + h * 0.5 - s / 2, w: s, h: s }, c, { effects: [fx('outerGlow', { colour: c, blur: 12, opacity: 0.95 })] }));
  }
  const fins = [
    poly('Left fin', [[cx - w * 0.42, cy + h * 0.55], [cx - w * 0.56, cy + h * 1.05], [cx - w * 0.32, cy + h * 0.8]], '#7C3AED', { fillPaint: lin([[0, '#C084FC'], [1, '#4C1D95']]) }),
    poly('Right fin', [[cx + w * 0.42, cy + h * 0.55], [cx + w * 0.56, cy + h * 1.05], [cx + w * 0.32, cy + h * 0.8]], '#7C3AED', { fillPaint: lin([[0, '#C084FC'], [1, '#4C1D95']]) }),
  ];
  const engine = sh('ellipse', 'Engine core', { x: cx - w * 0.09, y: cy + h * 0.82, w: w * 0.18, h: h * 0.3 }, '#FB923C', { fillPaint: rad([[0, '#FFF7ED'], [0.5, '#FB7185'], [1, '#9D174D']]), effects: [fx('bloom', { colour: '#FB7185', blur: 22 })] });
  const body = group('Saucer', [...fins, hull, rim, group('Running lights', lights), engine, dome, domeShine]);
  return { craft: layer('Spacecraft', [body, { ...makeText('KS-7', { x: cx + w * 0.12, y: cy + h * 0.2, w: w * 0.2, h: h * 0.3 }), name: 'Hull marking', fontSize: Math.max(8, h * 0.18), fontWeight: 700, colour: '#1E293B', opacity: 0.7 } as DesignNode]), cx, bottom: cy + h * 1.05 };
}

function lighting(W: number, H: number, beamX: number, beamTop: number): GroupNode {
  return layer('Lighting', [
    { ...lightBeam({ x: beamX, y: beamTop }, H * 0.86, { colour: '#5EEAD4', topWidth: W * 0.05, bottomWidth: W * 0.24, softness: 10 }), name: 'Tractor beam' },
    { ...lensFlare({ x: W * 0.5, y: H * 0.54 }, { colour: '#FDBA74', size: W * 0.06, towards: { x: W * 0.28, y: H * 0.8 } }), name: 'Sun flare', opacity: 0.8 },
    sh('rect', 'Ambient glow', { x: 0, y: H * 0.35, w: W, h: H * 0.45 }, '#FF7A59', { fillPaint: lin([[0, '#FF7A59', 0], [0.5, '#FF9A6B', 0.25], [1, '#FF7A59', 0]]), blend: 'soft-light' }),
    { ...particles({ x: beamX - W * 0.12, y: H * 0.4, w: W * 0.24, h: H * 0.45 }, { seed: 61, count: 40, colours: ['#99F6E4', '#F0ABFC', '#FFFFFF'], size: 5 }), name: 'Beam particles' },
  ]);
}

function shadows(W: number, H: number, beamX: number): GroupNode {
  return layer('Shadows', [
    sh('ellipse', 'Craft shadow', { x: beamX - W * 0.11, y: H * 0.835, w: W * 0.22, h: H * 0.04 }, '#1A0A26', { opacity: 0.45, effects: [fx('blur', { blur: 10 })] }),
    sh('ellipse', 'Cactus shadow', { x: W * 0.08, y: H * 0.81, w: W * 0.18, h: H * 0.03 }, '#2A0F2E', { opacity: 0.4, effects: [fx('blur', { blur: 8 })] }),
    sh('rect', 'Foreground vignette', { x: 0, y: H * 0.7, w: W, h: H * 0.3 }, '#120420', { fillPaint: lin([[0, '#120420', 0], [1, '#120420', 0.65]]), blend: 'multiply' }),
  ]);
}

function foreground(W: number, H: number): GroupNode {
  const r = rng(404);
  const rocks: DesignNode[] = [
    poly('Left boulder', [[0, H], [0, H * 0.83], [W * 0.05, H * 0.8], [W * 0.12, H * 0.86], [W * 0.17, H * 0.93], [W * 0.2, H]], '#2D1033', { fillPaint: lin([[0, '#6B2A5A'], [1, '#160818']]) }),
    poly('Right ledge', [[W * 0.82, H], [W * 0.86, H * 0.9], [W * 0.93, H * 0.86], [W, H * 0.84], [W, H]], '#2D1033', { fillPaint: lin([[0, '#5B2150'], [1, '#14061A']]) }),
  ];
  const fronds: DesignNode[] = [];
  for (let i = 0; i < 6; i++) {
    const bx = W * (0.03 + r() * 0.12), h = H * (0.12 + r() * 0.1), lean = (r() - 0.3) * W * 0.05;
    fronds.push(poly(`Frond ${i + 1}`, [[bx - 3, H * 0.9], [bx + lean, H * 0.9 - h], [bx + 3, H * 0.9]], '#0F3B3A', { fillPaint: lin([[0, '#2DD4BF', 0.8], [1, '#0B2B2E']]) }));
  }
  return layer('Foreground', [...rocks, group('Silhouette plants', fronds),
    { ...makeText(DEMO_TITLE.toUpperCase(), { x: W * 0.06, y: H * 0.05, w: W * 0.5, h: H * 0.08 }), name: 'Title', fontSize: Math.round(H * 0.045), fontWeight: 800, letterSpacing: 4, colour: '#FFE4E6', opacity: 0.9,
      fillPaint: lin([[0, '#FDE68A'], [0.5, '#FDA4AF'], [1, '#C4B5FD']], 0), effects: [fx('outerGlow', { colour: '#FB7185', blur: 14, opacity: 0.5 })] } as DesignNode]);
}

/** Builds the demonstration design. Every call makes new ids, so it never overwrites an existing project. */
export function demoCrimsonHorizon(): Design {
  const preset = ARTBOARD_PRESETS.find((p) => p.id === 'slide')!;
  const ab = newArtboard(preset, DEMO_TITLE);
  const W = ab.w, H = ab.h;
  const ship = spacecraft(W, H);
  ab.background = '#0B0628';
  ab.children = [
    sky(W, H), celestial(W, H), mountainLayer(W, H), desert(W, H), vegetation(W, H),
    lighting(W, H, ship.cx, ship.bottom - H * 0.02), ship.craft, shadows(W, H, ship.cx), foreground(W, H),
  ];
  // The Spacecraft layer sits above the beam so the beam looks as though it comes from underneath it.
  const order = ['Sky', 'Celestial Objects', 'Mountains', 'Desert', 'Vegetation', 'Lighting', 'Spacecraft', 'Shadows', 'Foreground'];
  ab.children.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  const now = Date.now();
  return { format: 'kaiwriter-design', version: 2, id: newId(), name: DEMO_TITLE, brandId: null, createdAt: now, updatedAt: now, artboards: [ab] };
}

/** Counts every object in a design, groups included. */
export function countNodes(nodes: DesignNode[]): number {
  return nodes.reduce((n, c) => n + 1 + (c.type === 'group' ? countNodes(c.children) : 0), 0);
}
