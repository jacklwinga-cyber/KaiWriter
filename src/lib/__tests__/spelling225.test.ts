import {expect,it} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {handleLanguageRequest,type LanguageReply} from '../languageService';
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/spelling-2.2.5.json','utf8')) as {cases:{group:string;text:string;original:string;correction:string}[];controls:string[]};
async function spell(text:string,words:string[]=[]){
 const rows:LanguageReply[]=[];
 await handleLanguageRequest({id:225,op:'spell',text,language:'en-GB',words},r=>rows.push(r));
 expect(rows.some(r=>'error'in r)).toBe(false);return rows.flatMap(r=>'matches'in r?r.matches:[]);
}
it('measures fixed short sound spelling and common typing slips with clean controls',async()=>{
 const results:(typeof data.cases[number]&{detected:boolean;suggestions:string[]})[]=[];
 for(const c of data.cases){const hit=(await spell(c.text)).find(f=>f.offset===c.text.indexOf(c.original)&&f.original===c.original);results.push({...c,detected:!!hit,suggestions:hit?.suggestions??[]});}
 const flags=[];for(const text of data.controls){const findings=await spell(text);if(findings.length)flags.push({text,findings});}
 const totals=Object.fromEntries(['sound','edits','all'].map(group=>{
   const r=results.filter(c=>group==='all'||c.group===group);
   return [group,{cases:r.length,detected:r.filter(x=>x.detected).length,top1:r.filter(x=>x.suggestions[0]===x.correction).length,top4:r.filter(x=>x.suggestions.includes(x.correction)).length}];
 }));
 if(process.env.KAI_225_SPELL_REPORT)writeFileSync(process.env.KAI_225_SPELL_REPORT,JSON.stringify({totals,results,flags},null,2)+'\n');
 if(process.env.KAI_225_BASELINE==='1')return;
 expect(flags).toEqual([]);
 const floors={all:[54,43,45],sound:[28,17,19],edits:[26,26,26]};
 for(const [group,[detected,top1,top4]] of Object.entries(floors)){
   expect(totals[group].cases).toBe(detected);
   expect(totals[group].detected).toBe(detected);
   expect(totals[group].top1).toBeGreaterThanOrEqual(top1);
   expect(totals[group].top4).toBeGreaterThanOrEqual(top4);
 }
 for(const i of [1, 5, 6, 10, 15, 16, 17, 18, 20, 21, 23, 24, 25, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 46, 47, 48, 49, 50, 51, 52, 53])expect(results[i].suggestions[0]).toBe(results[i].correction);
},120000);

it('keeps approved spellings, literals and repeated context decisions separate',async()=>{
 expect(await spell('He demonstrated a lack of nolij about the system.',['nolij'])).toEqual([]);
 expect(await spell('Please contact nolij@example.com. Use `brij` as a code.')).toEqual([]);
 const text='He demonstrated a lack of nolij about the system. The word nolij is a label.';
 const findings=(await spell(text)).filter(f=>f.original==='nolij');
 expect(findings[0]?.suggestions[0]).toBe('knowledge');
 expect(findings[1]?.suggestions[0]).not.toBe('knowledge');
});
