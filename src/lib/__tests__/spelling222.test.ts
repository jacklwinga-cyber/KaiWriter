import { expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { handleLanguageRequest, type LanguageRequest, type LanguageReply } from '../languageService';

// Frozen before implementation; an authored challenge, not an independent corpus.
const cases = [
  ['Please send the receet.', 'receet', 'receipt'],
  ['There was a suttle difference.', 'suttle', 'subtle'],
  ['I have no dout about the plan.', 'dout', 'doubt'],
  ['We need a qualified plumer.', 'plumer', 'plumber'],
  ['My thum was sore.', 'thum', 'thumb'],
  ['The climing equipment is ready.', 'climing', 'climbing'],
  ['The numness was temporary.', 'numness', 'numbness'],
  ['We checked the wayt of the parcel.', 'wayt', 'weight'],
  ['The hite of the ceiling is recorded.', 'hite', 'height'],
  ['The lites were turned off.', 'lites', 'lights'],
  ['The brite colours looked lovely.', 'brite', 'bright'],
  ['We will wate until Monday.', 'wate', 'wait'],
  ['I caugt the train.', 'caugt', 'caught'],
  ['We bort the materials yesterday.', 'bort', 'bought'],
  ['The wallk was enjoyable.', 'wallk', 'walk'],
  ['The chawk line was straight.', 'chawk', 'chalk'],
  ['The nite shift was busy.', 'nite', 'night'],
  ['The deit must be paid.', 'deit', 'debt'],
  ['The receets are in the folder.', 'receets', 'receipts'],
  ['We are replacing the plumming.', 'plumming', 'plumbing'],
] as const;
const controls = ['The receipt was attached to the email.', 'The subtle change was helpful.', 'The plumber checked the pipe.', 'The lamb was in the field.', 'We climbed the stairs.', 'The chalk was white.', 'The site was secure.', 'The taut rope was safe.', 'The plum was ripe.', 'The bright light was on.', 'The weight was correct.', 'The customer paid the debt.', 'The right answer was clear.', 'We will wait for the results.', 'The book was bought yesterday.'];
async function spell(text: string) {
  const out: LanguageReply[] = [];
  await handleLanguageRequest({id:222,op:'spell',text,language:'en-GB',words:[]},r=>out.push(r));
  expect(out.some(r=>'error' in r)).toBe(false);
  return out.flatMap(r=>'matches' in r?r.matches:[]);
}
it('measures sound spelling on a fixed UK challenge and controls', async () => {
  const results = [];
  for (const [text, original, correction] of cases) {
    const hit = (await spell(text)).find(f=>f.offset===text.indexOf(original)&&f.original===original);
    results.push({original,correction,suggestions:hit?.suggestions??[],detected:!!hit});
  }
  const falseFlags = [];
  for(const text of controls) { const findings=await spell(text); if(findings.length)falseFlags.push({text,findings}); }
  const totals={cases:results.length,detected:results.filter(r=>r.detected).length,first:results.filter(r=>r.suggestions[0]===r.correction).length,top4:results.filter(r=>r.suggestions.includes(r.correction)).length};
  if(process.env.KAI_222_REPORT)writeFileSync(process.env.KAI_222_REPORT,JSON.stringify({totals,results,falseFlags},null,2)+'\n');
  if(process.env.KAI_222_BASELINE==='1')return;
  expect(falseFlags).toEqual([]);
  expect(totals.detected).toBe(20);
  expect(totals.first).toBeGreaterThanOrEqual(8);
  expect(totals.top4).toBeGreaterThanOrEqual(14);
},120000);

it('restores an explicitly chosen spelling missing from the ordinary shortlist in both local request types',async()=>{
  const text='The hite of the ceiling is recorded.';
  expect((await spell(text)).find(f=>f.original==='hite')?.suggestions).not.toContain('height');
  const rememberedCorrections=[{typo:'hite',word:'height',last:1}];
  const request:LanguageRequest={id:223,op:'spell',text,language:'en-GB',words:[],rememberedCorrections};
  const out:LanguageReply[]=[];
  await handleLanguageRequest(request,r=>out.push(r));
  expect(out.flatMap(r=>'matches'in r?r.matches:[]).find(f=>f.original==='hite')?.suggestions[0]).toBe('height');
  const {loadProofContext}=await import('../offlineProofreading');
  const doc:LanguageReply[]=[];
  await handleLanguageRequest({id:224,op:'document',text,ctx:loadProofContext('en-GB'),rememberedCorrections},r=>doc.push(r));
  expect(doc.flatMap(r=>'issues'in r?r.issues:[]).find(f=>f.original==='hite'&&f.kind==='spelling')?.suggestions[0]).toBe('height');
});
