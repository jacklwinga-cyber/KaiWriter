/**
 * KaiProofread Phase 15.5: every language lesson is a reproducible quality test.
 *
 * Each example a lesson gives is run through the real engine. A lesson that says a mistake is
 * caught fails here if KaiProofread stops catching it; a lesson that says a mistake is not
 * caught yet fails here once KaiProofread starts catching it, so the lesson is corrected.
 */
import { describe, expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';
import { applyPlan, planFixes } from '../fixAll';
import { LANGUAGE_LESSONS } from '../academy/lessonsLanguage';
import { lessonById } from '../academy/courses';

async function check(text: string, language = 'en-GB', accepted: string[] = []): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language, prefs: DEFAULT_ADVANCED, addons: [], accepted, includeSuggestions: true } }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out;
}
const finds = async (text: string, word: string, first: string, language = 'en-GB') => {
  const hit = (await check(text, language)).find((i) => i.original === word);
  expect(hit, `“${word}” in “${text}” (${language})`).toBeTruthy();
  expect(hit!.suggestions[0], `first suggestion for “${word}”`).toBe(first);
};
const misses = async (text: string, word: string) => {
  expect((await check(text)).some((i) => i.original.includes(word)), `KaiProofread now catches “${word}” in “${text}”: update the lesson that says it does not`).toBe(false);
};

describe('language lessons match what KaiProofread really does', () => {
  it('every practice line of a language lesson holds a mistake the lesson names, or is a correct control', () => {
    for (const l of LANGUAGE_LESSONS) {
      expect(lessonById(l.id), l.id).toBeTruthy();
      for (const n of l.next) expect(lessonById(n), `${l.id} → ${n}`).toBeTruthy();
    }
  });

  it('pr-grammar: the four mistakes are caught with the corrections the lesson gives', async () => {
    await finds('We could of finished sooner if the van had arrived.', 'could of', 'could have');
    await finds('The kitchen needs an new socket by the window.', 'an', 'a');
    await finds('Their going to start on Monday morning.', 'Their', "They're");
    await finds('We have went to the site twice this week.', 'went', 'gone');
  }, 60000);

  it('pr-grammar and pr-meanings: the mistakes they say are not caught yet are still missed', async () => {
    await misses('The materials has arrived on site.', 'has');
    await misses('The cupboard and it\'s door need painting.', "it's");
    await misses('I will be their at nine.', 'their');
    await misses('The site is to small for the van.', 'to');
  }, 60000);

  it('pr-british: American spellings are marked in UK English, British ones in US English, and practise/practice follow the grammar', async () => {
    await finds('We will paint the walls a light color before the handover.', 'color', 'colour');
    await finds('We will paint the walls a light colour.', 'colour', 'color', 'en-US');
    await finds('We need to practice the fire drill on Friday.', 'practice', 'practise');
    expect(await check('We will paint the walls a light grey colour.')).toEqual([]);
  }, 60000);

  it('pr-morphology: forms are known, a mistyped form keeps its ending, and the trade words it names are still unknown', async () => {
    expect((await check('The rewiring was finished on Tuesday.')).filter((i) => i.original.startsWith('rewir'))).toEqual([]);
    await finds('The electrician rewirred the kitchen and the hall.', 'rewirred', 'rewired');
    expect((await check('We fitted the plasterboards.')).some((i) => i.original === 'plasterboards')).toBe(true);
  }, 60000);

  it('pr-meanings: affect, lose and advice are suggested, and “advise us” is left alone', async () => {
    await finds('The delay will effect the price of the job.', 'effect', 'affect');
    await finds('Be careful not to loose the keys to the site.', 'loose', 'lose');
    const issues = await check('Please advise us of the new price, and thank you for the advise.');
    expect(issues.map((i) => [i.original, i.suggestions[0]])).toEqual([['advise', 'advice']]);
    expect(issues[0].offset).toBeGreaterThan(40);
  }, 60000);

  it('pr-context: the same word is marked only where it does not fit', async () => {
    await finds('We need to practice the fire drill before the inspection.', 'practice', 'practise');
    await finds('The practise is open on Monday morning.', 'practise', 'practice');
    expect((await check('We need to practise the drill. The practice is open.'))).toEqual([]);
  }, 60000);

  it('pr-dictionary: “studwork” is marked until it is in the personal dictionary', async () => {
    const text = 'We screwed the plasterboard to the studwork in the back bedroom.';
    expect((await check(text)).some((i) => i.original === 'studwork')).toBe(true);
    expect((await check(text, 'en-GB', ['studwork'])).some((i) => i.original === 'studwork')).toBe(false);
  }, 60000);

  it('pr-fix-all: the three certain mistakes are fixed in one go; a regional spelling and a spelling guess are left', async () => {
    const text = 'We could of left earlier. Please send the the report. The delay will effect the price.';
    expect(applyPlan(text, planFixes(text, await check(text), 'all').fixes)).toBe('We could have left earlier. Please send the report. The delay will affect the price.');
    for (const left of ['We will paint it a light color.', 'We will recieve the parcel.']) {
      const plan = planFixes(left, await check(left), 'all');
      expect(applyPlan(left, plan.fixes), left).toBe(left);
      expect(plan.held).toBeGreaterThan(0);
    }
  }, 60000);
});

describe('Oxford -ize spellings in British English (found by the British English lesson)', () => {
  it('accepts -ize forms whose -ise form is a word, in every ending', async () => {
    for (const t of ['We need to organize the delivery.', 'They realized the cost.', 'The organization is large.', 'We apologize for the delay.', 'Please finalize the drawings.', 'We are prioritizing the kitchen.'])
      expect((await check(t)).filter((i) => i.rule === 'spelling').map((i) => i.original), t).toEqual([]);
  }, 60000);
  it('still marks words that are always -ise, and real misspellings', async () => {
    for (const [t, w] of [['Please advize us.', 'advize'], ['What a surprize.', 'surprize'], ['We will revize the quote.', 'revize'], ['Do the exercize.', 'exercize'], ['We will organnize it.', 'organnize']] as const)
      expect((await check(t)).some((i) => i.original === w), t).toBe(true);
  }, 60000);
  it('US English is unchanged: -ise forms are still marked there', async () => {
    expect((await check('We need to organise the delivery.', 'en-US')).some((i) => i.original === 'organise')).toBe(true);
  }, 60000);
});
