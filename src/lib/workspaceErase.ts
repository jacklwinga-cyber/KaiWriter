/**
 * Delete one workspace's data from this device: its documents, versions, comments and folders,
 * brand profiles and designs, printer profiles, crash-recovery copies, encrypted checkpoints,
 * cached imports and every workspace setting. Other workspaces and device-wide preferences
 * (theme, ribbon, page guides) are left alone. Cloud copies are not touched.
 */
import { DB_NAME } from './idb';
import { ADOPTED_SUFFIX } from './scopedLocal';
import { spillDeleteWhere } from './recoverySpill';
import { deleteCheckpointsFor } from './backupCheckpoints';
import { clearImportCacheFor } from './importCache';

/**
 * Every localStorage key that holds workspace data, before scoping (storageKey/readScoped add
 * `:<scope>` for workspaces other than the guest one). A test checks that each key the source
 * scopes is listed here, so a new one cannot be missed.
 */
export const WORKSPACE_LOCAL_KEYS = [
  'kaiwriter-advanced-writing-v1',
  'kaiwriter-autocorrect',
  'kaiwriter-brand-publisher',
  'kaiwriter-business',
  'kaiwriter-device-checks',
  'kaiwriter-business-card-v1',
  'kaiwriter-calendar',
  'kaiwriter-design-default',
  'kaiwriter-dictionary-addons-v1',
  'kaiwriter-logo-archive-v1',
  'kaiwriter-logo-studio-v1',
  'kaiwriter-print-studio-v1',
  'kaiwriter-saved-signatures-v1',
  'kaiwriter-usage',
  'kaiwriter-writing-v1',
  'kaiwriter-correction-memory-v1',
] as const;

/** Key prefixes followed by an id (crash-recovery copies of each document). */
const WORKSPACE_LOCAL_PREFIXES = ['kaiwriter-recovery-'];

/** localStorage keys that belong to `scope`. */
export function workspaceLocalKeys(scope: string): string[] {
  const all: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) { const k = localStorage.key(i); if (k !== null) all.push(k); }
  const studio = [`kaiwriter-kaistudio-recovery:${scope}`, `kaiwriter-kaistudio-ai:${scope}`];
  if (scope === 'guest') {
    const named = new Set<string>(WORKSPACE_LOCAL_KEYS);
    return all.filter((k) => named.has(k) || studio.includes(k) || k.startsWith('kaiwriter-doc-')
      || WORKSPACE_LOCAL_PREFIXES.some((p) => k.startsWith(p) && !k.includes(':')));
  }
  const tail = `:${scope}`;
  return all.filter((k) => k.endsWith(tail) || k.endsWith(tail + ADOPTED_SUFFIX) || studio.includes(k));
}

/** The on-device databases that belong to `scope`. */
export function workspaceDatabases(scope: string): string[] {
  if (scope === 'guest') return [DB_NAME, 'kaiwriter-brand', 'kaiwriter-icc'];
  const names = [`${DB_NAME}:${scope}`, `kaiwriter-brand:${scope}`, `kaiwriter-icc:${scope}`];
  // A travel workspace keeps the travel file's fonts in a database of its own.
  if (scope.startsWith('travel:')) names.push(`kaiwriter-travel-fonts:${scope}`);
  return names;
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name);
    let blocked: ReturnType<typeof setTimeout> | undefined;
    req.onsuccess = () => { clearTimeout(blocked); resolve(); };
    req.onerror = () => { clearTimeout(blocked); reject(req.error ?? new Error('Device storage refused the deletion.')); };
    // Open connections in this window close themselves on versionchange; another KaiWriter window may not.
    req.onblocked = () => { blocked = setTimeout(() => reject(new Error('Close other KaiWriter windows and tabs, then try again.')), 4000); };
  });
}

export interface EraseResult { databases: number; settings: number; recoveryCopies: number; checkpoints: number; imports: number }

/** Delete everything `scope` keeps on this device. Throws if a database could not be deleted. */
export async function eraseWorkspaceData(scope: string): Promise<EraseResult> {
  const names = workspaceDatabases(scope);
  for (const name of names) await deleteDatabase(name);
  const keys = workspaceLocalKeys(scope);
  for (const k of keys) { try { localStorage.removeItem(k); } catch { /* already gone */ } }
  const recoveryCopies = await spillDeleteWhere((key) => (scope === 'guest' ? !key.includes(':') || key.endsWith(':guest') : key.endsWith(`:${scope}`)));
  const checkpoints = await deleteCheckpointsFor(scope);
  const imports = await clearImportCacheFor(scope);
  try { if (typeof caches !== 'undefined') await caches.delete('kaiwriter-shared'); } catch { /* no shared files */ }
  return { databases: names.length, settings: keys.length, recoveryCopies, checkpoints, imports };
}
