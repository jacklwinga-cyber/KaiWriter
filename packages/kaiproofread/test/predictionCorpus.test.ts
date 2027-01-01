import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createVocabularyCatalog } from '../src/catalog';
import { nearWords } from '../src/spelling';

const load = async (letter: string) => readFileSync('public/lexicon/catalog/' + letter + '.tsv', 'utf8');
const catalog = createVocabularyCatalog(load);

describe('bounded dictionary-backed prediction', () => {
  it('can recover an accepted exact singular instead of offering only its extensions', async () => {
    const old = await catalog.complete('sweetener', { language: 'en-GB' });
    expect(old.every(e => e.word !== 'sweetener')).toBe(true);
    expect((await catalog.complete('sweetener', { language: 'en-GB', includeExact: true }))[0]?.word).toBe('sweetener');
    expect((await catalog.complete('sweeten', { language: 'en-GB', includeExact: true }))[0]?.word).toBe('sweeten');
  });
  it('preserves legacy curated suggestions, and uses evidence for previously uncovered contexts', async () => {
    expect((await catalog.next('thank')).map(e => e.word)).toEqual(['you']);
    expect(await catalog.next('according')).toEqual([]);
    const result = await catalog.next('according', { corpus: true, limit: 3 });
    expect(result[0]?.word).toBe('to');
    expect(result.every(e => e.dictionaryLanguages.includes('en-GB'))).toBe(true);
    expect(await catalog.next('zzzzq', { corpus: true })).toEqual([]);
    expect(await catalog.next('according\n', { corpus: true })).toEqual([]);
    expect(await catalog.next('https://according', { corpus: true })).toEqual([]);
  });
  it('never bypasses dictionary locale or includes unverified extended words', async () => {
    const fixture = createVocabularyCatalog(async letter => letter === 't' ? 'to\t35\t16\n' : '');
    expect(await fixture.next('according', { corpus: true, language: 'en-GB' })).toEqual([]);
    expect((await fixture.next('according', { corpus: true, language: 'en-US' })).map(e => e.word)).toEqual(['to']);
    expect(await fixture.complete('to', { includeExact: true, language: 'en-GB' })).toEqual([]);
  });
});

describe('initial-letter recovery', () => {
  it('recovers initial transposition, missing first letter, and extra initial letter from common words', () => {
    const byLength = new Map([[5, ['plant']], [7, ['invoice']]]);
    const dictionary = (w: string) => ['plant', 'invoice'].includes(w);
    expect(nearWords('lpant', byLength, dictionary)).toContain('plant');
    expect(nearWords('nvoice', byLength, dictionary)).toContain('invoice');
    expect(nearWords('xplant', byLength, dictionary)).toContain('plant');
    expect(nearWords('lpant', byLength, () => false)).not.toContain('plant');
  });
});
