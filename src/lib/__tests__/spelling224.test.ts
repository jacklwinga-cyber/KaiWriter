import {expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {handleLanguageRequest,type LanguageReply} from '../languageService';
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/spelling-2.2.4.json','utf8')) as {cases:{text:string;original:string;correction:string}[];controls:string[]};
async function spell(text:string){
 const rows:LanguageReply[]=[];await handleLanguageRequest({id:224,op:'spell',text,language:'en-GB',words:[]},r=>rows.push(r));
 expect(rows.some(r=>'error'in r)).toBe(false);return rows.flatMap(r=>'matches'in r?r.matches:[]);
}
it('scores fixed severe spelling challenge and clean controls',async()=>{
 const results=[];
 for(const c of data.cases){const hit=(await spell(c.text)).find(f=>f.offset===c.text.indexOf(c.original)&&f.original===c.original);results.push({...c,detected:!!hit,suggestions:hit?.suggestions??[]});}
 const flags=[];for(const text of data.controls){const findings=await spell(text);if(findings.length)flags.push({text,findings});}
 const totals={cases:results.length,detected:results.filter(x=>x.detected).length,top1:results.filter(x=>x.suggestions[0]===x.correction).length,top4:results.filter(x=>x.suggestions.includes(x.correction)).length};
 if(process.env.KAI_224_SPELL_REPORT)writeFileSync(process.env.KAI_224_SPELL_REPORT,JSON.stringify({totals,results,flags},null,2)+'\n');
 if(process.env.KAI_224_BASELINE==='1')return;
 expect(flags).toEqual([]);
 expect(totals.detected).toBe(24);
 expect(totals.top1).toBeGreaterThanOrEqual(23);
 expect(totals.top4).toBeGreaterThanOrEqual(23);
 for(const result of results.filter(r=>!['recomendasun','exajerashun','nolij','komunikashun'].includes(r.original)))expect(result.suggestions[0]).toBe(result.correction);
},120000);
