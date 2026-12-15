/**
 * The offline thesaurus (KaiLexicon, built from WordNet 3.1). Entries are split by first letter
 * into small files under /lexicon/thesaurus/, fetched only when a word is looked up and kept for
 * the session; the app's service worker keeps them for offline use after the first look-up.
 */
export type PartOfSpeech = 'n' | 'v' | 'a' | 'r';
export interface ThesaurusSense {
  pos: PartOfSpeech;
  /** WordNet's short definition of this meaning. */
  gloss: string;
  synonyms: string[];
  antonyms: string[];
  /** More general words ("vehicle" for "car"). */
  broader: string[];
}
export interface ThesaurusEntry { word: string; senses: ThesaurusSense[] }

export const POS_LABELS: Record<PartOfSpeech, string> = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' };

type RawSense = [PartOfSpeech, string, string[], string[]?, string[]?];
type Shard = Record<string, RawSense[]>;
const shards = new Map<string, Promise<Shard>>();
let loader: (key: string) => Promise<Shard> = async (key) => {
  const response = await fetch(`/lexicon/thesaurus/${key}.json`);
  if (!response.ok) throw new Error('The thesaurus could not be loaded.');
  return response.json() as Promise<Shard>;
};
/** Tests replace the network loader. */
export function setThesaurusLoader(load: (key: string) => Promise<Shard>): void { loader = load; shards.clear(); }

const shardKey = (word: string) => (/^[a-z]/.test(word) ? word[0] : '0');
function shard(word: string): Promise<Shard> {
  const key = shardKey(word);
  let found = shards.get(key);
  if (!found) {
    found = loader(key);
    found.catch(() => shards.delete(key));
    shards.set(key, found);
  }
  return found;
}

/** Likely dictionary forms of an inflected word ("running" → "run", "studies" → "study"). */
export function baseForms(word: string): string[] {
  const w = word.toLowerCase();
  const out = [w];
  const add = (x: string) => { if (x.length > 1 && !out.includes(x)) out.push(x); };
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

/** Look a word up; tries its dictionary forms too. `null` when the thesaurus has no entry. */
export async function lookUp(word: string): Promise<ThesaurusEntry | null> {
  const clean = word.trim().replace(/[’]/g, "'").replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '');
  if (!/^[A-Za-z][A-Za-z']{0,39}$/.test(clean)) return null;
  for (const form of baseForms(clean)) {
    const data = await shard(form);
    const raw = Object.hasOwn(data, form) ? data[form] : undefined;
    if (raw) return { word: form, senses: raw.map(([pos, gloss, synonyms, antonyms = [], broader = []]) => ({ pos, gloss, synonyms, antonyms, broader })) };
  }
  return null;
}

/** Match a replacement's capitals to the word it replaces ("Happy" → "Glad", "HAPPY" → "GLAD"). */
export function matchCase(original: string, replacement: string): string {
  if (original.length > 1 && original === original.toUpperCase()) return replacement.toUpperCase();
  if (/^\p{Lu}/u.test(original)) return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}
