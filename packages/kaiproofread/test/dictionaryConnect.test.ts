import { describe, expect, it } from 'vitest';
import { createDictionaryConnect, parseDictionaryGlossary, listDictionarySources, validateDictionaryGlossaries, lookupGlossaries, GLOSSARY_LIMITS } from '../src/dictionaryConnect';
import { createVocabularyCatalog } from '../src/catalog';
const sample = {format:'kailexicon-glossary',schema:1,id:'my-notes',title:'Trade notes',author:'Example author',rights:'original',rightsNote:'I wrote these entries.',entries:[{term:'project handover',definition:'Our final document delivery.',locale:'en-GB',synonyms:['job closeout']}]};
const parse = (value:unknown) => parseDictionaryGlossary(JSON.stringify(value));
describe('Dictionary Connect',()=>{
  it('provides only fixed manual links and fresh descriptors',()=>{
    const sources=listDictionarySources(), manual=sources.filter(s=>s.access==='manual-site');
    expect(manual.map(s=>s.website)).toEqual(['https://www.merriam-webster.com/','https://www.oxfordlearnersdictionaries.com/definition/english/']);
    expect(manual.every(s=>s.api==='written-licence-required')).toBe(true);
    sources[0].name='changed';
    expect(listDictionarySources()[0].name).toBe('WordNet');
  });
  it('validates rights, schema, entry fields, duplicates, and size',()=>{
    expect(parse(sample).entries[0].term).toBe('project handover');
    for(const invalid of [
      {...sample,rights:'unknown'}, {...sample,rightsNote:''}, {...sample,url:'https://example.com'},
      {...sample,id:'../bad'}, {...sample,schema:2}, {...sample,entries:[]},
      {...sample,entries:[{...sample.entries[0],locale:'fr'}]},
      {...sample,entries:[{...sample.entries[0],definition:'bad\u202e'}]},
      {...sample,entries:[sample.entries[0],{...sample.entries[0],term:'PROJECT HANDOVER'}]},
      {...sample,entries:[{...sample.entries[0],definition:'x'.repeat(513)}]},
    ]) expect(()=>parse(invalid)).toThrow();
    expect(()=>parseDictionaryGlossary('x'.repeat(GLOSSARY_LIMITS.jsonChars+1))).toThrow();
    expect(()=>parseDictionaryGlossary('{')).toThrow();
    expect(()=>validateDictionaryGlossaries([sample,sample])).toThrow();
    expect(()=>validateDictionaryGlossaries([sample,sample,sample,sample])).toThrow();
  });
  it('only returns exact local references, with independent copies and language filtering',()=>{
    const packs=[parse(sample)];
    expect(lookupGlossaries(packs,'PROJECT HANDOVER','en-GB')).toHaveLength(1);
    expect(lookupGlossaries(packs,'project handover','en-US')).toEqual([]);
    expect(lookupGlossaries(packs,'handover')).toEqual([]);
    const result=lookupGlossaries(packs,'project handover')[0]; result.entry.synonyms!.push('changed');
    expect(packs[0].entries[0].synonyms).toEqual(['job closeout']);
  });
  it('preserves local glossary and professional references when semantic lookup fails',async()=>{
    const catalog=createVocabularyCatalog(async key=>key==='c'?'colour\t35\t9\n':'');
    const connection=createDictionaryConnect({catalog,semantic:{lookup:async()=>{throw new Error('offline');}},glossaries:[parse({...sample,entries:[{term:'consumer unit',definition:'Our local reference.'}]})]});
    const result=await connection.lookup('consumer unit');
    expect(result.sources).toEqual({semantic:'unavailable',vocabulary:'not-found',professional:'found',glossaries:'found'});
    expect(result.professional[0].pack).toBe('electrical');
    expect(result.glossaries[0].entry.definition).toBe('Our local reference.');
    expect(result.automaticSpellingAcceptance).toBe(false);
    const colour=await connection.lookup('colour');
    expect(colour.vocabulary?.word).toBe('colour');
    expect(connection.sources().externalApiEnabled).toBe(false);
    expect(connection.sources().localGlossaries[0].count).toBe(1);
  });
  it('separates unconfigured from missing and rejects unsafe requests',async()=>{
    const result=await createDictionaryConnect().lookup('unknownzz');
    expect(result.sources).toEqual({semantic:'not-configured',vocabulary:'not-configured',professional:'not-found',glossaries:'not-configured'});
    await expect(createDictionaryConnect().lookup('../bad')).rejects.toThrow();
    await expect(createDictionaryConnect().lookup('word',undefined,21)).rejects.toThrow();
  });
});
