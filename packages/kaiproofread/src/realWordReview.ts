import type { Finding } from './index.js';
import { maskNonProse,editDistance,typingDistance,type SpellDictionary } from './spelling.js';
import { adjacentContext,bigramEvidence,twoSidedCorpusCandidates,wordFrequencyTier } from './spellingFrequency.js';

export interface WordReviewFinding extends Finding {
  reviewOnly:true;
  evidence:{left:string;right:string;leftTier:number;rightTier:number};
}
export interface WordReviewOptions {language?:string;accepted?:Iterable<string>;limit?:number}
const TOKEN=/(?<![\p{L}\p{N}_'’-])[a-z]{4,18}(?![\p{L}\p{N}_'’-])/gu;
function editShape(a:string,b:string):'swap'|'internal'|'near'|null{
  if(editDistance(a,b)!==1)return null;
  if(a.length===b.length){
    const diff=[...a].map((c,i)=>c===b[i]?-1:i).filter(i=>i>=0);
    if(diff.length===2&&diff[1]===diff[0]+1)return 'swap';
    if(diff.length===1&&typingDistance(a,b)<=0.75)return 'near';
  }
  if(Math.abs(a.length-b.length)===1){
    const [long,short]=a.length>b.length?[a,b]:[b,a];
    // Do not guess at productive suffixes or change a valid plural ending.
    for(let i=1;i<long.length-1;i++)if(long.slice(0,i)+long.slice(i+1)===short)return 'internal';
  }
  return null;
}

/** Experimental, explicit review of a correctly spelled word. Corpus absence
 * is NOT evidence of error. A unique close alternative needs strong observed
 * pairs on both sides, weak observed support for the typed word, and active
 * dictionary acceptance. No automatic edit, no text retention, no network. */
export function contextualWordReviewFindings(text:string,dictionary:SpellDictionary,options:WordReviewOptions={}):WordReviewFinding[]{
  if(!/^en(?:-|$)/i.test(options.language??'en-GB'))return [];
  const limit=options.limit??80;
  if(!Number.isInteger(limit)||limit<1||limit>200)throw new Error('Word review limit must be 1–200');
  const accepted=new Set(Array.from(options.accepted??[],w=>w.toLowerCase()));
  const prose=maskNonProse(text),out:WordReviewFinding[]=[];
  for(const m of prose.matchAll(TOKEN)){
    const word=m[0],at=m.index!,tier=wordFrequencyTier(word);
    if(accepted.has(word)||tier===undefined||tier<58)continue;
    const context=adjacentContext(prose.slice(Math.max(0,at-48),at),prose.slice(at+word.length,at+word.length+48));
    if(!context)continue;
    const {left,right}=context;
    const originalLeft=bigramEvidence(left,word),originalRight=bigramEvidence(word,right);
    if(Math.max(originalLeft,originalRight)>=8)continue;
    const candidates=twoSidedCorpusCandidates(left,right).flatMap(candidate=>{
      if(candidate===word||candidate.length<4||Math.abs(candidate.length-word.length)>1)return [];
      const candidateTier=wordFrequencyTier(candidate)??0;
      if(candidateTier<Math.max(60,tier-10))return [];
      const l=bigramEvidence(left,candidate),r=bigramEvidence(candidate,right);
      if(Math.min(l,r)<8||l+r<24||l+r-originalLeft-originalRight<20)return [];
      const shape=editShape(word,candidate);
      if(!shape||(shape==='near'&&(Math.min(l,r)<10||l+r<30))||!dictionary.correct(candidate))return [];
      return [{candidate,l,r,score:l+r}];
    }).sort((a,b)=>b.score-a.score);
    const best=candidates[0];
    if(!best||(candidates[1]&&best.score-candidates[1].score<10)||!dictionary.correct(word))continue;
    out.push({rule:'context-word-review',kind:'grammar',offset:at,length:word.length,original:word,suggestions:[best.candidate],
      message:'Possible word choice. Nearby words support this alternative; review the intended meaning before replacing.',
      reviewOnly:true,evidence:{left,right,leftTier:best.l,rightTier:best.r}});
    if(out.length>=limit)break;
  }
  return out;
}
