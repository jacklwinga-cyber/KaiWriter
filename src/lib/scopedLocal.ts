import { getStorageOwner, storageKey } from './idb';

/**
 * Workspace-scoped localStorage for small studio drafts (Logo Studio, Business Card Studio,
 * Print Studio, saved logos). The guest workspace keeps the original unscoped key, so nothing
 * moves for most people. Any other workspace used to share the device-wide value: the first
 * time it reads a key it gets its own copy of that value (so nothing appears lost), and from
 * then on its changes stay in that workspace.
 */
export const ADOPTED_SUFFIX = '#adopted';

export function readScoped(key: string, scope = getStorageOwner()): string | null {
  try {
    const k = storageKey(key, scope);
    const v = localStorage.getItem(k);
    if (v !== null || scope === 'guest' || localStorage.getItem(k + ADOPTED_SUFFIX) !== null) return v;
    const legacy = localStorage.getItem(key);
    // Only a real copy is marked, so reading leaves nothing behind when there is nothing to adopt.
    if (legacy !== null) { localStorage.setItem(k, legacy); localStorage.setItem(k + ADOPTED_SUFFIX, '1'); }
    return legacy;
  } catch {
    return null;
  }
}

/** Saves the value in the workspace; false when browser storage refused it (for example full). */
export function writeScoped(key: string, value: string, scope = getStorageOwner()): boolean {
  try {
    localStorage.setItem(storageKey(key, scope), value);
    return true;
  } catch {
    return false;
  }
}

export function removeScoped(key: string, scope = getStorageOwner()): void {
  try {
    const k = storageKey(key, scope);
    localStorage.removeItem(k);
    if (scope !== 'guest') localStorage.setItem(k + ADOPTED_SUFFIX, '1');
  } catch {
    /* nothing to remove */
  }
}
