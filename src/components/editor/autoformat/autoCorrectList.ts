/**
 * The AutoCorrect list: the built-in corrections, plus the user's own, minus
 * any they've deleted. Kept on this device, like the other AutoCorrect
 * options. Words in the personal dictionary are never corrected.
 */
import { useSyncExternalStore } from 'react';
import { AUTOCORRECT_ENTRIES } from './autoFormatRules';
import { readScoped, writeScoped } from '../../../lib/scopedLocal';

const KEY = 'kaiwriter-autocorrect';
const MAX_ENTRIES = 1000;

interface Stored { added: Record<string, string>; removed: string[] }

const listeners = new Set<() => void>();
let stored: Stored | null = null;
let merged: Record<string, string> | null = null;

/** A typed word the rules can match: letters and apostrophes, no spaces. */
export function isValidCorrectionKey(word: string): boolean {
  return /^\p{L}[\p{L}'’]{0,39}$/u.test(word.trim());
}

export function normalizeKey(word: string): string {
  return word.trim().toLowerCase().replace(/’/g, "'");
}

function load(): Stored {
  try {
    const raw = JSON.parse(readScoped(KEY) ?? 'null') as Partial<Stored> | null;
    if (raw && typeof raw === 'object') {
      const added: Record<string, string> = {};
      for (const [k, v] of Object.entries(raw.added ?? {})) {
        if (isValidCorrectionKey(k) && typeof v === 'string' && v.trim() && v.length <= 200) added[normalizeKey(k)] = v;
      }
      const removed = Array.isArray(raw.removed) ? raw.removed.filter((k): k is string => typeof k === 'string').map(normalizeKey) : [];
      return { added, removed };
    }
  } catch {
    // Private mode or bad data: just the built-ins.
  }
  return { added: {}, removed: [] };
}

function current(): Stored {
  if (!stored) stored = load();
  return stored;
}

/** The corrections in use. */
export function getAutoCorrectEntries(): Record<string, string> {
  if (!merged) {
    const { added, removed } = current();
    const out: Record<string, string> = { ...AUTOCORRECT_ENTRIES, ...added };
    for (const k of removed) if (!(k in added)) delete out[k];
    merged = out;
  }
  return merged;
}

function save(next: Stored) {
  stored = next;
  merged = null;
  try {
    if (!writeScoped(KEY, JSON.stringify(next))) throw new Error('storage refused');
  } catch {
    // Not saved; still applies for this session.
  }
  listeners.forEach((l) => l());
}

/** Add or change a correction. Returns an error message, or null. */
export function setCorrection(from: string, to: string): string | null {
  if (!isValidCorrectionKey(from)) return 'Type a single word to replace (letters only, no spaces).';
  const value = to.trim();
  if (!value || value.length > 200) return 'Type what to replace it with.';
  const key = normalizeKey(from);
  if (normalizeKey(value) === key) return 'The replacement is the same as the word.';
  const { added, removed } = current();
  if (!(key in added) && Object.keys(added).length >= MAX_ENTRIES) return 'The list is full.';
  save({ added: { ...added, [key]: value }, removed: removed.filter((k) => k !== key) });
  return null;
}

export function deleteCorrection(from: string): void {
  const key = normalizeKey(from);
  const { added, removed } = current();
  const nextAdded = { ...added };
  delete nextAdded[key];
  save({ added: nextAdded, removed: key in AUTOCORRECT_ENTRIES && !removed.includes(key) ? [...removed, key] : removed });
}

/** Back to the built-in list. */
export function resetCorrections(): void {
  save({ added: {}, removed: [] });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAutoCorrectEntries(): Record<string, string> {
  return useSyncExternalStore(subscribe, getAutoCorrectEntries, getAutoCorrectEntries);
}

/** For tests. */
export function _resetAutoCorrectCache(): void {
  stored = null;
  merged = null;
}
