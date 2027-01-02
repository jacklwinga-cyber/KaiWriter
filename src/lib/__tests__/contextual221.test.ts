import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import { planFixes } from '../../../packages/kaiproofread/src/fixPlan';

type Case={id:string;group:string;text:string;offset:number;original:string;correction:string};
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/contextual-2.2.1.json','utf8')) as {cases:Case[];controls:string[]};
async function check(text:string) {
  const out:LanguageReply[]=[];
  await handleLanguageRequest({id:221,op:'document',text,ctx:{language:'en-GB',prefs:DEFAULT_ADVANCED,addons:[],accepted:[],includeSuggestions:false}},r=>out.push(r));
  expect(out.some(r=>'error' in r)).toBe(false);
  return out.flatMap(r=>'issues' in r?r.issues:[]).filter(f=>['grammar','spelling','punctuation'].includes(f.kind));
}
it('measures real-word and missing-word corrections on frozen authored examples and controls',async()=>{
  const counts:Record<string,{cases:number;first:number}>={};
  const misses:unknown[]=[],flags:unknown[]=[];
  let detected=0,first=0;
  for(const c of data.cases){
    expect(c.text.slice(c.offset,c.offset+c.original.length)).toBe(c.original);
    const hit=(await check(c.text)).find(f=>f.offset===c.offset&&f.original===c.original);
    const n=counts[c.group]??={cases:0,first:0};n.cases++;
    if(hit)detected++;
    if(hit?.suggestions[0]===c.correction){first++;n.first++;}
    else misses.push({...c,suggestions:hit?.suggestions??[]});
    if(hit?.rule?.startsWith('context-reconstruct-'))expect(planFixes(c.text,[hit],'all').fixes).toEqual([]);
    const clean=c.text.slice(0,c.offset)+c.correction+c.text.slice(c.offset+c.original.length);
    const issues=await check(clean);
    if(issues.length)flags.push({text:clean,issues:issues.map(f=>[f.original,f.rule])});
  }
  for(const text of data.controls){
    const issues=await check(text);
    if(issues.length)flags.push({text,issues:issues.map(f=>[f.original,f.rule])});
  }
  const report={cases:data.cases.length,detected,first,controls:data.cases.length+data.controls.length,counts,misses,flags};
  if(process.env.KAI_221_CONTEXT_REPORT)writeFileSync(process.env.KAI_221_CONTEXT_REPORT,JSON.stringify(report,null,2)+'\n');
  if(process.env.KAI_221_BASELINE==='1')return;
  expect(detected).toBe(48);
  expect(first).toBe(48);
  // The two examples can carry another intended meaning; abstention is deliberate.
  expect(misses).toEqual(data.cases.filter(c=>['possessive-4','possessive-10'].includes(c.id)).map(c=>({...c,suggestions:[]})));
  expect(flags).toEqual([
    {text:'I\nwaiting for the delivery.',issues:[['waiting','capital-sentence-start']]},
    {text:'Please bare\nwith us.',issues:[['with','capital-sentence-start']]},
  ]);
},120000);
