import { createLegacySemanticLexicon, partOfSpeechFromContext } from './semanticLexicon.js';
import { rankThesaurusAlternatives } from './thesaurusContext.js';
import { maskNonProse, isProseRange } from './spelling.js';
import { profileMatch } from './thesaurusProfiles.js';
import type { ThesaurusEntry } from './lexicon.js';

export interface ContextualThesaurusResult {
 entry:ThesaurusEntry;
 contextMatch:boolean;
 contextEvidence?:string[];
 usedAs?:{pos:'n'|'v';cue:string};
 contextSource?:'usage-profile'|'lexical-overlap';
}
/** Limit evidence to the selected word's sentence, not the rest of the
 * document. Abort for invalid offsets, word fragments or protected spans. */
function selectedSentence(word:string,context:string,at:number):{text:string;at:number}|null{
 if(!Number.isInteger(at)||at<0||context.length>1600||!/^\p{L}[\p{L}'’]{0,39}$/u.test(word)||
 context.slice(at,at+word.length).toLowerCase()!==word.toLowerCase()||
 /[\p{L}\p{N}'’-]/u.test(context[at-1]??'')||/[\p{L}\p{N}'’-]/u.test(context[at+word.length]??''))return null;
 const prose=maskNonProse(context);
 if(!isProseRange(context,prose,at,word.length))return null;
 const left=prose.slice(0,at),right=prose.slice(at+word.length);
 const start=Math.max(left.lastIndexOf('.'),left.lastIndexOf('!'),left.lastIndexOf('?'),left.lastIndexOf(';'),left.lastIndexOf('\n'))+1;
 const end=right.search(/[.!?;\n]/);
 const stop=end<0?prose.length:at+word.length+end;
 return {text:prose.slice(start,stop),at:at-start};
}
const CONTRAST=/\b(?:not|never|no|without|rather than|instead of|versus|but|although|however)\b|n['’]t\b/i;
/** Shared browser/SDK/API ranking. Unanchored reference lookups retain the
 * legacy lexical-overlap behaviour; document lookups require a valid anchor.
 * All senses remain available, in original order after a supported leader. */
export async function contextualThesaurus(found:ThesaurusEntry,word:string,context='',at?:number):Promise<ContextualThesaurusResult>{
 if(!context)return {entry:found,contextMatch:false};
 const sentence=at===undefined?null:selectedSentence(word,context,at);
 if(at!==undefined&&!sentence)return {entry:found,contextMatch:false};
 const text=sentence?.text??context;
 const position=sentence?.at;
 const cue=position===undefined?null:partOfSpeechFromContext(text,position);
 const usedAs=cue&&found.senses.some(s=>s.pos===cue.pos)&&found.senses.some(s=>s.pos!==cue.pos)?cue:undefined;
 const ordered=usedAs?{word:found.word,senses:[...found.senses.filter(s=>s.pos===usedAs.pos),...found.senses.filter(s=>s.pos!==usedAs.pos)]}:found;
 const defaultResult={entry:ordered,contextMatch:false,usedAs};
 if(CONTRAST.test(text))return defaultResult;
 if(position!==undefined){
  const tokens=(text.slice(0,position)+' '+text.slice(position+word.length)).toLowerCase().match(/[a-z]+(?:-[a-z]+)*/g)??[];
  const result=profileMatch(found.word,found.senses,tokens,usedAs?.pos);
  if(result.conflict)return defaultResult;
  if(result.match){
   const sense=result.match.sense;
   const entry={word:found.word,senses:[sense,...ordered.senses.filter(s=>s!==sense)]};
   return {entry:rankThesaurusAlternatives(entry,word,text,position),contextMatch:true,contextEvidence:result.match.evidence,contextSource:'usage-profile',
    usedAs:usedAs?.pos===sense.pos?usedAs:undefined};
  }
 }
 const semantic=createLegacySemanticLexicon({lookUp:async form=>form===ordered.word?ordered:null});
 const ranked=await semantic.lookup(ordered.word,{context:text,limit:30,partOfSpeech:usedAs?.pos});
 if(ranked?.selection!=='context-supported')return {...defaultResult,entry:rankThesaurusAlternatives(ordered,word,text,position)};
 // Move the supported sense, preserving all existing source senses and lists.
 const top=ranked.senses[0];
 const match=ordered.senses.find(s=>s.pos===top.pos&&s.gloss===top.definitions[0]);
 if(!match)return defaultResult;
 const entry={word:found.word,senses:[match,...ordered.senses.filter(s=>s!==match)]};
 return {entry:rankThesaurusAlternatives(entry,word,text,position),contextMatch:true,contextEvidence:[...top.relevance.evidence],contextSource:'lexical-overlap',usedAs};
}
