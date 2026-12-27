/**
 * Real interoperability: KaiPresent's PowerPoint files opened by software KaiPresent did not
 * write. python-pptx reads every template's export; LibreOffice Impress renders some to PDF and
 * re-saves them as .pptx, and KaiPresent then opens LibreOffice's copy.
 *
 * Needs python3 with python-pptx and LibreOffice (soffice). Where they are missing the tests are
 * skipped and say so; they are never replaced by a mocked result.
 */
import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRESENTATION_TEMPLATES, presentationFromTemplate } from '../present/templates';
import { SLIDE_SIZES, newPresentation, updateSlideMeta, type Presentation } from '../present/model';
import { makeText } from '../design/model';
import { presentationPptx } from '../present/pptxExport';
import { readPptxFile } from '../present/pptxImport';
import { slideTitle } from '../present/exportPresentation';

const has = (cmd: string, args: string[]) => { try { return spawnSync(cmd, args, { timeout: 60_000 }).status === 0; } catch { return false; } };
const PYTHON = has('python3', ['-c', 'import pptx']);
const SOFFICE = has('soffice', ['--version']);
const PDFTOTEXT = has('pdftotext', ['-v']);
if (!PYTHON) console.warn('Interop: python-pptx is not installed; the python-pptx checks are skipped.');
if (!SOFFICE) console.warn('Interop: LibreOffice (soffice) is not installed; the LibreOffice checks are skipped.');

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const bytesOf = (blob: Blob) => new Promise<ArrayBuffer>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as ArrayBuffer); fr.onerror = rej; fr.readAsArrayBuffer(blob); });
const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
const SCRIPT = join(process.cwd(), 'scripts/interop/check_pptx.py');

async function exportDeck(p: Presentation, dir: string, name: string): Promise<string> {
  // In the app the browser draws flattened objects; here a 1-pixel picture stands in for them, which
  // does not change the slides, text or notes being checked.
  const r = await presentationPptx(p, { rasterise: async (n) => ({ png: PNG, box: { x: n.x, y: n.y, w: n.w, h: n.h } }), svgToPng: async () => null });
  const file = join(dir, `${name}.pptx`);
  writeFileSync(file, new Uint8Array(await bytesOf(r.blob)));
  return file;
}

function deck(id: string): Presentation {
  let p = presentationFromTemplate(id, SLIDE_SIZES[0])!;
  p = updateSlideMeta(p, [p.deck.artboards[0].id], { notes: `Notes for ${id}: say hello and introduce the team.` });
  return p;
}

describe.skipIf(!PYTHON)('PowerPoint files read by python-pptx', () => {
  it('every template exports to a .pptx that python-pptx opens, with every slide, its title and the notes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-interop-'));
    const decks = new Map<string, Presentation>();
    for (const t of PRESENTATION_TEMPLATES) {
      const p = deck(t.id);
      decks.set(await exportDeck(p, dir, t.id), p);
    }
    const read = JSON.parse(execFileSync('python3', ['-I', SCRIPT, ...decks.keys()], { maxBuffer: 64 * 1024 * 1024 }).toString()) as Record<string, { ok: boolean; error?: string; width: number; height: number; slides: Array<{ text: string; notes: string }> }>;
    const problems: string[] = [];
    for (const [file, p] of decks) {
      const r = read[file];
      const name = file.split('/').pop();
      if (!r.ok) { problems.push(`${name}: ${r.error}`); continue; }
      if (r.slides.length !== p.deck.artboards.length) problems.push(`${name}: ${r.slides.length} slides, expected ${p.deck.artboards.length}`);
      // 16:9 at 13.333 × 7.5 inches, in EMU.
      if (Math.abs(r.width / r.height - p.size.w / p.size.h) > 0.01) problems.push(`${name}: slide shape ${r.width}×${r.height}`);
      p.deck.artboards.forEach((a, i) => {
        const title = flat(slideTitle(p, a));
        if (title && !flat(r.slides[i]?.text ?? '').includes(title)) problems.push(`${name} slide ${i + 1}: title “${title}” not found`);
      });
      if (!r.slides[0]?.notes.includes('say hello and introduce the team')) problems.push(`${name}: speaker notes missing`);
    }
    expect(problems).toEqual([]);
    expect(decks.size).toBe(PRESENTATION_TEMPLATES.length);
  }, 300_000);
});

describe.skipIf(!SOFFICE)('PowerPoint files opened by LibreOffice Impress', () => {
  // A spread of templates (different layouts, tables, charts and diagrams); LibreOffice takes a few seconds each.
  const SAMPLE = PRESENTATION_TEMPLATES.filter((_, i) => i % 9 === 0).map((t) => t.id);

  it('LibreOffice renders each export to PDF with one page per slide', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-lo-pdf-'));
    const decks = new Map<string, number>();
    for (const id of SAMPLE) { const p = deck(id); decks.set(await exportDeck(p, dir, id), p.deck.artboards.length); }
    execFileSync('soffice', ['--headless', `-env:UserInstallation=file://${dir}/profile`, '--convert-to', 'pdf', '--outdir', dir, ...decks.keys()], { timeout: 280_000, stdio: 'pipe' });
    const problems: string[] = [];
    for (const [file, slides] of decks) {
      const pdf = file.replace(/\.pptx$/, '.pdf');
      if (!existsSync(pdf)) { problems.push(`${file}: no PDF`); continue; }
      const pages = (readFileSync(pdf).toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
      if (pages !== slides) problems.push(`${file}: ${pages} pages for ${slides} slides`);
    }
    expect(problems).toEqual([]);
  }, 300_000);

  it.skipIf(!PDFTOTEXT)('line spacing in LibreOffice matches KaiPresent (an exact spacing, not a multiple of the font\'s own line height)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-lo-spacing-'));
    const p = newPresentation('Spacing', SLIDE_SIZES[0]);
    p.deck.artboards[0].children = [
      makeText('Line one\nLine two\nLine three\nLine four\nLine five', { x: 80, y: 60, w: 700, h: 420 }, { fontSize: 24, lineHeight: 1.5, fontFamily: 'Liberation Sans', colour: '#111111' }),
    ];
    const file = await exportDeck(p, dir, 'spacing');
    const xml = await (await import('jszip')).default.loadAsync(readFileSync(file)).then((z) => z.file('ppt/slides/slide1.xml')!.async('string'));
    expect(xml).toMatch(/<a:spcPts val="3600"\/>/);
    execFileSync('soffice', ['--headless', `-env:UserInstallation=file://${dir}/profile`, '--convert-to', 'pdf', '--outdir', dir, file], { timeout: 120_000, stdio: 'pipe' });
    // pdftotext -bbox gives each word's box; the gap between lines should be 1.5 × 24 = 36 points.
    const html = execFileSync('pdftotext', ['-bbox', join(dir, 'spacing.pdf'), '-'], { encoding: 'utf8' });
    const tops = [...html.matchAll(/<word xMin="[\d.]+" yMin="([\d.]+)"[^>]*>Line<\/word>/g)].map((m) => Number(m[1]));
    expect(tops).toHaveLength(5);
    const gaps = tops.slice(1).map((t, i) => t - tops[i]);
    for (const g of gaps) expect(Math.abs(g - 36)).toBeLessThan(1.5);
    // And KaiPresent reads its own exact spacing back as the same line height.
    const back = (await readPptxFile(new Blob([readFileSync(file)]))).presentation;
    const t = back.deck.artboards[0].children.find((n) => n.type === 'text') as { lineHeight: number } | undefined;
    expect(t?.lineHeight).toBeCloseTo(1.5, 2);
  }, 150_000);

  it('KaiPresent opens the copy LibreOffice saves, with the same slides and titles', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-lo-pptx-'));
    const out = join(dir, 'resaved');
    const decks = new Map<string, Presentation>();
    for (const id of SAMPLE) decks.set(id, deck(id));
    const files = await Promise.all([...decks].map(([id, p]) => exportDeck(p, dir, id)));
    execFileSync('soffice', ['--headless', `-env:UserInstallation=file://${dir}/profile`, '--convert-to', 'pptx:Impress MS PowerPoint 2007 XML', '--outdir', out, ...files], { timeout: 280_000, stdio: 'pipe' });
    expect(readdirSync(out).length).toBe(SAMPLE.length);
    const problems: string[] = [];
    for (const [id, p] of decks) {
      const bytes = readFileSync(join(out, `${id}.pptx`));
      const back = (await readPptxFile(new Blob([bytes]))).presentation;
      if (back.deck.artboards.length !== p.deck.artboards.length) { problems.push(`${id}: ${back.deck.artboards.length} slides, expected ${p.deck.artboards.length}`); continue; }
      p.deck.artboards.forEach((a, i) => {
        const want = flat(slideTitle(p, a));
        const text = flat(back.deck.artboards[i].children.map((n) => ('text' in n ? String((n as { text: string }).text) : '')).join(' '));
        if (want && !text.includes(want)) problems.push(`${id} slide ${i + 1}: “${want}” not found after LibreOffice`);
      });
    }
    expect(problems).toEqual([]);
  }, 300_000);
});

describe.skipIf(!PYTHON)('PowerPoint files written by other software', () => {
  it('KaiPresent opens a .pptx made by python-pptx: titles, two-level bullets, a table, a picture, notes and a hidden slide', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kp-foreign-'));
    const file = join(dir, 'foreign.pptx');
    execFileSync('python3', ['-I', join(process.cwd(), 'scripts/interop/make_pptx.py'), file]);
    const { presentation: p, warnings } = await readPptxFile(new Blob([readFileSync(file)]));
    const texts = p.deck.artboards.map((a) => flat(a.children.map((n) => ('text' in n ? String((n as { text: string }).text) : '')).join(' ')));
    expect(p.deck.artboards).toHaveLength(5);
    expect(texts[0]).toContain('Quarterly review');
    expect(texts[0]).toContain('Prepared by the operations team');
    expect(texts[1]).toContain('Orders up 12% on last quarter');
    expect(texts[1]).toContain('Repeat customers: 41');
    expect(texts[3]).toContain('Opened in November');
    // The table keeps its figures exactly.
    const table = JSON.stringify(p.deck.artboards[2]);
    for (const v of ['October', '£4,200', '£1,900', 'November', '£4,650', '£2,050']) expect(table).toContain(v);
    // The picture arrives as a picture.
    expect(p.deck.artboards[3].children.some((n) => n.type === 'image')).toBe(true);
    expect(p.slides[p.deck.artboards[0].id].notes).toBe('Welcome everyone and thank them for coming.');
    expect(p.slides[p.deck.artboards[4].id].hidden).toBe(true);
    expect(warnings.filter((w) => /could not|failed|error/i.test(w))).toEqual([]);
  }, 120_000);
});
