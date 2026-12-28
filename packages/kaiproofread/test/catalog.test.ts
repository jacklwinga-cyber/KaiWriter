import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CATALOG_SOURCES, createVocabularyCatalog } from '../src/index';

const base = resolve(process.cwd(), 'public/lexicon/catalog');
const manifest = JSON.parse(readFileSync(resolve(base, 'index.json'), 'utf8'));
const load = async (letter: string) => readFileSync(resolve(base, letter + '.tsv'), 'utf8');

describe('published KaiLexicon catalog', () => {
  it('matches every checksum and count, with unique ordered source-backed words', async () => {
    const catalog = createVocabularyCatalog(load);
    let count = 0, dictionary = 0;
    const sourceCounts = Object.fromEntries(Object.keys(CATALOG_SOURCES).map(key => [key, 0])) as Record<string, number>;
    for (const [key, shard] of Object.entries(manifest.shards) as [string, { file: string; words: number; bytes: number; sha256: string }][]) {
      const bytes = readFileSync(resolve(base, shard.file));
      expect(bytes.length).toBe(shard.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(shard.sha256);
      const rows = bytes.toString('utf8').trim().split('\n').map(line => line.split('\t'));
      expect(rows.length).toBe(shard.words);
      let prev = '';
      let valid = true;
      for (const [word, rank, flags] of rows) {
        const mask = Number(flags);
        valid &&= word.startsWith(key) && word > prev && /^[a-z]+(?:['-][a-z]+)*$/.test(word) && word.length <= 40 &&
          mask > 0 && mask <= 63 && Number(rank) >= 1 && Number(rank) <= 99;
        prev = word;
        for (const [source, bit] of Object.entries(CATALOG_SOURCES)) if (mask & bit) sourceCounts[source]++;
        if (mask & (CATALOG_SOURCES.british | CATALOG_SOURCES.american)) dictionary++;
      }
      expect(valid, key).toBe(true);
      expect((await catalog.lookup(rows[0][0]))?.word).toBe(rows[0][0]);
      count += rows.length;
    }
    expect(count).toBe(manifest.counts.uniqueWords);
    expect(count).toBeGreaterThan(250_000);
    expect(dictionary).toBe(manifest.counts.dictionaryBacked);
    expect(count - dictionary).toBe(manifest.counts.extendedOnly);
    for (const [source, value] of Object.entries(sourceCounts)) expect(value, source).toBe(manifest.counts[source]);
    for (const licence of manifest.licences) expect(readFileSync(resolve(process.cwd(), 'public' + licence), 'utf8').length).toBeGreaterThan(100);
  }, 30_000);

  it('looks up real words and keeps spelling acceptance separate', async () => {
    const catalog = createVocabularyCatalog(load);
    expect((await catalog.lookup('Sweetener'))?.word).toBe('sweetener');
    expect((await catalog.lookup('colour'))?.dictionaryLanguages).toContain('en-GB');
    expect((await catalog.lookup('color'))?.dictionaryLanguages).toContain('en-US');
    expect(await catalog.lookup('zzzzqxvzz')).toBeNull();
    expect(await catalog.lookup('../bad')).toBeNull();
    const gb = await catalog.complete('colo', { language: 'en-GB', limit: 20 });
    const us = await catalog.complete('colo', { language: 'en-US', limit: 20 });
    expect(gb.some(w => w.word === 'colour')).toBe(true);
    expect(us.some(w => w.word === 'color')).toBe(true);
    expect(gb.every(w => w.dictionaryLanguages.includes('en-GB'))).toBe(true);
    expect(us.every(w => w.dictionaryLanguages.includes('en-US'))).toBe(true);
    expect(gb.every(w => w.word.startsWith('colo'))).toBe(true);
  });
});

describe('catalog completion and isolation', () => {
  const data = 'colo\t35\t8\ncolor\t35\t16\ncolorful\t40\t16\ncolour\t35\t8\ncoloured\t40\t8\ncolourist\t85\t32\n';
  it('only exposes dictionary-backed suggestions by default', async () => {
    let loads = 0;
    const catalog = createVocabularyCatalog(async () => { loads++; return data; });
    const gb = await catalog.complete('colo', { limit: 10 });
    expect(gb.map(x => x.word)).toEqual(['colour', 'coloured']);
    const extended = await catalog.complete('colo', { includeExtended: true, limit: 20 });
    expect(extended.map(x => x.word)).toEqual(['colour', 'coloured', 'colourist']);
    const us = await catalog.complete('colo', { language: 'en-US', limit: 1 });
    expect(us.map(x => x.word)).toEqual(['color']);
    expect((await catalog.lookup('colourist'))?.dictionaryLanguages).toEqual([]);
    expect(loads).toBe(1);
    expect(await catalog.complete('c')).toEqual([]);
    await expect(catalog.complete('co', { limit: 21 })).rejects.toThrow();
  });
  it('rejects corrupt ordering and retries failed loads', async () => {
    let loads = 0;
    const catalog = createVocabularyCatalog(async () => ++loads === 1 ? 'colour\t35\t8\ncolor\t35\t16\n' : data);
    await expect(catalog.lookup('color')).rejects.toThrow();
    expect((await catalog.lookup('color'))?.word).toBe('color');
    const invalid = createVocabularyCatalog(async () => 'colour\t35\t128\n');
    await expect(invalid.lookup('colour')).rejects.toThrow();
  });
});
