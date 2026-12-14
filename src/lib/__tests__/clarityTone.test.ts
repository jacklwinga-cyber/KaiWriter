import { describe, expect, it } from 'vitest';
import { clarityFindings, toneFindings, toneProfile } from '../clarityTone';

const find = <T extends { original: string }>(fs: T[], original: string) => fs.find((f) => f.original === original);

describe('clarity', () => {
  const text = 'In order to finish, we made a decision due to the fact that the end result was very important. The report was written by the team. The office is located in Leeds. This is not uncommon. We are in the process of updating it. I don\'t have nothing to add.';
  const fs = clarityFindings(text);
  it('suggests shorter and stronger wording, keeping capitals', () => {
    expect(find(fs, 'In order to')?.suggestions).toEqual(['To']);
    expect(find(fs, 'due to the fact that')?.suggestions).toEqual(['because']);
    expect(find(fs, 'end result')?.suggestions).toEqual(['result']);
    expect(find(fs, 'very important')?.suggestions).toEqual(['essential', 'crucial']);
    expect(find(fs, 'made a decision')?.suggestions).toEqual(['decided']);
    expect(find(fs, 'not uncommon')?.suggestions).toEqual(['common']);
    expect(find(fs, "don't have nothing")?.suggestions).toEqual(["don't have anything"]);
  });
  it('removes a phrase without leaving a double space', () => {
    const f = find(fs, 'in the process of ');
    expect(f?.suggestions).toEqual(['']);
    expect(text.slice(f!.offset, f!.offset + f!.length)).toBe(f!.original);
  });
  it('flags real passives, not "is located"', () => {
    expect(fs.some((f) => f.original === 'was written by the team' && /team written/.test(f.message))).toBe(true);
    expect(fs.some((f) => /located/.test(f.original))).toBe(false);
  });
  it('flags long sentences and "There is … that" openings', () => {
    const long = Array.from({ length: 34 }, (_, i) => `w${i}`).join(' ') + '.';
    expect(clarityFindings(long).some((f) => /Long sentence \(34 words\)/.test(f.message))).toBe(true);
    expect(clarityFindings('There are many people who agree.').some((f) => /There is … that/.test(f.message))).toBe(true);
  });
  it('uses US spelling for US documents', () => {
    expect(find(clarityFindings('We conducted an analysis of the data.', { language: 'en-US' }), 'conducted an analysis of')?.suggestions).toEqual(['analyzed']);
    expect(find(clarityFindings('We conducted an analysis of the data.'), 'conducted an analysis of')?.suggestions).toEqual(['analysed']);
  });
});

describe('tone', () => {
  const text = "I think we should go. Hey guys, I'm gonna send the stuff ASAP! I just wanted to check. It's kind of late. You must reply. Per my last email, you failed to send it. This kind of issue happens. PLEASE READ THIS NOW. The NASA API is up.";
  it('formal: contractions, slang and exclamation marks; abbreviations stay lower case', () => {
    const fs = toneFindings(text, 'formal');
    expect(find(fs, "I'm")?.suggestions).toEqual(['I am']);
    expect(find(fs, 'gonna')?.suggestions).toEqual(['going to']);
    expect(find(fs, 'ASAP')?.suggestions).toEqual(['as soon as possible']);
    expect(find(fs, '!')?.suggestions).toEqual(['.']);
    expect(find(fs, 'You must')).toBeUndefined();
  });
  it('confident: hedges removed with the sentence still capitalised', () => {
    const fs = toneFindings(text, 'confident');
    expect(find(fs, 'I think we')?.suggestions).toEqual(['We']);
    expect(find(fs, 'I just wanted to')?.suggestions).toEqual(['I want to']);
    expect(find(fs, "It's kind of ")?.suggestions).toEqual(["It's "]);
    expect(fs.some((f) => f.original.includes('kind of issue'))).toBe(false);
  });
  it('friendly and diplomatic: demanding and blaming wording', () => {
    expect(find(toneFindings(text, 'friendly'), 'You must')?.suggestions).toEqual(['Please', 'You will need to']);
    expect(find(toneFindings(text, 'friendly'), 'you failed to')).toBeUndefined();
    expect(find(toneFindings(text, 'diplomatic'), 'you failed to')?.suggestions[0]).toBe('it seems you did not');
  });
  it('flags shouting with any goal, but not a run of acronyms', () => {
    const fs = toneFindings(text, 'neutral');
    expect(fs.map((f) => f.original)).toEqual(['PLEASE READ THIS NOW']);
    expect(fs[0].suggestions).toEqual(['Please read this now']);
  });
  it('summarises how the text sounds', () => {
    expect(toneProfile(text, 'formal')).toMatchObject({ formality: 'Informal', confidence: 'Tentative', advice: expect.stringContaining('less formal') });
    const formal = toneProfile('We are pleased to confirm that the contract has been approved. The delivery schedule remains unchanged, and the invoice will follow within ten working days.', 'formal');
    expect(formal).toMatchObject({ formality: 'Formal', confidence: 'Confident', sentiment: 'Positive' });
    expect(formal?.advice).toBeUndefined();
    expect(toneProfile('Too short.')).toBeNull();
  });
});
