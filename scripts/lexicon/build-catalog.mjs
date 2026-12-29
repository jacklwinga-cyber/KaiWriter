#!/usr/bin/env node
/**
 * Build the source-backed vocabulary catalog, separately from the smaller
 * live spelling/rank data. No downloads or synthetic word generation.
 * Inputs: two pinned npm archives and the pinned ESDB source documented in docs/KAILEXICON.md.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import nspell from 'nspell';

const root = fileURLToPath(new URL('../../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const inputs = [
  { name: 'wordlist-english', version: '1.2.1', sha256: '478eb732b831172d8212d26628fab33df08585b821fcfffa871760e060c76432', flag: '--scowl' },
  { name: 'wordnet-db', version: '3.1.14', sha256: '9b93831ae01771d02f360c1ebf3fe415ed2426a31f2201cb0943025c7403e79a', flag: '--wordnet' },
];
const args = process.argv.slice(2);
if (args.length !== 6 || ![...inputs.map(s => s.flag), '--esdb'].every(f => args.includes(f) && args.indexOf(f) % 2 === 0)) {
  throw new Error('Usage: node scripts/lexicon/build-catalog.mjs --scowl wordlist-english-1.2.1.tgz --wordnet wordnet-db-3.1.14.tgz --esdb scowl-pre.txt');
}
const stage = mkdtempSync(join(tmpdir(), 'kailexicon-catalog-'));
const unpack = source => {
  const archive = readFileSync(args[args.indexOf(source.flag) + 1]);
  if (sha(archive) !== source.sha256) throw new Error('Input checksum mismatch: ' + source.name);
  const path = join(stage, source.name);
  mkdirSync(path);
  // The archive content is pinned by SHA-256 before extraction.
  execFileSync('tar', ['-xzf', '-', '-C', path], { input: archive });
  return join(path, 'package');
};

const B = { currentRank: 1, scowl2016: 2, wordnet: 4, british: 8, american: 16, esdb: 32 };
const valid = /^[a-z]+(?:['-][a-z]+)*$/;
const entries = new Map();
const take = (raw, bit, rank = 99) => {
  // Avoid inflating the word count with capitalization, possessives, numbers,
  // phrase tokens, or invented permutations. Do not silently accept this catalog
  // in the live speller: rare entries can still be errors in context.
  const word = raw.normalize('NFC').replaceAll('’', "'");
  if (word.length > 40 || !valid.test(word) || (word.length === 1 && !['a', 'i'].includes(word)) || word.endsWith("'s")) return;
  const old = entries.get(word);
  if (old) {
    // Preserve the existing app rank where it exists. Otherwise prefer the
    // modern ESDB level over the historical SCOWL fallback.
    if (!(old[1] & B.currentRank)) {
      if (bit === B.esdb && !(old[1] & B.esdb)) old[0] = rank;
      else if (bit === B.esdb || !(old[1] & B.esdb)) old[0] = Math.min(old[0], rank);
    }
    old[1] |= bit;
  }
  else entries.set(word, [rank, bit]);
};
try {
  const scowl = unpack(inputs[0]), wordnet = unpack(inputs[1]);
  const rankFile = readFileSync(join(root, 'src/vendor/lexicon/rank-en.txt'));
  for (const line of rankFile.toString('utf8').split('\n')) {
    const [level, words] = line.split('\t');
    if (words) for (const word of words.split(/\s+/)) take(word, B.currentRank, Number(level));
  }
  // SCOWL's published 2016 level 10–70 word forms, including regional lists.
  // Keep the historical level only as a fallback; no fabricated corpus frequencies. WordNet-only and dictionary-only entries are unranked.
  for (const dialect of ['english', 'american', 'british', 'canadian', 'australian']) {
    for (const level of [10, 20, 35, 40, 50, 55, 60, 70]) {
      const words = JSON.parse(readFileSync(join(scowl, dialect + '-words-' + level + '.json'), 'utf8'));
      for (const word of words) take(word, B.scowl2016, level);
    }
  }
  // The complete ESDB source is the same exact file already used to build
  // KaiWriter's size-60 rank list. Include levels through 85 as discovery-only
  // unless a word is independently accepted by a vendored dictionary.
  const esdbFile = args[args.indexOf('--esdb') + 1];
  const esdb = readFileSync(esdbFile);
  const esdbLicence = readFileSync(join(dirname(esdbFile), 'Copyright'));
  // The pinned GitHub revision and hashes authenticate both source and notice.
  const esdbSha = 'a5fe3f11682a6ab9d31f2ea2a185833b1a01be7af83409c671bd0756a870f6c7';
  const licenceSha = '9101b00a7d504f925073d1360c4745c58bd76329f163542ab01fb8de710ad96a';
  if (sha(esdb) !== esdbSha || sha(esdbLicence) !== licenceSha) throw new Error('ESDB input or licence checksum mismatch');
  for (const line of esdb.toString('utf8').split('\n')) {
    const m = /^(\d+)\s[^:]*:\s(?:[^:<>]+:\s)?(\S+)\s<[^>]*>(?::\s(.*))?$/.exec(line.trim());
    if (!m || Number(m[1]) > 85) continue;
    const rank = Number(m[1]);
    for (const word of [m[2], ...(m[3] ? m[3].split(',').map(v => v.trim()) : [])]) take(word, B.esdb, rank);
  }
  // All indexed single-word lemmas, not individual senses or synonym phrases.
  for (const pos of ['noun', 'verb', 'adj', 'adv']) {
    const data = readFileSync(join(wordnet, 'dict/index.' + pos), 'utf8');
    for (const line of data.split('\n')) {
      if (!line || /^\s/.test(line)) continue;
      take(line.split(' ')[0], B.wordnet);
    }
  }
  // nspell 2.1.5 expands affix flags when loading the pinned vendored Hunspell
  // dictionaries. Only enumerated forms individually accepted by that dictionary
  // are counted. This is deliberately not arbitrary compound generation.
  const dictMetadata = {};
  for (const [locale, bit] of [['en-GB', B.british], ['en-US', B.american]]) {
    const folder = join(root, 'src/vendor/dictionaries', locale);
    const aff = readFileSync(join(folder, 'index.aff'));
    const dic = readFileSync(join(folder, 'index.dic'));
    const dictionary = nspell(aff, dic);
    if (!dictionary.data || typeof dictionary.data !== 'object' || Object.keys(dictionary.data).length < 40_000) throw new Error('Unexpected nspell data format');
    for (const word of Object.keys(dictionary.data)) {
      if (valid.test(word) && dictionary.correct(word)) take(word, bit);
    }
    dictMetadata[locale] = { affSha256: sha(aff), dicSha256: sha(dic) };
  }

  const directory = join(stage, 'catalog');
  mkdirSync(directory);
  const files = {};
  const counts = { uniqueWords: entries.size, currentRank: 0, scowl2016: 0, wordnet: 0, british: 0, american: 0, esdb: 0, dictionaryBacked: 0, extendedOnly: 0 };
  const all = [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  for (const [, [, mask]] of all) {
    for (const [key, flag] of Object.entries(B)) if (mask & flag) counts[key]++;
    if (mask & (B.british | B.american)) counts.dictionaryBacked++;
    else counts.extendedOnly++;
  }
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    const words = all.filter(([word]) => word.startsWith(letter));
    const data = words.map(([word, [rank, mask]]) => word + '\t' + rank + '\t' + mask).join('\n') + '\n';
    const file = letter + '.tsv';
    writeFileSync(join(directory, file), data);
    files[letter] = { file, words: words.length, bytes: Buffer.byteLength(data), sha256: sha(data) };
  }
  const manifest = {
    format: 'kailexicon-catalog', version: 1, counts, flags: B,
    sources: { currentRank: { path: 'src/vendor/lexicon/rank-en.txt', sha256: sha(rankFile) },
      scowl2016: { package: inputs[0].name + '@' + inputs[0].version, archiveSha256: inputs[0].sha256 },
      wordnet: { package: inputs[1].name + '@' + inputs[1].version, archiveSha256: inputs[1].sha256 },
      esdb: { repo: 'en-wl/wordlist', revision: '92f7c7b7943e0f51d29a267cb5f402d5ed78f28b', sha256: esdbSha, licenceSha256: licenceSha, maxLevel: 85 },
      dictionaries: { enumerator: 'nspell@2.1.5', ...dictMetadata } },
    licences: ['/licenses/KaiLexicon-ESDB.txt', '/licenses/SCOWL.txt', '/licenses/KaiLexicon-SCOWL-2016.txt', '/licenses/WordNet.txt',
      '/licenses/KaiLexicon-Hunspell-GB.txt', '/licenses/KaiLexicon-Hunspell-US.txt'],
    notices: ['UK Advanced Cryptics Dictionary: Copyright (c) J Ross Beresford 1993-1999. All Rights Reserved.', 'Full verbatim source notices are supplied in /licenses/KaiLexicon-ESDB.txt.'],
    shards: files,
  };
  writeFileSync(join(directory, 'index.json'), JSON.stringify(manifest, null, 2) + '\n');
  const licenses = join(root, 'public/licenses');
  mkdirSync(licenses, { recursive: true });
  writeFileSync(join(licenses, 'KaiLexicon-ESDB.txt'), esdbLicence);
  writeFileSync(join(licenses, 'KaiLexicon-SCOWL-2016.txt'), readFileSync(join(scowl, 'Copyright')));
  for (const tag of ['GB', 'US']) writeFileSync(join(licenses, 'KaiLexicon-Hunspell-' + tag + '.txt'),
    readFileSync(join(root, 'src/vendor/dictionaries/en-' + tag, 'license')));
  const output = join(root, 'public/lexicon/catalog');
  const pending = output + '.next';
  mkdirSync(pending, { recursive: true });
  // Copy the completed, validated generated data to the checkout.
  for (const { file } of Object.values(files)) writeFileSync(join(pending, file), readFileSync(join(directory, file)));
  writeFileSync(join(pending, 'index.json'), readFileSync(join(directory, 'index.json')));
  rmSync(output, { recursive: true, force: true });
  renameSync(pending, output);
  console.log(JSON.stringify(counts, null, 2));
} finally { rmSync(stage, { recursive: true, force: true }); }
