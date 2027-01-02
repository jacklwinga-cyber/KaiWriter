/** Offline WordNet lookup; the caller supplies the local shard loader. */
export type PartOfSpeech = 'n' | 'v' | 'a' | 'r';
export interface ThesaurusSense {
  pos: PartOfSpeech;
  /** WordNet's short definition of this meaning. */
  gloss: string;
  synonyms: string[];
  /** Optional two-sided local phrase evidence, not a replacement instruction. */
  contextualAlternative?: string;
  antonyms: string[];
  /** More general words ("vehicle" for "car"). */
  broader: string[];
}
export interface ThesaurusEntry { word: string; senses: ThesaurusSense[] }

export const POS_LABELS: Record<PartOfSpeech, string> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' };

export type RawSense = [PartOfSpeech, string, string[], string[]?, string[]?];
export type ThesaurusShard = Record<string, RawSense[]>;
/** Explicit irregular English inflections, never used to accept a spelling
 * or silently replace text. Exact dictionary entries always win. */
const IRREGULAR:Readonly<Record<string,readonly string[]>>=Object.freeze({
  children:['child'], feet:['foot'], teeth:['tooth'], men:['man'], women:['woman'],
  mice:['mouse'], geese:['goose'], people:['person'], oxen:['ox'], leaves:['leaf','leave'],
  went:['go'], gone:['go'], took:['take'], taken:['take'], wrote:['write'], written:['write'],
  saw:['see'], seen:['see'], did:['do'], done:['do'], bought:['buy'], brought:['bring'],
  thought:['think'], built:['build'], chose:['choose'], chosen:['choose'], gave:['give'],
  given:['give'], drove:['drive'], driven:['drive'], broke:['break'], broken:['break'],
  spoke:['speak'], spoken:['speak'], began:['begin'], begun:['begin'], ran:['run'],
  ate:['eat'], eaten:['eat'], fell:['fall'], fallen:['fall'], slept:['sleep'],
  kept:['keep'], held:['hold'], sent:['send'], taught:['teach'], caught:['catch'],
  found:['find'], paid:['pay'], made:['make'], said:['say'],
});
/** Plausible comparative/superlative adjective lemmas, NOT acceptance
 * or automatic replacement. The caller must verify adjective/adverb
 * senses and always check the exact word first (e.g. printer, drier).
 * Address consonant doubling and y-to-i without returning unrelated
 * nouns such as "sunni" for "sunnier". */
export function comparativeForms(word:string):string[]{
  if(!/^[a-z]{4,40}$/.test(word))return [];
  const end=word.endsWith('est')?3:word.endsWith('er')?2:0;
  if(!end)return [];
  const stem=word.slice(0,-end),out:string[]=[];
  const add=(w:string)=>{if(w.length>=2&&!out.includes(w))out.push(w);};
  if(stem.endsWith('i'))add(stem.slice(0,-1)+'y');
  if(/[aeiou]([b-df-hj-np-tv-z])\1$/.test(stem))add(stem.slice(0,-1));
  add(stem);add(stem+'e');
  return out;
}
/** Likely dictionary forms of an inflected word ("running" → "run", "studies" → "study"). */
export function baseForms(word: string): string[] {
  const w = word.toLowerCase();
  const out = [w];
  const add = (x: string) => { if (x.length > 1 && !out.includes(x)) out.push(x); };
  if (Object.hasOwn(IRREGULAR,w)) for (const form of IRREGULAR[w]) add(form);
  if (w.endsWith('ies')) add(`${w.slice(0, -3)}y`);
  if (w.endsWith('es')) add(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss')) add(w.slice(0, -1));
  if (w.endsWith('ied')) add(`${w.slice(0, -3)}y`);
  if (w.endsWith('ed')) { add(w.slice(0, -2)); add(w.slice(0, -1)); if (/(.)\1ed$/.test(w)) add(w.slice(0, -3)); }
  if (w.endsWith('ing')) { add(w.slice(0, -3)); add(`${w.slice(0, -3)}e`); if (/(.)\1ing$/.test(w)) add(w.slice(0, -4)); }
  for(const candidate of comparativeForms(w))add(candidate);
  if (w.endsWith('ly')) add(w.slice(0, -2));
  return out;
}

/** Create an isolated lookup and cache. A failed shard load can be retried. */
export function createThesaurus(load: (key: string) => Promise<ThesaurusShard>) {
  const shards = new Map<string, Promise<ThesaurusShard>>();
  function shard(word: string): Promise<ThesaurusShard> {
    const key = /^[a-z]/.test(word) ? word[0] : '0';
    let found = shards.get(key);
    if (!found) {
      found = Promise.resolve().then(() => load(key));
      const pending = found;
      found.catch(() => { if (shards.get(key) === pending) shards.delete(key); });
      shards.set(key, found);
    }
    return found;
  }
  /** Look a word up; tries its dictionary forms too. `null` when the thesaurus has no entry. */
  async function lookUp(word: string): Promise<ThesaurusEntry | null> {
    const clean = word.trim().replace(/[’]/g, "'").replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '');
    if (!/^[A-Za-z][A-Za-z']{0,39}$/.test(clean)) return null;
    const query=clean.toLowerCase();
    const find=async(form:string,comparative=false):Promise<ThesaurusEntry|null>=>{
      const data=await shard(form);
      const raw=Object.hasOwn(data,form)?data[form]:undefined;
      const senses=raw?.filter(([pos])=>!comparative||pos==='a'||pos==='r');
      return senses?.length?{word:form,senses:senses.map(([pos,gloss,synonyms,antonyms=[],broader=[]])=>({pos,gloss,synonyms,antonyms,broader}))}:null;
    };
    const exact=await find(query);
    if(exact)return exact;
    const comparisons=comparativeForms(query);
    for(const form of comparisons){
      const entry=await find(form,true);
      if(entry)return entry;
    }
    // Do not treat a y-to-i or doubled-stem comparative as an unrelated
    // noun when its appropriate adjective/adverb sense is unavailable.
    for(const form of baseForms(query).slice(1)){
      if(comparisons.includes(form))continue;
      const entry=await find(form);
      if(entry)return entry;
    }
    // Preserve the existing noun/verb stemming behaviour for ordinary
    // -er derivations only, after adjective/adverb matching has failed.
    if(query.endsWith('er')&&!query.endsWith('ier')&&!/[aeiou]([b-df-hj-np-tv-z])\1er$/.test(query)){
      for(const form of [query.slice(0,-2),query.slice(0,-1)]){
        if(form.length<2)continue;
        const entry=await find(form);
        if(entry)return entry;
      }
    }
    return null;
  }

  return { lookUp };
}
