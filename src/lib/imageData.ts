/**
 * Image data helpers shared by the exporters: decode data URLs, read an
 * image's pixel size from its header (works without a browser), and work out
 * the size a picture is shown at on the page.
 */

export interface DecodedImage {
  mime: string;
  bytes: Uint8Array;
}

/** Decode a base64 data URL; null for anything else (remote URLs, malformed data). */
export function decodeDataUrl(src: string): DecodedImage | null {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(src);
  if (!m || !m[2]) return null;
  try {
    const binary = atob(m[3]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return { mime: m[1].toLowerCase(), bytes };
  } catch {
    return null;
  }
}

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];

/** Pixel size from a PNG, JPEG, GIF, BMP or WebP header, or null if unknown. */
export function imageDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  const b = bytes;
  // PNG: IHDR at byte 16
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return { width: u32be(b, 16), height: u32be(b, 20) };
  }
  // GIF
  if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) {
    return { width: u16le(b, 6), height: u16le(b, 8) };
  }
  // BMP
  if (b.length >= 26 && b[0] === 0x42 && b[1] === 0x4d) {
    const w = b[18] | (b[19] << 8) | (b[20] << 16) | (b[21] << 24);
    const h = b[22] | (b[23] << 8) | (b[24] << 16) | (b[25] << 24);
    return { width: Math.abs(w), height: Math.abs(h) };
  }
  // JPEG: walk the segments to a start-of-frame marker
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i += 1; continue; }
      const marker = b[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const length = u16be(b, i + 2);
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) return { width: u16be(b, i + 7), height: u16be(b, i + 5) };
      i += 2 + length;
    }
    return null;
  }
  // WebP
  if (b.length >= 30 && b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) {
    const chunk = String.fromCharCode(b[12], b[13], b[14], b[15]);
    if (chunk === 'VP8 ') return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
    if (chunk === 'VP8L') {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') {
      return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    }
  }
  return null;
}

/** Image formats Word embeds directly (others are converted, in the browser, to PNG). */
export function docxImageType(mime: string): 'png' | 'jpg' | 'gif' | 'bmp' | null {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg' || mime === 'image/jpg') return 'jpg';
  if (mime === 'image/gif') return 'gif';
  if (mime === 'image/bmp') return 'bmp';
  return null;
}

/**
 * The size (CSS px, unrotated) a picture is shown at: its stored size, or its
 * natural size no wider than `maxWidth` (as the editor shows it), then no
 * wider than the page's text area.
 */
export function displaySize(
  stored: { width?: number | 'inherit'; height?: number | 'inherit'; maxWidth?: number },
  natural: { width: number; height: number } | null,
  pageWidthPx: number,
): { width: number; height: number } | null {
  let w = typeof stored.width === 'number' && stored.width > 0 ? stored.width : 0;
  let h = typeof stored.height === 'number' && stored.height > 0 ? stored.height : 0;
  if (!w || !h) {
    if (!natural || !natural.width || !natural.height) return null;
    const scale = Math.min(1, (stored.maxWidth || 500) / natural.width);
    w = natural.width * scale;
    h = natural.height * scale;
  }
  if (w > pageWidthPx && pageWidthPx > 0) {
    h = (h * pageWidthPx) / w;
    w = pageWidthPx;
  }
  return { width: Math.round(w), height: Math.round(h) };
}

/** Key for one rendering of a picture (rotation and flip baked in), used by the PDF exporter. */
export function imageVariantKey(src: string, rotation = 0, flipH = false, flipV = false): string {
  return rotation || flipH || flipV ? `${src}#kw-r${rotation}${flipH ? 'h' : ''}${flipV ? 'v' : ''}` : src;
}
