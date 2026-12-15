import { beforeEach, describe, expect, it } from 'vitest';
import { newDesign, makeShape, type Design, type GroupNode } from '../design/model';
import { normalizeDesign, saveDesign, listSavedDesigns } from '../design/designStore';
import {
  AUTO_VERSION_MS, MAX_VERSIONS, autoVersionDue, clearRecoveryDraft, draftNeedsRecovery, duplicateProject, listVersions, moveToFolder,
  projectFolders, readRecoveryDraft, restoredFrom, saveVersion, searchProjects, versionAsCopy, writeRecoveryDraft,
} from '../design/projects';
import { logoToDesign } from '../design/logoMigration';
import { defaultLogo } from '../logoStudio';
import { resetBrandStoreForTests } from '../brand/brandStore';
import { setStorageOwner } from '../idb';
import { demoCrimsonHorizon, countNodes } from '../design/demoCrimsonHorizon';

const named = (name: string, folder?: string, ab = 'Artboard'): Design => {
  const d = newDesign(name);
  d.artboards[0].name = ab;
  return folder ? moveToFolder(d, folder) : d;
};

beforeEach(() => { resetBrandStoreForTests(); });

describe('project search and folders', () => {
  const ds = [named('Spring poster', 'Campaigns'), named('Logo ideas'), named('Card', 'Print', 'Front side'), named('Summer poster', 'Campaigns')];
  it('lists folders and filters by folder and search text', () => {
    expect(projectFolders(ds)).toEqual(['Campaigns', 'Print']);
    expect(searchProjects(ds, 'poster').map((d) => d.name).sort()).toEqual(['Spring poster', 'Summer poster']);
    expect(searchProjects(ds, '', '').map((d) => d.name)).toEqual(['Logo ideas']);
    expect(searchProjects(ds, 'front').map((d) => d.name)).toEqual(['Card']);
    expect(searchProjects(ds, 'poster', 'Print')).toEqual([]);
  });
  it('keeps the folder and preview through save and reopen, and duplicates without overwriting', async () => {
    const d = { ...moveToFolder(newDesign('Kept'), 'Clients'), thumb: 'data:image/png;base64,iVBORw0KGgo=' };
    await saveDesign(d);
    const back = (await listSavedDesigns()).find((x) => x.id === d.id)!;
    expect(back.folder).toBe('Clients');
    expect(back.thumb).toBe(d.thumb);
    expect(normalizeDesign({ ...d, thumb: 'javascript:alert(1)' })!.thumb).toBeUndefined();
    const copy = duplicateProject(back);
    expect(copy.id).not.toBe(d.id);
    expect(copy.name).toBe('Kept copy');
    expect(moveToFolder(back, '  ').folder).toBeUndefined();
  });
});

describe('version history', () => {
  it('saves, lists newest first, restores into the same project and opens a copy', async () => {
    const d = newDesign('Versioned');
    d.artboards[0].children = [makeShape('rect', { x: 0, y: 0, w: 10, h: 10 }, '#FF0000')];
    await saveVersion(d, 'First');
    const edited: Design = { ...d, artboards: [{ ...d.artboards[0], children: [] }] };
    await saveVersion(edited, 'Second');
    const vs = await listVersions(d.id);
    expect(vs.map((v) => v.label)).toEqual(['Second', 'First']);
    const restored = restoredFrom(edited, vs[1]);
    expect(restored.id).toBe(d.id);
    expect(restored.artboards[0].children).toHaveLength(1);
    const copy = versionAsCopy(vs[1]);
    expect(copy.id).not.toBe(d.id);
  });
  it('keeps at most 30, dropping automatic versions before named ones', async () => {
    const d = newDesign('Many');
    await saveVersion(d, 'Named');
    for (let i = 0; i < MAX_VERSIONS + 5; i++) await saveVersion(d, '', true);
    const vs = await listVersions(d.id);
    expect(vs).toHaveLength(MAX_VERSIONS);
    expect(vs.some((v) => v.label === 'Named')).toBe(true);
  });
  it('takes automatic versions at most every 10 minutes', () => {
    expect(autoVersionDue(undefined)).toBe(true);
    expect(autoVersionDue(1000, 1000 + AUTO_VERSION_MS - 1)).toBe(false);
    expect(autoVersionDue(1000, 1000 + AUTO_VERSION_MS)).toBe(true);
  });
  it('keeps versions separate for each workspace', async () => {
    const d = newDesign('Private');
    setStorageOwner('user-a'); resetBrandStoreForTests();
    await saveVersion(d, 'A only');
    setStorageOwner('user-b'); resetBrandStoreForTests();
    expect(await listVersions(d.id)).toEqual([]);
    setStorageOwner('guest'); resetBrandStoreForTests();
  });
});

describe('crash recovery', () => {
  it('offers a draft newer than the saved design and clears it after a later save', () => {
    const d = newDesign('Draft');
    const saved = { ...d, updatedAt: 1000 };
    const changed = { ...d, name: 'Draft (edited)' };
    expect(writeRecoveryDraft(changed, 5000)).toBe(true);
    const draft = readRecoveryDraft();
    expect(draft?.design.name).toBe('Draft (edited)');
    expect(draftNeedsRecovery(draft, [saved])).toBe(true);
    expect(draftNeedsRecovery(draft, [])).toBe(true);
    expect(draftNeedsRecovery(draft, [{ ...changed, updatedAt: 9000 }])).toBe(false);
    clearRecoveryDraft(4000); // a save that started before the draft does not clear it
    expect(readRecoveryDraft()).not.toBeNull();
    clearRecoveryDraft(5000);
    expect(readRecoveryDraft()).toBeNull();
  });
  it('restores a large illustration with its layers, gradients and effects intact', () => {
    const demo = demoCrimsonHorizon();
    expect(writeRecoveryDraft(demo, 1)).toBe(true);
    const back = readRecoveryDraft()!.design;
    expect(countNodes(back.artboards[0].children)).toBe(countNodes(demo.artboards[0].children));
    expect((back.artboards[0].children as GroupNode[]).map((l) => l.name)).toEqual((demo.artboards[0].children as GroupNode[]).map((l) => l.name));
  });
});

describe('Logo designer to KaiStudio', () => {
  it('makes editable shapes and live text, not a picture', () => {
    for (const mark of ['diamond', 'circle', 'star', 'leaf', 'monogram'] as const) {
      const d = logoToDesign({ ...defaultLogo, name: 'Acme Studio', mark, layout: 'horizontal' });
      const ab = d.artboards[0];
      expect(normalizeDesign(JSON.parse(JSON.stringify(d))), mark).not.toBeNull();
      const flat = (ns: Design['artboards'][0]['children']): Design['artboards'][0]['children'] => ns.flatMap((n) => [n, ...(n.type === 'group' ? flat(n.children) : [])]);
      const all = flat(ab.children);
      expect(all.some((n) => n.type === 'image'), mark).toBe(false);
      expect(all.find((n) => n.name === 'Brand name')).toMatchObject({ type: 'text', text: 'Acme Studio' });
      expect(all.some((n) => n.type === 'path' || n.type === 'ellipse'), mark).toBe(true);
    }
    const word = logoToDesign({ ...defaultLogo, layout: 'wordmark' });
    expect(word.artboards[0].children.some((n) => n.name === 'Symbol')).toBe(false);
    const badge = logoToDesign({ ...defaultLogo, layout: 'badge', transparent: false, background: '#112233' });
    expect(badge.artboards[0].background).toBe('#112233');
    expect(badge.artboards[0].children.some((n) => n.name === 'Badge frame')).toBe(true);
    const art = logoToDesign({ ...defaultLogo, artwork: 'data:image/png;base64,iVBORw0KGgo=' });
    const sym = art.artboards[0].children.find((n) => n.name === 'Symbol') as GroupNode;
    expect(sym.children[0]).toMatchObject({ type: 'image', name: 'Symbol artwork (image)' });
  });
});
