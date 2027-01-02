import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import { contextualGrammarFindings } from '../../../packages/kaiproofread/src/contextualGrammar';
import { planFixes } from '../../../packages/kaiproofread/src/fixPlan';

type Case={id:string;group:string;text:string;offset:number;original:string;correction:string};
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/contextual-2.2.3.json','utf8')) as {cases:Case[];controls:string[]};
async function check(text:string) {
  const out:LanguageReply[]=[];
  await handleLanguageRequest({id:223,op:'document',text,ctx:{language:'en-GB',prefs:DEFAULT_ADVANCED,addons:[],accepted:[],includeSuggestions:false}},r=>out.push(r));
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
    if(hit?.rule?.startsWith('context-spell-'))expect(planFixes(c.text,[hit],'all').fixes).toEqual([]);
    const clean=c.text.slice(0,c.offset)+c.correction+c.text.slice(c.offset+c.original.length);
    const issues=await check(clean);
    if(issues.length)flags.push({text:clean,issues:issues.map(f=>[f.original,f.rule])});
  }
  for(const text of data.controls){
    const issues=await check(text);
    if(issues.length)flags.push({text,issues:issues.map(f=>[f.original,f.rule])});
  }
  const report={cases:data.cases.length,detected,first,controls:data.cases.length+data.controls.length,counts,misses,flags};
  if(process.env.KAI_223_CONTEXT_REPORT)writeFileSync(process.env.KAI_223_CONTEXT_REPORT,JSON.stringify(report,null,2)+'\n');
  if(process.env.KAI_223_BASELINE==='1')return;
  expect(detected).toBe(48);
  expect(first).toBe(48);
  expect(misses).toEqual([]);
  // These six flags already existed in 2.2.2. No new control flags.
  expect(flags).toEqual([
    {text:'Please switch of\nthe boiler.',issues:[['the','capital-sentence-start']]},
    {text:'Please send it too\nme.',issues:[['me','capital-sentence-start']]},
    {text:'We need too\nsend the invoice.',issues:[['send','capital-sentence-start']]},
    {text:'The box is to\nheavy to lift.',issues:[['heavy','capital-sentence-start']]},
    {text:'We received an email form\nthe client today.',issues:[['the','capital-sentence-start']]},
    {text:'Please switch OF the boiler.',issues:[['OF','confused-word']]},
  ]);
},120000);

it('preserves valid compound document nouns before relative clauses and context boundaries',async()=>{
  for(const text of [
    'We received the invoice form the supplier sent yesterday.',
    'We received the order form the client had signed.',
    'I collected the receipt form the office had prepared.',
    'Their will to succeed was strong.',
    'We need there to be enough space.',
    'I gave the keys to her.',
    'We need too many invoices.',
    'Please use the correct form.',
    'I want too many people to attend.',
    'The plan was to fast to prepare for the test.',
    'The instruction was to slow to make the landing easier.',
  ]){
    const issues=await check(text);
    expect(issues.filter(f=>f.rule?.startsWith('context-spell-'))).toEqual([]);
  }
});

it('reports contextual spelling coverage and unmatched findings on the existing PUD and EWT sets',()=>{
  const report=[];
  for(const name of ['pud','ewt']){
    const samples=JSON.parse(readFileSync('packages/kaiproofread/bench/data/'+name+'.json','utf8')).sentences as {text:string;errors?:{original:string;correction:string}[]}[];
    for(const [partition,rows] of [['development',samples.slice(0,300)],['held-out',samples.slice(300)]] as const){
      let flags=0,exact=0;
      for(const row of rows){
        for(const f of contextualGrammarFindings(row.text,{language:'en-US'}).filter(f=>f.rule.startsWith('context-spell-'))){
          flags++;
          if(row.errors?.some(e=>e.original===f.original&&e.correction===f.suggestions[0]&&row.text.indexOf(e.original)===f.offset))exact++;
        }
      }
      report.push({name,partition,sentences:rows.length,flags,exact,unmatched:flags-exact});
    }
  }
  if(process.env.KAI_223_EXTERNAL_RULE_REPORT)writeFileSync(process.env.KAI_223_EXTERNAL_RULE_REPORT,JSON.stringify(report,null,2)+'\n');
  // This release had zero unmatched additions. Do not require zero true
  // positives: later engines can legitimately improve recall.
  expect(report.reduce((n,r)=>n+r.unmatched,0)).toBe(0);
});
