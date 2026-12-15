/** Reads a picture's pixels in the browser and turns pixels back into a PNG data URL. */
import type { Pixels } from '../../lib/design/trace';

export async function imagePixels(src: string, maxSide = 1600): Promise<Pixels> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * k)), height = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = width; c.height = height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser can’t read the picture’s pixels.');
  ctx.drawImage(img, 0, 0, width, height);
  const d = ctx.getImageData(0, 0, width, height);
  return { width, height, data: d.data };
}
export function pixelsToPng(p: Pixels): string {
  const c = document.createElement('canvas');
  c.width = p.width; c.height = p.height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('This browser can’t make the picture.');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return c.toDataURL('image/png');
}
