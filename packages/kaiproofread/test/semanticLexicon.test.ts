import { describe, expect, it } from 'vitest';
import { createLegacySemanticLexicon, createSemanticLexicon, createThesaurus, normaliseSemanticWord, type SemanticSense, type SemanticSource } from '../src/index';
const source: SemanticSource = {id:'fixture',name:'Test fixtures',edition:'1',licence:'test',url:'https://example.invalid/'};
const sense=(id:string,pos:SemanticSense['pos'],definition:string,synonyms:string[]=[]):SemanticSense=>({
  senseId:id,synsetId:id,lemma:'bank',pos,definitions:[definition],examples:[],synonyms,antonyms:[],related:{}
});
const financial=sense('finance','n','financial institution that accepts deposits of money',['lender']);
const water=sense('water','n','sloping land beside a river or body of water');
const verb=sense('verb','v','deposit money into an account');
const sweetener={...sense('sweet','n','substance added to food for taste'),lemma:'sweetener'};
const phrase={...sense('pump','n','apparatus for extracting heat from a reservoir'),lemma:'heat pump'};
const data:Record<string,SemanticSense[]>={bank:[water,financial,verb],sweetener:[sweetener],'heat pump':[phrase]};
const make=()=>createSemanticLexicon(source,async form=>data[form]??null);
describe('independent semantic lookup',()=>{
  it('ranks a meaning using explicit context and reports distinct evidence',async()=>{
    const l=make();
    const a=await l.lookup('bank',{context:'A financial institution accepts deposits of money.',partOfSpeech:'n'});
    expect(a?.selection).toBe('context-supported');expect(a?.suggestedSenseId).toBe('finance');
    expect(a?.senses[0].relevance.evidence).toContain('deposits');
    const b=await l.lookup('bank',{context:'We walked beside the river and the water.'});
    expect(b?.suggestedSenseId).toBe('water');
    expect(b?.source).toEqual(source);
  });
  it('abstains without enough distinct evidence; does not claim a probability',async()=>{
    const l=make();
    expect((await l.lookup('bank'))?.selection).toBe('no-context');
    expect((await l.lookup('bank',{context:'money money money'}))?.selection).toBe('ambiguous');
    expect((await l.lookup('bank',{context:'xylophone'}))?.suggestedSenseId).toBeNull();
    expect((await l.lookup('bank',{context:'`financial institution deposits money`'}))?.suggestedSenseId).toBeNull();
    expect((await l.lookup('bank',{context:'deposit money into an account',partOfSpeech:'v'}))?.selection).toBe('single-sense');
  });
  it('handles exact phrases and labels morphological fallback without claiming spelling acceptance',async()=>{
    const l=make();
    expect((await l.lookup(' Sweeteners '))?.match).toBe('inflected');
    expect((await l.lookup('Sweeteners'))?.matchedForm).toBe('sweetener');
    expect((await l.lookup('heat pump'))?.match).toBe('exact');
    expect((await l.lookup('heat pump'))?.suggestedSenseId).toBe('pump');
    expect(await l.lookup('qzxx')).toBeNull();
    expect(await l.lookup('bank',{partOfSpeech:'a'})).toBeNull();
  });
  it('rejects unsafe inputs and bounds results without mutating cached data',async()=>{
    const l=make();
    for(const w of ['../bank','<bank>','x'.repeat(81),'bank@example.com','bank\naccount','one two three four five six'])
      expect(await l.lookup(w)).toBeNull();
    expect(normaliseSemanticWord('bank  account')).toBe('bank account');
    const result=await l.lookup('bank',{limit:1});
    expect(result?.senses).toHaveLength(1);expect(result?.totalSenses).toBe(3);
    result?.senses[0].definitions.push('corruption');
    expect((await l.lookup('bank'))?.senses[0].definitions).not.toContain('corruption');
  });
  it('preserves legacy source provenance and avoids pretending to have sense IDs',async()=>{
    const legacy=createLegacySemanticLexicon(createThesaurus(async()=>({sweetener:[['n','sweetening substance',['sugar']]]})));
    const x=await legacy.lookup('sweeteners');
    expect(x?.match).toBe('inflected');expect(x?.source.id).toBe('princeton-wordnet-3.1');
    expect(x?.senses[0].senseId).toBeNull();expect(x?.suggestedSenseId).toBeNull();
  });
});

describe('2.0 contrastive evidence',()=>{
  it('does not mistake repeated inflections or negated context for independent evidence',async()=>{
    const l=make();
    for(const context of ['deposits deposit','not financial institution deposits money','rather than a river or body of water']){
      const result=await l.lookup('bank',{context});
      expect(result?.selection).toBe('ambiguous');
      expect(result?.suggestedSenseId).toBeNull();
    }
    const result=await l.lookup('bank',{context:'We walked beside the river and the water.'});
    expect(result?.selection).toBe('context-supported');
    expect(result?.suggestedSenseId).toBe('water');
  });
  it('abstains when another sense shares all but one matched cue',async()=>{
    const l=createSemanticLexicon(source,async()=>[sense('one','n','money deposits financial'),sense('two','n','money deposits')]);
    const result=await l.lookup('bank',{context:'money deposits financial'});
    expect(result?.senses[0].senseId).toBe('one');
    expect(result?.selection).toBe('ambiguous');
    expect(result?.suggestedSenseId).toBeNull();
  });
});
