/**
 * PDF Studio tools that work on a finished PDF, on this device:
 * - savePictures: the pictures embedded in the pages, as PNG files in a zip;
 * - makeSearchable: pages that are only a picture (scans) get recognised text laid invisibly
 *   over them, so the PDF can be searched and its text copied. Pages that already have text
 *   are left exactly as they were;
 * - makeSmaller: photos saved at a slightly lower quality and size; text, drawings, line art
 *   and transparent pictures are left exactly as they are. Only saved when really smaller.
 * The original file is never changed: each returns new bytes.
 */
import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import { loadPdfRuntime } from './pdfRuntime';

export interface Progress { (message: string): void }
const cancelledError = () => new DOMException('Cancelled.', 'AbortError');
const check = (signal?: AbortSignal) => { if (signal?.aborted) throw cancelledError(); };

async function openPdf(bytes: Uint8Array) {
  const runtime = await loadPdfRuntime();
  const task = runtime.getDocument({ data: bytes.slice(0) });
  return { runtime, task, pdf: await task.promise };
}

// ---- Pictures --------------------------------------------------------------------------------

interface DecodedImage { width: number; height: number; data?: Uint8ClampedArray | Uint8Array; kind?: number; bitmap?: ImageBitmap }

function imageCanvas(img: DecodedImage): HTMLCanvasElement | null {
  const { width, height } = img;
  if (!width || !height || width * height > 40_000_000) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (img.bitmap) { ctx.drawImage(img.bitmap, 0, 0); return canvas; }
  if (!img.data) return null;
  const out = ctx.createImageData(width, height);
  const d = img.data, o = out.data, n = width * height;
  if (img.kind === 3 || d.length === n * 4) o.set(d.subarray(0, n * 4));
  else if (img.kind === 2 || d.length === n * 3) for (let i = 0; i < n; i++) { o[i * 4] = d[i * 3]; o[i * 4 + 1] = d[i * 3 + 1]; o[i * 4 + 2] = d[i * 3 + 2]; o[i * 4 + 3] = 255; }
  else if (img.kind === 1) {
    // One bit a pixel, rows padded to whole bytes; 1 is white.
    const row = (width + 7) >> 3;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const v = (d[y * row + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0; const i = (y * width + x) * 4; o[i] = o[i + 1] = o[i + 2] = v; o[i + 3] = 255; }
  } else return null;
  ctx.putImageData(out, 0, 0);
  return canvas;
}

const objectFrom = (objs: { get: (name: string, cb: (v: unknown) => void) => void }, name: string, ms = 5000) =>
  new Promise<DecodedImage | null>((resolve) => { const t = setTimeout(() => resolve(null), ms); objs.get(name, (v) => { clearTimeout(t); resolve(v as DecodedImage); }); });

export interface SavedPictures { zip: Blob; count: number; pages: number; limited: boolean }
/** At most this many pictures in one zip, so a very large PDF can't fill the device. */
export const MAX_PICTURES = 500;

/** The pictures embedded in the PDF, as PNG files in a zip. Tiny pictures (icons, lines) are skipped. */
export async function savePictures(bytes: Uint8Array, progress: Progress = () => {}, signal?: AbortSignal): Promise<SavedPictures> {
  const { runtime, task, pdf } = await openPdf(bytes);
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  let count = 0;
  let limited = false;
  try {
    for (let p = 1; p <= pdf.numPages && !limited; p++) {
      check(signal);
      progress(`Looking for pictures on page ${p} of ${pdf.numPages}…`);
      const page = await pdf.getPage(p);
      try {
        const ops = await page.getOperatorList();
        const seen = new Set<string>();
        let n = 0;
        for (let i = 0; i < ops.fnArray.length; i++) {
          const fn = ops.fnArray[i];
          let img: DecodedImage | null = null;
          if (fn === runtime.OPS.paintImageXObject) {
            const name = ops.argsArray[i][0] as string;
            if (seen.has(name)) continue;
            seen.add(name);
            img = await objectFrom(name.startsWith('g_') ? page.commonObjs : page.objs, name);
          } else if (fn === runtime.OPS.paintInlineImageXObject) img = ops.argsArray[i][0] as DecodedImage;
          if (!img || img.width < 16 || img.height < 16) continue;
          if (count >= MAX_PICTURES) { limited = true; break; }
          const canvas = imageCanvas(img);
          if (!canvas) continue;
          const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
          canvas.width = canvas.height = 0;
          if (!png) continue;
          zip.file(`page-${String(p).padStart(3, '0')}-picture-${++n}.png`, png);
          count++;
        }
      } finally { page.cleanup(); }
    }
    return { zip: await zip.generateAsync({ type: 'blob' }), count, pages: pdf.numPages, limited };
  } finally { await task.destroy(); }
}

// ---- Searchable PDF --------------------------------------------------------------------------

export { makeSearchable, MAX_OCR_PAGES } from './searchableOcr';
export type { SearchableResult } from './searchableOcr';

// ---- Smaller file ----------------------------------------------------------------------------

export interface SmallerResult { bytes: Uint8Array; before: number; after: number; photos: number }
/** Photos are kept at up to this many pixels on the long side (about 240 dots an inch on A4). */
export const MAX_PHOTO_SIDE = 2800;
const PHOTO_QUALITY = 0.78;

const nameOf = (v: unknown) => (v instanceof PDFName ? v.asString() : '');

/**
 * Saves photos in the PDF at a slightly lower quality and size, where that makes them smaller.
 * Text, drawings, line art and pictures with transparency are left exactly as they are.
 */
export async function makeSmaller(bytes: Uint8Array, progress: Progress = () => {}, signal?: AbortSignal): Promise<SmallerResult> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  if (doc.isEncrypted) throw new Error('This PDF is password-protected. Remove the password in its own app first.');
  const images = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && nameOf(o.dict.get(PDFName.of('Subtype'))) === '/Image');
  let photos = 0;
  for (const [k, [ref, obj]] of images.entries()) {
    check(signal);
    progress(`Checking picture ${k + 1} of ${images.length}…`);
    const stream = obj as PDFRawStream;
    const d = stream.dict;
    const filter = d.get(PDFName.of('Filter'));
    const filterName = filter instanceof PDFArray ? (filter.size() === 1 ? nameOf(filter.get(0)) : '') : nameOf(filter);
    const space = nameOf(d.get(PDFName.of('ColorSpace')));
    const width = (d.get(PDFName.of('Width')) as PDFNumber | undefined)?.asNumber() ?? 0;
    const height = (d.get(PDFName.of('Height')) as PDFNumber | undefined)?.asNumber() ?? 0;
    const bits = (d.get(PDFName.of('BitsPerComponent')) as PDFNumber | undefined)?.asNumber() ?? 0;
    // Only plain colour or grey photos: no masks, no transparency, no unusual colour spaces.
    if (bits !== 8 || !['/DeviceRGB', '/DeviceGray'].includes(space) || d.has(PDFName.of('SMask')) || d.has(PDFName.of('Mask')) || d.has(PDFName.of('Decode'))) continue;
    if (width * height < 250_000 || width * height > 60_000_000) continue;
    let canvas: HTMLCanvasElement | null = null;
    try {
      let source: ImageBitmap | null = null;
      let pixels: ImageData | null = null;
      if (filterName === '/DCTDecode') source = await createImageBitmap(new Blob([stream.contents as BlobPart], { type: 'image/jpeg' }));
      else if (filterName === '/FlateDecode' && !d.has(PDFName.of('DecodeParms'))) {
        // Lossless photos (such as screenshots of photos) are only re-saved if large.
        const raw = decodePDFRawStream(stream).decode();
        const n = space === '/DeviceRGB' ? 3 : 1;
        if (raw.length < width * height * n) continue;
        pixels = new ImageData(width, height);
        for (let i = 0; i < width * height; i++) { const r = raw[i * n], g = n === 3 ? raw[i * n + 1] : r, b = n === 3 ? raw[i * n + 2] : r; pixels.data.set([r, g, b, 255], i * 4); }
        if (!looksLikePhoto(pixels)) continue;
      } else continue;
      const k2 = Math.min(1, MAX_PHOTO_SIDE / Math.max(width, height));
      const w = Math.max(1, Math.round(width * k2)), h = Math.max(1, Math.round(height * k2));
      canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      if (source) { ctx.drawImage(source, 0, 0, w, h); source.close(); }
      else { const full = document.createElement('canvas'); full.width = width; full.height = height; full.getContext('2d')!.putImageData(pixels!, 0, 0); ctx.drawImage(full, 0, 0, w, h); full.width = full.height = 0; }
      const jpeg = await new Promise<Blob | null>((r) => canvas!.toBlob(r, 'image/jpeg', PHOTO_QUALITY));
      if (!jpeg) continue;
      const out = new Uint8Array(await jpeg.arrayBuffer());
      if (out.length >= stream.contents.length * 0.9) continue;
      const dict = d.clone(doc.context);
      dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
      dict.delete(PDFName.of('DecodeParms'));
      dict.set(PDFName.of('Width'), PDFNumber.of(w));
      dict.set(PDFName.of('Height'), PDFNumber.of(h));
      // Browsers save colour JPEGs: grey photos become colour ones of the same look.
      dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
      dict.set(PDFName.of('Length'), PDFNumber.of(out.length));
      doc.context.assign(ref, PDFRawStream.of(dict, out));
      photos++;
    } catch { /* a picture that can't be read is left as it is */ } finally { if (canvas) canvas.width = canvas.height = 0; }
  }
  const after = await doc.save({ useObjectStreams: true });
  const smaller = after.length < bytes.length;
  return { bytes: smaller ? after : bytes, before: bytes.length, after: smaller ? after.length : bytes.length, photos: smaller ? photos : 0 };
}

/** Line art, diagrams and screenshots of text have few colours; photos have many. */
function looksLikePhoto(img: ImageData): boolean {
  const seen = new Set<number>();
  const step = Math.max(1, Math.floor((img.width * img.height) / 20000));
  for (let i = 0; i < img.width * img.height; i += step) {
    const o = i * 4;
    seen.add(((img.data[o] >> 3) << 10) | ((img.data[o + 1] >> 3) << 5) | (img.data[o + 2] >> 3));
    if (seen.size > 2000) return true;
  }
  return false;
}
