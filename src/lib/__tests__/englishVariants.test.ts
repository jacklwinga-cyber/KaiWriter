import { describe, it, expect } from 'vitest';
import { englishVariantFor, findVariantSpellings } from '../englishVariants';

describe('englishVariants', () => {
  it('flags US spellings in UK English, keeping capitalisation', () => {
    const text = 'Our favorite Color is gray; the CENTER traveled far.';
    expect(findVariantSpellings(text, 'en-GB').map((m) => [m.original, m.replacement])).toEqual([
      ['favorite', 'favourite'],
      ['Color', 'Colour'],
      ['gray', 'grey'],
      ['CENTER', 'CENTRE'],
      ['traveled', 'travelled'],
    ]);
  });

  it('flags UK spellings in US English', () => {
    expect(findVariantSpellings('The theatre programme was colourful.', 'en-US').map((m) => m.replacement)).toEqual([
      'theater',
      'program', // in US English "programme" is only ever the UK spelling (Phase 6.5)
      'colorful',
    ]);
    // ...but a name keeps its own spelling.
    expect(findVariantSpellings('She works for the World Food Programme.', 'en-US')).toEqual([]);
  });

  it('gives positions that match the text', () => {
    const text = 'A neighbour’s behaviour.';
    for (const m of findVariantSpellings(text, 'en-US')) {
      expect(text.slice(m.offset, m.offset + m.length)).toBe(m.original);
    }
  });

  it('ignores -ize/-ise and words inside other words', () => {
    expect(findVariantSpellings('We organize the colorimeter.', 'en-GB')).toEqual([]);
  });

  it('maps proofing locales to a variety', () => {
    expect(englishVariantFor('en-GB')).toBe('en-GB');
    expect(englishVariantFor('en-AU')).toBe('en-GB');
    expect(englishVariantFor('en-US')).toBe('en-US');
    expect(englishVariantFor('en-CA')).toBeNull();
    expect(englishVariantFor('fr')).toBeNull();
  });
});
