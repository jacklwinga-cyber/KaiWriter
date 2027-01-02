import {expect,it,vi} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {handleLanguageRequest,type LanguageReply} from '../languageService';
type Dataset={valid:[string,string,string][];errors:[string,string,string,string][]};
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/vocabulary-2.2.7.json','utf8')) as Dataset;
async function spell(text:string,language:string){
 const replies:LanguageReply[]=[];
 await handleLanguageRequest({id:227,op:'spell',text,language,words:[]},r=>replies.push(r));
 expect(replies.some(x=>'error'in x)).toBe(false);
 return replies.flatMap(r=>'matches'in r?r.matches:[]);
}
it('measures modern professional terminology and nearby real spelling mistakes',async()=>{
 const valid=[];for(const [language,text,word] of data.valid){
  const matches=await spell(text,language);
  valid.push({language,text,word,flagged:matches.some(x=>x.original===word),other:matches.filter(x=>x.original!==word).map(x=>x.original)});
 }
 const errors=[];for(const [language,text,word,correction] of data.errors){
  const hit=(await spell(text,language)).find(x=>x.offset===text.indexOf(word)&&x.original===word);
  errors.push({language,text,word,correction,detected:!!hit,suggestions:hit?.suggestions??[]});
 }
 const totals={valid:valid.length,validFlagged:valid.filter(x=>x.flagged).length,errors:errors.length,detected:errors.filter(x=>x.detected).length,first:errors.filter(x=>x.suggestions[0]===x.correction).length,top4:errors.filter(x=>x.suggestions.includes(x.correction)).length};
 if(process.env.KAI_227_VOCAB_REPORT)writeFileSync(process.env.KAI_227_VOCAB_REPORT,JSON.stringify({totals,valid,errors},null,2)+'\n');
 expect(totals.valid).toBe(48);
 expect(totals.errors).toBe(20);
 expect(totals.validFlagged).toBe(0);
 expect(totals.detected).toBe(20);
 expect(totals.first).toBeGreaterThanOrEqual(19);
 expect(totals.top4).toBeGreaterThanOrEqual(19);
 for(const row of errors.filter(x=>['invoce','plasterbaord','recieve','contactor','definately','sweetner','completly'].includes(x.word)))expect(row.suggestions[0],row.word).toBe(row.correction);
},120000);

it('exposes approved modern forms through the real KaiWriter word suggestion path',async()=>{
 const fetchLocal=vi.fn(async (input:RequestInfo|URL)=>{
  const path=String(input);
  expect(path).toMatch(/^\/lexicon\/catalog\/[a-z]\.tsv$/);
  return new Response(readFileSync('public'+path,'utf8'));
 });
 vi.stubGlobal('fetch',fetchLocal);
 try{
  const {suggestWords}=await import('../wordSuggestions');
  const result=await suggestWords('auditable','','en-GB',[]);
  expect(result.dictionaryUnavailable).toBe(false);
  expect(result.words[0].word).toBe('auditable');
  const us=await suggestWords('tokeniz','','en-US',[]);
  expect(us.words.map(w=>w.word)).toContain('tokenization');
  expect(fetchLocal).toHaveBeenCalled();
 }finally{vi.unstubAllGlobals();}
});
