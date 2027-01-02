/** npm run serve:local (inside packages/kaiproofread). No cloud deployment. */
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { openOewnPack } from './oewn-pack.mjs';
import nspell from 'nspell';
import american from 'dictionary-en';
import british from 'dictionary-en-gb';
import { createThesaurus, createVocabularyCatalog } from '../dist/index.js';
import { createKaiProofreadServer } from './service.mjs';
import { loadLocalGlossaries } from './local-glossaries.mjs';

const root = new URL('../../../', import.meta.url);
const key = process.env.KAIPROOFREAD_API_KEY;
if (!key || key.length < 32 || /\s/.test(key)) throw new Error('Set KAIPROOFREAD_API_KEY to a strong local token (minimum 32 characters).');
const port = Number(process.env.KAIPROOFREAD_PORT ?? 7172);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid KAIPROOFREAD_PORT.');
const rankFile = await readFile(new URL('src/vendor/lexicon/rank-en.txt', root), 'utf8');
const ranks = new Map();
for (const line of rankFile.split('\n')) {
  const [level, words] = line.split('\t');
  if (words) for (const word of words.split(/\s+/)) if (word && !ranks.has(word)) ranks.set(word, Number(level));
}
const thesaurus = createThesaurus(async key => JSON.parse(await readFile(new URL('public/lexicon/thesaurus/' + key + '.json', root), 'utf8')));
const manifestBytes = await readFile(new URL('public/lexicon/catalog/index.json', root));
const catalogIndex = JSON.parse(manifestBytes);
const quality = JSON.parse(await readFile(new URL('public/lexicon/catalog/quality.json', root), 'utf8'));
if (quality.format !== 'kailexicon-quality-audit' || quality.catalogManifestSha256 !== createHash('sha256').update(manifestBytes).digest('hex')) throw new Error('Stale vocabulary quality audit');
if (catalogIndex.format !== 'kailexicon-catalog' || catalogIndex.version !== 1) throw new Error('Unsupported vocabulary catalog');
const catalog = createVocabularyCatalog(async letter => {
  if (!/^[a-z]$/.test(letter)) throw new Error('Invalid vocabulary shard');
  const info = catalogIndex.shards[letter];
  const bytes = await readFile(new URL('public/lexicon/catalog/' + letter + '.tsv', root));
  if (!info || info.bytes !== bytes.length || info.sha256 !== createHash('sha256').update(bytes).digest('hex')) throw new Error('Vocabulary shard checksum mismatch');
  return bytes.toString('utf8');
},{modernVocabulary:true});
// A missing optional pack uses the existing local thesaurus; a configured or
// present but incompatible pack fails closed rather than returning corrupt data.
const defaultPack = resolve(homedir(), '.config/kai-ai/lexicon/oewn-2025');
const configuredPack = process.env.KAILEXICON_PACK_DIR;
let semantic;
if (configuredPack) semantic = await openOewnPack(configuredPack);
else {
  let found = false;
  try { await stat(defaultPack); found = true; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (found) semantic = await openOewnPack(defaultPack);
}
const glossaries = process.env.KAIPROOFREAD_GLOSSARY_DIR ? await loadLocalGlossaries(process.env.KAIPROOFREAD_GLOSSARY_DIR) : [];
const server = createKaiProofreadServer({
  apiKey: key, dictionaries: { 'en-US': nspell(american), 'en-GB': nspell(british) },
  rank: word => ranks.get(word), thesaurus, catalog, glossaries, semantic:semantic?.lexicon, semanticInfo:semantic?.info, catalogInfo: { counts: catalogIndex.counts, licences: catalogIndex.licences, notices: catalogIndex.notices, quality:quality.counts }
});
server.listen(port, '127.0.0.1', () => {
  console.info('KaiProofread local API listening on http://127.0.0.1:' + port);
});
