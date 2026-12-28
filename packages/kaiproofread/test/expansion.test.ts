import { describe, expect, it } from 'vitest';
import { createThesaurus, proofread, splitIntoChunks, spellingFindings, vocabularyFindings } from '../src/index';

describe('KaiProofread precision expansion', () => {
  it('corrects context-specific business and everyday writing', () => {
    const cases = [
      ['I received there payment yesterday.', 'there', 'their'],
      ['The customer excepted the quotation.', 'excepted', 'accepted'],
      ['Please advice on the next steps.', 'advice', 'advise'],
      ['I will pour over the accounts.', 'pour', 'pore'],
      ['Please switch of the lights.', 'of', 'off'],
    ];
    for (const [text, original, replacement] of cases) {
      const finding = proofread(text).findings.find(f => f.original === original && f.suggestions.includes(replacement));
      expect(finding, text).toBeDefined();
      expect(text.slice(finding!.offset, finding!.offset + finding!.length)).toBe(original);
    }
  });
  it('does not confuse noun phrases or literal pouring with phrasal verbs', () => {
    for (const text of ['At the turn of the century.', 'The fall of the empire.', 'A log of the error.',
      'Back of the house.', 'Pour over the ice.', 'The customer accepted the quotation.', 'I received their payment.',
      'Please advise on the next steps.', 'This is advice on the next steps.']) {
      expect(vocabularyFindings(text), text).toEqual([]);
    }
  });
  it('keeps UTF-16 offsets correct after Unicode case expansion', () => {
    const text = 'İstanbul: For all intensive purposes this works.';
    const finding = vocabularyFindings(text).find(f => f.rule === 'misheard-phrase')!;
    expect(finding.original).toBe('For all intensive purposes');
    expect(text.slice(finding.offset, finding.offset + finding.length)).toBe(finding.original);
  });
  it('does not suggest edits inside URL, email, inline or fenced code spans', () => {
    const protectedText = 'https://example.com/color/we-could-of user.color@example.com `we could of left`\n```ts\nconst color = "the the";\n```';
    const text = protectedText + '\nWe could of left.';
    const result = proofread(text);
    expect(result.findings.some(f => f.offset < protectedText.length)).toBe(false);
    expect(result.findings.some(f => f.original === 'of' && f.suggestions.includes('have'))).toBe(true);
  });
  it('honours accepted words everywhere in SDK spelling and a zero limit', () => {
    expect(proofread('The color is blue.', { accepted: ['color'] }).findings.some(f => f.kind === 'spelling')).toBe(false);
    expect(spellingFindings('recieve', { correct: () => false, suggest: () => ['receive'] }, { limit: 0 })).toEqual([]);
  });
  it('never loses text or splits a surrogate at forced chunk boundaries', () => {
    const text = 'a'.repeat(199) + '😀' + 'b'.repeat(500);
    const chunks = splitIntoChunks(text, 200);
    expect(chunks.map(c => c.text).join('')).toBe(text);
    expect(chunks[0].text.endsWith('😀')).toBe(true);
    expect(splitIntoChunks(text, NaN).map(c => c.text).join('')).toBe(text);
  });
});

describe('shared offline thesaurus', () => {
  it('finds exact singular entries before inflection and caches shards', async () => {
    let calls = 0;
    const lookup = createThesaurus(async () => {
      calls += 1;
      return { sweetener: [['n', 'Makes something sweet.', ['sweetening agent']]] };
    });
    expect((await lookup.lookUp('sweetener'))?.word).toBe('sweetener');
    expect((await lookup.lookUp('sweeteners'))?.word).toBe('sweetener');
    expect(calls).toBe(1);
  });
  it('isolates caches and retries failed loads', async () => {
    let calls = 0;
    const first = createThesaurus(async () => {
      if (++calls === 1) throw new Error('Unavailable');
      return { happy: [['a', 'Feeling pleasure.', ['glad']]] };
    });
    const second = createThesaurus(async () => ({}));
    await expect(first.lookUp('happy')).rejects.toThrow('Unavailable');
    expect((await first.lookUp('happy'))?.senses[0].synonyms).toEqual(['glad']);
    expect(await second.lookUp('happy')).toBeNull();
  });
});
