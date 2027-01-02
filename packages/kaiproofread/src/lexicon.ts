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
  if (w.endsWith('er')) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
  if (w.endsWith('est')) { add(w.slice(0, -3)); add(w.slice(0, -2)); }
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
    for (const form of baseForms(clean)) {
      const data = await shard(form);
      const raw = Object.hasOwn(data, form) ? data[form] : undefined;
      if (raw) return { word: form, senses: raw.map(([pos, gloss, synonyms, antonyms = [], broader = []]) => ({ pos, gloss, synonyms, antonyms, broader })) };
    }
    return null;
  }

  return { lookUp };
}
