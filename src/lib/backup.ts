import { openDb } from './idb';
import {
  getDocument,
  listDocuments,
  listTrashedDocuments,
  saveDocument,
  type StoredDocument,
} from './documentStore';
import { listFolders, type StoredFolder } from './folderStore';

export const BACKUP_FORMAT = 'kaiwriter-backup';
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: number;
  documents: StoredDocument[];
  folders: StoredFolder[];
}

export interface RestoreResult {
  restored: number;
  skipped: number;
  failed: number;
  folders: number;
}

/** Snapshot every document (active and trashed) and every folder. */
export async function buildBackup(now: number = Date.now()): Promise<BackupFile> {
  const [active, trashed, folders] = await Promise.all([
    listDocuments(),
    listTrashedDocuments(),
    listFolders(),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now,
    documents: [...active, ...trashed],
    folders,
  };
}

/** Parse and validate a backup file. Throws a readable Error if it is not usable. */
export function parseBackup(json: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  const b = data as Partial<BackupFile> | null;
  if (!b || b.format !== BACKUP_FORMAT) throw new Error('Not a KaiWriter backup file.');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) {
    throw new Error('Backup was made by a newer version of KaiWriter.');
  }
  if (!Array.isArray(b.documents)) throw new Error('Backup has no documents list.');
  for (const d of b.documents) {
    if (
      !d ||
      typeof d.id !== 'string' ||
      typeof d.name !== 'string' ||
      typeof d.content !== 'string' ||
      typeof d.lastModified !== 'number'
    ) {
      throw new Error('Backup contains a malformed document.');
    }
  }
  return {
    format: BACKUP_FORMAT,
    version: b.version,
    exportedAt: typeof b.exportedAt === 'number' ? b.exportedAt : 0,
    documents: b.documents,
    folders: Array.isArray(b.folders) ? b.folders : [],
  };
}

/**
 * Restore a backup into IndexedDB. Existing documents with the same id are only
 * replaced when the backup copy is at least as new, unless overwriteNewer is true.
 * A failure on one document is counted in `failed` and does not stop the rest.
 */
export async function restoreBackup(
  backup: BackupFile,
  options: { overwriteNewer?: boolean } = {},
): Promise<RestoreResult> {
  if (backup.folders.length > 0) {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('folders', 'readwrite');
      const store = tx.objectStore('folders');
      for (const folder of backup.folders) store.put(folder);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  let restored = 0;
  let skipped = 0;
  let failed = 0;
  for (const doc of backup.documents) {
    try {
      const existing = await getDocument(doc.id);
      if (existing && existing.lastModified > doc.lastModified && !options.overwriteNewer) {
        skipped++;
        continue;
      }
      await saveDocument(doc);
      restored++;
    } catch {
      failed++;
    }
  }
  return { restored, skipped, failed, folders: backup.folders.length };
}

/** Browser helper: download the backup as a dated .json file. */
export async function downloadBackup(): Promise<void> {
  const backup = await buildBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kaiwriter-backup-${new Date(backup.exportedAt).toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Browser helper: read a user-selected backup file and restore it. */
export async function restoreBackupFromFile(
  file: File,
  options: { overwriteNewer?: boolean } = {},
): Promise<RestoreResult> {
  return restoreBackup(parseBackup(await file.text()), options);
}
