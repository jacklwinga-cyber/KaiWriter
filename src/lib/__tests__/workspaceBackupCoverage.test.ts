/**
 * Phase 3 (KaiWriter 1.0): the workspace backup covers every kind of saved work, restores into a
 * separate workspace with nothing lost, and never removes or replaces what is already there.
 */
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStorageOwner } from '../idb';
import { saveDocument, listDocuments } from '../documentStore';
import { resetBrandStoreForTests, listPresentationRecords } from '../brand/brandStore';
import { saveBrandProfile, listBrandProfiles } from '../brand/brandStore';
import { newBrandProfile } from '../brand/brandProfile';
import { addBlankSlide, newPresentation, updateSlideMeta } from '../present/model';
import { savePresentation, listPresentations } from '../present/store';
import { saveWritingPreferences, loadWritingPreferences } from '../writingPreferences';
import { loadDictionaryAddons, parseDictionaryAddon, saveDictionaryAddons } from '../advancedWriting';
import { saveSignature, listSignatures } from '../signatureStore';
import { saveCalendar, loadCalendar } from '../calendar';
import { BACKUP_COVERAGE, createWorkspaceBackup, describeBackup, restoreWorkspaceBackup, restoreWorkspaceBackupDetailed, summariseBackup } from '../workspaceBackup';
import { encryptBackup, decryptBackup, formatBackupSize, MAX_BACKUP_BYTES } from '../protectedBackup';

const content = (text: string) => JSON.stringify({ root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text }] }] } });
const file = (text: string) => ({ size: text.length, text: async () => text }) as File;
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ACADEMY = (owner: string) => `kaiwriter-academy-progress:${owner}`;

let owner = '';
function useWorkspace(name: string) { owner = `${name}-${crypto.randomUUID()}`; setStorageOwner(owner); resetBrandStoreForTests(); }

beforeEach(() => { vi.stubGlobal('crypto', webcrypto); localStorage.clear(); useWorkspace('backup-source'); });
afterEach(() => { vi.unstubAllGlobals(); setStorageOwner('guest'); });

/** A workspace with one of everything a person can save. */
async function fillWorkspace() {
  await saveDocument({ id: 'quote', name: 'Kitchen quotation', content: content('Supply and fit 12 m of worktop.'), lastModified: 1 });
  const brand = await saveBrandProfile({ ...newBrandProfile('JL Interiors'), id: 'brand-1' });
  let deck = newPresentation('Site progress', undefined, brand.id);
  const added = addBlankSlide(deck);
  deck = updateSlideMeta(added.presentation, [added.id], { notes: 'Mention the plasterboard delivery.' });
  deck = { ...deck, deck: { ...deck.deck, artboards: deck.deck.artboards.map((a, i) => i === 0 ? { ...a, children: [{ id: 'photo', type: 'image', name: 'Photo', x: 0, y: 0, w: 10, h: 10, rotation: 0, opacity: 1, visible: true, locked: false, src: PIXEL } as never] } : a) } };
  await savePresentation(deck);
  saveWritingPreferences({ autoCorrect: true, words: ['sweetener', 'plasterboard'] });
  saveDictionaryAddons([parseDictionaryAddon(JSON.stringify({ format: 'kaiwriter-dictionary', version: 1, name: 'Trade words', language: 'en', words: ['noggin', 'skirting'] }))]);
  saveSignature('Jack', PIXEL);
  saveCalendar([{ id: 'e1', title: 'Survey at 14 High St', start: '2027-01-04T09:00', end: '2027-01-04T10:00', location: '', notes: '', allDay: false }]);
  localStorage.setItem(ACADEMY(owner), JSON.stringify({ 'getting-started': { done: true, at: 5 } }));
  return deck;
}

describe('complete workspace backup', () => {
  it('lists what it includes and, separately, what it leaves out', () => {
    expect(BACKUP_COVERAGE.included.join(' ')).toMatch(/Presentations/);
    expect(BACKUP_COVERAGE.included.join(' ')).toMatch(/Personal dictionary/);
    expect(BACKUP_COVERAGE.excluded.join(' ')).toMatch(/AI service keys/);
  });

  it('round trips every kind of saved work into a separate, empty workspace', async () => {
    const original = await fillWorkspace();
    const text = await createWorkspaceBackup();
    const summary = summariseBackup(text);
    expect(summary).toMatchObject({ documents: 1, presentations: 1, brandProfiles: 1, calendarEvents: 1, signatures: 1, personalWords: 2 });
    expect(describeBackup(summary)).toMatch(/^1 document, 1 presentation, 0 designs, 1 brand profile, 1 calendar event, 1 saved signature \(/);
    // Nothing secret goes in: no AI key, even when one is stored on the device.
    expect(text).not.toMatch(/apiKey/i);

    useWorkspace('backup-target');
    const result = await restoreWorkspaceBackupDetailed(file(text));
    expect(result).toEqual({ documents: 1, presentations: 1, warnings: [] });

    const docs = await listDocuments();
    expect(docs.map((d) => d.name)).toEqual(['Kitchen quotation (restored)']);
    expect(docs[0].content).toBe(content('Supply and fit 12 m of worktop.'));
    const decks = await listPresentations();
    expect(decks).toHaveLength(1);
    const deck = decks[0];
    expect(deck.name).toBe('Site progress (restored)');
    expect(deck.id).not.toBe(original.id);
    expect(deck.deck.artboards).toHaveLength(2);
    expect(Object.values(deck.slides).map((m) => m.notes)).toContain('Mention the plasterboard delivery.');
    expect(JSON.stringify(deck.deck.artboards[0].children)).toContain(PIXEL);
    // The presentation points at the restored copy of its brand, not the old id.
    const brands = await listBrandProfiles();
    expect(brands.map((b) => b.name)).toEqual(['JL Interiors (restored)']);
    expect(deck.brandId).toBe(brands[0].id);
    expect(loadWritingPreferences().words).toEqual(['sweetener', 'plasterboard']);
    expect(loadDictionaryAddons().map((a) => a.words)).toEqual([['noggin', 'skirting']]);
    expect(listSignatures().map((s) => s.dataUrl)).toEqual([PIXEL]);
    expect(loadCalendar().map((e) => e.title)).toEqual(['Survey at 14 High St']);
    expect(JSON.parse(localStorage.getItem(ACADEMY(owner))!)['getting-started'].done).toBe(true);
  });

  it('the protected (encrypted) backup carries presentations too', async () => {
    await fillWorkspace();
    const password = 'A long unique backup password';
    const text = await decryptBackup(await encryptBackup(await createWorkspaceBackup(), password), password);
    useWorkspace('protected-target');
    expect((await restoreWorkspaceBackupDetailed(file(text))).presentations).toBe(1);
    expect(await listPresentations()).toHaveLength(1);
  });

  it('restoring never removes or replaces work already in the workspace', async () => {
    await fillWorkspace();
    const text = await createWorkspaceBackup();
    useWorkspace('busy-target');
    const mine = await savePresentation(newPresentation('My own deck'));
    await saveDocument({ id: 'mine', name: 'My letter', content: content('Dear Sam'), lastModified: 2 });
    saveWritingPreferences({ autoCorrect: false, words: ['grout'] });
    localStorage.setItem(ACADEMY(owner), JSON.stringify({ 'getting-started': { done: true, at: 99 } }));

    await restoreWorkspaceBackupDetailed(file(text));
    const decks = await listPresentations();
    expect(decks.map((d) => d.name).sort()).toEqual(['My own deck', 'Site progress (restored)']);
    expect(decks.find((d) => d.id === mine.id)?.deck.artboards).toHaveLength(1);
    expect((await listDocuments()).map((d) => d.name).sort()).toEqual(['Kitchen quotation (restored)', 'My letter']);
    // Words are added; this device's AutoCorrect choice and its own lesson record are kept.
    expect(loadWritingPreferences()).toEqual({ autoCorrect: false, words: ['grout', 'sweetener', 'plasterboard'] });
    expect(JSON.parse(localStorage.getItem(ACADEMY(owner))!)['getting-started'].at).toBe(99);
  });

  it('restoring the same backup twice keeps one copy of each word, add-on and signature', async () => {
    await fillWorkspace();
    const text = await createWorkspaceBackup();
    useWorkspace('twice');
    await restoreWorkspaceBackup(file(text));
    await restoreWorkspaceBackup(file(text));
    expect(loadWritingPreferences().words).toEqual(['sweetener', 'plasterboard']);
    expect(loadDictionaryAddons()).toHaveLength(1);
    expect(listSignatures()).toHaveLength(1);
    expect(await listPresentations()).toHaveLength(2);
  });

  it('a damaged presentation stops the restore before anything is written', async () => {
    await fillWorkspace();
    const backup = JSON.parse(await createWorkspaceBackup());
    backup.brand.presentations[0].deck = 'not a deck';
    useWorkspace('damaged');
    await expect(restoreWorkspaceBackup(file(JSON.stringify(backup)))).rejects.toThrow('damaged presentation');
    expect(await listDocuments()).toEqual([]);
    expect(await listPresentationRecords()).toEqual([]);
    expect(loadWritingPreferences().words).toEqual([]);
  });

  it('damaged writing settings stop the restore before anything is written', async () => {
    await fillWorkspace();
    const backup = JSON.parse(await createWorkspaceBackup());
    backup.settings.personalWords = ['ok', '<script>'];
    useWorkspace('bad-settings');
    await expect(restoreWorkspaceBackup(file(JSON.stringify(backup)))).rejects.toThrow('personal dictionary');
    expect(await listDocuments()).toEqual([]);
  });

  it('a setting that does not fit is reported, and the documents still come back', async () => {
    await fillWorkspace();
    const text = await createWorkspaceBackup();
    useWorkspace('full-addons');
    saveDictionaryAddons(Array.from({ length: 10 }, (_, i) => parseDictionaryAddon(JSON.stringify({ format: 'kaiwriter-dictionary', version: 1, name: `Pack ${i}`, language: 'en', words: ['word'] }))));
    const result = await restoreWorkspaceBackupDetailed(file(text));
    expect(result.documents).toBe(1);
    expect(result.warnings).toEqual(['Dictionary add-ons: only 0 of 1 fit (10 at most).']);
  });

  it('older backups without presentations or settings still restore', async () => {
    const v2 = { format: 'kaiwriter-backup', version: 2, documents: [{ id: 'a', name: 'Old', content: content('Old letter'), lastModified: 1 }], stores: {}, brand: { profiles: [], designs: [] } };
    expect(await restoreWorkspaceBackupDetailed(file(JSON.stringify(v2)))).toEqual({ documents: 1, presentations: 0, warnings: [] });
  });

  it('backs up a workspace larger than the old 60 MB limit', async () => {
    // Each document stays under the 15 MB editing limit; together they pass 60 MB.
    const big = 'x'.repeat(13_000_000);
    for (let i = 0; i < 5; i++) await saveDocument({ id: `big-${i}`, name: `Photo report ${i}`, content: content(big), lastModified: 1 });
    const text = await createWorkspaceBackup();
    expect(new Blob([text]).size).toBeGreaterThan(60_000_000);
    useWorkspace('big-target');
    expect(await restoreWorkspaceBackup(file(text))).toBe(5);
    expect((await listDocuments()).every((d) => d.content.length === content(big).length)).toBe(true);
  }, 120_000);

  it('states the limit and sizes in plain units', () => {
    expect(MAX_BACKUP_BYTES).toBe(250_000_000);
    expect(formatBackupSize(MAX_BACKUP_BYTES)).toBe('250 MB');
    expect(formatBackupSize(64_512_000)).toBe('64.5 MB');
    expect(formatBackupSize(1200)).toBe('1 KB');
  });
});

describe('Phase 14: proofing language and damaged files', () => {
  it('the proofing language the person chose comes back on an empty device', async () => {
    const { saveEditorPreferences, loadEditorPreferences, DEFAULT_EDITOR_PREFERENCES } = await import('../editorPreferences');
    await fillWorkspace();
    saveEditorPreferences({ ...DEFAULT_EDITOR_PREFERENCES, localeId: 'en-US', localeChosen: true });
    const text = await createWorkspaceBackup();
    expect(JSON.parse(text).settings.proofingLanguage).toBe('en-US');
    localStorage.clear(); useWorkspace('new-device');
    await restoreWorkspaceBackup(file(text));
    expect(loadEditorPreferences()).toMatchObject({ localeId: 'en-US', localeChosen: true });
  });

  it('a language nobody chose is not put in the backup, and a restore never changes a device’s own choice', async () => {
    const { saveEditorPreferences, loadEditorPreferences, DEFAULT_EDITOR_PREFERENCES } = await import('../editorPreferences');
    await fillWorkspace();
    expect(JSON.parse(await createWorkspaceBackup()).settings.proofingLanguage).toBeUndefined();
    saveEditorPreferences({ ...DEFAULT_EDITOR_PREFERENCES, localeId: 'en-US', localeChosen: true });
    const text = await createWorkspaceBackup();
    useWorkspace('british-device');
    saveEditorPreferences({ ...DEFAULT_EDITOR_PREFERENCES, localeId: 'en-GB', localeChosen: true });
    await restoreWorkspaceBackup(file(text));
    expect(loadEditorPreferences().localeId).toBe('en-GB');
  });

  it('an unknown proofing language stops the restore before anything is written', async () => {
    await fillWorkspace();
    const backup = JSON.parse(await createWorkspaceBackup());
    backup.settings.proofingLanguage = 'xx-<b>';
    useWorkspace('bad-language');
    await expect(restoreWorkspaceBackup(file(JSON.stringify(backup)))).rejects.toThrow('proofing language');
    expect(await listDocuments()).toEqual([]);
  });

  it('a backup cut off while saving is refused in plain words and nothing is written', async () => {
    await fillWorkspace();
    const text = await createWorkspaceBackup();
    useWorkspace('cut-off');
    await saveDocument({ id: 'mine', name: 'My letter', content: content('Dear Sam'), lastModified: 2 });
    for (const cut of [0.1, 0.5, 0.99]) {
      await expect(restoreWorkspaceBackup(file(text.slice(0, Math.floor(text.length * cut))))).rejects.toThrow(/incomplete or damaged.*Nothing was restored; your current work is unchanged/);
    }
    await expect(restoreWorkspaceBackup(file('PK\u0003\u0004 not a backup'))).rejects.toThrow('This is not a KaiWriter backup file. Nothing was restored.');
    await expect(restoreWorkspaceBackup(file('[1,2,3]'))).rejects.toThrow('This is not a KaiWriter backup file');
    expect((await listDocuments()).map((d) => d.name)).toEqual(['My letter']);
    expect(await listPresentations()).toEqual([]);
  });

  it('the coverage list names the language, remembered corrections and template favourites', () => {
    expect(BACKUP_COVERAGE.included.join(' ')).toMatch(/Proofing language/);
    expect(BACKUP_COVERAGE.included.join(' ')).toMatch(/Remembered corrections/);
    expect(BACKUP_COVERAGE.excluded.join(' ')).toMatch(/favourite and recently used templates/);
  });
});

describe('Phase 14: the backup file written piece by piece', () => {
  it('reads back exactly like the one-piece backup, with the same counts, and restores in full', async () => {
    const { createWorkspaceBackupFile } = await import('../workspaceBackup');
    await fillWorkspace();
    await saveDocument({ id: 'second', name: 'Snagging list', content: content('Touch up the skirting.'), lastModified: 3 });
    const text = await createWorkspaceBackup();
    const { file: blob, summary } = await createWorkspaceBackupFile();
    const piece = await new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsText(blob); });
    const strip = (t: string) => { const v = JSON.parse(t); delete v.exportedAt; return v; };
    expect(strip(piece)).toEqual(strip(text));
    expect(summary).toEqual({ ...summariseBackup(piece) });
    expect(summary.documents).toBe(2);
    useWorkspace('piece-target');
    expect((await restoreWorkspaceBackupDetailed(file(piece))).documents).toBe(2);
    expect((await listDocuments()).map((d) => d.name).sort()).toEqual(['Kitchen quotation (restored)', 'Snagging list (restored)']);
  });

  it('an empty workspace still makes a valid file', async () => {
    const { createWorkspaceBackupFile } = await import('../workspaceBackup');
    const { file: blob, summary } = await createWorkspaceBackupFile();
    const piece = await new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsText(blob); });
    expect(JSON.parse(piece).documents).toEqual([]);
    expect(summary.documents).toBe(0);
  });
});
