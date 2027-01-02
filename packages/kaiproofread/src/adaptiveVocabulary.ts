/** Local number-aware completion, restricted to editorially reviewed count
 * noun families. No word is accepted by this table: the caller must verify
 * the exact locale dictionary/approved vocabulary. No document history. */
import {predictionAnchor,bigramEvidence,followingAnchor} from './spellingFrequency.js';
import {phraseContextFollowers} from './contextPrediction.js';

const COUNT_NOUNS = [
 'sweetener','invoice','resident','assistant','appointment','inspection','document','report',
 'record','contract','quotation','estimate','payment','order','meeting','project','job','item',
 'component','product','customer','client','supplier','employee','worker','carer','patient',
 'certificate','recommendation','requirement','instruction','observation','assessment','incident',
 'review','repair','installation','replacement','measurement','test','procedure','decision',
 'application','proposal','question','response','attachment','receipt','signature','deadline',
 'milestone','task','note','visit','session','shift','medication','tablet',
 'valve','socket','switch','cable','pipe','panel','bracket','fitting','fixture','sensor',
] as const;
const pairs = [...new Set(COUNT_NOUNS)].map(s=>[s,/(?:ch|sh|s|x|z)$/.test(s)?s+'es':s+'s'] as const);
const SINGULAR=new Set(['a','an','one','each','every','another']);
const PLURAL=new Set(['two','three','four','five','six','seven','eight','nine','ten','both','several','many','few']);

/** Require a single count family, both forms matching the typed prefix,
 * a clear preceding quantifier, and no following word (which could be
 * a noun modified by a compound or adjectival phrase). */
export function countFormPreference(prefix:string,previous:string,following?:string): string|null {
 if(!/^[a-z]{4,30}$/.test(prefix)||following?.trim())return null;
 const cue=predictionAnchor(previous);
 const number=cue&&SINGULAR.has(cue)?0:cue&&PLURAL.has(cue)?1:null;
 if(number===null)return null;
 const matches=pairs.filter(([s,p])=>s.startsWith(prefix)&&p.startsWith(prefix));
 return matches.length===1?matches[0][number]:null;
}

/** Strong evidence gets priority over a remembered word. No arbitrary
 * last-word frequency is interpreted as a grammatical rule. */
export function completionContextSupport(word:string,prefix:string,previous:string,following?:string):number {
 if(!predictionAnchor(previous))return 0;
 const wanted=countFormPreference(prefix,previous,following);
 if(word===wanted)return 300;
 const left=predictionAnchor(previous)!;
 const right=followingAnchor(following);
 if(right){
  const l=bigramEvidence(left,word),r=bigramEvidence(word,right);
  return l>=8&&r>=8?200+l+r:0;
 }
 const phrase=phraseContextFollowers(previous);
 const at=phrase.candidates.indexOf(word);
 if(phrase.matchedContext?.includes(' ')&&at>=0)return 100-Math.min(at,20);
 const evidence=bigramEvidence(left,word);
 return evidence>=10?evidence:0;
}
