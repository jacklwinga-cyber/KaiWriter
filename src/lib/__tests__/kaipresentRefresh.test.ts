import { describe, expect, it } from 'vitest';
import type { TextNode } from '../design/model';
import { themeWarnings } from '../present/layouts';
import { presentationFromOutline } from '../present/generate';
import { addSection, metaOf, normalizePresentation, SLIDE_SIZES, updateSlideMeta, type Presentation } from '../present/model';
import { validateOutline } from '../present/outline';
import {
  analyseForRefresh, applyMakeover, applyPlan, changedSlides, figuresOnSlide, figuresToCharts, improveLayouts, listsToDiagrams, MAKEOVERS, setLocked, setPlan,
} from '../present/refresh';

const NOW = new Date('2026-12-27T12:00:00Z');
const deck = () => presentationFromOutline(validateOutline({ title: 'Kitchen', slides: [
  { kind: 'title', title: 'Kitchen refit', message: 'For Mrs Patel' },
  { kind: 'content', title: 'How we work', points: ['Survey the whole room', 'Agree the design', 'Fit the units', 'Hand over'] },
  { kind: 'content', title: 'Costs', points: ['Units: £4,200', 'Worktops: £1,150', 'Labour: £2,600'] },
  { kind: 'content', title: 'Prices for 2024', points: ['Prices held from 2024 for this year', 'Survey the whole room'] },
  { kind: 'content', title: 'Slide 5', points: [] },
] })!, SLIDE_SIZES[0]);

const texts = (p: Presentation, i: number) => p.deck.artboards[i].children.filter((n): n is TextNode => n.type === 'text').map((t) => t.text).join('\n');
const ids = (p: Presentation) => p.deck.artboards.map((a) => a.id);

describe('Refresh Studio: analysis', () => {
  it('reports what could be better, slide by slide, without changing anything', () => {
    const p = deck();
    const before = JSON.stringify(p);
    const r = analyseForRefresh(p, NOW);
    expect(JSON.stringify(p)).toBe(before);
    expect(r.map((s) => s.slideNumber)).toEqual([1, 2, 3, 4, 5]);
    const cats = (n: number) => r[n - 1].findings.map((f) => f.category);
    expect(cats(4)).toContain('outdated');
    expect(r[3].findings.find((f) => f.category === 'outdated')!.message).toMatch(/2024/);
    expect(cats(2)).toContain('repeated');
    expect(cats(4)).toContain('repeated');
    expect(cats(5)).toEqual(expect.arrayContaining(['unclear', 'support']));
    // The last slide is not a close: a summary is suggested.
    expect(cats(5)).toContain('conclusion');
    // A slide with nothing to fix keeps its suggested plan.
    expect(r[0].suggested).toBe('keep');
    expect(r[4].suggested).toBe('rewrite');
    expect(r[3].suggested).toBe('update');
  });

  it('notices a presentation that opens straight into content', () => {
    const p = presentationFromOutline(validateOutline({ title: 'x', slides: [
      { kind: 'content', title: 'Our services', points: ['Kitchens', 'Bathrooms'] },
      { kind: 'content', title: 'Prices', points: ['Fair', 'Fixed'] },
      { kind: 'conclusion', title: 'Next steps', message: 'Book a survey' },
    ] })!, SLIDE_SIZES[0]);
    const r = analyseForRefresh(p, NOW);
    expect(r[0].findings.map((f) => f.category)).toContain('opening');
    expect(r[2].findings.map((f) => f.category)).not.toContain('conclusion');
  });
});

describe('Refresh Studio: plan and lock', () => {
  it('keeps the plan and the lock when the presentation is saved and opened again', () => {
    let p = deck();
    p = setLocked(p, [ids(p)[1]], true);
    p = setPlan(p, [ids(p)[2]], 'remove');
    const again = normalizePresentation(JSON.parse(JSON.stringify(p)))!;
    expect(metaOf(again, ids(p)[1]).locked).toBe(true);
    expect(metaOf(again, ids(p)[2]).plan).toBe('remove');
    expect(metaOf(again, ids(p)[0]).locked).toBeUndefined();
    // Old presentations without the fields still open.
    expect(normalizePresentation(JSON.parse(JSON.stringify(deck())))).not.toBeNull();
  });

  it('carries out remove (hidden, not deleted), move and redesign, and lists what needs new words', () => {
    let p = deck();
    p = addSection(p, ids(p)[3], 'Prices');
    const [s1, s2, s3, , s5] = ids(p);
    p = setPlan(p, [s5], 'remove');
    p = setPlan(p, [s2], 'move', p.sections[0].id);
    p = setPlan(p, [s3], 'rewrite');
    p = setPlan(p, [s1], 'remove');
    p = setLocked(p, [s1], true);
    const r = applyPlan(p);
    const q = r.presentation;
    expect(q.deck.artboards).toHaveLength(5);
    expect(metaOf(q, s5).hidden).toBe(true);
    // Locked slides are never changed, even with a plan.
    expect(metaOf(q, s1).hidden).toBe(false);
    expect(q.deck.artboards.find((a) => a.id === s1)).toBe(p.deck.artboards.find((a) => a.id === s1));
    expect(ids(q).indexOf(s2)).toBeGreaterThan(ids(q).indexOf(ids(p)[3]));
    expect(r.todo.map((t) => t.plan)).toEqual(['rewrite']);
    expect(r.message).toMatch(/1 locked slide was left unchanged/);
  });
});

describe('Refresh Studio: transformations leave locked slides and the words alone', () => {
  it('every design direction is original, readable and uses bundled fonts', () => {
    expect(MAKEOVERS).toHaveLength(12);
    for (const m of MAKEOVERS) {
      expect(themeWarnings(m.theme), m.name).toEqual([]);
      expect(['Inter', 'Arimo', 'Tinos', 'Carlito', 'Caladea', 'Cousine']).toEqual(expect.arrayContaining([m.theme.headingFont, m.theme.bodyFont]));
    }
  });

  it('a new design direction changes colours and fonts on unlocked slides only, keeping every word', () => {
    let p = deck();
    p = setLocked(p, [ids(p)[2]], true);
    const words = p.deck.artboards.map((_, i) => texts(p, i));
    const r = applyMakeover(p, MAKEOVERS.find((m) => m.id === 'technology')!);
    const q = r.presentation;
    expect(q.deck.artboards.map((_, i) => texts(q, i))).toEqual(words);
    expect(q.deck.artboards[0].background).toBe('#0B1220');
    expect(q.deck.artboards[2]).toBe(p.deck.artboards[2]);
    expect(r.changed).not.toContain(ids(p)[2]);
    expect(r.skippedLocked).toBe(1);
    // Bold typography makes titles heavy.
    const b = applyMakeover(deck(), MAKEOVERS.find((m) => m.id === 'bold')!).presentation;
    const roles = metaOf(b, ids(b)[1]).roles!;
    expect(b.deck.artboards[1].children.filter((n): n is TextNode => n.type === 'text' && roles[n.id] === 'title').every((t) => t.fontWeight === 800)).toBe(true);
  });

  it('turns a short list into a diagram of the same points', () => {
    const p = deck();
    const r = listsToDiagrams(p, 'process', [ids(p)[1]]);
    const g = r.presentation.deck.artboards[1].children.find((n) => n.type === 'group') as { data?: { kind: string; items: Array<{ text: string }> } };
    expect(g.data?.kind).toBe('diagram');
    expect(g.data!.items.map((i) => i.text)).toEqual(['Survey the whole room', 'Agree the design', 'Fit the units', 'Hand over']);
    expect(r.changed).toEqual([ids(p)[1]]);
    expect(setLocked(p, [ids(p)[1]], true) && listsToDiagrams(setLocked(p, [ids(p)[1]], true), 'process', [ids(p)[1]]).changed).toEqual([]);
  });

  it('makes a chart of exactly the figures on the slide, and nothing from slides without figures', () => {
    const p = deck();
    const f = figuresOnSlide(p, p.deck.artboards[2])!;
    expect(f.labels).toEqual(['Units', 'Worktops', 'Labour']);
    expect(f.values).toEqual([4200, 1150, 2600]);
    expect(f.format).toBe('gbp');
    const r = figuresToCharts(p);
    expect(r.changed).toEqual([ids(p)[2]]);
    const g = r.presentation.deck.artboards[2].children.find((n) => n.type === 'group') as { data?: { kind: string; series: Array<{ values: number[] }>; categories: string[] } };
    expect(g.data?.kind).toBe('chart');
    expect(g.data!.series[0].values).toEqual([4200, 1150, 2600]);
    expect(g.data!.categories).toEqual(['Units', 'Worktops', 'Labour']);
    // Mixed units are not charted.
    const mixed = updateSlideMeta(p, [], {});
    const a = mixed.deck.artboards[2];
    const box = a.children.find((n): n is TextNode => n.type === 'text' && n.text.includes('Units'))!;
    const m2 = { ...mixed, deck: { ...mixed.deck, artboards: mixed.deck.artboards.map((x, i) => (i === 2 ? { ...x, children: x.children.map((n) => (n.id === box.id ? { ...box, text: 'Units: £4,200\nTime: 3 weeks\nRating: 95%' } : n)) } : x)) } };
    expect(figuresOnSlide(m2, m2.deck.artboards[2])).toBeNull();
  });

  it('reports which slides a change touches', () => {
    const p = deck();
    expect(changedSlides(p, p)).toEqual([]);
    const r = improveLayouts(p);
    expect(r.changed.every((id) => ids(p).includes(id))).toBe(true);
  });
});

describe('Refresh Studio: new slides follow the new design', () => {
  it('sets the presentation theme even when some slides are locked', () => {
    const p = setLocked(deck(), [deck().deck.artboards[0].id], true);
    const m = MAKEOVERS.find((x) => x.id === 'luxury')!;
    expect(applyMakeover(p, m).presentation.theme?.id).toBe(m.theme.id);
  });
});
