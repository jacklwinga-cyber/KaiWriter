/**
 * Conservative offline English sound-spelling candidate retrieval. These
 * grapheme folds are not a pronunciation dictionary: English spellings have
 * exceptions, dialect variation and ambiguity. Candidates are suggestions
 * only, never accepting an unknown word or automatically changing a word.
 */
import { frequencyVocabulary } from './spellingFrequency.js';
interface Keys { strict: string; relaxed: string; distinctive: boolean }
export function phoneticKeys(word: string): Keys | null {
  if (!/^[a-z]{4,24}$/.test(word)) return null;
  // Common sound-alike grapheme patterns, with explicit boundaries where
  // necessary. Keep vowels in the strict key, then compare the vowel group
  // structure separately. Neither key is a representation of actual speech.
  let folded = word.replace(/^(?:kn|gn|pn|wr|ps)/, m=>m.slice(1))
    .replace(/^wh/,'w').replace(/(?:t?shun|tion|sion|cian)$/,'shun')
    .replace(/tch/g,'ch').replace(/ph/g,'f').replace(/ck/g,'k')
    .replace(/que$/,'k').replace(/qu/g,'kw')
    .replace(/c(?=[eiy])/g,'s').replace(/c(?!h)/g,'k')
    .replace(/dg(?=[eiy])/g,'j').replace(/g(?=[eiy])/g,'j');
  // Greek-derived ch sometimes represents /k/. Permit this only in the
  // relaxed key, as it is not the ordinary English pronunciation.
  const distinctive = folded !== word;
  folded = folded.replace(/([bdfgjklmnprstvwz])\1+/g,'$1').replace(/([a-z])e$/,'$1');
  const relaxed = folded.replace(/ch/g,'k').replace(/[aeiouy]+/g,'#');
  return {strict:folded,relaxed,distinctive};
}
interface Entry {word:string;tier:number;keys:Keys}
let index: {strict:Map<string,Entry[]>;relaxed:Map<string,Entry[]>}|undefined;
const add = (m:Map<string,Entry[]>,k:string,v:Entry) => {
  const found=m.get(k);
  if(found)found.push(v); else m.set(k,[v]);
};
function getIndex() {
  if(!index) {
    const strict=new Map<string,Entry[]>(), relaxed=new Map<string,Entry[]>();
    for(const [word,tier] of frequencyVocabulary()){
      const keys=phoneticKeys(word);
      if(!keys) continue;
      const e={word,tier,keys};
      add(strict,keys.strict,e);add(relaxed,keys.relaxed,e);
    }
    index={strict,relaxed};
  }
  return index;
}
export interface SoundCandidate {word:string;tier:number;strength:'strict'|'relaxed';distinctive:boolean}
/** Bounded candidate pool: skip crowded sound buckets rather than guessing.
 * Caller must verify the selected dictionary and orthographic distance. */
export function soundCandidates(word:string):SoundCandidate[] {
  const keys=phoneticKeys(word);
  if(!keys)return [];
  const source=getIndex(), strict=source.strict.get(keys.strict)??[], relaxed=source.relaxed.get(keys.relaxed)??[];
  const out=new Map<string,SoundCandidate>();
  if (strict.length<=24) for(const e of strict) if (e.word!==word)
    out.set(e.word,{word:e.word,tier:e.tier,strength:'strict',distinctive:keys.distinctive||e.keys.distinctive});
  if (relaxed.length<=24) for(const e of relaxed) if(e.word!==word&&!out.has(e.word))
    out.set(e.word,{word:e.word,tier:e.tier,strength:'relaxed',distinctive:keys.distinctive||e.keys.distinctive});
  return [...out.values()];
}

/** Additional narrow, strict keys for silent consonants. These patterns
 * describe spelling families, not a full pronunciation dictionary. Keep
 * their index separate from the established phonetic ranker. */
function silentLetterKey(word:string):string|null {
  if(!/^[a-z]{4,24}$/.test(word))return null;
  const folded=word
    .replace(/^(bom|clim|com|crum|dum|lam|lim|num|plum|thum|tom|wom)b(?=$|s$|ed$|ing$|er(?:s)?$|ness$|ly$)/,'$1')
    .replace(/bt(?=$|s$|ed$|ing$|le(?:r|st|s)?$|ly$|ful$|less$)/g,'t')
    .replace(/eipt(?=$|s$|ed$|ing$)/g,'eet')
    .replace(/eigh(?=t)/g,'ay')
    .replace(/igh(?=$|t|s)/g,'i')
    .replace(/alk(?=$|s$|ed$|ing$|er(?:s)?$)/g,'awk');
  return folded===word?null:ordinarySilentKey(folded);
}
function ordinarySilentKey(word:string):string|null {
  // A terminal, unpronounced e before an inflection is optional here.
  return phoneticKeys(word.replace(/([a-z])e(?=s$|d$)/,'$1'))?.strict??null;
}
let silentIndex:Map<string,{word:string;tier:number}[]>|undefined;
export function silentLetterCandidates(word:string):{word:string;tier:number}[] {
  if(!/^[a-z]{4,24}$/.test(word))return [];
  if(!silentIndex){
    silentIndex=new Map();
    for(const [word,tier] of frequencyVocabulary()){
      const key=silentLetterKey(word);
      if(!key)continue;
      const items=silentIndex.get(key)??[];
      items.push({word,tier});silentIndex.set(key,items);
    }
  }
  const key=ordinarySilentKey(word);
  if(!key)return [];
  const matches=silentIndex.get(key)??[];
  return matches.length<=12?matches.filter(c=>c.word!==word):[];
}

/** Narrow consonant/vowel skeleton for the English -tion/-sion family.
 * The deliberately looser spelling of the suffix is not used as a general
 * pronunciation key. Use only as an empty-list rescue for long rejected
 * tokens with a pronounced suffix and a unique dictionary candidate. */
function longSuffixKey(word:string,typed=false):string|null {
  if(!/^[a-z]{7,24}$/.test(word))return null;
  const end=typed?/(?:shun|sun)$/:/(?:tion|sion|cian)$/;
  if(!end.test(word))return null;
  const stem=word.replace(end,'').replace(/gg(?=[eiy])/g,'g');
  if(stem.length<4)return null;
  const key=phoneticKeys(stem);
  return key?.relaxed??null;
}
let longSuffixIndex:Map<string,{word:string;tier:number}[]>|undefined;
export function longSuffixCandidates(word:string):{word:string;tier:number}[]{
  const key=longSuffixKey(word,true);
  if(!key)return [];
  if(!longSuffixIndex){
    longSuffixIndex=new Map();
    for(const [word,tier] of frequencyVocabulary()){
      const k=longSuffixKey(word);
      if(!k)continue;
      const list=longSuffixIndex.get(k)??[];
      list.push({word,tier});longSuffixIndex.set(k,list);
    }
  }
  const results=longSuffixIndex.get(key)??[];
  return results.length<=12?results:[];
}

/** A separate narrowly scoped recovery index for pronounced final /j/ and
 * /shur/. These spellings are distinctive, but are not a full pronunciation
 * dictionary. Retain exact and vowel-group keys separately; the latter
 * require independent two-sided sentence evidence in the caller. */
function shortSoundKey(word:string,typed:boolean):{strict:string;relaxed:string}|null{
  if(!/^[a-z]{3,12}$/.test(word))return null;
  const j=typed?/j(?:s)?$/:/(?:dge|ge)(?:s)?$/;
  const sh=typed?/(?:zhur|shur)$/:/(?:ssure|sure|ture)$/;
  if(!j.test(word)&&!sh.test(word))return null;
  const folded=word.replace(/(?:ssure|sure)$/,'shur').replace(/zhur$/,'shur')
    .replace(/ture$/,'chur').replace(/(?:dge|ge)(s)?$/,'j$1');
  const key=phoneticKeys(folded.length===3?folded+'e':folded);
  if(!key)return null;
  return {strict:key.strict,relaxed:key.strict.replace(/ow(?=[^aeiouy]|$)/g,'o').replace(/[aeiouy]+/g,'#')};
}
let shortSoundIndex:{strict:Map<string,{word:string;tier:number}[]>;relaxed:Map<string,{word:string;tier:number}[]>}|undefined;
export function shortSoundCandidates(word:string):{word:string;tier:number;strict:boolean}[]{
  if(!/^[a-z]{3,8}$/.test(word))return [];
  const key=shortSoundKey(word,true);
  if(!key)return [];
  if(!shortSoundIndex){
    const strict=new Map<string,{word:string;tier:number}[]>(),relaxed=new Map<string,{word:string;tier:number}[]>();
    for(const [word,tier] of frequencyVocabulary()){
      const k=shortSoundKey(word,false);
      if(!k)continue;
      for(const [map,value] of [[strict,k.strict],[relaxed,k.relaxed]] as const){
        const list=map.get(value)??[];
        list.push({word,tier});map.set(value,list);
      }
    }
    shortSoundIndex={strict,relaxed};
  }
  const strict=shortSoundIndex.strict.get(key.strict)??[],relaxed=shortSoundIndex.relaxed.get(key.relaxed)??[];
  if(strict.length>12||relaxed.length>24)return [];
  const out=new Map<string,{word:string;tier:number;strict:boolean}>();
  for(const row of strict)if(row.word!==word)out.set(row.word,{...row,strict:true});
  for(const row of relaxed)if(row.word!==word&&!out.has(row.word))out.set(row.word,{...row,strict:false});
  return [...out.values()];
}
