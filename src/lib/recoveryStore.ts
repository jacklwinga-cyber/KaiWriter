import { getStorageOwner, storageKey } from './idb';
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
  try {
    localStorage.setItem(storageKey(KEY_PREFIX + snapshot.documentId, scope), JSON.stringify(snapshot));
  } catch {
    // localStorage quota exceeded — non-critical, skip silently
  }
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
    if (savedContent !== undefined && loadRecoverySnapshot(documentId, scope)?.content !== savedContent) return;
    localStorage.removeItem(storageKey(KEY_PREFIX + documentId, scope));
  } catch {
    // ignore
  }
}

/** True if a recovery snapshot exists AND is newer than the last known saved time. */
export function hasNewerRecovery(documentId: string, lastSavedAt: number, savedContent?:string): boolean {
  const snap = loadRecoverySnapshot(documentId);
  if(!snap)return false;
  // Known different content is useful even when the failure occurred within two seconds of a save.
  if(savedContent!==undefined)return snap.content!==savedContent&&snap.snapshotAt>=lastSavedAt;
  // The snapshot is useful only if its content differs and it is newer
  return snap.snapshotAt > lastSavedAt + 2_000; // 2 s grace period
}
