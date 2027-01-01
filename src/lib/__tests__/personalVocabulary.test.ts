import { describe, expect, it } from 'vitest';
import { addWords, exportWordList, MAX_PERSONAL_WORDS, parseWordList, renameWord, searchWords } from '../personalVocabulary';
import { handleLanguageRequest, type LanguageReply } from '../languageService';

describe('personal dictionary list (Phase 8.3)', () => {
  it('reads a KaiWriter export, a Hunspell .dic file and a plain list', () => {
    expect(parseWordList('# KaiWriter personal dictionary, 2 words\nKainoter\nsweetener\n')).toEqual({ words: ['Kainoter', 'sweetener'], skipped: 0 });
    expect(parseWordList('3\nnoggin/S\nKainoter\ndrylining/M\n')).toEqual({ words: ['noggin', 'Kainoter', 'drylining'], skipped: 0 });
    expect(parseWordList('noggin, drylining; Kainoter\n3.5mm <script>')).toEqual({ words: ['noggin', 'drylining', 'Kainoter'], skipped: 2 });
  });
  it('adds without repeats or going over the limit', () => {
    expect(addWords(['Kainoter'], ['kainoter', 'noggin', 'noggin'])).toEqual({ words: ['Kainoter', 'noggin'], added: 1, already: 2, overLimit: 0 });
    const full = Array.from({ length: MAX_PERSONAL_WORDS }, (_, i) => `w${'a'.repeat(i % 50)}x${i}`.replace(/\d/g, (d) => 'abcdefghij'[Number(d)]));
    expect(addWords(full, ['extra']).overLimit).toBe(1);
  });
  it('renames, refusing a repeat or something that is not a word', () => {
    expect(renameWord(['Kainotr', 'noggin'], 'Kainotr', 'Kainoter')).toEqual(['Kainoter', 'noggin']);
    expect(renameWord(['Kainoter', 'noggin'], 'noggin', 'kainoter')).toBeNull();
    expect(renameWord(['noggin'], 'noggin', 'two words')).toBeNull();
    expect(renameWord(['noggin'], 'noggin', 'Noggin')).toEqual(['Noggin']);
  });
  it('searches and exports in alphabetical order, and an export reads back the same', () => {
    expect(searchWords(['noggin', 'Kainoter', 'drylining'], 'n')).toEqual(['drylining', 'Kainoter', 'noggin']);
    expect(searchWords(['noggin', 'Kainoter'], 'KAI')).toEqual(['Kainoter']);
    const list = ['noggin', 'Kainoter'];
    expect(parseWordList(exportWordList(list)).words.sort()).toEqual([...list].sort());
  });
});

describe('the sweetener check (Phase 8.1)', () => {
  const spell = async (text: string, language = 'en-GB') => {
    const out: LanguageReply[] = [];
    await handleLanguageRequest({ op: 'spell', id: 1, text, language, words: [] }, (r) => out.push(r));
    return (out[0] as { matches: { original: string; suggestions: string[] }[] }).matches;
  };
  it('knows the singular and the plural, and suggests the one that was typed', async () => {
    expect(await spell('I would like to add a sweetener to my tea.')).toEqual([]);
    expect(await spell('The company manufactures several sweeteners.')).toEqual([]);
    expect(await spell('I would like to add a sweetener to my tea.', 'en-US')).toEqual([]);
    expect(await spell('The company manufactures several sweeteners.', 'en-US')).toEqual([]);
    expect((await spell('I would like to add a sweetner to my tea.'))[0].suggestions[0]).toBe('sweetener');
    expect((await spell('The company manufactures several sweetners.'))[0].suggestions[0]).toBe('sweeteners');
  }, 60000);
});

describe('explicit personal dictionary learning in KaiWriter', () => {
  it('stores only explicit words, deduplicates case and sends approved terms to the local worker', async () => {
    const {addPersonalWord,loadWritingPreferences,saveWritingPreferences} = await import('../writingPreferences');
    localStorage.clear();
    expect(addPersonalWord('sweetener')).toBe(true);
    expect(addPersonalWord('Sweetener')).toBe(false);
    expect(addPersonalWord('novapanel')).toBe(true);
    expect(()=>addPersonalWord('two words')).toThrow();
    expect(loadWritingPreferences().words).toEqual(['sweetener','novapanel']);
    saveWritingPreferences({autoCorrect:true,words:['sweetener','Sweetener','novapanel']});
    expect(loadWritingPreferences().words).toEqual(['sweetener','novapanel']);
    const out: LanguageReply[] = [];
    await handleLanguageRequest({op:'spell',id:66,text:'The novapanal is ready. A sweetener is available.',language:'en-GB',words:loadWritingPreferences().words,personal:loadWritingPreferences().words},r=>out.push(r));
    const match = out.find(r=>'matches' in r);
    if (!match || !('matches' in match)) throw new Error(JSON.stringify(out));
    expect(match.matches.find(f=>f.original==='novapanal')?.suggestions).toContain('novapanel');
    expect(match.matches.find(f=>f.original==='sweetener')).toBeUndefined();
    localStorage.clear();
  });
});
