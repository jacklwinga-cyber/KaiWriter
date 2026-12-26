import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { makeShape, makeText, type Artboard } from '../design/model';
import { addBlankSlide, copySlides, metaOf, newPresentation, normalizePresentation, updateSlideMeta, type Presentation } from '../present/model';
import {
  animationLayers, buildSteps, describeAnimation, framesFor, liveAnimations, normalizeAnimations, stateAfter, stepLength, TRANSITIONS, type Animation,
} from '../present/animation';
import { presentationPptx } from '../present/pptxExport';
import { withTransitions } from '../present/pptxExport';

const slideWith = (): { p: Presentation; a: Artboard } => {
  const p0 = newPresentation('Anim');
  const a0 = p0.deck.artboards[0];
  const a: Artboard = {
    ...a0, children: [
      { ...makeShape('rect', { x: 0, y: 0, w: 960, h: 80 }, '#223344'), id: 'band', name: 'Band' },
      { ...makeText('Title', { x: 60, y: 120, w: 600, h: 80 }), id: 'title', name: 'Title' },
      { ...makeText('Point one', { x: 60, y: 240, w: 600, h: 40 }), id: 'p1', name: 'Point one' },
      { ...makeShape('ellipse', { x: 700, y: 240, w: 120, h: 120 }, '#22AA66'), id: 'dot', name: 'Dot' },
      { ...makeText('Footer', { x: 60, y: 500, w: 300, h: 20 }), id: 'foot', name: 'Footer' },
    ],
  };
  return { p: { ...p0, deck: { ...p0.deck, artboards: [a] } }, a };
};
const anim = (nodeId: string, effect: Animation['effect'], start: Animation['start'], extra: Partial<Animation> = {}): Animation =>
  ({ id: `${nodeId}-${effect}`, nodeId, effect, start, duration: 0.5, delay: 0, ...extra });

describe('animation order', () => {
  it('groups animations into clicks, with “with” and “after” timed inside a click', () => {
    const steps = buildSteps([
      anim('title', 'fade', 'with'), // before any click: plays as the slide appears
      anim('p1', 'fly', 'click', { direction: 'left' }),
      anim('dot', 'zoom', 'with', { delay: 0.2 }),
      anim('dot', 'pulse', 'after'),
      anim('p1', 'fade-out', 'click'),
    ]);
    expect(steps.map((s) => s.length)).toEqual([1, 3, 1]);
    expect(steps[1].map((x) => x.at)).toEqual([0, 200, 700]);
    expect(stepLength(steps[1])).toBe(1200);
    expect(steps[0][0].anim.nodeId).toBe('title');
  });

  it('hides objects that enter later, and shows what each click leaves on screen', () => {
    const list = [anim('p1', 'fly', 'click'), anim('dot', 'move', 'click', { dx: 100, dy: -20 }), anim('p1', 'fade-out', 'click')];
    expect(stateAfter(list, 0).get('p1')).toMatchObject({ visible: false });
    expect(stateAfter(list, 0).get('dot')).toMatchObject({ visible: true, dx: 0 });
    expect(stateAfter(list, 2).get('p1')!.visible).toBe(true);
    // Step 0 is what plays as the slide appears, so three clicks are four steps.
    expect(stateAfter(list, 3).get('dot')).toMatchObject({ dx: 100, dy: -20 });
    expect(stateAfter(list, 3).get('p1')!.visible).toBe(true);
    expect(stateAfter(list, 4).get('p1')!.visible).toBe(false);
    // Objects without animations are not listed; they are simply part of the slide.
    expect(stateAfter(list, 3).has('title')).toBe(false);
  });

  it('splits the slide into layers that keep the drawing order', () => {
    const { a } = slideWith();
    const layers = animationLayers(a, [anim('p1', 'fade', 'click')]);
    expect(layers.map((l) => [l.animated, l.nodes.map((n) => n.id)])).toEqual([
      [null, ['band', 'title']], ['p1', ['p1']], [null, ['dot', 'foot']],
    ]);
    expect(animationLayers(a, []).length).toBe(1);
  });

  it('replaces movement with a short fade when reduced motion is on', () => {
    const { a } = slideWith();
    const node = a.children[2];
    const item = buildSteps([anim('p1', 'fly', 'click', { duration: 1 })])[1][0];
    const full = framesFor(item, node, a, undefined, false);
    expect(String(full.keyframes[0].transform)).toContain('translateX(-');
    const calm = framesFor(item, node, a, undefined, true);
    expect(calm.keyframes.every((k) => k.transform === 'none')).toBe(true);
    expect(calm.keyframes.map((k) => k.opacity)).toEqual([0, 1]);
    expect(Number(calm.options.duration)).toBeLessThanOrEqual(200);
    const spin = framesFor(buildSteps([anim('dot', 'spin', 'click')])[1][0], a.children[3], a, undefined, true);
    expect(spin.keyframes.every((k) => !String(k.transform).includes('rotate'))).toBe(true);
  });

  it('describes animations in plain words', () => {
    expect(describeAnimation(anim('p1', 'fly', 'after', { direction: 'right', delay: 1 }), 'Point one')).toBe('Fly in from the right: Point one, after the previous, 1 s delay');
  });
});

describe('animations in the presentation', () => {
  it('keeps only valid animations on objects that exist when a file is opened', () => {
    const { p, a } = slideWith();
    const got = normalizeAnimations([
      anim('p1', 'fade', 'click'), { ...anim('ghost', 'fade', 'click') }, { nodeId: 'dot', effect: 'explode' },
      { nodeId: 'dot', effect: 'move', start: 'weird', duration: 999, delay: -4, dx: 30 }, 'junk',
    ], a)!;
    expect(got.map((x) => [x.nodeId, x.effect, x.start])).toEqual([['p1', 'fade', 'click'], ['dot', 'move', 'click']]);
    expect(got[1]).toMatchObject({ duration: 20, delay: 0, dx: 30, dy: 0 });
    const saved = updateSlideMeta(p, [a.id], { animations: [anim('p1', 'fade', 'click'), anim('nope', 'fade', 'click')] });
    const back = normalizePresentation(JSON.parse(JSON.stringify(saved)))!;
    expect(metaOf(back, a.id).animations!.map((x) => x.nodeId)).toEqual(['p1']);
  });

  it('moves animations with their objects when slides are copied', () => {
    const { p, a } = slideWith();
    const withAnims = updateSlideMeta(p, [a.id], { animations: [anim('p1', 'fly', 'click'), anim('dot', 'spin', 'with')] });
    const [copy] = copySlides(withAnims, [a.id]);
    const ids = copy.artboard.children.map((n) => n.id);
    expect(ids).not.toContain('p1');
    expect(copy.meta.animations!.map((x) => x.nodeId)).toEqual([ids[2], ids[3]]);
    expect(copy.meta.animations![0].id).not.toBe('p1-fly');
  });

  it('ignores animations left behind by a deleted object', () => {
    const { a } = slideWith();
    const fewer = { ...a, children: a.children.filter((n) => n.id !== 'dot') };
    expect(liveAnimations([anim('dot', 'spin', 'click'), anim('p1', 'fade', 'click')], fewer).map((x) => x.nodeId)).toEqual(['p1']);
  });
});

describe('transitions in PowerPoint files', () => {
  it('offers the transitions the slideshow draws', () => {
    expect(TRANSITIONS.map((t) => t.id)).toEqual(['none', 'fade', 'dissolve', 'push', 'cover', 'wipe', 'zoom', 'rise']);
  });

  it('writes PowerPoint transitions, and reports the ones and the animations PowerPoint does not get', async () => {
    let { p } = slideWith();
    p = addBlankSlide(p).presentation;
    p = addBlankSlide(p).presentation;
    const [s1, s2, s3] = p.deck.artboards.map((a) => a.id);
    p = updateSlideMeta(p, [s1], { transition: 'dissolve', animations: [anim('p1', 'fly', 'click'), anim('dot', 'spin', 'with')] });
    p = updateSlideMeta(p, [s2], { transition: 'cover' });
    p = updateSlideMeta(p, [s3], { transition: 'rise' });
    const r = await presentationPptx(p);
    expect(r.report.some((l) => /^Slide 1: its 2 animations \(fly in, spin\) are not included/.test(l))).toBe(true);
    expect(r.report).toContain('Slide 3: PowerPoint has no “rise” transition, so it fades in instead.');
    const zip = await JSZip.loadAsync(await new Promise<ArrayBuffer>((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result as ArrayBuffer); fr.onerror = rej; fr.readAsArrayBuffer(r.blob); }));
    const xml = await Promise.all([1, 2, 3].map((i) => zip.file(`ppt/slides/slide${i}.xml`)!.async('string')));
    expect(xml[0]).toContain('<p:dissolve/>');
    expect(xml[1]).toContain('<p:cover dir="l"/>');
    expect(xml[2]).toContain('<p:fade/>');
  });

  it('leaves a file alone when no slide has a transition or timing', async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    expect(await withTransitions(bytes, [{ notes: '', hidden: false, layout: 'blank', transition: 'none', advanceAfter: 0 } as never])).toBe(bytes);
  });
});
