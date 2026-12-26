/** Turning library items and picture files into slide objects (the same results as KaiStudio's library). */
import { makeImage, makeShape, makeText, type Artboard, type Box, type DesignNode } from '../../lib/design/model';
import type { BrandProfile } from '../../lib/brand/brandProfile';
import { canvasPng, loadImage, logoToCanvas, resolveLogo, sanitizeSvg, svgDataUrl, svgSize, variantPalette } from '../../lib/brand/logoArt';
import type { LibraryItem } from '../design/LibraryPanel';

export const MAX_IMAGE_BYTES = 15_000_000;

const place = (a: Artboard, w: number, h: number, at?: { x: number; y: number }): Box => {
  const cx = at?.x ?? a.w / 2, cy = at?.y ?? a.h / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
};
const readAsDataUrl = (file: File) => new Promise<string>((ok, fail) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => fail(r.error); r.readAsDataURL(file); });

/** The object a library item makes on a slide (null for a colour, which applies to the selection instead). */
export async function nodeForItem(item: LibraryItem, a: Artboard, brand: BrandProfile | null, at?: { x: number; y: number }): Promise<DesignNode | null> {
  const unit = Math.min(a.w, a.h);
  const accent = brand?.colours.find((c) => c.role === 'primary')?.hex ?? brand?.colours[0]?.hex ?? '#4472C4';
  if (item.kind === 'shape') {
    const s = unit * 0.3;
    return makeShape(item.shape, place(a, item.shape === 'line' ? s * 1.5 : s, item.shape === 'line' ? 0 : s, at), accent);
  }
  if (item.kind === 'text') {
    const f = brand?.typography[item.style];
    // Slide-sized text: headings at about a tenth of the slide height, body text readable from the back of a room.
    const size = f?.sizePt ? Math.max(f.sizePt, item.style === 'heading' ? 32 : 18) : (item.style === 'heading' ? Math.round(a.h * 0.075) : item.style === 'body' ? Math.round(a.h * 0.036) : Math.round(a.h * 0.028));
    const text = item.style === 'heading' ? 'Click twice to add a title' : item.style === 'body' ? 'Click twice to add text' : 'LABEL';
    const ink = brand?.colours.find((c) => c.role === 'text')?.hex ?? '#111111';
    const h = size * (item.style === 'body' ? 3.2 : 1.4);
    // Without a drop point, titles go near the top and body text below them, as on a title-and-content slide.
    const spot = at ?? { x: a.w / 2, y: item.style === 'heading' ? a.h * 0.14 + h / 2 : item.style === 'body' ? a.h * 0.32 + h / 2 : a.h * 0.08 };
    return makeText(text, place(a, a.w * 0.84, h, spot), {
      fontSize: size, fontFamily: f?.family ?? 'Inter', fontWeight: f?.weight ?? (item.style === 'heading' ? 700 : 400), italic: f?.style === 'italic',
      lineHeight: f?.lineHeight ?? 1.2, letterSpacing: f?.letterSpacing ?? 0, transform: f?.transform ?? (item.style === 'accent' ? 'uppercase' : 'none'), colour: ink,
      name: item.style === 'heading' ? 'Title' : item.style === 'body' ? 'Text' : 'Label',
    });
  }
  if (item.kind === 'image') {
    const img = brand?.imagery.find((x) => x.id === item.id);
    if (!img) return null;
    const el = await loadImage(img.data);
    const k = Math.min(1, (unit * 0.6) / Math.max(el.naturalWidth, el.naturalHeight));
    return makeImage(img.data, place(a, el.naturalWidth * k, el.naturalHeight * k, at), el.naturalWidth, el.naturalHeight, img.name);
  }
  if (item.kind === 'logo' && brand) {
    const palette = variantPalette(brand);
    const src = resolveLogo(brand.logos[item.role], item.layout, item.variant, palette);
    if (!src) return null;
    let url: string; let w: number; let h: number;
    if (src.kind === 'svg' && !src.needsPixelVariant) { url = svgDataUrl(src.data); const s = svgSize(src.data); w = s.width; h = s.height; }
    else { const c = await logoToCanvas(src, Math.min(2400, Math.max(800, src.width || 400)), palette); url = canvasPng(c); w = c.width; h = c.height; }
    const k = (unit * 0.3) / Math.max(w, h);
    return makeImage(url, place(a, w * k, h * k, at), w, h, `${brand.name} logo`);
  }
  return null;
}

/** One picture file, checked (type and size) and, for SVG, cleaned. Throws a readable message. */
export async function readPicture(f: File): Promise<{ url: string; w: number; h: number }> {
  if (f.size > MAX_IMAGE_BYTES) throw new Error(`${f.name} is larger than 15 MB.`);
  let url: string;
  if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)) url = svgDataUrl(sanitizeSvg(await f.text()));
  else if (/^image\/(png|jpeg|webp)$/.test(f.type)) url = await readAsDataUrl(f);
  else throw new Error(`${f.name} is not a PNG, JPEG, WebP or SVG picture.`);
  const el = await loadImage(url);
  return { url, w: el.naturalWidth, h: el.naturalHeight };
}

/** Pictures from files, each checked (type and size) and SVGs cleaned. Problems are reported, not thrown. */
export async function nodesForFiles(files: File[], a: Artboard, at?: { x: number; y: number }): Promise<{ nodes: DesignNode[]; problems: string[] }> {
  const nodes: DesignNode[] = []; const problems: string[] = [];
  for (const f of files) {
    try {
      const { url, w, h } = await readPicture(f);
      const k = Math.min(1, Math.min(a.w * 0.7 / w, a.h * 0.7 / h));
      const off = nodes.length * 16;
      nodes.push(makeImage(url, place(a, w * k, h * k, at ? { x: at.x + off, y: at.y + off } : { x: a.w / 2 + off, y: a.h / 2 + off }), w, h, f.name.replace(/\.[^.]+$/, '').slice(0, 60)));
    } catch (e) { problems.push(e instanceof Error ? e.message : `Could not add ${f.name}.`); }
  }
  return { nodes, problems };
}
