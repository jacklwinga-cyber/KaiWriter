import { it, expect, vi } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { contextualGrammarFindings } from '../../../packages/kaiproofread/src/contextualGrammar';
import { localRewrite } from '../../../packages/kaiproofread/src/localRewrite';
import { createVocabularyCatalog } from '../../../packages/kaiproofread/src/catalog';
import { handleLanguageRequest, type LanguageReply } from '../languageService';
import { DEFAULT_ADVANCED } from '../advancedWriting';
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/language-2.3.0.json','utf8')) as {
  grammar:string[][];controls:string[];prediction:string[][];
};
const newRules=new Set(['context-professional-perfect','context-responsible-for','context-comparison-than','context-copy-of-document']);
it('scores frozen contextual examples, keeps ambiguous clinical pairs unchanged, and verifies care/business predictions in the real catalogue',async()=>{
  const grammar=[],misses=[];
  for (const [text,original,expected] of data.grammar) {
    const hits=contextualGrammarFindings(text);
    const found=hits.some(f=>f.original===original&&f.suggestions.includes(expected));
    grammar.push({text,found});
    if(!found)misses.push(text);
    // New rules are explicitly review-only and their ranges are exact.
    for(const f of hits.filter(f=>newRules.has(f.rule))){
      expect(f.reviewOnly).toBe(true);expect(text.slice(f.offset,f.offset+f.length)).toBe(f.original);
    }
  }
  expect(grammar.filter(x=>x.found).length).toBe(14);
  expect(misses).toEqual(data.grammar.slice(-2).map(x=>x[0]));
  for(const text of data.controls)expect(contextualGrammarFindings(text).filter(f=>newRules.has(f.rule)),text).toEqual([]);
  const catalog=createVocabularyCatalog(async letter=>readFileSync('public/lexicon/catalog/'+letter+'.tsv','utf8'));
  const prediction=[];
  for(const [previous,expected] of data.prediction){
    const matches=await catalog.contextualNext(previous,{language:'en-GB',limit:8});
    expect(matches.suggestions[0]?.word,previous).toBe(expected);
    prediction.push({previous,expected,first:matches.suggestions[0]?.word});
  }
  // Ensure the new grammar and spelling rank make it through the real app worker.
  vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>new Response(readFileSync('public'+String(input),'utf8'))));
  try{
    const out:LanguageReply[]=[];
    await handleLanguageRequest({id:230,op:'document',text:'The care worker has already went home.',ctx:{language:'en-GB',prefs:DEFAULT_ADVANCED,addons:[],accepted:[],includeSuggestions:false}},r=>out.push(r));
    expect(out.flatMap(r=>'issues'in r?r.issues:[]).some(f=>f.original==='went'&&f.suggestions.includes('gone'))).toBe(true);
    const spelling=[];
    for(const [text,original,expected] of [
      ['The formal referel letter was filed.','referel','referral'],
      ['The staff supervison record was filed.','supervison','supervision'],
      ['The staff indction training was completed.','indction','induction'],
      ['The work comletion certificate was issued.','comletion','completion'],
    ]){
      const rows:LanguageReply[]=[];
      await handleLanguageRequest({id:231,op:'spell',text,language:'en-GB',words:[]},r=>rows.push(r));
      const finding=rows.flatMap(r=>'matches'in r?r.matches:[]).find(f=>f.original===original);
      expect(finding?.suggestions[0],text).toBe(expected);
      spelling.push({text,expected,first:finding?.suggestions[0]});
    }
    if(process.env.KAI_230_REPORT)writeFileSync(process.env.KAI_230_REPORT,JSON.stringify({grammar,misses,prediction,spelling,controls:data.controls.length},null,2));
  }finally{vi.unstubAllGlobals();}
},120000);

it('local rewrite keeps exact facts and negation, produces auditable range edits, and is idempotent',()=>{
  const original='In order to contact Ms Green, we will not pay £125 prior to Monday. At the present time, we check the records on a daily basis.';
  const result=localRewrite(original,'concise');
  expect(result.rewrite).toBe('To contact Ms Green, we will not pay £125 before Monday. Now, we check the records daily.');
  for(const e of result.edits)expect(original.slice(e.offset,e.offset+e.length)).toBe(e.original);
  expect(localRewrite(result.rewrite,'concise').unchanged).toBe(true);
  expect(localRewrite('We got in touch with the customer.','professional').rewrite).toBe('We contacted the customer.');
});
it('abstains on quotations, unsupported languages and preserves literal spans and line breaks',()=>{
  for(const text of ['She said "in order to help".','“Due to the fact that it is closed.”','The phrase is \'in order to\'.'])
    expect(localRewrite(text,'improve').rewrite).toBe(text);
  expect(localRewrite('in order to help','improve','fr').unchanged).toBe(true);
  expect(localRewrite('Use `in order to` in the example.\nIn order to help, email team@example.com.','improve').rewrite)
    .toBe('Use `in order to` in the example.\nTo help, email team@example.com.');
  expect(localRewrite('In the absence of consent, do not proceed.','concise').unchanged).toBe(true);
  expect(()=>localRewrite('x'.repeat(6001),'improve')).toThrow();
});

it('adds curated UK care vocabulary and keeps new clinical forms out of review candidates',()=>{
  const pack=JSON.parse(readFileSync('public/lexicon/packs/care.json','utf8')) as {count:number;language:string;words:string[];reviewWords:string[]};
  expect(pack.count).toBe(273);
  expect(new Set(pack.words).size).toBe(273);
  expect(pack.language).toBe('en-GB');
  for(const word of ['debriefing','keyworker','trauma-informed','self-neglect','co-ordination','caseload'])
    expect(pack.reviewWords).toContain(word);
  for(const word of ['dyspnoea','hypoxaemia','debridement','dysphonia','anaphylaxis','orthopnoea']){
    expect(pack.words).toContain(word);expect(pack.reviewWords).not.toContain(word);
  }
});

it('does not flag the new rules inside multi-sentence quotations, but checks later prose',()=>{
  const text='She wrote: “First note. The care worker has already went home. Another note.”\nThe customer has just gave us feedback.';
  const findings=contextualGrammarFindings(text).filter(f=>newRules.has(f.rule));
  expect(findings.map(f=>f.original)).toEqual(['gave']);
  expect(contextualGrammarFindings('She wrote: "First note. The care worker has already went home.').filter(f=>newRules.has(f.rule))).toEqual([]);
});
