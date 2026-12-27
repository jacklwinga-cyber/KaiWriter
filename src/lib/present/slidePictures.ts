/** Pictures of slides and of animation layers, drawn once per slide state and size. */
import type { Artboard } from '../design/model';
import { artboardCanvas } from '../design/designExport';
import type { Layer } from './animation';

/** Pictures of slides and layers, kept while the slide object is unchanged so going back and forth never redraws. */
const pictures = new WeakMap<Artboard, Map<string, Promise<string>>>();
export function slidePicture(a: Artboard, w: number, layer?: Layer, bottom = true): Promise<string> {
  const h = Math.max(1, Math.round((w * a.h) / a.w));
  const key = `${w}x${h}${layer ? `:${layer.key}:${bottom ? 'b' : 't'}` : ''}`;
  let m = pictures.get(a);
  if (!m) { m = new Map(); pictures.set(a, m); }
  let hit = m.get(key);
  if (!hit) {
    const art = layer ? { ...a, children: layer.nodes, background: bottom ? a.background : null } : a;
    hit = artboardCanvas(art, { w, h }, layer ? !bottom : false).then((c) => c.toDataURL('image/png'));
    hit.catch(() => m!.delete(key));
    m.set(key, hit);
  }
  return hit;
}

