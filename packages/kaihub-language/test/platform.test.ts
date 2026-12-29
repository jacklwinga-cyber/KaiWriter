import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import {
  PLATFORMS, validateManifest, artefactsFor, planUpdate, applyUpdate, createMemoryStore, fetchManifest,
  compareVersions, sourceFingerprint, ManifestError, type Manifest, type Artefact,
} from '../src/index';

const ROOT = path.resolve(__dirname, '../../..');
const published = JSON.parse(readFileSync(path.join(ROOT, 'public/language/manifest.json'), 'utf8')) as Manifest;
const sha = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');

describe('the published manifest', () => {
  it('is valid and lists files for every platform', () => {
    const m = validateManifest(published);
    for (const p of PLATFORMS) expect(artefactsFor(m, p).length, p).toBeGreaterThan(0);
  });

  it('matches every file it serves, byte for byte', () => {
    for (const a of published.artefacts.filter((x) => x.path)) {
      const bytes = readFileSync(path.join(ROOT, 'public', a.path!));
      expect(bytes.length, a.id).toBe(a.bytes);
      expect(sha(bytes), a.id).toBe(a.sha256);
    }
  });

  it('fingerprints the engine source the copies in other apps are checked against', async () => {
    const engine = published.artefacts.find((a) => a.id === 'kaiproofread-engine') as Artefact & { files: Record<string, string> };
    const dir = path.join(ROOT, 'packages/kaiproofread/src');
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts'))) expect(engine.files[f], f).toBe(await sourceFingerprint(readFileSync(path.join(dir, f), 'utf8')));
  });

  it('serves the same rules file the engine is built with', () => {
    expect(sha(readFileSync(path.join(ROOT, 'public/language/kaiproofread-rules.json')))).toBe(sha(readFileSync(path.join(ROOT, 'packages/kaiproofread/rules/kaiproofread-rules.json'))));
  });

  it('lists every KaiLexicon catalogue file, fetched only when a word is looked up', () => {
    const files = readdirSync(path.join(ROOT, 'public/lexicon/catalog')).filter((f) => f.endsWith('.tsv'));
    const listed = published.artefacts.filter((a) => a.kind === 'catalog' && a.onDemand);
    expect(listed.map((a) => a.path).sort()).toEqual(files.map((f) => `/lexicon/catalog/${f}`).sort());
    for (const p of ['web', 'desktop', 'server'] as const) expect(published.platforms[p].artefacts).toEqual(expect.arrayContaining(listed.map((a) => a.id)));
  });

  it('agrees with the engine, rules and lexicon versions', () => {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, 'packages/kaiproofread/package.json'), 'utf8'));
    const lexicon = JSON.parse(readFileSync(path.join(ROOT, 'public/lexicon/manifest.json'), 'utf8'));
    const rules = JSON.parse(readFileSync(path.join(ROOT, 'public/language/kaiproofread-rules.json'), 'utf8'));
    expect(published.components.kaiproofread.version).toBe(pkg.version);
    expect(rules.engine).toBe(pkg.version);
    expect(published.components.kailexicon.version).toBe(lexicon.version);
  });

  it('keeps each platform’s up-front download within its budget', () => {
    for (const p of PLATFORMS) {
      const plan = planUpdate({ manifest: published, installed: null, platform: p, app: 'test', appVersion: '1.0.0', policy: { automatic: true } });
      expect(plan.action, p).toBe('update');
    }
    // Keyboards (iOS, Android) never download the thesaurus or the large word list.
    for (const p of ['ios', 'android'] as const) {
      const kinds = artefactsFor(published, p).map((a) => a.kind);
      expect(kinds).not.toContain('thesaurus');
      expect(kinds).not.toContain('words');
    }
  });

  it('contains no personal or learned data', () => {
    const text = JSON.stringify(published).toLowerCase();
    for (const word of ['personal', 'learned', 'history', 'user', 'email']) expect(text, word).not.toContain(`"${word}`);
  });
});

const bytesOf = (s: string) => new TextEncoder().encode(s);
function manifest(release: string, files: Record<string, string>, extra: Partial<Manifest> = {}): Manifest {
  const artefacts = Object.entries(files).map(([id, content]) => ({ id, kind: 'words' as const, path: `/lexicon/${id}.txt`, bytes: bytesOf(content).length, sha256: sha(content) }));
  const target = { artefacts: artefacts.map((a) => a.id), budgetBytes: 1000, note: '' };
  return { format: 'kaihub-language-manifest', version: 1, release, built: '2026-12-24', components: {}, artefacts,
    platforms: Object.fromEntries(PLATFORMS.map((p) => [p, target])) as Manifest['platforms'], ...extra };
}
function server(files: Record<string, string>) {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init?: RequestInit) => {
    requests.push({ url, init });
    const id = /\/lexicon\/(.+)\.txt$/.exec(url)?.[1];
    return id && id in files ? new Response(files[id]) : new Response('missing', { status: 404 });
  }) as unknown as typeof fetch;
  return { fetchImpl, requests };
}

describe('validation', () => {
  it('refuses unknown formats, newer versions, bad checksums and unsafe paths', () => {
    expect(() => validateManifest({ format: 'other' })).toThrow(ManifestError);
    expect(() => validateManifest({ ...manifest('1.0.0', { a: 'x' }), version: 2 })).toThrow(/newer app/);
    const bad = manifest('1.0.0', { a: 'x' }); bad.artefacts[0].sha256 = 'nope';
    expect(() => validateManifest(bad)).toThrow(/checksum/);
    const unsafe = manifest('1.0.0', { a: 'x' }); unsafe.artefacts[0].path = '/../secret';
    expect(() => validateManifest(unsafe)).toThrow(/unsafe path/);
  });
  it('compares versions numerically', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.2.1', '1.2.1')).toBe(0);
  });
});

describe('controlled updates', () => {
  const base = { platform: 'web' as const, app: 'kaiwriter', appVersion: '1.0.0', policy: { automatic: true } };

  it('downloads only changed files, verifies them, and switches in one step', async () => {
    const v1 = { a: 'apple', b: 'banana' }, v2 = { a: 'apple', b: 'blueberry', c: 'cherry' };
    const store = createMemoryStore();
    const first = planUpdate({ ...base, manifest: manifest('1.0.0', v1), installed: null });
    if (first.action !== 'update') throw new Error(first.action);
    await applyUpdate(first, { site: 'https://kaiwriter.kainoter.com', store, fetchImpl: server(v1).fetchImpl });
    const { fetchImpl, requests } = server(v2);
    const second = planUpdate({ ...base, manifest: manifest('1.1.0', v2), installed: await store.installed() });
    if (second.action !== 'update') throw new Error(second.action);
    expect(second.download.map((a) => a.id)).toEqual(['b', 'c']);
    expect(second.keep).toEqual(['a']);
    const state = await applyUpdate(second, { site: 'https://kaiwriter.kainoter.com', store, fetchImpl });
    expect(state.release).toBe('1.1.0');
    expect(new TextDecoder().decode(store.file('b'))).toBe('blueberry');
    expect(new TextDecoder().decode(store.file('a'))).toBe('apple');
    expect(requests.map((r) => r.url)).toEqual(['https://kaiwriter.kainoter.com/lexicon/b.txt', 'https://kaiwriter.kainoter.com/lexicon/c.txt']);
    // Nothing identifying is sent.
    for (const r of requests) { expect(r.url).not.toContain('?'); expect(r.init?.credentials).toBe('omit'); }
    expect(await store.rollback()).toEqual({ release: '1.0.0', files: { a: sha('apple'), b: sha('banana') } });
  });

  it('a file that fails its checksum leaves the installed release untouched', async () => {
    const store = createMemoryStore();
    const m = manifest('1.0.0', { a: 'apple', b: 'banana' });
    const plan = planUpdate({ ...base, manifest: m, installed: null });
    if (plan.action !== 'update') throw new Error(plan.action);
    await expect(applyUpdate(plan, { site: 'https://x.test', store, fetchImpl: server({ a: 'apple', b: 'bananX' }).fetchImpl })).rejects.toThrow(/checksum/);
    expect(await store.installed()).toBeNull();
    expect(store.stagedCount()).toBe(0);
    await expect(applyUpdate(plan, { site: 'https://x.test', store, fetchImpl: server({ a: 'apple' }).fetchImpl })).rejects.toThrow(/404/);
    expect(await store.installed()).toBeNull();
  });

  it('does nothing when up to date, asks when automatic updates are off, and blocks old apps and oversized updates', () => {
    const m = manifest('1.0.0', { a: 'apple' });
    expect(planUpdate({ ...base, manifest: m, installed: { release: '1.0.0', files: {} } }).action).toBe('none');
    expect(planUpdate({ ...base, manifest: m, installed: { release: '1.1.0', files: {} } }).action).toBe('none');
    expect(planUpdate({ ...base, policy: { automatic: false }, manifest: m, installed: null }).action).toBe('ask');
    const needsNew = manifest('1.0.0', { a: 'apple' }, { minimumApp: { kaiwriter: '2.0.0' } });
    expect(planUpdate({ ...base, manifest: needsNew, installed: null })).toMatchObject({ action: 'blocked', reason: expect.stringContaining('2.0.0') });
    const big = manifest('1.0.0', { a: 'x'.repeat(2000) });
    expect(planUpdate({ ...base, manifest: big, installed: null }).action).toBe('blocked');
  });

  it('fetches the manifest without cookies or caching and refuses a broken one', async () => {
    let init: RequestInit | undefined, url = '';
    const ok = (async (u: string, i?: RequestInit) => { url = u; init = i; return new Response(JSON.stringify(manifest('1.0.0', { a: 'apple' }))); }) as unknown as typeof fetch;
    expect((await fetchManifest('https://kaiwriter.kainoter.com', ok)).release).toBe('1.0.0');
    expect(url).toBe('https://kaiwriter.kainoter.com/language/manifest.json');
    expect(init).toMatchObject({ credentials: 'omit', cache: 'no-store' });
    const broken = (async () => new Response('{"format":"x"}')) as unknown as typeof fetch;
    await expect(fetchManifest('https://x.test', broken)).rejects.toThrow(ManifestError);
  });
});

describe('copies of the engine in other apps', () => {
  it('ignore only the .js ending on relative imports and line endings', async () => {
    const source = "import { a } from './a.js';\nexport const x = 1;\n";
    expect(await sourceFingerprint("import { a } from './a';\r\nexport const x = 1;\r\n")).toBe(await sourceFingerprint(source));
    expect(await sourceFingerprint("import { a } from './a';\nexport const x = 2;\n")).not.toBe(await sourceFingerprint(source));
  });
});
