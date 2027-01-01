import { describe, it, expect } from 'vitest';
import { typingDistance, rankSuggestions, missingSpace, rankInPhrase, spellingFindings } from '../src/spelling.js';
import { planFixes } from '../src/fixPlan.js';

describe('typingDistance: how people really mistype', () => {
  it('counts a missed or doubled letter, a swapped pair and a neighbouring key as small slips', () => {
    expect(typingDistance('adress', 'address')).toBeLessThan(1);   // missed doubled letter
    expect(typingDistance('untill', 'until')).toBeLessThan(1);     // extra repeated letter
    expect(typingDistance('teh', 'the')).toBeLessThan(1);          // swapped pair
    expect(typingDistance('thw', 'the')).toBeLessThan(1);          // w is next to e
    expect(typingDistance('thz', 'the')).toBe(1);                  // z is nowhere near e
  });
  it('is zero for the same word, whatever the case', () => {
    expect(typingDistance('Invoice', 'invoice')).toBe(0);
  });
});

describe('rankSuggestions', () => {
  const rank = (w: string) => ({ featured: 35, feature: 35, station: 35, stain: 35, allot: 50, potatoes: 35, delays: 35, him: 35, imp: 40, alto: 50 } as Record<string, number | undefined>)[w];
  it('prefers a missed letter over a different word of the same length', () => {
    expect(rankSuggestions('featurd', ['feature', 'featured'], rank)[0]).toBe('featured');
    expect(rankSuggestions('staion', ['stain', 'station'], rank)[0]).toBe('station');
  });
  it('offers a contraction that only lacks its apostrophe first, but not a possessive', () => {
    expect(rankSuggestions('im', ['him', 'imp', "I'm"], rank)[0]).toBe("I'm");
    expect(rankSuggestions('potatos', ["potato's", 'potatoes'], rank)[0]).toBe('potatoes');
  });
  it('offers a phrase people type as one word, but no other split', () => {
    expect(rankSuggestions('alot', ['allot', 'alto', 'a lot'], rank)[0]).toBe('a lot');
    expect(rankSuggestions('delayis', ['delay is', 'delays'], rank)[0]).toBe('delays');
  });
  it('keeps the plain letter count first for capitalised words, which are often names', () => {
    expect(rankSuggestions('Shen', ['Shed', 'Sheen'])).toEqual(['Shed', 'Sheen']);
  });
});

describe('missingSpace', () => {
  it('splits only well-known phrases', () => {
    expect(missingSpace('infact')).toEqual(['in fact']);
    expect(missingSpace('eachother')).toEqual(['each other']);
    expect(missingSpace('delayis')).toEqual([]);
    expect(missingSpace('welcome')).toEqual([]);
  });
});

// Authored examples, separate from the frozen benchmark data.

describe('close spelling ties with local phrase context', () => {
  const options = ['data', 'date'];
  it('uses a clear professional phrase, without crossing punctuation or guessing new words', () => {
    expect(rankInPhrase('dat', options, 'Please confirm the ')).toEqual(['date', 'data']);
    expect(rankInPhrase('dat', options, 'Please confirm the. ')).toEqual(options);
    expect(rankInPhrase('dat', options, 'Please confirm the\n')).toEqual(options);
    expect(rankInPhrase('dat', ['data', 'day'], 'Please confirm the ')).toEqual(['data', 'day']);
    expect(rankInPhrase('Dat', options, 'Please confirm the ')).toEqual(options);
    expect(rankInPhrase('dat', ['data', 'details'], 'Please confirm the ')).toEqual(['data', 'details']);
    expect(rankInPhrase('dat', ['data', 'date', 'details'], 'Please confirm the ')).toEqual(['data', 'date', 'details']);
  });
  it('ranks each occurrence independently and does not promote a guess to Fix All', () => {
    const text = 'The dat is missing. Please confirm the dat tomorrow.';
    const dictionary = { correct: (w: string) => w !== 'dat', suggest: () => [...options] };
    const issues = spellingFindings(text, dictionary, { rank: () => 35 });
    expect(issues.map(i => i.original)).toEqual(['dat', 'dat']);
    expect(issues[1].suggestions[0]).toBe('date');
    expect(issues[0].suggestions).toEqual(rankSuggestions('dat', options, () => 35));
    expect(planFixes(text, issues, 'all').fixes).toEqual([]);
  });
});

describe('corpus ranking and explicit personal vocabulary', () => {
  it('uses two-sided statistical evidence for the same typo without crossing boundaries', async () => {
    const { rankInContext } = await import('../src/spelling.js');
    expect(rankInContext('fom', ['from','form'], 'Please complete the ', ' before leaving.')[0]).toBe('form');
    expect(rankInContext('fom', ['form','from'], 'We received it ', ' the warehouse.')[0]).toBe('from');
    expect(rankInContext('fom', ['from','form'], 'Please complete the. ', '\n before leaving.')).toEqual(['from','form']);
    expect(rankInContext('fom', ['from','form'], 'Please complete the \uFFFC ', ' \uFFFC before leaving.')).toEqual(['from','form']);
    expect(rankInContext('Fom', ['From','Form'], 'Please complete the ', ' before leaving.')).toEqual(['From','Form']);
    expect(rankInContext('fom', ['from','foam'], 'Please complete the ', ' before leaving.')).not.toContain('form');
  });
  it('has bounded frequency evidence and does not treat an absent word as invalid', async () => {
    const { frequencyBoost, bigramEvidence } = await import('../src/spellingFrequency.js');
    expect(frequencyBoost('the')).toBeGreaterThan(frequencyBoost('zznovapanel'));
    expect(frequencyBoost('the')).toBeLessThanOrEqual(0.60);
    expect(bigramEvidence('from','the')).toBeGreaterThan(bigramEvidence('zznovapanel','the'));
    expect(frequencyBoost('The')).toBe(0);
  });
  it('recovers an approved one-edit personal term but never an unapproved term or a protected literal', () => {
    const dict = { correct: (w:string) => ['the','is','on','site'].includes(w), suggest: () => [] };
    const words = ['novapanel'];
    const issues = spellingFindings('the novapanal is on site', dict, { accepted: words, personal: words });
    expect(issues.find(i=>i.original==='novapanal')?.suggestions[0]).toBe('novapanel');
    expect(planFixes('the novapanal is on site', issues, 'all').fixes).toEqual([]);
    expect(spellingFindings('the novapanel is on site', dict, { accepted: words, personal: words })).toEqual([]);
    expect(spellingFindings('novapanal', dict, { accepted: words })[0].suggestions).toEqual([]);
    expect(spellingFindings('novapanal', dict, { personal: words })[0].suggestions).toEqual([]);
    expect(spellingFindings('https://example.com/novapanal', dict, { accepted: words, personal: words })).toEqual([]);
    expect(spellingFindings('novapanal', dict, { accepted:['novapanel','novapanol'], personal:['novapanel','novapanol'] })[0].suggestions).toEqual([]);
  });
});
