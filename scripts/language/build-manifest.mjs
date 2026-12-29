#!/usr/bin/env node
/**
 * Writes public/language/manifest.json, the KaiHub language platform manifest (see
 * docs/KAIHUB_LANGUAGE_PLATFORM.md), from the committed language files and
 * language/platform.config.json. Run after `npm run lexicon:build` or a KaiProofread rules change:
 *
 *   node scripts/language/build-manifest.mjs           write the manifest
 *   node scripts/language/build-manifest.mjs --check   fail if the committed manifest is stale
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (rel) => readFileSync(path.join(ROOT, rel));
const json = (rel) => JSON.parse(read(rel).toString('utf8'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fingerprint = (text) => sha(text.replace(/\r\n/g, '\n').replace(/(from\s+['"]\.{1,2}\/[^'"]+?)\.js(['"])/g, '$1$2'));

export function buildManifest() {
  const config = json('language/platform.config.json');
  const engine = json('packages/kaiproofread/package.json');
  const lexicon = json('public/lexicon/manifest.json');
  const rules = json('packages/kaiproofread/rules/kaiproofread-rules.json');
  const local = (id, kind, rel, extra = {}) => { const bytes = read(rel); return { id, kind, path: '/' + path.relative(path.join(ROOT, 'public'), path.join(ROOT, rel)), bytes: bytes.length, sha256: sha(bytes), ...extra }; };
  const engineDir = 'packages/kaiproofread/src';
  const engineFiles = readdirSync(path.join(ROOT, engineDir)).filter((f) => f.endsWith('.ts')).sort();
  const artefacts = [
    { id: 'kaiproofread-engine', kind: 'engine', path: null, bytes: engineFiles.reduce((n, f) => n + read(`${engineDir}/${f}`).length, 0),
      sha256: sha(engineFiles.map((f) => `${f} ${fingerprint(read(`${engineDir}/${f}`).toString('utf8'))}`).join('\n')),
      source: { repository: 'jacklwinga-cyber/KaiWriter', path: engineDir }, files: Object.fromEntries(engineFiles.map((f) => [f, fingerprint(read(`${engineDir}/${f}`).toString('utf8'))])) },
    local('kaiproofread-rules', 'rules', 'public/language/kaiproofread-rules.json'),
    local('kailexicon-words-en', 'words', 'public/lexicon/keyboard/words-en.txt'),
    ...readdirSync(path.join(ROOT, 'public/lexicon/packs')).sort().map((f) => local(`subject-pack-${f.replace('.json', '')}`, 'subject-pack', `public/lexicon/packs/${f}`)),
    // The KaiLexicon word catalogue: one file per first letter, fetched only when a word is looked up.
    local('kailexicon-catalog-index', 'catalog', 'public/lexicon/catalog/index.json'),
    ...readdirSync(path.join(ROOT, 'public/lexicon/catalog')).filter((f) => f.endsWith('.tsv')).sort().map((f) => local(`kailexicon-catalog-${f.replace('.tsv', '')}`, 'catalog', `public/lexicon/catalog/${f}`, { onDemand: true })),
    ...readdirSync(path.join(ROOT, 'public/lexicon/thesaurus')).sort().map((f) => local(`thesaurus-${f.replace('.json', '')}`, 'thesaurus', `public/lexicon/thesaurus/${f}`, { onDemand: true })),
    ...Object.entries(config.external).map(([id, e]) => ({ id, kind: e.kind, path: null, bytes: e.bytes, sha256: e.sha256, source: { repository: e.repository, path: e.path, ref: e.ref }, note: e.note })),
  ];
  const ids = (pred) => artefacts.filter(pred).map((a) => a.id);
  const packs = ids((a) => a.kind === 'subject-pack');
  const thesaurus = ids((a) => a.kind === 'thesaurus');
  const catalog = ids((a) => a.kind === 'catalog');
  const platforms = {
    web: ['kaiproofread-engine', 'kaiproofread-rules', 'kailexicon-words-en', ...packs, ...thesaurus, ...catalog],
    desktop: ['kaiproofread-engine', 'kaiproofread-rules', 'kailexicon-words-en', ...packs, ...thesaurus, ...catalog],
    server: ['kaiproofread-engine', 'kaiproofread-rules', 'kailexicon-words-en', 'kaikeys-keyboard-pack-en', 'processing-tiers', ...catalog],
    ios: ['kaiproofread-rules', ...packs, 'kaikeys-keyboard-pack-en', 'processing-tiers'],
    macos: ['kaiproofread-rules', ...packs, 'kaikeys-keyboard-pack-en', 'processing-tiers', ...thesaurus],
    android: ['kaiproofread-rules', ...packs, 'kaikeys-keyboard-pack-en', 'processing-tiers'],
  };
  return {
    format: 'kaihub-language-manifest', version: 1, release: config.release, built: lexicon.built,
    components: {
      kaiproofread: { version: engine.version, source: 'jacklwinga-cyber/KaiWriter packages/kaiproofread', rulesFormat: rules.version },
      kailexicon: { version: lexicon.version, source: 'jacklwinga-cyber/KaiWriter scripts/lexicon', rankedWords: lexicon.counts.rankedWords, thesaurusEntries: lexicon.counts.thesaurusEntries },
      'kaikeys-language-pack': { version: config.external['kaikeys-keyboard-pack-en'].sha256.slice(0, 12), source: 'jacklwinga-cyber/KaiKeys scripts/lexicon/build_language_pack.py' },
      // Benchmarks are versioned by their content: any change to the data or the baseline changes this.
      benchmarks: { version: sha(['bench/baseline.json', ...readdirSync(path.join(ROOT, 'packages/kaiproofread/bench/data')).sort().map((f) => `bench/data/${f}`)].map((f) => sha(read(`packages/kaiproofread/${f}`))).join('')).slice(0, 12), source: 'jacklwinga-cyber/KaiWriter packages/kaiproofread/bench' },
    },
    artefacts,
    platforms: Object.fromEntries(Object.entries(platforms).map(([p, list]) => [p, { artefacts: list, ...config.budgets[p] }])),
    minimumApp: config.minimumApp,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  mkdirSync(path.join(ROOT, 'public/language'), { recursive: true });
  const rulesCopy = 'public/language/kaiproofread-rules.json';
  const check = process.argv.includes('--check');
  if (!check) copyFileSync(path.join(ROOT, 'packages/kaiproofread/rules/kaiproofread-rules.json'), path.join(ROOT, rulesCopy));
  const text = JSON.stringify(buildManifest(), null, 2) + '\n';
  const out = path.join(ROOT, 'public/language/manifest.json');
  if (check) {
    let current = ''; try { current = readFileSync(out, 'utf8'); } catch { /* missing */ }
    const rulesStale = sha(read(rulesCopy)) !== sha(read('packages/kaiproofread/rules/kaiproofread-rules.json'));
    if (current !== text || rulesStale) { console.error('public/language is out of date: run node scripts/language/build-manifest.mjs'); process.exit(1); }
    console.log('public/language/manifest.json is up to date');
  } else { writeFileSync(out, text); console.log(`wrote ${path.relative(ROOT, out)}`); }
}
