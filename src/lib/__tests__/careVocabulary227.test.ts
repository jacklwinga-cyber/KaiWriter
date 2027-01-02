import {expect,it,vi} from 'vitest';
import {readFileSync,writeFileSync} from 'node:fs';
import {handleLanguageRequest,type LanguageReply} from '../languageService';
import {DEFAULT_ADVANCED} from '../advancedWriting';
import {CARE_REVIEW_TERMS} from '../careReviewWords';
import {withSubjectPack,specialistSuggestionWords,packForWord} from '../subjectPacks';

const valid = [
 'reablement','domiciliary','safeguarding','continence','incontinence','caregiver','caregivers','healthcare','multidisciplinary','neurodivergent','neurotypical','individualised','personalised','de-escalation','telecare','telehealth','wellbeing','handover','hoisting','enablement','deconditioning','dysphagia','catheterisation','gastrostomy','ileostomy','urostomy','polypharmacy','comorbidity','comorbidities','hypoglycaemia','haemorrhagic','immunisation','physiotherapy','disorientated','nebuliser','resuscitation','rehydration','postural','peristomal','suprapubic','tracheostomy','nonverbal','telemedicine','postoperative'
];
const errors = [
 ['reablment','reablement'],['domicilary','domiciliary'],['safegaurding','safeguarding'],['multidiciplinary','multidisciplinary'],['individulised','individualised'],['personlised','personalised'],['wellbieng','wellbeing'],['handvoer','handover'],['hoisitng','hoisting'],['supprt','support'],['helthcare','healthcare'],['caregivver','caregiver'],['telemedcine','telemedicine'],['documantation','documentation']
];
const baseline=process.env.KAI_CARE_BASELINE==='1';
const load=async(url:string)=>JSON.parse(readFileSync('public'+url,'utf8'));
async function matches(text:string,words:string[],specialist:string[],language='en-GB'){
 const replies:LanguageReply[]=[];
 await handleLanguageRequest({id:228,op:'spell',text,language,words,specialist},r=>replies.push(r));
 expect(replies.some(x=>'error'in x)).toBe(false);
 return replies.flatMap(r=>'matches'in r?r.matches:[]);
}
it('measures UK care vocabulary and care documentation misspellings through the worker',async()=>{
 const packs=baseline?[]:await withSubjectPack([],'care',load);
 const words=packs.flatMap(p=>p.words),specialist=specialistSuggestionWords(packs);
 const correct=[];const incorrect=[];
 for(const word of valid){const m=await matches(word,words,specialist);correct.push({word,flagged:m.length>0});}
 for(const [word,target] of errors){const m=await matches(word,words,specialist);const hit=m.find(x=>x.original===word);incorrect.push({word,target,detected:!!hit,suggestions:hit?.suggestions??[]});}
 const totals={valid:valid.length,flagged:correct.filter(x=>x.flagged).length,errors:errors.length,detected:incorrect.filter(x=>x.detected).length,first:incorrect.filter(x=>x.suggestions[0]===x.target).length,top4:incorrect.filter(x=>x.suggestions.includes(x.target)).length};
 if(process.env.KAI_CARE_REPORT)writeFileSync(process.env.KAI_CARE_REPORT,JSON.stringify({totals,correct,incorrect},null,2)+'\n');
 if(!baseline){expect(totals.flagged).toBe(0);expect(totals.detected).toBe(errors.length);expect(totals.first).toBe(errors.length);expect(specialist).not.toContain('hypoglycaemia');expect(specialist).not.toContain('dysphagia');expect(specialist).not.toContain('polypharmacy');expect(incorrect.find(e=>e.word==='reablment')?.suggestions[0]).toBe('reablement');}
},120000);

it('offers the UK pack only in its locale and completes real care terms without using a network service',async()=>{
 if(baseline)return;
 const packs=await withSubjectPack([],'care',load);
 expect(packs[0].language).toBe('en-GB');
 expect(specialistSuggestionWords([{...packs[0],enabled:false}])).toEqual([]);
 expect((await packForWord('reablement',[],load,'en-GB'))?.id).toBe('care');
 expect((await packForWord('reablement',[],load,'en-US'))?.id).not.toBe('care');
 const fetchLocal=vi.fn(async (input:RequestInfo|URL)=>new Response(readFileSync('public'+String(input),'utf8')));
 vi.stubGlobal('fetch',fetchLocal);
 try{
  const {suggestWords}=await import('../wordSuggestions');
  const result=await suggestWords('reable','','en-GB',[],packs[0].words);
  expect(result.words[0]).toMatchObject({word:'reablement',source:'pack'});
  expect((await suggestWords('catheteris','','en-GB',[],packs[0].words)).words.map(w=>w.word)).toContain('catheterisation');
  expect((await suggestWords('','health and social','en-GB',[])).words[0].word).toBe('care');
  expect((await suggestWords('','care and support','en-GB',[])).words.map(w=>w.word)).toContain('plan');
  expect((await suggestWords('','nutrition and','en-GB',[])).words.map(w=>w.word)).toContain('hydration');
 }finally{vi.unstubAllGlobals();}
});

it('checks a whole care document without treating clinical vocabulary as medical advice',async()=>{
 if(baseline)return;
 const packs=await withSubjectPack([],'care',load);
 const pack=await load('/lexicon/packs/care.json');
 expect(CARE_REVIEW_TERMS).toEqual(pack.reviewWords);
 const text='The reablement team reviewed the care plan. The handover records the catheterisation and wellbeing update. The reablment notes were filed.';
 const replies:LanguageReply[]=[];
 await handleLanguageRequest({id:229,op:'document',text,ctx:{language:'en-GB',prefs:DEFAULT_ADVANCED,addons:packs,accepted:packs[0].words,includeSuggestions:true}},r=>replies.push(r));
 expect(replies.some(r=>'done'in r)).toBe(true);
 const spelling=replies.flatMap(r=>'issues'in r?r.issues:[]).filter(x=>x.kind==='spelling');
 expect(spelling.map(x=>x.original)).toEqual(['reablment']);
 expect(spelling[0].suggestions[0]).toBe('reablement');
});
