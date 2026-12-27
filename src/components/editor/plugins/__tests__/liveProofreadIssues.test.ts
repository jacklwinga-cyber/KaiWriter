import { describe, expect, it } from 'vitest';
import type { WritingIssue } from '../../../../lib/writingAssist';
import { liveIssueAt, liveIssueKey, liveUnderlineIssues } from '../liveProofreadIssues';

const issue = (over: Partial<WritingIssue>): WritingIssue => ({ id: 'x', kind: 'spelling', message: 'Possible spelling error.', context: '', offset: 0, length: 4, original: 'teh', suggestions: ['the'], source: 'local', ...over });

describe('live underline issues', () => {
  it('underlines mistakes only, leaving style tips to the Review panel', () => {
    const out = liveUnderlineIssues([
      issue({ kind: 'style', offset: 0 }), issue({ kind: 'clarity', offset: 2 }),
      issue({ kind: 'grammar', offset: 20, original: 'Their' }), issue({ kind: 'spelling', offset: 5 }), issue({ kind: 'punctuation', offset: 9 }),
    ], new Set());
    expect(out.map((i) => i.kind)).toEqual(['spelling', 'punctuation', 'grammar']);
  });
  it('keeps ignored issues hidden wherever they move to', () => {
    const ignored = new Set([liveIssueKey(issue({ original: 'Teh' }))]);
    expect(liveUnderlineIssues([issue({ offset: 40 })], ignored)).toEqual([]);
  });
  it('finds the issue under the caret, including at either edge of the word', () => {
    const list = [issue({ offset: 10, length: 8 })];
    expect(liveIssueAt(list, 10)).toBe(list[0]);
    expect(liveIssueAt(list, 18)).toBe(list[0]);
    expect(liveIssueAt(list, 19)).toBeNull();
  });
});
