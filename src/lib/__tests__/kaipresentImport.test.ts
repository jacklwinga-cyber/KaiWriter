import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { presentationFromTemplate } from '../present/templates';
import { SLIDE_SIZES, metaOf, updateSlideMeta, type Presentation } from '../present/model';
import { applyMaster, DEFAULT_MASTER } from '../present/layouts';
import { makeImage, type DesignNode, type TextNode } from '../design/model';
import { makeDataBlock, newChart, newTable } from '../design/dataBlock';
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
    // The table comes in as an editable table, and the chart as an editable chart with its numbers.
    const table = p.deck.artboards[2].children.find((n) => n.type === 'group' && n.data?.kind === 'table');
    expect(table && table.type === 'group' && table.data).toMatchObject({ rows: [['Region', 'Q1', 'Q2'], ['North', '10', '12'], ['South', '8', '9']], header: true, banded: true, accent: '#4F81BD', fontSize: 18 });
    const chart = p.deck.artboards[3].children.find((n) => n.type === 'group' && n.data?.kind === 'chart');
    expect(chart && chart.type === 'group' && chart.data).toMatchObject({ chart: 'column', categories: ['Q1', 'Q2'], series: [{ name: 'Sales', values: [10, 12] }] });
    const img = p.deck.artboards[3].children.find((n) => n.type === 'image');
    expect(img && img.type === 'image' && img.alt).toBe('Company logo');
    expect(texts(p, 3).find((t) => t.text === 'Box')?.colour).toBe('#FFFFFF');
    expect(warnings.join(' ')).toMatch(/1 chart was brought in as an editable|1 chart was brought in as editable/);
    expect(warnings.join(' ')).not.toMatch(/embedded objects/);
  });

  it('sends tables and charts to PowerPoint as native, editable ones, and reads them back with their data', async () => {
    let p = deck();
    const table = makeDataBlock({ ...newTable(3, 3), rows: [['Room', 'Days', 'Cost'], ['Kitchen', '12', '£14,000'], ['Bathroom', '8', '£9,500']] }, { x: 60, y: 120, w: 500, h: 120 });
    const chart = makeDataBlock({ ...newChart('bar'), title: 'Days on site', format: 'gbp', categories: ['Kitchen', 'Bathroom'], series: [{ name: 'Cost', values: [14000, 9500], colour: '#2F6FDE' }] }, { x: 580, y: 120, w: 320, h: 240 });
    const pie = makeDataBlock({ ...newChart('doughnut'), categories: ['A', 'B', 'C'], series: [{ name: 'Share', values: [50, 30, 20], colour: '#E4572E' }], format: 'percent' }, { x: 60, y: 280, w: 240, h: 200 });
    const slide = p.deck.artboards[4];
    p = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((a) => (a.id === slide.id ? { ...a, children: [...a.children, table, chart, pie] } : a)) } };
    const out = await presentationPptx(p, { rasterise: async () => null });
    const zip = await JSZip.loadAsync(await bytesOf(out.blob));
    const xml = await zip.file('ppt/slides/slide5.xml')!.async('string');
    expect(xml).toContain('<a:tbl>');
    expect(xml).toContain('£14,000');
    // Cell margins stay small (PptxGenJS reads them in inches): 0.06 in = 54864 EMU.
    expect(xml).toMatch(/marL="54864"/);
    expect(xml).not.toMatch(/marL="3657600"/);
    const charts = Object.keys(zip.files).filter((f) => /^ppt\/charts\/chart\d+\.xml$/.test(f));
    expect(charts).toHaveLength(2);
    const bar = await zip.file(charts.find((f) => f.endsWith('chart1.xml')) ?? charts[0])!.async('string');
    expect(bar).toMatch(/<c:barDir val="bar"\/>/);
    expect(bar).toContain('Days on site');
    const back = (await readPptxFile(asFile(await bytesOf(out.blob), 'r.pptx'))).presentation.deck.artboards[4].children;
    const t2 = back.find((n) => n.type === 'group' && n.data?.kind === 'table');
    expect(t2 && t2.type === 'group' && t2.data && t2.data.kind === 'table' && t2.data.rows).toEqual([['Room', 'Days', 'Cost'], ['Kitchen', '12', '£14,000'], ['Bathroom', '8', '£9,500']]);
    const c2 = back.filter((n) => n.type === 'group' && n.data?.kind === 'chart').map((n) => (n.type === 'group' ? n.data : null));
    expect(c2).toEqual(expect.arrayContaining([
      expect.objectContaining({ chart: 'bar', title: 'Days on site', format: 'gbp', categories: ['Kitchen', 'Bathroom'], series: [expect.objectContaining({ name: 'Cost', values: [14000, 9500] })] }),
      expect.objectContaining({ chart: 'doughnut', format: 'percent', categories: ['A', 'B', 'C'], series: [expect.objectContaining({ colour: '#E4572E', values: [50, 30, 20] })] }),
    ]));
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
