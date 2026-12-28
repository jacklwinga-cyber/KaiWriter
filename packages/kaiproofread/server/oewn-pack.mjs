/** Read the verified data-only pack on disk; no provider network calls. */
import { createHash } from 'node:crypto';
import { readFile, open } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { OEWN } from './oewn-pin.mjs';
import { createSemanticLexicon } from '../dist/index.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const stringList = x => Array.isArray(x) && x.every(v => typeof v === 'string');
const CACHE_LIMIT = 8;
export async function openOewnPack(directory) {
  const path = resolve(directory, 'lookup.pack');
  const [indexBytes, packBytes, licence, notice] = await Promise.all([
    readFile(resolve(directory,'index.json')), readFile(path),
    readFile(resolve(directory,'LICENSE.md')), readFile(resolve(directory,'WNDB_License.txt')),
  ]);
  if (hash(indexBytes) !== OEWN.indexSha256 || packBytes.length !== OEWN.bytes ||
      hash(packBytes) !== OEWN.packSha256 || hash(licence) !== OEWN.licenceSha256 ||
      hash(notice) !== OEWN.princetonNoticeSha256) throw new Error('KaiLexicon semantic pack or notice checksum mismatch');
  const index = JSON.parse(indexBytes);
  if (index.schema !== 1 || index.version !== '2025' || index.buckets.length !== OEWN.buckets ||
      index.keys !== OEWN.keys || index.packSha256 !== OEWN.packSha256) throw new Error('Unsupported semantic pack');
  let offset = 0;
  for (const b of index.buckets) {
    if (b.offset !== offset || !Number.isInteger(b.length) || b.length < 1 || b.rawLength < 1 || b.rawLength > 512_000)
      throw new Error('Invalid semantic pack bucket bounds');
    offset += b.length;
  }
  if (offset !== OEWN.bytes) throw new Error('Semantic pack size mismatch');
  const cache = new Map();
  async function readBucket(id) {
    const found = cache.get(id);
    if (found) { cache.delete(id); cache.set(id, found); return found; }
    const pending = (async () => {
      const b = index.buckets[id], handle = await open(path,'r');
      try {
        const bytes = Buffer.alloc(b.length);
        let got = 0;
        while (got < bytes.length) {
          const read = await handle.read(bytes, got, bytes.length - got, b.offset + got);
          if (!read.bytesRead) throw new Error('Truncated semantic bucket');
          got += read.bytesRead;
        }
        if (hash(bytes) !== b.sha256) throw new Error('Semantic bucket checksum mismatch');
        const raw = gunzipSync(bytes,{maxOutputLength:b.rawLength});
        if (raw.length !== b.rawLength) throw new Error('Semantic bucket length mismatch');
        const data = JSON.parse(raw);
        if (!object(data)) throw new Error('Invalid semantic bucket');
        return data;
      } finally { await handle.close(); }
    })();
    cache.set(id,pending);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
    pending.catch(() => { if(cache.get(id)===pending) cache.delete(id); });
    return pending;
  }
  function convert(s) {
    if (!object(s) || typeof s.senseId !== 'string' || typeof s.id !== 'string' || typeof s.lemma !== 'string' ||
        !['n','v','a','s','r'].includes(s.pos) || !stringList(s.definitions) || !stringList(s.examples) ||
        !stringList(s.synonyms) || !stringList(s.antonyms) || !object(s.related)) throw new Error('Invalid lexical sense');
    const related = Object.fromEntries(Object.entries(s.related).filter(([k]) => /^[a-z_]+$/.test(k)).map(([k,v]) => {
      if (!object(v) || !Number.isInteger(v.total) || !Array.isArray(v.items) ||
          !v.items.every(x => object(x) && typeof x.id === 'string' && stringList(x.words))) throw new Error('Invalid lexical relation');
      return [k,{total:v.total,items:v.items}];
    }));
    return {senseId:s.senseId,synsetId:s.id,lemma:s.lemma,pos:s.pos==='s'?'a':s.pos,
      definitions:s.definitions,examples:s.examples,synonyms:s.synonyms,antonyms:s.antonyms,related};
  }
  async function load(form) {
    const bucket = createHash('sha256').update(form).digest()[0];
    const data = await readBucket(bucket);
    if (!Object.hasOwn(data,form)) return null;
    if (!Array.isArray(data[form])) throw new Error('Invalid lexical entry');
    return data[form].map(convert);
  }
  return { lexicon:createSemanticLexicon(OEWN.source,load), info: { ...OEWN.source,
    keys:OEWN.keys,distinctSenseIds:OEWN.distinctSenseIds,distinctSynsets:OEWN.distinctSynsets,lookupSenseRows:OEWN.lookupSenseRows,
    bytes:OEWN.bytes, cacheBuckets:CACHE_LIMIT } };
}
