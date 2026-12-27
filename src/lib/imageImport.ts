/**
 * Turn any picture file a person picks, drops or pastes into something every
 * browser, Word and PDF can show: camera RAW (DNG), TIFF, HEIC and big phone
 * photos included.
 *
 * Browsers cannot decode RAW sensor data, but a DNG carries ready-made
 * previews (usually a full-size JPEG). We read the TIFF structure, pick the
 * largest preview the browser can decode, apply the photo's orientation and
 * re-encode it as a JPEG of sensible size. Nothing is uploaded.
 */

export interface PreparedImage {
  src: string;
  width: number;
  height: number;
  /** Something the person should know, e.g. only a small preview was readable. */
  note?: string;
}

/** Longest side, in pixels, of a photo placed in a document (sharp when printed at A4 width). */
export const MAX_PHOTO_EDGE = 2400;
/** Pictures larger than this are refused before reading. Camera RAW files are often 25–80 MB. */
export const MAX_PICTURE_BYTES = 150 * 1024 * 1024;

const WEB_SAFE = /^image\/(png|jpeg|gif|webp|svg\+xml)$/i;
const PICTURE_EXT = /\.(png|jpe?g|jfif|gif|webp|svg|bmp|ico|tiff?|dng|heic|heif|avif|nef|cr2|cr3|arw|orf|rw2|raf|pef|srw)$/i;
const TIFF_LIKE_EXT = /\.(tiff?|dng|nef|arw|pef|srw|cr2|orf|rw2)$/i;

/** The `accept` list for picture inputs: names RAW and HEIC too, or Safari greys them out. */
export const PICTURE_ACCEPT = 'image/*,.dng,.DNG,.heic,.HEIC,.heif,.tif,.tiff,.nef,.cr2,.cr3,.arw,.orf,.rw2,.raf';

export function looksLikePicture(file: { name: string; type: string }): boolean {
  return file.type.startsWith('image/') || PICTURE_EXT.test(file.name);
}

// ── TIFF / DNG structure ────────────────────────────────────────────────────

export interface EmbeddedPicture {
  offset: number;
  length: number;
  width: number;
  height: number;
  /** jpeg: a complete JPEG/JPEG XL stream; rgb: uncompressed 8-bit samples. */
  kind: 'jpeg' | 'jxl' | 'rgb';
  samples: number;
}

export interface TiffInfo {
  orientation: number;
  pictures: EmbeddedPicture[];
}

const TAG = {
  width: 256, height: 257, bits: 258, compression: 259, photometric: 262, stripOffsets: 273,
  orientation: 274, samples: 277, rowsPerStrip: 278, stripCounts: 279, planar: 284,
  subIfds: 330, jpegOffset: 513, jpegLength: 514,
} as const;

/** Lists the previews inside a TIFF-based file (DNG and most RAW formats). Returns null if it is not TIFF. */
export function readTiffPictures(buffer: ArrayBuffer): TiffInfo | null {
  const view = new DataView(buffer);
  if (view.byteLength < 8) return null;
  const order = view.getUint16(0);
  const little = order === 0x4949;
  if (!little && order !== 0x4d4d) return null;
  const u16 = (o: number) => view.getUint16(o, little);
  const u32 = (o: number) => view.getUint32(o, little);
  if (u16(2) !== 42) return null; // classic TIFF only (BigTIFF photos are rare)

  const typeSize: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
  const pictures: EmbeddedPicture[] = [];
  let orientation = 1;
  const seen = new Set<number>();

  const values = (entry: number): number[] => {
    const type = u16(entry + 2), count = u32(entry + 4), size = typeSize[type] ?? 0;
    if (!size || count > 65536) return [];
    const at = size * count <= 4 ? entry + 8 : u32(entry + 8);
    if (at + size * count > view.byteLength) return [];
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const p = at + i * size;
      out.push(type === 3 || type === 8 ? u16(p) : type === 4 || type === 9 || type === 13 ? u32(p) : view.getUint8(p));
    }
    return out;
  };

  const walk = (ifd: number, depth: number) => {
    if (depth > 4) return;
    while (ifd > 0 && ifd + 2 <= view.byteLength && !seen.has(ifd) && seen.size < 64) {
      seen.add(ifd);
      const count = u16(ifd);
      if (ifd + 2 + count * 12 + 4 > view.byteLength) return;
      const tags = new Map<number, number[]>();
      for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12;
        tags.set(u16(entry), values(entry));
      }
      const one = (tag: number, fallback = 0) => tags.get(tag)?.[0] ?? fallback;
      if (depth === 0 && tags.has(TAG.orientation)) orientation = one(TAG.orientation, 1);
      const width = one(TAG.width), height = one(TAG.height);
      const compression = one(TAG.compression, 1), photometric = one(TAG.photometric, 2);
      const samples = one(TAG.samples, 1), bits = one(TAG.bits, 8);
      const add = (offset: number, length: number, kind: EmbeddedPicture['kind']) => {
        if (offset > 0 && length > 0 && offset + length <= view.byteLength) pictures.push({ offset, length, width, height, kind, samples });
      };
      // An old-style JPEG preview pointer (common in DNG and NEF thumbnails).
      if (tags.has(TAG.jpegOffset)) add(one(TAG.jpegOffset), one(TAG.jpegLength), 'jpeg');
      const offsets = tags.get(TAG.stripOffsets) ?? [], lengths = tags.get(TAG.stripCounts) ?? [];
      const colour = photometric === 2 || photometric === 6; // RGB or YCbCr: a picture, not raw sensor data
      if (colour && offsets.length === 1 && lengths.length === 1) {
        if (compression === 6 || compression === 7) add(offsets[0], lengths[0], 'jpeg');
        else if (compression === 52546) add(offsets[0], lengths[0], 'jxl');
      }
      if (colour && photometric === 2 && compression === 1 && bits === 8 && (samples === 3 || samples === 4) && one(TAG.planar, 1) === 1 && offsets.length) {
        const total = lengths.reduce((a, b) => a + b, 0);
        const contiguous = offsets.every((o, i) => i === 0 || o === offsets[i - 1] + lengths[i - 1]);
        if (contiguous && total >= width * height * samples) add(offsets[0], width * height * samples, 'rgb');
      }
      for (const sub of tags.get(TAG.subIfds) ?? []) walk(sub, depth + 1);
      ifd = u32(ifd + 2 + count * 12);
    }
  };
  walk(u32(4), 0);
  // Largest first: that's the one we want if the browser can show it.
  pictures.sort((a, b) => b.width * b.height - a.width * a.height || b.length - a.length);
  return { orientation, pictures };
}

// ── Browser helpers ─────────────────────────────────────────────────────────

type Drawable = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

function size(d: Drawable): { width: number; height: number } {
  return d instanceof HTMLImageElement ? { width: d.naturalWidth, height: d.naturalHeight } : { width: d.width, height: d.height };
}

async function decode(blob: Blob, orientation: 'from-image' | 'none' = 'from-image'): Promise<Drawable> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob, { imageOrientation: orientation }); } catch { /* try an <img> below */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Draws a picture scaled to fit `maxEdge`, turned to the TIFF orientation (1–8). */
function render(source: Drawable, orientation: number, maxEdge: number): HTMLCanvasElement {
  const { width: w, height: h } = size(source);
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const dw = Math.max(1, Math.round(w * scale)), dh = Math.max(1, Math.round(h * scale));
  const swap = orientation >= 5 && orientation <= 8;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? dh : dw;
  canvas.height = swap ? dw : dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not prepare the picture.');
  ctx.imageSmoothingQuality = 'high';
  const t: Record<number, [number, number, number, number, number, number]> = {
    2: [-1, 0, 0, 1, dw, 0], 3: [-1, 0, 0, -1, dw, dh], 4: [1, 0, 0, -1, 0, dh],
    5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, dh, 0], 7: [0, -1, -1, 0, dh, dw], 8: [0, -1, 1, 0, 0, dw],
  };
  if (t[orientation]) ctx.setTransform(...t[orientation]);
  ctx.drawImage(source, 0, 0, dw, dh);
  return canvas;
}

function fromRgb(buffer: ArrayBuffer, p: EmbeddedPicture): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = p.width;
  canvas.height = p.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser could not prepare the picture.');
  const data = ctx.createImageData(p.width, p.height);
  const src = new Uint8Array(buffer, p.offset, p.length);
  for (let i = 0, j = 0; i < p.width * p.height; i++, j += p.samples) {
    data.data[i * 4] = src[j];
    data.data[i * 4 + 1] = src[j + 1];
    data.data[i * 4 + 2] = src[j + 2];
    data.data[i * 4 + 3] = p.samples === 4 ? src[j + 3] : 255;
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the picture.'));
    reader.readAsDataURL(blob);
  });
}

function finish(canvas: HTMLCanvasElement, keepTransparency: boolean, note?: string): PreparedImage {
  const src = keepTransparency ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88);
  const out = { src, width: canvas.width, height: canvas.height, note };
  // Free the pixels now: with dozens of photos, waiting for garbage collection runs a phone out of memory.
  canvas.width = canvas.height = 0;
  return out;
}

/** Frees a decoded picture's memory (an ImageBitmap holds the full-size pixels until closed). */
function release(d: Drawable | null | undefined): void {
  if (d && typeof ImageBitmap !== 'undefined' && d instanceof ImageBitmap) d.close();
}

/** Draws a decoded picture and frees it straight after. */
function renderOnce(source: Drawable, orientation: number, maxEdge: number): HTMLCanvasElement {
  try { return render(source, orientation, maxEdge); } finally { release(source); }
}

async function fromTiff(file: Blob, name: string): Promise<PreparedImage> {
  const buffer = await file.arrayBuffer();
  const info = readTiffPictures(buffer);
  if (!info) throw new Error(`“${name}” isn’t a picture KaiWriter can read.`);
  let best: { canvas: HTMLCanvasElement; picture: EmbeddedPicture } | null = null;
  for (const picture of info.pictures) {
    try {
      const drawable = picture.kind === 'rgb'
        ? fromRgb(buffer, picture)
        : await decode(new Blob([buffer.slice(picture.offset, picture.offset + picture.length)], { type: picture.kind === 'jxl' ? 'image/jxl' : 'image/jpeg' }), 'none');
      best = { canvas: renderOnce(drawable, info.orientation, MAX_PHOTO_EDGE), picture };
      break;
    } catch { /* this preview can't be decoded here; try the next, smaller one */ }
  }
  if (!best) {
    throw new Error(`“${name}” is a camera RAW photo without a preview this browser can show. Export it as JPEG (on iPhone: Share ▸ Save as JPEG, or turn off ProRAW) and insert that.`);
  }
  const largest = info.pictures[0];
  const small = Math.max(best.canvas.width, best.canvas.height) < 1200 && best.picture !== largest;
  return finish(best.canvas, false, small
    ? `Only a small preview of “${name}” could be read in this browser. For full quality, export the photo as JPEG and insert that.`
    : undefined);
}

/**
 * Reads a picture file and returns a document-ready image.
 * Small web pictures are kept exactly as they are; photos are resized to
 * MAX_PHOTO_EDGE and saved as JPEG so documents and emails stay light.
 */
export async function prepareImageFile(file: File): Promise<PreparedImage> {
  if (file.size > MAX_PICTURE_BYTES) throw new Error(`“${file.name}” is larger than 150 MB.`);
  const name = file.name || 'picture';
  const type = file.type.toLowerCase();

  // TIFF-based files (DNG and most RAW): read the embedded preview.
  if (TIFF_LIKE_EXT.test(name) || type === 'image/tiff' || type === 'image/x-adobe-dng' || type === 'image/dng') {
    // A plain TIFF may decode natively (Safari); try that first for full quality.
    if (/\.tiff?$/i.test(name) || type === 'image/tiff') {
      try { return finish(renderOnce(await decode(file), 1, MAX_PHOTO_EDGE), false); } catch { /* read it ourselves */ }
    }
    return fromTiff(file, name);
  }

  // SVG drawings can carry scripts and links to other sites: clean them, then draw them as a PNG
  // that Word, PDF and every browser show the same way.
  if (type === 'image/svg+xml' || /\.svg$/i.test(name)) return fromSvg(file, name);

  if (WEB_SAFE.test(type)) {
    const animated = type === 'image/gif';
    const decoded = animated ? null : await decode(file).catch(() => null);
    const dims = decoded ? size(decoded) : animated ? await gifSize(file) : null;
    const big = dims ? Math.max(dims.width, dims.height) > MAX_PHOTO_EDGE : false;
    // Photos straight from a phone are often 4–12 MB: make them lighter. Keep everything else untouched.
    if (decoded && (big || (type === 'image/jpeg' && file.size > 2.5 * 1024 * 1024))) {
      return finish(renderOnce(decoded, 1, MAX_PHOTO_EDGE), type !== 'image/jpeg');
    }
    release(decoded);
    if (!decoded && !animated) throw new Error(`“${name}” is damaged or isn’t really a ${type.replace('image/', '').toUpperCase()} picture.`);
    const src = await readAsDataUrl(file);
    return { src, width: dims?.width ?? 0, height: dims?.height ?? 0 };
  }

  // HEIC, AVIF, BMP and anything else: use the browser's own decoder when it has one.
  try {
    const decoded = await decode(file);
    return finish(renderOnce(decoded, 1, MAX_PHOTO_EDGE), /\.(png|bmp|ico)$/i.test(name) || type === 'image/bmp');
  } catch {
    if (/\.(heic|heif)$/i.test(name) || /heic|heif/.test(type)) {
      throw new Error(`This browser can’t open HEIC photos like “${name}”. Open KaiWriter in Safari, or on iPhone set Settings ▸ Camera ▸ Formats ▸ Most Compatible, or export the photo as JPEG.`);
    }
    // Last chance: some RAW files are TIFF inside even with another name.
    return fromTiff(file, name);
  }
}

/** Fits a picture onto the page (CSS px), keeping its shape: a portrait photo leaves room for text or another picture. */
export function fitOnPage(width: number, height: number, maxWidth = 600, maxHeight = 620): { width: number; height: number } | null {
  if (!width || !height) return null;
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Width and height from a GIF's header, without decoding every frame. */
async function gifSize(file: Blob): Promise<{ width: number; height: number } | null> {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  if (String.fromCharCode(...head.subarray(0, 3)) !== 'GIF') return null;
  return { width: head[6] | (head[7] << 8), height: head[8] | (head[9] << 8) };
}

const SVG_DROP = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'audio', 'video', 'handler', 'listener']);
const SVG_LINK_ATTRS = new Set(['href', 'xlink:href', 'src']);

/**
 * Removes anything active or remote from an SVG drawing: scripts, embedded
 * web pages, event handlers, javascript: links, and links or stylesheet
 * imports that would load from another site. Only links within the drawing
 * (#id) and embedded data pictures stay. Returns null if it isn't an SVG.
 */
export function sanitizeSvg(text: string): string | null {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
  const all = [root, ...Array.from(root.getElementsByTagName('*'))];
  for (const el of all) {
    const tag = el.localName.toLowerCase();
    if (SVG_DROP.has(tag)) { el.remove(); continue; }
    for (const attr of Array.from(el.attributes)) {
      const n = attr.name.toLowerCase();
      const v = attr.value.trim();
      if (n.startsWith('on')) el.removeAttribute(attr.name);
      else if (SVG_LINK_ATTRS.has(n) && !(v.startsWith('#') || /^data:image\/(png|jpe?g|gif|webp);/i.test(v))) el.removeAttribute(attr.name);
      else if (/(javascript|vbscript):/i.test(v) || /url\(\s*['"]?\s*(?!#|data:image\/)[^)]/i.test(v)) el.removeAttribute(attr.name);
    }
    // <set>/<animate> can switch a link to javascript: later on.
    if ((tag === 'set' || tag.startsWith('animate')) && /^(href|xlink:href)$/i.test(el.getAttribute('attributeName') ?? '')) el.remove();
    if (tag === 'style') el.textContent = (el.textContent ?? '').replace(/@import[^;]*;?/gi, '').replace(/url\(\s*['"]?\s*(?!#|data:image\/)[^)]*\)/gi, 'none');
  }
  return new XMLSerializer().serializeToString(root);
}

/** The drawing's size in pixels from width/height or its viewBox (300×150, the browser default, otherwise). */
export function svgSize(svg: string): { width: number; height: number } {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const px = (v: string | null) => { const m = /^\s*([\d.]+)\s*(px)?\s*$/.exec(v ?? ''); return m ? Number(m[1]) : 0; };
  let width = px(doc.getAttribute('width')), height = px(doc.getAttribute('height'));
  const box = (doc.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).map(Number);
  if (box.length === 4 && box[2] > 0 && box[3] > 0) {
    if (!width && !height) { width = box[2]; height = box[3]; }
    else if (!width) width = height * box[2] / box[3];
    else if (!height) height = width * box[3] / box[2];
  }
  return { width: width || 300, height: height || 150 };
}

async function fromSvg(file: Blob, name: string): Promise<PreparedImage> {
  if (file.size > 10 * 1024 * 1024) throw new Error(`“${name}” is a very large drawing (over 10 MB). Export it as PNG and insert that.`);
  const clean = sanitizeSvg(await file.text());
  if (!clean) throw new Error(`“${name}” isn’t a valid SVG drawing.`);
  const natural = svgSize(clean);
  // Draw small icons larger so they stay sharp when printed; never past the photo limit.
  const scale = Math.min(MAX_PHOTO_EDGE / Math.max(natural.width, natural.height), Math.max(1, 1200 / Math.max(natural.width, natural.height)));
  const width = Math.max(1, Math.round(natural.width * scale)), height = Math.max(1, Math.round(natural.height * scale));
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml').documentElement;
  // A viewBox lets the drawing scale to the new size instead of being cropped.
  if (!doc.getAttribute('viewBox')) doc.setAttribute('viewBox', `0 0 ${natural.width} ${natural.height}`);
  doc.setAttribute('width', String(width));
  doc.setAttribute('height', String(height));
  const sized = new XMLSerializer().serializeToString(doc);
  const picture = await decode(new Blob([sized], { type: 'image/svg+xml' }), 'none').catch(() => null);
  if (!picture) throw new Error(`“${name}” couldn’t be drawn in this browser. Export it as PNG and insert that.`);
  const canvas = renderOnce(picture, 1, MAX_PHOTO_EDGE);
  return { ...finish(canvas, true), width: Math.round(natural.width), height: Math.round(natural.height) };
}
