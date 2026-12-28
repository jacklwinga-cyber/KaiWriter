import { beforeEach, describe, expect, it } from 'vitest';
import { PATHS, missingPathLessons, pathRecommendations, pathState } from '../academy/paths';
import { PLANTED_MISTAKES, PROOFREAD_PRACTICE, assessLetter, assessPitch, assessPoster, assessProofread, assessProposal, docFacts } from '../academy/assess';
import { cleanLearner, mergeLearner, readLearner, recordPathAttempt, setPathProject, startPath } from '../academy/learner';
import { practiceContent } from '../academy/practice';
import { lessonById } from '../academy/courses';
import type { Design } from '../design/model';
import type { Presentation } from '../present/model';

beforeEach(() => localStorage.clear());

const doc = (...children: unknown[]) => JSON.stringify({ root: { type: 'root', children } });
const p = (...t: (string | { text: string; format: number })[]) => ({ type: 'paragraph', children: t.map((x) => (typeof x === 'string' ? { type: 'text', text: x, format: 0 } : { type: 'text', ...x })) });
const table = (cols: number, rows: number) => ({ type: 'table', children: Array.from({ length: rows }, () => ({ type: 'tablerow', children: Array.from({ length: cols }, () => ({ type: 'tablecell', children: [p('x')] })) })) });
const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

describe('KaiAcademy 2.0 milestone 5: learning paths', () => {
  it('has the seven paths of the brief, built only from guides that exist, each with a final project except AI productivity', () => {
    expect(PATHS.map((x) => x.title)).toEqual(['Beginner', 'Professional business', 'Creative designer', 'Presentation designer', 'Advanced writing and language', 'AI productivity', 'Privacy and data protection']);
    expect(missingPathLessons()).toEqual([]);
    expect(PATHS.find((x) => x.id === 'path-beginner')!.steps).toHaveLength(10);
    for (const x of PATHS) if (x.id !== 'path-ai') expect(x.final, x.id).toBeTruthy();
    // Gaps are said plainly rather than filled with an unrelated guide.
    expect(PATHS.find((x) => x.id === 'path-ai')!.notYet.length).toBeGreaterThan(0);
    expect(PATHS.find((x) => x.id === 'path-business')!.notYet.join(' ')).toMatch(/Mail merge/);
    for (const x of PATHS) for (const s of x.steps) expect(lessonById(s.lesson), `${x.id} ${s.lesson}`).toBeTruthy();
  });

  it('counts progress, recommends the next guide of a started path, then its final project', () => {
    const path = PATHS.find((x) => x.id === 'path-writing')!;
    let l = startPath(path.id, 1000);
    expect(pathState(path, {}, l)).toMatchObject({ done: 0, total: 5, next: 'pr-spelling', finalPassed: false, complete: false });
    expect(pathRecommendations({}, l)[0]).toMatchObject({ path: path.id, lesson: 'pr-spelling' });
    const all = Object.fromEntries(path.steps.map((s) => [s.lesson, { done: true, at: 1 }]));
    expect(pathRecommendations(all, l)[0].path).toBe(path.id); expect(pathRecommendations(all, l)[0].lesson).toBeUndefined();
    l = recordPathAttempt(path.id, 8, 9, 2000);
    expect(pathState(path, all, l).complete).toBe(false);
    l = recordPathAttempt(path.id, 9, 9, 3000);
    expect(pathState(path, all, l).complete).toBe(true);
    expect(pathRecommendations(all, l)).toEqual([]);
    // Paths not started are not recommended.
    expect(pathRecommendations({}, cleanLearner({}))).toEqual([]);
  });

  it('keeps every attempt and the practice document, and a restored backup never loses them', () => {
    startPath('path-beginner', 10);
    setPathProject('path-beginner', 'practice-path-beginner-123');
    recordPathAttempt('path-beginner', 3, 5, 20);
    const mine = readLearner();
    expect(mine.paths['path-beginner']).toEqual({ startedAt: 10, projectDoc: 'practice-path-beginner-123', attempts: [{ at: 20, passed: 3, total: 5 }] });
    const restored = { paths: { 'path-beginner': { startedAt: 5, attempts: [{ at: 15, passed: 1, total: 5 }, { at: 20, passed: 3, total: 5 }] }, 'path-creative': { startedAt: 7, attempts: [] } } };
    const m = mergeLearner(mine, restored);
    expect(m.paths['path-beginner']).toEqual({ startedAt: 5, projectDoc: 'practice-path-beginner-123', attempts: [{ at: 15, passed: 1, total: 5 }, { at: 20, passed: 3, total: 5 }] });
    expect(m.paths['path-creative']).toBeTruthy();
    // Unknown paths, bad numbers and foreign document ids are dropped.
    const c = cleanLearner({ paths: { 'path-nope': { startedAt: 1, attempts: [] }, 'path-ai': { startedAt: 1, projectDoc: '../../etc', attempts: [{ at: 1, passed: 9, total: 2 }, { at: 'x' }] } } });
    expect(c.paths).toEqual({ 'path-ai': { startedAt: 1, attempts: [] } });
  });
});

describe('KaiAcademy 2.0 milestone 5: objective checks', () => {
  it('reads tables, pictures, headings, bold text and words from a saved document', () => {
    const f = docFacts(doc({ type: 'heading', tag: 'h1', children: [{ type: 'text', text: 'Title', format: 0 }] }, p({ text: 'Bold', format: 1 }, ' text here'), table(3, 2), { type: 'image' }));
    expect(f).toMatchObject({ tables: [{ rows: 2, cols: 3 }], images: 1, headings: 1, boldRuns: 1 });
    expect(f.words).toBe(10);
    expect(docFacts('not json').words).toBe(0);
  });

  it('beginner letter: fails with a reason and a guide for each missing part, then passes', () => {
    const empty = assessLetter(doc(p('Dear [Name],')));
    expect(empty.passed).toBe(0);
    expect(empty.results.find((r) => r.id === 'table')).toMatchObject({ passed: false, found: 'no table', lesson: 'qg-insert-table' });
    expect(empty.results.find((r) => r.id === 'filled')!.found).toMatch(/\[Name\]/);
    const good = assessLetter(doc(p({ text: 'Sample Ltd', format: 1 }), { type: 'image' }, p(words(70)), table(2, 2)));
    expect(good.passed).toBe(good.total);
    // The practice letter itself does not pass until it is filled in.
    const practice = practiceContent({ template: 'business-letter' })!;
    expect(assessLetter(practice.content).passed).toBeLessThan(5);
  });

  it('writing path: the practice report has all eight planted mistakes; correcting them, and keeping the report, passes', () => {
    const made = practiceContent({ lines: PROOFREAD_PRACTICE })!;
    const before = assessProofread(made.content);
    expect(before.total).toBe(PLANTED_MISTAKES.length + 1);
    expect(before.passed).toBe(1); // only "the rest is kept"
    let fixed = made.content;
    for (const m of PLANTED_MISTAKES) fixed = fixed.replace(m.wrong, m.right);
    const after = assessProofread(fixed);
    expect(after.passed).toBe(after.total);
    // Deleting the sentences is not a correction.
    expect(assessProofread(doc(p('Practice report'))).results.find((r) => r.id === 'kept')!.passed).toBe(false);
  });

  it('proposal: needs headings, photographs, a table, branding and nothing left in brackets', () => {
    const h = (t: string) => ({ type: 'heading', tag: 'h2', children: [{ type: 'text', text: t, format: 0 }] });
    const good = doc(h('Scope'), h('Price'), h('Next steps'), { type: 'image' }, { type: 'image' }, table(3, 4));
    expect(assessProposal(good, true).passed).toBe(5);
    expect(assessProposal(good, false).results.find((r) => r.id === 'brand')!.passed).toBe(false);
  });

  it('creative poster: measures structure only and asks the creative questions without scoring them', () => {
    const shape = (name: string, extra: object = {}) => ({ id: name, name, type: 'rect', x: 0, y: 0, w: 1, h: 1, rotation: 0, opacity: 1, fill: '#000', stroke: null, strokeWidth: 0, ...extra });
    const d = { artboards: [{ children: [
      shape('Sky', { fillPaint: { kind: 'linear' } }), shape('Sun'), shape('Mountains'), shape('Rectangle'), shape('Rectangle 2'),
      { ...shape('Rocket'), type: 'group', children: [shape('Body'), shape('Window')] }, { ...shape('Title'), type: 'text' },
    ] }] } as unknown as Design;
    const a = assessPoster(d);
    expect(a.passed).toBe(a.total);
    expect(a.reflect.length).toBeGreaterThan(0);
    const bare = assessPoster({ artboards: [{ children: [shape('Rectangle')] }] } as unknown as Design);
    expect(bare.results.find((r) => r.id === 'named')!.passed).toBe(false);
  });

  it('pitch: slides, a title, notes on every slide, a theme and something visual', () => {
    const board = (id: string, kids: object[]) => ({ id, children: kids });
    const text = { id: 't', name: 'Title', type: 'text' };
    const boards = Array.from({ length: 6 }, (_, i) => board(`s${i}`, i === 0 ? [text] : i === 2 ? [{ id: 'i', name: 'Photo', type: 'image' }] : []));
    const pres = { deck: { artboards: boards }, slides: Object.fromEntries(boards.map((b) => [b.id, { notes: 'Say this.' }])), theme: { id: 'x' }, brandId: null } as unknown as Presentation;
    expect(assessPitch(pres).passed).toBe(5);
    const noNotes = { ...pres, slides: { s0: { notes: 'x' } } } as unknown as Presentation;
    expect(assessPitch(noNotes).results.find((r) => r.id === 'notes')!.found).toBe('1 of 6 slides have notes');
  });
});
