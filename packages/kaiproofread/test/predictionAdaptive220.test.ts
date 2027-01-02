import { readFileSync,writeFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { createVocabularyCatalog } from '../src/catalog';
const catalog=createVocabularyCatalog(async letter=>readFileSync('public/lexicon/catalog/'+letter+'.tsv','utf8'));
type Counts={positions:number;offered:number;top1:number;top3:number};
const count=():Counts=>({positions:0,offered:0,top1:0,top3:0});
function score(n:Counts,list:string[],actual:string){
  n.positions++;if(list.length)n.offered++;if(list[0]===actual)n.top1++;if(list.slice(0,3).includes(actual))n.top3++;
}
it('measures adaptive next-word prediction against the same external text',async()=>{
  const report=[];
  for(const file of ['pud.json','ewt.json']){
    const source=JSON.parse(readFileSync('packages/kaiproofread/bench/data/'+file,'utf8')).sentences as {text:string}[];
    const legacy=count(),adaptive=count();
    const caches=Array.from({length:2},()=>new Map<string,string[]>());
    const get=async(index:number,key:string,fn:()=>Promise<{word:string}[]>)=>{
      const c=caches[index];if(!c.has(key))c.set(key,(await fn()).map(x=>x.word));return c.get(key)!;
    };
    for(const {text} of source){
      const lower=text.toLowerCase();
      const m=[...lower.matchAll(/(?<![\p{L}\p{N}'’-])[a-z]+(?![\p{L}\p{N}'’-])/gu)];
      const connected=(i:number,j:number)=>i>=0&&j<m.length&&/^[ \t]+$/.test(lower.slice(m[i].index!+m[i][0].length,m[j].index));
      for(let i=1;i<m.length;i++){
        if(!connected(i-1,i))continue;
        let start=i-1;
        while(start>0&&i-start<4&&connected(start-1,start))start--;
        const prior=m.slice(start,i).map(x=>x[0]);
        const previous=prior.join(' '),old=prior.slice(-2).join(' '),actual=m[i][0],opts={language:'en-US' as const,limit:3};
        const a=await get(0,old,()=>catalog.next(old,{...opts,corpus:true}));
        const b=await get(1,previous,()=>catalog.next(previous,{...opts,contextualRank:true}));
        score(legacy,a,actual);score(adaptive,b,actual);

      }
    }
    report.push({file,legacy,adaptive});
  }
  if(process.env.KAI_220_PREDICTION_REPORT)writeFileSync(process.env.KAI_220_PREDICTION_REPORT,JSON.stringify(report,null,2)+'\n');
  if(process.env.KAI_220_BASELINE==='1')return;
  for(const n of report){
    expect(n.adaptive.positions).toBe(n.legacy.positions);
    expect(n.adaptive.top1).toBeGreaterThanOrEqual(n.legacy.top1);
    expect(n.adaptive.top3).toBeGreaterThan(n.legacy.top3);
  }
},180000);
