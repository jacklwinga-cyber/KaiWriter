import { describe, expect, it } from 'vitest';
import { makeDataBlock, newTable } from '../design/dataBlock';
import { newDiagram } from '../design/diagrams';
import { makeImage, makeText, type Artboard, type DesignNode } from '../design/model';
import { addBlankSlide, newPresentation, updateSlideMeta, type Presentation } from '../present/model';
import { reviewPresentation } from '../present/review';
import { applyMaster, DEFAULT_MASTER, THEMES, themeWarnings } from '../present/layouts';
import { metaOf, normalizePresentation } from '../present/model';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
/** A presentation whose slides hold the given objects, with the given ids marked as titles. */
function deck(slides: Array<{ children: DesignNode[]; title?: string }>): Presentation {
  let p = newPresentation('A11y');
  while (p.deck.artboards.length < slides.length) p = addBlankSlide(p, p.deck.artboards[p.deck.artboards.length - 1].id).presentation;
  const artboards: Artboard[] = p.deck.artboards.map((a, i) => ({ ...a, background: '#FFFFFF', children: slides[i].children }));
  p = { ...p, deck: { ...p.deck, artboards } };
  slides.forEach((s, i) => { p = updateSlideMeta(p, [artboards[i].id], { roles: s.title ? { [s.title]: 'title' } : {} }); });
  return p;
}
const title = (id: string, text: string) => ({ ...makeText(text, { x: 60, y: 40, w: 800, h: 60 }, { fontSize: 40, colour: '#111111' }), id });
const body = (id: string, text: string) => ({ ...makeText(text, { x: 60, y: 160, w: 800, h: 200 }, { fontSize: 24, colour: '#111111' }), id });
const kinds = (p: Presentation) => reviewPresentation(p).map((i) => `${i.slideNumber}:${i.kind}`);

describe('KaiPresent accessibility checks', () => {
  it('asks for a picture description unless the picture has one or is marked as decoration', () => {
    const pic = (id: string, extra: object = {}) => ({ ...makeImage(PNG, { x: 500, y: 200, w: 200, h: 150 }, 10, 10, 'Kitchen photo'), id, ...extra });
    const p = deck([{ title: 't', children: [title('t', 'Our work'), pic('a'), pic('b', { alt: 'A finished kitchen' }), pic('c', { decorative: true })] }]);
    const found = reviewPresentation(p).filter((i) => i.kind === 'alt-text');
    expect(found.map((i) => i.nodeIds[0])).toEqual(['a']);
    expect(found[0].message).toMatch(/no description/);
  });

  it('finds slides with no title and slides that share a title', () => {
    const p = deck([
      { title: 't1', children: [title('t1', 'Scope of works'), body('b1', 'Kitchen')] },
      { children: [body('b2', 'Bathroom')] },
      { title: 't3', children: [title('t3', 'Scope of works'), body('b3', 'Hall')] },
    ]);
    const k = kinds(p);
    expect(k).toContain('2:no-title');
    expect(k).toContain('1:same-title');
    expect(k).toContain('3:same-title');
    expect(reviewPresentation(p).find((i) => i.kind === 'same-title')!.message).toMatch(/Slides 1, 3 have the same title/);
  });

  it('notices when a screen reader would read other text before the title', () => {
    const p = deck([{ title: 't', children: [body('b', 'Kitchen first'), title('t', 'Scope of works')] }]);
    const i = reviewPresentation(p).find((x) => x.kind === 'reading-order');
    expect(i?.nodeIds).toEqual(['t']);
    expect(kinds(deck([{ title: 't', children: [title('t', 'Scope of works'), body('b', 'Kitchen')] }]))).not.toContain('1:reading-order');
  });

  it('asks for a table header row and flags diagram placeholders', () => {
    const table = makeDataBlock({ ...newTable(3, 2), header: false }, { x: 60, y: 200, w: 600, h: 200 });
    const diagram = makeDataBlock(newDiagram('process'), { x: 60, y: 420, w: 600, h: 100 });
    const k = kinds(deck([{ title: 't', children: [title('t', 'Plan'), table, diagram] }]));
    expect(k).toContain('1:table-header');
    expect(k).toContain('1:placeholder');
  });

  it('does not score the presentation: every finding names what to change', () => {
    const p = deck([{ children: [body('b', 'Bathroom')] }]);
    for (const i of reviewPresentation(p)) {
      expect(i.message).not.toMatch(/\d+\s*(%|\/\s*100|points? out of)/);
      expect(i.message.length).toBeGreaterThan(30);
    }
  });

  it('lets one slide leave out the footer and number, and keeps that when saved', () => {
    let p = deck([{ title: 't1', children: [title('t1', 'One')] }, { title: 't2', children: [title('t2', 'Two')] }]);
    p = applyMaster({ ...p, master: { ...DEFAULT_MASTER, footer: 'JL Interiors', showFooter: true, showNumber: true, skipTitle: false } });
    const ids = p.deck.artboards.map((a) => a.id);
    const masterOn = (q: Presentation, i: number) => q.deck.artboards[i].children.filter((n) => /-kpm-/.test(n.id)).length;
    expect([masterOn(p, 0), masterOn(p, 1)]).toEqual([2, 2]);
    p = applyMaster(updateSlideMeta(p, [ids[1]], { hideMaster: true }));
    expect([masterOn(p, 0), masterOn(p, 1)]).toEqual([2, 0]);
    const back = normalizePresentation(JSON.parse(JSON.stringify(p)))!;
    expect(metaOf(back, ids[1]).hideMaster).toBe(true);
    expect(metaOf(back, ids[0]).hideMaster).toBeUndefined();
    // Numbers still count every slide.
    p = applyMaster(updateSlideMeta(p, [ids[1]], { hideMaster: undefined }));
    expect(p.deck.artboards[1].children.find((n) => n.id === `${ids[1]}-kpm-number`)).toMatchObject({ text: '2' });
  });

  it('warns about theme colours that are hard to read, and not about the built-in themes', () => {
    for (const t of THEMES) expect(themeWarnings(t), t.name).toEqual([]);
    const pale = { ...THEMES[0], text: '#BBBBBB' };
    expect(themeWarnings(pale)).toEqual([expect.stringMatching(/^Text is hard to read on the background \(1\.\d : 1; aim for 4\.5 : 1 or more\)\.$/)]);
  });
});
