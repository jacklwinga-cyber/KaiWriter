import { expect,it } from 'vitest';
import { previewSafeCorrections, spellingFindings } from '../src/index';
import type { SpellDictionary } from '../src/spelling';
const dictionary:SpellDictionary={
  correct:word=>['the','transfer','was','completed','council','approved','district','notice'].includes(word.toLowerCase()),
  suggest:()=>[],
};
it('recovers an edit candidate when the dictionary supplies no suggestions',()=>{
  const text='The trnasfer was completed.';
  const finding=spellingFindings(text,dictionary).find(f=>f.original==='trnasfer');
  expect(finding?.suggestions[0]).toBe('transfer');
  expect(finding?.offset).toBe(text.indexOf('trnasfer'));
  expect(previewSafeCorrections(text,{dictionary}).edits).toEqual([]);
  expect(spellingFindings(text,dictionary,{accepted:['trnasfer']})).toEqual([]);
  expect(spellingFindings('The `trnasfer` was completed.',dictionary)).toEqual([]);
}, 15000); // Cold corpus indexing is also tested under parallel CI; speed has a separate scorecard.
it('retrieves only candidates independently accepted by the active dictionary',()=>{
  const rejected:SpellDictionary={...dictionary,correct:w=>w!=='transfer'&&dictionary.correct(w)};
  const finding=spellingFindings('The trnasfer was completed.',rejected).find(f=>f.original==='trnasfer');
  expect(finding?.suggestions).not.toContain('transfer');
});
