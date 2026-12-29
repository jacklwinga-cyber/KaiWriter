/**
 * The document checker blanks out links and code so grammar rules leave them alone, but the
 * checks for mistyped addresses must still see them, and a link must not hide a mistake elsewhere
 * in its sentence.
 */
import { describe, expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { ProofContext } from '../offlineProofreading';
import type { WritingIssue } from '../writingAssist';

const ctx: ProofContext = { language: 'en-GB', prefs: DEFAULT_ADVANCED, addons: [], accepted: [], includeSuggestions: true };
async function check(text: string): Promise<WritingIssue[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out;
}

describe('addresses in a document', () => {
  it('flags a mistyped web or e-mail address in the text', async () => {
    const found = await check('Visit http//:www.jlinteriorsandelectrical.co.uk or e-mail info@gmial.com for a quote.');
    expect(found.map((i) => i.rule)).toEqual(expect.arrayContaining(['web-address', 'email-address']));
  });
  it('still checks the rest of a sentence that holds a link', async () => {
    const found = await check('This is due to my mothers father (see https://www.example.com/health/hair-loss.htm).');
    expect(found.some((i) => i.original === 'mothers')).toBe(true);
    expect(found.some((i) => i.offset > 33 && i.rule !== 'web-address')).toBe(false); // nothing inside the link
  });
});
