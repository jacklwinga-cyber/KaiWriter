import {describe,expect,it} from 'vitest';
import {spellingFindings,proofread,planFixes,type SpellDictionary} from '../src/index';
const dictionary:SpellDictionary={
  correct:w=>['height','high','site','white','hits','hire','text','form','the','intended','colour'].includes(w),
  suggest:w=>w==='hite'?['site','white','hits','hire']:w==='form'?['from']:[],
};
describe('explicit local review memory',()=>{
  const memory=[{typo:'hite',word:'height',last:1}];
  it('recovers an absent dictionary candidate, keeping dictionary-only cache and a bounded shortlist',()=>{
    const cache=new Map<string,string[]|null>();
    const base=spellingFindings('hite',dictionary,{cache})[0].suggestions;
    expect(base).not.toContain('height');
    expect(spellingFindings('hite',dictionary,{cache,rememberedCorrections:memory})[0].suggestions).toEqual(['height',...base.slice(0,3)]);
    expect(spellingFindings('hite',dictionary,{cache})[0].suggestions).toEqual(base);
  });
  it('does not mark valid words, accept unknown words or alter protected text',()=>{
    const options={rememberedCorrections:[...memory,{typo:'form',word:'from',last:1}]};
    expect(spellingFindings('form height https://example.org/hite hite@example.org `hite`',dictionary,options)).toEqual([]);
    const result=spellingFindings('hite',dictionary,{rememberedCorrections:[{typo:'hite',word:'hites',last:2}]});
    expect(result[0].suggestions).not.toContain('hites');
    expect(spellingFindings('hite',dictionary,{accepted:['hite'],rememberedCorrections:memory})).toEqual([]);
  });
  it('requires personal approval for non-dictionary words and bounds edit distance',()=>{
    const rememberedCorrections=[{typo:'prworie',word:'prowire',last:1},{typo:'prworie',word:'unrelated',last:2}];
    expect(spellingFindings('prworie',dictionary,{rememberedCorrections})[0].suggestions).not.toContain('prowire');
    expect(spellingFindings('prworie',dictionary,{accepted:['prowire'],rememberedCorrections})[0].suggestions).not.toContain('prowire');
    const found=spellingFindings('prworie',dictionary,{accepted:['prowire','unrelated'],personal:['prowire','unrelated'],rememberedCorrections});
    expect(found[0].suggestions[0]).toBe('prowire');
  });
  it('uses the newest valid choice, but never authorizes automatic fixes',()=>{
    const result=proofread('hite',{dictionary,rememberedCorrections:[...memory,{typo:'hite',word:'white',last:2}]});
    expect(result.findings.find(f=>f.rule==='spelling')?.suggestions[0]).toBe('white');
    expect(planFixes('hite',result.findings,'spelling').fixes).toEqual([]);
  });
});
