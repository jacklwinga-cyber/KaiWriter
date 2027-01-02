import {expect,it,vi} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {handleLanguageRequest,type LanguageReply} from '../languageService';
import {suggestWords} from '../wordSuggestions';
import {clearCorrectionMemory,rememberCompletion} from '../correctionMemory';
import {contextualGrammarFindings} from '../../../packages/kaiproofread/src/contextualGrammar';
import {DEFAULT_ADVANCED} from '../advancedWriting';
const data=JSON.parse(readFileSync('packages/kaiproofread/bench/data/adaptive-2.2.9.json','utf8')) as {spelling:string[][];completion:string[][];wordChoice:string[][];controls:string[]};
it('scores adaptive contextual spelling, word choice, and contradictory remembered word forms',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>new Response(readFileSync('public'+String(input),'utf8'))));
 try {
  const spelling=[];const completion=[];const choice=[];const controls=[];
  for(const [text,original,target] of data.spelling){
   const out:LanguageReply[]=[];await handleLanguageRequest({id:229,op:'spell',text,language:'en-GB',words:[]},r=>out.push(r));
   expect(out.some(r=>'error' in r)).toBe(false);
   const suggestions=out.flatMap(r=>'matches' in r?r.matches:[]).find(f=>f.original===original)?.suggestions??[];
   spelling.push({text,original,target,suggestions,first:suggestions[0]===target,top4:suggestions.includes(target)});
  }
  for(const [prefix,previous,target,remembered] of data.completion){
   clearCorrectionMemory();for(let i=0;i<5;i++)rememberCompletion(remembered,i+1);
   const words=(await suggestWords(prefix,previous,'en-GB',[])).words.map(x=>x.word);
   completion.push({prefix,previous,target,remembered,words,first:words[0]===target,top4:words.slice(0,4).includes(target)});
  }
  for(const [text,original,target] of data.wordChoice){
   const out:LanguageReply[]=[];await handleLanguageRequest({id:229,op:'document',text,ctx:{language:'en-GB',prefs:DEFAULT_ADVANCED,addons:[],accepted:[],includeSuggestions:false}},r=>out.push(r));
   const hit=out.flatMap(r=>'issues' in r?r.issues:[]).find(f=>f.original===original&&f.suggestions.includes(target));
   choice.push({text,target,found:!!hit});
  }
  for(const text of data.controls)for(const f of contextualGrammarFindings(text))if(/advice|advise|affect|effect/i.test(f.original))controls.push({text,rule:f.rule,original:f.original});
  const totals={spelling:spelling.length,first:spelling.filter(x=>x.first).length,top4:spelling.filter(x=>x.top4).length,completion:completion.length,completionFirst:completion.filter(x=>x.first).length,completionTop4:completion.filter(x=>x.top4).length,wordChoice:choice.length,choiceFound:choice.filter(x=>x.found).length,controls:controls.length};
  if(process.env.KAI_229_REPORT)writeFileSync(process.env.KAI_229_REPORT,JSON.stringify({totals,spelling,completion,choice,controls},null,2)+'\n');
  if(process.env.KAI_229_BASELINE!=='1'){expect(totals.completionFirst).toBeGreaterThanOrEqual(10);expect(totals.choiceFound).toBeGreaterThanOrEqual(5);expect(totals.controls).toBe(0);expect(totals.first).toBeGreaterThanOrEqual(10);}
 }finally{clearCorrectionMemory();vi.unstubAllGlobals();}
},120000);

it('does not let a conflicting remembered correction override the supported use in a sentence',async()=>{
 const rememberedCorrections=[{typo:'advce',word:'advice',last:100}];
 for(const [text,target] of [['Please advce the client about the repair.','advise'],['We received helpful advce from the consultant.','advice']]){
  const rows:LanguageReply[]=[];await handleLanguageRequest({id:329,op:'spell',text,language:'en-GB',words:[],rememberedCorrections},r=>rows.push(r));
  const hit=rows.flatMap(r=>'matches'in r?r.matches:[]).find(f=>f.original==='advce');
  expect(hit?.suggestions[0],text).toBe(target);
  expect(hit?.contextualFirst,text).toBe(true);
 }
});
