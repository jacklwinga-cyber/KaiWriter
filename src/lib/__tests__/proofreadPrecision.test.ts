/**
 * Phase 4 precision work: names, foreign particles, set phrases and rarer real words are not
 * flagged as spelling errors, while real slips (including slips in names) still are.
 */
import { describe, expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';

async function check(text: string, language = 'en-GB'): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language, prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: false } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out.filter((i) => ['spelling', 'grammar', 'punctuation'].includes(i.kind));
}
const flagged = async (text: string, language?: string) => (await check(text, language)).map((i) => i.original);

describe('spelling: names are left alone', () => {
  it('does not flag unknown names mid-sentence', async () => {
    expect(await flagged('The Qing dynasty fell in 1911, and the Achaemenid empire long before.')).toEqual([]);
    // Known limit: a name one letter from a word the dictionary knows is still queried once.
    expect(await flagged('We met Adnan at the depot.')).toEqual(['Adnan']);
  });
  it('does not flag names written with accents', async () => {
    expect(await flagged('The paintings by Gaudí and the work of Sánchez were shown near the Rhône.')).toEqual([]);
  });
  it('does not flag names inside longer names or repeated across the document', async () => {
    expect(await flagged('She listened to Sigur Rós all evening.')).toEqual([]);
    // Once, "Kesha" is one letter from the name "Keisha" and is queried; used again, it is taken as meant.
    expect(await flagged('Kesha sang first.')).toEqual(['Kesha']);
    expect(await flagged('Kesha sang first. Then Kesha sang again.')).toEqual([]);
    expect(await flagged('Winstone was born in 1960. Later, Winstone moved to London.')).toEqual([]);
  });
  it('does not flag name particles, set phrases or compound forms', async () => {
    expect(await flagged('Ponce de León sailed west, as Smith et al. describe.')).toEqual([]);
    expect(await flagged('Income per capita rose, and most people wanted airport wi-fi.')).toEqual([]);
    expect(await flagged('The Indo-European languages spread widely.')).toEqual([]);
  });
});

describe('spelling: a capitalised word mid-sentence is taken as a name', () => {
  it('leaves names alone that are one letter from an everyday word', async () => {
    // "Fallen", "Sire", "Redid", "Umber": everyday words with a capital, not names the dictionary knows.
    expect(await flagged('We booked the job with Fallon on Monday.')).toEqual([]);
    expect(await flagged('Ask Siri to set a reminder.')).toEqual([]);
    expect(await flagged('The post went viral on Reddit and Uber replied.')).toEqual([]);
    expect(await flagged('Lloyd and Aaron fitted the kitchen.')).toEqual([]);
  });
  it('still catches capitalised slips with strong evidence', async () => {
    expect(await flagged('Friendly Sstaff at the depot.')).toEqual(['Sstaff']); // first letter typed twice
    expect(await flagged('My aunt and Unlce came round.')).toEqual(['Unlce']); // two letters swapped
    expect(await flagged('The invoice is due in Febuary.')).toEqual(['Febuary']); // a name the dictionary knows
    expect(await flagged('Fallen leaves blocked the gutter.')).toEqual([]); // a correct word is never touched
  });
});

describe('spelling: real slips are still caught', () => {
  it('flags slips in well-known names and in capitalised words', async () => {
    expect(await flagged('The invoice is due in Febuary.')).toEqual(['Febuary']);
    expect(await flagged('He moved to Hoston last year.')).toEqual(['Hoston']);
    expect(await flagged('She speaks fluent Portugese.')).toEqual(['Portugese']);
    expect(await flagged('Becuase of the rain we stopped.')).toEqual(['Becuase']);
    expect(await flagged('Recieved with thanks.')).toEqual(['Recieved']);
  });
  it('still flags lower-case slips', async () => {
    expect(await flagged('Please recieve the parcel.')).toEqual(['recieve']);
  });
});

describe('spelling: rarer real words', () => {
  it('accepts real words the main dictionary leaves out', async () => {
    expect(await flagged('Subduction zones and volcanology were covered, with photos of menhirs.')).toEqual([]);
  });
  it('still flags rare words that are usually slips of common ones', async () => {
    expect(await flagged('I am not sure wether we can come.', 'en-GB')).toContain('wether');
    expect(await flagged('Put the date in the calender.', 'en-GB')).toContain('calender');
  });
});

describe('grammar: fewer false alarms on correct writing', () => {
  it('reads "the fall of" as a noun, but still corrects the phrasal verb', async () => {
    expect(await flagged('After the fall of the Qing dynasty, the region changed.')).toEqual([]);
    expect(await flagged('Please turn of the lights.')).toEqual(['of']);
  });
  it('uses "an" before letters said with a vowel sound', async () => {
    expect(await flagged('An F1 ticket is expensive. He obtained an M.A. in 1882.')).toEqual([]);
    expect(await flagged('It was a F1 race.')).toEqual(['a']);
  });
  it('leaves titles and good doublings alone, but still flags a repeated word', async () => {
    expect(await flagged('The song Really Really Love You was released in August.')).toEqual([]);
    expect(await flagged('We had had the keys for a week. He said that that was all.')).toEqual([]);
    expect(await flagged('We went to the the shop.')).toContain('the the');
    expect(await flagged('They was late.')).toEqual(['was']);
  });
});
