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
