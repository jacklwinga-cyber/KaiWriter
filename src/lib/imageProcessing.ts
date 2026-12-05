/**
 * Prepares an image file for insertion into a document.
 *
 * Images are stored inside the document, so a full-size phone photo (4–12 MB)
 * would be copied into every save, version snapshot and sync upload. Large
 * images are scaled down and re-encoded first; small ones are kept as they are.
 * Re-encoding also drops EXIF metadata such as GPS location.
 */

/** Longest edge, in pixels, kept for inserted images (about A4 width at 240 dpi). */
export const MAX_IMAGE_EDGE = 2000;
/** Files at or under this size and edge length are inserted unchanged. */
export const KEEP_ORIGINAL_BYTES = 1.5 * 1024 * 1024;
/** Larger files are refused before decoding. */
export const MAX_IMAGE_FILE_BYTES = 25 * 1024 * 1024;
const JPEG_QUALITY = 0.85;

export class ImageInsertError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageInsertError';
  }
}

export interface PreparedImage {
  src: string;
  width: number;
  height: number;
  altText: string;
}

/** Size that fits within `maxEdge` while keeping the aspect ratio (never enlarges). */
export function fitWithin(width: number, height: number, maxEdge = MAX_IMAGE_EDGE): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Whether a file looks like an image the editor should try to insert. */
export function isImageFile(file: { type: string; name: string }): boolean {
  return file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|heif)$/i.test(file.name);
}

/** A readable name for alt text: "IMG_0042.jpg" → "IMG_0042". */
export function altTextFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim() || 'Image';
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new ImageInsertError('Could not read the image file. Please try another.'));
    reader.onload = () => (typeof reader.result === 'string'
      ? resolve(reader.result)
      : reject(new ImageInsertError('Could not read the image file. Please try another.')));
    reader.readAsDataURL(file);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('decode failed'));
    img.src = url;
  });
}

/** True if any sampled pixel is not fully opaque. */
function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const data = ctx.getImageData(0, 0, width, height).data;
  const step = Math.max(4, Math.floor(data.length / 4 / 40_000) * 4); // sample up to ~40k pixels
  for (let i = 3; i < data.length; i += step) if (data[i] < 255) return true;
  return false;
}

/**
 * Decode, check and (if large) downscale an image file.
 * Throws ImageInsertError with a message suitable for the user.
 */
export async function prepareImageFile(file: File): Promise<PreparedImage> {
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new ImageInsertError(
      `Image too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum is ${MAX_IMAGE_FILE_BYTES / 1024 / 1024} MB.`,
    );
  }
  const altText = altTextFromFileName(file.name);
  const objectUrl = URL.createObjectURL(file);
  let img: HTMLImageElement;
  try {
    img = await loadImage(objectUrl);
  } catch {
    URL.revokeObjectURL(objectUrl);
    const heic = /\.(heic|heif)$/i.test(file.name) || /heic|heif/i.test(file.type);
    throw new ImageInsertError(heic
      ? 'This browser can’t open HEIC photos. Export the photo as JPEG (on iPhone: Settings ▸ Camera ▸ Formats ▸ Most Compatible) and insert that.'
      : 'This file isn’t an image the browser can display. Try a PNG, JPEG, GIF or WebP file.');
  }

  try {
    const naturalWidth = img.naturalWidth || 0;
    const naturalHeight = img.naturalHeight || 0;
    const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
    const isGif = file.type === 'image/gif';
    const target = fitWithin(naturalWidth, naturalHeight);
    const keepOriginal = !isSvg
      && (file.type === 'image/png' || file.type === 'image/jpeg' || isGif)
      && file.size <= KEEP_ORIGINAL_BYTES
      && target.width === naturalWidth;

    // Small PNG/JPEG/GIF: insert unchanged (keeps GIF animation).
    if (keepOriginal) {
      return { src: await readAsDataUrl(file), width: naturalWidth, height: naturalHeight, altText };
    }
    // Everything else (large files, WebP/BMP/AVIF, and SVG, which may contain
    // scripts) is drawn to a canvas and re-encoded as PNG or JPEG, which every
    // exporter (Word, PDF) understands.
    const width = target.width || 800;
    const height = target.height || 600;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new ImageInsertError('Could not process the image in this browser.');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);
    const transparent = hasTransparency(ctx, width, height);
    const src = transparent ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return { src, width, height, altText };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
