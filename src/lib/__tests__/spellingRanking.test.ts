import { describe, it, expect } from 'vitest';
import { dictionaryFor, commonnessRank } from '../languageService';
import { spellingFindings } from '../../../packages/kaiproofread/src/spelling';

/** The first suggestion KaiWriter offers for a misspelt word, in British English. */
async function first(word: string): Promise<string | undefined> {
  const [dict, rank] = await Promise.all([dictionaryFor('en-GB'), commonnessRank()]);
  return spellingFindings(word, dict, { rank })[0]?.suggestions[0];
}

describe('spelling ranking (Phase 5)', () => {
  it.each([
    ['garenteed', 'guaranteed'],    // three slips: found by the wider search, not offered before
    ['purcahed', 'purchased'],      // was offered seventh, behind "perched" and "lurched"
    ['ducment', 'document'],        // was behind "decent"
    ['diffenet', 'different'],
    ['pakvage', 'package'],         // a neighbouring key (k for c) and a missed letter
    ['explorre', 'explore'],        // a doubled letter, not "explorer"
    ['flods', 'floods'],            // a missed letter, not "folds"
    ['featurd', 'featured'],
    ['alot', 'a lot'],
    ['infact', 'in fact'],
    ['im', "I'm"],
    ['recieve', 'receive'],
    ['seperate', 'separate'],
  ])('“%s” → “%s”', async (typo, fix) => {
    expect(await first(typo)).toBe(fix);
  }, 30000);
  it('does not change what it flags: correct words stay unflagged', async () => {
    const [dict, rank] = await Promise.all([dictionaryFor('en-GB'), commonnessRank()]);
    expect(spellingFindings('Thank you for the quotation for the rewiring of the kitchen.', dict, { rank })).toEqual([]);
  }, 30000);
});
