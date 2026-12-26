/**
 * KaiPresent exports that need no new libraries: slides as a PDF, a handout PDF with speaker
 * notes, slide pictures (PNG or JPEG, zipped when there are several) and a text outline.
 * Every file is checked after it is made (a PDF must open and have the right number of pages),
 * so a failed export is reported rather than handed over as an empty or broken file.
 */
import { PDFDocument } from 'pdf-lib';
import { makeImage, makeShape, makeText, walk, type Artboard, type Design, type TextNode } from '../design/model';
import { metaOf, visibleSlides, type Presentation } from './model';

export type SlideScope = 'all' | 'shown' | 'current';
export interface ExportedFile { name: string; blob: Blob; note?: string }

const safeName = (s: string) => s.replace(/[<>:"/\\|?*\p{Cc}]+/gu, '-').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Presentation';
export const fileName = (p: Presentation, ext: string, suffix = '') => `${safeName(p.name)}${suffix}.${ext}`;

export function slidesIn(p: Presentation, scope: SlideScope, currentId?: string): Artboard[] {
  if (scope === 'current') return p.deck.artboards.filter((a) => a.id === currentId);
  return scope === 'shown' ? visibleSlides(p) : p.deck.artboards;
}

/** The slide's title: its title placeholder, else its first line of text, else its name. */
export function slideTitle(p: Presentation, a: Artboard): string {
  const roles = metaOf(p, a.id).roles ?? {};
  let first: TextNode | null = null, title: TextNode | null = null;
  walk(a.children, (n) => {
    if (n.type !== 'text' || n.locked) return;
    if (!title && roles[n.id] === 'title') title = n;
    if (!first) first = n;
  });
  const t = (title ?? first) as TextNode | null;
  return (t?.text.split('\n')[0].trim() || a.name).slice(0, 200);
}

/** Every line of text on a slide except its title and the repeated footer and number. */
export function slideBody(p: Presentation, a: Artboard): string[] {
  const roles = metaOf(p, a.id).roles ?? {};
  const title = slideTitle(p, a);
  const out: string[] = [];
  walk(a.children, (n) => {
    if (n.type !== 'text' || n.id.includes('-kpm-')) return;
    const r = roles[n.id];
    if (r === 'title' || r === 'footer' || r === 'number') return;
    for (const raw of n.text.split('\n')) {
      const depth = /^\t*/.exec(raw)![0].length;
      const line = raw.trim();
      if (!line || line === title) continue;
      out.push(n.list ? `${'  '.repeat(depth)}- ${line}` : line);
    }
  });
  return out;
}

/** A plain-text outline (Markdown): slide titles as headings, their text, and optionally the notes. */
export function presentationOutline(p: Presentation, slides: Artboard[], withNotes: boolean): string {
  const parts = [`# ${p.name}`, ''];
  slides.forEach((a, i) => {
    parts.push(`## ${i + 1}. ${slideTitle(p, a)}`, '');
    const body = slideBody(p, a);
    if (body.length) parts.push(...body, '');
    const notes = metaOf(p, a.id).notes.trim();
    if (withNotes && notes) parts.push('> Notes:', ...notes.split('\n').map((l) => `> ${l}`), '');
  });
  return parts.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

async function checkPdf(bytes: Uint8Array, pages: number): Promise<void> {
  const doc = await PDFDocument.load(bytes).catch(() => null);
  if (!doc) throw new Error('The PDF could not be checked after it was made, so it was not saved. Please try again.');
  if (doc.getPageCount() !== pages) throw new Error(`The PDF has ${doc.getPageCount()} pages instead of ${pages}, so it was not saved.`);
}

/** Slides as a PDF, one page per slide at the slide's size, text kept as real text. */
export async function slidesPdf(p: Presentation, slides: Artboard[]): Promise<ExportedFile> {
  if (!slides.length) throw new Error('There are no slides to export.');
  const { designPdf } = await import('../design/designExport');
  const design: Design = { ...p.deck, artboards: slides };
  const { bytes, substitutions, appearance } = await designPdf(design, { artboardIds: slides.map((a) => a.id), text: 'embed' }, { title: p.name, author: p.author || undefined });
  await checkPdf(bytes, slides.length);
  const note = [substitutions.length ? `Fonts replaced: ${substitutions.join(', ')}.` : '', appearance.length ? `${appearance.length} object${appearance.length === 1 ? '' : 's'} with effects placed as pictures.` : ''].filter(Boolean).join(' ');
  return { name: fileName(p, 'pdf'), blob: new Blob([bytes.slice().buffer], { type: 'application/pdf' }), note: note || undefined };
}

const A4 = { w: 595.28, h: 841.89 };
/** Handout pages: one A4 page per slide, the slide at the top and its speaker notes below as real text. */
export function handoutPages(p: Presentation, slides: Artboard[], pictures: string[]): Artboard[] {
  const m = 48, w = A4.w - m * 2;
  return slides.map((a, i) => {
    const h = (w * a.h) / a.w;
    const children = [
      makeText(`${i + 1}. ${slideTitle(p, a)}`, { x: m, y: m - 8, w, h: 20 }, { fontSize: 11, fontWeight: 600, colour: '#333333', fontFamily: 'Inter' }),
      { ...makeImage(pictures[i], { x: m, y: m + 18, w, h }, Math.round(a.w * 2), Math.round(a.h * 2), `Slide ${i + 1}`), fit: 'fill' as const, alt: `Slide ${i + 1}: ${slideTitle(p, a)}` },
      makeShape('rect', { x: m, y: m + 18, w, h }, null, '#BBBBBB'),
    ] as Artboard['children'];
    const notes = metaOf(p, a.id).notes.trim();
    const top = m + 18 + h + 22;
    children.push(makeText(notes ? `Notes\n${notes}` : 'Notes\n—', { x: m, y: top, w, h: A4.h - top - m }, { fontSize: 11, colour: '#222222', fontFamily: 'Inter', lineHeight: 1.45 }));
    return { id: `handout-${a.id}`, name: `Slide ${i + 1}`, x: 0, y: 0, w: A4.w, h: A4.h, background: '#FFFFFF', unit: 'pt' as const, bleed: 0, safe: 0, children };
  });
}

export async function handoutPdf(p: Presentation, slides: Artboard[]): Promise<ExportedFile> {
  if (!slides.length) throw new Error('There are no slides to export.');
  const { artboardCanvas, designPdf } = await import('../design/designExport');
  const pictures: string[] = [];
  for (const a of slides) {
    const k = 1400 / a.w;
    pictures.push((await artboardCanvas(a, { w: Math.round(a.w * k), h: Math.round(a.h * k) })).toDataURL('image/jpeg', 0.9));
  }
  const pages = handoutPages(p, slides, pictures);
  const design: Design = { ...p.deck, artboards: pages };
  const { bytes } = await designPdf(design, { artboardIds: pages.map((a) => a.id), text: 'embed' }, { title: `${p.name} (handout)`, author: p.author || undefined });
  await checkPdf(bytes, pages.length);
  return { name: fileName(p, 'pdf', ' (handout with notes)'), blob: new Blob([bytes.slice().buffer], { type: 'application/pdf' }) };
}

/** Slide pictures: one file for one slide, a ZIP of numbered files for several. */
export async function slidePictures(p: Presentation, slides: Artboard[], kind: 'png' | 'jpeg', width = 1920): Promise<ExportedFile> {
  if (!slides.length) throw new Error('There are no slides to export.');
  const { artboardCanvas } = await import('../design/designExport');
  const ext = kind === 'png' ? 'png' : 'jpg';
  const files: Array<{ name: string; blob: Blob }> = [];
  for (const [i, a] of slides.entries()) {
    const c = await artboardCanvas(a, { w: width, h: Math.round((width * a.h) / a.w) });
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, `image/${kind}`, 0.92));
    if (!blob || !blob.size) throw new Error(`Slide ${i + 1} could not be drawn, so nothing was saved.`);
    files.push({ name: `${String(i + 1).padStart(2, '0')} ${safeName(a.name)}.${ext}`, blob });
  }
  if (files.length === 1) return { name: `${safeName(p.name)} - ${files[0].name}`, blob: files[0].blob };
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const f of files) zip.file(f.name, f.blob);
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
  return { name: fileName(p, 'zip', ` (${ext.toUpperCase()} slides)`), blob };
}
