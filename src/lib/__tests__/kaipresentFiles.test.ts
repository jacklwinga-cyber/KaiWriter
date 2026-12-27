import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { presentationFromTemplate } from '../present/templates';
import { SLIDE_SIZES, metaOf, updateSlideMeta, type Presentation } from '../present/model';
import { applyMaster, DEFAULT_MASTER } from '../present/layouts';
import { canvasMeasure } from '../design/render';
import { makeImage, makeShape, makeText, type DesignNode } from '../design/model';
import { presentationPptx, textRuns, flattenReason } from '../present/pptxExport';
import { readNativeFile, writeNativeFile } from '../present/nativeFile';
import { handoutPages, presentationOutline, slideTitle } from '../present/exportPresentation';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const big = PNG + 'A'.repeat(0); // tiny, but enough for the package
const fit = (n: DesignNode) => n;

function deck(): Presentation {
  let p = presentationFromTemplate('renovation-proposal', SLIDE_SIZES[0], fit as never)!;
  p = updateSlideMeta(p, [p.deck.artboards[2].id], { notes: 'Mention the underfloor heating.' });
  p = updateSlideMeta(p, [p.deck.artboards[1].id], { hidden: true });
  p = applyMaster({ ...p, master: { ...DEFAULT_MASTER, footer: 'Example Builders', showFooter: true, showNumber: true } });
  const a = p.deck.artboards[5];
  const extra: DesignNode[] = [
    { ...makeImage(big, { x: 40, y: 40, w: 100, h: 60 }, 1, 1, 'Site photo'), fit: 'cover', alt: 'Finished kitchen' },
    { ...makeShape('rect', { x: 200, y: 40, w: 100, h: 60 }, '#3366CC'), radius: 8 },
    { ...makeShape('star', { x: 320, y: 40, w: 60, h: 60 }, '#FFAA00') },
    { ...makeShape('ellipse', { x: 400, y: 40, w: 60, h: 60 }, '#22AA66'), effects: [{ id: 'e', kind: 'dropShadow', on: true, colour: '#000000', opacity: 0.4, blur: 6, spread: 0, dx: 2, dy: 2 } as never] },
  ];
  return { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((x) => (x.id === a.id ? { ...x, children: [...x.children, ...extra] } : x)) } };
}

const bytesOf = (blob: Blob) => new Promise<ArrayBuffer>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as ArrayBuffer); fr.onerror = rej; fr.readAsArrayBuffer(blob); });
async function unzip(blob: Blob) { return JSZip.loadAsync(await bytesOf(blob)); }

describe('PowerPoint export', () => {
  it('keeps slides, text, bullets, notes, hidden slides, pictures, shapes and the size as editable PowerPoint parts', async () => {
    const p = deck();
    const rastered: string[] = [];
    const r = await presentationPptx(p, { rasterise: async (n) => { rastered.push(n.name); return { png: Uint8Array.from(atob(PNG.split(',')[1]), (c) => c.charCodeAt(0)), box: { x: n.x, y: n.y, w: n.w, h: n.h } }; } });
    expect(r.name).toBe('Renovation proposal.pptx');
    // KP_PPTX_OUT=<path> keeps the file, for opening in a real presentation app.
    if (process.env.KP_PPTX_OUT) (await import('node:fs')).writeFileSync(process.env.KP_PPTX_OUT, new Uint8Array(await bytesOf(r.blob)));
    const zip = await unzip(r.blob);
    const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    expect(slides).toHaveLength(p.deck.artboards.length);
    const pres = await zip.file('ppt/presentation.xml')!.async('string');
    // 960 × 540 points = 13.333 × 7.5 inches = 12192000 × 6858000 EMU, PowerPoint's own widescreen size.
    expect(pres).toMatch(/<p:sldSz cx="12192000" cy="6858000"/);
    const s1 = await zip.file('ppt/slides/slide1.xml')!.async('string');
    expect(s1).toContain('Kitchen and bathroom renovation');
    const s2 = await zip.file('ppt/slides/slide2.xml')!.async('string');
    expect(s2).toMatch(/<p:sld[^>]*show="0"/);
    const s3 = await zip.file('ppt/slides/slide3.xml')!.async('string');
    expect(s3).toContain('Strip out and dispose of old units');
    expect(s3).toContain('<a:buChar char="&#x2013;"/>');
    expect(s3).toContain('lang="en-GB"');
    expect(s3).toMatch(/lvl="1"/);
    expect(s3).toContain('Example Builders');
    const notes = Object.keys(zip.files).filter((f) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(f));
    const noteText = (await Promise.all(notes.map((f) => zip.file(f)!.async('string')))).join('');
    expect(noteText).toContain('Mention the underfloor heating.');
    const s6 = await zip.file('ppt/slides/slide6.xml')!.async('string');
    expect(s6).toContain('descr="Finished kitchen"');
    expect(s6).toContain('<a:srcRect');
    expect(s6).toContain('prstGeom prst="roundRect"');
    expect(s6).toContain('<a:custGeom>');
    expect(Object.keys(zip.files).some((f) => f.startsWith('ppt/media/'))).toBe(true);
    // Only the object with a shadow became a picture, and the report says so.
    expect(rastered).toEqual(['Ellipse']);
    expect(r.report.some((l) => /Slide 6: “Ellipse” is a picture in PowerPoint because it uses effects/.test(l))).toBe(true);
    expect(r.report.some((l) => /may not be installed/.test(l))).toBe(true);
  });

  it('turns rich text into runs and keeps nesting and numbering', () => {
    const t = { ...makeText('Kitchen\n\tUnits\nBathroom', { x: 0, y: 0, w: 100, h: 100 }, { fontSize: 20, list: 'number' }), runs: [{ start: 0, end: 7, weight: 700 }] };
    const runs = textRuns(t);
    expect(runs.map((r) => r.text)).toEqual(['Kitchen', 'Units', 'Bathroom']);
    expect(runs[0].options!.bold).toBe(true);
    expect(runs[1].options!.bold).toBe(false);
    expect(runs[1].options!.indentLevel).toBe(1);
    expect(runs[1].options!.bullet).toMatchObject({ type: 'number', numberType: 'alphaLcPeriod' });
    expect(runs[0].options!.breakLine).toBe(true);
    expect(runs[2].options!.breakLine).toBeUndefined();
  });

  it('only flattens what PowerPoint cannot draw', () => {
    expect(flattenReason(makeShape('rect', { x: 0, y: 0, w: 1, h: 1 }))).toBeNull();
    expect(flattenReason({ ...makeText('a', { x: 0, y: 0, w: 1, h: 1 }), textPath: { kind: 'arc', bend: 40 } })).toBe('text along a curve');
    expect(flattenReason({ ...makeShape('rect', { x: 0, y: 0, w: 1, h: 1 }), blend: 'multiply' })).toBe('the multiply blend mode');
  });
});

describe('KaiPresent file', () => {
  it('saves and opens a presentation with its pictures, notes and roles, as a new copy', async () => {
    const p = deck();
    const blob = await writeNativeFile(p);
    const zip = await unzip(blob);
    expect(await zip.file('mimetype')!.async('string')).toBe('application/vnd.kaiwriter.kaipresent+zip');
    expect(zip.file('presentation.json')).toBeTruthy();
    const back = await readNativeFile(blob);
    expect(back.warnings).toEqual([]);
    const q = back.presentation;
    expect(q.id).not.toBe(p.id);
    expect(q.deck.artboards).toHaveLength(p.deck.artboards.length);
    expect(q.deck.artboards.map((a) => a.name)).toEqual(p.deck.artboards.map((a) => a.name));
    expect(metaOf(q, q.deck.artboards[2].id).notes).toBe('Mention the underfloor heating.');
    expect(metaOf(q, q.deck.artboards[1].id).hidden).toBe(true);
    expect(Object.keys(metaOf(q, q.deck.artboards[0].id).roles ?? {})).not.toHaveLength(0);
    expect(q.master?.footer).toBe('Example Builders');
  });

  it('refuses files that are not presentations or that try to escape their folder', async () => {
    await expect(readNativeFile(new Blob(['not a zip']))).rejects.toThrow(/not a KaiPresent file/);
    const z = new JSZip();
    z.file('../evil.txt', 'x');
    z.file('presentation.json', '{}');
    await expect(readNativeFile(await z.generateAsync({ type: 'blob' }))).rejects.toThrow(/unsafe paths/);
    const z2 = new JSZip();
    z2.file('presentation.json', JSON.stringify({ format: 'something-else' }));
    await expect(readNativeFile(await z2.generateAsync({ type: 'blob' }))).rejects.toThrow(/does not hold a KaiPresent presentation/);
  });
});

describe('Outline and handout', () => {
  it('writes slide titles, nested text and notes; leaves out footers and numbers', () => {
    const p = deck();
    const md = presentationOutline(p, p.deck.artboards.slice(0, 3), true);
    expect(md).toMatch(/^# Renovation proposal/);
    expect(md).toContain('## 3. Scope of works');
    expect(md).toContain('- Kitchen');
    expect(md).toContain('  - Strip out and dispose of old units');
    expect(md).toContain('> Mention the underfloor heating.');
    expect(md).not.toContain('Example Builders');
    expect(slideTitle(p, p.deck.artboards[0])).toBe('Kitchen and bathroom renovation');
  });
  it('lays out one A4 page per slide with the notes as text', () => {
    const p = deck();
    const pages = handoutPages(p, p.deck.artboards.slice(2, 3), [PNG]);
    expect(pages).toHaveLength(1);
    expect(pages[0].w).toBeCloseTo(595.28);
    const texts = pages[0].children.filter((n) => n.type === 'text').map((n) => (n as { text: string }).text);
    expect(texts[0]).toBe('1. Scope of works');
    expect(texts[1]).toBe('Notes\nMention the underfloor heating.');
    expect(canvasMeasure).toBeTypeOf('function');
  });
});
