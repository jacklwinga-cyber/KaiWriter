/** Source-backed pronunciation review, not a grapheme-to-phoneme model.
 * CMUdict is North American; the caller independently verifies UK/US spelling.
 * Only spelling-rejected words are eligible. Approximations deliberately abstain
 * in crowded buckets. All data and matching are local. */
import { PRONUNCIATION_PARTS } from './pronunciationData.js';
export interface PronunciationCandidate {word:string;strict:boolean}
export function pronunciationKey(word:string):string|null{
  if(!/^[a-z]{3,24}$/.test(word))return null;
  return word.replace(/^(?:kn|gn|pn|wr|ps)/,m=>m.slice(1))
    .replace(/^wh/,'w').replace(/^x/,'z')
    .replace(/(?:t?shun|tion|sion|cian)$/,'SAn')
    .replace(/tch/g,'ch').replace(/ph/g,'f').replace(/ck/g,'k')
    .replace(/qu/g,'kw').replace(/ch/g,'C').replace(/sh|zh/g,'S')
    .replace(/th/g,'T').replace(/ng/g,'N').replace(/dge/g,'j')
    .replace(/c(?=[eiy])/g,'s').replace(/c/g,'k').replace(/g(?=[eiy])/g,'j')
    .replace(/x/g,'ks').replace(/eigh/g,'E').replace(/igh/g,'V')
    .replace(/([aeiou])y(?=[aeiou])/g,'$1y')
    .replace(/(?:er|ir|ur)/g,'Ar').replace(/(?:ee|ea|ie)/g,'I')
    .replace(/(?:ai|ay|ey|ei)/g,'E').replace(/(?:oa|ow)/g,'O')
    .replace(/(?:oo|ou)/g,'U')
    .replace(/([bdfghjklmnprstvwxzCSNT])e$/,'$1')
    .replace(/y(?![aeiouAEIOUV])/g,'I')
    .replace(/[aeiou]/g,m=>m.toUpperCase()).replace(/(.)\1+/g,'$1');
}
function coarse(key:string):string{return key.replace(/[AEIOUV]+/g,'#').replace(/(.)\1+/g,'$1');}
type Bucket=Map<string,{key:string;words:string[]}[]>;
const cache=new Map<number,Bucket>();
function load(index:number):Bucket{
  const cached=cache.get(index);
  if(cached){cache.delete(index);cache.set(index,cached);return cached;}
  const bucket:Bucket=new Map();
  for(const row of PRONUNCIATION_PARTS[index].data.split('\n')){
    const [coarseKey,key,words]=row.split('\t');
    const list=bucket.get(coarseKey)??[];
    list.push({key,words:words.split(' ')});bucket.set(coarseKey,list);
  }
  if(cache.size>=4)cache.delete(cache.keys().next().value!);
  cache.set(index,bucket);
  return bucket;
}
export function pronunciationCandidates(word:string):PronunciationCandidate[]{
  const strict=pronunciationKey(word);
  if(!strict)return [];
  const key=coarse(strict);
  const index=PRONUNCIATION_PARTS.findIndex(p=>key>=p.first&&key<=p.last);
  if(index<0)return [];
  const rows=load(index).get(key)??[];
  const words=new Map<string,boolean>();
  for(const row of rows) for(const w of row.words) {
    if(w!==word)words.set(w,!!words.get(w)||row.key===strict);
  }
  if(words.size>60){
    const exact=[...words].filter(([,matches])=>matches);
    if(exact.length>24)return [];
    return exact.map(([word])=>({word,strict:true}));
  }
  return [...words].map(([word,strict])=>({word,strict}));
}
