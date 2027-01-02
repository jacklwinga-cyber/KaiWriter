import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {createThesaurus,createVocabularyCatalog,reviewInflectedAlternatives} from '../src/index';
import type {ThesaurusEntry} from '../src/lexicon';
const thesaurus=createThesaurus(async key=>JSON.parse(readFileSync('public/lexicon/thesaurus/'+key+'.json','utf8')));
const catalog=createVocabularyCatalog(async key=>readFileSync('public/lexicon/catalog/'+key+'.tsv','utf8'),{modernVocabulary:true});
const known=async (word:string)=>(await catalog.lookup(word))?.dictionaryLanguages.includes('en-GB')??false;
it('preserves noun number, verb tense and adjective degree using shipped dictionary forms',async()=>{
 const examples:[string,string,string][]=[
  ['assistants','assistant','helpers'],['invoices','invoice','bills'],
  ['repairing','repair','mending'],['repaired','repair','fixed'],
  ['assisting','assist','helping'],['helped','help','assisted'],
  ['happier','happy','brighter'],['easier','easy','simpler'],
  ['wrote','write','composed'],
 ];
 for(const [word,base,expected] of examples){
  const entry=await thesaurus.lookUp(word);
  expect(entry?.word,word).toBe(base);
  const before=JSON.stringify(entry);
  const result=await reviewInflectedAlternatives(entry!,word,known);
  expect(result.flatMap(x=>x.words),word).toContain(expected);
  for(const r of result)for(const w of r.words)expect(await known(w),w).toBe(true);
  expect(JSON.stringify(entry)).toBe(before);
 }
});
it('abstains on unknown words, unsupported endings, multiple accepted spellings and multiword guesses',async()=>{
 const entry:ThesaurusEntry={word:'repair',senses:[{pos:'v',gloss:'restore',synonyms:['travel','restore','fix up','madeupword'],antonyms:[],broader:[]}]};
 const accepted=new Set(['repaired','travelled','traveled','restored','fix uped']);
 expect(await reviewInflectedAlternatives(entry,'repaired',async w=>accepted.has(w))).toEqual([{senseIndex:0,form:'past-or-participle',words:['restored']}]);
 expect(await reviewInflectedAlternatives(entry,'repaired',async()=>false)).toEqual([]);
 expect(await reviewInflectedAlternatives(entry,'repairer',async()=>true)).toEqual([]);
 expect(await reviewInflectedAlternatives(entry,'repair',async()=>true)).toEqual([]);
 // A source past tense that is also a participle must not suggest a verb
 // whose two forms differ (e.g. helped -> gave/given).
 const help:ThesaurusEntry={word:'help',senses:[{pos:'v',gloss:'assist',synonyms:['give','assist'],antonyms:[],broader:[]}]};
 expect(await reviewInflectedAlternatives(help,'helped',async()=>true)).toEqual([{senseIndex:0,form:'past-or-participle',words:['assisted']}]);
});
it('uses exact locale dictionary confirmation rather than accepting a plausible variant',async()=>{
 const entry:ThesaurusEntry={word:'permit',senses:[{pos:'v',gloss:'allow',synonyms:['authorise','authorize'],antonyms:[],broader:[]}]};
 const result=await reviewInflectedAlternatives(entry,'permits',async w=>new Set(['permits','authorises']).has(w));
 expect(result).toEqual([{senseIndex:0,form:'third-person',words:['authorises']}]);
});
