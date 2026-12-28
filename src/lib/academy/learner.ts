/**
 * KaiAcademy 2.0 (Module 1): bookmarks, learning history and learning preferences, and
 * (Milestone 5) the learning paths started and the checks of their final projects.
 *
 * Kept on this device, in the current workspace, and included in the workspace backup.
 * Only what the person actually did is recorded: a guide they opened, finished or
 * bookmarked. Nothing is guessed about them and nothing is sent anywhere.
 */
import { getStorageOwner } from '../idb';
import { lessonById } from './courses';
import { pathById } from './paths';

export type LearnStyle = 'reading' | 'practice';
export type LearnLength = 'short' | 'any' | 'comprehensive';
export interface LearnPrefs {
  /** Show the practice part of a guide first (hands-on), or the written steps first. */
  style: LearnStyle;
  /** Prefer short quick guides, full lessons, or both. */
  length: LearnLength;
}
export interface HistoryEntry { lesson: string; at: number; event: 'opened' | 'finished' }
/** A guided tutorial's last run: steps carried out, steps skipped, and whether every step was carried out. */
export interface TutorialRun { at: number; done: number; skipped: number; total: number; completed: boolean }
/** One check of a learning path's final project: how many of its objective checks passed. */
export interface PathAttempt { at: number; passed: number; total: number }
/** A learning path the person started, the practice document made for its final project, and its checks. */
export interface PathRecord { startedAt: number; projectDoc?: string; attempts: PathAttempt[] }
export interface Learner { bookmarks: string[]; history: HistoryEntry[]; prefs: LearnPrefs; tutorials: Record<string, TutorialRun>; paths: Record<string, PathRecord> }
export const ATTEMPT_LIMIT = 20;

export const DEFAULT_PREFS: LearnPrefs = { style: 'reading', length: 'any' };
export const HISTORY_LIMIT = 200;
export const learnerKey = (scope: string) => `kaiwriter-academy-learner:${scope}`;

/** Checks stored or restored data, keeping only entries for guides that exist. */
export function cleanLearner(v: unknown): Learner {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v as Partial<Record<keyof Learner, unknown>> : {};
  const bookmarks = Array.isArray(o.bookmarks) ? [...new Set(o.bookmarks.filter((b): b is string => typeof b === 'string' && Boolean(lessonById(b))))] : [];
  const history = Array.isArray(o.history)
    ? o.history.filter((h): h is HistoryEntry => !!h && typeof h === 'object' && typeof (h as HistoryEntry).lesson === 'string' && Boolean(lessonById((h as HistoryEntry).lesson))
      && typeof (h as HistoryEntry).at === 'number' && Number.isFinite((h as HistoryEntry).at) && ((h as HistoryEntry).event === 'opened' || (h as HistoryEntry).event === 'finished'))
      .map((h) => ({ lesson: h.lesson, at: h.at, event: h.event })).sort((a, b) => b.at - a.at).slice(0, HISTORY_LIMIT)
    : [];
  const p = o.prefs && typeof o.prefs === 'object' ? o.prefs as Partial<LearnPrefs> : {};
  const prefs: LearnPrefs = {
    style: p.style === 'practice' ? 'practice' : 'reading',
    length: p.length === 'short' || p.length === 'comprehensive' ? p.length : 'any',
  };
  const tutorials: Record<string, TutorialRun> = {};
  if (o.tutorials && typeof o.tutorials === 'object' && !Array.isArray(o.tutorials)) {
    for (const [id, r] of Object.entries(o.tutorials as Record<string, unknown>).slice(0, 200)) {
      const x = r as Partial<TutorialRun> | null;
      const n = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;
      if (/^tut-[a-z0-9-]{1,60}$/.test(id) && x && n(x.at) !== null && n(x.done) !== null && n(x.skipped) !== null && n(x.total) !== null)
        tutorials[id] = { at: x.at!, done: x.done!, skipped: x.skipped!, total: x.total!, completed: x.done === x.total && x.skipped === 0 };
    }
  }
  const paths: Record<string, PathRecord> = {};
  if (o.paths && typeof o.paths === 'object' && !Array.isArray(o.paths)) {
    const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
    for (const [id, r] of Object.entries(o.paths as Record<string, unknown>).slice(0, 50)) {
      const x = r as Partial<PathRecord> | null;
      if (!pathById(id) || !x || !num(x.startedAt)) continue;
      const attempts = Array.isArray(x.attempts)
        ? x.attempts.filter((a): a is PathAttempt => !!a && num(a.at) && num(a.passed) && num(a.total) && a.passed <= a.total).map((a) => ({ at: a.at, passed: a.passed, total: a.total })).sort((a, b) => a.at - b.at).slice(-ATTEMPT_LIMIT)
        : [];
      paths[id] = { startedAt: x.startedAt!, attempts, ...(typeof x.projectDoc === 'string' && /^practice-[\w-]{1,160}$/.test(x.projectDoc) ? { projectDoc: x.projectDoc } : {}) };
    }
  }
  return { bookmarks, history, prefs, tutorials, paths };
}

export function readLearner(scope = getStorageOwner()): Learner {
  try { return cleanLearner(JSON.parse(localStorage.getItem(learnerKey(scope)) || '{}')); } catch { return cleanLearner({}); }
}
function write(l: Learner, scope = getStorageOwner()): Learner {
  try { localStorage.setItem(learnerKey(scope), JSON.stringify(l)); } catch { /* storage full or blocked: learning extras are a nicety */ }
  return l;
}

export function toggleBookmark(lesson: string): Learner {
  const l = readLearner();
  if (!lessonById(lesson)) return l;
  l.bookmarks = l.bookmarks.includes(lesson) ? l.bookmarks.filter((b) => b !== lesson) : [lesson, ...l.bookmarks];
  return write(l);
}

/** Records that a guide was opened or finished. Opening the same guide again within a minute is not recorded twice. */
export function recordHistory(lesson: string, event: HistoryEntry['event'], at = Date.now()): Learner {
  const l = readLearner();
  if (!lessonById(lesson)) return l;
  const last = l.history[0];
  if (last && last.lesson === lesson && last.event === event && at - last.at < 60_000) return l;
  l.history = [{ lesson, at, event }, ...l.history].slice(0, HISTORY_LIMIT);
  return write(l);
}

/** Records how a guided tutorial ended. "Completed" only when every step was carried out, none skipped. */
export function recordTutorial(id: string, done: number, skipped: number, total: number, at = Date.now()): Learner {
  const l = readLearner();
  l.tutorials = cleanLearner({ tutorials: { ...l.tutorials, [id]: { at, done, skipped, total } } }).tutorials;
  return write(l);
}

/** Starts a learning path (adds it to My learning). Starting it again keeps its record. */
export function startPath(id: string, at = Date.now()): Learner {
  const l = readLearner();
  if (!pathById(id) || l.paths[id]) return l;
  l.paths = { ...l.paths, [id]: { startedAt: at, attempts: [] } };
  return write(l);
}
/** Remembers the practice document made for a path's final project. */
export function setPathProject(id: string, docId: string, at = Date.now()): Learner {
  const l = readLearner();
  const r = l.paths[id] ?? { startedAt: at, attempts: [] };
  l.paths = cleanLearner({ paths: { ...l.paths, [id]: { ...r, projectDoc: docId } } }).paths;
  return write(l);
}
/** Records one check of a final project. Every attempt is kept (up to the last 20), so retrying never hides earlier work. */
export function recordPathAttempt(id: string, passed: number, total: number, at = Date.now()): Learner {
  const l = readLearner();
  const r = l.paths[id] ?? { startedAt: at, attempts: [] };
  l.paths = cleanLearner({ paths: { ...l.paths, [id]: { ...r, attempts: [...r.attempts, { at, passed, total }] } } }).paths;
  return write(l);
}

export function clearHistory(): Learner { const l = readLearner(); l.history = []; return write(l); }

export function savePrefs(prefs: Partial<LearnPrefs>): Learner {
  const l = readLearner();
  l.prefs = cleanLearner({ prefs: { ...l.prefs, ...prefs } }).prefs;
  return write(l);
}

/**
 * Restoring a backup never removes anything: bookmarks are merged, history entries are
 * merged without duplicates, and preferences are only taken when this device has none saved.
 */
export function mergeLearner(mine: unknown, restored: unknown): Learner {
  const a = cleanLearner(mine), b = cleanLearner(restored);
  const seen = new Set<string>();
  const history = [...a.history, ...b.history].sort((x, y) => y.at - x.at).filter((h) => { const k = `${h.lesson}|${h.at}|${h.event}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, HISTORY_LIMIT);
  const hasPrefs = !!mine && typeof mine === 'object' && 'prefs' in (mine as object);
  const tutorials = { ...b.tutorials };
  for (const [id, r] of Object.entries(a.tutorials)) if (!tutorials[id] || tutorials[id].at < r.at) tutorials[id] = r;
  const paths: Record<string, PathRecord> = { ...b.paths };
  for (const [id, r] of Object.entries(a.paths)) {
    const o = paths[id];
    if (!o) { paths[id] = r; continue; }
    const seenAt = new Set<string>();
    const attempts = [...o.attempts, ...r.attempts].filter((x) => { const k = `${x.at}|${x.passed}|${x.total}`; if (seenAt.has(k)) return false; seenAt.add(k); return true; }).sort((x, y) => x.at - y.at).slice(-ATTEMPT_LIMIT);
    paths[id] = { startedAt: Math.min(o.startedAt, r.startedAt), attempts, ...(r.projectDoc ?? o.projectDoc ? { projectDoc: r.projectDoc ?? o.projectDoc } : {}) };
  }
  return { bookmarks: [...new Set([...a.bookmarks, ...b.bookmarks])], history, prefs: hasPrefs ? a.prefs : b.prefs, tutorials, paths };
}
