/**
 * Logo files: cleaning uploaded SVGs, drawing logos from Logo Designer settings, and
 * making the light, dark, monochrome, white and black variations.
 */
import { logoMarkSvg, logoSvg, normalizeLogo, type LogoDesign } from '../logoStudio';
import { hexToRgb, luminance, rgbToHex, type BrandProfile, type LogoLayout, type LogoRole, type LogoSet, type LogoSource, type LogoVariant, brandColour } from './brandProfile';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';
const ALLOWED = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan', 'textPath', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'use', 'symbol', 'title', 'desc', 'image', 'pattern', 'style', 'filter', 'feColorMatrix', 'feFlood', 'feComposite', 'feGaussianBlur', 'feOffset', 'feMerge', 'feMergeNode', 'feBlend', 'metadata']);
const RASTER_HREF = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

/** An external or script reference inside CSS. */
const unsafeCss = (css: string) => css.replace(/@import[^;]*;?/gi, '').replace(/url\(\s*(['"]?)(?!#)[^)]*\)/gi, 'none').replace(/expression\s*\(/gi, '').replace(/javascript:/gi, '');

/**
 * Returns a safe copy of an uploaded SVG: no scripts, event handlers, foreign content or
 * links outside the file. Throws when the text is not an SVG image.
 */
export function sanitizeSvg(text: string): string {
  if (text.length > 4_000_000) throw new Error('Choose an SVG smaller than 4 MB.');
  // Event-handler attributes and scripts are removed before parsing too (they never run in a
  // parsed document, but Chrome still reports them against the page's security policy).
  let cleaned = text.replace(/<!DOCTYPE[^>[]*(\[[\s\S]*?\])?>/gi, '').replace(/<script\b[\s\S]*?(<\/script\s*>|$)/gi, '');
  for (let i = 0, prev = ''; i < 50 && prev !== cleaned; i++) {
    prev = cleaned;
    cleaned = cleaned.replace(/(<[^>]*?)\son[a-z-]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (_, before: string) => before);
  }
  const doc = new DOMParser().parseFromString(cleaned, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) throw new Error('This file is not a valid SVG image.');
  const walk = (el: Element) => {
    for (const child of [...el.children]) {
      if (!ALLOWED.has(child.localName) || (child.namespaceURI && child.namespaceURI !== SVG_NS)) { child.remove(); continue; }
      walk(child);
    }
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      const value = attr.value;
      if (name.startsWith('on') || /javascript:|vbscript:/i.test(value)) { el.removeAttribute(attr.name); continue; }
      if (name === 'href' || name === 'xlink:href') {
        const ok = value.startsWith('#') || (el.localName === 'image' && RASTER_HREF.test(value));
        if (!ok) el.removeAttributeNode(attr);
        continue;
      }
      if (name === 'style') el.setAttribute('style', unsafeCss(value));
      else if (/url\(/i.test(value) && !/url\(\s*['"]?#/i.test(value)) el.removeAttribute(attr.name);
    }
    if (el.localName === 'style') el.textContent = unsafeCss(el.textContent ?? '');
  };
  walk(root);
  if (!root.getAttribute('viewBox')) {
    const w = parseFloat(root.getAttribute('width') ?? '') || 1000, h = parseFloat(root.getAttribute('height') ?? '') || 1000;
    root.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }
  root.setAttribute('xmlns', SVG_NS);
  if (root.outerHTML.includes('xlink:')) root.setAttribute('xmlns:xlink', XLINK);
  return new XMLSerializer().serializeToString(root);
}

/** The SVG's drawing size from its viewBox (or width and height). */
export function svgSize(svg: string): { width: number; height: number } {
  const vb = /viewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(svg);
  if (vb) return { width: parseFloat(vb[1]) || 1000, height: parseFloat(vb[2]) || 1000 };
  const w = /\swidth\s*=\s*["']([\d.]+)/i.exec(svg), h = /\sheight\s*=\s*["']([\d.]+)/i.exec(svg);
  return { width: w ? parseFloat(w[1]) : 1000, height: h ? parseFloat(h[1]) : 1000 };
}

const NAMED: Record<string, string> = { black: '#000000', white: '#FFFFFF', red: '#FF0000', green: '#008000', blue: '#0000FF', yellow: '#FFFF00', orange: '#FFA500', purple: '#800080', gray: '#808080', grey: '#808080', navy: '#000080', silver: '#C0C0C0', gold: '#FFD700', teal: '#008080', maroon: '#800000' };
function parseColour(v: string): string | null {
  const s = v.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  const rgb = /^rgba?\(\s*([\d.]+)%?\s*,\s*([\d.]+)%?\s*,\s*([\d.]+)%?/.exec(s);
  if (rgb) return rgbToHex([+rgb[1], +rgb[2], +rgb[3]]);
  return NAMED[s] ?? null;
}

export interface VariantPalette { dark: string; mono: string }
export function variantPalette(p: BrandProfile): VariantPalette {
  const primary = brandColour(p, 'primary');
  const text = p.colours.find((c) => c.role === 'text')?.hex;
  const darkest = [...p.colours].sort((a, b) => luminance(hexToRgb(a.hex)) - luminance(hexToRgb(b.hex)))[0]?.hex;
  return { dark: text ?? darkest ?? '#111111', mono: primary };
}

/** What one colour becomes in a variation. */
export function variantColour(hex: string, variant: LogoVariant, palette: VariantPalette): string {
  const lum = luminance(hexToRgb(hex));
  switch (variant) {
    case 'colour': return hex;
    case 'light': return lum < 0.18 ? '#FFFFFF' : hex;
    case 'dark': return lum > 0.85 ? palette.dark : hex;
    case 'mono': return lum > 0.9 ? hex : palette.mono;
    case 'black': return lum > 0.9 ? hex : '#000000';
    case 'white': return '#FFFFFF';
  }
}

const COLOUR_PROPS = ['fill', 'stroke', 'stop-color', 'color', 'flood-color'];
function mapCssColours(css: string, map: (hex: string) => string): string {
  return css.replace(/(fill|stroke|stop-color|color|flood-color)\s*:\s*([^;}"']+)/gi, (whole, prop: string, value: string) => {
    const c = parseColour(value);
    return c ? `${prop}:${map(c)}` : whole;
  });
}

/** Recolours an SVG for a variation. Raster images inside it are tinted with a filter. */
export function recolourSvg(svg: string, variant: LogoVariant, palette: VariantPalette): string {
  if (variant === 'colour') return svg;
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  const map = (hex: string) => variantColour(hex, variant, palette);
  const visit = (el: Element) => {
    for (const prop of COLOUR_PROPS) {
      const v = el.getAttribute(prop);
      const c = v ? parseColour(v) : null;
      if (c) el.setAttribute(prop, map(c));
    }
    const style = el.getAttribute('style');
    if (style) el.setAttribute('style', mapCssColours(style, map));
    if (el.localName === 'style') el.textContent = mapCssColours(el.textContent ?? '', map);
    for (const child of [...el.children]) visit(child);
  };
  visit(root);
  // Shapes with no fill of their own are black by default.
  if (!root.getAttribute('fill')) root.setAttribute('fill', map('#000000'));
  const flat = variant === 'mono' || variant === 'white' || variant === 'black';
  const images = [...root.getElementsByTagName('image')];
  if (flat && images.length) {
    const [r, g, b] = hexToRgb(variant === 'mono' ? palette.mono : variant === 'white' ? '#FFFFFF' : '#000000').map((n) => (n / 255).toFixed(4));
    let defs = root.getElementsByTagName('defs')[0];
    if (!defs) { defs = doc.createElementNS(SVG_NS, 'defs'); root.insertBefore(defs, root.firstChild); }
    const filter = doc.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', 'kw-variant-tint');
    const m = doc.createElementNS(SVG_NS, 'feColorMatrix');
    m.setAttribute('type', 'matrix');
    m.setAttribute('values', `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0`);
    filter.appendChild(m);
    defs.appendChild(filter);
    for (const img of images) img.setAttribute('filter', 'url(#kw-variant-tint)');
  }
  return new XMLSerializer().serializeToString(root);
}

/** Pixels of a PNG logo for a variation (RGBA in place). */
export function recolourPixels(data: Uint8ClampedArray, variant: LogoVariant, palette: VariantPalette): void {
  if (variant === 'colour') return;
  const cache = new Map<number, [number, number, number]>();
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    let out = cache.get(key);
    if (!out) {
      out = hexToRgb(variantColour(rgbToHex([data[i], data[i + 1], data[i + 2]]), variant, palette));
      cache.set(key, out);
    }
    data[i] = out[0]; data[i + 1] = out[1]; data[i + 2] = out[2];
  }
}

/** The tight box around visible pixels, or null when the image is empty. */
export function alphaBounds(data: Uint8ClampedArray, width: number, height: number, threshold = 8): { x: number; y: number; width: number; height: number } | null {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] > threshold) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Makes a plain light background transparent, working inwards from the edges. */
export function removeBackgroundPixels(data: Uint8ClampedArray, width: number, height: number, tolerance = 24): number {
  const at = (x: number, y: number) => (y * width + x) * 4;
  const [br, bg, bb] = [data[0], data[1], data[2]];
  const close = (i: number) => data[i + 3] > 0 && Math.abs(data[i] - br) <= tolerance && Math.abs(data[i + 1] - bg) <= tolerance && Math.abs(data[i + 2] - bb) <= tolerance;
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  for (let x = 0; x < width; x++) { stack.push(x, 0, x, height - 1); }
  for (let y = 0; y < height; y++) { stack.push(0, y, width - 1, y); }
  let cleared = 0;
  while (stack.length) {
    const y = stack.pop()!, x = stack.pop()!;
    const k = y * width + x;
    if (seen[k]) continue;
    seen[k] = 1;
    const i = at(x, y);
    if (!close(i)) continue;
    data[i + 3] = 0; cleared++;
    if (x > 0) stack.push(x - 1, y); if (x < width - 1) stack.push(x + 1, y);
    if (y > 0) stack.push(x, y - 1); if (y < height - 1) stack.push(x, y + 1);
  }
  return cleared;
}

/** Logo Designer artwork for a layout, as SVG. */
export function designLogoSvg(design: LogoDesign, layout: LogoLayout): string {
  const d = normalizeLogo(design);
  if (layout === 'symbol') {
    return `<svg xmlns="${SVG_NS}" width="200" height="200" viewBox="-100 -100 200 200" role="img" aria-label="${d.name.replace(/[<>&"']/g, '')} symbol"><g transform="rotate(${d.rotation})" fill="${d.accent}">${logoMarkSvg(d)}</g></svg>`;
  }
  return logoSvg({ ...d, layout: layout === 'stacked' ? 'stacked' : 'horizontal', transparent: true });
}

/**
 * The file for one logo layout and variation: a file the user supplied for that variation,
 * else their file for the layout recoloured, else the Logo Designer drawing recoloured.
 * PNGs are returned unrecoloured here; the browser helpers below recolour their pixels.
 */
export function resolveLogo(set: LogoSet, layout: LogoLayout, variant: LogoVariant, palette: VariantPalette): (LogoSource & { needsPixelVariant?: LogoVariant }) | null {
  const override = set.overrides[`${layout}:${variant}`];
  if (override) return override;
  const fallbackOrder: LogoLayout[] = layout === 'symbol' ? ['symbol'] : [layout, layout === 'horizontal' ? 'stacked' : 'horizontal'];
  for (const l of fallbackOrder) {
    const src = set.sources[l];
    if (!src) continue;
    if (src.kind === 'svg') return { ...src, data: recolourSvg(src.data, variant, palette) };
    return { ...src, ...(variant !== 'colour' ? { needsPixelVariant: variant } : {}) };
  }
  if (set.design) {
    const svg = recolourSvg(designLogoSvg(set.design, layout), variant, palette);
    const size = svgSize(svg);
    return { kind: 'svg', data: svg, width: size.width, height: size.height, name: `${set.design.name} ${layout}` };
  }
  return null;
}

export function hasLogo(p: BrandProfile, role: LogoRole): boolean {
  const s = p.logos[role];
  return Boolean(s.design || Object.keys(s.sources).length || Object.keys(s.overrides).length);
}

/* ---------- Browser helpers (canvas) ---------- */

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export async function loadImage(src: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  await img.decode();
  return img;
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('This browser cannot draw images.');
  return { c, ctx };
}

/** Draws any logo source to a PNG of the given width (height follows the shape). */
export async function logoToCanvas(src: LogoSource & { needsPixelVariant?: LogoVariant }, width: number, palette?: VariantPalette): Promise<HTMLCanvasElement> {
  const img = await loadImage(src.kind === 'svg' ? svgDataUrl(src.data) : src.data);
  const ratio = (src.height || img.naturalHeight || 1) / (src.width || img.naturalWidth || 1);
  const { c, ctx } = canvas(width, width * ratio);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if (src.needsPixelVariant && palette) {
    const px = ctx.getImageData(0, 0, c.width, c.height);
    recolourPixels(px.data, src.needsPixelVariant, palette);
    ctx.putImageData(px, 0, 0);
  }
  return c;
}

/** Trims transparent edges from a canvas. */
export function cropCanvas(c: HTMLCanvasElement, padding = 0): HTMLCanvasElement {
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const b = alphaBounds(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  if (!b) return c;
  const out = canvas(b.width + padding * 2, b.height + padding * 2);
  out.ctx.drawImage(c, b.x, b.y, b.width, b.height, padding, padding, b.width, b.height);
  return out.c;
}

/** Tightens an SVG's viewBox to its visible drawing (measured by drawing it). */
export async function cropSvg(svg: string): Promise<string> {
  const size = svgSize(svg);
  const scale = 1200 / Math.max(size.width, size.height);
  const img = await loadImage(svgDataUrl(svg));
  const { c, ctx } = canvas(size.width * scale, size.height * scale);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const b = alphaBounds(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  if (!b) return svg;
  const vb = /viewBox\s*=\s*["']\s*([-\d.e]+)[\s,]+([-\d.e]+)/i.exec(svg);
  const ox = vb ? parseFloat(vb[1]) : 0, oy = vb ? parseFloat(vb[2]) : 0;
  const pad = 1 / scale;
  const x = ox + b.x / scale - pad, y = oy + b.y / scale - pad, w = b.width / scale + pad * 2, h = b.height / scale + pad * 2;
  const r = (n: number) => Math.round(n * 100) / 100;
  return svg.replace(/<svg\b[^>]*>/i, (tag) => tag
    .replace(/\sviewBox\s*=\s*["'][^"']*["']/i, '').replace(/\swidth\s*=\s*["'][^"']*["']/i, '').replace(/\sheight\s*=\s*["'][^"']*["']/i, '')
    .replace(/<svg/i, `<svg viewBox="${r(x)} ${r(y)} ${r(w)} ${r(h)}" width="${r(w)}" height="${r(h)}"`));
}

export const canvasPng = (c: HTMLCanvasElement) => c.toDataURL('image/png');
export async function canvasBlob(c: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image.'))), type, quality));
}

/** Reads an uploaded SVG, PNG, JPEG, WebP or PDF logo as a logo source. */
export async function readLogoFile(file: File, options: { removeBackground?: boolean } = {}): Promise<LogoSource> {
  if (file.size > 8 * 1024 * 1024) throw new Error('Choose a logo file smaller than 8 MB.');
  const name = file.name.slice(0, 120);
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const svg = sanitizeSvg(await file.text());
    const size = svgSize(svg);
    return { kind: 'svg', data: svg, width: size.width, height: size.height, name };
  }
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const png = await pdfFirstPagePng(bytes);
    const pdf = `data:application/pdf;base64,${toBase64(bytes)}`;
    if (pdf.length > 5_600_000) throw new Error('Choose a PDF logo smaller than 4 MB.');
    return { kind: 'pdf', data: png.data, pdf, width: png.width, height: png.height, name };
  }
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose an SVG, PNG, JPEG, WebP or PDF logo.');
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 40_000_000) throw new Error('Choose an image smaller than 40 megapixels.');
    const scale = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
    const { c, ctx } = canvas(bitmap.width * scale, bitmap.height * scale);
    ctx.drawImage(bitmap, 0, 0, c.width, c.height);
    if (options.removeBackground) {
      const px = ctx.getImageData(0, 0, c.width, c.height);
      removeBackgroundPixels(px.data, c.width, c.height);
      ctx.putImageData(px, 0, 0);
    }
    const out = cropCanvas(c);
    const data = canvasPng(out);
    if (data.length > 5_600_000) throw new Error('This image is too large once converted. Try a smaller file.');
    return { kind: 'png', data, width: out.width, height: out.height, name };
  } finally { bitmap.close(); }
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
}
export function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** The first page of a PDF logo, drawn at up to 2000 px with a transparent background. */
async function pdfFirstPagePng(bytes: Uint8Array): Promise<{ data: string; width: number; height: number }> {
  const { loadPdfRuntime } = await import('../pdfRuntime');
  const pdfjs = await loadPdfRuntime();
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(8, 2000 / Math.max(base.width, base.height)) });
    const { c, ctx } = canvas(viewport.width, viewport.height);
    await page.render({ canvas: c, canvasContext: ctx, viewport, background: 'rgba(0,0,0,0)' }).promise;
    const px = ctx.getImageData(0, 0, c.width, c.height);
    if (!alphaBounds(px.data, c.width, c.height)) throw new Error('The PDF’s first page is empty.');
    // PDFs usually have a white page: make it transparent so the logo can sit on any colour.
    if (px.data[3] === 255) { removeBackgroundPixels(px.data, c.width, c.height, 6); ctx.putImageData(px, 0, 0); }
    const out = cropCanvas(c);
    return { data: canvasPng(out), width: out.width, height: out.height };
  } finally { await doc.cleanup(); }
}
