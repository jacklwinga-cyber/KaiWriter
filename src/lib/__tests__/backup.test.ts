import { beforeEach, describe, expect, it } from 'vitest';
import { resetDatabaseForTests } from '../idb';
import {
  getDocument,
  listDocuments,
  listTrashedDocuments,
  saveDocument,
  trashDocument,
  type StoredDocument,
} from '../documentStore';
import { createFolder } from '../folderStore';
import { buildBackup, parseBackup, restoreBackup } from '../backup';

function makeDoc(id: string, overrides: Partial<StoredDocument> = {}): StoredDocument {
  return { id, name: `Doc ${id}`, lastModified: 1000, content: `content-${id}`, ...overrides };
}

beforeEach(async () => {
  await resetDatabaseForTests();
});

describe('backup', () => {
  it('includes active and trashed documents and folders', async () => {
    await createFolder('Work');
    await saveDocument(makeDoc('bk-active'));
    await saveDocument(makeDoc('bk-trashed'));
    await trashDocument('bk-trashed');

    const backup = await buildBackup(123);
    const ids = backup.documents.map((d) => d.id);
    expect(ids).toContain('bk-active');
    expect(ids).toContain('bk-trashed');
    expect(backup.folders).toHaveLength(1);
    expect(backup.exportedAt).toBe(123);
  });

  it('round-trips through JSON into an empty database', async () => {
    await createFolder('Writing');
    await saveDocument(makeDoc('rt-a', { content: 'hello' }));
    await saveDocument(makeDoc('rt-b'));
    await trashDocument('rt-b');
    const json = JSON.stringify(await buildBackup());

    await resetDatabaseForTests();
    expect(await listDocuments()).toHaveLength(0);

    const result = await restoreBackup(parseBackup(json));
    expect(result.restored).toBe(2);
    expect(result.folders).toBe(1);
    expect((await getDocument('rt-a'))?.content).toBe('hello');
    expect((await listTrashedDocuments()).map((d) => d.id)).toContain('rt-b');
  });

  it('skips documents when the local copy is newer, unless overwriteNewer is set', async () => {
    await saveDocument(makeDoc('nw-1', { lastModified: 2000, content: 'local-newer' }));
    const backup = {
      ...(await buildBackup()),
      documents: [makeDoc('nw-1', { lastModified: 1000, content: 'backup-older' })],
    };

    const first = await restoreBackup(backup);
    expect(first.skipped).toBe(1);
    expect((await getDocument('nw-1'))?.content).toBe('local-newer');

    const second = await restoreBackup(backup, { overwriteNewer: true });
    expect(second.restored).toBe(1);
    expect((await getDocument('nw-1'))?.content).toBe('backup-older');
  });

  it('rejects files that are not valid KaiWriter backups', () => {
    expect(() => parseBackup('not json')).toThrow();
    expect(() => parseBackup('{"format":"other"}')).toThrow();
    expect(() =>
      parseBackup(JSON.stringify({ format: 'kaiwriter-backup', version: 99, documents: [] })),
    ).toThrow();
    expect(() =>
      parseBackup(JSON.stringify({ format: 'kaiwriter-backup', version: 1, documents: [{ id: 1 }] })),
    ).toThrow();
  });
});
