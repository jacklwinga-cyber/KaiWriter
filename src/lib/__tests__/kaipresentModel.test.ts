import { beforeEach, describe, expect, it } from 'vitest';
import { makeShape, makeText, newDesign, newArtboard, ARTBOARD_PRESETS } from '../design/model';
import { MAX_ARTBOARDS, normalizeDesign } from '../design/designStore';
import {
  MAX_SLIDES, SLIDE_SIZES, SlideLimitError, addBlankSlide, addSection, customSize, deleteSlides, duplicateSlides, insertSlides, mergeSlideView,
  metaOf, moveSlides, newPresentation, newSlide, normalizePresentation, sectionGroups, slideView, updateSlideMeta, visibleSlides, type Presentation,
} from '../present/model';
import {
  clearPresentationDraft, duplicatePresentation, listPresentationVersions, listPresentations, loadPresentation, presentationDraftNeedsRecovery,
  readPresentationDraft, restoredPresentation, savePresentation, savePresentationVersion, searchPresentations, writePresentationDraft,
} from '../present/store';
import { resetBrandStoreForTests } from '../brand/brandStore';
import { setStorageOwner } from '../idb';

const ids = (p: Presentation) => p.deck.artboards.map((a) => a.id);
const deckOf = (n: number) => {
  let p = newPresentation('Deck');
  for (let i = 1; i < n; i++) p = addBlankSlide(p).presentation;
  return p;
};

beforeEach(() => { resetBrandStoreForTests(); setStorageOwner('guest'); localStorage.clear(); });

describe('presentation model', () => {
  it('starts with one blank slide at the chosen size', () => {
    const p = newPresentation('Pitch', SLIDE_SIZES[1]);
    expect(p.deck.artboards).toHaveLength(1);
    expect(p.deck.artboards[0]).toMatchObject({ w: SLIDE_SIZES[1].w, h: SLIDE_SIZES[1].h });
    expect(metaOf(p, p.deck.artboards[0].id)).toMatchObject({ hidden: false, notes: '' });
    // 16:9 matches PowerPoint's 13.333 × 7.5 inch slide.
    expect(SLIDE_SIZES[0].w / 72).toBeCloseTo(13.333, 2);
    expect(SLIDE_SIZES[0].h / 72).toBeCloseTo(7.5, 2);
    expect(customSize(1000, 1000).w).toBeCloseTo(750);
  });

  it('adds, duplicates, moves and deletes slides without losing content', () => {
    let p = deckOf(3);
    const [a, b, c] = ids(p);
    p = { ...p, deck: { ...p.deck, artboards: p.deck.artboards.map((s) => (s.id === b ? { ...s, children: [makeText('Hello', { x: 10, y: 10, w: 200, h: 40 })] } : s)) } };
    p = updateSlideMeta(p, [b], { notes: 'Say hello' });
    const dup = duplicateSlides(p, [b]);
    p = dup.presentation;
    expect(ids(p)).toEqual([a, b, dup.ids[0], c]);
    const copy = p.deck.artboards[2];
    expect(copy.children[0].type === 'text' && copy.children[0].text).toBe('Hello');
    expect(copy.children[0].id).not.toBe(p.deck.artboards[1].children[0].id);
    expect(metaOf(p, dup.ids[0]).notes).toBe('Say hello');
    p = moveSlides(p, [c], 0);
    expect(ids(p)).toEqual([c, a, b, dup.ids[0]]);
    p = moveSlides(p, [a, b], 2);
    expect(ids(p)).toEqual([c, dup.ids[0], a, b]);
    p = deleteSlides(p, [c, a]);
    expect(ids(p)).toEqual([dup.ids[0], b]);
    expect(Object.keys(p.slides).sort()).toEqual([dup.ids[0], b].sort());
    expect(deleteSlides(p, ids(p))).toBe(p);
  });

  it('keeps sections in order and moves a section when its first slide is deleted', () => {
    let p = deckOf(5);
    const [a, b, c, d, e] = ids(p);
    p = addSection(addSection(p, b, 'Plan'), d, 'Costs');
    expect(sectionGroups(p).map((g) => [g.section?.name ?? null, g.slides.map((s) => s.id)])).toEqual([[null, [a]], ['Plan', [b, c]], ['Costs', [d, e]]]);
    p = deleteSlides(p, [b]);
    expect(p.sections.find((s) => s.name === 'Plan')!.startSlideId).toBe(c);
    p = deleteSlides(p, [c]);
    expect(p.sections.map((s) => s.name)).toEqual(['Costs']);
  });

  it('hides slides from the slideshow only', () => {
    let p = deckOf(3);
    p = updateSlideMeta(p, [ids(p)[1]], { hidden: true });
    expect(visibleSlides(p).map((s) => s.id)).toEqual([ids(p)[0], ids(p)[2]]);
    expect(p.deck.artboards).toHaveLength(3);
  });

  it('edits one slide through the canvas view and puts it back', () => {
    const p = deckOf(3);
    const target = ids(p)[1];
    const view = slideView(p, target);
    expect(view.artboards.map((a) => a.id)).toEqual([target]);
    const edited = { ...view, artboards: [{ ...view.artboards[0], children: [makeShape('rect', { x: 0, y: 0, w: 10, h: 10 })] }] };
    const back = mergeSlideView(p, edited);
    expect(back.deck.artboards[1].children).toHaveLength(1);
    expect(back.deck.artboards[0]).toBe(p.deck.artboards[0]);
    expect(ids(back)).toEqual(ids(p));
  });

  it('refuses more slides than the limit instead of dropping any', () => {
    const p = deckOf(2);
    const many = Array.from({ length: MAX_SLIDES }, () => ({ artboard: newSlide(p.size, 'x') }));
    expect(() => insertSlides(p, many)).toThrow(SlideLimitError);
  });

  it('checks stored files, keeps every slide up to the limit and reports any beyond it', () => {
    const p = deckOf(60);
    const round = normalizePresentation(JSON.parse(JSON.stringify(p)))!;
    expect(round.deck.artboards).toHaveLength(60);
    expect(ids(round)).toEqual(ids(p));
    const huge = { ...p, deck: { ...p.deck, artboards: Array.from({ length: MAX_SLIDES + 3 }, () => newSlide(p.size, 's')) } };
    const report = { droppedSlides: 0 };
    expect(normalizePresentation(huge, report)!.deck.artboards).toHaveLength(MAX_SLIDES);
    expect(report.droppedSlides).toBe(3);
    expect(normalizePresentation({ format: 'kaiwriter-design' })).toBeNull();
    expect(normalizePresentation({ ...p, sections: [{ name: 'x', startSlideId: 'not-a-slide' }] })!.sections).toEqual([]);
  });

  it('KaiStudio designs keep more than 50 artboards when reopened (they used to be cut to 50)', () => {
    const d = newDesign('Planner');
    d.artboards = Array.from({ length: 80 }, (_, i) => newArtboard(ARTBOARD_PRESETS[0], `Page ${i + 1}`));
    expect(normalizeDesign(JSON.parse(JSON.stringify(d)))!.artboards).toHaveLength(80);
    expect(MAX_ARTBOARDS).toBe(500);
  });
});

describe('presentation storage', () => {
  it('saves, lists, reopens, duplicates and searches presentations', async () => {
    let p = deckOf(3);
    p = { ...p, name: 'Bathroom proposal' };
    await savePresentation(p);
    await savePresentation(newPresentation('Training day'));
    const list = await listPresentations();
    expect(list.map((x) => x.name).sort()).toEqual(['Bathroom proposal', 'Training day']);
    const again = await loadPresentation(p.id);
    expect(ids(again!)).toEqual(ids(p));
    const copy = duplicatePresentation(again!);
    expect(copy.id).not.toBe(p.id);
    expect(ids(copy).some((id) => ids(p).includes(id))).toBe(false);
    expect(searchPresentations(list, 'bath').map((x) => x.name)).toEqual(['Bathroom proposal']);
  });

  it('keeps each workspace separate', async () => {
    setStorageOwner('alice');
    await savePresentation(newPresentation('Alice deck'));
    setStorageOwner('bob');
    expect(await listPresentations()).toEqual([]);
    setStorageOwner('alice');
    expect((await listPresentations()).map((x) => x.name)).toEqual(['Alice deck']);
  });

  it('keeps versions and restores one without changing the name', async () => {
    let p = deckOf(2);
    await savePresentationVersion(p, 'Two slides');
    p = addBlankSlide(p).presentation;
    const [v] = await listPresentationVersions(p.id);
    expect(v.label).toBe('Two slides');
    const r = restoredPresentation({ ...p, name: 'Renamed' }, v);
    expect(r.deck.artboards).toHaveLength(2);
    expect(r.name).toBe('Renamed');
  });

  it('recovers unsaved changes after the page closes', async () => {
    const p = deckOf(2);
    await savePresentation(p);
    const changed = addBlankSlide(p).presentation;
    writePresentationDraft(changed, 1000);
    const draft = await readPresentationDraft(p.id);
    expect(draft!.presentation.deck.artboards).toHaveLength(3);
    expect(presentationDraftNeedsRecovery(draft, await loadPresentation(p.id))).toBe(true);
    await clearPresentationDraft(p.id, 999);
    expect(await readPresentationDraft(p.id)).not.toBeNull();
    await clearPresentationDraft(p.id, 1000);
    expect(await readPresentationDraft(p.id)).toBeNull();
  });
});
