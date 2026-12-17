import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { File as NodeFile } from 'node:buffer';
import { saveDocument, listDocuments } from '../documentStore';
import { getStorageOwner, resetDatabaseForTests, setStorageOwner } from '../idb';
import { decryptBackup } from '../protectedBackup';
import { workspaceDatabases } from '../workspaceErase';
import { activeTravel, finishTravel, leftoverTravelScopes, lockWorkspace, openTravelFile, resetTravelMemory, saveTravel, canSaveSilently, type WritableHandle } from '../travelMode';

const PASSWORD = 'correct horse battery';
const doc = (id: string, name: string) => ({ id, name, lastModified: Date.now(), content: '{"root":{"children":[],"type":"root","version":1}}' });

/** A file on the "flash disk" that KaiWriter can write back to. */
function fakeHandle() {
  const handle = { name: 'KaiWriter travel.kwbackup', written: null as Uint8Array<ArrayBuffer> | null,
    async createWritable() { let next: Uint8Array<ArrayBuffer> | null = null; return { write: async (d: Uint8Array<ArrayBuffer>) => { next = d; }, close: async () => { handle.written = next; }, abort: async () => undefined }; } };
  return handle as WritableHandle & { written: Uint8Array<ArrayBuffer> | null };
}

beforeEach(() => { vi.stubGlobal('crypto', webcrypto); vi.stubGlobal('File', NodeFile); });
afterEach(async () => { sessionStorage.clear(); localStorage.clear(); resetTravelMemory(); setStorageOwner('guest'); await resetDatabaseForTests(); });

describe('travel mode', () => {
  it('opens a travel file apart from this computer’s documents, saves back and erases on finish', async () => {
    // At home: make a travel file from the home workspace.
    setStorageOwner('pin:home');
    await saveDocument(doc('h1', 'Business plan'));
    const file = await lockWorkspace(PASSWORD);

    // On another computer, which has its own document.
    setStorageOwner('guest');
    await saveDocument(doc('g1', 'Their own letter'));
    await expect(openTravelFile(file, 'wrong password!!', 'stick.kwbackup')).rejects.toThrow(/Incorrect password/);
    expect(activeTravel()).toBeNull();
    expect(getStorageOwner()).toBe('guest');

    const handle = fakeHandle();
    expect(await openTravelFile(file, PASSWORD, 'stick.kwbackup', handle)).toBe(1);
    const scope = activeTravel()!.scope;
    expect(scope).toMatch(/^travel:/);
    expect(getStorageOwner()).toBe(scope);
    // Names are kept as they were, and the computer's own document is not mixed in.
    expect((await listDocuments(scope)).map((d) => d.name)).toEqual(['Business plan']);
    expect(canSaveSilently()).toBe(true);

    // Work, then save straight back to the flash disk.
    await saveDocument(doc('t2', 'Notes from the trip'), scope);
    const saved = await saveTravel();
    expect(saved.inPlace).toBe(true);
    const back = JSON.parse(await decryptBackup(handle.written!, PASSWORD));
    expect(back.documents.map((d: { name: string }) => d.name).sort()).toEqual(['Business plan', 'Notes from the trip']);
    expect(activeTravel()!.savedAt).toBeGreaterThan(0);

    // Finish: the travel workspace is erased, the computer's own document stays.
    await finishTravel();
    expect(activeTravel()).toBeNull();
    expect(canSaveSilently()).toBe(false);
    expect(await listDocuments(scope)).toEqual([]);
    expect((await listDocuments('guest')).map((d) => d.name)).toEqual(['Their own letter']);
  });

  it('downloads instead when the browser cannot write back, asking for the password after a reload', async () => {
    setStorageOwner('pin:home');
    await saveDocument(doc('h1', 'Invoice'));
    const file = await lockWorkspace(PASSWORD);
    setStorageOwner('guest');
    await openTravelFile(file, PASSWORD, 'stick.kwbackup', null);
    resetTravelMemory(); // as after reloading the tab: the password was only in memory
    await expect(saveTravel()).rejects.toThrow(/password/);
    const { bytes, inPlace } = await saveTravel({ password: PASSWORD, handle: null });
    expect(inPlace).toBe(false);
    expect(JSON.parse(await decryptBackup(bytes, PASSWORD)).documents[0].name).toBe('Invoice');
    await finishTravel();
  });

  it('erases the travel file’s own font database with the workspace', () => {
    expect(workspaceDatabases('travel:abc')).toContain('kaiwriter-travel-fonts:travel:abc');
    expect(workspaceDatabases('pin:abc')).not.toContain('kaiwriter-travel-fonts:pin:abc');
  });

  it('finds travel workspaces left by an unfinished session', async () => {
    const spy = vi.spyOn(indexedDB, 'databases').mockResolvedValue([{ name: 'kaiwriter:travel:old', version: 5 }, { name: 'kaiwriter:pin:x', version: 5 }]);
    expect(await leftoverTravelScopes()).toEqual(['travel:old']);
    spy.mockRestore();
  });
});
