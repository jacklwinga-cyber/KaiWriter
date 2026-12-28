/**
 * Phase 13 (KaiWriter 1.0): every supported backup format, as files saved on disk, restores into
 * an empty workspace with nothing missing. Target: 100% of these fixtures.
 *
 * The fixtures are in fixtures/backups. The version 3 files are made by KaiWriter itself; to
 * remake them after a deliberate format change, run:
 *   KW_WRITE_BACKUP_FIXTURES=1 npx vitest run src/lib/__tests__/backupFixtures.test.ts
 * All names, addresses and amounts in them are invented example data.
 */
import 'fake-indexeddb/auto';
import { webcrypto } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setStorageOwner } from '../idb';
import { saveDocument, listDocuments, listTrashedDocuments } from '../documentStore';
import { createFolder, listFolders } from '../folderStore';
import { addComment, listComments } from '../commentStore';
import { saveVersion, listVersions } from '../versionStore';
import { resetBrandStoreForTests, saveBrandProfile, listBrandProfiles } from '../brand/brandStore';
import { newBrandProfile } from '../brand/brandProfile';
import { addBlankSlide, newPresentation, updateSlideMeta } from '../present/model';
import { savePresentation, listPresentations } from '../present/store';
import { saveCalendar, loadCalendar } from '../calendar';
import { saveWritingPreferences, loadWritingPreferences } from '../writingPreferences';
import { createWorkspaceBackup, restoreWorkspaceBackupDetailed, summariseBackup } from '../workspaceBackup';
import { decryptBackup, encryptBackup } from '../protectedBackup';

const DIR = join(__dirname, 'fixtures', 'backups');
/** The password of the protected fixture. Example only: it protects nothing real. */
const FIXTURE_PASSWORD = 'example fixture password 2026';
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const doc = (...paragraphs: string[]) => JSON.stringify({ root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children: paragraphs.map((text) => ({ type: 'paragraph', version: 1, direction: null, format: '', indent: 0, children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }] })) } });
const withPicture = (text: string) => JSON.stringify({ root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children: [
  { type: 'paragraph', version: 1, direction: null, format: '', indent: 0, children: [{ type: 'text', version: 1, text, format: 0, detail: 0, mode: 'normal', style: '' }] },
  { type: 'paragraph', version: 1, direction: null, format: '', indent: 0, children: [{ type: 'image', version: 1, src: PIXEL, altText: 'Consumer unit before the work', width: 320, height: 240 }] },
] } });
const asFile = (text: string) => ({ size: text.length, text: async () => text }) as File;

function useWorkspace(name: string) { setStorageOwner(`${name}-${crypto.randomUUID()}`); resetBrandStoreForTests(); }
beforeEach(() => { vi.stubGlobal('crypto', webcrypto); localStorage.clear(); useWorkspace('fixture'); });
afterEach(() => { vi.unstubAllGlobals(); setStorageOwner('guest'); });

/** The workspace the version 3 fixtures were made from. */
async function exampleWorkspace() {
  const folder = await createFolder('Patel kitchen');
  await saveDocument({ id: 'quote', name: 'Kitchen quotation', content: doc('Quotation for Alex Example, 14 Example Road.', 'Supply and fit 12 m of worktop: £1,240.00'), lastModified: 1, folderId: folder.id });
  await saveDocument({ id: 'report', name: 'Inspection report', content: withPicture('Consumer unit replaced and tested.'), lastModified: 2 });
  await saveDocument({ id: 'old', name: 'Old draft', content: doc('No longer needed.'), lastModified: 3, deletedAt: 4 });
  await addComment('quote', 'Sam Example', 'Check the worktop length on site.', undefined, { quote: '12 m' });
  await saveVersion('quote', 'Kitchen quotation', doc('First draft.'), 'manual');
  const brand = await saveBrandProfile({ ...newBrandProfile('Example Interiors'), id: 'brand-1' });
  let deck = newPresentation('Kitchen proposal', undefined, brand.id);
  const added = addBlankSlide(deck);
  deck = updateSlideMeta(added.presentation, [added.id], { notes: 'Mention the delivery date.' });
  await savePresentation(deck);
  saveCalendar([{ id: 'e1', title: 'Survey at 14 Example Road', start: '2027-01-04T09:00', end: '2027-01-04T10:00', location: '', notes: '', allDay: false }]);
  saveWritingPreferences({ autoCorrect: true, words: ['noggin', 'plasterboard'] });
}

if (process.env.KW_WRITE_BACKUP_FIXTURES) {
  it('writes the version 3 fixtures', async () => {
    await exampleWorkspace();
    const text = await createWorkspaceBackup();
    writeFileSync(join(DIR, 'v3-workspace.json'), text);
    writeFileSync(join(DIR, 'v3-workspace-protected.kwbackup'), Buffer.from(await encryptBackup(text, FIXTURE_PASSWORD)));
  });
}

/** What each fixture must bring back, checked in an empty workspace. */
const fixtures: { file: string; protected?: boolean; documents: number; check: () => Promise<void> }[] = [
  {
    file: 'v1-documents-and-folders.json', documents: 3,
    check: async () => {
      const docs = await listDocuments();
      expect(docs.map((d) => d.name).sort()).toEqual(['Boiler service letter (restored)', 'Garden wall estimate (restored)']);
      expect((await listTrashedDocuments()).map((d) => d.name)).toEqual(['Old note (restored)']);
      const folders = await listFolders();
      expect(folders.map((f) => f.name)).toEqual(['Customers (restored)']);
      expect(docs.find((d) => d.name.startsWith('Boiler'))!.folderId).toBe(folders[0].id);
      expect(docs.find((d) => d.name.startsWith('Garden'))!.content).toContain('Rebuild 6 m of garden wall');
    },
  },
  {
    file: 'v2-workspace.json', documents: 2,
    check: async () => {
      const docs = await listDocuments();
      expect(docs.map((d) => d.name).sort()).toEqual(['Bathroom proposal (restored)', 'Snagging list (restored)']);
      const proposal = docs.find((d) => d.name.startsWith('Bathroom'))!;
      expect(proposal.folderId).toBe((await listFolders())[0].id);
      expect((await listComments(proposal.id)).map((c) => c.body)).toEqual(['Confirm the tile colour.']);
      expect((await listVersions(proposal.id)).map((v) => v.name)).toEqual(['Bathroom proposal']);
      expect(loadCalendar().map((e) => e.title)).toEqual(['Tiling day']);
      expect((await listBrandProfiles()).map((b) => b.name)).toEqual(['Example Tiling (restored)']);
    },
  },
  ...['v3-workspace.json', 'v3-workspace-protected.kwbackup'].map((file) => ({
    file, protected: file.endsWith('.kwbackup'), documents: 3,
    check: async () => {
      const docs = await listDocuments();
      expect(docs.map((d) => d.name).sort()).toEqual(['Inspection report (restored)', 'Kitchen quotation (restored)']);
      expect((await listTrashedDocuments()).map((d) => d.name)).toEqual(['Old draft (restored)']);
      const quote = docs.find((d) => d.name.startsWith('Kitchen'))!;
      expect(quote.content).toContain('£1,240.00');
      expect(quote.folderId).toBe((await listFolders())[0].id);
      expect((await listComments(quote.id)).map((c) => c.body)).toEqual(['Check the worktop length on site.']);
      expect((await listVersions(quote.id))).toHaveLength(1);
      expect(docs.find((d) => d.name.startsWith('Inspection'))!.content).toContain(PIXEL);
      const decks = await listPresentations();
      expect(decks.map((d) => d.name)).toEqual(['Kitchen proposal (restored)']);
      expect(Object.values(decks[0].slides).map((m) => m.notes)).toContain('Mention the delivery date.');
      expect(decks[0].brandId).toBe((await listBrandProfiles())[0].id);
      expect(loadCalendar().map((e) => e.title)).toEqual(['Survey at 14 Example Road']);
      expect(loadWritingPreferences().words).toEqual(['noggin', 'plasterboard']);
    },
  })),
];

describe('every supported backup fixture restores in full', () => {
  for (const f of fixtures) {
    it(f.file, async () => {
      const raw = readFileSync(join(DIR, f.file));
      const text = f.protected ? await decryptBackup(new Uint8Array(raw), FIXTURE_PASSWORD) : raw.toString('utf8');
      useWorkspace(`restore-${f.file}`);
      const result = await restoreWorkspaceBackupDetailed(asFile(text));
      expect(result.documents).toBe(f.documents);
      expect(result.warnings).toEqual([]);
      await f.check();
    });
  }

  it('the summary shown before restoring counts the folders of the first format too', () => {
    expect(summariseBackup(readFileSync(join(DIR, 'v1-documents-and-folders.json'), 'utf8')).folders).toBe(1);
  });

  it('a protected fixture with the wrong password restores nothing and says so', async () => {
    const raw = new Uint8Array(readFileSync(join(DIR, 'v3-workspace-protected.kwbackup')));
    await expect(decryptBackup(raw, 'not the password')).rejects.toThrow();
  });
});
