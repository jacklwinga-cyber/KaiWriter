// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../offlineSpelling', () => ({ offlineSpelling: async () => [] }));
import { advancedGrammarIssues } from '../advancedGrammar';
import { analyzeWriting } from '../writingAssist';
import { countText } from '../wordCount';

describe('offline proofing', () => {
  beforeEach(() => localStorage.clear());

  it('adds the fuller English rules without double-flagging the same words', () => {
    const text = 'It took a hour to arrive. We could of left earlier.';
    const issues = advancedGrammarIssues(text, 'en-GB');
    expect(issues.find((i) => i.original === 'a')?.suggestions[0]).toBe('an');
    const modal = issues.filter((i) => text.slice(i.offset, i.offset + i.length).includes('of'));
    expect(modal).toHaveLength(1);
    for (const i of issues) expect(text.slice(i.offset, i.offset + i.length)).toBe(i.original);
  });

  it('leaves other languages to their own checks', () => {
    expect(advancedGrammarIssues('Il a mangé a hour.', 'fr-FR').some((i) => i.original === 'a')).toBe(false);
  });

  it('flags punctuation too', () => {
    const text = 'Hello ,world. It took a hour.';
    const all = advancedGrammarIssues(text, 'en-US');
    expect(all.some((i) => i.kind === 'punctuation')).toBe(true);
  });

  it('runs the rules in the offline Spelling & Grammar check', async () => {
    const issues = await analyzeWriting('It took a hour to get there.', { languageCode: 'en-GB' });
    expect(issues.some((i) => i.original === 'a' && i.suggestions[0] === 'an')).toBe(true);
  });

  it('counts words, characters and readability as Word does', () => {
    const c = countText('The cat sat on the mat.\nIt was happy.');
    expect(c.readability.words).toBe(9);
    expect(c.readability.paragraphs).toBe(2);
    expect(c.charactersNoSpaces).toBe(29);
    expect(c.characters).toBe(36);
  });
});
