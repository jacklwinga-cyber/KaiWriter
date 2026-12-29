import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findProfessionalTerms, listProfessionalPacks, lookupProfessional, professionalInfo, searchProfessional, proofread, contextualProfessional, exportProfessionalPack, PROFESSIONAL_PACK_ENGINE_VERSION } from '../src/index';
import { PROFESSIONAL_EVIDENCE } from '../src/professionalEvidence';
import { PROFESSIONAL_SEEDS } from '../src/professionalSeeds';

describe('professional reference lexicon', () => {
  it('reports unique terms and reproducible source evidence without implying new spelling words', () => {
    const info = professionalInfo();
    expect(info.uniqueTerms).toBe(308);
    expect(info.entries).toBe(308);
    expect(info.exactOpenWordNet).toBe(111);
    expect(info.catalogBacked).toBe(91);
    expect(info.autoAcceptsSpelling).toBe(false);
    expect(info.packs).toHaveLength(7);
    expect(info.packs.every(p=>p.terms===44)).toBe(true);
    const seeds = Object.values(PROFESSIONAL_SEEDS).flat().map(s=>s[0].toLowerCase()).sort();
    expect(Object.keys(PROFESSIONAL_EVIDENCE).sort()).toEqual(seeds);
    expect(listProfessionalPacks().reduce((n,p)=>n+p.terms,0)).toBe(info.entries);
    expect(info.audit.oewnPackSha256).toMatch(/^[a-f0-9]{64}$/);
  });
  it('looks up exact words and phrases, not approximate spellings', () => {
    expect(lookupProfessional('  CONSUMER   UNIT ')[0]).toMatchObject({term:'consumer unit',pack:'electrical',locale:'en-GB'});
    expect(lookupProfessional('combi boiler')[0].pack).toBe('plumbing');
    expect(lookupProfessional('P-trap')[0].term).toBe('P-trap');
    expect(lookupProfessional('pro forma invoice')[0].pack).toBe('business');
    expect(lookupProfessional('consumer unitt')).toEqual([]);
    expect(lookupProfessional('consumer unit', {pack:'construction'})).toEqual([]);
    expect(lookupProfessional('consumer unit', {language:'en-US'})).toEqual([]);
    expect(lookupProfessional('consumer unit', {language:'en-GB'})).toHaveLength(1);
  });
  it('browses each pack and searches prefixes with explicit dialect filters', () => {
    expect(searchProfessional('',{pack:'construction',limit:50})).toHaveLength(44);
    expect(searchProfessional('galv',{language:'en-GB'}).map(e=>e.term)).toEqual(['galvanising']);
    expect(searchProfessional('galv',{language:'en-US'}).map(e=>e.term)).toEqual(['galvanizing']);
    expect(searchProfessional('con',{pack:'electrical',limit:2})).toHaveLength(2);
    expect(searchProfessional('')).toEqual([]);
    expect(searchProfessional('x')).toEqual([]);
    expect(searchProfessional('qzz')).toEqual([]);
    expect(()=>searchProfessional('con',{limit:51})).toThrow();
  });
  it('finds longest exact phrases at original UTF-16 offsets and ignores protected literals', () => {
    const text = '🔧 The pro forma invoice includes a consumer\tunit and heat exchanger. invoiceable reinvoice invoice_id invoice-like. https://site.test/invoice `consumer unit` invoice@example.com. consumer\nunit. Invoice.';
    const matches = findProfessionalTerms(text);
    expect(matches.map(x=>x.original)).toEqual(['pro forma invoice','consumer\tunit','heat exchanger','Invoice']);
    for(const x of matches) expect(text.slice(x.offset,x.offset+x.length)).toBe(x.original);
    expect(matches[0].offset).toBe(text.indexOf('pro forma'));
    expect(findProfessionalTerms(text,{pack:'electrical'}).map(x=>x.original)).toEqual(['consumer\tunit']);
    expect(findProfessionalTerms(text,{limit:1})).toHaveLength(1);
    expect(()=>findProfessionalTerms('x'.repeat(20001))).toThrow();
  });
  it('does not share mutable source arrays and has no effect on proofread output', () => {
    const text = 'I could of left the invoice.';
    const before = proofread(text);
    const item = lookupProfessional('invoice')[0];
    item.evidence.catalogSources.length=0;
    item.definition='changed';
    expect(lookupProfessional('invoice')[0].definition).not.toBe('changed');
    expect(findProfessionalTerms(text).map(x=>x.original)).toEqual(['invoice']);
    expect(proofread(text)).toEqual(before);
    expect(before.findings.some(f=>f.original==='of')).toBe(true);
  });
});

type Fixture = {prefix:string;context:string;requestedPack?: import('../src/index').ProfessionalPackId;language?: 'en-GB'|'en-US';mode:string;pack:string|null;evidence:string[];terms:string[]};
const fixtures = JSON.parse(readFileSync(resolve('packages/kaiproofread/rules/professional-context-fixtures.json'),'utf8')) as Fixture[];
describe('professional 1.8 context and portable data',()=>{
  it.each(fixtures)('shares deterministic native parity fixture: $prefix / $mode', fixture=>{
    const r = contextualProfessional(fixture.prefix,fixture.context,{pack:fixture.requestedPack,language:fixture.language});
    expect(r.mode).toBe(fixture.mode);
    expect(r.pack).toBe(fixture.pack);
    expect(r.evidence).toEqual(fixture.evidence);
    expect(r.entries.map(e=>e.term)).toEqual(fixture.terms);
  });
  it('abstains from excessive context and invalid prefixes',()=>{
    expect(contextualProfessional('heat','x'.repeat(2001)).mode).toBe('insufficient-context');
    expect(contextualProfessional('h','combi boiler and expansion vessel').entries).toEqual([]);
    expect(contextualProfessional('heat','combi boiler and expansion vessel',{language:'en-US'}).mode).toBe('insufficient-context');
  });
  it('exports a reproducible versioned data-only pack',()=>{
    const portable = JSON.parse(readFileSync(resolve('packages/kaiproofread/rules/professional-lexicon.json'),'utf8'));
    expect(portable).toEqual({...exportProfessionalPack(),engine:PROFESSIONAL_PACK_ENGINE_VERSION});
  });
});
