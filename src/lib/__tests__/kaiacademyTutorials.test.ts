import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { TARGETS, findTarget, targetSelector } from '../academy/targets';
import { TUTORIALS, stepDone, takeSnapshot, tutorialById, type Snapshot } from '../academy/tutorials';
import { FEATURES } from '../academy/featureRegistry';
import { lessonById } from '../academy/courses';
import { readLearner, recordTutorial, mergeLearner } from '../academy/learner';
import { logProblem, readProblems } from '../academy/tour';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? (f === '__tests__' ? [] : files(p)) : /\.tsx?$/.test(f) ? [p] : []; });
const source = files('src').map((f) => readFileSync(f, 'utf8')).join('\n');

const snap = (p: Partial<Snapshot>): Snapshot => ({ tables: [], text: '', tab: null, visible: [], status: '', counts: {}, checked: [], values: {}, ...p });

beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; });

describe('KaiAcademy guided tutorials', () => {
  it('sets every target name on a real control in the app', () => {
    for (const t of TARGETS) {
      if (t.tab || t.id === 'editor.page') continue;
      expect(source, `${t.id} is not set on any control`).toMatch(new RegExp(`(data-kw-target|target)="${t.id.replace(/\./g, '\\.')}"|([tT]arget)=\\{[^\\n]*['"]${t.id.replace(/\./g, '\\.')}['"]`));
    }
    for (const t of TARGETS) for (const o of t.opens ?? []) expect(TARGETS.some((x) => x.id === o), `${t.id} opens ${o}`).toBe(true);
  });

  it('only uses registered targets, real guides and available or experimental features', () => {
    for (const t of TUTORIALS) {
      expect(lessonById(t.lessonId), t.id).toBeTruthy();
      for (const f of t.featureIds) expect(FEATURES.find((x) => x.id === f)?.status, `${t.id}: ${f}`).toMatch(/available|experimental/);
      expect(new Set(t.steps.map((s) => s.id)).size).toBe(t.steps.length);
      for (const s of t.steps) {
        expect(TARGETS.some((x) => x.id === s.target), `${t.id}/${s.id}`).toBe(true);
        if (s.expect.kind === 'visible') expect(TARGETS.some((x) => x.id === (s.expect as { target: string }).target)).toBe(true);
        expect(s.recovery.length).toBeGreaterThan(10);
      }
      if (t.workspace === 'document') expect(t.practice, `${t.id} must use a practice document`).toBeTruthy();
    }
  });

  it('checks the result in the app, not the click', () => {
    const before = snap({ tables: [{ rows: 2, cols: 2 }], text: 'We will recieve it' });
    expect(stepDone({ kind: 'tableAdded', cols: 3, rows: 4 }, before, snap({ tables: [{ rows: 2, cols: 2 }, { rows: 4, cols: 3 }] }))).toBe(true);
    expect(stepDone({ kind: 'tableAdded', cols: 3, rows: 4 }, before, snap({ tables: [{ rows: 2, cols: 2 }, { rows: 3, cols: 3 }] }))).toBe(false);
    expect(stepDone({ kind: 'rowAdded' }, before, snap({ tables: [{ rows: 3, cols: 2 }] }))).toBe(true);
    expect(stepDone({ kind: 'rowAdded' }, before, before)).toBe(false);
    expect(stepDone({ kind: 'tableRemoved' }, before, snap({}))).toBe(true);
    expect(stepDone({ kind: 'tableRestored' }, snap({}), before)).toBe(true);
    expect(stepDone({ kind: 'textGone', text: 'recieve' }, before, snap({ text: 'We will receive it' }))).toBe(true);
    // A word that was never there cannot be "fixed".
    expect(stepDone({ kind: 'textGone', text: 'teh' }, before, before)).toBe(false);
    expect(stepDone({ kind: 'tab', tab: 'Insert' }, before, snap({ tab: 'Insert' }))).toBe(true);
    expect(stepDone({ kind: 'status', match: 'Encrypted backup verified' }, before, snap({ status: 'Encrypted backup verified: 3 documents' }))).toBe(true);
  });

  it('reads tables, text, the open tab and visible controls from the page', () => {
    document.body.innerHTML = `<button data-kw-tab="Insert" data-kw-active></button><div data-lexical-editor="true"><p>Hello</p><table><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></table></div><button data-kw-target="editor.undo">Undo</button><p role="status">Saved</p>`;
    for (const el of document.querySelectorAll<HTMLElement>('*')) el.getBoundingClientRect = () => ({ width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10, x: 0, y: 0, toJSON: () => ({}) });
    const s = takeSnapshot();
    expect(s.tables).toEqual([{ rows: 2, cols: 3 }]);
    expect(s.text).toBe('Hello');
    expect(s.tab).toBe('Insert');
    expect(s.visible).toEqual(expect.arrayContaining(['editor.undo', 'editor.page', 'editor.tab.Insert']));
    expect(s.status).toBe('Saved');
    expect(findTarget('editor.table.delete')).toBeNull();
    expect(targetSelector(TARGETS.find((t) => t.id === 'editor.tab.Review')!)).toBe('button[data-kw-tab="Review"]');
  });

  it('keeps carried-out and skipped steps apart, and only counts a run with no skips as completed', () => {
    recordTutorial('tut-table', 6, 2, 8, 1000);
    expect(readLearner().tutorials['tut-table']).toEqual({ at: 1000, done: 6, skipped: 2, total: 8, completed: false });
    recordTutorial('tut-table', 8, 0, 8, 2000);
    expect(readLearner().tutorials['tut-table'].completed).toBe(true);
    // A forged "completed" flag is ignored: it is worked out from the counts.
    expect(mergeLearner({}, { tutorials: { 'tut-x': { at: 1, done: 1, skipped: 1, total: 3, completed: true } } }).tutorials['tut-x'].completed).toBe(false);
  });

  it('notes a missing control once per step and version', () => {
    const p = { tutorial: 'tut-table', step: 'add-row', target: 'editor.table.insertRowBelow', reason: 'not found', appVersion: '1.0.0' };
    logProblem(p, 1); logProblem(p, 2); logProblem({ ...p, appVersion: '1.0.1' }, 3);
    expect(readProblems().map((x) => x.at)).toEqual([3, 1]);
  });
});

describe('KaiAcademy 2.0 milestone 4: the KaiStudio gradient tutorial', () => {
  it('checks real changes: a new design, an added stop, a value typed and a choice made', () => {
    expect(stepDone({ kind: 'status', match: 'New ', fresh: true }, snap({ status: 'New A4 portrait design.' }), snap({ status: 'New A4 portrait design.' }))).toBe(false);
    expect(stepDone({ kind: 'status', match: 'New ', fresh: true }, snap({ status: 'Saved.' }), snap({ status: 'New A4 portrait design.' }))).toBe(true);
    expect(stepDone({ kind: 'moreOf', target: 'studio.fill.stop' }, snap({ counts: { 'studio.fill.stop': 2 } }), snap({ counts: { 'studio.fill.stop': 2 } }))).toBe(false);
    expect(stepDone({ kind: 'moreOf', target: 'studio.fill.stop' }, snap({ counts: { 'studio.fill.stop': 2 } }), snap({ counts: { 'studio.fill.stop': 3 } }))).toBe(true);
    expect(stepDone({ kind: 'value', target: 'studio.fill.stopOpacity', value: '0' }, snap({}), snap({ values: { 'studio.fill.stopOpacity': '100' } }))).toBe(false);
    expect(stepDone({ kind: 'value', target: 'studio.fill.stopOpacity', value: '0' }, snap({}), snap({ values: { 'studio.fill.stopOpacity': '0' } }))).toBe(true);
    expect(stepDone({ kind: 'checked', target: 'studio.fill.radial' }, snap({}), snap({ checked: ['studio.fill.radial'] }))).toBe(true);
  });
  it('reads stops, values and choices from the screen', () => {
    document.body.innerHTML = '<div data-kw-target="studio.fill"><button role="radio" aria-checked="true" data-kw-target="studio.fill.radial"></button><div data-kw-target="studio.fill.stops"><button data-kw-target="studio.fill.stop"></button><button data-kw-target="studio.fill.stop"></button></div><input data-kw-target="studio.fill.stopOpacity" value="0"></div>';
    for (const el of document.querySelectorAll<HTMLElement>('*')) el.getBoundingClientRect = () => ({ width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10, x: 0, y: 0, toJSON: () => ({}) });
    const s = takeSnapshot();
    expect(s.counts['studio.fill.stop']).toBe(2);
    expect(s.checked).toContain('studio.fill.radial');
    expect(s.values['studio.fill.stopOpacity']).toBe('0');
  });
  it('belongs to the gradient guide and every step points at a registered control', () => {
    const t = tutorialById('tut-gradient')!;
    expect(t.lessonId).toBe('ks-gradients');
    expect(t.note).toMatch(/new KaiStudio design/);
    for (const s of t.steps) expect(TARGETS.some((x) => x.id === s.target), s.id).toBe(true);
  });
});
