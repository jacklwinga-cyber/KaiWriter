import { getStorageOwner, storageKey } from './idb';
import { spillDelete, spillGet, spillPut } from './recoverySpill';
/**
 * Emergency crash-recovery snapshots stored in localStorage.
 *
 * localStorage writes are synchronous — they survive browser/tab crashes
 * where an async IndexedDB write in-flight would not.
 *
 * Lifecycle:
 *   1. DocumentSavePlugin writes a snapshot every RECOVERY_INTERVAL_MS.
 *   2. beforeunload writes a final flush.
 *   3. After a successful IDB save, the snapshot is cleared.
 *   4. On EditorView load, if a snapshot exists that is newer than the
 *      saved document, a recovery banner is shown.
 */

const KEY_PREFIX = 'kaiwriter-recovery-';
export const RECOVERY_INTERVAL_MS = 30_000; // 30 s

export interface RecoverySnapshot {
  documentId: string;
  name: string;
  content: string;
  savedAt: number; // IDB lastModified at time of snapshot
  snapshotAt: number; // wall-clock time of snapshot
}

export function saveRecoverySnapshot(snapshot: RecoverySnapshot, scope = getStorageOwner()): void {
  const key = storageKey(KEY_PREFIX + snapshot.documentId, scope);
  const json = JSON.stringify(snapshot);
  try {
    localStorage.setItem(key, json);
    void spillDelete(key);
  } catch {
    // Too large for localStorage (or it is full): keep the copy in IndexedDB instead of losing it.
    try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
    void spillPut(key, json);
  }
}

function parseSnapshot(raw: string | null): RecoverySnapshot | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as RecoverySnapshot;
    return v && typeof v.content === 'string' && typeof v.snapshotAt === 'number' ? v : null;
  } catch { return null; }
}

/** The snapshot from localStorage or, for large documents, from the IndexedDB overflow store. */
export async function loadRecoverySnapshotAsync(documentId: string, scope = getStorageOwner()): Promise<RecoverySnapshot | null> {
  const local = loadRecoverySnapshot(documentId, scope);
  if (local) return local;
  return parseSnapshot(await spillGet(storageKey(KEY_PREFIX + documentId, scope)));
}

/** A recovery snapshot worth offering (see hasNewerRecovery), wherever it was kept. */
export async function findNewerRecovery(documentId: string, lastSavedAt: number, savedContent?: string, scope = getStorageOwner()): Promise<RecoverySnapshot | null> {
  const snap = await loadRecoverySnapshotAsync(documentId, scope);
  return snap && isNewer(snap, lastSavedAt, savedContent) ? snap : null;
}

export function loadRecoverySnapshot(documentId: string, scope = getStorageOwner()): RecoverySnapshot | null {
  try {
    const raw = localStorage.getItem(storageKey(KEY_PREFIX + documentId, scope));
    if (!raw) return null;
    return JSON.parse(raw) as RecoverySnapshot;
  } catch {
    return null;
  }
}

export function clearRecoverySnapshot(documentId: string, scope = getStorageOwner(), savedContent?: string): void {
  try {
    const key = storageKey(KEY_PREFIX + documentId, scope);
    const local = loadRecoverySnapshot(documentId, scope);
    if (savedContent !== undefined && local && local.content !== savedContent) return;
    if (local) localStorage.removeItem(key);
    // The overflow copy is cleared only when it matches what was saved (or no check was asked for).
    void spillGet(key).then((raw) => {
      if (raw === null) return;
      if (savedContent === undefined || parseSnapshot(raw)?.content === savedContent) void spillDelete(key);
    });
  } catch {
    // ignore
  }
}

/** True if a recovery snapshot exists AND is newer than the last known saved time. */
export function hasNewerRecovery(documentId: string, lastSavedAt: number, savedContent?:string): boolean {
  const snap = loadRecoverySnapshot(documentId);
  return snap ? isNewer(snap, lastSavedAt, savedContent) : false;
}
function isNewer(snap: RecoverySnapshot, lastSavedAt: number, savedContent?: string): boolean {
  // Known different content is useful even when the failure occurred within two seconds of a save.
  if(savedContent!==undefined)return snap.content!==savedContent&&snap.snapshotAt>=lastSavedAt;
  // The snapshot is useful only if its content differs and it is newer
  return snap.snapshotAt > lastSavedAt + 2_000; // 2 s grace period
}
