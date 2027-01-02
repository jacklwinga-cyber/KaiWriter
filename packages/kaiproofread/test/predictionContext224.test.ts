import {readFileSync,writeFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {createVocabularyCatalog} from '../src/catalog';
const catalog=createVocabularyCatalog(async letter=>readFileSync('public/lexicon/catalog/'+letter+'.tsv','utf8'));
type Score={positions:number;offered:number;top1:number;top3:number};
const count=():Score=>({positions:0,offered:0,top1:0,top3:0});
function score(s:Score,list:string[],actual:string){s.positions++;if(list.length)s.offered++;if(list[0]===actual)s.top1++;if(list.includes(actual))s.top3++;}
it('evaluates next-word and two-sided completion on fixed external corpus slices',async()=>{
 const report=[];
 for(const file of ['pud.json','ewt.json']){
  const rows=JSON.parse(readFileSync('packages/kaiproofread/bench/data/'+file,'utf8')).sentences as {text:string}[];
  for(const [partition,list] of [['development',rows.slice(0,300)],['held-out',rows.slice(300)]] as const){
   if(process.env.KAI_224_DEV==='1'&&partition==='held-out')continue;
   const scores={next:count(),gap:count(),prefix:count()};
   const memo=new Map<string,string[]>();
   const get=async(key:string,fn:()=>Promise<{word:string}[]>)=>{if(!memo.has(key))memo.set(key,(await fn()).map(x=>x.word));return memo.get(key)!;};
   for(const {text} of list){
    const lower=text.toLowerCase(),m=[...lower.matchAll(/(?<![\p{L}\p{N}'’-])[a-z]+(?![\p{L}\p{N}'’-])/gu)];
    const connected=(i:number,j:number)=>i>=0&&j<m.length&&/^[ \t]+$/.test(lower.slice(m[i].index!+m[i][0].length,m[j].index));
    for(let i=1;i<m.length;i++){
     // Deterministic, predeclared subsample, including unsupported positions.
     if(i%3!==1||!connected(i-1,i))continue;
     let start=i-1;while(start>0&&i-start<4&&connected(start-1,start))start--;
     const previous=m.slice(start,i).map(x=>x[0]).join(' '),actual=m[i][0];
     const opts={language:'en-US' as const,contextualRank:true,limit:3};
     score(scores.next,await get('n:'+previous,()=>catalog.next(previous,opts)),actual);
     if(!connected(i,i+1)||m[i+1][0].length>32)continue;
     const following=m[i+1][0];
     const gapOpts=process.env.KAI_224_BASELINE==='1'?opts:{...opts,following};
     score(scores.gap,await get('g:'+previous+'|'+following,()=>catalog.next(previous,gapOpts)),actual);
     if(actual.length<4||actual.length>24)continue;
     const prefix=actual.slice(0,i%2?2:3);
     const prefixOpts={...gapOpts,previous,corpus:true,frequencyRank:true,includeExact:true};
     score(scores.prefix,await get('p:'+previous+'|'+prefix+'|'+following,()=>catalog.complete(prefix,prefixOpts)),actual);
    }
   }
   report.push({file,partition,scores});
  }
 }
 if(process.env.KAI_224_PREDICTION_REPORT)writeFileSync(process.env.KAI_224_PREDICTION_REPORT,JSON.stringify(report,null,2)+'\n');
 if(process.env.KAI_224_BASELINE==='1')return;
 // Frozen 2.2.3 counts from the identical positions. No loss in coverage
 // or rank accuracy; new right context must improve held-out gap top-3.
 const baseline:Record<string,Record<string,number[]>>={"pud.json/development":{"next":[1519,1245,184,280],"gap":[1283,1056,169,253],"prefix":[785,781,159,412]},"pud.json/held-out":{"next":[3837,2951,570,799],"gap":[3256,2532,521,734],"prefix":[1863,1859,309,779]},"ewt.json/development":{"next":[1746,1419,198,313],"gap":[1488,1244,194,299],"prefix":[811,805,212,444]},"ewt.json/held-out":{"next":[4200,3473,375,696],"gap":[3677,3062,361,662],"prefix":[2028,2021,500,1132]}};
 for(const row of report)for(const [mode,n] of Object.entries(row.scores)){
   const [positions,offered,top1,top3]=baseline[row.file+'/'+row.partition][mode];
   expect(n.positions).toBe(positions);
   expect(n.offered).toBeGreaterThanOrEqual(offered);
   expect(n.top1).toBeGreaterThanOrEqual(top1);
   expect(n.top3).toBeGreaterThanOrEqual(top3);
   if(mode==='gap'&&row.partition==='held-out')expect(n.top3).toBeGreaterThan(top3);
 }
},180000);

it('keeps exact words, locale validation, strong suggestions and explicit boundaries',async()=>{
 const options={language:'en-GB' as const,contextualRank:true,limit:3};
 const exact=await catalog.complete('sweetener',{...options,previous:'a',following:'is',includeExact:true});
 expect(exact[0]?.word).toBe('sweetener');
 const earlier=await catalog.next('please let me',options);
 expect(earlier[0]?.word).toBe('know');
 const gap=await catalog.next('according',{...options,following:'the'});
 expect(gap[0]?.word).toBe('to');
 for(const entry of gap)expect(entry.dictionaryLanguages).toContain('en-GB');
 expect(await catalog.next('qzxwvq',options)).toEqual([]);
 expect(await catalog.next('according',{...options,following:'the report'})).toEqual([]);
 expect(await catalog.complete('col',{...options,following:'red'})).toEqual([]);
 expect(await catalog.next('according',{corpus:true,following:'the'})).toEqual([]);
});
