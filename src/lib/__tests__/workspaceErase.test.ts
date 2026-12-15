import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { WORKSPACE_LOCAL_KEYS, eraseWorkspaceData, workspaceLocalKeys } from '../workspaceErase';
import { saveDocument, getDocument } from '../documentStore';
import { saveRecoverySnapshot, loadRecoverySnapshotAsync } from '../recoveryStore';
import { spillGet, spillPut } from '../recoverySpill';
import { resetDatabaseForTests, setStorageOwner, storageKey } from '../idb';
import { writeScoped, readScoped } from '../scopedLocal';
import { cacheImport, cachedImport, importCacheKey } from '../importCache';

afterEach(async () => { localStorage.clear(); setStorageOwner('guest'); await resetDatabaseForTests(); });

const doc = (id: string) => ({ id, name: id, lastModified: Date.now(), content: '{"root":{"children":[],"type":"root","version":1}}' });

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === '__tests__' ? [] : sources(p)) : /\.tsx?$/.test(n) ? [p] : []; });
}

describe('deleting a workspace from this device', () => {
  it('lists every workspace localStorage key the source scopes', () => {
    const scoped = new Set<string>();
    for (const file of sources('src')) {
      const text = readFileSync(file, 'utf8');
      if (!/(storageKey|readScoped|writeScoped|removeScoped)\(/.test(text)) continue;
      const consts = new Map([...text.matchAll(/(?:const|export const)\s+([A-Z_a-z]+)\s*=\s*['"`](kaiwriter-[^'"`]+)['"`]/g)].map((m) => [m[1], m[2]]));
      for (const m of text.matchAll(/(?:storageKey|readScoped|writeScoped|removeScoped)\(\s*(?:['"`](kaiwriter-[^'"`$]+)['"`]|([A-Z_a-z]+)\s*[,)])/g)) {
        const key = m[1] ?? consts.get(m[2] ?? '');
        if (key && !key.endsWith('-')) scoped.add(key);
      }
    }
    expect([...scoped].filter((k) => !(WORKSPACE_LOCAL_KEYS as readonly string[]).includes(k))).toEqual([]);
    expect(scoped.size).toBeGreaterThan(10);
  });

  it('removes one workspace completely and leaves the others and device settings alone', async () => {
    for (const scope of ['pin:a', 'pin:b']) {
      setStorageOwner(scope);
      await saveDocument(doc(`d-${scope}`), scope);
      writeScoped('kaiwriter-writing-v1', JSON.stringify({ words: [scope] }), scope);
      writeScoped('kaiwriter-autocorrect', '{}', scope);
      saveRecoverySnapshot({ documentId: `d-${scope}`, name: 'x', content: 'c', savedAt: 1, snapshotAt: 2 }, scope);
      await spillPut(storageKey('kaiwriter-recovery-big', scope), 'big');
      localStorage.setItem(`kaiwriter-kaistudio-recovery:${scope}`, '{}');
      await cacheImport(await importCacheKey(new TextEncoder().encode(scope).buffer, 'f.docx', scope), { name: scope, content: 'x', warnings: [] } as never);
    }
    localStorage.setItem('kaiwriter-theme', 'dark');
    setStorageOwner('pin:a');
    const before = workspaceLocalKeys('pin:a').length;
    expect(before).toBeGreaterThanOrEqual(4);

    const r = await eraseWorkspaceData('pin:a');
    expect(r.settings).toBe(before);
    expect(r.recoveryCopies).toBeGreaterThanOrEqual(1);
    expect(r.imports).toBe(1);

    expect(await getDocument('d-pin:a', 'pin:a')).toBeNull();
    expect(readScoped('kaiwriter-writing-v1', 'pin:a')).toBeNull();
    expect(await loadRecoverySnapshotAsync('d-pin:a', 'pin:a')).toBeNull();
    expect(await spillGet(storageKey('kaiwriter-recovery-big', 'pin:a'))).toBeNull();
    expect(localStorage.getItem('kaiwriter-kaistudio-recovery:pin:a')).toBeNull();
    expect(await cachedImport(await importCacheKey(new TextEncoder().encode('pin:a').buffer, 'f.docx', 'pin:a'))).toBeNull();

    expect((await getDocument('d-pin:b', 'pin:b'))?.name).toBe('d-pin:b');
    expect(readScoped('kaiwriter-writing-v1', 'pin:b')).toContain('pin:b');
    expect(await spillGet(storageKey('kaiwriter-recovery-big', 'pin:b'))).toBe('big');
    expect(await cachedImport(await importCacheKey(new TextEncoder().encode('pin:b').buffer, 'f.docx', 'pin:b'))).not.toBeNull();
    expect(localStorage.getItem('kaiwriter-theme')).toBe('dark');
  });

  it('erases the guest workspace by its unscoped keys without touching other workspaces', async () => {
    writeScoped('kaiwriter-writing-v1', '{}', 'guest');
    localStorage.setItem('kaiwriter-recovery-123', '{}');
    writeScoped('kaiwriter-writing-v1', '{}', 'pin:b');
    localStorage.setItem('kaiwriter-ribbon-collapsed', '1');
    await saveDocument(doc('g'), 'guest');
    await eraseWorkspaceData('guest');
    expect(localStorage.getItem('kaiwriter-writing-v1')).toBeNull();
    expect(localStorage.getItem('kaiwriter-recovery-123')).toBeNull();
    expect(readScoped('kaiwriter-writing-v1', 'pin:b')).toBe('{}');
    expect(localStorage.getItem('kaiwriter-ribbon-collapsed')).toBe('1');
    expect(await getDocument('g', 'guest')).toBeNull();
  });

  it('keeps one workspace from reusing another workspace’s cached conversion', async () => {
    const bytes = new TextEncoder().encode('same file').buffer;
    expect(await importCacheKey(bytes, 'a.docx', 'pin:a')).not.toBe(await importCacheKey(bytes, 'a.docx', 'pin:b'));
  });
});
