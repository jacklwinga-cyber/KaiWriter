/**
 * Data integrity: a saved presentation opens exactly as it was, opening never crashes on a damaged
 * or edited file, and checking a file twice changes nothing the second time.
 */
import { describe, expect, it } from 'vitest';
import { PRESENTATION_TEMPLATES, presentationFromTemplate } from '../present/templates';
import { normalizePresentation, SLIDE_SIZES, type Presentation } from '../present/model';
import { readNativeFile, writeNativeFile } from '../present/nativeFile';
import { addComment } from '../present/comments';

/** A small, repeatable random number source, so a failure can be reproduced. */
function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
const JUNK: unknown[] = [null, undefined, -1, 0, 1e308, NaN, '', 'x'.repeat(5000), [], {}, true, '<script>alert(1)</script>', { __proto__: { polluted: true } }, [1, [2, [3]]]];

/** Replaces one value somewhere in the object tree with junk. */
function mutate(v: unknown, r: () => number): unknown {
  const clone = JSON.parse(JSON.stringify(v));
  const paths: Array<[Record<string, unknown> | unknown[], string | number]> = [];
  const visit = (o: unknown, depth: number) => {
    if (!o || typeof o !== 'object' || depth > 12) return;
    for (const k of Object.keys(o)) { paths.push([o as Record<string, unknown>, k]); visit((o as Record<string, unknown>)[k], depth + 1); }
  };
  visit(clone, 0);
  const [obj, key] = paths[Math.floor(r() * paths.length)];
  if (r() < 0.25) delete (obj as Record<string, unknown>)[key as string];
  else (obj as Record<string, unknown>)[key as string] = JUNK[Math.floor(r() * JUNK.length)];
  return clone;
}
const strip = (p: Presentation) => JSON.parse(JSON.stringify({ ...p, updatedAt: 0 }));

describe('Presentation data integrity', () => {
  it('checking a presentation twice gives the same result as checking it once, for every template', () => {
    for (const t of PRESENTATION_TEMPLATES) {
      const once = normalizePresentation(JSON.parse(JSON.stringify(presentationFromTemplate(t.id, SLIDE_SIZES[0])!)))!;
      const twice = normalizePresentation(JSON.parse(JSON.stringify(once)))!;
      expect(strip(twice), t.id).toEqual(strip(once));
    }
  });

  it('3,000 randomly damaged files never crash opening, and what opens is itself stable', () => {
    const r = rng(20261227);
    const base = presentationFromTemplate('company-introduction', SLIDE_SIZES[0])!;
    let opened = 0;
    for (let i = 0; i < 3000; i++) {
      let v: unknown = base;
      const hits = 1 + Math.floor(r() * 4);
      for (let h = 0; h < hits; h++) v = mutate(v, r);
      let p: Presentation | null = null;
      expect(() => { p = normalizePresentation(v); }, `case ${i}`).not.toThrow();
      if (p) {
        opened++;
        const again = normalizePresentation(JSON.parse(JSON.stringify(p)));
        expect(again && strip(again), `case ${i} is not stable`).toEqual(strip(p));
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      }
    }
    // Most single damages are repaired rather than refused.
    expect(opened).toBeGreaterThan(2000);
  }, 60_000);

  it('saving to a .kaipresent file and opening it keeps every slide, note, comment and setting', async () => {
    for (const t of PRESENTATION_TEMPLATES.filter((_, i) => i % 4 === 0)) {
      let p = presentationFromTemplate(t.id, SLIDE_SIZES[0])!;
      p = addComment(p, p.deck.artboards[0].id, 'Check the title', 'Sam', undefined, 1000);
      const back = (await readNativeFile(await writeNativeFile(p))).presentation;
      // The file opens as a new presentation with new ids; everything else must match.
      const ids = new Map<string, string>();
      const pair = (x: { id: string; children?: unknown }, y: { id: string; children?: unknown }) => {
        ids.set(y.id, x.id);
        if (Array.isArray(x.children) && Array.isArray(y.children)) x.children.forEach((c, k) => y.children && pair(c, (y.children as typeof x[])[k] ?? c));
      };
      p.deck.artboards.forEach((a, i) => pair(a, back.deck.artboards[i]));
      const unmap = (s: string) => s.replace(/[A-Za-z0-9_-]{6,}/g, (x) => ids.get(x) ?? x);
      // Group sizes are recomputed on opening, so a size can differ in the 14th decimal place; compare to 6.
      const shape = (q: Presentation) => JSON.parse(unmap(JSON.stringify({ deck: q.deck.artboards, slides: q.slides, sections: q.sections.map((s) => ({ ...s, id: '' })), theme: q.theme, master: q.master, comments: q.comments, size: q.size, name: q.name }, (_k, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v))));
      expect(shape(back), t.id).toEqual(shape(p));
    }
  }, 120_000);
});
