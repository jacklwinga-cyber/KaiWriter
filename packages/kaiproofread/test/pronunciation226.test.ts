import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pronunciationCandidates} from '../src/pronunciation';
import {PRONUNCIATION_PARTS,PRONUNCIATION_COUNTS} from '../src/pronunciationData';
const hash=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
describe('pinned offline CMUdict pronunciation evidence',()=>{
 it('verifies all generated files, licence and source inventory',()=>{
  const manifest=JSON.parse(readFileSync('packages/kaiproofread/rules/pronunciation-manifest.json','utf8'));
  expect(manifest.counts).toEqual(PRONUNCIATION_COUNTS);
  expect(PRONUNCIATION_PARTS.length).toBe(30);
  expect(PRONUNCIATION_COUNTS.dictionaryBacked).toBe(46247);
  expect(PRONUNCIATION_COUNTS.newToFrequencySearch).toBe(16421);
  expect(hash('packages/kaiproofread/LICENSE-CMUdict.txt')).toBe(manifest.licenceSha256);
  expect(hash('public/licenses/KaiLexicon-CMUdict.txt')).toBe(manifest.licenceSha256);
  expect(hash('packages/kaiproofread/src/pronunciationData.ts')).toBe(manifest.indexSha256);
  for(const [name,sha] of Object.entries(manifest.shards))expect(hash('packages/kaiproofread/src/'+name)).toBe(sha);
  const words=new Set(PRONUNCIATION_PARTS.flatMap(p=>p.data.split('\n').flatMap(r=>r.split('\t')[2].split(' '))));
  expect(words.size).toBe(PRONUNCIATION_COUNTS.dictionaryBacked);
 });
 it('returns bounded approximate candidates, never a name acceptance list',()=>{
  expect(pronunciationCandidates('keesh')).toContainEqual({word:'quiche',strict:true});
  expect(pronunciationCandidates('shofur')).toContainEqual({word:'chauffeur',strict:true});
  expect(pronunciationCandidates('nimonik').map(c=>c.word)).toContain('mnemonic');
  expect(pronunciationCandidates('rondevu').map(c=>c.word)).toContain('rendezvous');
  expect(pronunciationCandidates('not prose')).toEqual([]);
  expect(pronunciationCandidates('TOKENS')).toEqual([]);
 });
});
