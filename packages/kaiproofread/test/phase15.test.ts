import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createVocabularyCatalog, previewSafeCorrections, proofread, proofreadDocument, vocabularyFindings } from '../src/index';

const known = new Set(['the','receive','because','and','definitely','address','separate']);
const dictionary = { correct:(w:string)=>known.has(w.toLowerCase()), suggest:()=>[] };

describe('conservative autocorrect preview',()=>{
  it('only previews curated dictionary-confirmed typos and leaves grammar reviewable',()=>{
    const text='😀 I will recieve teh invoice. I could of left.';
    const result=previewSafeCorrections(text,{dictionary});
    expect(result.previewText).toBe('😀 I will receive the invoice. I could of left.');
    expect(result.mode).toBe('preview-only');
    expect(result.edits.map(e=>e.original)).toEqual(['recieve','teh']);
    for(const e of result.edits)expect(text.slice(e.offset,e.offset+e.length)).toBe(e.original);
    expect(result.reviewFindings.some(f=>f.original==='of')).toBe(true);
  });
  it('does not rewrite protected text, mixed-case names, unknown words or word fragments',()=>{
    const text='Teh TEH teh@example.com https://example.com/teh `teh` #teh @teh teh.txt file.teh foo-teh foo\\teh $teh teh_abc qzxrr. teh';
    expect(previewSafeCorrections(text,{dictionary}).edits.map(e=>e.offset)).toEqual([text.lastIndexOf('teh')]);
  });
  it('honours accepted iterable, dictionary acceptance, language, options and limit',()=>{
    const accepted=(function*(){yield 'teh';})();
    expect(previewSafeCorrections('teh recieve',{dictionary,accepted}).edits.map(e=>e.original)).toEqual(['recieve']);
    const accepting={correct:()=>true,suggest:()=>[]};
    expect(previewSafeCorrections('teh',{dictionary:accepting}).edits).toEqual([]);
    expect(previewSafeCorrections('teh',{}).edits).toEqual([]);
    expect(previewSafeCorrections('teh',{dictionary,language:'fr-FR'}).edits).toEqual([]);
    expect(previewSafeCorrections('teh',{dictionary,checks:{spelling:false}}).edits).toEqual([]);
    expect(previewSafeCorrections('teh recieve',{dictionary,limit:1}).edits).toHaveLength(1);
  });
});
describe('local contextual prediction',()=>{
  const loader=async (key:string)=>readFileSync(resolve(process.cwd(),'public/lexicon/catalog',key+'.tsv'),'utf8');
  it('boosts context-matching dictionary words, with no change to unrelated prefix completion',async()=>{
    const catalog=createVocabularyCatalog(loader);
    const base=await catalog.complete('inv',{language:'en-GB',limit:20});
    expect(base.some(e=>e.word==='invoice')).toBe(true);
    const contextual=await catalog.complete('inv',{language:'en-GB',previous:'send the',limit:5});
    expect(contextual[0].word).toBe('invoice');
    expect(contextual.every(w=>w.dictionaryLanguages.includes('en-GB')&&w.word.startsWith('inv'))).toBe(true);
    expect(await catalog.complete('inv',{previous:'zzzzq',limit:20})).toEqual(base);
  });
  it('next word requires curated evidence and actual locale acceptance',async()=>{
    const catalog=createVocabularyCatalog(loader);
    const next=await catalog.next('thank',{language:'en-GB'});
    expect(next.map(w=>w.word)).toEqual(['you']);
    expect((await catalog.next('send the',{limit:2})).map(w=>w.word)).toEqual(['invoice','quotation']);
    expect(await catalog.next('zzzzq')).toEqual([]);
    expect(await catalog.next('../invalid')).toEqual([]);
    const fixture=createVocabularyCatalog(async letter=>letter==='y'?'you\t35\t16\n':'');
    expect(await fixture.next('thank',{language:'en-GB'})).toEqual([]);
    expect((await fixture.next('thank',{language:'en-US'})).map(w=>w.word)).toEqual(['you']);
  });
});
describe('literal and context safety',()=>{
  it('protects incomplete inline and fenced code during draft editing',()=>{
    const text='Please send an email.\n```\nWe could of left. Please except our apologies.';
    expect(proofread(text).findings.some(f=>f.offset>=text.indexOf('```'))).toBe(false);
    expect(proofread('Before `please except our apologies.').findings.some(f=>f.original==='except')).toBe(false);
    const sample='~~~\n'+ 'We could of left. '.repeat(100);
    expect([...proofreadDocument(sample,{chunkSize:200})].flatMap(p=>p.findings)).toEqual([]);
  });
  it('does not confuse the phrase of course with the modal-have error',()=>{
    expect(vocabularyFindings('You should of course be careful.')).toEqual([]);
    expect(proofread('You should of course be careful.').findings.some(f=>f.original==='of'||f.original==='should of')).toBe(false);
    expect(proofread('You should of left.').findings.some(f=>f.suggestions.includes('have')||f.suggestions.includes('should have'))).toBe(true);
  });
});
it('catalog quality audit matches all pinned shards and counts without inflating vocabulary',()=>{
  expect(()=>execFileSync(process.execPath,['scripts/lexicon/audit-catalog.mjs','--check'],{cwd:process.cwd(),stdio:'pipe'})).not.toThrow();
  const audit=JSON.parse(readFileSync(resolve(process.cwd(),'public/lexicon/catalog/quality.json'),'utf8'));
  expect(audit.counts.uniqueWords).toBe(270529);
  expect(audit.counts.twoOrMoreSourceFamilies).toBe(106468);
  expect(audit.counts.corroboratedExtended+audit.counts.singleFamilyExtended).toBe(audit.counts.extendedOnly);
});
