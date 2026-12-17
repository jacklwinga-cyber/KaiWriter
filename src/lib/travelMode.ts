/**
 * Travel mode: carry your documents on a flash disk in one password-locked file (.kwbackup, the
 * same format as a protected backup) and work on any computer through the website.
 *
 * Opening a travel file unlocks it on this device and loads it into a temporary workspace of its
 * own (`travel:<id>`), apart from the computer's own documents. Saving writes the workspace back
 * into the file, locked again. Finishing erases the temporary workspace from this computer.
 *
 * The password and the file's handle stay in this window's memory only. Imported fonts, which
 * KaiWriter otherwise keeps for the whole device, are kept in a database of the travel workspace's
 * own, so they are carried back to the file and erased with it.
 */
import { createWorkspaceBackup, restoreWorkspaceBackup } from './workspaceBackup';
import { encryptBackup, decryptBackup, MAX_BACKUP_BYTES } from './protectedBackup';
import { eraseWorkspaceData } from './workspaceErase';
import { DB_NAME, getStorageOwner, setStorageOwner } from './idb';
import { activeTravel, isTravelScope, scheduleTravelErase, setTravelSession as setSession } from './travelSession';
export { activeTravel, isTravelScope, TRAVEL_CHANGE_EVENT, type TravelSession } from './travelSession';

export const TRAVEL_FILE_NAME = 'KaiWriter travel.kwbackup';
export const AUTOSAVE_MINUTES = 5;

/** A file the browser lets KaiWriter write back to (Chrome and Edge on a computer). */
export interface WritableHandle {
  name: string;
  createWritable(): Promise<{ write(data: Uint8Array<ArrayBuffer>): Promise<void>; close(): Promise<void>; abort(): Promise<void> }>;
  queryPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(options: { mode: 'readwrite' }): Promise<PermissionState>;
}

/** Memory only: never written to storage. */
let travelPassword: string | null = null;
let travelHandle: WritableHandle | null = null;

/** Whether a save can go straight back into the travel file without asking anything. */
export const canSaveSilently = () => Boolean(travelPassword && travelHandle);
export const hasTravelPassword = () => Boolean(travelPassword);
export const travelSavesInPlace = () => Boolean(travelHandle);

/** Travel workspaces left on this computer by a session that was never finished. */
export async function leftoverTravelScopes(): Promise<string[]> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return [];
  const current = activeTravel()?.scope;
  const found = new Set<string>();
  for (const db of await indexedDB.databases()) {
    for (const prefix of [`${DB_NAME}:`, 'kaiwriter-brand:', 'kaiwriter-travel-fonts:']) {
      if (db.name?.startsWith(prefix + 'travel:')) found.add(db.name.slice(prefix.length));
    }
  }
  return [...found].filter((s) => s !== current);
}

// Imported fonts of the travel file, kept apart from the computer's own fonts.
type StoredFont = { name: string; family: string; data: string };
function fontsDb(scope: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(`kaiwriter-travel-fonts:${scope}`, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('fonts');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function saveTravelFonts(scope: string, fonts: StoredFont[]) {
  const db = await fontsDb(scope);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('fonts', 'readwrite'); tx.objectStore('fonts').put(fonts, 'all');
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error);
  });
  db.close();
}
async function loadTravelFonts(scope: string): Promise<StoredFont[]> {
  const db = await fontsDb(scope);
  const fonts = await new Promise<StoredFont[]>((resolve, reject) => {
    const r = db.transaction('fonts').objectStore('fonts').get('all');
    r.onsuccess = () => resolve(Array.isArray(r.result) ? r.result : []); r.onerror = () => reject(r.error);
  });
  db.close();
  return fonts;
}
/** The fonts of a travel workspace, ready to load into the page (shown, never installed). */
export async function travelFontFaces(scope: string): Promise<{ family: string; data: ArrayBuffer }[]> {
  return (await loadTravelFonts(scope)).map((f) => {
    const bin = atob(f.data); const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return { family: f.family, data: bytes.buffer };
  });
}

/** Unlock a travel file and open it in a new temporary workspace on this computer. */
export async function openTravelFile(bytes: Uint8Array<ArrayBuffer>, password: string, fileName: string, handle?: WritableHandle | null): Promise<number> {
  if (bytes.byteLength > MAX_BACKUP_BYTES + 57) throw new Error('This travel file is larger than 60 MB.');
  const text = await decryptBackup(bytes, password);
  let backup: { format?: string; assets?: { fonts?: StoredFont[] } & Record<string, unknown> } & Record<string, unknown>;
  try { backup = JSON.parse(text); } catch { throw new Error('This file is not a KaiWriter travel file.'); }
  if (backup?.format !== 'kaiwriter-backup') throw new Error('This file is not a KaiWriter travel file.');
  const fonts = Array.isArray(backup.assets?.fonts) ? backup.assets.fonts.filter((f) => f && typeof f.family === 'string' && typeof f.data === 'string') : [];
  // Fonts stay with the travel workspace instead of being installed for the whole computer.
  if (backup.assets) backup.assets = { ...backup.assets, fonts: [] };
  const scope = `travel:${crypto.randomUUID()}`;
  const previous = getStorageOwner();
  setStorageOwner(scope);
  let count: number;
  try {
    count = await restoreWorkspaceBackup(new File([JSON.stringify(backup)], 'travel.json', { type: 'application/json' }), { asCopies: false });
    await saveTravelFonts(scope, fonts);
  } catch (error) {
    setStorageOwner(previous);
    await eraseWorkspaceData(scope).catch(() => undefined);
    throw error;
  }
  travelPassword = password; travelHandle = handle ?? null;
  setSession({ scope, fileName, startedAt: Date.now() });
  return count;
}

/** The workspace as a backup, with a travel workspace's own fonts in place of the computer's. */
async function snapshot(scope: string): Promise<string> {
  const plain = await createWorkspaceBackup(scope);
  if (!isTravelScope(scope)) return plain;
  const backup = JSON.parse(plain);
  backup.assets = { ...(backup.assets ?? {}), fonts: await loadTravelFonts(scope) };
  return JSON.stringify(backup);
}

/** Lock a workspace into travel-file bytes, checked by unlocking them again before use. */
export async function lockWorkspace(password: string, scope = getStorageOwner()): Promise<Uint8Array<ArrayBuffer>> {
  const plain = await snapshot(scope);
  const bytes = await encryptBackup(plain, password);
  if (await decryptBackup(bytes, password) !== plain) throw new Error('The travel file could not be checked. Nothing was saved.');
  return bytes;
}

/** Write locked bytes into a file the browser can write to. */
export async function writeToHandle(handle: WritableHandle, bytes: Uint8Array<ArrayBuffer>) {
  if (handle.queryPermission && (await handle.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    if (!handle.requestPermission || (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') {
      throw new Error('KaiWriter was not allowed to save to the travel file.');
    }
  }
  const w = await handle.createWritable();
  try { await w.write(bytes); await w.close(); } catch (e) { try { await w.abort(); } catch { /* already closed */ } throw e; }
}

/**
 * Save the travel workspace back into its file. With a writable file and the password in memory
 * this needs nothing else; otherwise pass the password, and a handle or `null` to receive the
 * bytes (the caller then offers them as a download).
 */
export async function saveTravel(options: { password?: string; handle?: WritableHandle | null } = {}): Promise<{ bytes: Uint8Array<ArrayBuffer>; inPlace: boolean }> {
  const session = activeTravel();
  if (!session) throw new Error('Travel mode is not open.');
  const password = options.password ?? travelPassword;
  if (!password) throw new Error('Enter the travel file password to save.');
  const handle = options.handle === undefined ? travelHandle : options.handle;
  const bytes = await lockWorkspace(password, session.scope);
  if (handle) await writeToHandle(handle, bytes);
  travelPassword = password; if (handle) travelHandle = handle;
  setSession({ ...session, savedAt: Date.now() });
  return { bytes, inPlace: Boolean(handle) };
}

/** Erase the travel workspace from this computer and leave travel mode. */
export async function finishTravel(scope = activeTravel()?.scope): Promise<void> {
  if (!scope || !isTravelScope(scope)) throw new Error('Travel mode is not open.');
  await eraseWorkspaceData(scope);
  travelPassword = null; travelHandle = null;
  setSession(null);
}

/** Leave travel mode now and erase its workspace as the app restarts (see scheduleTravelErase). */
export function finishTravelOnRestart(scope = activeTravel()?.scope) {
  if (!scope || !isTravelScope(scope)) throw new Error('Travel mode is not open.');
  travelPassword = null; travelHandle = null;
  scheduleTravelErase(scope);
}

/** Take over a travel workspace left by an unfinished session (its password is asked when saving). */
export function resumeTravel(scope: string) {
  if (!isTravelScope(scope)) return;
  travelPassword = null; travelHandle = null;
  setSession({ scope, fileName: TRAVEL_FILE_NAME, startedAt: Date.now() });
}

/** For tests. */
export function resetTravelMemory() { travelPassword = null; travelHandle = null; }
