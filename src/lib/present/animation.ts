/**
 * Slide transitions and object animations: what they are, how they are ordered into clicks, and
 * the keyframes that play them. Pure functions; the slideshow and the editor's preview both use
 * them, so what is previewed is what plays. Animations refer to objects by id, so they follow an
 * object through editing, copying and reordering.
 */
import type { Artboard, DesignNode } from '../design/model';

export type TransitionKind = 'none' | 'fade' | 'dissolve' | 'push' | 'cover' | 'wipe' | 'zoom' | 'rise';
export const TRANSITIONS: Array<{ id: TransitionKind; label: string }> = [
  { id: 'none', label: 'No transition' }, { id: 'fade', label: 'Fade' }, { id: 'dissolve', label: 'Dissolve' },
  { id: 'push', label: 'Push' }, { id: 'cover', label: 'Slide in' }, { id: 'wipe', label: 'Wipe' },
  { id: 'zoom', label: 'Zoom' }, { id: 'rise', label: 'Rise (KaiPresent)' },
];
export const TRANSITION_MS = 550;

export type AnimEffect = 'appear' | 'fade' | 'fly' | 'zoom' | 'rise' | 'pulse' | 'spin' | 'grow' | 'move' | 'disappear' | 'fade-out' | 'fly-out';
export type AnimKind = 'entrance' | 'emphasis' | 'motion' | 'exit';
export type AnimStart = 'click' | 'with' | 'after';
export type AnimDirection = 'left' | 'right' | 'up' | 'down';
export interface Animation {
  id: string;
  /** The animated object (a top-level object on the slide). */
  nodeId: string;
  effect: AnimEffect;
  start: AnimStart;
  /** Seconds. */
  duration: number;
  delay: number;
  /** Where a fly-in comes from or a fly-out goes. */
  direction?: AnimDirection;
  /** A move's distance, in points. */
  dx?: number; dy?: number;
}
export const EFFECTS: Record<AnimEffect, { label: string; kind: AnimKind; direction?: boolean; seconds: number }> = {
  appear: { label: 'Appear', kind: 'entrance', seconds: 0.01 },
  fade: { label: 'Fade in', kind: 'entrance', seconds: 0.5 },
  fly: { label: 'Fly in', kind: 'entrance', direction: true, seconds: 0.6 },
  zoom: { label: 'Zoom in', kind: 'entrance', seconds: 0.5 },
  rise: { label: 'Rise up', kind: 'entrance', seconds: 0.6 },
  pulse: { label: 'Pulse', kind: 'emphasis', seconds: 0.6 },
  spin: { label: 'Spin', kind: 'emphasis', seconds: 1 },
  grow: { label: 'Grow', kind: 'emphasis', seconds: 0.5 },
  move: { label: 'Move along a line', kind: 'motion', seconds: 1 },
  disappear: { label: 'Disappear', kind: 'exit', seconds: 0.01 },
  'fade-out': { label: 'Fade out', kind: 'exit', seconds: 0.5 },
  'fly-out': { label: 'Fly out', kind: 'exit', direction: true, seconds: 0.6 },
};
export const EFFECT_IDS = Object.keys(EFFECTS) as AnimEffect[];
export const MAX_ANIMATIONS = 100;

const num = (v: unknown, min: number, max: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };
/** Animations read from a stored or imported file: only known effects, on objects that exist. */
export function normalizeAnimations(v: unknown, a: Artboard): Animation[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const ids = new Set(a.children.map((n) => n.id));
  const out: Animation[] = [];
  for (const x of v.slice(0, MAX_ANIMATIONS) as Array<Record<string, unknown>>) {
    if (!x || typeof x !== 'object' || typeof x.nodeId !== 'string' || !ids.has(x.nodeId)) continue;
    const effect = EFFECT_IDS.find((e) => e === x.effect);
    if (!effect) continue;
    const start: AnimStart = x.start === 'with' || x.start === 'after' ? x.start : 'click';
    const dir = (['left', 'right', 'up', 'down'] as const).find((d) => d === x.direction);
    out.push({
      id: typeof x.id === 'string' && /^[\w-]{1,64}$/.test(x.id) ? x.id : `a${out.length}-${x.nodeId}`.slice(0, 64),
      nodeId: x.nodeId, effect, start, duration: num(x.duration, 0.01, 20, EFFECTS[effect].seconds), delay: num(x.delay, 0, 60, 0),
      ...(dir ? { direction: dir } : {}),
      ...(effect === 'move' ? { dx: num(x.dx, -20000, 20000, 0), dy: num(x.dy, -20000, 20000, 0) } : {}),
    });
  }
  return out.length ? out : undefined;
}

/** One timed item within a click: when it starts and how long it runs, in milliseconds. */
export interface StepItem { anim: Animation; at: number; ms: number }
/**
 * The animations grouped as they play. Step 0 runs as the slide appears (animations set to
 * start with or after the previous one before any “on click”); each later step is one click.
 */
export function buildSteps(anims: Animation[] = []): StepItem[][] {
  const steps: StepItem[][] = [[]];
  let lastStart = 0, lastEnd = 0;
  for (const a of anims) {
    const ms = Math.round(a.duration * 1000), delay = Math.round(a.delay * 1000);
    if (a.start === 'click') { steps.push([]); lastStart = 0; lastEnd = 0; }
    const base = a.start === 'after' ? lastEnd : lastStart;
    const at = base + delay;
    steps[steps.length - 1].push({ anim: a, at, ms });
    lastStart = at; lastEnd = Math.max(lastEnd, at + ms);
  }
  return steps;
}
/** How long a step takes to finish, in milliseconds. */
export const stepLength = (s: StepItem[]) => s.reduce((m, x) => Math.max(m, x.at + x.ms), 0);

/** Where each animated object is after some steps have played: shown or not, and moved by how far (points). */
export interface ObjectState { visible: boolean; dx: number; dy: number }
export function stateAfter(anims: Animation[] = [], stepsPlayed: number): Map<string, ObjectState> {
  const state = new Map<string, ObjectState>();
  // Before anything plays, an object whose first animation is an entrance is hidden.
  for (const a of anims) if (!state.has(a.nodeId)) state.set(a.nodeId, { visible: EFFECTS[a.effect].kind !== 'entrance', dx: 0, dy: 0 });
  buildSteps(anims).slice(0, stepsPlayed).flat().sort((x, y) => x.at - y.at).forEach(({ anim }) => {
    const s = state.get(anim.nodeId)!;
    const k = EFFECTS[anim.effect].kind;
    if (k === 'entrance') s.visible = true;
    if (k === 'exit') s.visible = false;
    if (anim.effect === 'move') { s.dx += anim.dx ?? 0; s.dy += anim.dy ?? 0; }
  });
  return state;
}

/** The slide split into layers that keep the drawing order: runs of still objects, and each animated object on its own. */
export interface Layer { key: string; nodes: DesignNode[]; animated: string | null }
export function animationLayers(a: Artboard, anims: Animation[] = []): Layer[] {
  const moving = new Set(anims.map((x) => x.nodeId));
  const layers: Layer[] = [];
  for (const n of a.children) {
    const last = layers[layers.length - 1];
    if (moving.has(n.id)) layers.push({ key: `n-${n.id}`, nodes: [n], animated: n.id });
    else if (last && !last.animated) last.nodes.push(n);
    else layers.push({ key: `s-${layers.length}-${n.id}`, nodes: [n], animated: null });
  }
  return layers;
}

/** The transform that puts an object at a moved position, as a fraction of the slide. */
export const offsetTransform = (s: ObjectState | undefined, slide: { w: number; h: number }) =>
  s && (s.dx || s.dy) ? `translate(${(s.dx / slide.w) * 100}%, ${(s.dy / slide.h) * 100}%)` : 'none';

export interface Frames { keyframes: Keyframe[]; options: KeyframeAnimationOptions }
/**
 * Keyframes for one animation, for a layer the size of the whole slide. With reduced motion,
 * movement is replaced by a short fade, and emphasis by nothing, so nothing slides or spins.
 */
export function framesFor(item: StepItem, node: DesignNode, slide: { w: number; h: number }, before: ObjectState | undefined, reduced: boolean): Frames {
  const { anim } = item;
  const k = EFFECTS[anim.effect].kind;
  const base = offsetTransform(before, slide);
  const t = (extra: string) => (base === 'none' ? extra : `${base} ${extra}`);
  const ox = ((node.x + node.w / 2) / slide.w) * 100, oy = ((node.y + node.h / 2) / slide.h) * 100;
  const options: KeyframeAnimationOptions = { duration: Math.max(1, item.ms), delay: item.at, fill: 'both', easing: 'cubic-bezier(.2,.7,.2,1)' };
  if (reduced) {
    if (k === 'entrance') return { keyframes: [{ opacity: 0, transform: base }, { opacity: 1, transform: base }], options: { ...options, duration: Math.min(200, Math.max(1, item.ms)) } };
    if (k === 'exit') return { keyframes: [{ opacity: 1, transform: base }, { opacity: 0, transform: base }], options: { ...options, duration: Math.min(200, Math.max(1, item.ms)) } };
    if (anim.effect === 'move') {
      const after = offsetTransform({ visible: true, dx: (before?.dx ?? 0) + (anim.dx ?? 0), dy: (before?.dy ?? 0) + (anim.dy ?? 0) }, slide);
      return { keyframes: [{ transform: base }, { transform: after }], options: { ...options, duration: 1 } };
    }
    return { keyframes: [{ transform: base }, { transform: base }], options: { ...options, duration: 1 } };
  }
  // How far a fly-in travels: from just outside the slide edge, as a percentage of the slide.
  const off = (d: AnimDirection | undefined) => {
    switch (d ?? 'left') {
      case 'left': return `translateX(${-((node.x + node.w) / slide.w) * 100 - 2}%)`;
      case 'right': return `translateX(${((slide.w - node.x) / slide.w) * 100 + 2}%)`;
      case 'up': return `translateY(${-((node.y + node.h) / slide.h) * 100 - 2}%)`;
      default: return `translateY(${((slide.h - node.y) / slide.h) * 100 + 2}%)`;
    }
  };
  const scaleAt = (s: number) => `translate(${ox}%, ${oy}%) scale(${s}) translate(${-ox}%, ${-oy}%)`;
  const rotateAt = (r: number) => `translate(${ox}%, ${oy}%) rotate(${r}deg) translate(${-ox}%, ${-oy}%)`;
  switch (anim.effect) {
    case 'appear': return { keyframes: [{ opacity: 0, transform: base }, { opacity: 1, transform: base }], options: { ...options, easing: 'steps(1, jump-start)' } };
    case 'fade': return { keyframes: [{ opacity: 0, transform: base }, { opacity: 1, transform: base }], options };
    case 'fly': return { keyframes: [{ opacity: 1, transform: t(off(anim.direction)) }, { opacity: 1, transform: base }], options };
    case 'zoom': return { keyframes: [{ opacity: 0, transform: t(scaleAt(0.3)) }, { opacity: 1, transform: t(scaleAt(1)) }], options };
    case 'rise': return { keyframes: [{ opacity: 0, transform: t('translateY(6%)') }, { opacity: 1, transform: base }], options };
    case 'pulse': return { keyframes: [{ transform: t(scaleAt(1)) }, { transform: t(scaleAt(1.08)), offset: 0.5 }, { transform: t(scaleAt(1)) }], options };
    case 'spin': return { keyframes: [{ transform: t(rotateAt(0)) }, { transform: t(rotateAt(360)) }], options: { ...options, easing: 'ease-in-out' } };
    case 'grow': return { keyframes: [{ transform: t(scaleAt(1)) }, { transform: t(scaleAt(1.15)), offset: 0.6 }, { transform: t(scaleAt(1)) }], options };
    case 'move': {
      const after = offsetTransform({ visible: true, dx: (before?.dx ?? 0) + (anim.dx ?? 0), dy: (before?.dy ?? 0) + (anim.dy ?? 0) }, slide);
      return { keyframes: [{ transform: base }, { transform: after }], options: { ...options, easing: 'ease-in-out' } };
    }
    case 'disappear': return { keyframes: [{ opacity: 1, transform: base }, { opacity: 0, transform: base }], options: { ...options, easing: 'steps(1, jump-start)' } };
    case 'fade-out': return { keyframes: [{ opacity: 1, transform: base }, { opacity: 0, transform: base }], options };
    case 'fly-out': return { keyframes: [{ opacity: 1, transform: base }, { opacity: 1, transform: t(off(anim.direction)) }], options: { ...options, easing: 'cubic-bezier(.6,0,.8,.3)' } };
  }
}

/** Animations described for people, e.g. in the editor's list and the export report. */
export function describeAnimation(a: Animation, name: string): string {
  const e = EFFECTS[a.effect];
  const dir = e.direction && a.direction ? ` from the ${a.direction}` : '';
  const when = a.start === 'click' ? 'on click' : a.start === 'with' ? 'with the previous' : 'after the previous';
  return `${e.label}${dir}: ${name}, ${when}${a.delay ? `, ${a.delay} s delay` : ''}`;
}

/** The slide's animations whose objects are still on the slide (deleting an object leaves its animations behind until saved). */
export const liveAnimations = (anims: Animation[] | undefined, a: Artboard): Animation[] => {
  if (!anims?.length) return [];
  const ids = new Set(a.children.map((n) => n.id));
  return anims.filter((x) => ids.has(x.nodeId));
};
