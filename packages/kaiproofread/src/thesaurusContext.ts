import type { ThesaurusEntry, ThesaurusSense } from './lexicon.js';
import { adjacentContext, bigramEvidence } from './spellingFrequency.js';
import { maskNonProse, isProseRange } from './spelling.js';

/** Rank only alternatives inside their existing WordNet sense. Both adjacent
 * pairs must support one word, with a substantial margin over competitors.
 * Frequency is usage evidence, not proof of interchangeable meaning. Never
 * inflect, cross a masked span, add a synonym, or automatically replace text. */
export function rankThesaurusAlternatives(entry:ThesaurusEntry,word:string,context:string,at?:number):ThesaurusEntry {
  if(at===undefined||!Number.isInteger(at)||at<0||context.length>1600||
    !/^[a-z]{2,40}$/i.test(word)||entry.word.toLowerCase()!==word.toLowerCase()||
    context.slice(at,at+word.length).toLowerCase()!==word.toLowerCase())return entry;
  const prose=maskNonProse(context);
  if(!isProseRange(context,prose,at,word.length))return entry;
  const neighbours=adjacentContext(prose.slice(0,at),prose.slice(at+word.length));
  if(!neighbours)return entry;
  const {left,right}=neighbours;
  const senses=entry.senses.map((sense):ThesaurusSense=>{
    const candidates=sense.synonyms.filter(s=>/^[a-z]{2,32}$/.test(s)).map(s=>({
      s,l:bigramEvidence(left,s),r:bigramEvidence(s,right),
    })).sort((a,b)=>(b.l+b.r)-(a.l+a.r));
    const best=candidates[0];
    if(!best||best.l<5||best.r<5||best.l+best.r<18||
       best.l+best.r-(candidates[1]?(candidates[1].l+candidates[1].r):0)<10)return sense;
    return {...sense,synonyms:[best.s,...sense.synonyms.filter(s=>s!==best.s)],contextualAlternative:best.s};
  });
  return {...entry,senses};
}
