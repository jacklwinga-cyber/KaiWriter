import { describe, expect, it } from 'vitest';
import { saveDocument, getDocument, listTrashedDocuments, listDocuments, permanentlyDeleteDocument } from '../documentStore';
import { openDb, getStorageOwner } from '../idb';
import { cleanUp, isBlankDocument, isDamagedDocument, scanForCleanup } from '../binCleanup';

const DAY = 24 * 60 * 60 * 1000;
const text = (t: string) => JSON.stringify({ root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: t }] }] } });
const empty = JSON.stringify({ root: { type: 'root', children: [{ type: 'paragraph', children: [] }] } });
const picture = JSON.stringify({ root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'image', src: 'data:image/png;base64,AA' }] }] } });
const table = JSON.stringify({ root: { type: 'root', children: [{ type: 'table', children: [] }] } });
async function put(store: string, row: object) { const db = await openDb(getStorageOwner()); await new Promise<void>((res, rej) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(row); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }); }

describe('Bin clean-up', () => {
  it('recognises blank and damaged documents, and never calls a picture or table blank', () => {
    expect(isBlankDocument('')).toBe(true);
    expect(isBlankDocument(empty)).toBe(true);
    expect(isBlankDocument(text('  '))).toBe(true);
    expect(isBlankDocument(text('Hello'))).toBe(false);
    expect(isBlankDocument(picture)).toBe(false);
    expect(isBlankDocument(table)).toBe(false);
    expect(isDamagedDocument('{"root": {"chil')).toBe(true);
    expect(isDamagedDocument(text('fine'))).toBe(false);
    expect(isDamagedDocument('')).toBe(false);
  });

  it('lists clutter and dead files, removes only what was chosen, and keeps real work', async () => {
    const now = Date.now();
    await saveDocument({ id: 'real', name: 'Kitchen quote', content: text('£4,200 for the units'), lastModified: now - 90 * DAY });
    await saveDocument({ id: 'pic', name: 'Site photo', content: picture, lastModified: now - 90 * DAY });
    await saveDocument({ id: 'blank-old', name: 'Untitled Document', content: empty, lastModified: now - 3 * DAY });
    await saveDocument({ id: 'blank-new', name: 'Just opened', content: empty, lastModified: now - 60_000 });
    await saveDocument({ id: 'binned-long', name: 'Old draft', content: text('draft'), lastModified: now - 60 * DAY, deletedAt: now - 45 * DAY });
    await saveDocument({ id: 'binned-recent', name: 'Recent draft', content: text('draft'), lastModified: now - 2 * DAY, deletedAt: now - 2 * DAY });
    await saveDocument({ id: 'broken', name: 'Broken file', content: '{"root": {"chil', lastModified: now - 5 * DAY });
    await put('versions', { id: 'v-orphan', documentId: 'gone', createdAt: now, content: 'x' });
    await put('versions', { id: 'v-keep', documentId: 'real', createdAt: now, content: 'y' });
    await put('comments', { id: 'c-orphan', documentId: 'gone', text: 'old' });

    const items = await scanForCleanup(undefined, now);
    const ids = items.map((i) => i.id).sort();
    expect(ids).toEqual(['clutter:blank:blank-old', 'clutter:old:binned-long', 'dead:comments', 'dead:damaged:broken', 'dead:versions'].sort());
    expect(items.find((i) => i.id === 'clutter:blank:blank-old')!.action).toBe('bin');
    expect(items.find((i) => i.id === 'dead:damaged:broken')!.action).toBe('bin');

    // Only the ticked items are cleaned.
    await cleanUp(['clutter:blank:blank-old', 'dead:versions', 'dead:damaged:broken']);
    expect((await listTrashedDocuments()).map((d) => d.id).sort()).toEqual(['binned-long', 'binned-recent', 'blank-old', 'broken'].sort());
    expect((await getDocument('broken'))!.content).toBe('{"root": {"chil');
    expect((await listDocuments()).map((d) => d.id).sort()).toEqual(['blank-new', 'pic', 'real']);
    const after = (await scanForCleanup(undefined, now)).map((i) => i.id).sort();
    expect(after).toEqual(['clutter:old:binned-long', 'dead:comments']);
    // The real document's version is kept.
    const db = await openDb(getStorageOwner());
    const versions = await new Promise<Array<{ id: string }>>((res) => { const r = db.transaction('versions').objectStore('versions').getAll(); r.onsuccess = () => res(r.result); });
    expect(versions.map((v) => v.id)).toEqual(['v-keep']);

    await cleanUp(['clutter:old:binned-long', 'dead:comments']);
    expect(await getDocument('binned-long')).toBeNull();
    expect((await scanForCleanup(undefined, now)).map((i) => i.id)).toEqual([]);
    await permanentlyDeleteDocument('real');
    // Versions of a document deleted for good are then dead files.
    expect((await scanForCleanup(undefined, now)).map((i) => i.id)).toEqual([]);
  });
});
