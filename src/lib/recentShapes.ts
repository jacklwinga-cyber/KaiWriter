/** Insert ▸ Shapes ▸ Recently Used: kept in this browser only. */
import { SHAPE_KINDS, type ShapeKind } from './drawings';

const KEY = 'kw-recent-shapes';
const MAX = 8;

export function recentShapes(): ShapeKind[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((s): s is ShapeKind => SHAPE_KINDS.some((k) => k.shape === s)).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function rememberShape(shape: ShapeKind): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([shape, ...recentShapes().filter((s) => s !== shape)].slice(0, MAX)));
  } catch {
    // Storage blocked: the gallery simply has no Recently Used row.
  }
}
