/** Small, explicitly curated and source-verified modern vocabulary supplement.
 * Exact locale membership only. The content is local and contains no personal data. */
import { MODERN_VOCABULARY_DATA, MODERN_VOCABULARY_COUNTS } from './modernVocabularyData.js';
export { MODERN_VOCABULARY_COUNTS };
export type ModernLocale = 'en-GB' | 'en-US';
const rows: readonly (readonly [string,number])[] = MODERN_VOCABULARY_DATA.split('\n').map(line=>{
 const [word,mask]=line.split('\t');return [word,Number(mask)] as const;
});
const masks = new Map(rows);
export function modernLocale(language:string|undefined):ModernLocale|null{
 const code=(language??'').toLowerCase();
 if(code==='en'||/^en-(gb|au|nz|ie|za|in)$/.test(code))return 'en-GB';
 return code==='en-us'?'en-US':null;
}
export function modernVocabularyEntries():readonly (readonly [string,number])[]{return rows.map(r=>[...r] as const);}
export function isModernWord(word:string,locale:ModernLocale):boolean{
 return !!((masks.get(word.toLowerCase())??0)&(locale==='en-GB'?1:2));
}
const deletionKeys=(word:string)=>new Set([word,...[...word].map((_,i)=>word.slice(0,i)+word.slice(i+1))]);
let byDeletion:Map<string,string[]>|undefined;
/** Find bounded one-edit possibilities (including adjacent swaps). Caller
 * confirms actual distance and locale; aliases/inflections are never generated. */
export function modernCandidates(word:string,locale:ModernLocale):string[]{
 if(!/^[a-z]{5,30}$/.test(word))return [];
 if(!byDeletion){
  byDeletion=new Map();
  for(const [w] of rows)for(const key of deletionKeys(w)){
   const found=byDeletion.get(key)??[];found.push(w);byDeletion.set(key,found);
  }
 }
 const set=new Set<string>();
 for(const key of deletionKeys(word))for(const candidate of byDeletion.get(key)??[])
  if(candidate!==word&&candidate.slice(0,2)===word.slice(0,2)&&isModernWord(candidate,locale))set.add(candidate);
 return set.size<=24?[...set]:[];
}
