import {beforeAll,expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {lookUpWithContext,setThesaurusLoader} from '../thesaurus';
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/thesaurus-2.2.8.json','utf8')) as {cases:[string,string,string,string][];controls:[string,string][]};
beforeAll(()=>setThesaurusLoader(async key=>JSON.parse(readFileSync('public/lexicon/thesaurus/'+key+'.json','utf8'))));
it('measures natural professional meanings and context abstention with the actual shipped WordNet shards',async()=>{
 const cases=[];const controls=[];
 for(const [domain,text,word,gloss] of data.cases){
  const result=await lookUpWithContext(word,text,text.indexOf(word));const first=result.entry?.senses[0]?.gloss??'';
  cases.push({domain,text,word,gloss,first,correct:first.startsWith(gloss),claimed:result.contextMatch});
 }
 for(const [word,text] of data.controls){
  const result=await lookUpWithContext(word,text,text.indexOf(word));
  controls.push({word,text,claimed:result.contextMatch,first:result.entry?.senses[0]?.gloss});
 }
 const totals={cases:cases.length,correct:cases.filter(x=>x.correct).length,claims:cases.filter(x=>x.claimed).length,correctClaims:cases.filter(x=>x.correct&&x.claimed).length,falseClaims:cases.filter(x=>!x.correct&&x.claimed).length,controls:controls.length,controlClaims:controls.filter(x=>x.claimed).length};
 if(process.env.KAI_228_REPORT)writeFileSync(process.env.KAI_228_REPORT,JSON.stringify({totals,cases,controls},null,2)+'\n');
 if(process.env.KAI_228_BASELINE!=='1'){
  expect(totals.correct).toBeGreaterThanOrEqual(28);
  expect(totals.falseClaims).toBe(0);
  expect(totals.controlClaims).toBe(0);
 }
},120000);

it('bounds evidence to the selected sentence and abstains for word fragments, masked spans or stale offsets',async()=>{
 for(const [word,text,at] of [
  ['bank','The banked customer has a savings account with money.',4],
  ['bank','The `bank` customer has a savings account with money.',5],
  ['bank','The bank opened a savings account for a customer.',0],
  ['bank','The bank was mentioned. A customer had a savings account.',4],
 ] as const){expect((await lookUpWithContext(word,text,at)).contextMatch,text).toBe(false);}
});

it('offers same-form alternatives with the real KaiWriter catalog and does not invent absent source senses',async()=>{
 const {vi}=await import('vitest');
 const requests:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async (input:RequestInfo|URL)=>{
  const path=String(input);requests.push(path);
  expect(path).toMatch(/^\/lexicon\/catalog\/[a-z]\.tsv$/);
  return new Response(readFileSync('public'+path,'utf8'));
 }));
 try{
  const text='The assistants completed their notes.';
  const result=await lookUpWithContext('assistants',text,text.indexOf('assistants'),'en-GB');
  expect(result.entry?.word).toBe('assistant');
  expect(result.inflectedAlternatives?.flatMap(x=>x.words)).toContain('helpers');
  expect(result.entry?.senses[0].synonyms).toContain('helper');
  expect(requests.length).toBeGreaterThan(0);
 }finally{vi.unstubAllGlobals();}
});

// Additional transfer examples authored after the profiles were frozen.
// No retuning based on these cases; report abstention separately.
it('records transfer to new sentence constructions without treating an abstention as a false claim',async()=>{
 const examples=[
  ['The customer asked which bank branch held the deposit.','bank','a financial institution'],
  ['A bracket can support the weight of the ceiling.','support','be the physical support'],
  ['The ward admitted a patient for treatment.','patient','a person who requires medical care'],
  ['On the plan drawing, the extension dimensions are marked.','plan','scale drawing'],
  ['Before the night shift, the carer read the notes.','shift','the time period during which you are at work'],
  ['The electrician measured the current in the cable in amperes.','current','a flow of electricity'],
  ['The supplier signed the contract after discussing the terms.','contract','a binding agreement'],
  ['Please seal the opening to prevent water entering.','seal','make tight'],
  ['The accountant checked the audit evidence during the review of financial statements.','review','(accounting) a service'],
  ['Her draft of the letter is ready for editing.','draft','any of the various versions'],
 ] as const;
 const results=[];
 for(const [text,word,gloss] of examples){
  const r=await lookUpWithContext(word,text,text.indexOf(word));
  results.push({text,word,correct:r.entry?.senses[0]?.gloss.startsWith(gloss)??false,claimed:r.contextMatch});
 }
 const totals={cases:results.length,correct:results.filter(r=>r.correct).length,correctClaims:results.filter(r=>r.correct&&r.claimed).length,falseClaims:results.filter(r=>!r.correct&&r.claimed).length};
 if(process.env.KAI_228_TRANSFER_REPORT)writeFileSync(process.env.KAI_228_TRANSFER_REPORT,JSON.stringify({totals,results},null,2)+'\n');
 expect(totals.falseClaims).toBe(0);
 expect(totals.correctClaims).toBeGreaterThanOrEqual(7);
},120000);
