import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import { packForWord } from '../subjectPacks';
import type { WritingIssue } from '../writingAssist';

const pack = JSON.parse(readFileSync('public/lexicon/packs/building.json', 'utf8')) as { words: string[]; count: number };

async function flagged(text: string, accepted: string[] = []): Promise<string[]> {
  const out: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: { language: 'en-GB', prefs: DEFAULT_ADVANCED, addons: [], accepted, includeSuggestions: true } as never }, (r: LanguageReply) => { if ('issues' in r) out.push(...r.issues); });
  return out.filter((i) => i.kind === 'spelling').map((i) => i.original);
}

describe('Building and electrical word pack', () => {
  const site = 'We fitted dwangs and noggins, overboarded the studwork with plasterboards, and repointed the blockwork. '
    + 'The coving, skirtings and splashbacks are done; downlights and luminaires go in the soffits, with backboxes, '
    + 'pattresses and busbars checked. The unvented cylinder, soakaway, airbricks and kerbline are on the snagging list.';

  it('knows everyday UK site words, so a job sheet is not full of false alarms once the pack is on', async () => {
    expect((await flagged(site)).length).toBeGreaterThan(15); // without the pack
    expect(await flagged(site, pack.words)).toEqual([]);
    expect(pack.count).toBe(pack.words.length);
  });

  it('still catches real slips with the pack on', async () => {
    expect(await flagged('We fitted the plasterbaord and the dwonlights.', pack.words)).toEqual(['plasterbaord', 'dwonlights']);
    expect(await flagged('The contactor sent the invoice.', pack.words)).toEqual(['contactor']); // would hide "contractor"
  });

  it('leaves out words that would hide a likely slip, and brand names', () => {
    for (const w of ['contactor', 'contactors', 'unfused', 'megaflo', 'speedfit']) expect(pack.words, w).not.toContain(w);
  });

  it('offers the pack from the spelling card when it meets one of its words', async () => {
    const load = async (url: string) => JSON.parse(readFileSync(`public${url}`, 'utf8'));
    expect((await packForWord('dwang', [], load))?.id).toBe('building');
  });
});
