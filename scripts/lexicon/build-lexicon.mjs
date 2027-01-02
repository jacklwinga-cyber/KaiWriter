#!/usr/bin/env node
/**
 * KaiLexicon build: turns two permissively licensed sources into the compact data KaiWriter
 * ships for offline writing help.
 *
 *   SCOWL / ESDB  (Kevin Atkinson, MIT-like)   → how common each word is (spelling suggestion order)
 *   WordNet 3.1   (Princeton, WordNet licence) → the offline thesaurus and the subject word packs
 *
 * Usage:
 *   node scripts/lexicon/build-lexicon.mjs --scowl <scowl-pre.txt> --wordnet <wordnet dict dir> --extended <wl70.txt>
 *
 * Get the sources:
 *   git clone https://github.com/en-wl/wordlist  (the file is wordlist/data/scowl-pre.txt; run its
 *     `make` first if the file is missing)
 *   npm pack wordnet-db@3.1.14 && tar xzf wordnet-db-3.1.14.tgz  (the dict dir is package/dict)
 *   the extended word list: in wordlist/, after `make`, run
 *     ./scowl --db scowl.db word-list 70 A,B,Z 2 > wl70.txt
 *   (SCOWL size 70; American and both British spellings; no Australian list, which has its own notice)
 *
 * Writes (all committed, so the app build needs neither source):
 *   src/vendor/lexicon/rank-en.txt        word commonness, one line per SCOWL level
 *   public/lexicon/thesaurus/<a-z|0>.json thesaurus shards, loaded only when the thesaurus opens
 *   public/lexicon/packs/<subject>.json   subject word packs (legal, medical, …)
 *   public/lexicon/manifest.json          versions, counts and SHA-256 of every output
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import nspell from 'nspell';
import { parseScowlLine } from './scowl.mjs';
import { buildCarePack, careReviewSource } from './care-pack.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []));
if (!args.scowl || !args.wordnet || !args.extended) { console.error('Usage: build-lexicon.mjs --scowl <scowl-pre.txt> --wordnet <dict dir> --extended <wl70.txt>'); process.exit(1); }
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const LEXICON_VERSION = '3.2.0';
const sha = (s) => createHash('sha256').update(s).digest('hex');
const outputs = {};
const write = (rel, text) => { const file = path.join(ROOT, rel); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); outputs[rel] = { bytes: Buffer.byteLength(text), sha256: sha(text) }; };

// ---------- 1. Commonness from SCOWL (level 35 = most common … 60; rarer words are left unranked) ----------
const MAX_LEVEL = 60;
const level = new Map();
for (const line of readFileSync(args.scowl, 'utf8').split('\n')) {
  const entry = parseScowlLine(line);
  if (!entry || entry.level > MAX_LEVEL) continue;
  for (const raw of entry.words) {
    const w = raw.toLowerCase();
    if (!/^[a-z][a-z'-]*$/.test(w) || w.endsWith("'s")) continue; // possessives share their word's rank
    if (!level.has(w) || level.get(w) > entry.level) level.set(w, entry.level);
  }
}
const byLevel = new Map();
for (const [w, lv] of level) { if (!byLevel.has(lv)) byLevel.set(lv, []); byLevel.get(lv).push(w); }
const rankText = [...byLevel.keys()].sort((a, b) => a - b).map((lv) => `${lv}\t${byLevel.get(lv).sort().join(' ')}`).join('\n') + '\n';
write('src/vendor/lexicon/rank-en.txt', rankText);

// ---------- 2. WordNet ----------
const POS = { noun: 'n', verb: 'v', adj: 'a', adv: 'r' };
const synsets = new Map(); // key `${pos}${offset}` → { pos, words, gloss, ptrs }
const clean = (w) => w.replace(/\(.*\)$/, '').replace(/_/g, ' ');
for (const [file, pos] of Object.entries(POS)) {
  for (const line of readFileSync(path.join(args.wordnet, `data.${file}`), 'utf8').split('\n')) {
    if (!line || line.startsWith('  ')) continue;
    const [head, gloss = ''] = line.split(' | ');
    const f = head.trim().split(' ');
    const offset = f[0];
    const wCount = parseInt(f[3], 16);
    const words = [];
    for (let i = 0; i < wCount; i += 1) words.push(clean(f[4 + i * 2]));
    let k = 4 + wCount * 2;
    const pCount = Number(f[k]); k += 1;
    const ptrs = [];
    for (let i = 0; i < pCount; i += 1) {
      const [sym, off, p, st] = f.slice(k, k + 4); k += 4;
      ptrs.push({ sym, key: `${p === 's' ? 'a' : p}${off}`, src: parseInt(st.slice(0, 2), 16), dst: parseInt(st.slice(2), 16) });
    }
    const shortGloss = gloss.split(';')[0].replace(/\s+$/, '').slice(0, 80);
    synsets.set(`${pos}${offset}`, { pos, words, gloss: shortGloss, ptrs });
  }
}
// Senses per lemma, in WordNet's frequency order (index files).
const lemmaSenses = new Map();
for (const [file, pos] of Object.entries(POS)) {
  for (const line of readFileSync(path.join(args.wordnet, `index.${file}`), 'utf8').split('\n')) {
    if (!line || line.startsWith('  ')) continue;
    const f = line.trim().split(' ');
    const lemma = f[0].replace(/_/g, ' ');
    const synCnt = Number(f[2]);
    const pCnt = Number(f[3]);
    const offs = f.slice(4 + pCnt + 2, 4 + pCnt + 2 + synCnt);
    if (!lemmaSenses.has(lemma)) lemmaSenses.set(lemma, []);
    for (const off of offs) lemmaSenses.get(lemma).push(`${pos}${off}`);
  }
}

// ---------- 2a. Thesaurus shards ----------
const shardOf = (lemma) => (/^[a-z]/.test(lemma) ? lemma[0] : '0');
const shards = new Map();
// Up to six senses of each part of speech, in WordNet's frequency order. (A flat cap of six
// dropped every verb sense of words with six noun senses: "report", "book", "bill", "test".)
const MAX_PER_POS = 6;
let entries = 0;
for (const [lemma, keys] of lemmaSenses) {
  // Look-ups are by single word (phrases still appear as synonyms), which halves the download.
  if (!/^[a-z][a-z']*$/.test(lemma)) continue;
  const senses = [];
  const perPos = {};
  const picked = keys.filter((key) => (perPos[key[0]] = (perPos[key[0]] ?? 0) + 1) <= MAX_PER_POS);
  for (const key of picked) {
    const s = synsets.get(key);
    if (!s) continue;
    const at = s.words.findIndex((w) => w.toLowerCase() === lemma);
    const syn = s.words.filter((w) => w.toLowerCase() !== lemma);
    const ant = [];
    const broader = [];
    for (const p of s.ptrs) {
      const t = synsets.get(p.key);
      if (!t) continue;
      if (p.sym === '!' && (p.src === 0 || p.src === at + 1)) ant.push(t.words[p.dst ? p.dst - 1 : 0]);
      else if ((p.sym === '@' || p.sym === '@i') && broader.length < 3) broader.push(t.words[0]);
      else if (p.sym === '&' && s.pos === 'a' && syn.length < 12) syn.push(...t.words.slice(0, 2)); // similar adjectives
    }
    const uniq = (xs) => [...new Set(xs)].filter((w) => w.toLowerCase() !== lemma).slice(0, 10);
    if (!syn.length && !ant.length && !broader.length) continue;
    const sense = [s.pos, s.gloss, uniq(syn)];
    if (ant.length || broader.length) sense.push(uniq(ant));
    if (broader.length) sense.push(uniq(broader));
    senses.push(sense);
  }
  if (!senses.length) continue;
  const key = shardOf(lemma);
  if (!shards.has(key)) shards.set(key, {});
  shards.get(key)[lemma] = senses;
  entries += 1;
}
rmSync(path.join(ROOT, 'public/lexicon/thesaurus'), { recursive: true, force: true });
for (const [key, data] of [...shards].sort()) write(`public/lexicon/thesaurus/${key}.json`, JSON.stringify(data));

// ---------- 2b. Subject packs: words WordNet files under a subject that a spelling dictionary lacks ----------
const dict = (v) => nspell(readFileSync(path.join(ROOT, `src/vendor/dictionaries/${v}/index.aff`), 'utf8'), readFileSync(path.join(ROOT, `src/vendor/dictionaries/${v}/index.dic`), 'utf8'));
const gb = dict('en-GB');
const us = dict('en-US');
const oneEditAway = (a, b) => {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
};
// A word one edit (a letter added, dropped, changed or two swapped) from a common word would hide
// a typo of that word, so it never goes into a pack. Checked against every common word directly.
const COMMON = new Set([...level].filter(([, lv]) => lv <= 50).map(([w]) => w));
const ALPHABET = "abcdefghijklmnopqrstuvwxyz-'";
const nearCommon = (w) => {
  const s = w.toLowerCase();
  for (let i = 0; i <= s.length; i += 1) {
    const a = s.slice(0, i); const b = s.slice(i);
    if (b && COMMON.has(a + b.slice(1))) return true;
    if (b.length > 1 && b[0] !== b[1] && COMMON.has(a + b[1] + b[0] + b.slice(2))) return true;
    for (const c of ALPHABET) {
      if (b && c !== b[0] && COMMON.has(a + c + b.slice(1))) return true;
      if (COMMON.has(a + c + b)) return true;
    }
  }
  return false;
};
void oneEditAway;
const PACKS = {
  legal: { name: 'Legal', topics: ['law', 'jurisprudence', 'criminal law', 'civil law', 'legal profession'], extra: 'scripts/lexicon/legal-words.txt' },
  medical: { name: 'Medical', topics: ['medicine', 'medical specialty', 'surgery', 'pathology', 'pharmacology', 'anatomy', 'physiology', 'immunology', 'psychiatry', 'dentistry'] },
  finance: { name: 'Finance and business', topics: ['finance', 'banking', 'accounting', 'economics', 'commerce', 'business', 'securities industry', 'insurance'], extra: 'scripts/lexicon/business-words.txt' },
  technology: { name: 'Technology', topics: ['computer science', 'computing', 'computer', 'electronics', 'telecommunication', 'engineering'], extra: 'scripts/lexicon/technology-words.txt' },
  academic: { name: 'Academic and science', topics: ['science', 'statistics', 'mathematics', 'linguistics', 'biology', 'chemistry', 'physics', 'philosophy', 'genetics', 'psychology'] },
  building: { name: 'Building and electrical', topics: ['architecture', 'construction', 'electricity', 'masonry', 'carpentry', 'furniture', 'engineering'], extra: 'scripts/lexicon/trade-words.txt' },
  nature: { name: 'Nature and earth sciences', topics: ['botany', 'zoology', 'geology', 'astronomy', 'meteorology', 'ecology', 'farming'] },
  arts: { name: 'Arts, music and sport', topics: ['music', 'art', 'photography', 'performing arts', 'dance', 'sport', 'golf', 'football', 'tennis', 'cricket'] },
};
const PACK_LICENCE = { wordnet: 'WordNet 3.1 (Princeton WordNet licence)', scowl: 'SCOWL / ESDB (MIT-like licence)', own: 'KaiWriter (CC0)' };
const packCounts = {};
let extendedConsidered = 0;
rmSync(path.join(ROOT, 'public/lexicon/packs'), { recursive: true, force: true });
for (const [id, pack] of Object.entries(PACKS)) {
  const domainKeys = new Set();
  for (const topic of pack.topics) for (const key of lemmaSenses.get(topic) ?? []) if (key.startsWith('n')) domainKeys.add(key);
  const words = new Set();
  // Only words neither spelling dictionary knows (so British and American spellings stay
  // checked), not acronyms (the checker skips those anyway), and never a word one letter away
  // from a common word, which would hide a typo ("negociate" for "negotiate").
  // `checked`: words from our own list marked "!", checked by hand to be real trade words that
  // are not a likely slip of the common word they are near ("dwang" and "twang").
  const take = (s, checked = false) => {
    for (const w of s.words) {
      if (!/^[A-Za-z][a-z]+(?:-[a-z]+)*$/.test(w) || w.length < 4 || w.length > 40) continue;
      if (gb.correct(w) || us.correct(w) || gb.correct(w.toLowerCase()) || us.correct(w.toLowerCase())) continue;
      if (!checked && nearCommon(w)) continue;
      words.add(w);
    }
  };
  for (const s of synsets.values()) {
    if (!s.ptrs.some((p) => p.sym === ';c' && domainKeys.has(p.key))) continue;
    take(s);
    for (const p of s.ptrs) if (p.sym === '~') { const h = synsets.get(p.key); if (h) take(h); } // direct narrower terms
  }
  const sources = [PACK_LICENCE.wordnet];
  if (pack.extra) {
    const extra = readFileSync(path.join(ROOT, pack.extra), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    take({ words: extra.filter((w) => /^[a-z]/.test(w)) });
    take({ words: extra.filter((w) => w.startsWith('!')).map((w) => w.slice(1)) }, true);
    sources.push(PACK_LICENCE.own);
  }
  const list = [...words].sort((a, b) => a.localeCompare(b));
  packCounts[id] = list.length;
  write(`public/lexicon/packs/${id}.json`, JSON.stringify({ format: 'kaiwriter-subject-pack', version: 2, lexicon: LEXICON_VERSION, id, name: pack.name, language: 'en', source: sources.join('; '), count: list.length, words: list }));
}

// ---------- 2c. Extended vocabulary: SCOWL size-70 words the spelling dictionaries lack ----------
// Real but less common words ("gabion", "upslope", "catheterisation"). Lower-case words only (names
// and possessives are left to the checker's own rules), and never one letter from a common word.
// Switched off by default: more known words means a few more typos go unnoticed (see the benchmark).
{
  const seen = new Set();
  let considered = 0;
  for (const raw of readFileSync(args.extended, 'latin1').split('\n')) {
    const w = raw.trim();
    if (!/^[a-z][a-z]+(?:-[a-z]+)*$/.test(w) || w.length < 4 || w.length > 40) continue;
    considered += 1;
    if (gb.correct(w) || us.correct(w) || nearCommon(w)) continue;
    seen.add(w);
  }
  const list = [...seen].sort();
  packCounts.extended = list.length;
  extendedConsidered = considered;
  write('public/lexicon/packs/extended.json', JSON.stringify({ format: 'kaiwriter-subject-pack', version: 2, lexicon: LEXICON_VERSION, id: 'extended', name: 'Extended vocabulary', language: 'en', source: PACK_LICENCE.scowl + ', size 70', count: list.length, words: list }));
}

// The explicitly reviewed care documentation vocabulary is UK-only and
// includes known forms for completion. Clinical entries are acceptance only.
const carePack = buildCarePack(LEXICON_VERSION);
packCounts.care = carePack.count;
write('public/lexicon/packs/care.json', JSON.stringify(carePack));
writeFileSync(path.join(ROOT,'src/lib/careReviewWords.ts'),careReviewSource(carePack));

// ---------- 3. Licences and manifest ----------
const wnLicence = readFileSync(path.join(args.wordnet, '..', 'LICENSE'), 'utf8');
const scowlCopyright = readFileSync(path.join(path.dirname(args.scowl), '..', 'Copyright'), 'utf8').split('\n===')[0];
write('public/licenses/WordNet.txt', `KaiWriter's offline thesaurus and subject word packs are built from WordNet 3.1.\n\n${wnLicence}`);
write('public/licenses/SCOWL.txt', `KaiWriter's word-commonness list (spelling suggestion order) is built from SCOWL / ESDB word lists, levels up to ${MAX_LEVEL}; the Extended vocabulary pack from the size-70 list (American and British spellings, no Australian list).\n\n${scowlCopyright.trim()}\n`);
// ---------- 4. Keyboard bundle (KaiKeys and other apps) ----------
// The commonness list as a public file, and an index apps download first: each file's path on
// this site, size and SHA-256, so a native app can fetch, verify and cache only what changed.
write('public/lexicon/keyboard/words-en.txt', rankText);
const keyboardFiles = Object.fromEntries(Object.entries(outputs).filter(([k]) => k.startsWith('public/lexicon/keyboard/') || k.startsWith('public/lexicon/packs/')).map(([k, v]) => [k.replace(/^public/, ''), v]));
writeFileSync(path.join(ROOT, 'public/lexicon/keyboard/index.json'), JSON.stringify({
  format: 'kailexicon-keyboard', version: LEXICON_VERSION,
  words: { path: '/lexicon/keyboard/words-en.txt', layout: 'one line per commonness level: "<level>\\t<word> <word> …"; lower levels are more common (SCOWL size levels, up to 60)' },
  packs: Object.entries(packCounts).map(([id, count]) => ({ id, count, path: `/lexicon/packs/${id}.json`, ...(id === 'care' ? { language: 'en-GB' } : {}) })),
  files: keyboardFiles,
  licences: ['/licenses/SCOWL.txt', '/licenses/WordNet.txt'],
}, null, 2) + '\n');

const dicStems = (v) => Number(readFileSync(path.join(ROOT, `src/vendor/dictionaries/${v}/index.dic`), 'utf8').split('\n')[0]);
const manifest = {
  format: 'kailexicon-manifest', version: LEXICON_VERSION, built: new Date().toISOString().slice(0, 10),
  sources: {
    scowl: { what: 'SCOWL / ESDB (en-wl/wordlist)', licence: 'MIT-like, notice in public/licenses/SCOWL.txt', inputSha256: sha(readFileSync(args.scowl)), maxLevel: MAX_LEVEL },
    wordnet: { what: 'Princeton WordNet 3.1 (npm wordnet-db 3.1.14)', licence: 'WordNet licence, notice in public/licenses/WordNet.txt' },
    extended: { what: 'SCOWL / ESDB word-list, size 70, spellings A,B,Z, variant level 2', licence: 'MIT-like, notice in public/licenses/SCOWL.txt', inputSha256: sha(readFileSync(args.extended)), lowerCaseWordsConsidered: extendedConsidered },
    care: { what: 'scripts/lexicon/care-words.tsv, original editorial UK care terminology', licence: 'CC0' },
    trade: { what: 'scripts/lexicon/trade-words.txt, business-words.txt, legal-words.txt and technology-words.txt, written for KaiWriter', licence: 'CC0' },
  },
  // Counted separately and never added together: one word can be in several of these.
  counts: { rankedWords: level.size, thesaurusEntries: entries, packs: packCounts, spellingDictionaryStems: { 'en-GB': dicStems('en-GB'), 'en-US': dicStems('en-US') } },
  outputs,
};
writeFileSync(path.join(ROOT, 'public/lexicon/manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify({ ...manifest.counts, sizes: Object.fromEntries(Object.entries(outputs).map(([k, v]) => [k, v.bytes])) }, null, 1));
