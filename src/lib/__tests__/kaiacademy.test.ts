import { DEFAULT_SHORTCUTS, FIXED_SHORTCUTS } from '../../components/design/studioPrefs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { FEATURES, FEATURE_MODULES } from '../academy/featureRegistry';
import { COURSES, LESSONS, LEVELS } from '../academy/courses';
import { practiceContent, practiceName } from '../academy/practice';
import { ESSENTIAL_LESSONS } from '../academy/lessonsEssential';
import { ADVANCED_LESSONS } from '../academy/lessonsAdvanced';
import { BRIEF_COURSES } from '../academy/courses';
import { PROJECTS, defectReport, qaReport } from '../academy/projects';
import { academyHelpActions, academyGuideUrl } from '../../components/editor/shortcuts/academyHelp';
import { matchesQuery } from '../../components/editor/shortcuts/tellMeState';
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
  it('has the 22 courses across the four levels', () => {
    expect(COURSES).toHaveLength(22);
    expect(COURSES.map((c) => c.number)).toEqual(Array.from({ length: 22 }, (_, i) => i + 1));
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
    // KaiStudio has its own keys, listed in its Keyboard shortcuts window.
    const studio = [...Object.values(DEFAULT_SHORTCUTS), ...FIXED_SHORTCUTS.map(([k]) => k)];
    for (const l of LESSONS) for (const s of l.shortcuts) {
      expect(l.courseId === 'kaistudio' ? [...keys, ...studio] : keys, `${l.id}: ${s}`).toContain(s.split(' ')[0]);
    }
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
    expect(courseProgress('tables', p)).toEqual({ done: 1, total: LESSONS.filter((l) => l.courseId === 'tables').length });
    expect(Object.keys(completeLesson('no-such-lesson'))).not.toContain('no-such-lesson');
  });
  it('feature health comes from facts: tests listed and lessons written', () => {
    const del = featureHealth(FEATURES.find((f) => f.id === 'delete-table')!);
    expect(del).toMatchObject({ implemented: true, tested: true, documented: true });
    const collab = featureHealth(FEATURES.find((f) => f.id === 'kaipresent-collaboration')!);
    expect(collab).toMatchObject({ implemented: false, tested: false, documented: false });
  });
});

describe('KaiAcademy essential courses (milestone 2)', () => {
  it('every milestone 2 course has at least three guides', () => {
    for (const c of COURSES.filter((x) => x.milestone === 2)) {
      expect(LESSONS.filter((l) => l.courseId === c.id).length, c.id).toBeGreaterThanOrEqual(3);
    }
  });
  it('every practice document can be made, from a real template or fictional lines, with a Practice: name', () => {
    for (const l of LESSONS.filter((x) => x.practice)) {
      const made = practiceContent(l.practice!);
      expect(made, l.id).not.toBeNull();
      expect(() => JSON.parse(made!.content), l.id).not.toThrow();
      expect(practiceName(l)).toMatch(/^Practice: /);
    }
  });
  it('every essential guide that names a button lists it for the browser check', () => {
    // Guides with no ui list say only things the browser test cannot click (e.g. a long table breaking).
    const unchecked = ESSENTIAL_LESSONS.filter((l) => !l.ui?.length).map((l) => l.id);
    expect(unchecked.sort()).toEqual(['img-crop-wrap', 'tbl-long', 'tbl-paste']);
  });
});

describe('KaiAcademy contextual help and UI checks', () => {
  it('Tell me offers the matching guide and opens it in KaiAcademy', () => {
    const opened: string[] = [];
    const learn = academyHelpActions((u) => opened.push(u));
    const hit = learn.filter((a) => matchesQuery(a, 'formula'));
    expect(hit.map((a) => a.label)).toContain('Learn: Add up a column with a formula');
    hit.find((a) => a.label === 'Learn: Add up a column with a formula')!.run();
    expect(opened).toEqual([academyGuideUrl('tbl-formula')]);
    expect(academyGuideUrl('tbl-formula')).toBe('/app?view=academy&lesson=tbl-formula');
  });
  it('the browser test list of controls named by guides is up to date', () => {
    // The browser tests read this file to click through every control a guide names.
    // Regenerate with: KW_WRITE_ACADEMY_UI=1 npx vitest run src/lib/__tests__/kaiacademy.test.ts
    const want = JSON.stringify(LESSONS.filter((l) => l.ui?.length).map((l) => ({ id: l.id, ui: l.ui })), null, 1) + '\n';
    const file = resolve(root, 'e2e/academy-ui-checks.json');
    if (process.env.KW_WRITE_ACADEMY_UI) writeFileSync(file, want);
    expect(readFileSync(file, 'utf8')).toBe(want);
  });
});

describe('KaiAcademy 1.0 courses, projects and tutorial checks (Phase 10)', () => {
  it('every course the brief lists is covered by a KaiAcademy course that has guides', () => {
    expect(BRIEF_COURSES).toHaveLength(20);
    for (const b of BRIEF_COURSES) {
      for (const id of b.courses) expect(COURSES.some((c) => c.id === id), `${b.title}: ${id}`).toBe(true);
      expect(LESSONS.some((l) => b.courses.includes(l.courseId)), b.title).toBe(true);
    }
  });
  it('every new guide that names a control lists it for the browser check', () => {
    // ks-export names controls inside the KaiStudio export dialog, off-work names none to click.
    expect(ADVANCED_LESSONS.filter((l) => !l.ui?.length).map((l) => l.id).sort()).toEqual(['ks-export', 'off-work']);
  });
  it('the nine projects use real guides, build their practice documents and are each done by a real browser test', () => {
    expect(PROJECTS).toHaveLength(9);
    const e2e = readFileSync(resolve(root, 'e2e/real-world.e2e.mjs'), 'utf8');
    const titles = [...e2e.matchAll(/^test\('([^']+)'/gm)].map((m) => m[1]);
    for (const p of PROJECTS) {
      for (const id of p.lessons) expect(LESSONS.some((l) => l.id === id), `${p.id} → ${id}`).toBe(true);
      expect(p.verifiedBy.length, p.id).toBeGreaterThan(0);
      for (const t of p.verifiedBy) expect(titles.some((x) => x.startsWith(t)), `${p.id}: no browser test starts “${t}”`).toBe(true);
      if (p.practice) expect(practiceContent(p.practice), p.id).not.toBeNull();
    }
  });
  it('a problem report says which guide, which version, which step and what happened, so it can be repeated', () => {
    const r = defectReport({ kind: 'guide', id: 'pdf-smaller', appVersion: '1.0.0 (test)', step: '2. Select Make smaller and save the new copy.', happened: 'Nothing downloaded.' });
    expect(r).toContain('Guide: Make a PDF smaller and save its pictures (pdf-smaller, guide version 1, checked against KaiWriter 1.0.0');
    expect(r).toContain('KaiWriter version: 1.0.0 (test)');
    expect(r).toContain('Step: 2. Select Make smaller and save the new copy.');
    expect(r).toContain('What should happen: A new, smaller PDF; the original is unchanged.');
    expect(r).toContain('What happened: Nothing downloaded.');
    expect(r).toMatch(/Steps in the guide:\n1\. Open the PDF/);
    expect(defectReport({ kind: 'project', id: 'proj-recover', appVersion: 'x', happened: 'y' })).toContain('Project: Recover an entire workspace (proj-recover)');
  });
  it('finds the new guides in ordinary words', () => {
    expect(searchAcademy('make a pdf smaller').slice(0, 3).map((r) => r.id)).toContain('pdf-smaller');
    expect(searchAcademy('rehearse my talk').slice(0, 3).map((r) => r.id)).toContain('kp-rehearse');
    expect(searchAcademy('quotation proposal').slice(0, 3).map((r) => r.id)).toContain('biz-proposal');
  });
  it('the tutorial check record in docs is up to date', () => {
    const file = resolve(root, 'docs/KAIACADEMY_QA.md');
    if (process.env.KW_WRITE_ACADEMY_UI) writeFileSync(file, qaReport());
    expect(readFileSync(file, 'utf8')).toBe(qaReport());
  });
});
