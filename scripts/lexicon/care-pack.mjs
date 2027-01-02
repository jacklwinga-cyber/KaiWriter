import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export function buildCarePack(lexicon='3.2.0') {
 const source=fileURLToPath(new URL('./care-words.tsv',import.meta.url));
 const words=new Map();
 for(const line of readFileSync(source,'utf8').split('\n')){
  if(!line||line.startsWith('#'))continue;
  const [mode,forms]=line.split('\t');
  if(!['review','accept'].includes(mode)||!forms)throw Error('Invalid care vocabulary row');
  for(const word of forms.split(' ')){
   if(!/^[a-z][a-z-]{3,39}$/.test(word)||words.has(word))throw Error('Invalid or duplicate care form: '+word);
   words.set(word,mode);
  }
 }
 const forms=[...words.keys()].sort();
 return {format:'kaiwriter-subject-pack',version:2,lexicon,id:'care',name:'Care, support and healthcare (UK)',language:'en-GB',source:'KaiWriter editorial selection (CC0)',count:forms.length,words:forms,reviewWords:forms.filter(w=>words.get(w)==='review')};
}

export function careReviewSource(pack) {
 return '// Generated from scripts/lexicon/care-words.tsv; review suggestions only.\nexport const CARE_REVIEW_TERMS: readonly string[] = '+JSON.stringify(pack.reviewWords)+';\n';
}
