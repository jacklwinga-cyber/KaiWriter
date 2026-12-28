/**
 * KaiAcademy 2.0 (Module 1): bookmarks, learning history and learning preferences.
 *
 * Kept on this device, in the current workspace, and included in the workspace backup.
 * Only what the person actually did is recorded: a guide they opened, finished or
 * bookmarked. Nothing is guessed about them and nothing is sent anywhere.
 */
import { getStorageOwner } from '../idb';
import { lessonById } from './courses';

export type LearnStyle = 'reading' | 'practice';
export type LearnLength = 'short' | 'any' | 'comprehensive';
export interface LearnPrefs {
  /** Show the practice part of a guide first (hands-on), or the written steps first. */
  style: LearnStyle;
  /** Prefer short quick guides, full lessons, or both. */
  length: LearnLength;
}
export interface HistoryEntry { lesson: string; at: number; event: 'opened' | 'finished' }
export interface Learner { bookmarks: string[]; history: HistoryEntry[]; prefs: LearnPrefs }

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
  return { bookmarks, history, prefs };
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
  return { bookmarks: [...new Set([...a.bookmarks, ...b.bookmarks])], history, prefs: hasPrefs ? a.prefs : b.prefs };
}
