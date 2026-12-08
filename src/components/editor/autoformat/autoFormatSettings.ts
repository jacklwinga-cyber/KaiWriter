/**
 * AutoFormat / AutoCorrect choices, kept on this device (like Word's
 * per-install options). "Correct common misspellings" is the same switch as
 * the writing preferences' AutoCorrect, so there is only one.
 */
import { useSyncExternalStore } from 'react';
import { DEFAULT_AUTOFORMAT, type AutoFormatOptions } from './autoFormatRules';
import { loadWritingPreferences, saveWritingPreferences } from '../../../lib/writingPreferences';

const KEY = 'kaiwriter-autoformat';
const listeners = new Set<() => void>();
let cached: AutoFormatOptions | null = null;

function load(): AutoFormatOptions {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<keyof AutoFormatOptions, unknown>>;
      const out = { ...DEFAULT_AUTOFORMAT };
      for (const k of Object.keys(out) as Array<keyof AutoFormatOptions>) {
        if (typeof parsed[k] === 'boolean') out[k] = parsed[k] as boolean;
      }
      return out;
    }
  } catch {
    // Private mode or bad data: use the defaults.
  }
  return { ...DEFAULT_AUTOFORMAT };
}

export function getAutoFormatOptions(): AutoFormatOptions {
  if (!cached) cached = { ...load(), autoCorrect: loadWritingPreferences().autoCorrect };
  return cached;
}

if (typeof window !== 'undefined') {
  window.addEventListener('kaiwriter-writing-changed', () => {
    cached = null;
    listeners.forEach((l) => l());
  });
}

export function setAutoFormatOptions(next: Partial<AutoFormatOptions>): void {
  cached = { ...getAutoFormatOptions(), ...next };
  if (typeof next.autoCorrect === 'boolean') {
    try {
      saveWritingPreferences({ ...loadWritingPreferences(), autoCorrect: next.autoCorrect });
    } catch {
      // Not saved; still applies for this session.
    }
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    // Not saved; still applies for this session.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAutoFormatOptions(): AutoFormatOptions {
  return useSyncExternalStore(subscribe, getAutoFormatOptions, getAutoFormatOptions);
}
