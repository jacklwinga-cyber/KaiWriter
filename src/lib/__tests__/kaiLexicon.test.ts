import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { $createParagraphNode, $createTextNode, $getRoot, createEditor } from 'lexical';
import { commonnessRank, handleLanguageRequest, type LanguageReply } from '../languageService';
import { baseForms, lookUp, matchCase, setThesaurusLoader } from '../thesaurus';
import { withSubjectPack, withoutSubjectPack, isSubjectPackInstalled } from '../subjectPacks';
import { $wordAtSelection, replaceTarget } from '../../components/editor/thesaurus/thesaurusSelection';
import type { ProofContext } from '../offlineProofreading';
import { DEFAULT_ADVANCED, loadDictionaryAddons, parseDictionaryAddon, saveDictionaryAddons } from '../advancedWriting';

const root = path.resolve(__dirname, '../../..');
const publicJson = (rel: string) => JSON.parse(readFileSync(path.join(root, 'public', rel), 'utf8'));
setThesaurusLoader(async (key) => publicJson(`lexicon/thesaurus/${key}.json`));

const ctx = (accepted: string[] = []): ProofContext => ({
  language: 'en-US', prefs: { ...DEFAULT_ADVANCED, grammar: false, punctuation: false, clarity: false } as never,
  addons: [], accepted, includeSuggestions: false,
} as ProofContext);
async function check(text: string, accepted: string[] = []) {
  const replies: LanguageReply[] = [];
  await handleLanguageRequest({ id: 1, op: 'document', text, ctx: ctx(accepted) }, (r) => replies.push(r));
  return replies.flatMap((r) => ('issues' in r ? r.issues : []));
}

describe('KaiLexicon data', () => {
  it('matches the manifest checksums (the committed data is what the build script wrote)', () => {
    const manifest = publicJson('lexicon/manifest.json');
    expect(manifest.format).toBe('kailexicon-manifest');
    for (const [rel, info] of Object.entries(manifest.outputs as Record<string, { sha256: string }>)) {
      const digest = createHash('sha256').update(readFileSync(path.join(root, rel))).digest('hex');
      expect(digest, rel).toBe(info.sha256);
    }
    expect(readFileSync(path.join(root, 'public/licenses/WordNet.txt'), 'utf8')).toContain('Princeton University');
    expect(readFileSync(path.join(root, 'public/licenses/SCOWL.txt'), 'utf8')).toContain('Kevin Atkinson');
  });

  it('publishes a keyboard index whose files match their checksums', () => {
    const index = publicJson('lexicon/keyboard/index.json');
    expect(index.format).toBe('kailexicon-keyboard');
    const files = index.files as Record<string, { sha256: string; bytes: number }>;
    expect(Object.keys(files)).toContain(index.words.path);
    for (const p of index.packs as Array<{ path: string; count: number }>) {
      expect(Object.keys(files)).toContain(p.path);
      expect(publicJson(p.path.slice(1)).words).toHaveLength(p.count);
    }
    for (const [rel, info] of Object.entries(files)) {
      const bytes = readFileSync(path.join(root, 'public', rel));
      expect(createHash('sha256').update(bytes).digest('hex'), rel).toBe(info.sha256);
      expect(bytes.length).toBe(info.bytes);
    }
    expect(readFileSync(path.join(root, 'public/lexicon/keyboard/words-en.txt'), 'utf8').split('\n')[0]).toMatch(/^\d{2}\t\S+ \S+/);
  });
});

describe('frequency-ranked spelling suggestions', () => {
  it('ranks common words before rare ones', async () => {
    const rank = await commonnessRank();
    expect(rank('the')).toBe(35);
    expect(rank('actuation')).toBe(60);
    expect(rank('receive')).toBeDefined();
    expect(rank('zzzzq')).toBeUndefined();
  });

  it('ranks every common word, including UK/US variants, noted senses and irregular forms', async () => {
    // Found by comparing KaiLexicon with the KaiKeys keyboard pack: the ESDB reader dropped lines
    // with variant tags ("A B: story <n> {book}") and bracketed forms ("(was | @: wast)").
    const rank = await commonnessRank();
    for (const word of ['was', 'has', 'story', 'centre', 'center', 'license', 'licence', 'colour', 'color', 'organisation', 'organization']) {
      expect(rank(word), word).toBe(35);
    }
    expect(rank('wast'), 'archaic alternatives after "@:" are not ranked').toBeUndefined();
  });

  it('reads ESDB lines with variant tags, notes, comments and bracketed forms', async () => {
    // @ts-expect-error plain JavaScript build helper
    const { parseScowlLine } = await import('../../../scripts/lexicon/scowl.mjs');
    expect(parseScowlLine('35 [] [12dicts] 85 [ukacd]: be <v>: (was | @: wast), were, been, being, am, (are | @: art), is, are')).toEqual({ level: 35, words: ['be', 'was', 'were', 'been', 'being', 'am', 'are', 'is', 'are'] });
    expect(parseScowlLine('35 [] [12dicts]: B C: centre <v> # fixme: centreing')).toEqual({ level: 35, words: ['centre'] });
    expect(parseScowlLine('35 [] [12dicts]: A B: story <n> {book}')).toEqual({ level: 35, words: ['story'] });
    expect(parseScowlLine('35 [12dicts]: A B C D: license <v>: licensed, licensing, -')).toEqual({ level: 35, words: ['license', 'licensed', 'licensing'] });
    expect(parseScowlLine('not an entry')).toBeNull();
  });

  it('puts the common correction first', async () => {
    const [issue] = await check('We will recieve it tomorrow.');
    expect(issue.original).toBe('recieve');
    expect(issue.suggestions[0]).toBe('receive');
  });
});

describe('offline thesaurus', () => {
  it('finds meanings, similar and opposite words', async () => {
    const entry = await lookUp('happy');
    expect(entry?.word).toBe('happy');
    const all = entry!.senses.flatMap((s) => s.synonyms);
    expect(all).toContain('glad');
    expect(entry!.senses.some((s) => s.antonyms.includes('unhappy'))).toBe(true);
    expect(entry!.senses[0].gloss.length).toBeGreaterThan(5);
  });

  it('looks up the dictionary form of an inflected word', async () => {
    expect(baseForms('running')).toContain('run');
    expect(baseForms('studies')).toContain('study');
    expect((await lookUp('Studies'))?.word).toBe('study');
    expect((await lookUp('cars'))?.senses.some((s) => s.broader.length > 0)).toBe(true);
    expect(await lookUp('qzxv')).toBeNull();
    expect(await lookUp('two words')).toBeNull();
  });

  it('matches capitals when replacing', () => {
    expect(matchCase('Happy', 'glad')).toBe('Glad');
    expect(matchCase('HAPPY', 'glad')).toBe('GLAD');
    expect(matchCase('happy', 'glad')).toBe('glad');
  });

  it('replaces the word at the caret in the document', () => {
    const editor = createEditor({ onError: (e) => { throw e; } });
    let key = '';
    editor.update(() => {
      const text = $createTextNode('We are very happy today.');
      $getRoot().append($createParagraphNode().append(text));
      key = text.getKey();
      text.select(14, 14); // inside "happy"
    }, { discrete: true });
    const target = editor.getEditorState().read($wordAtSelection);
    expect(target).toEqual({ key, start: 12, end: 17, text: 'happy' });
    const next = replaceTarget(editor, target!, 'glad');
    expect(next?.text).toBe('glad');
    expect(editor.getEditorState().read(() => $getRoot().getTextContent())).toBe('We are very glad today.');
    // The word changed since it was picked: nothing is replaced.
    expect(replaceTarget(editor, target!, 'cheerful')).toBeNull();
  });
});

describe('subject word packs', () => {
  it('installs a pack as a dictionary add-on whose words are then accepted', async () => {
    // "certiorari" is now in the built-in rare-word list; "counterplea" is only in the legal pack.
    expect((await check('The defendant filed a counterplea.')).map((i) => i.original)).toContain('counterplea');
    const packs = await withSubjectPack([], 'legal', async (url) => publicJson(url.slice(1)));
    expect(isSubjectPackInstalled(packs, 'legal')).toBe(true);
    expect(packs[0].words).toContain('counterplea');
    expect(await check('The defendant filed a counterplea.', packs[0].words)).toEqual([]);
    expect(withoutSubjectPack(packs, 'legal')).toEqual([]);
  });

  it('keeps British and American spellings checked and never hides a near-typo of a common word', () => {
    for (const id of ['legal', 'medical', 'finance', 'technology', 'academic', 'building', 'nature', 'arts', 'extended']) {
      const words: string[] = publicJson(`lexicon/packs/${id}.json`).words;
      expect(words.length, id).toBeGreaterThan(20);
      for (const w of ['organisation', 'organization', 'realize', 'negociate', 'authorization']) expect(words, id).not.toContain(w);
    }
  });

  it('keeps a large pack (Extended vocabulary) and the person\'s own add-on after saving and reloading', async () => {
    const own = parseDictionaryAddon('Prowire\nKaiHub', 'My words');
    const packs = await withSubjectPack([own], 'extended', async (url) => publicJson(url.slice(1)));
    saveDictionaryAddons(packs);
    const reloaded = loadDictionaryAddons();
    expect(reloaded.map((p) => p.name)).toEqual(['My words', 'Extended vocabulary (about 40,000 less common words) words (KaiLexicon)']);
    expect(reloaded[1].words.length).toBeGreaterThan(30000);
    expect(reloaded[1].words).toContain('wetsuit');
    // A person's own add-on keeps the ordinary limit.
    expect(() => parseDictionaryAddon(Array.from({ length: 10001 }, (_, i) => `w${'a'.repeat(i % 20)}x${i}`).join('\n'))).toThrow('10,000');
  });

  it('refuses a damaged pack', async () => {
    await expect(withSubjectPack([], 'legal', async () => ({ format: 'kaiwriter-subject-pack', words: ['<script>'] }))).rejects.toThrow('not valid');
  });
});
