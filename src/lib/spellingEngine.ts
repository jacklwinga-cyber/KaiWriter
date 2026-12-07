import nspell from 'nspell';
export interface SpellingMatch {offset:number;original:string;suggestions:string[]}
export function checkSpelling(text:string,aff:string,dic:string,words:string[]):SpellingMatch[]{
 const spell=nspell(aff,dic);for(const word of words)spell.add(word);
 const known=new Map<string,string[]|null>();const result:SpellingMatch[]=[];
 for(const match of text.matchAll(/\b[A-Za-z]+(?:['’][A-Za-z]+)?\b/g)){
  const word=match[0];if(word.length<2||word.length>40||word===word.toUpperCase())continue;
  if(!known.has(word))known.set(word,spell.correct(word)?null:spell.suggest(word).slice(0,4));
  const suggestions=known.get(word);
  if(suggestions)result.push({offset:match.index!,original:word,suggestions});
  if(result.length>=100)break;
 }
 return result;
}
