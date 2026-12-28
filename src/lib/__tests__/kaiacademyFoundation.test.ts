import { beforeEach, describe, expect, it } from 'vitest';
import { CENTRES, COURSES, LESSONS, courseDetails, lessonsOfCourse } from '../academy/courses';
import { FEATURES } from '../academy/featureRegistry';
import { lessonStatus } from '../academy/lessonStatus';
import { cleanLearner, mergeLearner, readLearner, recordHistory, savePrefs, toggleBookmark, clearHistory } from '../academy/learner';
import { completeLesson, completedCourses, readProgress, recommendations } from '../academy/progress';
import { exportSettingsBackup, prepareSettingsRestore } from '../backupSettings';
import { getStorageOwner } from '../idb';

beforeEach(() => localStorage.clear());

describe('KaiAcademy 2.0 learning foundation', () => {
  it('puts every course in exactly one learning centre', () => {
    const all = CENTRES.flatMap((c) => c.courses);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(COURSES.map((c) => c.id).sort());
  });

  it('works out course details from the guides themselves', () => {
    for (const c of COURSES) {
      const d = courseDetails(c.id), ls = lessonsOfCourse(c.id);
      expect(d.minutes).toBe(ls.reduce((n, l) => n + l.minutes, 0));
      for (const f of d.features) expect(FEATURES.some((x) => x.id === f)).toBe(true);
      for (const b of d.before) expect(ls.some((l) => l.id === b)).toBe(false);
      if (ls.length) expect(d.completion).toMatch(/Finish all/);
    }
  });

  it('gives every guide a status from facts, and none is planned or unavailable today', () => {
    const counts: Record<string, number> = {};
    for (const l of LESSONS) { const s = lessonStatus(l, '1.0.0'); counts[s.status] = (counts[s.status] ?? 0) + 1; expect(s.reasons.length).toBeGreaterThan(0); }
    expect(counts.planned ?? 0).toBe(0);
    expect(counts.unavailable ?? 0).toBe(0);
    expect(counts.verified).toBeGreaterThan(LESSONS.length / 2);
  });

  it('marks a guide for review when the app version moves on, and skips the check in development', () => {
    const l = LESSONS.find((x) => lessonStatus(x, '1.0.0').status === 'verified')!;
    expect(lessonStatus(l, '1.1.0')).toMatchObject({ status: 'review' });
    expect(lessonStatus(l, '1.1.0').reasons[0]).toMatch(/checked against KaiWriter 1\.0\.0, and this is 1\.1\.0/);
    expect(lessonStatus(l, 'development').status).toBe('verified');
  });

  it('marks a guide that needs a switched-off feature as temporarily unavailable', () => {
    const l = LESSONS.find((x) => lessonStatus(x, '1.0.0').status === 'verified')!;
    const f = FEATURES.find((x) => x.id === l.featureIds[0])!;
    f.unavailable = 'Switched off in this test.';
    try { expect(lessonStatus(l, '1.0.0')).toMatchObject({ status: 'unavailable' }); } finally { delete f.unavailable; }
  });

  it('keeps bookmarks, history and preferences, and ignores guides that do not exist', () => {
    const [a, b] = LESSONS;
    toggleBookmark(a.id); toggleBookmark('no-such-guide'); toggleBookmark(b.id); toggleBookmark(a.id);
    expect(readLearner().bookmarks).toEqual([b.id]);
    recordHistory(a.id, 'opened', 1000); recordHistory(a.id, 'opened', 2000); recordHistory(a.id, 'opened', 200_000);
    expect(readLearner().history.map((h) => h.at)).toEqual([200_000, 1000]);
    savePrefs({ style: 'practice' });
    expect(readLearner().prefs).toEqual({ style: 'practice', length: 'any' });
    clearHistory();
    expect(readLearner()).toMatchObject({ bookmarks: [b.id], history: [], prefs: { style: 'practice' } });
    expect(cleanLearner({ prefs: { style: 'video' }, history: [{ lesson: a.id, at: 'x', event: 'opened' }] })).toEqual({ bookmarks: [], history: [], prefs: { style: 'reading', length: 'any' }, tutorials: {}, paths: {} });
  });

  it('starts empty: no made-up progress, recommendations only for beginners', () => {
    expect(readProgress()).toEqual({});
    expect(completedCourses({})).toEqual([]);
    const recs = recommendations({});
    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) expect(r.why).toBe('A beginner guide you have not finished.');
  });

  it('recommends what follows a finished guide, with the reason, and honours the length preference', () => {
    const first = LESSONS.find((l) => l.next.length)!;
    const p = completeLesson(first.id);
    const recs = recommendations(p);
    expect(recs[0].lesson).toBe(first.next[0]);
    expect(recs[0].why).toContain(first.title);
    for (const r of recommendations(p, 'short')) expect(LESSONS.find((l) => l.id === r.lesson)!.kind).toBe('quick guide');
    expect(recs.some((r) => r.lesson === first.id)).toBe(false);
  });

  it('counts a course complete only when every guide in it is finished', () => {
    const c = COURSES.find((x) => lessonsOfCourse(x.id).length > 1)!;
    const ls = lessonsOfCourse(c.id);
    for (const l of ls.slice(1)) completeLesson(l.id);
    expect(completedCourses(readProgress())).not.toContain(c.id);
    completeLesson(ls[0].id);
    expect(completedCourses(readProgress())).toContain(c.id);
  });

  it('includes bookmarks and history in the backup and merges them on restore without removing anything', () => {
    const [a, b, c] = LESSONS;
    toggleBookmark(a.id); recordHistory(a.id, 'finished', 5000); savePrefs({ length: 'short' });
    const backup = exportSettingsBackup();
    expect(backup.academyLearner).toMatchObject({ bookmarks: [a.id], prefs: { length: 'short' } });
    localStorage.clear();
    toggleBookmark(b.id); recordHistory(c.id, 'opened', 9000); savePrefs({ length: 'comprehensive' });
    const problems = prepareSettingsRestore(JSON.parse(JSON.stringify(backup)), getStorageOwner()).apply();
    expect(problems).toEqual([]);
    const now = readLearner();
    expect(now.bookmarks.sort()).toEqual([a.id, b.id].sort());
    expect(now.history.map((h) => h.lesson)).toEqual([c.id, a.id]);
    expect(now.prefs.length).toBe('comprehensive');
    expect(() => prepareSettingsRestore({ academyLearner: [1] })).toThrow(/KaiAcademy bookmarks/);
    expect(mergeLearner(undefined, backup.academyLearner).prefs.length).toBe('short');
  });
});
