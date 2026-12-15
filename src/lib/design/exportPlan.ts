/**
 * KaiStudio export planning: which artboards, objects or layers become which files, at what
 * size, and batch resizing of artboards. Drawing the files is done by designExport.
 */
import { moveNode, nodeBounds, resizeNode, unionBounds, type Artboard, type Design, type DesignNode } from './model';
import { effectBox } from './designExport';

export type ExportFormat = 'pdf' | 'png' | 'jpeg' | 'webp' | 'svg' | 'svg-animated';
export type ExportScope = 'current' | 'all' | 'selection' | 'each' | 'layers';
export const FORMAT_LABELS: Record<ExportFormat, string> = {
  pdf: 'PDF (vector)', png: 'PNG', jpeg: 'JPEG', webp: 'WebP', svg: 'SVG (vector)', 'svg-animated': 'Animated SVG (layers fade in)',
};
export const FORMAT_EXT: Record<ExportFormat, string> = { pdf: 'pdf', png: 'png', jpeg: 'jpg', webp: 'webp', svg: 'svg', 'svg-animated': 'svg' };

/** An artboard holding only the given objects, cropped to them and their effects (with a small margin). */
export function objectArtboard(a: Artboard, nodes: DesignNode[], name: string, margin = 2): Artboard | null {
  const box = unionBounds(nodes.map(effectBox));
  if (!box) return null;
  const x = box.x - margin, y = box.y - margin;
  return { ...a, id: `${a.id}-export`, name, x: 0, y: 0, w: box.w + 2 * margin, h: box.h + 2 * margin, background: null, bleed: 0, safe: 0, guides: undefined,
    children: nodes.map((n) => moveNode(n, -x, -y)) };
}

export interface ExportTarget { artboard: Artboard; name: string; isObject: boolean }
/** The artboards to draw for a scope. Selections and layers become cropped, transparent artboards. */
export function exportTargets(design: Design, current: Artboard, scope: ExportScope, selected: DesignNode[]): ExportTarget[] {
  const base = design.name || 'Design';
  switch (scope) {
    case 'all': return design.artboards.map((a) => ({ artboard: a, name: design.artboards.length > 1 ? `${base} - ${a.name}` : base, isObject: false }));
    case 'selection': {
      const a = objectArtboard(current, selected, selected.length === 1 ? selected[0].name : `${base} selection`);
      return a ? [{ artboard: a, name: `${base} - ${a.name}`, isObject: true }] : [];
    }
    case 'each': return selected.flatMap((n) => { const a = objectArtboard(current, [n], n.name); return a ? [{ artboard: a, name: `${base} - ${n.name}`, isObject: true }] : []; });
    case 'layers': return current.children.filter((n) => !n.hidden).flatMap((n) => { const a = objectArtboard(current, [n], n.name); return a ? [{ artboard: a, name: `${base} - ${n.name}`, isObject: true }] : []; });
    default: return [{ artboard: current, name: base, isObject: false }];
  }
}

/** Pixel size for an artboard: a scale of its own size, or a set width (height follows). */
export function pixelSize(a: Artboard, scale: number, width?: number): { w: number; h: number } {
  if (width && width > 0) {
    const w = Math.round(Math.min(20000, width));
    return { w, h: Math.max(1, Math.round((w * a.h) / a.w)) };
  }
  const k = a.unit === 'px' ? scale / 0.75 : (scale * 96) / 72;
  return { w: Math.max(1, Math.round(a.w * k)), h: Math.max(1, Math.round(a.h * k)) };
}

/** Unique file names inside a batch (a ZIP), adding (2), (3)… when names repeat. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = n.toLowerCase(), c = (seen.get(k) ?? 0) + 1;
    seen.set(k, c);
    return c === 1 ? n : n.replace(/(\.[^.]+)$/, ` (${c})$1`);
  });
}

/**
 * Batch resize: gives artboards a new size. 'scale' scales the artwork to fit, centred and keeping
 * its proportions; 'canvas' keeps the artwork as it is and only changes the page.
 */
export function resizeArtboards(d: Design, ids: string[], w: number, h: number, mode: 'scale' | 'canvas'): Design {
  const W = Math.max(1, Math.min(20000, w)), H = Math.max(1, Math.min(20000, h));
  return { ...d, artboards: d.artboards.map((a) => {
    if (!ids.includes(a.id)) return a;
    if (mode === 'canvas') return { ...a, w: W, h: H };
    const k = Math.min(W / a.w, H / a.h), ox = (W - a.w * k) / 2, oy = (H - a.h * k) / 2;
    const children = a.children.map((n) => {
      const b = n.type === 'group' ? nodeBounds(n) : n;
      return resizeNode(n, { x: ox + b.x * k, y: oy + b.y * k, w: b.w * k, h: b.h * k }, true);
    });
    return { ...a, w: W, h: H, guides: a.guides?.map((g) => ({ ...g, at: g.axis === 'x' ? ox + g.at * k : oy + g.at * k })), children };
  }) };
}
