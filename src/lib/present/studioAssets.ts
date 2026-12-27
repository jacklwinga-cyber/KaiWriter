/**
 * KaiStudio designs on slides: a saved KaiStudio artboard (an illustration, logo work, a vector
 * drawing) placed on a slide as one editable group. The design is copied with new ids, so the
 * KaiStudio project is never changed, and every shape, path and text stays editable.
 */
import { cloneNode, makeShape, nodeBounds, resizeNode, unionBounds, withGroupBounds, type Artboard, type Box, type Design, type GroupNode } from '../design/model';
import { newId } from '../brand/brandProfile';

/** The artboards of saved designs worth offering: those with something on them. */
export function studioArtboards(designs: Design[]): Array<{ design: Design; artboard: Artboard }> {
  return designs.flatMap((d) => d.artboards.filter((a) => a.children.length > 0).map((artboard) => ({ design: d, artboard })));
}

/**
 * An artboard's contents as one group, scaled to fit inside `fitIn` (keeping its shape) and centred
 * there. The artboard's background, if it has one, comes along as a rectangle at the back so the
 * artwork looks as it does in KaiStudio.
 */
export function artboardAsGroup(a: Artboard, name: string, fitIn: Box): GroupNode | null {
  const kids = a.children.map(cloneNode);
  if (!kids.length) return null;
  if (a.background) {
    kids.unshift({ ...makeShape('rect', { x: 0, y: 0, w: a.w, h: a.h }, a.background), name: 'Background' });
  }
  const b = a.background ? { x: 0, y: 0, w: a.w, h: a.h } : unionBounds(kids.map(nodeBounds));
  if (!b || b.w <= 0 || b.h <= 0) return null;
  const g = withGroupBounds({ id: newId(), type: 'group', name: name.slice(0, 80) || 'KaiStudio design', x: b.x, y: b.y, w: b.w, h: b.h, rotation: 0, opacity: 1, children: kids });
  const k = Math.min(fitIn.w / b.w, fitIn.h / b.h);
  const w = b.w * k, h = b.h * k;
  return resizeNode(g, { x: fitIn.x + (fitIn.w - w) / 2, y: fitIn.y + (fitIn.h - h) / 2, w, h }, true) as GroupNode;
}
