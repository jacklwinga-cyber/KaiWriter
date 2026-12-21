/**
 * Word-style cropping maths: a crop frame over the picture, held as fractions
 * of the picture (so page zoom and display size never change what is kept).
 */
import type { ImageRotation } from './ImageNode';

/** Edges of the part to keep, as fractions of the picture: 0 ≤ left < right ≤ 1, 0 ≤ top < bottom ≤ 1. */
export interface CropFrame { left: number; top: number; right: number; bottom: number }
export type CropHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'move';

export const FULL_FRAME: CropFrame = { left: 0, top: 0, right: 1, bottom: 1 };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Moves an edge, corner or the whole frame by (dx, dy) fractions of the picture.
 * `min` keeps at least that fraction of the picture in each direction.
 */
export function dragFrame(start: CropFrame, handle: CropHandle, dx: number, dy: number, min = 0.05): CropFrame {
  if (handle === 'move') {
    const w = start.right - start.left, h = start.bottom - start.top;
    const left = clamp(start.left + dx, 0, 1 - w), top = clamp(start.top + dy, 0, 1 - h);
    return { left, top, right: left + w, bottom: top + h };
  }
  const next = { ...start };
  if (handle.includes('w')) next.left = clamp(start.left + dx, 0, start.right - min);
  if (handle.includes('e')) next.right = clamp(start.right + dx, start.left + min, 1);
  if (handle.includes('n')) next.top = clamp(start.top + dy, 0, start.bottom - min);
  if (handle.includes('s')) next.bottom = clamp(start.bottom + dy, start.top + min, 1);
  return next;
}

/**
 * Turns a pointer movement on screen into a movement over the picture itself,
 * undoing the picture's rotation and flips (CSS: rotate(r) then scale(±1, ±1)).
 */
export function screenToPicture(dx: number, dy: number, rotation: ImageRotation, flipH: boolean, flipV: boolean): [number, number] {
  const rad = (-rotation * Math.PI) / 180;
  const cos = Math.round(Math.cos(rad)), sin = Math.round(Math.sin(rad));
  let x = cos * dx - sin * dy;
  let y = sin * dx + cos * dy;
  if (flipH) x = -x;
  if (flipV) y = -y;
  return [x, y];
}

export function isFullFrame(f: CropFrame): boolean {
  return f.left <= 0.001 && f.top <= 0.001 && f.right >= 0.999 && f.bottom >= 0.999;
}

/** The pixels to keep from a picture of the given natural size. */
export function framePixels(f: CropFrame, naturalWidth: number, naturalHeight: number): { x: number; y: number; width: number; height: number } {
  const x = Math.round(f.left * naturalWidth), y = Math.round(f.top * naturalHeight);
  return {
    x, y,
    width: Math.max(1, Math.round(f.right * naturalWidth) - x),
    height: Math.max(1, Math.round(f.bottom * naturalHeight) - y),
  };
}

/** Crops a picture. Photos stay JPEG (small); pictures that may be transparent stay PNG. */
export async function cropPicture(img: HTMLImageElement, frame: CropFrame): Promise<string> {
  if (!img.complete) await img.decode();
  const px = framePixels(frame, img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = px.width;
  canvas.height = px.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not crop the picture.');
  ctx.drawImage(img, px.x, px.y, px.width, px.height, 0, 0, px.width, px.height);
  return /^data:image\/jpe?g/i.test(img.src) ? canvas.toDataURL('image/jpeg', 0.9) : canvas.toDataURL('image/png');
}
