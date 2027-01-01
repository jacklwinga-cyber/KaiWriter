import { describe, expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { nearWords, rankSuggestions } from '../../../packages/kaiproofread/src/index';

const spell = async (text: string) => {
  const out: LanguageReply[] = [];
  await handleLanguageRequest({ op: 'spell', id: 1, text, language: 'en-GB', words: [] }, (r) => out.push(r));
  const reply = out[0] as { matches: { original: string; suggestions: string[] }[] };
  return Object.fromEntries(reply.matches.map((m) => [m.original, m.suggestions]));
};

describe('spelling suggestions', () => {
  it('offers the intended word first for two-letter slips the dictionary alone gets wrong', async () => {
    const found = await spell('The matierals and maintainance for the bathroom, wich arrive tomorrow.');
    expect(found.matierals[0]).toBe('materials');
    expect(found.maintainance[0]).toBe('maintenance');
    expect(found.wich[0]).toBe('which');
  }, 60000);

  it('keeps the dictionary’s good answers and the writer’s capital letter', async () => {
    const found = await spell('Matierals were delivered. We will recieve the plasterbaord.');
    expect(found.Matierals[0]).toBe('Materials');
    expect(found.recieve[0]).toBe('receive');
    expect(found.plasterbaord[0]).toBe('plasterboard');
  }, 60000);

  it('prefers a frequent word or a missed letter among equally close lower-case suggestions only', () => {
    expect(rankSuggestions('wich', ['rich', 'wick', 'which'])[0]).toBe('which');
    expect(rankSuggestions('Shen', ['Shed', 'Sheen'])).toEqual(['Shed', 'Sheen']); // names keep the dictionary order
  });

  it('uses local phrase evidence for real ambiguous dictionary suggestions', async () => {
    const plain = await spell('daty. heerng.');
    const contextual = await spell('Please confirm the daty. I look forward to heerng from you.');
    expect(plain.daty[0]).not.toBe('date');
    expect(contextual.daty[0]).toBe('date');
    // Corpus frequency now also offers the correct standalone word first.
    expect(plain.heerng[0]).toBe('hearing');
    expect(contextual.heerng[0]).toBe('hearing');
    // No context from the preceding sentence may influence the ranking.
    expect((await spell('Please confirm the. daty.')).daty).toEqual(plain.daty);
  }, 60000);

  it('nearWords finds common words within two edits and checks each one', () => {
    const byLength = new Map([[9, ['materials', 'maternity']], [8, ['material']]]);
    expect(nearWords('matierals', byLength, () => true)).toEqual(['materials']);
    expect(nearWords('matierals', byLength, (w) => w !== 'materials')).toEqual([]);
    expect(nearWords('ab', byLength, () => true)).toEqual([]);
  });
});
