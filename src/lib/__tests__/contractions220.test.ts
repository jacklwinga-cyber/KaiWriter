import { readFileSync,writeFileSync } from 'node:fs';
import { expect,it } from 'vitest';
import { handleLanguageRequest,type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import { planFixes } from '../../../packages/kaiproofread/src/fixPlan';
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/contractions-2.2.0.json','utf8')) as {cases:{text:string;original:string;correction:string}[];controls:string[]};
async function check(text:string){
  const out:LanguageReply[]=[];
  await handleLanguageRequest({id:220,op:'document',text,ctx:{language:'en-GB',prefs:DEFAULT_ADVANCED,addons:[],accepted:[],includeSuggestions:false}},r=>out.push(r));
  expect(out.some(r=>'error' in r)).toBe(false);
  return out.flatMap(r=>'issues' in r?r.issues:[]).filter(f=>['grammar','spelling','punctuation'].includes(f.kind));
}
it('measures contextual missing-apostrophe repair, clean twins and ambiguity',async()=>{
  let detected=0,first=0;const misses:unknown[]=[],flags:unknown[]=[];
  for(const c of data.cases){
    const at=c.text.indexOf(c.original);
    const hit=(await check(c.text)).find(f=>f.offset===at&&f.original===c.original);
    if(hit)detected++;
    if(hit?.suggestions[0]?.replaceAll('’',"'")===c.correction)first++;
    else misses.push({...c,suggestions:hit?.suggestions??[]});
    if(hit?.rule?.startsWith('context-contraction-'))expect(planFixes(c.text,[hit],'all').fixes).toEqual([]);
    const clean=c.text.slice(0,at)+c.correction+c.text.slice(at+c.original.length);
    const issues=await check(clean);
    if(issues.length)flags.push({text:clean,issues:issues.map(i=>[i.original,i.rule])});
  }
  for(const text of data.controls){
    const issues=await check(text);
    if(issues.length)flags.push({text,issues:issues.map(i=>[i.original,i.rule])});
  }
  const report={cases:data.cases.length,detected,first,clean:data.cases.length+data.controls.length,misses,flags};
  if(process.env.KAI_220_CONTRACTION_REPORT)writeFileSync(process.env.KAI_220_CONTRACTION_REPORT,JSON.stringify(report,null,2)+'\n');
  if(process.env.KAI_220_BASELINE==='1')return;
  expect(detected).toBe(data.cases.length);
  expect(first).toBe(data.cases.length);
  // The baseline already flags this deliberately broken line; no new control findings.
  expect(flags).toEqual([{text:"I cant\nattend the meeting.",issues:[["cant","nonword-form"],["attend","capital-sentence-start"]]}]);
},120000);
