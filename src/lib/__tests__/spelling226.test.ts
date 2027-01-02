import {expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {handleLanguageRequest,type LanguageReply} from '../languageService';
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/spelling-2.2.6.json','utf8')) as {cases:{text:string;original:string;correction:string}[];controls:string[]};
async function spell(text:string,words:string[]=[]){
 const rows:LanguageReply[]=[];
 await handleLanguageRequest({id:226,op:'spell',text,language:'en-GB',words},r=>rows.push(r));
 expect(rows.some(r=>'error'in r)).toBe(false);return rows.flatMap(r=>'matches'in r?r.matches:[]);
}
it('measures fixed sound-spelling and specialist vocabulary challenge with clean controls',async()=>{
 const results:(typeof data.cases[number]&{detected:boolean;suggestions:string[]})[]=[];
 for(const c of data.cases){const hit=(await spell(c.text)).find(f=>f.offset===c.text.indexOf(c.original)&&f.original===c.original);results.push({...c,detected:!!hit,suggestions:hit?.suggestions??[]});}
 const flags=[];for(const text of data.controls){const findings=await spell(text);if(findings.length)flags.push({text,findings});}
 const totals={cases:results.length,detected:results.filter(x=>x.detected).length,top1:results.filter(x=>x.suggestions[0]===x.correction).length,top4:results.filter(x=>x.suggestions.includes(x.correction)).length};
 if(process.env.KAI_226_SPELL_REPORT)writeFileSync(process.env.KAI_226_SPELL_REPORT,JSON.stringify({totals,results,flags},null,2)+'\n');
 if(process.env.KAI_226_BASELINE==='1')return;
 expect(totals.cases).toBe(40);
 expect(totals.detected).toBe(40);
 expect(totals.top1).toBeGreaterThanOrEqual(23);
 expect(totals.top4).toBeGreaterThanOrEqual(32);
 expect(flags).toEqual([]);
 const baselineFirst=new Set(["nyoomonia", "sykology", "sirkut", "thurmostat", "byurocrasy", "lootenent", "baloony", "akwarium", "prosedger", "konfurmashun", "karbureter", "mikroskope", "skematick", "sentrifuge", "aknowledjment", "kilowat", "spachula", "tektonik", "prefabrikated", "nomerikal", "authentikashun"]);
 const baselineTopFour=new Set(["nyoomonia", "sykology", "rythem", "sirkut", "thurmostat", "shampayn", "feesh", "byurocrasy", "lootenent", "biskit", "baloony", "omm", "akwarium", "prosedger", "konfurmashun", "karbureter", "mikroskope", "skematick", "sentrifuge", "aknowledjment", "kilowat", "spachula", "tektonik", "prefabrikated", "nomerikal", "authentikashun"]);
 for(const row of results){
  if(baselineFirst.has(row.original))expect(row.suggestions[0],row.original).toBe(row.correction);
  if(baselineTopFour.has(row.original))expect(row.suggestions,row.original).toContain(row.correction);
 }
},120000);
