import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { FEATURES, FEATURE_MODULES } from '../academy/featureRegistry';
import { COURSES, LESSONS, LEVELS } from '../academy/courses';
import { searchAcademy } from '../academy/academySearch';
import { completeLesson, courseProgress, coverageReport, featureHealth, nextLesson, readProgress } from '../academy/progress';
import { SHORTCUTS } from '../../components/editor/shortcuts/shortcutList';

const root = resolve(__dirname, '../../..');

describe('KaiAcademy feature registry', () => {
  it('has unique ids, known modules, and every available feature names real test files', () => {
    const ids = FEATURES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const f of FEATURES) {
      expect(FEATURE_MODULES).toContain(f.module);
      if (f.status === 'available') expect(f.tests.length, f.id).toBeGreaterThan(0);
      if (f.status !== 'available') expect(f.limits, `${f.id} must say what is missing`).toBeTruthy();
      for (const t of f.tests) expect(existsSync(resolve(root, t)), `${f.id}: ${t}`).toBe(true);
    }
  });
  it('only quotes shortcuts that are in the Keyboard Shortcuts list', () => {
    const keys = new Set(SHORTCUTS.map((s) => s.keys));
    for (const f of FEATURES) if (f.shortcut && f.shortcut !== 'F7') expect(keys.has(f.shortcut), `${f.id}: ${f.shortcut}`).toBe(true);
  });
});

describe('KaiAcademy courses and lessons', () => {
  it('has the 17 courses across the four levels', () => {
    expect(COURSES).toHaveLength(17);
    expect(COURSES.map((c) => c.number)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
    for (const c of COURSES) expect(Object.keys(LEVELS).map(Number)).toContain(c.level);
  });
  it('every lesson has the standard structure and teaches only features the app has', () => {
    const ids = LESSONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of LESSONS) {
      expect(COURSES.some((c) => c.id === l.courseId), l.id).toBe(true);
      expect(l.objective && l.explanation && l.example && l.exercise && l.expected, l.id).toBeTruthy();
      expect(l.steps.length, l.id).toBeGreaterThan(1);
      expect(l.check.length, l.id).toBeGreaterThan(0);
      for (const q of l.check) expect(q.answer).toBeLessThan(q.options.length);
      for (const n of [...l.next, ...l.prerequisites]) expect(ids, `${l.id} → ${n}`).toContain(n);
      for (const fid of l.featureIds) {
        const f = FEATURES.find((x) => x.id === fid);
        expect(f, `${l.id}: ${fid}`).toBeTruthy();
        expect(f!.status, `${l.id} teaches ${fid}`).not.toBe('planned');
      }
      expect(l.checkedOn.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(coverageReport().broken).toEqual([]);
  });
  it('lesson shortcuts are real', () => {
    const keys = SHORTCUTS.map((s) => s.keys);
    for (const l of LESSONS) for (const s of l.shortcuts) expect(keys, `${l.id}: ${s}`).toContain(s.split(' ')[0]);
  });
});

describe('KaiAcademy offline search', () => {
  it('“delete table”, “remove table” and “get rid of table” all find the same guide first', () => {
    for (const q of ['delete table', 'remove table', 'get rid of table', 'how do I get rid of a table']) {
      expect(searchAcademy(q)[0]?.id, q).toBe('qg-delete-table');
    }
  });
  it('finds by menu name, by keys and by other words', () => {
    expect(searchAcademy('Table Layout').some((r) => r.id === 'table-layout')).toBe(true);
    expect(searchAcademy('ctrl+h')[0]?.title).toBe('Find and replace');
    expect(searchAcademy('email a pdf')[0]?.id).toBe('qg-send');
    expect(searchAcademy('powerpoint template').slice(0, 3).map((r) => r.id)).toContain('qg-presentation-template');
    expect(searchAcademy('google calendar').some((r) => r.id === 'qg-calendar-import')).toBe(true);
    expect(searchAcademy('')).toEqual([]);
    expect(searchAcademy('zzqx')).toEqual([]);
  });
});

describe('KaiAcademy progress and feature health', () => {
  beforeEach(() => localStorage.clear());
  it('records finished lessons on this device and suggests the next one', () => {
    expect(nextLesson(readProgress())).toBe(LESSONS[0].id);
    const p = completeLesson('qg-insert-table', 1, 1);
    expect(readProgress()['qg-insert-table'].done).toBe(true);
    expect(nextLesson(p)).toBe('qg-delete-table');
    expect(courseProgress('tables', p)).toEqual({ done: 1, total: 2 });
    expect(Object.keys(completeLesson('no-such-lesson'))).not.toContain('no-such-lesson');
  });
  it('feature health comes from facts: tests listed and lessons written', () => {
    const del = featureHealth(FEATURES.find((f) => f.id === 'delete-table')!);
    expect(del).toMatchObject({ implemented: true, tested: true, documented: true });
    const collab = featureHealth(FEATURES.find((f) => f.id === 'kaipresent-collaboration')!);
    expect(collab).toMatchObject({ implemented: false, tested: false, documented: false });
  });
});
