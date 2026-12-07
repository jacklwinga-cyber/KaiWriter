/** AutoFormat / AutoCorrect choices, kept on this device (like Word's per-install options). */
import { useSyncExternalStore } from 'react';
import { DEFAULT_AUTOFORMAT, type AutoFormatOptions } from './autoFormatRules';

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
  if (!cached) cached = load();
  return cached;
}

export function setAutoFormatOptions(next: Partial<AutoFormatOptions>): void {
  cached = { ...getAutoFormatOptions(), ...next };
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
