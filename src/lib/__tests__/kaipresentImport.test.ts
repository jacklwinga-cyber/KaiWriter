import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { presentationFromTemplate } from '../present/templates';
import { SLIDE_SIZES, metaOf, updateSlideMeta, type Presentation } from '../present/model';
import { applyMaster, DEFAULT_MASTER } from '../present/layouts';
import { makeImage, type DesignNode, type TextNode } from '../design/model';
import { presentationPptx } from '../present/pptxExport';
import { readPptxFile, readPptxNamed } from '../present/pptxImport';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const fit = (n: DesignNode) => n;
const texts = (p: Presentation, i: number) => p.deck.artboards[i].children.filter((n): n is TextNode => n.type === 'text');
const allText = (p: Presentation, i: number) => texts(p, i).map((t) => t.text).join('\n');

function deck(): Presentation {
  let p = presentationFromTemplate('renovation-proposal', SLIDE_SIZES[0], fit as never)!;
  p = updateSlideMeta(p, [p.deck.artboards[2].id], { notes: 'Mention the underfloor heating.', transition: 'fade', advanceAfter: 8 });
  p = updateSlideMeta(p, [p.deck.artboards[1].id], { hidden: true });
  p = applyMaster({ ...p, master: { ...DEFAULT_MASTER, footer: 'Example Builders', showFooter: true, showNumber: true } });
  const a = p.deck.artboards[5];
  const pic = { ...makeImage(PNG, { x: 40, y: 40, w: 100, h: 60 }, 1, 1, 'Site photo'), alt: 'Finished kitchen' };
  return { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((x) => (x.id === a.id ? { ...x, children: [...x.children, pic] } : x)) } };
}
const asFile = (bytes: Uint8Array | ArrayBuffer, name: string) => new File([bytes as BlobPart], name, { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
const bytesOf = (blob: Blob) => new Promise<ArrayBuffer>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as ArrayBuffer); fr.onerror = rej; fr.readAsArrayBuffer(blob); });

describe('PowerPoint import', () => {
  it('brings back slides, size, text, bullets, notes, hidden slides, timings and pictures from a KaiPresent export', async () => {
    const src = deck();
    const out = await presentationPptx(src, { rasterise: async () => null });
    const { presentation: p, warnings } = await readPptxNamed(asFile(await bytesOf(out.blob), 'Renovation proposal.pptx'));
    expect(p.name).toBe('Renovation proposal');
    expect(p.deck.artboards).toHaveLength(src.deck.artboards.length);
    expect(p.size.w).toBeCloseTo(960, 0); expect(p.size.h).toBeCloseTo(540, 0); expect(p.size.id).toBe('wide');
    expect(allText(p, 0)).toContain('Kitchen and bathroom renovation');
    const scope = texts(p, 2).find((t) => t.text.includes('Kitchen'))!;
    expect(scope.list).toBe('bullet');
    expect(scope.text).toContain('\tStrip out and dispose of old units');
    expect(allText(p, 2)).toContain('Example Builders');
    expect(metaOf(p, p.deck.artboards[2].id)).toMatchObject({ notes: 'Mention the underfloor heating.', transition: 'fade', advanceAfter: 8 });
    expect(metaOf(p, p.deck.artboards[1].id).hidden).toBe(true);
    const img = p.deck.artboards[5].children.find((n) => n.type === 'image');
    expect(img && img.type === 'image' && img.alt).toBe('Finished kitchen');
    expect(p.deck.artboards[0].background).toBe(src.deck.artboards[0].background);
    expect(warnings, warnings.join(" | ")).toEqual([]);
  });

  it('reads a presentation saved by another app (LibreOffice Impress), with its placeholders and master styles', async () => {
    const bytes = readFileSync(join(__dirname, 'fixtures/pptx/libreoffice-renovation.pptx'));
    const { presentation: p } = await readPptxFile(asFile(new Uint8Array(bytes), 'x.pptx'));
    expect(p.deck.artboards.length).toBe(7);
    expect(allText(p, 0)).toContain('Kitchen and bathroom renovation');
    expect(allText(p, 2)).toContain('Strip out and dispose of old units');
    expect(allText(p, 4)).toContain('£28,400');
    expect(metaOf(p, p.deck.artboards[1].id).hidden).toBe(true);
    // Every text keeps a size and colour, and stays on the slide.
    for (const a of p.deck.artboards) for (const t of a.children.filter((n): n is TextNode => n.type === 'text')) {
      expect(t.fontSize).toBeGreaterThan(4);
      expect(t.colour).toMatch(/^#[0-9A-F]{6}$/i);
      expect(t.x).toBeGreaterThanOrEqual(-1); expect(t.x + t.w).toBeLessThanOrEqual(p.size.w + 1);
    }
  });

  it('reads a file made on PowerPoint’s own template: placeholders, levels, run colours, notes, a styled table, a picture and a chart placeholder', async () => {
    const bytes = readFileSync(join(__dirname, 'fixtures/pptx/powerpoint-template.pptx'));
    const { presentation: p, warnings } = await readPptxFile(asFile(new Uint8Array(bytes), 'x.pptx'));
    expect(p.size).toMatchObject({ id: 'standard', w: 720, h: 540 });
    const title = texts(p, 0)[0];
    expect(title).toMatchObject({ text: 'Quarterly review', fontSize: 44, fontFamily: 'Calibri', align: 'center' });
    const body = texts(p, 1).find((t) => t.list)!;
    expect(body.text).toBe('Revenue up 12%\n\tTwo new regions\nCosts held flat');
    expect(body.runs?.some((r) => r.colour === '#C02020' && r.weight === 700)).toBe(true);
    expect(metaOf(p, p.deck.artboards[1].id).notes).toBe('Pause for questions here.');
    const table = p.deck.artboards[2].children.find((n) => n.type === 'group' && n.name === 'Table');
    expect(table && table.type === 'group' && table.children.filter((n) => n.type === 'text').map((n) => (n as TextNode).text)).toEqual(['Region', 'Q1', 'Q2', 'North', '10', '12', 'South', '8', '9']);
    const img = p.deck.artboards[3].children.find((n) => n.type === 'image');
    expect(img && img.type === 'image' && img.alt).toBe('Company logo');
    expect(texts(p, 3).find((t) => t.text === 'Box')?.colour).toBe('#FFFFFF');
    expect(warnings.join(' ')).toMatch(/1 chart/);
    expect(warnings.join(' ')).not.toMatch(/embedded objects/);
  });

  it('refuses files that are not presentations, unsafe paths and XML entities, and reports what it leaves out', async () => {
    await expect(readPptxFile(asFile(new TextEncoder().encode('hello'), 'a.pptx'))).rejects.toThrow(/not a PowerPoint/);
    const z1 = new JSZip(); z1.file('ppt/presentation.xml', '<p:presentation/>'); z1.file('../evil.txt', 'x');
    await expect(readPptxFile(asFile(await z1.generateAsync({ type: 'uint8array' }), 'b.pptx'))).rejects.toThrow(/unsafe paths/);
    const z2 = new JSZip(); z2.file('word/document.xml', '<w/>');
    await expect(readPptxFile(asFile(await z2.generateAsync({ type: 'uint8array' }), 'c.pptx'))).rejects.toThrow(/not a PowerPoint presentation/);
    // An XML entity in a part is never expanded; the part is skipped and the user is told.
    const out = await presentationPptx(deck(), { rasterise: async () => null });
    const z3 = await JSZip.loadAsync(await bytesOf(out.blob));
    z3.file('ppt/slides/slide1.xml', '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e "boom">]><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">&e;</p:sld>');
    z3.file('ppt/vbaProject.bin', 'macro');
    const r = await readPptxFile(asFile(await z3.generateAsync({ type: 'uint8array' }), 'd.pptx'));
    expect(r.presentation.deck.artboards.length).toBe(6);
    expect(r.warnings.join(' ')).toMatch(/macros/);
    expect(r.warnings.join(' ')).toMatch(/Slide 1 could not be read/);
  });
});
