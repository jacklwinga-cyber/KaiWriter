import { readFileSync,writeFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { createVocabularyCatalog } from '../src/catalog';
type Score={positions:number;offered:number;top1:number;top3:number};
const catalog=createVocabularyCatalog(async letter=>readFileSync('public/lexicon/catalog/'+letter+'.tsv','utf8'));
it('scores prefix completion on external prose using fixed, disjoint document slices',async()=>{
 const report=[];
 for(const file of ['pud.json','ewt.json']){
  const rows=JSON.parse(readFileSync('packages/kaiproofread/bench/data/'+file,'utf8')).sentences as {text:string}[];
  for(const [partition,list] of [['development',rows.slice(0,300)],['held-out',rows.slice(300)]] as const){
   if(process.env.KAI_221_PREFIX_DEV==='1'&&partition==='held-out')continue;
   const counts:Record<string,Score>={'2':{positions:0,offered:0,top1:0,top3:0},'3':{positions:0,offered:0,top1:0,top3:0}};
   for(const {text} of list){
    const lower=text.toLowerCase(),m=[...lower.matchAll(/(?<![\p{L}\p{N}'’-])[a-z]+(?![\p{L}\p{N}'’-])/gu)];
    const connected=(i:number,j:number)=>i>=0&&/^[ \t]+$/.test(lower.slice(m[i].index!+m[i][0].length,m[j].index));
    for(let i=1;i<m.length;i++){
     if(!connected(i-1,i)||m[i][0].length<4||m[i][0].length>24)continue;
     let start=i-1;while(start>0&&i-start<4&&connected(start-1,start))start--;
     const previous=m.slice(start,i).map(m=>m[0]).join(' '),actual=m[i][0];
     // Two-character and three-character prefixes on separate deterministic
     // positions, rather than counting the same target twice.
     const length=i%2?2:3,prefix=actual.slice(0,length);
     const n=counts[String(length)],candidates=(await catalog.complete(prefix,{language:'en-US',previous,contextualRank:true,corpus:true,frequencyRank:true,includeExact:true,limit:3})).map(x=>x.word);
     n.positions++;if(candidates.length)n.offered++;if(candidates[0]===actual)n.top1++;if(candidates.includes(actual))n.top3++;
    }
   }
   report.push({file,partition,counts});
  }
 }
 if(process.env.KAI_221_PREFIX_REPORT)writeFileSync(process.env.KAI_221_PREFIX_REPORT,JSON.stringify(report,null,2)+'\n');
 // Measured against 2.2.0 before changing the prefix fast path. Preserve
 // observed ranking, including exact words, rather than weakening it to gain speed.
 const baseline:Record<string,Record<string,[number,number,number]>>={
   'pud.json/development':{'2':[1393,155,524],'3':[1310,400,813]},
   'pud.json/held-out':{'2':[3433,346,1037],'3':[3255,768,1747]},
   'ewt.json/development':{'2':[1406,171,576],'3':[1377,469,885]},
   'ewt.json/held-out':{'2':[3502,498,1514],'3':[3251,1138,2141]},
 };
 for(const row of report)for(const prefix of ['2','3']){
   const [positions,top1,top3]=baseline[row.file+'/'+row.partition][prefix];
   expect(row.counts[prefix].positions).toBe(positions);
   expect(row.counts[prefix].top1).toBeGreaterThanOrEqual(top1);
   expect(row.counts[prefix].top3).toBeGreaterThanOrEqual(top3);
 }
},180000);
