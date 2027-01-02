import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { lookUpWithContext, setThesaurusLoader } from '../thesaurus';
import { partOfSpeechFromContext } from '../../../packages/kaiproofread/src/semanticLexicon';

const cue = (text: string, word: string) => partOfSpeechFromContext(text, text.indexOf(word))?.pos ?? null;

describe('noun or verb from the word before (Phase 7.2)', () => {
  it('reads the usual signs', () => {
    expect(cue('Please send the estimate today.', 'estimate')).toBe('n');
    expect(cue('We estimate three days.', 'estimate')).toBe('v');
    expect(cue('They will report back.', 'report')).toBe('v');
    expect(cue('A quick check found it.', 'check')).toBe('n');
    expect(cue("The customer's quote was lower.", 'quote')).toBe('n');
    expect(cue('Do not drill near the cable.', 'drill')).toBe('v');
  });
  it('says nothing when the words before do not settle it', () => {
    expect(cue('Copper pipes contract as they cool.', 'contract')).toBeNull();
    expect(cue('Report: two faults found.', 'Report')).toBeNull(); // sentence start
    expect(cue('Two faults, report them.', 'report')).toBeNull(); // after a comma
    expect(cue('Joists quickly check out.', 'check')).toBeNull();
  });
});

describe('the thesaurus shows the meaning that fits first', () => {
  beforeAll(() => setThesaurusLoader(async (k) => JSON.parse(readFileSync(`public/lexicon/thesaurus/${k}.json`, 'utf8'))));
  const first = async (text: string, word: string) => (await lookUpWithContext(word, text, text.indexOf(word)));

  const CASES: Array<[string, string, 'n' | 'v']> = [
    ['Please report any faults to the office.', 'report', 'v'],
    ['The report is attached.', 'report', 'n'],
    ['We will bill you at the end of the month.', 'bill', 'v'],
    ['The bill came to four hundred pounds.', 'bill', 'n'],
    ['I need to book a van for Tuesday.', 'book', 'v'],
    ['You must test every socket.', 'test', 'v'],
    ['We estimate the job will take three days.', 'estimate', 'v'],
    ['The council will permit the extension.', 'permit', 'v'],
  ];
  for (const [text, word, pos] of CASES) {
    it(`${pos === 'v' ? 'verb' : 'noun'}: ${text}`, async () => {
      const result = await first(text, word);
      expect(result.entry?.senses[0].pos).toBe(pos);
      expect(result.entry?.senses.some((s) => s.pos !== pos)).toBe(true); // the other meanings are still there
    });
  }

  it('says why, and keeps the usual order when there is no sign', async () => {
    expect((await first('We will bill you.', 'bill')).usedAs).toEqual({ pos: 'v', cue: 'will' });
    const plain = await first('Copper pipes contract as they cool.', 'contract');
    expect(plain.usedAs).toBeUndefined();
    expect(plain.entry?.senses[0].pos).toBe('v'); // two domain cues support the physical contraction sense
    expect(plain.contextMatch).toBe(true);
    const ambiguous = await first('Copper pipes contract.', 'contract');
    expect(ambiguous.contextMatch).toBe(false);
    expect(ambiguous.entry?.senses[0].pos).toBe('n');
  });

  it('ships verb senses for words with many noun senses', async () => {
    const shard = JSON.parse(readFileSync('public/lexicon/thesaurus/r.json', 'utf8'));
    expect(shard.report.some((s: unknown[]) => s[0] === 'v')).toBe(true);
  });
});
