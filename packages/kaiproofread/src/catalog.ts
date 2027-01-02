/**
 * Source-backed vocabulary discovery and prefix completion, not an automatic
 * spell-acceptance list. Callers supply an offline/local letter-shard loader.
 */
import { modernVocabularyEntries } from './modernVocabulary.js';
import { countFormPreference } from './adaptiveVocabulary.js';
import { contextFollowers, phraseContextFollowers } from './contextPrediction.js';
import { adaptiveCorpusFollowers, bigramEvidence, corpusFollowers, followingAnchor, predictionAnchor, reserveCorpusFollowers, twoSidedCorpusCandidates, wordFrequencyTier } from './spellingFrequency.js';

export const CATALOG_SOURCES = {
  currentRank: 1, scowl2016: 2, wordnet: 4, british: 8, american: 16, esdb: 32,
} as const;
export type CatalogSource = keyof typeof CATALOG_SOURCES | 'modernEsdb';
// Internal overlay flags are never accepted from a legacy catalog shard.
const MODERN_GB=64, MODERN_US=128;
const GB=CATALOG_SOURCES.british|MODERN_GB, US=CATALOG_SOURCES.american|MODERN_US;
export type CatalogLanguage = 'en-GB' | 'en-US';
export interface CatalogEntry {
  word: string;
  /** Relative commonness tier (lower is more common), 99 means unranked. */
  rank: number;
  sources: CatalogSource[];
  /** Individually accepted by the vendored dictionary or audited modern supplement. */
  dictionaryLanguages: CatalogLanguage[];
}
export interface CompletionOptions {
  language?: CatalogLanguage;
  limit?: number;
  /** Explicitly include additional source-backed terms not in either dictionary. */
  includeExtended?: boolean;
  /** Optional preceding one or two words: use conservative curated context ranking. */
  previous?: string;
  /** Explicit opt-in to the existing local corpus evidence, never a remote provider. */
  corpus?: boolean;
  /** Opt-in unigram ranking after explicit context, restricted to locale dictionary words. */
  frequencyRank?: boolean;
  /** Return the exact dictionary-backed word first when the prefix is already complete. */
  includeExact?: boolean;
  /** Opt-in longest phrase plus ranked corpus context. Legacy defaults stay unchanged. */
  contextualRank?: boolean;
  /** Explicit gap editing, with a single next word and valid preceding context. */
  following?: string;
}
type Row = { word: string; rank: number; flags: number };
const valid = /^[a-z]+(?:['-][a-z]+)*$/;
const normalize = (text: string) => text.trim().normalize('NFC').toLowerCase().replaceAll('’', "'");
const allowedWord = (w: string) => w.length <= 40 && valid.test(w);
const bits = Object.values(CATALOG_SOURCES).reduce((mask, value) => mask | value, 0);

function parse(key: string, text: string): Row[] {
  const rows: Row[] = [];
  for (const line of text.split('\n')) {
    if (!line) continue;
    const match = /^([^\t]+)\t(\d{1,2})\t(\d{1,3})$/.exec(line);
    if (!match) throw new Error('Invalid vocabulary catalog row');
    const [, word, r, f] = match, rank = Number(r), flags = Number(f);
    if (!allowedWord(word) || !word.startsWith(key) || rank < 1 || rank > 99 ||
        flags < 1 || (flags & ~bits) !== 0 || (rows.length && rows[rows.length - 1].word >= word)) {
      throw new Error('Invalid vocabulary catalog ordering or metadata');
    }
    rows.push({ word, rank, flags });
  }
  return rows;
}

function lowerBound(rows: Row[], word: string): number {
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (rows[mid].word < word) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function entry(row: Row): CatalogEntry {
  const sources:CatalogSource[] = (Object.keys(CATALOG_SOURCES) as (keyof typeof CATALOG_SOURCES)[]).filter(s => (row.flags & CATALOG_SOURCES[s]) !== 0);
  if(row.flags&(MODERN_GB|MODERN_US))sources.push('modernEsdb');
  const dictionaryLanguages: CatalogLanguage[] = [];
  if (row.flags & GB) dictionaryLanguages.push('en-GB');
  if (row.flags & US) dictionaryLanguages.push('en-US');
  return { word: row.word, rank: row.rank, sources, dictionaryLanguages };
}

/** Each instance owns its cache, shares in-flight loads and retries failures. */
export function createVocabularyCatalog(load: (letter: string) => Promise<string>, options:{modernVocabulary?:boolean}={}) {
  // Explicitly enabled by KaiWriter and the local API. Keep the original
  // catalog's signed counts, row format, and source labels unchanged.
  const modern=options.modernVocabulary?modernVocabularyEntries():[];
  function mergeModern(key:string, rows:Row[]):Row[]{
    if(!modern.length)return rows;
    const map=new Map(rows.map(row=>[row.word,row]));
    for(const [word,mask] of modern){
      if(word[0]!==key)continue;
      const flags=((mask&1)?MODERN_GB:0)|((mask&2)?MODERN_US:0);
      const old=map.get(word);
      map.set(word,old?{...old,flags:old.flags|flags}:{word,rank:99,flags});
    }
    return [...map.values()].sort((a,b)=>a.word<b.word?-1:a.word>b.word?1:0);
  }
  const cache = new Map<string, Promise<Row[]>>();
  function shard(key: string): Promise<Row[]> {
    let pending = cache.get(key);
    if (!pending) {
      pending = Promise.resolve().then(() => load(key)).then(text => mergeModern(key,parse(key, text)));
      const saved = pending;
      pending.catch(() => { if (cache.get(key) === saved) cache.delete(key); });
      cache.set(key, pending);
    }
    return pending;
  }
  async function lookup(word: string): Promise<CatalogEntry | null> {
    const w = normalize(word);
    if (!allowedWord(w)) return null;
    const rows = await shard(w[0]);
    const row = rows[lowerBound(rows, w)];
    return row?.word === w ? entry(row) : null;
  }
  function adaptiveContext(previous:string, nextWords=true) {
    const left=predictionAnchor(previous);
    const match=left?phraseContextFollowers(previous):{matchedContext:null,candidates:[]};
    const explicit=match.matchedContext?.includes(' ')?match.candidates:[];
    const curated=left&&nextWords?contextFollowers(previous):[];
    const corpus=left&&nextWords?adaptiveCorpusFollowers(previous):[];
    const pool=nextWords?[...new Set([...explicit,...curated,...corpus])]:[];
    const support=(w:string)=>left?bigramEvidence(left,w):0;
    const explicitRank=(w:string)=>{const i=explicit.indexOf(w);return i<0?1000:i;};
    const curatedBoost=(w:string)=>curated.includes(w)?3:0;
    const candidates=pool.sort((a,b)=>explicitRank(a)-explicitRank(b)||
      support(b)+curatedBoost(b)-support(a)-curatedBoost(a)||
      (wordFrequencyTier(b)??0)-(wordFrequencyTier(a)??0)||(a<b?-1:a>b?1:0));
    return {left,candidates,explicitRank,support};
  }
  async function complete(prefix: string, options: CompletionOptions = {}): Promise<CatalogEntry[]> {
    const w = normalize(prefix);
    if (!allowedWord(w) || w.length < 2) return [];
    const language = options.language ?? 'en-GB';
    if (language !== 'en-GB' && language !== 'en-US') throw new Error('Unsupported vocabulary language');
    const limit = options.limit ?? 10;
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error('Completion limit must be 1–20');
    const own = language === 'en-GB' ? GB : US;
    const dialectBits = GB | US;
    const rows = await shard(w[0]);
    const results: Row[] = [];
    // Binary search to the prefix range, then rank only that range.
    for (let i = lowerBound(rows, w); i < rows.length && rows[i].word.startsWith(w); i++) {
      const row = rows[i];
      if (row.word === w && (!options.includeExact || !(row.flags & own))) continue;
      if ((row.flags & own) || (options.includeExtended && !(row.flags & dialectBits))) results.push(row);
    }
    const previous = options.previous ?? '';
    const preferredCount=options.contextualRank?countFormPreference(w,previous,options.following):null;
    const adaptive=options.contextualRank?adaptiveContext(previous,false):null;
    const context = new Map((options.corpus && /[\r\n]/.test(previous) ? [] : contextFollowers(previous)).map((word, i) => [word, i]));
    const anchor = options.corpus || adaptive ? predictionAnchor(options.previous ?? '') : null;
    const right=adaptive?.left?followingAnchor(options.following):null;
    if(options.following!==undefined&&!right)return [];
    const both=(r:Row)=>{
      if(!right||!anchor||!(r.flags&own))return 0;
      const l=bigramEvidence(anchor,r.word),rEvidence=bigramEvidence(r.word,right);
      return l>=5&&rEvidence>=5?l+rEvidence:0;
    };
    const evidence = (r: Row) => {
      if (!anchor || !(r.flags & own)) return 0;
      if(adaptive)return adaptive.support(r.word);
      const count = bigramEvidence(anchor, r.word);
      return count >= 10 ? count : 0;
    };
    // Only dictionary-backed candidates can receive the curated context boost.
    const ordinal = (r: Row) => (r.flags & own) ? (adaptive?adaptive.explicitRank(r.word):(context.get(r.word) ?? 1_000)) : 1_000;
    // Score once per prefix match instead of repeatedly looking up a pair during sort.
    return results.map(row => ({ row, count: row.word===preferredCount&&(row.flags&own)?0:1, exact: row.word === w ? 0 : 1, curated: ordinal(row), evidence: evidence(row), both: both(row),
        frequency: (options.frequencyRank || adaptive) && (row.flags & own) ? (wordFrequencyTier(row.word) ?? 0) : 0 }))
      .sort((a, b) => a.count-b.count || a.exact - b.exact || b.both - a.both || a.curated - b.curated || b.evidence - a.evidence || b.frequency - a.frequency ||
        a.row.rank - b.row.rank || a.row.word.length - b.row.word.length ||
        (a.row.word < b.row.word ? -1 : a.row.word > b.row.word ? 1 : 0))
      .slice(0, limit).map(({ row }) => entry(row));
  }
  /** Small, curated next-word suggestions; no evidence means an empty result. */
  async function next(previous: string, options: Pick<CompletionOptions, 'language' | 'limit' | 'corpus' | 'contextualRank' | 'following'> = {}): Promise<CatalogEntry[]> {
    const language = options.language ?? 'en-GB';
    if (language !== 'en-GB' && language !== 'en-US') throw new Error('Unsupported vocabulary language');
    const limit = options.limit ?? 5;
    if (!Number.isInteger(limit) || limit < 1 || limit > 20) throw new Error('Completion limit must be 1–20');
    const found: CatalogEntry[] = [];
    if ((options.corpus||options.contextualRank) && /[\r\n]/.test(previous)) return [];
    const adaptive=options.contextualRank?adaptiveContext(previous):null;
    if(adaptive&&!adaptive.left)return [];
    const curated = contextFollowers(previous);
    // Preserve the proven curated list; fall back only when no curated evidence exists.
    const candidates = adaptive?adaptive.candidates:(curated.length || !options.corpus ? curated : corpusFollowers(previous));
    const right=adaptive?.left?followingAnchor(options.following):null;
    if(options.following!==undefined&&!right)return [];
    const gap=right&&adaptive?.left?twoSidedCorpusCandidates(adaptive.left,right):[];
    const pool=[...new Set([...gap,...candidates,...(adaptive?reserveCorpusFollowers(previous):[])])];
    for (const word of pool) {
      if (found.length >= limit) break;
      const candidate = await lookup(word);
      if (candidate?.dictionaryLanguages.includes(language)) found.push(candidate);
    }
    return found;
  }
  /** Longer, explicit context: known phrase suffix, optional prefix and
   * independent locale acceptance. Never fall back to arbitrary vocabulary. */
  async function contextualNext(previous:string, options:Pick<CompletionOptions,'language'|'limit'>&{prefix?:string}={}) {
    const language=options.language??'en-GB';
    if(language!=='en-GB'&&language!=='en-US')throw new Error('Unsupported vocabulary language');
    const limit=options.limit??5;
    if(!Number.isInteger(limit)||limit<1||limit>20)throw new Error('Completion limit must be 1–20');
    const prefix=options.prefix===undefined?'':normalize(options.prefix);
    if(options.prefix!==undefined&&!allowedWord(prefix))throw new Error('Invalid completion prefix');
    const {matchedContext,candidates}=phraseContextFollowers(previous);
    const suggestions:CatalogEntry[]=[];
    for(const word of candidates){
      if(suggestions.length>=limit)break;
      if(!word.startsWith(prefix)||word===prefix)continue;
      const candidate=await lookup(word);
      if(candidate?.dictionaryLanguages.includes(language))suggestions.push(candidate);
    }
    return {matchedContext,suggestions,mode:'curated-phrase-completion' as const};
  }
  return { lookup, complete, next, contextualNext };
}
