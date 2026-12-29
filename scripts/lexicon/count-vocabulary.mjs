#!/usr/bin/env node
/**
 * Count every kind of vocabulary KaiWriter ships, each on its own line (Phase 6.3).
 *
 * The categories overlap and measure different things, so they are never added together:
 * a word in the spelling dictionary may also have a definition, synonyms and a pack entry.
 * Every number is measured from the files the app actually loads.
 *
 *   node scripts/lexicon/count-vocabulary.mjs          print the counts and write docs/KAILEXICON_COUNTS.md
 *   node scripts/lexicon/count-vocabulary.mjs --check  fail if the document is out of date
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nspell from 'nspell';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const fmt = (n) => n.toLocaleString('en-GB');

// ---------- Spelling dictionaries ----------
const dialects = {};
for (const d of ['en-GB', 'en-US']) {
  const aff = read(`src/vendor/dictionaries/${d}/index.aff`), dic = read(`src/vendor/dictionaries/${d}/index.dic`);
  const stems = new Set(dic.split('\n').slice(1).map((l) => l.split('/')[0].trim()).filter(Boolean));
  const rare = new Set(read(`src/vendor/lexicon/scowl70-${d}.txt`).split('\n').filter(Boolean));
  dialects[d] = { spell: nspell(aff, dic), stems, rare };
}

// ---------- The discovery catalogue: every source-backed form KaiLexicon knows ----------
const catalogWords = [];
for (const f of readdirSync(path.join(ROOT, 'public/lexicon/catalog')).filter((f) => f.endsWith('.tsv')).sort()) {
  for (const line of read(`public/lexicon/catalog/${f}`).split('\n')) { const w = line.split('\t')[0]; if (w) catalogWords.push(w); }
}
const accepted = {}, inflected = {};
const acceptedEither = new Set();
for (const [d, { spell, stems, rare }] of Object.entries(dialects)) {
  let a = 0, inf = 0;
  for (const w of catalogWords) {
    if (spell.correct(w) || rare.has(w)) {
      a += 1; acceptedEither.add(w);
      // A form the dictionary accepts that is not itself one of its stems comes from its affix
      // rules: a plural, a tense, a comparative and so on.
      if (!stems.has(w) && !rare.has(w) && !stems.has(w[0].toUpperCase() + w.slice(1))) inf += 1;
    }
  }
  accepted[d] = a; inflected[d] = inf;
}
const discoveryOnly = catalogWords.filter((w) => !acceptedEither.has(w)).length;

// ---------- Thesaurus: definitions, senses, synonyms, antonyms ----------
let headwords = 0, senses = 0, synonymLinks = 0, antonymLinks = 0;
const glosses = new Set(), synonymWords = new Set(), antonymWords = new Set();
for (const f of readdirSync(path.join(ROOT, 'public/lexicon/thesaurus')).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(read(`public/lexicon/thesaurus/${f}`));
  for (const list of Object.values(data)) {
    headwords += 1;
    for (const [, gloss, syn = [], ant = []] of list) {
      senses += 1;
      if (gloss) glosses.add(gloss);
      synonymLinks += syn.length; antonymLinks += ant.length;
      syn.forEach((s) => synonymWords.add(s)); ant.forEach((s) => antonymWords.add(s));
    }
  }
}

// ---------- Professional vocabulary ----------
const packs = {};
const packWords = new Set();
for (const f of readdirSync(path.join(ROOT, 'public/lexicon/packs')).filter((f) => f.endsWith('.json')).sort()) {
  const p = JSON.parse(read(`public/lexicon/packs/${f}`));
  packs[p.id] = { name: p.name, count: p.words.length };
  if (p.id !== 'extended') p.words.forEach((w) => packWords.add(w.toLowerCase()));
}
const seeds = read('packages/kaiproofread/src/professionalSeeds.ts');
const referenceTerms = new Set([...seeds.slice(seeds.indexOf('PROFESSIONAL_SEEDS')).matchAll(/^\s*\['([^']+)',/gm)].map((m) => m[1])).size;

// ---------- Phrase patterns the engine recognises ----------
const rules = JSON.parse(read('packages/kaiproofread/rules/kaiproofread-rules.json'));
const vocab = read('packages/kaiproofread/src/vocabulary.ts');
const contextRules = (vocab.slice(vocab.indexOf('const CONTEXT_RULES'), vocab.indexOf('const REPEATED_WORD')).match(/\{ pattern:/g) ?? []).length;
const spelling = read('packages/kaiproofread/src/spelling.ts');
const runTogether = (spelling.slice(spelling.indexOf('const RUN_TOGETHER'), spelling.indexOf(']);', spelling.indexOf('const RUN_TOGETHER'))).match(/'[^']+'/g) ?? []).length;

const counts = {
  spellingHeadwords: { 'en-GB': dialects['en-GB'].stems.size, 'en-US': dialects['en-US'].stems.size },
  lessCommonWordsAccepted: { 'en-GB': dialects['en-GB'].rare.size, 'en-US': dialects['en-US'].rare.size },
  acceptedSpellingForms: accepted,
  inflections: inflected,
  catalogForms: catalogWords.length,
  discoveryOnly,
  thesaurusHeadwords: headwords,
  senses,
  definitions: glosses.size,
  synonymLinks, synonymWords: synonymWords.size,
  antonymLinks, antonymWords: antonymWords.size,
  subjectPacks: packs,
  professionalPackWords: packWords.size,
  professionalReferenceTerms: referenceTerms,
  phrasePatterns: { misheardPhrases: rules.misheardPhrases.length, contextRules, runTogetherPhrases: runTogether, spellingVariantPairs: rules.spellingVariants.length },
  personalDictionaryEntriesShipped: 0,
};

const row = (what, n, note) => `| ${what} | ${n} | ${note} |`;
const doc = `# KaiLexicon: what it holds, counted honestly

Generated by \`node scripts/lexicon/count-vocabulary.mjs\` from the files KaiWriter loads.
Each line measures something different, and many words appear on several lines (a word can be
in the spelling dictionary, have three senses and sit in a pack), so **the lines must not be
added together**. Only "accepted spelling forms" says how many words the spelling checker
accepts.

## Spelling

| What | Count | Notes |
| --- | --- | --- |
${row('Dictionary headwords, British', fmt(counts.spellingHeadwords['en-GB']), 'Hunspell stems; affix rules add their plurals, tenses and so on')}
${row('Dictionary headwords, American', fmt(counts.spellingHeadwords['en-US']), 'As above')}
${row('Less common words accepted, British / American', `${fmt(counts.lessCommonWordsAccepted['en-GB'])} / ${fmt(counts.lessCommonWordsAccepted['en-US'])}`, 'SCOWL size 70 words the Hunspell lists leave out; accepted, never suggested')}
${row('**Accepted spelling forms**, British', fmt(accepted['en-GB']), `Of the ${fmt(catalogWords.length)} forms in the catalogue below, the ones the British checker accepts`)}
${row('**Accepted spelling forms**, American', fmt(accepted['en-US']), 'As above, American checker')}
${row('Of which inflections, British / American', `${fmt(inflected['en-GB'])} / ${fmt(inflected['en-US'])}`, 'Accepted forms that are not themselves a headword: made by the affix rules')}

## Discovery

| What | Count | Notes |
| --- | --- | --- |
${row('Source-backed forms in the catalogue', fmt(catalogWords.length), 'SCOWL, WordNet and Hunspell forms, each with its sources')}
${row('Discovery-only vocabulary', fmt(discoveryOnly), 'In the catalogue but accepted by neither spelling checker: rare, archaic, technical or proper names. Searchable, not accepted as correct spelling')}

## Meaning (the offline thesaurus, WordNet 3.1)

| What | Count | Notes |
| --- | --- | --- |
${row('Thesaurus headwords', fmt(headwords), 'Words and phrases that can be looked up')}
${row('Senses', fmt(senses), 'Each meaning of each headword, with its part of speech')}
${row('Definitions', fmt(glosses.size), 'Distinct definitions; senses of related words share one')}
${row('Synonym links / distinct synonyms', `${fmt(synonymLinks)} / ${fmt(synonymWords.size)}`, 'A link is one synonym offered for one sense')}
${row('Antonym links / distinct antonyms', `${fmt(antonymLinks)} / ${fmt(antonymWords.size)}`, 'As above')}

## Professional vocabulary

| What | Count | Notes |
| --- | --- | --- |
${Object.entries(packs).map(([id, p]) => row(`Pack: ${p.name}`, fmt(p.count), id === 'extended' ? 'Off by default; less common general words' : 'Off by default; words the spelling dictionaries lack')).join('\n')}
${row('Distinct professional pack words', fmt(packWords.size), 'All subject packs except the extended vocabulary, without repeats')}
${row('Professional reference terms', fmt(referenceTerms), 'Curated terms with explanations (KaiLexicon Professional)')}

## Phrases and patterns the checker recognises

| What | Count | Notes |
| --- | --- | --- |
${row('Misheard phrases', fmt(counts.phrasePatterns.misheardPhrases), '"should of" → "should have" and so on')}
${row('Confused-word rules', fmt(contextRules), '"we except cards" → "accept" and so on; each tested both ways')}
${row('Phrases typed as one word', fmt(runTogether), '"alot" → "a lot" and so on')}
${row('British / American spelling pairs', fmt(counts.phrasePatterns.spellingVariantPairs), 'Used to keep a document to one variety')}

## Personal

| What | Count | Notes |
| --- | --- | --- |
${row('Personal dictionary entries shipped', '0', 'Words a person adds stay on their own device; none come with the app')}
`;

const out = path.join(ROOT, 'docs/KAILEXICON_COUNTS.md');
if (process.argv.includes('--check')) {
  if (!existsSync(out) || readFileSync(out, 'utf8') !== doc) { console.error('docs/KAILEXICON_COUNTS.md is out of date: run node scripts/lexicon/count-vocabulary.mjs'); process.exit(1); }
  console.log('docs/KAILEXICON_COUNTS.md is up to date');
} else {
  writeFileSync(out, doc);
  console.log(JSON.stringify(counts, null, 2));
}
