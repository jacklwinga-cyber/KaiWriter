/**
 * KaiLexicon 3.0 packs: what switching each one on does. A pack stops real words being flagged,
 * but every word it adds could also be a typo of something else, so this measures both:
 * spelling false alarms on edited news text, and real typos in web writing that go unnoticed.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import type { WritingIssue } from '../writingAssist';

const DATA = 'packages/kaiproofread/bench/data';
const load = <T,>(f: string): T => JSON.parse(readFileSync(f, 'utf8')) as T;
const pud = load<{ sentences: { text: string }[] }>(`${DATA}/pud.json`).sentences.map((s) => s.text);
const ewt = load<{ sentences: { text: string; errors: { original: string }[] }[] }>(`${DATA}/ewt.json`).sentences;
const pack = (id: string) => load<{ format: string; version: number; count: number; words: string[] }>(`public/lexicon/packs/${id}.json`);
const PACKS = ['legal', 'medical', 'finance', 'technology', 'academic', 'building', 'nature', 'arts', 'extended'];

async function spelling(texts: string[], accepted: string[]): Promise<WritingIssue[][]> {
  const starts: number[] = []; let at = 0;
  for (const t of texts) { starts.push(at); at += t.length + 1; }
  const all: WritingIssue[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text: texts.join('\n'), ctx: { language: 'en-US', prefs: DEFAULT_ADVANCED, addons: [], accepted, includeSuggestions: false } }, (r: LanguageReply) => { if ('issues' in r) all.push(...r.issues); });
  return texts.map((t, i) => all.filter((x) => x.kind === 'spelling' && x.offset >= starts[i] && x.offset < starts[i] + t.length).map((x) => ({ ...x, offset: x.offset - starts[i] })));
}

async function measure(accepted: string[]) {
  const news = (await spelling(pud, accepted)).flat().length;
  const web = await spelling(ewt.map((s) => s.text), accepted);
  let typos = 0, found = 0;
  ewt.forEach((s, k) => s.errors.forEach((e) => {
    typos += 1;
    const i = s.text.indexOf(e.original);
    if (web[k].some((x) => x.offset < i + e.original.length && i < x.offset + x.length)) found += 1;
  }));
  return { news, found, typos };
}

describe('KaiLexicon pack impact', () => {
  it('every pack is well formed and none hides a typo of a common word', () => {
    for (const id of PACKS) {
      const p = pack(id);
      expect(p.format).toBe('kaiwriter-subject-pack');
      expect(p.version).toBe(2);
      expect(p.count).toBe(p.words.length);
      expect(p.words.every((w) => /^[A-Za-z][A-Za-z-]{1,39}$/.test(w))).toBe(true);
    }
    // Typos of common words must never become "known".
    const extended = new Set(pack('extended').words);
    for (const typo of ['recieve', 'teh', 'wich', 'becuase', 'definately', 'seperate', 'occured', 'untill', 'adress', 'goverment']) expect(extended.has(typo)).toBe(false);
  });

  it('measures false alarms saved and typos hidden for each pack', async () => {
    const base = await measure([]);
    const rows: string[] = [];
    for (const id of PACKS) {
      const m = await measure(pack(id).words);
      rows.push(`${id}: news spelling flags ${base.news} → ${m.news}; web typos found ${base.found} → ${m.found} of ${base.typos}`);
      // Subject packs must hide no typo at all; the extended pack (off by default) at most 1% of them.
      if (id === 'extended') expect(base.found - m.found).toBeLessThanOrEqual(Math.ceil(base.typos * 0.01));
      else expect(m.found).toBe(base.found);
      expect(m.news).toBeLessThanOrEqual(base.news);
    }
    console.log(rows.join('\n'));
  }, 600_000);
});
