import { describe, expect, it } from 'vitest';
import { spellingFindings, type SpellDictionary } from '../src/spelling';
import { previewSafeCorrections } from '../src/autocorrect';

// Original mechanism tests, not an independent estimate of spelling accuracy.
const accepted = new Set(['we', 'were', 'in', 'this', 'room', 'the', 'work', 'was', 'not', 'done',
  'they', 'have', 'been', 'there', 'should', 'be', 'ready', 'within', 'use', 'with', 'out', 'without']);
const dictionary: SpellDictionary = { correct: word => accepted.has(word.toLowerCase()), suggest: () => [] };
const cases = [
  ['we were inthis room', 'inthis', 'in this'],
  ['the work wasnot done', 'wasnot', 'was not'],
  ['they havebeen there', 'havebeen', 'have been'],
  ['they shouldbe ready', 'shouldbe', 'should be'],
] as const;

describe('dictionary-confirmed corpus missing spaces', () => {
  it.each(cases)('recovers %s', (text, typed, expected) => {
    const findings = spellingFindings(text, dictionary);
    expect(findings.find(f => f.original === typed)?.suggestions[0]).toBe(expected);
    expect(previewSafeCorrections(text, { dictionary }).previewText).toBe(text);
  });
  it('preserves valid compounds and accepted words, protected tokens and unavailable dictionary terms', () => {
    expect(spellingFindings('within without', dictionary)).toEqual([]);
    expect(spellingFindings('inthis', dictionary, { accepted: ['inthis'] })).toEqual([]);
    expect(spellingFindings('https://example.com/inthis `inthis`', dictionary)).toEqual([]);
    expect(spellingFindings('havebeen', { ...dictionary, correct: w => w === 'have' })[0]?.suggestions).toEqual([]);
  });
});

describe('2.1.6 compound context and multiple missing spaces', () => {
  it('does not let a valid compound suppress a standalone misspelling in either direction', () => {
    const dict = { correct: (w: string) => ['non-slip', 'slip', 'none'].includes(w), suggest: () => ['none'] };
    for (const text of ['non-slip non', 'non non-slip']) {
      const hits = spellingFindings(text, dict);
      expect(hits.map(h=>[h.original,h.offset])).toEqual([['non',text==='non-slip non'?9:0]]);
    }
    const cache = new Map<string,string[]|null>();
    expect(spellingFindings('non-slip',dict,{cache})).toEqual([]);
    expect(spellingFindings('non',dict,{cache})[0]?.suggestions).toEqual(['none']);
    expect(spellingFindings('non-slip',dict,{cache})).toEqual([]);
  });
  it('recovers a unique three-part split but not protected or accepted tokens', () => {
    const dict = { correct: (w: string) => ['are','in','the'].includes(w), suggest: () => [] };
    expect(spellingFindings('areinthe',dict)[0]?.suggestions[0]).toBe('are in the');
    expect(spellingFindings('areinthe',dict,{accepted:['areinthe']})).toEqual([]);
    expect(spellingFindings('`areinthe` https://example.com/areinthe',dict)).toEqual([]);
    expect(previewSafeCorrections('areinthe',{dictionary:dict}).previewText).toBe('areinthe');
  });
});
