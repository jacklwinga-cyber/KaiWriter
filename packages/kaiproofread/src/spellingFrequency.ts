import { SPELLING_FREQUENCY_TIERS } from './spellingFrequencyData.js';
import { BIGRAM_MIN_TIER, SPELLING_BIGRAM_TIERS } from './spellingBigramData.js';

// Lazy, immutable-by-convention lookup maps; no text from a document is stored here.
let words: Map<string, number> | undefined;
let pairs: Map<string, number> | undefined;
function parse(text: string, separator: string): Map<string, number> {
  const result = new Map<string, number>();
  for (const line of text.trim().split('\n')) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const tier = Number(line.slice(0, tab));
    for (const word of line.slice(tab + 1).split(separator)) result.set(word, tier);
  }
  return result;
}

/** Local licensed unigram tiers. No absence-based rejection or acceptance. */
export function wordFrequencyTier(word: string): number | undefined {
  if (!/^[a-z]{2,32}$/.test(word)) return undefined;
  words ??= parse(SPELLING_FREQUENCY_TIERS, ' ');
  return words.get(word);
}

/** Iterate the existing data for a bounded, locally derived candidate index.
 * This does not expose or retain any typed text. */
export function frequencyVocabulary(): IterableIterator<[string, number]> {
  words ??= parse(SPELLING_FREQUENCY_TIERS, ' ');
  return words.entries();
}

/** A bounded preference for common words. Missing entries are unknown, not bad words.
 * Only dictionary-produced candidates use this signal; it cannot accept new vocabulary. */
export function frequencyBoost(word: string): number {
  if (!/^[a-z]{2,32}$/.test(word)) return 0;
  const tier = wordFrequencyTier(word);
  return tier === undefined ? 0 : Math.max(0, Math.min(0.60, (tier - 55) * 0.025));
}

/** Evidence above the lowest retained bigram tier. No evidence is not a negative vote. */
export function bigramEvidence(left: string, right: string): number {
  if (!/^[a-z]{1,32}$/.test(left) || !/^[a-z]{1,32}$/.test(right)) return 0;
  pairs ??= parse(SPELLING_BIGRAM_TIERS, '|');
  const tier = pairs.get(left + ' ' + right);
  return tier === undefined ? 0 : Math.max(0, tier - BIGRAM_MIN_TIER);
}


/** A bounded suffix for explicit predictions; never cross a line or punctuation.
 * Only the last word drives the corpus fallback (not a neural language model).
 */
export function predictionAnchor(previous: string): string | null {
  if (previous.length > 120 || /[\r\n]/.test(previous)) return null;
  const value = previous.trim().toLowerCase().replaceAll('’', "'");
  if (!/^[a-z]+(?:['-][a-z]+)*(?: [a-z]+(?:['-][a-z]+)*){0,3}$/.test(value)) return null;
  const last = value.split(' ').at(-1)!;
  return /^[a-z]{1,32}$/.test(last) ? last : null;
}

let followers: Map<string, { word: string; tier: number }[]> | undefined;
/** Sparse, static index of only the existing strongest bigrams. No user data is
 * retained; candidates still require independent locale acceptance by the catalog.
 * Fixed threshold: at least ten times the minimum retained count tier; a missing
 * or weak pair is not evidence. Limit the search, even for high-frequency anchors.
 */
export function corpusFollowers(previous: string, prefix = ''): string[] {
  const last = predictionAnchor(previous);
  if (!last || (prefix && !/^[a-z]{1,32}$/.test(prefix))) return [];
  if (!followers) {
    followers = new Map();
    pairs ??= parse(SPELLING_BIGRAM_TIERS, '|');
    for (const [pair, tier] of pairs) {
      if (tier - BIGRAM_MIN_TIER < 10) continue;
      const [left, word] = pair.split(' ');
      const list = followers.get(left) ?? [];
      list.push({ word, tier });
      followers.set(left, list);
    }
    for (const list of followers.values()) {
      list.sort((a, b) => b.tier - a.tier || frequencyBoost(b.word) - frequencyBoost(a.word) ||
        (a.word < b.word ? -1 : a.word > b.word ? 1 : 0));
    }
  }
  return (followers.get(last) ?? []).filter(e => e.word.startsWith(prefix) && e.word !== prefix)
    .slice(0, 20).map(e => e.word);
}

/** Immediate prose neighbours; never cross punctuation, a newline, a compound
 * or masked literal. Occurrence context is not retained in any static index. */
export function adjacentContext(before:string,after:string):{left:string;right:string}|null {
  const left=/(?:^|[^\p{L}\p{N}'’-])([a-z]{1,32})[ \t]+$/iu.exec(before)?.[1].toLowerCase();
  const right=/^[ \t]+([a-z]{1,32})(?=$|[^\p{L}\p{N}'’-])/iu.exec(after)?.[1].toLowerCase();
  return left&&right?{left,right}:null;
}
let contextFollowers:Map<string,string[]>|undefined;
/** A candidate supported by BOTH neighbouring word pairs, rather than one
 * frequent collocation in isolation. This dictionary-independent retrieval
 * is bounded; callers must check actual edit distance and locale validity. */
export function twoSidedCorpusCandidates(left:string,right:string):string[] {
  if(!/^[a-z]{1,32}$/.test(left)||!/^[a-z]{1,32}$/.test(right))return [];
  if(!contextFollowers){
    contextFollowers=new Map();
    pairs??=parse(SPELLING_BIGRAM_TIERS,'|');
    for(const [pair,tier] of pairs){
      if(tier-BIGRAM_MIN_TIER<5)continue;
      const [anchor,word]=pair.split(' ');
      const list=contextFollowers.get(anchor)??[];
      list.push(word);contextFollowers.set(anchor,list);
    }
  }
  return (contextFollowers.get(left)??[]).filter(w=>bigramEvidence(w,right)>=5)
    .map(w=>({w,evidence:bigramEvidence(left,w)+bigramEvidence(w,right)}))
    .sort((a,b)=>b.evidence-a.evidence||(a.w<b.w?-1:a.w>b.w?1:0))
    .slice(0,48).map(e=>e.w);
}

/** Ranked local continuations for explicit review. The lower corpus threshold
 * expands coverage only in opt-in contextual prediction. */
export function adaptiveCorpusFollowers(previous:string):string[] {
  const left=predictionAnchor(previous);
  if(!left)return [];
  if(!contextFollowers){
    // Build the same static adjacency index as two-sided retrieval.
    twoSidedCorpusCandidates(left,left);
  }
  return (contextFollowers?.get(left)??[]).map(w=>({w,n:bigramEvidence(left,w),tier:wordFrequencyTier(w)??0}))
    .sort((a,b)=>b.n-a.n||b.tier-a.tier||(a.w<b.w?-1:a.w>b.w?1:0))
    .slice(0,48).map(x=>x.w);
}

let reserveFollowers:Map<string,{word:string;tier:number}[]>|undefined;
/** Real retained low-tier pairs only, used to fill otherwise empty review
 * slots. Missing pairs are never treated as observed zero-tier pairs. */
export function reserveCorpusFollowers(previous:string):string[] {
  const left=predictionAnchor(previous);
  if(!left)return [];
  if(!reserveFollowers){
    reserveFollowers=new Map();
    pairs??=parse(SPELLING_BIGRAM_TIERS,'|');
    for(const [pair,tier] of pairs){
      if(tier-BIGRAM_MIN_TIER>=5)continue;
      const [anchor,word]=pair.split(' ');
      const list=reserveFollowers.get(anchor)??[];
      list.push({word,tier});reserveFollowers.set(anchor,list);
    }
    for(const list of reserveFollowers.values())list.sort((a,b)=>b.tier-a.tier||
      (wordFrequencyTier(b.word)??0)-(wordFrequencyTier(a.word)??0)||(a.word<b.word?-1:a.word>b.word?1:0));
  }
  return (reserveFollowers.get(left)??[]).slice(0,48).map(e=>e.word);
}

/** Explicit gap editing requires a single intact word on the right. */
export function followingAnchor(value:string|undefined):string|null {
  if(!value||value.length>32||/[\r\n]/.test(value))return null;
  const word=value.trim().toLowerCase();
  return /^[a-z]{1,32}$/.test(word)?word:null;
}
