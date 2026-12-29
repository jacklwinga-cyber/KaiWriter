import { describe, expect, it } from 'vitest';
import { findVariantSpellings } from '../src/englishVariants';

const fixes = (text: string, variant: 'en-GB' | 'en-US' = 'en-GB') => findVariantSpellings(text, variant).map((m) => `${m.original}→${m.replacement}`);

describe('British usage that depends on meaning (Phase 6.5)', () => {
  const MISTAKES: Array<[string, string]> = [
    ['Please bring your driving license.', 'license→licence'],
    ['The premises license runs out in May.', 'license→licence'],
    ['We will licence the software to them.', 'licence→license'],
    ['It is good practise to isolate the circuit.', 'practise→practice'],
    ['In practise the boiler rarely fails.', 'practise→practice'],
    ['You must practice the drill regularly.', 'practice→practise'],
    ['She practices law in Leeds.', 'practices→practises'],
    ['He is a practiced electrician.', 'practiced→practised'],
    ['The room is 4 meters wide.', 'meters→metres'],
    ['About 25 square meters of floor.', 'meters→metres'],
    ['The maintenance program starts in June.', 'program→programme'],
    ['A TV program about boilers.', 'program→programme'],
  ];
  for (const [text, fix] of MISTAKES) it(`corrects: ${text}`, () => expect(fixes(text)).toContain(fix));

  const CORRECT = [
    'Please bring your driving licence.', 'We will license the software to them.', 'The premises are licensed.',
    'It is good practice to isolate the circuit.', 'You must practise the drill regularly.', 'She practises law in Leeds.',
    'He is a practised electrician.', 'The room is 4 metres wide.', 'The maintenance programme starts in June.',
  ];
  for (const text of CORRECT) it(`leaves correct British alone: ${text}`, () => expect(fixes(text)).toEqual([]));

  // Either reading is possible, or the word is right as it stands: say nothing.
  const ABSTAIN = [
    'Read the gas meter on Friday.', 'The electricity meter is in the hall.', 'A computer program crashed.',
    'Install the program first.', 'I went to practice after work.', 'Letters went to licence holders.',
    'We organized the job.', 'The organization paid on time.', 'Licensing takes six weeks.',
    'The license plate was dirty.',
  ];
  for (const text of ABSTAIN) it(`abstains: ${text}`, () => expect(fixes(text)).toEqual([]));

  it('keeps the writer’s capital letter', () => {
    expect(fixes('Practise makes perfect? In Practise, no.')).toEqual(['Practise→Practice']);
  });

  it('in US English, the UK forms become the US forms whatever they mean, and US forms are left alone', () => {
    expect(fixes('Bring your licence. We practise daily. A 4 metre beam. The programme.', 'en-US')).toEqual(['licence→license', 'practise→practice', 'metre→meter', 'programme→program']);
    expect(fixes('Bring your license. We practice daily. A 4 meter beam. The program.', 'en-US')).toEqual([]);
  });

  it('never touches -ize spellings in UK English (both are correct)', () => {
    expect(fixes('We organized and organised the realization.')).toEqual([]);
  });
});
