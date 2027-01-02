import {expect,it,vi} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {suggestWords} from '../wordSuggestions';
const {predictions}=JSON.parse(readFileSync('packages/kaiproofread/bench/data/thesaurus-2.2.8.json','utf8')) as {predictions:[string,string,string,string][]};
it('measures safe professional phrase completion through the shipped suggestion path',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>new Response(readFileSync('public'+String(input),'utf8'))));
 try{
  const rows=[];
  for(const [prefix,previous,following,target] of predictions){
   const result=await suggestWords(prefix,previous,'en-GB',[],[],following);
   const words=result.words.map(w=>w.word);
   rows.push({prefix,previous,following,target,words,first:words[0]===target,top4:words.slice(0,4).includes(target)});
  }
  const totals={cases:rows.length,first:rows.filter(x=>x.first).length,top4:rows.filter(x=>x.top4).length};
  if(process.env.KAI_228_PREDICTION_REPORT)writeFileSync(process.env.KAI_228_PREDICTION_REPORT,JSON.stringify({totals,rows},null,2)+'\n');
  if(process.env.KAI_228_BASELINE!=='1'){expect(totals.first).toBeGreaterThanOrEqual(15);expect(totals.top4).toBe(rows.length);}
 }finally{vi.unstubAllGlobals();}
});
