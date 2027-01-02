import { expect,it } from 'vitest';
import { soundCandidates,phoneticKeys } from '../src/phonetic';
import { spellingFindings, type SpellDictionary } from '../src/spelling';
import { previewSafeCorrections } from '../src/autocorrect';
import { baseForms,createThesaurus } from '../src/lexicon';

it('retrieves dictionary-confirmed sound-alikes without promoting ambiguous or protected words',()=>{
  expect(phoneticKeys('elektrishun')?.strict).toBe(phoneticKeys('electrician')?.strict);
  expect(phoneticKeys('qualifikashun')?.strict).toBe(phoneticKeys('qualification')?.strict);
  expect(soundCandidates('elektrishun').some(c=>c.word==='electrician'&&c.strength==='strict')).toBe(true);
  const dictionary:SpellDictionary={correct:word=>['the','electrician','checked','wiring'].includes(word),suggest:()=>[]};
  const text='the elektrishun checked the wiring';
  expect(spellingFindings(text,dictionary).find(f=>f.original==='elektrishun')?.suggestions[0]).toBe('electrician');
  expect(previewSafeCorrections(text,{dictionary}).previewText).toBe(text);
  expect(spellingFindings('the elektrishun checked the wiring',dictionary,{accepted:['elektrishun']})).toEqual([]);
  expect(spellingFindings('`elektrishun` https://example.com/elektrishun',dictionary)).toEqual([]);
  expect(spellingFindings('elektrishun',{...dictionary,correct:()=>false})[0]?.suggestions).toEqual([]);
  expect(soundCandidates('ELEKTRISHUN')).toEqual([]);
});

it('looks up irregular base forms only after the exact word, and never changes the entered spelling',async()=>{
  expect(baseForms('children').slice(0,2)).toEqual(['children','child']);
  expect(baseForms('written').slice(0,2)).toEqual(['written','write']);
  expect(baseForms('sweetener')[0]).toBe('sweetener');
  const lexicon=createThesaurus(async()=>({
    saw:[['n','A cutting tool.',['cutter']]],
    see:[['v','Perceive with the eyes.',['observe']]],
    child:[['n','A young person.',['youngster']]],
    write:[['v','Form words.',['compose']]],
  }));
  expect((await lexicon.lookUp('children'))?.word).toBe('child');
  expect((await lexicon.lookUp('written'))?.word).toBe('write');
  expect((await lexicon.lookUp('saw'))?.word).toBe('saw');
});
