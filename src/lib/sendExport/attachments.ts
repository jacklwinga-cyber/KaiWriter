/**
 * Send & Export Centre: the pieces that do not need a screen. They find the
 * pictures in a document, name files safely, combine pictures into one PDF,
 * pack files into a ZIP and check that every prepared file really opens.
 */
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export interface DocumentPicture {
  /** Order of the picture in the document, from 1. */
  index: number;
  src: string;
  altText: string;
  caption: string;
}

/** Every picture in a saved editor state, in reading order, once each source. */
export function collectDocumentPictures(stateJson: unknown): DocumentPicture[] {
  const found: DocumentPicture[] = [];
  const seen = new Set<string>();
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const n = node as { type?: string; src?: unknown; altText?: unknown; caption?: unknown; children?: unknown[]; root?: unknown };
    if (n.type === 'image' && typeof n.src === 'string' && n.src && !seen.has(n.src)) {
      seen.add(n.src);
      found.push({ index: found.length + 1, src: n.src, altText: typeof n.altText === 'string' ? n.altText : '', caption: typeof n.caption === 'string' ? n.caption : '' });
    }
    if (n.root) walk(n.root);
    if (Array.isArray(n.children)) n.children.forEach(walk);
  };
  walk(stateJson);
  return found;
}

/** A file name every system and mail program accepts, keeping its extension. */
export function safeFileName(name: string, extension: string): string {
  const ext = extension.replace(/^\./, '').toLowerCase();
  let base = name.normalize('NFC').trim().replace(/\.[A-Za-z0-9]{1,5}$/, '').replace(/\s*:\s+/g, ' - ');
  base = Array.from(base).map(c => (c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127 || '<>:"/\\|?*'.includes(c) ? '-' : c)).join('');
  base = base.replace(/\s+/g, ' ').replace(/^[\s.-]+|[\s.]+$/g, '').slice(0, 120);
  if (!base || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base = 'Document';
  return `${base}.${ext}`;
}

/** Make names unique by adding " (2)", " (3)" before the extension, as file managers do. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map(name => {
    const dot = name.lastIndexOf('.');
    const base = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let candidate = name;
    for (let i = 2; used.has(candidate.toLowerCase()); i++) candidate = `${base} (${i})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

export function extensionForType(type: string): string {
  if (/jpe?g/i.test(type)) return 'jpg';
  if (/png/i.test(type)) return 'png';
  if (/webp/i.test(type)) return 'webp';
  if (/gif/i.test(type)) return 'gif';
  return 'png';
}

/** Read a data: or blob: URL into a Blob. */
export async function pictureBlob(src: string): Promise<Blob> {
  if (src.startsWith('data:')) {
    const comma = src.indexOf(',');
    if (comma < 0) throw new Error('This picture is damaged.');
    const meta = src.slice(5, comma);
    const type = meta.split(';')[0] || 'application/octet-stream';
    const data = src.slice(comma + 1);
    if (/;base64/i.test(meta)) {
      const binary = atob(data);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new Blob([bytes], { type });
    }
    return new Blob([decodeURIComponent(data)], { type });
  }
  const response = await fetch(src);
  if (!response.ok) throw new Error('This picture could not be read.');
  return response.blob();
}

export type PictureQuality = 'original' | 'high' | 'medium' | 'small';

/** Longest side in pixels and JPEG quality for each choice. */
export const QUALITY: Record<PictureQuality, { label: string; maxSide: number; quality: number }> = {
  original: { label: 'Original (no change)', maxSide: Infinity, quality: 1 },
  high: { label: 'High (2400 px, best for printing)', maxSide: 2400, quality: 0.88 },
  medium: { label: 'Medium (1600 px, good for email)', maxSide: 1600, quality: 0.8 },
  small: { label: 'Small (1024 px, smallest files)', maxSide: 1024, quality: 0.72 },
};

/**
 * Resize and re-encode a picture as JPEG for the chosen quality. Pictures with
 * transparency stay PNG so they keep it. The original is returned when it is
 * already smaller than the result.
 */
export async function compressPicture(source: Blob, quality: PictureQuality, signal?: AbortSignal): Promise<Blob> {
  if (quality === 'original') return source;
  const setting = QUALITY[quality];
  const bitmap = await createImageBitmap(source);
  try {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const scale = Math.min(1, setting.maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This device could not resize the picture.');
    const keepPng = /png|gif|webp/i.test(source.type) && hasTransparency(bitmap);
    if (!keepPng) { context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height); }
    context.drawImage(bitmap, 0, 0, width, height);
    const out = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, keepPng ? 'image/png' : 'image/jpeg', setting.quality));
    canvas.width = canvas.height = 0;
    if (!out) throw new Error('This device could not resize the picture.');
    return out.size < source.size || scale < 1 ? out : source;
  } finally {
    bitmap.close();
  }
}

function hasTransparency(bitmap: ImageBitmap): boolean {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return false;
  context.drawImage(bitmap, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 250) return true;
  return false;
}

/** Text that the PDF's built-in font can draw; other characters become "?". */
function winAnsi(text: string): string {
  return Array.from(text.normalize('NFC')).map(c => (/[\u0020-\u007e\u00a0-\u00ff\u2018\u2019\u201c\u201d\u2013\u2014\u2026\u20ac]/.test(c) ? c : '?')).join('');
}

export interface PdfPicture { bytes: Uint8Array; type: string; caption?: string }

/** One A4 page for each picture, fitted inside 15 mm margins, with its caption underneath. */
export async function picturesToPdf(pictures: PdfPicture[], title: string, signal?: AbortSignal): Promise<Blob> {
  if (!pictures.length) throw new Error('Choose at least one picture.');
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setCreator('KaiWriter');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const A4: [number, number] = [595.28, 841.89];
  const margin = 42.5;
  for (const picture of pictures) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    const image = /png/i.test(picture.type) ? await pdf.embedPng(picture.bytes) : await pdf.embedJpg(picture.bytes);
    const landscape = image.width > image.height;
    const [pageWidth, pageHeight] = landscape ? [A4[1], A4[0]] : A4;
    const page = pdf.addPage([pageWidth, pageHeight]);
    const caption = picture.caption ? winAnsi(picture.caption).slice(0, 200) : '';
    const captionSpace = caption ? 28 : 0;
    const boxWidth = pageWidth - margin * 2;
    const boxHeight = pageHeight - margin * 2 - captionSpace;
    const scale = Math.min(boxWidth / image.width, boxHeight / image.height, 1.5);
    const width = image.width * scale;
    const height = image.height * scale;
    const x = (pageWidth - width) / 2;
    const y = margin + captionSpace + (boxHeight - height) / 2;
    page.drawImage(image, { x, y, width, height });
    if (caption) {
      let size = 10;
      while (size > 7 && font.widthOfTextAtSize(caption, size) > boxWidth) size -= 0.5;
      const text = font.widthOfTextAtSize(caption, size) > boxWidth ? `${caption.slice(0, 120)}…` : caption;
      const textWidth = font.widthOfTextAtSize(text, size);
      page.drawText(text, { x: Math.max(margin, (pageWidth - textWidth) / 2), y: y - 18, size, font, color: rgb(0.25, 0.29, 0.35) });
    }
  }
  const bytes = await pdf.save();
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}

/** Pack files into one ZIP. Pictures and PDFs are already compressed, so they are stored as they are. */
export async function zipFiles(files: File[]): Promise<Blob> {
  const zip = new JSZip();
  for (const file of files) {
    const compressible = !/\.(jpe?g|png|gif|webp|pdf|docx|zip)$/i.test(file.name);
    zip.file(file.name, await file.arrayBuffer(), { compression: compressible ? 'DEFLATE' : 'STORE', date: new Date(file.lastModified || Date.now()) });
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
}

export interface FileCheck { ok: boolean; pages?: number; entries?: number; width?: number; height?: number; error?: string }

const startsWith = (bytes: Uint8Array, text: string) => Array.from(text).every((c, i) => bytes[i] === c.charCodeAt(0));

/** Open the finished file the way the recipient's app will, and report what is inside. */
export async function checkFile(file: Blob & { name?: string }, readPicture?: (blob: Blob) => Promise<{ width: number; height: number }>): Promise<FileCheck> {
  try {
    if (!file.size) return { ok: false, error: 'The file is empty.' };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const name = (file.name ?? '').toLowerCase();
    if (name.endsWith('.pdf') || file.type === 'application/pdf') {
      if (!startsWith(bytes, '%PDF-')) return { ok: false, error: 'This is not a valid PDF.' };
      const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
      const pages = pdf.getPageCount();
      return pages ? { ok: true, pages } : { ok: false, error: 'The PDF has no pages.' };
    }
    if (name.endsWith('.docx') || name.endsWith('.zip')) {
      if (!startsWith(bytes, 'PK')) return { ok: false, error: 'This file is damaged.' };
      const zip = await JSZip.loadAsync(bytes);
      const entries = Object.values(zip.files).filter(entry => !entry.dir);
      if (name.endsWith('.docx')) {
        const main = zip.file('word/document.xml');
        if (!main || !zip.file('[Content_Types].xml')) return { ok: false, error: 'The Word file is missing its document.' };
        const xml = await main.async('string');
        if (!xml.includes('<w:body')) return { ok: false, error: 'The Word file has no body.' };
        return { ok: true };
      }
      for (const entry of entries) await entry.async('uint8array');
      return entries.length ? { ok: true, entries: entries.length } : { ok: false, error: 'The ZIP is empty.' };
    }
    if (/\.(jpe?g|png|gif|webp)$/.test(name) || file.type.startsWith('image/')) {
      const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
      const png = bytes[0] === 0x89 && startsWith(bytes.subarray(1), 'PNG');
      const gif = startsWith(bytes, 'GIF8');
      const webp = startsWith(bytes, 'RIFF') && startsWith(bytes.subarray(8), 'WEBP');
      if (!jpeg && !png && !gif && !webp) return { ok: false, error: 'This is not a picture file.' };
      if (readPicture) { const { width, height } = await readPicture(file); return { ok: width > 0 && height > 0, width, height, error: width > 0 ? undefined : 'The picture could not be opened.' }; }
      return { ok: true };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error && error.message ? `The file could not be opened: ${error.message}` : 'The file could not be opened.' };
  }
}

/** Most mail services refuse messages over 20–25 MB once attachments are encoded. */
export const EMAIL_LIMIT_BYTES = 20 * 1024 * 1024;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}

/** A mailto: link with the subject and a note naming the files to attach. It can never carry attachments. */
export function emailDraftLink(subject: string, fileNames: string[]): string {
  const list = fileNames.map(name => `• ${name}`).join('\n');
  const body = fileNames.length
    ? `Hello,\n\nPlease find attached:\n${list}\n\nKind regards,\n`
    : 'Hello,\n\n';
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
