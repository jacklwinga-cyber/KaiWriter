/**
 * Performance on a 500-slide presentation (the most KaiPresent holds). The limits are generous so the
 * test only fails on a real slowdown; the measured times are printed and recorded in the docs.
 */
import { describe, expect, it } from 'vitest';
import { PRESENTATION_TEMPLATES, presentationFromTemplate } from '../present/templates';
import { MAX_SLIDES, normalizePresentation, SLIDE_SIZES, type Presentation } from '../present/model';
import { readNativeFile, writeNativeFile } from '../present/nativeFile';
import { reviewPresentation } from '../present/review';
import { analyseForRefresh } from '../present/refresh';
import { presentationPptx } from '../present/pptxExport';
import { addComment } from '../present/comments';

function bigDeck(): Presentation {
  const base = presentationFromTemplate(PRESENTATION_TEMPLATES[0].id, SLIDE_SIZES[0])!;
  const artboards = [];
  const slides: Presentation['slides'] = {};
  for (let i = 0; artboards.length < MAX_SLIDES; i++) {
    const t = presentationFromTemplate(PRESENTATION_TEMPLATES[i % PRESENTATION_TEMPLATES.length].id, SLIDE_SIZES[0])!;
    for (const a of t.deck.artboards) { if (artboards.length >= MAX_SLIDES) break; artboards.push(a); slides[a.id] = { ...t.slides[a.id], notes: `Speaker notes for slide ${artboards.length}. `.repeat(6) }; }
  }
  let p: Presentation = { ...base, deck: { ...base.deck, artboards }, slides, sections: [] };
  for (let i = 0; i < 200; i++) p = addComment(p, artboards[i * 2].id, `Comment ${i}`, 'Sam', undefined, 1000 + i);
  return p;
}
const time = async <T>(f: () => T | Promise<T>) => { const t = performance.now(); const r = await f(); return { r, ms: Math.round(performance.now() - t) }; };

describe('KaiPresent with 500 slides', () => {
  it('opens, saves, checks and exports within generous limits', async () => {
    const p = bigDeck();
    expect(p.deck.artboards).toHaveLength(MAX_SLIDES);
    const norm = await time(() => normalizePresentation(JSON.parse(JSON.stringify(p))));
    expect(norm.r!.deck.artboards).toHaveLength(MAX_SLIDES);
    const save = await time(() => writeNativeFile(p));
    const open = await time(() => readNativeFile(save.r));
    expect(open.r.presentation.deck.artboards).toHaveLength(MAX_SLIDES);
    const review = await time(() => reviewPresentation(p));
    const refresh = await time(() => analyseForRefresh(p));
    const pptx = await time(() => presentationPptx(p, { rasterise: async () => null, svgToPng: async () => null }));
    const results = { check: norm.ms, save: save.ms, open: open.ms, review: review.ms, refresh: refresh.ms, pptx: pptx.ms, fileKB: Math.round(save.r.size / 1024), pptxKB: Math.round(pptx.r.blob.size / 1024) };
    console.log('KaiPresent 500-slide timings (ms):', JSON.stringify(results));
    expect(norm.ms).toBeLessThan(5000);
    expect(save.ms + open.ms).toBeLessThan(30000);
    expect(review.ms).toBeLessThan(10000);
    expect(refresh.ms).toBeLessThan(10000);
    expect(pptx.ms).toBeLessThan(60000);
  }, 180_000);
});
