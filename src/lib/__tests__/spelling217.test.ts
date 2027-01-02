import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
type Dataset = { cases: {text:string; original:string; correction:string; group:string}[]; controls:string[] };
const data: Dataset = JSON.parse(readFileSync('packages/kaiproofread/bench/data/spelling-2.1.7.json','utf8'));
const spell = async(text:string, words:string[]=[])=>{
  const out:LanguageReply[]=[];
  await handleLanguageRequest({id:217,op:'spell',text,language:'en-GB',words},r=>out.push(r));
  expect(out.some(r=>'error' in r)).toBe(false);
  return out.flatMap(r=>'matches' in r?r.matches:[]);
};
it('measures phonetic and multi-letter errors on a fixed authored UK challenge',async()=>{
  const totals:Record<string,{cases:number;detected:number;first:number;top4:number}>={};
  const misses:unknown[]=[], falseFlags:unknown[]=[];
  for(const c of data.cases){
    const offset=c.text.indexOf(c.original);
    const findings=await spell(c.text);
    const hit=findings.find(f=>f.offset===offset&&f.original===c.original);
    const group=totals[c.group]??={cases:0,detected:0,first:0,top4:0};
    group.cases++;
    if(hit)group.detected++;
    if(hit?.suggestions[0]===c.correction)group.first++;
    else misses.push({original:c.original,expected:c.correction,suggestions:hit?.suggestions??[],text:c.text});
    if(hit?.suggestions.slice(0,4).includes(c.correction))group.top4++;
    const clean=c.text.slice(0,offset)+c.correction+c.text.slice(offset+c.original.length);
    const flags=await spell(clean);
    if(flags.length)falseFlags.push({text:clean,flags});
  }
  for(const text of data.controls){const flags=await spell(text); if(flags.length)falseFlags.push({text,flags});}
  const result={totals,clean:data.cases.length+data.controls.length,misses,falseFlags};
  if(process.env.KAI_SPELL217_REPORT)writeFileSync(process.env.KAI_SPELL217_REPORT,JSON.stringify(result,null,2)+'\n');
  if(process.env.KAI_SPELL217_BASELINE==='1')return;
  expect(falseFlags).toEqual([]);
  expect(totals.phonetic).toEqual({cases:22,detected:22,first:20,top4:22});
  expect(totals['multi-edit']).toEqual({cases:16,detected:16,first:16,top4:16});
  expect(await spell('The client requested elektrishun.', ['elektrishun'])).toEqual([]);
},120000);
