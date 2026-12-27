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
