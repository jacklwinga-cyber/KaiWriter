import { describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { makeText, newDesign, addNodes, type TextNode } from '../design/model';
import { layoutText, nodeSvg, richPieces, type Measure } from '../design/render';
import { normalizeDesign } from '../design/designStore';
import { clearRange, colourRange, fontRange, hasRuns, normaliseRuns, rangeState, remapRuns, scaleRunSizes, segments, toggleStyle } from '../design/richText';
import { fitText } from '../../components/design/fitText';
import { resizeNode } from '../design/model';
import { exportDesignPdf } from '../design/pdfExport';
import { loadFontStack, outlineArtboardText, setFontByteReader, setLocalFontReader, stackMeasure } from '../design/fonts';
import { editorHtml, selectionOffsets, setSelectionOffsets, textOf } from '../../components/design/richEditorDom';

// A simple measure: bold characters are wider, so mixed styles change the line widths.
const measure: Measure = (text, font) => text.length * (parseFloat(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? '16') * (/(^|\s)(6|7|8|9)00\s/.test(font) ? 0.7 : 0.5));
setFontByteReader(async (url) => {
  const clean = url.split('?')[0].replace(/^\/@fs/, '');
  const path = clean.startsWith('/node_modules/') ? resolve(clean.slice(1)) : clean.startsWith('/') && clean.includes('node_modules') ? clean : resolve(clean.replace(/^\//, ''));
  return new Uint8Array(await readFile(path));
});
setLocalFontReader(async () => null);

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
const text = (t: string, style: Partial<TextNode> = {}) => makeText(t, box(10, 20, 400, 60), { fontSize: 20, ...style });

describe('KaiStudio rich text', () => {
  it('toggles bold, italic and underline on part of the text, colours and clears it', () => {
    const t = text('Hello brave world');
    const bold = { ...t, runs: toggleStyle(t, 6, 11, 'bold') };
    expect(bold.runs).toEqual([{ start: 6, end: 11, weight: 700 }]);
    expect(rangeState(bold, 6, 11).bold).toBe(true);
    expect(rangeState(bold, 0, 11).bold).toBe(false);
    // Toggling again over the whole bold part turns it off, leaving no runs.
    expect(toggleStyle(bold, 6, 11, 'bold')).toBeUndefined();
    const both = { ...bold, runs: toggleStyle(bold, 0, 5, 'italic') };
    const red = { ...both, runs: colourRange(both, 12, 17, '#ff0000') };
    expect(segments(red).map((s) => [red.text.slice(s.a, s.b), s.style.weight, s.style.italic, s.style.colour])).toEqual([
      ['Hello', 400, true, '#111111'], [' ', 400, false, '#111111'], ['brave', 700, false, '#111111'], [' ', 400, false, '#111111'], ['world', 400, false, '#FF0000'],
    ]);
    expect(rangeState(red, 12, 17).colour).toBe('#FF0000');
    expect(clearRange(red, 0, 17)).toBeUndefined();
  });

  it('keeps styles in place when text is typed or deleted around them', () => {
    const t = text('Hello brave world');
    const runs = toggleStyle(t, 6, 11, 'bold');
    // Typed before the bold word: the bold word moves along.
    expect(remapRuns(t.text, 'Hi! Hello brave world', runs, t)).toEqual([{ start: 10, end: 15, weight: 700 }]);
    // Typed inside it: the new letters are bold too.
    expect(remapRuns(t.text, 'Hello braaave world', runs, t)).toEqual([{ start: 6, end: 13, weight: 700 }]);
    // Deleted: the run shrinks, and disappears with its text.
    expect(remapRuns(t.text, 'Hello bve world', runs, t)).toEqual([{ start: 6, end: 9, weight: 700 }]);
    expect(remapRuns(t.text, 'Hello world', runs, t)).toBeUndefined();
  });

  it('checks runs read from a file and drops what is unsafe or out of range', () => {
    const t = text('Short');
    expect(normaliseRuns(t, [{ start: 0, end: 99, weight: 700 }, { start: 3, end: 2, italic: true }, { start: 1, end: 2, colour: 'url(#x)' }, 'junk', { start: 0, end: 1, onclick: 'x' }])).toEqual([{ start: 0, end: 5, weight: 700 }]);
    expect(normaliseRuns(t, 'nonsense')).toBeUndefined();
    expect(hasRuns({ ...t, runs: [{ start: 0, end: 1, weight: 700 }], textPath: { kind: 'arc', bend: 40 } })).toBe(false);
    expect(hasRuns({ ...t, runs: [{ start: 0, end: 1, weight: 700 }], vertical: true })).toBe(false);
  });

  it('lays out and draws mixed styles: wider bold text wraps sooner, tspans carry each style', () => {
    const plain = text('aaaa bbbb cccc dddd', { w: 200 });
    const bold = { ...plain, runs: [{ start: 0, end: 19, weight: 700 }] };
    expect(layoutText(bold, measure).lines.length).toBeGreaterThan(layoutText(plain, measure).lines.length);
    const mixed = { ...plain, w: 400, runs: [{ start: 5, end: 9, weight: 700 }, { start: 10, end: 14, colour: '#00AA00', underline: true }] };
    const svg = nodeSvg(mixed, { measure });
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('fill="#00AA00"');
    expect(svg).toContain('text-decoration="underline"');
    expect(new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${svg}</svg>`, 'image/svg+xml').querySelector('parsererror')).toBeNull();
    // Pieces for PDF and outlines: one per styled part, placed left to right on the same line.
    const pieces = richPieces(mixed, measure);
    expect(pieces.map((p) => p.text)).toEqual(['aaaa ', 'bbbb', ' ', 'cccc', ' dddd']);
    expect(pieces[1].fontWeight).toBe(700);
    expect(pieces[3].colour).toBe('#00AA00');
    for (let i = 1; i < pieces.length; i++) expect(pieces[i].x).toBeGreaterThan(pieces[i - 1].x);
    expect(pieces[2].x).toBeCloseTo(pieces[1].x + 4 * 20 * 0.7, 3);
  });

  it('saves and reopens runs, and exports them to PDF and outlines with each part kept', async () => {
    let d = newDesign('Rich');
    const a = d.artboards[0];
    const t = { ...makeText('Plain bold red', box(20, 20, 300, 40), { fontFamily: 'Arial', fontSize: 18 }), runs: [{ start: 6, end: 10, weight: 700 }, { start: 11, end: 14, colour: '#CC0000' }] };
    d = addNodes(d, a.id, [t]);
    const back = normalizeDesign(JSON.parse(JSON.stringify(d)));
    const reopened = back!.artboards[0].children[0] as TextNode;
    expect(reopened.runs).toEqual(t.runs);

    const regular = await loadFontStack('Arial', 400, false), boldStack = await loadFontStack('Arial', 700, false);
    const m = stackMeasure(new Map([['400 18px', regular], ['700 18px', boldStack]]), measure);
    const bytes = await exportDesignPdf(back!, [a.id], { colour: 'rgb', text: 'embed', includeBleed: false }, m);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    const raw = Buffer.from(bytes).toString('latin1');
    // Two embedded fonts: the regular and the bold face.
    expect((raw.match(/\/FontFile2/g) ?? []).length).toBe(2);
    const outlines = await outlineArtboardText(back!.artboards[0].children, m);
    const parts = [...outlines.values()][0];
    expect(Array.isArray(parts)).toBe(true);
    expect((parts as Array<{ colour?: string }>).some((p) => p.colour === '#CC0000')).toBe(true);
    expect(nodeSvg(reopened, { measure: m, outlines })).toContain('fill="#CC0000"');
  }, 30_000);

  it('edits in place: the editor shows styled spans and reads text and selection back as offsets', () => {
    const t = { ...text('One\ntwo three'), runs: [{ start: 4, end: 7, weight: 700 }] };
    const el = document.createElement('div');
    document.body.appendChild(el);
    el.innerHTML = editorHtml(t, true);
    expect(el.querySelectorAll('span')).toHaveLength(3);
    expect(el.innerHTML).toContain('font-weight:700');
    expect(textOf(el)).toBe('One\ntwo three');
    setSelectionOffsets(el, 4, 7);
    expect(selectionOffsets(el)).toEqual({ a: 4, b: 7 });
    expect(window.getSelection()!.toString()).toBe('two');
    // A final empty line survives: the end marker is never counted.
    el.innerHTML = editorHtml({ ...t, text: 'Ends\n', runs: undefined }, true);
    expect(textOf(el)).toBe('Ends\n');
    setSelectionOffsets(el, 5, 5);
    expect(selectionOffsets(el)).toEqual({ a: 5, b: 5 });
    // Text is escaped, never parsed as HTML.
    el.innerHTML = editorHtml({ ...t, text: '<img src=x onerror=1>', runs: undefined }, true);
    expect(el.querySelector('img')).toBeNull();
    el.remove();
  });

  it('mixes fonts and sizes: lines grow to their largest text, and every output keeps them', async () => {
    const t = text('Big small\nsecond line', { w: 400, lineHeight: 1.25 });
    const big = { ...t, runs: fontRange(t, 0, 3, { size: 40, family: 'Tinos' }) };
    expect(big.runs).toEqual([{ start: 0, end: 3, family: 'Tinos', size: 40 }]);
    expect(rangeState(big, 0, 3)).toMatchObject({ family: 'Tinos', size: 40 });
    expect(rangeState(big, 0, 9)).toMatchObject({ family: null, size: null });
    // Back to the box's own font and size: no runs left.
    expect(fontRange(big, 0, 3, { size: null, family: null })).toBeUndefined();
    const lay = layoutText(big, measure), plain = layoutText(t, measure);
    // First line is 40 pt tall text, the second keeps the box's 20 pt.
    expect(lay.lines[0].baseline - t.y).toBeCloseTo((40 * 1.25 - 40) / 2 + 40 * 0.8, 3);
    expect(lay.lines[1].baseline - lay.lines[0].baseline).toBeCloseTo(40 * 1.25 - (40 * 1.25 - 40) / 2 - 40 * 0.8 + (20 * 1.25 - 20) / 2 + 20 * 0.8, 3);
    expect(lay.height).toBeCloseTo(40 * 1.25 + 20 * 1.25, 3);
    expect(plain.height).toBeCloseTo(2 * 20 * 1.25, 3);
    const svg = nodeSvg(big, { measure });
    expect(svg).toContain('font-size="40"');
    expect(svg).toContain('font-family="&quot;Tinos&quot;, serif"');
    const pieces = richPieces(big, measure);
    expect(pieces[0]).toMatchObject({ text: 'Big', fontSize: 40, fontFamily: 'Tinos' });
    // Each piece's own first baseline lands on the shared line baseline.
    const p1 = pieces[1];
    expect(layoutText(p1, measure).lines[0].baseline).toBeCloseTo(lay.lines[0].baseline, 3);
    // A family name cannot break out of the font attribute.
    expect(normaliseRuns(t, [{ start: 0, end: 2, family: 'Evil"><script>', size: 99999 }])).toEqual([{ start: 0, end: 2, family: 'Evilscript', size: 1000 }]);
    // Box scaling, the size box and auto-fit keep mixed sizes in proportion.
    expect((resizeNode(big, { x: big.x, y: big.y, w: big.w * 2, h: big.h * 2 }, true) as TextNode).runs![0].size).toBeCloseTo(80, 1);
    expect(scaleRunSizes(big.runs, 0.5)![0].size).toBe(20);
    const fitted = fitText({ ...big, autoFit: true, h: 60 }, measure);
    expect((fitted.runs?.[0]?.size ?? 0) / fitted.fontSize).toBeCloseTo(2, 1);
    expect(layoutText(fitted, measure).height).toBeLessThanOrEqual(60.01);
    // PDF: two families are embedded.
    let d = newDesign('Fonts');
    d = addNodes(d, d.artboards[0].id, [{ ...makeText('Serif and sans', box(20, 20, 300, 60), { fontFamily: 'Arial', fontSize: 18 }), runs: [{ start: 0, end: 5, family: 'Tinos', size: 30 }] }]);
    const arial = await loadFontStack('Arial', 400, false), tinos = await loadFontStack('Tinos', 400, false);
    const m = stackMeasure(new Map([['400 18px "Arial", sans-serif', arial], ['400 30px "Tinos", serif', tinos]]), measure);
    const raw = Buffer.from(await exportDesignPdf(d, [d.artboards[0].id], { colour: 'rgb', text: 'embed', includeBleed: false }, m)).toString('latin1');
    expect(raw).toMatch(/Tinos/);
    expect(raw).toMatch(/Arimo/);
  }, 30_000);
});

describe('KaiStudio justified mixed-style text', () => {
  it('spreads each full line across the box by widening the spaces, leaving the last line alone', () => {
    const t = makeText('one two three four five six seven eight nine ten eleven twelve', box(0, 0, 200, 120), { fontSize: 20, align: 'justify' });
    const styled = { ...t, runs: toggleStyle(t, 4, 7, 'bold') };
    const lay = layoutText(styled, measure);
    expect(lay.lines.length).toBeGreaterThan(1);
    const pieces = richPieces(styled, measure);
    const firstLineY = pieces[0].y;
    const first = pieces.filter((p) => p.y === firstLineY || Math.abs(p.y - firstLineY) < 1);
    // Word by word: the first line's last word ends at the right edge of the box.
    const last = first[first.length - 1];
    expect(last.x + last.text.length * 10).toBeCloseTo(200, 0); // 20px regular text: 10 per character
    expect(first.every((p) => !/ /.test(p.text))).toBe(true);
    // The last line keeps natural spacing: its pieces are not split into words.
    const lastLine = lay.lines[lay.lines.length - 1];
    const lastPieces = pieces.filter((p) => p.id.split(':')[1] && Number(p.id.split(':').pop()) >= lastLine.start);
    expect(lastPieces[0].x).toBe(0);
    expect(lastPieces.reduce((w, p) => w + p.text.length * 10, 0)).toBeLessThan(200);
  });

  it('leaves left-aligned mixed-style text in one piece per style', () => {
    const t = text('Hello brave world');
    const pieces = richPieces({ ...t, runs: toggleStyle(t, 6, 11, 'bold') }, measure);
    expect(pieces.map((p) => p.text)).toEqual(['Hello ', 'brave', ' world']);
  });
});
