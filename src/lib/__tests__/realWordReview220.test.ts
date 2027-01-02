import { readFileSync,writeFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { dictionaryFor } from '../languageService';
import { contextualWordReviewFindings } from '../../../packages/kaiproofread/src/realWordReview';
it('reports optional statistical review coverage and false alarms on external text',async()=>{
  const dictionary=await dictionaryFor('en-US');
  const results=[];
  for(const name of ['pud','ewt']){
    const samples=JSON.parse(readFileSync(`packages/kaiproofread/bench/data/${name}.json`,'utf8')).sentences as {text:string;errors?:{original:string;correction:string}[]}[];
    for(const [partition,rows] of [['development',samples.slice(0,300)],['held-out',samples.slice(300)]] as const){
      let flags=0,exact=0,labelled=0;const examples:unknown[]=[];
      for(const row of rows){
        labelled+=row.errors?.length??0;
        for(const f of contextualWordReviewFindings(row.text,dictionary,{language:'en-US'})){
          flags++;
          const match=row.errors?.some(e=>e.original===f.original&&e.correction.toLowerCase()===f.suggestions[0]&&row.text.indexOf(e.original)===f.offset);
          if(match)exact++;
          else if(examples.length<12)examples.push({original:f.original,suggestion:f.suggestions[0]});
        }
      }
      results.push({name,partition,sentences:rows.length,labelled,flags,exact,unmatched:flags-exact,examples});
    }
  }
  if(process.env.KAI_220_WORD_REVIEW_REPORT)writeFileSync(process.env.KAI_220_WORD_REVIEW_REPORT,JSON.stringify(results,null,2)+'\n');
  expect(results.reduce((n,r)=>n+r.exact,0)).toBeGreaterThan(0);
  expect(results.filter(r=>r.name==='pud').reduce((n,r)=>n+r.flags,0)).toBeLessThan(20);
},120000);
