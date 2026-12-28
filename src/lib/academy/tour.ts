/**
 * The running guided tutorial, kept for this browser tab so it carries on when KaiWriter
 * moves between screens or reloads. Problems a tutorial meets (a control it cannot find)
 * are kept on this device as possible KaiWriter defects, never sent anywhere.
 */
import { getStorageOwner } from '../idb';

export type StepResult = 'done' | 'skipped';
export interface TourState {
  tutorial: string;
  step: number;
  paused: boolean;
  /** The practice document the tutorial works in. */
  docId?: string;
  results: Record<string, StepResult>;
  finished?: boolean;
}

const KEY = 'kaiwriter-tour';
export const TOUR_EVENT = 'kw-tour';

export function readTour(): TourState | null {
  try { const v = JSON.parse(sessionStorage.getItem(KEY) || 'null'); return v && typeof v.tutorial === 'string' && typeof v.step === 'number' ? v as TourState : null; } catch { return null; }
}
export function writeTour(t: TourState | null): void {
  try { if (t) sessionStorage.setItem(KEY, JSON.stringify(t)); else sessionStorage.removeItem(KEY); } catch { /* blocked storage: the tour still runs until reload */ }
  window.dispatchEvent(new Event(TOUR_EVENT));
}

export interface TutorialProblem { tutorial: string; step: string; target: string; reason: string; at: number; appVersion: string }
const problemKey = () => `kaiwriter-academy-tutorial-problems:${getStorageOwner()}`;
export function readProblems(): TutorialProblem[] {
  try { const v = JSON.parse(localStorage.getItem(problemKey()) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
/** Logs once per tutorial step and version; keeps the last 50. */
export function logProblem(p: Omit<TutorialProblem, 'at'>, at = Date.now()): void {
  const list = readProblems();
  if (list.some((x) => x.tutorial === p.tutorial && x.step === p.step && x.appVersion === p.appVersion)) return;
  try { localStorage.setItem(problemKey(), JSON.stringify([{ ...p, at }, ...list].slice(0, 50))); } catch { /* storage full: nothing more to do */ }
}
export function clearProblems(): void { try { localStorage.removeItem(problemKey()); } catch { /* ignore */ } }
