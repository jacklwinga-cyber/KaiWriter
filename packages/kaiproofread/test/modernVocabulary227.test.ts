import {expect,it,describe} from 'vitest';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createVocabularyCatalog,isModernWord,modernVocabularyEntries,MODERN_VOCABULARY_COUNTS,spellingFindings} from '../src/index';
import {specialistSuggestionWords} from '../../../src/lib/subjectPacks';
const hash=(file:string)=>createHash('sha256').update(readFileSync(file)).digest('hex');
describe('modern ESDB source-backed supplement',()=>{
 it('has deterministic provenance, unique forms and exact per-locale flags',()=>{
  const manifest=JSON.parse(readFileSync('packages/kaiproofread/rules/modern-vocabulary-manifest.json','utf8'));
  expect(hash('packages/kaiproofread/src/modernVocabularyData.ts')).toBe(manifest.generatedSha256);
  expect(hash('packages/kaiproofread/lexicon/modern-approved-2026.tsv')).toBe(manifest.selectionSha256);
  expect(hash('public/licenses/KaiLexicon-ESDB-2026.txt')).toBe(manifest.files.Copyright.sha256);
  expect(hash('packages/kaiproofread/LICENSE-ESDB-2026.txt')).toBe(manifest.files.Copyright.sha256);
  expect(MODERN_VOCABULARY_COUNTS).toEqual(manifest.counts);
  const entries=modernVocabularyEntries();
  expect(new Set(entries.map(([w])=>w)).size).toBe(entries.length);
  expect(entries.length).toBe(MODERN_VOCABULARY_COUNTS.approvedUnique);
  expect(entries.filter(([,m])=>m&1).length).toBe(MODERN_VOCABULARY_COUNTS.gb);
  expect(entries.filter(([,m])=>m&2).length).toBe(MODERN_VOCABULARY_COUNTS.us);
 });
 it('preserves UK and US exact spelling, with no blanket acceptance',()=>{
  expect(isModernWord('tokenisation','en-GB')).toBe(true);
  expect(isModernWord('tokenisation','en-US')).toBe(false);
  expect(isModernWord('tokenization','en-US')).toBe(true);
  expect(isModernWord('tokenization','en-GB')).toBe(false);
  expect(isModernWord('contactor','en-GB')).toBe(false);
  expect(isModernWord('recieve','en-GB')).toBe(false);
 });
 it('adds new forms to real completion without falsifying historical shard data',async()=>{
  const loader=async(letter:string)=>readFileSync('public/lexicon/catalog/'+letter+'.tsv','utf8');
  const base=createVocabularyCatalog(loader),catalog=createVocabularyCatalog(loader,{modernVocabulary:true});
  expect(await base.lookup('auditable')).toBeNull();
  const found=await catalog.lookup('auditable');
  expect(found?.sources).toContain('modernEsdb');
  expect(found?.dictionaryLanguages).toEqual(['en-GB','en-US']);
  expect((await catalog.complete('audita',{language:'en-GB',includeExact:true})).map(x=>x.word)).toContain('auditable');
  expect((await catalog.complete('tokenisat',{language:'en-GB'})).map(x=>x.word)).toContain('tokenisation');
  expect((await catalog.complete('tokenisat',{language:'en-US'})).map(x=>x.word)).not.toContain('tokenisation');
  expect((await catalog.complete('tokeniz',{language:'en-US'})).map(x=>x.word)).toContain('tokenization');
  await expect(createVocabularyCatalog(async()=> 'auditable\t99\t128\n',{modernVocabulary:true}).lookup('auditable')).rejects.toThrow();
 });
 it('uses specialist pack words only when explicitly enabled and accepted',()=>{
  const addons=[{id:'kailexicon-building',name:'Building',enabled:true,language:'en',words:['downlights','plasterboard'],synonyms:{},replacements:[]},{id:'kailexicon-extended',name:'Extended',enabled:true,language:'en',words:['fabricatedword'],synonyms:{},replacements:[]}];
  const specialist=specialistSuggestionWords(addons);
  expect(specialist).toEqual(['downlights','plasterboard']);
  const dictionary={correct:()=>false,suggest:()=>[]};
  expect(spellingFindings('downlghts',dictionary,{accepted:['downlights'],specialist})[0].suggestions[0]).toBe('downlights');
  expect(spellingFindings('downlghts',dictionary,{specialist})[0].suggestions).not.toContain('downlights');
  expect(specialistSuggestionWords([{...addons[0],enabled:false}])).toEqual([]);
 });
});
