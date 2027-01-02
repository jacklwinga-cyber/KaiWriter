import { expect,it } from 'vitest';
import nspell from 'nspell';
import british from 'dictionary-en-gb';
import { contextualWordReviewFindings,planFixes,proofread } from '../src/index';
const dictionary=nspell(Buffer.from(british.aff),Buffer.from(british.dic));
it('offers bounded review-only real-word alternatives; explicit enablement is required',()=>{
  const text='Check the work, and them you can leave.';
  const matches=contextualWordReviewFindings(text,dictionary);
  const match=matches.find(f=>f.original==='them');
  expect(match?.suggestions[0]).toBe('then');
  expect(match?.reviewOnly).toBe(true);
  expect(match?.evidence.left).toBe('and');
  expect(planFixes(text,matches,'all').fixes).toEqual([]);
  expect(proofread(text,{dictionary}).findings.some(f=>f.rule==='context-word-review')).toBe(false);
  expect(proofread(text,{dictionary,contextualWordReview:true}).findings.some(f=>f.rule==='context-word-review')).toBe(true);
  expect(contextualWordReviewFindings(text,dictionary,{accepted:['them']})).toEqual([]);
});
it('does not cross literal or punctuation boundaries, or reflag the intended phrase',()=>{
  for(const text of ['Check the work, and then you can leave.','Check the work, and `them` you can leave.','Check the work, and them, you can leave.','Check the work, and them\nyou can leave.']){
    expect(contextualWordReviewFindings(text,dictionary).some(f=>f.original==='them'||f.original==='then')).toBe(false);
  }
});
