/** On-canvas gradient handles: where they sit and how dragging them changes the gradient. */
import type { Gradient } from './style';

export type GradPart = 'a' | 'b' | 'c' | 'r';
/** Where a gradient's handles sit, as 0–1 of the object's box. */
export function gradientHandles(p: Gradient): Array<{ part: GradPart; u: number; v: number }> {
  if (p.kind === 'linear') {
    const r = (p.angle * Math.PI) / 180, dx = Math.cos(r) / 2 / p.scale, dy = Math.sin(r) / 2 / p.scale;
    return [{ part: 'a', u: 0.5 - dx, v: 0.5 - dy }, { part: 'b', u: 0.5 + dx, v: 0.5 + dy }];
  }
  if (p.kind === 'radial') return [{ part: 'c', u: p.cx, v: p.cy }, { part: 'r', u: p.cx + 0.71 * p.scale, v: p.cy }];
  const a = ((p.angle - 90) * Math.PI) / 180;
  return [{ part: 'c', u: p.cx, v: p.cy }, { part: 'r', u: p.cx + 0.3 * Math.cos(a), v: p.cy + 0.3 * Math.sin(a) }];
}
/** A gradient after dragging one of its handles to (u, v) in the object's box. Shift snaps angles to 15°. */
export function dragGradient(p: Gradient, part: GradPart, u: number, v: number, snap = false): Gradient {
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const ang = (dx: number, dy: number) => { let a = (Math.atan2(dy, dx) * 180) / Math.PI; if (snap) a = Math.round(a / 15) * 15; return Math.round(a * 10) / 10; };
  if (p.kind === 'linear') {
    const dx = part === 'b' ? u - 0.5 : 0.5 - u, dy = part === 'b' ? v - 0.5 : 0.5 - v;
    return { ...p, angle: ang(dx, dy), scale: r3(Math.max(0.05, Math.min(10, 0.5 / Math.max(0.01, Math.hypot(dx, dy))))) };
  }
  if (part === 'c') return { ...p, cx: r3(Math.max(-1, Math.min(2, u))), cy: r3(Math.max(-1, Math.min(2, v))) };
  if (p.kind === 'radial') return { ...p, scale: r3(Math.max(0.05, Math.min(10, Math.hypot(u - p.cx, v - p.cy) / 0.71))) };
  return { ...p, angle: ang(u - p.cx, v - p.cy) + 90 };
}
