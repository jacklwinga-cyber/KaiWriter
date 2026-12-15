/** Small preview pictures of designs, for the project browser (browser only). */
import type { Design } from '../../lib/design/model';

/** A WebP (or PNG) preview of the first artboard, about 240 px on its longer side, or null if the browser cannot draw it. */
export async function designThumbnail(d: Design, size = 240): Promise<string | null> {
  try {
    const a = d.artboards[0];
    if (!a || typeof document === 'undefined') return null;
    const k = size / Math.max(a.w, a.h);
    const { artboardCanvas } = await import('../../lib/design/designExport');
    const c = await artboardCanvas(a, { w: Math.max(1, Math.round(a.w * k)), h: Math.max(1, Math.round(a.h * k)) });
    let url = c.toDataURL('image/webp', 0.8);
    if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/png');
    return url.length < 300_000 ? url : null;
  } catch {
    return null;
  }
}
