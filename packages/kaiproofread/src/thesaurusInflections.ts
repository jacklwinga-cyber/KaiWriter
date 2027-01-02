import type { PartOfSpeech, ThesaurusEntry } from './lexicon.js';
export type ReviewInflection = 'plural'|'third-person'|'past-or-participle'|'past'|'participle'|'ing'|'comparative'|'superlative';
export interface InflectedAlternatives {
 senseIndex:number;
 form:ReviewInflection;
 words:string[];
}
type FormKind=ReviewInflection;
const NOUN_PLURALS:Readonly<Record<string,string>>={child:'children',foot:'feet',tooth:'teeth',man:'men',woman:'women',mouse:'mice',goose:'geese',person:'people',ox:'oxen',leaf:'leaves',knife:'knives',life:'lives',wife:'wives',wolf:'wolves',half:'halves',shelf:'shelves',calf:'calves',loaf:'loaves',sheep:'sheep',deer:'deer'};
const VERBS:Readonly<Record<string,readonly [string,string]>>={
 be:['was','been'],do:['did','done'],go:['went','gone'],write:['wrote','written'],take:['took','taken'],give:['gave','given'],see:['saw','seen'],speak:['spoke','spoken'],drive:['drove','driven'],choose:['chose','chosen'],break:['broke','broken'],begin:['began','begun'],drink:['drank','drunk'],swim:['swam','swum'],sing:['sang','sung'],run:['ran','run'],come:['came','come'],eat:['ate','eaten'],fall:['fell','fallen'],grow:['grew','grown'],know:['knew','known'],fly:['flew','flown'],draw:['drew','drawn'],throw:['threw','thrown'],rise:['rose','risen'],wear:['wore','worn'],buy:['bought','bought'],bring:['brought','brought'],catch:['caught','caught'],teach:['taught','taught'],think:['thought','thought'],find:['found','found'],make:['made','made'],say:['said','said'],send:['sent','sent'],build:['built','built'],keep:['kept','kept'],hold:['held','held'],pay:['paid','paid'],read:['read','read'],hurt:['hurt','hurt'],put:['put','put'],set:['set','set'],cut:['cut','cut'],sleep:['slept','slept'],feel:['felt','felt'],leave:['left','left'],meet:['met','met'],lose:['lost','lost'],win:['won','won'],sell:['sold','sold'],tell:['told','told'],stand:['stood','stood'],understand:['understood','understood'],hear:['heard','heard'],lead:['led','led'],feed:['fed','fed'],spend:['spent','spent'],get:['got','gotten'],
};
const DEGREES:Readonly<Record<string,readonly [string,string]>>={good:['better','best'],well:['better','best'],bad:['worse','worst'],far:['farther','farthest'],little:['less','least'],many:['more','most'],much:['more','most']};
const simple=(w:string)=>/^[a-z]{2,30}$/.test(w);
const sForm=(w:string)=>/[^aeiou]y$/.test(w)?w.slice(0,-1)+'ies':/(?:s|x|z|ch|sh|o)$/.test(w)?w+'es':w+'s';
const double=(w:string)=>/[b-df-hj-np-tv-z][aeiou][b-df-hj-np-tv-z]$/.test(w)&&!/[wxy]$/.test(w)?w+w.at(-1):null;
// Candidate generation is deliberately bounded. A local exact-form
// dictionary check must approve the final form; two plausible variants
// cause abstention rather than a guess about dialect or stress.
function forms(base:string,kind:FormKind):string[]{
 if(!simple(base))return [];
 if(kind==='plural')return [Object.hasOwn(NOUN_PLURALS,base)?NOUN_PLURALS[base]:sForm(base)];
 if(kind==='third-person')return [base==='have'?'has':base==='be'?'is':sForm(base)];
 if(kind==='past'||kind==='participle'||kind==='past-or-participle'){
  const irregular=Object.hasOwn(VERBS,base)?VERBS[base]:undefined;
  if(irregular){
   if(base==='be')return []; // subject agreement cannot be inferred safely here
   if(kind==='past-or-participle')return irregular[0]===irregular[1]?[irregular[0]]:[];
   return [irregular[kind==='past'?0:1]];
  }
  if(/[^aeiou]y$/.test(base))return [base.slice(0,-1)+'ied'];
  if(base.endsWith('e'))return [base+'d'];
  const d=double(base);return [...new Set([base+'ed',...(d?[d+'ed']:[])])];
 }
 if(kind==='ing'){
  if(base==='be')return ['being'];
  if(base.endsWith('ie'))return [base.slice(0,-2)+'ying'];
  if(base.endsWith('e')&&!/(?:ee|oe|ye)$/.test(base))return [base.slice(0,-1)+'ing'];
  const d=double(base);return [base+'ing',...(d?[d+'ing']:[])];
 }
 const irregular=Object.hasOwn(DEGREES,base)?DEGREES[base]:undefined;
 if(irregular)return [irregular[kind==='comparative'?0:1]];
 if(/(?:er|est)$/.test(base))return []; // potential already-inflected adjective
 const suffix=kind==='comparative'?'er':'est';
 if(/[^aeiou]y$/.test(base))return [base.slice(0,-1)+'i'+suffix];
 if(base.endsWith('e'))return [base+suffix.slice(1)];
 const d=double(base);return [base+suffix,...(d?[d+suffix]:[])];
}
function recognise(word:string,base:string,pos:PartOfSpeech):FormKind|null{
 if(word===base||!simple(word)||!simple(base))return null;
 const candidates:FormKind[]=pos==='n'?['plural']:pos==='v'?['third-person','ing','past-or-participle','past','participle']:['comparative','superlative'];
 return candidates.find(k=>forms(base,k).includes(word))??null;
}
/** Generate review-only alternatives with the same grammatical form as the
 * selected word, from its existing sense. The injected verifier must check
 * the exact active-locale dictionary, not discovery-only or personal words.
 * No multiword guesses, automatic insertions, or clinical-name substitutions. */
export async function reviewInflectedAlternatives(entry:ThesaurusEntry,selected:string,isKnown:(word:string)=>Promise<boolean>):Promise<InflectedAlternatives[]>{
 const word=selected.toLowerCase().trim(),base=entry.word.toLowerCase();
 if(word===base||!simple(word)||!simple(base))return [];
 const known=new Map<string,Promise<boolean>>();
 const verify=(w:string)=>{if(!known.has(w))known.set(w,Promise.resolve().then(()=>isKnown(w)).catch(()=>false));return known.get(w)!;};
 if(!await verify(word))return [];
 const result:InflectedAlternatives[]=[];
 for(let senseIndex=0;senseIndex<entry.senses.length&&result.length<4;senseIndex++){
  const sense=entry.senses[senseIndex],form=recognise(word,base,sense.pos);
  if(!form)continue;
  const synonyms=sense.synonyms.filter(simple).slice(0,8);
  const words:string[]=[];
  for(const synonym of synonyms){
   const accepted=(await Promise.all(forms(synonym,form).map(async candidate=>(candidate!==word&&await verify(candidate))?candidate:null))).filter((x):x is string=>x!==null);
   if(accepted.length===1&&!words.includes(accepted[0]))words.push(accepted[0]);
  }
  if(words.length)result.push({senseIndex,form,words});
 }
 return result;
}
