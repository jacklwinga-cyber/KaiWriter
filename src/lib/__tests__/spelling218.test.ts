import { readFileSync, writeFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
import { planFixes } from '../../../packages/kaiproofread/src/fixPlan';

type Dataset = { cases: {text:string; original:string; correction:string; group:string}[]; controls:string[] };
const dataset: Dataset = JSON.parse(readFileSync('packages/kaiproofread/bench/data/contextual-2.1.8.json','utf8'));
async function check(text: string) {
  const out: LanguageReply[] = [];
  await handleLanguageRequest({ id:218, op:'document', text, ctx:{language:'en-GB',prefs:DEFAULT_ADVANCED,addons:[],accepted:[],includeSuggestions:false} }, r => out.push(r));
  expect(out.some(r=>'error' in r)).toBe(false);
  return out.flatMap(r=>'issues' in r?r.issues:[]).filter(f=>f.kind==='spelling'||f.kind==='grammar'||f.kind==='punctuation');
}
describe('2.1.8 UK contextual spelling challenge (authored, not independent)',()=>{
  it('measures detection, first choice, false alarms, and review-only contextual findings',async()=>{
    const totals:Record<string,{cases:number;detected:number;first:number;top4:number}> = {};
    const misses:unknown[] = [], falseFlags:unknown[] = [];
    for(const c of dataset.cases){
      const offset=c.text.indexOf(c.original);
      expect(offset).toBeGreaterThanOrEqual(0);
      const list=await check(c.text);
      const hit=list.find(f=>f.offset===offset && f.original===c.original);
      const group=totals[c.group]??={cases:0,detected:0,first:0,top4:0};
      group.cases++;
      if(hit)group.detected++;
      if(hit?.suggestions[0]===c.correction)group.first++;else misses.push({original:c.original, text:c.text, suggestions:hit?.suggestions??[]});
      if(hit?.suggestions.slice(0,4).includes(c.correction))group.top4++;
      if(c.group==='contextual' && hit) {
        expect(hit.rule).toMatch(/^context-spell-/);
        expect(planFixes(c.text,[hit],'all').fixes).toEqual([]);
      }
      const twin=c.text.slice(0,offset)+c.correction+c.text.slice(offset+c.original.length);
      const flags=await check(twin);
      if(flags.length)falseFlags.push({text:twin, flags:flags.map(f=>[f.original,f.rule])});
    }
    for(const text of dataset.controls){
      const flags=await check(text);
      if(flags.length)falseFlags.push({text, flags:flags.map(f=>[f.original,f.rule])});
    }
    const result={totals,clean:dataset.cases.length+dataset.controls.length,misses,falseFlags};
    if(process.env.KAI_SPELL218_REPORT)writeFileSync(process.env.KAI_SPELL218_REPORT,JSON.stringify(result,null,2)+'\n');
    if(process.env.KAI_SPELL218_BASELINE==='1')return;
    // Two authored insure/ensure labels are usage preferences, not reliable
    // errors in every English dialect. Keep them in the denominator and abstain.
    expect(totals.contextual).toEqual({cases:24,detected:22,first:22,top4:22});
    expect(misses.map(m=>(m as {original:string}).original)).toEqual(['insure','insure']);
    expect(totals['context-ranked'].detected).toBe(totals['context-ranked'].cases);
    expect(totals['context-ranked'].first).toBe(18);
    expect(totals['context-ranked'].top4).toBe(18);
    // The unchanged line-start capitalization heuristic is independently
    // tracked; never silently remove these clean controls to claim zero.
    expect(falseFlags).toEqual([
      {text:'Please precede\nwith a short introduction.',flags:[['with','capital-sentence-start']]},
      {text:'Please precede\nwith the introduction.',flags:[['with','capital-sentence-start']]},
    ]);
  },120000);
});
