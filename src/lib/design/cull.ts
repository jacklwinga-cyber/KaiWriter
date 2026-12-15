/**
 * Viewport culling for very large designs: objects wholly outside the visible part of the
 * canvas are not drawn. The visible box is widened and snapped to a coarse grid, so panning a
 * little does not redraw anything; only designs with many objects are culled at all.
 */
import { nodeBounds, type Box, type DesignNode } from './model';

export const CULL_MIN_OBJECTS = 1500;
/** Extra room round the visible box, in points, for shadows and glows that reach past an object's box. */
const MARGIN = 80;

export function countObjects(nodes: DesignNode[]): number {
  let n = 0;
  const walk = (list: DesignNode[]) => { for (const c of list) { n++; if (c.type === 'group') walk(c.children); } };
  walk(nodes);
  return n;
}

/** The canvas area worth drawing, in world points, or null when the whole design should be drawn. */
export function cullBox(view: { x: number; y: number; zoom: number }, size: { w: number; h: number }): Box {
  const w = size.w / view.zoom, h = size.h / view.zoom;
  const step = Math.max(w, h) / 2;
  const x0 = Math.floor((-view.x / view.zoom - w / 2 - MARGIN) / step) * step;
  const y0 = Math.floor((-view.y / view.zoom - h / 2 - MARGIN) / step) * step;
  const x1 = Math.ceil((-view.x / view.zoom + w * 1.5 + MARGIN) / step) * step;
  const y1 = Math.ceil((-view.y / view.zoom + h * 1.5 + MARGIN) / step) * step;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Whether node n (in an artboard at ox, oy) touches the box. */
export function nodeVisible(n: DesignNode, vis: Box, ox: number, oy: number): boolean {
  const b = nodeBounds(n);
  return b.x + ox <= vis.x + vis.w && b.x + ox + b.w >= vis.x && b.y + oy <= vis.y + vis.h && b.y + oy + b.h >= vis.y;
}
