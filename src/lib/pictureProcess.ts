/**
 * Browser side of picture clean-up: Auto Crop on a picture in the document,
 * and turning a camera shot into a photo or a scanned page ready to insert.
 */
import { cleanScan, findPaper, trimBorders, type Pixels } from './documentScan';
import { framePixels, isFullFrame, type CropFrame } from '../components/editor/nodes/imageCrop';
import { MAX_PHOTO_EDGE } from './imageImport';

type Source = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement | ImageBitmap;

const sizeOf = (s: Source) =>
  s instanceof HTMLVideoElement ? { width: s.videoWidth, height: s.videoHeight }
    : s instanceof HTMLImageElement ? { width: s.naturalWidth, height: s.naturalHeight }
      : { width: s.width, height: s.height };

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser could not edit the picture.');
  return ctx;
}

/** A small copy of the picture's pixels, enough to find borders or the page. */
function sample(source: Source, frame: CropFrame = { left: 0, top: 0, right: 1, bottom: 1 }, edge = 640): Pixels {
  const { width, height } = sizeOf(source);
  const px = framePixels(frame, width, height);
  const scale = Math.min(1, edge / Math.max(px.width, px.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(px.width * scale));
  canvas.height = Math.max(1, Math.round(px.height * scale));
  const ctx = context(canvas);
  ctx.drawImage(source, px.x, px.y, px.width, px.height, 0, 0, canvas.width, canvas.height);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { data: data.data, width: data.width, height: data.height };
}

/** Draws part of the picture at up to `maxEdge` px on its longer side. */
function drawFrame(source: Source, frame: CropFrame, maxEdge = MAX_PHOTO_EDGE): HTMLCanvasElement {
  const { width, height } = sizeOf(source);
  const px = framePixels(frame, width, height);
  const scale = Math.min(1, maxEdge / Math.max(px.width, px.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(px.width * scale));
  canvas.height = Math.max(1, Math.round(px.height * scale));
  const ctx = context(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, px.x, px.y, px.width, px.height, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export interface ProcessedPicture { src: string; width: number; height: number }

const out = (canvas: HTMLCanvasElement, png = false): ProcessedPicture => ({
  src: png ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88),
  width: canvas.width,
  height: canvas.height,
});

/** Word's Auto Crop: trims plain margins. Null when there is nothing to trim. */
export async function autoCrop(img: HTMLImageElement): Promise<ProcessedPicture | null> {
  if (!img.complete) await img.decode();
  const frame = trimBorders(sample(img));
  if (isFullFrame(frame)) return null;
  const png = !/^data:image\/jpe?g/i.test(img.src);
  return out(drawFrame(img, frame, Math.max(img.naturalWidth, img.naturalHeight)), png);
}

/** Finds the page in a camera shot (null = keep the whole shot). */
export function detectPage(source: Source): CropFrame | null {
  return findPaper(sample(source, undefined, 480));
}

/** Freezes a camera frame (or any picture) as a canvas, so it can be previewed and processed. */
export function snapshot(source: Source): HTMLCanvasElement {
  return drawFrame(source, { left: 0, top: 0, right: 1, bottom: 1 });
}

/**
 * Makes the picture to insert: a photo as taken, or a scanned page cut to the
 * sheet and cleaned up (white paper, dark writing).
 */
export function finishShot(shot: HTMLCanvasElement, options: { scan: boolean; page?: CropFrame | null; clean?: boolean; colour?: boolean }): ProcessedPicture {
  if (!options.scan) return out(shot);
  const canvas = drawFrame(shot, options.page ?? { left: 0, top: 0, right: 1, bottom: 1 });
  if (options.clean !== false) {
    const ctx = context(canvas);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    cleanScan({ data: data.data, width: data.width, height: data.height }, Boolean(options.colour));
    ctx.putImageData(data, 0, 0);
  }
  return out(canvas);
}
