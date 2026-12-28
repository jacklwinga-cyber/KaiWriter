/**
 * KaiAcademy progress (brief §23), feature coverage (§26) and KaiQuality
 * feature health. Progress stays on this device, in the current workspace.
 */
import { getStorageOwner } from '../idb';
import { FEATURES, type Feature } from './featureRegistry';
import { COURSES, LESSONS, lessonById } from './courses';

export interface LessonRecord { done: boolean; at: number; checkCorrect?: number; checkTotal?: number }
export type Progress = Record<string, LessonRecord>;

const key = () => `kaiwriter-academy-progress:${getStorageOwner()}`;

export function readProgress(): Progress {
  try {
    const v = JSON.parse(localStorage.getItem(key()) || '{}');
    return v && typeof v === 'object' ? v as Progress : {};
  } catch { return {}; }
}
function write(p: Progress) { try { localStorage.setItem(key(), JSON.stringify(p)); } catch { /* storage full or blocked: progress is a nicety */ } }

export function completeLesson(id: string, checkCorrect?: number, checkTotal?: number): Progress {
  const p = readProgress();
  if (!lessonById(id)) return p;
  p[id] = { done: true, at: Date.now(), checkCorrect, checkTotal };
  write(p);
  return p;
}
export function resetLesson(id: string): Progress {
  const p = readProgress();
  delete p[id];
  write(p);
  return p;
}

/** The next lesson to suggest: the first suggestion of the last finished lesson not done yet, else the first lesson not done. */
export function nextLesson(p: Progress): string | null {
  const done = Object.entries(p).filter(([, r]) => r.done).sort((a, b) => b[1].at - a[1].at);
  for (const [id] of done) {
    const nxt = lessonById(id)?.next.find((n) => !p[n]?.done && lessonById(n));
    if (nxt) return nxt;
  }
  return LESSONS.find((l) => !p[l.id]?.done)?.id ?? null;
}

/** Courses where every guide is finished. Courses with no guides yet are never "completed". */
export function completedCourses(p: Progress): string[] {
  return COURSES.filter((c) => { const cp = courseProgress(c.id, p); return cp.total > 0 && cp.done === cp.total; }).map((c) => c.id);
}

/**
 * Up to `max` guides to suggest, each with the plain reason it is suggested. Built only from
 * what was finished on this device and the guides' own "next" links, never from guesses
 * about the person. `length` follows the learning preference.
 */
export function recommendations(p: Progress, length: 'short' | 'any' | 'comprehensive' = 'any', max = 3): { lesson: string; why: string }[] {
  const fits = (id: string) => { const l = lessonById(id); return !!l && !p[id]?.done && (length === 'any' || (length === 'short' ? l.kind === 'quick guide' : l.kind === 'lesson')); };
  const out: { lesson: string; why: string }[] = [];
  const add = (id: string, why: string) => { if (out.length < max && fits(id) && !out.some((o) => o.lesson === id)) out.push({ lesson: id, why }); };
  const done = Object.entries(p).filter(([, r]) => r.done).sort((a, b) => b[1].at - a[1].at);
  for (const [id] of done) for (const n of lessonById(id)?.next ?? []) add(n, `Suggested after “${lessonById(id)!.title}”, which you finished.`);
  for (const [id] of done) { const l = lessonById(id); if (l) for (const x of LESSONS.filter((y) => y.courseId === l.courseId)) add(x.id, `Next in ${COURSES.find((c) => c.id === l.courseId)?.title}, a course you started.`); }
  for (const x of LESSONS.filter((y) => y.level === 1)) add(x.id, 'A beginner guide you have not finished.');
  return out;
}

export function courseProgress(courseId: string, p: Progress): { done: number; total: number } {
  const ls = LESSONS.filter((l) => l.courseId === courseId);
  return { done: ls.filter((l) => p[l.id]?.done).length, total: ls.length };
}

/** Which features have a lesson, and which lesson references point at missing or planned features. */
export function coverageReport() {
  const taught = new Set(LESSONS.flatMap((l) => l.featureIds));
  const available = FEATURES.filter((f) => f.status !== 'planned');
  return {
    covered: available.filter((f) => taught.has(f.id)),
    notCovered: available.filter((f) => !taught.has(f.id)),
    /** Must stay empty: a lesson that teaches a feature the app does not have. */
    broken: LESSONS.flatMap((l) => l.featureIds.filter((id) => { const f = FEATURES.find((x) => x.id === id); return !f || f.status === 'planned'; }).map((id) => ({ lesson: l.id, feature: id }))),
    coursesWritten: COURSES.filter((c) => LESSONS.some((l) => l.courseId === c.id)).length,
  };
}

/**
 * KaiQuality gates for one feature, from facts in the app (not opinions):
 * implemented = in the app (available or experimental); tested = has automated
 * tests listed (a unit test checks the files exist); documented = a lesson
 * teaches it. "Demonstrated" (a checked screenshot) is not tracked yet.
 */
export interface Health { implemented: boolean; tested: boolean; documented: boolean; testCount: number; lessons: string[] }
export function featureHealth(f: Feature): Health {
  const lessons = LESSONS.filter((l) => l.featureIds.includes(f.id)).map((l) => l.id);
  return { implemented: f.status !== 'planned', tested: f.tests.length > 0, documented: lessons.length > 0, testCount: f.tests.length, lessons };
}
